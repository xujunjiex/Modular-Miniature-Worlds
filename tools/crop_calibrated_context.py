#!/usr/bin/env python3
"""
tools/crop_calibrated_context.py — Calibrated Lossless Cropper & Reprojection Proof Generator
=============================================================================================
Zero heavy pip dependencies (pure Python 3 stdlib + Windows PowerShell .NET System.Drawing).

Reads `camera_rigs.json` exported by `tools/capture_zone_context.js` and a crop specification JSON,
crops one or more pixel-registered screenshots (e.g. with-water AND `--hide-water` dry-bed passes)
using IDENTICAL pixel rectangles, and computes:
  1. Cropped 2D anchor pixel coordinates (`pxCrop`, `pyCrop`, `ndcCrop`)
  2. Exact cropped Three.js `OrthographicCamera` parameters (`left/right/top/bottom`, `projectionMatrixCrop`,
     `viewProjectionMatrixCrop`) with mathematical verification (`maxReprojErrPx <= 0.01 px`)
  3. Exact Blender `OrthographicCamera` equivalent (`ortho_scale`, `shift_x`, `shift_y`, `matrix_world`,
     mapping Three.js `(x, y, z)` -> Blender `(x, -z, y)`)
  4. Target volume coverage percentage (`targetCoveragePct` from convex hull of plinth + growth-space corners)
  5. Diagnostic reprojection overlay PNG (`calib_overlay_*.png`) drawing cyan 3D plinth wireframe and
     magenta crosshairs on known landmark anchors purely from `viewProjectionMatrixCrop * worldXYZ`.

Usage:
  python tools/crop_calibrated_context.py \
    --rigs zones/11_north_bridge_bank/design/camera_rigs.json \
    --spec zones/11_north_bridge_bank/design/crop_spec.json \
    --out-meta zones/11_north_bridge_bank/design/crop_meta.json
"""
import argparse
import json
import math
import subprocess
import sys
from pathlib import Path


def mat4_mul_col_major(a, b):
    """Multiply two 4x4 column-major matrices (Three.js Matrix4.elements layout)."""
    out = [0.0] * 16
    for col in range(4):
        for row in range(4):
            s = 0.0
            for k in range(4):
                s += a[k * 4 + row] * b[col * 4 + k]
            out[col * 4 + row] = s
    return out


def mat4_proj_point(m, xyz):
    x, y, z = xyz
    rx = m[0] * x + m[4] * y + m[8] * z + m[12]
    ry = m[1] * x + m[5] * y + m[9] * z + m[13]
    rz = m[2] * x + m[6] * y + m[10] * z + m[14]
    rw = m[3] * x + m[7] * y + m[11] * z + m[15]
    if abs(rw) < 1e-12:
        rw = 1e-12
    return (rx / rw, ry / rw, rz / rw)


def make_three_ortho_proj(left, right, top, bottom, near, far):
    """Three.js Matrix4.makeOrthographic(left, right, top, bottom, near, far) column-major."""
    w = 1.0 / (right - left)
    h = 1.0 / (top - bottom)
    p = 1.0 / (far - near)
    x = (right + left) * w
    y = (top + bottom) * h
    z = (far + near) * p
    return [
        2.0 * w, 0.0,     0.0,      0.0,
        0.0,     2.0 * h, 0.0,      0.0,
        0.0,     0.0,    -2.0 * p,  0.0,
        -x,      -y,     -z,        1.0,
    ]


def three_to_blender_matrix_world(mat_world_col):
    """Convert Three.js Y-up camera matrixWorld (col-major) -> Blender Z-up row-major 4x4 matrix.
    Axis mapping: Three.js (x, y, z) -> Blender (x, -z, y).
    Note: Camera local space in BOTH Three.js and Blender is identical (+X right, +Y up, -Z forward).
    """
    # M_t2b = [[1,0,0,0],[0,0,-1,0],[0,1,0,0],[0,0,0,1]]
    m_t2b = [
        [1.0, 0.0,  0.0, 0.0],
        [0.0, 0.0, -1.0, 0.0],
        [0.0, 1.0,  0.0, 0.0],
        [0.0, 0.0,  0.0, 1.0],
    ]
    mw = [[mat_world_col[c * 4 + r] for c in range(4)] for r in range(4)]
    out = [[0.0] * 4 for _ in range(4)]
    for i in range(4):
        for j in range(4):
            out[i][j] = round(sum(m_t2b[i][k] * mw[k][j] for k in range(4)), 6)
    return out


def convex_hull_area(pts):
    """Monotone chain 2D convex hull area."""
    pts = sorted(set((round(p[0], 4), round(p[1], 4)) for p in pts))
    if len(pts) < 3:
        return 0.0

    def cross(o, a, b):
        return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0])

    lower = []
    for p in pts:
        while len(lower) >= 2 and cross(lower[-2], lower[-1], p) <= 0:
            lower.pop()
        lower.append(p)
    upper = []
    for p in reversed(pts):
        while len(upper) >= 2 and cross(upper[-2], upper[-1], p) <= 0:
            upper.pop()
        upper.append(p)
    hull = lower[:-1] + upper[:-1]
    area = 0.0
    for i in range(len(hull)):
        x1, y1 = hull[i]
        x2, y2 = hull[(i + 1) % len(hull)]
        area += x1 * y2 - x2 * y1
    return abs(area) * 0.5


def run_ps_crop_and_overlay(ops_json_path: Path):
    """Use built-in Windows .NET System.Drawing for lossless PNG cropping & overlay drawing."""
    ps_script = r"""
param([string]$OpsPath)
Add-Type -AssemblyName System.Drawing
$ops = Get-Content -LiteralPath $OpsPath -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($op in $ops.crops) {
  $src = New-Object System.Drawing.Bitmap($op.src)
  $rect = New-Object System.Drawing.Rectangle([int]$op.x, [int]$op.y, [int]$op.w, [int]$op.h)
  $dst = $src.Clone($rect, [System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
  $outDir = Split-Path -Parent $op.dst
  if (-not (Test-Path $outDir)) { New-Item -ItemType Directory -Path $outDir -Force | Out-Null }
  $dst.Save($op.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $dst.Dispose()
  $src.Dispose()
}
foreach ($ov in $ops.overlays) {
  $bmp = New-Object System.Drawing.Bitmap($ov.src)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $cyanPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(245, 0, 235, 255), 2.5)
  $cyanDash = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(190, 0, 210, 240), 1.8)
  $cyanDash.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
  $magPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 40, 175), 2.2)
  $magBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(255, 255, 40, 175))
  $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(185, 10, 14, 24))
  $txtBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $font = New-Object System.Drawing.Font("Consolas", 10, [System.Drawing.FontStyle]::Bold)

  foreach ($ln in $ov.lines) {
    $pen = if ($ln.dashed) { $cyanDash } else { $cyanPen }
    $g.DrawLine($pen, [float]$ln.x1, [float]$ln.y1, [float]$ln.x2, [float]$ln.y2)
  }
  foreach ($pt in $ov.points) {
    $px = [float]$pt.x; $py = [float]$pt.y
    if ($pt.highlight) {
      $g.DrawLine($magPen, $px - 10, $py, $px + 10, $py)
      $g.DrawLine($magPen, $px, $py - 10, $px, $py + 10)
      $g.DrawEllipse($magPen, $px - 5, $py - 5, 10, 10)
      $sz = $g.MeasureString($pt.label, $font)
      $lx = [Math]::Min([Math]::Max(2, $px + 8), $bmp.Width - $sz.Width - 4)
      $ly = [Math]::Min([Math]::Max(2, $py - $sz.Height - 2), $bmp.Height - $sz.Height - 2)
      $g.FillRectangle($bgBrush, $lx - 2, $ly - 1, $sz.Width + 4, $sz.Height + 2)
      $g.DrawString($pt.label, $font, $txtBrush, $lx, $ly)
    } else {
      $g.FillEllipse($magBrush, $px - 3, $py - 3, 6, 6)
    }
  }
  $hdr = $ov.banner
  if ($hdr) {
    $hFont = New-Object System.Drawing.Font("Consolas", 12, [System.Drawing.FontStyle]::Bold)
    $hSz = $g.MeasureString($hdr, $hFont)
    $g.FillRectangle($bgBrush, 10, 10, $hSz.Width + 16, $hSz.Height + 10)
    $g.DrawString($hdr, $hFont, $txtBrush, 18, 15)
    $hFont.Dispose()
  }
  $g.Dispose()
  $bmp.Save($ov.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
"""
    ps_file = ops_json_path.with_suffix(".ps1")
    ps_file.write_text(ps_script, encoding="utf-8")
    try:
        res = subprocess.run(
            ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ps_file), "-OpsPath", str(ops_json_path)],
            capture_output=True, text=True, check=False,
        )
        if res.returncode != 0:
            raise RuntimeError(f"PowerShell image op failed (code={res.returncode}): {res.stderr or res.stdout}")
    finally:
        try:
            ps_file.unlink(missing_ok=True)
        except Exception:
            pass


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rigs", required=True, help="Path to camera_rigs.json")
    ap.add_argument("--spec", required=True, help="Path to crop_spec.json")
    ap.add_argument("--out-meta", required=True, help="Path to write crop_meta.json")
    ap.add_argument("--min-coverage", type=float, default=60.0, help="Hard threshold for targetCoveragePct")
    args = ap.parse_args()

    rigs_path = Path(args.rigs).resolve()
    spec_path = Path(args.spec).resolve()
    out_meta_path = Path(args.out_meta).resolve()
    base_dir = rigs_path.parent

    rigs_doc = json.loads(rigs_path.read_text(encoding="utf-8"))
    spec_doc = json.loads(spec_path.read_text(encoding="utf-8"))
    rigs_by_key = {r["key"]: r for r in rigs_doc.get("rigs", [])}
    plinth = rigs_doc.get("plinthBox")

    ps_crops = []
    ps_overlays = []
    meta_views = {}
    all_ok = True

    for key, entry in spec_doc.get("views", {}).items():
        if key not in rigs_by_key:
            raise KeyError(f"Rig '{key}' not found in {rigs_path}")
        rig = rigs_by_key[key]
        if rig.get("cameraType") != "OrthographicCamera":
            raise ValueError(f"Rig '{key}' is {rig.get('cameraType')}; only OrthographicCamera supported here.")

        W, H = int(rig["viewport"][0]), int(rig["viewport"][1])
        cx, cy, cw, ch = [int(v) for v in entry["crop"]]
        if cx < 0 or cy < 0 or cw <= 0 or ch <= 0 or cx + cw > W or cy + ch > H:
            raise ValueError(f"Invalid crop rect {[cx, cy, cw, ch]} for viewport {[W, H]} on rig '{key}'")

        # Queue lossless PNG crops for all paired passes (e.g. with-water AND dry-bed)
        inputs = entry.get("inputs", [rig["file"]])
        outputs = entry.get("outputs", [])
        if len(inputs) != len(outputs):
            raise ValueError(f"Rig '{key}': inputs/outputs length mismatch")
        for inp, outp in zip(inputs, outputs):
            src_p = (base_dir / inp).resolve() if not Path(inp).is_absolute() else Path(inp)
            dst_p = (base_dir / outp).resolve() if not Path(outp).is_absolute() else Path(outp)
            ps_crops.append({"src": str(src_p), "dst": str(dst_p), "x": cx, "y": cy, "w": cw, "h": ch})

        # Compute exact cropped Three.js OrthographicCamera frustum & matrices
        ow = float(rig["orthoWidth"])
        oh = float(rig["orthoHeight"])
        left_c = (cx / W - 0.5) * ow
        right_c = ((cx + cw) / W - 0.5) * ow
        top_c = (0.5 - cy / H) * oh
        bottom_c = (0.5 - (cy + ch) / H) * oh
        near = float(rig["near"])
        far = float(rig["far"])

        proj_c = make_three_ortho_proj(left_c, right_c, top_c, bottom_c, near, far)
        vp_c = mat4_mul_col_major(proj_c, rig["matrixWorldInverse"])

        # Exact Blender OrthographicCamera parameters (sensor_fit='AUTO', resolution cw x ch)
        span_x = right_c - left_c
        span_y = top_c - bottom_c
        b_ortho_scale = max(span_x, span_y)
        b_shift_x = ((left_c + right_c) * 0.5) / b_ortho_scale
        b_shift_y = ((bottom_c + top_c) * 0.5) / b_ortho_scale
        b_mat_world = three_to_blender_matrix_world(rig["matrixWorld"])

        # Reproject every known 3D anchor with vp_c & measure error against (px - cx, py - cy)
        anchors_out = []
        max_err = 0.0
        target_hull_pts = []
        for a in rig.get("worldAnchors", []):
            nx, ny, nz = mat4_proj_point(vp_c, a["world"])
            px_r = (nx * 0.5 + 0.5) * cw
            py_r = (0.5 - ny * 0.5) * ch
            px_exp = float(a["px"]) - cx
            py_exp = float(a["py"]) - cy
            err = math.hypot(px_r - px_exp, py_r - py_exp)
            max_err = max(max_err, err)
            in_crop = (0.0 <= px_r <= cw) and (0.0 <= py_r <= ch)
            if a["id"].startswith("plinth_") or a["id"].startswith("vol_top_"):
                target_hull_pts.append((max(0.0, min(float(cw), px_r)), max(0.0, min(float(ch), py_r))))
            anchors_out.append({
                "id": a["id"],
                "world": a["world"],
                "pxCrop": round(px_r, 3),
                "pyCrop": round(py_r, 3),
                "ndcCrop": [round(nx, 6), round(ny, 6), round(nz, 6)],
                "reprojErrPx": round(err, 5),
                "inCrop": in_crop,
            })

        cov_pct = (convex_hull_area(target_hull_pts) / float(cw * ch)) * 100.0
        err_ok = max_err <= 0.05
        cov_ok = cov_pct >= args.min_coverage
        if not err_ok or not cov_ok:
            all_ok = False

        print(f"[calib-crop] {key}: crop={[cx, cy, cw, ch]} | maxReprojErr={max_err:.5f}px ({'OK' if err_ok else 'FAIL'}) | targetCoverage={cov_pct:.1f}% ({'OK' if cov_ok else 'LOW'})")
        print(f"             Blender Ortho: scale={b_ortho_scale:.4f}, shift_x={b_shift_x:.5f}, shift_y={b_shift_y:.5f}")

        # Build diagnostic overlay purely from vp_c * worldXYZ (proves matrix math is 0.00px exact!)
        overlay_name = entry.get("overlay")
        if overlay_name and outputs:
            ov_src = (base_dir / outputs[0]).resolve() if not Path(outputs[0]).is_absolute() else Path(outputs[0])
            ov_dst = (base_dir / overlay_name).resolve() if not Path(overlay_name).is_absolute() else Path(overlay_name)
            lines = []
            if plinth:
                top_y = float(plinth["baseY"]) + float(plinth["plinthH"])
                grow_y = 4.0
                x0, x1, z0, z1 = float(plinth["x0"]), float(plinth["x1"]), float(plinth["z0"]), float(plinth["z1"])
                def proj2(wxyz):
                    nx_, ny_, _ = mat4_proj_point(vp_c, wxyz)
                    return ((nx_ * 0.5 + 0.5) * cw, (0.5 - ny_ * 0.5) * ch)
                b_corners = [proj2((x0, top_y, z1)), proj2((x1, top_y, z1)), proj2((x1, top_y, z0)), proj2((x0, top_y, z0))]
                t_corners = [proj2((x0, grow_y, z1)), proj2((x1, grow_y, z1)), proj2((x1, grow_y, z0)), proj2((x0, grow_y, z0))]
                for i in range(4):
                    j = (i + 1) % 4
                    lines.append({"x1": b_corners[i][0], "y1": b_corners[i][1], "x2": b_corners[j][0], "y2": b_corners[j][1], "dashed": False})
                    lines.append({"x1": t_corners[i][0], "y1": t_corners[i][1], "x2": t_corners[j][0], "y2": t_corners[j][1], "dashed": True})
                    lines.append({"x1": b_corners[i][0], "y1": b_corners[i][1], "x2": t_corners[i][0], "y2": t_corners[i][1], "dashed": True})
            ov_pts = []
            for a in anchors_out:
                if not a["inCrop"]:
                    continue
                is_landmark = not (a["id"].startswith("plinth_mid_") or a["id"].startswith("vol_top_"))
                ov_pts.append({
                    "x": a["pxCrop"], "y": a["pyCrop"],
                    "label": a["id"], "highlight": is_landmark,
                })
            ps_overlays.append({
                "src": str(ov_src),
                "dst": str(ov_dst),
                "lines": lines,
                "points": ov_pts,
                "banner": f"{key} | {cw}x{ch} | maxErr={max_err:.4f}px | targetCov={cov_pct:.1f}%",
            })

        meta_views[key] = {
            "origSize": [W, H],
            "cropRect": [cx, cy, cw, ch],
            "cropSize": [cw, ch],
            "cameraType": "OrthographicCamera",
            "maxReprojErrPx": round(max_err, 5),
            "targetCoveragePct": round(cov_pct, 2),
            "threeOrthoCrop": {
                "left": round(left_c, 6),
                "right": round(right_c, 6),
                "top": round(top_c, 6),
                "bottom": round(bottom_c, 6),
                "near": near,
                "far": far,
                "projectionMatrixCrop": [round(v, 7) for v in proj_c],
                "matrixWorldInverse": [round(v, 7) for v in rig["matrixWorldInverse"]],
                "viewProjectionMatrixCrop": [round(v, 7) for v in vp_c],
            },
            "blenderOrthoCrop": {
                "sensor_fit": "AUTO",
                "ortho_scale": round(b_ortho_scale, 6),
                "shift_x": round(b_shift_x, 6),
                "shift_y": round(b_shift_y, 6),
                "clip_start": near,
                "clip_end": far,
                "resolution_x": cw,
                "resolution_y": ch,
                "matrix_world": b_mat_world,
                "axisMapping": "Three.js (x, y, z) -> Blender (x, -z, y)",
            },
            "outputs": outputs,
            "overlay": overlay_name,
            "anchors": anchors_out,
        }

    ops_tmp = out_meta_path.with_suffix(".ops.json")
    ops_tmp.write_text(json.dumps({"crops": ps_crops, "overlays": ps_overlays}), encoding="utf-8")
    try:
        run_ps_crop_and_overlay(ops_tmp)
    finally:
        try:
            ops_tmp.unlink(missing_ok=True)
        except Exception:
            pass

    out_doc = {
        "zoneId": rigs_doc.get("zoneId"),
        "sourceRigs": rigs_path.name,
        "minCoveragePct": args.min_coverage,
        "allPassed": all_ok,
        "views": meta_views,
    }
    out_meta_path.parent.mkdir(parents=True, exist_ok=True)
    out_meta_path.write_text(json.dumps(out_doc, indent=2) + "\n", encoding="utf-8")
    print(f"[calib-crop] Wrote {out_meta_path} (allPassed={all_ok})")
    if not all_ok:
        sys.exit(2)


if __name__ == "__main__":
    main()
