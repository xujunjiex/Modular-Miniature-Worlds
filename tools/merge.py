#!/usr/bin/env python3
"""
merge.py — 光坂町模块化世界合并与双模式交回引擎 (v2.1)
功能：
  1. --build : 从 zones/*/zone.meta.json 同步 world.manifest.json，并将 core/ + core/optional/ + zones/01..N/
               组装为 100% 完整单文件主世界 HTML。
  2. --ingest <delivered.html> : 解析网页端交回的完整单 HTML：
       - 先校验 HIKARI_READONLY_SHA256，若外部 AI 私改了内核或参考邻区立即拦截告警（可 --allow-core-diff 强制放行）
       - 自动提取 SLOT:TARGET_ZONE / SLOT:ZONE_ASSETS_MANIFEST / SLOT:SPEC_PROPOSALS
       - 落盘前执行 node --check 语法校验，防止坏代码覆盖原区块
  3. --ingest-slots <patch.js|md|html> : 【轻量双模式】解析网页端仅贴回的 1~3 个 SLOT 片段
       （无需外部 AI 复读 2MB 只读内核，杜绝输出截断，同样执行 node --check 与 JSON 容错解析）
"""
import argparse
import datetime
import io
import json
import re
import subprocess
import tempfile
import uuid
from contextlib import redirect_stdout
from pathlib import Path
from runtime_manifest import (
    get_core_pre_zone_files,
    get_prop_bundle_files,
    get_optional_spec_files,
    get_wildlife_bundle_files,
    get_world_core_modules,
    get_world_post_zone_files,
    load_prop_manifest,
    load_wildlife_manifest,
)

from split import (
    compute_readonly_sha256,
    export_split_html,
    load_all_zone_metas,
    load_prop_packs_manifest,
)

ROOT = Path(__file__).resolve().parent.parent


def extract_between(text: str, start_tag: str, end_tag: str):
    m = re.search(re.escape(start_tag) + r"\s*\n?(.*?)\n?\s*" + re.escape(end_tag), text, re.S)
    return m.group(1) if m else None


def _strip_js_comment_wrappers(s: str) -> str:
    s = s.strip()
    # Strip one or more leading/trailing line or block comments around the payload.
    while s.startswith("//"):
        nl = s.find("\n")
        s = "" if nl < 0 else s[nl + 1:].lstrip()
    s = re.sub(r"^/\*.*?\*/", "", s, flags=re.S).strip()
    s = re.sub(r"/\*.*?\*/$", "", s, flags=re.S).strip()
    return s


def _strip_trailing_commas(s: str) -> str:
    """Remove trailing commas before } or ] outside JSON string literals (no JS evaluation)."""
    out = []
    in_str = False
    esc = False
    i = 0
    n = len(s)
    while i < n:
        ch = s[i]
        if in_str:
            out.append(ch)
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
            i += 1
            continue
        if ch == '"':
            in_str = True
            out.append(ch)
            i += 1
            continue
        if ch == ",":
            j = i + 1
            while j < n and s[j] in " \t\r\n":
                j += 1
            if j < n and s[j] in "}]":
                i += 1
                continue
        out.append(ch)
        i += 1
    return "".join(out)


def parse_json_or_js_literal(raw: str, label: str):
    """严格 JSON 解析：仅剥离 <script> / window.XXX = ...; 外壳与安全尾逗号，严禁任何 JS 表达式/函数求值。"""
    s = raw.strip()
    # 如果包在 <script type="application/json"> 内，先剥离标签
    m_script = re.search(r"<script[^>]*>(.*?)</script>", s, re.S)
    if m_script:
        s = m_script.group(1).strip()
    s = _strip_js_comment_wrappers(s)
    # 如果仍是 JS 赋值形式 (window.XXX = {...}; / var XXX = {...};)，提取等号右侧
    m_assign = re.match(
        r"^(?:window|globalThis|self)\.[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*(.*?);?\s*$",
        s,
        re.S,
    )
    if not m_assign:
        m_assign = re.match(
            r"^(?:const|let|var)\s+[A-Za-z_$][A-Za-z0-9_$]*\s*=\s*(.*?);?\s*$",
            s,
            re.S,
        )
    if m_assign:
        s = m_assign.group(1).strip()
    if s.endswith(";"):
        s = s[:-1].strip()

    try:
        return json.loads(s)
    except json.JSONDecodeError:
        pass
    try:
        return json.loads(_strip_trailing_commas(s))
    except json.JSONDecodeError as e:
        raise SystemExit(
            f"[ERROR] 无法解析 {label}：仅接受严格 JSON（可剥离 <script> / window.XXX = ...; 外壳与尾逗号），"
            f"已拒绝任何 JS 表达式/函数求值：{e}"
        )


def compute_expected_readonly_sha256(zone_id: str, ref_ids=None) -> str:
    """从当前仓库真源即时生成只读模板并计算期望 SHA-256，绝不盲信外部 HTML 注释中的期望值。"""
    refs = [str(r) for r in (ref_ids or []) if r]
    # Write a transient template file directly in the repo root (no new temp directory)
    # so sandboxed hosts with restricted temp/subdir ACLs still work; removed in finally.
    out_path = ROOT / f".hk_readonly_{uuid.uuid4().hex}.html"
    try:
        with redirect_stdout(io.StringIO()):
            export_split_html(zone_id, refs, out_path)
        template_html = out_path.read_text(encoding="utf-8")
    finally:
        try:
            out_path.unlink(missing_ok=True)
        except Exception:
            pass
    return compute_readonly_sha256(template_html, zone_id)


def extract_ref_zone_ids(html_text: str) -> list:
    m = re.search(r'"refZoneIds"\s*:\s*\[([^\]]*)\]', html_text)
    if not m:
        return []
    return re.findall(r'"([^"]+)"', m.group(1))


def check_js_syntax(code: str, label: str):
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
        tf.write(code)
        tpath = Path(tf.name)
    try:
        r = subprocess.run(["node", "--check", str(tpath)], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f"[ERROR] {label} JS 语法错误，已拒绝写入：\n{r.stderr}")
    finally:
        tpath.unlink(missing_ok=True)


def sync_world_manifest() -> dict:
    """以 zones/*/zone.meta.json 为单一真相源同步 world.manifest.json。"""
    manifest_path = ROOT / "world.manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    metas = load_all_zone_metas()
    synced = []
    for m in metas:
        # Template-only demo zones (e.g. 99_template_demo) are loadable via split/dev_server
        # but must never enter the merged 8-zone main world manifest/build.
        if m.get("templateOnly"):
            continue
        synced.append({
            "id": m["id"],
            "num": m["num"],
            "name": m["name"],
            "path": f"zones/{m['id']}",
            "bounds": m["bounds"],
            "uses": m.get("uses", []),
            "propPacks": m.get("propPacks", []),
            "defaultCamera": m.get("defaultCamera"),
            "seams": m.get("seams", {}),
            "color": m.get("color", "#a8c69f"),
            "status": m.get("status", "committed"),
            "spawnPoint": m.get("spawnPoint"),
            "wildlifeSpawns": m.get("wildlifeSpawns", []),
            "wildlifeConfig": m.get("wildlifeConfig"),
        })
    manifest["zones"] = synced
    # Keep coreModules/propLibrary counts 100% synced with runtime_manifest + prop manifest (SSOT).
    manifest["coreModules"] = get_world_core_modules(load_prop_manifest())
    pm = load_prop_manifest()
    packs = pm.get("packs", [])
    fams = sum(len(p.get("items") or []) for p in packs)
    variants = sum(
        sum(len(it.get("variants") or []) or 1 for it in (p.get("items") or []))
        for p in packs
    )
    pl = manifest.setdefault("propLibrary", {})
    pl["packs"] = len(packs)
    pl["families"] = fams
    pl["variants"] = variants
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def ingest_content(text: str, source_name: str, verify_readonly: bool, allow_core_diff: bool):
    m_id = re.search(r"// === \[SLOT:TARGET_ZONE_START:([A-Za-z0-9_\-]+)\] ===", text)
    if not m_id:
        raise SystemExit(f"[ERROR] 未在 {source_name} 中找到 SLOT:TARGET_ZONE_START:<zone_id> 标记")
    zone_id = m_id.group(1)

    # 1. 完整 HTML 模式下校验只读内核/邻区 SHA-256 指纹（同时对照仓库实时真源，不盲信 HTML 注释）
    if verify_readonly:
        m_hash = re.search(r"<!-- HIKARI_READONLY_SHA256: ([0-9a-f]{64}) -->", text)
        expected_comment = m_hash.group(1) if m_hash else None
        actual = compute_readonly_sha256(text, zone_id)
        ref_ids = extract_ref_zone_ids(text)
        repo_expected = compute_expected_readonly_sha256(zone_id, ref_ids)
        mismatch = None
        if expected_comment and actual != expected_comment:
            mismatch = (
                f"  文件注释期望指纹: {expected_comment}\n"
                f"  实际指纹: {actual}\n"
            )
        elif actual != repo_expected:
            mismatch = (
                f"  仓库真源实时期望指纹: {repo_expected}\n"
                f"  实际指纹: {actual}\n"
                f"  （文件注释指纹: {expected_comment or '缺失'}）\n"
            )
        if mismatch:
            msg = (
                f"[SECURITY/REDLINE] 检测到只读内核或参考邻区被篡改（或导出包已过期）！\n"
                f"  文件: {source_name}\n{mismatch}"
                f"  外部 AI 严禁修改三大 SLOT 之外的任何代码；请将内核改动需求迁移至 SLOT:SPEC_PROPOSALS。\n"
                f"  （若确属你本人有意修改且确认风险，可附加 --allow-core-diff 强制导入三大 SLOT）"
            )
            if not allow_core_diff:
                raise SystemExit(msg)
            print("[WARN] " + msg)
        else:
            print(f"[VERIFY] 只读内核与参考邻区 SHA-256 校验通过 (repo={repo_expected[:12]}... actual={actual[:12]}...)")
        if not expected_comment:
            print("[WARN] 未检测到 HIKARI_READONLY_SHA256 指纹注释（旧版导出包），已按仓库实时真源指纹核验。")

    # 2. 提取目标区块代码并先行语法校验
    start_tag = f"// === [SLOT:TARGET_ZONE_START:{zone_id}] ==="
    end_tag = f"// === [SLOT:TARGET_ZONE_END:{zone_id}] ==="
    zone_code = extract_between(text, start_tag, end_tag)
    if zone_code is None:
        raise SystemExit(f"[ERROR] 未找到配对的 {end_tag}")
    zone_code_clean = zone_code.strip() + "\n"
    check_js_syntax(zone_code_clean, f"SLOT:TARGET_ZONE:{zone_id}")

    # 如果是 01_core_street，校验 3 个源切片标记不可丢失
    if zone_id == "01_core_street":
        for marker in ["// [SOURCE_SLICE L7523..L8044]", "// [SOURCE_SLICE L8098..L8413]", "// [SOURCE_SLICE L10343..L10653]"]:
            if marker not in zone_code_clean:
                raise SystemExit(f"[ERROR] 01_core_street 缺失关键切片标记 {marker}，合回将导致加载顺序错乱，已拒绝写入！")

    zdir = ROOT / "zones" / zone_id
    (zdir / "assets").mkdir(parents=True, exist_ok=True)
    (zdir / "layout.js").write_text(zone_code_clean, encoding="utf-8")
    print(f"[INGEST] 已写回区块代码 -> zones/{zone_id}/layout.js ({len(zone_code_clean.splitlines())} lines)")

    # 3. 提取本区独立资产清单（兼容新版 HTML JSON 块与旧版 JS 赋值块）
    am_raw = extract_between(
        text,
        f"<!-- === [SLOT:ZONE_ASSETS_MANIFEST_START:{zone_id}] === -->",
        f"<!-- === [SLOT:ZONE_ASSETS_MANIFEST_END:{zone_id}] === -->",
    )
    if am_raw is None:
        am_raw = extract_between(
            text,
            f"// === [SLOT:ZONE_ASSETS_MANIFEST_START:{zone_id}] ===",
            f"// === [SLOT:ZONE_ASSETS_MANIFEST_END:{zone_id}] ===",
        )
    if am_raw and am_raw.strip():
        parsed = parse_json_or_js_literal(am_raw, f"SLOT:ZONE_ASSETS_MANIFEST:{zone_id}")
        if not isinstance(parsed, dict):
            raise SystemExit(f"[ERROR] SLOT:ZONE_ASSETS_MANIFEST:{zone_id} 必须为 JSON 对象")
        parsed.setdefault("schemaVersion", "2.1")
        parsed["zoneId"] = zone_id
        parsed["ownership"] = "zone-private"
        parsed.setdefault("stats", {})["linesOfCode"] = len(zone_code_clean.splitlines())
        (zdir / "assets.manifest.json").write_text(json.dumps(parsed, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"[INGEST] 已更新独立资产清单 -> zones/{zone_id}/assets.manifest.json")

    # 4. 提取规范提案（落盘 proposals/，由本地 Agent 审阅决定是否合入 core/）
    prop_raw = extract_between(
        text,
        "<!-- === [SLOT:SPEC_PROPOSALS_START] === -->",
        "<!-- === [SLOT:SPEC_PROPOSALS_END] === -->",
    )
    if prop_raw is None:
        prop_raw = extract_between(
            text,
            "// === [SLOT:SPEC_PROPOSALS_START] ===",
            "// === [SLOT:SPEC_PROPOSALS_END] ===",
        )
    if prop_raw and prop_raw.strip():
        proposals = parse_json_or_js_literal(prop_raw, "SLOT:SPEC_PROPOSALS")
        if not isinstance(proposals, list):
            raise SystemExit("[ERROR] SLOT:SPEC_PROPOSALS 必须为 JSON 数组")
        if proposals:
            pdir = ROOT / "proposals"
            pdir.mkdir(parents=True, exist_ok=True)
            ts = datetime.datetime.now().strftime("%Y%m%d_%H%M%S")
            pfile = pdir / f"proposal_{ts}_{zone_id}.json"
            pfile.write_text(json.dumps({
                "zoneId": zone_id,
                "sourceFile": source_name,
                "status": "pending_local_agent_review",
                "proposals": proposals,
            }, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
            print(f"[PROPOSAL] 收到 {len(proposals)} 条规范提案 -> {pfile.relative_to(ROOT)}（待本地 Agent 审阅）")

    # 5. 将草稿区状态更新为 committed，并统一同步 world.manifest.json
    meta_path = zdir / "zone.meta.json"
    if meta_path.exists():
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        if meta.get("status") == "draft":
            meta["status"] = "committed"
            meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    sync_world_manifest()
    print(f"[INGEST] 已同步 world.manifest.json（以 zones/*/zone.meta.json 为单一真相源）")


def build_merged_world(out_path: Path):
    """Build the full Main World single-file HTML on the clean 5-layer static overview kernel."""
    manifest = sync_world_manifest()

    def read_rel(rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    def read_zone_wrapped(zid: str) -> str:
        code = read_rel(f"zones/{zid}/layout.js")
        return f"\n// === [ZONE_START:{zid}] ===\n{code}\n// === [ZONE_END:{zid}] ===\n"

    _pm = load_prop_manifest()
    parts = [
        read_rel("core/engine/shell_head.html"),
        "<script>\n",
        read_rel("core/engine/three_bundle.js"),
        "\n</script>\n<script>\n",
        f"window.HIKARI_WORLD_MANIFEST = {json.dumps(manifest, ensure_ascii=False)};\n",
    ]
    # engine -> overview -> zones/zone_assembly
    for rf in get_core_pre_zone_files():
        parts.append(f"\n// === [CORE:{rf}] ===\n")
        parts.append(read_rel(rf))
    # props: shared_props -> runtimePre -> all packs -> runtimePost
    for rf in get_prop_bundle_files(_pm):
        parts.append(f"\n// === [RUNTIME_BUNDLE:{rf}] ===\n")
        parts.append(read_rel(rf))
    # optional specs (water_spec + wildlife_kit) before zone layouts
    for rf in get_optional_spec_files(["water_spec", "wildlife_kit"]):
        parts.append(f"\n// === [OPTIONAL_SPEC:{rf}] ===\n")
        parts.append(read_rel(rf))
    # all enabled zones (sorted by manifest num; every zone layout is a self-contained strict IIFE)
    for z in sorted(manifest["zones"], key=lambda zz: int(zz.get("num", 99))):
        parts.append(read_zone_wrapped(z["id"]))
    # modular wildlife asset library (base + all 7 species packs + world_adapter), then unified render loop LAST
    _wm = load_wildlife_manifest()
    for rf in get_wildlife_bundle_files(_wm, include_world_adapter=True):
        parts.append(f"\n// === [WILDLIFE:{rf}] ===\n")
        parts.append(read_rel(rf))
    for rf in get_world_post_zone_files():
        parts.append(f"\n// === [CORE:{rf}] ===\n")
        parts.append(read_rel(rf))
    parts.append("\nif (window.HKRenderLoop && typeof window.HKRenderLoop.start === 'function') window.HKRenderLoop.start();\n")
    parts.append("\n</script>\n</body>\n</html>\n")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("".join(parts), encoding="utf-8")
    total_lines = len(out_path.read_text(encoding="utf-8").splitlines())
    print(f"[MERGE] 已生成完整主世界 -> {out_path} ({total_lines} lines, {len(manifest['zones'])} zones)")


def build_world_host_sandbox(out_path: Path):
    """零地形主世界宿主壳：加载 100% 相同纯静态概览内核 + 全部 12 资产包（无 8 分区地形）。"""
    def read_rel(rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    _pm = load_prop_manifest()
    parts = [
        read_rel("core/engine/shell_head.html"),
        "<script>\n",
        read_rel("core/engine/three_bundle.js"),
        "\n</script>\n<script>\n",
        "window.HIKARI_WORLD_HOST_SANDBOX = true;\n",
    ]
    for rf in get_core_pre_zone_files():
        parts.append(f"\n// === [CORE:{rf}] ===\n")
        parts.append(read_rel(rf))
    for rf in get_prop_bundle_files(_pm, selected_ids=None, include_studio=False):
        parts.append(f"\n// === [RUNTIME_BUNDLE:{rf}] ===\n")
        parts.append(read_rel(rf))
    parts.append(
        "\n// === [SANDBOX_GROUND_STUB] ===\n"
        "if (typeof scene !== 'undefined') {\n"
        "  const _g = new T.Mesh(new T.PlaneGeometry(200, 200), new T.MeshBasicMaterial({ color: 0x7b8078 }));\n"
        "  _g.rotation.x = -Math.PI / 2; _g.position.y = -0.02; _g.name = 'WORLD_SANDBOX_GROUND'; scene.add(_g);\n"
        "}\n"
    )
    parts.append("\n// === [CORE:render_loop] ===\n")
    for rf in get_world_post_zone_files():
        parts.append(read_rel(rf))
    parts.append("\nif (window.HKRenderLoop && typeof window.HKRenderLoop.start === 'function') window.HKRenderLoop.start();\n")
    parts.append("\n</script>\n</body>\n</html>\n")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("".join(parts), encoding="utf-8")
    total_lines = len(out_path.read_text(encoding="utf-8").splitlines())
    print(f"[MERGE] 已生成零地形主世界宿主壳 -> {out_path} ({total_lines} lines, 12/12 packs)")


def main():
    ap = argparse.ArgumentParser(description="光坂町模块化世界合并工具 (v2.1)")
    ap.add_argument("--ingest", type=Path, help="交回的完整单区 HTML 路径（带只读区 SHA-256 校验）")
    ap.add_argument("--ingest-slots", type=Path, help="交回的精简 SLOT 片段文件路径（.js/.md/.html/.txt，仅含 1~3 个插槽）")
    ap.add_argument("--allow-core-diff", action="store_true", help="仅在确认风险时忽略只读区 SHA-256 报警")
    ap.add_argument("--build", action="store_true", help="构建完整主世界单 HTML")
    ap.add_argument("--out", type=Path, default=ROOT / "dist/hikarizaka_world_merged.html", help="输出 HTML 路径")
    ap.add_argument("--world-host-sandbox", action="store_true", help="生成零地形主世界宿主壳 dist/world_host_sandbox.html")
    args = ap.parse_args()

    if args.ingest:
        ingest_content(args.ingest.read_text(encoding="utf-8"), args.ingest.name, verify_readonly=True, allow_core_diff=args.allow_core_diff)
    if args.ingest_slots:
        ingest_content(args.ingest_slots.read_text(encoding="utf-8"), args.ingest_slots.name, verify_readonly=False, allow_core_diff=True)
    if args.world_host_sandbox:
        build_world_host_sandbox(ROOT / "dist/world_host_sandbox.html")
    if args.build or (not args.ingest and not args.ingest_slots and not args.world_host_sandbox):
        build_merged_world(args.out)


if __name__ == "__main__":
    main()
