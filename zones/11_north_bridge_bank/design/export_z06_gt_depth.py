"""
zones/11_north_bridge_bank/design/export_z06_gt_depth.py
=========================================================
Exports exact pixel-registered Zone 06 ground-truth depth, world-XYZ (Three.js Y-up),
and orthographic ray origin/direction maps (`z06_gt_view1.npz` & `z06_gt_view2.npz`)
directly from `zone11_calibrated_rig.blend` + `crop_meta.json` using BVHTree raycasts.
"""
import json
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

WORK = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\design")
BLEND = WORK / "zone11_calibrated_rig.blend"
CROP_META = WORK / "crop_meta.json"
OUT_DIR = WORK / "bench"


def t2b(v):
    return Vector((float(v[0]), -float(v[2]), float(v[1])))


def b2t(v):
    return np.array([v.x, v.z, -v.y], dtype=np.float32)


def mat4_mul_point_col(m, xyz):
    x, y, z = xyz
    return (
        m[0] * x + m[4] * y + m[8] * z + m[12],
        m[1] * x + m[5] * y + m[9] * z + m[13],
        m[2] * x + m[6] * y + m[10] * z + m[14],
    )


def build_world_bvh(obj, depsgraph):
    ev = obj.evaluated_get(depsgraph)
    me = ev.to_mesh()
    mw = obj.matrix_world
    verts = [mw @ v.co for v in me.vertices]
    polys = [tuple(p.vertices) for p in me.polygons]
    bvh = BVHTree.FromPolygons(verts, polys)
    ev.to_mesh_clear()
    return bvh


def cast_view_gt(view_key, vm, bvh_bed, bvh_pier, out_path):
    tc = vm["threeOrthoCrop"]
    W, H = int(vm["cropSize"][0]), int(vm["cropSize"][1])
    left, right = float(tc["left"]), float(tc["right"])
    bottom, top = float(tc["bottom"]), float(tc["top"])
    near, far = float(tc["near"]), float(tc["far"])

    # Camera world basis in Three.js Y-up from inverse of matrixWorldInverse
    mwi = np.array(tc["matrixWorldInverse"], dtype=np.float64).reshape(4, 4, order="F")
    mw_three = np.linalg.inv(mwi)
    right_t = mw_three[:3, 0]
    up_t = mw_three[:3, 1]
    back_t = mw_three[:3, 2]
    cam_pos_t = mw_three[:3, 3]
    ray_d_t = -back_t / np.linalg.norm(back_t)

    # Convert direction to Blender Z-up
    ray_d_b = t2b(ray_d_t).normalized()

    # Build grid of ray origins in Three.js Y-up for pixel centers (i+0.5, j+0.5) top-down
    us = (np.arange(W, dtype=np.float64) + 0.5) / W
    vs = (np.arange(H, dtype=np.float64) + 0.5) / H
    xs_cam = left + (right - left) * us  # (W,)
    ys_cam = top + (bottom - top) * vs   # (H,) top->bottom

    ray_o_t = (
        cam_pos_t[None, None, :]
        + xs_cam[None, :, None] * right_t[None, None, :]
        + ys_cam[:, None, None] * up_t[None, None, :]
    ).astype(np.float32)

    mask_bed = np.zeros((H, W), dtype=bool)
    mask_pier = np.zeros((H, W), dtype=bool)
    depth = np.full((H, W), np.nan, dtype=np.float32)
    world_xyz = np.full((H, W, 3), np.nan, dtype=np.float32)

    max_dist = max(far - near, 250.0)
    for j in range(H):
        row_o = ray_o_t[j]
        for i in range(W):
            ro_b = t2b(row_o[i])
            loc_b, _, _, dist_b = bvh_bed.ray_cast(ro_b, ray_d_b, max_dist)
            loc_p, _, _, dist_p = bvh_pier.ray_cast(ro_b, ray_d_b, max_dist)
            hit_bed = loc_b is not None
            hit_pier = loc_p is not None
            if hit_bed and (not hit_pier or dist_b <= dist_p):
                mask_bed[j, i] = True
                depth[j, i] = dist_b
                world_xyz[j, i] = b2t(loc_b)
            elif hit_pier:
                mask_pier[j, i] = True
                depth[j, i] = dist_p
                world_xyz[j, i] = b2t(loc_p)

    mask_any = mask_bed | mask_pier
    # Verify exact reprojection error back through viewProjectionMatrixCrop!
    vp = tc["viewProjectionMatrixCrop"]
    ys_h, xs_h = np.where(mask_any)
    sample_idx = np.linspace(0, len(ys_h) - 1, min(64, len(ys_h)), dtype=int)
    max_err = 0.0
    for k in sample_idx:
        jj, ii = int(ys_h[k]), int(xs_h[k])
        wx, wy, wz = world_xyz[jj, ii]
        rx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12]
        ry = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13]
        px_r = (rx * 0.5 + 0.5) * W
        py_r = (0.5 - ry * 0.5) * H
        max_err = max(max_err, float(np.hypot(px_r - (ii + 0.5), py_r - (jj + 0.5))))

    np.savez_compressed(
        out_path,
        mask_bed=mask_bed,
        mask_pier=mask_pier,
        mask_any=mask_any,
        depth=depth,
        world_xyz=world_xyz,
        ray_o=ray_o_t,
        ray_d=ray_d_t.astype(np.float32),
    )
    print(
        f"[gt-depth] {view_key} ({W}x{H}): bed={int(mask_bed.sum()):,}, pier={int(mask_pier.sum()):,}, "
        f"depth=[{np.nanmin(depth):.2f}, {np.nanmax(depth):.2f}]m, "
        f"worldY=[{np.nanmin(world_xyz[:,:,1]):.2f}, {np.nanmax(world_xyz[:,:,1]):.2f}]m, "
        f"reprojErr={max_err:.5f}px -> {out_path.name}"
    )


def main():
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=str(BLEND))
    deps = bpy.context.evaluated_depsgraph_get()
    bvh_bed = build_world_bvh(bpy.data.objects["Zone06_Anchor_Riverbed"], deps)
    bvh_pier = build_world_bvh(bpy.data.objects["Zone06_Anchor_BridgePiers"], deps)

    cm = json.loads(CROP_META.read_text(encoding="utf-8"))
    cast_view_gt("surroundings_view1_hero34", cm["views"]["surroundings_view1_hero34"], bvh_bed, bvh_pier, OUT_DIR / "z06_gt_view1.npz")
    cast_view_gt("surroundings_view2_topdown", cm["views"]["surroundings_view2_topdown"], bvh_bed, bvh_pier, OUT_DIR / "z06_gt_view2.npz")


if __name__ == "__main__":
    main()
