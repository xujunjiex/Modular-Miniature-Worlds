# 09_west_satoyama — Stage 2 资产盘点与地形/光影蓝图

- **分区 ID**: `09_west_satoyama`
- **边界范围**: `x ∈ [-33.25, -19.25]`（宽 `14.0m`）× `z ∈ [-34.75, 18.0]`（长 `52.75m`），`baseY = -4.75m`，`streetY = 0.055m`，`waterY = -2.15m`
- **接缝契约**: `zones/09_west_satoyama/design/seam_profile.json`（东接 `05_west_shrine` `x = -19.25` 高程误差 `≤ 0.02m`；东北接 `06_north_river_east_wetland` 水面 `y = -2.15m`）
- **参考基准**: `image_a60ada.jpg`（保留抬升山体、盘山石阶、多级石垣、竹林/杉林/枫树植被、西北岩谷溪流与石砌拦水堰跌水、南侧塌方地铁隧道洞门；**明确排除**中层台地上的缆车站/凉亭/天文台建筑，保留干净石垣空台地）
- **程序化资产构建策略（融合 `@img2threejs` 原则）**: 本仓库全程使用纯 Three.js r187 `HKProps` 程序化几何体（不引入外部付费 GLB/Tripo 生成器）。Stage 5 制作新增公共资产与专属地标时，沿用「结构拆解（macro→meso→micro）→ 倒角与厚壁体积构造 → 多视角（0°/90°/180°/270°）Studio 外观验收」的渐进打磨纪律，确保每件新增资产在 Studio 与主场景中 1:1 一致。

---

## 一、资产盘点清单（对照 `core/props/manifest.json`）

### 1. 直接复用清单（零代码改动，直接从 `HKProps` 实例化）

| 用途区域 | `packId / propId` | 选用变体 (`variant`) | Builder | `mountType` | 预估数量与摆位说明 |
|---|---|---|---|---|---|
| 山坡秋色与乔木层 | `foliage_erosion / heroTrees` | `autumnMaple`, `ginkgo`, `pine` | `buildHeroTrees` | `ground` | 10–14 株；红枫/银杏点缀中层石垣西侧与南坡，松树衔接 `05` 神社后山 |
| 岩崖与塌方落石 | `foliage_erosion / landscapeRocks` | `mossBoulder`, `landslideRock`, `rubbleStone` | `buildLandscapeRocks` | `ground` | 25–35 组；苔藓巨石围合溪谷与石阶转角，滑坡碎石堆叠于南侧塌方坑与隧道口 |
| 林下地被与灌木 | `foliage_erosion / groundFlora` | `wildShrub`, `fern`, `grassTuft`, `moss`, `wildflowerMeadow` | `buildGroundFlora` | `ground` | 40+ 簇；填充石阶两侧、岩缝、竹林林下与石垣根部 |
| 隧道洞门与石垣藤蔓 | `foliage_erosion / wallVinesAndIvy` | `wallClimber`, `hangingCurtain`, `cornerWrap` | `buildWallVinesAndIvy` | `wall` | 8–12 组；垂挂于混凝土隧道拱顶、翼墙及中层石垣砌石缝 |
| 隧道口与阴湿林下发光菌 | `foliage_erosion / bioMushrooms` | `cluster`, `bellLantern`, `shelfBracket` | `buildBioMushrooms` | `ground` | 6–8 簇；青蓝微光点缀隧道洞口铁轨两侧与岩洞暗处 |
| 山林与洞口萤火/孢子 | `foliage_erosion / fireflySwarm` | `canopy`, `meadow`, `caveSpores` | `buildFireflySwarm` | `ground` | 4–6 组；竹林、石阶林间用 `canopy/meadow`，隧道深处用 `caveSpores` |
| 溪流与河道水草 | `foliage_erosion / bioWaterweed` | `kelpRibbon`, `fanFrond` | `buildBioWaterweed` | `ground` | 8–12 簇；铺设于跌水潭底与北侧入河段（`y ≈ -3.4m ~ -2.3m`） |
| 河岸生态点缀 | `foliage_erosion / riverbankProps` | `reedClump`, `driftwood`, `susukiClump` | `buildRiverbankProps` | `ground` | 8–10 组；北侧溪谷入河口两岸过渡衔接 `06` 区 |
| 山道与台地石灯笼 | `shrine_heritage / stoneLantern` | `standing` | `buildStoneLantern` | `ground` | 4–5 座；中层石垣空台地入口成对布置，盘山石阶拐角 2–3 座 |
| 山神/地藏小龛 | `shrine_heritage / jizoAndFox` | `jizoShrine` | `buildJizoAndFox` | `ground` | 2 座；中层石垣台地北侧岩壁凹龛与上山石阶折返点 |
| 辅助弧形石阶衔接 | `shrine_heritage / stoneStairs` | `curvedPath` | `buildStoneStairs` | `ground` | 1–2 段；用于连接 `05` 区后山小径 (`z = 1.4, y = 3.89m`) 起步段 |
| 台地老式手压水井 | `water_facilities / waterPumpWell` | `castIronPump` | `buildWaterPumpWell` | `ground` | 1 座；保留于中层石垣台地东侧（参考图同位置），作为空台地的视觉锚点 |
| 隧道洞内警示红灯 | `street_municipal / bridgeBeacon` | `pierWarning` | `buildBridgeBeacon` | `ground` | 1 座；嵌于隧道洞顶/侧壁暗部，提供克制的暗红警示微光 |
| 塌方区废弃轨枕 | `industrial_infra / railAndWorkYard` | `woodSleeper` | `buildRailAndWorkYard` | `ground` | 6–10 根；散落于隧道口塌方碎石间，呼应 `05` 区地铁残骸 |
| 山道休息木凳 | `street_municipal / parkBench` | `backless` | `buildParkBench` | `ground` | 1–2 张；可置于中层空台地边缘观景侧，不侵占预留建筑核心区 |

---

### 2. 变体扩展清单（扩展现有 `core/props/` 家族，向下兼容 `manifest.json`）

| 所属 Pack / 家族 | 新增变体 (`variant`) | 视觉目标（对齐 `image_a60ada.jpg`） | 技术要点 |
|---|---|---|---|
| `foliage_erosion / heroTrees` | `japaneseCedar`（日本柳杉/高耸针叶杉） | 参考图北侧与山脊线成片深绿尖塔形高大杉树，与现有圆冠松树 `pine` 形成高度与轮廓对比 | 多层错落锥形枝叶簇 + 细直暗褐树干 + `seed` 驱动高度/倾角/层数变化，带风摆动画钩子 |

---

### 3. 新增公共资产清单（Stage 5 优先入库 `core/props/` + `manifest.json`，过 Studio 一致性门禁）

| 归属 Pack | 新资产 ID (`propId`) | 变体 (`variants`) | `mountType` | 功能与视觉设计要点 |
|---|---|---|---|---|
| `foliage_erosion` | `bambooGrove` | `denseClump`, `slenderEdge` | `ground` | 中层台地西侧与溪谷边缘的日式毛竹丛；分节竹竿（节环凸起 + 渐细弯曲）+ 轻薄分层竹叶簇 + `seed` 随机株数与弯度 + 柔和风摆动画 |
| `shrine_heritage` | `mountainTrailFence` | `singleSpan`, `linkedRun` | `ground` | 参考图盘山石阶与台地边缘的风化圆木桩 + 横木/麻绳山道护栏；支持按路径点连续贴地生成，随地形坡度自动抬升 |
| `shrine_heritage` | `mossyStoneMarker` | `roadsideStele`, `smallCairn` | `ground` | 山道上段与岩阶转角处的古旧苔藓石碑/石堆路标，增强里山纵深感与历史叙事 |

---

### 4. 专属地标构筑物与地形系统清单（归属 `zones/09_west_satoyama/` 私有构建）

| 构筑物 / 系统 | 世界坐标锚点（预估，Stage 3 精确化） | 设计与规范约束 |
|---|---|---|
| **西升里山地形网格 + 西/南地质岩层剖面** | `x ∈ [-33.25, -19.25]`, `z ∈ [-34.75, 18.0]` | 东边界 `x = -19.25` 严格锁定 `seam_profile.json` 51 点高程（误差 `≤ 0.02m`）；向西持续抬升；西/南外立面带完整地质土层、裸露树根与深岩基底至 `baseY = -4.75m`，严禁空壳薄片 |
| **多级石垣挡土墙与预留空台地** | 台地中心约 `x ∈ [-29.0, -23.5]`, `z ∈ [-1.5, 3.0]`, `y ≈ 6.0 ~ 6.2m` | 3D 立体块石砌筑挡土墙（带青苔缝与石阶护壁）；台地核心保留约 **`5.5m × 4.5m` 干净空地**（仅边缘保留手压水井、一对石灯笼、低矮木护栏与北侧小地藏龛），不放缆车站或凉亭，为未来地标建筑预留平基底座 |
| **盘山石阶系统（下段 + 上段）** | 下段接 `05` 后山小径 `(-19.25, 3.89, 1.4)` → 中层台地 `y=6.2m`；上段向西北折返攀升至山脊 `y≈8.5m` | 独立厚实踏步石块 + 两侧挡石边牙，随坡度自然转折，确保与 `mountainTrailFence` 无穿模 |
| **西北岩谷溪流、石砌拦水堰与 3D 体积跌水** | `x ∈ [-33.25, -24.0]`, `z ∈ [-34.75, -7.25]` | 上游山溪自西南高谷 (`y ≈ 1.2m` → `0.2m`) 经石砌拦水堰跌落入下潭，再平缓汇入北侧主河道 `waterY = -2.15m`（严格无缝衔接 `06_north_river_east_wetland`）；遵循 `01_SPECIAL_WATER_SPEC.md`，跌水使用 3D 体积水幕 + 水雾泡沫，严禁薄纸片 |
| **南侧塌方混凝土地铁隧道洞门与锈蚀铁轨** | 轴线严格对齐 `05` 区地铁 `z = 16.30m`, 轨面 `y = -4.10m`, 洞顶 `y = -1.48m`；洞门位于 `x ≈ -27.5 ~ -25.5m` | 厚实拱形混凝土洞门（带翼墙、裂缝、垂挂藤蔓）+ 内部深暗洞腔（防穿帮黑盒）+ 延伸至东接缝 `x = -19.25` 的双股锈蚀钢轨与枕木，与 `05` 区埋藏车厢与塌方坑自然连通；洞内嵌 `bridgeBeacon:pierWarning` 暗红警示灯与洞口青蓝发光菌 |

---

## 二、地形高程分区与水体/排水逻辑

| 分区带 | 范围 (`x`, `z`) | 目标高程 (`y`) | 坡向与衔接逻辑 |
|---|---|---|---|
| **A. 东接缝过渡带** | `x = -19.25`, `z ∈ [-7.25, 18.0]` | `3.15m ~ 4.15m`（南塌方坑跌至 `-3.95m`） | 100% 锁定 `seam_profile.json`，`z ∈ [1.0, 2.0]` 接神社后山步道 |
| **B. 中层石垣预留台地** | `x ∈ [-29.0, -23.5]`, `z ∈ [-1.5, 3.0]` | `6.0m ~ 6.2m`（平整台面） | 比东侧神社高约 `2.2m`，通过南/东两侧石垣挡土墙稳固支撑 |
| **C. 西北主山脊与深林带** | `x ∈ [-33.25, -21.0]`, `z ∈ [-14.0, -2.0]` | `6.5m ~ 9.2m`（向西/西北持续攀升） | 形成全图西侧最高天际线屏障，种植高大 `japaneseCedar` 与 `pine` |
| **D. 西北岩谷溪流与入河口** | `x ∈ [-33.25, -19.25]`, `z ∈ [-34.75, -12.0]` | 溪谷阶梯 `0.5m → -1.1m → -2.15m`（河床 `-3.55m`） | 岩崖夹持山溪，经低矮石砌拦水堰跌落至 `-2.15m` 后向东平直接入 `06` 区河道 |
| **E. 南坡林带与塌方隧道坑** | `x ∈ [-33.25, -19.25]`, `z ∈ [4.0, 18.0]` | 北侧山坡 `3.2m → 6.5m`；`z > 12.27m` 陡切塌方坑至 `-4.10m` | 与 `05` 区 `landslideCollapseRimZ = 12.271m` 滑坡陡坎连续过渡，西端露出混凝土隧道洞门 |

---

## 三、昼夜光影层级规划（静谧自然夜景 `quiet_natural`，对齐 `05_SPECIAL_LIGHTING_SPEC.md`）

1. **主控原则**：不设任何大功率路灯或泛光灯，保持西侧里山作为「城镇灯火边缘的静谧自然暗部」的视觉层次，避免与 `05` 神社暖光及 `06` 河岸冷月光冲突；所有自发光与局部光源均绑定至具体资产（`HKLight` / 资产内联光源），杜绝无载体悬空光与矩形光斑切边。
2. **夜景四级微光层级**：
   - **L1 导引暖光（低饱和琥珀色 `#ffb86b`）**：4–5 座 `stoneLantern`（台地入口 2 座 + 盘山石阶拐点 2–3 座），仅做石灯笼火袋自发光 + 极小半径柔和点光（无硬切边），勾勒上山动线。
   - **L2 洞穴叙事警示光（暗红色 `#ff3b2f`）**：隧道洞内深处 1 处 `bridgeBeacon:pierWarning`，微弱慢频呼吸闪烁，仅照亮拱壁局部混凝土肌理。
   - **L3 生物荧光点缀（冷青蓝 `#5ce6d8` + 暖黄绿 `#d9ff70`）**：隧道口潮湿轨旁 3–4 簇 `bioMushrooms`（青蓝微光）+ 竹林/溪谷/山道 `fireflySwarm`（暖黄绿浮游微粒）。
   - **L4 水体微反光**：溪谷跌水泡沫与水下 `bioWaterweed` 仅接受月光高光与极淡环境冷蓝反射，与 `06` 区北河夜景无缝融为一体。

---

## 四、Stage 5 精修验收批次计划（按已锁定节奏）

白盒（Stage 4）通过后，按以下 4 个批次推进并分批验收：
1. **第 1 批（生态与新公共植被）**：`heroTrees:japaneseCedar` + `bambooGrove` + `mountainTrailFence` + `mossyStoneMarker`（先过 Studio 1:1 校验，再铺入分区）
2. **第 2 批（地形肌理与水体地标）**：西升山体岩崖细节、多级石垣砌块、盘山石阶、西北岩谷溪流与石砌拦水堰 3D 跌水
3. **第 3 批（南侧隧道地标）**：塌方混凝土隧道洞门、暗部洞腔、锈蚀钢轨与滑坡落石叙事细节
4. **第 4 批（昼夜光影终调与全量回归）**：夜景四级微光联调 + 全量 6 项自动门禁（边界、场景、Studio 一致性、光照一致性等）一次性收口
