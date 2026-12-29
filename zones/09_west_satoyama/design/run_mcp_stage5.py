import socket, json

SCRIPT_PATH = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\09_west_satoyama\design\blender_build_stage5_assets.py"
with open(SCRIPT_PATH, "r", encoding="utf-8") as f:
    code = f.read()

s = socket.create_connection(("127.0.0.1", 9876), timeout=60)
payload = json.dumps({"type": "execute_code", "params": {"code": code}}).encode("utf-8")
s.sendall(payload)
s.settimeout(60)
buf = bytearray()
while True:
    chunk = s.recv(65536)
    if not chunk:
        break
    buf.extend(chunk)
    try:
        json.loads(buf.decode("utf-8"))
        break
    except Exception:
        continue
s.close()
print(buf.decode("utf-8", "replace"))
