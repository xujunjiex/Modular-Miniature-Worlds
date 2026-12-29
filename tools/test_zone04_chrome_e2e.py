#!/usr/bin/env python3
"""
tools/test_zone04_chrome_e2e.py — Real Headless Chrome E2E verification for Slice 3 + Zone-04
=============================================================================================
Serves `dist/` over a temporary localhost HTTP server and drives real Headless Chrome via CDP:
  1. preview_04_south_park_subway.html
       - waits for >= 5 rendered frames and asserts 0 uncaught JS errors
       - subway wall/gate real KCC blocking via HKRuntime.physicsBridge snapshot + Physics3D.moveAndSlideKCC
       - parkSlide flush grounding (rx=rz=0, Box3.min.y in [0.02, 0.13]), climbableLadder protocol,
         standable top platform queryClimbableTopY >= 1.50 & sloped chute midpoint 0.70..1.35
       - sandbox torus + 7 stepping slabs / collapsed wall walkable heightfield queries
       - no legacy parkBasket / parkPot ghost Physics3D bodies
       - HKRuntime.fpGovernor.resolveAction active
  2. prop_studio_all.html
       - waits for >= 5 rendered frames, asserts 0 uncaught JS errors and fpGovernor active
Exits 0 only when every check passes; otherwise prints diagnostics and exits 1.
Zero third-party Python dependencies (stdlib only).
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
PREVIEW_ZONE04 = "preview_04_south_park_subway.html"
PROP_STUDIO = "prop_studio_all.html"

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
    """Minimal stdlib-only CDP WebSocket client (same transport pattern as test_dual_host_diff.py)."""

    def __init__(self, ws_url: str, timeout: float = 90.0):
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

ZONE04_PROBE_JS = r"""
(() => {
  const out = { ok: false, checks: {}, details: {}, errors: [] };
  const fail = (k, msg) => out.errors.push(k + ': ' + msg);
  try {
    const PR = window.HKRuntime && window.HKRuntime.physicsBridge;
    const P3D = window.Physics3D || (window.__hkWorldRuntime && window.__hkWorldRuntime.Physics3D) || null;
    const sceneObj = window.scene || (window.__hkWorldRuntime && window.__hkWorldRuntime.scene) || null;

    // 1) Subway wall/gate real KCC blocking
    try {
      const snap = PR && typeof PR.getCollisionSnapshot === 'function' ? PR.getCollisionSnapshot() : null;
      const boxes = snap && Array.isArray(snap.staticBoxes) ? snap.staticBoxes : [];
      const wallCands = boxes.filter((b) => {
        if (!b) return false;
        const h = b.maxY - b.minY, dx = b.maxX - b.minX, dz = b.maxZ - b.minZ;
        return h >= 1.0 && b.minY <= 0.35 && b.maxY >= 0.8 && dx >= 0.5 && dz >= 0.12 && dz <= 1.2 &&
          b.minX >= -7.5 && b.maxX <= 15.2 && b.minZ >= 6.8 && b.maxZ <= 18.2;
      }).sort((a, b) => {
        const sa = (a.maxX - a.minX) * (a.maxY - a.minY);
        const sb = (b.maxX - b.minX) * (b.maxY - b.minY);
        return sb - sa;
      });
      let tried = null;
      if (P3D && typeof P3D.moveAndSlideKCC === 'function') {
        for (const b of wallCands) {
          if ((b.maxZ - b.minZ) > (b.maxX - b.minX)) continue;
          const cx = (b.minX + b.maxX) * 0.5;
          const startZ = b.maxZ + 0.45;
          const yBase = Math.max(0.08, Math.min(0.20, b.minY + 0.30));
          let startBlocked = false;
          for (const o of boxes) {
            if (o === b) continue;
            if (cx > o.minX - 0.30 && cx < o.maxX + 0.30 &&
                startZ > o.minZ - 0.30 && startZ < o.maxZ + 0.30 &&
                o.maxY > yBase && o.minY < yBase + 1.48) { startBlocked = true; break; }
          }
          if (startBlocked) continue;
          const probe = { x: cx, y: yBase, z: startZ, vy: 0 };
          const res = P3D.moveAndSlideKCC(probe, 0, -1.0, 0.30, yBase, 1.48, 0.016);
          const moved = Math.abs(probe.z - startZ) > 1e-3;
          const blocked = probe.z >= b.maxZ - 0.02;
          tried = {
            box: { minX: b.minX, maxX: b.maxX, minY: b.minY, maxY: b.maxY, minZ: b.minZ, maxZ: b.maxZ },
            yBase, startZ, endX: probe.x, endZ: probe.z, moved, blocked,
            hit: !!(res && res.hit),
          };
          if (blocked && moved) { out.checks.wallBlocked = true; break; }
        }
      }
      out.details.wall = tried;
      out.details.snapshotBoxes = boxes.length;
      out.checks.wallBlocked = out.checks.wallBlocked === true;
      if (!out.checks.wallBlocked) {
        fail('wallBlocked', 'no qualifying architectural wall candidate blocked KCC probe (snapshot=' +
          boxes.length + ', candidates=' + wallCands.length + ')');
      }
    } catch (e1) {
      out.checks.wallBlocked = false;
      fail('wallBlocked', String((e1 && e1.message) || e1));
    }

    // 2) Park slide flush grounding + climbable ladder + platform & chute ramp heights
    try {
      let slide = null;
      if (sceneObj && typeof sceneObj.traverse === 'function') {
        sceneObj.traverse((o) => {
          if (slide || !o || !o.userData) return;
          if (o.userData.climbableLadder && /parkSlide/.test(String(o.userData.propSource || ''))) slide = o;
        });
        if (!slide) {
          sceneObj.traverse((o) => {
            if (!slide && o && o.userData && o.userData.climbableLadder && o.userData.propSource) slide = o;
          });
        }
      }
      if (!slide) {
        out.checks.slideGrounded = false;
        out.checks.slideClimbableSurfaces = false;
        fail('slide', 'parkSlide root not found in scene');
      } else {
        if (typeof slide.updateMatrixWorld === 'function') slide.updateMatrixWorld(true);
        const rotOk = Math.abs(slide.rotation.x) < 1e-3 && Math.abs(slide.rotation.z) < 1e-3;
        const box3 = new THREE.Box3().setFromObject(slide);
        const minY = box3.min.y;
        const flushOk = Number.isFinite(minY) && minY >= 0.02 && minY <= 0.13;
        const lad = slide.userData.climbableLadder;
        const ladOk = !!(lad && lad.node && lad.axis === 'x' && Array.isArray(lad.topPlatformPos));
        const cols = [];
        if (window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
          window.HKProps.getWorldColliders(slide, cols);
        }
        const tp = (lad && Array.isArray(lad.topPlatformPos)) ? lad.topPlatformPos : [-0.75, 1.46, 0];
        const topW = new THREE.Vector3(tp[0], tp[1], tp[2]).applyMatrix4(slide.matrixWorld);
        const topSurf = (window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function')
          ? window.HKProps.queryClimbableTopY(topW.x, topW.z, topW.y - 0.25, 0.50, cols)
          : -Infinity;
        const topOk = Number.isFinite(topSurf) && topSurf >= 1.50 && Math.abs(topSurf - topW.y) <= 0.25;
        let chuteCol = null;
        for (const c of cols) {
          if (c && c.kind === 'climbable' && c.shape === 'obb' && c.uy &&
              Math.abs(c.uy.y) < 0.995 && Math.abs(c.uy.y) > 0.25) { chuteCol = c; break; }
        }
        let chuteMid = -Infinity;
        if (chuteCol && window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function') {
          chuteMid = window.HKProps.queryClimbableTopY(
            chuteCol.center.x, chuteCol.center.z, chuteCol.center.y + 0.15, 0.45, cols
          );
        }
        const chuteOk = Number.isFinite(chuteMid) && chuteMid >= 0.70 && chuteMid <= 1.35;
        out.checks.slideGrounded = rotOk && flushOk && ladOk;
        out.checks.slideClimbableSurfaces = topOk && chuteOk;
        out.details.slide = {
          name: slide.name,
          rotation: { x: slide.rotation.x, y: slide.rotation.y, z: slide.rotation.z },
          boxMinY: minY,
          lad: lad ? { axis: lad.axis, topY: lad.topY, railY: lad.railY, footX: lad.footX, railX: lad.railX, topPlatformPos: lad.topPlatformPos } : null,
          topW: topW.toArray(),
          topSurf,
          chuteMid,
          chuteColCenter: chuteCol ? chuteCol.center.toArray() : null,
          colliders: cols.length,
        };
        if (!rotOk) fail('slideGrounded', 'rotation x/z not zero: ' + slide.rotation.x + ', ' + slide.rotation.z);
        if (!flushOk) fail('slideGrounded', 'Box3.min.y=' + minY + ' out of [0.02, 0.13]');
        if (!ladOk) fail('slideGrounded', 'parkSlide climbableLadder missing node/axis x/topPlatformPos');
        if (!topOk) fail('slideClimbableSurfaces', 'top platform queryClimbableTopY=' + topSurf + ' (expected >= 1.50 near ' + topW.y + ')');
        if (!chuteOk) fail('slideClimbableSurfaces', 'sloped chute midpoint queryClimbableTopY=' + chuteMid + ' (expected 0.70..1.35)');
      }
    } catch (e2) {
      out.checks.slideGrounded = false;
      out.checks.slideClimbableSurfaces = false;
      fail('slide', String((e2 && e2.message) || e2));
    }

    // 3) Sandbox torus & 7 stepping slabs (+ collapsed wall rubble) walkable heightfield
    try {
      const slabY = PR.querySurfaceY(-1.1, 9.8, 0.08, false);
      const actualTorusY = PR.querySurfaceY(-2.2 + 1.22, 11.4, 0.08, false);
      const collapsedY = PR.querySurfaceY(-6.72, 15.35, 0.08, false);
      const emptyGrassY = PR.querySurfaceY(-3.2, 13.8, 0.08, false);
      out.details.heightfield = { slabY, actualTorusY, collapsedY, emptyGrassY };
      out.checks.steppingSlab = Number.isFinite(slabY) && slabY >= 0.15;
      out.checks.actualSandboxRing = Number.isFinite(actualTorusY) && actualTorusY >= 0.28;
      out.checks.collapsedWallSlab = Number.isFinite(collapsedY) && collapsedY >= 0.15 && collapsedY <= 0.25;
      out.checks.noPhantomGrassBump = Number.isFinite(emptyGrassY) && emptyGrassY <= 0.12;
      if (!out.checks.steppingSlab) fail('steppingSlab', 'querySurfaceY(-1.1, 9.8, 0.08)=' + slabY + ' expected >= 0.15');
      if (!out.checks.actualSandboxRing) fail('actualSandboxRing', 'querySurfaceY(-0.98, 11.4, 0.08)=' + actualTorusY + ' expected >= 0.28');
      if (!out.checks.collapsedWallSlab) fail('collapsedWallSlab', 'querySurfaceY(-6.72, 15.35, 0.08)=' + collapsedY + ' expected 0.15..0.25');
      if (!out.checks.noPhantomGrassBump) fail('noPhantomGrassBump', 'querySurfaceY(-3.2, 13.8, 0.08)=' + emptyGrassY + ' expected flat grass <= 0.12');
    } catch (e3) {
      out.checks.actualSandboxRing = false;
      out.checks.steppingSlab = false;
      fail('heightfield', String((e3 && e3.message) || e3));
    }

    // 4) No legacy parkBasket / parkPot ghost Physics3D bodies
    try {
      const bodies = (P3D && Array.isArray(P3D.bodies)) ? P3D.bodies
        : ((window.Physics3D && Array.isArray(window.Physics3D.bodies)) ? window.Physics3D.bodies : null);
      const legacy = Array.isArray(bodies)
        ? bodies.filter((b) => b && (b.name === '公园木篮筐' || b.name === '破旧陶花盆')).map((b) => b.name)
        : ['<Physics3D.bodies unavailable>'];
      out.details.physBodies = { count: Array.isArray(bodies) ? bodies.length : -1, legacy };
      out.checks.noLegacyGhostBodies = Array.isArray(bodies) && legacy.length === 0;
      if (!out.checks.noLegacyGhostBodies) fail('noLegacyGhostBodies', 'legacy ghost bodies present: ' + JSON.stringify(legacy));
    } catch (e4) {
      out.checks.noLegacyGhostBodies = false;
      fail('noLegacyGhostBodies', String((e4 && e4.message) || e4));
    }

    // 5) HKRuntime.fpGovernor active
    try {
      const gov = window.HKRuntime && window.HKRuntime.fpGovernor;
      out.checks.fpGovernor = !!(gov && typeof gov.resolveAction === 'function');
      out.details.fpGovernor = !!gov;
      if (!out.checks.fpGovernor) fail('fpGovernor', 'HKRuntime.fpGovernor.resolveAction is not a function');
    } catch (e5) {
      out.checks.fpGovernor = false;
      fail('fpGovernor', String((e5 && e5.message) || e5));
    }

    const keys = Object.keys(out.checks);
    out.ok = keys.length > 0 && keys.every((k) => out.checks[k] === true) && out.errors.length === 0;
    return out;
  } catch (fatal) {
    out.ok = false;
    out.errors.push('fatal: ' + String((fatal && fatal.stack) || fatal));
    return out;
  }
})()
"""

STUDIO_PROBE_JS = r"""
(() => {
  const gov = window.HKRuntime && window.HKRuntime.fpGovernor;
  return {
    ok: !!(gov && typeof gov.resolveAction === 'function'),
    fpGovernor: !!gov,
    resolveAction: !!(gov && typeof gov.resolveAction === 'function'),
    frames: Number(window.__HIKARI_FRAME_ID || 0),
  };
})()
"""


def evaluate(cdp, expression: str):
    res = cdp.call("Runtime.evaluate", {
        "expression": expression,
        "returnByValue": True,
        "awaitPromise": False,
    })
    if "exceptionDetails" in res:
        raise RuntimeError(f"page evaluation threw: {res['exceptionDetails']}")
    return res.get("result", {}).get("value")


def page_exceptions_since(cdp, start_idx: int):
    errs = []
    for ev in cdp.events[start_idx:]:
        if ev.get("method") == "Runtime.exceptionThrown":
            det = ev.get("params", {}).get("exceptionDetails", {})
            exc = det.get("exception") or {}
            errs.append(str(exc.get("description") or det.get("text") or "Runtime.exceptionThrown"))
    return errs


def navigate_and_wait(cdp, url: str, filename: str, min_frames: int = 5, timeout: float = 60.0):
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
              hasHKProps: !!(window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function'),
              hasRuntime: !!(window.HKRuntime && window.HKRuntime.physicsBridge && window.HKRuntime.protocols),
              pageErrors: Array.isArray(window.__e2eErrors) ? window.__e2eErrors.slice() : [],
            }))()""")
        except Exception:
            state = None
        if state and filename in state.get("href", "") and state.get("readyState") == "complete":
            frames = int(state.get("frames") or 0)
            if state.get("hasTHREE") and state.get("hasHKProps") and state.get("hasRuntime") and frames >= min_frames:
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


def main():
    if not (DIST / PREVIEW_ZONE04).is_file():
        print(f"[E2E] FAIL: missing {DIST / PREVIEW_ZONE04}")
        return 1
    if not (DIST / PROP_STUDIO).is_file():
        print(f"[E2E] FAIL: missing {DIST / PROP_STUDIO}")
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
    user_data = tempfile.mkdtemp(prefix="hk_zone04_e2e_", dir=str(_chrome_tmp_root))
    proc = subprocess.Popen([
        chrome_bin,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-dev-shm-usage",
        "--window-size=640,400",
        f"--remote-debugging-port={cdp_port}",
        f"--user-data-dir={user_data}",
        "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    cdp = None
    ok = False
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

        cdp = MiniCDP(ws_url, timeout=240.0)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": ERROR_COLLECTOR_SRC})

        # 1) Zone-04 live preview (software WebGL software rasterization can take ~2min in CI)
        page1 = navigate_and_wait(cdp, f"{base_url}/{PREVIEW_ZONE04}", PREVIEW_ZONE04, min_frames=5, timeout=240.0)
        print(f"[E2E] {PREVIEW_ZONE04}: frames={page1['frames']} uncaughtErrors={len(page1['errors'])}")
        probe = evaluate(cdp, ZONE04_PROBE_JS)
        if not isinstance(probe, dict):
            raise RuntimeError(f"{PREVIEW_ZONE04}: malformed probe result: {probe!r}")
        print(f"[E2E] {PREVIEW_ZONE04} checks: {json.dumps(probe.get('checks', {}), ensure_ascii=False)}")
        print(f"[E2E] {PREVIEW_ZONE04} details: {json.dumps(probe.get('details', {}), ensure_ascii=False)}")
        if page1["errors"]:
            print(f"[E2E] {PREVIEW_ZONE04} JS errors: {page1['errors']}")
        if probe.get("errors"):
            print(f"[E2E] {PREVIEW_ZONE04} probe errors: {json.dumps(probe['errors'], ensure_ascii=False)}")
        zone_ok = len(page1["errors"]) == 0 and bool(probe.get("ok"))

        # 2) Prop Studio dual-host regression
        page2 = navigate_and_wait(cdp, f"{base_url}/{PROP_STUDIO}", PROP_STUDIO, min_frames=5, timeout=300.0)
        print(f"[E2E] {PROP_STUDIO}: frames={page2['frames']} uncaughtErrors={len(page2['errors'])}")
        studio = evaluate(cdp, STUDIO_PROBE_JS)
        print(f"[E2E] {PROP_STUDIO} probe: {json.dumps(studio, ensure_ascii=False)}")
        if page2["errors"]:
            print(f"[E2E] {PROP_STUDIO} JS errors: {page2['errors']}")
        studio_ok = len(page2["errors"]) == 0 and bool(studio and studio.get("ok"))

        ok = zone_ok and studio_ok
        print(f"[E2E] RESULT: {'PASS' if ok else 'FAIL'} (zone04={zone_ok}, studio={studio_ok})")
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
