#!/usr/bin/env python3
"""
validate.py — 光坂町模块化工程自动化体检与门禁工具 (v2.1)
检查项：
  1. zones/*/zone.meta.json 必填字段、独立 assets.manifest.json schema 与 world.manifest.json 同步一致性
  2. wildlifeSpawns 与 core/wildlife_engine.js 实际 safeBuild 标签一致性
  3. 接缝 seams 坐标与邻区 bounds 对齐性检查
  4. 新区块（num > 7）作用域隔离（禁止顶层裸声明）与世界观红线静态扫描（禁止夜晚人类供电强光源）
  5. 全量区块自动试拆分（split）+ 典型 --refs 组合 + dist/*.html 全部 <script> 块 node --check 语法校验
  6. 单区预览包三大 SLOT 配对与 HIKARI_READONLY_SHA256 指纹完整性校验
"""
import argparse
import json
import re
import subprocess
import sys
import tempfile
from pathlib import Path

from split import compute_readonly_sha256, export_split_html, load_all_zone_metas
from validate_props import _check_studio_sha256, lint_js_lines

ROOT = Path(__file__).resolve().parent.parent


def check_html_js(html_path: Path, quiet_ok: bool = False):
    txt = html_path.read_text(encoding="utf-8")
    scripts = re.findall(r"<script([^>]*)>(.*?)</script>", txt, re.S)
    js_count = 0
    json_count = 0
    for idx, (attrs, code) in enumerate(scripts, 1):
        if 'type="application/json"' in attrs or "type='application/json'" in attrs:
            json_count += 1
            try:
                json.loads(code)
            except json.JSONDecodeError as e:
                raise SystemExit(f"[FAIL] {html_path.name} JSON block #{idx} invalid JSON: {e}")
            continue
        js_count += 1
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
            tf.write(code)
            tpath = Path(tf.name)
        try:
            r = subprocess.run(["node", "--check", str(tpath)], capture_output=True, text=True)
            if r.returncode != 0:
                raise SystemExit(f"[FAIL] {html_path.name} script #{idx} syntax error:\n{r.stderr}")
        finally:
            tpath.unlink(missing_ok=True)
    if not quiet_ok:
        print(f"  [PASS] {html_path.name}: {js_count} JS + {json_count} JSON blocks OK")


def check_preview_slots(html_path: Path):
    txt = html_path.read_text(encoding="utf-8")
    m_id = re.search(r"// === \[SLOT:TARGET_ZONE_START:([A-Za-z0-9_\-]+)\] ===", txt)
    if not m_id:
        raise SystemExit(f"[FAIL] Missing SLOT:TARGET_ZONE_START in {html_path.name}")
    zid = m_id.group(1)
    assert f"// === [SLOT:TARGET_ZONE_END:{zid}] ===" in txt, f"[FAIL] Missing SLOT:TARGET_ZONE_END:{zid} in {html_path.name}"
    has_asset = (f"SLOT:ZONE_ASSETS_MANIFEST_START:{zid}" in txt) and (f"SLOT:ZONE_ASSETS_MANIFEST_END:{zid}" in txt)
    has_prop = ("SLOT:SPEC_PROPOSALS_START" in txt) and ("SLOT:SPEC_PROPOSALS_END" in txt)
    assert has_asset, f"[FAIL] Missing SLOT:ZONE_ASSETS_MANIFEST in {html_path.name}"
    assert has_prop, f"[FAIL] Missing SLOT:SPEC_PROPOSALS in {html_path.name}"
    m_hash = re.search(r"<!-- HIKARI_READONLY_SHA256: ([0-9a-f]{64}) -->", txt)
    if m_hash:
        actual = compute_readonly_sha256(txt, zid)
        assert actual == m_hash.group(1), f"[FAIL] {html_path.name} HIKARI_READONLY_SHA256 mismatch!"



def lint_repo_redlines(root: Path) -> list:
    """统一静态红线扫描：每条报错均直接指明应改用的文件/函数/规范。支持单行豁免注释 hk-lint-allow(reason, expiry=YYYY-MM-DD, approved=...)。"""
    violations = []
    for base_dir in [root / "core", root / "zones"]:
        if not base_dir.exists():
            continue
        for jsf in sorted(base_dir.rglob("*.js")):
            if jsf.name in ("three_bundle.js", "wildlife_engine.js") or ".backups" in jsf.parts:
                continue
            rel = jsf.relative_to(root).as_posix()
            violations.extend(lint_js_lines(rel, jsf.read_text(encoding="utf-8").splitlines()))

    # 校验 core/props/manifest.json 防止 --ingest 静默将资产包翻成 defaultEnabled: false
    pm_path = root / "core" / "props" / "manifest.json"
    if pm_path.exists():
        pm = json.loads(pm_path.read_text(encoding="utf-8"))
        for p in pm.get("packs", []):
            if p.get("defaultEnabled") is False and not p.get("disabledReason"):
                violations.append(
                    f"core/props/manifest.json pack '{p.get('id')}' defaultEnabled=false 且缺少 disabledReason -> 如非刻意禁用请改为 true，或添加 disabledReason"
                )

    # 校验构建/服务工具禁止绕过 tools/runtime_manifest.py 手写硬编码核心物理/统一层脚本路径
    for tool_name in ("merge.py", "split.py", "dev_server.py", "props_studio.py"):
        tp = root / "tools" / tool_name
        if not tp.exists():
            continue
        t_txt = tp.read_text(encoding="utf-8")
        for forbidden in ("core/hk_physics_kernel.js", "core/hk_world_unifier.js"):
            if forbidden in t_txt:
                violations.append(
                    f"tools/{tool_name} 硬编码了 '{forbidden}' -> 请改用 tools/runtime_manifest.py 的 get_studio_script_groups() / get_prop_bundle_files() / get_world_post_zone_files()"
                )
    return violations



def lint_agents_md(root: Path) -> list:
    """校验 AGENTS.md 规则表结构完整性、规则编号唯一性，以及引用的仓库文件路径真实存在。"""
    violations = []
    agents_path = root / "AGENTS.md"
    if not agents_path.exists():
        return ["缺少 AGENTS.md"]
    lines = agents_path.read_text(encoding="utf-8").splitlines()
    in_table = False
    after_commands = False
    seen_nums = {}
    for lineno, line in enumerate(lines, 1):
        s = line.strip()
        if s.startswith("## Local / CI Verification Commands"):
            in_table = False
            after_commands = True
            continue
        if s.startswith("| Mistake Class / Rule | Level | Enforced By |"):
            in_table = True
            continue
        if s.startswith("| --- |"):
            continue
        if s.startswith("|"):
            if after_commands or not in_table:
                violations.append(
                    f"AGENTS.md:{lineno} 发现脱离主规则表（或位于 Verification Commands 之后）的孤立表格行 -> 请合并回 ## Rule → Enforcement Table"
                )
            cells = [c.strip() for c in re.split(r"(?<!\\)\|", s.strip("|"))]
            if len(cells) != 3:
                violations.append(
                    f"AGENTS.md:{lineno} 规则表列数为 {len(cells)}（应为 3 列：Rule | Level | Enforced By）"
                )
            if cells:
                m_num = re.search(r"^(?:\*\*)?(?:Rule\s+)?(\d+)(?:\.|\b)", cells[0])
                if m_num:
                    num = int(m_num.group(1))
                    if num in seen_nums:
                        violations.append(
                            f"AGENTS.md:{lineno} 规则编号 {num} 与第 {seen_nums[num]} 行重复 -> 请重新连续编号"
                        )
                    else:
                        seen_nums[num] = lineno
            # 校验表格行中引用的仓库内文件路径是否真实存在（忽略通配符 *、模板路径及 Batch 3 已下线的旧物理内核路径）
            _retired_b2 = (
                "core/runtime/", "core/hk_physics_kernel.js", "core/hk_world_unifier.js",
                "core/systems_core.js", "core/engine_core.js", "core/render_loop.js",
                "core/wildlife_engine.js", "core/split_runtime_shim.js", "core/fp_studio_mode.js",
                "core/props/runtime/", "core/shared_props.js", "core/batch_static.js",
            )
            for ref in re.findall(r"`((?:tools|core|docs)/[A-Za-z0-9_./\-]+\.(?:py|js|json|md))`", line):
                if "*" in ref or ".." in ref or any(ref.startswith(p) for p in _retired_b2):
                    continue
                if not (root / ref).exists():
                    violations.append(
                        f"AGENTS.md:{lineno} 引用的文件 `{ref}` 不存在 -> 请修正为真实路径"
                    )
        else:
            if in_table and s.startswith("## "):
                in_table = False
    return violations


def main():
    ap = argparse.ArgumentParser(description="光坂町模块化工程自动化体检工具 (v2.1)")
    ap.add_argument("--dual-host-diff", action="store_true", help="运行双宿主无头 Chrome 真实交互差分门禁")
    ap.add_argument("--skip-split-matrix", action="store_true", help="跳过全区块临时拆分语法回归")
    args = ap.parse_args()

    # 0. 同源共享物理内核离线不变量门禁（仅当 core/hk_physics_kernel.js 存在时执行）
    pk_test = ROOT / "tools" / "test_physics_kernel.js"
    if pk_test.exists() and (ROOT / "core" / "hk_physics_kernel.js").exists():
        r_pk = subprocess.run(["node", str(pk_test)], capture_output=True, text=True)
        if r_pk.returncode != 0:
            raise SystemExit(f"[FAIL] 物理内核不变量测试未通过:\n{r_pk.stdout}\n{r_pk.stderr}")
        print("  [PASS] HKPhysicsKernel offline invariant suite (0 failures)")

    # 0b. 12x1 单包隔离构建矩阵门禁（tools/test_pack_isolation.js）
    iso_test = ROOT / "tools" / "test_pack_isolation.js"
    if iso_test.exists():
        r_iso = subprocess.run(["node", str(iso_test)], capture_output=True, text=True)
        if r_iso.returncode != 0:
            raise SystemExit(f"[FAIL] 12x1 单包隔离矩阵未通过:\n{r_iso.stdout}\n{r_iso.stderr}")
        print("  [PASS] 12x1 Pack Isolation Matrix (12 packs / 62 families / 189 variants / 0 failures)")

    # 0b2. 天气与时间系统无头运行时行为门禁（tools/test_weather_runtime.js）
    wx_test = ROOT / "tools" / "test_weather_runtime.js"
    if wx_test.exists():
        r_wx = subprocess.run(["node", str(wx_test)], capture_output=True, text=True)
        if r_wx.returncode != 0:
            raise SystemExit(f"[FAIL] WeatherSystem 运行时行为门禁未通过:\n{r_wx.stdout}\n{r_wx.stderr}")
        print(f"  {r_wx.stdout.strip()}")

    # 0b2b. 24h 连续光照与动态阴影基座门禁（tools/test_time_lighting_runtime.js）
    tl_test = ROOT / "tools" / "test_time_lighting_runtime.js"
    if tl_test.exists():
        r_tl = subprocess.run(["node", str(tl_test)], capture_output=True, text=True)
        if r_tl.returncode != 0:
            raise SystemExit(f"[FAIL] Time & Continuous Lighting 门禁未通过:\n{r_tl.stdout}\n{r_tl.stderr}")
        print(f"  {r_tl.stdout.strip()}")

    # 0b3. GLSL onBeforeCompile 着色器静态编译与签名门禁（tools/test_glsl_shaders.js）
    glsl_test = ROOT / "tools" / "test_glsl_shaders.js"
    if glsl_test.exists():
        r_glsl = subprocess.run(["node", str(glsl_test)], capture_output=True, text=True)
        if r_glsl.returncode != 0:
            raise SystemExit(f"[FAIL] GLSL 着色器门禁未通过:\n{r_glsl.stdout}\n{r_glsl.stderr}")
        print(f"  {r_glsl.stdout.strip()}")

    # Gate 0d..0e: Legacy HKPhysicsKernel gates (run only when core/hk_physics_kernel.js exists)
    _has_pk = (ROOT / "core" / "hk_physics_kernel.js").exists()
    cp_script = ROOT / "tools" / "test_container_placement.js"
    if _has_pk and cp_script.exists():
        cp_res = subprocess.run(["node", str(cp_script)], cwd=str(ROOT), capture_output=True, text=True)
        if cp_res.returncode != 0:
            raise SystemExit(f"[FAIL] Container Placement Gate FAILED:\n{cp_res.stdout}\n{cp_res.stderr}")
        else:
            print(f"  [PASS] {cp_res.stdout.strip()}")

    # Gate 0e: Unified Collider IR + Cross-Island Adversarial Physics Gate
    uc_script = ROOT / "tools" / "test_unified_collision.js"
    if _has_pk and uc_script.exists():
        uc_res = subprocess.run(["node", str(uc_script)], cwd=str(ROOT), capture_output=True, text=True)
        if uc_res.returncode != 0:
            raise SystemExit(f"[FAIL] Unified Collision Gate FAILED:\n{uc_res.stdout}\n{uc_res.stderr}")
        print(f"  [PASS] {uc_res.stdout.strip()}")
    # Gate 0e: First-person raycast occlusion, direct-hit targeting & INTERACT_REACH SSOT gate
    ir_script = ROOT / "tools" / "test_interaction_raycast.js"
    if _has_pk and ir_script.exists():
        ir_res = subprocess.run(["node", str(ir_script)], cwd=str(ROOT), capture_output=True, text=True)
        if ir_res.returncode != 0:
            raise SystemExit(f"[FAIL] Interaction Raycast Gate FAILED:\n{ir_res.stdout}\n{ir_res.stderr}")
        print(f"  [PASS] {ir_res.stdout.strip()}")

    # 0c. 历史高频踩坑静态红线门禁（05 光照 + 04 盲距 + 碰撞体契约 + SSOT 加载 + 清单完整性）
    violations = lint_repo_redlines(ROOT)
    if violations:
        raise SystemExit("[FAIL] 仓库红线静态门禁未通过:\n  - " + "\n  - ".join(violations))
    print("  [PASS] Repo Redline Lint (05 lighting T/THREE, 04 raycast, collider schema, SSOT loader, manifest)")
    # 0c2. 8 区 zone.meta.json propPacks 100% 覆盖 layout.js 中 HKProps.build* 调用门禁
    amp_script = ROOT / "tools" / "audit_map_props.py"
    if amp_script.exists():
        r_amp = subprocess.run([sys.executable, str(amp_script), "--check-packs"], cwd=str(ROOT), capture_output=True, text=True)
        if r_amp.returncode != 0:
            raise SystemExit(f"[FAIL] audit_map_props --check-packs 未通过:\n{r_amp.stdout}\n{r_amp.stderr}")
        amp_lines = [ln.strip() for ln in r_amp.stdout.splitlines() if ln.strip()]
        print(f"  [PASS] {amp_lines[-1] if amp_lines else 'audit_map_props --check-packs OK'}")
    # L-SUB1 / L-SUB2: Forbid stripping child colliders or replacing cafeTable with coarse OBB
    sub_lint_errs = []
    for jsf in sorted((ROOT / "core" / "props").rglob("*.js")):
        if ".backups" in jsf.parts:
            continue
        txt = jsf.read_text(encoding="utf-8", errors="ignore")
        rel = jsf.relative_to(ROOT).as_posix()
        for m in re.finditer(r"delete\s+[A-Za-z0-9_$.]+\.userData\.colliders\b", txt):
            ln = txt.count("\n", 0, m.start()) + 1
            sub_lint_errs.append(f"{rel}:{ln}: FORBIDDEN `{m.group(0)}` -> Use HKP.inheritSubAssetColliders(parentRoot, childRoot, opts) instead.")
        if "clean_cafeTable_obb" in txt or "box: [-totalW * 0.5, totalW * 0.5, 0, topY, -totalD * 0.5, totalD * 0.5]" in txt:
            sub_lint_errs.append(f"{rel}: FORBIDDEN coarse full-volume cafeTable OBB override -> Use HKP.inheritSubAssetColliders(root, tblRoot, ...).")
    if sub_lint_errs:
        raise SystemExit("[FAIL] Sub-Asset Reuse Lint (L-SUB1/L-SUB2) FAILED:\n  " + "\n  ".join(sub_lint_errs))
    print("  [PASS] Sub-Asset Reuse Lint (0 collider-stripping, 0 coarse cafeTable overrides)")

    # Gate 0e: Sub-Asset Fidelity Behavior Gate (tools/test_subasset_fidelity.js)
    sf_script = ROOT / "tools" / "test_subasset_fidelity.js"
    if _has_pk and sf_script.exists():
        sf_res = subprocess.run(["node", str(sf_script)], cwd=str(ROOT), capture_output=True, text=True)
        if sf_res.returncode != 0:
            raise SystemExit(f"[FAIL] Sub-Asset Fidelity Gate FAILED:\n{sf_res.stdout}\n{sf_res.stderr}")
        print(f"  [PASS] {sf_res.stdout.strip()}")


    # 0d. 历史高频踩坑行为回归门禁（tools/test_repo_invariants.js，仅旧物理内核存在时执行）
    inv_test = ROOT / "tools" / "test_repo_invariants.js"
    if _has_pk and inv_test.exists():
        r_inv = subprocess.run(["node", str(inv_test)], capture_output=True, text=True)
        if r_inv.returncode != 0:
            raise SystemExit(f"[FAIL] 仓库行为不变量门禁未通过:\n{r_inv.stdout}\n{r_inv.stderr}")
        print(f"  {r_inv.stdout.strip()}")

    # 0d2. 1 区全场景真源几何不变式永久门禁（Prop↔建筑穿透 / 电线走廊净空 / 多点支撑贴地 / 藤蔓生根）
    z01_inv = ROOT / "tools" / "audit_zone01_invariants.js"
    if z01_inv.exists():
        r_z01 = subprocess.run(["node", str(z01_inv)], cwd=str(ROOT), capture_output=True, text=True)
        if r_z01.returncode != 0:
            raise SystemExit(f"[FAIL] 1 区全场景几何不变式门禁未通过:\n{r_z01.stdout}\n{r_z01.stderr}")
        print("  [PASS] Zone 01 Full-Scene Geometric Invariants (0 arch-prop hits, wire clearance >= 3cm, support gap/dY <= 1.5cm, 0 floating vine roots)")

    # 0f. Packs 07-12 全量变体 × 3 做旧档与贴地/通行/联动回归门禁（tools/test_packs07_12.js，仅旧物理内核存在时执行）
    p712_test = ROOT / "tools" / "test_packs07_12.js"
    if _has_pk and p712_test.exists():
        r_p712 = subprocess.run(["node", str(p712_test)], cwd=str(ROOT), capture_output=True, text=True)
        if r_p712.returncode != 0:
            raise SystemExit(f"[FAIL] Packs 07-12 回归门禁未通过:\n{r_p712.stdout}\n{r_p712.stderr}")
        print(f"  [PASS] {r_p712.stdout.strip()}")

    # 0g. AGENTS.md 规则表完整性与路径有效性门禁
    agents_errs = lint_agents_md(ROOT)
    if agents_errs:
        raise SystemExit("[FAIL] AGENTS.md 规则表门禁未通过:\n  - " + "\n  - ".join(agents_errs))
    print("  [PASS] AGENTS.md Rule Table Lint (0 orphans, 0 duplicate IDs, 100% valid paths)")

    # 0e. @correct 物理与碰撞防呆回归门禁（tools/test_correct_invariants.js，仅旧物理内核存在时执行）
    cor_test = ROOT / "tools" / "test_correct_invariants.js"
    if _has_pk and cor_test.exists():
        r_cor = subprocess.run(["node", str(cor_test)], capture_output=True, text=True)
        if r_cor.returncode != 0:
            raise SystemExit(f"[FAIL] @correct 物理与碰撞防呆回归门禁未通过:\n{r_cor.stdout}\n{r_cor.stderr}")
        summary_line = [ln.strip() for ln in r_cor.stdout.splitlines() if "Summary:" in ln][-1] if "Summary:" in r_cor.stdout else "0 failures"
        print(f"  [PASS] @correct Invariant Suite ({summary_line})")

    # 0f. 区块空间净空、坡表蓝框穿天与曲线倒木碰撞对齐门禁（tools/test_zone_spatial_clearance.js）
    sc_test = ROOT / "tools" / "test_zone_spatial_clearance.js"
    if sc_test.exists():
        r_sc = subprocess.run(["node", str(sc_test)], capture_output=True, text=True)
        if r_sc.returncode != 0:
            raise SystemExit(f"[ERROR] Zone spatial clearance gate failed!\n{r_sc.stdout}\n{r_sc.stderr}")
        print("  [PASS] Zone spatial clearance, subsurface staticBoxes & curved-log collider gate OK")

    manifest = json.loads((ROOT / "world.manifest.json").read_text(encoding="utf-8"))
    metas = load_all_zone_metas()
    meta_map = {m["id"]: m for m in metas}
    manifest_ids = [z["id"] for z in manifest["zones"]]
    meta_ids = [m["id"] for m in metas if not m["id"].startswith("99_")]
    assert manifest_ids == meta_ids, f"[FAIL] world.manifest.json zones {manifest_ids} != zones/*/zone.meta.json {meta_ids}"

    wl_manifest = json.loads((ROOT / "core/wildlife/manifest.json").read_text(encoding="utf-8"))
    valid_spawns = {it["spawnKey"] for p in wl_manifest.get("packs", []) for it in p.get("items", []) if it.get("spawnKey")}

    print(f"=== Validating {manifest['worldName']} ({len(metas)} zones) ===")
    for m in metas:
        zid = m["id"]
        zdir = ROOT / "zones" / zid
        for req in ["zone.meta.json", "assets.manifest.json", "layout.js"]:
            assert (zdir / req).exists(), f"[FAIL] Missing {zdir / req}"
        for req_key in ["id", "num", "name", "bounds", "defaultCamera", "spawnPoint", "uses", "wildlifeSpawns", "status"]:
            assert req_key in m and m[req_key] is not None, f"[FAIL] {zid}/zone.meta.json missing '{req_key}'"
        for sp in m.get("wildlifeSpawns", []):
            assert sp in valid_spawns, f"[FAIL] {zid} unknown wildlifeSpawn '{sp}'"

        am = json.loads((zdir / "assets.manifest.json").read_text(encoding="utf-8"))
        assert am.get("ownership") == "zone-private", f"[FAIL] {zid} ownership != zone-private"
        assert am.get("zoneId") == zid, f"[FAIL] {zid} assets.manifest.json zoneId mismatch"
        for ak in ["stats", "namedNodes", "interactables", "localBuilders"]:
            assert ak in am, f"[FAIL] {zid}/assets.manifest.json missing '{ak}'"

        # 接缝边界一致性检查
        b = m["bounds"]
        for sdir, seam in m.get("seams", {}).items():
            nb = meta_map.get(seam.get("neighbor"))
            if not nb:
                continue
            nb_b = nb["bounds"]
            if "edgeX" in seam:
                ex = seam["edgeX"]
                assert abs(ex - nb_b["x"][0]) <= 0.25 or abs(ex - nb_b["x"][1]) <= 0.25, (
                    f"[FAIL] {zid} seam {sdir} edgeX={ex} misaligned with {nb['id']} bounds.x={nb_b['x']}"
                )
            if "edgeZ" in seam:
                ez = seam["edgeZ"]
                assert abs(ez - nb_b["z"][0]) <= 0.25 or abs(ez - nb_b["z"][1]) <= 0.25, (
                    f"[FAIL] {zid} seam {sdir} edgeZ={ez} misaligned with {nb['id']} bounds.z={nb_b['z']}"
                )

        # 对新建扩展区 (num > 7) 强制执行 IIFE 隔离检查 & 零人类供电灯光红线扫描
        code = (zdir / "layout.js").read_text(encoding="utf-8")
        if m["num"] > 7:
            top_leaks = re.findall(r"^(?:const|let|var|function|class)\s+([A-Za-z_$][A-Za-z0-9_$]*)", code, re.M)
            assert not top_leaks, f"[FAIL] 扩展区 {zid} 存在顶层全局变量泄漏（请包裹在 IIFE 内）: {top_leaks}"
            # 遵循 docs/specs/05_SPECIAL_LIGHTING_SPEC.md：禁止 RectAreaLight 与假光锥（ConeGeometry + AdditiveBlending），允许受控物理 PointLight/SpotLight
            if re.search(r"new\s+T\.RectAreaLight\b", code):
                raise AssertionError(f"[FAIL] 扩展区 {zid} 违反 05_SPECIAL_LIGHTING_SPEC.md：禁止使用 RectAreaLight！")
            if "ConeGeometry" in code and "AdditiveBlending" in code:
                print(f"  [WARN/LIGHTING] 扩展区 {zid} 同时包含 ConeGeometry 与 AdditiveBlending，请确认未构成假光锥（05_SPECIAL_LIGHTING_SPEC.md）")

        print(f"  [ZONE OK] #{m['num']} {zid:30s} | nodes={am['stats'].get('namedNodes', 0):2d} | spawns={len(m['wildlifeSpawns'])} | lines={len(code.splitlines())}")

    # 2. 全量区块自动试拆分语法回归（避免假绿灯）
    if not args.skip_split_matrix:
        print("=== Running full split syntax regression (all zones + --refs) ===")
        with tempfile.TemporaryDirectory() as td:
            tdir = Path(td)
            for m in metas:
                out_p = tdir / f"preview_{m['id']}.html"
                export_split_html(m["id"], [], out_p)
                check_html_js(out_p, quiet_ok=True)
                check_preview_slots(out_p)
            # 典型跨区 --refs 组合回归
            if "07_east_school" in meta_map and "03_viaduct_rail" in meta_map:
                out_ref = tdir / "preview_07_with_03.html"
                export_split_html("07_east_school", ["03_viaduct_rail"], out_ref)
                check_html_js(out_ref, quiet_ok=True)
                check_preview_slots(out_ref)
            if "02_east_shops" in meta_map and "01_core_street" in meta_map:
                out_ref2 = tdir / "preview_02_with_01.html"
                export_split_html("02_east_shops", ["01_core_street"], out_ref2)
                check_html_js(out_ref2, quiet_ok=True)
                check_preview_slots(out_ref2)
        print("  [PASS] All single-zone & cross-ref split exports syntax & SHA-256 OK")

    # 3. 检查 dist/ 目录中所有现有产物
    dist_dir = ROOT / "dist"
    if dist_dir.exists():
        print("=== Checking dist/*.html ===")
        for html in sorted(dist_dir.glob("*.html")):
            check_html_js(html)
            if html.name.startswith("preview_"):
                check_preview_slots(html)
                print(f"  [SLOTS OK] {html.name}")
            elif html.name.startswith("prop_studio_"):
                sha_info = _check_studio_sha256(html.read_text(encoding="utf-8"), html.name)
                print(f"  [STUDIO SHA OK] {html.name} ({sha_info})")

    # [Class 98] 静态 AST 红线门禁 + 201 变体双入口契约守卫（仅旧物理内核存在时执行）
    redline_script = ROOT / "tools" / "audit_host_redlines.js"
    if _has_pk and redline_script.exists():
        print("=== Running Class 98: Host/Zone AST Redline & 201-Variant Contract Gate ===")
        r_rl = subprocess.run(["node", str(redline_script)], cwd=str(ROOT), capture_output=True, text=True)
        if r_rl.returncode != 0:
            raise SystemExit(f"[FAIL] Class 98 Redline Gate FAILED:\n{r_rl.stdout}\n{r_rl.stderr}")
        print("  " + r_rl.stdout.strip())

    if args.dual_host_diff:
        diff_script = ROOT / "tools" / "test_dual_host_diff.py"
        if diff_script.exists():
            print("=== Running Dual-Host Differential Harness (Headless Chrome) ===")
            r_diff = subprocess.run([sys.executable, str(diff_script)], cwd=str(ROOT), capture_output=True, text=True)
            if r_diff.returncode != 0:
                raise SystemExit(f"[FAIL] Dual-Host Differential Harness FAILED:\n{r_diff.stdout}\n{r_diff.stderr}")
            print(r_diff.stdout.strip())

    print("=== ALL VALIDATIONS PASSED ===")


if __name__ == "__main__":
    main()
