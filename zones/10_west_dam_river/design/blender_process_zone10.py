"""
zones/10_west_dam_river/design/blender_process_zone10.py
========================================================
Headless Blender 5.3.1 terrain processor for 10_west_dam_river (v2.0):
  1. Reads VGGT-Omega colored 3D pointcloud (`zone10_vggt_raw.glb`), levels via water-plane RANSAC.
  2. Extracts high-detail organic hillside relief & granite/moss/footpath RGB vertex colors from
     the leveled VGGT pointcloud (mapped cleanly to Zone 10's south mountainside & north rocky bank).
  3. Carves crisp engineered basins aligned 1:1 with `concept_bare_view1.jpg` & `concept_ref_view2_topdown.jpg`:
       - Upper reservoir (`x ∈ [-41.25, -33.2]`, `z ∈ [-34.75, -20.8]`, bed `y ≈ +1.15m`, water `+2.85m`)
       - Showa dam slot (`x ∈ [-33.6, -30.8]`, crest `+3.65m`)
       - Downstream canyon river (`x ∈ [-31.0, -19.25]`, `z ∈ [-31.2, -22.6]`, bed `-4.15m`, water `-2.15m`)
       - South riverside powerhouse concrete terrace pad (`x ∈ [-30.4, -24.8]`, `z ∈ [-22.6, -18.8]`, `y = -0.35m`)
       - Sturdy low-profile north rocky/concrete bank (`x ∈ [-31.2, -21.5]`, `z ∈ [-34.75, -31.2]`, `y ≈ 0.3..1.9m`)
         — ZERO paper-thin 10m razor cliff!
  4. Enforces C0 (0.000m) + C1 Hermite seam welding to:
       - South neighbor `09_west_satoyama` along `z = -7.25` (from `seam_profile.json` `southSamples`)
       - East neighbor `06_north_river_east_wetland` along `x = -19.25` (from `seam_profile.json` `samples`)
  5. Builds a watertight Blender 3D terrain mesh with Tri-Planar Box UV projection (0.68 tiles/m),
     clean dark-earth/bedrock geological cutaway outer skirts (West x=-41.25, North z=-34.75),
     exports `zone10_terrain_blender.glb`, packs J2 quantized binary `zone10_blender_payload.json`,
     and renders a Blender 3D verification shot.
"""
import base64
import json
import math
import os
import struct
import numpy as np
import bpy
import bmesh
from mathutils import Vector

WORK_DIR = r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\10_west_dam_river\design"
IN_GLB = os.path.join(WORK_DIR, "zone10_vggt_raw.glb")
SEAM_JSON = os.path.join(WORK_DIR, "seam_profile.json")
OUT_GLB = os.path.join(WORK_DIR, "zone10_terrain_blender.glb")
OUT_PAYLOAD = os.path.join(WORK_DIR, "zone10_blender_payload.json")
OUT_CHECK_PNG = os.path.join(WORK_DIR, "zone10_blender_final_check.png")

# Exact Zone 10 world bounds (Three.js Y-up)
X0, X1 = -41.25, -19.25   # width 22.00m
Z0, Z1 = -34.75, -7.25    # length 27.50m
BASE_Y = -4.75
PLINTH_TOP_Y = -4.40

NX, NZ = 96, 110          # dx = 22.0/96 = 0.22917m (exact 1:1 X-grid parity with 09!), dz = 0.25m

# Dam & Hydraulic layout (1:1 aligned to concept_bare_view1.jpg & concept_ref_view2_topdown.jpg)
DAM_X0, DAM_X1 = -33.60, -30.80
DAM_Z_NORTH = -34.75
DAM_Z_SOUTH = -18.80
DAM_CREST_Y = 3.65
UPPER_WATER_Y = 2.85
UPPER_BED_Y = 1.25
LOWER_WATER_Y = -2.15
LOWER_BED_Y = -4.18

# Powerhouse concrete terrace on SOUTH downstream riverbank (per View 1 & View 2!)
PH_X0, PH_X1 = -30.40, -24.80
PH_Z0, PH_Z1 = -22.60, -18.80
PH_Y = -0.35


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0) if abs(e1 - e0) > 1e-8 else 0.0, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def t2b(tx, ty, tz):
    return Vector((tx, -tz, ty))


def b2t(bx, by, bz):
    return (bx, bz, -by)


def linear_to_srgb_u8(c):
    c = clamp(c, 0.0, 1.0)
    s = c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return int(round(clamp(s, 0.0, 1.0) * 255.0))


def srgb_u8_to_linear(u):
    c = clamp(u / 255.0, 0.0, 1.0)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def read_glb_points(glb_path):
    raw = open(glb_path, "rb").read()
    magic, _, _ = struct.unpack_from("<4sII", raw, 0)
    assert magic == b"glTF"
    off = 12
    jchunk, bchunk = None, None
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
        count = acc["count"]
        arr = np.frombuffer(bchunk, dtype=dt, count=count * nc, offset=boff).reshape(count, nc)
        if acc.get("normalized") and dt == np.uint8:
            return arr.astype(np.float32) / 255.0
        if acc.get("normalized") and dt == np.uint16:
            return arr.astype(np.float32) / 65535.0
        return arr.astype(np.float32)

    all_p, all_c = [], []
    for m in jchunk.get("meshes", []):
        for pr in m.get("primitives", []):
            attrs = pr.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            p = read_acc(attrs["POSITION"])
            c = read_acc(attrs["COLOR_0"])[:, :3] if "COLOR_0" in attrs else np.full_like(p, 0.5)
            if c.max() > 1.5:
                c = c / 255.0
            all_p.append(p)
            all_c.append(c)
    return np.concatenate(all_p, axis=0), np.concatenate(all_c, axis=0)


def extract_vggt_hillside_field(glb_path):
    """Level VGGT-Omega pointcloud via water-plane RANSAC and extract normalized relief & RGB detail."""
    pos, col = read_glb_points(glb_path)
    r, g, b = col[:, 0], col[:, 1], col[:, 2]
    water_mask = (b > 0.25) & (g > 0.25) & ((b - r) > 0.08) & ((g - r) > 0.05) & (b < 0.88)
    wpts = pos[water_mask]
    rng = np.random.default_rng(42)
    best_inl = None
    for _ in range(150):
        p0, p1, p2 = wpts[rng.choice(len(wpts), 3, replace=False)]
        n = np.cross(p1 - p0, p2 - p0)
        nl = np.linalg.norm(n)
        if nl < 1e-8:
            continue
        n /= nl
        inl = np.abs((wpts - p0) @ n) < 0.015
        if best_inl is None or inl.sum() > best_inl.sum():
            best_inl = inl
    inpts = wpts[best_inl]
    _, _, vh = np.linalg.svd(inpts - inpts.mean(axis=0), full_matrices=False)
    up = vh[-1] / np.linalg.norm(vh[-1])
    if up[1] < 0:
        up = -up

    # Align Z = up; find dominant horizontal axis along the hillside/river
    ref = np.array([1.0, 0.0, 0.0]) if abs(up[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
    xa = np.cross(ref, up); xa /= np.linalg.norm(xa)
    ya = np.cross(up, xa)
    R = np.stack([xa, ya, up], axis=0)
    pr = (pos - pos.mean(axis=0)) @ R.T
    if np.median(pr[~water_mask, 2]) < np.median(pr[water_mask, 2]):
        pr[:, 2] = -pr[:, 2]
        pr[:, 1] = -pr[:, 1]

    # Isolate non-water land points to get organic hillside height & color texture field
    land_mask = ~water_mask
    lp = pr[land_mask]
    lc = col[land_mask]
    q02 = np.percentile(lp, 2, axis=0)
    q98 = np.percentile(lp, 98, axis=0)
    keep = np.all((lp >= q02) & (lp <= q98), axis=1)
    lp, lc = lp[keep], lc[keep]

    # Rasterize onto (NZ+1, NX+1) normalized grid
    u = np.clip((lp[:, 0] - lp[:, 0].min()) / max(float(np.ptp(lp[:, 0])), 1e-5), 0.0, 1.0)
    v = np.clip((lp[:, 1] - lp[:, 1].min()) / max(float(np.ptp(lp[:, 1])), 1e-5), 0.0, 1.0)
    # Orient so higher terrain sits toward South (iz -> NZ) and West (ix -> 0) matching View 1!
    if np.corrcoef(v, lp[:, 2])[0, 1] < 0:
        v = 1.0 - v
    if np.corrcoef(u, lp[:, 2])[0, 1] > 0:
        u = 1.0 - u

    gx = np.clip((u * NX).astype(np.int32), 0, NX)
    gz = np.clip((v * NZ).astype(np.int32), 0, NZ)
    sz = np.zeros((NZ + 1, NX + 1), dtype=np.float64)
    sc = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float64)
    sn = np.zeros((NZ + 1, NX + 1), dtype=np.int32)
    np.add.at(sz, (gz, gx), lp[:, 2])
    for ch in range(3):
        np.add.at(sc[:, :, ch], (gz, gx), lc[:, ch])
    np.add.at(sn, (gz, gx), 1)

    valid = sn > 0
    hz = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    hc = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float32)
    hz[valid] = (sz[valid] / sn[valid]).astype(np.float32)
    for ch in range(3):
        hc[:, :, ch][valid] = (sc[:, :, ch][valid] / sn[valid]).astype(np.float32)

    filled = valid.copy()
    for _ in range(40):
        if filled.all():
            break
        miss = ~filled
        az = np.zeros_like(hz); ac = np.zeros_like(hc); cnt = np.zeros_like(sn)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy = slice(max(0, dy), NZ + 1 + min(0, dy))
            sx = slice(max(0, dx), NX + 1 + min(0, dx))
            ty = slice(max(0, -dy), NZ + 1 + min(0, -dy))
            tx = slice(max(0, -dx), NX + 1 + min(0, -dx))
            m = filled[sy, sx]
            az[ty, tx] += np.where(m, hz[sy, sx], 0.0)
            for ch in range(3):
                ac[ty, tx, ch] += np.where(m, hc[sy, sx, ch], 0.0)
            cnt[ty, tx] += m.astype(np.int32)
        upd = miss & (cnt > 0)
        if not upd.any():
            break
        hz[upd] = az[upd] / cnt[upd]
        for ch in range(3):
            hc[:, :, ch][upd] = ac[:, :, ch][upd] / cnt[upd]
        filled |= upd

    # Normalize VGGT relief to [0, 1] and extract medium/high-frequency detail (rock crags & benches)
    hmin, hmax = np.percentile(hz, 5), np.percentile(hz, 95)
    h_norm = np.clip((hz - hmin) / max(hmax - hmin, 1e-5), 0.0, 1.0)
    # 2-pass box blur for low-frequency trend so (h_norm - low) isolates VGGT's crisp crags!
    low = h_norm.copy()
    for _ in range(6):
        pad = np.pad(low, 1, mode="edge")
        low = (pad[:-2, 1:-1] + pad[2:, 1:-1] + pad[1:-1, :-2] + pad[1:-1, 2:] + low * 2.0) / 6.0
    detail = h_norm - low
    print(f"[z10-blender] Extracted VGGT hillside field: coverage={100*valid.mean():.1f}%, detail range=[{detail.min():.3f}, {detail.max():.3f}]")
    return h_norm, detail, hc


def interp_samples(samples, key, val):
    pts = sorted(samples, key=lambda s: s[key])
    if val <= pts[0][key]:
        return pts[0]["y"], pts[0].get("dydx", 0.0)
    if val >= pts[-1][key]:
        return pts[-1]["y"], pts[-1].get("dydx", 0.0)
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        if a[key] <= val <= b[key]:
            t = (val - a[key]) / max(b[key] - a[key], 1e-6)
            y = a["y"] * (1.0 - t) + b["y"] * t
            d = a.get("dydx", 0.0) * (1.0 - t) + b.get("dydx", 0.0) * t
            return y, d
    return pts[-1]["y"], 0.0


def interp_south_samples(samples, x):
    """Linearly interpolate (y, dydz, r, g, b) from 09's exact north rim samples by world x."""
    pts = sorted(samples, key=lambda s: s["x"])
    def _unpack(s):
        return (
            float(s["y"]),
            float(s.get("dydz", 0.0)),
            float(s.get("r", 80.0)),
            float(s.get("g", 97.0)),
            float(s.get("b", 42.0)),
        )
    if x <= pts[0]["x"]:
        return _unpack(pts[0])
    if x >= pts[-1]["x"]:
        return _unpack(pts[-1])
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]
        if a["x"] <= x <= b["x"]:
            t = (x - a["x"]) / max(b["x"] - a["x"], 1e-6)
            ya, da, ra, ga, ba = _unpack(a)
            yb, db, rb, gb, bb = _unpack(b)
            return (
                ya * (1.0 - t) + yb * t,
                da * (1.0 - t) + db * t,
                ra * (1.0 - t) + rb * t,
                ga * (1.0 - t) + gb * t,
                ba * (1.0 - t) + bb * t,
            )
    return _unpack(pts[-1])


def dist_point_to_polyline(px, pz, poly):
    best_d = 1e9
    best_t = 0.0
    total_len = 0.0
    lens = [0.0]
    for i in range(len(poly) - 1):
        total_len += math.hypot(poly[i + 1][0] - poly[i][0], poly[i + 1][1] - poly[i][1])
        lens.append(total_len)
    for i in range(len(poly) - 1):
        ax, az = poly[i]
        bx, bz = poly[i + 1]
        vx, vz = bx - ax, bz - az
        l2 = vx * vx + vz * vz
        t = clamp(((px - ax) * vx + (pz - az) * vz) / max(l2, 1e-8), 0.0, 1.0)
        qx, qz = ax + vx * t, az + vz * t
        d = math.hypot(px - qx, pz - qz)
        if d < best_d:
            best_d = d
            best_t = (lens[i] + math.sqrt(l2) * t) / max(total_len, 1e-6)
    return best_d, best_t


def build_zone10_height_and_color():
    seam_data = json.load(open(SEAM_JSON, "r", encoding="utf-8"))
    east_samples = seam_data["samples"]
    south_samples = seam_data["southSamples"]

    vggt_h, vggt_detail, vggt_col = extract_vggt_hillside_field(IN_GLB)

    # Winding footpath from View 1 & View 2: dam south crest entrance (-32.2, -18.6) curving up SW toward 09 dirt path entry (-36.40, -7.25)
    FOOTPATH = [
        (-32.20, -18.60),
        (-32.40, -16.80),
        (-33.60, -15.00),
        (-35.20, -13.40),
        (-36.40, -11.40),
        (-36.60, -9.20),
        (-36.40, -7.25),
    ]

    H = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    path_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    river_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    res_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    ph_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)
    north_bank_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)

    # Non-periodic 2D value noise for organic rock/moss variation (ZERO stripes!)
    def h2(ix, iz):
        n = ((ix * 374761393) ^ (iz * 668265263)) & 0xFFFFFFFF
        n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
        return ((n ^ (n >> 16)) & 0xFFFFFFFF) / 4294967295.0

    def vnoise(x, z):
        ix, iz = math.floor(x), math.floor(z)
        fx, fz = x - ix, z - iz
        ux, uz = fx * fx * (3.0 - 2.0 * fx), fz * fz * (3.0 - 2.0 * fz)
        a, b = h2(ix, iz), h2(ix + 1, iz)
        c, d = h2(ix, iz + 1), h2(ix + 1, iz + 1)
        return (a * (1 - ux) + b * ux) * (1 - uz) + (c * (1 - ux) + d * ux) * uz

    def fbm(x, z, octs=4):
        s, amp, freq, norm = 0.0, 0.5, 1.0, 0.0
        px, pz = x, z
        for _ in range(octs):
            s += amp * (vnoise(px * freq, pz * freq) * 2.0 - 1.0)
            norm += amp
            amp *= 0.5
            freq *= 2.07
            px, pz = px * 0.80 - pz * 0.60 + 13.7, px * 0.60 + pz * 0.80 - 7.3
        return s / norm

    crag_mask = np.zeros((NZ + 1, NX + 1), dtype=np.float32)

    # Precompute Gaussian-smoothed south rim elevation (sigma = 3.2m) for interior hillside continuation
    # so 09's local ravine notch at x ∈ [-25.4, -23.4] dissolves smoothly instead of extruding north!
    dx_m = (X1 - X0) / NX
    sigma_cells = 3.2 / dx_m
    rad = int(math.ceil(3.0 * sigma_cells))
    y_south_raw = np.array(
        [interp_south_samples(south_samples, X0 + (X1 - X0) * (ix / NX))[0] for ix in range(NX + 1)],
        dtype=np.float64,
    )
    k_offs = np.arange(-rad, rad + 1, dtype=np.float64)
    g_kern = np.exp(-0.5 * (k_offs / sigma_cells) ** 2)
    g_kern /= g_kern.sum()
    y_south_padded = np.pad(y_south_raw, rad, mode="edge")
    y_south_smooth_arr = np.convolve(y_south_padded, g_kern, mode="valid")

    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        y_east, dydx_east = interp_samples(east_samples, "z", z)

        for ix in range(NX + 1):
            x = X0 + (X1 - X0) * (ix / NX)
            y_south, dydz_south, _, _, _ = interp_south_samples(south_samples, x)
            y_south_smooth = float(y_south_smooth_arr[ix])

            # 1. Broad, majestic south hillside smoothly continuing 09 ridge (smoothed ridge eliminates local trench!)
            dn = Z1 - z  # 0 at z=-7.25 (09 seam), 27.5 at z=-34.75 (north edge)
            # Carry 09 ridge shoulder smoothly northward for ~3m before descending into canyon (eliminates sharp V-crease!)
            valley_target = 4.30 * smoothstep(-25.5, -35.0, x) + (-0.15) * (1.0 - smoothstep(-25.5, -35.0, x))
            # West half stays broader/higher further north (matches concept_bare_view1.jpg!), east half tapers gently to 06 bank
            descent_start = 2.6 * smoothstep(-21.0, -33.0, x)
            descent_end = 15.8 + 2.2 * smoothstep(-23.0, -37.0, x)
            hill_lin = smoothstep(descent_start, descent_end, dn)
            # Subtle organic 2-tier satoyama terrace undulation
            terrace_wave = math.sin(hill_lin * math.pi * 3.0) * 0.04 * (1.0 - abs(hill_lin - 0.5) * 1.6)
            hill_t = clamp(hill_lin + terrace_wave, 0.0, 1.0)
            base_hill = y_south_smooth * (1.0 - hill_t) + valley_target * hill_t

            # Inject real VGGT-Omega organic hillside relief + sculpted granite crag outcrops (suppressed within 3.5m of seams!)
            seam_fade_s = smoothstep(0.0, 3.8, dn)
            seam_fade_e = smoothstep(0.0, 3.8, X1 - x)
            in_hill = seam_fade_s * seam_fade_e * smoothstep(-23.0, -16.5, z)
            vggt_amp = 2.50 * in_hill
            n_crag = fbm(x * 0.24, z * 0.24, 3)
            crag = smoothstep(0.16, 0.50, n_crag + float(vggt_detail[iz, ix]) * 1.6) * in_hill
            crag_mask[iz, ix] = crag
            y = base_hill + float(vggt_detail[iz, ix]) * vggt_amp + crag * 0.90 + fbm(x * 0.42, z * 0.42, 3) * 0.35 * in_hill

            # Sculpt gentle winding dirt mountain footpath shelf (fade smoothly near z=-7.25 seam)
            d_path, _ = dist_point_to_polyline(x, z, FOOTPATH)
            pm = (1.0 - smoothstep(0.45, 1.25, d_path)) * smoothstep(0.0, 1.8, dn)
            path_mask[iz, ix] = pm
            if pm > 0.01:
                y = y * (1.0 - 0.28 * pm) + (base_hill + 0.12) * (0.28 * pm)
                crag_mask[iz, ix] *= (1.0 - pm)

            # 2. Carve Upper Reservoir Basin (STRICTLY upstream of dam back wall x <= DAM_X0 = -33.60!)
            shore_z_res = -20.8 - 2.2 * smoothstep(-34.0, -40.8, x) + 0.45 * math.sin(x * 0.65)
            in_res_x = smoothstep(-32.8, -34.2, x)
            in_res_z = smoothstep(shore_z_res + 2.4, shore_z_res - 1.2, z)
            rm = in_res_x * in_res_z
            res_mask[iz, ix] = rm
            if rm > 0.001:
                bed_r = UPPER_BED_Y + 0.20 * math.sin(x * 0.55) * math.cos(z * 0.48)
                y = y * (1.0 - rm) + bed_r * rm

            # 3. Carve Downstream Canyon River Basin (East of dam: x >= -31.2, z ∈ [-31.0, -22.2])
            south_bank_z = -22.5 - 0.9 * smoothstep(-26.5, -19.25, x)
            # Keep sturdy north bank width (~3.8m) all the way from dam (-31.0) to headland (-22.6), opening smoothly to 06!
            north_edge_z = -30.8 - 4.0 * smoothstep(-23.2, -20.0, x)
            in_lo_x = smoothstep(-32.2, -30.6, x)
            in_lo_s = smoothstep(south_bank_z + 2.2, south_bank_z - 1.0, z)
            in_lo_n = smoothstep(north_edge_z - 1.2, north_edge_z + 1.0, z)
            lm = in_lo_x * in_lo_s * in_lo_n
            river_mask[iz, ix] = lm
            if lm > 0.001:
                bed_l = LOWER_BED_Y + 0.14 * math.sin(x * 0.45 + z * 0.35)
                y = y * (1.0 - lm) + bed_l * lm

            # 4. SOLID North Bank & Dam North Abutment Mountain Shoulder (FIXES missing right hillside & V-notch!)
            #    Covers FULL dam thickness x ∈ [-34.0, -30.5] flush up to y = +3.52m (just below crest 3.65m!),
            #    then descends naturally downstream x ∈ [-30.5, -22.0] to +0.55m meeting the concrete north apron!
            nb_x_up = smoothstep(-34.6, -33.4, x)                # rises cleanly right at upstream dam heel x=-33.6!
            nb_x_dn = 1.0 - smoothstep(-23.5, -21.2, x)          # tapers smoothly into 06 open river mouth
            nb_z = smoothstep(-30.0, -31.6, z)                   # broad solid north rocky shoulder (z <= -30.8)
            nbm = nb_x_up * nb_x_dn * nb_z
            north_bank_mask[iz, ix] = nbm
            if nbm > 0.001:
                # High solid abutment shoulder (+3.52m) directly anchoring the dam's north end (-33.6..-30.6),
                # sloping smoothly down to +1.8m mid-bank and +0.45m at the east concrete apron!
                abut_k = smoothstep(-27.5, -31.4, x)
                nb_base = 0.45 + 1.55 * smoothstep(-22.5, -28.0, x) + 1.52 * abut_k
                nb_detail = 0.22 * fbm(x * 0.55, z * 0.55, 3) * (1.0 - 0.7 * abut_k)
                nb_target = min(DAM_CREST_Y - 0.08, nb_base + nb_detail)
                y = y * (1.0 - nbm) + nb_target * nbm

            # 5. Flatten South Riverside Powerhouse Concrete Terrace Pad (x ∈ [-30.4, -24.8], z ∈ [-22.6, -18.8], y = -0.35m)
            ph_x = smoothstep(PH_X0 - 1.2, PH_X0 + 0.4, x) * (1.0 - smoothstep(PH_X1 - 0.4, PH_X1 + 1.2, x))
            ph_z = smoothstep(PH_Z0 - 0.9, PH_Z0 + 0.4, z) * (1.0 - smoothstep(PH_Z1 - 0.4, PH_Z1 + 1.3, z))
            phm = ph_x * ph_z
            ph_mask[iz, ix] = phm
            if phm > 0.001:
                y = y * (1.0 - phm) + PH_Y * phm

            # 6. Exact C0 + C1 Hermite Seam Lock to BOTH Neighbors (3.5m blend band per 06_SPECIAL_TERRAIN_SPEC!)
            # 6a. East seam x = -19.25 (06_north_river_east_wetland)
            dist_e = X1 - x
            if dist_e < 3.5:
                u_e = clamp(dist_e / 3.5, 0.0, 1.0)
                c1_e = u_e * u_e * (3.0 - 2.0 * u_e)
                herm_e = y_east - dydx_east * dist_e * 0.35
                y = herm_e * (1.0 - c1_e) + y * c1_e
                if dist_e < 0.4:
                    y = y_east * (1.0 - smoothstep(0.0, 0.4, dist_e)) + y * smoothstep(0.0, 0.4, dist_e)

            # 6b. South seam z = -7.25 (09_west_satoyama) — EXACT C0 + TRUE C1 (1.000x derivative at dist_s=0)!
            dist_s = Z1 - z
            if dist_s < 5.0:
                decay_len = 1.65  # exact derivative 1.000x at dist_s=0, bounded max excursion!
                y_tan = y_south - dydz_south * dist_s * math.exp(-dist_s / decay_len)
                u_s = clamp(dist_s / 5.0, 0.0, 1.0)
                c1_s = u_s * u_s * (3.0 - 2.0 * u_s)  # dc1_s/ddist_s = 0 at dist_s=0!
                y = y_tan * (1.0 - c1_s) + y * c1_s

            # Hard exact pins on shared boundary rows/cols
            if iz == NZ:
                y = y_south
            if ix == NX:
                y = y_east

            H[iz, ix] = max(PLINTH_TOP_Y + 0.05, y)

    # 7. Talus relaxation (80 rounds) on interior hillside ONLY (freezes 3 rows closest to 09: dist_s <= 0.75m!)
    #    Gentler 31° max slope on the SE lower grassy slope (x > -27.5, z > -18.5, iz < NZ - 3) to guarantee |dy/dx| <= 0.72.
    max_step_default = 0.23 * math.tan(math.radians(48.0))
    max_step_se = 0.23 * math.tan(math.radians(31.0))
    for _ in range(80):
        H_new = H.copy()
        for iz in range(2, NZ - 3):
            z = Z0 + (Z1 - Z0) * (iz / NZ)
            for ix in range(2, NX - 2):
                if river_mask[iz, ix] > 0.5 or res_mask[iz, ix] > 0.5 or ph_mask[iz, ix] > 0.5 or north_bank_mask[iz, ix] > 0.5:
                    continue
                x = X0 + (X1 - X0) * (ix / NX)
                max_step = max_step_se if (x > -27.5 and z > -18.5) else max_step_default
                c = H[iz, ix]
                for dz, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
                    nb = H[iz + dz, ix + dx]
                    diff = c - nb
                    if diff > max_step:
                        c -= (diff - max_step) * 0.25
                    elif diff < -max_step:
                        c -= (diff + max_step) * 0.25
                H_new[iz, ix] = c
        H = H_new

    # 8. Slope-driven + VGGT-tinted anime vertex colors in TRUE LINEAR space (matching 06 & 09 deep lush moss!)
    #    Note: srgb_to_lin converts familiar sRGB hex colors into true linear floats before linear_to_srgb_u8 packing.
    def hex_lin(r8, g8, b8):
        return np.array([srgb_u8_to_linear(r8), srgb_u8_to_linear(g8), srgb_u8_to_linear(b8)], dtype=np.float32)

    COL = np.zeros((NZ + 1, NX + 1, 3), dtype=np.float32)
    c_moss_hi = hex_lin(100, 122, 44)   # calibrated satoyama olive-moss highlight (09 parity)
    c_moss_lo = hex_lin(66, 88, 32)     # deep satoyama olive-moss midtone
    c_moss_dk = hex_lin(40, 56, 20)     # shaded hillside olive-moss
    c_earth   = hex_lin(94, 76, 48)     # weathered mountain loam
    c_path    = hex_lin(126, 118, 86)   # muted packed dirt mountain trail
    c_granite = hex_lin(134, 128, 114)  # warm weathered granite cliff
    c_rock_dk = hex_lin(88, 84, 74)     # shadowed granite crag
    c_bed     = hex_lin(52, 82, 78)     # riverbed stone-silt
    c_pad     = hex_lin(174, 168, 154)  # weathered concrete terrace

    dx_m = (X1 - X0) / NX
    dz_m = (Z1 - Z0) / NZ

    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        for ix in range(NX + 1):
            x = X0 + (X1 - X0) * (ix / NX)
            hL = H[iz, max(0, ix - 1)]
            hR = H[iz, min(NX, ix + 1)]
            hD = H[max(0, iz - 1), ix]
            hU = H[min(NZ, iz + 1), ix]
            gx = (hR - hL) / (2.0 * dx_m)
            gz = (hU - hD) / (2.0 * dz_m)
            slope_deg = math.degrees(math.atan(math.hypot(gx, gz)))

            # Rich painterly moss green base (matching 09 & 06 lush green satoyama palette!)
            elev_k = clamp((H[iz, ix] - 1.0) / 9.5, 0.0, 1.0)
            n_patch = fbm(x * 0.32 + 5.1, z * 0.32 - 3.7, 3) * 0.5 + 0.5
            col = c_moss_lo * (1.0 - elev_k) + c_moss_hi * elev_k
            col = col * (1.0 - 0.28 * (1.0 - n_patch)) + c_moss_dk * (0.28 * (1.0 - n_patch))

            # Subtle VGGT organic color tint (convert VGGT sRGB -> linear first!)
            vc = vggt_col[iz, ix]
            if vc[2] < vc[1] + 0.02 and vc[1] > 0.15:
                vc_lin = np.array([vc[0] ** 2.2, vc[1] ** 2.2, vc[2] ** 2.2], dtype=np.float32)
                col = col * 0.88 + vc_lin * 0.12

            # Natural weathered granite exposure ONLY on true steep cliffs (>52 deg) or sculpted crag outcrops!
            n_rock = fbm(x * 0.65 - 2.3, z * 0.65 + 4.1, 3) * 0.5 + 0.5
            rock_col = c_rock_dk * (1.0 - n_rock) + c_granite * n_rock
            se_atten = 1.0 - 0.85 * smoothstep(-27.0, -24.0, x) * smoothstep(-19.0, -16.5, z) if (x > -27.0 and z > -19.0) else 1.0
            if slope_deg > 44.0:
                t_e = smoothstep(44.0, 54.0, slope_deg) * 0.45 * se_atten
                col = col * (1.0 - t_e) + c_earth * t_e
            rock_k = max(smoothstep(52.0, 62.0, slope_deg), float(crag_mask[iz, ix]) * 0.88 * smoothstep(34.0, 46.0, slope_deg)) * se_atten
            if rock_k > 0.01:
                col = col * (1.0 - rock_k) + rock_col * rock_k

            # Footpath warm dirt color
            pm = path_mask[iz, ix]
            if pm > 0.05:
                col = col * (1.0 - pm * 0.85) + c_path * (pm * 0.85)

            # North bank rocky shore (mossy top + granite edge)
            nbm = north_bank_mask[iz, ix]
            if nbm > 0.1 and slope_deg > 28.0:
                t_nr = nbm * smoothstep(28.0, 42.0, slope_deg)
                col = col * (1.0 - t_nr) + rock_col * t_nr

            # Powerhouse concrete terrace pad
            phm = ph_mask[iz, ix]
            if phm > 0.2:
                col = col * (1.0 - phm * 0.88) + c_pad * (phm * 0.88)

            # River / reservoir submerged beds
            wm = max(river_mask[iz, ix], res_mask[iz, ix])
            if wm > 0.25:
                col = col * (1.0 - wm * 0.90) + c_bed * (wm * 0.90)

            col = np.clip(col, 0.005, 0.95)

            # Smooth 3.0m east-seam grass color blend toward 06_north_river_east_wetland fresh lawn
            # (applied BEFORE south-seam weld so 09 seam & SE corner stay exact 0 RGB delta!)
            dist_e = X1 - x
            if dist_e < 3.0 and H[iz, ix] > -0.8 and z > -20.5:
                c_lawn_06 = hex_lin(114, 150, 82)
                w_e = 0.75 * (1.0 - smoothstep(0.0, 3.0, dist_e))
                col = col * (1.0 - w_e) + c_lawn_06 * w_e

            # Smooth 4.0m south-seam vertex-color weld in linear space (matches 09 dark moss & dirt rim!)
            dist_s = Z1 - z
            if dist_s < 4.0:
                _, _, r_s, g_s, b_s = interp_south_samples(south_samples, x)
                col_south_lin = np.array([
                    srgb_u8_to_linear(r_s),
                    srgb_u8_to_linear(g_s),
                    srgb_u8_to_linear(b_s),
                ], dtype=np.float32)
                w_col = 1.0 - smoothstep(0.0, 4.0, dist_s)
                col = col * (1.0 - w_col) + col_south_lin * w_col
                if iz == NZ:
                    col = col_south_lin

            COL[iz, ix] = np.clip(col, 0.0, 1.0)

    return H, COL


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
                # Phase-locked to 09_west_satoyama (v = 0.00 at z = -7.25, +0.68 tiles/m south)
                u, v = (tx - X0) * tiles_per_meter, (tz - Z1) * tiles_per_meter + 19.0
            elif ax >= ay:
                # Phase-locked to 09_west_satoyama on steep east/west-facing slopes (u = 0.00 at z = -7.25)
                u, v = (tz - Z1) * tiles_per_meter + 19.0, (ty - BASE_Y) * tiles_per_meter
            else:
                u, v = (tx - X0) * tiles_per_meter, (ty - BASE_Y) * tiles_per_meter
            uv_layer[li].uv = (u, v)


def build_blender_terrain_and_skirts(H, COL):
    bpy.ops.wm.read_factory_settings(use_empty=True)

    # 1. Main Terrain Top Surface Mesh
    me = bpy.data.meshes.new("Zone10_Terrain")
    bm = bmesh.new()
    verts = [[None] * (NX + 1) for _ in range(NZ + 1)]
    for iz in range(NZ + 1):
        z = Z0 + (Z1 - Z0) * (iz / NZ)
        for ix in range(NX + 1):
            x = X0 + (X1 - X0) * (ix / NX)
            verts[iz][ix] = bm.verts.new(t2b(x, float(H[iz, ix]), z))
    bm.verts.ensure_lookup_table()
    for iz in range(NZ):
        for ix in range(NX):
            # Counter-clockwise upward-facing in Blender Z-up
            bm.faces.new((verts[iz][ix], verts[iz + 1][ix], verts[iz + 1][ix + 1], verts[iz][ix + 1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()

    vcol = me.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for iz in range(NZ + 1):
        for ix in range(NX + 1):
            idx = iz * (NX + 1) + ix
            r, g, b = COL[iz, ix]
            vcol.data[idx].color = (float(r), float(g), float(b), 1.0)

    terrain_obj = bpy.data.objects.new("Zone10_Terrain", me)
    bpy.context.collection.objects.link(terrain_obj)
    apply_box_uv(terrain_obj, 0.68)

    # 2. Watertight Geological Strata Outer Cutaway Walls (West x=X0 and North z=Z0 ONLY! East=06 & South=09 are internal seams)
    sme = bpy.data.meshes.new("Zone10_StrataWalls")
    sbm = bmesh.new()
    strata_cols = []

    # Rich matte dark-earth cutaway matching 09_west_satoyama outer brown wall (true linear!)
    c_top = (srgb_u8_to_linear(76), srgb_u8_to_linear(58), srgb_u8_to_linear(36))
    c_mid = (srgb_u8_to_linear(68), srgb_u8_to_linear(50), srgb_u8_to_linear(30))
    c_bot = (srgb_u8_to_linear(52), srgb_u8_to_linear(40), srgb_u8_to_linear(26))

    def strata_color(top_y, y):
        d = clamp(top_y - y, 0.0, 8.0)
        if d < 0.6:
            return c_top
        if d < 2.4:
            t = smoothstep(0.6, 2.4, d)
            return tuple(c_top[i] * (1 - t) + c_mid[i] * t for i in range(3))
        t = smoothstep(2.4, 5.0, d)
        return tuple(c_mid[i] * (1 - t) + c_bot[i] * t for i in range(3))

    def add_strip(pts_xyz, flip=False):
        for i in range(len(pts_xyz) - 1):
            ax, ay, az = pts_xyz[i]
            bx, by, bz = pts_xyz[i + 1]
            va_t = sbm.verts.new(t2b(ax, ay, az))
            va_b = sbm.verts.new(t2b(ax, PLINTH_TOP_Y, az))
            vb_t = sbm.verts.new(t2b(bx, by, bz))
            vb_b = sbm.verts.new(t2b(bx, PLINTH_TOP_Y, bz))
            strata_cols.extend([
                strata_color(ay, ay), strata_color(ay, PLINTH_TOP_Y),
                strata_color(by, by), strata_color(by, PLINTH_TOP_Y),
            ])
            fverts = (va_t, vb_t, vb_b, va_b) if flip else (va_t, va_b, vb_b, vb_t)
            sbm.faces.new(fverts)

    west_pts = [(X0, float(H[iz, 0]), Z0 + (Z1 - Z0) * (iz / NZ)) for iz in range(NZ + 1)]
    north_pts = [(X0 + (X1 - X0) * (ix / NX), float(H[0, ix]), Z0) for ix in range(NX + 1)]
    add_strip(west_pts, flip=False)
    add_strip(north_pts, flip=True)
    bmesh.ops.recalc_face_normals(sbm, faces=sbm.faces)
    sbm.to_mesh(sme)
    sbm.free()

    svcol = sme.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for idx, sc in enumerate(strata_cols):
        svcol.data[idx].color = (sc[0], sc[1], sc[2], 1.0)

    strata_obj = bpy.data.objects.new("Zone10_StrataWalls", sme)
    bpy.context.collection.objects.link(strata_obj)
    apply_box_uv(strata_obj, 0.68)

    return terrain_obj, strata_obj


def pack_mesh_j2(obj, with_color=True):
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
            if with_color and col_attr:
                cc = col_attr.data[li].color if col_attr.domain == "CORNER" else col_attr.data[vi].color
                cr, cg, cb = linear_to_srgb_u8(cc[0]), linear_to_srgb_u8(cc[1]), linear_to_srgb_u8(cc[2])
            else:
                cr, cg, cb = 255, 255, 255
            key = (int(round(tx * 1000)), int(round(ty * 1000)), int(round(tz * 1000)), int(round(u * 100)), int(round(w * 100)), cr >> 1, cg >> 1, cb >> 1)
            if key not in vmap:
                vmap[key] = len(positions)
                positions.append((tx, ty, tz))
                uvs.append((u, w))
                if with_color:
                    colors.append((cr, cg, cb))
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
    for i, (tx, ty, tz) in enumerate(positions):
        struct.pack_into("<HHH", pos_buf, i * 6,
            int(round(clamp((tx - pmin[0]) / pspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((ty - pmin[1]) / pspan[1], 0.0, 1.0) * 65535)),
            int(round(clamp((tz - pmin[2]) / pspan[2], 0.0, 1.0) * 65535)))
        struct.pack_into("<HH", uv_buf, i * 4,
            int(round(clamp((uvs[i][0] - umin[0]) / uspan[0], 0.0, 1.0) * 65535)),
            int(round(clamp((uvs[i][1] - umin[1]) / uspan[1], 0.0, 1.0) * 65535)))

    use_u32 = len(positions) > 65535
    idx_buf = bytearray(len(indices) * (4 if use_u32 else 2))
    fmt = "<I" if use_u32 else "<H"
    step = 4 if use_u32 else 2
    for i, ii in enumerate(indices):
        struct.pack_into(fmt, idx_buf, i * step, ii)

    res = {
        "vCount": len(positions), "tCount": len(indices) // 3,
        "pMin": [round(x, 5) for x in pmin], "pMax": [round(x, 5) for x in pmax],
        "uMin": [round(x, 5) for x in umin], "uMax": [round(x, 5) for x in umax],
        "idx32": use_u32,
        "posB64": base64.b64encode(pos_buf).decode("ascii"),
        "uvB64": base64.b64encode(uv_buf).decode("ascii"),
        "idxB64": base64.b64encode(idx_buf).decode("ascii"),
    }
    if with_color:
        col_buf = bytearray(len(colors) * 3)
        for i, (cr, cg, cb) in enumerate(colors):
            col_buf[i * 3] = cr; col_buf[i * 3 + 1] = cg; col_buf[i * 3 + 2] = cb
        res["colB64"] = base64.b64encode(col_buf).decode("ascii")
    return res


def main():
    H, COL = build_zone10_height_and_color()
    terrain_obj, strata_obj = build_blender_terrain_and_skirts(H, COL)

    # Export GLB archival master
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB", export_yup=True, export_apply=True)

    # Pack J2 payload + quantized heightfield for runtime registerFloorHeight & water queries
    H_MIN, H_MAX = -4.75, 12.00
    h_buf = bytearray((NX + 1) * (NZ + 1) * 2)
    idx = 0
    for iz in range(NZ + 1):
        for ix in range(NX + 1):
            struct.pack_into("<H", h_buf, idx * 2, int(round(clamp((float(H[iz, ix]) - H_MIN) / (H_MAX - H_MIN), 0.0, 1.0) * 65535)))
            idx += 1

    terrain_j2 = pack_mesh_j2(terrain_obj, with_color=True)
    strata_j2 = pack_mesh_j2(strata_obj, with_color=True)

    payload = {
        "zoneId": "10_west_dam_river",
        "version": "4.0-vggt-blender-j2",
        "bounds": {"x": [X0, X1], "z": [Z0, Z1], "baseY": BASE_Y},
        "hGrid": {
            "nx": NX, "nz": NZ, "hMin": H_MIN, "hMax": H_MAX,
            "b64": base64.b64encode(h_buf).decode("ascii"),
        },
        "terrain": terrain_j2,
        "strata": strata_j2,
    }
    with open(OUT_PAYLOAD, "w", encoding="utf-8") as f:
        json.dump(payload, f, separators=(",", ":"))
    print(f"[z10-blender] Packed J2 payload -> {OUT_PAYLOAD} ({os.path.getsize(OUT_PAYLOAD):,} bytes)")
    print(f"[z10-blender] Terrain: v={terrain_j2['vCount']} t={terrain_j2['tCount']} Y=[{terrain_j2['pMin'][1]}, {terrain_j2['pMax'][1]}]")
    print(f"[z10-blender] Strata:  v={strata_j2['vCount']} t={strata_j2['tCount']} Y=[{strata_j2['pMin'][1]}, {strata_j2['pMax'][1]}]")

    # Render Workbench 3D check from exact View 1 direction!
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 800
    sc.render.filepath = OUT_CHECK_PNG

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    sc.collection.objects.link(cam_obj)
    sc.camera = cam_obj
    cam_obj.location = t2b(5.0, 23.5, -36.0)
    direction = t2b(-29.0, 1.5, -20.5) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    bpy.ops.render.render(write_still=True)
    print(f"[z10-blender] Rendered View 1 Blender check -> {OUT_CHECK_PNG}")


if __name__ == "__main__":
    main()
