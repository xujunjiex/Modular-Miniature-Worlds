import bpy
import bmesh
import math
import random
import os
from mathutils import Vector, Euler, Matrix, noise

OUT_DIR = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design"
OUT_BLEND = os.path.join(OUT_DIR, "roadsideStele_HERO.blend")
OUT_GLB = os.path.join(OUT_DIR, "roadsideStele_HERO.glb")
OUT_PNG = os.path.join(OUT_DIR, "roadsideStele_HERO_preview.png")

bpy.ops.wm.read_factory_settings(use_empty=True)
rng = random.Random(20261228)

def srgb_hex(h):
    r = ((h >> 16) & 255) / 255.0
    g = ((h >> 8) & 255) / 255.0
    b = (h & 255) / 255.0
    def tl(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (tl(r), tl(g), tl(b), 1.0)

def make_collection(name):
    c = bpy.data.collections.new(name)
    bpy.context.scene.collection.children.link(c)
    return c

COL = make_collection("Hero_RoadsideStele")
COL_STUDIO = make_collection("Studio_Stage")

# =============================================================================
# 1. PROCEDURAL PBR SHADER NODES (Rich Mineral Granite, Moss, Woven Cloth, Bamboo)
# =============================================================================
def build_granite_material(name, base_hex=0x8d9086, dark_hex=0x52554e, moss_tint=0.45):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.88
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")

    # Fine granite mineral speckle (quartz/mica)
    vor = nt.nodes.new("ShaderNodeTexVoronoi")
    vor.inputs["Scale"].default_value = 42.0
    nt.links.new(tc.outputs["Object"], vor.inputs["Vector"])

    # Macro weathering stains & chiselled variation
    noi_macro = nt.nodes.new("ShaderNodeTexNoise")
    noi_macro.inputs["Scale"].default_value = 4.5
    noi_macro.inputs["Detail"].default_value = 8.0
    noi_macro.inputs["Roughness"].default_value = 0.65
    nt.links.new(tc.outputs["Object"], noi_macro.inputs["Vector"])

    noi_micro = nt.nodes.new("ShaderNodeTexNoise")
    noi_micro.inputs["Scale"].default_value = 28.0
    noi_micro.inputs["Detail"].default_value = 10.0
    noi_micro.inputs["Roughness"].default_value = 0.72
    nt.links.new(tc.outputs["Object"], noi_micro.inputs["Vector"])

    # Mix granite speckle + macro blotches
    mix_stone = nt.nodes.new("ShaderNodeMix")
    mix_stone.data_type = 'RGBA'
    mix_stone.inputs["A"].default_value = srgb_hex(dark_hex)
    mix_stone.inputs["B"].default_value = srgb_hex(base_hex)
    nt.links.new(noi_macro.outputs["Fac"], mix_stone.inputs["Factor"])

    # Add light quartz flecks
    ramp_fleck = nt.nodes.new("ShaderNodeValToRGB")
    ramp_fleck.color_ramp.elements[0].position = 0.25
    ramp_fleck.color_ramp.elements[0].color = srgb_hex(0x4a4d47)
    ramp_fleck.color_ramp.elements[1].position = 0.78
    ramp_fleck.color_ramp.elements[1].color = srgb_hex(0xb8bab0)
    nt.links.new(vor.outputs["Distance"], ramp_fleck.inputs["Fac"])

    mix_speck = nt.nodes.new("ShaderNodeMix")
    mix_speck.data_type = 'RGBA'
    mix_speck.inputs["Factor"].default_value = 0.26
    nt.links.new(mix_stone.outputs["Result"], mix_speck.inputs["A"])
    nt.links.new(ramp_fleck.outputs["Color"], mix_speck.inputs["B"])

    # Ambient Occlusion crevice grime
    ao = nt.nodes.new("ShaderNodeAmbientOcclusion")
    ao.samples = 16
    ao.inputs["Distance"].default_value = 0.22
    nt.links.new(mix_speck.outputs["Result"], ao.inputs["Color"])

    mix_ao = nt.nodes.new("ShaderNodeMix")
    mix_ao.data_type = 'RGBA'
    mix_ao.blend_type = 'MULTIPLY'
    mix_ao.inputs["Factor"].default_value = 0.55
    nt.links.new(mix_speck.outputs["Result"], mix_ao.inputs["A"])
    nt.links.new(ao.outputs["AO"], mix_ao.inputs["B"])

    # Upward-facing natural moss/lichen weathering mask (Normal.Z * Noise)
    geom = nt.nodes.new("ShaderNodeNewGeometry")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    nt.links.new(geom.outputs["Normal"], sep.inputs["Vector"])

    math_m = nt.nodes.new("ShaderNodeMath")
    math_m.operation = 'MULTIPLY'
    nt.links.new(sep.outputs["Z"], math_m.inputs[0])
    nt.links.new(noi_macro.outputs["Fac"], math_m.inputs[1])

    ramp_moss = nt.nodes.new("ShaderNodeValToRGB")
    ramp_moss.color_ramp.elements[0].position = 0.30
    ramp_moss.color_ramp.elements[0].color = (0, 0, 0, 1)
    ramp_moss.color_ramp.elements[1].position = 0.62
    ramp_moss.color_ramp.elements[1].color = (moss_tint, moss_tint, moss_tint, 1)
    nt.links.new(math_m.outputs["Value"], ramp_moss.inputs["Fac"])

    mix_moss = nt.nodes.new("ShaderNodeMix")
    mix_moss.data_type = 'RGBA'
    mix_moss.inputs["B"].default_value = srgb_hex(0x476833)
    nt.links.new(ramp_moss.outputs["Color"], mix_moss.inputs["Factor"])
    nt.links.new(mix_ao.outputs["Result"], mix_moss.inputs["A"])
    nt.links.new(mix_moss.outputs["Result"], bsdf.inputs["Base Color"])

    # Multi-scale stone chisel & pore bump
    bump1 = nt.nodes.new("ShaderNodeBump")
    bump1.inputs["Strength"].default_value = 0.28
    bump1.inputs["Distance"].default_value = 0.012
    nt.links.new(noi_micro.outputs["Fac"], bump1.inputs["Height"])

    bump2 = nt.nodes.new("ShaderNodeBump")
    bump2.inputs["Strength"].default_value = 0.20
    bump2.inputs["Distance"].default_value = 0.025
    nt.links.new(noi_macro.outputs["Fac"], bump2.inputs["Height"])
    nt.links.new(bump1.outputs["Normal"], bump2.inputs["Normal"])
    nt.links.new(bump2.outputs["Normal"], bsdf.inputs["Normal"])

    mat.diffuse_color = srgb_hex(base_hex)
    return mat

def build_moss_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.94
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    noi = nt.nodes.new("ShaderNodeTexNoise")
    noi.inputs["Scale"].default_value = 18.0
    noi.inputs["Detail"].default_value = 12.0
    noi.inputs["Roughness"].default_value = 0.78
    nt.links.new(tc.outputs["Object"], noi.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.22
    ramp.color_ramp.elements[0].color = srgb_hex(0x2c4720)
    e1 = ramp.color_ramp.elements.new(0.54)
    e1.color = srgb_hex(0x4a7033)
    ramp.color_ramp.elements[2].position = 0.84
    ramp.color_ramp.elements[2].color = srgb_hex(0x6e9445)
    nt.links.new(noi.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.55
    bump.inputs["Distance"].default_value = 0.015
    nt.links.new(noi.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mat.diffuse_color = srgb_hex(0x4a7033)
    return mat

def build_cloth_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.92
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    tc = nt.nodes.new("ShaderNodeTexCoord")
    wave_x = nt.nodes.new("ShaderNodeTexWave")
    wave_x.wave_type = 'BANDS'
    wave_x.bands_direction = 'X'
    wave_x.inputs["Scale"].default_value = 48.0
    nt.links.new(tc.outputs["Object"], wave_x.inputs["Vector"])

    noi = nt.nodes.new("ShaderNodeTexNoise")
    noi.inputs["Scale"].default_value = 6.0
    noi.inputs["Detail"].default_value = 6.0
    nt.links.new(tc.outputs["Object"], noi.inputs["Vector"])

    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.25
    ramp.color_ramp.elements[0].color = srgb_hex(0x882d26)  # deep faded vermilion
    ramp.color_ramp.elements[1].position = 0.78
    ramp.color_ramp.elements[1].color = srgb_hex(0xba4b3d)  # sun-bleached red cloth
    nt.links.new(noi.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])

    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.18
    bump.inputs["Distance"].default_value = 0.004
    nt.links.new(wave_x.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    mat.diffuse_color = srgb_hex(0xa63c32)
    return mat

def build_rope_material(name):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.95
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    tc = nt.nodes.new("ShaderNodeTexCoord")
    noi = nt.nodes.new("ShaderNodeTexNoise")
    noi.inputs["Scale"].default_value = 24.0
    noi.inputs["Detail"].default_value = 8.0
    nt.links.new(tc.outputs["Object"], noi.inputs["Vector"])
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = srgb_hex(0x8b7352)
    ramp.color_ramp.elements[1].color = srgb_hex(0xc9b288)
    nt.links.new(noi.outputs["Fac"], ramp.inputs["Fac"])
    nt.links.new(ramp.outputs["Color"], bsdf.inputs["Base Color"])
    bump = nt.nodes.new("ShaderNodeBump")
    bump.inputs["Strength"].default_value = 0.35
    bump.inputs["Distance"].default_value = 0.008
    nt.links.new(noi.outputs["Fac"], bump.inputs["Height"])
    nt.links.new(bump.outputs["Normal"], bsdf.inputs["Normal"])
    return mat

def build_simple_pbr(name, hex_col, rough=0.85):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = srgb_hex(hex_col)
    bsdf.inputs["Roughness"].default_value = rough
    mat.diffuse_color = srgb_hex(hex_col)
    return mat

MAT_GRANITE_MAIN  = build_granite_material("Hero_GraniteMain",  0x96998f, 0x5c5f58, 0.50)
MAT_GRANITE_BASE  = build_granite_material("Hero_GraniteBase",  0x787b72, 0x484b44, 0.68)
MAT_GRANITE_CARVE = build_granite_material("Hero_GraniteCarve", 0x62655d, 0x383a35, 0.35)
MAT_MOSS          = build_moss_material("Hero_VelvetMoss")
MAT_CLOTH         = build_cloth_material("Hero_RedShrineCloth")
MAT_ROPE          = build_rope_material("Hero_ShimenawaRope")
MAT_BAMBOO_VASE   = build_simple_pbr("Hero_BambooVase", 0x6c8747, 0.58)
MAT_LEAF_GREEN    = build_simple_pbr("Hero_SprigLeaf",  0x467334, 0.72)
MAT_SOIL          = build_simple_pbr("Hero_EarthBase",  0x574c3e, 0.96)
MAT_WATER         = build_simple_pbr("Hero_BowlWater",  0x263532, 0.08)

def link_bm(name, bm, mat, col=COL, loc=(0,0,0), rot=(0,0,0), smooth=True):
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

# =============================================================================
# 2. SCULPTED EARTH MOUND + TWO-TIER HAND-CHISELLED GRANITE PLINTH
# =============================================================================
# Ground soil & moss collar
bm_g = bmesh.new()
bmesh.ops.create_icosphere(bm_g, subdivisions=4, radius=1.0)
for v in bm_g.verts:
    p = v.co
    n = noise.noise(p * 2.4) * 0.14
    v.co.x = p.x * 0.72 * (1.0 + n)
    v.co.y = p.y * 0.62 * (1.0 - n * 0.6)
    v.co.z = max(0.0, p.z) * 0.10 * (1.0 + n * 0.8)
link_bm("Stele_SoilMound", bm_g, MAT_SOIL)

# Lower rough-hewn foundation stone (自然石台座)
bm_base1 = bmesh.new()
bmesh.ops.create_icosphere(bm_base1, subdivisions=4, radius=0.5)
for v in bm_base1.verts:
    p = v.co
    n1 = noise.noise(p * 3.8 + Vector((1.2, 0.4, 0.8))) * 0.12
    n2 = noise.noise(p * 9.5) * 0.035
    v.co.x = p.x * 0.88 * (1.0 + n1 + n2)
    v.co.y = p.y * 0.66 * (1.0 + n1 * 0.8 + n2)
    v.co.z = p.z * 0.28 * (1.0 + n2)
    # Flatten top seating plane & bottom ground contact
    if v.co.z > 0.085:
        v.co.z = 0.085 + (v.co.z - 0.085) * 0.18
    if v.co.z < -0.10:
        v.co.z = -0.10 + (v.co.z + 0.10) * 0.15
base1_obj = link_bm("Stele_FoundationStone", bm_base1, MAT_GRANITE_BASE, loc=(0, 0, 0.11))

# Upper dressed granite stepped plinth (切石蓮台座) with chamfered molding
bm_base2 = bmesh.new()
# Build 4-profile stepped pedestal via rings
ped_rings = [
    (0.00, 0.285, 0.205),
    (0.04, 0.290, 0.210),
    (0.08, 0.265, 0.190),
    (0.14, 0.255, 0.182),
    (0.17, 0.270, 0.195),  # lotus lip molding
    (0.20, 0.235, 0.168),
]
ring_verts = []
for z_r, rx, ry in ped_rings:
    # 16-point rounded rectangle ring
    pts_2d = []
    for k in range(16):
        ang = math.tau * k / 16.0
        ca, sa = math.cos(ang), math.sin(ang)
        # Superellipse (n=4) for crisp hand-dressed stone corners
        sx = math.copysign(abs(ca) ** 0.55, ca) * rx
        sy = math.copysign(abs(sa) ** 0.55, sa) * ry
        pts_2d.append(Vector((sx, sy, z_r)))
    ring_verts.append([bm_base2.verts.new(q) for q in pts_2d])
for i in range(len(ring_verts) - 1):
    r0, r1 = ring_verts[i], ring_verts[i + 1]
    for k in range(16):
        nk = (k + 1) % 16
        bm_base2.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
bm_base2.faces.new(ring_verts[0][::-1])
bm_base2.faces.new(ring_verts[-1])
# Subtle chisel micro-displacement
for v in bm_base2.verts:
    d = noise.noise(v.co * 11.0 + Vector((3.1, 0.7, 2.2))) * 0.007
    v.co.x += d; v.co.y += d
base2_obj = link_bm("Stele_DressedPedestal", bm_base2, MAT_GRANITE_MAIN, loc=(0, 0, 0.185))

# =============================================================================
# 3. HAND-CHISELLED ARCHED GRANITE STELE + TRUE BOOLEAN RECESSED INSCRIPTION
# =============================================================================
stele_loc = Vector((0.0, 0.0, 0.375))
stele_rot = Euler((math.radians(1.8), math.radians(-2.2), math.radians(3.0)), 'XYZ')

# High-res lofted arched stone monument (H = 1.12m)
bm_st = bmesh.new()
n_z = 26
n_seg = 28
st_rings = []
for iz in range(n_z + 1):
    tz = iz / n_z
    z = tz * 1.12
    # Classic Japanese Dōsojin / Michishirube arched top taper
    if tz < 0.78:
        taper_w = 1.0 - tz * 0.12
        taper_d = 1.0 - tz * 0.10
    else:
        u = (tz - 0.78) / 0.22
        arch = math.sqrt(max(0.02, 1.0 - u * u))
        taper_w = (1.0 - 0.78 * 0.12) * arch
        taper_d = (1.0 - 0.78 * 0.10) * (0.45 + 0.55 * arch)
    rx = 0.205 * taper_w
    ry = 0.120 * taper_d
    ring = []
    for k in range(n_seg):
        ang = math.tau * k / n_seg
        ca, sa = math.cos(ang), math.sin(ang)
        # Superellipse with hand-chiselled chamfered corners
        px = math.copysign(abs(ca) ** 0.52, ca) * rx
        py = math.copysign(abs(sa) ** 0.58, sa) * ry
        # Organic chisel roughness (subtle on front face, rougher on back/sides)
        chisel = noise.noise(Vector((px * 9.0, py * 9.0, z * 7.5))) * (0.004 if py < -0.04 else 0.011)
        chisel2 = noise.noise(Vector((px * 22.0, py * 22.0, z * 18.0))) * 0.0025
        ring.append(bm_st.verts.new(Vector((px + chisel + chisel2, py + chisel * 0.7, z))))
    st_rings.append(ring)
for iz in range(n_z):
    r0, r1 = st_rings[iz], st_rings[iz + 1]
    for k in range(n_seg):
        nk = (k + 1) % n_seg
        bm_st.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
bm_st.faces.new(st_rings[0][::-1])
bm_st.faces.new(st_rings[-1])
stele_obj = link_bm("Stele_MainBody", bm_st, MAT_GRANITE_MAIN, loc=stele_loc, rot=stele_rot)

# True Boolean-carved recessed arched inscription cartouche on front (-Y) face!
bm_cut = bmesh.new()
cut_rings = []
for iz in range(12):
    tz = iz / 11.0
    z = 0.24 + tz * 0.68
    u = max(0.0, (tz - 0.80) / 0.20)
    arch = math.sqrt(max(0.05, 1.0 - u * u))
    rx = 0.112 * arch
    ring = []
    for k in range(16):
        ang = math.tau * k / 16.0
        ca, sa = math.cos(ang), math.sin(ang)
        px = math.copysign(abs(ca) ** 0.5, ca) * rx
        py = -0.155 + (0.068 if sa > 0 else -0.05)
        ring.append(bm_cut.verts.new(Vector((px, py, z))))
    cut_rings.append(ring)
# Simpler clean solid prism for exact Boolean recess
bm_cut.free()
bm_cut = bmesh.new()
c_prof = []
# Arched cartouche outline in XZ
for i in range(13):
    ang = math.pi * (i / 12.0)
    c_prof.append((math.cos(ang) * 0.108, 0.82 + math.sin(ang) * 0.095))
c_prof.append((-0.108, 0.28))
c_prof.append((+0.108, 0.28))
vr0 = [bm_cut.verts.new(Vector((px, -0.22, pz))) for (px, pz) in c_prof]
vr1 = [bm_cut.verts.new(Vector((px, -0.088, pz))) for (px, pz) in c_prof]
nc = len(c_prof)
for i in range(nc):
    j = (i + 1) % nc
    bm_cut.faces.new((vr0[i], vr0[j], vr1[j], vr1[i]))
bm_cut.faces.new(vr0[::-1])
bm_cut.faces.new(vr1)
cut_obj = link_bm("Temp_CartoucheCutter", bm_cut, None, col=COL_STUDIO, loc=stele_loc, rot=stele_rot, smooth=False)

mod_b = stele_obj.modifiers.new("CarveCartouche", type='BOOLEAN')
mod_b.operation = 'DIFFERENCE'
mod_b.solver = 'EXACT'
mod_b.object = cut_obj
bpy.context.view_layer.objects.active = stele_obj
bpy.ops.object.modifier_apply(modifier=mod_b.name)
bpy.data.objects.remove(cut_obj, do_unlink=True)

# 3D Carved Vertical Relief Characters ("光坂山道") inside the recessed cartouche!
font_path = None
for fp in (
    r"C:\Windows\Fonts\yumin.ttf",
    r"C:\Windows\Fonts\msmincho.ttc",
    r"C:\Windows\Fonts\YuGothM.ttc",
    r"C:\Windows\Fonts\msgothic.ttc",
    r"C:\Windows\Fonts\meiryo.ttc",
):
    if os.path.exists(fp):
        font_path = fp
        break

chars = ["光", "坂", "山", "道"]
loaded_font = bpy.data.fonts.load(font_path) if font_path else None
stele_mw = Matrix.Translation(stele_loc) @ stele_rot.to_matrix().to_4x4()
for idx, ch in enumerate(chars):
    fc = bpy.data.curves.new(name=f"Kanji_{idx}", type='FONT')
    fc.body = ch if loaded_font else ["I", "I", "V", "X"][idx]
    if loaded_font:
        fc.font = loaded_font
    fc.size = 0.115
    fc.extrude = 0.014
    fc.bevel_depth = 0.003
    fc.align_x = 'CENTER'
    fc.align_y = 'CENTER'
    fobj = bpy.data.objects.new(f"Stele_CarvedChar_{idx}", fc)
    local_p = Vector((0.0, -0.095, 0.78 - idx * 0.135))
    fobj.matrix_world = stele_mw @ Matrix.Translation(local_p) @ Euler((math.radians(90), 0, 0), 'XYZ').to_matrix().to_4x4()
    fobj.data.materials.append(MAT_GRANITE_CARVE)
    COL.objects.link(fobj)

# =============================================================================
# 4. NATURAL DRAPED RED SHRINE CLOTH BIB + TWISTED HEMP CORD (NO FLAT CUBES!)
# =============================================================================
bm_cloth = bmesh.new()
nu, nv = 22, 16
c_grid = []
for iv in range(nv + 1):
    tv = iv / nv  # 0 (top collar) -> 1 (wavy draped bottom hem)
    row = []
    for iu in range(nu + 1):
        tu = iu / nu  # 0 -> 1 across width
        ang_u = (tu - 0.5) * 1.15  # wraps gently around front & shoulders
        # Natural cloth drape flaring outward & rippling into 3 organic pleats
        pleat = math.sin(tu * math.pi * 5.0 + 0.4) * 0.016 * (tv ** 1.2)
        hem_arch = math.cos((tu - 0.5) * math.pi) * 0.055 * tv
        w_half = 0.185 * (0.92 + 0.22 * tv)
        px = math.sin(ang_u) * w_half
        py = -0.125 - (1.0 - math.cos(ang_u)) * 0.02 - 0.018 * tv + pleat
        pz = 0.31 - tv * 0.255 - hem_arch
        row.append(bm_cloth.verts.new(Vector((px, py, pz))))
    c_grid.append(row)
for iv in range(nv):
    for iu in range(nu):
        bm_cloth.faces.new((c_grid[iv][iu], c_grid[iv][iu+1], c_grid[iv+1][iu+1], c_grid[iv+1][iu]))
cloth_obj = link_bm("Stele_DrapedShrineBib", bm_cloth, MAT_CLOTH, loc=stele_loc, rot=stele_rot)
mod_sol = cloth_obj.modifiers.new("ClothThickness", type='SOLIDIFY')
mod_sol.thickness = 0.008
mod_sol.offset = 1.0
bpy.context.view_layer.objects.active = cloth_obj
bpy.ops.object.modifier_apply(modifier=mod_sol.name)

# Twisted hemp shimenawa cord wrapping tightly around the stele collar
def make_twisted_cord(name, z_level, rx, ry, rad=0.011, strands=2):
    bm_rp = bmesh.new()
    segs_loop = 48
    segs_ring = 6
    for st_i in range(strands):
        phase = st_i * math.pi
        rings = []
        for i in range(segs_loop):
            t = i / segs_loop
            ang = t * math.tau
            ca, sa = math.cos(ang), math.sin(ang)
            cx = math.copysign(abs(ca) ** 0.52, ca) * rx
            cy = math.copysign(abs(sa) ** 0.58, sa) * ry
            # Twist offset
            tw = t * math.tau * 18.0 + phase
            nrm = Vector((ca, sa, 0)).normalized()
            center = Vector((cx, cy, z_level)) + nrm * (math.cos(tw) * rad * 0.55) + Vector((0, 0, math.sin(tw) * rad * 0.55))
            tang = Vector((-sa, ca, 0)).normalized()
            u_vec = nrm
            v_vec = Vector((0, 0, 1))
            ring = [bm_rp.verts.new(center + (u_vec * math.cos(math.tau*s/segs_ring) + v_vec * math.sin(math.tau*s/segs_ring)) * rad * 0.65) for s in range(segs_ring)]
            rings.append(ring)
        for i in range(segs_loop):
            r0, r1 = rings[i], rings[(i + 1) % segs_loop]
            for s in range(segs_ring):
                ns = (s + 1) % segs_ring
                bm_rp.faces.new((r0[s], r0[ns], r1[ns], r1[s]))
    return link_bm(name, bm_rp, MAT_ROPE, loc=stele_loc, rot=stele_rot)

make_twisted_cord("Stele_HempTieCord", 0.305, 0.205, 0.128, rad=0.011, strands=2)

# =============================================================================
# 5. SCULPTED VELVET MOSS BLANKETS + OFFERING BOWL + BAMBOO FLOWER VASE + FERNS
# =============================================================================
# Thick draped crown moss cap hugging the arched top of the stele
bm_cm = bmesh.new()
bmesh.ops.create_icosphere(bm_cm, subdivisions=4, radius=1.0)
for v in bm_cm.verts:
    p = v.co
    n = noise.noise(p * 4.2 + Vector((0.5, 1.3, 2.1))) * 0.24
    v.co.x = p.x * 0.165 * (1.0 + n)
    v.co.y = p.y * 0.105 * (1.0 + n * 0.8)
    # Arch underneath to hug stele crown
    arch_drop = (v.co.x / 0.17) ** 2 * 0.055
    v.co.z = (p.z * 0.048 if p.z > 0 else p.z * 0.022) - arch_drop + n * 0.02
link_bm("Stele_CrownMossBlanket", bm_cm, MAT_MOSS, loc=stele_mw @ Vector((-0.02, 0.015, 1.09)), rot=stele_rot)

# Pedestal shoulder moss pillows
for mk, (mx, my, mz, srx, sry, srz) in enumerate([
    (-0.22, -0.15, 0.21, 0.12, 0.09, 0.038),
    ( 0.21,  0.14, 0.20, 0.14, 0.11, 0.042),
    (-0.28,  0.12, 0.14, 0.16, 0.13, 0.048),
    ( 0.16, -0.22, 0.13, 0.11, 0.09, 0.032),
]):
    bm_mp = bmesh.new()
    bmesh.ops.create_icosphere(bm_mp, subdivisions=3, radius=1.0)
    for v in bm_mp.verts:
        p = v.co
        n = noise.noise(p * 5.0 + Vector((mk, mk*2, 0))) * 0.25
        v.co.x = p.x * srx * (1.0 + n)
        v.co.y = p.y * sry * (1.0 + n)
        v.co.z = max(0.0, p.z + 0.15) * srz * (1.0 + n * 0.5)
    link_bm(f"Stele_MossPillow_{mk}", bm_mp, MAT_MOSS, loc=(mx, my, mz))

# Carved hollow stone offering water bowl (水鉢) at front-right
bm_bowl = bmesh.new()
b_rings = [
    (0.00, 0.085), (0.04, 0.110), (0.10, 0.118), (0.13, 0.112),  # outer wall
    (0.13, 0.082), (0.07, 0.070), (0.05, 0.030),                  # carved hollow inner basin
]
brv = []
for zr, rr in b_rings:
    ring = []
    for k in range(18):
        ang = math.tau * k / 18.0
        jitter = 1.0 + noise.noise(Vector((math.cos(ang)*3, math.sin(ang)*3, zr*10))) * 0.07
        ring.append(bm_bowl.verts.new(Vector((math.cos(ang)*rr*jitter, math.sin(ang)*rr*jitter, zr))))
    brv.append(ring)
for i in range(len(brv) - 1):
    r0, r1 = brv[i], brv[i + 1]
    for k in range(18):
        nk = (k + 1) % 18
        bm_bowl.faces.new((r0[k], r0[nk], r1[nk], r1[k]))
bm_bowl.faces.new(brv[0][::-1])
bm_bowl.faces.new(brv[-1])
link_bm("Stele_OfferingWaterBowl", bm_bowl, MAT_GRANITE_BASE, loc=(0.27, -0.34, 0.04))

bm_w = bmesh.new()
bmesh.ops.create_circle(bm_w, cap_ends=True, segments=16, radius=0.076)
link_bm("Stele_BowlWaterSurface", bm_w, MAT_WATER, loc=(0.27, -0.34, 0.145))

# Bamboo flower tube (花立) with fresh green shikimi leaf sprig at front-left
bm_vase = bmesh.new()
v_rings = [(0.0, 0.036), (0.11, 0.037), (0.125, 0.041), (0.14, 0.036), (0.24, 0.035), (0.24, 0.027), (0.15, 0.026)]
vrv = []
for zr, rr in v_rings:
    vrv.append([bm_vase.verts.new(Vector((math.cos(math.tau*k/14)*rr, math.sin(math.tau*k/14)*rr, zr))) for k in range(14)])
for i in range(len(vrv) - 1):
    for k in range(14):
        nk = (k + 1) % 14
        bm_vase.faces.new((vrv[i][k], vrv[i][nk], vrv[i+1][nk], vrv[i+1][k]))
bm_vase.faces.new(vrv[0][::-1])
bm_vase.faces.new(vrv[-1])
link_bm("Stele_BambooFlowerTube", bm_vase, MAT_BAMBOO_VASE, loc=(-0.29, -0.30, 0.03), rot=(0.06, -0.05, 0.2))

# Tiny green leaf sprig sticking out of bamboo flower tube
bm_sprig = bmesh.new()
for li in range(7):
    ang = li * 0.92 + 0.3
    z_l = 0.24 + (li % 3) * 0.045
    d = Vector((math.cos(ang), math.sin(ang), 0.35)).normalized()
    s = Vector((-d.y, d.x, 0.0)).normalized()
    p0 = Vector((0, 0, z_l))
    p1 = p0 + d * 0.055 + s * 0.022 + Vector((0, 0, 0.015))
    p2 = p0 + d * 0.115 + Vector((0, 0, 0.005))
    p3 = p0 + d * 0.055 - s * 0.022 + Vector((0, 0, 0.015))
    vs = [bm_sprig.verts.new(q) for q in (p0, p1, p2, p3)]
    bm_sprig.faces.new(vs)
link_bm("Stele_ShikimiLeafSprig", bm_sprig, MAT_LEAF_GREEN, loc=(-0.29, -0.30, 0.03), smooth=False)

# Small fern rosette growing from the damp base crack
bm_fern = bmesh.new()
for fi in range(8):
    ang = fi * (math.tau / 8.0) + rng.uniform(-0.18, 0.18)
    flen = rng.uniform(0.18, 0.28)
    d = Vector((math.cos(ang), math.sin(ang), 0.0))
    s = Vector((-d.y, d.x, 0.0))
    for seg in range(5):
        t0, t1 = seg / 5.0, (seg + 1) / 5.0
        w0 = 0.032 * math.sin(t0 * math.pi + 0.2)
        w1 = 0.032 * math.sin(t1 * math.pi + 0.1)
        z0 = math.sin(t0 * math.pi * 0.72) * 0.14
        z1 = math.sin(t1 * math.pi * 0.72) * 0.14
        a = d * (t0 * flen) + s * w0 + Vector((0, 0, z0))
        b = d * (t0 * flen) - s * w0 + Vector((0, 0, z0))
        c = d * (t1 * flen) - s * w1 + Vector((0, 0, z1))
        e = d * (t1 * flen) + s * w1 + Vector((0, 0, z1))
        bm_fern.faces.new([bm_fern.verts.new(q) for q in (a, b, c, e)])
link_bm("Stele_BaseFern", bm_fern, MAT_LEAF_GREEN, loc=(-0.44, 0.08, 0.04), smooth=False)

# 3 Smooth river offering pebbles on the foundation stone ledge
for pk, (px, py, pz, r_s) in enumerate([
    (0.08, -0.26, 0.215, 0.042),
    (0.14, -0.24, 0.212, 0.034),
    (0.11, -0.29, 0.205, 0.028),
]):
    bm_peb = bmesh.new()
    bmesh.ops.create_icosphere(bm_peb, subdivisions=3, radius=r_s)
    for v in bm_peb.verts:
        v.co.z *= 0.62
        v.co.x *= 1.18
    link_bm(f"Stele_OfferingPebble_{pk}", bm_peb, MAT_GRANITE_MAIN if pk % 2 == 0 else MAT_GRANITE_BASE, loc=(px, py, pz))

# =============================================================================
# 6. STUDIO FLOOR, THREE-POINT LIGHTING & CLOSE-UP BEAUTY RENDER
# =============================================================================
bm_fl = bmesh.new()
bmesh.ops.create_circle(bm_fl, cap_ends=True, segments=48, radius=3.5)
link_bm("Studio_Floor", bm_fl, build_simple_pbr("Studio_Matte", 0x6f7568, 0.96), col=COL_STUDIO, loc=(0, 0, 0.0))

# Warm golden afternoon key sun + cool sky fill + soft rim light
sun_d = bpy.data.lights.new("KeySun", type='SUN')
sun_d.energy = 3.8
sun_d.angle = math.radians(4.5)
sun_d.color = (1.0, 0.94, 0.84)
sun_o = bpy.data.objects.new("KeySun", sun_d)
sun_o.rotation_euler = Euler((math.radians(52), math.radians(15), math.radians(-38)), 'XYZ')
COL_STUDIO.objects.link(sun_o)

fill_d = bpy.data.lights.new("SkyFill", type='AREA')
fill_d.energy = 85.0
fill_d.size = 4.0
fill_d.color = (0.72, 0.84, 1.0)
fill_o = bpy.data.objects.new("SkyFill", fill_d)
fill_o.location = (-2.2, -2.5, 2.4)
fill_o.rotation_euler = (Vector((0, 0, 0.7)) - fill_o.location).to_track_quat('-Z', 'Y').to_euler()
COL_STUDIO.objects.link(fill_o)

rim_d = bpy.data.lights.new("RimLight", type='AREA')
rim_d.energy = 60.0
rim_d.size = 2.5
rim_d.color = (1.0, 0.92, 0.78)
rim_o = bpy.data.objects.new("RimLight", rim_d)
rim_o.location = (1.6, 2.4, 2.0)
rim_o.rotation_euler = (Vector((0, 0, 0.8)) - rim_o.location).to_track_quat('-Z', 'Y').to_euler()
COL_STUDIO.objects.link(rim_o)

# World ambient sky
world = bpy.data.worlds.new("StudioWorld")
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs["Color"].default_value = (0.22, 0.27, 0.25, 1.0)
    bg.inputs["Strength"].default_value = 0.65

# Hero 3/4 portrait camera
cam_d = bpy.data.cameras.new("HeroCam")
cam_d.lens = 58.0
cam_o = bpy.data.objects.new("HeroCam", cam_d)
cam_o.location = (1.05, -2.05, 1.05)
cam_o.rotation_euler = (Vector((0.0, 0.0, 0.72)) - cam_o.location).to_track_quat('-Z', 'Y').to_euler()
COL_STUDIO.objects.link(cam_o)
bpy.context.scene.camera = cam_o

# Save .blend, export .glb, and render crisp EEVEE beauty preview
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

# Export hero collection only to GLB
bpy.ops.object.select_all(action='DESELECT')
for o in COL.objects:
    o.select_set(True)
bpy.context.view_layer.objects.active = stele_obj
bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format='GLB', use_selection=True, export_yup=True, export_apply=True)

# Render crisp 1024x1024 EEVEE preview
scene = bpy.context.scene
scene.render.engine = 'BLENDER_EEVEE'
scene.render.resolution_x = 1024
scene.render.resolution_y = 1024
scene.render.filepath = OUT_PNG
bpy.ops.render.render(write_still=True)

total_verts = sum(len(o.data.vertices) for o in COL.objects if o.type == 'MESH')
print(f"HERO_STELE_OK: Meshes={len(COL.objects)}, TotalVerts={total_verts}, Font={font_path}, Preview={OUT_PNG}")
