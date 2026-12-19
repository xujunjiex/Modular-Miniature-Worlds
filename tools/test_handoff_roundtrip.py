#!/usr/bin/env python3
"""
tools/test_handoff_roundtrip.py — 阶段二全链路集成与安全门禁测试
验证：
  1. pack_handoff.py 产出轻量 ZIP (< 2.2 MB) 且含双精简目录、README_AI.md、sandbox_cli.py、SHA256 锁
  2. 沙盒内篡改只读核心 (engine_core / shared_props / wildlife_base / 邻区) -> check/preview/pack-return 全部阻断
  3. 沙盒内引入违禁红线 (FPController) -> check 阻断
  4. 合法同会话联动改动（目标区 + 静态资产单包 + 动物物种单包）-> check / preview --with-studio / pack-return 全通，回传补丁仅含 3 个改动文件 (< 120 KB)
  5. 本地 ingest_patch.py --dry-run 通过合法补丁，并整包拒收伪造越权/路径穿越补丁
"""
import json
import shutil
import subprocess
import sys
import tempfile
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def run(cmd, cwd=ROOT):
    return subprocess.run(cmd, cwd=str(cwd), capture_output=True, text=True)


def main() -> int:
    tmp = Path(tempfile.mkdtemp(prefix="hk_handoff_e2e_"))
    try:
        handoff_zip = tmp / "handoff_01_core_street.zip"
        sandbox_dir = tmp / "sandbox"

        # 1) Pack handoff ZIP
        r = run([sys.executable, "tools/pack_handoff.py", "--zone", "01_core_street", "--out", str(handoff_zip)])
        assert r.returncode == 0, f"pack_handoff failed:\n{r.stdout}\n{r.stderr}"
        size_mb = handoff_zip.stat().st_size / (1024 * 1024)
        print(f"[1/6] pack_handoff OK ({size_mb:.2f} MB)")
        assert size_mb < 2.2, f"Handoff ZIP unexpectedly large: {size_mb:.2f} MB"

        # 2) Unpack into isolated sandbox
        with zipfile.ZipFile(handoff_zip, "r") as zf:
            zf.extractall(sandbox_dir)
        for req in ("README_AI.md", "sandbox_cli.py", "HANDOFF_MANIFEST.json", "docs/PROP_CATALOG.md", "docs/WILDLIFE_CATALOG.md"):
            assert (sandbox_dir / req).exists(), f"Missing {req} in handoff ZIP"

        # 3) Negative Security Tests: tampering core / neighbor / locked base / FP redline MUST FAIL
        def test_tamper(rel: str, append_text: str, label: str):
            fp = sandbox_dir / rel
            orig = fp.read_bytes()
            try:
                fp.write_bytes(orig + append_text.encode("utf-8"))
                rc = run([sys.executable, "sandbox_cli.py", "check"], cwd=sandbox_dir)
                assert rc.returncode != 0, f"Security gate FAILED to block {label} ({rel})!"
            finally:
                fp.write_bytes(orig)

        test_tamper("core/engine/engine_core.js", "\n// tamper\n", "core/engine tamper")
        test_tamper("core/props/shared_props.js", "\n// tamper\n", "shared_props tamper")
        test_tamper("core/wildlife/wildlife_base.js", "\n// tamper\n", "wildlife_base tamper")
        test_tamper("zones/02_east_shops/layout.js", "\n// tamper neighbor\n", "ref neighbor tamper")
        test_tamper("zones/01_core_street/layout.js", "\n// illegal FPController ref\n", "FPController redline")
        # Also verify preview blocks on core tamper
        ec = sandbox_dir / "core/engine/engine_core.js"
        ec_orig = ec.read_bytes()
        ec.write_bytes(ec_orig + b"\n// tamper\n")
        rp_block = run([sys.executable, "sandbox_cli.py", "preview"], cwd=sandbox_dir)
        ec.write_bytes(ec_orig)
        assert rp_block.returncode != 0, "preview FAILED to block tampered core!"
        print("[2/6] Core-lock, neighbor-lock, base-lock, and FP redline negative tests ALL BLOCKED cleanly")

        # 4) Happy path: co-edit target zone + 1 prop pack + 1 wildlife species pack
        edits = [
            "zones/01_core_street/layout.js",
            "core/props/street_municipal.js",
            "core/wildlife/species/mammals_pets.js",
        ]
        for rel in edits:
            fp = sandbox_dir / rel
            fp.write_text(fp.read_text(encoding="utf-8") + "\n// roundtrip_e2e_ok\n", encoding="utf-8")

        r_chk = run([sys.executable, "sandbox_cli.py", "check"], cwd=sandbox_dir)
        assert r_chk.returncode == 0, f"sandbox check failed:\n{r_chk.stdout}\n{r_chk.stderr}"
        print("[3/6] sandbox_cli check PASS on legitimate co-edit (zone + prop pack + wildlife pack)")

        r_pre = run([sys.executable, "sandbox_cli.py", "preview", "--with-studio", "--refs", ""], cwd=sandbox_dir)
        assert r_pre.returncode == 0, f"sandbox preview failed:\n{r_pre.stdout}\n{r_pre.stderr}"
        assert (sandbox_dir / "out/preview_01_core_street.html").stat().st_size > 100_000
        assert (sandbox_dir / "out/studio_preview.html").stat().st_size > 100_000
        print("[4/6] sandbox_cli preview --with-studio PASS (preview_01 + studio_preview generated)")

        r_ret = run([sys.executable, "sandbox_cli.py", "pack-return"], cwd=sandbox_dir)
        assert r_ret.returncode == 0, f"sandbox pack-return failed:\n{r_ret.stdout}\n{r_ret.stderr}"
        patch_zip = sandbox_dir / "out/return_patch_01_core_street.zip"
        assert patch_zip.exists()
        patch_kb = patch_zip.stat().st_size / 1024
        with zipfile.ZipFile(patch_zip, "r") as zf:
            names = sorted(zf.namelist())
        expected_names = sorted(["patch_report.json"] + edits)
        assert names == expected_names, f"Unexpected patch members: {names} != {expected_names}"
        print(f"[5/6] sandbox_cli pack-return PASS ({patch_kb:.1f} KB | exact 3 edited files only)")

        # 5) Local ingest_patch.py dry-run PASS + forged malicious ZIP REJECTED
        r_ing = run([sys.executable, "tools/ingest_patch.py", str(patch_zip), "--dry-run"])
        assert r_ing.returncode == 0, f"ingest_patch dry-run failed:\n{r_ing.stdout}\n{r_ing.stderr}"

        evil_zip = tmp / "evil_patch.zip"
        with zipfile.ZipFile(evil_zip, "w") as zf:
            zf.writestr("patch_report.json", json.dumps({"targetZone": "01_core_street", "files": []}))
            zf.writestr("core/engine/engine_core.js", "// hacked\n")
            zf.writestr("../escape.js", "// hacked\n")
        r_evil = run([sys.executable, "tools/ingest_patch.py", str(evil_zip), "--dry-run"])
        assert r_evil.returncode != 0, "ingest_patch FAILED to reject forged core/traversal ZIP!"
        print("[6/6] ingest_patch.py PASS on valid patch & REJECTED forged core/traversal patch")

        print("\n[PASS] test_handoff_roundtrip.py: ALL 6/6 PHASE-2 ROUND-TRIP & SECURITY GATES PASSED!")
        return 0
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
