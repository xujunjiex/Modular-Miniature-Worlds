"""
tools/export_blender_prop.py — Generic Multi-Part Blender -> Quantized JSON Prop Exporter
=========================================================================================
Converts a Blender asset (`.blend` or active scene/collection) into a compact,
Three.js-ready quantized JSON payload (`hk_prop_j2_v1`) with ZERO `core/` changes.

Coordinate conversion:
    Blender Z-up -> Three.js Y-up: b2t(bx, by, bz) = (bx, bz, -by)
    (Determinant = +1, so right-handed triangle winding is preserved.)

Naming conventions:
    EMISSIVE_<name> (object or material) -> role = "emissive" (hooked to uNightMix)
    COL_<name>                           -> invisible static collider box
    COL_WALK_<name>                      -> invisible walkable collider box
    LIGHT_<profileId>_<name> (Empty)     -> HKLightingFX anchor (e.g. LIGHT_fixture_warm_eave)
    WATER_<name> (Empty)                 -> water level / mooring anchor
    CLICK_<name> (Empty)                 -> click interaction anchor

Usage:
    blender --background asset.blend --python tools/export_blender_prop.py -- \\
        --out path/to/prop_payload.json [--collection MyProp] [--name showaHouse]

Self-test:
    blender --background --factory-startup --python tools/export_blender_prop.py -- --self-test
"""
import base64
import json
import math
import os
import struct
import sys
from pathlib import Path

import bmesh
import bpy
from mathutils import Vector

KNOWN_LIGHT_PROFILES = {
    "fixture_warm",
    "fixture_spot",
    "fixture_point",
    "ambient_warm",
    "bio_firefly",
    "bio_mushroom",
    "cave_ambient_bio",
    "spark_arc",
}


def b2t(v):
    return (float(v[0]), float(v[2]), float(-v[1]))


def linear_to_srgb_byte(val):
    c = max(0.0, min(1.0, float(val)))
    if c <= 0.0031308:
        s = c * 12.92
    else:
        s = 1.055 * (c ** (1.0 / 2.4)) - 0.055
    return int(round(max(0.0, min(1.0, s)) * 255.0))


def linear_to_hex(rgb):
    return "#{:02x}{:02x}{:02x}".format(
        linear_to_srgb_byte(rgb[0]),
        linear_to_srgb_byte(rgb[1]),
        linear_to_srgb_byte(rgb[2]),
    )


def parse_args():
    argv = sys.argv
    if "--" in argv:
        argv = argv[argv.index("--") + 1:]
    else:
        argv = []
    args = {
        "out": None,
        "collection": None,
        "name": None,
        "self_test": False,
    }
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--self-test":
            args["self_test"] = True
        elif a == "--out" and i + 1 < len(argv):
            args["out"] = argv[i + 1]
            i += 1
        elif a == "--collection" and i + 1 < len(argv):
            args["collection"] = argv[i + 1]
            i += 1
        elif a == "--name" and i + 1 < len(argv):
            args["name"] = argv[i + 1]
            i += 1
        i += 1
    return args


def get_target_objects(collection_name=None):
    if collection_name:
        col = bpy.data.collections.get(collection_name)
        if col is None:
            raise ValueError(f"Collection not found: {collection_name}")
        return list(col.all_objects)
    return list(bpy.context.scene.objects)


def extract_mat_info(mat):
    color = (0.78, 0.74, 0.68)
    roughness = 0.85
    metalness = 0.05
    if mat is None:
        return {"name": "default", "color": linear_to_hex(color), "roughness": roughness, "metalness": metalness}
    if getattr(mat, "node_tree", None):
        bsdf = None
        for n in mat.node_tree.nodes:
            if n.type == "BSDF_PRINCIPLED":
                bsdf = n
                break
        if bsdf:
            bc = bsdf.inputs.get("Base Color")
            if bc and hasattr(bc, "default_value"):
                color = tuple(bc.default_value[:3])
            rg = bsdf.inputs.get("Roughness")
            if rg and hasattr(rg, "default_value"):
                roughness = float(rg.default_value)
            mt = bsdf.inputs.get("Metallic")
            if mt and hasattr(mt, "default_value"):
                metalness = float(mt.default_value)
    elif hasattr(mat, "diffuse_color"):
        color = tuple(mat.diffuse_color[:3])
    return {
        "name": mat.name,
        "color": linear_to_hex(color),
        "roughness": round(roughness, 4),
        "metalness": round(metalness, 4),
    }


def quantize_positions(verts):
    if not verts:
        return "", [0.0, 0.0, 0.0], [0.0, 0.0, 0.0]
    xs = [v[0] for v in verts]
    ys = [v[1] for v in verts]
    zs = [v[2] for v in verts]
    mn = [min(xs), min(ys), min(zs)]
    mx = [max(xs), max(ys), max(zs)]
    span = [max(1e-6, mx[k] - mn[k]) for k in range(3)]
    buf = bytearray(len(verts) * 6)
    pos = 0
    for v in verts:
        for k in range(3):
            q = int(round(max(0.0, min(1.0, (v[k] - mn[k]) / span[k])) * 65535.0))
            struct.pack_into("<H", buf, pos, q)
            pos += 2
    return (
        base64.b64encode(bytes(buf)).decode("ascii"),
        [round(x, 5) for x in mn],
        [round(x, 5) for x in mx],
    )


def encode_indices(indices):
    use32 = (len(indices) > 0 and max(indices) > 65535)
    fmt = "<I" if use32 else "<H"
    step = 4 if use32 else 2
    buf = bytearray(len(indices) * step)
    for i, idx in enumerate(indices):
        struct.pack_into(fmt, buf, i * step, idx)
    return base64.b64encode(bytes(buf)).decode("ascii"), use32


def parse_light_profile(name_body):
    for prof in sorted(KNOWN_LIGHT_PROFILES, key=len, reverse=True):
        if name_body == prof or name_body.startswith(prof + "_"):
            return prof
    return "fixture_warm"


def export_objects(objs, prop_name="prop"):
    depsgraph = bpy.context.evaluated_depsgraph_get()
    # Group visible triangle streams by (role, mat_name, mat_info_key)
    groups = {}
    colliders = []
    anchors = []

    global_min = [1e9, 1e9, 1e9]
    global_max = [-1e9, -1e9, -1e9]

    def update_bounds(pt):
        for k in range(3):
            if pt[k] < global_min[k]:
                global_min[k] = pt[k]
            if pt[k] > global_max[k]:
                global_max[k] = pt[k]

    for obj in objs:
        name = obj.name
        if obj.type == "EMPTY":
            up = name.upper()
            pos_t = b2t(obj.matrix_world.translation)
            rot_y = float(obj.matrix_world.to_euler().z)
            if up.startswith("LIGHT_"):
                body = name[6:]
                prof = parse_light_profile(body)
                anchors.append({
                    "kind": "LIGHT",
                    "profile": prof,
                    "name": name,
                    "pos": [round(x, 4) for x in pos_t],
                    "rotY": round(rot_y, 4),
                })
            elif up.startswith("WATER_"):
                anchors.append({
                    "kind": "WATER",
                    "name": name,
                    "pos": [round(x, 4) for x in pos_t],
                    "rotY": round(rot_y, 4),
                })
            elif up.startswith("CLICK_"):
                anchors.append({
                    "kind": "CLICK",
                    "name": name,
                    "pos": [round(x, 4) for x in pos_t],
                    "rotY": round(rot_y, 4),
                })
            continue

        if obj.type != "MESH":
            continue

        # Collider box
        if name.upper().startswith("COL_"):
            walkable = name.upper().startswith("COL_WALK_")
            pts = [b2t(obj.matrix_world @ Vector(corner)) for corner in obj.bound_box]
            xs = [p[0] for p in pts]
            ys = [p[1] for p in pts]
            zs = [p[2] for p in pts]
            colliders.append({
                "name": name,
                "walkable": walkable,
                "box": [
                    round(min(xs), 4), round(max(xs), 4),
                    round(min(ys), 4), round(max(ys), 4),
                    round(min(zs), 4), round(max(zs), 4),
                ],
            })
            continue

        eval_obj = obj.evaluated_get(depsgraph)
        mesh = eval_obj.to_mesh()
        try:
            bm = bmesh.new()
            bm.from_mesh(mesh)
            bm.transform(obj.matrix_world)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            bm.faces.ensure_lookup_table()
            bm.verts.ensure_lookup_table()

            color_layer = None
            if len(mesh.color_attributes) > 0:
                layer_name = mesh.color_attributes[0].name
                color_layer = bm.loops.layers.float_color.get(layer_name) or bm.loops.layers.color.get(layer_name)

            mats = list(mesh.materials) if mesh.materials else [None]
            obj_is_em = name.upper().startswith("EMISSIVE_")

            for face in bm.faces:
                mat_idx = face.material_index if face.material_index < len(mats) else 0
                mat = mats[mat_idx]
                mat_info = extract_mat_info(mat)
                mat_is_em = mat_info["name"].upper().startswith("EMISSIVE_")
                role = "emissive" if (obj_is_em or mat_is_em) else "solid"
                g_key = (role, mat_info["name"])
                bucket = groups.get(g_key)
                if bucket is None:
                    bucket = {
                        "role": role,
                        "mat": mat_info,
                        "verts": [],
                        "colors": [],
                        "has_color": color_layer is not None,
                        "indices": [],
                        "vmap": {},
                    }
                    groups[g_key] = bucket

                tri_idx = []
                for loop in face.loops:
                    pt = b2t(loop.vert.co)
                    update_bounds(pt)
                    col_rgb = None
                    if color_layer is not None:
                        c = loop[color_layer]
                        col_rgb = (
                            linear_to_srgb_byte(c[0]),
                            linear_to_srgb_byte(c[1]),
                            linear_to_srgb_byte(c[2]),
                        )
                    vkey = (
                        round(pt[0], 5), round(pt[1], 5), round(pt[2], 5),
                        col_rgb,
                    )
                    idx = bucket["vmap"].get(vkey)
                    if idx is None:
                        idx = len(bucket["verts"])
                        bucket["vmap"][vkey] = idx
                        bucket["verts"].append(pt)
                        if bucket["has_color"]:
                            bucket["colors"].append(col_rgb if col_rgb is not None else (255, 255, 255))
                    tri_idx.append(idx)
                bucket["indices"].extend(tri_idx)
            bm.free()
        finally:
            eval_obj.to_mesh_clear()

    parts = []
    total_tris = 0
    total_verts = 0
    for (role, mat_name), bucket in sorted(groups.items()):
        if not bucket["indices"]:
            continue
        pos_b64, pos_min, pos_max = quantize_positions(bucket["verts"])
        idx_b64, idx32 = encode_indices(bucket["indices"])
        part = {
            "name": f"{role}_{mat_name}",
            "role": role,
            "color": bucket["mat"]["color"],
            "roughness": bucket["mat"]["roughness"],
            "metalness": bucket["mat"]["metalness"],
            "posB64": pos_b64,
            "posMin": pos_min,
            "posMax": pos_max,
            "idxB64": idx_b64,
            "idx32": idx32,
            "vCount": len(bucket["verts"]),
            "triCount": len(bucket["indices"]) // 3,
        }
        if bucket["has_color"] and len(bucket["colors"]) == len(bucket["verts"]):
            cb = bytearray(len(bucket["colors"]) * 3)
            for i, rgb in enumerate(bucket["colors"]):
                cb[i * 3] = rgb[0]
                cb[i * 3 + 1] = rgb[1]
                cb[i * 3 + 2] = rgb[2]
            part["colB64"] = base64.b64encode(bytes(cb)).decode("ascii")
        parts.append(part)
        total_tris += part["triCount"]
        total_verts += part["vCount"]

    if global_min[0] > global_max[0]:
        global_min = [0.0, 0.0, 0.0]
        global_max = [0.0, 0.0, 0.0]

    return {
        "format": "hk_prop_j2_v1",
        "name": prop_name,
        "bounds": {
            "min": [round(x, 4) for x in global_min],
            "max": [round(x, 4) for x in global_max],
        },
        "parts": parts,
        "colliders": colliders,
        "anchors": anchors,
        "stats": {
            "drawCalls": len(parts),
            "triangles": total_tris,
            "vertices": total_verts,
        },
    }


def make_mat(name, rgba, rough=0.85, metal=0.05):
    mat = bpy.data.materials.new(name=name)
    if not getattr(mat, "node_tree", None):
        mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = rgba
        bsdf.inputs["Roughness"].default_value = rough
        bsdf.inputs["Metallic"].default_value = metal
    return mat


def run_self_test():
    # Build synthetic miniature house inside clean factory startup scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    # Wall box (solid)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.5))
    wall = bpy.context.active_object
    wall.name = "Wall_Body"
    wall.scale = (4.0, 3.0, 3.0)
    wall.data.materials.append(make_mat("Mat_WoodWall", (0.28, 0.19, 0.12, 1.0)))

    # Roof box (solid)
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 3.4))
    roof = bpy.context.active_object
    roof.name = "Roof_Tile"
    roof.scale = (4.6, 3.6, 0.8)
    roof.data.materials.append(make_mat("Mat_RoofTile", (0.14, 0.15, 0.17, 1.0)))

    # Emissive window quad
    bpy.ops.mesh.primitive_plane_add(size=1.0, location=(0.0, -1.52, 1.6), rotation=(math.pi / 2, 0.0, 0.0))
    win = bpy.context.active_object
    win.name = "EMISSIVE_window_front"
    win.scale = (1.2, 0.9, 1.0)
    win.data.materials.append(make_mat("EMISSIVE_WarmGlass", (1.0, 0.72, 0.34, 1.0), rough=0.25))

    # Collider box
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, 0.0, 1.5))
    col = bpy.context.active_object
    col.name = "COL_house_body"
    col.scale = (4.0, 3.0, 3.0)

    # Walkable step collider
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=(0.0, -1.9, 0.15))
    col_w = bpy.context.active_object
    col_w.name = "COL_WALK_porch_step"
    col_w.scale = (2.0, 0.8, 0.3)

    # Light anchor Empty
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=(0.0, -1.7, 2.3))
    lt = bpy.context.active_object
    lt.name = "LIGHT_fixture_warm_eave"

    bpy.context.view_layer.update()
    payload = export_objects(list(bpy.context.scene.objects), prop_name="selfTestHouse")

    tmp_dir = Path(__file__).resolve().parent.parent / "tmp"
    tmp_dir.mkdir(parents=True, exist_ok=True)
    tmp_out = tmp_dir / "_export_prop_selftest.json"
    tmp_out.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    loaded = json.loads(tmp_out.read_text(encoding="utf-8"))
    os.remove(tmp_out)

    roles = {p["role"] for p in loaded["parts"]}
    assert loaded["format"] == "hk_prop_j2_v1", f"Bad format: {loaded['format']}"
    assert "solid" in roles and "emissive" in roles, f"Missing roles: {roles}"
    assert len(loaded["colliders"]) == 2, f"Expected 2 colliders, got {len(loaded['colliders'])}"
    assert any(c["walkable"] for c in loaded["colliders"]), "Missing walkable collider"
    assert len(loaded["anchors"]) == 1 and loaded["anchors"][0]["profile"] == "fixture_warm", f"Bad anchors: {loaded['anchors']}"
    assert loaded["stats"]["triangles"] > 0 and loaded["stats"]["drawCalls"] == 3, f"Bad stats: {loaded['stats']}"
    # Check Three.js Y-up floor minY == 0.0 (Blender z=0 -> Three.js y=0)
    assert abs(loaded["bounds"]["min"][1] - 0.0) < 1e-3, f"Expected minY=0, got {loaded['bounds']['min'][1]}"
    print(f"[PASS] export_blender_prop self-test: parts={len(loaded['parts'])}, tris={loaded['stats']['triangles']}, colliders={len(loaded['colliders'])}, anchors={len(loaded['anchors'])}, bounds={loaded['bounds']}")


def main():
    args = parse_args()
    if args["self_test"]:
        run_self_test()
        return
    if not args["out"]:
        raise SystemExit("ERROR: --out <path.json> is required (or pass --self-test)")
    objs = get_target_objects(args["collection"])
    prop_name = args["name"] or args["collection"] or Path(args["out"]).stem
    payload = export_objects(objs, prop_name=prop_name)
    out_path = Path(args["out"])
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(payload, separators=(",", ":")), encoding="utf-8")
    print(f"[OK] Exported {prop_name} -> {out_path} ({out_path.stat().st_size} bytes, dc={payload['stats']['drawCalls']}, tris={payload['stats']['triangles']}, cols={len(payload['colliders'])}, anchors={len(payload['anchors'])})")


if __name__ == "__main__":
    main()
