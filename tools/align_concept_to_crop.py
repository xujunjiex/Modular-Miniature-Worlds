#!/usr/bin/env python3
"""
tools/align_concept_to_crop.py — Sub-Pixel Concept-to-Calibrated-Crop Registration (Blender Python)
===================================================================================================
Runs inside headless Blender 5.3.1 (Python 3.13 + numpy, zero external pip packages!).

Solves the aspect-ratio / framing drift between exact calibrated crops (`crop_meta.json`, e.g.
780x414) and AI-generated concept images (e.g. 1344x756) by optimizing a 2D anisotropic affine
scale+translation `(sx, sy, tx, ty)` strictly on the UNCHANGED Zone 06 bottom anchor strip using
3-stage coarse-to-fine Normalized Cross-Correlation (NCC) on luminance + Sobel edge magnitude.

Warps the generated concept images cleanly at `2x` calibrated resolution onto the exact pixel grid
of `crop_meta.json`, saves `concept_align_meta.json`, and renders diagnostic cyan-wireframe +
magenta-crosshair reprojection proof overlays (`calib_concept_align_view{1,2}.png`).

Usage:
  "D:/ruanjian/STEAM/steamapps/common/Blender/blender.exe" -b --python tools/align_concept_to_crop.py -- \
    --crop-meta zones/11_north_bridge_bank/design/crop_meta.json \
    --dir zones/11_north_bridge_bank/design \
    --scale 2
"""
import argparse
import json
import math
import os
import subprocess
import sys
from pathlib import Path
import numpy as np
import bpy


def load_img_topdown_rgb(path: Path) -> np.ndarray:
    """Load image via Blender into top-down (H, W, 3) float32 sRGB-approx [0, 1]."""
    img = bpy.data.images.load(str(path), check_existing=False)
    w, h = img.size[0], img.size[1]
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    rgba = arr.reshape(h, w, 4)
    # Blender image.pixels is bottom-up; flip vertically to standard top-down image coords
    rgb = np.flipud(rgba[:, :, :3]).copy()
    return rgb


def save_rgb_png(rgb: np.ndarray, path: Path):
    """Save top-down (H, W, 3) float32 [0, 1] array as lossless PNG via Blender."""
    h, w, _ = rgb.shape
    out = bpy.data.images.new(name="_tmp_save", width=w, height=h, alpha=False, float_buffer=False)
    # Flip back to Blender bottom-up RGBA
    flipped = np.flipud(np.clip(rgb, 0.0, 1.0))
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = flipped
    out.pixels.foreach_set(rgba.ravel())
    out.filepath_raw = str(path)
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)


def sample_bilinear(img: np.ndarray, xs: np.ndarray, ys: np.ndarray) -> np.ndarray:
    """Bilinear sample top-down (H, W, C) image at float coords (xs, ys)."""
    h, w = img.shape[:2]
    x0 = np.floor(xs).astype(np.int32)
    y0 = np.floor(ys).astype(np.int32)
    fx = (xs - x0).astype(np.float32)
    fy = (ys - y0).astype(np.float32)
    x0c = np.clip(x0, 0, w - 1)
    x1c = np.clip(x0 + 1, 0, w - 1)
    y0c = np.clip(y0, 0, h - 1)
    y1c = np.clip(y0 + 1, 0, h - 1)
    if img.ndim == 2:
        v00 = img[y0c, x0c]
        v10 = img[y0c, x1c]
        v01 = img[y1c, x0c]
        v11 = img[y1c, x1c]
        return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy
    v00 = img[y0c, x0c]
    v10 = img[y0c, x1c]
    v01 = img[y1c, x0c]
    v11 = img[y1c, x1c]
    fx = fx[..., None]
    fy = fy[..., None]
    return (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy


def compute_edge_feature(rgb: np.ndarray) -> np.ndarray:
    """Combined luminance + Sobel edge magnitude feature for robust cross-style NCC."""
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    p = np.pad(lum, 1, mode="edge")
    gx = (p[:-2, 2:] + 2 * p[1:-1, 2:] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[1:-1, :-2] + p[2:, :-2])
    gy = (p[2:, :-2] + 2 * p[2:, 1:-1] + p[2:, 2:]) - (p[:-2, :-2] + 2 * p[:-2, 1:-1] + p[:-2, 2:])
    edge = np.sqrt(gx * gx + gy * gy)
    lum_n = (lum - lum.mean()) / max(float(lum.std()), 1e-5)
    edge_n = (edge - edge.mean()) / max(float(edge.std()), 1e-5)
    return (0.45 * lum_n + 0.55 * edge_n).astype(np.float32)


def mat4_proj_point(m, xyz):
    x, y, z = xyz
    rx = m[0] * x + m[4] * y + m[8] * z + m[12]
    ry = m[1] * x + m[5] * y + m[9] * z + m[13]
    rz = m[2] * x + m[6] * y + m[10] * z + m[14]
    rw = m[3] * x + m[7] * y + m[11] * z + m[15]
    if abs(rw) < 1e-12:
        rw = 1e-12
    return (rx / rw, ry / rw, rz / rw)


def align_pair(ref_rgb: np.ndarray, con_rgb: np.ndarray, mask_y0_frac: float, mask_y1_frac: float, label: str):
    """
    Find (sx, sy, tx, ty) mapping ref pixel (xr, yr) -> concept pixel (xc = sx*xr + tx, yc = sy*yr + ty)
    maximizing NCC on the unchanged Zone 06 bottom anchor strip.
    """
    rh, rw = ref_rgb.shape[:2]
    ch, cw = con_rgb.shape[:2]
    ref_f = compute_edge_feature(ref_rgb)
    con_f = compute_edge_feature(con_rgb)

    # Subsample grid inside anchor strip for ultra-fast, rock-solid coarse-to-fine NCC
    step = 3
    xs_1d = np.arange(int(rw * 0.04), int(rw * 0.96), step, dtype=np.float32)
    ys_1d = np.arange(int(rh * mask_y0_frac), int(rh * mask_y1_frac), step, dtype=np.float32)
    xg, yg = np.meshgrid(xs_1d, ys_1d)
    r_patch = ref_f[yg.astype(np.int32), xg.astype(np.int32)]
    r_zero = r_patch - r_patch.mean()
    r_norm = float(np.sqrt(np.sum(r_zero * r_zero))) + 1e-6

    def score(sx, sy, tx, ty):
        xc = sx * xg + tx
        yc = sy * yg + ty
        valid = (xc >= 1.0) & (xc <= cw - 2.0) & (yc >= 1.0) & (yc <= ch - 2.0)
        if valid.mean() < 0.72:
            return -1.0
        c_patch = sample_bilinear(con_f, xc, yc)
        c_m = c_patch[valid]
        r_m = r_zero[valid]
        c_z = c_m - c_m.mean()
        denom = math.sqrt(float(np.sum(c_z * c_z)) * float(np.sum(r_m * r_m))) + 1e-6
        return float(np.sum(c_z * r_m)) / denom

    base_sx = cw / float(rw)
    base_sy = ch / float(rh)

    # Stage 1: Coarse search (anisotropic scale ±14%, translation ±120px)
    best = (-2.0, base_sx, base_sy, 0.0, 0.0)
    for dsx in np.linspace(-0.14, 0.14, 9):
        sx = base_sx * (1.0 + dsx)
        for dsy in np.linspace(-0.14, 0.14, 9):
            sy = base_sy * (1.0 + dsy)
            # Center translation around keeping image centered
            tx0 = (cw - rw * sx) * 0.5
            ty0 = ch - rh * sy  # Bottom-anchor bias (Zone 06 sits at the bottom!)
            for dty in np.linspace(-100.0, 100.0, 11):
                for dtx in np.linspace(-90.0, 90.0, 9):
                    sc = score(sx, sy, tx0 + dtx, ty0 + dty)
                    if sc > best[0]:
                        best = (sc, float(sx), float(sy), float(tx0 + dtx), float(ty0 + dty))

    # Stage 2: Medium refinement
    _, sx_b, sy_b, tx_b, ty_b = best
    for dsx in np.linspace(-0.035, 0.035, 9):
        for dsy in np.linspace(-0.035, 0.035, 9):
            sx = sx_b * (1.0 + dsx)
            sy = sy_b * (1.0 + dsy)
            for dtx in np.linspace(-20.0, 20.0, 9):
                for dty in np.linspace(-20.0, 20.0, 9):
                    sc = score(sx, sy, tx_b + dtx, ty_b + dty)
                    if sc > best[0]:
                        best = (sc, float(sx), float(sy), float(tx_b + dtx), float(ty_b + dty))

    # Stage 3: Fine sub-pixel refinement (full dense patch inside anchor strip)
    _, sx_b, sy_b, tx_b, ty_b = best
    for rad_s, rad_t in ((0.008, 4.0), (0.0025, 1.25), (0.0008, 0.35)):
        improved = True
        while improved:
            improved = False
            for idx, delta in ((1, sx_b * rad_s), (1, -sx_b * rad_s), (2, sy_b * rad_s), (2, -sy_b * rad_s),
                               (3, rad_t), (3, -rad_t), (4, rad_t), (4, -rad_t)):
                cand = [best[0], sx_b, sy_b, tx_b, ty_b]
                cand[idx] += delta
                sc = score(cand[1], cand[2], cand[3], cand[4])
                if sc > best[0] + 1e-5:
                    best = (sc, cand[1], cand[2], cand[3], cand[4])
                    _, sx_b, sy_b, tx_b, ty_b = best
                    improved = True

    ncc, sx, sy, tx, ty = best
    print(f"[align] {label}: NCC={ncc:.4f} | sx={sx:.5f} (base {base_sx:.5f}), sy={sy:.5f} (base {base_sy:.5f}), tx={tx:.2f}px, ty={ty:.2f}px")
    return {"ncc": round(ncc, 5), "sx": round(sx, 6), "sy": round(sy, 6), "tx": round(tx, 4), "ty": round(ty, 4)}


def warp_concept(con_rgb: np.ndarray, ref_w: int, ref_h: int, params: dict, out_scale: int = 2) -> np.ndarray:
    """Warp concept image onto exact calibrated (ref_w*out_scale, ref_h*out_scale) grid."""
    ow, oh = ref_w * out_scale, ref_h * out_scale
    ch, cw = con_rgb.shape[:2]
    # Map output pixel (xo, yo) -> ref pixel (xr = (xo + 0.5)/scale - 0.5, ...) -> concept pixel
    xs = (np.arange(ow, dtype=np.float32) + 0.5) / out_scale - 0.5
    ys = (np.arange(oh, dtype=np.float32) + 0.5) / out_scale - 0.5
    xg, yg = np.meshgrid(xs, ys)
    xc = params["sx"] * xg + params["tx"]
    yc = params["sy"] * yg + params["ty"]

    # Fill out-of-bounds pixels with clean sky background sampled from top-left corner median
    sky_patch = con_rgb[:24, :24, :].reshape(-1, 3)
    sky_rgb = np.median(sky_patch, axis=0).astype(np.float32)
    warped = sample_bilinear(con_rgb, xc, yc)
    oob = (xc < 0.0) | (xc > cw - 1.0) | (yc < 0.0) | (yc > ch - 1.0)
    warped[oob] = sky_rgb
    return warped


def draw_overlays_ps(overlays, tmp_dir: Path):
    ops_path = tmp_dir / "_align_overlays.ops.json"
    ps_path = tmp_dir / "_align_overlays.ps1"
    ps_code = r"""
param([string]$OpsPath)
Add-Type -AssemblyName System.Drawing
$ops = Get-Content -LiteralPath $OpsPath -Raw -Encoding UTF8 | ConvertFrom-Json
foreach ($ov in $ops.overlays) {
  $bmp = New-Object System.Drawing.Bitmap($ov.src)
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $cyanPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(245, 0, 235, 255), 3.0)
  $cyanDash = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(190, 0, 210, 240), 2.0)
  $cyanDash.DashStyle = [System.Drawing.Drawing2D.DashStyle]::Dash
  $magPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(255, 255, 40, 175), 2.8)
  $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(190, 10, 14, 24))
  $txtBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
  $font = New-Object System.Drawing.Font("Consolas", 13, [System.Drawing.FontStyle]::Bold)
  foreach ($ln in $ov.lines) {
    $pen = if ($ln.dashed) { $cyanDash } else { $cyanPen }
    $g.DrawLine($pen, [float]$ln.x1, [float]$ln.y1, [float]$ln.x2, [float]$ln.y2)
  }
  foreach ($pt in $ov.points) {
    $px = [float]$pt.x; $py = [float]$pt.y
    $g.DrawLine($magPen, $px - 14, $py, $px + 14, $py)
    $g.DrawLine($magPen, $px, $py - 14, $px, $py + 14)
    $g.DrawEllipse($magPen, $px - 7, $py - 7, 14, 14)
    $sz = $g.MeasureString($pt.label, $font)
    $lx = [Math]::Min([Math]::Max(4, $px + 10), $bmp.Width - $sz.Width - 6)
    $ly = [Math]::Min([Math]::Max(4, $py - $sz.Height - 4), $bmp.Height - $sz.Height - 4)
    $g.FillRectangle($bgBrush, $lx - 3, $ly - 2, $sz.Width + 6, $sz.Height + 4)
    $g.DrawString($pt.label, $font, $txtBrush, $lx, $ly)
  }
  if ($ov.banner) {
    $hFont = New-Object System.Drawing.Font("Consolas", 16, [System.Drawing.FontStyle]::Bold)
    $hSz = $g.MeasureString($ov.banner, $hFont)
    $g.FillRectangle($bgBrush, 14, 14, $hSz.Width + 22, $hSz.Height + 12)
    $g.DrawString($ov.banner, $hFont, $txtBrush, 25, 20)
    $hFont.Dispose()
  }
  $g.Dispose()
  $bmp.Save($ov.dst, [System.Drawing.Imaging.ImageFormat]::Png)
  $bmp.Dispose()
}
"""
    ops_path.write_text(json.dumps({"overlays": overlays}), encoding="utf-8")
    ps_path.write_text(ps_code, encoding="utf-8")
    try:
        res = subprocess.run(
            ["powershell.exe", "-NoProfile", "-ExecutionPolicy", "Bypass", "-File", str(ps_path), "-OpsPath", str(ops_path)],
            capture_output=True, text=True, check=False,
        )
        if res.returncode != 0:
            raise RuntimeError(f"Overlay draw failed: {res.stderr or res.stdout}")
    finally:
        for p in (ops_path, ps_path):
            try:
                p.unlink(missing_ok=True)
            except Exception:
                pass


def build_overlay_spec(view_meta: dict, src_png: Path, dst_png: Path, out_scale: int, label: str, plinth: dict):
    cw, ch = view_meta["cropSize"][0] * out_scale, view_meta["cropSize"][1] * out_scale
    vp = view_meta["threeOrthoCrop"]["viewProjectionMatrixCrop"]
    lines = []
    if plinth:
        top_y = float(plinth["baseY"]) + float(plinth["plinthH"])
        grow_y = 4.0
        x0, x1, z0, z1 = float(plinth["x0"]), float(plinth["x1"]), float(plinth["z0"]), float(plinth["z1"])
        def proj2(wxyz):
            nx, ny, _ = mat4_proj_point(vp, wxyz)
            return ((nx * 0.5 + 0.5) * cw, (0.5 - ny * 0.5) * ch)
        b = [proj2((x0, top_y, z1)), proj2((x1, top_y, z1)), proj2((x1, top_y, z0)), proj2((x0, top_y, z0))]
        t = [proj2((x0, grow_y, z1)), proj2((x1, grow_y, z1)), proj2((x1, grow_y, z0)), proj2((x0, grow_y, z0))]
        for i in range(4):
            j = (i + 1) % 4
            lines.append({"x1": b[i][0], "y1": b[i][1], "x2": b[j][0], "y2": b[j][1], "dashed": False})
            lines.append({"x1": t[i][0], "y1": t[i][1], "x2": t[j][0], "y2": t[j][1], "dashed": True})
            lines.append({"x1": b[i][0], "y1": b[i][1], "x2": t[i][0], "y2": t[i][1], "dashed": True})
    pts = []
    for a in view_meta["anchors"]:
        if not a["inCrop"]:
            continue
        if a["id"].startswith("plinth_mid_") or a["id"].startswith("vol_top_"):
            continue
        pts.append({"x": a["pxCrop"] * out_scale, "y": a["pyCrop"] * out_scale, "label": a["id"]})
    return {"src": str(src_png), "dst": str(dst_png), "lines": lines, "points": pts, "banner": label}


def main():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    ap = argparse.ArgumentParser()
    ap.add_argument("--crop-meta", required=True)
    ap.add_argument("--dir", required=True)
    ap.add_argument("--scale", type=int, default=2)
    args = ap.parse_args(argv)

    work = Path(args.dir).resolve()
    cm_path = Path(args.crop_meta).resolve()
    cm = json.loads(cm_path.read_text(encoding="utf-8"))
    rigs_doc = json.loads((work / cm["sourceRigs"]).read_text(encoding="utf-8"))
    plinth = rigs_doc.get("plinthBox")
    sc = args.scale

    results = {}
    overlays = []

    # --- View 1 (Hero 3/4: wet + dry both aligned using the dry-anchor fit!) ---
    v1_meta = cm["views"]["surroundings_view1_hero34"]
    ref1 = load_img_topdown_rgb(work / "input_crop_dry_view1.png")
    con1_dry = load_img_topdown_rgb(work / "concept_dry_bare_view1.jpg")
    con1_hero = load_img_topdown_rgb(work / "concept_ref_view1_hero.jpg")
    p1 = align_pair(ref1, con1_dry, 0.72, 0.99, "View1_dry_vs_input_crop_dry")
    assert p1["ncc"] >= 0.45, f"View 1 alignment NCC too low: {p1['ncc']}"

    w1_dry = warp_concept(con1_dry, v1_meta["cropSize"][0], v1_meta["cropSize"][1], p1, sc)
    w1_hero = warp_concept(con1_hero, v1_meta["cropSize"][0], v1_meta["cropSize"][1], p1, sc)
    save_rgb_png(w1_dry, work / "concept_dry_bare_view1_aligned.png")
    save_rgb_png(w1_hero, work / "concept_ref_view1_hero_aligned.png")
    overlays.append(build_overlay_spec(
        v1_meta,
        work / "concept_dry_bare_view1_aligned.png",
        work / "calib_concept_align_view1.png",
        sc,
        f"View1 Aligned {v1_meta['cropSize'][0]*sc}x{v1_meta['cropSize'][1]*sc} | NCC={p1['ncc']:.3f} | 3D Wireframe Check",
        plinth,
    ))
    results["surroundings_view1_hero34"] = {
        "alignParams": p1,
        "alignedSize": [v1_meta["cropSize"][0] * sc, v1_meta["cropSize"][1] * sc],
        "alignedFiles": ["concept_dry_bare_view1_aligned.png", "concept_ref_view1_hero_aligned.png"],
        "overlay": "calib_concept_align_view1.png",
        "anchors": [{**a, "pxAligned": round(a["pxCrop"] * sc, 3), "pyAligned": round(a["pyCrop"] * sc, 3)} for a in v1_meta["anchors"]],
    }

    # --- View 2 (Top-Down dry blueprint) ---
    v2_meta = cm["views"]["surroundings_view2_topdown"]
    ref2 = load_img_topdown_rgb(work / "input_crop_dry_view2.png")
    con2_dry = load_img_topdown_rgb(work / "concept_dry_bare_view2_topdown.jpg")
    p2 = align_pair(ref2, con2_dry, 0.72, 0.99, "View2_dry_vs_input_crop_dry")
    assert p2["ncc"] >= 0.45, f"View 2 alignment NCC too low: {p2['ncc']}"

    w2_dry = warp_concept(con2_dry, v2_meta["cropSize"][0], v2_meta["cropSize"][1], p2, sc)
    save_rgb_png(w2_dry, work / "concept_dry_bare_view2_aligned.png")
    overlays.append(build_overlay_spec(
        v2_meta,
        work / "concept_dry_bare_view2_aligned.png",
        work / "calib_concept_align_view2.png",
        sc,
        f"View2 Aligned {v2_meta['cropSize'][0]*sc}x{v2_meta['cropSize'][1]*sc} | NCC={p2['ncc']:.3f} | 3D Wireframe Check",
        plinth,
    ))
    results["surroundings_view2_topdown"] = {
        "alignParams": p2,
        "alignedSize": [v2_meta["cropSize"][0] * sc, v2_meta["cropSize"][1] * sc],
        "alignedFiles": ["concept_dry_bare_view2_aligned.png"],
        "overlay": "calib_concept_align_view2.png",
        "anchors": [{**a, "pxAligned": round(a["pxCrop"] * sc, 3), "pyAligned": round(a["pyCrop"] * sc, 3)} for a in v2_meta["anchors"]],
    }

    draw_overlays_ps(overlays, work)

    out_meta = {
        "zoneId": cm.get("zoneId"),
        "scale": sc,
        "views": results,
    }
    meta_path = work / "concept_align_meta.json"
    meta_path.write_text(json.dumps(out_meta, indent=2) + "\n", encoding="utf-8")
    print(f"[align] Wrote {meta_path} and proof overlays successfully!")


if __name__ == "__main__":
    main()
