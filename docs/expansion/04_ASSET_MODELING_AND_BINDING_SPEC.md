# 04 · 单资产建模与轻度绑定独立规范（网页端 Gemini / 本地 Blender MCP 专用）

> **定位**：单页自包含建模工单规范（≤ 220 行）。接到“做某个资产”的任务时，**只需读本页**即可独立完成建模、轻度绑定与自检，**无需读取** `docs/specs/00..05` 全量长文或理解大地图布局。
> **已融合原则**：工具层直用 `mcp-for-blender`；规则层抽取 `capybala-bpy`（硬表面放样 + 四视角渲染自检）与 `CloudAI-X`（Three.js r187 材质/预算红线），剔除 R3F/Vite/Draco 冲突条款。

---

## 1. 解耦原则与严禁事项

- **单资产短闭环**：一次只做一个资产（或一个 2–3 变体的家族），独立交付、独立自检，**严禁顺手改大地图 `zones/*/layout.js` 或 `core/engine/`**。
- **材质与渲染红线（r187 赛璐珞微缩世界）**：
  - 严禁 `new T.PointLight / SpotLight / RectAreaLight` 裸建光源；
  - 严禁手写 `T.Sprite` / 加法光晕球 / `ConeGeometry + AdditiveBlending` 假光锥；
  - 严禁使用高开销 `MeshPhysicalMaterial` 透射/清漆（玻璃用低不透明度 `MeshStandardMaterial` 即可）；
  - 顶点色写入 Blender `FLOAT_COLOR` 须为**线性空间**，且下限 **`≤ 0.005`**（禁 `0.04` 抬亮暗部导致洗白）。
- **默认画风**：日式昭和微缩写实三渲二，木质/石材/锈铁皮带做旧层次与厚壁倒角，零纸片零穿模。

---

## 2. 双轨建模分工

| 轨道 | 适用资产 | 工具与流程 | 交付形态 |
| :--- | :--- | :--- | :--- |
| **Track A**<br>纯 Three.js 程序化 | 中小型规则公共道具（栈桥、候船棚、标牌、护栏、灯笼等） | 直接在 `core/props/<pack>.js` 写 `HKProps.buildXxx`，同步登记 `core/props/manifest.json` | JS 工厂 + `props_studio.py` 与 `validate_props.py` 通过 |
| **Track B**<br>Blender → 量化 JSON | 大型建筑（如昭和民居家族）与贴合地形土木（桥台、弧形护岸） | **本地 Blender MCP** 硬表面放样建模 → 四视角 `look` 自检 → **`tools/export_blender_prop.py`** 导出 JSON | `.blend` 母版 + 轻量 JSON 嵌进薄 JS `HKProps` 工厂（离线可开，零改 `core/`） |

> **图生 3D 使用边界**：`TRELLIS.2` / `Hunyuan3D` / `generate_3d` **仅限**雕塑、破船、异形礁石等不规则有机单体出粗模（导入 Blender 减面与平底修复）；横平竖直的民居、桥台、石砌护岸**默认在 Blender 直接硬表面放样**。

---

## 3. Blender 建模、坐标系与命名约定（Track B 必读）

- **坐标转换**：Blender Z-up → Three.js Y-up，导出脚本自动执行 **`b2t(bx, by, bz) = (bx, bz, -by)`**（1 Blender 单位 = 1 米）。
- **原点**：陆地资产把地面接触底面放在 **`z = 0`（Three.js `y = 0`）**，水平居中；涉水资产（栈桥等）把**甲板面或基准水位偏移**在工单里明写（全城标准水位 `waterY = -2.15`）。
- **部件前缀约定**（`tools/export_blender_prop.py` 自动识别分流）：
  - 普通可见网格：任意名称（按材质合并，自动识别顶点色 `FLOAT_COLOR`/`BYTE_COLOR`）；
  - **`EMISSIVE_<name>`**（物体名或材质名以此开头）：夜间发光窗/灯罩，独立成组并在 JS 中接 `uNightMix`；
  - **`COL_<name>`**：不可见静态碰撞盒（导出局部 AABB `[x0,x1,y0,y1,z0,z1]`，`walkable: false`）；
  - **`COL_WALK_<name>`**：不可见可踩踏面/甲板/石阶碰撞盒（`walkable: true`）；
  - **`LIGHT_<profileId>_<name>`**（Empty）：灯位挂点，`profileId` 取自 `fixture_warm` / `ambient_warm` / `fixture_point` / `spark_arc`；
  - **`WATER_<name>`**（Empty）：水位/系泊参考挂点；
  - **`CLICK_<name>`**（Empty）：可点击开关/交互锚点（如窗灯/灯笼）。
- **性能预算上限**：
  - 小型道具：三角面 **`≤ 2,500`**，DrawCall **`≤ 8`**；
  - 大型建筑：三角面 **`≤ 8,000`**，DrawCall **`≤ 12`**；
  - 建完必须用 Blender MCP `look` 检查 **正面 / 侧面 / 背面 / 45° 斜俯视** 4 个角度，确认无缺面、无反转法线、无悬空构件。

---

## 4. 轻度标配绑定契约（本阶段同步完成）

建模阶段**必须同时接好以下 4 项轻量绑定**（不做复杂可拾取/刚体物理道具）：

1. **静态/可踩踏碰撞盒**：在 `root.userData.colliders` 注入局部 `box: [x0, x1, y0, y1, z0, z1]`（壁挂件标 `mountType = 'wall'`，其余落地件 `colMinY >= -0.05`）；若走 `finalizeProp()`，内核会自动调 `HKPhysicsKernel.compileColliderIR(root)` 编译。
2. **昼夜灯光唯一真源**：
   - 发光窗/灯罩亮度读取 **`window.HKWeatherUniforms?.uNightMix?.value ?? window.globalNightK?.value ?? 0`**（禁依赖未定义的 `WorldState.nightK`）；
   - 局部暖光统一走 **`window.HKLightingFX?.registerEmitter(group, profileId, opts)`**，每栋建筑至多 1 个轻量暖光锚点，次要灯具只做自发光（防 Gate L2 灯光池分裂）。
3. **轻动画与水体对齐**：
   - 挂 `root.userData.electronicFX = { onUpdate(dt, t, nightK) { ... } }` 驱动夜间灯笼微幅摇曳、暖窗柔和呼吸或水面浮体轻晃；
   - 涉水件明确与 `waterY = -2.15` 的桩底埋深（桩脚至少低于 `waterY - 0.8m` 防漂浮）。
4. **简单点击开关**：窗灯/灯笼支持 `clickToggle` 切换开关态（`emissiveOn = !emissiveOn`），不接复杂拾取/抛掷/容器逻辑。

### Track B 薄 JS 工厂解码模板（可直接复用）

```js
function decodeQuantizedProp(T, payload, opts = {}) {
  const b64 = (s) => {
    if (typeof atob === 'function') {
      const bin = atob(s), u = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
      return u;
    }
    return new Uint8Array(Buffer.from(s, 'base64'));
  };
  const root = new T.Group();
  root.name = opts.name || payload.name || 'blenderProp';
  const emissiveMats = [];
  for (const part of payload.parts || []) {
    const rawP = b64(part.posB64);
    const u16 = new Uint16Array(rawP.buffer, rawP.byteOffset, rawP.byteLength / 2);
    const [mn, mx] = [part.posMin, part.posMax];
    const pos = new Float32Array(u16.length);
    for (let i = 0; i < u16.length; i += 3) {
      pos[i]     = mn[0] + (u16[i]     / 65535) * (mx[0] - mn[0]);
      pos[i + 1] = mn[1] + (u16[i + 1] / 65535) * (mx[1] - mn[1]);
      pos[i + 2] = mn[2] + (u16[i + 2] / 65535) * (mx[2] - mn[2]);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    const rawI = b64(part.idxB64);
    const idx = part.idx32
      ? new Uint32Array(rawI.buffer, rawI.byteOffset, rawI.byteLength / 4)
      : new Uint16Array(rawI.buffer, rawI.byteOffset, rawI.byteLength / 2);
    g.setIndex(new T.BufferAttribute(idx, 1));
    if (part.colB64) {
      const cBytes = b64(part.colB64);
      const col = new Float32Array(cBytes.length);
      for (let i = 0; i < cBytes.length; i++) {
        const s = cBytes[i] / 255;
        col[i] = s <= 0.04045 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      }
      g.setAttribute('color', new T.BufferAttribute(col, 3));
    }
    g.computeVertexNormals();
    const isEm = part.role === 'emissive';
    const mat = new T.MeshStandardMaterial({
      color: part.colB64 ? 0xffffff : (part.color || '#c8bfb0'),
      vertexColors: !!part.colB64,
      roughness: part.roughness ?? 0.85,
      metalness: part.metalness ?? 0.05,
      emissive: isEm ? new T.Color(part.color || '#ffcf86') : new T.Color(0x000000),
      emissiveIntensity: isEm ? 0.0 : 0.0,
    });
    if (isEm) emissiveMats.push(mat);
    const mesh = new T.Mesh(g, mat);
    mesh.name = part.name;
    mesh.castShadow = !isEm;
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  root.userData.colliders = (payload.colliders || []).map((c) => ({
    box: c.box, walkable: !!c.walkable, label: c.name,
  }));
  let litOn = true;
  root.userData.toggleLight = () => { litOn = !litOn; return litOn; };
  root.userData.electronicFX = {
    onUpdate: (_dt, _t, nk) => {
      const k = litOn ? (typeof nk === 'number' ? nk : (window.HKWeatherUniforms?.uNightMix?.value ?? 0)) : 0;
      for (const m of emissiveMats) m.emissiveIntensity = 0.05 + k * 1.65;
    },
  };
  for (const a of payload.anchors || []) {
    if (a.kind === 'LIGHT' && window.HKLightingFX?.registerEmitter) {
      const g = new T.Group(); g.position.set(a.pos[0], a.pos[1], a.pos[2]); root.add(g);
      window.HKLightingFX.registerEmitter(g, a.profile || 'fixture_warm', { intensity: 0.7 });
    }
  }
  return root;
}
```

---

## 5. 网页端 Gemini 单资产短任务工单模板（直接复制发送）

```text
请先只读 docs/expansion/04_ASSET_MODELING_AND_BINDING_SPEC.md，按规范独立完成这一个资产，禁止改动 core/engine/ 与大地图 layout.js：

- 资产名 / ID：<propId>（变体：<variant1, variant2>）
- 轨道：<Track A 纯 Three.js HKProps | Track B Blender -> tools/export_blender_prop.py -> 薄 JS 工厂>
- 归属路径：<core/props/xxx.js + manifest.json | zones/11_north_bridge_bank/design/xxx.blend>
- 目标尺寸（米）：宽 W × 深 D × 高 H（底面 y=0，或注明 waterY=-2.15 偏移）
- 视觉参考：裁剪后的单件参考图 + 材质色板（木/瓦/石/锈铁）
- 必须绑定：COL_/COL_WALK_ 碰撞盒、EMISSIVE_ 夜间发光窗/灯罩接 uNightMix、LIGHT_fixture_warm 锚点、轻度摇曳/点击开关
- 交付与自检：
  1) Track B 用 Blender MCP look 贴 4 视角图并运行 blender --background <file> --python tools/export_blender_prop.py -- --out <out.json>
  2) 运行 python tools/validate_props.py（或报告未挂载前的 JS 语法检查）与 DrawCall/面数统计
```

## 6. 常用一键验收命令

```bash
# 导出脚本自检（Blender 环境）
blender --background --factory-startup --python tools/export_blender_prop.py -- --self-test
# 公共资产全库门禁 & DrawCall 预算
python tools/validate_props.py
node tools/audit_prop_dc_budget.js
# 合入分区后终验
node tools/audit_zone_expansion.js --zone <NN_zone_id>
```
