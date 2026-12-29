"""
Inspect a VGGT-Omega raw GLB pointcloud inside Blender 5.3.1 (embedded Python 3.13 + numpy):
  1. Parse GLB binary POSITION & COLOR_0 directly (fast, zero-loss even for POINTS primitives).
  2. Detect horizontal turquoise water points (upper reservoir + lower river) to fit exact Up vector.
  3. Print point count, bounding box, estimated tilt angle, and build a leveled 2.5D solid terrain
     mesh preview in Blender (`zone10_vggt_leveled_preview.glb` + orthographic/3-4 diagnostic render).
"""
import json
import math
import os
import struct
import sys
import numpy as np
import bpy
import bmesh
from mathutils import Vector

WORK_DIR = r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\10_west_dam_river\design"
_extra = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
IN_GLB = _extra[0] if len(_extra) >= 1 else os.path.join(WORK_DIR, "zone10_vggt_raw.glb")
OUT_GLB = _extra[1] if len(_extra) >= 2 else os.path.join(WORK_DIR, "zone10_vggt_leveled_preview.glb")
OUT_PNG = _extra[2] if len(_extra) >= 3 else os.path.join(WORK_DIR, "zone10_vggt_blender_check.png")


def read_glb_points(glb_path):
    raw = open(glb_path, "rb").read()
    magic, version, length = struct.unpack_from("<4sII", raw, 0)
    assert magic == b"glTF", f"Not GLB: {magic}"
    off = 12
    json_chunk = None
    bin_chunk = None
    while off < len(raw):
        clen, ctype = struct.unpack_from("<II", raw, off)
        cdata = raw[off + 8 : off + 8 + clen]
        off += 8 + clen
        if ctype == 0x4E4F534A:
            json_chunk = json.loads(cdata.decode("utf-8"))
        elif ctype == 0x004E4942:
            bin_chunk = cdata

    all_pos = []
    all_col = []
    comp_map = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
    ncomp_map = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4}

    def read_accessor(acc_idx):
        acc = json_chunk["accessors"][acc_idx]
        bv = json_chunk["bufferViews"][acc["bufferView"]]
        dt = comp_map[acc["componentType"]]
        nc = ncomp_map[acc["type"]]
        byte_off = bv.get("byteOffset", 0) + acc.get("byteOffset", 0)
        stride = bv.get("byteStride")
        count = acc["count"]
        itemsize = np.dtype(dt).itemsize * nc
        if not stride or stride == itemsize:
            arr = np.frombuffer(bin_chunk, dtype=dt, count=count * nc, offset=byte_off).reshape(count, nc)
        else:
            out = np.empty((count, nc), dtype=dt)
            for i in range(count):
                out[i] = np.frombuffer(bin_chunk, dtype=dt, count=nc, offset=byte_off + i * stride)
            arr = out
        if acc.get("normalized") and dt == np.uint8:
            arr = arr.astype(np.float32) / 255.0
        elif acc.get("normalized") and dt == np.uint16:
            arr = arr.astype(np.float32) / 65535.0
        else:
            arr = arr.astype(np.float32)
        return arr

    for mesh in json_chunk.get("meshes", []):
        for prim in mesh.get("primitives", []):
            attrs = prim.get("attributes", {})
            if "POSITION" not in attrs:
                continue
            p = read_accessor(attrs["POSITION"])
            if "COLOR_0" in attrs:
                c = read_accessor(attrs["COLOR_0"])[:, :3]
                if c.max() > 1.5:
                    c = c / 255.0
            else:
                c = np.full_like(p, 0.5)
            all_pos.append(p)
            all_col.append(c)

    pos = np.concatenate(all_pos, axis=0)
    col = np.concatenate(all_col, axis=0)
    return pos, col


def fit_plane_svd(pts):
    center = pts.mean(axis=0)
    _, _, vh = np.linalg.svd(pts - center, full_matrices=False)
    normal = vh[-1]
    return center, normal / np.linalg.norm(normal)


def main():
    pos, col = read_glb_points(IN_GLB)
    print(f"[blender-inspect] Loaded {len(pos):,} colored points from {os.path.basename(IN_GLB)}")
    print(f"[blender-inspect] Raw min={pos.min(axis=0).round(4)}, max={pos.max(axis=0).round(4)}")
    print(f"[blender-inspect] Color min={col.min(axis=0).round(3)}, max={col.max(axis=0).round(3)}")

    # Turquoise water mask: B & G noticeably higher than R (river + upper reservoir)
    r, g, b = col[:, 0], col[:, 1], col[:, 2]
    water_mask = (b > 0.25) & (g > 0.25) & ((b - r) > 0.08) & ((g - r) > 0.05) & (b < 0.88)
    print(f"[blender-inspect] Detected {int(water_mask.sum()):,} turquoise water points")

    if water_mask.sum() > 200:
        # Use RANSAC-like plane fit on water points to isolate the largest flat water sheet (upper reservoir or lower river)
        wpts = pos[water_mask]
        rng = np.random.default_rng(42)
        best_inliers = None
        best_n = None
        for _ in range(150):
            idx = rng.choice(len(wpts), 3, replace=False)
            p0, p1, p2 = wpts[idx]
            n = np.cross(p1 - p0, p2 - p0)
            nl = np.linalg.norm(n)
            if nl < 1e-8:
                continue
            n /= nl
            d = np.abs((wpts - p0) @ n)
            inl = d < 0.015
            if best_inliers is None or inl.sum() > best_inliers.sum():
                best_inliers = inl
                best_n = n
        _, up_vec = fit_plane_svd(wpts[best_inliers])
        # Ensure up_vec points generally toward -Y or +Y matching VGGT camera-up (-Y in OpenCV/glTF is often up/down)
        if up_vec[1] < 0:
            up_vec = -up_vec
        tilt_deg = math.degrees(math.acos(np.clip(abs(up_vec[1]), 0.0, 1.0)))
        print(f"[blender-inspect] Water-plane RANSAC inliers={int(best_inliers.sum())}/{len(wpts)}, up_vec={up_vec.round(4)}, tilt_from_Y={tilt_deg:.2f} deg")
    else:
        _, up_vec = fit_plane_svd(pos)
        if up_vec[1] < 0:
            up_vec = -up_vec
        print(f"[blender-inspect] Fallback PCA up_vec={up_vec.round(4)}")

    # Rotate points so up_vec aligns with +Z (Blender Z-up)
    z_axis = up_vec
    ref = np.array([1.0, 0.0, 0.0]) if abs(z_axis[0]) < 0.9 else np.array([0.0, 1.0, 0.0])
    x_axis = np.cross(ref, z_axis); x_axis /= np.linalg.norm(x_axis)
    y_axis = np.cross(z_axis, x_axis)
    R = np.stack([x_axis, y_axis, z_axis], axis=0)  # rows = new axes
    p_rot = (pos - pos.mean(axis=0)) @ R.T

    # Check if terrain is upside-down: grass/rock points should be HIGHER (larger Z) than water points!
    if water_mask.sum() > 200:
        wz = np.median(p_rot[water_mask, 2])
        gz = np.median(p_rot[~water_mask, 2])
        if gz < wz:
            p_rot[:, 2] = -p_rot[:, 2]
            p_rot[:, 1] = -p_rot[:, 1]
            print(f"[blender-inspect] Flipped Z-up so terrain ({-gz:.3f}) > water ({-wz:.3f})")
        else:
            print(f"[blender-inspect] Orientation OK: terrain median Z={gz:.3f} > water median Z={wz:.3f}")

    # Trim extreme 1% outlier fringe
    q01 = np.percentile(p_rot, 1, axis=0)
    q99 = np.percentile(p_rot, 99, axis=0)
    in_box = np.all((p_rot >= q01) & (p_rot <= q99), axis=1)
    p_clean = p_rot[in_box]
    c_clean = col[in_box]

    # Resample onto 96 x 96 grid in Blender to build a clean solid preview mesh
    NX, NY = 96, 96
    xmin, xmax = p_clean[:, 0].min(), p_clean[:, 0].max()
    ymin, ymax = p_clean[:, 1].min(), p_clean[:, 1].max()
    scale_xy = 24.0 / max(xmax - xmin, ymax - ymin, 1e-6)
    p_m = p_clean * scale_xy
    xmin, xmax = p_m[:, 0].min(), p_m[:, 0].max()
    ymin, ymax = p_m[:, 1].min(), p_m[:, 1].max()
    zmin, zmax = p_m[:, 2].min(), p_m[:, 2].max()
    print(f"[blender-inspect] Scaled preview extents: X=[{xmin:.2f},{xmax:.2f}], Y=[{ymin:.2f},{ymax:.2f}], Z=[{zmin:.2f},{zmax:.2f}] (relief={zmax-zmin:.2f}m)")

    gx = np.clip(((p_m[:, 0] - xmin) / (xmax - xmin) * NX).astype(np.int32), 0, NX)
    gy = np.clip(((p_m[:, 1] - ymin) / (ymax - ymin) * NY).astype(np.int32), 0, NY)
    grid_z = np.full((NY + 1, NX + 1), np.nan, dtype=np.float32)
    grid_c = np.zeros((NY + 1, NX + 1, 3), dtype=np.float32)
    grid_n = np.zeros((NY + 1, NX + 1), dtype=np.int32)

    # Accumulate average height & color per cell
    sum_z = np.zeros((NY + 1, NX + 1), dtype=np.float64)
    np.add.at(sum_z, (gy, gx), p_m[:, 2])
    np.add.at(grid_c[:, :, 0], (gy, gx), c_clean[:, 0])
    np.add.at(grid_c[:, :, 1], (gy, gx), c_clean[:, 1])
    np.add.at(grid_c[:, :, 2], (gy, gx), c_clean[:, 2])
    np.add.at(grid_n, (gy, gx), 1)

    valid = grid_n > 0
    grid_z[valid] = (sum_z[valid] / grid_n[valid]).astype(np.float32)
    for ch in range(3):
        grid_c[:, :, ch][valid] /= grid_n[valid]
    coverage = 100.0 * valid.mean()
    print(f"[blender-inspect] 96x96 grid direct point coverage: {coverage:.1f}%")

    # Fill empty cells via iterative neighbor diffusion (fast, no scipy needed)
    filled = valid.copy()
    for _ in range(30):
        if filled.all():
            break
        missing = ~filled
        acc_z = np.zeros_like(grid_z)
        acc_c = np.zeros_like(grid_c)
        cnt = np.zeros_like(grid_n)
        for dy, dx in ((-1, 0), (1, 0), (0, -1), (0, 1)):
            sy = slice(max(0, dy), NY + 1 + min(0, dy))
            sx = slice(max(0, dx), NX + 1 + min(0, dx))
            ty = slice(max(0, -dy), NY + 1 + min(0, -dy))
            tx = slice(max(0, -dx), NX + 1 + min(0, -dx))
            m = filled[sy, sx]
            acc_z[ty, tx] += np.where(m, grid_z[sy, sx], 0.0)
            for ch in range(3):
                acc_c[ty, tx, ch] += np.where(m, grid_c[sy, sx, ch], 0.0)
            cnt[ty, tx] += m.astype(np.int32)
        upd = missing & (cnt > 0)
        if not upd.any():
            break
        grid_z[upd] = acc_z[upd] / cnt[upd]
        for ch in range(3):
            grid_c[:, :, ch][upd] = acc_c[:, :, ch][upd] / cnt[upd]
        filled |= upd

    # Build Blender mesh with vertex colors and export + render preview!
    bpy.ops.wm.read_factory_settings(use_empty=True)
    mesh = bpy.data.meshes.new("Zone10_VGGT_Preview")
    bm = bmesh.new()
    verts = [[None] * (NX + 1) for _ in range(NY + 1)]
    for j in range(NY + 1):
        y = ymin + (ymax - ymin) * (j / NY)
        for i in range(NX + 1):
            x = xmin + (xmax - xmin) * (i / NX)
            verts[j][i] = bm.verts.new((x, y, float(grid_z[j, i])))
    bm.verts.ensure_lookup_table()
    for j in range(NY):
        for i in range(NX):
            bm.faces.new((verts[j][i], verts[j][i + 1], verts[j + 1][i + 1], verts[j + 1][i]))
    bm.to_mesh(mesh)
    bm.free()

    # Vertex color attribute
    vcol = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="POINT")
    for j in range(NY + 1):
        for i in range(NX + 1):
            idx = j * (NX + 1) + i
            c = grid_c[j, i]
            vcol.data[idx].color = (float(c[0]), float(c[1]), float(c[2]), 1.0)

    obj = bpy.data.objects.new("Zone10_VGGT_Preview", mesh)
    bpy.context.scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj

    # Material using vertex color
    mat = bpy.data.materials.new("VColMat")
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
    attr = nt.nodes.new("ShaderNodeVertexColor")
    attr.layer_name = "Col"
    nt.links.new(attr.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Roughness"].default_value = 0.85
    obj.data.materials.append(mat)

    bpy.ops.export_scene.gltf(filepath=OUT_GLB, export_format="GLB")
    print(f"[blender-inspect] Exported leveled preview GLB -> {OUT_GLB}")

    # Quick workbench/EEVEE render so we can visually inspect the real 3D mesh!
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.render.resolution_x = 1280
    sc.render.resolution_y = 800
    sc.render.filepath = OUT_PNG

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    sc.collection.objects.link(cam_obj)
    sc.camera = cam_obj
    cx, cy, cz = (xmin + xmax) * 0.5, (ymin + ymax) * 0.5, (zmin + zmax) * 0.5
    cam_obj.location = Vector((cx + 22.0, cy - 22.0, cz + 18.0))
    direction = Vector((cx, cy, cz)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()

    bpy.ops.render.render(write_still=True)
    print(f"[blender-inspect] Rendered Blender 3D check -> {OUT_PNG}")


if __name__ == "__main__":
    main()
