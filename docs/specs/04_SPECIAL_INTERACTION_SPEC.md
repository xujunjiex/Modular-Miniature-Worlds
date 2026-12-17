# 04_SPECIAL_INTERACTION_SPEC.md — 光坂町统一物理碰撞与交互规范（v7.2 · 三层正交架构、统一占位与全资产物理收口）

> **权威层级**：本文档为光坂町主世界与 12 包公共资产工坊的唯一碰撞、物理求解与交互契约。v7.2 在 v7.1 **3 个正交层**（Layer 1 碰撞与接触层 / Layer 2 刚体与约束内核 / Layer 3 声明式玩法与材质配置表）基础上，正式合入静态/动态碰撞体单一真源（`bindBodyColliders`）、多件分离物品禁单盒打包、可倾倒载具真实 `Box3` 离地采样（`getGroundRestY`）、手持放置单一路由（`resolveHeldPlacement`）、双段水平伸缩闸机净宽、子部件碰撞体空间贴合度、统一 Type D 连线手持件协议（`handsetTether` + `onUse()`）、公园秋千柔性 Verlet 铁链与躯干碰撞冲量、电缆卷盘静态木楔红线，以及 Packs 07–12 全做旧档回归与 `AGENTS.md` 自检门禁，并由 `tools/validate.py` 与 `tools/validate_props.py` 统一守卫。

---

## 一、双模交互架构与键位总则

- **Mode A（轨道检视）**：左键旋转、滚轮缩放、右键平移；点击子部件按首命中分流（一部位一按钮，`quickButtons` 零串联）。
- **Mode B（第一人称实测，同源 `HK.FP`）**：
  - 角色尺度：站立眼高 `1.48 m`、蹲伏眼高 `0.78 m`、胶囊半径 `0.30 m`、头顶净空 `0.16 m`、迈步台高 `0.28 m`（自然横木 `0.38 m`）、步行 `3.3 m/s`、奔跑 `5.0 m/s`、重力 `13.5 m/s²`、跳跃初速 `4.65 m/s`。
  - 标准键位：`V` 切双模 · `WASD/Shift/Space/C` 移动/跑/跳/蹲 · `E` 交互/拾取/放回/握持推车 · `G` 抛掷/松手垂挂 · `Q` 推击/拨落 · `U` 使用手持件（含连线听筒/水枪 `tether.onUse()`） · `F` 手电 · `B` 叠加碰撞线框。
  - 平衡手感原则（已拍板）：保留真实跨孤岛刚体碰撞，同时保留**静止玩家防眩晕零推开**、**推车握把近端吸附**与**便携容器槽位对齐**三项第一人称交互宽容。

---

## 二、Layer 1 — 统一世界碰撞与接触层（`HKPhysicsKernel v1.3.0`）

### 2.1 单一扁平 Typed Collider IR（消除多方言与静/动分裂）

- `finalizeProp()` 在资产构建完成时强制调用 `HKPhysicsKernel.compileColliderIR(root)`，将历史上散落的 5 种原始方言（`box[6]`、`center/size/rot`、`p0/p1/radius|r`、`center/radius|r`、`x/z/r/y0/y1`）与 2 种挂载字段（`node` / `bindTo`）一次性编译为单一扁平 Typed IR（`Float32Array` 几何缓冲 + `Uint8Array` 形态/种类/层级元数据 + `Uint16Array` 碰撞掩码 + `attachNodes[]` + 预分配零 GC `worldBounds`）。
- **静态与动态刚体碰撞体单一真源**：
  - `fp_*.js` 严禁手写基于 `body.meta` 的单圆柱/单方盒动态碰撞体；所有可拾取动态刚体必须经 `TabletopPhysics.bindBodyColliders(body, targetColliders)` 完整继承 `body.mesh.userData.colliders` 全部原语并绑定 `sc.node || body.mesh`。
  - 跨场景/容器/载具复用子资产严禁 `delete *.userData.colliders` 或粗包围盒覆盖，必须调用 `HKProps.inheritSubAssetColliders`。
  - 空间分离（空隙 `>= 15 mm`）的两个独立物品（如 `scrubBrush` 毛刷与折叠抹布）严禁打包为单个 OBB/圆柱碰撞体；静态变体各自绑定独立 `node`，`comboScene` 拆分为独立刚体。
- **子部件空间贴合与坐标对齐红线**：
  - 喷嘴、水龙头、软管卷盘、喷枪等子部件碰撞体必须绑定真实 `node` 或按真实几何包络紧贴（中心偏差 `<= 35 mm`、越界 `<= 45 mm`），严禁在全局坐标系手写魔法数偏移。
  - `compileColliderIR` 完整保留局部欧拉角/四元数旋转至 OBB IR；`refreshColliderIRWorldBounds` 对任意轴向圆柱体按轴向量分量 `√(1 - a_i²)` 计算精确世界 AABB。
  - **Three.js 右手系 Y-up 偏航对齐**：`resolveCircleOBB2D` 与 `sweepSphereOBB3D` 严格遵循标准 `R_y(yaw)` 矩阵约定（`x' = x·cos - z·sin`, `z' = x·sin + z·cos`）。
- **强制门禁**：全库 186 变体 **100% 零回退编译**（`fallbackCount === 0`、`NaN === 0`）；`box` 6 元组严格按 `[x0, x1, y0, y1, z0, z1]` 轴成对解包；壁挂变体（`wallMeterBox`/`wallBracket`/`wallHorn`）须显式声明 `mountType = 'wall'`，其余落地变体底面 `colMinY >= -0.05 m`。

### 2.2 碰撞层级位掩码矩阵（`COLLISION_LAYER` / `COLLISION_MASK`）

- 统一划分 7 个正交层级：`STATIC`、`DOOR`、`PLAYER`、`SMALL_BODY`、`VEHICLE`、`FURNITURE`、`TRIGGER`。
- `TRIGGER` 掩码恒为 `0`（永不阻挡通行）；`STATIC / DOOR / PLAYER / SMALL_BODY / VEHICLE / FURNITURE` 均通过统一掩码位与检查，消除跨孤岛盲区。

### 2.3 共享宽相、精确狭相接触与主世界同步

- **双层宽相（`SpatialHash2D`）**：静态只读网格（`cellSize = 4.0 m`）+ 动态脏桶增量迁移（`>= 98%` 候选剪枝）；主世界（`core/hk_world_unifier.js` + `core/systems_core.js`）通过 `shouldSuppressLegacyCoarseBox` 自动抑制中空资产旧粗盒，实时同步 `_doorEntries` 与含 `__swingPhysics` 在内的动态空腔碰撞体，玩家狭相统一走 `_obb2d` 精确求解。
- **任意倾角局部空间 OBB 接触（`resolveCircleOBB2D` & `resolveOBBOverlap2D`）**：所有旋转门板（含邮筒门 `postbox_door_leaf`）、斜靠梯子与推车车架均在局部坐标系做精确最近点/2D SAT 求解，任意角度（`0°–360°`）空气墙恒为 **`0.0 mm`**。
- **高速 3D 扫掠 CCD（`sweepSphereOBB3D` & `sweepSphereAABB3D`）**：`[G]` 抛掷物以 `8–10 m/s` 撞击 `24 mm` 旋转薄门或半开抽屉时，在局部 OBB 空间做解析扫掠，实现 **0 / 200 隧穿**。
- **Sprite 安全射线红线（防空指针崩溃与假遮挡）**：
  - 凡在 `core/props/runtime/**` 以 `new (T|THREE).Raycaster(origin, dir, ...)` 构造的辅助射线（如 `upRay`、`dropRay`、`aimRay`），**必须**紧接绑定 `raycaster.camera = fpCamera`（由 `tools/validate_props.py` 静态门禁守卫），杜绝遍历含 `THREE.Sprite`（灯晕、蒸汽、光斑）的子树时抛 `matrixWorld` 空指针崩溃。
  - 所有拾取、放置、遮挡距离与净高射线遍历（含 `HKProps.resolveHeldPlacement` 与 `findBestAction`）**必须**跳过 `obj.isSprite || obj.isLine || obj.isPoints`。

### 2.4 已正式废弃的历史症状补丁（严禁回流）

1. ~~`|mat.elements[5]| <= 0.92`（23° 阈值切世界膨胀 AABB）~~ → 已被精确局部 OBB 接触取代。
2. ~~`disableWhenOpenGt: 0.40`（门开一半直接删盒）~~ → 门板 OBB 实时随铰链/滑轨节点旋转平移；闸机翼门改用双段水平伸缩收纳（禁 `rotation.y` 扫掠穿模）。
3. ~~消费端多方言 `if (c.box) ... else if (c.center) ...` 与 `fp_*.js` 手写 `body.meta` 单原语~~ → 统一消费 `root.userData.colliderIR` 与 `TabletopPhysics.bindBodyColliders`。
4. ~~孤立 `tetheredInteractables`（Mode A）与硬编码 `maxCordLength: <数字>`~~ → 统一接入 `root.userData.handsetTether` + `__isTetherHandle` + `HKProps.INTERACT_REACH`（长软管用具名常量）。
5. ~~放置时微缩 `scale < 1.0` 或直接覆盖旧物品坐标~~ → 已被 `SurfaceOccupancySolver` 严格 1.0x 非重叠占位与满载拒绝取代。

---

## 三、Layer 2 — 统一刚体与约束内核（`HKPhysicsKernel v1.3.0`）

1. **固定步长累积器（`FixedTimestepAccumulator`）**：`FIXED_DT = 1/120 s`，`maxFrameDt = 0.05 s`，`maxSubSteps = 8`；30Hz / 60Hz / 120Hz 帧率漂移严格 `< 2%`。
2. **标准角色控制器（`moveAndSlideKCC`）**：4 轮切平面滑移 + V 形锐角墙角防抖死锁脱困 + 三段式台阶迈步（带头顶净空校验）。
3. **跨孤岛顺序冲量接触求解器（`UnifiedContactSolver`）**：120Hz Sequential Impulse + Baumgarte + `distSq` 预过滤 + 对称正反双向位置投影 + 休眠死区；硬指标：跨孤岛穿透 `<= 1.0 mm`、静置 2 秒后抖动 `< 0.5 mm`、动能单调衰减至休眠。
4. **切平面各向异性摩擦与擦墙滑移（`stepAnisotropicFriction` & `resolveWallGlancingSlide`）**：轮式载具与倒地滚筒统一在 `(fwd, lat)` 正交基计算库仑椭圆锥阻尼（顺/横阻尼比 `3.5–6.5×`），方盒严格 `rollable: false`。
5. **统一附着约束（`AttachmentConstraint`）**：将 `shelvedIn`、`mountedOn`、`seatedOnBin`、`inContainer` 收敛为统一约束契约（`mode: 'rigid_slot' | 'deck_cargo' | 'lid_rim' | 'container_cavity'`）；拿起、放回、抽底落位、翻车脱离全程保证 **0.000 mm 瞬移**与 **`vel.y <= 0` 零假上抛**。
6. **Type D 有限长连线手持件统一协议（`handsetTether`）**：
   - 所有带有限长软管/电线/绳索的可手持资产（公用电话听筒、复古拨盘电话、庭院水栓浇花喷枪等）必须在手持件绑定真实 `node` 碰撞体 + `__isTetherHandle = true`，并暴露 `root.userData.handsetTether`（`maxCordLength`、`getMode()`、`getAnchorWorldPos()`、`updatePlayerHandWorld()`、`onUse()`、`hangUp()`、`detachToDangle()`）。
   - 手持态自动置 `__hkSkipCollide = true` 防止推回玩家胶囊；脱手垂挂与挂回自动恢复碰撞；手持可移动喷枪/水柱必须关闭移动地面假水洼（`needPuddle: false`）；软管几何严格满足 C1 切线深插 `14 mm` + 实体球形封口 + `>= 3` 轮全路径 3D 避让。
7. **柔性 Verlet 铁链与躯干碰撞单摆（`__swingPhysics`）**：
   - `parkSwing`（T0–T3）铁链采用多节柔性 Verlet 约束链（非刚性直杆），支持第一人称玩家躯干走撞与站立回弹（`bumpFromPlayer`），座板与链条碰撞体随 Verlet 节点实时更新且链节永不穿地（`y >= 0.05 m`）。
8. **统一平面占位求解器（`SurfaceOccupancySolver`）与满载抛掷物理**：
   - **单一事实源**：所有水平放置面由 `HKProps.getSurfaceRegions` / `findSurfaceRegion` / `deriveHitSurfaceRegion` 提供局部 2D 边界，并由 `extractStaticSurfaceObstacles` 提取同层静态障碍、`collectRegionOccupants` 汇总动态已放刚体。
   - **三阶段无重叠求解**：① 内腔 Minkowski 内缩（消除边缘悬空与穿侧板）→ ② O(1) 面积预检 + 准星原位校验 → ③ Top-6 邻体边缘滑移（`0°/90°`）+ 有界自适应网格回退。
   - **硬约束与性能预算**：全程强制 `scale === 1.0`、2D/3D 投影穿透 `<= 0.5 mm`、平均单次求解耗时 `< 200 µs`、满载/超宽/净高不足 `100%` 拒绝；满载 `[G]` 抛掷零磁吸，由 `sweepSphereOBB3D` 纯物理弹开。

---

## 四、Layer 3 — 声明式玩法与材质配置表（与底层物理彻底解耦）

| 玩法/交互规则域 | 声明式约束条款 |
| --- | --- |
| **Type C 拾取与无伪 `[U]`** | 纯搬运/观赏件禁提供假 `[U]`；拖把/长柄伞/灭火器仅手持态可 `[U]`；食饮 1:1 原尺寸动画，玻璃/陶瓷/西瓜 `[G]` 抛掷碎裂（`debris >= 10`）且空罐/轻放空瓶留地零消失。 |
| **手持放置单一路由与绑定预览** | HUD 提示与 `[E]` 执行共用 `HKProps.resolveHeldPlacement`（打开的便携嵌套子容器优先于外层载具甲板；载具装载射线仅测 `raycastCargoZone` 与 `vSim.rollNode`）；预览由 `HKProps.buildBodyColliderPreviewGroup` 复用 `[B]` 键同源碰撞图元绘绿/红预览。 |
| **轮式载具、翻车采样与静置资产** | 4 款自行车永久 `canGrabHandle: false` 禁骑；可倾倒载具由 `VehiclePhysics.getGroundRestY(tilt)`（基于 `rollG` 真实 `Box3` 预采样 `_tiltRestPos/_tiltRestNeg`）驱动离地高度，严禁手写 `sideRestY` 魔法数穿地；翻倒态（`|tilt| > 0.38 rad`）禁推行与装车、仅允许 `[E]` 扶正；`cableReel` 为固定静态资产（禁 `__movableRigid`）且双侧防滚木楔贴地 `y=0`。 |
| **可通行闸机与门廊净宽** | 允许玩家穿行的闸机（如 `ticketGate`）双侧机箱内壁净宽 `>= 0.68 m`（`> 胶囊直径 0.60 m + 8 cm 余量`），翼门采用双段水平伸缩收拢进机箱收纳槽，关闭阻挡、刷票开启后允许 `r = 0.30 m` 胶囊畅通穿过。 |
| **储物平面、槽位与白名单** | 所有柜架/抽屉/展柜/桌面通过 `surfaceRegions` / `placementSlots` 声明 `surfaceTopY` 与 `clearH`，校准 `\|minY - surfaceTopY\| <= 2 mm`、`AABB 穿透 <= 0.5 mm`、`scale === 1.0`；准入由 `HKProps.PLACEABLE_ITEM_TABLE`（17 项真单件）与 `requireOpenFn` 门控；`cafeShowcase` 仅限纯喫茶甜品单件。 |
| **便携容器零内部碰撞红线** | 便携式工具箱/手提箱内部已归位物品刚性固连于容器局部系，跳过一切内部互撞与地面结算，闭盖期禁碰撞弹出，开盖 `[E]` 取出后恢复独立刚体碰撞并透传 `lid.node.userData.fpInteractable`。 |
| **按钮、折叠椅与自然植被** | 服务按铃 `type: 'button'` 瞬时回弹；`foldingChair` 折叠态同步 `flatBody = folded` 且地面物理场 `tableTopY <= 0.02` 自动置 `noTable: true`；坐下与起身保留玩家当前 `pitch`；Pack 03 零准星提示，横木 `0.38 m` 自动迈步；独立工坊转盘钳制 `R = 2.35 m`。 |

---

## 五、自动化验收硬门禁清单

所有改动合并前必须 **100% 通过**以下全部自动化门禁（由 `python3 tools/validate.py` 统一调度）：

1. `node tools/test_physics_kernel.js` — 内核固定步长、KCC、Swept CCD、各向异性摩擦与 `SpatialHash2D`（`>= 98%` 剪枝，0 failures）。
2. `node tools/test_pack_isolation.js` — 12×1 单包隔离构建矩阵（12 包 / 60 族 / 186 变体 / 0 failures）。
3. `node tools/test_container_placement.js` — 8 类柜架/储物容器 + 便携工具箱零碰撞 + 17 项真单件 + 100 轮混放压测（`maxPen <= 0.5 mm`、`avgSolve < 200 µs`、`[G]` 抛掷 0 吸附/0 隧穿）+ Bound Preview + Sprite-Safe Raycaster 回归（0 violations）。
4. `node tools/test_unified_collision.js` — 186 变体 100% 零回退 Typed IR、跨孤岛 120Hz 穿透 `<= 1.0 mm`、8–10 m/s 旋转薄门 0 隧穿、斜门 0 mm 空气墙、静/动碰撞体统一（`bindBodyColliders`）、多件分离物品禁单盒打包（`scrubBrush`）、Gate 9 `parkSwing` Verlet 链与躯干撞击（T0–T3）、Gate 10 `cableReel` 静态防滚木楔（0 failures）。
5. `node tools/test_interaction_raycast.js` — `HKProps.INTERACT_REACH` SSOT 与严格首命中遮挡门禁（0 failures）。
6. `node tools/test_subasset_fidelity.js` + `node tools/test_repo_invariants.js` — 子资产碰撞体继承、`usesAssets` 登记、铰链盖透传与仓库行为不变量（0 failures）。
7. `node tools/test_packs07_12.js` — Packs 07–12 全量 41 变体 × 3 做旧档（123 builds）、壁挂 `mountType='wall'`、鸟居/闸机/涵管/秋千/断路器箱动态碰撞体回归（0 failures）。
8. `node tools/test_correct_invariants.js` — **28 类** `@correct` 历史高发缺陷不变量回归（0 failures）。
9. 静态红线与文档自检：`tools/validate_props.py`（`lint_js_lines` 含 `maxCordLength` 字面量禁令、带参 `Raycaster` 缺 `.camera` 禁令、`tetheredInteractables` 孤立禁令、`fp_*.js` 单原语禁令）+ `tools/validate.py`（`lint_repo_redlines`、`L-SUB1/L-SUB2`、`lint_agents_md` 规则表结构/编号/路径自检）。
