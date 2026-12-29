# 01 · 新分区 6 阶段扩展管线与采图规范

> 仅定义阶段顺序、输入输出契约、外部 3D 工具插拔点与人工硬锁节点。底层规则见 [02](02_TERRAIN_AND_SEAM.md) 与 [03](03_LIGHTING_AND_PROPS_BINDING.md)。

## 阶段总表

| 阶段 | 输入 | 输出产物（`zones/<NN>/design/`） | 外部模型/Skill 插拔点 | 放行条件 |
| :--- | :--- | :--- | :--- | :--- |
| **Stage 0 · 接缝契约** | 邻区 `zone.meta.json` + 渲染后 `layout.js` | `seam_profile.json` | 采样脚本（`0.5m` 或邻区精确顶点列） | Gate 0：确认 `bounds` / 主题 / 边界收口 |
| **Stage 1 · 采图与参考图** | Stage 0 + 稳定邻区 | `surroundings_*.png`, `camera_rigs.json`, `crop_meta.json`, `concept_*.jpg` | 生图模型（先裸地再精装再夜景） | **Gate 1（硬锁）**：用户确认构图 100% 一致 |
| **Stage 2 · 资产盘点** | Gate 1 + `core/props/manifest.json` | `asset_plan.md`（复用/变体/新增公共/专属地标） | — | Gate 2：确认造轮子范围 |
| **Stage 3 · 米制蓝图** | Gate 2 + `seam_profile.json` | `blueprint.json` + 渲染 `plan.svg`, `heightmap.svg` | 确定性脚本 | **Gate 3（硬锁）**：0 越界、0 OBB 重叠、接缝 `≤0.02m` |
| **Stage 4 · 灰模/3D 导入** | Gate 3 + Gate 1 裸地母图 | `zone.meta.json`, `assets.manifest.json`, `layout.js` | DepthAnythingV2 (16-bit) / MoGe-2 / VGGT-Omega / Blender 5.x / glTF → J2 量化包 | Gate 4：`audit_zone_expansion.js` 全绿 + 实机确认 |
| **Stage 5 · 精修与验收** | Gate 4 + `asset_plan.md` | 公共资产入库 + 批次替换 + 日/夜实机截图 | Blender 精修地标 / 公共资产先入 `core/props/` | Gate 5：全套门禁 + 真 GPU 日夜验图 |

## Stage 1 采图与送图硬规范

1. **零透明断面**：邻区所有共享/外露断面必须为实心水密地质剖面，发现破洞先补封再截。
2. **空槽底板**：仅加载稳定邻区，待扩展槽位铺标准浅灰底板（`baseY=-4.75, h=0.35`）+ 网格框。
3. **强制关阴影与标定导出**：锁死晴天正午、零雨雪雾、隐藏 HUD，**关闭实时投射阴影**（`tools/capture_zone_context.js` 默认行为，避免黑影污染生图与深度重建）。该脚本会自动清除 `#hkBootVeil` 遮罩、导出完整 `OrthographicCamera` 标定矩阵 + `worldAnchors` + `plinthBox`，并将无头 Chrome 临时配置写入仓库内 `tmp/chrome-profiles/`（避免污染系统 C 盘 `%TEMP%`）。
4. **目标占比 `≥ 60%`**：禁止把“老区占大头”的广角图直接送给生图模型；用 `tools/crop_calibrated_context.py` 裁剪并落盘 `camera_rigs.json`、`crop_meta.json`（`maxReprojErrPx <= 0.05px`），严禁绕开标定矩阵对点云做全局 `min/max` 硬拉伸。
5. **标准三视角**：View 1（英雄 3/4 主视角，无遮挡）、View 2（正顶视锁平面轴线）、View 3（对侧/上游回望补盲区）。
6. **双母图制与串行锁构图生图（涉水区必选）**：
   - **人工确认用英雄图**：`concept_ref_view1_hero.jpg`（含水体、建筑、植被与氛围），供人类验收构图与美术方向；
   - **3D 地形重建专用纯干裸地母图**：涉水区必须先用 `--hide-water`（仅隐藏水体/水幕/涵洞叶节点网格）排干底图，生成去植被、去建筑、去水体的 `concept_dry_bare_view1.jpg` 与纯 90° 正顶视 `concept_dry_bare_view2_topdown.jpg`（顶视图边框笔直、跨缝桥梁严禁越过接缝线，防止水体/建筑被深度模型误重建为实体）；
   - View 1 裸地母图 → 串行锁定 View 2/3 裸地图 → 衍生带植被日景 `concept_ref_day.png` → **以日景作唯一参考**重打光生成 `concept_ref_night.png`；
   - 任一衍生图出现机位/山势/建筑漂移立即重做。
7. **概念图像素级回贴对齐（防 AI 生图微缩放漂移）**：AI 生图完成后，必须使用 `tools/align_concept_to_crop.py`（Blender 5.x Python）以未改动邻区底带为锚点，通过 3 阶段粗到精 NCC（亮度 + Sobel 边缘）求解各向异性 `(sx, sy, tx, ty)`，将 `concept_dry_bare_view1/2.jpg` 与 `concept_ref_view1_hero.jpg` 像素级锁定到 `crop_meta.json` 坐标系，才允许进入深度重建或 Blender 背景参考建模。

## Stage 5 批次节奏

严格按 **① 生态地形 → ② 公共资产（先入 `core/props/` 并同步 `manifest.json`） → ③ 专属地标 → ④ 昼夜光影/水体** 顺序替换验收。
