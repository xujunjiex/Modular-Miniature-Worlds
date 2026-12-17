# 05 · 光坂町资产库【灯光、阴影遮挡与自发光专项规范】（v1.7）

> **强制级别：全库 12 包所有发光资产、灯具与自发光材质统一强制规范（MANDATORY FOR ALL LIT & EMISSIVE ASSETS）**
> 本规范独立于 `00_GLOBAL_SPEC.md`、`03_SPECIAL_STREET_INDUSTRIAL_SPEC.md` 与 `04_SPECIAL_INTERACTION_SPEC.md`，专项约束全库所有实时光源（`SpotLight / PointLight`）、灯罩几何光学分离、物理阴影遮挡、分档照度上限、自发光材质边界及昼/昏/夜四态联动。

## 一、核心设计铁律（Zero Light Bleed & Physical Realism）

在赛璐璐风格（Cel-Shading）与写实光影结合的微缩/第一人称场景中，最破坏沉浸感的三大通病是：**无阴影光源穿墙穿顶**、**灯罩外壳整罩发光**、**通用倍率暴力过曝洗白材质与地面**。全库所有带灯资产必须无条件遵守以下 5 条不可妥协的铁律：

1. **物理阴影遮挡铁律（Mandatory Shadow Occlusion）**

   * 凡位于灯罩、顶棚、雨檐、箱体、墙面或柜顶附近的功能性实时光源（`SpotLight` / `PointLight`），**必须开启 `castShadow = true`**（`shadow.mapSize >= 256×256`、`shadow.camera.near = 0.08~0.15`、`shadow.camera.far = distance + 0.5`、`shadow.bias = -0.002 ~ -0.004`）。

   * 对应的灯罩外壳、雨檐、顶盖、隔板与墙体网格必须开启 `castShadow = true` 与 `receiveShadow = true`。

   * **严禁**无阴影 `PointLight` 放在屋檐下、箱顶上或电话亭内导致光线直接穿透实心顶板照亮柜内或檐顶。

2. **灯罩内外双面光学分离铁律（Shade Outer/Inner Separation）**

   * 所有路灯笠罩、鹅颈灯罩、工业吊灯罩、门廊灯罩严禁整罩自发光或单面 `DoubleSide` 透亮。

   * **外罩（`outerCone`）**：`side: THREE.FrontSide`，严格 `emissiveIntensity = 0`，开启 `castShadow = true`；从上方或侧面观察灯罩背面永远保持实心金属/搪瓷质感，绝不发亮。

   * **内反射面（`innerCone`）**：半径略小于外罩（`r_inner ≈ 0.94 × r_outer`），`side: THREE.BackSide`，仅在通电亮灯时赋予温和暖色内反光（`emissiveIntensity ≤ 0.65`），从下方仰视呈现自然聚光反射感。

   * **严禁给有罩灯具挂 360° 晕光精灵（No 360° Halo Sprite on Shaded Lamps）**：带不透明笠罩/灯罩的定向灯具（路灯、鹅颈灯、吊灯）**严禁**在灯泡处挂载 360° 球形 `THREE.Sprite` 晕光（否则光晕上半球必然从灯罩上方穿帮溢出）；仅无遮罩裸球警示灯（如消防栓顶红灯）允许挂载小半径晕光（`size ≤ 3.5 × r_bulb`）。

3. **定向优先与光源净空放置铁律（Directional First & Clearance）**

   * 凡带定向遮光结构的灯具（路灯、招牌鹅颈外灯、电话亭顶灯、贩卖机橱窗灯、走廊壁灯），**必须使用 `SpotLight`** 而非全向 `PointLight`。

   * 光源世界坐标必须置于灯罩/雨檐/玻璃门**外侧或下方净空至少 `1.5 cm`**，`target` 明确指向被照目标面（如招牌文字面、地面、机台前方），严禁把光源埋进实体网格内部或斜指屋檐背面。

4. **严禁无脑通用提亮与材质强塞自发光（No Blanket Boost）**

   * **永久禁止**在全局/包级模块中编写“遍历所有未注册光源统一乘以 `4.5×` 或保底 `22.0`”的暴力提亮代码，也禁止无差别给所有带 `mat.map` 的看板/门头强塞 `emissiveMap`（例如外打光木匾、青果店门头、纸质海报板本身不是液晶屏，只能靠外部鹅颈灯照亮，绝不允许整块招牌自己像霓虹屏一样发光）。

   * **严格区分两类发光体**：

     * **内透发光体（Lightbox / Neon）**：霓虹灯管、地铁灯箱、贩卖机展示窗背光、交通信号灯芯、警示红灯罩——允许开启自发光（`emissiveIntensity ≤ 1.25`，避免文字漂白失真）。

     * **外照实体面（Externally Lit Surface）**：门头铁皮/木质招牌、海报板、亭壁、路面——`emissiveIntensity ≡ 0`，完全依赖定向 `SpotLight` 照明与阴影勾勒层次。

5. **彻底摘除被替换的旧光源（Zero Ghost Lights）**

   * 当上层模块替换原资产自带的无阴影光源时，必须从场景树彻底摘除（`oldLight.parent.remove(oldLight)`）并打标 `userData.__hkDisabledLight = true`，严禁只设 `intensity = 0` 导致被原 `electronicInteract.update()` 或夜间回调重新点亮形成双重过曝。

## 二、全库灯具分档照度与光学参数上限表（物理平方反比 `decay = 2.0`）

所有实时光源强制采用物理平方反比衰减 **`decay = 2.0`** 与柔和边缘羽化 **`penumbra >= 0.85`**（杜绝生硬圆形聚光斑），并严格受下表分档硬上限约束：

| 灯具类型 | 推荐光源类型 | `castShadow` | `intensity` 硬上限 | `distance` 上限 | `angle` / `penumbra` | 色温参考 | 
| ----- | ----- | ----- | ----- | ----- | ----- | ----- | 
| **高杆市政路灯**（灯头 `y ≥ 4.0m`） | `SpotLight`（向下） | **必须 `true`** | `≤ 22.0` | `≤ 11.5 m` | `≤ 0.36π` / `≥ 0.85` | `0xffd996`（暖钠灯） | 
| **电话亭顶灯**（亭内 `y ≈ 2.08m`） | `SpotLight`（向下） | **必须 `true`** | `≤ 7.5` | `≤ 4.8 m` | `≤ 0.40π` / `≥ 0.90` | `0xffe8b8`（暖荧光） | 
| **贩卖机橱窗前照**（单灯柔光） | `SpotLight`（前下） | **必须 `true`** | `≤ 5.5` | `≤ 3.8 m` | `≤ 0.44π` / `≥ 0.92` | `0xdaf0ff`（冷白橱窗） | 
| **招牌鹅颈外灯 / 檐下照明**（单盏） | `SpotLight`（下斜向板面） | **必须 `true`** | `≤ 4.2` | `≤ 3.4 m` | `≤ 0.36π` / `≥ 0.86` | `0xffd282`（暖钨丝） | 
| **霓虹/灯箱近距环境补光** | `SpotLight` / `PointLight` | **必须 `true`** | `≤ 4.5` | `≤ 4.0 m` | `penumbra ≥ 0.88` | 随灯箱主色 | 
| **箱顶小型指示灯（如消防栓顶红灯）** | 宽角向下 `SpotLight`（托管常驻灯光池 + `shadow.radius=4` 柔边） | **必须 `true`** | `≤ 1.65` | `≤ 3.4 m`（照亮箱顶与柔和地面红晕，金属箱顶物理阻挡柜内漏光） | `≤ 0.46π` / `≥ 0.90` | `0xff3422` | 
| **交通信号灯路面溢光** | `SpotLight`（主灯头前端斜向下） | **必须 `true`** | `≤ 5.5` | `≤ 7.5 m` | `≤ 0.36π` / `≥ 0.92`（随红黄绿相位变色微弱染亮路面） | 实时同步灯色 | 
| **电弧火花瞬态闪光**（废土态） | `PointLight`（脉冲瞬态） | 可选 | `≤ 2.6`（瞬态） | `≤ 2.4 m` | — | `0x9be2ff` | 

> **自发光材质上限**：
>
> * 灯箱/橱窗/霓虹面：`emissiveIntensity ≤ 1.25`（保留高对比文字与罐身色彩，严禁过曝成纯白块）。
>
> * 灯泡/灯丝/警示灯罩本体：`emissiveIntensity ≤ 1.65`。
>
> * 笠灯内反光壁（`BackSide`）：`emissiveIntensity ≤ 0.65`。

## 三、昼 / 昏 / 夜环境联动与 L2 四级做旧电路状态机

所有带灯资产必须统一接入全局环境 Uniform `window.HKWeatherUniforms.uNightMix`（昼 `0.0` → 昏 `0.45` → 夜 `1.0`），并与 L2 四级做旧（`T0 / T1 / T2 / T3`）严格耦合：

| 做旧等级 | 昼（`uNightMix ≤ 0.20`） | 昏（`0.20 < uNightMix < 0.70`） | 夜（`uNightMix ≥ 0.70`） | Mode A / B 手动点击 | 
| ----- | ----- | ----- | ----- | ----- | 
| **`T0` 原厂完好 / `T1` 轻度旧化** | 自动熄灯（`intensity = 0`） | 平滑渐亮（`~40%–75%`） | 稳定全亮（`100%` 档位值） | 可手动开关测试 | 
| **`T2` 重度旧化** | 熄灯 | 稳态微弱常亮，仅偶发轻闪 | **严禁高频频闪！** `~90%` 时间稳态常亮，仅每 `7–8 s` 出现 1 次短暂轻微电压跌落（`0.32–0.45`） | 点击触发试灯/复位 | 
| **`T3` 废土重锈** | 断电熄灯 | 断电熄灯 | 彻底断电熄灯（可保留电弧火花瞬态） | 点击仅触发短促电弧/机械声 | 

### 3.2 时间方向光阴影与局部灯光阴影协调铁律（Time-of-Day vs. Local Lamp Shadow Harmonization · v1.3 新增）

为彻底消灭夜间路灯/电话亭/贩卖机地面上出现**「冷蓝月光硬影与暖色路灯硬影交叉叠成双色十字影」**的严重穿帮，全局太阳/月光 `DirectionalLight` 必须与当前时间段（`uNightMix`）及场景活跃局部阴影光源联动协调：

* **昼（`uNightMix ≤ 0.20`）**：太阳 `DirectionalLight` 主导阴影（`castShadow = true`，`shadow.radius = 2`），局部灯具熄灭，地面仅存单一清晰日光影。
* **昏（`0.20 < uNightMix < 0.70`）**：夕阳方向光柔和化（`shadow.radius = 4`），局部暖灯渐亮融合。
* **夜（`uNightMix ≥ 0.70`）· 严禁运行时开关 `castShadow`**：
  * **永久禁止在运行时切换 `DirectionalLight.castShadow = false / true`**（否则不仅会导致全局阴影突兀消失，还会修改 `#define NUM_DIR_LIGHT_SHADOWS` 触发 Three.js 全场景 WebGL 着色器重编译，引发切换与闪烁时的严重卡顿）；
  * 夜间全局月光始终保持 `castShadow = true`，仅通过纯 Uniform 将月光柔和压低至 **`intensity ≤ 0.36`、`shadow.radius = 4`**，既保留自然连贯的全局柔边月影，又不与局部 `SpotLight` 产生刺眼对抗；
  * 全向 `PointLight` 阴影贴图（6 面立方体渲染）尺寸严格控制在 **`256×256`**（配合 `shadow.radius = 3~4`），严禁滥用 `512×512+` 导致切场景 GPU 掉帧。

### 3.3 工坊共享基座常驻灯光池铁律（Persistent Studio SpotLight Pool · 零着色器重编译）

工坊内全部 60 族资产共享同一套转盘基座与天空/阴影管线；若每次切换资产时动态向场景树增删 `SpotLight` 或 `PointLight`，会改变 WebGL 着色器宏定义（`NUM_SPOT_LIGHT_SHADOWS` / `NUM_POINT_LIGHT_SHADOWS`），迫使 Three.js 在主线程同步重编译全场景所有材质的 GLSL 程序并反复申请 GPU 阴影缓冲，导致“明明是同一个基座，切一个带灯资产就卡顿 1 秒”。

* **常驻 2 槽位阴影聚光灯池（`scene.userData.__hkSpotPool`）**：工坊初始化时一次性在共享场景上常驻挂载 2 盏 `castShadow = true`、`256×256` 阴影贴图、默认 `intensity = 0` 的 `SpotLight`；
* **零动态增删光源**：各带灯资产（路灯、贩卖机、电话亭、交通信号灯、消火栓、复古招牌）构建时将局部 `SpotLight` 托管至常驻灯光池并通过轻量 `Object3D` 锚点每帧同步位姿与光强（严禁向场景树动态插入 `PointLight` 6 面体阴影源）；
* **恒定着色器签名**：所有资产切换全过程保持恒定光源数量签名，实现零 GLSL 着色器重编译、零阴影贴图显存泄漏、平滑切换。
* **启动后异步分片材质着色器预热（`renderer.compileAsync`）**：工坊启动后在后台分片预编译核心材质变体（含积雪 `onBeforeCompile` 的 `MeshToonMaterial`、`emissiveMap`、透明玻璃与 `MeshPhongMaterial`），消除首次切换各类材质资产时的主线程 GLSL 编译卡顿。

### 3.4 Pack 06–12 全量发光/自发光资产分包光学与遮挡规范（v1.5 补齐）

后续所有带实时光源或自发光材质的资产，**100% 强制接入 `__hkSpotPool` 常驻阴影聚光灯池**（零动态 `add/remove` 光源、零着色器重编译），并严格执行下表分档照度与遮挡边界：

| 资产包 | 资产族 / 变体 | 光学与遮挡硬规 | 照度上限 & 昼夜策略 |
| :--- | :--- | :--- | :--- |
| **Pack 06** | `retroAppliances[bankerLamp / pendantLamp]` | 绿玻璃罩/金属吊灯罩仅向下开孔投射 `SpotLight`（`penumbra >= 0.85`），灯罩外顶严禁泛白漏光；T3 废土断电态默认熄灭。 | `intensity <= 2.4`，夜间/点击开关开启，昼间弱化至 `<= 0.4`。 |
| **Pack 06** | `retroAppliances[crtTV / keroseneHeater]` | `crtTV` 仅屏幕内框低饱和自发光（`emissiveIntensity <= 0.65`），严禁机身背面泛光；`keroseneHeater` 暖橙炉芯仅通过金属护网向外微弱透光（`intensity <= 1.6`），顶盖防透光。 | T0/T1 可开关通电/点火；T2 闪烁受限；T3 永久断电/熄灭。 |
| **Pack 06** | `chestFreezer` / `cafeShowcase` | 柜内顶置内嵌灯带向下照亮陈列商品，**严禁穿透柜顶、背板或侧板向外漏光**；`castShadow = true`。 | 冷白/暖白 `intensity <= 1.8`，玻璃透射清晰不漂白。 |
| **Pack 09** | `stoneLantern`（日式石灯笼） | 暖黄烛火光源严格置于真镂空火袋中心，笠顶与石柱实心遮挡不漏光，火袋内壁可见柔和摇曳暖光。 | `intensity <= 1.8`（夜间自动点亮、昼间熄灭，T3 破损态微弱闪灭）。 |
| **Pack 10** | `schoolClockTower` / `stationGateAndTicket` / `trainControlDesk` | 校庭时钟夜间表盘柔和背光（`emissiveIntensity <= 0.55`）；闸机通行绿/红指示灯与售票机屏幕仅面板自发光不外溢；驾驶台仪表盘与信号灯局部自发光，严禁刺眼过曝。 | 指示灯/屏幕纯自发光不占阴影灯池；夜间/交互触发时平滑切换色相。 |

## 四、灯光自动化验收门禁（Lighting QA Gate）

所有包含光源或自发光的资产在进入交付前，必须通过以下 4 项自动化与视觉门禁：

1. **全量阴影断言**：切至「夜」模式后遍历 `root` 下全部 `o.isLight && o.intensity > 0.01` 的光源，断言 `o.castShadow === true`、`o.decay >= 2.0`，且不存在任何未摘除的残留禁用光源。

2. **分档照度上限断言**：断言每盏活跃光源的 `intensity` 严格不超过第二章对应灯具档位硬上限，且 `SpotLight.penumbra >= 0.82`（无生硬圆形过曝斑）。

3. **遮挡面与灯罩背面目视抽检**：在「夜」模式下从**上方/背面**截取灯罩与雨檐/箱顶特写（如路灯罩顶、青果店波纹雨檐顶、电话亭顶楣、消防栓柜内），确认：**灯罩外顶不发光、雨檐/箱顶不透光泛白、招牌文字与展示窗清晰不漂白**。

4. **零控制台报错**：昼/昏/夜反复切换与四态切换全过程 `SEVERE_COUNT === 0`。

---

## 补充修订（v1.6 · 主世界与公共资产库全局统一受控灯光政策）
- 自 v3.0 起，主世界（`hikarizaka-modular` 全部区块与 `world.manifest.json`）与公共资产库（`core/props/` 与 `tools/props_studio.py`）**全局统一执行本规范的受控物理灯光政策**，正式废止旧版 `SPEC_V2.md` 中的“全场景一刀切禁用 PointLight/SpotLight”条款：
  1. **T0–T2 通电态**（`weathering < 0.80`）：路灯、自动贩卖机、灯笼、电话亭顶灯、室内吊灯与列车头灯等通电道具允许挂载受控物理 `PointLight` / `SpotLight`（强制 `decay >= 1.5`，单向灯具必须使用定向 `SpotLight`）。
  2. **T3 废土态**（`weathering >= 0.80`）：所有人工照明默认断电熄灯（`intensity = 0`），仅允许在交互触发时短时频闪或由萤火虫/荧光菌菇提供微弱生物荧光。
  3. **绝对红线**：全项目严禁使用 `ConeGeometry + AdditiveBlending` 假光锥，严禁使用 `RectAreaLight`，由 `tools/validate.py` 与 `tools/props_studio.py` 门禁 3 联合强制拦截。


### 补充修订（v1.7 · 主世界 6 盏动态灯滞回裁剪与存量校准）
- 主世界存量局部点/聚光灯已全量校准至 `decay >= 1.5` 并由 `tools/validate.py` 强制门禁拦截。
- `core/hk_world_unifier.js` 内置 `HKLightBudgetGovernor`：同屏活跃局部动态灯硬上限 **6 盏**，玩家手电筒 `fpFlashlight` 开启时永久置顶不参与淘汰，其余局部灯采用 `18 m` 入场 / `22 m` 退场滞回带 + `tau = 0.25 s` 平滑淡入淡出（单帧跳变 `< 0.14`），零 GC 无闪烁。

### 补充修订（v1.8 · 工坊轨道测距基准与高光强物理灯按比例限幅）
- **工坊模式测距基准**：`HKLightBudgetGovernor` 在工坊模式（`mode === 'studio'`）下严禁以远距轨道相机位置（常距展台 20–35 m）套用主世界 `18 m / 22 m` 滞回带，必须改以展台焦点 `controls.target` 为测距基准并放宽滞回带至 `60 m / 70 m`，防止展台 `SpotLight/PointLight` 被误杀熄灭。
- **物理高光强灯按比例平滑限幅**：`decay >= 2.0` 的真实物理灯具标称强度可达 `2.4–5.8`，主世界平滑过渡必须采用比例步长上限 `maxStep = max(0.12, |targetIntensity| * 0.12)`，既避免跨界瞬闪，又保证 15 帧内平滑到位。由 `tools/test_correct_invariants.js`（Class 5）自动化门禁守卫。
