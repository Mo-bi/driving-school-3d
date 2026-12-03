# 周周·多多驾校 · 门店 3D 参观

一个无构建步骤的 three.js 静态站点：门店坐落在一座营地浮岛上，木屋外壳包着原来的玻璃店面；
走进去参观、推开玻璃门，就到门口的练车场开教练车。岛上有松林、帐篷、篝火、木屋和湖畔码头，
西侧营地可以自由走过去，东侧的学习小屋能刷科目一/科目四（DeepSeek 出题，答对攒积分），
小屋北墙会实时显示积分榜前 5 名。首页可以直接点「直接刷题」或「看理论笔记」，不用先走路找小屋。
按 `V` 可随时回到高空俯瞰全岛。岛上有一圈「知识跑道」，路面上方悬浮着金币，每枚金币挂着一条
科一/科四知识点；开车或走路靠近就能吃掉，收进「金币知识本」复习，本地会记住已经生成过的知识点。
营地里有会跟着你跑、会踩奶步的小猫（真实猫叫），学习小屋屋顶停着一只雪鸮，天上有一只白鸽盘旋。
> 性能说明：门店老电脑（Intel HD）掉帧，猫咪和屋顶雪鸮目前已停用（模型也不再下载），白鸽保留。
> 恢复方式：取消 `js/main.js` 里 `createCat` 与 `cat.update` 的注释、`vendor/gltf/setup.js` 里 cat/owl 的
> `Promise.resolve(null)` 占位、以及 `js/birds.js` 里的 `buildPerchedOwl(scene)` 注释；`index.html`
> 里重新引入 `js/cat.js` 即可。
另有一页独立的「科一科四核心速记」，手机上直接看不刷题，页面里可以直接问周周教练（AI）。
还有「刷题擂台」：局域网内 2–8 台电脑同房间抢答，先答对的人拿分，适合两台 Win7 对刷。
每局开赛前由 DeepSeek 生成新题并自动加入本地题库，题库最多 500 道；AI 不可用时直接用本地题库不重复抽取。
主要运行环境是门店 2 号机的 Windows 7 + Edge 106，同时兼容手机。

## 访问地址

- 3D 门店（局域网）：`http://<1号机局域网IP>:8080/`
- 科一科四速记（手机/其它电脑）：`http://<1号机局域网IP>:8080/notes`　也可用 `/notes.html`
- 刷题擂台（两台电脑各开一页）：`http://<1号机局域网IP>:8080/arena.html`
- 开发机（Mac）：`./serve.sh` 后访问 <http://127.0.0.1:4173/>，速记页 <http://127.0.0.1:4173/notes>，擂台 <http://127.0.0.1:4173/arena.html>
- 调试参数：`?hud=1` 显示帧率/GPU/绘制统计，`?mobile=1` 强制触屏 UI，`?quality=low|balanced|high` 强制画质档。

## 操作

| 场景 | 按键 |
| --- | --- |
| 走路 | `W A S D` / 方向键，`Shift` 奔跑 |
| 视角 | 鼠标拖动 / 单指滑动；`C` 切换第一/第三人称 |
| 互动 | `E` 推门 / 上车 / 下车 / 在学习小屋开始刷题 |
| 开车 | `W` 油门，`S` 刹车/倒车，`A D` 转向，`Space` 手刹 |
| 开车视角 | `C` 近景追尾 → 远景追尾 → 车头视角 |
| 高空俯瞰 | `V` 进入/返回；拖动旋转，滚轮缩放 |
| 其他 | `H` 鸣笛，`M` 静音，`Esc` 暂停 |

手机：左下摇杆移动（开车时上下油门/刹车、左右转向），右侧拖动转视角，右下「视角」按钮切换镜头。
鼠标：走路/开车时左下角会出现「▲ ◀ 互动 ▶ ▼」方向盘，点住方向移动或转向，
点「互动」开门、上下车、开始刷题；也可以直接点屏幕底部的操作提示条。
竖屏打开会提示横屏；手机系统不旋转时点「强制横屏进入」，页面会把整个 3D 界面旋转 90°，
触控方向会自动换算，顶栏「退出横屏」可切回竖屏。

## 刷题擂台（局域网双人抢答）

两台电脑（或手机）打开同一个 `/arena.html`，各起一个名字，全部点「准备开始」后自动开局：

- 每局 10 道科一/科四单选题。人工题在 `assets/data/arena-questions.json`
  （可自行增删，格式 `{"s","q","o":[4],"a":0-3,"e":"解析"}`）。
- **AI 出题**：进入大厅后服务端在后台调用 DeepSeek 生成 12 道新题，校验后加入
  `assets/data/arena-generated.json`（运行时文件，已 gitignore，不会进仓库）。
  开局优先用这批新题；生成需要几秒，若还没准备好会显示「AI 正在出新题…」，最多等 10 秒，
  来不及就先用现有题库开赛。AI 生成题会自动打乱选项顺序，避免正确答案总在 A。
- **题库上限 500 道**：人工题 + AI 题合计最多 500 道；满 500 后不再新增，直接用题库轮换。
  删除 `arena-generated.json` 即可清空 AI 题（人工题库不受影响）。
- **不重复抽取**：按「最近最少使用」轮换，新生成的 AI 题优先上场；连续两局不重题，
  题库越大重复间隔越长。AI 不可用（无 Key、断网、超时、返回无效题）时自动回退本地题库。
- 每题 15 秒，答对 +1 题；**第一个答对的人拿分**，本题立即揭晓并进入解析。
- 答错不扣分，但本题不能再改；全员都答错或超时则本题作废，无人得分。
- 每局第一名累计 1 个胜局；结果页同时显示「本局赢题榜」和「擂台总榜（胜局）」。同分按累计答题用时排名。
- 答对、答错、最终胜出都有合成提示音，右上角「音效」可一键静音（记住本机选择）。
- 最多 8 人；有人中途离开会自动回到大厅；页面每 0.45 秒同步一次，掉线重连会尝试恢复座位。
- 服务端状态在内存里，`serve.py` 重启后房间清空。计时与判分都在服务端，客户端改时间没有用。
- AI 生成题仅作练习，最终以驾考宝典/车管所题库为准。设置环境变量 `ARENA_AI=0` 可关闭擂台 AI 出题。

接口（都是同源 HTTP，无第三方依赖）：

| 接口 | 说明 |
| --- | --- |
| `POST /api/arena/join` | `{"name":"小王"}` → `{"ok":true,"id":"p12345","state":{...}}` |
| `GET /api/arena/state?id=...` | 轮询房间状态；服务端会据此续命 |
| `POST /api/arena/action` | `{"id","type":"ready\|unready\|leave"}` 或 `{"id","type":"answer","choice":0-3}` |

## 目录

```
index.html            页面骨架、导入表、脚本顺序
notes.html            科一科四可视化速记（独立页面，可打印/存 PDF）
arena.html            刷题擂台（局域网抢答，独立页面）
assets/data/arena-questions.json  擂台人工题库（30 道科一/科四高频题）
assets/data/arena-generated.json  AI 生成的擂台题（运行时自动维护，已 gitignore，最多 500 道合计）
css/arena.css         擂台页面样式
js/arena.js           擂台客户端（轮询、答题、准备、排名）
css/style.css         桌面/移动端 UI
js/config.js          尺寸、配色、热点、漫游路径、车辆参数
js/core.js            渲染器、自适应画质、GPU 检测
js/world.js           门店壳体、玻璃门
js/props.js           模拟器、前台、沙发等
js/exterior.js        练车场、锥桶、围栏、GLB 教练车
js/studyhut.js        学习小屋（木屋、黑板、触发区）
js/track.js           环岛知识跑道、路灯、护栏
js/coins.js           金币知识点、悬浮标签、吃掉判定
js/knowledge.js       金币知识本、localStorage、AI 知识点池
js/knowledge-data.js  47 条本地知识兜底
js/cat.js             小猫跟随、程序化四腿步态、猫叫
js/birds.js           盘旋白鸽与屋顶雪鸮
js/study.js           姓名/积分、DeepSeek 刷题面板、本地题库兜底
js/player.js          角色控制与 GLB 动画
js/vehicle.js         驾驶物理、镜头、Web Audio 音效（含真实猫叫）
js/tour.js            自动导览
js/hotspots.js        热点标签
js/ui.js              加载层、HUD、触屏控件
js/main.js            启动、构建流程、状态机
vendor/three.min.js   three r160 UMD
vendor/three-shim.js  ES module shim（供 GLTFLoader 复用 UMD 的 THREE）
vendor/gltf/          官方 GLTFLoader r160
assets/models/        人物、教练车、营地、猫、雪鸮 GLB（来源见 CREDITS.md）
assets/audio/         猫叫 MP3（来源见 CREDITS.md）
assets/photos/        热点照片
serve.py              开发/生产共用静态服务器
deploy/               1 号机/2 号机部署脚本
```

## 接手开发

- 架构、擂台状态机、AI 出题流水线、部署与排障：见 `HANDOVER.md`。
- 擂台自动化测试：见 `tests/README.md`。

## 本地开发

```bash
cd driving-school-3d
./serve.sh                 # 0.0.0.0:4173，Mac 与同局域网 Win7 都可访问
```

改完先在 Mac 上看 `?hud=1`，再用 2 号机 Edge 打开 `http://<Mac 局域网 IP>:4173/?hud=1` 做真实 GPU 验收。

学习小屋的题目由服务器代理调用 DeepSeek。开发机可以设置环境变量：

```bash
DEEPSEEK_KEY_FILE=/path/to/deepseek.key ./serve.sh
# 或 DEEPSEEK_API_KEY=sk-...
```

API Key 不要写进 `index.html` / `js`，浏览器永远拿不到。没有 Key 或网络不可用时，
前端会自动切到内置的本地题库，刷题和积分不受影响；刷题擂台的 AI 出题也会自动回退本地题库。

## 部署到 1 号机（局域网服务器）

目录：`D:\sites\driving-school-3d`；便携 Python：`D:\sites\_runtime\python38`。

```cmd
D:\sites\_runtime\python38\python.exe -u serve.py --port 8080 --root D:\sites\driving-school-3d
```

已配置计划任务 `DS3D-Server`（开机启动，SYSTEM），执行 `D:\sites\start-server.cmd`，日志写到
`D:\sites\server.log`。防火墙已放行 8080。DeepSeek Key 放在站点目录之外的
`D:\sites\_config\deepseek.key`，由 `serve.py` 的 `/api/quiz` 读取，静态目录里没有 Key。

部署脚本在 `deploy/`：

- `deploy/start-server.cmd`
- `deploy/install-task.cmd`
- `deploy/kiosk-edge.cmd`（可选全屏启动，默认不要加开机自启）

## 2 号机

桌面快捷方式「周周·多多驾校 3D门店」指向 Edge：

```
"C:\Program Files\Edge\App\msedge.exe" --new-window "http://<1号机局域网IP>:8080/"
```

默认不写开机自启、不自动全屏。需要门店常驻全屏时，再确认后使用 `deploy/kiosk-edge.cmd`。

> 不要改动 2 号机的驾考宝典、微信输入法、腾讯 QQ；也不要取消 1 号机 `D:\Downloads` 的免密共享。

## 模型与素材

教练车换成门店提供的 `1980s-sports-car.glb`（红色 80 年代跑车），四个车轮独立转向/滚动，
按要求车身不贴任何文字；
人物换成门店提供的 `child-rigged.glb`（背书包的小孩），带骨骼与 `walk` / `run` 两段动画，归一化到 1.4m；
`js/player.js` 在走路/奔跑时切换动画并调速，静止时停在行走片段的首帧。
为了照顾 Win7 的 Intel 核显，模型在本机做过焊接/减面、贴图缩到 1024，并在加载时把 PBR
材质换成 Lambert 材质。营地部分使用 Polyfork「Campground & Lake」低模套件，地形在
`js/camp.js` 里重新整平并切出南岸湖坡。来源与许可证见 `assets/models/CREDITS.md`。

## 性能

- 目标机：Win7 / Pentium G2020 / Intel HD Graphics / 1920×1080。
- Win7 Edge 106 实测（2026-12-03，balanced ×0.68，1920×1080 输出）：
  - 标题环视：约 55fps，38 draw calls，79.9k 三角形；
  - 步行到营地：约 42fps，30 draw calls，148.5k 三角形；
  - 练车驾驶：约 55fps，57 draw calls，81.2k 三角形；
  - 高空俯瞰：约 54fps，87 draw calls，82.0k 三角形；
  - 学习小屋刷题：约 33fps（DOM 面板 + 冻结场景），37 draw calls，149.1k 三角形。
- 全场景约 16 万三角形（人物约 7.8 万、营地合并为 2 个网格），首屏载入约 5 MB 人物 GLB。
- 学习小屋的答题面板去掉了全屏模糊（`backdrop-filter`）——Win7 核显上会明显掉帧。
- 自适应画质：像素预算 + GPU 检测 + 低帧率降档；Intel GPU 自动封顶在 `balanced`，数字键/按钮可手动切档。
- 不启用实时阴影和后处理；静态几何合并；远处湖岸用雾隐藏边缘。

## 内容口径

价格按门店海报标注「以门店最新公示为准」。联系电话 186-8929-0845 与微信二维码来自门店提供的「店主在附近」牌子照片，现已做成门贴直接贴在 3D 玻璃门左侧固定玻璃上；地址和营业时间未提供，不编造。
