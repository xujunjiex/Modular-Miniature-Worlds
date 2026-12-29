import bpy
import bmesh
import math
import random
import os
from mathutils import Vector, Euler, Matrix

OUT_DIR = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design"
OUT_BLEND = os.path.join(OUT_DIR, "stage5_new_assets_showcase.blend")
OUT_GLB = os.path.join(OUT_DIR, "stage5_new_assets_showcase.glb")

# Reset scene cleanly WITHOUT disabling blender_mcp addon!
bpy.ops.wm.read_homefile(use_empty=True)

def srgb_hex(h):
    r = ((h >> 16) & 255) / 255.0
    g = ((h >> 8) & 255) / 255.0
    b = (h & 255) / 255.0
    def to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (to_lin(r), to_lin(g), to_lin(b), 1.0)

_MAT_CACHE = {}
def get_mat(name, hex_col, roughness=0.88, metallic=0.0):
    if name in _MAT_CACHE:
        return _MAT_CACHE[name]
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = srgb_hex(hex_col)
        bsdf.inputs["Roughness"].default_value = roughness
        bsdf.inputs["Metallic"].default_value = metallic
    mat.diffuse_color = srgb_hex(hex_col)
    _MAT_CACHE[name] = mat
    return mat

def make_collection(name):
    col = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(col)
    return col

def link_mesh_obj(name, bm, mat, col, loc=(0, 0, 0), rot=(0, 0, 0), smooth=False):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    obj = bpy.data.objects.new(name, me)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    col.objects.link(obj)
    return obj

def create_tapered_tube_bm(pts, radii, segs=10, cap_ends=True, ridge_amp=0.0, ridge_freq=0):
    bm = bmesh.new()
    rings = []
    n_pts = len(pts)
    for i, (pt, rad) in enumerate(zip(pts, radii)):
        if i == 0:
            tang = (pts[1] - pts[0]).normalized()
        elif i == n_pts - 1:
            tang = (pts[-1] - pts[-2]).normalized()
        else:
            tang = (pts[i + 1] - pts[i - 1]).normalized()
        ref = Vector((1, 0, 0)) if abs(tang.x) < 0.85 else Vector((0, 1, 0))
        u = tang.cross(ref).normalized()
        v = tang.cross(u).normalized()
        ring = []
        for s in range(segs):
            ang = math.tau * s / segs
            r_eff = rad * (1.0 + ridge_amp * math.sin(ang * ridge_freq + i * 0.45)) if ridge_amp > 0 else rad
            p = pt + (u * math.cos(ang) + v * math.sin(ang)) * r_eff
            ring.append(bm.verts.new(p))
        rings.append(ring)
    for i in range(n_pts - 1):
        r0, r1 = rings[i], rings[i + 1]
        for s in range(segs):
            ns = (s + 1) % segs
            bm.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
    if cap_ends and len(rings) >= 2:
        bm.faces.new(rings[0][::-1])
        bm.faces.new(rings[-1])
    return bm

def create_organic_mound_bm(rx, rz, ry, rng, subdiv=2):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=1.0)
    for v in bm.verts:
        p = v.co
        n = math.sin(p.x * 3.7 + rng.uniform(0, 0.2)) * math.cos(p.y * 4.1) * 0.14
        v.co.x = p.x * rx * (1.0 + n)
        v.co.y = p.y * ry * (1.0 - n * 0.6)
        v.co.z = max(0.0, p.z) * rz * (1.0 + n * 0.5)
    return bm

def create_stylized_rock_bm(sx, sy, sz, rng, subdiv=2, flat_top=False):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=0.5)
    ph1, ph2 = rng.uniform(0, 6.28), rng.uniform(0, 6.28)
    for v in bm.verts:
        p = v.co
        n1 = math.sin(p.x * 5.2 + ph1) * math.cos(p.y * 4.8 + ph2) * 0.16
        n2 = math.cos(p.z * 5.5 - p.x * 3.2 + ph1) * 0.12
        v.co.x = p.x * sx * (1.0 + n1)
        v.co.y = p.y * sy * (1.0 + n2)
        v.co.z = p.z * sz * (1.0 + (n1 - n2) * 0.5)
        if flat_top and v.co.z > sz * 0.26:
            v.co.z = sz * 0.26 + (v.co.z - sz * 0.26) * 0.35
        if v.co.z < -sz * 0.28:
            v.co.z = -sz * 0.28 + (v.co.z + sz * 0.28) * 0.30
    return bm

# =============================================================================
# SHARED MATERIALS (Matched 1:1 to Hikarizaka core/props palette)
# =============================================================================
MAT_SOIL       = get_mat("HK_SoilMound",     0x5b4f41, 0.96)
MAT_MOSS_DARK  = get_mat("HK_MossDark",      0x3d5c30, 0.92)
MAT_MOSS_MID   = get_mat("HK_MossMid",       0x4f763a, 0.90)
MAT_MOSS_LIGHT = get_mat("HK_MossLight",     0x698f46, 0.88)

MAT_CEDAR_BARK = get_mat("HK_CedarBark",     0x66422e, 0.92)
MAT_CEDAR_DARK = get_mat("HK_CedarFoliageD", 0x2a4b30, 0.85)
MAT_CEDAR_MID  = get_mat("HK_CedarFoliageM", 0x3b643b, 0.82)
MAT_CEDAR_TIP  = get_mat("HK_CedarFoliageL", 0x568246, 0.80)

MAT_BAMBOO_A   = get_mat("HK_BambooCulmA",   0x5b823c, 0.55)
MAT_BAMBOO_B   = get_mat("HK_BambooCulmB",   0x6f9647, 0.52)
MAT_BAMBOO_OLD = get_mat("HK_BambooCulmOld", 0x8b9452, 0.60)
MAT_BAMBOO_ND  = get_mat("HK_BambooNode",    0xc9cfa6, 0.72)
MAT_BAMBOO_LF1 = get_mat("HK_BambooLeafA",   0x4c7a36, 0.75)
MAT_BAMBOO_LF2 = get_mat("HK_BambooLeafB",   0x6b9844, 0.72)
MAT_BAMBOO_DRY = get_mat("HK_BambooLitter",  0xb59b68, 0.90)

MAT_WOOD_POST  = get_mat("HK_WeatheredWood", 0x6f5842, 0.90)
MAT_WOOD_RAIL  = get_mat("HK_WeatheredRail", 0x826a50, 0.88)
MAT_ROPE       = get_mat("HK_HempRope",      0xbda478, 0.94)
MAT_IRON_RUST  = get_mat("HK_RustIron",      0x523d32, 0.78, 0.35)

MAT_STONE_DARK = get_mat("HK_StoneDark",     0x767a72, 0.92)
MAT_STONE_MID  = get_mat("HK_StoneMid",      0x8b8e84, 0.90)
MAT_STONE_LITE = get_mat("HK_StoneLight",    0x9b9e93, 0.88)
MAT_CLOTH_RED  = get_mat("HK_FadedRedCloth", 0xa84338, 0.92)

# =============================================================================
# 1. heroTrees : japaneseCedar (Tall Stylized Japanese Sugi Cedar, H ~ 6.7m)
# =============================================================================
def build_japanese_cedar(origin_x, seed=901):
    rng = random.Random(seed)
    col = make_collection("01_heroTrees_japaneseCedar")
    ox = Vector((origin_x, 0.0, 0.0))

    # Root humus mound + moss cushions
    bm_mound = create_organic_mound_bm(0.95, 0.22, 0.90, rng, subdiv=2)
    link_mesh_obj("Cedar_RootMound", bm_mound, MAT_SOIL, col, loc=ox, smooth=True)
    for k in range(3):
        ang = k * 2.1 + 0.4
        bm_mm = create_organic_mound_bm(0.45, 0.14, 0.38, rng, subdiv=2)
        link_mesh_obj(f"Cedar_MossPatch_{k}", bm_mm, MAT_MOSS_MID if k % 2 == 0 else MAT_MOSS_DARK,
                      col, loc=ox + Vector((math.cos(ang)*0.42, math.sin(ang)*0.38, 0.02)), smooth=True)

    # Fluted slightly curved trunk (H = 6.5m)
    trunk_pts, trunk_r = [], []
    steps = 14
    for i in range(steps + 1):
        t = i / steps
        z = -0.15 + t * 6.55
        sway_x = math.sin(t * math.pi * 0.95) * 0.14
        sway_y = math.cos(t * math.pi * 0.75) * 0.08 - 0.08
        r = 0.29 * ((1.0 - t) ** 0.78) + 0.035
        if i == 0:
            r *= 1.32
        elif i == 1:
            r *= 1.12
        trunk_pts.append(Vector((sway_x, sway_y, z)))
        trunk_r.append(r)
    bm_trunk = create_tapered_tube_bm(trunk_pts, trunk_r, segs=12, ridge_amp=0.07, ridge_freq=6)
    link_mesh_obj("Cedar_Trunk", bm_trunk, MAT_CEDAR_BARK, col, loc=ox, smooth=True)

    # 5 Buttress Root Spurs gripping the ground
    for k in range(5):
        ang = k * (math.tau / 5.0) + rng.uniform(-0.22, 0.22)
        dir2 = Vector((math.cos(ang), math.sin(ang), 0.0))
        rpts = [
            dir2 * 0.14 + Vector((0, 0, 0.62)),
            dir2 * 0.34 + Vector((0, 0, 0.26)),
            dir2 * 0.62 + Vector((0, 0, 0.08)),
            dir2 * 0.88 + Vector((0, 0, -0.08)),
        ]
        bm_root = create_tapered_tube_bm(rpts, [0.11, 0.09, 0.06, 0.03], segs=7)
        link_mesh_obj(f"Cedar_RootSpur_{k}", bm_root, MAT_CEDAR_BARK, col, loc=ox, smooth=True)

    # 3 Small dead lower stub branches for authentic mountain sugi silhouette
    for k in range(3):
        z_b = 1.35 + k * 0.38
        ang = k * 2.25 + 0.7
        d = Vector((math.cos(ang), math.sin(ang), 0.0))
        pts = [Vector((0.05, 0.0, z_b)), d * 0.42 + Vector((0, 0, z_b - 0.10)), d * 0.68 + Vector((0, 0, z_b - 0.05))]
        bm_st = create_tapered_tube_bm(pts, [0.045, 0.028, 0.012], segs=6)
        link_mesh_obj(f"Cedar_DeadStub_{k}", bm_st, MAT_CEDAR_BARK, col, loc=ox, smooth=True)

    # 7 Asymmetric layered conifer tiers (drooping cedar boughs + multi-tone sculpted needle pads)
    tiers = [
        (2.15, 1.55, 7, 0.56),
        (2.85, 1.48, 7, 0.54),
        (3.55, 1.32, 6, 0.50),
        (4.25, 1.12, 6, 0.46),
        (4.90, 0.90, 5, 0.42),
        (5.50, 0.66, 5, 0.36),
        (6.05, 0.42, 4, 0.30),
    ]
    fol_mats = [MAT_CEDAR_DARK, MAT_CEDAR_MID, MAT_CEDAR_TIP]
    for ti, (tz, spread, n_boughs, pad_h) in enumerate(tiers):
        t_norm = clamp_f((tz - 2.0) / 4.5, 0.0, 1.0)
        cx = math.sin(t_norm * math.pi * 0.95) * 0.14
        cy = math.cos(t_norm * math.pi * 0.75) * 0.08 - 0.08
        center = Vector((cx, cy, tz))
        for bi in range(n_boughs):
            ang = (bi / n_boughs) * math.tau + ti * 0.68 + rng.uniform(-0.22, 0.22)
            r_bough = spread * rng.uniform(0.82, 1.15)
            d = Vector((math.cos(ang), math.sin(ang), 0.0))
            # Drooping wooden bough arm
            b_pts = [
                center + Vector((0, 0, 0.10)),
                center + d * (r_bough * 0.55) + Vector((0, 0, -0.14)),
                center + d * (r_bough * 0.92) + Vector((0, 0, -0.06)),
            ]
            bm_b = create_tapered_tube_bm(b_pts, [0.055*(1-t_norm*0.5), 0.032*(1-t_norm*0.5), 0.014], segs=6)
            link_mesh_obj(f"Cedar_Bough_{ti}_{bi}", bm_b, MAT_CEDAR_BARK, col, loc=ox, smooth=True)

            # 2 Overlapping stylized conifer foliage pads per bough (dark underside + bright outer crown)
            for sub in range(2):
                dist_f = r_bough * (0.58 if sub == 0 else 0.92)
                z_off = (-0.06 if sub == 0 else -0.02) + rng.uniform(-0.08, 0.08)
                pad_pos = center + d * dist_f + Vector((0, 0, z_off))
                bm_pad = bmesh.new()
                bmesh.ops.create_icosphere(bm_pad, subdivisions=2, radius=1.0)
                sx = (0.55 + (1.0 - t_norm) * 0.35) * (0.95 if sub == 0 else 0.78)
                sy = sx * rng.uniform(0.75, 0.95)
                sz = pad_h * (0.85 if sub == 0 else 0.70)
                for v in bm_pad.verts:
                    p = v.co
                    # Flat scalloped cedar skirt underside + stepped needle crown
                    scallop = 1.0 + 0.18 * math.sin(math.atan2(p.y, p.x) * 5.0 + bi)
                    v.co.x = p.x * sx * scallop
                    v.co.y = p.y * sy * scallop
                    v.co.z = (p.z * sz * 0.45) if p.z < 0 else (p.z * sz)
                # Orient pad along bough with slight outward droop
                rot_e = Euler((0.0, 0.22 if sub == 1 else 0.14, ang), 'XYZ')
                mat_pick = fol_mats[0] if (ti < 2 and sub == 0) else (fol_mats[2] if (ti >= 4 or sub == 1) else fol_mats[1])
                link_mesh_obj(f"Cedar_Pad_{ti}_{bi}_{sub}", bm_pad, mat_pick, col, loc=ox + pad_pos, rot=rot_e, smooth=False)

    # Crown spire tuft at very top (z ~ 6.55m)
    bm_top = bmesh.new()
    bmesh.ops.create_cone(bm_top, cap_ends=True, segments=7, radius1=0.42, radius2=0.05, depth=0.95)
    for v in bm_top.verts:
        v.co.x *= 1.0 + 0.14 * math.sin(v.co.z * 8.0 + v.co.y * 5.0)
    link_mesh_obj("Cedar_SpireTip", bm_top, MAT_CEDAR_TIP, col, loc=ox + Vector((0.04, -0.14, 6.45)), smooth=False)

def clamp_f(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)

# =============================================================================
# 2. bambooGrove : denseClump & slenderEdge (Segmented Culms + Nodal Rings + Leaves)
# =============================================================================
def build_bamboo_grove(origin_x, variant="denseClump", seed=920):
    rng = random.Random(seed)
    is_dense = (variant == "denseClump")
    col = make_collection(f"02_bambooGrove_{variant}")
    ox = Vector((origin_x, 0.0, 0.0))

    # Mossy soil base + fallen golden bamboo leaf litter patches
    bm_soil = create_organic_mound_bm(0.85 if is_dense else 0.58, 0.14, 0.80 if is_dense else 0.54, rng, subdiv=2)
    link_mesh_obj(f"Bamboo_{variant}_Mound", bm_soil, MAT_SOIL, col, loc=ox, smooth=True)
    bm_moss = create_organic_mound_bm(0.62 if is_dense else 0.42, 0.10, 0.58 if is_dense else 0.38, rng, subdiv=2)
    link_mesh_obj(f"Bamboo_{variant}_Moss", bm_moss, MAT_MOSS_MID, col, loc=ox + Vector((0.12, -0.08, 0.02)), smooth=True)

    culm_count = 9 if is_dense else 5
    culm_mats = [MAT_BAMBOO_A, MAT_BAMBOO_B, MAT_BAMBOO_OLD]
    leaf_mats = [MAT_BAMBOO_LF1, MAT_BAMBOO_LF2]

    for ci in range(culm_count):
        if ci == 0 and is_dense:
            base_r, base_ang = 0.06, 0.0
        else:
            base_ang = (ci / culm_count) * math.tau + rng.uniform(-0.25, 0.25)
            base_r = rng.uniform(0.16, 0.52 if is_dense else 0.34)
        bx = math.cos(base_ang) * base_r
        by = math.sin(base_ang) * base_r
        lean_ang = base_ang + rng.uniform(-0.35, 0.35)
        h_total = rng.uniform(3.6, 5.3) if is_dense else rng.uniform(2.5, 3.9)
        r_base = rng.uniform(0.042, 0.056) if is_dense else rng.uniform(0.028, 0.038)
        bend_mag = rng.uniform(0.45, 0.95) if is_dense else rng.uniform(0.55, 1.15)
        n_nodes = int(h_total / 0.46)

        pts, radii = [], []
        node_positions = []
        for ni in range(n_nodes + 1):
            t = ni / n_nodes
            z = -0.10 + t * h_total
            bend = (t ** 2.15) * bend_mag
            px = bx + math.cos(lean_ang) * bend
            py = by + math.sin(lean_ang) * bend
            rad = r_base * (1.0 - t * 0.58)
            p = Vector((px, py, z))
            pts.append(p)
            radii.append(rad)
            if 1 <= ni < n_nodes:
                node_positions.append((p, rad, t))

        bm_culm = create_tapered_tube_bm(pts, radii, segs=8)
        link_mesh_obj(f"Bamboo_{variant}_Culm_{ci}", bm_culm, culm_mats[ci % len(culm_mats)], col, loc=ox, smooth=True)

        # Raised Bamboo Node Rings (节环) + Upper Twig/Leaf Fans
        for nj, (np_pos, n_rad, t_n) in enumerate(node_positions):
            # Distinct pale bamboo node collar ring
            bm_ring = bmesh.new()
            bmesh.ops.create_cone(bm_ring, cap_ends=True, segments=8, radius1=n_rad*1.26, radius2=n_rad*1.22, depth=0.032)
            link_mesh_obj(f"Bamboo_{variant}_Node_{ci}_{nj}", bm_ring, MAT_BAMBOO_ND, col, loc=ox + np_pos, smooth=False)

            # Branching leaf clusters on upper 55% of culm
            if t_n > 0.42:
                n_sprays = 2 if (t_n > 0.65) else 1
                for sp in range(n_sprays):
                    s_ang = lean_ang + (sp * 2.4 - 1.2) + nj * 1.35 + rng.uniform(-0.3, 0.3)
                    sd = Vector((math.cos(s_ang), math.sin(s_ang), 0.0))
                    twig_len = rng.uniform(0.32, 0.62) * (1.15 - t_n * 0.4)
                    # Build a fan of 5 lanceolate bamboo leaf blades per spray
                    bm_lf = bmesh.new()
                    for li in range(5):
                        la = (li - 2) * 0.34
                        l_dir = Vector((math.cos(s_ang + la), math.sin(s_ang + la), 0.0))
                        l_side = Vector((-l_dir.y, l_dir.x, 0.0))
                        l_len = rng.uniform(0.28, 0.46)
                        l_wid = 0.055
                        droop = -0.10 - abs(li - 2) * 0.03
                        p0 = sd * (twig_len * 0.35) + Vector((0, 0, 0.02))
                        p1 = p0 + l_dir * (l_len * 0.42) + l_side * l_wid + Vector((0, 0, 0.04))
                        p2 = p0 + l_dir * l_len + Vector((0, 0, droop))
                        p3 = p0 + l_dir * (l_len * 0.42) - l_side * l_wid + Vector((0, 0, 0.04))
                        v0, v1, v2, v3 = [bm_lf.verts.new(q) for q in (p0, p1, p2, p3)]
                        bm_lf.faces.new((v0, v1, v2, v3))
                    link_mesh_obj(f"Bamboo_{variant}_Leaf_{ci}_{nj}_{sp}", bm_lf,
                                  leaf_mats[(ci + nj + sp) % 2], col, loc=ox + np_pos, smooth=False)

    # Fallen golden bamboo leaf litter patches around base
    for lk in range(6 if is_dense else 3):
        ang = rng.uniform(0, math.tau)
        dist = rng.uniform(0.25, 0.72 if is_dense else 0.48)
        bm_lit = bmesh.new()
        bmesh.ops.create_cube(bm_lit, size=1.0)
        bmesh.ops.scale(bm_lit, vec=(rng.uniform(0.14, 0.24), rng.uniform(0.05, 0.09), 0.015), verts=bm_lit.verts)
        link_mesh_obj(f"Bamboo_{variant}_Litter_{lk}", bm_lit, MAT_BAMBOO_DRY, col,
                      loc=ox + Vector((math.cos(ang)*dist, math.sin(ang)*dist, 0.05)),
                      rot=(0, 0, rng.uniform(0, math.tau)))

# =============================================================================
# 3. mountainTrailFence : singleSpan & linkedRun (Logs + Chamfer Caps + Rope)
# =============================================================================
def add_fence_post(col, name, base_pos, height=0.94, radius=0.068, rng=None):
    rng = rng or random.Random(1)
    # Bury 0.28m underground so it NEVER floats on mountain slopes!
    pts = [
        base_pos + Vector((0, 0, -0.28)),
        base_pos + Vector((0, 0, height * 0.45)),
        base_pos + Vector((rng.uniform(-0.015, 0.015), rng.uniform(-0.015, 0.015), height)),
    ]
    bm_post = create_tapered_tube_bm(pts, [radius*1.08, radius, radius*0.92], segs=8, ridge_amp=0.05, ridge_freq=5)
    # Bevel slanted rain-shedding top cap
    for v in bm_post.verts:
        if v.co.z > base_pos.z + height - 0.02:
            v.co.z += (v.co.y - base_pos.y) * 0.25
    link_mesh_obj(name, bm_post, MAT_WOOD_POST, col, smooth=False)

    # Iron binding collar + moss tuft at base
    bm_iron = bmesh.new()
    bmesh.ops.create_cone(bm_iron, cap_ends=True, segments=8, radius1=radius*1.12, radius2=radius*1.12, depth=0.055)
    link_mesh_obj(name + "_IronBand", bm_iron, MAT_IRON_RUST, col,
                  loc=base_pos + Vector((0, 0, height * 0.80)))
    bm_m = create_organic_mound_bm(radius*1.85, 0.08, radius*1.75, rng, subdiv=1)
    link_mesh_obj(name + "_BaseMoss", bm_m, MAT_MOSS_DARK, col, loc=base_pos + Vector((0, 0, 0.01)), smooth=True)

def add_catenary_rope(col, name, p_start, p_end, sag=0.14, rad=0.022):
    pts, radii = [], []
    segs = 12
    for i in range(segs + 1):
        t = i / segs
        p = p_start.lerp(p_end, t)
        p.z -= math.sin(t * math.pi) * sag
        pts.append(p)
        radii.append(rad * (1.0 + 0.14 * math.sin(t * math.pi * 10.0)))
    bm_r = create_tapered_tube_bm(pts, radii, segs=6)
    link_mesh_obj(name, bm_r, MAT_ROPE, col, smooth=True)

def build_mountain_trail_fence(origin_x, variant="singleSpan", seed=940):
    rng = random.Random(seed)
    col = make_collection(f"03_mountainTrailFence_{variant}")
    ox = Vector((origin_x, 0.0, 0.0))

    if variant == "singleSpan":
        p0 = ox + Vector((-0.85, 0.0, 0.0))
        p1 = ox + Vector((+0.85, 0.0, 0.0))
        add_fence_post(col, "FenceSingle_PostL", p0, 0.94, 0.068, rng)
        add_fence_post(col, "FenceSingle_PostR", p1, 0.92, 0.066, rng)
        # Weathered horizontal timber top rail protruding slightly past posts
        r_pts = [p0 + Vector((-0.14, 0.0, 0.80)), p1 + Vector((+0.14, 0.0, 0.78))]
        bm_rail = create_tapered_tube_bm(r_pts, [0.044, 0.042], segs=7)
        link_mesh_obj("FenceSingle_TopRail", bm_rail, MAT_WOOD_RAIL, col, smooth=False)
        # Braided hemp rope catenary below top rail
        add_catenary_rope(col, "FenceSingle_Rope", p0 + Vector((0, 0.05, 0.50)), p1 + Vector((0, 0.05, 0.49)), sag=0.15, rad=0.023)
    else:
        # 4 posts stepping gracefully UP an 18-deg simulated trail slope (shows linkedRun slope capability!)
        anchors = [
            ox + Vector((-2.10, 0.00, 0.00)),
            ox + Vector((-0.70, 0.14, 0.34)),
            ox + Vector((+0.70, 0.22, 0.68)),
            ox + Vector((+2.10, 0.12, 0.96)),
        ]
        # Visual slope ramp plinth under linkedRun so user sees exact slope-following behavior
        bm_ramp = bmesh.new()
        for i in range(len(anchors) - 1):
            a, b = anchors[i], anchors[i + 1]
            va0 = bm_ramp.verts.new(a + Vector((0, -0.35, -0.02)))
            va1 = bm_ramp.verts.new(a + Vector((0, +0.35, -0.02)))
            vb1 = bm_ramp.verts.new(b + Vector((0, +0.35, -0.02)))
            vb0 = bm_ramp.verts.new(b + Vector((0, -0.35, -0.02)))
            bm_ramp.faces.new((va0, va1, vb1, vb0))
        link_mesh_obj("FenceLinked_SlopeRef", bm_ramp, MAT_SOIL, col)

        for i, ap in enumerate(anchors):
            add_fence_post(col, f"FenceLinked_Post_{i}", ap, 0.92 + rng.uniform(-0.03, 0.03), 0.064, rng)
        for i in range(len(anchors) - 1):
            a, b = anchors[i], anchors[i + 1]
            # Sloped timber top rail
            bm_rail = create_tapered_tube_bm([a + Vector((0, 0, 0.78)), b + Vector((0, 0, 0.78))], [0.042, 0.040], segs=7)
            link_mesh_obj(f"FenceLinked_Rail_{i}", bm_rail, MAT_WOOD_RAIL, col, smooth=False)
            # Lower braided rope
            add_catenary_rope(col, f"FenceLinked_Rope_{i}", a + Vector((0, 0.05, 0.46)), b + Vector((0, 0.05, 0.46)), sag=0.13, rad=0.021)

# =============================================================================
# 4. mossyStoneMarker : roadsideStele & smallCairn (Carved Stele + Tsumi-ishi)
# =============================================================================
def build_mossy_stone_marker(origin_x, variant="roadsideStele", seed=960):
    rng = random.Random(seed)
    col = make_collection(f"04_mossyStoneMarker_{variant}")
    ox = Vector((origin_x, 0.0, 0.0))

    if variant == "roadsideStele":
        # Two-tier dressed granite base plinth (locked cleanly at z=0)
        bm_b1 = create_stylized_rock_bm(0.76, 0.56, 0.24, rng, subdiv=2, flat_top=True)
        link_mesh_obj("Stele_BaseLower", bm_b1, MAT_STONE_DARK, col, loc=ox + Vector((0, 0, 0.10)))
        bm_b2 = bmesh.new()
        bmesh.ops.create_cube(bm_b2, size=1.0)
        bmesh.ops.scale(bm_b2, vec=(0.50, 0.34, 0.16), verts=bm_b2.verts)
        bmesh.ops.bevel(bm_b2, geom=bm_b2.edges[:], offset=0.028, segments=1, affect='EDGES')
        link_mesh_obj("Stele_BaseUpper", bm_b2, MAT_STONE_MID, col, loc=ox + Vector((0, 0, 0.25)))

        # Tall slightly tilted chamfered stone stele body with arched top
        bm_body = bmesh.new()
        bmesh.ops.create_cube(bm_body, size=1.0)
        bmesh.ops.subdivide_edges(bm_body, edges=bm_body.edges[:], cuts=2, use_grid_fill=True)
        for v in bm_body.verts:
            # Taper slightly toward top & arch the crown
            t_z = v.co.z + 0.5  # 0..1
            w_scale = 0.36 * (1.0 - t_z * 0.14)
            d_scale = 0.21 * (1.0 - t_z * 0.12)
            v.co.x *= w_scale
            v.co.y *= d_scale
            z_val = t_z * 1.08
            if t_z > 0.85:
                z_val -= (abs(v.co.x) / max(w_scale*0.5, 0.01)) ** 2 * 0.09
            v.co.z = z_val
        bmesh.ops.bevel(bm_body, geom=[e for e in bm_body.edges if e.calc_face_angle(0) > 0.4], offset=0.024, segments=1, affect='EDGES')
        stele_rot = Euler((0.03, -0.04, 0.06), 'XYZ')
        link_mesh_obj("Stele_MainSlab", bm_body, MAT_STONE_LITE, col, loc=ox + Vector((0, 0, 0.31)), rot=stele_rot)

        # Recessed carved front inscription frame / weathered dark panel
        bm_pan = bmesh.new()
        bmesh.ops.create_cube(bm_pan, size=1.0)
        bmesh.ops.scale(bm_pan, vec=(0.20, 0.03, 0.68), verts=bm_pan.verts)
        link_mesh_obj("Stele_CarvedPanel", bm_pan, MAT_STONE_DARK, col,
                      loc=ox + Vector((0.02, -0.105, 0.84)), rot=stele_rot)

        # Velvet moss blanket draping over the stele crown & base
        bm_mtop = create_organic_mound_bm(0.19, 0.08, 0.12, rng, subdiv=2)
        link_mesh_obj("Stele_CrownMoss", bm_mtop, MAT_MOSS_MID, col, loc=ox + Vector((-0.02, 0.02, 1.32)), rot=stele_rot, smooth=True)
        bm_mbase = create_organic_mound_bm(0.24, 0.07, 0.18, rng, subdiv=2)
        link_mesh_obj("Stele_BaseMoss", bm_mbase, MAT_MOSS_DARK, col, loc=ox + Vector((-0.22, -0.14, 0.16)), smooth=True)

        # Small offering stone + faded red bib/cloth accent at foot
        bm_bib = bmesh.new()
        bmesh.ops.create_cube(bm_bib, size=1.0)
        bmesh.ops.scale(bm_bib, vec=(0.22, 0.025, 0.14), verts=bm_bib.verts)
        link_mesh_obj("Stele_RedClothAccent", bm_bib, MAT_CLOTH_RED, col,
                      loc=ox + Vector((0.01, -0.115, 0.44)), rot=Euler((0.18, -0.04, 0.06), 'XYZ'))
        for pk in range(3):
            bm_p = create_stylized_rock_bm(0.09, 0.08, 0.06, rng, subdiv=1)
            link_mesh_obj(f"Stele_OfferingPebble_{pk}", bm_p, MAT_STONE_MID if pk % 2 else MAT_STONE_LITE,
                          col, loc=ox + Vector((0.16 + pk * 0.07, -0.22 + pk * 0.03, 0.21)))
    else:
        # smallCairn: 5 balanced river/mountain stones (tsumi-ishi) + mossy base + side moss cushions
        bm_slab = create_stylized_rock_bm(0.68, 0.58, 0.16, rng, subdiv=2, flat_top=True)
        link_mesh_obj("Cairn_BaseSlab", bm_slab, MAT_STONE_DARK, col, loc=ox + Vector((0, 0, 0.06)))
        stones = [
            (0.46, 0.40, 0.18, 0.00,  0.00, 0.19, MAT_STONE_MID),
            (0.36, 0.32, 0.16, 0.02, -0.01, 0.33, MAT_STONE_LITE),
            (0.27, 0.24, 0.13, -0.01, 0.02, 0.45, MAT_STONE_DARK),
            (0.20, 0.18, 0.11, 0.01,  0.00, 0.55, MAT_STONE_MID),
            (0.13, 0.12, 0.09, -0.01, 0.01, 0.63, MAT_STONE_LITE),
        ]
        for si, (sx, sy, sz, dx, dy, cz, smat) in enumerate(stones):
            bm_s = create_stylized_rock_bm(sx, sy, sz, rng, subdiv=2, flat_top=True)
            link_mesh_obj(f"Cairn_Stone_{si}", bm_s, smat, col,
                          loc=ox + Vector((dx, dy, cz)),
                          rot=(rng.uniform(-0.07, 0.07), rng.uniform(-0.07, 0.07), rng.uniform(0, math.tau)))
        # Moss pillows tucked into cairn shoulders
        bm_cm1 = create_organic_mound_bm(0.22, 0.07, 0.18, rng, subdiv=2)
        link_mesh_obj("Cairn_MossBase", bm_cm1, MAT_MOSS_MID, col, loc=ox + Vector((-0.18, -0.14, 0.12)), smooth=True)
        bm_cm2 = create_organic_mound_bm(0.11, 0.05, 0.09, rng, subdiv=2)
        link_mesh_obj("Cairn_MossMid", bm_cm2, MAT_MOSS_LIGHT, col, loc=ox + Vector((0.12, 0.08, 0.38)), smooth=True)

# =============================================================================
# BUILD FULL SHOWCASE LINEUP + STUDIO FLOOR + LIGHTING + CAMERA
# =============================================================================
build_japanese_cedar(origin_x=-5.5, seed=901)
build_bamboo_grove(origin_x=-1.6, variant="denseClump", seed=920)
build_bamboo_grove(origin_x=+1.2, variant="slenderEdge", seed=921)
build_mountain_trail_fence(origin_x=+3.6, variant="singleSpan", seed=940)
build_mountain_trail_fence(origin_x=+6.8, variant="linkedRun", seed=941)
build_mossy_stone_marker(origin_x=+10.2, variant="roadsideStele", seed=960)
build_mossy_stone_marker(origin_x=+11.8, variant="smallCairn", seed=961)

# Clean neutral studio floor strip so shadows & silhouettes pop cleanly
col_studio = make_collection("00_Studio_Stage")
bm_floor = bmesh.new()
bmesh.ops.create_cube(bm_floor, size=1.0)
bmesh.ops.scale(bm_floor, vec=(22.0, 6.0, 0.10), verts=bm_floor.verts)
MAT_FLOOR = get_mat("Studio_Floor", 0x9aa38e, 0.95)
link_mesh_obj("Studio_FloorPlinth", bm_floor, MAT_FLOOR, col_studio, loc=(3.2, 0.0, -0.05))

# Warm key Sun + Soft sky fill + Camera framed on entire lineup
sun_data = bpy.data.lights.new("KeySun", type='SUN')
sun_data.energy = 3.2
sun_data.color = (1.0, 0.95, 0.86)
sun_obj = bpy.data.objects.new("KeySun", sun_data)
sun_obj.rotation_euler = Euler((math.radians(52), math.radians(18), math.radians(-35)), 'XYZ')
col_studio.objects.link(sun_obj)

fill_data = bpy.data.lights.new("SkyFill", type='AREA')
fill_data.energy = 280.0
fill_data.size = 14.0
fill_data.color = (0.78, 0.88, 1.0)
fill_obj = bpy.data.objects.new("SkyFill", fill_data)
fill_obj.location = (3.2, -10.0, 9.0)
fill_obj.rotation_euler = Euler((math.radians(58), 0, 0), 'XYZ')
col_studio.objects.link(fill_obj)

cam_data = bpy.data.cameras.new("ShowcaseCam")
cam_data.lens = 38.0
cam_obj = bpy.data.objects.new("ShowcaseCam", cam_data)
cam_obj.location = (3.2, -16.5, 4.6)
direction = Vector((3.2, 0.0, 2.3)) - cam_obj.location
cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
col_studio.objects.link(cam_obj)
bpy.context.scene.camera = cam_obj

# Switch active 3D Viewport to MATERIAL preview so user immediately sees full colors in Blender GUI!
win_target = None
area_target = None
for window in bpy.context.window_manager.windows:
    for area in window.screen.areas:
        if area.type == 'VIEW_3D':
            win_target = window
            area_target = area
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.shading.type = 'MATERIAL'
                    space.shading.use_scene_lights = True
                    space.region_3d.view_perspective = 'CAMERA'

# Save .blend and export .glb using proper 3D View context override
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
first_mesh = next((o for o in bpy.data.objects if o.type == 'MESH'), None)
if first_mesh:
    bpy.context.view_layer.objects.active = first_mesh
if win_target and area_target:
    with bpy.context.temp_override(window=win_target, area=area_target):
        bpy.ops.object.select_all(action='SELECT')
        bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_yup=True, export_apply=True)
        bpy.ops.object.select_all(action='DESELECT')

print(f"STAGE5_SHOWCASE_OK: Objects={len(bpy.data.objects)}, Collections={len(bpy.data.collections)}, Blend={OUT_BLEND}")
