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
import json
import re
import subprocess
import tempfile
from pathlib import Path
from runtime_manifest import get_prop_bundle_files, get_world_post_zone_files, load_prop_manifest

from split import PRE_SYS_IDS, compute_readonly_sha256, load_all_zone_metas

ROOT = Path(__file__).resolve().parent.parent


def extract_between(text: str, start_tag: str, end_tag: str):
    m = re.search(re.escape(start_tag) + r"\s*\n?(.*?)\n?\s*" + re.escape(end_tag), text, re.S)
    return m.group(1) if m else None


def parse_json_or_js_literal(raw: str, label: str):
    """优先按严格 JSON 解析；若网页 AI 误写了单引号/未引键/尾逗号/注释的 JS 对象，降级用 Node 安全解析。"""
    s = raw.strip()
    # 如果包在 <script type="application/json"> 内，先剥离标签
    m_script = re.search(r"<script[^>]*>(.*?)</script>", s, re.S)
    if m_script:
        s = m_script.group(1).strip()
    # 如果仍是 JS 赋值形式 (window.XXX = {...};)，提取等号右侧
    m_assign = re.search(r"=\s*([\{\[].*[\}\]])\s*;?\s*$", s, re.S)
    if m_assign:
        s = m_assign.group(1).strip()

    try:
        return json.loads(s)
    except json.JSONDecodeError:
        pass

    # 降级：用 Node vm.runInNewContext 安全求值纯字面量（零宿主权限）
    with tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8") as tf:
        tf.write(s)
        tpath = Path(tf.name)
    try:
        node_code = (
            "const fs = require('fs'), vm = require('vm');"
            "const src = fs.readFileSync(process.argv[1], 'utf8');"
            "const val = vm.runInNewContext('(' + src + ')', Object.create(null), { timeout: 500 });"
            "process.stdout.write(JSON.stringify(val));"
        )
        r = subprocess.run(["node", "-e", node_code, str(tpath)], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit(f"[ERROR] 无法解析 {label}（既非合法 JSON 也非合法 JS 对象字面量）：\n{r.stderr}")
        return json.loads(r.stdout)
    finally:
        tpath.unlink(missing_ok=True)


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
        })
    manifest["zones"] = synced
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return manifest


def ingest_content(text: str, source_name: str, verify_readonly: bool, allow_core_diff: bool):
    m_id = re.search(r"// === \[SLOT:TARGET_ZONE_START:([A-Za-z0-9_\-]+)\] ===", text)
    if not m_id:
        raise SystemExit(f"[ERROR] 未在 {source_name} 中找到 SLOT:TARGET_ZONE_START:<zone_id> 标记")
    zone_id = m_id.group(1)

    # 1. 完整 HTML 模式下先校验只读内核/邻区 SHA-256 指纹
    if verify_readonly:
        m_hash = re.search(r"<!-- HIKARI_READONLY_SHA256: ([0-9a-f]{64}) -->", text)
        if m_hash:
            expected = m_hash.group(1)
            actual = compute_readonly_sha256(text, zone_id)
            if actual != expected:
                msg = (
                    f"[SECURITY/REDLINE] 检测到只读内核或参考邻区被篡改！\n"
                    f"  文件: {source_name}\n"
                    f"  期望指纹: {expected}\n"
                    f"  实际指纹: {actual}\n"
                    f"  外部 AI 严禁修改三大 SLOT 之外的任何代码；请将内核改动需求迁移至 SLOT:SPEC_PROPOSALS。\n"
                    f"  （若确属你本人有意修改且确认风险，可附加 --allow-core-diff 强制导入三大 SLOT）"
                )
                if not allow_core_diff:
                    raise SystemExit(msg)
                print("[WARN] " + msg)
            else:
                print(f"[VERIFY] 只读内核与参考邻区 SHA-256 校验通过 ({expected[:12]}...)")
        else:
            print("[WARN] 未检测到 HIKARI_READONLY_SHA256 指纹（旧版导出包），跳过只读防篡改校验。")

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
    manifest = sync_world_manifest()

    def read_rel(rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    post_sys_ids = [z["id"] for z in manifest["zones"] if z["id"] not in PRE_SYS_IDS]

    def read_zone_wrapped(zid: str) -> str:
        code = read_rel(f"zones/{zid}/layout.js")
        return f"\n// === [ZONE_START:{zid}] ===\n{code}\n// === [ZONE_END:{zid}] ===\n"

    # Zone 1 内部原顺序：s1 -> optional specs -> s2 -> batch_static -> s3 -> Zone 2,3,4 -> s4
    z1_full = read_rel("zones/01_core_street/layout.js")
    m_s2 = z1_full.find("// [SOURCE_SLICE L7523..L8044]")
    m_s3 = z1_full.find("// [SOURCE_SLICE L8098..L8413]")
    m_s4 = z1_full.find("// [SOURCE_SLICE L10343..L10653]")
    if m_s2 == -1 or m_s3 == -1 or m_s4 == -1:
        raise SystemExit(
            "[ERROR] zones/01_core_street/layout.js 缺失 // [SOURCE_SLICE L7523..L8044] / L8098..L8413 / L10343..L10653 切片标记，"
            "拒绝静默错序合并！"
        )
    z1_p1, z1_p2, z1_p3, z1_p4 = z1_full[:m_s2], z1_full[m_s2:m_s3], z1_full[m_s3:m_s4], z1_full[m_s4:]

    parts = [
        read_rel("core/shell_head.html"),
        "<script>\n",
        read_rel("core/three_bundle.js"),
        "\n</script>\n<script>\n",
        f"window.HIKARI_WORLD_MANIFEST = {json.dumps(manifest, ensure_ascii=False)};\n",
        read_rel("core/engine_core.js"),
        "\n// === [CORE:shared_props] ===\n",
        read_rel("core/shared_props.js"),
    ]
    pm_path = ROOT / "core" / "props" / "manifest.json"
    if pm_path.exists():
        _pm = load_prop_manifest()
        for rf in get_prop_bundle_files(_pm):
            parts.append(f"\n// === [RUNTIME_BUNDLE:{rf}] ===\n")
            parts.append(read_rel(rf))
    parts.extend([
        "\n// === [ZONE_START:01_core_street#part1] ===\n",
        z1_p1,
        "\n// === [OPTIONAL_SPEC:water_spec] ===\n",
        read_rel("core/optional/water_spec.js"),
        "\n// === [OPTIONAL_SPEC:wildlife_kit] ===\n",
        read_rel("core/optional/wildlife_kit.js"),
        "\n// === [ZONE_START:01_core_street#part2] ===\n",
        z1_p2,
        "\n// === [CORE:batch_static] ===\n",
        read_rel("core/batch_static.js"),
        "\n// === [ZONE_START:01_core_street#part3] ===\n",
        z1_p3,
        read_zone_wrapped("02_east_shops"),
        read_zone_wrapped("03_viaduct_rail"),
        read_zone_wrapped("04_south_park_subway"),
        "\n// === [ZONE_START:01_core_street#part4] ===\n",
        z1_p4,
        "\n// === [CORE:systems_core] ===\n",
        read_rel("core/systems_core.js"),
    ])
    for zid in post_sys_ids:
        parts.append(read_zone_wrapped(zid))

    parts.extend([
        "\n// === [CORE:render_loop] ===\n",
        *[read_rel(rf) for rf in get_world_post_zone_files()],
        "\n// === [CORE:wildlife_engine] ===\n",
        read_rel("core/wildlife_engine.js"),
        "\n</script>\n</body>\n</html>\n",
    ])

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("".join(parts), encoding="utf-8")
    total_lines = len(out_path.read_text(encoding="utf-8").splitlines())
    print(f"[MERGE] 已生成完整主世界 -> {out_path} ({total_lines} lines, {len(manifest['zones'])} zones)")



def build_world_host_sandbox(out_path: Path):
    """生成零地形主世界宿主壳：加载 100% 相同主世界运行时 + 全部 12 资产包（无 8 分区静态地形阻塞），用于 201 变体全量双宿主差分门禁。"""
    def read_rel(rel: str) -> str:
        return (ROOT / rel).read_text(encoding="utf-8")

    _pm = load_prop_manifest()
    parts = [
        read_rel("core/shell_head.html"),
        "<script>\n",
        read_rel("core/three_bundle.js"),
        "\n</script>\n<script>\n",
        "window.HIKARI_WORLD_HOST_SANDBOX = true;\n",
        read_rel("core/engine_core.js"),
        "\n// === [CORE:shared_props] ===\n",
        read_rel("core/shared_props.js"),
    ]
    for rf in get_prop_bundle_files(_pm, selected_ids=None, include_studio=False):
        parts.append(f"\n// === [RUNTIME_BUNDLE:{rf}] ===\n")
        parts.append(read_rel(rf))
    parts.extend([
        "\n// === [CORE:batch_static] ===\n",
        read_rel("core/batch_static.js"),
        "\n// === [CORE:split_runtime_shim] ===\n",
        read_rel("core/split_runtime_shim.js"),
        "\n// === [SANDBOX_GROUND_STUB] ===\n",
        "if (typeof scene !== 'undefined' && typeof THREE !== 'undefined') {\n"
        "  const _g = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0x7b8078 }));\n"
        "  _g.rotation.x = -Math.PI / 2; _g.name = 'WORLD_SANDBOX_GROUND'; scene.add(_g);\n"
        "}\n",
        "\n// === [CORE:systems_core] ===\n",
        read_rel("core/systems_core.js"),
        "\n// === [CORE:world_post_zone] ===\n",
        *[read_rel(rf) for rf in get_world_post_zone_files()],
        "\nif (window.HKRenderLoop && typeof window.HKRenderLoop.start === 'function') window.HKRenderLoop.start();\n",
        "\n</script>\n</body>\n</html>\n",
    ])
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
