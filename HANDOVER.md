# 接手说明 — 周周·多多驾校 3D 门店

最后更新：2026-12-03
仓库：`Mo-bi/driving-school-3d`（public）
最新提交以 `git log -1` 为准；AI 擂台功能的主要提交是 `8fdcd1a`。

> 本文件是公开仓库里的技术交接。**本机的真实 IP、SSH Key、生产题库数量和临时端口**
> 写在同目录的 `HANDOVER.local.md`（已 gitignore，不会进公开仓库）。接手时先读它。
> 如果你不在那台开发机上，请向项目负责人索取访问信息；公开仓库里不写内网地址和密钥。

## 0. 一句话

无构建的 three.js 静态站 + 单文件 Python 服务器：门店 3D 参观、科一科四速记、
局域网刷题擂台。当前最新功能是擂台 AI 出题——后台生成、自动入库、上限 500 道，
AI 不可用时回退本地题库不重复抽取。

## 1. 运行拓扑

| 角色 | 说明 |
| --- | --- |
| 1 号机 | Win7 常开文件服务器。站点在 `D:\sites\driving-school-3d`，便携 Python 3.8.10 在 `D:\sites\_runtime\python38`，计划任务 `DS3D-Server` 开机启动，端口 8080。 |
| 2 号机 | 门店 Win7 电脑，Edge 106，打开 `http://<1号机局域网IP>:8080/`。 |
| 手机/其它电脑 | 同局域网访问 `/notes.html`（速记）或 `/arena.html`（擂台）。 |
| 开发机 | Mac。`./serve.sh` 绑定 `0.0.0.0:4173`，Win7 可直接访问 `http://<Mac局域网IP>:4173/` 做真机验收。 |

所有页面必须通过 HTTP 访问，不要用 `file://`（纹理、fetch、字体在 Windows 上会被拦）。

## 2. 代码地图

| 文件 | 作用 |
| --- | --- |
| `index.html` | 3D 门店页面骨架、脚本顺序 |
| `notes.html` | 科一科四速记（独立页面，可打印） |
| `arena.html` | 刷题擂台（独立页面） |
| `serve.py` | 开发/生产共用静态服务器 + DeepSeek 代理 + 擂台服务端 |
| `js/arena.js` | 擂台客户端：轮询、答题、准备、音效、排名 |
| `css/arena.css` | 擂台样式（Win7 Edge 106 兼容） |
| `assets/data/arena-questions.json` | 人工擂台题库（30 道） |
| `assets/data/arena-generated.json` | **运行时** AI 题库，自动生成，已 gitignore |
| `js/config.js`、`core.js`、`world.js`… | 3D 场景、车辆、角色、金币知识跑道等 |
| `deploy/start-server.cmd` | 1 号机启动命令 |
| `deploy/install-task.cmd` | 创建 `DS3D-Server` 计划任务 |
| `deploy/kiosk-edge.cmd` | 可选全屏启动器（默认不要开机自启） |
| `tests/` | 擂台自动化测试，见 `tests/README.md` |
| `HANDOVER.local.md` | 本机真实运维信息（gitignored） |

技术路线：three.js r160 UMD 全局 `THREE`，经典 `<script>`，无 npm、无打包、无构建。
改 JS/CSS 后在 `arena.html` 里把 `?v=` 版本号加一，避免 Win7 Edge 缓存旧文件。

## 3. 刷题擂台

### 状态机

```
lobby → preparing → countdown → question → reveal → finished
```

- 服务端权威计时与判分；客户端约 450ms 轮询一次。
- 2–8 人，全员准备后开局；每局 10 题，每题 15 秒，揭晓 5 秒，倒计时 3 秒。
- **第一个答对的人拿分**，本题立即揭晓；答错不扣分但不能改。
- 每局第一名累计 1 个胜局；同分按累计答题用时排名。
- 答对/答错/最终胜出用 Web Audio 合成音效，不依赖音频文件；右上角可静音并记住本机选择。
- 玩家 15 秒无轮询会被清理；如果比赛中断线到不足 2 人，自动回大厅。
- 所有状态在内存里；`serve.py` 重启后房间清空（AI 题库文件保留）。

### AI 出题流水线

关键代码都在 `serve.py` 的 `# ---------------- LAN quiz arena` 段。

| 常量 | 值 | 说明 |
| --- | --- | --- |
| `ARENA_BANK_MAX` | 500 | 人工题 + AI 题合计上限 |
| `ARENA_AI_BATCH` | 12 | 每次后台生成的目标题数（校验后可能少几道） |
| `ARENA_AI_WAIT` | 10 秒 | 开赛时等 AI 备题的上限 |
| `ARENA_AI_TIMEOUT` | 30 秒 | 单次 DeepSeek 请求超时 |

流程：

1. 玩家加入大厅时触发 `_arena_ai_maybe_refill()`：如果未使用的 AI 题不足 12 道，
   启动一个后台线程调用 DeepSeek，生成一批新题。
2. `_arena_clean_ai()` 校验：必须 4 个不重复选项、答案下标 0–3、题干/选项长度合理、
   过滤「以上都是」类选项、按规范化题干去重；**生成时打乱选项顺序**，避免答案总在 A。
3. 通过校验的题写入 `assets/data/arena-generated.json`，同时进入内存题库。
   该文件是运行时数据，已 gitignore；删除即可清空 AI 题（人工题不受影响）。
4. 开赛时：
   - 如果有 ≥10 道未使用的 AI 题，直接开局并优先抽这些题；
   - 否则进入 `preparing`，显示「AI 正在出新题…」，最多等 `ARENA_AI_WAIT` 秒；
     后台生成完成会立即开局；超时或失败则用现有题库（AI 旧题 + 人工题）开局。
5. 抽题按「最近最少使用」轮换（`recentQuestions`），本局内不重复，连续两局不重题；
   题库越大，重复间隔越长。
6. 题库满 500 后不再新增，继续用本地题库轮换。没有淘汰旧 AI 题的逻辑。
7. 没有 Key、断网、超时、返回无效题时，全部自动回退本地题库，不会卡住房间。

注意：AI 是「后台提前备题」而不是每局临时阻塞生成。有备题时比赛直接开始，
生成发生在上一局进行中或大厅等待时，所以通常不需要等；这能避免每局干等十几秒。

### HTTP 接口

| 接口 | 说明 |
| --- | --- |
| `POST /api/arena/join` | `{"name":"小王"}` → `{"ok":true,"id":"p12345","state":{...}}` |
| `GET /api/arena/state?id=...` | 轮询房间状态；同时续命 |
| `POST /api/arena/action` | `{"id","type":"ready\|unready\|leave"}` 或 `{"id","type":"answer","choice":0-3}` |

`state.phase` 可能是 `lobby / preparing / countdown / question / reveal / finished`。
`state.bankSize` 是当前题库总数，客户端在大厅和结果页显示。

## 4. DeepSeek Key 与配置

- Key 只在服务端读取，浏览器永远拿不到。查找顺序（`_quiz_key()`）：
  1. `DEEPSEEK_API_KEY` 环境变量
  2. `DEEPSEEK_KEY_FILE` 指向的文件
  3. 站点目录上一级的 `_config/deepseek.key`（生产：`D:\sites\_config\deepseek.key`）
  4. 站点目录下的 `.deepseek.key`
- 本地开发可把 Key 放在 `driving-school-3d/../_config/deepseek.key`，或设置环境变量。
- 不要把 Key、`_config/`、`.deepseek.key` 提交进仓库，也不要在日志/聊天里回显。
- `ARENA_AI=0` 可以关闭擂台的新题生成（已有题库仍可用）。
- `DEEPSEEK_MODEL` 可覆盖模型，默认 `deepseek-chat`。
- AI 生成题仅供练习，最终以驾考宝典/车管所题库为准（页面和 README 已注明）。

## 5. 本地开发

```bash
cd driving-school-3d
./serve.sh                 # 0.0.0.0:4173，Mac 和同局域网 Win7 都能访问
```

- 3D 页面：`http://127.0.0.1:4173/?hud=1`（HUD 显示 FPS/GPU/draw calls）
- 速记：`http://127.0.0.1:4173/notes`
- 擂台：`http://127.0.0.1:4173/arena.html`
- Win7 真机：`http://<Mac局域网IP>:4173/?hud=1`，性能验收必须在 Win7 上做。
- 改 `js/arena.js` / `css/arena.css` 后把 `arena.html` 里的 `?v=` 加一。
- 源码全部 UTF-8；素材名用 ASCII 小写，Windows 不区分大小写。

## 6. 生产部署（1 号机）

目录：`D:\sites\driving-school-3d`；Python：`D:\sites\_runtime\python38\python.exe`；
计划任务：`DS3D-Server`；日志：`D:\sites\server.log`。

```bash
# 在开发机仓库根目录，按需拷贝改动文件（不要整目录覆盖运行时题库）
scp -i <win7-ssh-key> serve.py arena.html README.md .gitignore \
  Administrator@<1号机局域网IP>:D:/sites/driving-school-3d/
scp -i <win7-ssh-key> css/arena.css Administrator@<1号机局域网IP>:D:/sites/driving-school-3d/css/
scp -i <win7-ssh-key> js/arena.js Administrator@<1号机局域网IP>:D:/sites/driving-school-3d/js/

# 重启（先 end，任务偶尔会卡住）
ssh -i <win7-ssh-key> Administrator@<1号机局域网IP> \
  "cmd /c schtasks /end /tn DS3D-Server & schtasks /run /tn DS3D-Server"

# 验证
curl 'http://<1号机局域网IP>:8080/api/arena/state?id=none'
```

- `assets/data/arena-generated.json` 是生产运行时题库，**不要用本地文件覆盖它**；
  它会在比赛过程中自动增长。
- 查看日志（PowerShell 2.0 没有 `-Tail`）：
  ```powershell
  Get-Content D:\sites\server.log | Select-Object -Last 30
  ```
- 计划任务由 `deploy/install-task.cmd` 创建；启动脚本 `deploy/start-server.cmd`。
- 2 号机快捷方式默认只打开页面，**不要未经确认加开机自启/全屏 kiosk**。

## 7. 测试与验收

完整命令见 `tests/README.md`。四层：

1. `python3 tests/arena_ai_unit.py` — 离线单元测试，不消耗 API，覆盖 AI 流水线、
   回退、超时、500 上限、持久化、不重题。
2. `ARENA_BASE=... python3 tests/arena_http_smoke.py` — 双人 HTTP 打满一局，
   验证 AI 题被使用、10 题不重复、题库增长。
3. `ARENA_CDP=... ARENA_URL=... node tests/arena_ui_e2e.mjs` — 两标签页打两局，
   验证准备页、倒计时、答题、解析、音效开关、两个排行榜、再来一局。
4. `ARENA_CDP=... ARENA_URL=... node tests/arena_win7_smoke.mjs` — Win7 Edge 106
   短冒烟：准备页/第一题/正确揭晓/题库读取。

测试要求：Node 18+、Chromium CDP、房间为空（上一局结束后等 15 秒或重启服务）。
HTTP/UI 测试会消耗少量 DeepSeek 调用。截图默认写到 `/tmp/arena-shots/`。

交接时已验证：Mac Chrome 双人两局、1 号机生产环境 HTTP 全流程、
Win7 Edge 106 准备页与答题流程，均无 JS 错误。

## 8. 排障

| 症状 | 排查/处理 |
| --- | --- |
| 一直显示「AI 正在出新题…」然后回退本地 | 查 `D:\sites\server.log` 里的 `[arena] AI questions failed`；确认 Key 文件、网络、DeepSeek 余额；10 秒后会自动用本地题库，不会卡死。 |
| 题库不增长 | 题库已满 500；或 `ARENA_AI=0`；或没有 Key/网络；看日志是否有 `+N`。 |
| 加入时提示「擂台正在比赛」 | 有人正在玩；等结束或重启 `DS3D-Server`。 |
| 房间卡住/只剩一个玩家 | 关闭的标签页 15 秒后会被清理；急用可重启服务。 |
| 页面还是旧 JS/CSS | `arena.html` 的 `?v=` 没加一，或 Edge 缓存；强制刷新。 |
| 计划任务启动后没进程 | 先 `schtasks /end /tn DS3D-Server` 再 `/run`；看 `server.log` 和 `tasklist /fi "imagename eq python.exe"`。 |
| 写题库文件失败 | 检查 `assets/data` 写权限/杀毒软件；失败只影响持久化，内存里仍可用。 |
| 音效不响 | 浏览器要求首次点击后才能播放；先点「准备」/答题；右上角确认「音效 开」。 |
| AI 题答案看起来不对 | AI 仅供练习；以驾考宝典/车管所题库为准。可在 `arena-generated.json` 里删掉单题。 |

## 9. 红线与业务约束

- **2 号机驾考宝典**：不要卸载、不要删除其 AppData 数据。学员日常刷题核心软件。
- **2 号机微信输入法**：保留 `wetype_server.exe` / `wetype_renderer.exe`，不要杀打字主服务；
  只能按需控制 `wetype_update.exe` 更新器。
- **2 号机腾讯 QQ**：保留，不要与已卸载的 QQ 五笔混淆。
- **1 号机 `D:\Downloads` 共享**：手机/局域网免密传文件用，不要取消共享或改回密码保护。
- 不要未经确认给门店电脑加 kiosk 开机自启/全屏。
- 价格写「以门店最新公示为准」；电话/微信/地址不编造。
- 素材名 ASCII 小写；必须走 HTTP，不用 `file://`。
- DeepSeek Key 只在服务端；不要进客户端、仓库、截图或文档。
- 仓库是 public：不要提交 `_config/`、`.deepseek.key`、`arena-generated.json`、日志或本机运维文件。

## 10. 已知限制 / 可继续做的事

- `recentQuestions` 只在内存里，服务重启后轮换记录清空（AI 题库文件仍保留）。
- 题库满 500 后停止新增，不淘汰旧 AI 题；如果想持续换新，需要设计淘汰策略。
- 单房间、纯内存、无数据库；多房间/持久化排行需要另做。
- AI 题事实准确性无法完全保证；已有「仅供练习」提示。可加人工审核/举报。
- AI 生成不是每局强制阻塞调用，而是按未使用题量触发；这样避免每局等待，但成本/新鲜度
  需要根据门店实际使用量观察。常量都在 `serve.py` 顶部。
- 测试依赖本机 CDP 和 Node 18，没有接 CI。
- 可考虑：后台题库管理页、题目相似度去重、按科目/章节抽题、持久化 `recentQuestions`。

## 11. 接手检查清单

- [ ] 读 `HANDOVER.local.md`（真实 IP、SSH Key、当前题库数量、临时端口）。
- [ ] `git status` 干净；`git log -1` 确认版本。
- [ ] 生产 8080 可访问；房间为空；`bankSize` 正常。
- [ ] 服务端 Key 存在且未泄漏；不要在终端打印 Key。
- [ ] 跑 `python3 tests/arena_ai_unit.py`。
- [ ] 起本地服务，跑 HTTP smoke + UI E2E。
- [ ] 有 Win7 环境时跑 Win7 smoke；确认 Edge 106 无 JS 错误。
- [ ] 未改动 2 号机业务软件和 1 号机 Downloads 共享。
