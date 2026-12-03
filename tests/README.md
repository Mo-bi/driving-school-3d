# 刷题擂台测试

四个层次的测试，按从快到慢排列。除了单元测试，都需要先启动一个擂台服务
（本地 `./serve.sh` 或 1 号机生产服务）。

## 0. 准备

```bash
# 本地开发服务（0.0.0.0:4173）
./serve.sh

# 本地 Chrome 开一个 CDP 端口（示例；已有可复用）
# macOS：
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" \
  --headless=new --remote-debugging-port=9333 --user-data-dir=/tmp/chrome-ds3d about:blank
```

Node 需要 18+（测试脚本使用内置 `fetch`）。Python 用 3.8+。

## 1. 离线单元测试（秒级，不需要 Key/网络）

```bash
python3 tests/arena_ai_unit.py
```

覆盖：题库加载、AI 批次优先、连续两局不重题、AI 失败回退、出题超时回退、
500 道上限、持久化重载、大厅后台备题。用假的 `_deepseek_chat`，不会消耗 API。

## 2. HTTP 双人完整一局（约 1 分钟，消耗 AI）

```bash
ARENA_BASE=http://127.0.0.1:4173 python3 tests/arena_http_smoke.py
```

两个玩家加入、准备、打满 10 题（都选 A，谁先答对谁得分），检查：
本局 10 题不重复、至少一题来自 AI 题库、题库增长、服务端能取到
`assets/data/arena-generated.json`。结束时通过 API 让两个玩家离开。

目标服务必须启用 AI（配置了 Key）。房间必须为空；如果上一局刚结束，
等 15 秒让离线玩家被清理，或重启服务。

## 3. 浏览器双人两局 E2E（约 2 分钟，消耗 AI）

```bash
ARENA_CDP=http://127.0.0.1:9333 \
ARENA_URL=http://127.0.0.1:4173/arena.html?v=e2e \
node tests/arena_ui_e2e.mjs
```

两个标签页完整打两局（第二局验证「再来一局」），检查倒计时、答题、
解析、音效开关、本局榜、擂台总榜、AI 题库读取。题库从页面同源 HTTP 读取，
所以 AI 题也能找到正确答案。截图写在 `/tmp/arena-shots/`。

## 4. Win7 Edge 106 冒烟（约 15 秒，消耗 AI）

Win7 的 Edge 通过 CDP 暴露在 2 号机的 9222，本机通常用 SSH 隧道映射到 9223：

```bash
# 在开发机上（示例；<server-ip> 用浏览器能访问到的服务地址）
ARENA_CDP=http://127.0.0.1:9223 \
ARENA_URL=http://<server-ip>:4173/arena.html?v=win7 \
node tests/arena_win7_smoke.mjs
```

两个标签页加入、准备、打到第一题；如果 AI 还在准备会先检查
「AI 正在出新题…」页面；然后按题库里的正确答案作答，验证解析和
「抢答成功」。结束后通过 API 离场。

注意：`ARENA_URL` 必须是 **Win7 浏览器能访问到的地址**；Win7 上的
`127.0.0.1` 指向 Win7 自己，不是开发机。

## 清理

- 测试失败时可能留下标签页或房间里的玩家。关闭测试标签页，等 15 秒，
  或重启服务即可。
- 本地 AI 题库写在 `assets/data/arena-generated.json`（已 gitignore）。
  想从 30 道人工题重新开始，删除该文件并重启服务。
- 生产环境不要随意删除该文件；它会保留历次 AI 生成的题。
