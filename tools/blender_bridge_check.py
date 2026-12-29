import bpy, sys

print("BLENDER_VERSION:", bpy.app.version_string)
has_gltf_in = hasattr(bpy.ops.import_scene, "gltf")
has_gltf_out = hasattr(bpy.ops.export_scene, "gltf")
print(f"GLTF_IMPORT_READY: {has_gltf_in}")
print(f"GLTF_EXPORT_READY: {has_gltf_out}")

if not (has_gltf_in and has_gltf_out):
    sys.exit(2)
print("BLENDER_BRIDGE_OK")
