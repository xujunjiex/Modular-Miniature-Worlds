# 03 · 分区级灯光与公共资产绑定契约

> **已由机器门禁拦截（不再重复叙述）**：禁裸 `new T.PointLight / SpotLight / RectAreaLight`、禁手写 `T.Sprite` / 加法光晕球、禁 `ConeGeometry + AdditiveBlending` 假光锥、强制 `placeProp / lifecycle.registerProp` 接管、`propPacks` 覆盖与 Gate L1–L5 分裂照明 → 统一由 `tools/audit_zone_expansion.js` 自动阻断。
>
> 新增可复用发光资产本身（灯罩内外分离、阴影参数等）请查 `docs/specs/05_SPECIAL_LIGHTING_SPEC.md`。

## 标准接入写法（外部 Skill / 分区 `layout.js` 直接复用）

### 1. `HKProps` 生命周期接管（`zoneAdopt`）

所有 `HKProps.build*` 必须经 `placeProp` + `lifecycle.registerProp` 接入，否则碰撞体、交互与夜间 `electronicFX.onUpdate` 不会运行：

```js
function zoneAdopt(parent, built) {
  const root = built && built.root ? built.root : built;
  if (!root) return built;
  const propSource = (root.userData && root.userData.propSource) || `zoneNN/${root.name || 'prop'}`;
  const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
  if (za && typeof za.placeProp === 'function') {
    za.placeProp(parent, root, {
      x: root.position.x, y: root.position.y, z: root.position.z,
      yaw: root.rotation.y, propSource, groundMode: 'preserve', skipClearance: true,
    });
  }
  const lc = window.HKRuntime && window.HKRuntime.lifecycle;
  if (lc && typeof lc.registerProp === 'function') {
    lc.registerProp(root, { propSource, zoneId: '<NN_zone_id>', skipGround: true });
  }
  return built;
}
```

### 2. 警示灯与光晕

- 复用 `HKProps.buildBridgeBeacon`（`railTruss` / `pierWarning`），次要警示灯传 `noLocalLight: true` 防止触发 6 槽灯光池抽签分裂（Gate L2）。
- 如需按微缩比例收紧光晕：使用 **纯白 `64×64` 径向渐变贴图** + `material.color` 单次着色（严禁橙色×橙色叠成血红球），尺寸收紧进灯罩内（`scale <= 3.5 × r_bulb`）。

### 3. 局部暖光 / 生物光与体积光

- 统一调用 `window.HKLightingFX.registerEmitter(dynamicGroup, profileId, opts)`；`profileId` 取自 SSOT `core/engine/lighting_profiles.js`（`fixture_warm` / `fixture_spot` / `fixture_point` / `ambient_warm` / `bio_firefly` / `bio_mushroom` / `cave_ambient_bio` / `spark_arc`）。
- 体积丁达尔统一走 `HKLightingFX.addVolumetricZone` / `addCanopyShafts`。

### 4. 昼夜状态唯一真源

- 必须读取 **`window.HKWeatherUniforms.uNightMix.value`**（兜底 `window.globalNightK.value`）；**禁止**依赖可能未定义的 `WorldState.nightK`。
