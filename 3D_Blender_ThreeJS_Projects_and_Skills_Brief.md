# 3D 场景与资产建模：Blender / Three.js 成熟开源项目与 Skill 调研清单

> **目标项目背景**：`hikarizaka-clean`（原生 Three.js r187、无 React/Vite/R3F、多区域模块化拼接的日式三渲二微缩世界）。  
> **核心需求**：停止手写粗糙解析公式，复用社区成熟的 **Blender 建模 Skill/MCP**、**Three.js 工程与 QA Skill** 以及 **参考图转 3D/深度图开源模型**，实现 1:1 参考图地形与资产建模、接缝对齐和真实渲染验收。

---

## 一、Blender 生态成熟项目与 Skill（建模 / 地形 / 资产精修）

| 项目 / Skill | 仓库地址 | 核心能力与规范亮点 | 适配任务与优先级 |
| :--- | :--- | :--- | :--- |
| **mcp-for-blender**（原 `blender-mcp`） | https://github.com/ahujasid/mcp-for-blender | 40.9k+ Star，在 `awesome-3d-skills` 同题评测中排可编辑 Blender 场景第一（6.1 分钟，\$0.54，5/5 分，交付 `.blend`）。通过 MCP 让 AI 直接操作本地 Blender 进行建模、地形位移、材质、重拓扑和 `.glb` 导出。 | **首选（P0）**：本地 Blender 交互式建模、地形接缝焊接与 `.glb` 导出 |
| **capybala-bpy-skill** | https://github.com/capybala18/capybala-bpy-skill | ~1300 行无头 Blender (`bpy`) 自动化 `SKILL.md` + Python 库（自带 Windows `assets/find_blender.ps1` 路径解析），可与 `mcp-for-blender` 互补。核心工作流：**相机标定 → 轮廓提取 → 放样建模 → 实渲叠回原参考图双轮自检**。官方注明强项在建筑/硬表面/环境道具，弱项在复杂曲面车辆与人体。 | **首选（P0）**：参考图驱动的建筑、岩体、土木结构与单体资产闭环建模 |
| **arjun988/blender-skills** (`procedural-modeling`) | https://github.com/arjun988/blender-skills/blob/main/.claude/skills/procedural-modeling/SKILL.md | 专门面向 Blender 程序化环境资产的 `SKILL.md`，覆盖岩石、地形、道路、建筑、植被的程序化建模规则。 | **次选参考（P1）**：提取岩石/地形/道路程序化建模规范 |

---

## 二、Three.js 生态成熟项目与 Skill（场景集成 / 资产管线 / 真机 QA）

| 项目 / Skill | 仓库地址 | 核心能力与规范亮点 | 适配任务与优先级 |
| :--- | :--- | :--- | :--- |
| **CloudAI-X/threejs-skills** | https://github.com/cloudai-x/threejs-skills | 18 个模块化 Skill，目标版本 **Three.js r188**（与当前 r187 高度贴合）+ `gltf-transform 4.5`，每条 API 均对照源码核验并附 Common Mistakes 避坑表。**建议只抽取 6 个核心模块**：`threejs-geometry`、`threejs-materials`、`threejs-lighting`、`threejs-loaders`、`threejs-asset-pipeline`、`threejs-performance`（剔除 R3F / WebXR / Audio / Rapier）。 | **必选（P0）**：底层 API 规范、Draw-call 优化、`.glb` + Draco/KTX2 压缩与加载 |
| **majidmanzarpour/threejs-game-skills** | https://github.com/majidmanzarpour/threejs-game-skills | 多 Skill 编排体系，在 `awesome-3d-skills` 评测中排丰富网页场景前列（10.5 分钟，\$1.69，5/5 分，交付 `.glb`）。最大价值在于自带**可执行浏览器截图与渲染预算质检脚本**（`threejs-qa-release/scripts/inspect-threejs-canvas.mjs`、`check_evidence.py`）和画质评分锚点（`scorecard-anchors`）。**建议只抽取 QA 验收与画质规范**，剔除 Vite/TS 游戏循环脚手架。 | **必选（P0）**：建立真实浏览器同机位截图验收门禁，彻底杜绝盲交 |
| **hiddentao/3d-web-scene-performance-skill** | https://github.com/hiddentao/3d-web-scene-performance-skill | 极轻量（从真实 Three.js 3D 景观提炼的 9 条性能硬规则：真实 GPU 帧率统计、防帧堆积、分阶段加载、缓存数据而非缓存 GPU 对象等）。 | **按需补充（P1）**：多区域全图合并性能调优 |
| **procedural-landscapes-threejs** | https://github.com/CK42BB/procedural-landscapes-threejs | Three.js WebGPU / WebGL2 地形生成参考实现。 | **代码参考（P2）**：查看地形着色与高度场渲染实现 |
| **Three.js AI Skills 导航站** | https://threejsresources.com/ai/skills | 聚合社区开源 Three.js `SKILL.md` 与工具（含结合无头 Chrome 自动测试的 `paprika3d`、60fps WebGL2 Shader 套件 `Motion3D Skills` 等）。 | **检索入口（P2）**：补充细分 Shader / 测试工具 |

### 已初步评估、暂不优先的 Three.js Skill（供复核）
- **FreekHeijting/Three.js-Claude-Skill-Package**（https://github.com/FreekHeijting/Three.js-Claude-Skill-Package）：24 个 `ALWAYS/NEVER` 强约束 Skill，含 `threejs-agents-scene-builder` 和 `threejs-agents-model-optimizer`，但面向 Open AEC / BIM / IFC 架构且目标版本偏老（r160+），与 `CloudAI-X/threejs-skills` 重叠。
- **viettranx/3dviz-pro-max**（https://github.com/viettranx/3dviz-pro-max）：223 个配方 + 440 条知识记录，体量过重且偏发散式创意探索，不如参考图驱动管线贴合 1:1 复刻需求。

### 行业总榜与评测参考
- **zhuyansen/awesome-3d-skills**（英文主仓：https://github.com/zhuyansen/awesome-3d-skills ｜ 中文版：https://github.com/zhuyansen/awesome-3d-skills/blob/main/README.zh-CN.md）：按 Blender / Three.js / Unity / Godot / Unreal / CAD / 图生 3D 分类收录 MCP 与 Skill，附安全分级和同题横评数据（耗时、成本、5 分制裁判打分、交付格式）。

---

## 三、上游配套：参考图转 3D 网格 / 16-bit 深度图开源项目

> 用于先从参考图还原 1:1 有机地貌（三阶岩崖、悬挑巨岩、塌方碗坑、冲沟）出 `.glb` 或 16-bit 深度图，再送入 Blender 接缝对齐与 Three.js 集成。

| 项目 | 擅长方向 | GitHub 仓库 | 免费在线演示（Hugging Face Space） |
| :--- | :--- | :--- | :--- |
| **TRELLIS.2**（微软） | 单图直出带悬挑、立体岩壁的完整 `.glb` 网格 | https://github.com/microsoft/trellis.2 | https://huggingface.co/spaces/microsoft/TRELLIS.2 |
| **Hunyuan3D-2 / 2.1**（腾讯） | 高细节图生 3D `.glb` 网格与贴图 | https://github.com/Tencent-Hunyuan/Hunyuan3D-2 | https://huggingface.co/spaces/tencent/Hunyuan3D-2.1 |
| **VGGT / VGGT-Omega**（Meta） | **双视角/多视角联合重建**（同时吃正面 3/4 + 俯视图出 3D 点云与 `.glb`） | https://github.com/facebookresearch/vggt | https://huggingface.co/spaces/facebook/vggt-omega |
| **DUSt3R**（Naver Labs） | 无标定双视角/多视角 3D 几何重建 | https://github.com/naver/dust3r | 见仓库本地 / Docker 演示 |
| **Depth Anything V2** | 边缘锐利的 16-bit 深度图 → Blender / Three.js 高度场位移 | https://github.com/DepthAnything/Depth-Anything-V2 | https://huggingface.co/spaces/depth-anything/Depth-Anything-V2 |
| **Marigold**（ETH） | 扩散式高精度 16-bit 深度与法线图，支持直接导出 `.glb` | https://github.com/prs-eth/marigold | https://huggingface.co/spaces/prs-eth/marigold |

---

## 四、交给 DeepSeek（DS）的专项调查清单

建议让 DS 围绕以下 5 个具体问题深入拆解上述仓库源码与 `SKILL.md`：

1. **`capybala-bpy-skill` 深度拆解**：
   - 检查其 `SKILL.md` 中“相机标定 → 轮廓提取 → 放样 → 实渲叠回原参考图自检”的具体脚本实现与依赖，评估是否支持**导入外部 `.glb`（如 TRELLIS.2 / VGGT 导出）后在 Blender 里按固定边界曲线做缩放对齐、接缝锁死和减面烘焙**。
   - 检查其与 `ahujasid/mcp-for-blender` 在 Windows 本地的最佳协作方式（无头 `bpy` 脚本 vs MCP 实时交互）。
2. **`CloudAI-X/threejs-skills` 模块裁剪**：
   - 核对其 `geometry`、`materials`、`lighting`、`loaders`、`asset-pipeline`、`performance` 6 个子 Skill 的具体内容，确认哪些规则可直接复用进 `hikarizaka-clean` 的原生 ES Module / Three.js r187 架构，是否有仅限 WebGPU/TSL 的冲突项需要剔除。
3. **`threejs-game-skills` QA 脚手架剥离**：
   - 重点审计 `threejs-qa-release/scripts/inspect-threejs-canvas.mjs` 与 `check_evidence.py`，确认能否脱离 Vite/TS 游戏模板，直接用来抓取 `hikarizaka-clean` 本地预览页（如 `dev_server.py`）的同机位截图并自动输出对比证据。
4. **“图生 3D / 深度图 → Blender → Three.js” 完整闭环对比**：
   - 对比「去植被裸地参考图 → TRELLIS.2 / VGGT-Omega 出 `.glb` → Blender 对齐接缝与减面 → Three.js `GLTFLoader` + `gltf-transform`」与「Depth Anything V2 / Marigold 出 16-bit 高度图 → Blender Displacement → 烘焙法线/低模」两条路线在**微缩地形悬挑表现、文件体积、移动端帧率与二次修改成本**上的优劣。
5. **融合 Skill 规范草案**：
   - 基于以上调查结果，输出一份极简、无废话、强门禁的 **两套独立 Skill 设计方案**：
     - 方案 A：**场景与地形复刻 Skill**（参考图对齐 + 接缝合约 + 真实浏览器叠图验收）
     - 方案 B：**单体 3D 资产生产 Skill**（Blender 建模/外部 `.glb` 清理 + `gltf-transform` 压缩 + Three.js 接入）
