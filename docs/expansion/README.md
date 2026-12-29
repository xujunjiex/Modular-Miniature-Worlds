# 区域扩展规范总入口（`docs/expansion/`）

> **隔离原则**：本目录**仅**收录新分区扩展与外部 3D 建模/生图管线的接入契约；公共资产库内部建模细则保留在 `docs/specs/00..05`。两者零重复，互相只用指针引用。

## 文件地图

| 文件 | 管辖范围（外部 skill / 3D 管线唯一必读） |
| :--- | :--- |
| [01_PIPELINE_AND_CAPTURE.md](01_PIPELINE_AND_CAPTURE.md) | 6 阶段扩展流（接缝契约 → 无阴影/≥60% 采图生图 → 蓝图 → 灰模 → 精修）、外部工具插拔点 |
| [02_TERRAIN_AND_SEAM.md](02_TERRAIN_AND_SEAM.md) | Blender / VGGT / glTF 地形工艺、`C0 + C1` 接缝数学契约、UV 相位锁与顶点色空间 |
| [03_LIGHTING_AND_PROPS_BINDING.md](03_LIGHTING_AND_PROPS_BINDING.md) | 分区级 `HKProps` 生命周期接入、`HKLightingFX` 灯光绑定与 `uNightMix` 昼夜协议 |
| [04_ASSET_MODELING_AND_BINDING_SPEC.md](04_ASSET_MODELING_AND_BINDING_SPEC.md) | 网页端 Gemini / Blender MCP 单资产建模、导出 JSON 与轻度绑定独立规范（含工单模板） |

## 外部建模 Skill / 3D 管线 I/O 契约

- **目录骨架**（零改 `core/`）：`zones/<NN_zone_id>/{zone.meta.json, assets.manifest.json, layout.js, design/{seam_profile.json, blueprint.json, camera_rigs.json, asset_plan.md}}`（可参考 `zones/99_template_demo/`）。
- **坐标系**：世界统一 Three.js Y-up（米制），标准底座 `baseY = -4.75`、底板中心 `y = -4.575, h = 0.35`。
  - Blender Z-up 转换：`t2b(x,y,z) = (x, -z, y)` / `b2t(bx,by,bz) = (bx, bz, -by)`。
- **运行时入口**：`layout.js` 严格 `'use strict'` IIFE；通过 `HikarizakaZoneAPI`（步行边界/高程/雪遮蔽）、`HKRuntime.zoneAssembly`（静态盒/`placeProp`）、`HKProps.*` 与 `HKLightingFX.*` 接入。

## 唯一验收门禁命令

```bash
node tools/audit_zone_expansion.js --zone <NN_zone_id>
node tools/audit_zone_expansion.js --self-test
```

## 仅在新增/修改公共资产入库时查阅（外部链接，不重复抄写）

- 公共资产内部规范：`docs/specs/00_GLOBAL_SPEC.md` .. `05_SPECIAL_LIGHTING_SPEC.md`
- 现有资产速查表：`docs/PROP_CATALOG.md`、`docs/WILDLIFE_CATALOG.md`
