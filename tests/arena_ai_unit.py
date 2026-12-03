"""Offline unit tests for the arena AI question pipeline.

No server, no network and no DeepSeek key are required: ``_deepseek_chat`` is
monkeypatched with fake batches. Run from the repo root:

    python3 tests/arena_ai_unit.py
"""
import json, os, sys, tempfile, threading, time
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)
import serve

# The pipeline checks for a configured key before starting a worker. These
# tests never call the network, so a dummy key keeps them machine-independent.
serve._quiz_key = lambda: "offline-unit-test"

TMP = tempfile.mkdtemp(prefix='arena-ai-')
serve.ARENA_GENERATED_PATH = os.path.join(TMP, 'arena-generated.json')

def reset_room():
    serve.ARENA.update({
        "players": {}, "phase": "lobby", "questions": [], "qIndex": -1,
        "qStart": 0.0, "deadline": 0.0, "countdownUntil": 0.0,
        "revealUntil": 0.0, "prepareStarted": 0.0, "answers": {},
        "winner": None, "lastResult": None, "matchNo": 0,
        "matchWinner": None, "recentQuestions": [], "notice": "",
    })
    serve.ARENA_AI_BUSY = False
    serve.ARENA_AI_ERROR = ""

def load_fresh():
    serve.ARENA_BANK = []
    return serve._arena_load_bank()

def clear_generated():
    serve.ARENA_BANK = []
    if os.path.exists(serve.ARENA_GENERATED_PATH):
        os.remove(serve.ARENA_GENERATED_PATH)

def two_ready():
    now = time.time()
    serve.ARENA["players"] = {
        "p1": {"id": "p1", "name": "甲", "lastSeen": now, "ready": True,
               "score": 0, "totalMs": 0, "matchWins": 0},
        "p2": {"id": "p2", "name": "乙", "lastSeen": now, "ready": True,
               "score": 0, "totalMs": 0, "matchWins": 0},
    }
    return now

def wait_until(fn, timeout=8):
    end = time.time() + timeout
    while time.time() < end:
        if fn():
            return True
        time.sleep(0.02)
    return False

def fake_batch(n, tag, delay=0.0):
    def f(messages, **kwargs):
        if delay:
            time.sleep(delay)
        qs = []
        for i in range(n):
            qs.append({
                "s": 4 if i % 2 else 1,
                "q": "AI测试题目%s第%d题，关于安全驾驶的说法正确的是什么？" % (tag, i),
                "o": ["选项一%d" % i, "选项二%d" % i, "选项三%d" % i, "选项四%d" % i],
                "a": i % 4,
                "e": "这是第 %d 题的解析，用于检查解析字段是否正常保存。" % i,
            })
        return json.dumps({"questions": qs}, ensure_ascii=False)
    return f

# 1. load curated
bank = load_fresh()
assert len(bank) == 30, len(bank)
assert all(x["source"] == "curated" for x in bank)
print("1 curated bank OK", len(bank))

# 2. first match waits for AI, then uses 10 AI questions and persists 12
reset_room()
served = []
release = threading.Event()
batch_counter = [0]
def blocking(messages, **kwargs):
    release.wait(5)
    batch_counter[0] += 1
    text = fake_batch(12, "A%d" % batch_counter[0])(messages, **kwargs)
    served.append(text)
    return text
serve._deepseek_chat = blocking
now = two_ready()
serve._arena_maybe_start(now)
assert serve.ARENA["phase"] == "preparing", serve.ARENA["phase"]
assert serve.ARENA_AI_BUSY
release.set()
assert wait_until(lambda: serve.ARENA["phase"] == "countdown"), serve.ARENA["phase"]
assert serve.ARENA_AI_BUSY is False
assert len(serve.ARENA["questions"]) == 10
assert len(serve._arena_unused_ai()) + len(serve.ARENA["recentQuestions"]) >= 10
assert all(x["q"].startswith("AI测试题目A") for x in serve.ARENA["questions"]), serve.ARENA["questions"][0]["q"]
assert len(load_fresh()) >= 42, len(serve.ARENA_BANK)
assert os.path.exists(serve.ARENA_GENERATED_PATH)
saved = json.load(open(serve.ARENA_GENERATED_PATH, encoding='utf-8'))
assert len(saved["questions"]) >= 12, len(saved["questions"])
print("2 preparing -> AI match OK", len(serve.ARENA_BANK), "bank")

# let the refill triggered at match start finish
assert wait_until(lambda: not serve.ARENA_AI_BUSY), "refill stuck"
print("   refill done, unused AI:", len(serve._arena_unused_ai()))

# 3. next match starts at once with a fresh AI batch and no overlap
first = set(x["q"] for x in serve.ARENA["questions"])
serve._arena_reset_lobby()
now = two_ready()
serve._arena_maybe_start(now)
assert serve.ARENA["phase"] == "countdown", serve.ARENA["phase"]
second = set(x["q"] for x in serve.ARENA["questions"])
assert len(second) == 10
assert not (first & second), (len(first & second), sorted(first & second)[:2])
assert all(x["q"].startswith("AI测试题目") for x in serve.ARENA["questions"])
print("3 second AI match, overlap", len(first & second), "OK")
assert wait_until(lambda: not serve.ARENA_AI_BUSY), "second refill stuck"

# 4. offline fallback: error worker starts local immediately
reset_room()
clear_generated()
def broken(messages, **kwargs):
    raise RuntimeError("offline test")
serve._deepseek_chat = broken
now = two_ready()
serve._arena_maybe_start(now)
assert wait_until(lambda: serve.ARENA["phase"] == "countdown", 3), serve.ARENA["phase"]
assert len(serve.ARENA["questions"]) == 10
assert "本地题库" in serve.ARENA["notice"], serve.ARENA["notice"]
assert all(x["q"] in set(y["q"] for y in load_fresh()) for x in serve.ARENA["questions"])
assert wait_until(lambda: not serve.ARENA_AI_BUSY), "broken refill stuck"
print("4 offline fallback OK:", serve.ARENA["notice"])

# 5. timeout fallback while a slow worker is still running
reset_room()
clear_generated()
gate = threading.Event()
def slow(messages, **kwargs):
    gate.wait(10)
    return fake_batch(12, "S")(messages, **kwargs)
serve._deepseek_chat = slow
now = two_ready()
serve._arena_maybe_start(now)
assert serve.ARENA["phase"] == "preparing", serve.ARENA["phase"]
serve._arena_tick(serve.ARENA["prepareStarted"] + serve.ARENA_AI_WAIT + 0.1)
assert serve.ARENA["phase"] == "countdown", serve.ARENA["phase"]
assert "超时" in serve.ARENA["notice"], serve.ARENA["notice"]
q_before = [x["q"] for x in serve.ARENA["questions"]]
gate.set()
assert wait_until(lambda: not serve.ARENA_AI_BUSY), "slow worker stuck"
assert serve.ARENA["phase"] == "countdown"
assert [x["q"] for x in serve.ARENA["questions"]] == q_before
print("5 timeout fallback OK:", serve.ARENA["notice"])

# 6. cap at 500
reset_room()
serve.ARENA_BANK = [
    {"q": "cap-Q-%d" % i, "o": ["a", "b", "c", "d"], "a": 0, "e": "x",
     "s": 1, "source": "curated"} for i in range(495)
]
items = [{"q": "cap-new-%d" % i, "o": ["a", "b", "c", "d"], "a": 0,
          "e": "x", "s": 1} for i in range(10)]
added = serve._arena_add_questions(items)
assert len(added) == 5, len(added)
assert len(serve.ARENA_BANK) == 500
assert serve._arena_ai_maybe_refill() is False
print("6 bank cap OK", len(serve.ARENA_BANK))

# 7. persistence reload
serve.ARENA_BANK = []
reloaded = serve._arena_load_bank()
assert any(x["source"] == "ai" and x["q"].startswith("cap-new-") for x in reloaded), "persisted AI missing"
assert sum(1 for x in reloaded if x["source"] == "ai") == 5
print("7 persistence OK", len(reloaded), "bank")

# 8. AI refill during lobby does not start a match
reset_room()
load_fresh()
serve._deepseek_chat = fake_batch(12, "Lobby")
serve.ARENA["players"] = {"p1": {"id": "p1", "name": "甲", "lastSeen": time.time(),
                                 "ready": False, "score": 0, "totalMs": 0, "matchWins": 0}}
assert serve._arena_ai_maybe_refill() is True
assert wait_until(lambda: not serve.ARENA_AI_BUSY)
assert serve.ARENA["phase"] == "lobby"
assert len(serve._arena_unused_ai()) >= 12
print("8 lobby refill OK", len(serve._arena_unused_ai()))

print("ALL ARENA AI TESTS OK")
