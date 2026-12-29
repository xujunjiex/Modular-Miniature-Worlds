"""
zones/11_north_bridge_bank/design/setup_zone11_blender_rig.py
==============================================================
Builds the calibrated Blender 5.3.1 reference scene (`zone11_calibrated_rig.blend`) directly from
`crop_meta.json` and `seam_profile.json` so all subsequent 3D terrain reconstruction and sculpting
work inside the EXACT world-meter Three.js coordinate frame (Three (x, y, z) -> Blender (x, -z, y)):

  - Zone06_Anchor_Riverbed    : live 06 nwBankY / riverBedY / eastBankY dry bed (x ∈ [-19.25, 35.50], z ∈ [-34.75, -14.0])
  - Zone06_Anchor_BridgePiers : north pier stump, mid pier, south abutment, steel truss volume, wooden jetty
  - Zone11_Plinth_Frame       : exact base plinth x ∈ [-19.25, 35.50], z ∈ [-58.75, -34.75], y ∈ [-4.75, -4.40]
  - Cam_View1_Calibrated      : exact OrthographicCamera matching crop_meta.json + background image
  - Cam_View2_Calibrated      : exact OrthographicCamera matching crop_meta.json + background image

Also renders a transparent Workbench overlay of the 3D anchor geometry from `Cam_View1_Calibrated`
and alpha-composites it at 50% on top of `concept_dry_bare_view1_aligned.png` -> `blender_rig_cam1_verify.png`!
"""
import json
import math
import os
from pathlib import Path
import numpy as np
import bpy
import bmesh
from mathutils import Vector, Matrix

WORK = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\design")
CROP_META = WORK / "crop_meta.json"
ALIGN_META = WORK / "concept_align_meta.json"
OUT_BLEND = WORK / "zone11_calibrated_rig.blend"
OUT_RAW_RENDER = WORK / "_rig_cam1_raw.png"
OUT_VERIFY = WORK / "blender_rig_cam1_verify.png"


def clamp(v, lo, hi):
    return lo if v < lo else (hi if v > hi else v)


def mix(a, b, t):
    return a + (b - a) * t


def smoothstep(e0, e1, x):
    t = clamp((x - e0) / (e1 - e0 if abs(e1 - e0) > 1e-8 else 1e-8), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def t2b(x, y, z):
    return Vector((x, -z, y))


# Exact Zone 06 height functions
def river_bed_y(x, z):
    y = -3.65 + math.sin(x * 0.32 + z * 0.28) * 0.16 + math.cos(x * 0.55 - z * 0.42) * 0.10
    d_shoal = math.hypot((x + 0.8) / 5.4, (z + 29.1) / 3.8)
    y = mix(y, -2.15 + 0.18 + math.sin(x * 1.4) * 0.06, 1.0 - smoothstep(0.08, 1.18, d_shoal))
    d_imp = math.hypot((x - 15.2) / 3.6, (z + 30.2) / 3.3)
    y += (1.0 - smoothstep(0.16, 1.08, d_imp)) * 0.36
    deep_k = (1.0 - smoothstep(-3.75, -3.30, y)) * smoothstep(0.72, 1.22, d_shoal)
    y -= deep_k * 0.45
    return clamp(y, -4.32, -1.91)


def nw_bank_y(x, z):
    t_n = clamp((-7.25 - z) / 27.5, 0.0, 1.0)
    hill_keep = 1.0 - smoothstep(0.06, 0.58, t_n)
    river_cut = smoothstep(0.42, 0.68, t_n)
    und = math.sin(x * 0.48 + z * 0.36) * 0.18 * (1.0 - river_cut) * smoothstep(0.0, 0.14, t_n)
    path_flat = smoothstep(-9.6, -7.35, x)
    y = mix(0.055, 0.06, path_flat * smoothstep(0.0, 0.16, t_n))
    y = y * hill_keep + und
    rb = river_bed_y(x, z)
    y = mix(y, rb, river_cut)
    if z < -15.15:
        exact_s = clamp(0.04 + (z + 15.35) * 0.79, rb, 0.06)
        y = mix(y, exact_s, smoothstep(-9.60, -5.82, x) * smoothstep(-15.15, -15.55, z))
        y = mix(y, rb, smoothstep(-20.40, -24.20, z) * smoothstep(-10.20, -7.20, x))
    spit = smoothstep(-13.8, -16.2, x) * smoothstep(-28.4, -30.4, z) * smoothstep(-19.15, -16.75, x) * smoothstep(-34.45, -31.25, z)
    return mix(y, -2.28, spit * 0.78)


def east_bank_y(x, z):
    u = clamp((x - 19.12) / 16.38, 0.0, 1.0)
    west_c = smoothstep(19.12, 22.10, x)
    east_sz = -20.35 + math.sin(u * 3.8 + 0.4) * 0.95 - (1.0 - smoothstep(0.12, 0.52, u)) * 1.15
    shore_z = mix(-16.85, east_sz, west_c)
    dn = -15.35 - z
    span = max(0.12, -15.35 - shore_z)
    t = clamp(dn / span, 0.0, 1.0)
    if dn <= 0.05:
        y = 0.04
    elif t < 1.0:
        s = t * t * (3.0 - 2.0 * t)
        y = mix(0.04, -2.28, s) + math.sin(x * 0.85 + z * 0.65) * 0.08 * math.sin(t * math.pi)
    else:
        dt = clamp((shore_z - z) / 4.2, 0.0, 1.0)
        y = mix(-2.28, -4.08, dt * dt * (3.0 - 2.0 * dt)) + math.sin(x * 0.55 - z * 0.48) * 0.08
    idist = math.hypot((x - 32.85) / 2.15, (z + 30.25) / 2.35)
    if idist < 1.15:
        fade = smoothstep(35.30, 33.25, x) * smoothstep(-34.00, -31.60, z)
        y = max(y, mix(-3.65, -2.02, smoothstep(1.15, 0.15, idist) * fade))
    return y


def z06_y(x, z):
    if x < -5.88:
        return nw_bank_y(x, z)
    rb = river_bed_y(x, z)
    if x > 18.50:
        return mix(rb, east_bank_y(x, z), smoothstep(18.50, 19.50, x))
    return rb


def make_flat_obj(name, bm, color_rgba, col):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    obj.color = color_rgba
    col.objects.link(obj)
    return obj


def add_box_t(bm, x0, x1, y0, y1, z0, z1):
    cs = [
        t2b(x0, y0, z0), t2b(x1, y0, z0), t2b(x1, y0, z1), t2b(x0, y0, z1),
        t2b(x0, y1, z0), t2b(x1, y1, z0), t2b(x1, y1, z1), t2b(x0, y1, z1),
    ]
    vs = [bm.verts.new(c) for c in cs]
    for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)):
        bm.faces.new([vs[i] for i in f])


def build_rig():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    col = bpy.data.collections.new("Zone11_Calibrated_Refs")
    sc.collection.children.link(col)

    cm = json.loads(CROP_META.read_text(encoding="utf-8"))
    am = json.loads(ALIGN_META.read_text(encoding="utf-8")) if ALIGN_META.exists() else None

    # 1. Zone 06 dry riverbed anchor mesh
    bm_r = bmesh.new()
    nx, nz = 88, 36
    x0, x1, z0, z1 = -19.25, 35.50, -34.75, -15.35
    verts = [[None] * (nx + 1) for _ in range(nz + 1)]
    for iz in range(nz + 1):
        z = mix(z0, z1, iz / nz)
        for ix in range(nx + 1):
            x = mix(x0, x1, ix / nx)
            verts[iz][ix] = bm_r.verts.new(t2b(x, z06_y(x, z), z))
    for iz in range(nz):
        for ix in range(nx):
            bm_r.faces.new((verts[iz][ix], verts[iz + 1][ix], verts[iz + 1][ix + 1], verts[iz][ix + 1]))
    make_flat_obj("Zone06_Anchor_Riverbed", bm_r, (0.42, 0.56, 0.36, 1.0), col)

    # 2. Zone 06 bridge piers, truss envelope & wooden jetty anchor geometry
    bm_p = bmesh.new()
    add_box_t(bm_p, 15.30, 18.50, -3.65, -0.50, -34.42, -33.28)  # North pier stump
    add_box_t(bm_p, 15.30, 18.50, -3.65,  4.84, -26.15, -24.95)  # Mid pier
    add_box_t(bm_p, 15.10, 18.70, -3.70,  5.20, -16.55, -15.35)  # South abutment
    add_box_t(bm_p, 15.10, 18.70,  4.84,  8.15, -33.85, -15.35)  # Green truss deck/frame envelope
    add_box_t(bm_p, 27.95, 29.75, -1.42, -1.22, -24.72, -17.15)  # Wooden jetty deck
    make_flat_obj("Zone06_Anchor_BridgePiers", bm_p, (0.95, 0.25, 0.65, 1.0), col)

    # 3. Zone 11 plinth base frame + subtle corner posts up to y = +4.0m
    bm_f = bmesh.new()
    px0, px1, pz0, pz1 = -19.25, 35.50, -58.75, -34.75
    add_box_t(bm_f, px0, px1, -4.75, -4.40, pz0, pz1)
    for cx, cz in ((px0, pz0), (px1, pz0), (px1, pz1), (px0, pz1)):
        add_box_t(bm_f, cx - 0.22, cx + 0.22, -4.40, 4.00, cz - 0.22, cz + 0.22)
    make_flat_obj("Zone11_Plinth_Frame", bm_f, (0.08, 0.85, 0.95, 1.0), col)

    # 4. Calibrated Blender OrthographicCameras with background images
    def make_cam(cam_name, view_key, bg_filename):
        vm = cm["views"][view_key]["blenderOrthoCrop"]
        cd = bpy.data.cameras.new(cam_name)
        cd.type = "ORTHO"
        cd.sensor_fit = "AUTO"
        cd.ortho_scale = float(vm["ortho_scale"])
        cd.shift_x = float(vm["shift_x"])
        cd.shift_y = float(vm["shift_y"])
        cd.clip_start = float(vm["clip_start"])
        cd.clip_end = float(vm["clip_end"])

        bg_path = WORK / bg_filename
        if bg_path.exists():
            img = bpy.data.images.load(str(bg_path), check_existing=True)
            cd.show_background_images = True
            bg = cd.background_images.new()
            bg.image = img
            bg.alpha = 0.85
            bg.display_depth = "BACK"
            bg.frame_method = "FIT"

        co = bpy.data.objects.new(cam_name, cd)
        co.matrix_world = Matrix(vm["matrix_world"])
        col.objects.link(co)
        return co, int(vm["resolution_x"]), int(vm["resolution_y"])

    cam1, w1, h1 = make_cam("Cam_View1_Calibrated", "surroundings_view1_hero34", "concept_dry_bare_view1_aligned.png")
    cam2, w2, h2 = make_cam("Cam_View2_Calibrated", "surroundings_view2_topdown", "concept_dry_bare_view2_aligned.png")
    sc.camera = cam1

    out_scale = int(am["scale"]) if am else 2
    rw, rh = w1 * out_scale, h1 * out_scale
    sc.render.resolution_x = rw
    sc.render.resolution_y = rh
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "OBJECT"
    sc.display.shading.show_object_outline = True
    sc.display.shading.object_outline_color = (0.05, 0.95, 1.0)
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.filepath = str(OUT_RAW_RENDER)

    # Save calibrated .blend BEFORE temporary render
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT_BLEND))
    print(f"[z11-rig] Saved calibrated scene -> {OUT_BLEND}")

    # Render transparent 3D anchor overlay and alpha-composite onto aligned concept image
    bpy.ops.render.render(write_still=True)

    bg_img = bpy.data.images.load(str(WORK / "concept_dry_bare_view1_aligned.png"), check_existing=False)
    fg_img = bpy.data.images.load(str(OUT_RAW_RENDER), check_existing=False)
    bw, bh = bg_img.size[0], bg_img.size[1]
    assert (bw, bh) == (fg_img.size[0], fg_img.size[1]), f"Size mismatch: {(bw, bh)} vs {(fg_img.size[0], fg_img.size[1])}"
    b_arr = np.empty(bw * bh * 4, dtype=np.float32); bg_img.pixels.foreach_get(b_arr)
    f_arr = np.empty(bw * bh * 4, dtype=np.float32); fg_img.pixels.foreach_get(f_arr)
    b_rgba = b_arr.reshape(bh, bw, 4)
    f_rgba = f_arr.reshape(bh, bw, 4)
    # 55% alpha blend where 3D geometry renders so both concept & 3D piers/frame are crystal clear!
    alpha = f_rgba[:, :, 3:4] * 0.55
    comp = b_rgba[:, :, :3] * (1.0 - alpha) + f_rgba[:, :, :3] * alpha
    out_rgba = np.ones((bh, bw, 4), dtype=np.float32)
    out_rgba[:, :, :3] = np.clip(comp, 0.0, 1.0)

    out_img = bpy.data.images.new("_comp_verify", width=bw, height=bh, alpha=False, float_buffer=False)
    out_img.pixels.foreach_set(out_rgba.ravel())
    out_img.filepath_raw = str(OUT_VERIFY)
    out_img.file_format = "PNG"
    out_img.save()

    for im in (bg_img, fg_img, out_img):
        bpy.data.images.remove(im)
    try:
        OUT_RAW_RENDER.unlink(missing_ok=True)
    except Exception:
        pass
    print(f"[z11-rig] Saved Blender camera-background verification composite -> {OUT_VERIFY} ({bw}x{bh})")


if __name__ == "__main__":
    build_rig()
