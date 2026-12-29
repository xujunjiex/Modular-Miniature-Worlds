# 09_west_satoyama — Stage 2 资产盘点与地形/光影蓝图

- **分区 ID**: `09_west_satoyama`
- **边界范围**: `x ∈ [-41.25, -19.25]`（宽 `22.0m`）× `z ∈ [-7.25, 18.0]`（长 `25.25m`），`baseY = -4.75m`，`streetY = 0.055m`，`waterY = -2.15m`（注：原北侧 `z ∈ [-34.75, -7.25]` 河谷/大坝/水库/机房已拆分独立至 `10_west_dam_river`，其蓝图与接缝契约见 `zones/10_west_dam_river/design/`）
- **接缝契约**: `zones/09_west_satoyama/design/seam_profile.json`（东接 `05_west_shrine` `x = -19.25`, `z ∈ [-7.25, 18.0]` 实测 $C^0 = 0.000\text{m}$ / $C^1 \le 0.20$；北接 `10_west_dam_river` `z = -7.25`, `x ∈ [-41.25, -19.25]`）
- **参考基准**: 双视角裸地参考图 `watermarked_img_17195919675000412730.jpg`（正面斜俯视）与 `watermarked_img_3000970559502875883.jpg`（正顶视）— **当前状态：`external_not_committed`（尚未入仓，建议落地到 `zones/09_west_satoyama/design/ref_front_34.jpg` 与 `ref_top_down.jpg`）**。当前 Stage 4 保持零植被纯地形验收，Stage 5 再按本清单补齐植被与街具。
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
| 山道与台地石灯笼 | `shrine_heritage / stoneLantern` | `standing` | `buildStoneLantern` | `ground` | 4–5 座；中层石垣空台地入口成对布置，盘山石阶拐角 2–3 座 |
| 山神/地藏小龛 | `shrine_heritage / jizoAndFox` | `jizoShrine` | `buildJizoAndFox` | `ground` | 2 座；中层石垣台地北侧岩壁凹龛与上山石阶折返点 |
| 辅助弧形石阶衔接 | `shrine_heritage / stoneStairs` | `curvedPath` | `buildStoneStairs` | `ground` | 1–2 段；用于连接 `05` 区后山小径 (`z = 1.4, y = 3.89m`) 起步段 |
| 台地老式手压水井 | `water_facilities / waterPumpWell` | `castIronPump` | `buildWaterPumpWell` | `ground` | 1 座；保留于中层石垣台地东侧（参考图同位置），作为空台地的视觉锚点 |
| 隧道洞内警示红灯 | `street_municipal / bridgeBeacon` | `pierWarning` | `buildBridgeBeacon` | `ground` | 1 座；嵌于隧道洞顶/侧壁暗部，提供克制的暗红警示微光 |
| 塌方区废弃轨枕 | `industrial_infra / railAndWorkYard` | `woodSleeper` | `buildRailAndWorkYard` | `ground` | 6–10 根；散落于隧道口塌方碎石间，呼应 `05` 区地铁残骸 |
| 山道休息木凳 | `street_municipal / parkBench` | `backless` | `buildParkBench` | `ground` | 1–2 张；可置于中层空台地边缘观景侧，不侵占预留建筑核心区 |

---

### 2. 变体扩展清单（扩展现有 `core/props/` 家族，向下兼容 `manifest.json`）

| 所属 Pack / 家族 | 新增变体 (`variant`) | 视觉目标（对齐双视角里山参考图） | 技术要点 |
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
| **西升里山地形网格 + 西/北/南地质岩层剖面** | `x ∈ [-41.25, -19.25]`, `z ∈ [-7.25, 18.0]` | 东边界 `x = -19.25` 严格锁定 `seam_profile.json` 与 `05_west_shrine` 双向焊接（$C^0 = 0.000\text{m}$）；北边界 `z = -7.25` 对接 `10_west_dam_river`；西/北/南外立面带完整地质剖面至 `baseY = -4.75m`，严禁空壳薄片 |
| **西侧三阶岩坎与西北观景石台** | `x ∈ [-41.25, -33.2]`, `z ∈ [-5.5, 8.5]`, `y ≈ 5.5 ~ 11.4m` | 对齐双视角参考图三层弧形岩坎与西北平顶花岗岩悬台；Stage 5 如需局部悬挑细节按 Blender → J2 量化数据回流 |
| **盘山 S 形踏步石与登山石阶** | 东接 `05` 踏步石 U6 `(-19.25, 1.47)` → 南弯 `(-25.03, 7.87)` → 西北山脊 `(-38.91, -2.38)` | 独立厚实切石踏步块，贴地铺设，确保与未来 `mountainTrailFence` 无穿模 |
| **南侧塌方混凝土地铁隧道洞门与锈蚀铁轨** | 轴线严格对齐 `05` 区地铁 `z = 16.30m`, 轨面 `y = -4.25m`, 洞顶 `y = -0.65m`；洞门位于 `PORTAL_X = -35.00m` | 经典斜山墙混凝土洞门 + `5.6m` 斜坡翼墙 + 内部深暗洞腔与防雪遮蔽注册（`registerSnowShelter`）+ 贯通至东接缝 `x = -19.25` 的直轨与枕木 |

> 注：原 **西北岩谷溪流、昭和水电大坝、跌水与红砖机房基台**（`z ∈ [-34.75, -7.25]`）已拆分迁至 `zones/10_west_dam_river/`（含水草 `bioWaterweed` 与河岸 `riverbankProps`）。

---

## 二、地形高程分区逻辑（仅 `09_west_satoyama` 南半段）

| 分区带 | 范围 (`x`, `z`) | 目标高程 (`y`) | 坡向与衔接逻辑 |
|---|---|---|---|
| **A. 东接缝与洼地草坪带** | `x ∈ [-30.0, -19.25]`, `z ∈ [-7.25, 9.5]` | `3.15m ~ 4.40m` | 100% 锁定 `seam_profile.json` 东界，平缓承接 `05` 神社后山与踏步石 U6 |
| **B. 西侧三阶弧形岩坎带** | `x ∈ [-41.25, -33.2]`, `z ∈ [-1.5, 8.5]` | `5.50m ~ 10.50m` | 3 层向东南弯曲的平顶草台 + 陡崖面 |
| **C. 西北主山背与北接缝带** | `x ∈ [-41.25, -19.25]`, `z ∈ [-7.25, -1.5]` | `4.15m ~ 11.40m` | 北缘 `z = -7.25` 衔接 `10_west_dam_river`，西端抬升至全区最高山背 |
| **D. 南坡塌方碗坑与隧道走廊** | `x ∈ [-41.25, -19.25]`, `z ∈ [9.2, 18.0]` | 北坡 `3.2m ~ 8.5m`；铁轨走廊削平至 `-4.25m` | 东接 `05` 区滑坡坑与地铁车厢，`PORTAL_X = -35.00m` 设中空混凝土隧道洞门 |

---

## 三、昼夜光影层级规划（静谧自然夜景 `quiet_natural`，对齐 `05_SPECIAL_LIGHTING_SPEC.md`）

1. **主控原则**：不设任何大功率路灯或泛光灯，保持西侧里山作为「城镇灯火边缘的静谧自然暗部」的视觉层次，避免与 `05` 神社暖光及 `06` 河岸冷月光冲突；所有自发光与局部光源均绑定至具体资产（`HKLight` / 资产内联光源），杜绝无载体悬空光与矩形光斑切边。
2. **夜景四级微光层级**：
   - **L1 导引暖光（低饱和琥珀色 `#ffb86b`）**：4–5 座 `stoneLantern`（台地入口 2 座 + 盘山石阶拐点 2–3 座），仅做石灯笼火袋自发光 + 极小半径柔和点光（无硬切边），勾勒上山动线。
   - **L2 洞穴叙事警示光（暗红色 `#ff3b2f`）**：隧道洞内深处 1 处 `bridgeBeacon:pierWarning`，微弱慢频呼吸闪烁，仅照亮拱壁局部混凝土肌理。
   - **L3 生物荧光点缀（冷青蓝 `#5ce6d8` + 暖黄绿 `#d9ff70`）**：隧道口潮湿轨旁 3–4 簇 `bioMushrooms`（青蓝微光）+ 山道/竹林 `fireflySwarm`（暖黄绿浮游微粒）。

---

## 四、Stage 5 精修验收批次计划（按已锁定节奏）

白盒（Stage 4）通过后，按以下 4 个批次推进并分批验收：
1. **第 1 批（生态与新公共植被）**：`heroTrees:japaneseCedar` + `bambooGrove` + `mountainTrailFence` + `mossyStoneMarker`（先过 Studio 1:1 校验，再铺入分区）
2. **第 2 批（地形肌理与岩崖细节）**：西升山体三阶岩坎悬挑细节（Blender → J2 量化数据回流）、S 形踏步石与登山石阶精修
3. **第 3 批（南侧隧道地标）**：塌方混凝土隧道洞门、暗部洞腔、锈蚀钢轨与滑坡落石叙事细节
4. **第 4 批（昼夜光影终调与全量回归）**：夜景三级微光联调 + 全量自动化门禁一次性收口
