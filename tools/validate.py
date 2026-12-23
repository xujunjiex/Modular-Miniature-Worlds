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

from split import (
    compute_readonly_sha256,
    export_split_html,
    load_all_zone_metas,
    load_prop_packs_manifest,
)
from runtime_manifest import get_world_core_modules, load_prop_manifest
from validate_props import _check_studio_sha256, lint_js_lines

ROOT = Path(__file__).resolve().parent.parent

# Required active gates (missing file or non-zero exit is ALWAYS a FAIL).
REQUIRED_NODE_GATES = [
    ("tools/test_quality_tiers_and_perf_budget.js", "Batch 1 Quality Tiers & Performance Budget"),
    ("tools/test_foundation_batch2.js", "Batch 2 Foundation, Security, SSOT & Dist"),
    ("tools/audit_lighting_consistency.js", "Lighting Consistency Audit"),
    ("tools/audit_studio_scene_parity.js", "Studio/Scene Parity Audit"),
    ("tools/audit_wildlife_interaction.js", "Wildlife Interaction Audit"),
    ("tools/audit_zone_boundaries.js", "Zone Boundaries Audit"),
    ("tools/audit_z06_lighting_and_lamps.js", "Zone 06 Lighting & Lamps Audit"),
    ("tools/audit_z06_manhole_guardrail.js", "Zone 06 Manhole & Guardrail Audit"),
    ("tools/audit_zone02_basement.js", "Zone 02 Basement Audit"),
    ("tools/test_zone07_wildlife_collision.js", "Zone 07 Wildlife Collision Test"),
    ("tools/test_global_lookdev_batch4.js", "Batch 4 Global Lighting & Lookdev"),
]

DIST_CORE_MARKERS = ("HKLightingProfiles", "HKQuality", "HKResourcePool")


def run_node_gate(script_rel: str, label: str = ""):
    script = ROOT / script_rel
    if not script.exists():
        raise SystemExit(f"[FAIL] 必需门禁脚本缺失: {script_rel}")
    r = subprocess.run(["node", str(script)], cwd=str(ROOT), capture_output=True, text=True)
    if r.returncode != 0:
        raise SystemExit(f"[FAIL] {label or script_rel} 未通过:\n{r.stdout}\n{r.stderr}")
    out = (r.stdout or "").strip()
    last = out.splitlines()[-1] if out else "OK"
    print(f"  [PASS] {label or script_rel}: {last}")
    return r


def check_dist_freshness():
    """Fail when any canonical dist bundle is missing or stale (lacks current core source markers)."""
    dist = ROOT / "dist"
    if not dist.exists():
        raise SystemExit("[FAIL] dist/ 目录不存在，请先重建 dist/*.html")
    targets = [
        dist / "hikarizaka_world_merged.html",
        dist / "prop_studio_all.html",
        dist / "wildlife_studio_all.html",
    ]
    targets += sorted(dist.glob("preview_*.html"))
    if (dist / "world_host_sandbox.html").exists():
        targets.append(dist / "world_host_sandbox.html")
    for path in targets:
        if not path.exists():
            raise SystemExit(f"[FAIL] dist 产物缺失: {path.name}；请重跑 merge/split/props_studio 重建")
        txt = path.read_text(encoding="utf-8")
        missing = [m for m in DIST_CORE_MARKERS if m not in txt]
        if missing:
            raise SystemExit(
                f"[FAIL] dist 产物过期: {path.name} 缺少当前核心源码标识 {missing}；"
                "请重跑 merge.py / split.py / props_studio.py 重建"
            )
    print(f"  [PASS] dist freshness: {len(targets)} bundles embed latest core markers ({', '.join(DIST_CORE_MARKERS)})")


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
    ap = argparse.ArgumentParser(description="光坂町模块化工程自动化体检工具 (v2.2)")
    ap.add_argument("--dual-host-diff", action="store_true", help="运行双宿主无头 Chrome 真实交互差分门禁")
    ap.add_argument("--skip-split-matrix", action="store_true", help="跳过全区块临时拆分语法回归")
    ap.add_argument("--skip-dist-check", action="store_true", help="跳过 dist 新鲜度与 test_foundation_batch2 的 dist 门禁（快速本地迭代用）")
    args = ap.parse_args()

    # Retired legacy physics-kernel gates: core/hk_physics_kernel.js and core/hk_world_unifier.js were removed
    # in the static-overview kernel migration. The old scripts remain on disk for historical reference only and
    # are deliberately NOT executed (no silent skip): all active gates below must exist and pass.
    #   test_physics_kernel.js, test_container_placement.js, test_unified_collision.js, test_interaction_raycast.js,
    #   test_subasset_fidelity.js, test_repo_invariants.js, test_packs07_12.js, test_correct_invariants.js,
    #   audit_host_redlines.js

    # 0. Active auxiliary runtime gates
    for rel, label in [
        ("tools/test_pack_isolation.js", "12x1 Pack Isolation Matrix"),
        ("tools/test_weather_runtime.js", "WeatherSystem 6-mode Runtime Gate"),
        ("tools/test_time_lighting_runtime.js", "24h Time & Continuous Lighting Gate"),
        ("tools/test_glsl_shaders.js", "GLSL onBeforeCompile Shader Gate"),
    ]:
        run_node_gate(rel, label)

    # 0c. 高频踩坑静态红线门禁
    violations = lint_repo_redlines(ROOT)
    if violations:
        raise SystemExit("[FAIL] 仓库红线静态门禁未通过:\n  - " + "\n  - ".join(violations))
    print("  [PASS] Repo Redline Lint (lighting, raycast, collider schema, SSOT loader, manifest)")

    # 0c2. zone.meta.json propPacks 100% 覆盖 layout.js 中 HKProps.build* 调用门禁
    amp_script = ROOT / "tools" / "audit_map_props.py"
    if not amp_script.exists():
        raise SystemExit("[FAIL] 缺少门禁脚本 tools/audit_map_props.py")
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

    # 0d. 高频踩坑行为与空间净空门禁
    run_node_gate("tools/audit_zone01_invariants.js", "Zone 01 Full-Scene Geometric Invariants")
    run_node_gate("tools/test_zone_spatial_clearance.js", "Zone Spatial Clearance & Collider Gate")

    # 0g. AGENTS.md 规则表完整性与路径有效性门禁
    agents_errs = lint_agents_md(ROOT)
    if agents_errs:
        raise SystemExit("[FAIL] AGENTS.md 规则表门禁未通过:\n  - " + "\n  - ".join(agents_errs))
    print("  [PASS] AGENTS.md Rule Table Lint (0 orphans, 0 duplicate IDs, 100% valid paths)")

    # 1. SSOT sync checks (world.manifest.json <=> runtime_manifest.py + prop manifest counts)
    manifest = json.loads((ROOT / "world.manifest.json").read_text(encoding="utf-8"))
    pm = load_prop_manifest()
    expected_core_modules = get_world_core_modules(pm)
    if manifest.get("coreModules") != expected_core_modules:
        raise SystemExit(
            "[FAIL] world.manifest.json coreModules 与 tools/runtime_manifest.py 不一致；"
            "请运行 python tools/merge.py 同步 (SSOT)"
        )
    packs = pm.get("packs", [])
    actual_packs = len(packs)
    actual_fams = sum(len(p.get("items") or []) for p in packs)
    actual_vars = sum(sum(len(it.get("variants") or []) or 1 for it in (p.get("items") or [])) for p in packs)
    lib_name = str(pm.get("libraryName") or "")
    if not (str(actual_packs) in lib_name and str(actual_fams) in lib_name and str(actual_vars) in lib_name):
        raise SystemExit(
            f"[FAIL] core/props/manifest.json libraryName 与实际数量不符（{actual_packs}/{actual_fams}/{actual_vars}）: {lib_name}"
        )
    print(f"  [PASS] SSOT manifests synced (coreModules={len(expected_core_modules)}, props={actual_packs}/{actual_fams}/{actual_vars})")

    # 2. Required active gates (missing or failure => FAIL)
    for rel, label in REQUIRED_NODE_GATES:
        if rel.endswith("test_foundation_batch2.js") and args.skip_dist_check:
            print(f"  [SKIP] {label} (--skip-dist-check)")
            continue
        run_node_gate(rel, label)

    # 3. dist freshness gate
    if args.skip_dist_check:
        print("  [SKIP] dist/*.html freshness check (--skip-dist-check)")
    else:
        check_dist_freshness()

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
            if re.search(r"new\s+T\.RectAreaLight\b", code):
                raise AssertionError(f"[FAIL] 扩展区 {zid} 违反 05_SPECIAL_LIGHTING_SPEC.md：禁止使用 RectAreaLight！")
            if "ConeGeometry" in code and "AdditiveBlending" in code:
                print(f"  [WARN/LIGHTING] 扩展区 {zid} 同时包含 ConeGeometry 与 AdditiveBlending，请确认未构成假光锥（05_SPECIAL_LIGHTING_SPEC.md）")

        print(f"  [ZONE OK] #{m['num']} {zid:30s} | spawns={len(m['wildlifeSpawns'])} | lines={len(code.splitlines())}")

    # 4. 全量区块自动试拆分语法回归（避免假绿灯）
    if not args.skip_split_matrix:
        print("=== Running full split syntax regression (all zones + dynamic --refs) ===")
        with tempfile.TemporaryDirectory() as td:
            tdir = Path(td)
            for m in metas:
                out_p = tdir / f"preview_{m['id']}.html"
                export_split_html(m["id"], [], out_p)
                check_html_js(out_p, quiet_ok=True)
                check_preview_slots(out_p)
            # Dynamic cross-zone --refs regression: derive from zone.meta.json seams (first 2 zones with a valid neighbor)
            ref_pairs = []
            for m in metas:
                if m.get("templateOnly"):
                    continue
                for seam in (m.get("seams") or {}).values():
                    nb = seam.get("neighbor")
                    if nb and nb in meta_map and nb != m["id"]:
                        ref_pairs.append((m["id"], nb))
                        break
                if len(ref_pairs) >= 2:
                    break
            for idx, (tz, rz) in enumerate(ref_pairs, 1):
                out_ref = tdir / f"preview_{tz}_with_{rz}_{idx}.html"
                export_split_html(tz, [rz], out_ref)
                check_html_js(out_ref, quiet_ok=True)
                check_preview_slots(out_ref)
            print(f"  [PASS] All single-zone & {len(ref_pairs)} dynamic cross-ref split exports syntax & SHA-256 OK")
    else:
        print("  [SKIP] split syntax matrix (--skip-split-matrix)")

    # 5. 检查 dist/ 目录中所有现有产物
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
