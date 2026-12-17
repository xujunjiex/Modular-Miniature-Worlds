# 光坂町公共资产库规范索引（v3.1 · SSOT 重定向）

> 本文件为光坂町 **12 包 / 60 族 / 184 变体** 公共资产库的唯一入口索引。所有建模、物理交互、光照、工程防踩坑门禁均以 `AGENTS.md` 与 `docs/specs/` 下 **6 份正交单一真相源（SSOT）规范文档** 为权威依据：

1. [`AGENTS.md`](AGENTS.md) — 工程防踩坑规则 → 自动化门禁映射表（所有 AI/人类贡献者改动前必读）
2. [`docs/specs/00_GLOBAL_SPEC.md`](docs/specs/00_GLOBAL_SPEC.md) — 全局三渲二画风、尺度基准、4 级做旧（T0–T3）、12 包目录架构与工作目录资产更新门禁
3. [`docs/specs/01_SPECIAL_WATER_SPEC.md`](docs/specs/01_SPECIAL_WATER_SPEC.md) — 统一物理水体着色器（`HKProps.Water`）与滨水设施规范
4. [`docs/specs/02_SPECIAL_FOLIAGE_SPEC.md`](docs/specs/02_SPECIAL_FOLIAGE_SPEC.md) — 废土植被、藤蔓侵蚀、风场摆动与玩家拨草规范
5. [`docs/specs/03_SPECIAL_STREET_INDUSTRIAL_SPEC.md`](docs/specs/03_SPECIAL_STREET_INDUSTRIAL_SPEC.md) — 市政街具、工业外挂与轮式载具规范（v3.3）
6. [`docs/specs/04_SPECIAL_INTERACTION_SPEC.md`](docs/specs/04_SPECIAL_INTERACTION_SPEC.md) — Mode A/B 双模式工坊交互、同源共享物理内核 `core/hk_physics_kernel.js` 与主世界桥接规范（v6.3）
7. [`docs/specs/05_SPECIAL_LIGHTING_SPEC.md`](docs/specs/05_SPECIAL_LIGHTING_SPEC.md) — 主世界与公共资产库全局统一受控物理灯光与 6 盏局部灯滞回预算规范（v1.7）

## 资产库清单与防踩坑工具链（v3.1）

- **清单单一真相源**：`core/props/manifest.json`（`schemaVersion: "3.1"`，12 个独立 `core/props/<pack_id>.js` + `core/props/runtime/`）
- **共享无头沙箱（SSOT）**：`tools/hk_node_sandbox.js`（所有隔离测试、工坊回流门禁、独立 HTML 校验均复用此沙箱）
- **运行时加载清单（SSOT）**：`tools/runtime_manifest.py`（禁止在 `merge.py` / `split.py` / `dev_server.py` 手写脚本顺序）
- **导出独立资产工坊（全量或单包）**：
  ```bash
  python3 tools/props_studio.py --export --packs all
  python3 tools/props_studio.py --export --packs water_facilities --out dist/prop_studio_water_facilities.html
  ```
- **独立工坊 / 工作目录资产更新门禁（改动后、回流前必跑）**：
  ```bash
  python3 tools/validate_props.py --html prop_studio_all_v3.1.html
  python3 tools/validate_props.py --packs water_facilities
  ```
- **将修改后的独立工坊安全回流至主仓库（SHA-256 + 三道门禁 + 保留 `defaultEnabled`）**：
  ```bash
  python3 tools/props_studio.py --ingest dist/prop_studio_water_facilities.html
  ```
- **全仓库总检门禁（主世界 + 12 包隔离 + 物理内核 + 仓库不变量 + 8 区拆分回归）**：
  ```bash
  python3 tools/validate.py
  ```
