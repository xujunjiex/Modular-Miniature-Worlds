import socket, json

code = r'''
import bpy
bpy.ops.wm.open_mainfile(filepath=r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design\roadsideStele_HERO.blend")
for win in bpy.context.window_manager.windows:
    for area in win.screen.areas:
        if area.type == 'VIEW_3D':
            for space in area.spaces:
                if space.type == 'VIEW_3D':
                    space.shading.type = 'MATERIAL'
                    space.shading.use_scene_lights = True
                    space.region_3d.view_perspective = 'CAMERA'
print("OPENED_HERO_IN_LIVE_BLENDER")
'''

s = socket.create_connection(("127.0.0.1", 9876), timeout=20)
s.sendall(json.dumps({"type": "execute_code", "params": {"code": code}}).encode("utf-8"))
s.settimeout(20)
print(s.recv(65536).decode("utf-8", "replace"))
s.close()
