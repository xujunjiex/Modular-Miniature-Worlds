#!/usr/bin/env python3
"""
tools/test_clean_overview_e2e.py — Clean Static Overview Kernel Real-Chrome E2E Gate
=====================================================================================
Zero third-party dependencies (stdlib only). Serves dist/ over a temporary localhost
HTTP server and drives real Headless Chrome via CDP:

  1) dist/prop_studio_all.html
       - frames >= 5, uncaughtErrors === 0, FPController === undefined
       - [B] collider overlay toggle (real KeyB event) turns ON architectural + HKProps wireframes
       - clicking phoneBooth door / valveAssembly wheel triggers smooth multi-frame tween
         (0 < mid < 1 -> end === 1) through HKOverviewInteract.clickAt
  2) dist/preview_04_south_park_subway.html
       - frames >= 5, uncaughtErrors === 0, FPController === undefined
       - live scene-graph census:
           0 parkStool, 0 primitive ButterflyFlower, 0 pierThrowables/addPierCanEntry,
           0 flat leafInst confetti, 4 ticketGate, 3 ticketMachine, 1 subwayCab desk,
           1 paperWad, parkBasketV32 outside sandbox (> 1.65m), parkSlide naturally tilted
           & grounded (boxMinY <= 0.08, all footings seated in y=0.075 grass, zero floating feet),
           all with non-empty userData.colliders
       - park low-wall static boxes maxY <= 0.70 (NOT legacy 0.95) & ZERO coarse
         turnstile / ticket-machine boxes; exact stairwell/vent/booth/rail/columns/back-wall shells
       - clicking phoneBooth, valveAssembly, breakerBox, parkSwing, trashBin and ticketGate #2
         triggers smooth tween / electronic animation
       - [B] collider overlay turns ON with non-zero architectural + HKProps collider meshes
       - captures 4 clean PNG screenshots into dist/_e2e_shots/ via Page.captureScreenshot:
           01_zone04_overview.png
           02_zone04_park_closeup.png
           03_zone04_subway_gates.png
           04_zone04_colliders_B.png
  3) dist/preview_99_template_demo.html
       - frames >= 5, uncaughtErrors === 0, 4+ HKProps rendered + colliders registered cleanly

Exits 0 only when every check passes; otherwise prints diagnostics and exits 1.
"""
import base64
import functools
import http.server
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
SHOTS_DIR = DIST / "_e2e_shots"
PROP_STUDIO = "prop_studio_all.html"
PREVIEW_ZONE04 = "preview_04_south_park_subway.html"
PREVIEW_TEMPLATE = "preview_99_template_demo.html"

CHROME_CLI_NAMES = ("google-chrome", "chromium", "chrome", "msedge")
CHROME_WINDOWS_PATHS = (
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
)


def find_chrome_binary():
    for name in CHROME_CLI_NAMES:
        found = shutil.which(name)
        if found and os.path.isfile(found):
            return found
    for candidate in CHROME_WINDOWS_PATHS:
        if os.path.isfile(candidate):
            return candidate
    return None


class QuietHandler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass


class MiniCDP:
    """Minimal stdlib-only CDP WebSocket client."""

    def __init__(self, ws_url: str, timeout: float = 180.0):
        rest = ws_url.replace("ws://", "")
        hostport, path = rest.split("/", 1)
        host, port = hostport.split(":")
        self.sock = socket.create_connection((host, int(port)), timeout=timeout)
        key = base64.b64encode(os.urandom(16)).decode()
        self.sock.sendall((
            f"GET /{path} HTTP/1.1\r\nHost: {hostport}\r\nUpgrade: websocket\r\n"
            f"Connection: Upgrade\r\nSec-WebSocket-Key: {key}\r\nSec-WebSocket-Version: 13\r\n\r\n"
        ).encode())
        buf = b""
        while b"\r\n\r\n" not in buf:
            chunk = self.sock.recv(4096)
            if not chunk:
                raise RuntimeError("WebSocket handshake closed")
            buf += chunk
        self._extra = buf.split(b"\r\n\r\n", 1)[1]
        self._id = 0
        self.events = []

    def _recv_exact(self, n: int) -> bytes:
        while len(self._extra) < n:
            c = self.sock.recv(65536)
            if not c:
                raise EOFError("WebSocket closed")
            self._extra += c
        out, self._extra = self._extra[:n], self._extra[n:]
        return out

    def recv_frame(self) -> str:
        while True:
            h = self._recv_exact(2)
            op = h[0] & 0x0F
            ln = h[1] & 0x7F
            if ln == 126:
                ln = struct.unpack("!H", self._recv_exact(2))[0]
            elif ln == 127:
                ln = struct.unpack("!Q", self._recv_exact(8))[0]
            payload = self._recv_exact(ln)
            if op == 1:
                return payload.decode("utf-8", "replace")
            if op == 9:  # ping -> pong
                self._send_raw(payload, opcode=0x8A)

    def _send_raw(self, data: bytes, opcode: int = 0x81):
        mask = os.urandom(4)
        n = len(data)
        if n < 126:
            hdr = bytes([opcode, 0x80 | n])
        elif n < 65536:
            hdr = bytes([opcode, 0x80 | 126]) + struct.pack("!H", n)
        else:
            hdr = bytes([opcode, 0x80 | 127]) + struct.pack("!Q", n)
        masked = bytes(b ^ mask[i & 3] for i, b in enumerate(data))
        self.sock.sendall(hdr + mask + masked)

    def call(self, method: str, params=None):
        self._id += 1
        cid = self._id
        self._send_raw(json.dumps({"id": cid, "method": method, "params": params or {}}).encode())
        while True:
            msg = json.loads(self.recv_frame())
            if msg.get("id") == cid:
                if "error" in msg:
                    raise RuntimeError(f"CDP error on {method}: {msg['error']}")
                return msg.get("result", {})
            self.events.append(msg)

    def close(self):
        try:
            self.sock.close()
        except Exception:
            pass


ERROR_COLLECTOR_SRC = r"""
window.__e2eErrors = [];
window.addEventListener('error', function (e) {
  try {
    var msg = (e && (e.message || (e.error && (e.error.stack || e.error.message)))) || 'window.error';
    window.__e2eErrors.push(String(msg));
  } catch (_) {}
});
window.addEventListener('unhandledrejection', function (e) {
  try {
    var r = e && e.reason;
    window.__e2eErrors.push('unhandledrejection: ' + String((r && (r.stack || r.message)) || r));
  } catch (_) {}
});
"""


def evaluate(cdp, expression: str, await_promise: bool = False):
    res = cdp.call("Runtime.evaluate", {
        "expression": expression,
        "returnByValue": True,
        "awaitPromise": await_promise,
    })
    if "exceptionDetails" in res:
        det = res["exceptionDetails"]
        exc = det.get("exception") or {}
        raise RuntimeError(f"page evaluation threw: {exc.get('description') or det.get('text') or det}")
    return res.get("result", {}).get("value")


def page_exceptions_since(cdp, start_idx: int):
    errs = []
    for ev in cdp.events[start_idx:]:
        if ev.get("method") == "Runtime.exceptionThrown":
            det = ev.get("params", {}).get("exceptionDetails", {})
            exc = det.get("exception") or {}
            errs.append(str(exc.get("description") or det.get("text") or "Runtime.exceptionThrown"))
    return errs


def navigate_and_wait(cdp, url: str, filename: str, min_frames: int = 5, timeout: float = 300.0):
    ev_start = len(cdp.events)
    cdp.call("Page.navigate", {"url": url})
    deadline = time.perf_counter() + timeout
    state = None
    while time.perf_counter() < deadline:
        try:
            state = evaluate(cdp, r"""(() => ({
              href: String(location.href),
              readyState: document.readyState,
              frames: Number(window.__HIKARI_FRAME_ID || 0),
              hasTHREE: typeof THREE !== 'undefined',
              hasHKProps: !!(window.HKProps && typeof window.HKProps.buildById === 'function'),
              hasOverview: !!(window.HKOverviewInteract && window.HKColliderRegistry && window.HKOverviewCamera),
              hasLifecycle: !!(window.HKRuntime && window.HKRuntime.lifecycle),
              pageErrors: Array.isArray(window.__e2eErrors) ? window.__e2eErrors.slice() : [],
            }))()""")
        except Exception:
            state = None
        if state and filename in state.get("href", "") and state.get("readyState") == "complete":
            frames = int(state.get("frames") or 0)
            if state.get("hasTHREE") and state.get("hasHKProps") and state.get("hasOverview") and state.get("hasLifecycle") and frames >= min_frames:
                break
        time.sleep(0.15)
    else:
        raise RuntimeError(
            f"{filename}: timed out waiting for {min_frames} frames (last state={json.dumps(state, ensure_ascii=False)})"
        )
    page_errors = list(state.get("pageErrors") or [])
    cdp_errors = page_exceptions_since(cdp, ev_start)
    return {
        "state": state,
        "frames": int(state.get("frames") or 0),
        "errors": page_errors + cdp_errors,
    }


def page_error_snapshot(cdp):
    errs = evaluate(cdp, "Array.isArray(window.__e2eErrors) ? window.__e2eErrors.slice() : []") or []
    return [str(x) for x in errs]


def dispatch_key(cdp, key: str, code: str, vk: int):
    for typ in ("keyDown", "keyUp"):
        cdp.call("Input.dispatchKeyEvent", {
            "type": typ,
            "key": key,
            "code": code,
            "windowsVirtualKeyCode": vk,
            "nativeVirtualKeyCode": vk,
        })


def wait_frames(cdp, delta: int = 2, timeout: float = 20.0):
    base = int(evaluate(cdp, "Number(window.__HIKARI_FRAME_ID || 0)") or 0)
    deadline = time.perf_counter() + timeout
    cur = base
    while time.perf_counter() < deadline:
        cur = int(evaluate(cdp, "Number(window.__HIKARI_FRAME_ID || 0)") or 0)
        if cur >= base + delta:
            return cur - base
        time.sleep(0.12)
    return cur - base


def capture_shot(cdp, filename: str):
    SHOTS_DIR.mkdir(parents=True, exist_ok=True)
    res = cdp.call("Page.captureScreenshot", {"format": "png", "fromSurface": True})
    data = base64.b64decode(res.get("data", ""))
    if len(data) < 100 or not data.startswith(b"\x89PNG\r\n\x1a\n"):
        raise RuntimeError(f"captureScreenshot returned invalid PNG for {filename} ({len(data)} bytes)")
    out = SHOTS_DIR / filename
    out.write_bytes(data)
    return str(out.relative_to(ROOT).as_posix()), len(data)


# ============================================================================
# Shared in-page browser helpers (injected into every evaluated async snippet)
# ============================================================================
PAGE_HELPERS_JS = r"""
const __e2eResolveScene = () => {
  try { if (typeof scene !== 'undefined' && scene && scene.isObject3D) return scene; } catch (_) {}
  if (window.scene && window.scene.isObject3D) return window.scene;
  if (window.__hkStudio && window.__hkStudio.scene) return window.__hkStudio.scene;
  const roots = window.__HIKARI_PROP_COLLIDER_ROOTS || [];
  for (const r of roots) {
    let cur = r;
    while (cur && cur.parent) cur = cur.parent;
    if (cur && cur.isObject3D) return cur;
  }
  return null;
};
const __e2eGetCam = () => window.HKOverviewCamera && window.HKOverviewCamera.camera;
const __e2eGetCtrls = () => window.HKOverviewCamera && window.HKOverviewCamera.controls;
const __e2eGetCanvas = () => {
  if (window.__hkStudio && window.__hkStudio.renderer && window.__hkStudio.renderer.domElement) return window.__hkStudio.renderer.domElement;
  return document.querySelector('canvas');
};
const __e2ePropRoots = (sc) => {
  const out = [];
  if (!sc) return out;
  sc.traverse((o) => {
    if (o && o.userData && o.userData.__hkLifecycleId && o.userData.propSource) out.push(o);
  });
  return out;
};
const __e2eCollectPoints = (T, obj, limit) => {
  const pts = [];
  if (!obj) return pts;
  obj.updateMatrixWorld(true);
  const meshes = [];
  obj.traverse((o) => {
    if (!o || !o.isMesh || !o.geometry || !o.visible) return;
    const b = new T.Box3().setFromObject(o);
    if (b.isEmpty()) return;
    const sz = b.getSize(new T.Vector3());
    meshes.push({ o, b, vol: Math.max(0, sz.x) * Math.max(0, sz.y) * Math.max(0, sz.z) });
  });
  meshes.sort((a, b) => b.vol - a.vol);
  const top = meshes.slice(0, limit || 48);
  for (const m of top) {
    const c = m.b.getCenter(new T.Vector3());
    const sz = m.b.getSize(new T.Vector3());
    pts.push([c.x, c.y, c.z]);
    const dx = sz.x * 0.22, dy = sz.y * 0.22, dz = sz.z * 0.22;
    pts.push([c.x + dx, c.y, c.z], [c.x - dx, c.y, c.z]);
    pts.push([c.x, c.y + dy, c.z], [c.x, c.y - dy, c.z]);
    pts.push([c.x, c.y, c.z + dz], [c.x, c.y, c.z - dz]);
  }
  return pts;
};
const __e2eFindClick = (T, OI, cam, ctrls, canvas, focusNode, fallbackRoot, predicate) => {
  const rect = canvas.getBoundingClientRect();
  const box = new T.Box3().setFromObject(focusNode && focusNode.isObject3D ? focusNode : fallbackRoot);
  const center = box.isEmpty()
    ? new T.Vector3().setFromObject(fallbackRoot).getCenter(new T.Vector3())
    : box.getCenter(new T.Vector3());
  const radius = Math.max(0.22, box.isEmpty() ? 1.0 : box.getSize(new T.Vector3()).length() * 0.5);
  const pts = __e2eCollectPoints(T, focusNode && focusNode.isObject3D ? focusNode : fallbackRoot, 48);
  if (!pts.length && focusNode !== fallbackRoot) {
    for (const p of __e2eCollectPoints(T, fallbackRoot, 48)) pts.push(p);
  }
  const saved = { pos: cam.position.clone(), target: ctrls.target.clone(), zoom: cam.zoom };
  const dirs = [];
  for (let ai = 0; ai < 8; ai++) {
    const a = ai * Math.PI / 4;
    dirs.push([Math.cos(a), 0.22, Math.sin(a)]);
    dirs.push([Math.cos(a), 0.62, Math.sin(a)]);
  }
  dirs.push([0, 1, 0.001]);
  dirs.push([0, -0.6, 1]);
  let found = null;
  const v = new T.Vector3();
  for (const d of dirs) {
    const len = Math.hypot(d[0], d[1], d[2]) || 1;
    const dist = radius * 5.5 + 1.2;
    cam.position.set(center.x + d[0] / len * dist, center.y + d[1] / len * dist, center.z + d[2] / len * dist);
    ctrls.target.copy(center);
    cam.zoom = Math.min(Math.max(cam.zoom, 2.4), 6.0);
    cam.updateProjectionMatrix();
    cam.lookAt(center);
    cam.updateMatrixWorld(true);
    ctrls.update();
    cam.updateMatrixWorld(true);
    for (const p of pts) {
      v.set(p[0], p[1], p[2]).project(cam);
      if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) continue;
      if (Math.abs(v.x) > 0.97 || Math.abs(v.y) > 0.97) continue;
      const sx = rect.left + (v.x * 0.5 + 0.5) * rect.width;
      const sy = rect.top + (-v.y * 0.5 + 0.5) * rect.height;
      let hit = null;
      try { hit = OI._raycastAtClientXY(sx, sy); } catch (_) { hit = null; }
      if (!hit) continue;
      let cls = null;
      try { cls = OI.classifyHit(hit.object); } catch (_) { cls = null; }
      if (!cls) continue;
      if (!predicate || predicate(cls, hit.object)) {
        found = { x: sx, y: sy, cls, hitName: String((hit.object && hit.object.name) || ''), hitDist: hit.distance };
        break;
      }
    }
    if (found) break;
  }
  return { found, saved, center, radius };
};
const __e2eRestoreCam = (cam, ctrls, saved) => {
  if (!saved) return;
  cam.position.copy(saved.pos);
  ctrls.target.copy(saved.target);
  cam.zoom = saved.zoom;
  cam.updateProjectionMatrix();
  cam.lookAt(saved.target);
  cam.updateMatrixWorld(true);
  ctrls.update();
  cam.updateMatrixWorld(true);
};
"""


# ============================================================================
# Studio page probe
# ============================================================================
STUDIO_BASIC_JS = r"""
(() => {
  const reg = window.HKColliderRegistry;
  const gov = window.HKLightBudgetGovernor;
  return {
    frames: Number(window.__HIKARI_FRAME_ID || 0),
    FPControllerUndefined: (typeof FPController === 'undefined') && (typeof window.FPController === 'undefined'),
    hasOverviewInteract: !!(window.HKOverviewInteract && typeof window.HKOverviewInteract.clickAt === 'function'),
    hasColliderRegistry: !!(reg && typeof reg.toggle === 'function'),
    hasLightGovernor: !!(gov && typeof gov.getStats === 'function'),
    canvas: !!document.querySelector('canvas'),
  };
})()
"""

COLLIDER_OVERLAY_STATE_JS = r"""
(() => {
  const reg = window.HKColliderRegistry;
  const stats = reg && typeof reg.getStats === 'function' ? reg.getStats() : null;
  const sc = (window.__hkStudio && window.__hkStudio.scene)
    ? window.__hkStudio.scene
    : ((typeof scene !== 'undefined' && scene) ? scene : null);
  let overlay = null;
  if (sc) sc.traverse((o) => { if (!overlay && o && o.name === '__HK_COLLIDER_REGISTRY_VIS__') overlay = o; });
  const grpStatic = overlay && overlay.getObjectByName('VisArchStaticBoxes');
  const grpProps = overlay && overlay.getObjectByName('VisHKPropsMultiPrimitive');
  const countDrawable = (g) => {
    let n = 0;
    if (!g) return 0;
    g.traverse((o) => { if (o && (o.isMesh || o.isLine || o.isLineSegments)) n++; });
    return n;
  };
  return {
    visible: !!(reg && reg.isVisible && reg.isVisible()),
    stats: stats || null,
    overlayFound: !!overlay,
    overlayVisible: !!(overlay && overlay.visible),
    archMeshCount: countDrawable(grpStatic),
    propMeshCount: countDrawable(grpProps),
  };
})()
"""

STUDIO_CLICK_TWEEN_TEMPLATE = r"""
(async (args) => {
  """ + PAGE_HELPERS_JS + r"""
  const T = THREE;
  const OI = window.HKOverviewInteract;
  const sc = __e2eResolveScene();
  const cam = __e2eGetCam();
  const ctrls = __e2eGetCtrls();
  const canvas = __e2eGetCanvas();
  const out = { ok: false, label: args.label, err: null, click: null, tween: null };
  if (!OI || !sc || !cam || !ctrls || !canvas) {
    out.err = 'missing overview runtime/scene/camera';
    return out;
  }
  const holder = new T.Group();
  holder.name = '__e2e_click_holder';
  sc.add(holder);
  const studioHolder = window.__hkStudio && window.__hkStudio.holder;
  let prevVisible = null;
  if (studioHolder) { prevVisible = studioHolder.visible; studioHolder.visible = false; }
  let root = null;
  try {
    const res = window.HKProps.buildById(args.pack, args.family, holder, {
      variant: args.variant, seed: 42, weathering: 0.35,
    });
    root = res && res.root;
    if (!root) throw new Error('missing root');
    holder.updateMatrixWorld(true);
    const its = (root.userData && Array.isArray(root.userData.interactables)) ? root.userData.interactables : [];
    const it = its.find((x) => x && x.id === args.interactableId && typeof x.setValue === 'function');
    if (!it) throw new Error('missing interactable ' + args.interactableId);
    const node = it.node || it.pivot || it.mesh || it.target || root;
    const search = __e2eFindClick(T, OI, cam, ctrls, canvas, node, root, (cls) => cls.kind === 'mechanical' && cls.target === it);
    if (!search.found) {
      __e2eRestoreCam(cam, ctrls, search.saved);
      throw new Error('no clickable screen point found for ' + args.pack + '/' + args.family + ':' + args.interactableId);
    }
    const f = search.found;
    const start = Number(it.value) || 0;
    const clickCls = OI.clickAt(f.x, f.y);
    out.click = {
      x: Math.round(f.x * 100) / 100,
      y: Math.round(f.y * 100) / 100,
      hitName: f.hitName,
      kind: clickCls && clickCls.kind,
      targetId: clickCls && clickCls.target && clickCls.target.id,
    };
    let mid = null;
    let end = null;
    const t0 = performance.now();
    while (performance.now() - t0 < 12000) {
      await new Promise((r) => setTimeout(r, 25));
      const v = Number(it.value) || 0;
      if (v > start + 0.0005 && v < 0.9995 && mid === null) mid = v;
      if (Math.abs(v - 1) < 1e-3) { end = v; break; }
    }
    if (end === null) end = Number(it.value) || 0;
    out.tween = { start: start, mid: mid, end: end };
    out.ok = !!(
      clickCls && clickCls.kind === 'mechanical' && clickCls.target === it &&
      typeof mid === 'number' && mid > 0 && mid < 1 && Math.abs(end - 1) < 1e-3
    );
    __e2eRestoreCam(cam, ctrls, search.saved);
  } catch (e) {
    out.err = String((e && (e.message || e)) || e);
  } finally {
    try { if (window.HKRuntime && window.HKRuntime.lifecycle && root) window.HKRuntime.lifecycle.disposeProp(root); } catch (_) {}
    try { sc.remove(holder); } catch (_) {}
    try { if (studioHolder) studioHolder.visible = prevVisible === null ? true : prevVisible; } catch (_) {}
  }
  return out;
})(__ARGS__)
"""


# ============================================================================
# Zone-04 preview probes
# ============================================================================
ZONE04_CENSUS_JS = r"""
(() => {
  """ + PAGE_HELPERS_JS + r"""
  const sc = __e2eResolveScene();
  if (!sc) return { ok: false, err: 'scene not found' };
  const roots = __e2ePropRoots(sc);
  const hasCols = (r) => !!(r && r.userData && Array.isArray(r.userData.colliders) && r.userData.colliders.length > 0);
  const near = (r, x, z, tol) => !!r && Math.abs(r.position.x - x) <= tol && Math.abs(r.position.z - z) <= tol;

  // ---- Legacy node census ----
  let parkStoolCount = 0;
  let butterflyFlowerCount = 0;
  let leafInstCount = 0;
  sc.traverse((o) => {
    if (!o) return;
    const nm = String(o.name || '');
    const ps = String((o.userData && o.userData.propSource) || '');
    if (/parkStool/i.test(nm) || /parkStool/i.test(ps)) parkStoolCount++;
    if (/ButterflyFlower|_bfFlower|bf_flower/i.test(nm) || /ButterflyFlower/i.test(ps)) butterflyFlowerCount++;
    if (o.isInstancedMesh && o.geometry && o.geometry.type === 'PlaneGeometry' && o.geometry.parameters) {
      const w = Number(o.geometry.parameters.width), h = Number(o.geometry.parameters.height);
      if (Math.abs(w - 0.095) < 0.005 && Math.abs(h - 0.056) < 0.005) leafInstCount++;
    }
  });
  const legacyWrapGlobals = {
    pierPushables: typeof window.__pierPushables !== 'undefined',
    pierThrowables: typeof window.__pierThrowables !== 'undefined',
    pierCone: typeof window.__pierCone !== 'undefined',
    togglePierCone: typeof window.__togglePierCone !== 'undefined',
  };

  // ---- HKProps asset census ----
  const gateRoots = roots.filter((r) => r.userData.propSource === 'scene_landmarks/stationGateAndTicket' && r.position.z > 10.5 && r.position.z < 12.5);
  const machineRoots = roots.filter((r) => r.userData.propSource === 'scene_landmarks/stationGateAndTicket' && r.position.z < 9.0);
  const cabRoots = roots.filter((r) => r.userData.propSource === 'station_campus/trainControlDesk');
  const paperWadRoots = roots.filter((r) => r.userData.propSource === 'containers_debris/cleaningAndPaper' &&
    (Array.isArray(r.userData.colliders) && r.userData.colliders.some((c) => c && (c.id === 'paper_wad' || c.id === 'paperwad_none'))));
  const basketRoots = roots.filter((r) => r.userData.propSource === 'containers_debris/cratesAndBoxes' && near(r, 0.35, 11.65, 1.2));
  const slideRoots = roots.filter((r) => r.userData.propSource === 'park_shrine/parkSlide');
  const sandboxCenter = { x: -2.2, z: 11.4 };
  const gallery = (list) => list.map((r) => ({
    name: String(r.name || ''),
    pos: [Number(r.position.x.toFixed(3)), Number(r.position.y.toFixed(3)), Number(r.position.z.toFixed(3))],
    cols: Array.isArray(r.userData.colliders) ? r.userData.colliders.length : 0,
    hasCols: hasCols(r),
  }));
  const basket = basketRoots[0] || null;
  const basketDist = basket ? Math.hypot(basket.position.x - sandboxCenter.x, basket.position.z - sandboxCenter.z) : null;
  const slide = slideRoots[0] || null;
  // [Slide Polish] 自然风化倾斜必须贴地无悬空脚：整梯 Box3.min.y <= 0.08 且每座柱础最低角均嵌入/坐落于 y=0.075 草地。
  const T3 = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  let slideBoxMinY = null, slideMaxFootingMinY = null, slideFootingCount = 0;
  if (slide && T3) {
    slide.updateMatrixWorld(true);
    const sb = new T3.Box3().setFromObject(slide);
    slideBoxMinY = Number(sb.min.y.toFixed(4));
    const fg = slide.getObjectByName('footings');
    if (fg) {
      let maxFootMin = -Infinity;
      fg.traverse((o) => {
        if (!o || !o.isMesh) return;
        slideFootingCount++;
        const fb = new T3.Box3().setFromObject(o);
        if (Number.isFinite(fb.min.y) && fb.min.y > maxFootMin) maxFootMin = fb.min.y;
      });
      if (Number.isFinite(maxFootMin)) slideMaxFootingMinY = Number(maxFootMin.toFixed(4));
    }
  }
  const slideGrounded = !!slide && Number.isFinite(slideBoxMinY) && slideBoxMinY <= 0.08
    && (slideFootingCount === 0 || (Number.isFinite(slideMaxFootingMinY) && slideMaxFootingMinY <= 0.08));
  const slideTilted = !!slide && (Math.abs(slide.rotation.x) > 1e-4 || Math.abs(slide.rotation.z) > 1e-4);

  // ---- Static architectural shell boxes ----
  const staticBoxes = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes)) ? window.Physics3D.staticBoxes : [];
  const parkWallBoxes = staticBoxes.filter((b) => b && b.z0 >= 8.98 && b.z1 <= 9.32 && b.x0 >= -7.1 && b.x1 <= 3.05 && b.y1 > 0.05);
  const westWallBoxes = staticBoxes.filter((b) => b && b.x0 >= -7.1 && b.x1 <= -6.75 && b.z0 >= 9.0 && b.z1 <= 14.2 && b.y0 >= 0 && b.y1 < 1.0);
  const parkWallMaxY = parkWallBoxes.concat(westWallBoxes).reduce((m, b) => Math.max(m, b.y1), 0);
  const intersects = (b, x0, x1, y0, y1, z0, z1) => {
    const ox = Math.min(b.x1, x1) - Math.max(b.x0, x0);
    const oy = Math.min(b.y1, y1) - Math.max(b.y0, y0);
    const oz = Math.min(b.z1, z1) - Math.max(b.z0, z0);
    return ox > 0.005 && oy > 0.005 && oz > 0.005;
  };
  const coarseGateBoxes = staticBoxes.filter((b) => b && intersects(b, 8.615, 13.725, -3.34, -2.00, 10.835, 12.065));
  const coarseMachineBoxes = staticBoxes.filter((b) => b && intersects(b, 9.84, 12.20, -3.30, -1.85, 7.79, 8.31));
  const hasBoxNear = (pred) => staticBoxes.some((b) => b && pred(b));
  const shell = {
    stairwellN: hasBoxNear((b) => Math.abs(b.x0 - 4.24) < 0.03 && Math.abs(b.x1 - 8.96) < 0.03 && Math.abs(b.y0 + 1.06) < 0.03 && Math.abs(b.y1 - 1.03) < 0.03 && Math.abs((b.z0 + b.z1) * 0.5 - 8.52) < 0.2),
    stairwellS: hasBoxNear((b) => Math.abs(b.x0 - 4.24) < 0.03 && Math.abs(b.x1 - 8.96) < 0.03 && Math.abs(b.y0 + 1.06) < 0.03 && Math.abs(b.y1 - 1.03) < 0.03 && Math.abs((b.z0 + b.z1) * 0.5 - 11.28) < 0.2),
    stairwellE: hasBoxNear((b) => Math.abs(b.x0 - 8.76) < 0.04 && Math.abs(b.x1 - 9.04) < 0.04 && Math.abs(b.y0 + 1.06) < 0.03 && Math.abs(b.y1 - 1.03) < 0.03),
    vent: hasBoxNear((b) => Math.abs(b.x0 - 5.075) < 0.02 && Math.abs(b.x1 - 8.525) < 0.02 && Math.abs(b.y0 + 0.29) < 0.02 && Math.abs(b.y1 - 0.94) < 0.02),
    booth: hasBoxNear((b) => Math.abs(b.x0 - 7.29) < 0.03 && Math.abs(b.x1 - 8.61) < 0.03 && b.y0 <= -3.3 && b.y1 >= -1.45),
    railW: hasBoxNear((b) => Math.abs(b.x0 + 7.10) < 0.03 && Math.abs(b.x1 - 7.20) < 0.03 && Math.abs((b.z0 + b.z1) * 0.5 - 11.45) < 0.05),
    railE: hasBoxNear((b) => Math.abs(b.x0 - 13.90) < 0.03 && Math.abs(b.x1 - 14.80) < 0.03 && Math.abs((b.z0 + b.z1) * 0.5 - 11.45) < 0.05),
    columns: [-5.5, -1.6, 2.3, 6.2, 10.1, 14.0].filter((px) => hasBoxNear((b) => Math.abs((b.x0 + b.x1) * 0.5 - px) < 0.03 && b.y1 <= -0.9 && b.y0 <= -3.3 && b.z0 >= 12.2 && b.z1 <= 12.9)).length,
    backWall: hasBoxNear((b) => Math.abs(b.x0 + 7.25) < 0.03 && Math.abs(b.x1 - 14.80) < 0.03 && Math.abs(b.z0 - 7.50) < 0.03 && Math.abs(b.z1 - 7.74) < 0.03),
  };

  const results = {
    ok: false,
    sceneRootCount: roots.length,
    parkStoolCount,
    butterflyFlowerCount,
    leafInstCount,
    legacyWrapGlobals,
    counts: {
      ticketGate: gateRoots.length,
      ticketMachine: machineRoots.length,
      subwayCabDesk: cabRoots.length,
      paperWad: paperWadRoots.length,
      parkBasketV32: basketRoots.length,
      parkSlide: slideRoots.length,
    },
    ticketGates: gallery(gateRoots),
    ticketMachines: gallery(machineRoots),
    subwayCabDesk: gallery(cabRoots),
    paperWads: gallery(paperWadRoots),
    parkBasket: basket ? { name: String(basket.name || ''), pos: [Number(basket.position.x.toFixed(3)), Number(basket.position.y.toFixed(3)), Number(basket.position.z.toFixed(3))], distToSandbox: Number(basketDist.toFixed(3)), hasCols: hasCols(basket), cols: Array.isArray(basket.userData.colliders) ? basket.userData.colliders.length : 0 } : null,
    parkSlide: slide ? { name: String(slide.name || ''), rx: slide.rotation.x, ry: slide.rotation.y, rz: slide.rotation.z, y: Number(slide.position.y.toFixed(3)), boxMinY: slideBoxMinY, maxFootingMinY: slideMaxFootingMinY, footingCount: slideFootingCount, grounded: slideGrounded, tilted: slideTilted, hasCols: hasCols(slide), cols: Array.isArray(slide.userData.colliders) ? slide.userData.colliders.length : 0 } : null,
    staticBoxCount: staticBoxes.length,
    parkWallBoxCount: parkWallBoxes.length + westWallBoxes.length,
    parkWallY1List: parkWallBoxes.concat(westWallBoxes).map((b) => b.y1),
    parkWallMaxY,
    coarseGateBoxCount: coarseGateBoxes.length,
    coarseMachineBoxCount: coarseMachineBoxes.length,
    shell,
    splitTargetZone: window.__HIKARI_SPLIT_TARGET_ZONE || null,
  };

  const allGates = gateRoots.length === 4 && gateRoots.every(hasCols) && gateRoots.every((r) => Math.abs(r.position.y + 3.35) < 0.05);
  const allMachines = machineRoots.length === 3 && machineRoots.every(hasCols) && machineRoots.every((r) => Math.abs(r.position.y + 3.35) < 0.05);
  const cabOk = cabRoots.length === 1 && hasCols(cabRoots[0]);
  const paperOk = paperWadRoots.length === 1 && hasCols(paperWadRoots[0]);
  const basketOk = !!basket && hasCols(basket) && basketDist !== null && basketDist > 1.65;
  const slideOk = !!slide && slideGrounded && slideTilted && hasCols(slide);
  const gateXExpected = [9.25, 10.53, 11.81, 13.09];
  const gateXOk = gateRoots.length === 4 && gateXExpected.every((gx) => gateRoots.some((r) => Math.abs(r.position.x - gx) < 0.05));
  const machineXExpected = [10.20, 11.02, 11.84];
  const machineXOk = machineRoots.length === 3 && machineXExpected.every((mx) => machineRoots.some((r) => Math.abs(r.position.x - mx) < 0.05));

  results.checks = {
    zeroParkStool: parkStoolCount === 0,
    zeroButterflyFlower: butterflyFlowerCount === 0,
    zeroLegacyWrappers: !legacyWrapGlobals.pierPushables && !legacyWrapGlobals.pierThrowables && !legacyWrapGlobals.pierCone && !legacyWrapGlobals.togglePierCone,
    zeroLeafInstConfetti: leafInstCount === 0,
    fourTicketGates: allGates && gateXOk,
    threeTicketMachines: allMachines && machineXOk,
    oneSubwayCabDesk: cabOk,
    onePaperWad: paperOk,
    basketOutsideSandbox: basketOk,
    parkSlideGrounded: slideOk,
    parkWallMaxYLe070: parkWallBoxes.length >= 2 && westWallBoxes.length >= 1 && parkWallMaxY <= 0.70 && parkWallMaxY >= 0.60,
    zeroCoarseTurnstileBoxes: coarseGateBoxes.length === 0,
    zeroCoarseTicketMachineBoxes: coarseMachineBoxes.length === 0,
    shellStairwellWalls: shell.stairwellN && shell.stairwellS && shell.stairwellE,
    shellVent: shell.vent,
    boothBoxShifted: shell.booth,
    shellRails: shell.railW && shell.railE,
    sixPlatformColumns: shell.columns === 6,
    shellBackWall: shell.backWall,
    splitTargetZone: results.splitTargetZone === '04_south_park_subway',
  };
  results.ok = Object.values(results.checks).every(Boolean);
  return results;
})()
"""

ZONE04_CLICKS_TEMPLATE = r"""
(async (specs) => {
  """ + PAGE_HELPERS_JS + r"""
  const T = THREE;
  const OI = window.HKOverviewInteract;
  const sc = __e2eResolveScene();
  const cam = __e2eGetCam();
  const ctrls = __e2eGetCtrls();
  const canvas = __e2eGetCanvas();
  const results = {};
  if (!OI || !sc || !cam || !ctrls || !canvas) return { ok: false, err: 'missing runtime', results };
  const roots = __e2ePropRoots(sc);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const findRoot = (name) => {
    if (name === 'phoneBooth') return roots.find((r) => r.userData.propSource === 'street_municipal/phoneBooth');
    if (name === 'valveAssembly') return roots.find((r) => r.userData.propSource === 'industrial_infra/pipesAndValves' && Array.isArray(r.userData.interactables) && r.userData.interactables.some((i) => i && i.id === 'valveWheel'));
    if (name === 'breakerBox') return roots.find((r) => r.userData.propSource === 'industrial_infra/pipesAndValves' && Array.isArray(r.userData.interactables) && r.userData.interactables.some((i) => i && i.id === 'mainSwitch'));
    if (name === 'parkSwing') return roots.find((r) => r.userData.propSource === 'park_shrine/parkSwing');
    if (name === 'trashBin') return roots.find((r) => r.userData.propSource === 'containers_debris/utilityBins' && Math.abs(r.position.x - 13.55) < 0.5 && Math.abs(r.position.z - 10.42) < 0.5);
    if (name === 'ticketGate2') return roots.find((r) => r.userData.propSource === 'scene_landmarks/stationGateAndTicket' && Math.abs(r.position.x - 10.53) < 0.12 && Math.abs(r.position.z - 11.45) < 0.12);
    return null;
  };
  for (const spec of specs) {
    const rec = { name: spec.name, ok: false, err: null, mode: spec.mode, click: null, detail: null };
    try {
      const root = findRoot(spec.name);
      if (!root) throw new Error('root not found: ' + spec.name);
      if (spec.mode === 'tween') {
        const its = (root.userData && Array.isArray(root.userData.interactables)) ? root.userData.interactables : [];
        const it = its.find((x) => x && x.id === spec.interactableId && typeof x.setValue === 'function');
        if (!it) throw new Error('interactable not found: ' + spec.interactableId);
        const node = it.node || it.pivot || it.mesh || it.target || root;
        const search = __e2eFindClick(T, OI, cam, ctrls, canvas, node, root, (cls) => cls.kind === 'mechanical' && cls.target === it);
        if (!search.found) {
          __e2eRestoreCam(cam, ctrls, search.saved);
          throw new Error('no clickable point for ' + spec.name + ':' + spec.interactableId);
        }
        const f = search.found;
        const start = Number(it.value) || 0;
        const clickCls = OI.clickAt(f.x, f.y);
        rec.click = { x: Math.round(f.x * 100) / 100, y: Math.round(f.y * 100) / 100, kind: clickCls && clickCls.kind, targetId: clickCls && clickCls.target && clickCls.target.id };
        let mid = null, end = null;
        const t0 = performance.now();
        while (performance.now() - t0 < 12000) {
          await sleep(25);
          const v = Number(it.value) || 0;
          if (v > start + 0.0005 && v < 0.9995 && mid === null) mid = v;
          if (Math.abs(v - 1) < 5e-3) { end = v; break; }
        }
        if (end === null) end = Number(it.value) || 0;
        rec.detail = { start, mid, end };
        rec.ok = !!(clickCls && clickCls.kind === 'mechanical' && clickCls.target === it && typeof mid === 'number' && mid > 0 && mid < 1 && Math.abs(end - 1) < 5e-3);
        __e2eRestoreCam(cam, ctrls, search.saved);
      } else if (spec.mode === 'electronic-swing') {
        let tagNode = null;
        root.traverse((o) => { if (!tagNode && o && o.userData && o.userData.interactTag === 'leftSwing') tagNode = o; });
        const focusNode = tagNode || root;
        const elec = root.userData.electronic || root.userData.electronicInteract;
        if (!elec) throw new Error('missing parkSwing electronic');
        const search = __e2eFindClick(T, OI, cam, ctrls, canvas, focusNode, root, (cls) => cls && cls.root === root && (cls.kind === 'electronicPart' || cls.kind === 'electronic'));
        if (!search.found) {
          __e2eRestoreCam(cam, ctrls, search.saved);
          throw new Error('no clickable point for parkSwing');
        }
        const f = search.found;
        const beforeClicks = Number(elec.clickCount) || 0;
        const beforeStatus = String(elec.statusText || '');
        const phys = root.userData.__swingPhysics;
        const readState = () => {
          try {
            if (phys && typeof phys.getState === 'function') {
              const st = phys.getState();
              return { theta: Number(st.left.theta) || 0, omega: Number(st.left.omega) || 0 };
            }
          } catch (_) {}
          return { theta: 0, omega: 0 };
        };
        const before = readState();
        const clickCls = OI.clickAt(f.x, f.y);
        rec.click = { x: Math.round(f.x * 100) / 100, y: Math.round(f.y * 100) / 100, kind: clickCls && clickCls.kind, tag: clickCls && clickCls.tag, targetId: clickCls && clickCls.target && clickCls.target.id };
        let maxAbsTheta = 0, maxAbsOmega = 0;
        const t0 = performance.now();
        while (performance.now() - t0 < 2500) {
          await sleep(30);
          const st = readState();
          maxAbsTheta = Math.max(maxAbsTheta, Math.abs(st.theta - before.theta));
          maxAbsOmega = Math.max(maxAbsOmega, Math.abs(st.omega));
        }
        const afterClicks = Number(elec.clickCount) || 0;
        const statusChanged = String(elec.statusText || '') !== beforeStatus;
        rec.detail = { beforeClicks, afterClicks, statusChanged, maxAbsTheta: Number(maxAbsTheta.toFixed(4)), maxAbsOmega: Number(maxAbsOmega.toFixed(4)) };
        rec.ok = !!(clickCls && clickCls.root === root && afterClicks > beforeClicks && (maxAbsTheta > 0.01 || maxAbsOmega > 0.1));
        __e2eRestoreCam(cam, ctrls, search.saved);
      } else if (spec.mode === 'electronic-gate') {
        const elec = root.userData.electronic || root.userData.electronicInteract;
        if (!elec) throw new Error('missing ticketGate electronic');
        const search = __e2eFindClick(T, OI, cam, ctrls, canvas, root, root, (cls) => cls && cls.root === root && (cls.kind === 'electronicPart' || cls.kind === 'electronic'));
        if (!search.found) {
          __e2eRestoreCam(cam, ctrls, search.saved);
          throw new Error('no clickable point for ticketGate2');
        }
        const f = search.found;
        const beforeClicks = Number(elec.clickCount) || 0;
        const beforeRatio = Number(root.userData.__gateOpenRatio) || 0;
        let beforeGlow = 0, greenLed = false;
        root.traverse((o) => {
          if (o && o.isSprite && o.material && Number.isFinite(o.material.opacity)) beforeGlow = Math.max(beforeGlow, o.material.opacity);
          if (o && o.isMesh && o.material && o.material.color && typeof o.material.color.getHex === 'function' && o.material.color.getHex() === 0x3ae28c) greenLed = true;
        });
        const clickCls = OI.clickAt(f.x, f.y);
        rec.click = { x: Math.round(f.x * 100) / 100, y: Math.round(f.y * 100) / 100, kind: clickCls && clickCls.kind, tag: clickCls && clickCls.tag, targetId: clickCls && clickCls.target && clickCls.target.id };
        let peakRatio = beforeRatio, peakGlow = beforeGlow, sawMid = beforeRatio > 0.001 && beforeRatio < 0.999;
        const t0 = performance.now();
        while (performance.now() - t0 < 5000) {
          await sleep(35);
          const ratio = Number(root.userData.__gateOpenRatio) || 0;
          peakRatio = Math.max(peakRatio, ratio);
          if (ratio > 0.05 && ratio < 0.995) sawMid = true;
          root.traverse((o) => {
            if (o && o.isSprite && o.material && Number.isFinite(o.material.opacity)) peakGlow = Math.max(peakGlow, o.material.opacity);
          });
          if (ratio > 0.90) break;
        }
        const afterClicks = Number(elec.clickCount) || 0;
        rec.detail = {
          beforeClicks, afterClicks, beforeRatio: Number(beforeRatio.toFixed(4)), peakRatio: Number(peakRatio.toFixed(4)),
          sawMid, beforeGlow: Number(beforeGlow.toFixed(3)), peakGlow: Number(peakGlow.toFixed(3)), greenLed,
          statusText: String(elec.statusText || ''),
        };
        rec.ok = !!(clickCls && clickCls.root === root && afterClicks > beforeClicks && peakRatio > 0.05 && (peakGlow > beforeGlow + 0.01 || greenLed) && greenLed);
        __e2eRestoreCam(cam, ctrls, search.saved);
      } else {
        throw new Error('unknown mode ' + spec.mode);
      }
    } catch (e) {
      rec.err = String((e && (e.message || e)) || e);
    }
    results[spec.name] = rec;
  }
  return { ok: Object.values(results).every((r) => r && r.ok), results };
})(__ARGS__)
"""

ZONE04_SCREENSHOT_CAMERA_TEMPLATE = r"""
(async (pose) => {
  """ + PAGE_HELPERS_JS + r"""
  const cam = __e2eGetCam();
  const ctrls = __e2eGetCtrls();
  if (!cam || !ctrls) return false;
  cam.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  ctrls.target.set(pose.target[0], pose.target[1], pose.target[2]);
  cam.zoom = pose.zoom;
  cam.updateProjectionMatrix();
  cam.lookAt(ctrls.target);
  cam.updateMatrixWorld(true);
  ctrls.update();
  cam.updateMatrixWorld(true);
  if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  return true;
})(__ARGS__)
"""

ZONE04_HIDE_HUD_JS = r"""
(() => {
  const sel = ['#mainHudAside', '#colliderLegend', '#hkToast', '#codexDrawer'];
  for (const s of sel) {
    document.querySelectorAll(s).forEach((el) => { el.style.setProperty('display', 'none', 'important'); });
  }
  return true;
})()
"""

TEMPLATE_PROBE_JS = r"""
(() => {
  """ + PAGE_HELPERS_JS + r"""
  const sc = __e2eResolveScene();
  if (!sc) return { ok: false, err: 'scene not found' };
  const roots = __e2ePropRoots(sc);
  const expected = [
    'street_municipal/phoneBooth',
    'street_municipal/parkBench',
    'street_municipal/streetPost',
    'containers_debris/utilityBins',
    'foliage_erosion/groundFlora',
  ];
  const counts = {};
  let totalProps = 0;
  let propsWithColliders = 0;
  for (const r of roots) {
    const ps = String((r.userData && r.userData.propSource) || '');
    if (!expected.includes(ps)) continue;
    counts[ps] = (counts[ps] || 0) + 1;
    totalProps++;
    if (Array.isArray(r.userData.colliders) && r.userData.colliders.length > 0) propsWithColliders++;
  }
  const reg = window.HKColliderRegistry;
  const stats = reg && typeof reg.getStats === 'function' ? reg.getStats() : null;
  const colliderRoots = Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) ? window.__HIKARI_PROP_COLLIDER_ROOTS : [];
  const templateColliderRoots = colliderRoots.filter((r) => r && r.userData && expected.includes(String(r.userData.propSource || ''))).length;
  const staticBoxes = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes)) ? window.Physics3D.staticBoxes : [];
  const wallBoxOk = staticBoxes.some((b) => b && Math.abs(b.x0 + 4.0) < 0.03 && Math.abs(b.x1 - 1.0) < 0.03 && Math.abs(b.z0 + 4.625) < 0.03 && Math.abs(b.z1 + 4.375) < 0.03);
  const out = {
    ok: false,
    splitTargetZone: window.__HIKARI_SPLIT_TARGET_ZONE || null,
    totalProps,
    propsWithColliders,
    counts,
    staticBoxes: staticBoxes.length,
    wallBoxOk,
    colliderRoots: colliderRoots.length,
    templateColliderRoots,
    registryStats: stats,
    FPControllerUndefined: (typeof FPController === 'undefined') && (typeof window.FPController === 'undefined'),
    checks: {
      splitTargetZone: (window.__HIKARI_SPLIT_TARGET_ZONE || null) === '99_template_demo',
      fourPlusHkProps: totalProps >= 4,
      allPropsHaveColliders: totalProps >= 4 && propsWithColliders === totalProps,
      fourAssetFamilies: counts['street_municipal/phoneBooth'] === 1 && counts['street_municipal/parkBench'] === 1 &&
        counts['street_municipal/streetPost'] === 1 && counts['containers_debris/utilityBins'] === 1 && (counts['foliage_erosion/groundFlora'] || 0) >= 1,
      wallStaticBoxRegistered: wallBoxOk,
      propCollidersRegistered: templateColliderRoots === totalProps && totalProps >= 4 && colliderRoots.length >= totalProps,
      noFPController: (typeof FPController === 'undefined') && (typeof window.FPController === 'undefined'),
    },
  };
  out.ok = Object.values(out.checks).every(Boolean);
  return out;
})()
"""


def run_studio_e2e(cdp, base_url):
    checks = {}
    details = {}
    page = navigate_and_wait(cdp, f"{base_url}/{PROP_STUDIO}", PROP_STUDIO, min_frames=5, timeout=300.0)
    print(f"[E2E] {PROP_STUDIO}: frames={page['frames']} uncaughtErrors={len(page['errors'])}")
    basic = evaluate(cdp, STUDIO_BASIC_JS) or {}
    details["basic"] = basic
    checks["frames"] = page["frames"] >= 5
    checks["zeroUncaughtErrors"] = len(page["errors"]) == 0
    checks["FPControllerUndefined"] = basic.get("FPControllerUndefined") is True
    checks["overviewInteractPresent"] = basic.get("hasOverviewInteract") is True
    checks["lightGovernorPresent"] = basic.get("hasLightGovernor") is True
    checks["colliderRegistryPresent"] = basic.get("hasColliderRegistry") is True

    before = evaluate(cdp, COLLIDER_OVERLAY_STATE_JS) or {}
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.35)
    after = evaluate(cdp, COLLIDER_OVERLAY_STATE_JS) or {}
    details["colliderToggle"] = {"before": before, "after": after}
    checks["colliderBToggleOn"] = (
        after.get("visible") is True and after.get("overlayVisible") is True and
        int(after.get("archMeshCount") or 0) > 0 and int(after.get("propMeshCount") or 0) > 0 and
        int((after.get("stats") or {}).get("propRoots") or 0) > 0
    )
    # Toggle back off with KeyB to confirm bidirectional toggle.
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.2)
    off = evaluate(cdp, COLLIDER_OVERLAY_STATE_JS) or {}
    checks["colliderBToggleOff"] = off.get("visible") is False

    click_results = {}
    for spec in (
        {"label": "phoneBooth_door", "pack": "street_municipal", "family": "phoneBooth", "variant": "greenGlass", "interactableId": "door"},
        {"label": "valveAssembly_wheel", "pack": "industrial_infra", "family": "pipesAndValves", "variant": "valveAssembly", "interactableId": "valveWheel"},
    ):
        js = STUDIO_CLICK_TWEEN_TEMPLATE.replace("__ARGS__", json.dumps(spec))
        res = evaluate(cdp, js, await_promise=True)
        click_results[spec["label"]] = res
        checks[f"clickTween_{spec['label']}"] = bool(res and res.get("ok"))
    details["clicks"] = click_results
    leftovers = page_error_snapshot(cdp)
    checks["zeroUncaughtErrorsAfter"] = len(leftovers) == 0
    details["leftoverErrors"] = leftovers
    return {"ok": all(checks.values()), "checks": checks, "details": details, "frames": page["frames"]}


def run_zone04_e2e(cdp, base_url):
    checks = {}
    details = {}
    page = navigate_and_wait(cdp, f"{base_url}/{PREVIEW_ZONE04}", PREVIEW_ZONE04, min_frames=5, timeout=300.0)
    print(f"[E2E] {PREVIEW_ZONE04}: frames={page['frames']} uncaughtErrors={len(page['errors'])}")
    basic = evaluate(cdp, STUDIO_BASIC_JS) or {}
    checks["frames"] = page["frames"] >= 5
    checks["zeroUncaughtErrors"] = len(page["errors"]) == 0
    checks["FPControllerUndefined"] = basic.get("FPControllerUndefined") is True
    checks["overviewInteractPresent"] = basic.get("hasOverviewInteract") is True
    checks["lightGovernorPresent"] = basic.get("hasLightGovernor") is True
    details["basic"] = basic

    census = evaluate(cdp, ZONE04_CENSUS_JS) or {}
    details["census"] = census
    for k, v in (census.get("checks") or {}).items():
        checks[f"census_{k}"] = bool(v)
    print(f"[E2E] {PREVIEW_ZONE04} counts: {json.dumps(census.get('counts'), ensure_ascii=False)}")
    print(f"[E2E] {PREVIEW_ZONE04} shell: {json.dumps(census.get('shell'), ensure_ascii=False)} parkWallMaxY={census.get('parkWallMaxY')} coarseGateBoxes={census.get('coarseGateBoxCount')}")

    # ---- Clean screenshots 01..03 (HUD hidden) before click tests ----
    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    shots = []
    poses = [
        ("01_zone04_overview.png", {"pos": [2.2, 11.2, 34.0], "target": [3.5, 0.9, 13.0], "zoom": 1.65}),
        ("02_zone04_park_closeup.png", {"pos": [7.5, 7.2, 21.5], "target": [-2.0, 0.55, 12.0], "zoom": 3.3}),
        ("03_zone04_subway_gates.png", {"pos": [9.5, 0.4, 34.0], "target": [9.5, -2.3, 10.8], "zoom": 3.7}),
    ]
    for shot_name, pose in poses:
        js = ZONE04_SCREENSHOT_CAMERA_TEMPLATE.replace("__ARGS__", json.dumps(pose))
        evaluate(cdp, js, await_promise=True)
        wait_frames(cdp, delta=2, timeout=12.0)
        time.sleep(0.15)
        rel, size = capture_shot(cdp, shot_name)
        shots.append({"file": rel, "bytes": size})
    details["screenshots"] = shots

    # ---- Live global-click interaction tests ----
    specs = [
        {"name": "phoneBooth", "mode": "tween", "interactableId": "door"},
        {"name": "valveAssembly", "mode": "tween", "interactableId": "valveWheel"},
        {"name": "breakerBox", "mode": "tween", "interactableId": "door"},
        {"name": "parkSwing", "mode": "electronic-swing"},
        {"name": "trashBin", "mode": "tween", "interactableId": "lid"},
        {"name": "ticketGate2", "mode": "electronic-gate"},
    ]
    js = ZONE04_CLICKS_TEMPLATE.replace("__ARGS__", json.dumps(specs))
    click_res = evaluate(cdp, js, await_promise=True) or {}
    details["clicks"] = click_res
    for spec in specs:
        rec = (click_res.get("results") or {}).get(spec["name"]) or {}
        checks[f"click_{spec['name']}"] = bool(rec.get("ok"))
        if not rec.get("ok"):
            print(f"[E2E] {PREVIEW_ZONE04} click FAIL {spec['name']}: {json.dumps(rec, ensure_ascii=False)}")

    # ---- [B] collider overlay ON + screenshot 04 ----
    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    before = evaluate(cdp, COLLIDER_OVERLAY_STATE_JS) or {}
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.35)
    after = evaluate(cdp, COLLIDER_OVERLAY_STATE_JS) or {}
    details["colliderToggle"] = {"before": before, "after": after}
    checks["colliderBToggleOn"] = (
        after.get("visible") is True and after.get("overlayVisible") is True and
        int(after.get("archMeshCount") or 0) > 0 and int(after.get("propMeshCount") or 0) > 0 and
        int((after.get("stats") or {}).get("staticBoxes") or 0) > 20 and
        int((after.get("stats") or {}).get("propRoots") or 0) > 0
    )
    # Toggling [B] re-shows #colliderLegend via _updateButtons(); hide HUD again for clean shot 04.
    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    overview_pose = {"pos": [2.2, 11.2, 34.0], "target": [3.5, 0.9, 13.0], "zoom": 1.75}
    evaluate(cdp, ZONE04_SCREENSHOT_CAMERA_TEMPLATE.replace("__ARGS__", json.dumps(overview_pose)), await_promise=True)
    wait_frames(cdp, delta=3, timeout=15.0)
    time.sleep(0.2)
    rel, size = capture_shot(cdp, "04_zone04_colliders_B.png")
    shots.append({"file": rel, "bytes": size})
    details["screenshots"] = shots
    checks["screenshotsCaptured"] = all((ROOT / s["file"]).is_file() and s["bytes"] > 1000 for s in shots)

    leftovers = page_error_snapshot(cdp)
    checks["zeroUncaughtErrorsAfter"] = len(page["errors"]) == 0 and len(leftovers) == 0
    details["leftoverErrors"] = leftovers
    return {"ok": all(checks.values()), "checks": checks, "details": details, "frames": page["frames"]}


def run_template_e2e(cdp, base_url):
    checks = {}
    details = {}
    page = navigate_and_wait(cdp, f"{base_url}/{PREVIEW_TEMPLATE}", PREVIEW_TEMPLATE, min_frames=5, timeout=180.0)
    print(f"[E2E] {PREVIEW_TEMPLATE}: frames={page['frames']} uncaughtErrors={len(page['errors'])}")
    probe = evaluate(cdp, TEMPLATE_PROBE_JS) or {}
    details["probe"] = probe
    checks["frames"] = page["frames"] >= 5
    checks["zeroUncaughtErrors"] = len(page["errors"]) == 0
    for k, v in (probe.get("checks") or {}).items():
        checks[f"template_{k}"] = bool(v)
    return {"ok": all(checks.values()), "checks": checks, "details": details, "frames": page["frames"]}


def main():
    for fn in (PROP_STUDIO, PREVIEW_ZONE04, PREVIEW_TEMPLATE):
        if not (DIST / fn).is_file():
            print(f"[E2E] FAIL: missing {DIST / fn}")
            return 1
    chrome_bin = find_chrome_binary()
    if not chrome_bin:
        print("[E2E] FAIL: no Chrome/Chromium/Edge binary found")
        return 1

    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        cdp_port = s.getsockname()[1]
    _chrome_tmp_root = Path(__file__).resolve().parent.parent / "tmp" / "chrome-profiles"
    _chrome_tmp_root.mkdir(parents=True, exist_ok=True)
    user_data = tempfile.mkdtemp(prefix="hk_clean_overview_e2e_", dir=str(_chrome_tmp_root))
    proc = subprocess.Popen([
        chrome_bin,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-dev-shm-usage",
        "--window-size=1440,900",
        f"--remote-debugging-port={cdp_port}",
        f"--user-data-dir={user_data}",
        "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    cdp = None
    ok = False
    results = {}
    try:
        ws_url = None
        for _ in range(120):
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json", timeout=1).read().decode())
                page_tabs = [t for t in tabs if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
                if page_tabs:
                    ws_url = page_tabs[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                pass
            time.sleep(0.15)
        if not ws_url:
            raise RuntimeError("Chrome CDP endpoint failed to start")

        cdp = MiniCDP(ws_url, timeout=300.0)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {
            "width": 1440, "height": 900, "deviceScaleFactor": 1, "mobile": False,
        })
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": ERROR_COLLECTOR_SRC})

        print("[E2E] --- 1/3 dist/prop_studio_all.html ---")
        results["studio"] = run_studio_e2e(cdp, base_url)
        print(f"[E2E] studio checks: {json.dumps(results['studio']['checks'], ensure_ascii=False)}")

        print("[E2E] --- 2/3 dist/preview_04_south_park_subway.html ---")
        results["zone04"] = run_zone04_e2e(cdp, base_url)
        print(f"[E2E] zone04 checks: {json.dumps(results['zone04']['checks'], ensure_ascii=False)}")
        print(f"[E2E] zone04 screenshots: {json.dumps(results['zone04']['details'].get('screenshots'), ensure_ascii=False)}")

        print("[E2E] --- 3/3 dist/preview_99_template_demo.html ---")
        results["template"] = run_template_e2e(cdp, base_url)
        print(f"[E2E] template checks: {json.dumps(results['template']['checks'], ensure_ascii=False)}")
        print(f"[E2E] template probe: {json.dumps(results['template']['details'].get('probe'), ensure_ascii=False)}")

        ok = all(bool(r.get("ok")) for r in results.values())
        print(
            f"[E2E] RESULT: {'PASS' if ok else 'FAIL'} "
            f"(studio={results['studio']['ok']}, zone04={results['zone04']['ok']}, template={results['template']['ok']})"
        )
    except Exception as exc:
        print(f"[E2E] FAIL: {exc}")
        ok = False
    finally:
        if cdp is not None:
            try:
                cdp.call("Browser.close")
            except Exception:
                pass
            cdp.close()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        server.shutdown()
        server.server_close()
        shutil.rmtree(user_data, ignore_errors=True)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
