# 老头乐（OldManHappy）· 多游戏在线大厅

基于 **Node.js + WebSocket** 的多人在线棋牌 / 桌游大厅。登录后进入「老头乐」主页，可选择 5 个游戏室：

**斗地主大厅 · 跳棋游戏室 · 拱猪厅 · 斗兽棋室 · 台球室**

每个游戏都有 6 个分厅，支持选桌入座、等待开局、补充人机、断线托管、实时语音与快捷语音。5 个游戏的对局画面均已接入**内嵌 Unity WebGL（C#）客户端**，由网页保留账号、大厅、HUD、手牌/按钮和语音，Unity 负责 3D 牌桌 / 棋盘 / 台球与对应交互；Unity 加载失败或超时会自动回退到网页 2D / Three.js 实现。

---

## 游戏一览

| 游戏室 | 大厅 × 桌 × 座位 | 人数 | 主要玩法 | Unity 内嵌内容 |
| --- | --- | --- | --- | --- |
| 斗地主大厅 | 6 厅 × 8 桌 × 3 座 | 1–3 人 + 人机 | 叫分 1/2/3 分、底牌、单张/对子/顺子/连对/飞机/三带/四带二/炸弹/王炸；炸弹与王炸翻倍、春天 / 反春再翻倍 | 透视 3D 牌桌、绒面/木质桌沿、3D 手牌；支持点击选牌、拖动连选、双击智能出牌、上滑出牌；三套牌桌主题 |
| 跳棋游戏室 | 6 厅 × 4 桌 × 6 座 | 2–6 人 | 星形六角跳棋棋盘（121 个孔位），相邻单步或连续跳过棋子，先把自己 10 颗棋子全部送入对面营地获胜 | 3D 俯视星形棋盘、6 色玻璃弹珠、选中/可走点提示、跳子动画 |
| 拱猪厅 | 6 厅 × 4 桌 × 4 座 | 2–4 人 | 拱猪 / 羊 / 变压器 / 红桃分牌；亮牌阶段可亮猪、羊、变压器、红桃 A 翻倍；多副牌/搭档式计分（2 人时每人各控两副牌） | 3D 椭圆绒面木框牌桌、各座位牌背牌堆、当前出牌座位高亮 |
| 斗兽棋室 | 6 厅 × 4 桌 × 2 座 | 2 人 | 7×9 棋盘，鼠猫狗狼豹虎狮象 8 级棋子；鼠吃象、狮虎跳河、鼠游水、陷阱与兽穴规则；先入对方兽穴或吃光对手获胜，240 步无吃子判和 | 3D 俯视棋盘、棋子、选中光圈、可走点提示与走子/吃子动画（棋盘来自生成贴图） |
| 台球室 | 6 厅 × 4 桌 × 2 座 | 2 人 | 简化中式八球：1–15 号球 + 白球；开放局首颗合法进球定球组，打完己方球再进 8 号球获胜；白球落袋 / 空杆 / 先碰错球犯规，犯规后自由球；开球进 8 号重摆 | 3D 俯视台球桌、球与球杆、瞄准辅助线、按住蓄力击球、自由球摆位、碰撞/落袋/犯规反馈 |

> 各棋桌 / 牌桌均为「入座 → 准备 → 补充人机并开局」流程：所有已入座真人准备后才能一键补人机；对局中离开或掉线自动转托管。

---

## 通用特性

- **老头乐主页**：未登录只显示登录/注册入口；登录后显示 5 个游戏室入口卡片，不显示名人姓名。斗地主卡片直接进入 3D 大厅，其余进入各自游戏室。
- **账号系统**：注册 / 登录 / 30 天 Token 自动登录；支持修改昵称、头像、角色语音。账号持久化到 `data/users.json`，密码使用 `scrypt` 加盐哈希，不保存明文。
- **大厅与分厅**：每个游戏 6 个分厅；支持 3D 大厅点击空椅入座、2D 桌台列表回退；跨厅入座会被服务端拒绝。
- **等级与撒币**：新账号 `Lv.1`、`10000` 撒币；每局按分数变化 ×100 结算，经验升级共 20 级；撒币低于 1000 自动补助到 1000。
- **实时语音聊天**：牌桌内「按住说话」（或按住 `V` 键）临时开麦，16kHz 单声道语音经现有 WebSocket 转发给同房间真人，不依赖 WebRTC / NAT / TURN；说话时座位显示「🎙 说话中」。浏览器要求 **HTTPS 或 localhost** 才能使用麦克风。
- **快捷语音与角色音色**：设置中可选 10 种地方口音角色（东北 / 天津 / 山东 / 邯郸 / 唐山男女声），每个角色 25 条独立语音；当前 `public/audio/voices/` 内置 AI 方言配音（非真人录音），可通过 `voice-raw/` + `tools/import-voices.mjs` 替换真人录音。
- **音效与音乐**：大厅 / 对局双背景音乐自动交叉淡入；各游戏均有操作音效（落子/吃子/跳子/出牌/碰撞/落袋/犯规/胜负等）并配合手机震动与弹窗提示。
- **桌面与手机**：PC 与手机浏览器均可使用；手机支持横屏 / 全屏适配、触摸操作；Unity WebGL 首次加载约 20–30 MB（浏览器会缓存到 IndexedDB）。
- **无障碍与设置**：大字模式、高对比、色盲友好、减少动效、自动夜间模式、音乐/音效开关、快捷语音开关。
- **稳定性**：服务端权威校验牌局与棋步；超时自动代打 / 托管；Unity 加载失败、WebGL 不可用或超时（45 秒）自动回退网页实现。

---

## 快速开始

环境要求：**Node.js 18+**（生产使用 Node.js 20 LTS）。运行已发布版本不需要安装 Unity。

```bash
npm install
npm start
```

打开 <http://localhost:3000>。首次使用请先注册账号。

```powershell
# Windows PowerShell 换端口
$env:PORT=8080; npm start

# 开发模式（改代码自动重启）
npm run dev
```

Chromium 系浏览器首次加载 Unity WebGL 会从 `public/unity/Build/` 下载约 24 MB 文件；仓库已包含构建产物，克隆后可直接运行。

### 数据目录

- 账号与 Token 保存在 `data/users.json`（已被 `.gitignore` 排除，不会提交到 Git）。
- 可用 `DDZ_DATA_DIR` 指定其他数据目录；部署升级时请保留该目录。

---

## Unity 客户端构建（修改 Unity 源码后使用）

- Unity 版本：**2022.3.62f1c1**，需安装 WebGL Build Support 模块；项目位于 `unity/GameClient/`。
- 需要 headless Chrome 重新生成贴图时运行 `node unity/gen_textures.mjs`（生成 `unity/GameClient/Assets/Resources/Tex/` 下的台球、跳棋、斗兽棋、斗地主、拱猪 PNG）。
- 构建并复制产物到网页目录：

```bash
node unity/build.cjs
# 可用环境变量 UNITY_EDITOR 指定 Unity.exe 路径
# 输出：public/unity/Build/ddz_unity.{data,framework.js,loader.js,wasm}
```

构建后建议递增缓存版本号（当前为 `v=100`）：

- `public/unity/index.html` 中 `dataUrl / frameworkUrl / codeUrl` 的查询参数；
- 各游戏模块中 `unity/index.html?v=...` 的查询参数。

**部署提示**：让 nginx 以 `application/wasm` 返回 `.wasm` 可避免浏览器回退到 ArrayBuffer 实例化（功能不受影响，只影响启动性能）。各游戏页面通过 `postMessage` 与 Unity 通信：

```text
页面 → iframe：{ source: 'ddzPage', data: JSON字符串 } → Unity Bootstrap.OnPageMessage(json)
Unity → 页面：Bridge.jslib 的 BridgeSend(json) → window message { source: 'ddzUnity', data: json }
```

Unity 端入口脚本：`unity/GameClient/Assets/Scripts/GameBootstrap.cs`，并按游戏拆分为 `BilliardsGame.cs`、`CheckersGame.cs`、`GongzhuGame.cs`、`DoushouGame.cs`、`DoudizhuGame.cs`（规则辅助 `BilliardsPhysics.cs`、`DoushouRules.cs` 等）。

---

## 目录结构

```text
.
├─ server/
│  ├─ index.js          # HTTP 静态服务 + WebSocket 路由 + 斗地主大厅/匹配 + 分厅
│  ├─ game.js           # 斗地主牌局状态机（发牌、叫分、出牌、结算、托管）
│  ├─ bot.js            # 斗地主机器人出牌与叫分策略
│  ├─ checkers.js       # 跳棋服务端（6 厅 × 4 桌 × 6 座）
│  ├─ gongzhu.js        # 拱猪服务端（6 厅 × 4 桌 × 4 座，2/3/4 人）
│  ├─ doushou.js        # 斗兽棋服务端（6 厅 × 4 桌 × 2 座）
│  ├─ billiards.js      # 台球服务端（6 厅 × 4 桌 × 2 座）
│  └─ users.js          # 账号、Token、等级、撒币、角色/头像持久化
├─ public/
│  ├─ index.html        # 老头乐主页、5 个游戏室、牌桌/棋盘、语音面板结构
│  ├─ style.css         # 大厅、各游戏、响应式、Unity iframe 与 HUD 样式
│  ├─ app.js            # 登录/大厅路由、斗地主流程、WebSocket、音效/语音入口
│  ├─ checkers.js       # 跳棋页面逻辑与 Unity 桥接（回退 SVG 棋盘）
│  ├─ doushou.js        # 斗兽棋页面逻辑与 Unity 桥接（回退 2D 棋盘）
│  ├─ gongzhu.js        # 拱猪页面逻辑与 Unity 桥接（手牌/亮牌/计分）
│  ├─ billiards.js      # 台球页面逻辑与 Unity 桥接（回退 Three.js 台球）
│  ├─ scene3d.js        # 斗地主旧 Three.js 3D 牌桌（Unity 失败时回退）
│  ├─ billiards3d.js    # 台球旧 Three.js 场景（回退）
│  ├─ hall3d.js         # 3D 大厅（点击空椅入座）
│  ├─ audio.js          # 双背景音乐、Web Audio 音效、动态张力
│  ├─ haptics.js        # 手机线性马达触觉反馈
│  ├─ voice.js          # 中文语音播报 / 快捷语音
│  ├─ rtc.js            # 按住说话语音采集与播放（WebSocket 转发）
│  ├─ shared/           # 前后端共用：斗地主规则、台球物理、角色、头像、等级
│  ├─ audio/            # pm01/pm02.mp3 与各角色语音 MP3
│  ├─ unity/
│  │  ├─ index.html     # Unity WebGL 宿主页（iframe 内加载）
│  │  ├─ Build/         # 预构建 Unity WebGL 产物
│  │  └─ Tex/           # 台球旧版回退贴图
│  └─ vendor/           # three.module.js（MIT）
├─ unity/
│  ├─ build.cjs         # Unity 批处理构建 WebGL 并复制到 public/unity/Build
│  ├─ gen_textures.mjs  # headless Chrome 生成各游戏棋盘/牌桌/卡牌贴图
│  └─ GameClient/       # Unity 工程（Assets 脚本/贴图/插件、ProjectSettings、Packages）
├─ test/                # 单元测试 + 各游戏协议端到端脚本
├─ tools/               # 语音台词生成 / 真人录音导入工具
├─ voice-raw/           # 真人录音待导入目录（按角色 id 分文件夹）
├─ package.json
└─ README.md
```

> Unity 的 `Library/`、`Temp/`、`Logs/`、`Build/`、`UserSettings/` 等生成目录、`node_modules/`、`data/` 均已写入 `.gitignore`。

---

## 测试

```bash
npm test                  # 规则/机器人/账号/斗兽棋/台球等单元测试
npm run sim               # 斗地主完整对局端到端
npm run sim:auto          # 斗地主全体托管自动叫分/出牌/结算
npm run sim:fill          # 斗地主等待补机器人
npm run sim:lobby         # 斗地主大厅/分厅/入座流程
npm run sim:checkers      # 跳棋：入座/准备/补人机/对局流程
npm run sim:gongzhu       # 拱猪：4 人/多局/亮牌/结算流程
npm run sim:doushou       # 斗兽棋：规则/对局/结算/重置流程
npm run sim:billiards     # 台球：物理/击球/犯规/结算/语音中继测试
# 针对已部署实例：WS_URL=wss://你的域名/ws npm run sim:remote
```

`npm test` 当前包含：`rules / trick / bot / profile / users / doushou / billiards` 测试。各 `sim:*` 脚本会临时启动本地服务并使用独立临时数据目录，不会污染 `data/`。

---

## 环境变量

| 变量 | 默认值 | 说明 |
| --- | --- | --- |
| `PORT` | `3000` | HTTP / WebSocket 监听端口 |
| `HOST` | 空（监听全部网卡） | 绑定地址，例如 `127.0.0.1` |
| `MATCH_FILL_MS` | `20000` | 匹配队列等待自动补机器人的毫秒数 |
| `DDZ_DATA_DIR` | `./data` | 账号数据目录 |
| `UNITY_EDITOR` | 本机 Unity 路径 | `unity/build.cjs` 使用的 Unity.exe |
| `WS_URL` | 远程测试地址 | `sim:remote` 使用的 WebSocket 地址（`ws://` / `wss://`） |

---

## 各游戏规则与计分

### 斗地主

- 3 个座位，3 人满桌；支持 1–3 名真人，所有真人准备后可补人机。
- 每人 17 张，留 3 张底牌；随机起手逆时针叫分（1/2/3 分，必须高于当前最高分；叫 3 分直接当地主）。三家都不叫重新发牌。
- 地主拿底牌共 20 张并先出牌；可出单张、对子、三张、三带一/二、顺子、连对、飞机、四带二、炸弹、王炸；跟牌需同牌型同张数且更大。
- 炸弹 / 王炸每次倍数 ×2；春天（农民一张未出）或反春（地主只出过一手）再 ×2。
- 地主胜：地主 `+2 × 底分 × 倍数`，两农民各 `-1 × 底分 × 倍数`；农民胜反之。撒币变化 = 牌局分数变化 × 100。
- 支持托管：自动叫分、自动出牌，结算后自动准备下一局；掉线也会自动转托管。

### 跳棋

- 6 个座位，2–6 人；每个座位对应一个颜色营地，目标营地为其对面营地。
- 棋子可沿相邻孔位走一步，或跳过相邻棋子落到同线下一空位，连续跳跃可连跳。
- 率先把 10 颗棋子全部送入对面营地的玩家获胜。

### 拱猪

- 4 个座位，2/3/4 人：4 人局每人 13 张共 52 张；3 人局去掉方块 2 共 51 张、每人 17 张；2 人局仍用 52 张，分成 4 副 13 张牌，每人各控两副牌并按对家搭档计分。
- 牌面分值：猪 `♠Q` -100、羊 `♦J` +100、变压器 `♣10` 使本副牌分值 ×2；红桃按牌面扣分（如红桃 A -50、K -40、Q -30、J -20、5–10 各 -10，2–4 分值 0；2 人局中红桃 2–4 也 -10）。收齐全部红桃、猪、羊、变压器有「全收」特殊计分（2 人局 1200，3/4 人局 800；2 人局仅收齐红桃额外 +200）。
- 首副牌首出有指定首牌：3/4/2 人局按服务端规则指定（4 人及 2 人为 `♣2`，3 人为 `♠3`），由持有该牌的玩家先出。
- **亮牌阶段仅在 4 人局开启**：亮牌阶段可点亮猪 / 羊 / 变压器 / 红桃 A（亮满 3 张后第 4 张自动亮出），亮出的猪变为 -200、羊 +200、变压器 ×4、红桃 A 分值 ×2；随后点击「开始出牌」。2/3 人局无亮牌阶段，变压器固定 ×2。
- 一局（match）内多副牌累计结算；每副牌结束后按服务端规则自动进入下一副，直到全部副数完成。

### 斗兽棋

- 7×9 棋盘，双方各 8 子：鼠、猫、狗、狼、豹、虎、狮、象（等级 1–8，象最大）。
- 普通棋子可走一格；等级高者吃等级低者；**鼠可吃象**，象不能吃鼠。
- 鼠可进入水域，且在水中的鼠不能吃陆地棋子、陆地棋子不能吃水中的鼠；狮、虎可沿直线跳过水域（中间有水鼠则被阻挡）。
- 陷阱格内棋子可被对方任意棋子吃掉；双方兽穴（底行中间）不可进入。先进入对方兽穴或吃光对手棋子获胜；240 步无吃子判和。

### 台球

- 2 个座位，2 人对战；1–15 号球 + 白球（0 号），9–15 号为花色球、1–7 号为实色球。
- 开放局：首次合法进球后确定该击球者球组，另一方为对方球组；之后需先碰己方球组。
- 合法打进己方球可继续击球；打进最后一颗己方球后需打 8 号球，合法打进 8 号球获胜；提前 / 犯规打进 8 号球判负。
- 犯规：白球落袋、空杆、先碰对方球、该打 8 号时先碰非 8 号球、开放局先碰 8 号球；犯规后对手获得自由球，可将白球摆到台面任意合法空位后击球。
- 开球时 8 号球落袋会重新摆回置球点，不判负。

---

## 账号、等级与语音说明

- 账号包含登录用户名、游戏昵称、头像、角色与进度；昵称 / 头像 / 角色可在账号或设置面板修改。
- 初始 `Lv.1`、`0` 经验、`10000` 撒币；每局按牌局分数 ×100 结算撒币，低于 1000 自动补到 1000。
- 20 级称号从「人机认证失败者」到「至尊欢乐豆慈善家」，具体经验与升级公式见 `public/shared/progression.js`。
- 语音角色为 10 种地方口音（东北 / 天津 / 山东 / 邯郸 / 唐山男女声），每个角色 25 条独立语音；快捷语音白名单在 `public/shared/voice-lines.js`。
- 替换真人录音：将录音按 `VOICE-RECORDING-SCRIPT.md` 的文件名放到 `voice-raw/<角色id>/<语音id>.mp3`（支持 mp3/m4a/wav/ogg），运行 `node tools/import-voices.mjs` 自动转码并覆盖 `public/audio/voices/<角色id>/`；未提供的文件保留 AI 占位配音。

---

## 部署注意事项

- 静态文件与 WebSocket 都在同一个 Node 服务中：页面资源使用相对路径，WebSocket 默认连接当前页面同源 `/ws`，因此可部署在根路径或 `/doudizhu/` 等子路径下。
- 反向代理需要同时转发 HTTP 与 WebSocket Upgrade；实时语音要求 **HTTPS**（或 localhost）。
- 升级部署时保留 `data/` 目录和 `public/unity/Build/` 构建产物。
- nginx 建议为 `.wasm` 增加 `application/wasm` MIME 类型。

## License

ISC（见 `package.json`）。
