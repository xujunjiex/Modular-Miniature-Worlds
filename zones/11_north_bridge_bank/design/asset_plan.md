# 11_north_bridge_bank — Stage 2 资产盘点与建模工单清单

- **分区 ID**: `11_north_bridge_bank`
- **边界范围**: `x ∈ [-19.25, 35.50]`（宽 `54.75m`）× `z ∈ [-58.75, -34.75]`（长 `24.00m`），`baseY = -4.75m`，`streetY = 0.055m`，`waterY = -2.15m`
- **接缝契约**: 南接 `06_north_river_east_wetland`（`z = -34.75`，`design/seam_profile.json`）；当前已冻结 Stage 4 标定裸地形里程碑 **`milestone/z11-s4-bare-terrain`**（Route A：`DepthAnythingV2` 16-bit + 非共面 GT RANSAC + 正交射线反投影）。
- **参考基准**:
  - 人工审批英雄图（100% 忠实还原）：`design/concept_ref_view1_hero.jpg`（`design/concept_ref_view1_hero_aligned.png`）
  - 纯干裸地重建母图：`design/concept_dry_bare_view1.jpg` / `design/concept_dry_bare_view2_topdown.jpg`
- **独立建模与绑定规范**: 所有新增/专属资产工单均遵循 [04_ASSET_MODELING_AND_BINDING_SPEC.md](../../../docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md)（Track A 纯 Three.js `HKProps` + Track B Blender → `tools/export_blender_prop.py` → 量化 JSON 嵌薄 JS 工厂）。

---

## 一、直接复用清单（零新建代码，来自 `docs/PROP_CATALOG.md`）

| 区域 | `packId / propId` | 选用变体 (`variant`) | Builder (`HKProps.*`) | 贴地 | 预估数量与摆位说明 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 西岸里山乔木 | `foliage_erosion / heroTrees` | `ginkgo`, `pine`, `sakura`, `autumnMaple` | `buildHeroTrees` | `ground` | 10–14 株；山脊松/银杏/秋枫 + 中段樱花，忠实对齐 `concept_ref_view1_hero.jpg` |
| 西岸岩壁/路边植被 | `foliage_erosion / groundFlora` | `wildShrub`, `fern`, `grassTuft`, `wildflowerMeadow`, `moss` | `buildGroundFlora` | `ground` | 35–45 簇；沿花岗岩坎边缘、弯曲土径与坡脚过渡 |
| 西岸鹅卵石湾水岸 | `foliage_erosion / riverbankProps` | `reedClump`, `susukiClump`, `driftwood` | `buildRiverbankProps` | `ground` | 12–16 簇；鹅卵石浅滩及东岸护岸根部水线 |
| 西岸巨岩与碎石 | `foliage_erosion / landscapeRocks` | `mossBoulder`, `landslideRock`, `rubbleStone` | `buildLandscapeRocks` | `ground` | 18–25 组；加固岩崖转角、卵石滩水缘与护岸脚部 |
| 护岸与老屋藤蔓 | `foliage_erosion / wallVinesAndIvy` | `wallClimber`, `hangingCurtain`, `cornerWrap` | `buildWallVinesAndIvy` | `wall` | 6–10 组；点缀桥台混凝土翼墙、石砌护岸与老屋山墙 |
| 东岸木质电线杆 | `industrial_infra / utilityPole` | `woodPole` | `buildUtilityPole` | `ground` | 2 根；分列 Y 型土路上坡与渡口民居旁（配套下垂架空电线） |
| 东岸护岸栏杆 | `street_municipal / guardrail` | `standard`, `linkedRun` | `buildGuardrail` | `ground` | 2–3 段；护岸观景平台边缘与后坡道路外缘白/锈铁护栏 |
| 东岸路灯与站牌 | `street_municipal / streetPost` | `streetLamp`, `warningSign` | `buildStreetPost` | `ground` | 2–3 盏；渡口广场、桥台坡道口与上坡转角 |
| 渡口小报刊亭/售票亭 | `street_municipal / newsKiosk` | `standard` | `buildNewsKiosk` | `ground` | 1 座；候船棚东侧石阶平台口（对应参考图小售票亭） |
| 广场公告栏/邮筒/长椅 | `station_campus / noticeBoard`、`street_municipal / parkBench`、`street_municipal / streetLandmarks` | `town`, `classicIron`, `postBoxRound` | 对应 Builder | `ground` | 公告栏 1 + 长椅 1–2 + 复古圆筒邮筒 1 |
| 昭和民居生活细节 | `vehicles_mobility / bicycle`、`containers_debris / cratesAndBoxes`、`utilityBins`、`industrial_infra / acOutdoorUnit`、`wallUtilities` | `mamachari`, `woodCrate`, `beerCrate`, `hollowBucket`, `oilDrum`, `wallBracket`, `propaneTwin` | 对应 Builder | `ground`/`wall` | 少量点缀于 5 栋老屋门廊、侧墙与渡口仓库旁，避免杂乱 |
| 渡口木舟 | `water_facilities / woodenRowboat` | `riverWasen` | `buildWoodenRowboat` | `water` | 1–2 艘；系泊于 `woodenFerryPier` 栈桥两侧（`waterY = -2.15`） |
| 桥台警示航标灯 | `street_municipal / bridgeBeacon` | `pierWarning` | `buildBridgeBeacon` | `ground` | 1 座（**传 `noLocalLight: true`**，防触发 Gate L2 6 槽灯光池分裂） |
| 夏夜萤火虫 | `foliage_erosion / fireflySwarm` | `meadow`, `canopy` | `buildFireflySwarm` | `ground` | 2–3 组；西岸山坡与河湾芦苇边 |

---

## 二、新增公共资产清单（先入库 `core/props/` + `manifest.json`，再铺入 11 区）

| # | 归属 Pack / `propId` | 变体 (`variants`) | 建模轨道 | 贴地 / 标高 | 绑定要求（轻度标配） |
| :-: | :--- | :--- | :--- | :--- | :--- |
| 1 | `water_facilities / woodenFerryPier` | `timberJetty` | **Track A**（纯 Three.js JS） | `water`（甲板 `≈ -1.35m`，桩底 `≤ -3.3m` 低于 `waterY = -2.15`） | `COL_WALK_` 可踩踏甲板 + 系泊木桩 + 栈桥小灯笼接 `uNightMix` 与点击开关 + 轻微水波呼吸 |
| 2 | `street_municipal / ferryWaitingShed` | `timberShelter` | **Track A**（纯 Three.js JS） | `ground`（底面 `y = 0`） | 4–6 根木柱、斜顶波纹/旧瓦雨棚、背风挡板、内置长椅 + 顶棚暖光吊灯（`HKLightingFX` `fixture_warm` + 点击开关） |
| 3 | `composite_assemblies / showaFerryHouse` | `twoStoryTile`, `rustTinWorkshop`, `compactTownhouse` | **Track B**（Blender → `export_blender_prop.py` → 薄 JS 工厂） | `ground`（底面 `y = 0`） | 覆盖东岸 **5 栋** 阶梯昭和民居/仓库；独立 `EMISSIVE_window` 暖窗接 `uNightMix` + 每栋 1 个 `LIGHT_fixture_warm` 檐下锚点 + `COL_` 盒 + 点击开关门廊/窗灯 |

> **变体说明**：5 栋东岸建筑通过 `showaFerryHouse` 3 个变体 + 旋转/镜像/轻微缩放与配色微调组合：
> - 靠铁轨左侧 2 栋：`compactTownhouse`（后）+ `rustTinWorkshop`（前，锈铁皮屋顶仓库）；
> - 右侧山坡 3 栋：`twoStoryTile`（后中主屋）+ `compactTownhouse`（后右）+ `rustTinWorkshop`（前中双坡铁皮铺）/ `twoStoryTile`（前右二层瓦房）。

---

## 三、11 区专属土木结构清单（Track B · 在 `zone11_calibrated_rig.blend` 内贴合地形建）

| # | 结构名称 | 位置锚点 | 核心构造与接缝约束 |
| :-: | :--- | :--- | :--- |
| 4 | **北岸混凝土铁桥桥台 + 北延弯曲铁轨** | 轴线对齐 `06` 区铁桥 `x ≈ 16.90`，封接 `z = -33.85` 断墩水面缺口 | 带收分斜翼墙的旧化混凝土桥台（`COL_` + `COL_WALK_`）+ 碎石道床 + 向北弧形延伸的单线钢轨与枕木（直到 `z = -58.75` 切面封口） |
| 5 | **东侧弧形石砌渡口护岸 + 石阶 + 东角补封** | 环绕东岸渡口湾至东边界 `x = 35.50` | 弧形砌石护岸墙（坡率 `1:0.25`）+ 下水渡口石阶（对齐 `woodenFerryPier`）+ **补封 `06` 区 `eastBankMesh` 止于 `z = -34.20` 留下的 `0.55m` 东角小缺口**（`x = 35.50, z ∈ [-34.75, -34.20]`） |

---

## 四、昼夜光影层级（东暖西静 · 严格满足 Gate L2）

- **西岸里山（`quiet_natural`）**：零人工路灯，仅靠月光与 2–3 组 `fireflySwarm` 营造静谧自然暗部，烘托东岸渡口灯火。
- **东岸渡口小镇（`warm_harbor`）**：
  - **主暖光锚点（`≤ 6` 槽本地光源预算）**：候船棚吊灯 `1` + 5 栋老屋中前排 3 栋代表檐下暖光 `3` + 栈桥码头主灯笼 `1` + 广场路灯 `1` = 合计 **`6` 个**；
  - **纯自发光补充（不占本地光源槽）**：其余民居 `EMISSIVE_window` 暖窗、后排路灯玻璃罩、`newsKiosk` 窗灯、`bridgeBeacon`（`noLocalLight: true`）。

---

## 五、可直接复制给网页端 Gemini 的单资产短任务工单

> 每次只发 1 条给网页端 Gemini（配合本地 Blender MCP），完成后独立验收再发下一条：

- **工单 T1 · `woodenFerryPier`（Track A · 纯 JS）**
  > 请只读 `docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md`，在 `core/props/water_facilities.js` 新增 `buildWoodenFerryPier`（并登记 `core/props/manifest.json`）：约 `5.6m × 2.4m` 昭和木质渡船栈桥，甲板顶面高于 `waterY=-2.15` 约 `0.8m`、木桩埋深至 `-3.4m`、含系泊桩与 1 盏可点击切换/接 `uNightMix` 的栈桥小灯笼、`COL_WALK_` 可踩踏甲板；完成后跑 `python tools/validate_props.py`。
- **工单 T2 · `ferryWaitingShed`（Track A · 纯 JS）**
  > 请只读 `docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md`，在 `core/props/street_municipal.js` 新增 `buildFerryWaitingShed`（并登记 `core/props/manifest.json`）：约 `4.4m × 2.0m × 2.75m` 做旧木质渡口候船棚，6 根木柱、背风板、旧瓦/铁皮斜顶、内置长椅、1 盏接 `HKLightingFX('fixture_warm')` 与 `uNightMix` 点击开关的暖光吊灯、局部 `COL_` 碰撞盒；完成后跑 `python tools/validate_props.py`。
- **工单 T3 · `showaFerryHouse`（Track B · Blender → 量化 JSON）**
  > 请只读 `docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md`，用本地 Blender MCP 硬表面放样构建昭和渡口民居家族 3 个变体（`twoStoryTile` ~`6.2×5.0×5.8m`、`rustTinWorkshop` ~`5.4×4.4×4.6m`、`compactTownhouse` ~`4.6×4.2×5.0m`），按 `EMISSIVE_` / `COL_` / `LIGHT_fixture_warm_` 规范命名，贴 4 视角 `look` 自检，用 `tools/export_blender_prop.py` 导出量化 JSON 并包成薄 JS 工厂挂到 `core/props/composite_assemblies.js` + `manifest.json`。
- **工单 T4 · 11 区北岸桥台与弯曲铁轨（Track B · Blender）**
  > 请只读 `docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md`，在 `zones/11_north_bridge_bank/design/zone11_calibrated_rig.blend` 中对照 `concept_ref_view1_hero_aligned.png` 建造对齐 `x=16.90` 的北岸混凝土桥台（封闭与 `06` 区 `z=-33.85` 断墩间的水面缺口）及向北弯曲单线钢轨/枕木，贴 4 视角 `look` 自检并导出 `design/z11_bridge_abutment.json`。
- **工单 T5 · 11 区弧形石砌护岸、石阶与东角补封（Track B · Blender）**
  > 请只读 `docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md`，在 `zone11_calibrated_rig.blend` 建造东侧弧形石砌护岸墙（含下水渡口石阶）并补封 `x=35.50, z∈[-34.75,-34.20]` 的 `0.55m` 东角缺口，贴 4 视角 `look` 自检并导出 `design/z11_stone_quay.json`。

---

## 六、下一阶段（Stage 3 · 米制蓝图与白模占位）

1. 生成 `zones/11_north_bridge_bank/design/blueprint.json` + `plan.svg` + `heightmap.svg`，精确锁死 5 栋老屋 OBB、候船棚、栈桥、桥台与护岸坐标（0 越界、0 重叠、接缝 `≤ 0.02m`）。
2. 在 `layout.js` 中先用纯色**极简白模占位盒（Greybox）**预览整体体量/比例/动线，导出教程第 5 组同机位截图到 `D:\xjj20\Desktop\Zone11_Tutorial_Assets\05_s3_greybox_layout\`。
3. 白模确认通过后，按 **T1/T2 → T3 → T4/T5 → 复用资产与昼夜联调** 逐件替换并打里程碑标签。
