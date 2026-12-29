import socket
import json

code = r'''
import bpy, mathutils

bpy.ops.wm.read_homefile(use_empty=True)
bpy.ops.import_scene.gltf(filepath=r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design\zone09_terrain_blender.glb")

# Assign vertex-color material so Blender renders exact terrain & rock colors
for obj in bpy.context.scene.objects:
    if obj.type == 'MESH':
        me = obj.data
        mat = bpy.data.materials.new(name="Preview_" + obj.name)
        mat.use_nodes = True
        nt = mat.node_tree
        bsdf = nt.nodes.get("Principled BSDF")
        bsdf.inputs["Roughness"].default_value = 0.85
        if len(me.color_attributes) > 0:
            vc = nt.nodes.new("ShaderNodeVertexColor")
            vc.layer_name = me.color_attributes[0].name
            nt.links.new(vc.outputs["Color"], bsdf.inputs["Base Color"])
        elif "Portal" in obj.name or "Wing" in obj.name:
            bsdf.inputs["Base Color"].default_value = (0.62, 0.60, 0.52, 1.0)
        elif "Tunnel" in obj.name:
            bsdf.inputs["Base Color"].default_value = (0.04, 0.04, 0.05, 1.0)
        me.materials.clear()
        me.materials.append(mat)

# Add Sun + World lighting
world = bpy.data.worlds.new("PreviewWorld")
bpy.context.scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes.get("Background")
if bg:
    bg.inputs[0].default_value = (0.55, 0.68, 0.82, 1.0)
    bg.inputs[1].default_value = 0.7

sun_data = bpy.data.lights.new("Sun", type='SUN')
sun_data.energy = 3.0
sun_obj = bpy.data.objects.new("Sun", sun_data)
bpy.context.collection.objects.link(sun_obj)
sun_obj.rotation_euler = (0.75, 0.25, -0.55)

# Front-south camera looking at tunnel portal + wing wall + east landslide (Blender coords: X=tx, Y=-tz, Z=ty)
cam_data = bpy.data.cameras.new("Cam")
cam_data.lens = 35
cam_obj = bpy.data.objects.new("Cam", cam_data)
bpy.context.collection.objects.link(cam_obj)
cam_obj.location = (-26.5, -39.0, 7.5)
direction = mathutils.Vector((-29.5, -12.0, -0.5)) - cam_obj.location
cam_obj.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
bpy.context.scene.camera = cam_obj

scene = bpy.context.scene
scene.render.engine = 'BLENDER_WORKBENCH'
scene.display.shading.light = 'STUDIO'
scene.display.shading.color_type = 'VERTEX'
scene.render.resolution_x = 1200
scene.render.resolution_y = 750
scene.render.filepath = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design\mcp_check_front.png"
bpy.ops.render.render(write_still=True)
print("MCP_RENDER_DONE")
'''

s = socket.create_connection(("127.0.0.1", 9876), 15)
s.sendall(json.dumps({"type": "execute_code", "params": {"code": code}}).encode("utf-8"))
chunks = []
s.settimeout(30)
while True:
    try:
        data = s.recv(65536)
        if not data:
            break
        chunks.append(data)
        try:
            json.loads(b"".join(chunks).decode("utf-8"))
            break
        except Exception:
            continue
    except socket.timeout:
        break
s.close()
print(b"".join(chunks).decode("utf-8"))
