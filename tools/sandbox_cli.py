#!/usr/bin/env python3
"""
sandbox_cli.py — 光坂町外部沙盒 AI 专用命令行工具 (preview / check / pack-return)
================================================================================
随 handoff_<zone>.zip 自动置于沙盒根目录，供外部 AI（Python + Node 沙盒）执行：
  1. python sandbox_cli.py check
       - 校验 HANDOFF_MANIFEST.json 全部只读核心与参考邻区 SHA-256（私改立刻报错拦截）
       - 扫描越权新增文件（只允许目标区 / 静态资产包 / 动物物种包白名单）
       - 对所有改动 JS 执行 node --check 语法检查 + 架构红线扫描
       - 运行 validate_wildlife.py / audit_map_props.py --check-packs / validate_props.py
  2. python sandbox_cli.py preview [--with-studio] [--no-wildlife]
       - 先通过核心防篡改校验，再导出单文件 out/preview_<zone>.html 供用户下载预览
       - 若改动了资产库或显式传入 --with-studio，同步导出 out/studio_preview.html
  3. python sandbox_cli.py pack-return [--out out/return_patch_<zone>.zip]
       - 先通过完整 check，再与基线比对，仅把实际改动的白名单文件打成极简回传补丁 ZIP
"""
import argparse
import datetime
import hashlib
import json
import re
import shutil
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent
# If run directly from repo's tools/ directory, resolve project root cleanly
if ROOT.name == "tools" and (ROOT.parent / "world.manifest.json").exists():
    ROOT = ROOT.parent

MANIFEST_PATH = ROOT / "HANDOFF_MANIFEST.json"

LOCKED_PROP_FILES = {
    "core/props/shared_props.js",
    "core/props/prop_static_polish.js",
}
LOCKED_WILDLIFE_FILES = {
    "core/wildlife/wildlife_base.js",
    "core/wildlife/world_adapter.js",
}
IGNORED_TOP_DIRS = {"out", "dist", "__pycache__", ".git", ".backups"}
FORBIDDEN_JS_PATTERNS = [
    (r"\bFPController\b", "严禁引入第一人称控制器 FPController"),
    (r"Physics3D\.bodies\.push\s*\(", "严禁向 Physics3D.bodies 注册动态刚体"),
    (r"\bRectAreaLight\b", "严禁使用 RectAreaLight"),
    (r"requestAnimationFrame\s*\(", "严禁在区块/资产包内私建 requestAnimationFrame"),
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_handoff_manifest() -> dict:
    if not MANIFEST_PATH.exists():
        raise SystemExit(
            f"[ERROR] 未找到 {MANIFEST_PATH}。请在解压后的 handoff_<zone>.zip 根目录运行本脚本。"
        )
    return json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))


def is_allowed_editable_path(rel: str, target_zone: str) -> bool:
    rel = rel.replace("\\", "/")
    if ".." in rel.split("/") or rel.startswith("/"):
        return False
    # 1) Target zone files only
    if rel in (
        f"zones/{target_zone}/layout.js",
        f"zones/{target_zone}/zone.meta.json",
        f"zones/{target_zone}/assets.manifest.json",
    ):
        return True
    # 2) Static prop packs + manifest (NEVER shared_props / prop_static_polish)
    if rel == "core/props/manifest.json":
        return True
    if rel.startswith("core/props/") and rel.endswith(".js") and rel.count("/") == 2:
        return rel not in LOCKED_PROP_FILES
    # 3) Wildlife species packs + manifest (NEVER wildlife_base / world_adapter)
    if rel == "core/wildlife/manifest.json":
        return True
    if rel.startswith("core/wildlife/species/") and rel.endswith(".js") and rel.count("/") == 3:
        return rel not in LOCKED_WILDLIFE_FILES
    return False


def scan_workspace_diff(hm: dict) -> dict:
    """Compare current sandbox workspace against HANDOFF_MANIFEST.json baselines."""
    target_zone = hm["targetZone"]
    readonly_map = hm.get("readonlyFiles", {})
    editable_base = hm.get("editableBaseline", {})
    all_known = set(readonly_map.keys()) | set(editable_base.keys()) | {"HANDOFF_MANIFEST.json", "sandbox_cli.py", "README_AI.md"}

    violations = []
    changed = []

    # 1) Verify every readonly file is intact
    for rel, expected_hash in sorted(readonly_map.items()):
        fp = ROOT / rel
        if not fp.exists():
            violations.append(f"[READONLY_DELETED] 只读核心/参考文件被删除: {rel}")
            continue
        actual = sha256_file(fp)
        if actual != expected_hash:
            violations.append(f"[READONLY_MODIFIED] 严禁修改只读核心/参考文件: {rel}")

    # 2) Walk workspace for modified editable files or unauthorized new files
    for fp in sorted(ROOT.rglob("*")):
        if not fp.is_file():
            continue
        rel = fp.relative_to(ROOT).as_posix()
        top = rel.split("/")[0]
        if top in IGNORED_TOP_DIRS or "/.backups/" in rel or "/__pycache__/" in rel:
            continue
        if rel in readonly_map or rel in ("HANDOFF_MANIFEST.json", "sandbox_cli.py", "README_AI.md"):
            continue
        if rel in editable_base:
            cur_hash = sha256_file(fp)
            if cur_hash != editable_base[rel]:
                if is_allowed_editable_path(rel, target_zone):
                    changed.append({"path": rel, "status": "modified", "sha256": cur_hash, "baseSha256": editable_base[rel], "bytes": fp.stat().st_size})
                else:
                    violations.append(f"[UNAUTHORIZED_EDIT] 超出允许编辑白名单: {rel}")
        else:
            # Newly created file
            if is_allowed_editable_path(rel, target_zone):
                changed.append({"path": rel, "status": "added", "sha256": sha256_file(fp), "baseSha256": None, "bytes": fp.stat().st_size})
            elif rel not in all_known:
                violations.append(f"[UNAUTHORIZED_NEW_FILE] 白名单外严禁新建文件: {rel}")

    # 3) Detect deleted editable files
    for rel, base_hash in sorted(editable_base.items()):
        if not (ROOT / rel).exists():
            violations.append(f"[EDITABLE_DELETED] 禁止直接删除既有资产/区块文件: {rel}")

    return {"targetZone": target_zone, "violations": violations, "changed": changed}


def run_checks(hm: dict, diff: dict) -> list:
    errors = list(diff["violations"])
    has_node = shutil.which("node") is not None

    # 1) Syntax & redline scan on all changed/added JS & JSON files
    for item in diff["changed"]:
        rel = item["path"]
        fp = ROOT / rel
        if rel.endswith(".json"):
            try:
                json.loads(fp.read_text(encoding="utf-8"))
            except Exception as e:
                errors.append(f"[JSON_ERROR] {rel}: {e}")
        elif rel.endswith(".js"):
            txt = fp.read_text(encoding="utf-8")
            if has_node:
                r = subprocess.run(["node", "--check", str(fp)], capture_output=True, text=True)
                if r.returncode != 0:
                    errors.append(f"[JS_SYNTAX] {rel}:\n{r.stderr.strip()}")
            for pat, msg in FORBIDDEN_JS_PATTERNS:
                if re.search(pat, txt):
                    errors.append(f"[REDLINE] {rel}: {msg}")

    if not has_node:
        print("[WARN] 当前沙盒未安装 node，跳过 node --check 与 Node 冒烟（本地入库时会自动补跑）。")

    # 2) Wildlife manifest & species validator (pure Python + optional node --check)
    val_wl = ROOT / "tools" / "validate_wildlife.py"
    if val_wl.exists():
        r = subprocess.run([sys.executable, str(val_wl)], cwd=str(ROOT), capture_output=True, text=True)
        if r.returncode != 0:
            errors.append(f"[VALIDATE_WILDLIFE]\n{(r.stdout + r.stderr).strip()}")

    # 3) Zone propPacks declaration check
    audit_map = ROOT / "tools" / "audit_map_props.py"
    if audit_map.exists():
        r = subprocess.run(
            [sys.executable, str(audit_map), "--check-packs", hm["targetZone"]],
            cwd=str(ROOT), capture_output=True, text=True,
        )
        if r.returncode != 0:
            errors.append(f"[CHECK_PACKS]\n{(r.stdout + r.stderr).strip()}")

    # 4) Prop library redline + isolation check (when props changed and node is available)
    props_touched = any(it["path"].startswith("core/props/") for it in diff["changed"])
    val_props = ROOT / "tools" / "validate_props.py"
    if props_touched and val_props.exists() and has_node:
        r = subprocess.run([sys.executable, str(val_props)], cwd=str(ROOT), capture_output=True, text=True)
        if r.returncode != 0:
            errors.append(f"[VALIDATE_PROPS]\n{(r.stdout + r.stderr).strip()}")

    return errors


def cmd_check(args):
    hm = load_handoff_manifest()
    diff = scan_workspace_diff(hm)
    errors = run_checks(hm, diff)
    if errors:
        print(f"[FAIL] sandbox_cli check 未通过（{len(errors)} 项问题）：")
        for e in errors:
            print("  -", e)
        return 1
    print(
        f"[PASS] sandbox_cli check 通过 | target={hm['targetZone']} | "
        f"readonlyLocked={len(hm.get('readonlyFiles', {}))} OK | changedWhitelist={len(diff['changed'])}"
    )
    for it in diff["changed"]:
        print(f"  [{it['status']}] {it['path']} ({it['bytes']/1024:.1f} KB)")
    return 0


def cmd_preview(args):
    hm = load_handoff_manifest()
    diff = scan_workspace_diff(hm)
    if diff["violations"]:
        print("[BLOCKED] 检测到只读核心/参考邻区被篡改，拒绝生成预览 HTML：")
        for v in diff["violations"]:
            print("  -", v)
        return 1

    target = hm["targetZone"]
    refs = args.refs if args.refs is not None else ",".join(hm.get("refZones", []))
    out_dir = ROOT / "out"
    out_dir.mkdir(parents=True, exist_ok=True)
    preview_path = Path(args.out) if args.out else (out_dir / f"preview_{target}.html")

    cmd = [sys.executable, str(ROOT / "tools" / "split.py"), "--target", target, "--out", str(preview_path)]
    if refs.strip():
        cmd.extend(["--refs", refs.strip()])
    r = subprocess.run(cmd, cwd=str(ROOT))
    if r.returncode != 0:
        return r.returncode

    assets_touched = any(
        it["path"].startswith("core/props/") or it["path"].startswith("core/wildlife/")
        for it in diff["changed"]
    )
    if args.with_studio or assets_touched:
        studio_path = out_dir / "studio_preview.html"
        rs = subprocess.run(
            [sys.executable, str(ROOT / "tools" / "props_studio.py"), "--export-wildlife", "all", "--out", str(studio_path)],
            cwd=str(ROOT),
        )
        if rs.returncode != 0:
            return rs.returncode
        print(f"[PREVIEW] 统一双 Tab 资产工坊预览已导出 -> {studio_path}")

    print(f"[PREVIEW] 区块单文件预览已导出 -> {preview_path}")
    return 0


def cmd_pack_return(args):
    hm = load_handoff_manifest()
    diff = scan_workspace_diff(hm)
    errors = run_checks(hm, diff)
    if errors:
        print(f"[BLOCKED] 校验未通过（{len(errors)} 项问题），拒绝打包回传补丁：")
        for e in errors:
            print("  -", e)
        return 1
    if not diff["changed"]:
        print("[ABORT] 未检测到任何白名单内文件改动，无需打包回传。")
        return 1

    target = hm["targetZone"]
    out_dir = ROOT / "out"
    out_dir.mkdir(parents=True, exist_ok=True)
    zip_path = Path(args.out) if args.out else (out_dir / f"return_patch_{target}.zip")

    report = {
        "schemaVersion": "1.0",
        "targetZone": target,
        "baseCommit": hm.get("baseCommit", "unknown"),
        "handoffCreatedAt": hm.get("createdAt"),
        "packedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "checksPassed": True,
        "files": diff["changed"],
    }
    with zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("patch_report.json", json.dumps(report, ensure_ascii=False, indent=2) + "\n")
        for it in diff["changed"]:
            zf.write(ROOT / it["path"], arcname=it["path"])

    kb = zip_path.stat().st_size / 1024
    print(f"[PACK-RETURN] 已生成极简回传补丁包 -> {zip_path} ({kb:.1f} KB | {len(diff['changed'])} 个改动文件)")
    for it in diff["changed"]:
        print(f"  + {it['path']} ({it['status']}, {it['bytes']/1024:.1f} KB)")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description="光坂町外部沙盒 AI 命令行（preview / check / pack-return）")
    sub = ap.add_subparsers(dest="cmd", required=True)

    p_chk = sub.add_parser("check", help="运行核心防篡改 + 语法 + 双资产库与区块声明全量自检")
    p_chk.set_defaults(func=cmd_check)

    p_pre = sub.add_parser("preview", help="导出单文件预览 HTML 给用户下载查看")
    p_pre.add_argument("--with-studio", action="store_true", help="同时导出双 Tab 资产工坊预览 HTML")
    p_pre.add_argument("--refs", type=str, default=None, help="覆盖参考邻区逗号列表（空字符串表示仅导出目标区）")
    p_pre.add_argument("--out", type=str, default=None, help="自定义预览 HTML 输出路径")
    p_pre.set_defaults(func=cmd_preview)

    p_ret = sub.add_parser("pack-return", help="校验通过后仅打包改动过的白名单文件生成回传补丁 ZIP")
    p_ret.add_argument("--out", type=str, default=None, help="自定义回传补丁 ZIP 输出路径")
    p_ret.set_defaults(func=cmd_pack_return)

    args = ap.parse_args()
    return args.func(args)


if __name__ == "__main__":
    sys.exit(main())
