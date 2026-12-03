#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Tiny static server for the DuoDuo driving-school 3D site.

Runs on macOS (dev) and on Windows 7 with the portable Python 3.8 build.
No third-party dependencies.

    python3 serve.py --port 4173 --root .
    python.exe serve.py --port 8080 --root D:\\sites\\driving-school-3d

Features:
  * explicit MIME types (Windows does not know .webp / .woff2 reliably)
  * UTF-8 charset on text responses
  * gzip on the fly for text assets
  * no-store for HTML/JS/CSS/JSON, short cache for assets
  * POST /__probe  -> stores probe JSON in <root>/_probe/
  * GET  /__probe/latest -> newest probe JSON
  * POST /api/quiz -> asks DeepSeek for theory questions (server-side key)
  * POST /api/knowledge -> asks DeepSeek for short knowledge-point cards
  * POST /api/ask -> asks DeepSeek for a coach answer (chat)
  * directory listing disabled, deploy/docs/_probe not exposed
"""

import argparse
import gzip
import io
import json
import os
import random
import re
import sys
import threading
import time
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, unquote, urlparse

ROOT = os.path.abspath(os.path.dirname(__file__))
PORT = 4173
BIND = "0.0.0.0"

MIME = {
    ".html": "text/html; charset=utf-8",
    ".htm": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".map": "application/json; charset=utf-8",
    ".txt": "text/plain; charset=utf-8",
    ".md": "text/plain; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".gif": "image/gif",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".mp4": "video/mp4",
    ".webm": "video/webm",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
    ".oga": "audio/ogg",
    ".wav": "audio/wav",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
    ".bin": "application/octet-stream",
    ".wasm": "application/wasm",
}

TEXT_EXT = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".map", ".txt", ".md", ".svg"}
NO_STORE_EXT = {".html", ".htm", ".js", ".mjs", ".css", ".json", ".map"}
PRIVATE_PREFIXES = ("/deploy", "/docs", "/_probe", "/.git", "/.DS_Store", "/tools")

# DeepSeek theory-question proxy. The API key never reaches the browser: it is
# read from the environment or from a file next to the site root (on the store
# server: D:\sites\_config\deepseek.key).
QUIZ_CACHE = {}
QUIZ_TTL = 6 * 3600
QUIZ_API = "https://api.deepseek.com/chat/completions"

KNOWLEDGE_CACHE = []
KNOWLEDGE_TTL = 6 * 3600
KNOWLEDGE_AT = 0


def _norm_text(text):
    return re.sub(r"[\s，。、；：！？·,.!?;:\"“”‘’（）()《》【】\[\]\-—]", "", str(text or ""))


def _deepseek_chat(messages, temperature=0.8, max_tokens=1200, json_mode=False,
                   timeout=45, attempts=2):
    key = _quiz_key()
    if not key:
        raise RuntimeError("DeepSeek key not configured")
    payload = {
        "model": os.environ.get("DEEPSEEK_MODEL", "deepseek-chat"),
        "messages": messages,
        "temperature": temperature,
        "max_tokens": max_tokens,
    }
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    body = json.dumps(payload).encode("utf-8")
    last_exc = None
    # One quick retry hides the occasional DeepSeek 5xx / dropped connection
    # that students would otherwise see as "AI 教练暂时没接通".
    for attempt in range(max(1, attempts)):
        if attempt:
            time.sleep(0.6)
        req = urllib.request.Request(QUIZ_API, data=body, headers={
            "Content-Type": "application/json",
            "Authorization": "Bearer " + key,
        })
        try:
            with urllib.request.urlopen(req, timeout=timeout) as resp:
                data = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            detail = ""
            try:
                detail = exc.read().decode("utf-8", "replace")[:200]
            except Exception:
                pass
            last_exc = RuntimeError("DeepSeek HTTP %s %s" % (exc.code, detail))
            if exc.code < 500 and exc.code != 429:
                break
            continue
        except Exception as exc:
            last_exc = RuntimeError("DeepSeek request failed: %s" % exc)
            continue
        try:
            return data["choices"][0]["message"]["content"]
        except (KeyError, IndexError, TypeError):
            raise RuntimeError("DeepSeek returned an unexpected payload")
    raise last_exc or RuntimeError("DeepSeek request failed")


def _quiz_key():
    key = os.environ.get("DEEPSEEK_API_KEY", "").strip()
    if key:
        return key
    candidates = [
        os.environ.get("DEEPSEEK_KEY_FILE", ""),
        os.path.join(os.path.dirname(ROOT), "_config", "deepseek.key"),
        os.path.join(ROOT, ".deepseek.key"),
    ]
    for path in candidates:
        if not path:
            continue
        try:
            with open(path, "r", encoding="utf-8") as fh:
                key = fh.read().strip()
            if key:
                return key
        except OSError:
            pass
    return ""


def _clean_questions(payload, subject):
    out = []
    raw = payload.get("questions") if isinstance(payload, dict) else None
    if not isinstance(raw, list):
        return out
    for item in raw:
        if not isinstance(item, dict):
            continue
        q = str(item.get("q") or "").strip()
        options = item.get("options")
        if not q or not isinstance(options, list) or len(options) != 4:
            continue
        options = [str(o).strip() for o in options]
        if any(not o for o in options):
            continue
        try:
            answer = int(item.get("answer"))
        except (TypeError, ValueError):
            continue
        if answer < 0 or answer > 3:
            continue
        explain = str(item.get("explain") or "").strip()
        out.append({
            "q": q,
            "options": options,
            "answer": answer,
            "explain": explain,
            "subject": subject,
        })
    return out


def generate_quiz(subject, count, exclude=None):
    """Return a list of questions from DeepSeek (or a cached batch).

    ``exclude`` carries question stems the client already saw; they are
    filtered both before and after a fresh generation so two consecutive sets
    do not repeat the same items.
    """
    now = time.time()
    exclude_set = set(_norm_text(x) for x in (exclude or []) if x)
    cached = QUIZ_CACHE.get(subject)
    if cached and now - cached["t"] < QUIZ_TTL:
        fresh = [q for q in cached["list"] if _norm_text(q.get("q")) not in exclude_set]
        if len(fresh) >= count:
            return random.sample(fresh, count), "cache"

    key = _quiz_key()
    if not key:
        raise RuntimeError("DeepSeek key not configured")

    scope = ("科目一（道路交通安全法律、法规和规章，交通信号，安全行车常识）"
             if subject == 1 else
             "科目四（安全文明驾驶常识，恶劣天气/复杂道路驾驶，紧急避险，伤员急救）")
    prompt = (
        "请生成 12 道中国小型汽车驾考%s的单项选择题，题目要符合现行考试大纲，"
        "每题 4 个选项且只有一个正确答案，附简短解析，题目之间不要重复。"
        "只返回 JSON，不要 markdown，不要多余文字。格式："
        '{"questions":[{"q":"题干","options":["A选项","B选项","C选项","D选项"],'
        '"answer":0,"explain":"解析"}]}，answer 是正确选项的下标（0-3）。'
        % scope
    )
    content = _deepseek_chat([
        {"role": "system", "content": "你是中国驾考理论教练，出题严谨、解析准确。"},
        {"role": "user", "content": prompt},
    ], temperature=1.0, max_tokens=3600, json_mode=True)

    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        raise RuntimeError("DeepSeek response is not JSON")
    try:
        payload = json.loads(text[start:end + 1])
    except ValueError as exc:
        raise RuntimeError("DeepSeek JSON parse failed: %s" % exc)

    questions = _clean_questions(payload, subject)
    if len(questions) < 3:
        raise RuntimeError("DeepSeek returned too few valid questions")
    existing = cached["list"] if cached else []
    seen = set(_norm_text(q.get("q")) for q in existing)
    merged = list(existing)
    for q in questions:
        key_text = _norm_text(q.get("q"))
        if not key_text or key_text in seen:
            continue
        seen.add(key_text)
        merged.append(q)
    merged = merged[-80:]
    QUIZ_CACHE[subject] = {"t": now, "list": merged}
    fresh = [q for q in merged if _norm_text(q.get("q")) not in exclude_set]
    if len(fresh) < 3:
        raise RuntimeError("DeepSeek returned only repeated questions")
    return random.sample(fresh, min(count, len(fresh))), "deepseek"


def _clean_points(payload):
    out = []
    raw = payload.get("points") if isinstance(payload, dict) else None
    if not isinstance(raw, list):
        return out
    for item in raw:
        if not isinstance(item, dict):
            continue
        try:
            subject = int(item.get("subject", item.get("s", 1)))
        except (TypeError, ValueError):
            subject = 1
        subject = 4 if subject == 4 else 1
        title = str(item.get("title", item.get("t", "")) or "").strip()
        detail = str(item.get("detail", item.get("d", "")) or "").strip()
        if len(title) < 2 or len(detail) < 8:
            continue
        out.append({
            "subject": subject,
            "title": title[:24],
            "detail": detail[:180],
        })
    return out


def generate_knowledge(count):
    """Ask DeepSeek for short theory knowledge points for the coin track."""
    global KNOWLEDGE_AT
    now = time.time()
    if KNOWLEDGE_CACHE and now - KNOWLEDGE_AT < KNOWLEDGE_TTL and len(KNOWLEDGE_CACHE) >= count:
        return random.sample(KNOWLEDGE_CACHE, count), "cache"

    key = _quiz_key()
    if not key:
        raise RuntimeError("DeepSeek key not configured")

    prompt = (
        "请生成 10 条中国小型汽车驾考（科目一/科目四）的核心知识点速记卡，"
        "面向正在学车的学员，内容必须准确、具体、可直接记忆。"
        "科目一偏法规、标志、灯光、速度与让行；科目四偏安全文明驾驶、恶劣天气、"
        "紧急避险和伤员急救。每条标题 5-14 个字，必须是带对象或条件的完整短语"
        "（例如「雾天能见度低限速 30」「实习期 12 个月」），禁止只写数字、"
        "半句话或没有主语的片段；说明用 15-50 个字把规则补充完整。"
        "不要出现重复或近义的标题。只返回 JSON，不要 markdown："
        '{"points":[{"subject":1,"title":"实习期 12 个月","detail":"初次申领驾驶证后的 12 个月为实习期。"}]}，'
        "subject 只能是 1 或 4。"
    )
    content = _deepseek_chat([
        {"role": "system", "content": "你是中国驾考理论教练，知识点准确、简短、好记。"},
        {"role": "user", "content": prompt},
    ], temperature=0.9, max_tokens=2200, json_mode=True)
    text = content.strip()
    if text.startswith("```"):
        text = text.strip("`")
        if text.startswith("json"):
            text = text[4:]
    start = text.find("{")
    end = text.rfind("}")
    if start < 0 or end <= start:
        raise RuntimeError("DeepSeek response is not JSON")
    try:
        payload = json.loads(text[start:end + 1])
    except ValueError as exc:
        raise RuntimeError("DeepSeek JSON parse failed: %s" % exc)

    points = _clean_points(payload)
    if len(points) < 3:
        raise RuntimeError("DeepSeek returned too few knowledge points")
    seen = set(_norm_text(p.get("title")) for p in KNOWLEDGE_CACHE)
    for point in points:
        stamp = _norm_text(point.get("title"))
        if stamp and stamp not in seen:
            seen.add(stamp)
            KNOWLEDGE_CACHE.append(point)
    del KNOWLEDGE_CACHE[:-160]
    KNOWLEDGE_AT = now
    return random.sample(KNOWLEDGE_CACHE, min(count, len(KNOWLEDGE_CACHE))), "deepseek"


COACH_SYSTEM = (
    "你是周周·多多驾校的「周周教练」，一位耐心、务实的中国驾考理论教练。"
    "用简体中文、口语化、分点回答，重点帮助学员理解科目一/科目四规则与安全驾驶。"
    "只回答与驾考、学车、安全驾驶相关的问题；无关问题礼貌拒绝。"
    "不确定或涉及地方规定时，说明以当地车管所和最新法规为准。"
    "不要编造门店价格、电话、地址或营业时间；价格一律以门店最新公示为准。"
    "回答控制在 300 字以内，先给结论，再给简短解释。"
)


def ask_coach(messages):
    if not isinstance(messages, list):
        raise RuntimeError("bad messages")
    cleaned = []
    for item in messages[-10:]:
        if not isinstance(item, dict):
            continue
        role = item.get("role")
        if role not in ("user", "assistant"):
            continue
        content = str(item.get("content") or "").strip()
        if not content:
            continue
        cleaned.append({"role": role, "content": content[:1000]})
    if not cleaned or cleaned[-1]["role"] != "user":
        raise RuntimeError("no question")
    if sum(len(m["content"]) for m in cleaned) > 7000:
        raise RuntimeError("conversation too long")
    content = _deepseek_chat([{"role": "system", "content": COACH_SYSTEM}] + cleaned,
                             temperature=0.6, max_tokens=900)
    answer = content.strip()
    if not answer:
        raise RuntimeError("empty answer")
    return answer[:2000]


# ---------------- LAN quiz arena (刷题擂台) ----------------
# One shared room, server-authoritative timing: the first correct answer to a
# question wins the point. State lives in memory; clients poll every ~0.5 s.
ARENA_LOCK = threading.RLock()
ARENA_QUESTION_SECONDS = 15.0
ARENA_COUNTDOWN_SECONDS = 3.0
ARENA_REVEAL_SECONDS = 5.0
ARENA_KEEPALIVE = 15.0
ARENA_ACTIVE = 6.0
ARENA_MAX_PLAYERS = 8
ARENA_ROUND_SIZE = 10
# AI question pipeline. A small batch is generated in the background (usually
# ~6 s) and saved to a separate, gitignored bank; the next match spends it.
# If a batch is not ready when a match starts, the room waits at most
# ARENA_AI_WAIT seconds and then falls back to the existing local bank.
ARENA_BANK_MAX = 500
ARENA_AI_BATCH = 12
ARENA_AI_WAIT = 10.0
ARENA_AI_TIMEOUT = 30.0
ARENA_AI_ENABLED = os.environ.get("ARENA_AI", "1").strip() != "0"
ARENA_AI_BUSY = False
ARENA_AI_ERROR = ""
ARENA_GENERATED_PATH = os.path.join(ROOT, "assets", "data", "arena-generated.json")
ARENA_BANK = []
ARENA = {
    "players": {},      # pid -> {id,name,lastSeen,ready,score,totalMs}
    "phase": "lobby",   # lobby | preparing | countdown | question | reveal | finished
    "questions": [],
    "qIndex": -1,
    "qStart": 0.0,
    "deadline": 0.0,
    "countdownUntil": 0.0,
    "revealUntil": 0.0,
    "prepareStarted": 0.0,
    "answers": {},      # pid -> {choice, at, correct}
    "winner": None,
    "lastResult": None,
    "matchNo": 0,
    "matchWinner": None,
    "recentQuestions": [],
    "notice": "",
}

ARENA_FALLBACK_QUESTIONS = [
    {"q": "高速公路最低时速是多少？", "o": ["40 km/h", "50 km/h", "60 km/h", "70 km/h"],
     "a": 2, "e": "高速公路最低车速为 60 km/h。"},
    {"q": "夜间会车，距对向来车多少米以外应改用近光灯？",
     "o": ["50 米", "100 米", "150 米", "200 米"], "a": 2,
     "e": "夜间会车应在距对向来车 150 米以外改用近光灯。"},
    {"q": "雾天行车应开启哪些灯？",
     "o": ["远光灯", "雾灯、示廓灯、前后位灯和危险报警闪光灯", "只开近光灯", "只开示廓灯"],
     "a": 1, "e": "雾天开雾灯、示廓灯、前后位灯和危险报警闪光灯，不开远光。"},
    {"q": "高速上错过出口应该怎么办？",
     "o": ["立即倒车", "原地掉头", "继续行驶到下一出口", "停车等待"],
     "a": 2, "e": "高速错过出口应继续行驶至下一出口，严禁倒车、逆行。"},
]


def _arena_load_bank():
    """Load the curated bank plus AI-generated questions persisted on disk.

    Curated questions are read first so hand-written items are never pushed
    out by generated ones. The combined bank is capped at ARENA_BANK_MAX.
    """
    global ARENA_BANK
    if ARENA_BANK:
        return ARENA_BANK
    seen = set()
    sources = (
        (os.path.join(ROOT, "assets", "data", "arena-questions.json"), "curated"),
        (ARENA_GENERATED_PATH, "ai"),
    )
    for path, source in sources:
        if len(ARENA_BANK) >= ARENA_BANK_MAX:
            break
        try:
            with open(path, "r", encoding="utf-8") as fh:
                raw = json.load(fh)
        except (OSError, ValueError):
            continue
        items = raw.get("questions") if isinstance(raw, dict) else raw
        if not isinstance(items, list):
            continue
        for item in items:
            if len(ARENA_BANK) >= ARENA_BANK_MAX:
                break
            if not isinstance(item, dict):
                continue
            q = str(item.get("q") or "").strip()
            opts = item.get("o")
            if not q or not isinstance(opts, list) or len(opts) != 4:
                continue
            opts = [str(x).strip() for x in opts]
            if any(not x for x in opts):
                continue
            try:
                ans = int(item.get("a", 0))
            except (TypeError, ValueError):
                continue
            if ans < 0 or ans > 3:
                continue
            key = _norm_text(q)
            if not key or key in seen:
                continue
            seen.add(key)
            ARENA_BANK.append({
                "q": q[:160],
                "o": [x[:80] for x in opts],
                "a": ans,
                "e": str(item.get("e") or "")[:220],
                "s": 4 if item.get("s") == 4 else 1,
                "source": source,
            })
    if not ARENA_BANK:
        ARENA_BANK = [
            {"q": x["q"], "o": list(x["o"]), "a": x["a"], "e": x["e"],
             "s": 1, "source": "curated"}
            for x in ARENA_FALLBACK_QUESTIONS
        ]
    return ARENA_BANK


def _arena_pick_questions(count, exclude=None):
    """Pick questions least recently used, so a rematch doesn't replay the
    previous match. With a 30-question bank and 10 per match, consecutive
    matches share zero questions; if the bank is smaller the overlap is still
    minimised."""
    bank = _arena_load_bank()
    exclude = exclude or set()
    last = {}
    for pos, key in enumerate(ARENA["recentQuestions"]):
        last[key] = pos
    # Stable random order first, then least-recently-used first. Unseen
    # questions (last = -1) always come before questions from older matches.
    pool = [item for item in bank if item["q"] not in exclude]
    random.shuffle(pool)
    pool.sort(key=lambda item: last.get(item["q"], -1))
    picks = pool[:count]
    random.shuffle(picks)
    ARENA["recentQuestions"].extend(item["q"] for item in picks)
    if len(ARENA["recentQuestions"]) > 300:
        ARENA["recentQuestions"] = ARENA["recentQuestions"][-300:]
    return picks


def _arena_unused_ai():
    recent = set(ARENA["recentQuestions"])
    return [item for item in _arena_load_bank()
            if item.get("source") == "ai" and item["q"] not in recent]


def _arena_save_generated():
    """Persist AI questions only; curated items stay in the checked-in file."""
    items = []
    for item in _arena_load_bank():
        if item.get("source") != "ai":
            continue
        items.append({
            "s": item["s"], "q": item["q"], "o": list(item["o"]),
            "a": item["a"], "e": item["e"],
        })
    data = {
        "note": "AI 生成的擂台题目，serve.py 自动维护；删除后下次会重新积累。",
        "questions": items,
    }
    tmp = ARENA_GENERATED_PATH + ".tmp"
    try:
        os.makedirs(os.path.dirname(ARENA_GENERATED_PATH), exist_ok=True)
        with open(tmp, "w", encoding="utf-8") as fh:
            json.dump(data, fh, ensure_ascii=False, indent=1)
        os.replace(tmp, ARENA_GENERATED_PATH)
    except OSError as exc:
        print("[arena] could not save generated bank: %s" % exc, flush=True)


def _arena_add_questions(items):
    """Append validated AI questions, de-duplicating by normalised stem."""
    bank = _arena_load_bank()
    existing = set(_norm_text(x["q"]) for x in bank)
    added = []
    for item in items:
        if len(bank) >= ARENA_BANK_MAX:
            break
        key = _norm_text(item.get("q"))
        if not key or key in existing:
            continue
        entry = {
            "q": str(item["q"])[:160],
            "o": [str(x)[:80] for x in item["o"]],
            "a": int(item["a"]),
            "e": str(item.get("e") or "")[:220],
            "s": 4 if item.get("s") == 4 else 1,
            "source": "ai",
        }
        bank.append(entry)
        existing.add(key)
        added.append(entry)
    if added:
        _arena_save_generated()
    return added


def _arena_clean_ai(payload, limit):
    """Validate the model's JSON and drop anything ambiguous or malformed."""
    raw = payload.get("questions") if isinstance(payload, dict) else payload
    if not isinstance(raw, list):
        return []
    out = []
    seen = set()
    for item in raw:
        if len(out) >= limit:
            break
        if not isinstance(item, dict):
            continue
        q = re.sub(r"\s+", " ", str(item.get("q") or "")).strip()
        opts = item.get("o", item.get("options"))
        if not q or len(q) < 6 or not isinstance(opts, list) or len(opts) != 4:
            continue
        opts = [re.sub(r"\s+", " ", str(x)).strip() for x in opts]
        if any(not x or len(x) > 80 for x in opts):
            continue
        if len(set(opts)) != 4 or any("以上" in x for x in opts):
            continue
        try:
            ans = int(item.get("a", item.get("answer")))
        except (TypeError, ValueError):
            continue
        if ans < 0 or ans > 3:
            continue
        key = _norm_text(q)
        if not key or key in seen:
            continue
        seen.add(key)
        # Models often put the correct answer at A. Shuffle the options at
        # ingestion so the saved bank itself has no positional bias.
        pairs = list(enumerate(opts))
        random.shuffle(pairs)
        opts = [text for _, text in pairs]
        ans = [i for i, (orig, _) in enumerate(pairs) if orig == ans][0]
        explain = re.sub(r"\s+", " ",
                         str(item.get("e") or item.get("explain") or "")).strip()
        out.append({
            "s": 4 if item.get("s") == 4 else 1,
            "q": q[:160],
            "o": [x[:80] for x in opts],
            "a": ans,
            "e": explain[:220],
        })
    return out


ARENA_AI_SYSTEM = "你是中国驾照科目一/科目四题库编辑，只输出合法 JSON。"


def _arena_ai_prompt(count, avoid):
    avoid_text = "；".join(avoid) if avoid else "（无）"
    return (
        "请生成 %d 道中国驾照科目一/科目四单选题，用于局域网抢答。\n"
        "只输出 JSON：{\"questions\":[{\"s\":1或4,\"q\":\"题干\","
        "\"o\":[\"选项A\",\"选项B\",\"选项C\",\"选项D\"],"
        "\"a\":正确选项下标0-3,\"e\":\"解析\"}]}\n"
        "要求：\n"
        "1. 每题恰好 4 个选项，只有一个正确答案，a 是 0-3 的整数。\n"
        "2. 题干 15-55 字，选项 3-18 字，解析 20-70 字；全部简体中文。\n"
        "3. 覆盖不同考点（灯光、让行、限速、酒驾、标志、雨天、高速、急救、装载等），"
        "科目一和科目四混合。\n"
        "4. 事实准确、答案唯一、不要有争议；不要出「以上都是」「以上都不对」这种选项。"
        "解析不要引用选项字母（A/B/C/D），只说明正确答案的理由。\n"
        "5. 不要重复，也不要与下面已有题目相同或近似：\n%s"
    ) % (count, avoid_text)


def _arena_ai_maybe_refill():
    """Start one background generation if the unused AI buffer is low."""
    global ARENA_AI_BUSY, ARENA_AI_ERROR
    if not ARENA_AI_ENABLED or ARENA_AI_BUSY:
        return False
    bank = _arena_load_bank()
    if len(bank) >= ARENA_BANK_MAX or not _quiz_key():
        return False
    if len(_arena_unused_ai()) >= ARENA_AI_BATCH:
        return False
    ARENA_AI_BUSY = True
    ARENA_AI_ERROR = ""
    try:
        thread = threading.Thread(target=_arena_ai_worker, name="arena-ai",
                                  daemon=True)
        thread.start()
    except Exception as exc:  # extremely unlikely, but never wedge the room
        ARENA_AI_BUSY = False
        ARENA_AI_ERROR = str(exc)[:160]
        return False
    return True


def _arena_ai_worker():
    global ARENA_AI_BUSY, ARENA_AI_ERROR
    error = None
    added = []
    try:
        with ARENA_LOCK:
            bank = list(_arena_load_bank())
            remaining = ARENA_BANK_MAX - len(bank)
            if remaining < 1:
                raise RuntimeError("bank full")
            want = min(ARENA_AI_BATCH, remaining)
            avoid = []
            seen = set()
            source_items = bank[-40:] + [
                {"q": q} for q in ARENA["recentQuestions"][-20:]
            ]
            for item in source_items:
                q = str(item.get("q") or "").strip()
                key = _norm_text(q)
                if q and key not in seen:
                    seen.add(key)
                    avoid.append(q)
        raw = _deepseek_chat(
            [{"role": "system", "content": ARENA_AI_SYSTEM},
             {"role": "user", "content": _arena_ai_prompt(want, avoid)}],
            temperature=1.0, max_tokens=2600, json_mode=True,
            timeout=ARENA_AI_TIMEOUT, attempts=1,
        )
        text = raw.strip()
        if text.startswith("```"):
            text = re.sub(r"^```[a-zA-Z0-9_-]*\s*", "", text)
            text = re.sub(r"\s*```$", "", text)
        payload = json.loads(text)
        items = _arena_clean_ai(payload, want)
        with ARENA_LOCK:
            added = _arena_add_questions(items)
            if not added:
                error = "AI 没有返回有效新题"
    except Exception as exc:
        error = str(exc)[:160]
    finally:
        with ARENA_LOCK:
            ARENA_AI_BUSY = False
            ARENA_AI_ERROR = error or ""
            # If a match is waiting for this batch, start it now instead of
            # making every client wait for the next poll / timeout.
            if ARENA["phase"] == "preparing":
                unused = _arena_unused_ai()
                notice = ""
                if not added:
                    notice = "AI 出题失败，本局先用本地题库"
                elif len(unused) < ARENA_ROUND_SIZE:
                    notice = "AI 新题不足，已用本地题库补齐"
                _arena_begin_round_locked(prefer=unused, notice=notice)
        if error:
            print("[arena] AI questions failed: %s" % error, flush=True)
        elif added:
            print("[arena] AI questions +%d" % len(added), flush=True)


def _arena_begin_round_locked(prefer=None, notice=""):
    """Turn a lobby/preparing room into countdown with a 10-question set."""
    bank = _arena_load_bank()
    count = min(ARENA_ROUND_SIZE, len(bank))
    picks = []
    chosen = set()
    if prefer:
        avail = {x["q"]: x for x in bank}
        pool = []
        for item in prefer:
            bank_item = avail.get(item["q"])
            if bank_item is not None:
                pool.append(bank_item)
        random.shuffle(pool)
        picks = pool[:count]
        chosen = set(x["q"] for x in picks)
        ARENA["recentQuestions"].extend(chosen)
        if len(ARENA["recentQuestions"]) > 300:
            ARENA["recentQuestions"] = ARENA["recentQuestions"][-300:]
    if len(picks) < count:
        picks.extend(_arena_pick_questions(count - len(picks), exclude=chosen))
    random.shuffle(picks)
    ARENA["questions"] = [
        {"q": x["q"], "o": list(x["o"]), "a": x["a"], "e": x["e"]}
        for x in picks
    ]
    ARENA["phase"] = "countdown"
    ARENA["countdownUntil"] = time.time() + ARENA_COUNTDOWN_SECONDS
    ARENA["qIndex"] = -1
    ARENA["answers"] = {}
    ARENA["winner"] = None
    ARENA["lastResult"] = None
    ARENA["deadline"] = 0.0
    ARENA["prepareStarted"] = 0.0
    ARENA["notice"] = notice
    # Refill for the next match while this one is being played.
    _arena_ai_maybe_refill()


def _arena_reset_lobby(notice=""):
    ARENA["phase"] = "lobby"
    ARENA["questions"] = []
    ARENA["qIndex"] = -1
    ARENA["answers"] = {}
    ARENA["winner"] = None
    ARENA["lastResult"] = None
    ARENA["matchWinner"] = None
    ARENA["deadline"] = 0.0
    ARENA["countdownUntil"] = 0.0
    ARENA["revealUntil"] = 0.0
    ARENA["prepareStarted"] = 0.0
    ARENA["notice"] = notice
    for player in ARENA["players"].values():
        player["ready"] = False
        player["score"] = 0
        player["totalMs"] = 0


def _arena_cleanup(now):
    dead = [pid for pid, p in ARENA["players"].items()
            if now - p["lastSeen"] > ARENA_KEEPALIVE]
    for pid in dead:
        ARENA["players"].pop(pid, None)
    if ARENA["phase"] != "lobby" and len(ARENA["players"]) < 2:
        _arena_reset_lobby("对手离开了擂台，已回到大厅。")
        return True
    return bool(dead)


def _arena_next_question(now):
    ARENA["qIndex"] += 1
    if ARENA["qIndex"] >= len(ARENA["questions"]):
        _arena_finish(now)
        return
    ARENA["phase"] = "question"
    ARENA["qStart"] = now
    ARENA["deadline"] = now + ARENA_QUESTION_SECONDS
    ARENA["answers"] = {}
    ARENA["winner"] = None
    ARENA["lastResult"] = None


def _arena_reveal(now, winner_pid=None):
    idx = ARENA["qIndex"]
    q = ARENA["questions"][idx]
    ARENA["phase"] = "reveal"
    ARENA["revealUntil"] = now + ARENA_REVEAL_SECONDS
    ARENA["winner"] = winner_pid
    winner_name = ""
    if winner_pid and winner_pid in ARENA["players"]:
        player = ARENA["players"][winner_pid]
        player["score"] += 1
        player["totalMs"] += max(0, int((now - ARENA["qStart"]) * 1000))
        winner_name = player["name"]
    ARENA["lastResult"] = {
        "winner": winner_name,
        "correct": q["a"],
        "explain": q["e"],
        "answers": len(ARENA["answers"]),
    }


def _arena_finish(now):
    ARENA["phase"] = "finished"
    ARENA["deadline"] = 0.0
    ARENA["revealUntil"] = 0.0
    for player in ARENA["players"].values():
        player["ready"] = False
    # Record the match winner. A match with no correct answers has no winner.
    ranking = _arena_ranking()
    winner_pid = None
    if ranking and ranking[0]["score"] > 0:
        winner_pid = ranking[0]["id"]
        player = ARENA["players"].get(winner_pid)
        if player:
            player["matchWins"] = int(player.get("matchWins", 0)) + 1
    ARENA["matchWinner"] = winner_pid
    # Refill while everyone is looking at the result screen.
    _arena_ai_maybe_refill()


def _arena_ranking():
    rows = list(ARENA["players"].values())
    rows.sort(key=lambda p: (-p["score"], p["totalMs"], p["name"]))
    return [{"id": p["id"], "name": p["name"], "score": p["score"],
             "totalMs": p["totalMs"], "matchWins": p.get("matchWins", 0)}
            for p in rows]


def _arena_session_ranking():
    """Cumulative match wins for the whole arena session."""
    rows = list(ARENA["players"].values())
    rows.sort(key=lambda p: (-p.get("matchWins", 0), -p["score"], p["name"]))
    return [{"id": p["id"], "name": p["name"], "score": p["score"],
             "matchWins": p.get("matchWins", 0)} for p in rows]


def _arena_tick(now):
    phase = ARENA["phase"]
    players = ARENA["players"]
    if phase == "preparing":
        unused = _arena_unused_ai()
        if len(unused) >= ARENA_ROUND_SIZE:
            _arena_begin_round_locked(prefer=unused)
            return
        if not ARENA_AI_BUSY:
            _arena_begin_round_locked(
                prefer=unused,
                notice=("AI 暂时不可用，本局使用本地题库" if not unused
                        else "AI 新题不足，已用本地题库补齐"),
            )
            return
        if now - ARENA["prepareStarted"] >= ARENA_AI_WAIT:
            _arena_begin_round_locked(
                prefer=unused,
                notice="AI 出题超时，本局先用本地题库",
            )
        return
    if phase == "countdown":
        if now >= ARENA["countdownUntil"]:
            _arena_next_question(now)
        return
    if phase == "question":
        if now >= ARENA["deadline"]:
            _arena_reveal(now, None)
            return
        active = [p for p in players.values() if now - p["lastSeen"] <= ARENA_ACTIVE]
        if active and all(p["id"] in ARENA["answers"] for p in active):
            _arena_reveal(now, None)
        return
    if phase == "reveal":
        if now >= ARENA["revealUntil"]:
            if ARENA["qIndex"] + 1 >= len(ARENA["questions"]):
                _arena_finish(now)
            else:
                _arena_next_question(now)


def _arena_maybe_start(now):
    if ARENA["phase"] != "lobby":
        return
    players = list(ARENA["players"].values())
    if len(players) < 2 or not all(p["ready"] for p in players):
        return
    bank = _arena_load_bank()
    if len(bank) < 3:
        return

    # Fresh match state. matchWins and recentQuestions survive.
    ARENA["questions"] = []
    ARENA["qIndex"] = -1
    ARENA["answers"] = {}
    ARENA["winner"] = None
    ARENA["lastResult"] = None
    ARENA["matchWinner"] = None
    ARENA["deadline"] = 0.0
    ARENA["countdownUntil"] = 0.0
    ARENA["revealUntil"] = 0.0
    ARENA["prepareStarted"] = 0.0
    ARENA["notice"] = ""
    ARENA["matchNo"] += 1
    for player in players:
        player["score"] = 0
        player["totalMs"] = 0
        player["ready"] = False

    unused = _arena_unused_ai()
    if len(unused) >= ARENA_ROUND_SIZE:
        # The background pipeline already has a fresh batch: start at once.
        _arena_begin_round_locked(prefer=unused)
        return

    # A join-triggered batch may still be running. Wait a few seconds for it
    # rather than blocking the match for the whole generation timeout.
    if ARENA_AI_BUSY:
        ARENA["phase"] = "preparing"
        ARENA["prepareStarted"] = now
        return
    # Enter the waiting state before launching the worker: a request that
    # fails instantly must still find a room to fall back into.
    ARENA["phase"] = "preparing"
    ARENA["prepareStarted"] = now
    if _arena_ai_maybe_refill():
        return

    notice = ""
    if ARENA_AI_ENABLED and not _quiz_key():
        notice = "AI 未配置，本局使用本地题库"
    elif ARENA_AI_ENABLED and len(bank) >= ARENA_BANK_MAX:
        notice = "题库已满 500 道，本局使用本地题库"
    elif ARENA_AI_ENABLED and ARENA_AI_ERROR:
        notice = "AI 暂时不可用，本局使用本地题库"
    _arena_begin_round_locked(prefer=unused, notice=notice)


def _arena_public(pid, now):
    phase = ARENA["phase"]
    idx = ARENA["qIndex"]
    q = ARENA["questions"][idx] if 0 <= idx < len(ARENA["questions"]) else None
    players = []
    for p in ARENA["players"].values():
        players.append({
            "id": p["id"],
            "name": "我" if p["id"] == pid else p["name"],
            "score": p["score"],
            "matchWins": p.get("matchWins", 0),
            "ready": p["ready"],
            "answered": p["id"] in ARENA["answers"],
            "online": now - p["lastSeen"] <= ARENA_ACTIVE,
        })
    players.sort(key=lambda x: (-x["score"], x["name"]))
    data = {
        "ok": True,
        "now": now,
        "you": pid,
        "phase": phase,
        "matchNo": ARENA["matchNo"],
        "total": len(ARENA["questions"]),
        "round": idx + 1 if idx >= 0 else 0,
        "deadline": ARENA["deadline"],
        "countdownUntil": ARENA["countdownUntil"],
        "revealUntil": ARENA["revealUntil"],
        "players": players,
        "ranking": _arena_ranking(),
        "sessionRanking": _arena_session_ranking(),
        "notice": ARENA["notice"],
        "winner": ARENA["winner"],
        "matchWinner": ARENA["matchWinner"],
        "bankSize": len(_arena_load_bank()),
    }
    if q and phase in ("question", "reveal", "finished"):
        data["question"] = {"q": q["q"], "o": q["o"]}
    if phase == "reveal" and q:
        data["answer"] = q["a"]
        data["explain"] = q["e"]
        data["lastResult"] = ARENA["lastResult"]
    if phase == "finished":
        data["ranking"] = _arena_ranking()
    return data


def arena_join(name):
    now = time.time()
    cleaned = re.sub(r"\s+", " ", str(name or "")).strip()[:12]
    if not cleaned:
        cleaned = "学员"
    with ARENA_LOCK:
        # Clean up and advance the room *before* the lobby check: if every
        # player closed the tab mid-match, the room must fall back to lobby
        # instead of locking newcomers out forever.
        _arena_cleanup(now)
        _arena_tick(now)
        if not ARENA["players"]:
            ARENA["notice"] = ""
        if ARENA["phase"] == "finished":
            raise RuntimeError("这一局刚结束，等大家点「再来一局」回到大厅后再加入")
        if ARENA["phase"] != "lobby":
            raise RuntimeError("擂台正在比赛，请等这一局结束再加入")
        if len(ARENA["players"]) >= ARENA_MAX_PLAYERS:
            raise RuntimeError("擂台已满（最多 %d 人）" % ARENA_MAX_PLAYERS)
        pid = "p%05d" % random.randint(10000, 99999)
        while pid in ARENA["players"]:
            pid = "p%05d" % random.randint(10000, 99999)
        ARENA["players"][pid] = {
            "id": pid, "name": cleaned, "lastSeen": now,
            "ready": False, "score": 0, "totalMs": 0, "matchWins": 0,
        }
        # Start accumulating AI questions while people are still joining;
        # the first match then has a good chance of using them immediately.
        _arena_ai_maybe_refill()
        _arena_maybe_start(now)
        return pid, _arena_public(pid, now)


def arena_state(pid):
    now = time.time()
    with ARENA_LOCK:
        player = ARENA["players"].get(pid)
        if not player:
            return None
        player["lastSeen"] = now
        _arena_cleanup(now)
        _arena_tick(now)
        _arena_maybe_start(now)
        return _arena_public(pid, now)


def arena_action(pid, action, choice=None):
    now = time.time()
    with ARENA_LOCK:
        player = ARENA["players"].get(pid)
        if not player:
            raise RuntimeError("unknown player")
        player["lastSeen"] = now
        _arena_cleanup(now)
        _arena_tick(now)
        action = str(action or "")
        if action == "ready":
            if ARENA["phase"] == "finished":
                _arena_reset_lobby("")
            if ARENA["phase"] == "lobby":
                player["ready"] = True
                _arena_maybe_start(now)
            return _arena_public(pid, now)
        if action == "unready":
            if ARENA["phase"] == "lobby":
                player["ready"] = False
            return _arena_public(pid, now)
        if action == "leave":
            ARENA["players"].pop(pid, None)
            if ARENA["phase"] != "lobby":
                _arena_reset_lobby("有玩家离开，已回到大厅。")
            return None
        if action == "answer":
            if ARENA["phase"] != "question":
                raise RuntimeError("本题已结束")
            if pid in ARENA["answers"]:
                raise RuntimeError("本题你已经作答")
            if now > ARENA["deadline"] + 0.5:
                raise RuntimeError("本题已超时")
            try:
                pick = int(choice)
            except (TypeError, ValueError):
                raise RuntimeError("bad choice")
            if pick < 0 or pick > 3:
                raise RuntimeError("bad choice")
            q = ARENA["questions"][ARENA["qIndex"]]
            ok = pick == q["a"]
            ARENA["answers"][pid] = {"choice": pick, "at": now, "correct": ok}
            if ok:
                _arena_reveal(now, pid)
            else:
                # If this was the last outstanding answer, close the question
                # right away instead of waiting for the next client poll.
                _arena_tick(now)
            return _arena_public(pid, now)
        raise RuntimeError("unknown action")


def mime_for(path):
    return MIME.get(os.path.splitext(path)[1].lower(), "application/octet-stream")

def safe_join(root, url_path):
    """Resolve a URL path under root, rejecting traversal."""
    rel = unquote(url_path).lstrip("/")
    target = os.path.realpath(os.path.join(root, rel))
    root_real = os.path.realpath(root)
    if target != root_real and not target.startswith(root_real + os.sep):
        return None
    return target


class Handler(BaseHTTPRequestHandler):
    protocol_version = "HTTP/1.1"
    server_version = "DuoDuo3D/1.0"

    # ---------- helpers ----------
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def _send_bytes(self, body, content_type, status=200, cache="no-store", gzip_ok=True):
        accept = self.headers.get("Accept-Encoding", "")
        body_out = body
        encoding = None
        if gzip_ok and len(body) > 512 and "gzip" in accept.lower():
            buf = io.BytesIO()
            with gzip.GzipFile(fileobj=buf, mode="wb", compresslevel=6) as gz:
                gz.write(body)
            body_out = buf.getvalue()
            encoding = "gzip"
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(body_out)))
        self.send_header("Cache-Control", cache)
        self.send_header("X-Content-Type-Options", "nosniff")
        self._cors()
        if encoding:
            self.send_header("Content-Encoding", encoding)
            self.send_header("Vary", "Accept-Encoding")
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body_out)

    def _error(self, status, message):
        body = (message + "\n").encode("utf-8")
        self._send_bytes(body, "text/plain; charset=utf-8", status=status, gzip_ok=False)

    def _log(self, status, note=""):
        sys.stdout.write('[serve] %s %s %s %s\n' % (
            self.address_string(), self.command, status, note))
        sys.stdout.flush()

    # ---------- verbs ----------
    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()

    def do_HEAD(self):
        self.do_GET(head_only=True)

    def do_GET(self, head_only=False):
        parsed = urlparse(self.path)
        path = parsed.path or "/"

        if path == "/__probe/latest":
            return self._probe_latest()
        if path == "/api/quiz/status":
            body = json.dumps({
                "ok": True,
                "key": bool(_quiz_key()),
                "cache": {str(k): len(v["list"]) for k, v in QUIZ_CACHE.items()},
                "knowledge": len(KNOWLEDGE_CACHE),
            }, ensure_ascii=False).encode("utf-8")
            return self._send_bytes(body, "application/json; charset=utf-8", gzip_ok=False)
        if path == "/api/arena/state":
            qs = parse_qs(parsed.query)
            pid = (qs.get("id") or [""])[0]
            state = arena_state(pid) if pid else None
            if state is None:
                return self._send_json({"ok": False, "error": "unknown player"}, 200)
            return self._send_json(state, 200)

        for prefix in PRIVATE_PREFIXES:
            if path == prefix or path.startswith(prefix + "/"):
                return self._error(403, "Forbidden")

        if path == "/":
            path = "/index.html"
        elif path in ("/notes", "/notes/"):
            path = "/notes.html"

        target = safe_join(ROOT, path)
        if target is None:
            return self._error(403, "Forbidden")
        if os.path.isdir(target):
            index = os.path.join(target, "index.html")
            if os.path.isfile(index):
                target = index
            else:
                return self._error(403, "Directory listing disabled")

        if not os.path.isfile(target):
            return self._error(404, "Not found: " + path)

        ext = os.path.splitext(target)[1].lower()
        try:
            with open(target, "rb") as fh:
                body = fh.read()
        except OSError as exc:
            return self._error(500, "Read failed: %s" % exc)

        cache = "no-store, no-cache, must-revalidate" if ext in NO_STORE_EXT else "public, max-age=3600"
        self._send_bytes(body, mime_for(target), cache=cache, gzip_ok=ext in TEXT_EXT)
        self._log(200, path)

    def do_POST(self):
        parsed = urlparse(self.path)
        if parsed.path == "/api/quiz":
            return self._quiz_post()
        if parsed.path == "/api/knowledge":
            return self._knowledge_post()
        if parsed.path == "/api/ask":
            return self._ask_post()
        if parsed.path == "/api/arena/join":
            return self._arena_join_post()
        if parsed.path == "/api/arena/action":
            return self._arena_action_post()
        if parsed.path != "/__probe":
            return self._error(404, "Unknown endpoint")
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 64 * 1024:
            return self._error(400, "Bad probe length")
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except Exception:
            data = {"raw": raw.decode("utf-8", "replace")}
        try:
            os.makedirs(os.path.join(ROOT, "_probe"), exist_ok=True)
            stamp = time.strftime("%Y%m%d-%H%M%S")
            filename = "probe-%s.json" % stamp
            with open(os.path.join(ROOT, "_probe", filename), "w", encoding="utf-8") as fh:
                json.dump(data, fh, ensure_ascii=False, indent=2)
            with open(os.path.join(ROOT, "_probe", "latest.json"), "w", encoding="utf-8") as fh:
                json.dump(data, fh, ensure_ascii=False, indent=2)
        except OSError as exc:
            return self._error(500, "Write failed: %s" % exc)
        self.send_response(204)
        self._cors()
        self.send_header("Content-Length", "0")
        self.end_headers()
        self._log(204, "/__probe")

    def _quiz_post(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 16384:
            return self._send_json({"ok": False, "error": "bad request"}, 400)
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except ValueError:
            return self._send_json({"ok": False, "error": "bad json"}, 400)
        try:
            subject = int(data.get("subject", 1))
        except (TypeError, ValueError):
            subject = 1
        if subject not in (1, 4):
            subject = 1
        try:
            count = int(data.get("count", 5))
        except (TypeError, ValueError):
            count = 5
        count = max(3, min(10, count))
        exclude = data.get("exclude")
        if not isinstance(exclude, list):
            exclude = []
        exclude = [str(x)[:160] for x in exclude[:60]]
        try:
            questions, source = generate_quiz(subject, count, exclude)
        except RuntimeError as exc:
            self._log(502, "/api/quiz: %s" % str(exc)[:120])
            return self._send_json({"ok": False, "error": str(exc)}, 502)
        self._send_json({"ok": True, "source": source, "questions": questions}, 200)
        self._log(200, "/api/quiz subject=%d n=%d (%s)" % (subject, count, source))

    def _knowledge_post(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 4096:
            return self._send_json({"ok": False, "error": "bad request"}, 400)
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except ValueError:
            return self._send_json({"ok": False, "error": "bad json"}, 400)
        try:
            count = int(data.get("count", 8))
        except (TypeError, ValueError):
            count = 8
        count = max(3, min(12, count))
        try:
            points, source = generate_knowledge(count)
        except RuntimeError as exc:
            self._log(502, "/api/knowledge: %s" % str(exc)[:120])
            return self._send_json({"ok": False, "error": str(exc)}, 502)
        self._send_json({"ok": True, "source": source, "points": points}, 200)
        self._log(200, "/api/knowledge n=%d (%s)" % (count, source))

    def _ask_post(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > 16384:
            return self._send_json({"ok": False, "error": "bad request"}, 400)
        raw = self.rfile.read(length)
        try:
            data = json.loads(raw.decode("utf-8"))
        except ValueError:
            return self._send_json({"ok": False, "error": "bad json"}, 400)
        try:
            answer = ask_coach(data.get("messages"))
        except RuntimeError as exc:
            self._log(502, "/api/ask: %s" % str(exc)[:120])
            return self._send_json({"ok": False, "error": str(exc)}, 502)
        self._send_json({"ok": True, "answer": answer}, 200)
        self._log(200, "/api/ask")

    def _read_json_body(self, limit):
        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > limit:
            return None
        try:
            return json.loads(self.rfile.read(length).decode("utf-8"))
        except ValueError:
            return None

    def _arena_join_post(self):
        data = self._read_json_body(2048)
        if data is None:
            return self._send_json({"ok": False, "error": "bad request"}, 400)
        try:
            pid, state = arena_join(data.get("name"))
        except RuntimeError as exc:
            return self._send_json({"ok": False, "error": str(exc)}, 409)
        self._send_json({"ok": True, "id": pid, "state": state}, 200)
        self._log(200, "/api/arena/join")

    def _arena_action_post(self):
        data = self._read_json_body(4096)
        if data is None:
            return self._send_json({"ok": False, "error": "bad request"}, 400)
        try:
            state = arena_action(data.get("id"), data.get("type"), data.get("choice"))
        except RuntimeError as exc:
            return self._send_json({"ok": False, "error": str(exc)}, 200)
        if state is None:
            self._send_json({"ok": True}, 200)
        else:
            self._send_json({"ok": True, "state": state}, 200)

    def _send_json(self, obj, status):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(body, "application/json; charset=utf-8", status=status, gzip_ok=False)

    def _probe_latest(self):
        target = os.path.join(ROOT, "_probe", "latest.json")
        if not os.path.isfile(target):
            return self._error(404, "No probe yet")
        with open(target, "rb") as fh:
            body = fh.read()
        self._send_bytes(body, "application/json; charset=utf-8", cache="no-store", gzip_ok=False)


def main():
    global ROOT, PORT, BIND
    parser = argparse.ArgumentParser()
    parser.add_argument("--port", type=int, default=PORT)
    parser.add_argument("--bind", default=BIND)
    parser.add_argument("--root", default=ROOT)
    args = parser.parse_args()
    ROOT = os.path.abspath(args.root)
    PORT = args.port
    BIND = args.bind

    if not os.path.isdir(ROOT):
        sys.stderr.write("Root not found: %s\n" % ROOT)
        sys.exit(1)

    httpd = ThreadingHTTPServer((BIND, PORT), Handler)
    httpd.daemon_threads = True
    sys.stdout.write("DuoDuo 3D server\n  root: %s\n  url:  http://%s:%d/\n" % (
        ROOT, "127.0.0.1" if BIND == "0.0.0.0" else BIND, PORT))
    if BIND == "0.0.0.0":
        sys.stdout.write("  LAN:  http://<this-machine-lan-ip>:%d/\n" % PORT)
    sys.stdout.write("Ctrl+C to stop\n")
    sys.stdout.flush()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        sys.stdout.write("\nstopped\n")


if __name__ == "__main__":
    main()
