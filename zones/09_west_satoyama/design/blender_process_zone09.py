import bpy
import bmesh
import math
import json
import struct
import base64
import os
import random
from mathutils import Vector, Euler

WORK_DIR = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design"
IN_GLB = os.path.join(WORK_DIR, "zone09_vggt_raw_solid.glb")
OUT_GLB = os.path.join(WORK_DIR, "zone09_terrain_blender.glb")
OUT_JSON = os.path.join(WORK_DIR, "zone09_blender_payload.json")

X0, X1 = -41.25, -19.25
Z0, Z1 = -7.25, 18.00
BASE_Y = -4.75
PLINTH_TOP_Y = -4.40   # Plinth occupies [-4.75, -4.40]; terrain cutaway walls MUST stop at -4.40 (ZERO Z-fighting!)
PORTAL_X = -35.00
TRACK_Z = 16.30
TRACK_BED_Y = -4.25
PORTAL_PEAK_Y = -0.65
BARREL_LEN = 3.40
WING_FRONT_Z = TRACK_Z - 1.48   # 14.82
WING_X0 = PORTAL_X + 0.40       # -34.60
WING_X1 = PORTAL_X + 5.80       # -29.20

def t2b(tx, ty, tz):
    return Vector((tx, -tz, ty))

def b2t(bx, by, bz):
    return (bx, bz, -by)

def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)

def mix(a, b, t):
    return a * (1.0 - t) + b * t

def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0) if abs(e1 - e0) > 1e-8 else 0.0, 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)

def linear_to_srgb_u8(c):
    c = clamp(c, 0.0, 1.0)
    s = c * 12.92 if c <= 0.0031308 else 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return int(round(clamp(s, 0.0, 1.0) * 255.0))

def srgb_u8_to_linear(u):
    c = clamp(u / 255.0, 0.0, 1.0)
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

# 1. Clear scene & import watertight VGGT solid
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=IN_GLB)
mesh_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH']
assert len(mesh_objs) > 0, "No mesh imported from GLB!"

terrain_obj = mesh_objs[0]
terrain_obj.name = "Zone09_Terrain"
bpy.context.view_layer.objects.active = terrain_obj
terrain_obj.select_set(True)
if terrain_obj.parent:
    mw = terrain_obj.matrix_world.copy()
    terrain_obj.parent = None
    terrain_obj.matrix_world = mw
bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
for o in list(bpy.context.scene.objects):
    if o.type != 'MESH':
        bpy.data.objects.remove(o, do_unlink=True)

# 2. Lift bottom of terrain solid from -4.75 to PLINTH_TOP_Y (-4.40) BEFORE Boolean
#    This guarantees ZERO coplanar Z-fighting with zone09_base_plinth ([-4.75, -4.40])!
for v in terrain_obj.data.vertices:
    if v.co.z < PLINTH_TOP_Y:
        v.co.z = PLINTH_TOP_Y
terrain_obj.data.update()

# 3. Build Combined 3D Boolean Cutter:
#    (A) Arched tunnel cavity from x=-39.0 to x=-33.6
#    (B) Track corridor & Wing-Wall front clearance box (x in [-34.65, -28.60], z in [14.82, 18.20], y in [-4.25, +12.5])
#        -> Cleanly shaves off any bulging mountain earth in front of the wing wall so the wall NEVER clips!
#    (C) Portal headwall recess slot (x in [-36.68, -34.42], z in [14.15, 18.20], y in [-4.42, -0.40])
#        -> Removes the south terrain wall behind the portal headwall so there is ZERO Z-fighting at z=18.0!
def add_box_to_bm(bm, x0, x1, y0, y1, z0, z1):
    corners = [
        t2b(x0, y0, z0), t2b(x1, y0, z0), t2b(x1, y0, z1), t2b(x0, y0, z1),
        t2b(x0, y1, z0), t2b(x1, y1, z0), t2b(x1, y1, z1), t2b(x0, y1, z1),
    ]
    vs = [bm.verts.new(c) for c in corners]
    for fidx in (
        (0, 1, 2, 3), (4, 7, 6, 5),
        (0, 4, 5, 1), (2, 6, 7, 3),
        (0, 3, 7, 4), (1, 5, 6, 2),
    ):
        bm.faces.new([vs[i] for i in fidx])

def create_cutter_obj(name, build_fn):
    bm = bmesh.new()
    build_fn(bm)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj

def build_tunnel_arch_cutter(bm):
    hw = 1.36
    wall_top_y = -2.68
    arch_segs = 20
    profile_2d = [(-hw, TRACK_BED_Y - 0.02), (hw, TRACK_BED_Y - 0.02), (hw, wall_top_y)]
    for i in range(1, arch_segs):
        ang = math.pi * (i / arch_segs)
        profile_2d.append((math.cos(ang) * hw, wall_top_y + math.sin(ang) * hw))
    profile_2d.append((-hw, wall_top_y))

    x_start = PORTAL_X - BARREL_LEN - 0.60
    x_end = PORTAL_X + 1.35
    r0 = [bm.verts.new(t2b(x_start, py, TRACK_Z + pz)) for (pz, py) in profile_2d]
    r1 = [bm.verts.new(t2b(x_end,   py, TRACK_Z + pz)) for (pz, py) in profile_2d]
    n = len(profile_2d)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(r0[::-1])
    bm.faces.new(r1)

def build_wing_front_cutter(bm):
    # Precision sloped prism cutter strictly matching WingWall's own sloped profile in front of z = WING_FRONT_Z - 0.01!
    # NEVER cuts above the sloped coping cap (eliminates Arrow 2 dark pocket & Arrow 4 vertical 90-deg cliff at WING_X1!)
    x0 = WING_X0 - 0.02
    x1 = WING_X1 - 0.02
    xm = WING_X0 + 0.45
    y_bot = TRACK_BED_Y
    # Keep top of cutter cleanly BELOW the coping cap underside so mountain hugs flush behind coping!
    profile_xy = [
        (x0, y_bot),
        (x1, y_bot),
        (x1, -3.52),
        (xm, -1.30),
        (x0, -1.30),
    ]
    z_a = WING_FRONT_Z - 0.01
    z_b = Z1 + 0.50
    r0 = [bm.verts.new(t2b(px, py, z_a)) for (px, py) in profile_xy]
    r1 = [bm.verts.new(t2b(px, py, z_b)) for (px, py) in profile_xy]
    n = len(profile_xy)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((r0[i], r1[i], r1[j], r0[j]))
    bm.faces.new(r0)
    bm.faces.new(r1[::-1])

def build_portal_south_slot_cutter(bm):
    # Cuts out the south terrain cutaway strip strictly where PortalHeadwall sits (prevents z=18.0 Z-fighting!)
    # Leaves solid mountain ABOVE y = -1.35 so there is ZERO top gap behind arch!
    add_box_to_bm(bm, PORTAL_X - 1.62, PORTAL_X + 0.52, PLINTH_TOP_Y - 0.05, -1.45, TRACK_Z + 1.34, Z1 + 0.50)

for cname, cfn in (
    ("Cutter_TunnelArch", build_tunnel_arch_cutter),
    ("Cutter_WingFront", build_wing_front_cutter),
    ("Cutter_PortalSouth", build_portal_south_slot_cutter),
):
    cobj = create_cutter_obj(cname, cfn)
    mod = terrain_obj.modifiers.new(name=cname, type='BOOLEAN')
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    mod.object = cobj
    bpy.context.view_layer.objects.active = terrain_obj
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cobj, do_unlink=True)

print(f"[Blender] 3-stage Boolean complete. Verts={len(terrain_obj.data.vertices)}, Polys={len(terrain_obj.data.polygons)}")

# 4. Cull hidden bottom & east internal walls, compute Triplanar Box UVs & Strata Colors
bm = bmesh.new()
bm.from_mesh(terrain_obj.data)
bmesh.ops.triangulate(bm, faces=bm.faces[:])
bm.faces.ensure_lookup_table()
bm.verts.ensure_lookup_table()

to_delete = []
for f in bm.faces:
    c = f.calc_center_median()
    n = f.normal
    if c.z < PLINTH_TOP_Y + 0.03 and n.z < -0.85:
        to_delete.append(f)
    elif c.x > X1 - 0.03 and n.x > 0.85:
        to_delete.append(f)
if to_delete:
    bmesh.ops.delete(bm, geom=to_delete, context='FACES')

bm.faces.ensure_lookup_table()
bm.verts.ensure_lookup_table()
uv_layer = bm.loops.layers.uv.verify()
# Capture BOTH existing loop (CORNER) and vert (POINT) color layers BEFORE creating FINAL_COL!
orig_col_loop = bm.loops.layers.color.active or (bm.loops.layers.color[0] if len(bm.loops.layers.color) > 0 else None)
orig_col_vert = bm.verts.layers.color.active or (bm.verts.layers.color[0] if len(bm.verts.layers.color) > 0 else None)
print(f"[Blender] Color layers before bake: orig_loop={orig_col_loop.name if orig_col_loop else None}, orig_vert={orig_col_vert.name if orig_col_vert else None}")
col_layer_loop = bm.loops.layers.color.new("FINAL_COL")

# CRITICAL: bm.loops.layers.color is BYTE_COLOR (sRGB [0..1])! NEVER pass srgb_u8_to_linear here or it double-gammas to pitch black!
c_top_soil  = Vector((107.0 / 255.0,  92.0 / 255.0,  70.0 / 255.0))  # 05 cTopSoil 0x6b5c46 (exact sRGB)
c_clay      = Vector((136.0 / 255.0, 103.0 / 255.0,  76.0 / 255.0))  # 05 cClay 0x88674c (exact sRGB)
c_bedrock   = Vector(( 85.0 / 255.0,  82.0 / 255.0,  77.0 / 255.0))  # 05 cBedrock 0x55524d (exact sRGB)
c_cut_earth = Vector((142.0 / 255.0, 104.0 / 255.0,  68.0 / 255.0))  # Warm cut earth matching 05 slide mud (exact sRGB)

NX_H, NZ_H = 96, 108
h_grid_max = [-999.0] * ((NX_H + 1) * (NZ_H + 1))

# First pass: collect true top surface height so cutaway wall depth matches 05_west_shrine 1:1
for f in bm.faces:
    fn_b = f.normal
    nx, ny, nz = fn_b.x, fn_b.z, -fn_b.y
    fc = f.calc_center_median()
    ftx, fty, ftz = b2t(fc.x, fc.y, fc.z)
    is_wall = (ftx < X0 + 0.04 and nx < -0.80) or (ftz < Z0 + 0.04 and nz < -0.80) or (ftz > Z1 - 0.04 and nz > 0.80)
    if ny > 0.25 and not is_wall:
        for loop in f.loops:
            tx, ty, tz = b2t(loop.vert.co.x, loop.vert.co.y, loop.vert.co.z)
            ix = int(round(clamp((tx - X0) / (X1 - X0), 0.0, 1.0) * NX_H))
            iz = int(round(clamp((tz - Z0) / (Z1 - Z0), 0.0, 1.0) * NZ_H))
            cell = iz * (NX_H + 1) + ix
            if ty > h_grid_max[cell]:
                h_grid_max[cell] = ty

green_hits = 0
south_wall_srgb_min = 255
for f in bm.faces:
    fn_b = f.normal
    nx, ny, nz = fn_b.x, fn_b.z, -fn_b.y
    anx, any_, anz = abs(nx), abs(ny), abs(nz)
    fc = f.calc_center_median()
    ftx, fty, ftz = b2t(fc.x, fc.y, fc.z)

    is_west  = (ftx < X0 + 0.04 and nx < -0.80)
    is_north = (ftz < Z0 + 0.04 and nz < -0.80)
    is_south = (ftz > Z1 - 0.04 and nz >  0.80)
    is_wall  = is_west or is_north or is_south

    for loop in f.loops:
        v = loop.vert
        tx, ty, tz = b2t(v.co.x, v.co.y, v.co.z)
        if any_ >= anx and any_ >= anz:
            u, w = (tx - X0) * 0.68, (tz - Z0) * 0.68
        elif anx >= anz:
            u, w = (tz - Z0) * 0.68, (ty - BASE_Y) * 0.68
        else:
            u, w = (tx - X0) * 0.68, (ty - BASE_Y) * 0.68
        loop[uv_layer].uv = (u, w)

        if orig_col_loop is not None:
            lc = loop[orig_col_loop]
            col_vec = Vector((lc[0], lc[1], lc[2]))
        elif orig_col_vert is not None:
            vc = v[orig_col_vert]
            col_vec = Vector((vc[0], vc[1], vc[2]))
        else:
            col_vec = c_cut_earth.copy()

        if is_wall:
            ix = int(round(clamp((tx - X0) / (X1 - X0), 0.0, 1.0) * NX_H))
            iz = int(round(clamp((tz - Z0) / (Z1 - Z0), 0.0, 1.0) * NZ_H))
            top_y = h_grid_max[iz * (NX_H + 1) + ix]
            if top_y < -500.0:
                top_y = ty
            depth = clamp(top_y - ty, 0.0, 5.0)
            c = c_top_soil.copy()
            if depth > 0.35:
                c = c.lerp(c_clay, smoothstep(0.35, 1.35, depth))
            if depth > 1.55:
                c = c.lerp(c_bedrock, smoothstep(1.55, 3.20, depth))
            col_vec = c
            if is_south:
                south_wall_srgb_min = min(south_wall_srgb_min, int(round(col_vec.x * 255)))
        elif col_vec.length < 0.015:
            col_vec = c_cut_earth.copy()
        if col_vec.y > col_vec.x and col_vec.y > col_vec.z:
            green_hits += 1
        loop[col_layer_loop] = (col_vec.x, col_vec.y, col_vec.z, 1.0)

print(f"[Blender] Preserved green-dominant loops: {green_hits} | South wall min R sRGB: {south_wall_srgb_min}")
assert green_hits > 1000, f"CRITICAL: VGGT/05 green terrain colors were lost (green_hits={green_hits})!"
assert south_wall_srgb_min >= 70, f"CRITICAL: South cutaway wall double-gamma black bug (minR={south_wall_srgb_min})!"
bm.to_mesh(terrain_obj.data)
bm.free()
for ca in list(terrain_obj.data.color_attributes):
    if ca.name != "FINAL_COL":
        terrain_obj.data.color_attributes.remove(ca)
terrain_obj.data.color_attributes.active_color = terrain_obj.data.color_attributes["FINAL_COL"]
terrain_obj.data.update()

# Fill heightfield holes
for _ in range(14):
    changed = False
    for iz in range(NZ_H + 1):
        for ix in range(NX_H + 1):
            idx = iz * (NX_H + 1) + ix
            if h_grid_max[idx] < -500.0:
                acc, cnt = 0.0, 0
                for dx, dz in ((-1,0),(1,0),(0,-1),(0,1)):
                    jx, jz = ix + dx, iz + dz
                    if 0 <= jx <= NX_H and 0 <= jz <= NZ_H:
                        v = h_grid_max[jz * (NX_H + 1) + jx]
                        if v > -500.0:
                            acc += v; cnt += 1
                if cnt > 0:
                    h_grid_max[idx] = acc / cnt; changed = True
    if not changed:
        break
for i in range(len(h_grid_max)):
    if h_grid_max[i] < -500.0:
        h_grid_max[i] = TRACK_BED_Y

# 5. Build Tunnel Portal, Flush Wing Wall, Arch Ring & Liner (ZERO Z-fighting!)
def make_extruded_prism_x(name, profile_zy, x_min, x_max):
    bm = bmesh.new()
    r0 = [bm.verts.new(t2b(x_min, py, pz)) for (pz, py) in profile_zy]
    r1 = [bm.verts.new(t2b(x_max, py, pz)) for (pz, py) in profile_zy]
    n = len(profile_zy)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((r0[i], r0[j], r1[j], r1[i]))
    bm.faces.new(r0[::-1])
    bm.faces.new(r1)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        nx, ny, nz = f.normal.x, f.normal.z, -f.normal.y
        for l in f.loops:
            tx, ty, tz = b2t(l.vert.co.x, l.vert.co.y, l.vert.co.z)
            if abs(ny) >= abs(nx) and abs(ny) >= abs(nz):
                l[uv_layer].uv = (tx * 0.22, tz * 0.22)
            elif abs(nx) >= abs(nz):
                l[uv_layer].uv = (tz * 0.22, ty * 0.22)
            else:
                l[uv_layer].uv = (tx * 0.22, ty * 0.22)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj

def make_extruded_prism_z(name, profile_xy, z_min, z_max):
    bm = bmesh.new()
    r0 = [bm.verts.new(t2b(px, py, z_min)) for (px, py) in profile_xy]
    r1 = [bm.verts.new(t2b(px, py, z_max)) for (px, py) in profile_xy]
    n = len(profile_xy)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((r0[i], r1[i], r1[j], r0[j]))
    bm.faces.new(r0)
    bm.faces.new(r1[::-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        nx, ny, nz = f.normal.x, f.normal.z, -f.normal.y
        for l in f.loops:
            tx, ty, tz = b2t(l.vert.co.x, l.vert.co.y, l.vert.co.z)
            if abs(ny) >= abs(nx) and abs(ny) >= abs(nz):
                l[uv_layer].uv = (tx * 0.20, tz * 0.20)
            elif abs(nx) >= abs(nz):
                l[uv_layer].uv = (tz * 0.20, ty * 0.20)
            else:
                l[uv_layer].uv = (tx * 0.20, ty * 0.20)
    me = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    return obj

# Portal Headwall: bottom sits cleanly on PLINTH_TOP_Y (-4.40), south edge at 17.98 (inside cutout slot, ZERO coplanar overlap!)
hw_in = 1.36
wall_y = -2.68
segs = 20
arch_pts = []
for i in range(segs + 1):
    ang = math.pi * (i / segs)
    arch_pts.append((TRACK_Z + math.cos(ang) * hw_in, wall_y + math.sin(ang) * hw_in))

portal_profile = [
    (TRACK_Z - 2.10, PLINTH_TOP_Y),
    (TRACK_Z - 2.10, -1.25),
    (TRACK_Z - 0.50, -0.45),
    (TRACK_Z + 0.50, -0.45),
    (TRACK_Z + 1.66, -1.42),
    (TRACK_Z + 1.66, PLINTH_TOP_Y),
    (TRACK_Z + hw_in, PLINTH_TOP_Y),
] + arch_pts + [
    (TRACK_Z - hw_in, PLINTH_TOP_Y),
]
portal_obj = make_extruded_prism_x("PortalHeadwall", portal_profile, PORTAL_X - 1.55, PORTAL_X + 0.50)

# Flush-Seated Sloped Wing Wall (front face at WING_FRONT_Z = 14.82 completely clear of terrain!)
wing_profile = [
    (WING_X0, PLINTH_TOP_Y),
    (WING_X0, -1.32),
    (WING_X0 + 0.45, -1.32),
    (WING_X1, -3.55),
    (WING_X1, PLINTH_TOP_Y),
]
wing_obj = make_extruded_prism_z("WingWall", wing_profile, WING_FRONT_Z - 1.40, WING_FRONT_Z)

# Arch Ring & Wing Coping Cap
ring_profile = []
for i in range(segs + 1):
    ang = math.pi * (i / segs)
    ring_profile.append((TRACK_Z + math.cos(ang) * 1.55, wall_y + math.sin(ang) * 1.55))
for i in range(segs, -1, -1):
    ang = math.pi * (i / segs)
    ring_profile.append((TRACK_Z + math.cos(ang) * 1.34, wall_y + math.sin(ang) * 1.34))
ring_obj = make_extruded_prism_x("PortalArchRing", ring_profile, PORTAL_X + 0.42, PORTAL_X + 0.64)

cap_profile = [
    (WING_X0 - 0.04, -1.34),
    (WING_X0 - 0.04, -1.16),
    (WING_X0 + 0.48, -1.16),
    (WING_X1 + 0.06, -3.39),
    (WING_X1 + 0.06, -3.57),
    (WING_X0 + 0.42, -1.34),
]
cap_obj = make_extruded_prism_z("WingCopingCap", cap_profile, WING_FRONT_Z - 0.85, WING_FRONT_Z + 0.08)

# Deep Dark Tunnel Liner & Bulkhead
liner_profile = []
for i in range(segs + 1):
    ang = math.pi * (i / segs)
    liner_profile.append((TRACK_Z + math.cos(ang) * 1.42, wall_y + math.sin(ang) * 1.42))
liner_profile.append((TRACK_Z - 1.42, PLINTH_TOP_Y))
liner_profile.append((TRACK_Z - 1.33, PLINTH_TOP_Y))
for i in range(segs, -1, -1):
    ang = math.pi * (i / segs)
    liner_profile.append((TRACK_Z + math.cos(ang) * 1.33, wall_y + math.sin(ang) * 1.33))
liner_profile.append((TRACK_Z + 1.33, PLINTH_TOP_Y))
liner_profile.append((TRACK_Z + 1.42, PLINTH_TOP_Y))
liner_obj = make_extruded_prism_x("TunnelLiner", liner_profile, PORTAL_X - BARREL_LEN - 0.35, PORTAL_X + 0.42)

bulk_profile = [
    (TRACK_Z - 1.48, PLINTH_TOP_Y),
    (TRACK_Z - 1.48, -1.00),
    (TRACK_Z + 1.48, -1.00),
    (TRACK_Z + 1.48, PLINTH_TOP_Y),
]
bulk_obj = make_extruded_prism_x("TunnelBulkhead", bulk_profile, PORTAL_X - BARREL_LEN - 0.55, PORTAL_X - BARREL_LEN - 0.20)

# 6. Option A: Sculpted Angular Landslide Boulders (TRUE BRIGHT sRGB COLORS, NO DOUBLE GAMMA!)
def sample_h_grid(tx, tz):
    fx = clamp((tx - X0) / (X1 - X0), 0.0, 1.0) * NX_H
    fz = clamp((tz - Z0) / (Z1 - Z0), 0.0, 1.0) * NZ_H
    ix0 = min(NX_H - 1, int(math.floor(fx)))
    iz0 = min(NZ_H - 1, int(math.floor(fz)))
    ux, uz = fx - ix0, fz - iz0
    s = NX_H + 1
    return mix(
        mix(h_grid_max[iz0 * s + ix0], h_grid_max[iz0 * s + ix0 + 1], ux),
        mix(h_grid_max[(iz0 + 1) * s + ix0], h_grid_max[(iz0 + 1) * s + ix0 + 1], ux),
        uz
    )

def build_landslide_rocks():
    rng = random.Random(202609)
    # Exact 05_west_shrine boulder sRGB palette (bright stylized toon rock tones!)
    palette_srgb = [
        (134, 130, 118),  # weathered gray boulder (matches 05 big gray rock)
        (154, 138, 110),  # warm tan rock
        (118, 115, 104),  # medium slate rock
        (172, 166, 148),  # pale limestone boulder (matches 05 light rock)
        (128, 136, 98),   # mossy olive boulder (matches 05 green-tinted rock)
    ]
    # Organic large-to-medium boulders matching 05_west_shrine's landslide scale & straddling the lower seam naturally
    specs = [
        (-19.55, 16.05, 2.05, 1.45, 1.75, 0.62, 0),
        (-20.40, 15.10, 1.95, 1.38, 1.65, 0.58, 4),
        (-20.85, 16.65, 1.70, 1.15, 1.50, 0.50, 3),
        (-21.75, 15.85, 1.45, 0.98, 1.30, 0.44, 1),
        (-22.55, 16.35, 1.20, 0.78, 1.08, 0.36, 0),
        (-23.25, 16.55, 0.90, 0.55, 0.82, 0.28, 2),
        (-20.15, 17.20, 1.45, 0.92, 1.25, 0.42, 1),
        (-21.85, 17.10, 1.15, 0.72, 1.00, 0.34, 3),
    ]
    bm_all = bmesh.new()
    uv_layer = bm_all.loops.layers.uv.verify()
    rock_face_colors = []

    for idx, (tx, tz, sx, sy, sz, sink, pidx) in enumerate(specs):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.5)
        rot = Euler((rng.uniform(-0.35, 0.35), rng.uniform(-0.35, 0.35), rng.uniform(0, math.tau)), 'XYZ').to_matrix().to_4x4()
        for v in bm.verts:
            p = v.co
            n1 = math.sin(p.x * 5.2 + idx * 1.9) * math.cos(p.y * 4.6 - idx) * 0.16
            n2 = math.cos(p.z * 5.8 + p.x * 3.1 + idx * 1.1) * 0.12
            v.co.x = p.x * (1.0 + n1) * sx
            v.co.y = p.y * (1.0 + n2) * sz
            v.co.z = p.z * (1.0 + (n1 - n2) * 0.5) * sy
            if v.co.z < -sy * 0.22:
                v.co.z *= 0.72
        bmesh.ops.transform(bm, matrix=rot, verts=bm.verts[:])
        gy = sample_h_grid(tx, tz)
        bmesh.ops.translate(bm, vec=t2b(tx, gy + sy * 0.22 - sink, tz), verts=bm.verts[:])
        bmesh.ops.triangulate(bm, faces=bm.faces[:])
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

        r, g, b = palette_srgb[pidx]
        v_map = {v.index: bm_all.verts.new(v.co) for v in bm.verts}
        for f in bm.faces:
            try:
                nf = bm_all.faces.new([v_map[v.index] for v in f.verts])
            except ValueError:
                continue
            nx, ny, nz = f.normal.x, f.normal.z, -f.normal.y
            for l in nf.loops:
                vx, vy, vz = b2t(l.vert.co.x, l.vert.co.y, l.vert.co.z)
                if abs(ny) >= abs(nx) and abs(ny) >= abs(nz):
                    l[uv_layer].uv = (vx * 0.45, vz * 0.45)
                elif abs(nx) >= abs(nz):
                    l[uv_layer].uv = (vz * 0.45, vy * 0.45)
                else:
                    l[uv_layer].uv = (vx * 0.45, vy * 0.45)
            rock_face_colors.append((r, g, b))
        bm.free()

    bmesh.ops.recalc_face_normals(bm_all, faces=bm_all.faces)
    me = bpy.data.meshes.new("LandslideRocksMesh")
    bm_all.to_mesh(me)
    bm_all.free()
    # Attach exact sRGB colors as float color attribute (converted properly for glTF)
    col_attr = me.color_attributes.new(name="COLOR_0", type='FLOAT_COLOR', domain='CORNER')
    for poly, (r, g, b) in zip(me.polygons, rock_face_colors):
        lr, lg, lb = srgb_u8_to_linear(r), srgb_u8_to_linear(g), srgb_u8_to_linear(b)
        for li in poly.loop_indices:
            col_attr.data[li].color = (lr, lg, lb, 1.0)
    obj = bpy.data.objects.new("Zone09_LandslideRocks", me)
    bpy.context.collection.objects.link(obj)
    return obj, rock_face_colors

rocks_obj, rock_face_colors = build_landslide_rocks()

# 7. Export Full Blender 3D Asset as GLB
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', export_yup=True, export_apply=True)

# 8. Pack Quantized Binary Payload + SELF-AUDIT BEFORE WRITING!
def pack_mesh_group(objs, with_color=False, flat_normals=False, direct_srgb_by_poly=None):
    positions, uvs, colors, indices = [], [], [], []
    vert_map = {}

    for obj in objs:
        me = obj.data
        me.calc_loop_triangles()
        uv_data = me.uv_layers.active.data if me.uv_layers.active else None
        col_attr = me.color_attributes.active_color or (me.color_attributes[0] if len(me.color_attributes) > 0 else None)

        for tri in me.loop_triangles:
            tri_idx = []
            pn = me.polygons[tri.polygon_index].normal
            # Keep vertical outer cutaway walls in separate normal-smoothing group so front edge z=18.0 stays crisp & bright like 05!
            tnx, tny, tnz = pn.x, pn.z, -pn.y
            wall_grp = 1 if (abs(tny) < 0.25 and (abs(tnz) > 0.85 or abs(tnx) > 0.85)) else 0
            for li in tri.loops:
                vi = me.loops[li].vertex_index
                co = obj.matrix_world @ me.vertices[vi].co
                tx, ty, tz = b2t(co.x, co.y, co.z)
                u, w = (uv_data[li].uv[0], uv_data[li].uv[1]) if uv_data else (0.0, 0.0)
                if direct_srgb_by_poly is not None:
                    cr, cg, cb = direct_srgb_by_poly[tri.polygon_index]
                elif with_color and col_attr:
                    cc = col_attr.data[li].color if col_attr.domain == 'CORNER' else col_attr.data[vi].color
                    cr, cg, cb = linear_to_srgb_u8(cc[0]), linear_to_srgb_u8(cc[1]), linear_to_srgb_u8(cc[2])
                else:
                    cr, cg, cb = 255, 255, 255

                if flat_normals:
                    key = (len(positions),)
                else:
                    key = (
                        int(round(tx * 1000)), int(round(ty * 1000)), int(round(tz * 1000)),
                        int(round(u * 200)), int(round(w * 200)),
                        cr >> 1, cg >> 1, cb >> 1, wall_grp
                    )
                if key not in vert_map:
                    idx = len(positions)
                    vert_map[key] = idx
                    positions.append((tx, ty, tz))
                    uvs.append((u, w))
                    if with_color:
                        colors.append((cr, cg, cb))
                tri_idx.append(vert_map[key])
            indices.extend(tri_idx)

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
    return res, colors

H_MIN, H_MAX = -4.75, 12.20
h_buf = bytearray(len(h_grid_max) * 2)
for i, h in enumerate(h_grid_max):
    struct.pack_into("<H", h_buf, i * 2, int(round(clamp((h - H_MIN) / (H_MAX - H_MIN), 0.0, 1.0) * 65535)))

terrain_pack, _ = pack_mesh_group([terrain_obj], with_color=True, flat_normals=False)
rocks_pack, rock_cols = pack_mesh_group([rocks_obj], with_color=True, flat_normals=True, direct_srgb_by_poly=rock_face_colors)
concrete_pack, _ = pack_mesh_group([portal_obj, wing_obj], with_color=False, flat_normals=True)
cap_pack, _ = pack_mesh_group([ring_obj, cap_obj], with_color=False, flat_normals=True)
liner_pack, _ = pack_mesh_group([liner_obj, bulk_obj], with_color=False, flat_normals=True)

# === AUTOMATED SELF-CHECK GATE (REFUSE TO SHIP DEFECTS!) ===
assert terrain_pack["pMin"][1] >= PLINTH_TOP_Y - 0.01, f"Terrain dips below plinth top: {terrain_pack['pMin'][1]}"
assert concrete_pack["pMin"][1] >= PLINTH_TOP_Y - 0.01, f"Concrete dips below plinth top: {concrete_pack['pMin'][1]}"
assert concrete_pack["pMax"][2] < Z1 - 0.02, f"Concrete coplanar with z=18.0: {concrete_pack['pMax'][2]}"
rock_min_c = min(min(c) for c in rock_cols)
rock_max_c = max(max(c) for c in rock_cols)
assert rock_min_c >= 90, f"Landslide rocks too dark (black bug!): min={rock_min_c}"
print(f"[SELF-CHECK PASS] Plinth clearance OK (minY={terrain_pack['pMin'][1]}), Portal Z clearance OK (maxZ={concrete_pack['pMax'][2]} < 18.0), Rock sRGB=[{rock_min_c},{rock_max_c}]")

payload = {
    "meta": {
        "blenderVersion": bpy.app.version_string,
        "option": "A_landslide_buried_track_v2",
        "nx": NX_H, "nz": NZ_H, "hMin": H_MIN, "hMax": H_MAX,
    },
    "heightB64": base64.b64encode(h_buf).decode("ascii"),
    "terrain": terrain_pack,
    "landslideRocks": rocks_pack,
    "concrete": concrete_pack,
    "concreteCap": cap_pack,
    "tunnelLiner": liner_pack,
}

with open(OUT_JSON, "w", encoding="utf-8") as f:
    json.dump(payload, f, separators=(",", ":"))
print(f"[Blender] Payload written: {OUT_JSON} ({os.path.getsize(OUT_JSON):,} bytes)")
