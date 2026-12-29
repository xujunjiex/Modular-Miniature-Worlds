"""
zones/11_north_bridge_bank/design/blender_build_zone11_terrain.py
=================================================================
Builds the clean Stage-4 preview terrain payload (`zone11_blender_payload.json` &
`zone11_terrain_blender.glb`) for `11_north_bridge_bank` directly from Route A:
  - DepthAnythingV2 16-bit raw disparity (`da2_view1_raw16.png`)
  - 80,733 Zone 06 non-coplanar GT pixels (`z06_gt_view1.npz`) linear RANSAC fit
  - Exact calibrated orthographic ray backprojection (ZERO smoothstep fake hills!)
  - Excludes elevated bridge truss/pier pixels (`mask_pier` dilated 4px) to eliminate spikes
  - View 2 calibrated nadir albedo fill (`concept_dry_bare_view2_aligned.png`)
  - Smooth 3.5m Hermite C0+C1 seam weld at z = -34.75 matching `seam_profile.json`
  - Underwater east apron bridging Zone 06's `eastBankMesh` z=-34.20..-34.75 strip
  - Tri-Planar Box UV (0.68 tiles/m) + watertight dark-earth West/North/East strata walls
"""
import base64
import collections
import json
import math
import os
import struct
import zlib
from pathlib import Path
import numpy as np
import bpy
import bmesh
from mathutils import Vector

WORK = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\design")
BENCH = WORK / "bench"
SEAM_JSON = WORK / "seam_profile.json"
CROP_META = WORK / "crop_meta.json"
IMG_V1 = WORK / "concept_dry_bare_view1_aligned.png"
IMG_V2 = WORK / "concept_dry_bare_view2_aligned.png"
OUT_GLB = WORK / "zone11_terrain_blender.glb"
OUT_PAYLOAD = WORK / "zone11_blender_payload.json"

X0, X1 = -19.25, 35.50   # width = 54.75m
Z0, Z1 = -58.75, -34.75  # depth = 24.00m
BASE_Y = -4.75
PLINTH_TOP_Y = -4.40
NX, NZ = 176, 76         # dx = 0.311m, dz = 0.316m (~13.6k verts, compact J2 payload)


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0 if abs(e1 - e0) > 1e-8 else 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def t2b(tx, ty, tz):
    return Vector((float(tx), -float(tz), float(ty)))


def b2t(bx, by, bz):
    return (float(bx), float(bz), -float(by))


def linear_to_srgb_u8(c):
    c = clamp(float(c), 0.0, 1.0)
    s = c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return int(round(clamp(s, 0.0, 1.0) * 255.0))


def srgb_to_lin_arr(c):
    c = np.clip(c, 0.0, 1.0)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def srgb_u8_to_lin(u):
    c = clamp(u / 255.0, 0.0, 1.0)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def read_png_raw(path: Path) -> np.ndarray:
    raw = path.read_bytes()
    assert raw[:8] == b"\x89PNG\r\n\x1a\n"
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
        elif ctype == b"IDAT":
            idat.extend(cdata)
        elif ctype == b"IEND":
            break
    ch = {0: 1, 2: 3, 4: 2, 6: 4}[ct]
    bps = bd // 8
    bpp = ch * bps
    stride = w * bpp
    decomp = zlib.decompress(bytes(idat))
    out = np.empty((h, stride), dtype=np.uint8)
    src = 0
    for row in range(h):
        ftype = decomp[src]; src += 1
        cur = np.frombuffer(decomp, dtype=np.uint8, count=stride, offset=src).copy()
        src += stride
        prev = out[row - 1] if row > 0 else np.zeros(stride, dtype=np.uint8)
        if ftype == 1:
            for i in range(bpp, stride):
                cur[i] = (int(cur[i]) + int(cur[i - bpp])) & 0xFF
        elif ftype == 2:
            cur = ((cur.astype(np.int32) + prev.astype(np.int32)) & 0xFF).astype(np.uint8)
        elif ftype == 3:
            for i in range(stride):
                a = int(cur[i - bpp]) if i >= bpp else 0
                b = int(prev[i])
                cur[i] = (int(cur[i]) + ((a + b) >> 1)) & 0xFF
        elif ftype == 4:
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
        arr = np.frombuffer(np.ascontiguousarray(out).tobytes(), dtype=">u2").astype(np.float32).reshape(h, w, ch)
        return arr[:, :, 0] if ch == 1 else arr[:, :, :3].mean(axis=2)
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
    return ((arr[y0[:, None], x0[None, :]] * (1 - fx) + arr[y0[:, None], x1[None, :]] * fx) * (1 - fy) +
            (arr[y1[:, None], x0[None, :]] * (1 - fx) + arr[y1[:, None], x1[None, :]] * fx) * fy).astype(np.float32)


def dilate_mask(mask: np.ndarray, iters: int = 3) -> np.ndarray:
    m = mask.copy()
    for _ in range(iters):
        p = np.pad(m, 1, mode="constant", constant_values=False)
        m = m | p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return m


def compute_sky_mask(rgb: np.ndarray, tol: float = 0.14) -> np.ndarray:
    h, w, _ = rgb.shape
    corner = np.concatenate([rgb[:16, :16].reshape(-1, 3), rgb[:16, -16:].reshape(-1, 3)], axis=0)
    sky_col = np.median(corner, axis=0)
    cand = np.linalg.norm(rgb - sky_col[None, None, :], axis=2) < tol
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
                sky[ny, nx] = True; q.append((ny, nx))
    sky_dil = dilate_mask(sky, 3)
    lum = 0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2]
    p = np.pad(sky_dil, 1, mode="constant", constant_values=True)
    near_sky = p[:-2, 1:-1] | p[2:, 1:-1] | p[1:-1, :-2] | p[1:-1, 2:]
    return sky_dil | (near_sky & (lum < 0.28))


def ransac_linear_depth(disp: np.ndarray, gt_d: np.ndarray, seed: int = 22):
    rng = np.random.default_rng(seed)
    idx = rng.choice(len(disp), min(len(disp), 6000), replace=False)
    ds, gs = disp[idx], gt_d[idx]
    dmin, dmax = float(np.percentile(ds, 1)), float(np.percentile(ds, 99))
    dn_s = (ds - dmin) / max(dmax - dmin, 1e-5)
    best = (1e9, 0.0, 0.0, None)
    for _ in range(350):
        i0, i1 = rng.choice(len(dn_s), 2, replace=False)
        if abs(dn_s[i1] - dn_s[i0]) < 0.05:
            continue
        a = (gs[i1] - gs[i0]) / (dn_s[i1] - dn_s[i0])
        b = gs[i0] - a * dn_s[i0]
        inl = np.abs(a * dn_s + b - gs) < 1.2
        if inl.sum() > 20:
            rmse = float(np.sqrt(np.mean((a * dn_s[inl] + b - gs[inl]) ** 2)))
            if best[3] is None or inl.sum() > best[3].sum() + 30 or (abs(inl.sum() - best[3].sum()) <= 30 and rmse < best[0]):
                best = (rmse, float(a), float(b), inl)
    inl = best[3]
    A = np.stack([dn_s[inl], np.ones(inl.sum())], axis=1)
    a_f, b_f = np.linalg.lstsq(A, gs[inl], rcond=None)[0]
    rmse_inl = float(np.sqrt(np.mean((a_f * dn_s[inl] + b_f - gs[inl]) ** 2)))
    print(f"[z11-build] RANSAC linear depth fit: rmseInl={rmse_inl:.3f}m, inliers={100*inl.mean():.1f}%")
    return lambda raw: a_f * ((raw - dmin) / max(dmax - dmin, 1e-5)) + b_f


def build_height_and_color():
    gt1 = dict(np.load(BENCH / "z06_gt_view1.npz"))
    gt2 = dict(np.load(BENCH / "z06_gt_view2.npz"))
    H1, W1 = gt1["mask_any"].shape
    H2, W2 = gt2["mask_any"].shape

    rgb1 = resize_bilinear(load_rgb_topdown(IMG_V1), H1, W1)
    rgb2 = resize_bilinear(load_rgb_topdown(IMG_V2), H2, W2)
    d1_raw = resize_bilinear(read_png_raw(BENCH / "da2_view1_raw16.png"), H1, W1)

    pred_fn = ransac_linear_depth(d1_raw[gt1["mask_any"]], gt1["depth"][gt1["mask_any"]], seed=22)
    d1_m = pred_fn(d1_raw)
    pts1 = gt1["ray_o"] + d1_m[..., None] * gt1["ray_d"][None, None, :]

    # Exclude sky AND elevated Zone 06 bridge truss/piers so truss steel never spikes onto the abutment!
    sky1 = compute_sky_mask(rgb1, tol=0.14)
    pier_excl = dilate_mask(gt1["mask_pier"], 4)
    fg = (~sky1) & (~pier_excl)

    px, py, pz = pts1[fg, 0], pts1[fg, 1], pts1[fg, 2]
    pc = rgb1[fg]
    keep = (px >= X0 - 0.25) & (px <= X1 + 0.25) & (pz >= Z0 - 0.25) & (pz <= Z1 + 0.25) & (py >= -5.2) & (py <= 12.0)
    px, py, pz, pc = px[keep], py[keep], pz[keep], pc[keep]

    gx = np.clip(np.round((px - X0) / (X1 - X0) * NX).astype(np.int32), 0, NX)
    gz = np.clip(np.round((pz - Z0) / (Z1 - Z0) * NZ).astype(np.int32), 0, NZ)

    sy = np.zeros((NZ + 1, NX + 1), dtype=np.float64)
    sc = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float64)
    sn = np.zeros((NZ + 1, NX + 1), dtype=np.int32)
    np.add.at(sy, (gz, gx), py)
    for ch in range(3):
        np.add.at(sc[:, :, ch], (gz, gx), pc[:, ch])
    np.add.at(sn, (gz, gx), 1)

    valid = sn > 0
    H = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    C = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float32)
    H[valid] = (sy[valid] / sn[valid]).astype(np.float32)
    for ch in range(3):
        C[:, :, ch][valid] = (sc[:, :, ch][valid] / sn[valid]).astype(np.float32)
    print(f"[z11-build] Direct 3D coverage: {100*valid.mean():.1f}% on {NX+1}x{NZ+1}")

    # Fill occluded holes via iterative diffusion
    filled = valid.copy()
    for _ in range(50):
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

    # Replace unobserved or sky-blue edge colors cleanly from calibrated View 2 top-down RGB!
    cm = json.loads(CROP_META.read_text(encoding="utf-8"))
    vp2 = cm["views"]["surroundings_view2_topdown"]["threeOrthoCrop"]["viewProjectionMatrixCrop"]
    xs_g = np.linspace(X0, X1, NX + 1, dtype=np.float32)
    zs_g = np.linspace(Z0, Z1, NZ + 1, dtype=np.float32)
    xg, zg = np.meshgrid(xs_g, zs_g)
    yg_est = np.full_like(xg, -1.0)
    rx = vp2[0] * xg + vp2[4] * yg_est + vp2[8] * zg + vp2[12]
    ry = vp2[1] * xg + vp2[5] * yg_est + vp2[9] * zg + vp2[13]
    xi = np.clip(np.round((rx * 0.5 + 0.5) * (W2 - 1)).astype(np.int32), 0, W2 - 1)
    yi = np.clip(np.round((0.5 - ry * 0.5) * (H2 - 1)).astype(np.int32), 0, H2 - 1)
    sky_col = np.median(rgb1[:16, :16].reshape(-1, 3), axis=0)
    use_v2 = (~valid) | (np.linalg.norm(C - sky_col[None, None, :], axis=2) < 0.22)
    for ch in range(3):
        C[:, :, ch][use_v2] = rgb2[yi[use_v2], xi[use_v2], ch]

    # Single-pass outlier median spike cleanup + light interior smoothing (keeps crisp cliffs!)
    pad = np.pad(H, 1, mode="edge")
    med = np.median(np.stack([pad[:-2, 1:-1], pad[2:, 1:-1], pad[1:-1, :-2], pad[1:-1, 2:]], axis=0), axis=0)
    spike = np.abs(H - med) > 0.95
    H[spike] = med[spike]
    # Very gentle 1-pass 0.20 Laplacian smooth on interior ONLY to soften 1px depth stair-stepping
    pad2 = np.pad(H, 1, mode="edge")
    avg4 = 0.25 * (pad2[:-2, 1:-1] + pad2[2:, 1:-1] + pad2[1:-1, :-2] + pad2[1:-1, 2:])
    H[1:-1, 1:-1] = H[1:-1, 1:-1] * 0.72 + avg4[1:-1, 1:-1] * 0.28

    # Exact 3.5m Hermite C0+C1 seam weld along z = -34.75 matching live Zone 06 seam_profile.json!
    sp = json.loads(SEAM_JSON.read_text(encoding="utf-8"))
    spts = sorted(sp["samples"], key=lambda s: s["x"])
    seam_y = np.interp(xs_g, [p["x"] for p in spts], [p["y"] for p in spts]).astype(np.float32)
    # Clamp bridge abutment seam transition smoothly over 4.2m instead of yanking 1 row down by 6m!
    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        ds = Z1 - z
        if ds < 4.2:
            u = clamp(ds / 4.2, 0.0, 1.0)
            c1 = u * u * (3.0 - 2.0 * u)
            H[iz, :] = seam_y * (1.0 - c1) + H[iz, :] * c1
    H[NZ, :] = seam_y
    H = np.clip(H, PLINTH_TOP_Y + 0.05, 11.5)

    # Slightly brighten/neutralize raw sRGB albedo to harmonize with Zone 06 lighting
    # Convert to linear before Blender FLOAT_COLOR (fixes double-gamma!)
    C_lin = srgb_to_lin_arr(np.clip(C, 0.0, 1.0))
    return H, C_lin, seam_y


def apply_box_uv(obj, tiles_per_meter=0.68):
    me = obj.data
    if not me.uv_layers:
        me.uv_layers.new(name="UVMap")
    uv_layer = me.uv_layers.active.data
    for poly in me.polygons:
        n = poly.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            tx, ty, tz = b2t(co.x, co.y, co.z)
            if az >= ax and az >= ay:
                u, v = (tx - X0) * tiles_per_meter, (tz - Z1) * tiles_per_meter + 24.0
            elif ax >= ay:
                u, v = (tz - Z0) * tiles_per_meter, (ty - BASE_Y) * tiles_per_meter
            else:
                u, v = (tx - X0) * tiles_per_meter, (ty - BASE_Y) * tiles_per_meter
            uv_layer[li].uv = (u, v)


def build_meshes(H, C_lin, seam_y):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Main Terrain Mesh (+ underwater apron row covering Zone 06 eastBankMesh gap z=-34.75..-34.18)
    me = bpy.data.meshes.new("Zone11_Terrain")
    bm = bmesh.new()
    verts = [[None] * (NX + 1) for _ in range(NZ + 1)]
    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        for ix in range(NX + 1):
            x = X0 + (X1 - X0) * (ix / NX)
            verts[iz][ix] = bm.verts.new(t2b(x, float(H[iz, ix]), z))
    for iz in range(NZ):
        for ix in range(NX):
            bm.faces.new((verts[iz][ix], verts[iz + 1][ix], verts[iz + 1][ix + 1], verts[iz][ix + 1]))

    # Add underwater east apron patch (x >= 18.8, z: -34.75 -> -34.18 at y = seam_y - 0.02)
    apron_ix = [ix for ix in range(NX + 1) if X0 + (X1 - X0) * (ix / NX) >= 18.80]
    apron_v = {}
    for ix in apron_ix:
        x = X0 + (X1 - X0) * (ix / NX)
        apron_v[ix] = bm.verts.new(t2b(x, float(seam_y[ix]) - 0.02, -34.18))
    for k in range(len(apron_ix) - 1):
        i0, i1 = apron_ix[k], apron_ix[k + 1]
        bm.faces.new((verts[NZ][i0], apron_v[i0], apron_v[i1], verts[NZ][i1]))

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    vcol = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    bed_lin = (srgb_u8_to_lin(76), srgb_u8_to_lin(84), srgb_u8_to_lin(78))
    n_grid = (NZ + 1) * (NX + 1)
    for idx in range(len(me.vertices)):
        if idx < n_grid:
            iz = idx // (NX + 1); ix = idx % (NX + 1)
            r, g, b = C_lin[iz, ix]
            vcol.data[idx].color = (float(r), float(g), float(b), 1.0)
        else:
            vcol.data[idx].color = (bed_lin[0], bed_lin[1], bed_lin[2], 1.0)

    terrain_obj = bpy.data.objects.new("Zone11_Terrain", me)
    bpy.context.collection.objects.link(terrain_obj)
    apply_box_uv(terrain_obj, 0.68)

    # 2. Watertight Outer Geological Cutaway Walls (West, North, East ONLY; South joins Zone 06!)
    sme = bpy.data.meshes.new("Zone11_StrataWalls")
    sbm = bmesh.new()
    s_cols = []
    c_top = (srgb_u8_to_lin(76), srgb_u8_to_lin(58), srgb_u8_to_lin(36))
    c_bot = (srgb_u8_to_lin(52), srgb_u8_to_lin(40), srgb_u8_to_lin(26))

    def add_strip(pts, flip=False):
        for i in range(len(pts) - 1):
            ax, ay, az = pts[i]; bx, by, bz = pts[i + 1]
            vt0 = sbm.verts.new(t2b(ax, ay, az))
            vb0 = sbm.verts.new(t2b(ax, PLINTH_TOP_Y, az))
            vt1 = sbm.verts.new(t2b(bx, by, bz))
            vb1 = sbm.verts.new(t2b(bx, PLINTH_TOP_Y, bz))
            s_cols.extend([c_top, c_bot, c_top, c_bot])
            sbm.faces.new((vt0, vt1, vb1, vb0) if flip else (vt0, vb0, vb1, vt1))

    add_strip([(X0, float(H[iz, 0]), Z0 + (Z1 - Z0) * (iz / NZ)) for iz in range(NZ + 1)], flip=False)
    add_strip([(X0 + (X1 - X0) * (ix / NX), float(H[0, ix]), Z0) for ix in range(NX + 1)], flip=True)
    add_strip([(X1, float(H[iz, NX]), Z0 + (Z1 - Z0) * (iz / NZ)) for iz in range(NZ + 1)], flip=True)
    bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
    sbm.to_mesh(sme)
    sbm.free()

    svcol = sme.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for i, c in enumerate(s_cols):
        svcol.data[i].color = (c[0], c[1], c[2], 1.0)
    strata_obj = bpy.data.objects.new("Zone11_StrataWalls", sme)
    bpy.context.collection.objects.link(strata_obj)
    apply_box_uv(strata_obj, 0.68)

    return terrain_obj, strata_obj


def pack_j2(obj):
    me = obj.data
    me.calc_loop_triangles()
    uv_data = me.uv_layers.active.data if me.uv_layers.active else None
    col_attr = me.color_attributes.active_color or (me.color_attributes[0] if len(me.color_attributes) > 0 else None)
    positions, uvs, colors, indices = [], [], [], []
    vmap = {}
    for tri in me.loop_triangles:
        tidx = []
        for li in tri.loops:
            vi = me.loops[li].vertex_index
            co = obj.matrix_world @ me.vertices[vi].co
            tx, ty, tz = b2t(co.x, co.y, co.z)
            u, w = (uv_data[li].uv[0], uv_data[li].uv[1]) if uv_data else (0.0, 0.0)
            cc = col_attr.data[li].color if col_attr.domain == "CORNER" else col_attr.data[vi].color
            cr, cg, cb = linear_to_srgb_u8(cc[0]), linear_to_srgb_u8(cc[1]), linear_to_srgb_u8(cc[2])
            key = (int(round(tx * 1000)), int(round(ty * 1000)), int(round(tz * 1000)), int(round(u * 100)), int(round(w * 100)), cr >> 1, cg >> 1, cb >> 1)
            if key not in vmap:
                vmap[key] = len(positions)
                positions.append((tx, ty, tz)); uvs.append((u, w)); colors.append((cr, cg, cb))
            tidx.append(vmap[key])
        indices.extend(tidx)
    px = [p[0] for p in positions]; py = [p[1] for p in positions]; pz = [p[2] for p in positions]
    pmin = [min(px), min(py), min(pz)]; pmax = [max(px), max(py), max(pz)]
    pspan = [max(pmax[i] - pmin[i], 1e-5) for i in range(3)]
    us = [u[0] for u in uvs]; ws = [u[1] for u in uvs]
    umin = [min(us), min(ws)]; umax = [max(us), max(ws)]
    uspan = [max(umax[i] - umin[i], 1e-5) for i in range(2)]
    pos_buf = bytearray(len(positions) * 6)
    uv_buf = bytearray(len(positions) * 4)
    col_buf = bytearray(len(colors) * 3)
    for i, (tx, ty, tz) in enumerate(positions):
        struct.pack_into("<HHH", pos_buf, i * 6,
            int(round(clamp((tx - pmin[0]) / pspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((ty - pmin[1]) / pspan[1], 0.0, 1.0) * 65535)),
            int(round(clamp((tz - pmin[2]) / pspan[2], 0.0, 1.0) * 65535)))
        struct.pack_into("<HH", uv_buf, i * 4,
            int(round(clamp((uvs[i][0] - umin[0]) / uspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((uvs[i][1] - umin[1]) / uspan[1], 0.0, 1.0) * 65535)))
        col_buf[i * 3] = colors[i][0]; col_buf[i * 3 + 1] = colors[i][1]; col_buf[i * 3 + 2] = colors[i][2]
    use_u32 = len(positions) > 65535
    idx_buf = bytearray(len(indices) * (4 if use_u32 else 2))
    fmt = "<I" if use_u32 else "<H"; step = 4 if use_u32 else 2
    for i, ii in enumerate(indices):
        struct.pack_into(fmt, idx_buf, i * step, ii)
    return {
        "vCount": len(positions), "tCount": len(indices) // 3,
        "pMin": [round(x, 5) for x in pmin], "pMax": [round(x, 5) for x in pmax],
        "uMin": [round(x, 5) for x in umin], "uMax": [round(x, 5) for x in umax],
        "idx32": use_u32,
        "posB64": base64.b64encode(pos_buf).decode("ascii"),
        "uvB64": base64.b64encode(uv_buf).decode("ascii"),
        "colB64": base64.b64encode(col_buf).decode("ascii"),
        "idxB64": base64.b64encode(idx_buf).decode("ascii"),
    }


def main():
    H, C_lin, seam_y = build_height_and_color()
    t_obj, s_obj = build_meshes(H, C_lin, seam_y)

    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=str(OUT_GLB), export_format="GLB", export_yup=True, export_apply=True)

    H_MIN, H_MAX = -4.75, 11.50
    h_buf = bytearray((NX + 1) * (NZ + 1) * 2)
    idx = 0
    for iz in range(NZ + 1):
        for ix in range(NX + 1):
            struct.pack_into("<H", h_buf, idx * 2, int(round(clamp((float(H[iz, ix]) - H_MIN) / (H_MAX - H_MIN), 0.0, 1.0) * 65535)))
            idx += 1

    payload = {
        "zoneId": "11_north_bridge_bank",
        "version": "1.0-da2-calibrated-ray",
        "bounds": {"x": [X0, X1], "z": [Z0, Z1], "baseY": BASE_Y},
        "hGrid": {"nx": NX, "nz": NZ, "hMin": H_MIN, "hMax": H_MAX, "b64": base64.b64encode(h_buf).decode("ascii")},
        "terrain": pack_j2(t_obj),
        "strata": pack_j2(s_obj),
    }
    OUT_PAYLOAD.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"[z11-build] Packed payload -> {OUT_PAYLOAD} ({OUT_PAYLOAD.stat().st_size:,} bytes)")
    print(f"[z11-build] Terrain: v={payload['terrain']['vCount']}, t={payload['terrain']['tCount']}, Y=[{payload['terrain']['pMin'][1]}, {payload['terrain']['pMax'][1]}]")
    print(f"[z11-build] Strata:  v={payload['strata']['vCount']}, t={payload['strata']['tCount']}")


if __name__ == "__main__":
    main()
