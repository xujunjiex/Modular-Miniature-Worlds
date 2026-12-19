#!/usr/bin/env python3
"""
tools/ingest_patch.py — 光坂町外部 AI 回传补丁本地白名单原子入库门禁 (v1.0)
================================================================================
用法：
  python tools/ingest_patch.py path/to/return_patch_01_core_street.zip
  python tools/ingest_patch.py path/to/return_patch_01_core_street.zip --dry-run
  python tools/ingest_patch.py path/to/return_patch_01_core_street.zip --fast

四道原子门禁（任一失败自动全量回滚，主仓永不污染）：
  1. 路径白名单 & 路径穿越拦截：严禁写入核心底座、tools、参考邻区或任何白名单外路径
  2. 基线冲突检查：核对补丁 baseSha256 与当前本地文件，防止覆盖本地未同步改动
  3. 自动快照备份 + 落盘执行重门禁（node --check / validate_props / validate_wildlife / audit_map_props / 重编预览 / 可选 Chrome E2E & strict-parity）
  4. 全部绿灯后自动刷新 docs/PROP_CATALOG.md、docs/WILDLIFE_CATALOG.md 与 world.manifest.json，打印 git diff --stat
"""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
from gen_catalogs import generate_all as generate_catalogs  # noqa: E402
from merge import sync_world_manifest  # noqa: E402
from sandbox_cli import FORBIDDEN_JS_PATTERNS, is_allowed_editable_path, sha256_file  # noqa: E402


def _safe_norm_zip_member(name: str) -> str:
    norm = name.replace("\\", "/")
    if norm.startswith("/") or re.match(r"^[A-Za-z]:", norm):
        raise ValueError(f"非法绝对路径: {name}")
    parts = norm.split("/")
    if any(p in ("..", "") for p in parts):
        raise ValueError(f"非法路径穿越片段: {name}")
    return norm


def inspect_patch_zip(zip_path: Path, expected_zone: str = None) -> dict:
    if not zip_path.exists():
        raise SystemExit(f"[ERROR] 补丁包不存在: {zip_path}")

    with zipfile.ZipFile(zip_path, "r") as zf:
        raw_names = [n for n in zf.namelist() if not n.endswith("/")]
        if "patch_report.json" not in raw_names:
            raise SystemExit("[REJECTED] 补丁包缺少 patch_report.json（请使用 sandbox_cli.py pack-return 生成）")

        report = json.loads(zf.read("patch_report.json").decode("utf-8"))
        target_zone = expected_zone or report.get("targetZone")
        if not target_zone or not re.match(r"^[A-Za-z0-9_\-]+$", target_zone):
            raise SystemExit(f"[REJECTED] 非法 targetZone: {target_zone!r}")

        payloads = {}
        violations = []
        for raw_name in raw_names:
            if raw_name == "patch_report.json":
                continue
            try:
                rel = _safe_norm_zip_member(raw_name)
            except ValueError as e:
                violations.append(f"[PATH_TRAVERSAL] {e}")
                continue
            if not is_allowed_editable_path(rel, target_zone):
                violations.append(f"[WHITELIST_VIOLATION] 越权路径被拦截（严禁触碰核心或邻区）: {rel}")
                continue
            payloads[rel] = zf.read(raw_name)

    if not payloads and not violations:
        violations.append("[EMPTY_PATCH] 补丁包不包含任何可合入的文件")

    return {
        "targetZone": target_zone,
        "report": report,
        "payloads": payloads,
        "violations": violations,
    }


def check_baseline_drift(report: dict, payloads: dict) -> list:
    drifts = []
    meta_by_path = {f["path"]: f for f in report.get("files", []) if isinstance(f, dict) and f.get("path")}
    for rel in sorted(payloads.keys()):
        fp = ROOT / rel
        fmeta = meta_by_path.get(rel, {})
        base_sha = fmeta.get("baseSha256")
        if base_sha and fp.exists():
            local_sha = sha256_file(fp)
            if local_sha != base_sha:
                drifts.append(f"{rel} (补丁基线={base_sha[:10]} != 当前本地={local_sha[:10]})")
    return drifts


def preflight_payload_checks(payloads: dict) -> list:
    """In-memory syntax & redline verification BEFORE touching the real repo."""
    errors = []
    with tempfile.TemporaryDirectory(prefix="hk_patch_preflight_") as td:
        tdir = Path(td)
        for rel, data in sorted(payloads.items()):
            txt = data.decode("utf-8")
            if rel.endswith(".json"):
                try:
                    json.loads(txt)
                except Exception as e:
                    errors.append(f"[JSON_ERROR] {rel}: {e}")
            elif rel.endswith(".js"):
                tf = tdir / Path(rel).name
                tf.write_bytes(data)
                r = subprocess.run(["node", "--check", str(tf)], capture_output=True, text=True)
                if r.returncode != 0:
                    errors.append(f"[JS_SYNTAX] {rel}:\n{r.stderr.strip()}")
                for pat, msg in FORBIDDEN_JS_PATTERNS:
                    if re.search(pat, txt):
                        errors.append(f"[REDLINE] {rel}: {msg}")
    return errors


def run_step(label: str, cmd: list) -> None:
    print(f"[GATE] {label} ...")
    r = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
    if r.returncode != 0:
        out = (r.stdout or "")[-2000:]
        err = (r.stderr or "")[-2000:]
        raise RuntimeError(f"门禁失败 [{label}] (exit={r.returncode}):\n{out}\n{err}")
    last_line = [l for l in (r.stdout or "").splitlines() if l.strip()]
    if last_line:
        print(f"  -> {last_line[-1]}")


def ingest_patch(
    zip_path: Path,
    expected_zone: str = None,
    dry_run: bool = False,
    force_overwrite: bool = False,
    fast: bool = False,
) -> int:
    info = inspect_patch_zip(zip_path, expected_zone=expected_zone)
    target_zone = info["targetZone"]
    payloads = info["payloads"]

    if info["violations"]:
        print(f"[REJECTED] 补丁包 {zip_path.name} 触犯路径白名单安全门禁，已整包拒收：")
        for v in info["violations"]:
            print("  -", v)
        return 1

    pre_errs = preflight_payload_checks(payloads)
    if pre_errs:
        print(f"[REJECTED] 补丁包预检失败（尚未写入磁盘）：")
        for e in pre_errs:
            print("  -", e)
        return 1

    drifts = check_baseline_drift(info["report"], payloads)
    if drifts and not force_overwrite:
        print("[CONFLICT] 检测到以下本地文件自外发后已被修改（避免误覆盖，如需强制覆盖请加 --force-overwrite）：")
        for d in drifts:
            print("  -", d)
        return 1

    print(f"[INGEST] 白名单预检通过 | target={target_zone} | files={len(payloads)}")
    for rel, data in sorted(payloads.items()):
        tag = "modify" if (ROOT / rel).exists() else "add"
        print(f"  [{tag:6s}] {rel} ({len(data)/1024:.1f} KB)")

    if dry_run:
        print("[DRY-RUN] 仅执行白名单、语法与基线冲突校验，未写入任何文件。")
        return 0

    # Atomic backup before writing
    backup_dir = Path(tempfile.mkdtemp(prefix="hk_ingest_bak_"))
    backed_up = []  # (rel, bak_path)
    created_new = []

    def rollback():
        print("[ROLLBACK] 门禁未通过，正在自动回滚所有已写文件...")
        for rel in created_new:
            (ROOT / rel).unlink(missing_ok=True)
        for rel, bpath in backed_up:
            shutil.copy2(bpath, ROOT / rel)
        print("[ROLLBACK] 主仓已 100% 恢复至合入前状态。")

    try:
        for rel, data in sorted(payloads.items()):
            dest = ROOT / rel
            if dest.exists():
                bpath = backup_dir / rel
                bpath.parent.mkdir(parents=True, exist_ok=True)
                shutil.copy2(dest, bpath)
                backed_up.append((rel, bpath))
            else:
                dest.parent.mkdir(parents=True, exist_ok=True)
                created_new.append(rel)
            dest.write_bytes(data)

        props_touched = any(r.startswith("core/props/") for r in payloads)
        wildlife_touched = any(r.startswith("core/wildlife/") for r in payloads)

        # Mandatory local gates
        run_step("validate_wildlife", [sys.executable, "tools/validate_wildlife.py"])
        run_step("validate_props", [sys.executable, "tools/validate_props.py"])
        run_step("audit_map_props --check-packs", [sys.executable, "tools/audit_map_props.py", "--check-packs"])

        # Rebuild target zone preview + merged world (+ studio if assets touched)
        run_step(f"split preview {target_zone}", [sys.executable, "tools/split.py", "--target", target_zone, "--out", f"dist/preview_{target_zone}.html"])
        run_step("merge full world", [sys.executable, "tools/merge.py", "--build"])
        if props_touched or wildlife_touched:
            run_step("rebuild unified studio", [sys.executable, "tools/props_studio.py", "--export-wildlife", "all", "--out", "dist/prop_studio_all.html"])

        if not fast:
            if props_touched:
                run_step("strict-parity dual-host diff", [sys.executable, "tools/test_dual_host_diff.py", "--strict-parity"])
            if wildlife_touched or props_touched:
                run_step("wildlife & optical-water studio E2E", [sys.executable, "tools/test_wildlife_studio_e2e.py"])
            run_step("all-zones 9/9 Chrome E2E", [sys.executable, "tools/test_all_zones_e2e.py"])

        # Sync SSOT manifests & catalogs
        sync_world_manifest()
        generate_catalogs()

        print("\n[SUCCESS] 补丁已通过全部本地门禁并安全合入！")
        r_diff = subprocess.run(["git", "diff", "--stat"], cwd=str(ROOT), capture_output=True, text=True)
        if r_diff.stdout.strip():
            print(r_diff.stdout.strip())
        return 0
    except Exception as exc:
        print(f"\n[ERROR] {exc}")
        rollback()
        return 1
    finally:
        shutil.rmtree(backup_dir, ignore_errors=True)


def main() -> int:
    ap = argparse.ArgumentParser(description="光坂町外部 AI 回传补丁本地白名单原子入库门禁")
    ap.add_argument("patch_zip", type=Path, help="外部 AI 交回的 return_patch_<zone>.zip 路径")
    ap.add_argument("--zone", type=str, default=None, help="可选：显式指定预期目标区块 ID")
    ap.add_argument("--dry-run", action="store_true", help="仅校验白名单、语法与冲突，不写盘")
    ap.add_argument("--force-overwrite", action="store_true", help="忽略本地基线漂移强制覆盖")
    ap.add_argument("--fast", action="store_true", help="仅跑静态/构建门禁，跳过耗时的全套 Chrome E2E（调试用）")
    args = ap.parse_args()
    return ingest_patch(
        args.patch_zip,
        expected_zone=args.zone,
        dry_run=args.dry_run,
        force_overwrite=args.force_overwrite,
        fast=args.fast,
    )


if __name__ == "__main__":
    sys.exit(main())
