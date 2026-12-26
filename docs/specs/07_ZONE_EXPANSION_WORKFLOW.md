# 07 · 光坂町模块化场景【标准扩展工作流规范】（v1.0）

> **适用范围**：光坂町（Hikarizaka）任何**新增独立分区**（`zones/<NN_zone_id>/`）或**现有分区跨边界扩建**任务。
> 本规范与现有 `00~05` 六份资产/渲染 SSOT 规范及 `06_RUNTIME_UNIFICATION_PLAN.md` 严格正交互补：**不重复定义建模/水体/植被/交互/光照底层细则**，而是锁定「从用户构想到最终入库上线」的端到端 6 阶段工程管线、产物目录契约、人工拍板节点与自动化放行门禁。

---

## 一、核心原则与工程铁律

1. **接缝契约先行（Seam-First）**：在截周边图、画概念图或画平面图之前，必须先从相邻旧分区源码与 `zone.meta.json` 提取精确的共享边界高程曲线 $y_{\text{seam}}$、水位、地下空腔剖面与 `bounds` 红线，杜绝“图很美但接不上地/出现黑洞”。
2. **机读蓝图防穿模前置（Blueprint-as-Data）**：写第一行 Three.js 场景代码之前，必须先产出世界米制 1:1 坐标的 `blueprint.json`（唯一真源）及其渲染出的 `plan.svg` 与 `heightmap.svg`，并跑通 2D/2.5D 脚印重叠与越界预检。
3. **白盒验证先行（Greybox Before Polish）**：先搭接缝严密的地形、水体/地下剖面与真实碰撞体量占位块，让用户在实机总览中确认体量、视线、动线与昼夜主光关系；未通过白盒审查绝不投入重资产精修。
4. **公共资产库先行（Library-First）**：凡具备跨区复用价值的单体或变体，必须先按 `00~05` 规范写入 `core/props/*.js` + `core/props/manifest.json`（当前基线：12 独立包 / 74 族 / 226 变体）并通过 Studio/Scene 一致性门禁，再回填进新分区；仅唯一性地标构筑物（如某区专属建筑壳体、山体隧道洞门）留在 `zones/<NN_zone_id>/`。
5. **零核心改动接入（Zero-Core-Edit）**：新分区参照 `zones/99_template_demo/` 标准三件套（`zone.meta.json` + `assets.manifest.json` + `layout.js`），严禁在 `core/` 中硬编码新分区碰撞盒或私有道具，由 `tools/runtime_manifest.py`、`tools/dev_server.py` 与 `tools/merge.py` 自动发现装配。

---

## 二、两项关键工程选型结论（源码对比定案）

### 选型 A：Stage 1 周边实机采图方式

| 方案 | 实测对比结论 | 维护成本与调用体验 |
| :--- | :--- | :--- |
| 方案 A1：扩展 `tools/capture_lighting_qa.js` | 该脚本强耦合 4 时段光照 QA（17:45/18:30/22:00/bloom）、固定 `ALL_ZONES` 列表与 `dist/_lighting_qa_shots/` 输出，混入自由机位扩展取景会污染光照回归 CI。 | 耦合高、参数臃肿 |
| **方案 A2（推荐定案）：新建独立轻量 `tools/capture_zone_context.js`** | 复用 `capture_lighting_qa.js` 同源的硬件 GPU Chrome/Edge CDP 启动与 `killTree` 清理机制，专职接受 `--zones <邻区列表> --edge <west\|east\|north\|south> --out zones/<NN>/design/ --hours 14.5,22.0`，自动截取等轴测俯视 + 接缝侧视实机图。 | **职责纯粹、命令一行直达、零污染现有光照 QA** |

### 选型 B：Stage 3 蓝图机读格式

| 方案 | 实测对比结论 | 可靠性与改图成本 |
| :--- | :--- | :--- |
| 方案 B1：纯 SVG 内嵌 `data-*` 属性单文件 | 手改或 LLM 局部编辑 XML `<g transform="translate(...)" data-x="...">` 时极易出现视觉图形与 `data-*` 属性脱节，且难以表达多段等高线与 OBB 旋转包络。 | 易漂移、解析脆弱 |
| **方案 B2（推荐定案）：`blueprint.json`（机读真源）+ 自动渲染 `plan.svg` & `heightmap.svg`** | `blueprint.json` 唯一记录 `bounds`、接缝采样点、分区地块、水体、路径、关键高程控制点与每个地标/摆件的 `(x, z, w, d, ry, sourceType, propRef)`；由轻量脚本从同一份 JSON 确定性渲染 `plan.svg` 与 `heightmap.svg`，并直接对 JSON 跑 OBB/AABB 穿模、越界、接缝高差预检。 | **零漂移、人眼看 SVG 极直观、机器预检 100% 确定性** |

---

## 三、标准新分区目录与设计档案契约

每个新建分区 `zones/<NN_zone_id>/` 必须遵守统一目录结构（设计档案统一收纳在 `design/`，不参与打包发布）：

```text
zones/<NN_zone_id>/
├── zone.meta.json               # 分区元数据（bounds、seams、propPacks、uses、defaultCamera、spawnPoint）
├── assets.manifest.json         # 分区私有资产与公共资产复用声明（参照 zones/99_template_demo/）
├── layout.js                    # 分区唯一入口（严格 IIFE，通过 HKRuntime.zoneAssembly.placeProp 装配）
├── assets/                      # 可选：本区专属地标建筑/地形构造子模块
└── design/                      # 扩展流程全周期设计档案（可随时复盘、交接、重绘）
    ├── seam_profile.json        # Stage 0：邻接边高程曲线、水位、地下空腔与越界红线
    ├── surroundings_iso.png     # Stage 1：邻接区域实机等轴测全景截图
    ├── surroundings_seam.png    # Stage 1：邻接接缝侧视/近景实机截图
    ├── concept_ref_day.png      # Stage 1：白天等轴测全景概念参考图（必出）
    ├── concept_ref_night.png    # Stage 1：夜景光影氛围概念参考图（必出）
    ├── asset_plan.md            # Stage 2：复用 / 变体扩展 / 新增公共资产 / 专属地标清单与光影规划
    ├── blueprint.json           # Stage 3：世界米制坐标机读蓝图真源
    ├── plan.svg                 # Stage 3：1:1 米制平面布局图（自动由 blueprint.json 渲染）
    └── heightmap.svg            # Stage 3：等高线 + 色阶 + 关键控制点高程图（自动渲染）
```

---

## 四、端到端 6 阶段扩展管线

### Stage 0 · 需求对齐与接缝契约提取
- **输入**：用户给出的扩展方向、大致主题或实机截图。
- **Agent 执行**：
  1. 读取所有邻接分区的 `zones/*/zone.meta.json` 与 `layout.js`，核查共享边界坐标（如 `x = -19.25` 或 `z = -7.25`）。
  2. 通过 `tools/hk_node_sandbox.js` 沿共享边按 `0.5m` 步长采样地形高度函数（如 `window.__westTerrainY`）、水面标高、道路路缘与地下剖面/空腔（防空洞、地铁、运河、地下室），输出 `design/seam_profile.json`。
  3. 提出推荐扩展尺度（`bounds.x` / `bounds.z`，通常单次扩展宽 `12~16m` 以匹配现有分区体量）与 2~3 个主题方向对比。
- **人工拍板点（Gate 0）**：用户确认扩展范围（`bounds`）、核心主题、地下/边界收口方式与夜景主基调。

### Stage 1 · 周边实机采图与双时段概念参考图生成（严格串行锁构图协议）
- **输入**：Gate 0 确认的方案 + `design/seam_profile.json`（必须显式记录 `elevationTrend`：向扩展方向是继续抬升/持平/下降及关键目标海拔）。
- **Agent 执行（强制两步串行，严禁并行盲生昼夜两图）**：
  1. **实机周边采图**：截取邻接区域实机多视角画面（至少包含俯视等轴测全景 `surroundings_iso.png` 与接缝近景 `surroundings_seam.png`；优先使用本地预览 `http://127.0.0.1:8765` + 采图脚本，若用户已提供清晰周边截图则直接纳入参考）。
  2. **Step 1A · 白天基准母图（Day Master）**：仅以实机周边截图为 `image_references`，在提示词中硬编码接缝锚点与 `elevationTrend`（例如「向西海拔继续抬升为更高山体 `4.0m → 6.2m → 8.8m+`，严禁在山腰挖出下凹河谷」），生成唯一构图母图 `design/concept_ref_day.png`。
  3. **Step 1B · 夜景纯重打光衍生图（Relight-Only Night）**：**严禁从空白周边底图并行另生一张夜景图**！必须等 Step 1A 完成后，以 **`design/concept_ref_day.png` 作为唯一 `image_references`**，使用「纯光影重打光指令（锁死 100% 相同相机机位、画幅裁剪、山体海拔、建筑形态、植被与每一件地物位置，只切换夜色环境光并点亮约定光源）」生成 `design/concept_ref_night.png`。
  4. **交付前构图一致性自检**：Agent 必须逐项比对两张图——若机位、画幅比例、山势高低或核心建筑形态出现肉眼可见差异，必须立刻重做 Step 1B，严禁把构图分裂的两张图交给用户。
- **人工拍板点（Gate 1 · 硬锁）**：用户审查构图 100% 一致的昼/夜两张概念参考图；若不满意则先改白天母图、再串行重打光夜景图，**未获用户明确满意确认，严禁进入 Stage 2**。

### Stage 2 · 资产盘点与地形/光影蓝图设计
- **输入**：Gate 1 确认的日/夜概念参考图 + `core/props/manifest.json`。
- **Agent 执行**：对照现有 12 包 / 74 族 / 226 变体清单，输出 `design/asset_plan.md`，将画面内所有元素严格归类为 4 张表：
  1. **直接复用清单**：精确到 `packId/propId:variant`；
  2. **变体扩展清单**：现有资产族内新增变体（如废弃态/新材质/可连接态）；
  3. **新增公共资产清单**：需进入 `core/props/*.js` + `manifest.json` 的可复用单体，注明归属 pack、交互类型（`00` / `04` 规范）与发光分级（`05` 规范）；
  4. **专属地标构筑物清单**：仅本区独有的大型建筑壳体、山体隧道洞门、特种水景等。
  - 同步写明地形分区高差策略、水体/排水与水位联动逻辑（若涉水须对齐 `01_SPECIAL_WATER_SPEC.md`）以及夜景主/辅/点缀三级光影预算。
- **人工拍板点（Gate 2）**：用户确认资产增补范围与优先级（避免过度造轮子或遗漏关键地标）。

### Stage 3 · 精确米制 SVG 平面图与高度图（防穿模前置门禁）
- **输入**：Gate 2 确认的 `asset_plan.md` + `design/seam_profile.json`。
- **Agent 执行**：
  1. 编写 `design/blueprint.json`：以世界米制坐标声明 `bounds`、接缝锚点、地块分区、路径、水体、高程控制点以及每一件地标与核心摆件的真实包络 `(x, z, w, d, ry)` 和资产来源标签（复用 / 新增公共 / 专属地标）。
  2. 确定性生成两张 1:1 米制视觉图：
     - `design/plan.svg`：外框、米制网格、邻区接缝线、地形区、水体、动线路径、所有建筑/摆件真实脚印与颜色图例；
     - `design/heightmap.svg`：连续色阶 + 等高线（每 `0.5m` 一条）+ 接缝对比标高 + 关键台地/崖口/水面标高标注。
  3. **自动蓝图预检（必须 `0` 违规）**：
     - 所有实心实体脚印 100% 落在 `bounds` 内（含 `0.08m` 接缝容差内不向邻区溢出）；
     - 任意两件非嵌套实心实体 OBB 零重叠（最小净空满足步行/视觉走廊要求）；
     - 接缝线上每个采样点高程与 `seam_profile.json` 偏差 `<= 0.02m`（C0/C1 连续）。
- **人工拍板点（Gate 3 · 硬锁）**：用户在浏览器/预览中检视 `plan.svg` 与 `heightmap.svg`，确认布局与高差合理后方准进入编码。

### Stage 4 · 白盒地形与灰模占位搭建（Greybox）
- **输入**：Gate 3 确认的 `blueprint.json` / `plan.svg` / `heightmap.svg`。
- **Agent 执行**：
  1. 参照 `zones/99_template_demo/` 创建 `zones/<NN_zone_id>/zone.meta.json`、`assets.manifest.json`、`layout.js`。
  2. 落地真实连续地形网格（必须使用 `toon(..., { vertices: true, paint: ... })` 确保接入平滑局部受光，严禁裸 `MeshToonMaterial`）、地下/侧壁封边剖面与水体基底。
  3. 已有复用资产直接通过 `HKRuntime.zoneAssembly.placeProp` 落位；待新建的公共资产与专属地标先用**精确包络尺寸 + 语义颜色的简易白盒灰模**占位，并补齐基础碰撞体与夜间主光锚点。
  4. **Stage 4 自动化门禁（全部 `0` 违规）**：
     - `node tools/audit_zone_boundaries.js`（及新分区边界越界检查：0 泄漏）
     - `node tools/audit_zone_scene.js --zone <NN_zone_id>`（运行时错误 0、穿地 0、悬空/深陷 0、Z-fighting 0）
     - `node tools/test_glsl_shaders.js`
- **人工拍板点（Gate 4）**：用户在本地实机总览（`http://127.0.0.1:8765`）检查白盒地形接缝、体量比例、视线遮挡与昼夜主光大关系，确认通过后再启动精修。

### Stage 5 · 资产库先行精修与地标批次打磨（LookDev Polish）
- **输入**：Gate 4 通过的白盒分区 + `design/asset_plan.md`。
- **执行顺序（强约束）**：
  1. **公共资产先入库**：按 `00~05` 六份规范在 `core/props/*.js` 实现新增资产与变体，同步更新 `core/props/manifest.json`，每完成一批先跑 `node tools/audit_studio_scene_parity.js` 与 `node tools/audit_lighting_consistency.js`，确认 Studio 独立预览与场景 100% 一致、无白膜、无穿模、零克隆。
  2. **按批次替换白盒并打包验收（锁定节奏）**：将精修工作拆分为清晰的主题批次（典型顺序：**① 自然生态与地形细节批 → ② 新增公共街具/设施批 → ③ 专属地标建筑批 → ④ 昼夜光影/水体/小动物终调批**）。每完成一个批次：
     - 把对应白盒占位替换为正式精修资产；
     - 跑通全量回归门禁；
     - 交付给用户在实机总览与 Props Studio 中**按批次打包验收**，确认无误再推进下一批。
- **Stage 5 终审全量门禁清单（全部 `exit 0`）**：
  - `node tools/audit_zone_scene.js --zone <NN_zone_id>`
  - `node tools/audit_zone_boundaries.js`
  - `node tools/audit_studio_scene_parity.js`
  - `node tools/audit_lighting_consistency.js`
  - `node tools/test_glsl_shaders.js`
  - `node tools/test_time_lighting_runtime.js`
  - `node tools/test_zone_spatial_clearance.js`（若该区纳入全区净空矩阵）
  - 如有新增小动物或交互：`node tools/audit_wildlife_interaction.js`

---

## 五、实战干跑校验清单（以 `09_west_satoyama` 向 `05_west_shrine` 左侧扩展为例）

以下清单已基于仓库当前真实源码与 `zone.meta.json` 干跑核验，可直接作为首个落地模板：

- **邻接边界核验（Stage 0 实测锚点）**：
  - 东邻 `05_west_shrine`：共享边 `x = -19.25`，南北 `z: [-7.25, 18.0]`，`baseY = -4.75`，`streetY = 0.055`。
  - 地形接缝函数：`zones/05_west_shrine/layout.js` 暴露的 `window.__westTerrainY(x, z)`：
    - 北段神社高台与后山小径（`z: -7.25 .. 1.4`）：`y ≈ 3.85 .. 4.06m`；
    - 中段草坡（`z: 1.4 .. 12.35`）：`y ≈ 2.85 .. 3.20m`；
    - 南段滑坡崖口（`z: 12.35 .. 18.0`）：从 `collapseRimZ(-19.25) ≈ 12.35` 急坠至 `y ≈ -3.95m`，地下紧贴防空洞南墙（`z: 1.05..1.45`）、掩埋地铁残壁（`z: 7.75..12.60`）与半埋地铁西端腔体（`z: 14.40..18.05`）。
  - 若同步向北延展河道上游：东邻 `06_north_river_east_wetland`（`x = -19.25, z: [-34.75, -7.25]`，水面 `waterY = -2.15`）。
- **推荐 `zone.meta.json` 骨架（`zones/09_west_satoyama/zone.meta.json`）**：
  - `id`: `"09_west_satoyama"`，`num`: `9`，`bounds.x`: `[-33.25, -19.25]`（宽 `14m`），`bounds.z`: `[-7.25, 18.0]`（或含河道 `[-34.75, 18.0]`），`seams.east`: `{ "neighbor": "05_west_shrine", "edgeX": -19.25 }`。
- **阶段检查点（无断链验证）**：
  - [ ] Stage 0：导出 `zones/09_west_satoyama/design/seam_profile.json`（沿 `x = -19.25` 采样 `z = -7.25..18.0` 共 51 点）
  - [ ] Stage 1：截取 `surroundings_iso.png` / `surroundings_seam.png`，生成并经用户确认 `concept_ref_day.png` + `concept_ref_night.png`
  - [ ] Stage 2：完成 `design/asset_plan.md`（核对 `core/props/manifest.json` 12 包 / 74 族 / 226 变体）
  - [ ] Stage 3：产出 `design/blueprint.json`、`design/plan.svg`、`design/heightmap.svg`，通过 2D/2.5D 脚印无穿模与接缝高程预检并经用户确认
  - [ ] Stage 4：搭建 `zones/09_west_satoyama/{zone.meta.json,assets.manifest.json,layout.js}` 白盒灰模，通过 `audit_zone_scene.js --zone 09_west_satoyama` 与 `test_glsl_shaders.js` 并经用户实机确认
  - [ ] Stage 5：按「生态批 → 公共资产批 → 地标建筑批 → 光影终调批」逐批精修，每批通过 `audit_studio_scene_parity.js`、`audit_lighting_consistency.js`、`audit_zone_boundaries.js`、`test_time_lighting_runtime.js` 后交用户打包验收
