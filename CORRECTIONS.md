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

### Class K — 单区 7.27s 着色器重编译卡顿根治 + 静态合批提速 + 动物坐标下放各区（2026-12-20）
- 根因：
  1. `core/engine/env_director.js` 的 `HKLightBudgetGovernor` 在旋转/平移时逐帧切换场景内 18 盏 `PointLight`/`SpotLight` 的 `.visible`，导致 Three.js 的 `#define NUM_POINT_LIGHTS/NUM_SPOT_LIGHTS` 动态变更，在 Intel UHD D3D11 上触发 42+ 复杂 Shader 重编译（单帧卡死 **7,272ms / 3.2 FPS**，programs 从 58 涨到 100）；
  2. `core/engine/engine_core.js` 的 `paint_unified_v1` 晴天干地每像素仍空跑 18 次 `smoothstep` + 3 次 3D `paintNoise` + `waterLace`；
  3. `core/engine/batch_static.js` 未将无贴图多色 `MeshToonMaterial` 烘焙顶点色合批，且被纯元数据 `interactTag` 与重复生成的 `CanvasTexture` 阻断，导致单区 Draw Calls 高达 1,371~2,145；
  4. `core/wildlife/world_adapter.js` 仍集中硬编码各区动物出生点/巡逻点/池塘参数。
- 架构级修复：
  - `core/engine/env_director.js` + `core/overview/render_loop.js`：世界模式改为 **Fixed GPU Light Pool**（4 PointLight + 2 SpotLight 永久 `visible=true`、原始灯首次收集即永久 `visible=false`，在首帧渲染前预初始化，彻底消除运行时 Shader 重编译）；对核显自动匹配原生 `pixelRatio <= 1.0`。
  - `core/engine/engine_core.js` + `core/engine/batch_static.js` + `core/engine/water_bridge.js` + `core/props/shared_props.js`：晴天早退雪湿与 01 区榕树/水坑噪点；无贴图纯色 `paint_unified_v1` 烘焙顶点色跨色合批；保留 `interactTag` 的交互子树内部合批 + `_HKPackHelpers` 纹理缓存与同图材质去重。
  - `core/wildlife/world_adapter.js` + `zones/*/zone.meta.json` + `tools/{split,merge,dev_server}.py`：将全部动物出生锚点、巡逻路径、河道范围与障碍圆下放至各区 `zone.meta.json` 的 `wildlifeConfig`，`world_adapter.js` 零硬编码区坐标动态聚合。
  - `tools/export_panel.html` + `tools/dev_server.py`：新增零 WebGL 轻量网页勾选导出面板 `http://127.0.0.1:8765/export`。

### Class L — 植被/藤蔓/树冠 Shader `uSnowCover`/`uWetness` 重复声明导致叶片全隐身根治（2026-12-20）
- 根因：`foliage_erosion.js` 经 `HKP.makeToonMat()` 挂载了 `paint_unified_v1`（已声明 `uniform float uSnowCover; uniform float uWetness;`），随后 `_injectVineWindShader()` 串联 `prevCompile(shader)` 并调用 `applyHKSnowV2Shader()` 再次声明同名 uniform，导致 GLSL 编译报错 `ERROR: 'uSnowCover' : redefinition`，全部藤蔓叶片、地表植被叶簇、银杏/樱花/红枫/松树树冠在主渲染通道全部隐身（仅 `MeshDepthMaterial` 阴影通道可见）。
- 架构级修复：
  - `core/engine/engine_core.js`：`applyHKSnowV2Shader()` 逐项守卫 `uSnowCover`/`uWetness`/`uSnowParams`/`vWorldNorm`/`vWorldPos` 声明，实现 100% 幂等绝不重复定义。
  - `core/props/foliage_erosion.js`：`_injectVineWindShader()` 检测到前序为 `paint_unified_v1` 且启用自身 `includeFragWeather` 时跳过重复串联，彻底消除重复声明与双倍降雪/湿润计算。

### Class M — 分区私写资产交互绕过资产库（Prop Studio 点击无交互根治，2026-12-20）
- 证据（重复发生 2 次）：
  1. `zones/01_core_street/layout.js` 原 L772–800：`buildVintageCar` 仅暴露 `root.userData.headlamps` 而未绑定 `HKP.attachElectronicFX` / `root.userData.interactables`，导致 1 区用 `zone01ClickTarget('zone01_oldRedCar', ...)` + `setTimeout` 私写车灯闪烁，在 Prop Studio 资产库点击旧车完全无交互；
  2. `zones/01_core_street/layout.js` 原 L854–866：对 `buildTrafficSignal` 强设 `trafficSignalElec.studioOnly = true` 并外包一层重复 `zone01ClickTarget('zone01_trafficLight', ...)`，割裂了资产库与主世界交互路径。
- 架构与门禁修复（L0/L1 架构 + L2 静态红线）：
  - `core/props/vehicles_mobility.js`：`buildVintageCar` 原生挂载 `HKP.attachElectronicFX`（帧驱动 `blinkTimer` 双闪大灯 + `quickButtons`）与 `root.userData.interactables`（`itHood` 引擎盖经 `HKP.tweenInteractable` 平滑开合并联动支撑杆），并为前灯/引擎盖标注 `interactTag`。
  - `core/overview/overview_interact.js`：`cls.kind === 'electronic'` 分支补齐 `window.__syncElectronicUI()` 同步刷新 Prop Studio 交互面板。
  - `zones/01_core_street/layout.js`：删除 `zone01_oldRedCar` 与 `zone01_trafficLight` 两处私有 `zone01ClickTarget` 劫持及 `.studioOnly = true`。
  - `tools/validate_props.py`：`lint_js_lines` 新增 `zones/` 静态红线，禁止 `.studioOnly = true` 与 `.userData.headlamps`，由 `tools/validate.py` 自动执行并经旧代码样本反证拦截。

### Class N — 资产灯光绕过统一规范（手写 `MeshBasicMaterial` 假光晕球 + 缺 `SpotLight`/昼夜联动，2026-12-21）
- 证据（重复发生 3 次）：
  1. `core/props/vehicles_mobility.js`（`buildVintageCar` 原 L1340–1352）：用 `carLampMat` / `carHaloMat`（`MeshBasicMaterial` + `SphereGeometry(0.145)`）手写两颗悬浮橙色假光晕球，无真实 `SpotLight` 投影，也未接入 `HKWeatherUniforms.uNightMix` 昼/昏/夜曲线与 T0–T3 断电状态机；
  2. `core/props/street_municipal.js` L5276（`attachSignSpotLight`）与 `core/props/prop_static_polish.js` L1226（`_attachPooledSpot`）：因 `shared_props.js` 缺少共享灯光构造器，各包各自复制粘贴一套 `SpotLight` 样板（后者甚至落入 `decay = 1.5` 而非规范 `2.0`）。
- 架构与门禁修复（L0 架构构造器 + L2 静态红线）：
  - `core/props/shared_props.js`：新增并导出 `HKP.attachSpecSpotLight(parent, opts)`，在构造层强制锁定 `decay = 2.0`、`penumbra >= 0.85`、`castShadow = true`、`256×256` 阴影、自动注册 `HKLightBudgetGovernor` 并内置 `computeEnvPower(tier, mode, t)` 昼/昏/夜 + T0–T3 曲线。
  - `core/props/vehicles_mobility.js`：彻底删除 `carLampMat`/`carHaloMat` 与球形假光晕，改为 `MeshStandardMaterial` 真内透灯镜（`emissiveIntensity <= 1.45`）+ `HKP.attachSpecSpotLight` 前照定向聚光灯，并修正 `attachElectronicFX` 的 `onTrigger(api, ctx)` 参数签名。
  - `tools/validate_props.py`：`lint_js_lines` 新增 `core/props/` 静态红线，拦截 `carHaloMat`/`haloMat` `MeshBasicMaterial` 假光晕与 `SpotLight` `penumbra < 0.80`。

### Class O — 内部模块 API 错调 + 主循环静默吞错 + 正则替身门禁导致天气系统全灭（`/correct` 2026-12-21）
- 证据（同类内部 API 错调 + 静默失效重复发生 3 次）：
  1. `shrine_heritage.js`（Class B）：`createAnimeCandle` 返回 `{ group }` 而调用方读 `.root`，导致烛火交互标签静默丢失；
  2. `vehicles_mobility.js`（Class N）：`attachElectronicFX` `onTrigger` 签名错配，编译通过但运行时失效；
  3. `core/engine/audio_engine.js:707`：`WeatherSystem.tick()` 调用了不存在的 `TimeSystem.getHour()`（`TimeSystem` 仅导出了 `get hour()` getter），每帧在 L707 抛出 `TypeError: TimeSystem.getHour is not a function`，直接中断在 L709–770 雨丝/雪花/落叶粒子更新之前，导致降雨与降雪完全消失；同时 `core/overview/render_loop.js:278` 用 `try/catch` 吞掉异常仅打 `console.error`，且 `audit_zone01_invariants.js` Check 11 仅用正则扫描源码、未真实运行 `WeatherSystem.tick()`，导致全部门禁误绿。
- 架构与门禁修复（L0 架构 + L3 运行时行为门禁）：
  - `core/engine/audio_engine.js`：`TimeSystem.applyContinuousLighting(h)` 默认回退 `getHour()` 并同步导出 `getHour`，`WeatherSystem.tick()` 改用零参 `TimeSystem.applyContinuousLighting()` 消除错调面；
  - `core/overview/render_loop.js` + `tools/test_all_zones_e2e.py`：所有 `try/catch` 捕获的主循环子系统异常统一记入 `window.__HK_LOOP_ERRORS`，E2E 门禁不再对吞掉的异常失明；
  - `tools/test_weather_runtime.js` + `tools/validate.py` + `tools/audit_zone01_invariants.js`：新建共享沙箱无头运行时行为门禁，真实执行 `rain`/`storm`/`snow`/`snowAfter`/`windy`/`clear` 模式 `setWeather()` + `tick()` 并断言零异常、雨雪落叶可见且逐帧下落/飘动、三档雨天不透明度与雾密度严格分层（先红复现 `TypeError: TimeSystem.getHour is not a function`，修复后转绿），并接入 `validate.py` 与 `audit_zone01_invariants.js` 永久强制执行。

### Class P — GLSL `onBeforeCompile` 编译失败静默导致植被叶片全隐身（`/correct` 2026-12-21）
- 证据（同类 GLSL 改坏导致植被/叶片静默隐身重复发生 2 次）：
  1. `Class L`（2026-12-20）：`_injectVineWindShader` 与 `paint_unified_v1` 重复声明 `uniform float uSnowCover` / `uWetness`，WebGL 编译报错 `redefinition`，全场景叶片与树冠隐身；
  2. 本次回归（2026-12-21）：修改 `core/props/foliage_erosion.js:450` 将 `sampleWindWave(float waveCoord)` 改为 3 参 `(waveCoord, freqMul, phaseOff)` 时遗漏了 `L610`（仅在 `isHingedLeaf` 铰接叶片分支内）的 `sampleWindWave(waveCoord)` 1 参调用，导致 WebGL 编译报错 `no matching overloaded function found`，所有藤蔓与树冠叶片全部隐身而枝干正常渲染；既有 Node 门禁从未调用 `mat.onBeforeCompile`，浏览器端也未钩住 `renderer.debug.onShaderError`。
- 架构与门禁修复（L0 运行时钩子 + L2/L3 GLSL 着色器门禁）：
  - `core/props/foliage_erosion.js:609–611`：铰接叶片分支改用 `pHashL` + 顺风向行波相位传入 3 参 `sampleWindWave(waveCoord + dot(rootW.xz, uWindDir) * 0.58, 0.82 + pHashL * 0.36, pHashL * 6.28318)`，消除参数错配并保证叶面与枝干同频去同步摇曳；
  - `core/engine/engine_core.js` + `tools/test_all_zones_e2e.py`：挂载 `renderer.debug.onShaderError` 将任何 WebGL 着色器编译/链接报错写入 `window.__HK_SHADER_ERRORS`（并同步至 `window.__HK_LOOP_ERRORS`），E2E 门禁不再对静默 WebGL 失败失明；
  - `tools/test_glsl_shaders.js` + `tools/validate.py`：新建无头 GLSL 静态编译与契约门禁，真实实例化藤蔓/地表植被/英雄树/荧光菌菇并驱动 `THREE.ShaderLib` 执行 `mat.onBeforeCompile(shader)`，校验 0 重复声明、0 函数调用参数个数错配、0 缺失 uniform/varying 绑定、括号配平（先红捕获 3 个叶片程序 `sampleWindWave` 1 参 vs 3 参报错，修复后全绿），接入 `validate.py` 强制执行。

### Class Q — 阴影矩阵与深度贴图失步（锯齿颤抖 + 小动物影子冻结跳闪）与纹素对齐空操作（`/correct` 2026-12-21）
- 证据（同类阴影管线同步与对齐缺陷重复发生 2 次）：
  1. `core/engine/engine_core.js:102` + `core/engine/env_director.js:323–344`：主世界将 `renderer.shadowMap.autoUpdate = _isStudioStage`（实为 `false`），但 `applyTimeLighting()` 每帧都无条件调用 `fitShadowFrustum()` 篡改 `_sun.position` / `_sun.shadow.camera` 与 GPU `directionalShadowMatrix`，却仅在 `moved > 0.14`（约每 0.4–0.8s）时置 `renderer.shadowMap.needsUpdate = true`。在间隔的 ~58/60 帧内，GPU 用不断移动的新阴影矩阵采样冻结的旧深度贴图，导致全场景静态阴影持续漂移再回弹（周期性锯齿颤抖），同时三花猫/电线麻雀/雨燕/摇曳植被的阴影冻结半秒后瞬移跳闪；
  2. `core/engine/time_lighting_kernel.js:338–349`：`fitShadowFrustum()` 在 `cam.lookAt(center)` 后对 `center` 做 `cam.matrixWorldInverse` 投影求纹素偏移，由于 `center` 恒在相机 `-Z` 轴上，`cLS.x === 0, cLS.y === 0`，导致 `snapX === 0, snapY === 0` 成为永久空操作死代码，真实渲染中世界原点余数高达 `remX=0.1051, remY=0.2272`。
- 架构与门禁修复（L0 架构不变量 + L2/L3 运行时行为门禁）：
  - `core/engine/engine_core.js:102`：无条件开启 `renderer.shadowMap.autoUpdate = true`（场景仅单张 2048×2048 方向光阴影贴图且局域光由 `HKLightBudgetGovernor` 控预算），让小动物/风吹植被/连续日光阴影逐帧原子同步；
  - `core/engine/env_director.js:317–368`：建立「阴影矩阵 ↔ 深度贴图原子同步不变量」——即便宿主或测试显式设置 `autoUpdate = false`，在未跨过 `SHADOW_MOVE_THRESHOLD` 前只计算候选坐标、严禁修改 `_sun.position` / `_sun.shadow.camera`，仅在触发 `shadowMap.needsUpdate = true` 的同一原子块内调用 `fitShadowFrustum()`；
  - `core/engine/time_lighting_kernel.js:341–350`：将纹素对齐基准改为世界原点 `new T.Vector3(0, 0, 0).applyMatrix4(cam.matrixWorldInverse)`，使世界坐标系严格锁定到阴影纹素网格；
  - `tools/test_time_lighting_runtime.js`（Gate 8 & Gate 9）：新增静态红线校验 `renderer.shadowMap.autoUpdate = true`、60 帧小步长 `autoUpdate=false` 失步计数门禁（先红捕获 `58/60` 帧失步）与世界原点纹素对齐余数 `< 1e-3` 门禁（先红捕获 `remX=0.1051, remY=0.2272`），修复后全绿。

### Class R — 分区地质切面缺失 `y = -1.58..+0.02` 上层岩土导致地台浮空 1.6m（`/correct` 2026-12-21）
- 证据（在 2 个独立分区重复发生）：
  1. `zones/02_east_shops/layout.js:147–149`：深层岩土块 `M.soil` 沿用旧深层参数 `cy = -2.99, h = 2.82`（顶面仅到 `y = -1.58`），距地表 `M.earth (y = +0.02)` 留出 **1.60m 镂空断层**，单区预览下整条柏油路与人行道如薄饼般悬空浮在土块上方；
  2. `zones/03_viaduct_rail/layout.js:103–104`：复制粘贴同一组 `cy = -2.99, h = 2.82` 参数，存在完全相同的 1.60m 切面断层。
- 架构与门禁修复（L0 几何齐平 + L2 静态切面门禁）：
  - `zones/02_east_shops/layout.js:147–149` 与 `zones/03_viaduct_rail/layout.js:103–104`：将 `M.soil` 切面岩土块统一抬升为 `cy = -2.19, h = 4.42`（`y = -4.40..+0.02` 严丝合缝顶齐地表，保留北侧地下室敞开剖面）；
  - `tools/test_time_lighting_runtime.js`（Gate 11a）：扫描二/三区所有 `M.soil` 切面块，断言 `cy + h * 0.5 >= -0.02`（先红捕获 5 处 `topY = -1.58m` 违规，修复后全绿）。

### Class S — `HKLightBudgetGovernor` 灯光池强制剥离 `SpotLight.castShadow` 导致招牌/壁灯穿墙漏光（`/correct` 2026-12-21）
- 证据（跨全场景所有壁挂聚光灯重复发生）：
  1. `core/props/street_municipal.js:5344`（`attachSignSpotLight`）与 `core/props/shared_props.js:2067`（`attachSpecSpotLight`）均已开启 `spot.castShadow = true`，但 `core/engine/env_director.js:564, 641` 的固定灯光池将全部 6 个池化 `__hk_pool_spot_i` 强设为 `sl.castShadow = false` 并屏蔽原灯，导致「古書 ほたる堂」招牌灯光直接穿透 24cm 实墙把二楼室内地板照出一片橙黄光斑；
  2. `core/props/street_municipal.js:5394`（`makeGooseneckLamp`）照射目标点 `targetPos` 偏入墙内（`z + 0.02`），进一步加剧背面漏光。
- 架构与门禁修复（L0 灯光池阴影保留 + 照射角修正 + L2 门禁）：
  - `core/engine/env_director.js:561–576, 641, 793–812`：池化 `SpotLight` 前 4 槽默认开启 `castShadow = true`（`256×256`、`near = 0.08`、`bias = -0.003`、`normalBias = 0.02`、`radius = 2`），同步动态更新 `shadow.camera.far` 与投影矩阵，兼顾零 Shader 重编译与 100% 实墙遮挡；
  - `core/props/street_municipal.js:5394`：鹅颈灯 `targetPos` 修正为 `[x, y - 0.36, z + 0.14]` 贴合招牌正面；
  - `tools/test_time_lighting_runtime.js`（Gate 11b）：静态锁定 `_ensureLightPool` 必须保留 `sl.castShadow = true / i < N`（先红捕获全关违规，修复后全绿）。

### Class T — 夜间发光物「只自发光不照亮周围」且缺少按光源类型分层的统一实光工厂（`/correct` 2026-12-21）
- 证据（跨一区/二区多次重复发生）：
  1. `core/props/foliage_erosion.js:3170`（`buildBioMushrooms`）采用 `0 PointLight` 纯自发光着色器，深夜只有菌盖像素发亮、周围墙角与砖面漆黑一片；
  2. `zones/02_east_shops/layout.js:856–925`（`zone02Fireflies`）同样只建了 `T.Points` 粒子点而无配套实光，导致夜晚发光体悬浮在死黑中毫无环境照明意义，且不同类型光源之间没有视觉差异。
- 架构与门禁修复（L0 统一分层实光工厂 + L2 门禁）：
  - `core/props/shared_props.js`：新增并导出 `HKP.LIGHT_PROFILES` 与 `HKP.attachTypedLocalLight(parent, profileType, opts)`，按光源类型固化差异化光学特征（`bio_mushroom` 冷青紧致呼吸光、`firefly_swarm` 暖黄绿缓慢漂移闪烁光、`warm_window` 琥珀稳态暖光、`electric_spark` 冰蓝短促电弧光），全量 `decay = 2.0` 并自动注册 `HKLightBudgetGovernor` 与 `uNightMix` 昼夜曲线；
  - `core/props/foliage_erosion.js:4246`：`buildBioMushrooms({ mode: 'bio' })` 自动挂载 `bio_mushroom` 实光，任何分区调用即自动照亮周围墙角；
  - `zones/02_east_shops/layout.js:943–950`：为二区萤火虫群挂载 2 组 `firefly_swarm` 漂移实光，柔和照亮破口书店书架与楼梯，与冷青菌菇光和暖钨丝闪烁招牌形成三层夜景光效对比；
  - `tools/test_time_lighting_runtime.js`（Gate 11c）：强制校验 `LIGHT_PROFILES` / `attachTypedLocalLight` 存在且接入 `buildBioMushrooms` 与二区萤火虫群（先红捕获 3 处缺失，修复后全绿）。

### Class U — 萤火虫游离于资产库之外、三区各自私写割裂逻辑 + 一区 5 盏旧微光灯永久 `intensity = 0` 死代码（`/correct` 2026-12-21）
- 证据（在 3 个独立分区重复发生，且资产库缺失）：
  1. `zones/01_core_street/layout.js:1855–1933`：手写 `fireflyCount = 165` `T.Points` + `fireflyOpacity = { value: 0.0 }`（从未被任何循环更新）+ 5 盏 `bioLightTree/Road/Train/Park/Subway` 死灯（永久 `intensity = 0.0`），导致一区萤火虫既不亮也不照亮周围，且修改全局 `LIGHT_PROFILES` 对一区完全无效；
  2. `zones/02_east_shops/layout.js:883–960`：另写一套 `zone02Fireflies` `ShaderMaterial` + 手动外挂 2 盏 `attachTypedLocalLight('firefly_swarm')`，粒子与实光拆离；
  3. `zones/05_west_shrine/layout.js:2009–2056`：又写第三套 `westFireflyMat`（`MeshBasicMaterial` + 10 颗 `SphereGeometry` 小球）+ `westAnim.fireflies` 循环，零实光且未纳入资产库。
- 架构与门禁修复（L0 资产库单一真源 + 原子光物绑定 + L2 门禁）：
  - `core/props/foliage_erosion.js`：新增并导出统一资产 `buildFireflySwarm` 并注册至 `foliage_erosion` 资产包（`id: 'fireflySwarm'`，`variants: ['meadow', 'canopy', 'ruinCorner', 'caveSpores']`），在资产内部**原子绑定** GPU 粒子着色器与 `HKP.attachTypedLocalLight(root, 'firefly_swarm', ...)`，粒子透明度、雨雪衰减与实光强度全部由全局 `HKP.LIGHT_PROFILES.firefly_swarm` + `HKWeatherUniforms.uNightMix` 统一驱动；
  - `zones/01_core_street/layout.js`、`zones/02_east_shops/layout.js`、`zones/05_west_shrine/layout.js`：彻底删除三套手写萤火虫与 5 盏死灯，全量替换为 `HKProps.buildFireflySwarm`；
  - `tools/test_time_lighting_runtime.js`（Gate 13a/13b）：强制校验 `fireflySwarm` 注册在资产库且内部绑定 `firefly_swarm` 实光，扫描全仓 `zones/*/layout.js` 禁止任何手写萤火虫/死灯残余（先红捕获 9 项违规，修复后全绿）。

### Class V — GPU 固定灯光池按 `_records` 原始遍历顺序填槽导致近景/高优先级生物实光被挤出（`/correct` 2026-12-21）
- 证据：`core/engine/env_director.js:794–805` 在将活跃灯写入 6 槽 `pool.points` / `pool.spots` 时按场景树原始遍历顺序循环，未复用 `candidates` 的「优先级降序 + 距离升序」排序，导致先遍历到的地下洞穴灯抢占全部 6 槽、后续地表萤火虫/菌菇实光被静默丢弃。
- 架构与门禁修复（L0 排序填槽 + L2 门禁）：
  - `core/engine/env_director.js:790–815`：构建 `poolOrder` 按手电置顶 → `lightPriority` 降序 → `distSq` 升序填槽；
  - `tools/test_time_lighting_runtime.js`（Gate 13c）：强制锁定 GPU 池按排序序列填槽（先红捕获，修复后全绿）。

### Class W — IIFE 作用域隔离吞掉跨脚本共享状态（`dynamicShafts` 未导出导致光束卡死）+ 正交相机跳过 `HKOverviewCamera.flyTo` 漏设 `zoom`（`/correct` 2026-12-21）
- 证据（同类跨 IIFE 隐式全局与正交镜头缺陷）：
  1. `core/engine/scene_helpers.js:660` 在 `(function installHKSceneHelpers() { ... })()` 闭包内声明 `const dynamicShafts = []`，尾部导出 52 项时遗漏 `window.dynamicShafts`，导致 `core/engine/env_director.js:446`（`typeof dynamicShafts !== 'undefined'`）与 `zones/01_core_street/layout.js:1410` 在运行时永远为 `false`，一区与二区全部丁达尔光束和浮尘粒子从未旋转过一帧；旧 Gate 15 仅做源码正则而未测真实 `applyTimeLighting` 驱动 `cone.quaternion`，导致假阳性通过；
  2. `zones/02_east_shops/layout.js:874–896` 绕过 `HKOverviewCamera.flyTo` 直接写 `camera.position`，未对 `OrthographicCamera` 设置 `zoom` 和 `updateProjectionMatrix()`，且塞入多余的 2 个外围按钮，导致 3 个按钮全部拍到外围场景。
- 架构与门禁修复（L0 单一注册表 + L3 运行时行为门禁）：
  - `core/engine/scene_helpers.js`、`core/engine/env_director.js`、`zones/01_core_street/layout.js`：统一收口到 `HKRuntime.dynamicShafts`（同步别名 `window.dynamicShafts`），新建光束立即对齐 `_lastShaftDir`，每帧由 `env_director.applyTimeLighting` 驱动 `cone.position` / `cone.quaternion` 并 `updateMatrixWorld()`；
  - `zones/02_east_shops/layout.js`：仅保留单个 **`涵管洞口地下室`** 按钮，统一走 `HKOverviewCamera.flyTo({ pos: [11.40, -2.10, -14.50], target: [11.20, -2.65, -4.80], zoom: 3.8 })`；
  - `tools/test_time_lighting_runtime.js`（Gate 15e & Gate 16c）：先红捕获 `scene_helpers.js` 漏导出与 `zone02BasementCamBtn` 漏走 `flyTo`/`zoom`，并真实调用 `applyTimeLighting(7/17/22)` 校验 `cone.quaternion` 昼间旋转角 `>= 35°` 与夜间月光转向角 `>= 10°`，修复后全绿。

## 4. 门禁层级架构

| 层级 | 机制 | 覆盖缺陷 |
| --- | --- | --- |
| L0 架构 | 单一 tween 入口 `HKProps.tweenInteractable`；`HKOverviewInteract` cubic 队列；分部件 tag 路由；manifest/zone.meta SSOT；`shadowMap.autoUpdate = true` 与 `EnvDirector` 阴影矩阵↔深度贴图原子同步；`HKLightBudgetGovernor` 池化 `SpotLight` 阴影保留与优先级排序填槽；`HKProps.attachTypedLocalLight` 分层实光工厂；`HKProps.buildFireflySwarm` 与 `buildBioMushrooms` 资产库光物原子绑定；`HKRuntime.dynamicShafts` 单一光束注册表；`HKOverviewCamera.flyTo` 正交镜头统一入口；切面 `M.soil` 齐平地表 | 瞬移、双套实现、拆分漂移、阴影锯齿颤抖、地台浮空、招牌穿墙漏光、发光物不照亮周围、多区私造萤火虫、近景实光被挤出、IIFE 吞掉光束数组导致方向卡死、正交镜头漏设 zoom |
| L1 边界 | 分区禁写 `toggleLid/updateLid`；子资产碰撞/交互透传；clean kernel redlines | 旧交互复活、碰撞丢失 |
| L2 静态/构建 | `validate_props.py`；`audit_map_props.py --check-packs`；`test_glsl_shaders.js`；`test_time_lighting_runtime.js`（Gate 8 `autoUpdate=true`、Gate 10 二区审计、Gate 11a/b/c 切面/池化阴影/分层实光红线、Gate 12 二区贴地与亮度上限、Gate 13 统一萤火虫资产与池排序、Gate 15e 光束导出、Gate 16 地下室照明/水位/单镜头） | 红线、依赖漏包、GLSL 叶片隐身、地台断层、聚光灯去影、无实光发光物、多套萤火虫割裂、光束 IIFE 隔离 |
| L3 行为/门禁 | `test_dual_host_diff.py --strict-parity`；`test_time_lighting_runtime.js`（24h 连续光照 + 零失步帧 + 世界原点纹素对齐 + 运行时光束 `cone.quaternion` 真实旋转角）；`test_weather_runtime.js`（5 天气 + 野生动物交互）；`test_clean_overview_e2e.py`；`test_all_zones_e2e.py` | 瞬移、分部件错配、双宿主漂移、加载崩溃、阴影颤抖、光束假阳性卡死、天气/野生动物静默失效 |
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
