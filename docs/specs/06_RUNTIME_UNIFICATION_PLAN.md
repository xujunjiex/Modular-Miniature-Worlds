# 光坂镇统一运行时底座（Single Runtime Substrate）分阶段实施与审查计划

- **文档编号**：`docs/specs/06_RUNTIME_UNIFICATION_PLAN.md`
- **适用仓库**：`hikarizaka-modular`（`Modular-Miniature-Worlds`）
- **协作模式**：分阶段实施 → 自动化门禁全绿 → 单区交互预览交付 → 本地 Git 检查点提交 → **用户审查签字后再进入下一阶段**
- **前置基线提交**：`1db271d`（Phase 1：7 大正交运行时内核提取、双宿主差分测试、Class 84 与 Rule 90 门禁落地）

---

## 1. 已锁定架构决策（不可违背的红线）

以下三项决策已由项目负责人锁定，后续所有阶段的改造与验收必须严格遵守，不得回退或折中：

1. **A1 键位与右键边界铁律**
   - Prop Studio 与主世界（Main World）强制 100% 键位一致：
     - `KeyE`：主交互 / 拾取 / 开关
     - `KeyQ`：轻放 / 推倒踢推（Tip-Push）
     - `KeyG`：抛掷手持物
     - `KeyU`：使用手持物（通用 `useHeld` / `tether.onUse()`）
     - `KeyZ`：归位 / 退出望远镜等特殊观察态
     - `KeyB`：碰撞体可视化调试开关
   - **右键（Mouse Button 2）在所有模式下严格保留给视角拖拽，禁止绑定任何道具交互或取消动作。**
2. **A2 重型协议全量默认开启**
   - Prop Studio 中的全部 11 项规范交互与物理协议（含重型协议 `containerSpec`、`__vehiclePhysics`、`__tabletopPhysics`）在主世界**默认全量开启**，追求 100% 行为一致，不允许主世界降级或阉割特性。
3. **A3 底层先行绞杀者模式（Strangler Fig）**
   - 严格按单链路切片推进，每阶段只切 1–2 条紧密耦合的管线：先让宿主调用统一内核，再删除旧实现与死代码；每阶段独立通过 `validate.py` 与双宿主差分门禁并生成原子 Git 提交。

---

## 2. 当前基线：Phase 1 已完成资产与门禁（已完成）

### 2.1 已落地的 7 大正交运行时内核（`core/runtime/`，合计 1,105 行）

所有内核已登记至 `tools/runtime_manifest.py`（`CORE_RUNTIME_FILES`）并同步注入 `tools/props_studio.py` 与主世界构建管线：

| 管线序号 | 模块路径 | 行数 | 核心职责 | 基线提交 |
| :--- | :--- | ---: | :--- | :--- |
| Pipeline 7 | `core/runtime/prop_lifecycle.js` | 230 | 统一资产注册、`electronic` 规范化、Class 54 被动植被门控、孤儿裁剪、`tickUpdaters` | `a40a379` |
| Pipeline 6 | `core/runtime/uniform_bus.js` | 96 | 统一时间/风/雨/夜/日落 Uniform 总线（含 `HKWeatherUniforms.uBrushDrop` 的 `THREE.Vector4` 类型保护） | `3f96e72` |
| Pipeline 1 | `core/runtime/input_arbiter.js` | 182 | 显式 `pushMode`/`popMode` 模式栈、统一 `KEYMAP`、右键视角铁律、单一 `pointerLock` 归属 | `31f6f82` |
| Pipeline 4 | `core/runtime/physics_bridge.js` | 114 | 统一 `registerHost`、`querySurfaceY`/`querySurfaceNormal`、`collectWorldColliders`、`stepAll` | `ab3321c` |
| Pipeline 2 | `core/runtime/interaction_router.js` | 185 | 绑定相机的 Sprite 安全 `raycastFirstHit`、严格 8 级优先级 `classifyTarget`、统一 `formatPrompt` | `5dbbc2a` |
| Pipeline 3 | `core/runtime/held_controller.js` | 175 | 统一 `pickup`/`gentlePlace`/`throwHeld`/`returnToOrigin`/`useHeld` 与通用 `handsetTether.onUse()` | `d0403c9` |
| Pipeline 5 | `core/runtime/protocol_handlers.js` | 123 | 统一 11 项规范协议（`CANONICAL_PROTOCOLS`）、`inspectAssetProtocols`、`dispatchProtocol` | `dfdcd10` |

### 2.2 已落地的防回归门禁（提交 `1db271d`）

- `tools/test_dual_host_diff.py`：并行双进程 Headless Chrome CDP 差分测试，对比 `dist/prop_studio_all.html` 与 `preview_05_west_shrine.html` 的 7 大内核与 11 项协议一致性（当前基线：100% parity，0 JS errors）。
- `tools/test_correct_invariants.js` **Class 84**：静态结构守卫，禁止双宿主私写重复内核或绕过 `CORE_RUNTIME_FILES`。
- `AGENTS.md` **Rule 90**：将 Single Runtime Substrate 约束写入仓库工程宪章。
- `tools/validate.py` 全量通过：84 Classes / 0 failures，12/12 Packs / 62 Families / 190 Variants，8/8 Zones 拆包通过。

### 2.3 待绞杀的遗留宿主文件基线

| 遗留文件 | 当前行数 | 主要遗留债务 | 目标去向 |
| :--- | ---: | :--- | :--- |
| `core/systems_core.js` | 5,087 | 主世界第一人称输入分发、旧射线与提示渲染、部分手持逻辑 | Phase 2–3 瘦身并委托 `HKRuntime.*` |
| `core/props/runtime/fp_studio_mode.js` | 3,594 | 工坊独立模式栈、射线、手持状态、重型协议执行与本地物理循环 | Phase 2–4 瘦身为纯工坊壳层 |
| `core/shared_props.js` | 2,763 | 旧版通用道具注册/辅助胶水逻辑 | 随 Phase 3–4 清理孤立桥接 |
| `core/hk_world_unifier.js` | 1,579 | 主世界过渡适配层，仍含 `fpPickables` 桩、重复 `findAction` 与局部物理代码 | Phase 2–4 瘦身为薄宿主适配层（目标 < 500 行） |
| `core/render_loop.js` | 214 | 已完成 `prop_lifecycle` / `uniform_bus` / `physics_bridge` 挂载 | 保持精简，仅随需微调 |

---

## 3. 后续分阶段实施与审查路线图（Phase 2 → Phase 6）

### Phase 2：输入仲裁与交互路由实装切换（`input_arbiter` + `interaction_router` Cutover）

- **核心目标**：消灭主世界与 Prop Studio 各自维护的射线检测、目标优先级判定、提示文案拼接和键盘分发分支，全部切到 `HKRuntime.inputArbiter` 与 `HKRuntime.interactionRouter`。
- **改造范围**：
  1. `core/hk_world_unifier.js`：移除重复 `findAction` / 局部射线候选遍历与硬编码键位判断，改为调用 `HKRuntime.interactionRouter.raycastFirstHit` + `classifyTarget` + `formatPrompt`。
  2. `core/systems_core.js`：将主世界键盘交互分支与模式切换（步行/观察/望远镜/对话框）收敛到 `HKRuntime.inputArbiter.pushMode`/`popMode` 与 `KEYMAP`，确保右键在任何状态下仅驱动视角。
  3. `core/props/runtime/fp_studio_mode.js`：删去与 `interaction_router.js` 重叠的射线分类逻辑与重复键位表，保持工坊专属 UI 面板（目录/切换器/调试工具栏）独立。
- **验收与退场门禁**：
  - `python3 tools/validate_props.py` 0 报错。
  - `python3 tools/validate.py` 全量通过（含 Class 84）。
  - `python3 tools/test_dual_host_diff.py` 100% parity、0 JS 异常。
  - 生成并交付 `05_west_shrine` 单区交互预览 HTML，验证射线提示、8 级优先级与右键纯视角行为。
  - 产出本阶段行数对比（删除旧分支净减少行数）与本地原子提交，等待用户审查签字。

---

### Phase 3：手持控制与 11 项重型协议主世界实装（`held_controller` + `protocol_handlers` Cutover）

- **核心目标**：在主世界完整落地 A2 决策——所有拾取/轻放/抛掷/归位/手持使用与 11 项规范协议（含 `containerSpec`、`__vehiclePhysics`、`__tabletopPhysics`）与 Prop Studio 共享同一份运行时执行路径。
- **改造范围**：
  1. `core/hk_world_unifier.js` & `core/systems_core.js`：拆除 `fpPickables` 过渡桩与独立手持变量，将 `E` 拾取、`Q` 轻放/推倒、`G` 抛掷、`U` 使用手持物（含通用 `handsetTether.onUse()`）、`Z` 归位统一交由 `HKRuntime.heldController` 驱动。
  2. `core/runtime/protocol_handlers.js` & `core/props/runtime/fp_studio_mode.js`：将原本仅存在于 `fp_studio_mode.js` 内的重型协议执行器（`containerSpec` 柜门/抽屉/盖子联动与内部物品同步、`__vehiclePhysics` 推车/载具牵引与轮滚、`__tabletopPhysics` 桌面支撑与随动）下沉为 `HKRuntime.protocolHandlers` 可复用执行单元，并在主世界默认启用。
  3. 补齐主世界运行时缺失的宿主回调钩子（如音频/粒子/提示回调的空安全兜底），避免重型协议在主世界触发空指针异常。
- **验收与退场门禁**：
  - `python3 tools/validate_props.py`、`python3 tools/validate.py`、`python3 tools/test_dual_host_diff.py` 全部通过。
  - 针对 `05_west_shrine`（以及含容器/推车/桌面支撑的资产）输出单区交互预览 HTML，验证 `E/Q/G/U/Z` 全链路动作无报错、无悬空、无穿模。
  - 产出本地原子提交与审查清单，等待用户审查签字。

---

### Phase 4：KCC 与刚体物理桥接深度合一（`physics_bridge` Cutover & 宿主薄层化）

- **核心目标**：彻底消除双宿主两套物理世界导致的碰撞体积偏差、穿模透视与表面高度不一致问题，将 `hk_world_unifier.js` 收敛为薄宿主适配层，并同步为 `fp_studio_mode.js` 减负。
- **改造范围**：
  1. `core/runtime/physics_bridge.js` & `core/hk_world_unifier.js`：统一地面高度/法线采样（`querySurfaceY` / `querySurfaceNormal`）、静态/动态世界碰撞体注册（`collectWorldColliders`）以及刚体/推倒物体步进（`stepAll`），确保主世界 KCC 胶囊体、近裁面防穿模与 `[B]` 碰撞体可视化读取同一份物理源。
  2. `core/props/runtime/fp_studio_mode.js`：移除工坊私有的重复表面查询与局部物理步进代码，全部通过 `HKRuntime.physicsBridge` 注册工坊宿主提供者。
  3. `core/shared_props.js`：清理已被 `prop_lifecycle` / `physics_bridge` 替代的孤立桥接函数。
  4. 专项复核此前用户反馈的高危回归项：碰撞体积对齐、镜头近距不穿模透视、动态/静态碰撞体 `[B]` 可视化与实际阻挡 1:1 一致。
- **验收与退场门禁**：
  - `core/hk_world_unifier.js` 显著瘦身（目标收敛至薄适配层，无重复物理/路由实现）。
  - `python3 tools/validate.py`（84+ Classes）与 `python3 tools/test_dual_host_diff.py` 全绿。
  - 输出 `05_west_shrine` 单区交互预览 HTML 供用户实测碰撞与穿模表现。
  - 产出本地原子提交与审查清单，等待用户审查签字。

---

### Phase 5：真实资产端到端双宿主差分验收升级（Real-Asset Dual-Host E2E Gate）

- **核心目标**：将 `tools/test_dual_host_diff.py` 从「合成协议夹具校验」升级为「真实 3D 资产端到端行为差分门禁」，确保任何未来改动破坏双宿主一致性时自动红灯阻断。
- **改造范围**：
  1. 扩展 `tools/test_dual_host_diff.py`：在 `dist/prop_studio_all.html` 与真实单区预览 HTML 中选取跨包代表性资产（例如：手水舍柄杓、蓝塑料桶、望远镜、咖啡展示柜、工具箱、平板推车、园艺喷枪），通过 Headless Chrome 执行真实相机对准 → 射线命中 → 模拟按键（`E`/`Q`/`G`/`U`/`Z`/`B`）→ 步进若干帧 → 对比双宿主状态收敛、提示文本、物理坐标区间与 0 控制台报错。
  2. 在 `tools/validate.py` 中接入双宿主差分开关（默认快速静态+结构校验，支持 `--full` / `--dual-host` 一键跑完真实双宿主 E2E），并补充对应反回归规则至 `tools/test_correct_invariants.js` 与 `AGENTS.md`。
- **验收与退场门禁**：
  - 升级后的 `tools/test_dual_host_diff.py` 在双宿主真实资产矩阵下 100% 通过、0 JS 异常、总耗时控制在可控范围内（目标 < 60s）。
  - `python3 tools/validate.py` 全量通过。
  - 产出差分对比摘要与本地原子提交，等待用户审查签字。

---

### Phase 6：剩余区块单源资产化推广（逐区清零与标准化）

- **核心目标**：在统一运行时与双宿主 E2E 门禁完全稳固后，以 `05_west_shrine` 和 `06_north_river_east_wetland` 为样板，分批清理剩余 6 个区块中的历史私写道具与硬编码 `staticBoxes`，实现全镇 Single Source of Truth。
- **推荐推进批次（每批独立提交、独立交付单区预览、独立审查）**：
  1. **Batch 6A**：`04_south_park_subway`（公园与地铁口，体量适中，适合作为首个推广验证区）
  2. **Batch 6B**：`02_east_shops`（东街商铺区，重点验证 `containerSpec` 展示柜/门体与桌面道具）
  3. **Batch 6C**：`03_viaduct_rail`（高架铁路区，重点验证高差与桥下碰撞体积）
  4. **Batch 6D**：`07_east_school`（东侧学校区，重点验证围墙/门禁/校园设施交互）
  5. **Batch 6E**：`01_core_street`（核心主街，体量最大，放在前四区经验沉淀后收官）
  6. **Batch 6F**：`08_south_canal`（南运河边界收尾与全镇联合核验）
- **每批次验收门禁**：
  - `python3 tools/validate.py` 全量通过 + `python3 tools/split.py --target <zone> --deliver` 输出单区交互预览 HTML + 本地原子提交 + 用户审查签字。

---

## 4. 每阶段标准提交审查协议（Review Gate Checklist）

每个阶段完成实现后，必须按以下固定格式向用户提交审查包，**未经用户确认，不自动跨入下一阶段**：

1. **变更与瘦身摘要**
   - 修改/新增/删除文件清单及净行数变化（重点汇报旧宿主文件删减量）。
   - 本阶段关闭的具体问题与风险点。
2. **自动化门禁实测结果**
   - `python3 tools/validate_props.py`
   - `python3 tools/validate.py`
   - `python3 tools/test_dual_host_diff.py`
   - `python3 tools/split.py --target <zone> --deliver`
3. **单区交互预览交付与人工手测清单**
   - 在 Canvas 直接呈现最新单区预览 HTML（严禁交付全量世界单页，遵守 Rule 17）。
   - 附上 3–5 项本阶段重点手测项（如 `[B]` 碰撞体贴合度、近距不穿模、右键纯镜头旋转、`E/Q/G/U/Z` 交互一致、控制台 0 报错）。
4. **Git 检查点记录**
   - 汇报本地 `git commit` SHA 与提交说明（注：当前沙箱策略限制 `git push`，需用户在本地终端按需推送至 `origin/main`）。

---

## 5. 阶段进度追踪看板

| 阶段 | 主题 | 状态 | 核心提交 SHA | 审查签字 |
| :--- | :--- | :--- | :--- | :--- |
| **Phase 1** | 7 大统一运行时内核提取 + 双宿主差分基线 + Class 84 / Rule 90 | **已完成** | `a40a379`..`1db271d` | 基线已锁 |
| **Phase 2** | 输入仲裁与交互路由实装切换（`input_arbiter` + `interaction_router`） | **已完成** | `313f837`, `b72675e` | 已推进 |
| **Phase 3** | 手持控制与 11 项重型协议主世界实装（`held_controller` + `protocol_handlers`） | **已完成** | `8413a18`, `7aacd12` | 已推进 |
| **Phase 4** | KCC 与刚体物理桥接深度合一（`physics_bridge` & 宿主薄层化） | **已完成（待审查）** | 待写入 | 待签字 |
| **Phase 5** | 真实资产端到端双宿主差分验收升级（Real-Asset E2E Gate） | 待排队 | — | — |
| **Phase 6** | 剩余 6 个区块单源资产化逐区推广（6A–6F） | 待排队 | — | — |
