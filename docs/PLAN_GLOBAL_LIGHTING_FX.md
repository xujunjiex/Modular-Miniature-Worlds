# 光坂町（hikarizaka-clean）全局光效引擎架构重构计划

> **文档状态**：方案设计稿（待拍板后按 Phase 1 → Phase 4 分阶段实施）  
> **目标模块**：`core/engine/lighting_fx.js`（全局单例 `window.HKLightingFX`）  
> **覆盖范围**：一区～八区单区预览、完整合批世界（`merge.py`）、资产库工坊（`props_studio.py`）

---

## 1. 问题诊断与现行架构痛点

### 1.1 实测视觉缺陷复盘（基于 3 张实机截图）

| 缺陷编号 | 场景与现象 | 源码根因定位 | 为什么“打补丁”救不了 |
| :--- | :--- | :--- | :--- |
| **D1 — 丁达尔光柱穿墙/穿楼梯/戳到马路** | 一区日间右侧光柱直接劈穿水泥楼梯实墙、空调外机，一路捅到街边公交站牌 | `core/engine/scene_helpers.js` 的 `lightShaft()` 本质是手摆 `CylinderGeometry` 透明圆筒；`env_director.js` 仅能做粗粒度 Ray–AABB 截断，**完全不知道真实建筑几何体在哪里** | 建筑体是非凸多面体（有檐口、楼梯、空调、树干），任何手填 `bounds` 盒子都无法阻止圆筒穿透局部实体 |
| **D2 — 破屋顶光柱穿彩钢瓦与 3F 楼板** | 二区夜间破屋顶光束从彩钢瓦铁皮下方/内部穿出，无视屋顶实体与 3F 混凝土楼板，直插 2F | `zones/02_east_shops/layout.js` 将圆筒起点硬编码在 `[9.0, 7.6, -2.5]` 并设置 `floorY: 2.55`，着色器**完全未采样 `sun.shadow.map`** | 真正的丁达尔只应在「被太阳/月亮直接照亮、未被屋顶或楼板遮挡的空气体素」中发光；圆筒方案天生无遮挡感知 |
| **D3 — 地面突兀刺眼的荧光绿/黄死斑** | 一区夜间树根旁瓷砖地上出现一块孤立的高亮荧光绿光斑，而周围并无对应发光实体 | `core/props/foliage_erosion.js`（L7360–7380）的 `buildFireflySwarm()` 在萤火虫群**质心**挂了一盏**静止不动、离地极近**的 `PointLight`（`maxIntensity: 0.85, decay: 2.0`），而 `T.Points` 萤火虫粒子在 2–5m 半径外四处飞散 | `1/r²` 物理衰减在贴地处形成过曝亮斑，且光源位置与飞舞粒子完全脱节；同款资产复制到任何新区都会污染地面 |

### 1.2 现行光效代码割裂现状

目前所有光效逻辑散落在 **6 处互相割裂的文件**中，既没有统一注册表，也无法跨分区复用：

| 现行文件 | 当前混杂职责 | 架构问题 |
| :--- | :--- | :--- |
| `core/engine/engine_core.js` | 持有全局 `sun`（`DirectionalLight` + `2048×2048 PCFShadowMap`）、`OrthographicCamera`、`globalSunDir`、`globalNightK` | `sun.shadow.map` 已每帧实时更新，却只给物体投影用，**未被任何大气/体积光效复用** |
| `core/engine/time_lighting_kernel.js` | 24h 调色板、日月轨道 `shadowDir`、天气透光衰减 | 职责清晰，应保持为纯数学内核（SSOT） |
| `core/engine/env_director.js` | 环境总控 + 塞在内部的 `HKLightBudgetGovernor`（6 Point + 6 Spot GPU 池） + 塞在内部的 `dynamicShafts` 遍历 | 灯光预算、丁达尔驱动、环境调度全部耦合在一个 40KB 文件里 |
| `core/engine/scene_helpers.js` | 建筑砖墙/玻璃/切面建模工具 + 孤立的 `lightShaft()` 圆柱着色器 | 光效渲染器混在几何建模辅助库中，无视阴影贴图 |
| `core/props/shared_props.js` | 资产公共工具 + `LIGHT_PROFILES` + `attachTypedLocalLight` | 光源类型定义被锁死在 props 层，无法参与全局光效策略与体积光联动 |
| `core/props/foliage_erosion.js` & `zones/*/layout.js` | 各资产/各区自行 `new T.PointLight` 或手摆 `lightShaft` | 萤火虫、菌菇、路灯、台灯、光束各写各的逻辑，新开分区只能复制粘贴 |

---

## 2. 目标架构：`core/engine/lighting_fx.js`（`HKLightingFX`）

将「体积大气光效」「自发光体与软照明」「GPU 灯光预算池」收归单一引擎层模块 `core/engine/lighting_fx.js`，形成**单向数据流、三子系统正交、分区零手写光效**的统一架构。

```mermaid
flowchart TB
    K["time_lighting_kernel.js<br/>(24h色温 / 日月轨道 shadowDir / 天气透光)"] --> E["env_director.js<br/>(驱动 sun / moon / ShadowMap)"]
    E --> U["uniform_bus.js<br/>(发布 uSunDir / uNightK / uCloudTrans)"]
    E --> SM["sun.shadow.map + sun.shadow.matrix<br/>(2048x2048 真实几何遮挡深度)"]

    U --> FX["core/engine/lighting_fx.js (HKLightingFX)"]
    SM --> FX

    subgraph FX_CORE["HKLightingFX 三大正交子系统"]
        direction LR
        A["子系统 A: VolumetricShadowPass<br/>Shadow-Map 遮挡体积丁达尔 + 浮尘联动"]
        B["子系统 B: EmitterRegistry<br/>统一发光体档案 (萤火虫/菌菇/灯具/电弧)"]
        C["子系统 C: LightBudgetGovernor<br/>6 Point + 6 Spot GPU 池与优先级调度"]
    end

    FX --> FX_CORE

    Z["zones/01..08/layout.js<br/>(只声明体积盒子与资产摆放)"] -.->|"addVolumetricZone()"| A
    P["core/props/*.js<br/>(萤火虫/菌菇/台灯/路灯)"] -.->|"registerEmitter()"| B
    B -->|"按需申请动态光源槽位"| C
    RL["core/overview/render_loop.js"] -->|"每帧单点 HKLightingFX.tick(dt, t, ev)"| FX
```

### 2.1 三条硬性架构铁律

1. **真实几何遮挡唯一真相（Shadow-Map SSOT）**：体积丁达尔必须直接采样 `sun.shadow.map` 与 `sun.shadow.matrix`，任何屋顶、楼板、墙壁、树干、空调外机只要投射阴影，就会在片元级自动截断光束，**彻底废除手摆 `CylinderGeometry` 与手工 AABB 拼凑**。
2. **发光体与照明统一声明（Emitter Registry）**：所有自发光/局部照亮资产（萤火虫、荧光菌菇、台灯、路灯、招牌灯、电箱火花等）一律通过 `HKLightingFX.registerEmitter(root, profileId, opts)` 接入，禁止资产或分区直接 `new T.PointLight` 贴地裸挂。
3. **三端同构零分支**：单区预览（`dev_server.py` / `split.py`）、完整合批世界（`merge.py`）、资产库工坊（`props_studio.py`）全部通过 `tools/runtime_manifest.py` 加载同一份 `lighting_fx.js`，保证所见即所得。

---

## 3. 子系统 A 详细设计：Shadow-Map 真实遮挡体积丁达尔

### 3.1 技术选型：为什么采用 `BackSide Raymarch Volume Box`

对比三种常见 WebGL 体积光方案在 `hikarizaka-clean`（`THREE.OrthographicCamera` + `2048×2048 PCFShadowMap` + 无 `EffectComposer` 后处理）下的适配度：

| 方案 | 真实屋顶/墙体遮挡 | 正交相机兼容性 | 性能开销 | 对现有渲染管线侵入 | 结论 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| 现行手摆 `CylinderGeometry` | 无（穿屋顶/穿墙） | 一般 | 极低 | 低 | **彻底淘汰** |
| 屏幕空间后处理 God Rays | 仅屏幕内遮挡（太阳在画面外即失效） | 差（正交俯视太阳常在视口外） | 中高（需额外 FBO + 深度 pass） | 极高 | **不适用** |
| **BackSide Volumetric Raymarch Box（采样 `sun.shadow.map`）** | **完整 3D 真实遮挡**（屋顶/楼板/窗框/树冠全部自动裁剪） | **原生完美支持**（正交视线恒定） | **可控**（仅在声明的体积盒内运行，20–32 步 + IGN 抖动） | **极低**（纯透明 `ShaderMaterial` Mesh，零改动主渲染器） | **采用方案** |

### 3.2 核心渲染原理与正交相机数学

每个需要丁达尔效果的空间区域（如一区巨树建筑室内外、二区书店破屋顶室内、四区车站月台雨棚）注册一个 3D 体积包围盒 `THREE.BoxGeometry`，材质配置为：
- `side: THREE.BackSide`（渲染盒子背面，确保即使相机拉近进入盒子内部也不会消失）；
- `transparent: true`, `depthWrite: false`, `depthTest: true`（利用主场景深度缓冲自动在实体表面前方截断，绝不穿透地面或前景物体）；
- `blending: THREE.AdditiveBlending`（柔和叠加散射光）。

#### 关键点 1：正交相机与透视相机统一的射线求解
本项目的默认主相机是 `THREE.OrthographicCamera`（等轴测/微缩视角），**严禁**套用透视相机的 `normalize(vWorldPos - cameraPosition)`，必须通过 uniform `uIsOrtho` 与 `uCamForward` 统一处理：

```glsl
// 射线终点 = 当前 BackSide 片元的世界坐标 vWorldPos
vec3 rayDir = (uIsOrtho > 0.5)
  ? normalize(uCamForward)
  : normalize(vWorldPos - cameraPosition);

// 在盒子局部空间做 Ray–AABB 求交，得到射线进入盒子与离开盒子的距离 [tNear, tFar]
// 若主场景深度缓冲可用，tFar 进一步被场景物体表面截断（通过 BackSide + depthTest 天然保护近景，
// 并结合 AABB 局部边界精确限定步进区间）
```

> **防穿底/防穿透双重保险**：
> 1. **光照方向遮挡**：步进采样点 `P` 经 `sun.shadow.matrix * vec4(P, 1.0)` 映射到 `sun.shadow.map` 的 UV 与深度 `proj.z`。只有当 `proj.z - uShadowBias <= texture2D(uShadowMap, proj.xy).r` 且 `proj.xy ∈ [0,1]²` 时，该点才处于阳光/月光直射中；**一旦被彩钢瓦、3F 楼板、水泥墙或树冠挡住，该采样点贡献立刻归零**。
> 2. **边缘羽化**：对 `P` 在体积盒 6 个边界做 `smoothstep` 柔化（`0.12` 归一化边距），杜绝出现“盒子切边”硬轮廓。

#### 3.3 动漫电影级视觉调制（摆脱呆板白雾）

在真实阴影遮挡的基础上，叠加 4 层物理+风格化调制：

1. **新海诚式光丝条纹（Shadow-Space Striations）**：
   - 将采样点 `P` 投影到垂直于 `uSunDir` 的 2D 正交平面 `(uSunRight, uSunUp)`，用两层不同频率的定向正弦/值噪声调制空气尘埃透射率，生成纤细、清晰、随太阳角度自然旋转的多缕斜射光丝。
2. **IGN 蓝噪声抖动（Interleaved Gradient Noise）**：
   - 在每像素起始步进偏移加入 `fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))))`，彻底消除 20–32 步 Raymarch 常见的横纹分层（banding）。
3. **视角-光轴抑制（Axial View Fade） & Henyey-Greenstein 相函数**：
   - 用柔和的 Henyey-Greenstein 前向散射控制斜逆光质感；同时抑制垂直俯视导致的重叠发灰过曝。
4. **昼夜色温 & 天气全自动联动**：
   - 晨光（暖金 `#ffd59e`）→ 正午（清透淡金 `#fff4dc`）→ 黄昏（琥珀橘 `#ff9c54`）→ 晴夜（清冷银蓝月光 `#9ec8ff`）；
   - 阴天/雨天乘以 `ev.cloudTransmittance`，雨夜自动收敛为微弱冷雾感。

### 3.4 浮尘粒子联动（统一归口，不再孤立计算）

一区 118 粒树洞浮尘（以及后续分区的室内浮尘）不再独立写 `dynamicShafts` 截断逻辑，而是挂载到对应 `VolumetricZone` 上，着色器同样采样 `sun.shadow.map`（或读取体积盒的 `uSunDir` / `uIntensity`）：**浮尘飞进阳光区时自然被点亮闪烁，飘入墙体/树冠阴影区时自动暗下去**。

### 3.5 分区极简声明 API

```js
// 一区：声明覆盖巨树建筑与中庭的体积丁达尔空间（彻底替换 5 根手摆 lightShaft 圆柱）
HKLightingFX.addVolumetricZone({
  id: 'zone01_banyan_atrium',
  bounds: { min: [-9.5, 0.05, -7.8], max: [7.8, 12.5, 6.2] },
  density: 0.72,
  striation: 0.65,     // 新海诚式光丝清晰度
  heightFalloff: 0.35, // 顶部高光、近地自然柔化
  dustCount: 118,      // 自动绑定阴影感知浮尘
});

// 二区：声明覆盖旧书店 2F–3F 破屋顶室内的体积丁达尔空间（彻底替换手摆屋顶圆柱）
HKLightingFX.addVolumetricZone({
  id: 'zone02_bookstore_roof',
  bounds: { min: [7.35, 2.55, -5.20], max: [12.35, 8.20, 0.30] },
  density: 0.68,
  striation: 0.72,
  heightFalloff: 0.25,
});
```

---

## 4. 子系统 B 详细设计：全局发光体注册中心与萤火虫死斑根治

### 4.1 萤火虫地面绿斑（D3）彻底根治方案

`core/props/foliage_erosion.js` 中 `buildFireflySwarm` 产生刺眼地面荧光绿斑的原因是两重叠加：
1. `PointLight` 静止在群体质心，与漫游的萤火虫粒子位置脱节；
2. 质心离地面瓷砖太近（`~0.35–0.6m`），在 `decay = 2.0` 与 `maxIntensity = 0.85` 下，瓷砖表面照度 $E \propto I / d^2$ 飙升至过曝。

**新机制（`profile: 'bio_firefly'`）**：
- **移除静止质心 `PointLight`**；
- **领航萤火虫跟飞柔光（Lead-Firefly Soft Glow）**：
  - 由 `HKLightingFX` 在每群萤火虫中指定 1 只领航粒子（`leadIndex`），每帧直接复用与顶点着色器一致的 Lissajous 轨迹公式计算其精确世界坐标 $(x_t, y_t, z_t)$；
  - **最小离地净空与软化衰减（Floor-Clearance Softening）**：光源垂直坐标强制施加净空下限 `lightY = Math.max(y_t, baseFloorY + 1.05)`，衰减改为温和的 `decay: 1.35`、距离 `distance: 3.8`、峰值强度上限收紧至 `0.22–0.30`（原为 `0.85`）；
  - **呼吸相位同步**：光源强度与领航粒子的闪烁相位 `0.45 + 0.55 * sin(t * speed + phase)` 实时同步，夜晚平滑启亮、白天归零。
- **视觉结果**：地面不再有死板刺眼的静态荧光绿斑，只有随着领航萤火虫在空中缓缓游移、若隐若现的微弱暖黄绿漫反射余晖。

### 4.2 全局发光体标准 Profile 清单

所有现存与未来扩展的发光资产统一归入 `HKLightingFX.EMITTER_PROFILES`：

| Profile ID | 适用资产 / 场景 | 光源行为与防坑规则 | 昼夜/天气联动 | 默认预算优先级 |
| :--- | :--- | :--- | :--- | :---: |
| `bio_firefly` | `fireflySwarm`（一区、二区、河道湿地、工坊） | 领航粒子跟飞 + `floorClearance >= 1.05m` + `decay: 1.35` + `maxIntensity <= 0.30` + 呼吸同步 | 仅黄昏后/晴夜启亮，暴雨自动衰减隐藏 | `1`（环境生物层） |
| `bio_mushroom` | `bioMushrooms`（二区地下室、河道潮湿岩壁） | 贴墙角冷青生物微光（`#3be8d0`），极短半径（`2.4m`）、缓慢脉动，防溢出墙外 | 地下室常亮，室外按 `nightK` 增强 | `1` |
| `fixture_warm` | `bankerLamp`、室内吊灯/壁灯、老书店暖光 | 稳定暖黄生活锚点（`#ffb86c`），支持可控开关与自定义 `lightPriority` | 室内可设为常亮或傍晚自动亮灯 | `2`（核心叙事锚点） |
| `fixture_spot` | 街道路灯、鹅颈招牌灯、站台顶灯 | 强制路由至 `SpotLight` 池，带目标点与锥角约束，防光斑泛滥 | 按 `nightK` 阶梯式延迟点亮 | `2` |
| `spark_arc` | 故障配电箱、老化霓虹灯管 | 确定性伪随机闪烁状态机（基于种子而非 `Math.random()`，回放一致） | 潮湿/雨夜故障频率略提升 | `1` |

### 4.3 资产侧统一调用接口

```js
// 在 core/props/foliage_erosion.js 的 buildFireflySwarm 中：
if (window.HKLightingFX) {
  window.HKLightingFX.registerEmitter(root, 'bio_firefly', {
    color: 0xd9ff70,
    radius: rx,
    height: ry,
    floorY: 0.0,       // 相对于 root 的基准地面高度
    maxIntensity: 0.26,
    leadSeed: seed,
  });
}
```

---

## 5. 子系统 C 与脚本加载链迁移方案

### 5.1 `tools/runtime_manifest.py` 精确挂载顺序

在 `CORE_ENGINE_FILES`（`tools/runtime_manifest.py` L27–36）中插入 `core/engine/lighting_fx.js`，严格位于 `env_director.js` 与 `uniform_bus.js` 之后、`shared_props.js` 与各区 `layout.js` 之前：

```python
CORE_ENGINE_FILES: List[str] = [
    "core/engine/engine_core.js",
    "core/engine/scene_helpers.js",
    "core/engine/time_lighting_kernel.js",
    "core/engine/env_director.js",
    "core/engine/uniform_bus.js",
    "core/engine/lighting_fx.js",      # <-- 新增：全局光效引擎 (HKLightingFX)
    "core/engine/audio_engine.js",
    "core/engine/prop_lifecycle.js",
    "core/engine/batch_static.js",
]
```

由于 `dev_server.py`、`merge.py`、`split.py`、`props_studio.py` 全部以 `runtime_manifest.py` 为唯一事实来源（SSOT），此单点注册即自动覆盖全部 4 种运行形态。

### 5.2 `core/overview/render_loop.js` 单点 Tick

在 `render_loop.js` 主帧循环中、`envDirector.tick(...)` 与 `uniformBus.publish(...)` 之后，插入唯一调用点：

```js
if (window.HKLightingFX && typeof window.HKLightingFX.tick === 'function') {
  window.HKLightingFX.tick(dt, elapsed, ev);
}
```

### 5.3 旧模块职责剥离与向后兼容（Zero Breakage）

| 文件 | 变更策略 | 兼容保障 |
| :--- | :--- | :--- |
| `core/engine/env_director.js` | 保留环境调色与太阳/月亮轨道驱动；将 `HKLightBudgetGovernor` 委派给 `HKLightingFX.budget`，移除手摆圆柱的 `dynamicShafts` 逐帧旋转/截断代码 | 保留 `window.HKLightBudgetGovernor` 别名指向 `HKLightingFX.budget` |
| `core/engine/scene_helpers.js` | 废弃手摆 `CylinderGeometry` 丁达尔实现，回归纯建筑/材质建模辅助库 | 保留轻量 `lightShaft()` 兼容壳（若旧区仍调用则输出一次性 deprecation warning 并自动映射为小型体积盒或安全空节点，避免报错） |
| `core/props/shared_props.js` | `attachTypedLocalLight` 优先委托给 `HKLightingFX.registerEmitter` | 若在极简测试沙盒中未加载 `lighting_fx.js`，平滑回退 |
| `core/props/foliage_erosion.js` | `buildFireflySwarm` 移除静止质心 `PointLight`，改用 `HKLightingFX.registerEmitter(root, 'bio_firefly', ...)`；`buildBioMushrooms` 接入 `'bio_mushroom'` | 资产库单品预览（`props_studio.py`）下可零配置直接预览跟飞柔光 |

---

## 6. 分阶段实施路线图（Phase 1 – Phase 4）与先红后绿门禁

每个 Phase 独立可验证、独立可回滚，严格遵循**先写红测试门禁 → 实现代码 → 全量门禁变绿**流程。

### Phase 1：搭建 `HKLightingFX` 核心骨架 + 根治萤火虫地面绿斑（D3）
- **改动文件**：
  - `[NEW] core/engine/lighting_fx.js`（初始化模块骨架、`EMITTER_PROFILES`、`registerEmitter`、领航萤火虫跟飞柔光与最小离地净空逻辑、`tick` 循环）
  - `[MOD] tools/runtime_manifest.py`（在 `CORE_ENGINE_FILES` 注册 `lighting_fx.js`）
  - `[MOD] core/overview/render_loop.js`（接入 `HKLightingFX.tick`）
  - `[MOD] core/props/foliage_erosion.js`（`buildFireflySwarm` 迁移至 `bio_firefly`，删除静止贴地 `PointLight`）
- **先红后绿门禁（新增 Gate 18a）**：
  - 断言 `HKLightingFX` 在 `runtime_manifest.py` 正确注册且顺序晚于 `uniform_bus.js`；
  - 断言 `buildFireflySwarm` 不再创建静止贴地高强度 `PointLight`（`maxIntensity <= 0.35`，且具备 `floorClearance >= 0.9` 与跟飞更新）；
  - 实机复核：一区/二区夜间地面无刺眼荧光绿斑。

### Phase 2：实现 Shadow-Map 真实遮挡体积丁达尔（根治 D1 & D2）
- **改动文件**：
  - `[MOD] core/engine/lighting_fx.js`（新增 `VolumetricShadowPass`：`BackSide` Raymarch Box + `sun.shadow.map` / `sun.shadow.matrix` 实时采样 + 正交相机射线求解 + IGN 抖动 + 新海诚式光丝条纹 + 浮尘联动 + 质量档位切换）
  - `[MOD] zones/01_core_street/layout.js`（移除 5 根手摆 `lightShaft` 圆柱，改为 1 个 `HKLightingFX.addVolumetricZone('zone01_banyan_atrium', ...)`）
  - `[MOD] zones/02_east_shops/layout.js`（移除破屋顶手摆 `lightShaft` 圆柱，改为 1 个 `HKLightingFX.addVolumetricZone('zone02_bookstore_roof', ...)`）
  - `[MOD] zones/04_station_campus/layout.js`（如存在旧 `lightShaft` 一并迁移）
- **先红后绿门禁（升级 Gate 15 + `test_glsl_shaders.js`）**：
  - 升级 Gate 15：断言体积丁达尔着色器显式采样 `uShadowMap` 与 `uShadowMatrix`、支持 `uIsOrtho` 正交相机射线、一区/二区不再出现手摆 `CylinderGeometry` 丁达尔；
  - `node tools/test_glsl_shaders.js` 校验新体积片元着色器 GLSL 语法与 uniform 声明零报错；
  - 实机复核：一区日间光束被楼梯/水泥墙/空调自然截断、绝不戳到街边；二区夜间月光严格从破屋顶缺口斜射入室，彩钢瓦铁皮与 3F 楼板下方零穿透。

### Phase 3：全局发光体与灯光预算池收编
- **改动文件**：
  - `[MOD] core/engine/lighting_fx.js`（正式收编 `HKLightBudgetGovernor` 与其余 4 类 Profile：`bio_mushroom`、`fixture_warm`、`fixture_spot`、`spark_arc`）
  - `[MOD] core/engine/env_director.js`（移除废弃 `dynamicShafts` 循环，预算池改为代理调用）
  - `[MOD] core/engine/scene_helpers.js`（清理废弃圆柱着色器，仅留安全兼容壳）
  - `[MOD] core/props/shared_props.js`、`core/props/foliage_erosion.js`（`buildBioMushrooms` 等统一走 `registerEmitter`）
- **先红后绿门禁（新增 Gate 18b）**：
  - 断言 `HKLightingFX.budget` 保持 6 Point + 6 Spot 槽位上限且正确尊重 `lightPriority`（含二区地下室 `basementLight` 不被挤出，Gate 16 持续全绿）。

### Phase 4：全仓门禁回归与资产库/合批世界同步
- 运行全部 4 道预批准 Node 门禁（必须全部 `EXIT 0`）：
  - `node tools/test_time_lighting_runtime.js`
  - `node tools/test_weather_runtime.js`
  - `node tools/audit_zone01_invariants.js`
  - `node tools/test_glsl_shaders.js`
- 提供本地一键重建命令，供同步离线产物：
  - `python tools/split.py`（重建单区预览）
  - `python tools/merge.py`（重建完整合批世界）
  - `python tools/props_studio.py --export all`（重建资产库工坊）

---

## 7. 风险控制与待拍板决策项

### 7.1 工程风险与兜底机制

1. **WebGL Shadow-Map 纹理格式差异**：Three.js 的 `PCFShadowMap` 在不同 WebGL2 驱动上可能需要使用 `unpackRGBAToDepth` 或直接读取 `.r` 通道（取决于 `renderer.capabilities.isWebGL2` 与 `DepthTexture` 配置）。实施时通过 `engine_core.js` 实际 `sun.shadow.map` 类型动态注入 `#define HK_USE_DEPTH_TEX` 或 `unpackRGBAToDepth`，并在 `test_glsl_shaders.js` 做双路径校验。
2. **帧率与集成显卡压力**：32 步 Raymarch 在 4K 全屏下有一定片元开销。`HKLightingFX` 内置 `setQuality('high' | 'medium' | 'off')`（32 步 / 18 步 / 关闭），并在开发面板增加开关，保障低配设备流畅。
3. **无阴影物体穿透**：仅 `castShadow = true` 的网格会写入 `sun.shadow.map`。Phase 2 实施时将核查二区彩钢瓦屋顶板、3F 楼板与一区楼梯墙体的 `castShadow` 开关，确保全部开启。

### 7.2 实验可裁决项 vs. 美术/性能拍板项

**实验可裁决项（进入实施后直接实测并采用最优解）**：
- `uShadowBias` 精确阈值（兼顾零自阴影粉刺与零漏光）
- 正交相机 `uCamForward` 与 Ray–AABB 截断数值稳定性
- IGN 抖动系数与盒边界羽化宽度（`edgeFade`）
- 领航萤火虫最小离地净空（`1.05m`）与 `decay` 曲线

**美术与性能偏好项（动生产代码前请拍板）**：
1. **体积丁达尔的视觉风格强度**：
   - **选项 A（新海诚式清透光丝）**：4–6 缕清晰纤细的斜射光丝，通透干净、不发灰，白天和晴夜都能清晰读出光线层次；
   - **选项 B（克制写实空气感）**：极柔和的微尘丁达尔，只在破屋顶、树冠缝隙等强明暗反差处若隐若现，绝不抢建筑主体。
2. **萤火虫（`bio_firefly`）的地面/周围照亮策略**：
   - **选项 A（领航跟飞极微柔光）**：保留 1 只领航萤火虫的极微弱暖黄绿跟飞光晕（强度 `<= 0.26`，离地净空软化，绝无死斑），让树干/墙壁有轻微游移反光；
   - **选项 B（纯自发光粒子零动态光照）**：彻底取消萤火虫的 `PointLight`，只靠粒子自身的柔和光晕与呼吸闪烁表现，画面最干净、零 GPU 光源占用。
3. **体积丁达尔默认性能档位**：
   - **选项 A（默认 High — 28–32 步 + IGN 抖动）**：画质最佳，中高端显卡 60fps 无压力；
   - **选项 B（默认 Balanced — 20 步 + IGN 抖动）**：兼顾笔记本核显与细腻光丝，几乎无肉眼可见分层。
