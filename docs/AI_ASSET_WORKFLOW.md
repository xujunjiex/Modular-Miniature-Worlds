# 光坂町（Hikarizaka）AI 统一资产与区块协作规范（本地 & 外部沙盒 AI 通用）

> **所有参与建模、验收与扩展的 AI（无论是本地 Coding Agent 还是外部沙盒网页 AI）必须严格遵守本规范。**

---

## 一、核心铁律（零容忍红线）

1. **只读核心禁区（SHA-256 锁死，严禁修改 1 个字节）**：
   - `core/engine/*`（引擎、材质、天气、时间、光学水体、音效、批量合批）
   - `core/overview/*`（全局概览相机、平滑交互队列、静态碰撞注册、渲染循环）
   - `core/zones/*`（区块组装与拆分垫片）
   - `core/props/shared_props.js`、`core/props/prop_static_polish.js`
   - `core/wildlife/wildlife_base.js`、`core/wildlife/world_adapter.js`
   - `tools/*`、`zones/<参考邻区>/*`
   - 任何修改上述文件的行为都会被 `sandbox_cli.py` 与本地 `ingest_patch.py` **直接拒收**。
2. **仅允许修改的 3 处白名单**：
   - 目标区块：`zones/<target_zone>/{layout.js, zone.meta.json, assets.manifest.json}`
   - 静态公共资产库：`core/props/<被改或新增的资产包>.js` + `core/props/manifest.json`
   - 动物动作资产库：`core/wildlife/species/<被改或新增的物种包>.js` + `core/wildlife/manifest.json`
3. **纯静态全局概览架构红线**：
   - 严禁引入 `FPController`、第一人称漫游、`Physics3D.bodies` 动态刚体或私建 `requestAnimationFrame`。
   - 严禁使用假光锥（`ConeGeometry + AdditiveBlending`）或 `RectAreaLight`；所有物理灯光 `decay >= 1.5`，废土 T3 态（`weathering >= 0.80`）默认断电熄灯。
   - 所有交互动画（开关门、翻盖、手轮、闸机等）**必须使用 `HKProps.tweenInteractable(...)` 平滑过渡，严禁瞬移**。
   - 所有静态道具必须绑定精准贴合几何体的碰撞体（`HKP.bindColliders`），严禁用粗大方块包裹中空或异形物体。

---

## 二、标准三步开发流水线（目录驱动，严禁上下文爆仓）

> **上下文省流铁律**：选型阶段**只读** `docs/PROP_CATALOG.md`（~10 KB）与 `docs/WILDLIFE_CATALOG.md`（~3 KB），**严禁把 12 个静态包（39,000 行）或 7 个动物包全文读入上下文**！仅当需要修改或新增变体时，才打开对应的那 **1 个具体包文件**。

### 第 1 步：定界白模 + 查目录选资产
1. 阅读目标区 `zones/<target_zone>/{zone.meta.json, layout.js}` 及相邻参考区的 `zone.meta.json`（对齐接缝坐标、标高与道路）。
2. 在 `layout.js` 中先搭建本区地形、道路与**本区独有地标建筑**（地标建筑直接写在本区 `layout.js`，不入公共资产库）。
3. 查阅 `docs/PROP_CATALOG.md` 与 `docs/WILDLIFE_CATALOG.md`：
   - **能复用的通用道具/动物**：直接复用已有 `HKProps.build*()` 或 `wildlifeSpawns`；
   - **需要缺失道具或已有资产的损坏/特殊变体**（如侧翻、破损、长苔）：**禁止在区块 `layout.js` 里手写裸低模或魔改复制！必须进入第 2 步先入公共资产库！**

### 第 2 步：资产库先行入库（静态 + 动物双库同权）
- **静态资产**：只打开目标单个包文件（如 `core/props/street_municipal.js`），新增族或新增 `variant`，配齐 `mountType` 贴地对齐、四级做旧贴图（`T0~T3`）、精雕碰撞体与平滑交互动画，并同步登记到 `core/props/manifest.json`。
- **动物资产**：只打开目标单个物种包（如 `core/wildlife/species/mammals_pets.js`），修改或新增物种变体及 `loopActions`/`interactActions`，并同步登记到 `core/wildlife/manifest.json`（含中文 `actionLabels`）。

### 第 3 步：区块声明绑定 + 导出预览 HTML + 打包最小回传补丁
1. 在 `zones/<target_zone>/zone.meta.json` 中补齐用到的 `propPacks` 与 `wildlifeSpawns`，在 `layout.js` 中调用 `HKProps.build*(zoneRoot, { variant, x, y, z, ry, seed, weathering })`。
2. 在沙盒中运行以下命令验收并交付：

```bash
# 1) 全量自检（核心防篡改 SHA-256 + node --check 语法 + 双资产库红线 + 分区包声明校验）
python sandbox_cli.py check

# 2) 导出单文件预览 HTML 给用户双击查看（如改动了资产库可加 --with-studio 同步导出双 Tab 工坊）
python sandbox_cli.py preview --with-studio

# 3) 用户验收满意后，仅打包改动过的白名单文件生成几十~几百 KB 极简回传补丁 ZIP
python sandbox_cli.py pack-return
```

3. 将 `out/return_patch_<target_zone>.zip` 交付给用户，由用户在本地执行：
```bash
python tools/ingest_patch.py path/to/return_patch_<target_zone>.zip
```
本地门禁会自动执行白名单防越权拦截、自动备份、6 项全量重门禁与真实 Chrome 回归测试，全部绿灯才落盘合入，任一失败自动回滚。
