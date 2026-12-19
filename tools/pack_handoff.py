#!/usr/bin/env python3
"""
tools/pack_handoff.py — 光坂町外部沙盒 AI 最小工作包生成器 (v1.0)
==================================================================
用法：
  python tools/pack_handoff.py --zone 01_core_street
  python tools/pack_handoff.py --zone 04_south_park_subway --refs 01_core_street,03_viaduct_rail
  python tools/pack_handoff.py --zone 08_south_canal --no-auto-refs

产出 dist/handoff_<zone_id>.zip (~1.3~1.6 MB)：
  - 根目录附带 README_AI.md（统一协作铁律）+ sandbox_cli.py + HANDOFF_MANIFEST.json（SHA-256 锁与基线）
  - docs/PROP_CATALOG.md + docs/WILDLIFE_CATALOG.md（< 20 KB 超精简双速查目录）
  - 只读核心底座（core/engine + core/overview + core/zones + shared_props + wildlife_base + tools）全量 SHA-256 锁死
  - 全量静态 12 资产包 + 动物 7 物种包（供 AI 查目录自由复用并立即导出可运行预览 HTML，同时允许同会话联动修改单包）
  - 仅携带目标区（可编辑）+ 相邻参考区（只读锁死），不携带其余无关分区
"""
import argparse
import datetime
import hashlib
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from gen_catalogs import generate_all as generate_catalogs  # noqa: E402

LOCKED_PROP_FILES = {
    "core/props/shared_props.js",
    "core/props/prop_static_polish.js",
}
LOCKED_WILDLIFE_FILES = {
    "core/wildlife/wildlife_base.js",
    "core/wildlife/world_adapter.js",
}
SANDBOX_TOOLS_FILES = [
    "tools/runtime_manifest.py",
    "tools/split.py",
    "tools/props_studio.py",
    "tools/validate_props.py",
    "tools/validate_wildlife.py",
    "tools/audit_map_props.py",
    "tools/gen_catalogs.py",
    "tools/test_pack_isolation.js",
    "tools/hk_node_sandbox.js",
    "tools/audit_host_redlines.js",
    "tools/host_redline_ratchet.json",
]


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def get_git_head() -> str:
    try:
        r = subprocess.run(["git", "rev-parse", "--short", "HEAD"], cwd=str(ROOT), capture_output=True, text=True)
        if r.returncode == 0:
            return r.stdout.strip()
    except Exception:
        pass
    return "unknown"


def auto_detect_refs(target_zone: str) -> list:
    meta_path = ROOT / "zones" / target_zone / "zone.meta.json"
    if not meta_path.exists():
        return []
    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    refs = []
    for seam in (meta.get("seams") or {}).values():
        nb = seam.get("neighbor")
        if nb and nb != target_zone and (ROOT / "zones" / nb / "layout.js").exists() and nb not in refs:
            refs.append(nb)
    return refs


def pack_handoff(target_zone: str, ref_zones: list, out_path: Path) -> dict:
    zdir = ROOT / "zones" / target_zone
    if not zdir.exists() or not (zdir / "layout.js").exists():
        raise SystemExit(f"[ERROR] 目标区块不存在: zones/{target_zone}")

    # 1) Always refresh dual catalogs before packing
    generate_catalogs()

    readonly_files = {}   # arcname -> sha256
    editable_base = {}    # arcname -> sha256
    file_entries = []     # (src_path, arcname, is_editable)

    def add_file(src: Path, arc: str, editable: bool):
        if not src.exists():
            raise SystemExit(f"[ERROR] 打包缺失文件: {src}")
        digest = sha256_file(src)
        file_entries.append((src, arc, editable))
        if editable:
            editable_base[arc] = digest
        else:
            readonly_files[arc] = digest

    # 2) Docs & world manifest (readonly)
    add_file(ROOT / "docs" / "PROP_CATALOG.md", "docs/PROP_CATALOG.md", editable=False)
    add_file(ROOT / "docs" / "WILDLIFE_CATALOG.md", "docs/WILDLIFE_CATALOG.md", editable=False)
    add_file(ROOT / "world.manifest.json", "world.manifest.json", editable=False)

    # 3) Core engine, overview, zones (100% readonly locked)
    for sub in ("core/engine", "core/overview", "core/zones"):
        for fp in sorted((ROOT / sub).rglob("*")):
            if fp.is_file() and ".backups" not in fp.parts and "__pycache__" not in fp.parts:
                add_file(fp, fp.relative_to(ROOT).as_posix(), editable=False)

    # 4) Props library: shared_props & prop_static_polish locked; 12 packs + manifest editable
    for fp in sorted((ROOT / "core" / "props").glob("*")):
        if not fp.is_file():
            continue
        rel = fp.relative_to(ROOT).as_posix()
        if rel in LOCKED_PROP_FILES:
            add_file(fp, rel, editable=False)
        elif fp.suffix in (".js", ".json"):
            add_file(fp, rel, editable=True)

    # 5) Wildlife library: base & world_adapter locked; species/*.js + manifest editable
    for rel in sorted(LOCKED_WILDLIFE_FILES):
        add_file(ROOT / rel, rel, editable=False)
    add_file(ROOT / "core" / "wildlife" / "manifest.json", "core/wildlife/manifest.json", editable=True)
    for fp in sorted((ROOT / "core" / "wildlife" / "species").glob("*.js")):
        add_file(fp, fp.relative_to(ROOT).as_posix(), editable=True)

    # 6) Target zone (editable) + Reference neighbor zones (readonly locked)
    for fname in ("layout.js", "zone.meta.json", "assets.manifest.json"):
        fp = zdir / fname
        if fp.exists():
            add_file(fp, f"zones/{target_zone}/{fname}", editable=True)

    clean_refs = [r for r in ref_zones if r and r != target_zone and (ROOT / "zones" / r).exists()]
    for rz in clean_refs:
        for fname in ("layout.js", "zone.meta.json", "assets.manifest.json"):
            fp = ROOT / "zones" / rz / fname
            if fp.exists():
                add_file(fp, f"zones/{rz}/{fname}", editable=False)

    # 7) Minimal sandbox tools (readonly locked)
    for rel in SANDBOX_TOOLS_FILES:
        fp = ROOT / rel
        if fp.exists():
            add_file(fp, rel, editable=False)

    handoff_manifest = {
        "schemaVersion": "1.0",
        "worldName": "光坂町 Hikarizaka",
        "targetZone": target_zone,
        "refZones": clean_refs,
        "baseCommit": get_git_head(),
        "createdAt": datetime.datetime.now(datetime.timezone.utc).isoformat(),
        "allowedWriteRules": [
            f"zones/{target_zone}/{{layout.js, zone.meta.json, assets.manifest.json}}",
            "core/props/<pack>.js & core/props/manifest.json (EXCLUDING shared_props.js, prop_static_polish.js)",
            "core/wildlife/species/<pack>.js & core/wildlife/manifest.json (EXCLUDING wildlife_base.js, world_adapter.js)",
        ],
        "readonlyFiles": readonly_files,
        "editableBaseline": editable_base,
    }

    out_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
        zf.write(ROOT / "docs" / "AI_ASSET_WORKFLOW.md", arcname="README_AI.md")
        zf.write(ROOT / "tools" / "sandbox_cli.py", arcname="sandbox_cli.py")
        zf.writestr("HANDOFF_MANIFEST.json", json.dumps(handoff_manifest, ensure_ascii=False, indent=2) + "\n")
        for src, arc, _ in file_entries:
            zf.write(src, arcname=arc)

    mb = out_path.stat().st_size / (1024 * 1024)
    print(
        f"[HANDOFF] 已生成外部 AI 工作包 -> {out_path} ({mb:.2f} MB | "
        f"target={target_zone} | refs={clean_refs} | readonly={len(readonly_files)} | editable={len(editable_base)})"
    )
    return {"outPath": out_path, "sizeMB": round(mb, 2), "refs": clean_refs}


def main() -> int:
    ap = argparse.ArgumentParser(description="光坂町外部沙盒 AI 最小工作包生成器")
    ap.add_argument("--zone", required=True, help="目标区块 ID（如 01_core_street）")
    ap.add_argument("--refs", type=str, default=None, help="手动指定参考邻区（逗号分隔；空字符串表示不带邻区）")
    ap.add_argument("--no-auto-refs", action="store_true", help="禁用从 zone.meta.json seams 自动附带相邻参考区")
    ap.add_argument("--out", type=Path, default=None, help="输出 ZIP 路径（默认 dist/handoff_<zone>.zip）")
    args = ap.parse_args()

    if args.refs is not None:
        refs = [r.strip() for r in args.refs.split(",") if r.strip()]
    elif args.no_auto_refs:
        refs = []
    else:
        refs = auto_detect_refs(args.zone)

    out_path = args.out or (ROOT / "dist" / f"handoff_{args.zone}.zip")
    pack_handoff(args.zone, refs, out_path)
    return 0


if __name__ == "__main__":
    sys.exit(main())
