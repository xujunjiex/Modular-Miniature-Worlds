# 光坂町 (Hikarizaka) 真实主场景模块化双向可逆框架规范 (v3.1)

> **v3.0 升级摘要（SSOT 单一真相源）**：
> - **六份正交专项规范已内置于 `docs/specs/`**：`00_GLOBAL_SPEC.md`（全局画风与架构）、`01_SPECIAL_WATER_SPEC.md`（物理水体）、`02_SPECIAL_FOLIAGE_SPEC.md`（废土生态植被）、`03_SPECIAL_STREET_INDUSTRIAL_SPEC.md`（市政与工业街具 v3.3）、`04_SPECIAL_INTERACTION_SPEC.md`（交互与共享物理内核 v6.2）、`05_SPECIAL_LIGHTING_SPEC.md`（全局统一受控灯光 v1.6）。
> - **同源共享物理内核**：新增 `core/hk_physics_kernel.js`（`FixedTimestepAccumulator 1/120s` + `moveAndSlideKCC` 3 段式迈步/头顶净空/45°坡度 + `Swept CCD` + `stepAnisotropicFriction` 切平面正交基各向异性摩擦张量），主世界 `core/systems_core.js` 与资产工坊 `core/props/fp_studio_mode.js` 共用同一份内核，并由 `node tools/test_physics_kernel.js` 离线门禁守护。
> - **完整 12 包公共资产库**：`core/props/` 升级至 **12 包 / 60 族 / 184 变体**（含 Mode A 审视台 + Mode B 第一人称工坊），支持 `tools/props_studio.py --export --packs all` 一键导出与 3 道门禁回流合入。
> - **全局统一受控灯光**：主世界与资产库统一执行 `docs/specs/05_SPECIAL_LIGHTING_SPEC.md`（T0–T2 通电灯具允许 `decay >= 1.5` 物理灯光，严禁假光锥与 `RectAreaLight`，T3 废土态默认断电熄灯）。

---


本框架从真实主场景 `hikarizaka_main_wildlife_v3.5.html`（38,196 行）无损提取并增强而成，**100% 保留原有三渲二画风、离线 Three.js 引擎、HUD、7 态天气/积雪/结冰、24 小时昼夜光照、Physics3D 刚体物理、FPController 第一人称漫游与 18 种工坊动物引擎**，实现 **“本地运行主世界 + 外部网页对话区低成本扩展区块”** 的双向无损闭环。

---

## 一、核心目录结构与单一真相源

```text
hikarizaka-modular/
├── world.manifest.json               # 自动汇总生成的全局世界索引（以各区 zone.meta.json 为单一真相源）
├── AGENTS.md                         # Agent 工程防呆规则 → 自动化门禁映射表（唯一规则总表，改动后必跑 tools/validate.py）
├── SPEC_V2.md                        # 本规范文档 (v3.1 · 12 包资产库 + 同源物理/灯光/交互三统一)
├── SPEC_PROPS_V3.md                  # 公共资产库 v3.1 封板工程与美术规范（12包 · 60族 · 184变体 · 9条红线）
├── docs/specs/                       # 00~05 六份正交专项规范（唯一权威源 SSOT）
├── core/                             # 【全局只读核心层 —— 仅本地 Agent 可审批修改，导出带 SHA-256 锁】
│   ├── shell_head.html               # 真实主场景 HTML/CSS/HUD
│   ├── three_bundle.js               # 离线 Three.js + OrbitControls + Addons
│   ├── engine_core.js                # 真实渲染器、toon() 三渲二管线、积雪v2.0/天气桥接 + HikarizakaZoneAPI
│   ├── hk_physics_kernel.js          # 同源共享物理内核（1/120s 固定步长 / KCC / Swept CCD / SpatialHash2D / OBB 2D）
│   ├── hk_world_unifier.js           # 主世界与工坊三统一层（SpatialHash2D 碰撞同步 + Affordance 桥接 + 6 灯光预算）
│   ├── shared_props.js               # HKProps v3.1 公共资产注册内核（T0~T3 做旧 / 贴图池 / 碰撞盒契约 [x0,x1,y0,y1,z0,z1]）
│   ├── props/                        # 12 个独立公共资产包（manifest.json + 12 个 <pack_id>.js + runtime/，共 60 族 184 变体）
│   ├── batch_static.js               # 静态合批 batchStatic
│   ├── systems_core.js               # 昼夜光影、Audio、VFX、Physics3D、FPController、WorldState、Weather、Snow
│   ├── render_loop.js                # 主渲染循环
│   ├── wildlife_engine.js            # HK.* 18 种工坊精模动物引擎 + B 键碰撞调试器（按需挂载）
│   ├── split_runtime_shim.js         # 仅单区拆分时注入的零冲突兼容层（window.* 可配置兜底 + 邻区线框）
│   ├── local_workbench_ui.js         # 仅本地开发服务注入的 WebUI「模块工坊 (M)」抽屉（最终打包不含）
│   └── optional/                     # 【可选接口层 —— 根据 zone.meta.json 的 uses 按需挂载】
│       ├── water_spec.js             # window.DioramaWaterSpec v2.0
│       └── wildlife_kit.js           # window.DioramaWildlifeKit（旧版兼容套件；新动物优先走 HK 引擎）
├── zones/                            # 【独立区块 —— 每个区块自带独立元数据与私有资产库】
│   ├── 01_core_street/               # 区块1：核心老街（巨榕・みずき商店・旧红车・陨石水坑）
│   ├── 02_east_shops/                # 区块2：东侧商铺（純喫茶「ひかり」& 古書「ひかり堂」）
│   ├── 03_viaduct_rail/              # 区块3：纵贯高架铁路、双断桥与悬空电车
│   ├── 04_south_park_subway/         # 区块4：南侧口袋公园・地铁南口・地下站台与溶洞
│   ├── 05_west_shrine/               # 区块5：西山神社・鸟居石阶・观景台・防空洞
│   ├── 06_north_river_east_wetland/  # 区块6：北岸ひかり川・钢桁架桥・西北里山・东岸湿地与3号车
│   └── 07_east_school/               # 区块7：东侧废弃昭和小学・操场・L型校舍与兔笼
│       ├── zone.meta.json            # 【单一真相源】坐标边界、接缝标高、默认相机、spawnPoint、uses、wildlifeSpawns
│       ├── assets.manifest.json      # 【本区私有资产索引】供本地 Agent 与外部对话区一键检索
│       ├── assets/                   # 本区私有子资产/贴图/局部脚本目录
│       └── layout.js                 # 本区完整 3D 场景、碰撞、交互与本区专属小动物逻辑
├── proposals/                        # 对话区提交的全局规范/接口提案，由本地 Agent 审阅决定是否合入 core/
├── 启动本地场景.bat                   # Windows 一键双击启动本地模块化直跑服务（http://127.0.0.1:8765）
├── tools/
│   ├── dev_server.py                 # 本地多文件模块化直跑服务器 + WebUI 拆分/展厅/资产导出合入/打包后端 API
│   ├── props_studio.py               # 【阶段一专用】独立公共资产库工坊导出（dist/prop_studio_*.html）与 3 道门禁合入
│   ├── split.py                      # 【阶段二专用】拆分导出单区/新建空白扩展区（独立 <script> + 自动并集参考区资产包）
│   ├── merge.py                      # 双模式交回（完整 HTML 验签导入 / 精简 3-SLOT 片段导入）+ 最终单文件打包
│   ├── validate.py                   # 全区自动试拆分语法回归、接缝对齐、红线扫描与清单体检门禁
│   └── extract_from_main.py          # 从原始主场景 HTML 提取区块工具（默认保护已增强的 core/）
└── dist/
    ├── hikarizaka_world_merged.html  # 【仅最终发布/归档用】合并后的完整主世界单 HTML
    └── preview_<zone_id>.html        # 导出的单区预览与外部网页端扩展包
```

---

## 二、外部网页端单 HTML 构成与硬性红线

每次通过 `split.py` 导出的单 HTML 均包含以下 4 个部分，且与全量 `merge.py` 保持 **100% 一致的两阶段加载时序**（`01~04` → `systems_core` → `05~07/08+` → `render_loop` → `wildlife_engine`）：

1. **完整真实内核（只读，带 `HIKARI_READONLY_SHA256` 指纹锁）**
   - 离线 Three.js + `toon()` 三渲二管线 + 真实 HUD + 7 态天气/积雪 + 24 小时昼夜 + `Physics3D` + `FPController` + `HikarizakaZoneAPI`。
   - 可选接口按需挂载：`water_spec`（`uses` 含 `water_spec` 或 `--with-water`）、`wildlife_kit`（`uses` 含 `wildlife_kit`）、`wildlife_engine`（`wildlifeSpawns` 非空、`uses` 含 `wildlife_engine` 或 `--with-wildlife`）。
   - **严禁私改内核与 `REF_ZONE_READONLY`**：`merge.py --ingest` 会自动比对只读区 SHA-256，发现改动立即拦截。
2. **世界上下文（`window.WORLD_CONTEXT`，只读）**
   - 含全部区块边界、接缝标高（`streetY = 0.055`、`baseY = -4.75`、`waterY = -2.15`）、本区 `spawnPoint`、世界观红线与 `HikarizakaZoneAPI` 清单；未加载邻区以半透明线框+标牌呈现（按 `G` 键开关），可按需 `--refs` 带入 1~2 个实景邻区。
3. **本区独立资产清单插槽（`SLOT:ZONE_ASSETS_MANIFEST`）**
   - 以标准 `<script id="slot-zone-assets-manifest" type="application/json">` 承载；外部 AI 新增的建筑、桌椅道具、交互体、本区专属小动物必须同步登记于此，交回后写入 `zones/<id>/assets.manifest.json`（`ownership: "zone-private"`）。
4. **目标区块代码 + 规范提案插槽（`SLOT:TARGET_ZONE` & `SLOT:SPEC_PROPOSALS`）**
   - 外部 AI **仅编辑 `SLOT:TARGET_ZONE`**（必须包裹在独立 IIFE 中，禁止顶层裸声明），如需新增全局内核能力/天气响应/共享接口，必须写入 `<script id="slot-spec-proposals" type="application/json">`，交回后落盘至 `proposals/` 由本地 Agent 审批。

### 世界观红线
- **末日破败昭和废土画风**：统一使用 `toon()` 材质与墨线描边，杜绝现代鲜亮塑料质感。
- **受控物理光照边界（统一归口 `docs/specs/05_SPECIAL_LIGHTING_SPEC.md`）**：T0–T2 通电灯具允许 `decay >= 1.5` 受控物理光源（主世界由 `HKLightBudgetGovernor` 限制同时活跃局部灯 `<= 6`），**严禁 `RectAreaLight` / `decay < 1.5` / 假光锥**；`T3` 废土态默认断电熄灯（仅保留自然月光与生物微光）。
- **碰撞与防穿模**：新增建筑/静态道具必须通过 `HikarizakaZoneAPI.registerStaticBoxes(...)` 注册（自动同步 `Physics3D` 与 `HK.Collide`）。

---

## 三、全局公共资产包（`HKProps`）与参考邻区（`--refs`）资产区分规范

为了兼顾 **“各区破败形态自由魔改”**、**“单 HTML 轻量按需携带”** 与 **“修改基础模型一处全图同步”**，资产严格分为三层：

| 资产层级 | 物理位置 | 单区导出如何携带 | 使用与魔改原则 |
| --- | --- | --- | --- |
| **1. 全局公共资产包（`window.HKProps`）** | `core/shared_props.js` + `core/props/<pack>.js`（共 6 大包） | **按包按需携带**（由 `zone.meta.json` 的 `propPacks` / WebUI 勾选 / `--props` 决定，其中 `foliage_erosion` 默认勾选；受 `HIKARI_READONLY_SHA256` 保护） | **默认完整基础款 + 放宽自由魔改**：统一支持 `{ variant, seed, weathering }` 随机贴图与做旧，返回 `{ root, parts, propSource }`；AI 可任意拆件、折弯、压埋、缠藤，只需保留 `propSource` 来源标记并记入 `sharedPropsUsed` |
| **2. 附加参考邻区资产（`--refs`）** | `zones/<ref_id>/layout.js`（注入为 `REF_ZONE_READONLY`） | **按需选带**（仅当本次导出勾选了 `--refs` 才带入） | **仅作实景参考**：只用于对齐边界、标高、比例与视觉风格，**严禁**对其活体模型调用 `.clone()` 或依赖其内部变量 |
| **3. 本区私有资产** | `zones/<target_id>/layout.js` + `assets.manifest.json` | 仅存于本区 `SLOT:TARGET_ZONE` | 一次性地标建筑、报废小轿车、专属电车车厢等直接建在本区并登记清单；若新造通用道具值得全图复用，写入 `SLOT:SPEC_PROPOSALS` 申请晋升进对应资产包 |

### 标准调用示例（完整基础款 + seed 随机贴图 + 自由魔改）
```js
const { root: bike, parts, propSource } = HKProps.buildBicycle(zoneRoot, {
  x: 12.4, y: 0.08, z: 22.1,
  seed: 318,          // 随机复古漆色、锈斑与划痕贴图
  weathering: 0.72,   // 做旧风化强度 (0..1)
});
// AI 拿到完整模型后可自由魔改（拆轮/歪把/倒伏/缠藤），propSource 会自动保留在 userData 中：
parts.frontWheel.visible = false;
parts.handlebar.rotation.z = 0.48;
bike.rotation.x = Math.PI * 0.48;
```

### 两阶段生产流水线与权限边界（零冲突闭环）
1. **阶段一：独立资产库精修 / 扩充（`dist/prop_studio_*.html`）**
   - 在模块工坊 **「🎨 资产展厅」** 或运行 `python tools/props_studio.py --export --packs all` 单独导出轻量 3D 资产工坊 HTML（**不含大场景**）。
   - 仅在此工坊包中，外部 AI 可在 `SLOT:PROP_PACK:*` / `SLOT:NEW_PROP_PACK` 中大幅优化基础资产建模精细度，或提前为下一个新区块补充全新基础资产（新增资产**精细度必须与主资产库完全统一**，严禁低模单方块占位）。
   - 交回后经 **3 道自动化门禁**（`node --check` 语法 + 真实 Three.js 全变体冒烟 + 零电灯红线）并自动备份旧版至 `core/props/.backups/`，按包精准合入主库 `core/props/`。
2. **阶段二：区块场景构建与二级破败魔改（`dist/preview_<zone>.html`）**
   - 场景包中公共资产库 **100% 只读锁定（SHA-256 校验）**，外部 AI **严禁修改资产库源码**；调用 `HKProps.build*(...)` 即获得本区专属独立副本，在本区 `SLOT:TARGET_ZONE` 中自由拆件、折弯、压埋、缠藤后摆放进场景并登记至 `sharedPropsUsed`。
   - **附加参考场景自动附带资产库**：勾选 `--refs` 邻区时，系统自动把参考邻区依赖的 `propPacks` 并集打入（并在 `WORLD_CONTEXT.refRequiredPropPacks` 标明），绝不缺模型。
   - 外部 AI 在场景中新建的本区专属资产，同样必须遵守**与主资产库统一的建模精细度红线**。

### 本地实时 3D 预览
在本地「📦 模块工坊 (M)」抽屉内点击 **「🎨 资产展厅」** 标签页，可隐藏大地图原地进入同源三渲二 3D 转盘展厅：支持按 6 大包浏览全部 21 个资产族、切换 `variant`、点击 **🎲 随机贴图** 调 `seed`、拖动 `weathering` 滑块、逐个勾选 `parts` 部件显隐、使用右上角 24h 昼夜/雨雪面板实时试光，并一键导出独立资产库工坊 HTML 或合入交回的资产库。

---

## 四、区块扩展标准接入契约（`HikarizakaZoneAPI`）

所有新扩展区块（`08+`）在 `SLOT:TARGET_ZONE` 的 IIFE 内统一通过 `window.HikarizakaZoneAPI` 接入主世界，在**单区预览**与**合并主世界**下行为完全一致：

```js
(function build_08_south_canal() {
  'use strict';
  const BOUNDS = { x: [-7.25, 19.50], z: [18.00, 32.00] };

  // 1. 扩展第一人称可行走区域（自动解除原 7 区空气墙并按需扩展太阳阴影盒）
  HikarizakaZoneAPI.registerWalkBounds(BOUNDS);

  // 2. 注册本区自定义地面/坡地/河床/多层楼板高度
  HikarizakaZoneAPI.registerFloorHeight(BOUNDS, (x, z, curY) => 0.08);

  // 3. 注册静态碰撞盒（同时写入 Physics3D.staticBoxes 与 HK.Collide）
  HikarizakaZoneAPI.registerStaticBoxes([
    { x0: 1.0, x1: 4.5, y0: 0.0, y1: 3.2, z0: 22.0, z1: 25.0 },
  ]);

  // 4. 可选：注册动物圆形禁区 / 室内遮雪防雨盒 / 自定义 FP 碰撞解析器
  HikarizakaZoneAPI.registerWildlifeObstacles([{ x: 6.0, z: 26.0, r: 0.8 }]);
  HikarizakaZoneAPI.registerSnowShelter({ x0: 1.0, x1: 4.5, y0: 0.0, y1: 3.2, z0: 22.0, z1: 25.0 });
  // 室内构件材质同时传 { noSnow: true } 即可在 toon 着色器中完全避雪

  // 5. 接入真实 HK 18 种工坊动物引擎（当 --with-wildlife 或主世界加载动物引擎后自动触发）
  HikarizakaZoneAPI.onWildlifeReady(({ HK, wildlifeRoot, EnvState, water, hitMeshes, dynamicAgents, HKAnimalCtx }) => {
    // 在此构建本区专属小动物并注册至 wildlifeRoot / hitMeshes / dynamicAgents
  });
})();
```

---

## 五、本地模块化直跑与 WebUI 双向工作流

### 0. 日常本地运行完整主世界（多文件拆分直跑，无需合并单 HTML）
双击 [启动本地场景.bat](启动本地场景.bat) 或运行：
```bash
python tools/dev_server.py --port 8765
```
浏览器自动打开 `http://127.0.0.1:8765/`，直接按拆分后的多文件结构加载 `core/*.js` + `zones/*/layout.js`（改完任意分区代码刷新即生效）。

画面左上角自带 **「📦 模块工坊 (M)」** 与 **「🗺️ 区块边界」** 按钮：
- **拆分导出**：点选任意区块（可飞镜聚焦、查本区资产）+ 勾选参考邻区与可选接口 → 一键下载单 HTML 并同步存盘至 `dist/preview_<id>.html`。
- **新建扩展**：填新区 ID/名称/坐标（画面实时预览蓝色 3D 边界框与方向预设）→ 一键生成脚手架并下载单 HTML。
- **交回合并**：直接贴回外部 AI 返回的 3-SLOT 片段或上传完整 HTML（自动校验 `HIKARI_READONLY_SHA256`）→ 入库后点刷新即在本地模块化场景中生效。
- **打包体检**：仅在需要最终分享/归档离线单文件时，一键导出 `dist/hikarizaka_world_merged.html`，并可随时运行 `validate.py` 体检。

### 1. 命令行拆分导出单区 / 新建空白扩展区（可选）
```bash
# 拆出任意现有区块（01~07 全部支持，可自由组合 --refs 只读参考邻区）
python tools/split.py --target 07_east_school --refs 03_viaduct_rail

# 新建向南扩展的「区块8：南侧运河废墟」，带上区块4作参考邻区 + 挂载 HK 动物引擎
python tools/split.py --new 08_south_canal --name "南侧运河废墟" --bounds -7.25,19.50,18.00,32.00 --refs 04_south_park_subway --with-wildlife
```

### 2. 外部网页端交回本地 Agent（双模式任选）
- **模式 A（推荐，省额度防截断）**：外部网页 AI 只需贴回 **3 个 SLOT 片段**（保存为 `patch_08.txt` / `.md` / `.js`），无需复读 2MB 只读内核：
  ```bash
  python tools/merge.py --ingest-slots patch_08.txt --build
  ```
- **模式 B（完整单 HTML 交回）**：外部网页 AI 交回完整单 HTML，自动执行 `HIKARI_READONLY_SHA256` 验签防私改内核：
  ```bash
  python tools/merge.py --ingest delivered_08_south_canal.html --build
  ```

### 3. 自动化体检门禁（合入前必跑）
```bash
# 校验清单一致性 + 全区自动试拆分语法回归 + 跨区 --refs 回归 + 接缝对齐 + 红线扫描 + dist/*.html 检查
python tools/validate.py
# 校验公共资产库还原（0 兜底碰撞 / 防重复 / hasKeyBook <= 1 / 贴地精度 / 清除旧空气墙）
python tools/audit_map_props.py <zone_id|ALL>
```
本地 Agent 随后审阅 `proposals/` 中的提案，决定是否将其合入 `core/` 或 `core/optional/`。

---

## 六、主世界交互、物理与地形统一红线（v3.3 必守，所有区块与外部协作通用）

1. **准星射线精准命中红线**：
   - 第一人称 `[E]` 交互**仅当屏幕中心准星射线真实命中目标包围盒（或严格正面视角 `dot >= 0.92`）、同楼层（`|Δy| <= 1.35m`）且不被墙体/楼板遮挡**时才允许弹出提示；
   - **严禁**写 `dist < 2.2 || face(...)` 类无视视角的盲区触发（防止仰望横梁、看着地板或背身时误触楼下/身旁的动物或道具）。
2. **人兽地面高程与障碍碰撞 100% 统一红线**：
   - 陆地野生动物的 `groundYAt(x, z)` 必须与玩家 `Physics3D.getFloorHeight(x, z, 0.52)` 保持统一，杜绝动物在室内（`y = 0.34`）或人行道（`y = 0.155`）陷地；
   - 全图地表 `Physics3D.staticBoxes` 与 `HKProps` v3.2 多原语碰撞体同步接入 `HK.Collide`，并禁止陆地动物漫游采样进入街道积水池（`roadPuddlePoly`）。
3. **楼梯洞口、斜板底部净空、楼梯禁物与横梁碰撞红线**：
   - 楼板开洞（如 `eStairHole`）边缘必须与实体楼梯顶阶 `zEnd` 严丝合缝对齐（误差 `≤ 3cm`）；
   - **楼梯底部碰撞必须贴合斜板厚度**：严禁在楼梯下方放置落地大实心蓝盒封死楼梯底通行空间！碰撞盒的 `y0` 须随阶梯底面抬升，保留楼梯下方的真实净空通行/蹲行空间；
   - **楼梯仅允许角色通行，严禁家具/物品被推上楼梯**：所有楼梯区域须登记至 `Physics3D.stairNoPropBoxes`，且动态刚体高程查询必须传 `forDynamicProp = true` 跳过楼梯斜坡；
   - 悬空横梁、立柱等所有实心结构件若因厚度 `< 0.34m` 被自动扫描跳过，必须显式调用 `HikarizakaZoneAPI.registerStaticBoxes` 补齐碰撞；替换旧资产为 `HKProps` v3.2 后须同步清除旧 `staticBoxes` 幽灵蓝框。
4. **地层开洞严格不跨区块边界且多层同步挖洞红线**：
   - 传给 `surface(parent, mat, outerPoly, y, [holePoly])` 的挖洞多边形（如道路积水池 `roadPuddlePoly`）必须**严格落在 `outerPoly` 内部**，严禁跨区边界撕裂三角网；
   - **所有叠层地面（如 `M.earth` 底层土面与 `M.asphalt` 沥青面）凡高程高于水面的，必须全部同步挖出 `[puddlePoly]` 洞口**，杜绝土层盖死水面，且道路标线不得漂浮在水洼上空。
5. **刚体物理、真实摩擦力、自然平放静止与防穿模红线**：
   - 室内外地面刚体必须采用**真实库仑干摩擦 + 速度阈值刹停**（非冰面严禁在平地上持续滑行）；
   - 所有可抛掷物必须显式声明落地自然平放姿态 `restEuler` 与 `restHy`（立式书本/高瓶/易拉罐落地须倒平为 `[Math.PI/2, 0]`，盖子/托盘/平装物为 `[0, 0]` 且对齐底面 `pivotOffsetY`，严禁书本竖立在薄边上静止）；
   - 所有轻型桌椅/矮桌/凳子/垃圾桶均采用 `mode: 'tippable'`（支持撞翻及对准按 `[E]` 扶正）；翻倒态必须沿机身真实长轴做 3 点防穿墙/防穿楼梯检测，玩家推撞家具抵墙/抵楼梯时立刻反推角色，严禁把桌椅顶进墙面或楼梯；
   - `HKProps` 书架 `hasKeyBook: true` **每区块最多 1 座**；商店/咖啡馆酒架饮品采用多样式随机刷新并接入 `registerPickup`。


## @correct 物理与碰撞防呆规则表（Rule Enforcement Table）

| 规则（防呆约束） | 强制执行层级 | 自动化门禁 / 唯一真相源 |
|---|---|---|
| 所有可移动/可推倒载具与手提篮的碰撞体必须绑定可动节点 `node: rollG`（禁止挂在静态 `root` 导致物体移动后碰撞盒留在原地） | 架构级自动绑定 + 门禁测试 | `fp_street_vehicles.js` 初始化自动补绑 `rollG`；`tools/props_studio.py` 全仿射矩阵签名刷新；`tools/test_correct_invariants.js` Class 1（已接入 `validate.py`） |
| 车载货品预制件（如 `trafficCone` 安全路锥）必须继承原厂 `meshRoot.userData.colliders`（锥体+方底座），禁止 `delete` 后用粗圆柱覆盖 | 架构级单源继承 + 门禁测试 | `fp_street_vehicles.js` `_buildCargoPrefab` 保留 `_sourceColliders` 并由 `loadCargoPreset` 直接挂载；`tools/test_correct_invariants.js` Class 2 |
| 载具内货品间分离必须使用 2D SAT OBB 精确解算，开放平板推车边缘越界直接掉落而非压回邻物；翻倒载具松散碰撞必须使用 `rollG` 实时旋转 `Box3` | 架构级物理内核 + 门禁测试 | `core/hk_physics_kernel.js` `resolveOBBOverlap2D` + `fp_street_vehicles.js` 翻倒 `setFromObject(rollG)`；`tools/test_correct_invariants.js` Class 3 |
| 平板推车（`flatCart`）必须具备真实橡胶台面静/动摩擦（`deckMuStatic: 0.85 / deckMuKinetic: 0.65`）、脚轮滚阻（`muRoll >= 0.22 / muLat >= 0.65`）及加速度低通滤波（`tau = 0.12s`） | 架构级物理参数 + 门禁测试 | `fp_street_vehicles.js` `cargoZoneMap` + `_filtAx/_filtAz`；`tools/test_correct_invariants.js` Class 4 |
