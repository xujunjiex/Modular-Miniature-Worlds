# CORRECTIONS.md — `/correct` 反回归基线与修复台账

> 适用仓库：`hikarizaka-clean`（Clean Static Overview Kernel，分支 `feat/clean-modular-overview`）。
> 本文件是 `/correct` 防回归体系的单一台账：记录已发生缺陷类别、历史门禁证据、修复位置、门禁层级（L0–L3）与强制验证命令。
> 约束：保持静态概览内核（`FPController === undefined`、`Physics3D.bodies === []`）；禁止修改 `../hikarizaka-modular`；`dist/` 必须由源文件重建，禁止手改导出 HTML。

## 1. `/correct` 现状等级

- **Overall `/correct` Level：L3 — Gate-Enforced，仍非完美**（允许继续精修美术与边角，但以下缺陷类别已由架构 + 新增行为门禁锁死）。
- L0 架构：`HKOverviewInteract` 统一 cubic tween 队列 + `HKProps.tweenInteractable` 单一入口；`HKProps` 分部件 `interactTag` 统一解析；`world.manifest` / `zones/*/zone.meta.json` 决定拆分。
- L1 边界：禁止分区写 `toggleLid/updateLid`、禁止整组标签覆盖分部件、保留 manifest 契约名（`uwabakiShoes`/`sportsEquipmentBox`/`campusSportsGear`）。
- L2 静态/构建：`validate_props.py`（语法/红线/隔离）、`audit_map_props.py --check-packs`（分区依赖覆盖）。
- L3 行为：`test_dual_host_diff.py --strict-parity`（Studio vs World 201/201、parityDebt=0、新增双门禁）、`test_clean_overview_e2e.py`（真实 Chrome 帧/tween/点击/截图）。

## 2. 历史证据（修复前旧 `dist` 跑新严格门禁）

保存于 `tools/_old_gate_evidence.txt`；旧产物在新增严格校验下得到：

```
[DUAL_HOST_DIFF] 201/201 PASS | parityDebt=0
[PARITY_DEBT_SCORECARD] FAIL strict-parity debt=0 strict_violations=34
```

典型旧缺陷（均被新增门禁再次抓获）：

- **Class A 交互瞬移**：
  - `studio/world: noTeleportAnimationGate.cases[cafeShowcase]` → `t0=1, mid=1, kind=electronicPart`（点击瞬间到位，无 0.45~0.65s 补间）。
  - `chestFreezerLeft` → `error='missing tagged mesh left'`；`gymStorageBox` → `mid=0`；`breakerBoxDoor` / `wallMeterBoxDoor` → `t0=1, mid=1`。
- **Class B 分部件缺失/错配**：
  - `chestFreezerLeft/Right` 门禁报 `missing tagged mesh left/right`；直接射线点击右盖「opened nothing / left mismatch」。
  - `directPartClickGate.tagAudit[cafeShowcase:cafe:light]`、`chestFreezer:shopFreezer:left/right` → `missing tagged mesh`。
  - 灯管/烛火/琴键等未打 `interactTag` 导致只能点整机或命中错误部件。

修复后最终严格门禁 `strict_violations=4`（仅 `jizoAndFox:jizoShrine:candle` 缺 tag，因 `createAnimeCandle` 返回 `{group}` 而代码读 `.root`）→ 修正后 **0 violations**，`201/201 PASS`、`parityDebt=0`。

## 3. 错误类别 → 根因 → 修复 → 防回归门禁

### Class A — 机械/电子子部件点击瞬移（Teleport）
- 根因：`onTrigger/onInteract/trigger` 直接 `setValue(0/1)` 或直接改 rotation/position；绕过了概览 cubic tween 队列。
- 修复：
  - `core/props/shared_props.js` 新增 `HKProps.tweenInteractable(it, targetVal, opts)`：校验 `setValue`，默认 0.50s（`lid` 类 0.65s），强制夹取 `[0.45, 0.65]`，路由 `window.HKOverviewInteract.animateInteractable`，无内核时才直接 setValue。
  - 替换所有点击/快捷按钮机械动作：`industrial_infra.js`（breakerBox 门/主开关/跳闸复位、wallMeterBox 门）、`interior_furnishings.js`（`chestFreezer` 左右盖、`cafeShowcase` 滑门、`crtTV` 旋钮累计量）、`station_campus.js`（`sportsEquipmentBox` 箱盖 `chest_lid` 0.65s）等；`crtTV` 改为在 `onUpdate` 内插值，避免瞬变。
  - `core/overview/render_loop.js` 将交互 tick 改为真实帧耗时 `_interactDt`（0.001–0.35s 夹取），避免低帧率下 `.05s` 截断让 0.65s 补间拖到 >12s 而卡死；普通 60fps 仍为真实 ~16ms dt。
- 门禁：`tools/test_dual_host_diff.py` 的 **No-Teleport Smooth Animation Gate**（`noTeleportAnimationGate`）
  - 必测：`cafeShowcase`、`chestFreezerLeft/Right`、`gymStorageBox`、`phoneBooth`、`valveAssembly`、`trashBin`、`ticketGate`；延伸 `breakerBoxDoor`、`wallMeterBoxDoor`。
  - 断言：`t0Progress <= 0.5`、`0 < midProgress < 1`、结束时达到 1、collider 随动（`valveAssembly` 用压力表指针旋转 + collider 绑定校验）。

### Class B — 多按钮/多分部件 `interactTag` 缺失或错配
- 根因：子网格未打 `interactTag`；多盖共享同一逻辑目标；灯/琴键等视觉子件漏标；`createAnimeCandle` 返回对象字段写错导致蜡烛 tag 缺失。
- 修复：
  - `chestFreezer`：`lidLG`/`lidRG` 子树分别打 `'left'`/`'right'`；左右盖拆为独立 pseudo-interactable（值→x 映射），支持分别 tween。
  - `cafeShowcase`：灯条 `lampBarMesh` 打 `'light'`；滑门 `cs_slide_door` 保持 `'door'` 并走 0.55s tween。
  - `oldPiano`：`keysG → 'play'`、`lidG → 'lid'`。
  - `shrine_heritage.js` 的 `jizoAndFox` 供烛：按 `cObj.group || cObj.root` 打 `'candle'`（同时修复供烛 pickupables 挂载对象）。
  - 其它通过 tag audit：`phoneBooth`、`stationGateAndTicket`、`ticketMachine`、`paHornSpeaker`、`trainControlDesk`、`schoolClockTower`、`noticeBoard`、`toriiGate`、`woodenRowboat`、`jizoAndFox`。
- 门禁：`tools/test_dual_host_diff.py` 的 **Direct-Part Click Gate**（`directPartClickGate`）
  - 真实 `THREE.Raycaster` 孤立点击：`chestFreezer` 左/右盖分别仅开对应盖、`cafeShowcase` 滑门可单独驱动且固定玻璃命中不误触。
  - Tag audit：16 个多部件电子资产逐 tag 分类为 `electronicPart`；缺失立即 FAIL。

### Class C — 校园三件资产重做与 manifest 契约
- `core/props/station_campus.js`：
  - `uwabakiShoes`（`buildUwabakiShoes`）：`redToe`/`blueToe`；鞋楦成对、上翘橡胶鞋头、白帆布鞋面、真实中空鞋口/鞋垫、红蓝松紧交叉带、防滑菱形外底、后跟提环、Canvas 手绘纹理、左右错落、双鞋独立紧贴 OBB/胶囊碰撞；保留 `root.userData.hkPortable = true` 契约。
  - `sportsEquipmentBox`（`buildSportsEquipmentBox`，`gymStorageBox`）：5 面厚木板中空箱 + 铁角码/把手 + 手绘正面铭牌「体育倉庫 / 1年」+ 厚木板盖/合页/搭扣；`colliderHollowBox` 5 壁碰撞 + node 绑定 `chest_lid` 门碰撞；箱内按真实比例放置排球、跳绳、接力棒、标志锥/碟且不穿模/不悬空；盖体 `HKP.tweenInteractable` 0.65s，无 `toggleLid/updateLid` 根字段。
  - `campusSportsGear`（`buildCampusSportsGear`，`playgroundEquipment`）：粉线漏斗车（梯形金属料斗、可见白粉、开盖/搭扣、双钢辐橡胶轮+轴、双管弧形推把+黑胶握把、底部刷滚+可调拉杆、做旧漆面）、18 片缝合排球纹理与高精球体、阳极氧化中空接力棒（倒角口+橡胶握环+内衬）；严格按几何配置碰撞（斗壁 OBB/轮轴圆柱/曲线管胶囊/球-胶囊）。
  - 产物：9 families / 19 variants / 1601 meshes（`node tools/test_pack_isolation.js --packs station_campus` PASS）。

### Class D — 主路大水坑 / 跨坑木板桥 / 地面破洞
- `zones/02_east_shops/layout.js`：移除 `puddlePoly`、水底/岸石/水草、`waterSurface`、`plankBridge`、桥头苔藓及 `roadPuddlePoly` 分支；恢复连续平整 earth+asphalt，中心黄色虚线完整绘制；护栏改 `standard` 小损、平直方向、`weathering 0.46/0.50`，不跨路缘/无扭曲破断。
- `zones/01_core_street/layout.js`：移除主路 `pondOutline` 大水坑、`streamPath` 裂隙水沟、`erodedTerrain/erodedRoad` 破洞、岸石/卵石/底坑、坑鱼、相关雨滴水珠；earth/asphalt 连续平面；`indoorWater`、`cavePoolPoly` 合法水体保留；`collider_registry.js` 删除 `inOrigWater`、`onPlankBridge` 分支与异常高度；`scene_helpers.js` 删除 `roadPuddlePoly` 定义与导出；`wildlife_engine.js` 删除水坑阻挡障碍与旧引用。
- 保留合法水景：1 区室内积水/溶洞暗池、2 区书店地下室积水、3 区桥下积水、6 区河道/涵管、8 区运河水体。

### Class E — 摆放贴地/朝向/植被与船只表现
- 自行车：`01_core_street` 旧绿自行车由跨路缘 (`x2.90`) 移至平整沥青 (`x4.35, y0.055, z-1.35, ry0.10`)；`03_viaduct_rail` 侧倒自行车由悬空 `y0.740` 修正为 `y0.334`（旋转后最低点 `-0.262` 贴地 `y≈0.072`）；`07_east_school` 保持校庭平面 `y0.09` 并避让 `flowerbed_east`；`06` 半浮水中自行车保留水面漂浮逻辑。
- 井盖：`01` `manholeRound y=0.055`、`06` 两处 `y=0.058/0.060` 分别与对应沥青路面高度齐平（Module 1 齐平式井盖）。
- 护栏：01 无手写 `buildGuardrail`；02 两段见 Class D。
- 植被：`05_west_shrine` 与 `06_north_river_east_wetland` 保留各 1 棵（05）/0 棵（06）枯树点缀，新增 `autumnMaple`/`sakura`/`ginkgo`/`pine` 混合主景树；树冠树种 `weathering 0.40~0.50` 落在 `0.25~0.52`；所有树用 8 点 `slopeGroundY`/`nwSlopeGroundY` 微嵌坡面扎根。
- 和船：`06` 木舟初始与漂浮动画 `y = curWaterY - 0.08 + bob`（修正原 `+0.03` 船底悬空/木桩离底），船体自然吃水、系泊木桩垂直扎入河床。

### Class F — 旧手写低模动物重复与踩水/悬空
- 彻底移除旧低模重复动物（保留 v3 高精版本）：
  - `01_core_street`：手写三花猫 `buildDetailedCat`、洞穴旧鱼群/蝾螈/蝙蝠、电线旧大麻雀 `__heroBird`、旧蝴蝶/蜻蜓；仅导出 `window.__caveSalaAnchor` 供 v3 蝾螈锚点。
  - `02_east_shops`：旧积水马路白鹭及 AI 整块删除。
  - `05_west_shrine`：旧方块赤狐 `foxG`/`petFox`/`zone05_fox` 删除；`westAnim` 风车/挂牌/铜铃/银杏叶/萤火虫/隧道小鱼动画迁回本区 `animators.push`。
  - `06_north_river_east_wetland`：旧白鹭/9 条旧鱼群/旧翠鸟/旧绿头鸭群及触发/点击/动画全删；`__legacyNorthAnimals` 收敛为 `{riverBedY,getWaterY,bedY}` 地形桥；东延河道独有鱼群保留。
  - `core/overview/render_loop.js`：彻底删除 `_stepWestAnim` 及调用（避免死代码）。
  - `core/wildlife/wildlife_engine.js`：删除已不存在旧全局的隐藏引用；`salaPos` 改读 `__caveSalaAnchor`；陆地动物选点与每步移动拒绝进入河道水面/深水（`depth > 0.04`）；白鹭只走浅水（步进水深 ≤0.34m）且脚底取 `pondDepthAt` 真实水底/地面高程（不再以水面托底）；v3 鸭群以 `waterY - 0.025` 真实水面浮高；`WildlifeSystem` 空壳隐藏兼容保留。
- 清理：`roadPuddlePoly` 引用全部移除（02/场景助手/旧白鹭）；旧隐藏块与相关点击目标同步删除。

### Class G — 低帧率下补间时长漂移（E2E 稳定性）
- 根因：`render_loop` 将所有 update 的 dt 统一截断到 0.05s；无 GPU 的软件渲染分区预览帧间隔 >1s，使 0.65s 补间需要十余帧，超过 E2E 12s 超时。
- 修复：`render_loop.js` 为 `overviewInteract.tick` 单独传入真实帧耗时 `_interactDt = min(0.35, rawDt)`，其它动画仍保持 0.05s 上限以防跳变；`test_dual_host_diff.py` 手动 `OI.tick(0.05)` 语义不受影响。
- 验证：`test_clean_overview_e2e.py` 由 `zone04=False (trashBin end=0.393)` → `PASS (studio=True, zone04=True, template=True)`。

### Class H — 工坊光学水体 / 实时水位联动 / 栖木锚点 / 电线电击麻雀（`/correct` 2026-12-20）
- 根因：
  1. `wildlife_base.js` `createStudioHost()` 缺失 `sky.swallowB` 锚点导致 5 只家燕回退到 `y=0` 切穿转盘；
  2. `props_studio.py` 水域动物仍保留实心实体转盘 `plinth` 且用简陋 `CircleGeometry` 代替 `HKProps.Water`，导致白鹭被转盘齐脖埋住、鱼/锦鲤完全藏在转盘下方、且忽略 `🌊 河道水位` 滑块；
  3. 翠鸟 `pond.perch` 在工坊未建栖木桩导致悬空；
  4. 主场景 `01_core_street/layout.js` 旧电线点击回调在清理旧内核时丢失，且工坊电线未绑定点击电击火花与 `zapNearest/onWireZap`。
- 架构级修复：
  - `core/wildlife/wildlife_base.js` + `world_adapter.js`：补齐 `sky.swallowB` 锚点；`poolY` 与 `lowWaterMode` 改为实时 getter，直接绑定全局 `HKProps.Water.getWaterLevel()`（`0.02..0.42m`），拖动 `🌊 河道水位` 实时触发鱼类 `stranded_flop` 搁浅、鸭群 `waddle_walk` 上岸、蝾螈爬石与白鹭浅滩涉水。
  - `tools/props_studio.py`：引入统一工坊光学水体系统（100% 复用主世界 `HKProps.Water.createSurfaceMaterial` + `createSideMaterial`）：Tab 1 水体资产（`woodenRowboat`/`cellarBarrelStack`/`cellarOakBarrel` + 手动 `🌊 水池` 开关）实时随水位升降；Tab 2 水生/水禽/涉禽隐藏实心转盘、启用真凹陷剖面河床水池 + 翠鸟系泊木桩 + 蜻蜓芦苇秆；电线场景加可点击碰撞管与 `⚡ 电击电线` 按钮。
  - `zones/01_core_street/layout.js`：通过 `HKOverviewInteract.registerClickTarget('street_overhead_wire', ...)` 恢复老旧电线点击触发 `SFX.electricZap` + `WildlifeSystem.stunSparrows`（22 粒火花 + 麻雀触电坠落/主角麻雀躲电）。
- L3 强制门禁：`tools/test_wildlife_studio_e2e.py` 新增 9 项硬断言（家燕 `minY >= 0.50` / 翠鸟木桩+光学水 / 白鹭凹陷池隐藏转盘 / 锦鲤 `0.02m↔0.42m` 实时水位与 `isLowWater` 切换 / 溪鱼+锦鲤+暗河鱼枯水搁浅永不消失且留池内向深水蹦跶 / 鸭群连续斜坡河床+`HK.Collide` 河石碰撞+实时同心水纹 / 电线点击电击 / Tab 1 `woodenRowboat` 光学水位同步）。

### Class I — 河床统一高度场 + 河石碰撞 + 水体同心波纹底层 + 鱼群搁浅向水蹦跶（2026-12-20）
- 根因：
  1. 工坊岸台使用独立圆柱体 `shoreMesh` 且与 `studioBedAt(x,z)` 高度不一致，河石也未注册到 `HK.Collide`，导致鸭子/小鸭/蝾螈直接穿模；
  2. `aquatic.js` `createRiverFish()` 硬编码 `(-0.60, -23.40)` 导致工坊北岸溪鱼群出生在 23 米外不可见；`isStranded` 搁浅时硬编码 `clamp(z, -33.2, -17.2)` 导致工坊鱼搁浅瞬间瞬移消失；
  3. `wildlife_base.js` 与 `world_adapter.js` 的 `water.spawnSwimRipple` 均为空函数，导致游泳/涉水/跃水/扎水/蜻蜓点水全无水体波纹；
  4. `underground_fish` 在工坊未联动实时水位，且 `depthRatio` 分母硬编码 `-2.15`。
- 架构级修复：
  - `wildlife_base.js` + `world_adapter.js`：内置统一 `createWaterRipplePool()`（同时驱动 3D 扩散同心白沫环 + `HKProps.Water` GPU 折射波纹），主世界与工坊共享；工坊补齐连续斜坡河床 `studioBedAt(x,z)` 与 `registerStudioObstacles()`（河石全量入 `HK.Collide` + `STATIC_OBSTACLES`）。
  - `tools/props_studio.py`：彻底移除独立 `shoreMesh` 圆柱体，改由 `host.studioBedAt(x,z)` 逐顶点直出连续河床高度场网格（视觉 === 物理 0mm 误差）并直连水纹 Shader。
  - `core/wildlife/species/aquatic.js` / `waterfowl.js` / `perching_birds.js` / `insects_cave.js`：`createRiverFish()` 改读 `pond.riverFish` 锚点；所有鱼类搁浅移除硬编码坐标钳位，升级为 8 方向水深探测向深水区积极蹦跶自救（全干时原地向四周蹦跶永不消失）；鸭/小鸭/白鹭/鱼/蝾螈/翠鸟/蜻蜓全部接入统一 `water.spawnSwimRipple`。

### Class J — 吉卜力 GLSL 光学水纹替换纯白圆环 + 鱼群 3D 水层自由深浅/最小间距/浅滩零卡死（`/correct` 2026-12-20）
- 根因：
  1. `createWaterRipplePool` 使用了平铺纯白 `T.RingGeometry`，视觉生硬且直连 `HKProps.Water` 时错误取反了 Z 坐标；
  2. `window.__surfaceFishPool` 切换物种时未清空，残留幽灵鱼碰撞体；且 `aquatic.js` 浅水分支每帧 `Math.random()` 重随目标导致 60Hz 抽搐卡死；
  3. 鱼类游深写死 `surfY - 0.28`，常年擦着河床与石块碰撞，未利用上方空余水层。
- 架构级修复：
  - `core/wildlife/wildlife_base.js`：彻底移除纯白 `RingGeometry`，升级为定制 GLSL 有机噪声断续双波峰毛细涟漪 Shader + 修正 `HKProps.Water` GPU 折射波纹坐标符号；`bindRuntime()` 重置 `__surfaceFishPool`。
  - `core/wildlife/species/aquatic.js`：鱼群 3D 最小间距柔性避让（`MIN_FISH_GAP=0.52m` 含垂直错层感知，杜绝对称互顶颤抖）；新增随水位自由舒展的 3D 垂直水层巡游 + 前方河石上方有水时优雅上浮越石；浅滩改用 12 方向锁定逃逸目标（`escapeT=0.85s` 并暂停外圈拉回），彻底根除浅滩颤抖与卡死。

## 4. 门禁层级架构

| 层级 | 机制 | 覆盖缺陷 |
| --- | --- | --- |
| L0 架构 | 单一 tween 入口 `HKProps.tweenInteractable`；`HKOverviewInteract` cubic 队列；分部件 tag 路由；manifest/zone.meta SSOT | 瞬移、双套实现、拆分漂移 |
| L1 边界 | 分区禁写 `toggleLid/updateLid`；子资产碰撞/交互透传；clean kernel redlines | 旧交互复活、碰撞丢失 |
| L2 静态/构建 | `validate_props.py`（语法/物理光照/射线/碰撞红线/隔离矩阵）；`audit_map_props.py --check-packs` | 红线、依赖漏包、静态篡改 |
| L3 行为/门禁 | `test_dual_host_diff.py --strict-parity`：201/201 + parityDebt=0 + `noTeleportAnimationGate` + `directPartClickGate`（含 tag audit）；`test_clean_overview_e2e.py`：真实 Chrome 帧/tween/点击/B 线框/截图；`test_all_zones_e2e.py`：全 8 区 `preview_*.html` + `hikarizaka_world_merged.html` 9/9 真 Chrome 帧/零未捕获异常/`FPController===undefined`/`Physics3D.bodies===0`/`[B]` 线框开关 | 瞬移、分部件错配、双宿主漂移、单区/主世界加载崩溃、E2E 交互冻结 |
| 人工/规范 | 美术与空间净空评审（`AGENTS.md` Zone Audit Checklist） | 贴地/朝向/构图等审美判断 |

`tools/test_dual_host_diff.py` 必测清单常量：
- `REQUIRED_NO_TELEPORT_CASES`：`cafeShowcase, chestFreezerLeft, chestFreezerRight, gymStorageBox, phoneBooth, valveAssembly, trashBin, ticketGate`
- `REQUIRED_DIRECT_PART_CLICK_CASES`：`chestFreezerLeftLid, chestFreezerRightLid, cafeShowcaseSlideDoor`
- 任一 host 的 `overallOk`、必测 case、`tagAudit` 失败都会进入 `[STRICT]` 违规并非零退出。

## 5. 强制验证命令（每次改动后按序执行）

```bash
# 重建全部导出产物
python tools/props_studio.py --export all
python tools/merge.py --world-host-sandbox
python tools/merge.py --build
python tools/split.py --target 01_core_street
python tools/split.py --target 02_east_shops
python tools/split.py --target 03_viaduct_rail
python tools/split.py --target 04_south_park_subway
python tools/split.py --target 05_west_shrine
python tools/split.py --target 06_north_river_east_wetland
python tools/split.py --target 07_east_school
python tools/split.py --target 08_south_canal
python tools/split.py --target 99_template_demo
```

```bash
# 必过四道门禁
python tools/validate_props.py
python tools/audit_map_props.py --check-packs
python tools/test_dual_host_diff.py --strict-parity   # 201/201 PASS & parityDebt=0
python tools/test_clean_overview_e2e.py               # studio / zone04 / template 全 PASS
python tools/test_all_zones_e2e.py                    # 全 8 区 preview + merged 9/9 PASS（zones/* 或 core/wildlife/* 任何改动后必跑，禁止只跑 4 区漏检 1 区崩溃）
```

额外红线：不修改 `../hikarizaka-modular`；不向用户交付 `hikarizaka_world_*.html` 作为交互预览（单区用 `preview_*.html`）；不手改 `dist/`；不提交 git（按当前用户指令）。
