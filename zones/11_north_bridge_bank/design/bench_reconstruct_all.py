"""
zones/11_north_bridge_bank/design/bench_reconstruct_all.py
==========================================================
Calibrated 3D Terrain Reconstruction Benchmark for Zone 11 (`11_north_bridge_bank`)
inside Blender 5.3.1 (zero external pip deps, zero hand-written smoothstep hills!):

  - Route A  (`routeA_da2_ray`)      : DepthAnythingV2 16-bit View 1 -> RANSAC metric depth fit vs
                                       80k Zone 06 GT pixels -> exact orthographic ray backprojection
                                       + View 2 nadir occlusion fill.
  - Route A2 (`routeA2_da2_nadir`)   : DepthAnythingV2 16-bit View 2 pure 90° nadir -> RANSAC fit vs
                                       Zone 06 GT depth -> direct heightfield.
  - Route B  (`routeB_vggt_umeyama`) : VGGT-Omega pointcloud -> camera-frame pixel correspondence ->
                                       RANSAC Umeyama 3D similarity transform (s, R, t) to Zone 06 GT.
  - Route C  (`routeC_trellis`)      : TRELLIS.2 solid GLB mesh (if downloaded) aligned to 06+11 box.

All routes render from identical cameras inside `zone11_calibrated_rig.blend` with Zone 06 visible:
  - <route>_cam1.png         (exact calibrated Cam_View1_Calibrated)
  - <route>_cam1_diff.png    (50% silhouette/color overlay onto concept_dry_bare_view1_aligned.png)
  - <route>_cam3_north.png   (north-looking-south back view)
  - <route>_cam4_oblique.png (elevated ENE oblique 3D relief + seam view)
"""
import collections
import json
import math
import struct
import zlib
from pathlib import Path
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix

WORK = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\design")
BENCH = WORK / "bench"
RIG_BLEND = WORK / "zone11_calibrated_rig.blend"
SEAM_JSON = WORK / "seam_profile.json"
IMG_V1 = WORK / "concept_dry_bare_view1_aligned.png"
IMG_V2 = WORK / "concept_dry_bare_view2_aligned.png"
OUT_BLEND = BENCH / "zone11_benchmark_compare.blend"

X0, X1 = -19.25, 35.50
Z0, Z1 = -58.75, -34.75
PLINTH_TOP_Y = -4.40
NX, NZ = 220, 96  # dx ~ 0.25m, dz ~ 0.25m (matches Zone 06/09/10 city grid density!)


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0 if abs(e1 - e0) > 1e-8 else 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def t2b(x, y, z):
    return Vector((float(x), -float(z), float(y)))


def srgb_to_lin(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


# ---------------------------------------------------------------------------
# Pure-stdlib true 16-bit / 8-bit PNG reader (preserves full 16-bit DA2 depth!)
# ---------------------------------------------------------------------------
def read_png_raw(path: Path) -> np.ndarray:
    raw = path.read_bytes()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n", f"Not a PNG: {path}"
    pos = 8
    idat = bytearray()
    w = h = bd = ct = 0
    while pos < len(raw):
        clen = struct.unpack_from(">I", raw, pos)[0]
        ctype = raw[pos + 4 : pos + 8]
        cdata = raw[pos + 8 : pos + 8 + clen]
        pos += 12 + clen
        if ctype == b"IHDR":
            w, h, bd, ct, comp, filt, interl = struct.unpack(">IIBBBBB", cdata)
            assert comp == 0 and filt == 0 and interl == 0, f"Unsupported PNG mode: bd={bd} ct={ct} interl={interl}"
        elif ctype == b"IDAT":
            idat.extend(cdata)
        elif ctype == b"IEND":
            break
    ch_map = {0: 1, 2: 3, 4: 2, 6: 4}
    ch = ch_map[ct]
    bps = bd // 8
    bpp = ch * bps
    stride = w * bpp
    decomp = zlib.decompress(bytes(idat))
    out = np.empty((h, stride), dtype=np.uint8)
    src = 0
    for row in range(h):
        ftype = decomp[src]
        src += 1
        cur = np.frombuffer(decomp, dtype=np.uint8, count=stride, offset=src).copy()
        src += stride
        prev = out[row - 1] if row > 0 else np.zeros(stride, dtype=np.uint8)
        if ftype == 1:  # Sub
            for i in range(bpp, stride):
                cur[i] = (int(cur[i]) + int(cur[i - bpp])) & 0xFF
        elif ftype == 2:  # Up
            cur = ((cur.astype(np.int32) + prev.astype(np.int32)) & 0xFF).astype(np.uint8)
        elif ftype == 3:  # Average
            for i in range(stride):
                a = int(cur[i - bpp]) if i >= bpp else 0
                b = int(prev[i])
                cur[i] = (int(cur[i]) + ((a + b) >> 1)) & 0xFF
        elif ftype == 4:  # Paeth
            for i in range(stride):
                a = int(cur[i - bpp]) if i >= bpp else 0
                b = int(prev[i])
                c = int(prev[i - bpp]) if i >= bpp else 0
                p = a + b - c
                pa, pb, pc = abs(p - a), abs(p - b), abs(p - c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                cur[i] = (int(cur[i]) + pr) & 0xFF
        out[row] = cur
    if bd == 16:
        buf = np.ascontiguousarray(out).tobytes()
        arr = np.frombuffer(buf, dtype=">u2").astype(np.float32).reshape(h, w, ch)
        return arr[:, :, 0] if ch == 1 else arr[:, :, :3].mean(axis=2)
    else:
        arr = out.reshape(h, w, ch).astype(np.float32)
        return arr[:, :, 0] if ch == 1 else arr[:, :, :3].mean(axis=2)


def load_rgb_topdown(path: Path) -> np.ndarray:
    img = bpy.data.images.load(str(path), check_existing=False)
    w, h = img.size[0], img.size[1]
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    return np.flipud(arr.reshape(h, w, 4)[:, :, :3]).copy()


def resize_bilinear(arr: np.ndarray, out_h: int, out_w: int) -> np.ndarray:
    h, w = arr.shape[:2]
    if h == out_h and w == out_w:
        return arr.copy()
    ys = (np.arange(out_h, dtype=np.float32) + 0.5) * (h / out_h) - 0.5
    xs = (np.arange(out_w, dtype=np.float32) + 0.5) * (w / out_w) - 0.5
    x0 = np.clip(np.floor(xs).astype(np.int32), 0, w - 1)
    x1 = np.clip(x0 + 1, 0, w - 1)
    y0 = np.clip(np.floor(ys).astype(np.int32), 0, h - 1)
    y1 = np.clip(y0 + 1, 0, h - 1)
    fx = np.clip(xs - x0, 0.0, 1.0)[None, :]
    fy = np.clip(ys - y0, 0.0, 1.0)[:, None]
    if arr.ndim == 3:
        fx = fx[..., None]; fy = fy[..., None]
    v00 = arr[y0[:, None], x0[None, :]]
    v10 = arr[y0[:, None], x1[None, :]]
    v01 = arr[y1[:, None], x0[None, :]]
    v11 = arr[y1[:, None], x1[None, :]]
    return ((v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy).astype(np.float32)


def compute_sky_mask(rgb: np.ndarray, tol: float = 0.14) -> np.ndarray:
    """BFS flood-fill from top border matching uniform pale-blue sky color."""
    h, w, _ = rgb.shape
    corner = np.concatenate([rgb[:16, :16].reshape(-1, 3), rgb[:16, -16:].reshape(-1, 3)], axis=0)
    sky_col = np.median(corner, axis=0)
    dist = np.linalg.norm(rgb - sky_col[None, None, :], axis=2)
    cand = dist < tol
    sky = np.zeros((h, w), dtype=bool)
    q = collections.deque()
    for x in range(w):
        if cand[0, x]:
            sky[0, x] = True; q.append((0, x))
    for y in range(h // 2):
        for x in (0, w - 1):
            if cand[y, x] and not sky[y, x]:
                sky[y, x] = True; q.append((y, x))
    while q:
        cy, cx = q.popleft()
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            ny, nx = cy + dy, cx + dx
            if 0 <= ny < h and 0 <= nx < w and not sky[ny, nx] and cand[ny, nx]:
                sky[ny, nx] = True
                q.append((ny, nx))
    # Clean sky-fringe dilation (erode foreground by 3px so ZERO pale-blue anti-aliased edge leaks onto north rim!)
    sky_dil = sky.copy()
    for _ in range(3):
        p = np.pad(sky_dil, 1, mode="constant", constant_values=True)
        sky_dil = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:] | sky_dil
    # Also reject any dark/black ink border pixels adjacent to sky (outer cartoon outline)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    sky_dil2 = sky_dil.copy()
    p = np.pad(sky_dil, 1, mode="constant", constant_values=True)
    near_sky = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    sky_dil2 |= (near_sky & (lum < 0.28))
    return sky_dil2


def load_seam_y_array():
    sp = json.loads(SEAM_JSON.read_text(encoding="utf-8"))
    pts = sorted(sp["samples"], key=lambda s: s["x"])
    px = np.array([s["x"] for s in pts], dtype=np.float32)
    py = np.array([s["y"] for s in pts], dtype=np.float32)
    xs = np.linspace(X0, X1, NX + 1, dtype=np.float32)
    return np.interp(xs, px, py).astype(np.float32)


def ransac_fit_depth(disp: np.ndarray, gt_d: np.ndarray, seed: int = 42):
    """Fit BOTH linear d = a*disp + b AND inverse d = a/(disp + c) + b via RANSAC; return best."""
    # Subsample up to 6000 GT points for blazing speed
    rng = np.random.default_rng(seed)
    n = len(disp)
    if n > 6000:
        idx = rng.choice(n, 6000, replace=False)
        d_s, g_s = disp[idx], gt_d[idx]
    else:
        d_s, g_s = disp, gt_d

    # Normalize disparity to [0, 1]
    dmin, dmax = float(np.percentile(d_s, 1)), float(np.percentile(d_s, 99))
    dn = (disp - dmin) / max(dmax - dmin, 1e-5)
    dn_s = (d_s - dmin) / max(dmax - dmin, 1e-5)

    # 1) Linear fit via RANSAC
    best_lin = (1e9, 0.0, 0.0, None)
    for _ in range(300):
        i0, i1 = rng.choice(len(dn_s), 2, replace=False)
        if abs(dn_s[i1] - dn_s[i0]) < 0.05:
            continue
        a = (g_s[i1] - g_s[i0]) / (dn_s[i1] - dn_s[i0])
        b = g_s[i0] - a * dn_s[i0]
        err = np.abs(a * dn_s + b - g_s)
        inl = err < 1.2
        if inl.sum() > 20:
            rmse = float(np.sqrt(np.mean((a * dn_s[inl] + b - g_s[inl]) ** 2)))
            score = rmse - 0.002 * inl.sum()
            if best_lin[3] is None or inl.sum() > best_lin[3].sum() + 30 or (abs(inl.sum() - best_lin[3].sum()) <= 30 and score < best_lin[0]):
                best_lin = (score, float(a), float(b), inl)
    # Least-squares refit on linear inliers
    inl_l = best_lin[3]
    A = np.stack([dn_s[inl_l], np.ones(inl_l.sum())], axis=1)
    a_l, b_l = np.linalg.lstsq(A, g_s[inl_l], rcond=None)[0]
    rmse_l = float(np.sqrt(np.mean((a_l * dn + b_l - gt_d) ** 2)))
    rmse_l_inl = float(np.sqrt(np.mean((a_l * dn_s[inl_l] + b_l - g_s[inl_l]) ** 2)))

    # 2) Affine inverse-depth fit: d = a / (dn + c) + b (grid over c)
    best_inv = (1e9, 0.0, 0.0, 1.0, None)
    for c_val in (0.25, 0.5, 0.85, 1.3, 2.0, 3.5):
        u_s = 1.0 / np.clip(dn_s + c_val, 0.05, 100.0)
        u_all = 1.0 / np.clip(dn + c_val, 0.05, 100.0)
        Au = np.stack([u_s, np.ones_like(u_s)], axis=1)
        ai, bi = np.linalg.lstsq(Au, g_s, rcond=None)[0]
        # 2-pass robust trim
        for _ in range(2):
            e = np.abs(ai * u_s + bi - g_s)
            keep = e < max(1.0, float(np.percentile(e, 85)))
            Au2 = np.stack([u_s[keep], np.ones(keep.sum())], axis=1)
            ai, bi = np.linalg.lstsq(Au2, g_s[keep], rcond=None)[0]
        rmse_i = float(np.sqrt(np.mean((ai * u_all + bi - gt_d) ** 2)))
        if rmse_i < best_inv[0]:
            best_inv = (rmse_i, float(ai), float(bi), float(c_val), keep)

    if best_inv[0] < rmse_l - 0.05:
        rmse_i, ai, bi, ci, keep_i = best_inv
        def pred_fn(raw_d):
            d_norm = (raw_d - dmin) / max(dmax - dmin, 1e-5)
            return ai / np.clip(d_norm + ci, 0.05, 100.0) + bi
        return pred_fn, {"mode": "inverse", "rmseAllM": round(rmse_i, 3), "inlierPct": round(100.0 * keep_i.mean(), 1), "c": ci}
    else:
        def pred_fn(raw_d):
            d_norm = (raw_d - dmin) / max(dmax - dmin, 1e-5)
            return a_l * d_norm + b_l
        return pred_fn, {"mode": "linear", "rmseAllM": round(rmse_l, 3), "rmseInlM": round(rmse_l_inl, 3), "inlierPct": round(100.0 * inl_l.mean(), 1)}


def rasterize_points_to_grid(pts_xyz: np.ndarray, cols_rgb: np.ndarray, fallback_h: np.ndarray = None, fallback_c: np.ndarray = None):
    """Rasterize Three.js Y-up (X, Y, Z) points strictly inside Zone 11 bounds onto (NZ+1, NX+1)."""
    x, y, z = pts_xyz[:, 0], pts_xyz[:, 1], pts_xyz[:, 2]
    keep = (x >= X0 - 0.25) & (x <= X1 + 0.25) & (z >= Z0 - 0.25) & (z <= Z1 + 0.25) & (y >= -5.5) & (y <= 14.0)
    x, y, z, c = x[keep], y[keep], z[keep], cols_rgb[keep]
    gx = np.clip(np.round((x - X0) / (X1 - X0) * NX).astype(np.int32), 0, NX)
    gz = np.clip(np.round((z - Z0) / (Z1 - Z0) * NZ).astype(np.int32), 0, NZ)

    sy = np.zeros((NZ + 1, NX + 1), dtype=np.float64)
    sc = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float64)
    sn = np.zeros((NZ + 1, NX + 1), dtype=np.int32)
    np.add.at(sy, (gz, gx), y)
    for ch in range(3):
        np.add.at(sc[:, :, ch], (gz, gx), c[:, ch])
    np.add.at(sn, (gz, gx), 1)

    valid = sn > 0
    cov_pct = float(100.0 * valid.mean())
    H = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    C = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float32)
    H[valid] = (sy[valid] / sn[valid]).astype(np.float32)
    for ch in range(3):
        C[:, :, ch][valid] = (sc[:, :, ch][valid] / sn[valid]).astype(np.float32)

    if fallback_h is not None:
        # Smoothly anchor fallback offset using boundary overlap mean diff!
        diff_vals = H[valid] - fallback_h[valid]
        offset = float(np.median(diff_vals)) if diff_vals.size > 10 else 0.0
        fb_adj = fallback_h + offset
        miss = ~valid
        H[miss] = fb_adj[miss]
        if fallback_c is not None:
            C[miss] = fallback_c[miss]
        filled = np.ones_like(valid)
    else:
        filled = valid.copy()

    # Iterative neighbor diffusion for remaining occlusion holes
    for _ in range(45):
        if filled.all():
            break
        miss = ~filled
        ah = np.zeros_like(H); ac = np.zeros_like(C); cnt = np.zeros_like(sn)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            syy = slice(max(0, dy), NZ + 1 + min(0, dy))
            sxx = slice(max(0, dx), NX + 1 + min(0, dx))
            tyy = slice(max(0, -dy), NZ + 1 + min(0, -dy))
            txx = slice(max(0, -dx), NX + 1 + min(0, -dx))
            m = filled[syy, sxx]
            ah[tyy, txx] += np.where(m, H[syy, sxx], 0.0)
            for ch in range(3):
                ac[tyy, txx, ch] += np.where(m, C[syy, sxx, ch], 0.0)
            cnt[tyy, txx] += m.astype(np.int32)
        upd = miss & (cnt > 0)
        if not upd.any():
            break
        H[upd] = ah[upd] / cnt[upd]
        for ch in range(3):
            C[:, :, ch][upd] = ac[:, :, ch][upd] / cnt[upd]
        filled |= upd

    # Light single-pass bilateral-like outlier cleanup (removes isolated 1-pixel spikes, preserves sharp cliffs!)
    pad = np.pad(H, 1, mode="edge")
    nbrs = np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]], axis=0)
    med = np.median(nbrs, axis=0)
    spike = np.abs(H - med) > 1.2
    H[spike] = med[spike]
    return H, C, cov_pct, valid


def build_terrain_object(name: str, H: np.ndarray, C_srgb: np.ndarray, seam_y: np.ndarray, col_collection):
    """Build Blender terrain mesh (with clean dark-brown cutaway walls) + subtle 3.5m seam stats."""
    raw_dy = np.abs(H[NZ, :] - seam_y)
    raw_max_dy = float(raw_dy.max())
    raw_mean_dy = float(raw_dy.mean())

    # Apply gentle 3.0m Hermite seam blend at z = -34.75 ONLY (keeps interior 100% pure model output!)
    H_w = H.copy()
    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        ds = Z1 - z
        if ds < 3.0:
            w = 1.0 - smoothstep(0.0, 3.0, ds)
            H_w[iz, :] = H[iz, :] * (1.0 - w) + seam_y * w
    H_w = np.clip(H_w, PLINTH_TOP_Y + 0.05, 13.5)

    me = bpy.data.meshes.new(name)
    bm = bmesh.new()
    verts = [[None] * (NX + 1) for _ in range(NZ + 1)]
    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        for ix in range(NX + 1):
            x = X0 + (X1 - X0) * (ix / NX)
            verts[iz][ix] = bm.verts.new(t2b(x, float(H_w[iz, ix]), z))
    for iz in range(NZ):
        for ix in range(NX):
            bm.faces.new((verts[iz][ix], verts[iz + 1][ix], verts[iz + 1][ix + 1], verts[iz][ix + 1]))

    # Add West, North, East matte dark-brown geological cutaway walls down to plinth top (-4.40)
    c_lin = srgb_to_lin(C_srgb)
    c_wall_top = (0.072, 0.044, 0.020)
    c_wall_bot = (0.036, 0.022, 0.011)
    wall_faces_cols = []

    def add_wall(pts, flip=False):
        for i in range(len(pts) - 1):
            ax, ay, az = pts[i]; bx, by, bz = pts[i + 1]
            v0 = bm.verts.new(t2b(ax, ay, az))
            v1 = bm.verts.new(t2b(ax, PLINTH_TOP_Y, az))
            v2 = bm.verts.new(t2b(bx, PLINTH_TOP_Y, bz))
            v3 = bm.verts.new(t2b(bx, by, bz))
            f = bm.faces.new((v0, v3, v2, v1) if flip else (v0, v1, v2, v3))
            wall_faces_cols.append((f, (c_wall_top, c_wall_bot, c_wall_bot, c_wall_top) if not flip else (c_wall_top, c_wall_top, c_wall_bot, c_wall_bot)))

    w_pts = [(X0, float(H_w[iz, 0]), Z0 + (Z1 - Z0) * (iz / NZ)) for iz in range(NZ + 1)]
    n_pts = [(X0 + (X1 - X0) * (ix / NX), float(H_w[0, ix]), Z0) for ix in range(NX + 1)]
    e_pts = [(X1, float(H_w[iz, NX]), Z0 + (Z1 - Z0) * (iz / NZ)) for iz in range(NZ + 1)]
    add_wall(w_pts, flip=False)
    add_wall(n_pts, flip=True)
    add_wall(e_pts, flip=True)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    # Assign corner vertex colors cleanly
    vcol = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    n_top_verts = (NZ + 1) * (NX + 1)
    for poly in me.polygons:
        is_wall = any(me.loops[li].vertex_index >= n_top_verts for li in poly.loop_indices)
        for li in poly.loop_indices:
            vi = me.loops[li].vertex_index
            if is_wall:
                co = me.vertices[vi].co
                t = 1.0 if co.z > PLINTH_TOP_Y + 0.2 else 0.0
                cc = c_wall_top if t > 0.5 else c_wall_bot
                vcol.data[li].color = (cc[0], cc[1], cc[2], 1.0)
            else:
                iz = vi // (NX + 1)
                ix = vi % (NX + 1)
                r, g, b = c_lin[iz, ix]
                vcol.data[li].color = (float(r), float(g), float(b), 1.0)

    obj = bpy.data.objects.new(name, me)
    col_collection.objects.link(obj)
    stats = {
        "rawSeamMaxDyM": round(raw_max_dy, 3),
        "rawSeamMeanDyM": round(raw_mean_dy, 3),
        "yMinM": round(float(H.min()), 2),
        "yMaxM": round(float(H.max()), 2),
    }
    return obj, stats


# ---------------------------------------------------------------------------
# Route B: VGGT-Omega GLB reader + Umeyama 3D Similarity Transform
# ---------------------------------------------------------------------------
def read_glb_points(glb_path: Path):
    raw = glb_path.read_bytes()
    off = 12
    jchunk = bchunk = None
    while off < len(raw):
        clen, ctype = struct.unpack_from("<II", raw, off)
        cdata = raw[off + 8 : off + 8 + clen]
        off += 8 + clen
        if ctype == 0x4E4F534A:
            jchunk = json.loads(cdata.decode("utf-8"))
        elif ctype == 0x004E4942:
            bchunk = cdata
    comp_map = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    ncomp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}
    def read_acc(idx):
        acc = jchunk["accessors"][idx]
        bv = jchunk["bufferViews"][acc["bufferView"]]
        dt = comp_map[acc["componentType"]]
        nc = ncomp_map[acc["type"]]
        boff = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        arr = np.frombuffer(bchunk, dtype=dt, count=acc["count"] * nc, offset=boff).reshape(acc["count"], nc)
        if acc.get("normalized") and dt == np.uint8:
            return arr.astype(np.float32) / 255.0
        return arr.astype(np.float32)
    ps, cs = [], []
    for m in jchunk.get("meshes", []):
        for pr in m.get("primitives", []):
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            p = read_acc(attrs["POSITION"])
            c = read_acc(attrs["COLOR_0"])[:, :3] if "COLOR_0" in attrs else np.full_like(p, 0.5)
            if c.max() > 1.5:
                c = c / 255.0
            ps.append(p); cs.append(c)
    return np.concatenate(ps, axis=0), np.concatenate(cs, axis=0)


def umeyama(src: np.ndarray, dst: np.ndarray):
    """Exact Umeyama 3D similarity transform: dst ~ s * (R @ src.T).T + t."""
    mu_s = src.mean(axis=0)
    mu_d = dst.mean(axis=0)
    cs = src - mu_s
    cd = dst - mu_d
    var_s = float(np.mean(np.sum(cs * cs, axis=1)))
    cov = (cd.T @ cs) / len(src)
    U, D, Vt = np.linalg.svd(cov)
    S = np.eye(3)
    if np.linalg.det(U) * np.linalg.det(Vt) < 0:
        S[2, 2] = -1.0
    R = U @ S @ Vt
    scale = float(np.trace(np.diag(D) @ S)) / max(var_s, 1e-12)
    t = mu_d - scale * (R @ mu_s)
    return scale, R, t


def reconstruct_vggt_umeyama(glb_path: Path, gt1: dict, rgb1_small: np.ndarray):
    pos, col = read_glb_points(glb_path)
    H, W = gt1["mask_any"].shape
    # Check pinhole projection (px/pz, py/pz) vs image RGB correlation (auto-detect Y-flip!)
    valid_z = pos[:, 2] > 1e-3
    pos = pos[valid_z]; col = col[valid_z]
    nx = pos[:, 0] / pos[:, 2]
    ny = pos[:, 1] / pos[:, 2]
    u = (nx - nx.min()) / max(float(np.ptp(nx)), 1e-6) * (W - 1)
    v_up = (ny - ny.min()) / max(float(np.ptp(ny)), 1e-6) * (H - 1)
    v_dn = (H - 1) - v_up

    def rgb_corr(vs):
        ui = np.clip(np.round(u).astype(np.int32), 0, W - 1)
        vi = np.clip(np.round(vs).astype(np.int32), 0, H - 1)
        samp = rgb1_small[vi, ui]
        a = col.ravel() - col.mean()
        b = samp.ravel() - samp.mean()
        return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-8))

    c_up, c_dn = rgb_corr(v_up), rgb_corr(v_dn)
    v = v_up if c_up >= c_dn else v_dn
    best_corr = max(c_up, c_dn)
    print(f"[RouteB-VGGT] Points={len(pos):,} | RGB corr (noFlip={c_up:.3f}, yFlip={c_dn:.3f}) -> using {'noFlip' if c_up >= c_dn else 'yFlip'}")

    ui = np.clip(np.round(u).astype(np.int32), 0, W - 1)
    vi = np.clip(np.round(v).astype(np.int32), 0, H - 1)
    in_gt = gt1["mask_any"][vi, ui]
    src_gt = pos[in_gt]
    dst_gt = gt1["world_xyz"][vi[in_gt], ui[in_gt]]
    print(f"[RouteB-VGGT] Matched GT anchor points on Zone 06: {len(src_gt):,}")

    # RANSAC Umeyama 3D similarity fit
    rng = np.random.default_rng(7)
    idx_sub = rng.choice(len(src_gt), min(len(src_gt), 4000), replace=False)
    ss, ds = src_gt[idx_sub], dst_gt[idx_sub]
    best_inl = None
    best_params = None
    for _ in range(400):
        pick = rng.choice(len(ss), 4, replace=False)
        s, R, t = umeyama(ss[pick], ds[pick])
        if s <= 0.1 or s > 500.0:
            continue
        pred = s * (ss @ R.T) + t
        err = np.linalg.norm(pred - ds, axis=1)
        inl = err < 0.85
        if best_inl is None or inl.sum() > best_inl.sum():
            best_inl = inl
            best_params = (s, R, t)
    s_f, R_f, t_f = umeyama(ss[best_inl], ds[best_inl])
    pred_all_gt = s_f * (src_gt @ R_f.T) + t_f
    rmse_all = float(np.sqrt(np.mean(np.sum((pred_all_gt - dst_gt) ** 2, axis=1))))
    rmse_inl = float(np.sqrt(np.mean(np.sum((s_f * (ss[best_inl] @ R_f.T) + t_f - ds[best_inl]) ** 2, axis=1))))
    print(f"[RouteB-VGGT] Umeyama scale={s_f:.3f}, inliers={100*best_inl.mean():.1f}%, GT_RMSE_inl={rmse_inl:.3f}m, GT_RMSE_all={rmse_all:.3f}m")

    world_pts = s_f * (pos @ R_f.T) + t_f
    return world_pts, col, {
        "rgbCorr": round(best_corr, 3),
        "umeyamaScale": round(float(s_f), 3),
        "inlierPct": round(float(100.0 * best_inl.mean()), 1),
        "z06GtRmseM": round(rmse_inl, 3),
        "z06GtRmseAllM": round(rmse_all, 3),
        "matchedAnchorPts": int(len(src_gt)),
    }


def make_cam_obj(name, loc_b, target_b, ortho_scale=62.0, col=None):
    cd = bpy.data.cameras.new(name)
    cd.type = "ORTHO"
    cd.ortho_scale = ortho_scale
    cd.clip_start = 0.1
    cd.clip_end = 400.0
    co = bpy.data.objects.new(name, cd)
    co.location = loc_b
    direction = (target_b - loc_b).normalized()
    co.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    (col or bpy.context.scene.collection).objects.link(co)
    return co


def render_route_views(route_key: str, route_col, bg_v1_arr: np.ndarray, cam1, cam3, cam4):
    # Hide all route collections except this one!
    for c in bpy.data.collections:
        if c.name.startswith("Route_"):
            c.hide_render = (c != route_col)
            c.hide_viewport = (c != route_col)
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.display.shading.show_cavity = True
    sc.display.shading.show_object_outline = False
    sc.render.image_settings.color_mode = "RGBA"

    def render_one(cam, rw, rh, out_p, transparent=False):
        sc.camera = cam
        sc.render.resolution_x = rw
        sc.render.resolution_y = rh
        sc.render.film_transparent = transparent
        sc.render.filepath = str(out_p)
        bpy.ops.render.render(write_still=True)

    # 1) Exact Cam_View1_Calibrated solid + transparent silhouette overlay
    render_one(cam1, 1560, 828, BENCH / f"{route_key}_cam1.png", transparent=False)
    tmp_ov = BENCH / f"_{route_key}_ov.png"
    render_one(cam1, 1560, 828, tmp_ov, transparent=True)
    fg = bpy.data.images.load(str(tmp_ov), check_existing=False)
    f_arr = np.empty(1560 * 828 * 4, dtype=np.float32); fg.pixels.foreach_get(f_arr)
    bpy.data.images.remove(fg)
    f_rgba = np.flipud(f_arr.reshape(828, 1560, 4))
    a = f_rgba[:, :, 3:4] * 0.50
    comp = bg_v1_arr * (1.0 - a) + f_rgba[:, :, :3] * a
    out_img = bpy.data.images.new("_diff", width=1560, height=828, alpha=False, float_buffer=False)
    rgba = np.ones((828, 1560, 4), dtype=np.float32)
    rgba[:, :, :3] = np.flipud(np.clip(comp, 0.0, 1.0))
    out_img.pixels.foreach_set(rgba.ravel())
    out_img.filepath_raw = str(BENCH / f"{route_key}_cam1_diff.png")
    out_img.file_format = "PNG"
    out_img.save()
    bpy.data.images.remove(out_img)
    tmp_ov.unlink(missing_ok=True)

    # 2) North-looking-South back view & Elevated ENE oblique 3D relief view
    render_one(cam3, 1280, 720, BENCH / f"{route_key}_cam3_north.png", transparent=False)
    render_one(cam4, 1280, 720, BENCH / f"{route_key}_cam4_oblique.png", transparent=False)


def main():
    BENCH.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(RIG_BLEND))
    sc = bpy.context.scene

    # Hide plinth tall corner posts for clean comparison renders (keep riverbed + bridge piers visible!)
    if "Zone11_Plinth_Frame" in bpy.data.objects:
        bpy.data.objects["Zone11_Plinth_Frame"].hide_render = True
        bpy.data.objects["Zone11_Plinth_Frame"].hide_viewport = True

    # Load ground-truth NPZs, aligned RGBs & sky mask
    gt1 = dict(np.load(BENCH / "z06_gt_view1.npz"))
    gt2 = dict(np.load(BENCH / "z06_gt_view2.npz"))
    H1, W1 = gt1["mask_any"].shape
    H2, W2 = gt2["mask_any"].shape
    rgb1_full = load_rgb_topdown(IMG_V1)
    rgb2_full = load_rgb_topdown(IMG_V2)
    rgb1 = resize_bilinear(rgb1_full, H1, W1)
    rgb2 = resize_bilinear(rgb2_full, H2, W2)
    sky1 = compute_sky_mask(rgb1, tol=0.14)
    seam_y = load_seam_y_array()
    print(f"[bench] Sky mask View1: {100*sky1.mean():.1f}% pixels")

    # Colorize Zone 06 anchor riverbed softly so contrast with Zone 11 terrain is clear
    bed_obj = bpy.data.objects["Zone06_Anchor_Riverbed"]
    bme = bed_obj.data
    if not bme.color_attributes:
        bvcol = bme.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
        for i in range(len(bme.vertices)):
            bvcol.data[i].color = (0.14, 0.16, 0.11, 1.0)
    pier_obj = bpy.data.objects["Zone06_Anchor_BridgePiers"]
    pme = pier_obj.data
    if not pme.color_attributes:
        pvcol = pme.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
        for i in range(len(pme.vertices)):
            pvcol.data[i].color = (0.12, 0.22, 0.16, 1.0)

    metrics = {}
    cam1 = bpy.data.objects["Cam_View1_Calibrated"]
    cam3 = make_cam_obj("Cam_View3_NorthBack", t2b(8.125, 28.0, -96.0), t2b(8.125, -0.5, -38.0), ortho_scale=68.0)
    cam4 = make_cam_obj("Cam_View4_Oblique3D", t2b(54.0, 22.0, -60.0), t2b(4.0, 0.0, -40.0), ortho_scale=64.0)

    # -----------------------------------------------------------------------
    # ROUTE A & A2: DepthAnythingV2 16-bit Calibrated Orthographic Backprojection
    # -----------------------------------------------------------------------
    da2_v1_p = BENCH / "da2_view1_raw16.png"
    da2_v2_p = BENCH / "da2_view2_raw16.png"
    H_nadir, C_nadir = None, None
    if da2_v2_p.exists():
        d2_raw = resize_bilinear(read_png_raw(da2_v2_p), H2, W2)
        print(f"[DA2] v2 raw16 range=[{d2_raw.min():.0f}, {d2_raw.max():.0f}]")
        m2 = gt2["mask_bed"]
        pred_d2, fit2 = ransac_fit_depth(d2_raw[m2], gt2["depth"][m2], seed=11)
        print(f"[RouteA2-DA2-Nadir] Fit: {fit2}")
        d2_m = pred_d2(d2_raw)
        pts2 = gt2["ray_o"] + d2_m[..., None] * gt2["ray_d"][None, None, :]
        H_nadir, C_nadir, cov2, _ = rasterize_points_to_grid(pts2.reshape(-1, 3), rgb2.reshape(-1, 3))
        col_a2 = bpy.data.collections.new("Route_A2_DA2_Nadir")
        sc.collection.children.link(col_a2)
        _, st_a2 = build_terrain_object("RouteA2_DA2_Nadir", H_nadir, C_nadir, seam_y, col_a2)
        metrics["routeA2_da2_nadir"] = {**fit2, **st_a2, "directCoveragePct": round(cov2, 1)}
        render_route_views("routeA2_da2_nadir", col_a2, rgb1_full, cam1, cam3, cam4)

    if da2_v1_p.exists():
        d1_raw = resize_bilinear(read_png_raw(da2_v1_p), H1, W1)
        print(f"[DA2] v1 raw16 range=[{d1_raw.min():.0f}, {d1_raw.max():.0f}]")
        # Fit View 1 orthographic depth against ALL Zone 06 riverbed + bridge pier pixels!
        m1 = gt1["mask_any"]
        pred_d1, fit1 = ransac_fit_depth(d1_raw[m1], gt1["depth"][m1], seed=22)
        print(f"[RouteA-DA2-Ray] Fit: {fit1}")
        d1_m = pred_d1(d1_raw)
        pts1 = gt1["ray_o"] + d1_m[..., None] * gt1["ray_d"][None, None, :]
        fg1 = ~sky1
        # Blend any far-north/unobserved color directly from calibrated View 2 aligned RGB (ZERO blue sky bleed!)
        fb_c_v2 = None
        if H_nadir is None:
            # Sample concept_dry_bare_view2_aligned.png cleanly using exact View 2 world->pixel projection
            cm_doc = json.loads((WORK / "crop_meta.json").read_text(encoding="utf-8"))
            vp2 = cm_doc["views"]["surroundings_view2_topdown"]["threeOrthoCrop"]["viewProjectionMatrixCrop"]
            xs_g = np.linspace(X0, X1, NX + 1, dtype=np.float32)
            zs_g = np.linspace(Z0, Z1, NZ + 1, dtype=np.float32)
            xg, zg = np.meshgrid(xs_g, zs_g)
            yg_est = np.full_like(xg, -1.0)
            rx = vp2[0] * xg + vp2[4] * yg_est + vp2[8] * zg + vp2[12]
            ry = vp2[1] * xg + vp2[5] * yg_est + vp2[9] * zg + vp2[13]
            px2 = (rx * 0.5 + 0.5) * (W2 - 1)
            py2 = (0.5 - ry * 0.5) * (H2 - 1)
            c2_grid = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float32)
            for ch in range(3):
                xi = np.clip(np.round(px2).astype(np.int32), 0, W2 - 1)
                yi = np.clip(np.round(py2).astype(np.int32), 0, H2 - 1)
                c2_grid[:, :, ch] = rgb2[yi, xi, ch]
            fb_c_v2 = c2_grid
        H_ray, C_ray, cov1, valid1 = rasterize_points_to_grid(
            pts1[fg1].reshape(-1, 3),
            rgb1[fg1].reshape(-1, 3),
            fallback_h=H_nadir,
            fallback_c=C_nadir,
        )
        # Replace any sky-blue/unobserved cell colors with View 2 nadir true albedo!
        if fb_c_v2 is not None:
            sky_col = np.median(rgb1[:16, :16].reshape(-1, 3), axis=0)
            is_blue = np.linalg.norm(C_ray - sky_col[None, None, :], axis=2) < 0.22
            # Also fill far-north silhouette cells where View 1 rays ended behind the ridge
            use_v2 = (~valid1) | is_blue
            C_ray[use_v2] = fb_c_v2[use_v2]
            # Clamp far-north strip height smoothly to avoid sky-edge spike
            edge_dist = np.min(np.stack([np.arange(NZ + 1)[:, None] * np.ones((1, NX + 1)), np.full((NZ + 1, NX + 1), 999)], axis=0), axis=0)
        col_a = bpy.data.collections.new("Route_A_DA2_Ray")
        sc.collection.children.link(col_a)
        obj_a, st_a = build_terrain_object("RouteA_DA2_Ray", H_ray, C_ray, seam_y, col_a)
        # Also export clean standalone GLB proof for inspection
        bpy.ops.object.select_all(action="DESELECT")
        obj_a.select_set(True)
        bpy.context.view_layer.objects.active = obj_a
        bpy.ops.export_scene.gltf(filepath=str(BENCH / "routeA_da2_ray_clean.glb"), export_format="GLB", use_selection=True, export_yup=True)
        metrics["routeA_da2_ray"] = {**fit1, **st_a, "directCoveragePct": round(cov1, 1)}
        render_route_views("routeA_da2_ray", col_a, rgb1_full, cam1, cam3, cam4)

        # Also test strict riverbed-only RANSAC calibration (`mask_bed` only, excluding tall bridge truss!)
        m1_bed = gt1["mask_bed"]
        pred_d1b, fit1b = ransac_fit_depth(d1_raw[m1_bed], gt1["depth"][m1_bed], seed=33)
        print(f"[RouteA_bed-DA2-Ray] Bed-Only Fit: {fit1b}")
        d1b_m = pred_d1b(d1_raw)
        pts1b = gt1["ray_o"] + d1b_m[..., None] * gt1["ray_d"][None, None, :]
        H_rayb, C_rayb, cov1b, _ = rasterize_points_to_grid(
            pts1b[fg1].reshape(-1, 3),
            rgb1[fg1].reshape(-1, 3),
            fallback_h=H_nadir,
            fallback_c=C_nadir,
        )
        col_ab = bpy.data.collections.new("Route_Ab_DA2_BedCalib")
        sc.collection.children.link(col_ab)
        _, st_ab = build_terrain_object("RouteAb_DA2_BedCalib", H_rayb, C_rayb, seam_y, col_ab)
        metrics["routeAb_da2_bedcalib"] = {**fit1b, **st_ab, "directCoveragePct": round(cov1b, 1)}
        render_route_views("routeAb_da2_bedcalib", col_ab, rgb1_full, cam1, cam3, cam4)

    # -----------------------------------------------------------------------
    # ROUTE B: VGGT-Omega Umeyama 3D Anchor Registration
    # -----------------------------------------------------------------------
    vggt_p = BENCH / "vggt_view1_raw.glb"
    if vggt_p.exists():
        wpts, wcols, fit_b = reconstruct_vggt_umeyama(vggt_p, gt1, rgb1)
        H_b, C_b, cov_b, _ = rasterize_points_to_grid(wpts, wcols)
        col_b = bpy.data.collections.new("Route_B_VGGT_Umeyama")
        sc.collection.children.link(col_b)
        _, st_b = build_terrain_object("RouteB_VGGT_Umeyama", H_b, C_b, seam_y, col_b)
        metrics["routeB_vggt_umeyama"] = {**fit_b, **st_b, "directCoveragePct": round(cov_b, 1)}
        render_route_views("routeB_vggt_umeyama", col_b, rgb1_full, cam1, cam3, cam4)

    # -----------------------------------------------------------------------
    # ROUTE C: TRELLIS.2 Solid GLB (if downloaded)
    # -----------------------------------------------------------------------
    trellis_p = BENCH / "trellis_view1_raw.glb"
    if trellis_p.exists():
        before = set(bpy.data.objects.keys())
        bpy.ops.import_scene.gltf(filepath=str(trellis_p))
        added = [bpy.data.objects[k] for k in bpy.data.objects.keys() if k not in before]
        col_c = bpy.data.collections.new("Route_C_TRELLIS2")
        sc.collection.children.link(col_c)
        meshes = [o for o in added if o.type == "MESH"]
        if meshes:
            # Compute raw world bbox and fit cleanly into Zone 06+11 combined footprint
            all_cos = []
            for o in meshes:
                for c in o.collections:
                    c.objects.unlink(o)
                col_c.objects.link(o)
                for corner in o.bound_box:
                    all_cos.append(o.matrix_world @ Vector(corner))
            xs = [v.x for v in all_cos]; ys = [v.y for v in all_cos]; zs = [v.z for v in all_cos]
            wx = max(max(xs) - min(xs), 1e-4)
            wy = max(max(ys) - min(ys), 1e-4)
            wz = max(max(zs) - min(zs), 1e-4)
            sx = (X1 - X0) / wx
            sy = (Z1 - (-15.35)) / -wy  # map Y Span to [-15.35..-58.75] (positive length)
            scale_u = (X1 - X0) / max(wx, wy)
            cx_raw = (min(xs) + max(xs)) * 0.5
            cy_raw = (min(ys) + max(ys)) * 0.5
            z0_raw = min(zs)
            parent_c = bpy.data.objects.new("RouteC_TRELLIS_Root", None)
            col_c.objects.link(parent_c)
            for o in meshes:
                o.parent = parent_c
            parent_c.scale = (scale_u, scale_u, scale_u)
            parent_c.location = Vector(((X0 + X1) * 0.5 - cx_raw * scale_u, (34.75 + 58.75) * 0.5 - cy_raw * scale_u, -4.40 - z0_raw * scale_u))
            metrics["routeC_trellis"] = {"note": "Raw GLB fitted to 06+11 bbox", "scale": round(float(scale_u), 3), "meshes": len(meshes)}
            render_route_views("routeC_trellis", col_c, rgb1_full, cam1, cam3, cam4)

    (BENCH / "benchmark_metrics.json").write_text(json.dumps(metrics, indent=2) + "\n", encoding="utf-8")
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))
    print("[bench] METRICS:\n" + json.dumps(metrics, indent=2))
    print(f"[bench] Saved compare blend -> {OUT_BLEND}")


if __name__ == "__main__":
    main()
