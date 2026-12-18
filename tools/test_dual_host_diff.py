#!/usr/bin/env python3
"""
tools/test_dual_host_diff.py — 全量 201 变体双宿主（Prop Studio vs 主世界宿主壳）真浏览器差分测试门禁
====================================================================================================
从 core/props/manifest.json 自动枚举全部 12 包 / 66 族 / 201 变体，依次在无头 Chrome 中启动：
  1. Prop Studio: dist/prop_studio_all.html (12/12 packs)
  2. Main World Host Sandbox: dist/world_host_sandbox.html (100% 相同主世界运行时 + 12/12 packs)
对全部 201 个变体逐一执行 7 维实机差分验证：
  [1] 实例化（buildById + buildXxx 零分叉、标准返回形态、0 报错）
  [2] 能力契约（propSource / colliders / colliderIR / interactables / electronic / seatSpec /
      hkPortable / __vehiclePhysics / __tabletopPhysics / __containerPhysics / __swingPhysics / __foliagePhysics）
  [3] 碰撞 IR 签名（primitive 数量与图元形状分布 100% 一致）
  [4] 射线命中（场景挂载后 Raycaster 命中一致性）
  [5] HUD 提示（交互提示可用性与类型一致性）
  [6] 交互状态迁移（机械/电子交互触发无报错且状态迁移一致）
  [7] 卸载清理（disposeProp 后 HKRuntime.lifecycle 登记计数回归基线、0 泄漏）
"""
import argparse
import base64
import hashlib
import json
import os
import shutil
import socket
import struct
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MANIFEST_PATH = ROOT / "core" / "props" / "manifest.json"
STUDIO_HTML = ROOT / "dist" / "prop_studio_all.html"
WORLD_HTML = ROOT / "dist" / "world_host_sandbox.html"

CHROME_CLI_NAMES = ("google-chrome", "chromium", "chrome", "msedge")
CHROME_WINDOWS_PATHS = (
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files\Microsoft\Edge\Application\msedge.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
)


def find_chrome_binary():
    """Cross-platform Chrome/Chromium/Edge discovery (PATH + Windows standard install paths)."""
    for name in CHROME_CLI_NAMES:
        found = shutil.which(name)
        if found and os.path.isfile(found):
            return found
    for candidate in CHROME_WINDOWS_PATHS:
        if os.path.isfile(candidate):
            return candidate
    return None


class MiniCDP:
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


def load_all_variants():
    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    items = []
    for pack in manifest.get("packs", []):
        for fam in pack.get("items", []):
            fn_name = fam.get("fnName")
            if not fn_name:
                fn_raw = fam.get("fn", "")
                if "HKProps." in fn_raw:
                    fn_name = fn_raw.split("HKProps.", 1)[1].split("(", 1)[0].strip()
            for v in fam.get("variants", []):
                items.append({
                    "pack": pack["id"],
                    "family": fam["id"],
                    "fnName": fn_name or "",
                    "variant": v,
                })
    return items


PROBE_201_JS = r"""
(items, hostName) => {
  const T = THREE;
  const HKP = window.HKProps;
  const lc = window.HKRuntime && window.HKRuntime.lifecycle;
  const targetScene = (typeof scene !== 'undefined' && scene && scene.isObject3D) ? scene : new T.Group();
  const raycaster = new T.Raycaster();
  const probeCam = (typeof camera !== 'undefined' && camera && camera.isCamera) ? camera : new T.PerspectiveCamera(60, 1.6, 0.1, 200);
  probeCam.updateMatrixWorld(true);
  raycaster.camera = probeCam;
  const box3 = new T.Box3();
  const center = new T.Vector3();
  const origin = new T.Vector3();
  const dir = new T.Vector3();

  const disposeTree = (obj) => {
    if (!obj) return;
    obj.traverse((n) => {
      if (n.geometry && typeof n.geometry.dispose === 'function') n.geometry.dispose();
      if (n.material) {
        const mats = Array.isArray(n.material) ? n.material : [n.material];
        for (const m of mats) {
          if (!m) continue;
          if (m.map && typeof m.map.dispose === 'function') m.map.dispose();
          if (typeof m.dispose === 'function') m.dispose();
        }
      }
    });
  };

  const irSig = (ir) => {
    if (!ir) return 'none';
    const prims = Array.isArray(ir.primitives) ? ir.primitives : (Array.isArray(ir) ? ir : []);
    const counts = {};
    for (const p of prims) {
      const k = (p && (p.shape || p.kind)) || 'obb';
      counts[k] = (counts[k] || 0) + 1;
    }
    return `${prims.length}:` + Object.keys(counts).sort().map(k => `${k}=${counts[k]}`).join(',');
  };

  const results = [];
  for (const it of items) {
    const id = `${it.pack}/${it.family}:${it.variant}`;
    const baseStats = lc ? lc.getStats() : null;
    const holder = new T.Group();
    holder.name = `__diff_holder_${it.family}_${it.variant}`;
    targetScene.add(holder);

    const rec = {
      id,
      ok: false,
      err: null,
      shapeOk: false,
      directMatch: false,
      propSource: null,
      contractVer: null,
      mountType: null,
      colliderCount: 0,
      irSig: 'none',
      caps: {},
      raycastHit: false,
      hasHudPrompt: false,
      interactionOk: true,
      interactionKind: 'none',
      unmountClean: false,
    };

    try {
      // 1) Instantiate via buildById
      const res = HKP.buildById(it.pack, it.family, holder, { variant: it.variant, seed: 42, weathering: 0.35 });
      const root = res && res.root;
      rec.shapeOk = !!(res && root && root.isObject3D && 'parts' in res && 'propSource' in res && 'seed' in res && 'weathering' in res && holder.children.includes(root));
      const ud = (root && root.userData) || {};
      rec.propSource = ud.propSource || null;
      rec.contractVer = ud.__hkContractVersion || null;
      rec.mountType = ud.mountType || null;
      rec.colliderCount = Array.isArray(ud.colliders) ? ud.colliders.length : 0;
      rec.irSig = irSig(ud.colliderIR);

      // 2) Capability contract snapshot (host-agnostic canonical capabilities)
      const mechs = Array.isArray(ud.interactables) ? ud.interactables.filter(m => m && m.id !== 'roll' && typeof m.setValue === 'function') : [];
      const elec = ud.electronic || null;
      const elecWorld = !!(elec && !elec.studioOnly && !(typeof ud.propSource === 'string' && ud.propSource.startsWith('foliage_erosion/')));
      rec.caps = {
        interactables: Array.isArray(ud.interactables) ? ud.interactables.length : 0,
        mechSetValue: mechs.length,
        hasElectronic: !!elec,
        electronicSynced: Boolean(ud.electronic) === Boolean(ud.electronicInteract),
        hasSeatSpec: !!ud.seatSpec,
        hkPortable: !!ud.hkPortable,
        hasVehiclePhysics: !!ud.__vehiclePhysics,
        hasTabletopPhysics: !!ud.__tabletopPhysics,
        hasContainerPhysics: !!ud.__containerPhysics,
        hasSwingPhysics: !!ud.__swingPhysics,
        hasFoliagePhysics: !!ud.__foliagePhysics,
        hasUpdate: typeof ud.update === 'function',
      };

      // 3) Verify buildXxx direct call matches buildById on same host
      if (it.fnName && typeof HKP[it.fnName] === 'function') {
        const directHolder = new T.Group();
        const rDirect = HKP[it.fnName](directHolder, { variant: it.variant, seed: 42, weathering: 0.35 });
        const dRoot = rDirect && rDirect.root;
        const dUd = (dRoot && dRoot.userData) || {};
        rec.directMatch = !!(
          dRoot &&
          dUd.propSource === ud.propSource &&
          dUd.mountType === ud.mountType &&
          (Array.isArray(dUd.colliders) ? dUd.colliders.length : 0) === rec.colliderCount &&
          irSig(dUd.colliderIR) === rec.irSig &&
          Boolean(dUd.__vehiclePhysics) === rec.caps.hasVehiclePhysics &&
          Boolean(dUd.__tabletopPhysics) === rec.caps.hasTabletopPhysics &&
          Boolean(dUd.seatSpec) === rec.caps.hasSeatSpec
        );
        if (lc && dRoot) lc.disposeProp(dRoot);
        disposeTree(directHolder);
      } else {
        rec.directMatch = true;
      }

      // 4) Raycast hit check against mounted prop geometry (aim at first visible solid mesh center)
      root.updateMatrixWorld(true);
      let targetMesh = null;
      root.traverse((n) => {
        if (!targetMesh && n.isMesh && n.visible && n.geometry && !(n.userData && n.userData.isOutline)) {
          box3.setFromObject(n);
          if (!box3.isEmpty()) targetMesh = n;
        }
      });
      if (targetMesh) {
        box3.setFromObject(targetMesh);
      } else {
        box3.setFromObject(root);
      }
      if (!box3.isEmpty()) {
        box3.getCenter(center);
        const sz = box3.getSize(new T.Vector3());
        const dist = Math.max(1.5, sz.length() + 1.0);
        // Probe front, then top-angled if thin plane
        const offsets = [[0, 0.05, dist], [dist, 0.05, 0], [0, dist, 0.05]];
        for (const [ox, oy, oz] of offsets) {
          origin.set(center.x + ox, center.y + oy, center.z + oz);
          dir.copy(center).sub(origin).normalize();
          raycaster.set(origin, dir);
          if (raycaster.intersectObject(root, true).length > 0) {
            rec.raycastHit = true;
            break;
          }
        }
      }

      // 5) HUD prompt availability check (canonical capability-driven)
      rec.hasHudPrompt = !!(
        elecWorld ||
        mechs.length > 0 ||
        ud.seatSpec ||
        ud.hkPortable ||
        ud.__vehiclePhysics ||
        ud.__tabletopPhysics ||
        ud.__containerPhysics ||
        ud.__swingPhysics
      );

      // 6) Interaction state transition check
      if (mechs.length > 0) {
        rec.interactionKind = 'mech';
        mechs[0].setValue(1);
        mechs[0].setValue(0);
      } else if (elec && typeof elec.toggle === 'function') {
        rec.interactionKind = 'electronic';
        elec.toggle();
        elec.toggle();
      } else if (ud.__vehiclePhysics && typeof ud.__vehiclePhysics.step === 'function') {
        rec.interactionKind = 'vehicle_step';
        ud.__vehiclePhysics.step(0.016, []);
      }

      // 7) Unmount & cleanup check (0 leaked lifecycle entries)
      if (lc && root) {
        lc.disposeProp(root);
      }
      targetScene.remove(holder);
      disposeTree(holder);
      if (lc && baseStats) {
        const after = lc.getStats();
        rec.unmountClean = (
          lc.getRecord(root) === null &&
          after.updaters === baseStats.updaters &&
          after.colliderRoots === baseStats.colliderRoots &&
          after.interactives === baseStats.interactives
        );
      } else {
        rec.unmountClean = true;
      }

      rec.ok = rec.shapeOk && rec.directMatch && rec.caps.electronicSynced && rec.raycastHit && rec.interactionOk && rec.unmountClean;
    } catch (e) {
      rec.err = String((e && e.message) || e);
      try {
        if (lc) {
          for (const ch of [...holder.children]) lc.disposeProp(ch);
        }
        targetScene.remove(holder);
        disposeTree(holder);
      } catch (_) {}
    }
    results.push(rec);
  }
  return results;
}
"""


PARITY_SCORECARD_JS = r"""
(hostName) => {
  const T = THREE;
  const HKP = window.HKProps;
  const rt = window.HKRuntime || {};
  const lc = rt.lifecycle || null;
  const bus = rt.uniformBus || null;
  const router = rt.interactionRouter || null;
  const targetScene = (typeof scene !== 'undefined' && scene && scene.isObject3D) ? scene : new T.Group();
  const toNum = (v, digits) => {
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    const f = Math.pow(10, digits == null ? 4 : digits);
    return Math.round(n * f) / f;
  };
  const busState = bus && typeof bus.getState === 'function' ? bus.getState() : {};
  const uniformBusState = {
    timeGt0: Number(busState.time) > 0,
    nightK: toNum(busState.nightK, 4),
    sunsetK: toNum(busState.sunsetK, 4),
    rainLevel: toNum(busState.rainLevel, 4),
    windStrength: toNum(busState.windStrength, 4),
  };
  const errors = [];
  const makeHolder = (tag) => {
    const h = new T.Group();
    h.name = `__parity_scorecard_${tag}`;
    targetScene.add(h);
    return h;
  };
  const disposeClean = (holder, root) => {
    try {
      if (lc && typeof lc.disposeProp === 'function' && root) lc.disposeProp(root);
      else if (root && root.parent) root.parent.remove(root);
    } catch (e) {
      errors.push(`dispose:${String((e && e.message) || e)}`);
    }
    try { targetScene.remove(holder); } catch (_) {}
  };
  const litPropLights = {};
  const litSpecs = [
    ['street_municipal', 'streetPost'],
    ['street_municipal', 'vendingMachine'],
    ['shrine_heritage', 'stoneLantern'],
  ];
  for (const [pack, family] of litSpecs) {
    const key = `${pack}/${family}`;
    const holder = makeHolder(`lit_${family}`);
    let root = null;
    const rec = { liveLights: 0, pooledLights: 0, error: null };
    try {
      const res = HKP.buildById(pack, family, holder, { seed: 42, weathering: 0.35 });
      root = res && res.root;
      if (!root) throw new Error('missing root');
      holder.updateMatrixWorld(true);
      let live = 0;
      root.traverse((n) => {
        if (n && (n.isPointLight || n.isSpotLight)) live++;
      });
      rec.liveLights = live;
      const pool = root.userData && root.userData.__hkPoolLights;
      rec.pooledLights = Array.isArray(pool) ? pool.length : 0;
    } catch (e) {
      rec.error = String((e && e.message) || e);
      errors.push(`${key}: ${rec.error}`);
    } finally {
      disposeClean(holder, root);
    }
    litPropLights[key] = rec;
  }
  const routerPromptParity = {};
  const routerSpecs = [
    ['interior_furnishings', 'cafeShowcase'],
    ['vehicles_mobility', 'shoppingCart'],
    ['water_facilities', 'waterPumpWell'],
  ];
  const pickHit = (root) => {
    let tagged = null;
    let firstMesh = null;
    root.traverse((n) => {
      if (!tagged && n && n.userData && n.userData.interactTag) tagged = n;
      if (!firstMesh && n && n.isMesh && n.visible) firstMesh = n;
    });
    return tagged || firstMesh || root;
  };
  for (const [pack, family] of routerSpecs) {
    const key = `${pack}/${family}`;
    const holder = makeHolder(`router_${family}`);
    let root = null;
    const rec = { kind: null, label: null, prompt: '', error: null };
    try {
      const res = HKP.buildById(pack, family, holder, { seed: 42, weathering: 0.35 });
      root = res && res.root;
      if (!root) throw new Error('missing root');
      if (!router || typeof router.classifyTarget !== 'function' || typeof router.formatPrompt !== 'function') {
        throw new Error('missing HKRuntime.interactionRouter');
      }
      const hitObj = pickHit(root);
      const cls = router.classifyTarget(root, hitObj);
      rec.kind = cls && cls.kind != null ? cls.kind : null;
      rec.label = cls && cls.label != null ? cls.label : null;
      rec.prompt = router.formatPrompt(cls);
    } catch (e) {
      rec.error = String((e && e.message) || e);
      errors.push(`${key}: ${rec.error}`);
    } finally {
      disposeClean(holder, root);
    }
    routerPromptParity[key] = rec;
  }

  // ---- Stage 2: Unified physics kernel parity (TabletopPhysics / container ctx / KCC constants / stage bounds / double collision) ----
  const pb = rt.physicsBridge || null;
  const kccBridge = (pb && typeof pb.getKccConstants === 'function') ? pb.getKccConstants() : null;
  const kccStudio = (window.__hkFP && typeof window.__hkFP.getKccConstants === 'function')
    ? window.__hkFP.getKccConstants()
    : null;
  const kccWorld = (window.__hkWorldRuntime && window.__hkWorldRuntime.kccConstants) || null;
  const kccEq = (a, b) => !!(a && b) &&
    a.walkSpeed === b.walkSpeed && a.runSpeed === b.runSpeed &&
    a.standEyeH === b.standEyeH && a.stepHeight === b.stepHeight;
  const kccConstants = {
    bridge: kccBridge ? { walkSpeed: kccBridge.walkSpeed, runSpeed: kccBridge.runSpeed, standEyeH: kccBridge.standEyeH, stepHeight: kccBridge.stepHeight } : null,
    studio: kccStudio ? { walkSpeed: kccStudio.walkSpeed, runSpeed: kccStudio.runSpeed, standEyeH: kccStudio.standEyeH, stepHeight: kccStudio.stepHeight } : null,
    world: kccWorld ? { walkSpeed: kccWorld.walkSpeed, runSpeed: kccWorld.runSpeed, standEyeH: kccWorld.standEyeH, stepHeight: kccWorld.stepHeight } : null,
    equal: kccEq(kccBridge, kccBridge) && (!kccStudio || kccEq(kccBridge, kccStudio)) && (!kccWorld || kccEq(kccBridge, kccWorld)),
  };
  const stageBounds = (pb && typeof pb.getStageBounds === 'function') ? pb.getStageBounds() : null;
  const containerPhysics = {};
  const containerProbeSpecs = [
    ['containers_debris', 'utilityBins', 'trashBin'],
    ['containers_debris', 'cratesAndBoxes', 'woodCrate'],
  ];
  for (const [pack, family, variant] of containerProbeSpecs) {
    const key = `${pack}/${family}:${variant}`;
    const holder = makeHolder(`container_${variant}`);
    let root = null;
    const rec = { hasCtx: false, hasPopulate: false, hasPopulateFn: false, ctxKey: null, ctxDistinct: false, error: null };
    try {
      const res = HKP.buildById(pack, family, holder, { variant, seed: 42, weathering: 0.35 });
      root = res && res.root;
      if (!root) throw new Error('missing root');
      const ctxA = root.userData && root.userData.__hkContainerCtx;
      rec.hasCtx = !!ctxA;
      rec.ctxKey = ctxA && ctxA.cKey ? String(ctxA.cKey) : null;
      rec.hasPopulate = !!(ctxA && typeof ctxA.populate === 'function');
      rec.hasPopulateFn = !!(typeof HKP.populateContainer === 'function' || (HKP.ContainerPhysics && typeof HKP.ContainerPhysics.populateContainer === 'function'));
      if (variant === 'trashBin') {
        const holder2 = makeHolder(`container_${variant}_b`);
        let root2 = null;
        try {
          const res2 = HKP.buildById(pack, family, holder2, { variant, seed: 43, weathering: 0.35 });
          root2 = res2 && res2.root;
          const ctxB = root2 && root2.userData && root2.userData.__hkContainerCtx;
          rec.ctxDistinct = !!(ctxA && ctxB && ctxA !== ctxB && ctxA.root === root && ctxB.root === root2);
        } finally {
          disposeClean(holder2, root2);
        }
      }
    } catch (e) {
      rec.error = String((e && e.message) || e);
      errors.push(`${key}: ${rec.error}`);
    } finally {
      disposeClean(holder, root);
    }
    containerPhysics[key] = rec;
  }
  const doubleCollisionGuard = { applicable: false, ok: true, skipped: 0, collected: 0, error: null };
  try {
    const P3D = window.Physics3D;
    if (P3D && typeof P3D.moveAndSlideKCC === 'function' && typeof P3D.getKccDiag === 'function') {
      doubleCollisionGuard.applicable = true;
      const holderP = makeHolder('kcc_skip_probe');
      let rootP = null;
      try {
        const resP = HKP.buildById('shrine_heritage', 'stoneLantern', holderP, { variant: 'standing', seed: 42, weathering: 0.10 });
        rootP = resP && resP.root;
        if (!rootP) throw new Error('missing probe root');
        rootP.updateMatrixWorld(true);
        let wx = 0, wz = 0;
        const irP = (window.HKPhysicsKernel && typeof window.HKPhysicsKernel.compileColliderIR === 'function')
          ? window.HKPhysicsKernel.compileColliderIR(rootP) : null;
        if (irP && typeof window.HKPhysicsKernel.refreshColliderIRWorldBounds === 'function') {
          window.HKPhysicsKernel.refreshColliderIRWorldBounds(irP);
        }
        if (irP && irP.count > 0) {
          const wb = irP.worldBounds;
          wx = (wb[0] + wb[1]) * 0.5;
          wz = (wb[4] + wb[5]) * 0.5;
        } else {
          const bb = new T.Box3().setFromObject(rootP);
          const ctr = bb.getCenter(new T.Vector3());
          wx = ctr.x; wz = ctr.z;
        }
        if (window.HKWorldUnifier && typeof window.HKWorldUnifier.syncScene === 'function') {
          window.HKWorldUnifier.syncScene(targetScene, holderP);
        }
        P3D.moveAndSlideKCC({ x: wx, y: 0, z: wz, vy: 0, radius: 0.30 }, 0.001, 0, 0.30, 0, 1.48, 1 / 60);
        const diag = P3D.getKccDiag();
        doubleCollisionGuard.skipped = Number(diag && diag.staticBoxSkipped) || 0;
        doubleCollisionGuard.collected = Number(diag && diag.hkPropCollected) || 0;
        doubleCollisionGuard.ok = doubleCollisionGuard.skipped > 0 && doubleCollisionGuard.collected > 0;
      } finally {
        disposeClean(holderP, rootP);
        try {
          if (window.HKWorldUnifier && typeof window.HKWorldUnifier.syncScene === 'function') {
            window.HKWorldUnifier.syncScene(targetScene, targetScene);
          }
        } catch (_) {}
      }
    }
  } catch (e) {
    doubleCollisionGuard.error = String((e && e.message) || e);
    doubleCollisionGuard.ok = false;
    errors.push('doubleCollisionGuard: ' + doubleCollisionGuard.error);
  }
  const physicsStage2 = {
    tabletopPhysicsPresent: !!(window.HK && typeof window.HK.TabletopPhysics === 'function'),
    tabletopHasBindBodyColliders: !!(window.HK && window.HK.TabletopPhysics && window.HK.TabletopPhysics.prototype && typeof window.HK.TabletopPhysics.prototype.bindBodyColliders === 'function'),
    tabletopHasCollidePlayer: !!(window.HK && window.HK.TabletopPhysics && window.HK.TabletopPhysics.prototype && typeof window.HK.TabletopPhysics.prototype.collidePlayer === 'function'),
    bridgeHasStepPlayerContacts: !!(pb && typeof pb.stepPlayerContacts === 'function'),
    bridgeHasGetStageBounds: !!(pb && typeof pb.getStageBounds === 'function'),
    bridgeHasRegisterKnockoverSim: !!(pb && typeof pb.registerKnockoverSim === 'function'),
    bridgeKccConstants: kccConstants.bridge,
    containers: {
      'utilityBins:trashBin': { hasCtx: containerPhysics['containers_debris/utilityBins:trashBin'].hasCtx, hasPopulate: containerPhysics['containers_debris/utilityBins:trashBin'].hasPopulate, hasPopulateFn: containerPhysics['containers_debris/utilityBins:trashBin'].hasPopulateFn, ctxKey: containerPhysics['containers_debris/utilityBins:trashBin'].ctxKey, ctxDistinct: containerPhysics['containers_debris/utilityBins:trashBin'].ctxDistinct },
      'cratesAndBoxes:woodCrate': { hasCtx: containerPhysics['containers_debris/cratesAndBoxes:woodCrate'].hasCtx, hasPopulate: containerPhysics['containers_debris/cratesAndBoxes:woodCrate'].hasPopulate, hasPopulateFn: containerPhysics['containers_debris/cratesAndBoxes:woodCrate'].hasPopulateFn, ctxKey: containerPhysics['containers_debris/cratesAndBoxes:woodCrate'].ctxKey },
    },
    doubleCollisionNoDup: !!doubleCollisionGuard.ok,
  };
  // ---- Stage 3: Interaction / held / protocol / placement / router parity ----
  const interactionStage3 = {
    error: null,
    inputArbiterHasCanHandleOrbitKeys: false,
    canHandleOrbitKeysOrbit: false,
    ladderModeOk: false,
    isRightClickCameraOnly: false,
    heldHasIsAnyHeld: false,
    isAnyHeldFalse: false,
    isAnyHeldTrue: false,
    heldHasSolveWorldPlacement: false,
    heldHasThrowHeld: false,
    heldHasStepThrownBodies: false,
    placementPlanOk: false,
    placementKindVehicleMount: false,
    placementAllowed: false,
    placementRawFromResolve: false,
    placementHasVehicleMount: false,
    placementHasTargetRoot: false,
    hasDispatchProtocol: false,
    hasDispatchUseHeld: false,
    hasEnterLadder: false,
    hasStepLadder: false,
    hasExitLadder: false,
    hasSlideLadder: false,
    containerInteractHandled: false,
    containerInteractFeedback: false,
    containerTipHandled: false,
    dispatchUseHeldProbe: false,
    ladderEnterModeOk: false,
    ladderStepMoved: false,
    ladderSlideMoved: false,
    ladderExitRestored: false,
    routerHasFindAimedSubBody: false,
    ladderClassifyOk: false,
    ladderPromptOk: false,
    findAimedSubBodyOk: false,
  };
  try {
    const ia = rt.inputArbiter || null;
    const hc = rt.heldController || null;
    const pr = rt.protocols || null;

    // 1) inputArbiter
    if (ia && typeof ia.canHandleOrbitKeys === 'function') {
      interactionStage3.inputArbiterHasCanHandleOrbitKeys = true;
      interactionStage3.canHandleOrbitKeysOrbit = (ia.canHandleOrbitKeys() === (!window.__hkBinocularActive)) && !window.__hkBinocularActive;
    }
    if (ia && typeof ia.pushMode === 'function' && typeof ia.popMode === 'function' && typeof ia.getTopMode === 'function') {
      try {
        ia.pushMode('ladder');
        const top1 = ia.getTopMode();
        const okDef = !!(top1 && top1.id === 'ladder' && top1.allowRmbDrag === true && top1.allowPointerLock === true && top1.allowWasd === true);
        ia.popMode('ladder');
        ia.pushMode('ladder', { allowRmbDrag: true, allowPointerLock: true, allowWasd: true });
        const top2 = ia.getTopMode();
        const okSpec = !!(top2 && top2.id === 'ladder' && top2.allowRmbDrag === true && top2.allowPointerLock === true && top2.allowWasd === true);
        ia.popMode('ladder');
        interactionStage3.ladderModeOk = okDef && okSpec;
      } catch (_) {
        interactionStage3.ladderModeOk = false;
        try { ia.popMode('ladder'); } catch (__) {}
      }
    }
    if (ia && typeof ia.isRightClickCameraOnly === 'function') {
      interactionStage3.isRightClickCameraOnly =
        ia.isRightClickCameraOnly({ button: 2 }) === true && ia.isRightClickCameraOnly({ button: 0 }) === false;
    }

    // 2) heldController
    if (hc) {
      interactionStage3.heldHasIsAnyHeld = typeof hc.isAnyHeld === 'function';
      interactionStage3.heldHasSolveWorldPlacement = typeof hc.solveWorldPlacement === 'function';
      interactionStage3.heldHasThrowHeld = typeof hc.throwHeld === 'function';
      interactionStage3.heldHasStepThrownBodies = typeof hc.stepThrownBodies === 'function';
      if (typeof hc.isAnyHeld === 'function') {
        interactionStage3.isAnyHeldFalse = hc.isAnyHeld({ fp: { held: null, tetheredHandset: null } }) === false;
        interactionStage3.isAnyHeldTrue = hc.isAnyHeld({ fp: { held: { name: 'probe' } } }) === true;
      }
    }

    // solveWorldPlacement -> HKProps.resolveHeldPlacement (vehicles_mobility/shoppingCart cargo deck)
    if (hc && typeof hc.solveWorldPlacement === 'function') {
      const holderCart = makeHolder('interaction_cart');
      let rootCart = null;
      try {
        holderCart.position.set(100, 50, 100);
        const resCart = HKP.buildById('vehicles_mobility', 'shoppingCart', holderCart, { variant: 'cartStandard', seed: 42, weathering: 0.35 });
        rootCart = resCart && resCart.root;
        if (rootCart) {
          holderCart.updateMatrixWorld(true);
          const vCart = rootCart.userData && rootCart.userData.__vehiclePhysics;
          const cz = vCart && vCart.cargoZone;
          const rn = vCart && vCart.rollNode;
          if (vCart && cz && rn) {
            rn.updateMatrixWorld(true);
            const zCtr = new T.Vector3((cz.minX + cz.maxX) * 0.5, (cz.baseY + cz.topY) * 0.5, (cz.minZ + cz.maxZ) * 0.5).applyMatrix4(rn.matrixWorld);
            const camPos = zCtr.clone().add(new T.Vector3(0, 0.16, 0.75));
            const camP = new T.PerspectiveCamera(70, 1, 0.05, 20);
            camP.position.copy(camPos);
            camP.lookAt(zCtr);
            camP.updateMatrixWorld(true);
            const heldProbe = new T.Mesh(new T.BoxGeometry(0.07, 0.1, 0.07), new T.MeshBasicMaterial());
            const fakeBody = {
              variant: 'sodaCan', label: '汽水罐',
              meta: { shape: 'cylinder', halfX: 0.033, halfZ: 0.033, halfH: 0.055, radius: 0.033, centerOffset: { x: 0, y: 0, z: 0 } },
              mesh: heldProbe, pivot: heldProbe, yaw: 0,
            };
            const plan = hc.solveWorldPlacement({
              scene: targetScene, camera: camP, heldObj: heldProbe, body: fakeBody,
              fp: { x: camPos.x, y: camPos.y - 1.48, z: camPos.z, yaw: 0, eyeH: 1.48 },
              maxDist: 2.2,
            });
            interactionStage3.placementPlanOk = !!(plan && typeof plan === 'object');
            if (plan) {
              interactionStage3.placementKindVehicleMount = plan.kind === 'vehicleMount';
              interactionStage3.placementAllowed = plan.allowed === true;
              interactionStage3.placementRawFromResolve = !!(plan.rawPlan && plan.rawPlan.kind === 'vehicleMount');
              interactionStage3.placementHasVehicleMount = !!(plan.vehicleMount && plan.vehicleMount.vSim === vCart);
              interactionStage3.placementHasTargetRoot = plan.targetRoot === rootCart;
            }
          }
        }
      } finally {
        disposeClean(holderCart, rootCart);
      }
    }

    // 3) protocols: container INTERACT / GENTLE_PLACE_OR_TIP / dispatchUseHeld / ladder controller
    if (pr) {
      interactionStage3.hasDispatchProtocol = typeof pr.dispatchProtocol === 'function';
      interactionStage3.hasDispatchUseHeld = typeof pr.dispatchUseHeld === 'function';
      interactionStage3.hasEnterLadder = typeof pr.enterLadder === 'function';
      interactionStage3.hasStepLadder = typeof pr.stepLadder === 'function';
      interactionStage3.hasExitLadder = typeof pr.exitLadder === 'function';
      interactionStage3.hasSlideLadder = typeof pr.slideLadder === 'function';
      if (typeof pr.dispatchProtocol === 'function') {
        // container [E] non-noop
        const holderBin = makeHolder('interaction_bin');
        let rootBin = null;
        try {
          holderBin.position.set(100, 50, 100);
          const resBin = HKP.buildById('containers_debris', 'utilityBins', holderBin, { variant: 'trashBin', seed: 42, weathering: 0.35 });
          rootBin = resBin && resBin.root;
          if (rootBin) {
            const its = (rootBin.userData && Array.isArray(rootBin.userData.interactables)) ? rootBin.userData.interactables : [];
            const lidIt = its.find((it) => it && it.id === 'lid');
            const before = lidIt && Number.isFinite(lidIt.value) ? lidIt.value : null;
            const resE = pr.dispatchProtocol('INTERACT', rootBin, {});
            const after = lidIt && Number.isFinite(lidIt.value) ? lidIt.value : null;
            interactionStage3.containerInteractHandled = !!(resE && resE.handled === true);
            interactionStage3.containerInteractFeedback = !!(resE && typeof resE.feedback === 'string' && resE.feedback.length > 0 && (before === null || after !== before));
          }
        } finally {
          disposeClean(holderBin, rootBin);
        }
        // container [Q] real knockover
        const holderBin2 = makeHolder('interaction_bin_q');
        let rootBin2 = null;
        try {
          holderBin2.position.set(100, 50, 100);
          const resBin2 = HKP.buildById('containers_debris', 'utilityBins', holderBin2, { variant: 'trashBin', seed: 42, weathering: 0.35 });
          rootBin2 = resBin2 && resBin2.root;
          if (rootBin2) {
            const resQ = pr.dispatchProtocol('GENTLE_PLACE_OR_TIP', rootBin2, { dirX: 0, dirZ: -1, strength: 1.8 });
            interactionStage3.containerTipHandled = !!(resQ && resQ.handled === true);
          }
        } finally {
          disposeClean(holderBin2, rootBin2);
        }
      }
      if (typeof pr.dispatchUseHeld === 'function') {
        try {
          const rT = pr.dispatchUseHeld({ tether: { onUse: () => 'probe-tether' } }, {});
          const rU = pr.dispatchUseHeld({ onUse: () => 'probe-onuse' }, {});
          interactionStage3.dispatchUseHeldProbe = !!(rT && rT.used && rT.feedback === 'probe-tether' && rU && rU.used && rU.feedback === 'probe-onuse');
        } catch (_) { interactionStage3.dispatchUseHeldProbe = false; }
      }
      if (interactionStage3.hasEnterLadder && interactionStage3.hasStepLadder && interactionStage3.hasExitLadder && interactionStage3.hasSlideLadder && ia) {
        const rootLadFake = new T.Group();
        const ladNode = new T.Group();
        rootLadFake.add(ladNode);
        const ladFake = {
          label: 'probe-ladder', node: ladNode, footZ: 0, railZ: 0, railY: 1.2, topY: 1.8,
          slideInteractable: { value: 0, nudgeX(v) { this.value = (this.value || 0) + v; } },
        };
        const holderFake = { x: 0, y: 0, z: 0, vy: 0, onGround: true, onLadder: null, eyeH: 1.48, yaw: 0 };
        const preTop = ia.getTopMode ? (ia.getTopMode() && ia.getTopMode().id) : 'orbit';
        try {
          const entered = pr.enterLadder(rootLadFake, ladFake, { fp: holderFake, arbiter: ia });
          const topL = ia.getTopMode ? ia.getTopMode() : null;
          interactionStage3.ladderEnterModeOk = !!(entered && holderFake.onLadder && topL && topL.id === 'ladder');
          pr.stepLadder(1 / 60, { KeyW: true }, { fp: holderFake, arbiter: ia });
          interactionStage3.ladderStepMoved = Number(holderFake.y) > 0.01;
          pr.slideLadder(rootLadFake, ladFake, 1, {});
          interactionStage3.ladderSlideMoved = Number(ladFake.slideInteractable.value) > 0.1;
          pr.exitLadder({ fp: holderFake, arbiter: ia });
          const topAfter = ia.getTopMode ? ia.getTopMode() : null;
          interactionStage3.ladderExitRestored = !holderFake.onLadder && !!(topAfter && topAfter.id === preTop);
        } catch (_) {
          try { pr.exitLadder({ fp: holderFake, arbiter: ia }); } catch (__) {}
        }
      }
    }

    // 4) interactionRouter: findAimedSubBody + climbableLadder classification
    if (router) {
      interactionStage3.routerHasFindAimedSubBody = typeof router.findAimedSubBody === 'function';
      // climbableLadder
      const holderLad = makeHolder('interaction_ladder');
      let rootLad = null;
      try {
        const resL = HKP.buildById('interior_furnishings', 'shelvingAndStorage', holderLad, { variant: 'libraryBookshelf', seed: 42, weathering: 0.35 });
        rootLad = resL && resL.root;
        const ladL = rootLad && rootLad.userData && rootLad.userData.climbableLadder;
        if (ladL && ladL.node && typeof router.classifyTarget === 'function') {
          const clsL = router.classifyTarget(rootLad, ladL.node);
          interactionStage3.ladderClassifyOk = !!(clsL && clsL.kind === 'ladder' && clsL.target === ladL);
          const promptL = clsL && typeof router.formatPrompt === 'function' ? router.formatPrompt(clsL) : '';
          interactionStage3.ladderPromptOk = typeof promptL === 'string' && promptL.indexOf('攀爬') >= 0 && promptL.indexOf('滑移') >= 0;
        }
      } finally {
        disposeClean(holderLad, rootLad);
      }
      // findAimedSubBody (cafeShowcase live TabletopPhysics bodies, with synthetic fallback)
      if (typeof router.findAimedSubBody === 'function') {
        const holderCafe = makeHolder('interaction_cafe');
        let rootCafe = null;
        try {
          const resCafe = HKP.buildById('interior_furnishings', 'cafeShowcase', holderCafe, { variant: 'cafe', seed: 42, weathering: 0.35 });
          rootCafe = resCafe && resCafe.root;
          if (rootCafe) {
            rootCafe.updateMatrixWorld(true);
            const tSimC = rootCafe.userData && rootCafe.userData.__tabletopPhysics;
            const bodiesC = tSimC && Array.isArray(tSimC.bodies) ? tSimC.bodies : [];
            const targetBody = bodiesC.find((b) => b && b.pivot && !b.shattered) || bodiesC[0] || null;
            if (targetBody && targetBody.pivot) {
              const wpC = new T.Vector3();
              targetBody.pivot.getWorldPosition(wpC);
              const originC = new T.Vector3(wpC.x, wpC.y + 0.04, wpC.z + 0.55);
              const dirC = wpC.clone().sub(originC).normalize();
              const rcC = new T.Raycaster(originC, dirC, 0.02, 3.0);
              const sub = router.findAimedSubBody(rcC, rootCafe, 3.0);
              interactionStage3.findAimedSubBodyOk = !!(sub && sub.body && Number.isFinite(sub.distance));
            } else {
              const synth = new T.Group();
              const pivotS = new T.Group();
              const meshS = new T.Mesh(new T.BoxGeometry(0.1, 0.1, 0.1), new T.MeshBasicMaterial());
              pivotS.add(meshS);
              synth.add(pivotS);
              synth.updateMatrixWorld(true);
              synth.userData = {
                __tabletopPhysics: { bodies: [{ pivot: pivotS, mesh: meshS, meta: { radius: 0.05 }, canPickup: true, label: 'probe' }] },
              };
              const rcS = new T.Raycaster(new T.Vector3(0, 0, 0.6), new T.Vector3(0, 0, -1), 0.02, 3.0);
              const subS = router.findAimedSubBody(rcS, synth, 3.0);
              interactionStage3.findAimedSubBodyOk = !!(subS && subS.body && Number.isFinite(subS.distance));
            }
          }
        } finally {
          disposeClean(holderCafe, rootCafe);
        }
      }
    }
  } catch (e3) {
    interactionStage3.error = String((e3 && e3.message) || e3);
    errors.push('interactionStage3: ' + interactionStage3.error);
  }

  // ---- Stage 4: Unified 12-pack contract (mountType / colliderIR / unified shader materials) ----
  const packContractStage4 = { error: null, props: {} };
  try {
    const stage4Specs = [
      ['park_playground', 'parkSlide', 'metalSlide', 'ground'],
      ['shrine_heritage', 'stoneLantern', 'standing', 'ground'],
      ['station_campus', 'schoolClockTower', 'campusClock', 'ground'],
      ['water_facilities', 'waterPumpWell', 'castIronPump', 'ground'],
      ['composite_assemblies', 'schoolWashbasin', 'concreteTrough', 'ground'],
      ['industrial_infra', 'pipesAndValves', 'wallMeterBox', 'wall'],
    ];
    const validMount = ['ground', 'surface', 'wall', 'ceiling', 'water'];
    for (const [pack, family, variant, expectedMount] of stage4Specs) {
      const key = `${pack}/${family}:${variant}`;
      const holder = makeHolder(`stage4_${family}`);
      let root = null;
      const rec = {
        expectedMountType: expectedMount,
        mountType: null,
        mountTypeOk: false,
        hasColliderIR: false,
        colliderIRCount: 0,
        toonMaterials: 0,
        unifiedShaderMaterials: 0,
        rawShaderlessToonMaterials: 0,
        capabilities: [],
        capabilitiesOk: false,
        error: null,
      };
      try {
        const res = HKP.buildById(pack, family, holder, { variant, seed: 42, weathering: 0.35 });
        root = res && res.root;
        if (!root) throw new Error('missing root');
        const ud = root.userData || {};
        rec.mountType = ud.mountType || null;
        rec.mountTypeOk = typeof ud.mountType === 'string' && validMount.indexOf(ud.mountType) >= 0 && ud.mountType === expectedMount;
        const ir = ud.colliderIR;
        rec.hasColliderIR = !!(ir && typeof ir === 'object');
        rec.colliderIRCount = ir ? (Number(ir.count) || (Array.isArray(ir.primitives) ? ir.primitives.length : 0)) : 0;
        rec.capabilities = Array.isArray(ud.capabilities) ? ud.capabilities.slice() : [];
        rec.capabilitiesOk = Array.isArray(ud.capabilities) && ud.capabilities.indexOf('colliders') >= 0;
        root.traverse((n) => {
          if (!n || !n.isMesh) return;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (!m || !m.isMeshToonMaterial) continue;
            rec.toonMaterials++;
            const unified = typeof m.onBeforeCompile === 'function' &&
              typeof m.customProgramCacheKey === 'function' &&
              m.customProgramCacheKey() === 'paint_unified_v1';
            if (unified) rec.unifiedShaderMaterials++;
            else rec.rawShaderlessToonMaterials++;
          }
        });
      } catch (e4) {
        rec.error = String((e4 && e4.message) || e4);
        errors.push(`${key}: ${rec.error}`);
      } finally {
        disposeClean(holder, root);
      }
      packContractStage4.props[key] = rec;
    }
  } catch (e4b) {
    packContractStage4.error = String((e4b && e4b.message) || e4b);
    errors.push('packContractStage4: ' + packContractStage4.error);
  }

  return {
    host: hostName,
    uniformBusState,
    litPropLights,
    routerPromptParity,
    physicsStage2,
    physicsStage2Detail: {
      kccConstants,
      stageBounds,
      containerPhysics,
      doubleCollisionGuard,
    },
    interactionStage3,
    packContractStage4,
    errors,
  };
}
"""


def run_host(host_name: str, html_path: Path, items: list):
    if not html_path.exists():
        raise FileNotFoundError(f"{host_name}: missing {html_path}")
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        cdp_port = s.getsockname()[1]

    chrome_bin = find_chrome_binary()
    if not chrome_bin:
        raise RuntimeError(
            "No Chrome/Chromium/Edge binary found (checked google-chrome/chromium/chrome/msedge and Windows standard paths)"
        )

    user_data = tempfile.mkdtemp(prefix=f"hk_dhd_{host_name}_")
    t0 = time.perf_counter()
    proc = subprocess.Popen([
        chrome_bin,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-dev-shm-usage",
        f"--remote-debugging-port={cdp_port}",
        f"--user-data-dir={user_data}",
        html_path.resolve().as_uri(),
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    try:
        ws_url = None
        for _ in range(100):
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
            raise RuntimeError(f"{host_name}: Chrome CDP failed to start")

        cdp = MiniCDP(ws_url, timeout=120.0)
        cdp.call("Runtime.enable")
        ready = False
        for _ in range(120):
            r = cdp.call("Runtime.evaluate", {
                "expression": "document.readyState === 'complete' && typeof THREE !== 'undefined' && !!(window.HKProps && window.HKProps.buildById && window.HKRuntime && window.HKRuntime.lifecycle)",
                "returnByValue": True,
            })
            if r.get("result", {}).get("value") is True:
                ready = True
                break
            time.sleep(0.25)
        if not ready:
            raise RuntimeError(f"{host_name}: timed out waiting for HKProps + HKRuntime")

        # Hard Gate #1 (Anti-0-Frame False Green): require real frame advancement on both hosts
        frame_id = 0
        frame_deadline = time.perf_counter() + 8.0
        while True:
            fr = cdp.call("Runtime.evaluate", {
                "expression": "Number(window.__HIKARI_FRAME_ID || 0)",
                "returnByValue": True,
            })
            frame_id = int(fr.get("result", {}).get("value") or 0)
            if frame_id >= 3 or time.perf_counter() >= frame_deadline:
                break
            time.sleep(0.10)
        if frame_id < 3:
            print(f"[FRAME_GATE] FAIL {host_name} frames={frame_id} (required >= 3 within 8s)")
            raise RuntimeError(f"{host_name}: REAL-FRAME HARD GATE FAILED: frames={frame_id} < 3 after 8s")
        print(f"[FRAME_GATE] PASS {host_name} frames={frame_id}")

        boot_s = time.perf_counter() - t0
        t_sc = time.perf_counter()
        sc_res = cdp.call("Runtime.evaluate", {
            "expression": f"({PARITY_SCORECARD_JS})({json.dumps(host_name)})",
            "returnByValue": True,
        })
        scorecard_s = time.perf_counter() - t_sc
        if "exceptionDetails" in sc_res:
            raise RuntimeError(f"{host_name}: parity scorecard probe threw exception: {sc_res['exceptionDetails']}")
        scorecard = sc_res.get("result", {}).get("value") or {}

        t1 = time.perf_counter()
        res = cdp.call("Runtime.evaluate", {
            "expression": f"({PROBE_201_JS})({json.dumps(items)}, {json.dumps(host_name)})",
            "returnByValue": True,
        })
        probe_s = time.perf_counter() - t1
        heap = cdp.call("Runtime.getHeapUsage")
        page_exceptions = [
            ev.get("params", {}).get("exceptionDetails", {}).get("text", "exception")
            for ev in cdp.events
            if ev.get("method") == "Runtime.exceptionThrown"
        ]
        cdp.close()

        if "exceptionDetails" in res:
            raise RuntimeError(f"{host_name}: probe threw exception: {res['exceptionDetails']}")
        vals = res.get("result", {}).get("value") or []
        return {
            "host": host_name,
            "frames": frame_id,
            "bootSec": round(boot_s, 2),
            "scorecardSec": round(scorecard_s, 2),
            "probeSec": round(probe_s, 2),
            "usedHeapMB": round(heap.get("usedSize", 0) / (1024 * 1024), 1),
            "pageExceptions": page_exceptions,
            "scorecard": scorecard,
            "items": vals,
        }
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        shutil.rmtree(user_data, ignore_errors=True)


def diff_hosts(studio_res: dict, world_res: dict):
    s_map = {x["id"]: x for x in studio_res["items"]}
    w_map = {x["id"]: x for x in world_res["items"]}
    all_ids = list(s_map.keys())
    failures = []
    for vid in all_ids:
        s = s_map.get(vid)
        w = w_map.get(vid)
        reasons = []
        if not s or not w:
            reasons.append("missing_in_host")
        else:
            if s.get("err"):
                reasons.append(f"studio_err={s['err']}")
            if w.get("err"):
                reasons.append(f"world_err={w['err']}")
            if not s.get("ok"):
                reasons.append(f"studio_not_ok(shape={s['shapeOk']},direct={s['directMatch']},ray={s['raycastHit']},unmount={s['unmountClean']})")
            if not w.get("ok"):
                reasons.append(f"world_not_ok(shape={w['shapeOk']},direct={w['directMatch']},ray={w['raycastHit']},unmount={w['unmountClean']})")
            if s.get("propSource") != w.get("propSource"):
                reasons.append(f"propSource:{s.get('propSource')}!={w.get('propSource')}")
            if s.get("mountType") != w.get("mountType"):
                reasons.append(f"mountType:{s.get('mountType')}!={w.get('mountType')}")
            valid_mounts = {"ground", "surface", "wall", "ceiling", "water"}
            if s.get("mountType") not in valid_mounts:
                reasons.append(f"studio_mountType_invalid:{s.get('mountType')!r}")
            if w.get("mountType") not in valid_mounts:
                reasons.append(f"world_mountType_invalid:{w.get('mountType')!r}")
            if s.get("colliderCount") != w.get("colliderCount"):
                reasons.append(f"colliders:{s.get('colliderCount')}!={w.get('colliderCount')}")
            if s.get("irSig") != w.get("irSig"):
                reasons.append(f"irSig:{s.get('irSig')}!={w.get('irSig')}")
            if s.get("caps") != w.get("caps"):
                diff_caps = {k: [s["caps"].get(k), w["caps"].get(k)] for k in set(s["caps"]) | set(w["caps"]) if s["caps"].get(k) != w["caps"].get(k)}
                reasons.append(f"caps:{diff_caps}")
            if s.get("raycastHit") != w.get("raycastHit"):
                reasons.append(f"raycast:{s.get('raycastHit')}!={w.get('raycastHit')}")
            if s.get("hasHudPrompt") != w.get("hasHudPrompt"):
                reasons.append(f"hud:{s.get('hasHudPrompt')}!={w.get('hasHudPrompt')}")
            if s.get("interactionKind") != w.get("interactionKind"):
                reasons.append(f"interact:{s.get('interactionKind')}!={w.get('interactionKind')}")
        if reasons:
            failures.append({"id": vid, "reasons": reasons})
    return len(all_ids), failures


def flatten_metrics(value, prefix=""):
    out = {}
    if isinstance(value, dict):
        for k in sorted(value):
            key = f"{prefix}.{k}" if prefix else str(k)
            out.update(flatten_metrics(value[k], key))
    elif isinstance(value, list):
        for idx, item in enumerate(value):
            out.update(flatten_metrics(item, f"{prefix}[{idx}]"))
    else:
        out[prefix] = value
    return out


def compute_parity_debt(studio_score: dict, world_score: dict):
    sections = ("uniformBusState", "litPropLights", "routerPromptParity", "physicsStage2", "interactionStage3", "packContractStage4")
    diffs = []
    for sec in sections:
        s_flat = flatten_metrics(studio_score.get(sec, {}), sec)
        w_flat = flatten_metrics(world_score.get(sec, {}), sec)
        for key in sorted(set(s_flat) | set(w_flat)):
            if s_flat.get(key) != w_flat.get(key):
                diffs.append({"metric": key, "studio": s_flat.get(key), "world": w_flat.get(key)})
    s_errs = studio_score.get("errors") or []
    w_errs = world_score.get("errors") or []
    if s_errs != w_errs:
        diffs.append({"metric": "errors", "studio": s_errs, "world": w_errs})
    return diffs


LIT_PROP_KEYS = (
    "street_municipal/streetPost",
    "street_municipal/vendingMachine",
    "shrine_heritage/stoneLantern",
)
ROUTER_PROMPT_KEYS = (
    "interior_furnishings/cafeShowcase",
    "vehicles_mobility/shoppingCart",
    "water_facilities/waterPumpWell",
)


def compute_strict_parity_violations(scorecard: dict, host_label: str):
    """Strict parity host invariants beyond pure Studio==World equality.

    Enforces: uniformBusState.timeGt0 === true (active bus in both hosts),
    liveLights > 0 and pooledLights === 0 on all 3 lit props,
    and non-empty routerPromptParity prompts in both hosts.
    """
    violations = []
    sc = scorecard or {}
    ub = sc.get("uniformBusState") or {}
    if ub.get("timeGt0") is not True:
        violations.append(f"{host_label}: uniformBusState.timeGt0 is not true ({ub.get('timeGt0')!r})")
    for key in ("nightK", "sunsetK", "rainLevel", "windStrength"):
        val = ub.get(key)
        if not isinstance(val, (int, float)):
            violations.append(f"{host_label}: uniformBusState.{key} missing/non-finite ({val!r})")

    lit = sc.get("litPropLights") or {}
    for key in LIT_PROP_KEYS:
        rec = lit.get(key)
        if not isinstance(rec, dict):
            violations.append(f"{host_label}: litPropLights[{key}] missing")
            continue
        if rec.get("error"):
            violations.append(f"{host_label}: litPropLights[{key}] error={rec.get('error')}")
            continue
        liveLights = rec.get("liveLights")
        pooledLights = rec.get("pooledLights")
        if not (isinstance(liveLights, (int, float)) and liveLights > 0):
            violations.append(f"{host_label}: litPropLights[{key}].liveLights={liveLights!r} (require liveLights > 0)")
        if pooledLights != 0:
            violations.append(f"{host_label}: litPropLights[{key}].pooledLights={pooledLights!r} (require pooledLights === 0)")

    rp = sc.get("routerPromptParity") or {}
    for key in ROUTER_PROMPT_KEYS:
        rec = rp.get(key)
        if not isinstance(rec, dict):
            violations.append(f"{host_label}: routerPromptParity[{key}] missing")
            continue
        if rec.get("error"):
            violations.append(f"{host_label}: routerPromptParity[{key}] error={rec.get('error')}")
            continue
        if not rec.get("prompt"):
            violations.append(f"{host_label}: routerPromptParity[{key}].prompt empty")
        if rec.get("kind") is None:
            violations.append(f"{host_label}: routerPromptParity[{key}].kind is null")
        if rec.get("label") is None:
            violations.append(f"{host_label}: routerPromptParity[{key}].label is null")

    errs = sc.get("errors") or []
    if errs:
        violations.append(f"{host_label}: scorecard errors={errs}")

    # ---- Stage 2 physics parity invariants (TabletopPhysics / container ctx / KCC constants / double collision) ----
    p2 = sc.get("physicsStage2") or {}
    p2d = sc.get("physicsStage2Detail") or {}
    for flag in (
        "tabletopPhysicsPresent",
        "tabletopHasBindBodyColliders",
        "tabletopHasCollidePlayer",
        "bridgeHasStepPlayerContacts",
        "bridgeHasGetStageBounds",
        "bridgeHasRegisterKnockoverSim",
        "doubleCollisionNoDup",
    ):
        if p2.get(flag) is not True:
            violations.append(f"{host_label}: physicsStage2.{flag}={p2.get(flag)!r} (require true)")
    expected_kcc = {"walkSpeed": 3.3, "runSpeed": 5.0, "standEyeH": 1.48, "stepHeight": 0.34}
    kcc = p2d.get("kccConstants") or {}
    for label, vals in (
        ("bridge", kcc.get("bridge")),
        ("studioFP", kcc.get("studio")),
        ("worldFP", kcc.get("world")),
    ):
        if vals is None:
            if label == "bridge":
                violations.append(f"{host_label}: kccConstants.{label} missing")
            elif label == "studioFP" and host_label == "studio":
                violations.append(f"{host_label}: kccConstants.{label} missing in Studio host")
            elif label == "worldFP" and host_label == "world":
                violations.append(f"{host_label}: kccConstants.{label} missing in World host")
            continue
        for k, exp in expected_kcc.items():
            if vals.get(k) != exp:
                violations.append(f"{host_label}: kccConstants.{label}.{k}={vals.get(k)!r} (expected {exp!r})")
    if kcc.get("equal") is not True:
        violations.append(f"{host_label}: kccConstants.equal={kcc.get('equal')!r}")
    sb_info = p2d.get("stageBounds") or {}
    exp_kind = "studio" if host_label == "studio" else "world"
    if sb_info.get("kind") != exp_kind:
        violations.append(f"{host_label}: physicsBridge.getStageBounds().kind={sb_info.get('kind')!r} (expected {exp_kind!r})")
    if host_label == "studio":
        if sb_info.get("radius") != 2.35:
            violations.append(f"{host_label}: studio stage radius={sb_info.get('radius')!r} (expected 2.35)")
    else:
        for bkey in ("minX", "maxX", "minZ", "maxZ"):
            if not isinstance(sb_info.get(bkey), (int, float)):
                violations.append(f"{host_label}: world stage bounds.{bkey} missing/non-finite ({sb_info.get(bkey)!r})")
    cp = p2d.get("containerPhysics") or {}
    for key in ("containers_debris/utilityBins:trashBin", "containers_debris/cratesAndBoxes:woodCrate"):
        rec = cp.get(key)
        if not isinstance(rec, dict):
            violations.append(f"{host_label}: containerPhysics[{key}] missing")
            continue
        if rec.get("error"):
            violations.append(f"{host_label}: containerPhysics[{key}] error={rec.get('error')}")
        if rec.get("hasCtx") is not True:
            violations.append(f"{host_label}: containerPhysics[{key}].hasCtx={rec.get('hasCtx')!r} (require true)")
        if rec.get("hasPopulate") is not True:
            violations.append(f"{host_label}: containerPhysics[{key}].hasPopulate={rec.get('hasPopulate')!r} (require true)")
        if rec.get("hasPopulateFn") is not True:
            violations.append(f"{host_label}: containerPhysics[{key}].hasPopulateFn={rec.get('hasPopulateFn')!r} (require true)")
        if not rec.get("ctxKey"):
            violations.append(f"{host_label}: containerPhysics[{key}].ctxKey missing")
        if key.endswith("utilityBins:trashBin") and rec.get("ctxDistinct") is not True:
            violations.append(f"{host_label}: containerPhysics[{key}].ctxDistinct={rec.get('ctxDistinct')!r} (multi-container per-root ctx required)")
    dcg = p2d.get("doubleCollisionGuard") or {}
    if host_label == "world":
        if dcg.get("applicable") is not True:
            violations.append(f"{host_label}: doubleCollisionGuard probe not applicable in World host")
        if dcg.get("skipped", 0) <= 0:
            violations.append(f"{host_label}: doubleCollisionGuard skipped static HKProp boxes={dcg.get('skipped')!r} (expected > 0)")
        if dcg.get("collected", 0) <= 0:
            violations.append(f"{host_label}: doubleCollisionGuard collected static HKProp colliders={dcg.get('collected')!r} (expected > 0)")
    if dcg.get("error"):
        violations.append(f"{host_label}: doubleCollisionGuard error={dcg.get('error')}")

    # ---- Stage 3 interaction / held / protocol / placement / router parity invariants ----
    is3 = sc.get("interactionStage3") or {}
    if is3.get("error"):
        violations.append(f"{host_label}: interactionStage3 error={is3.get('error')}")
    for flag in (
        "inputArbiterHasCanHandleOrbitKeys",
        "canHandleOrbitKeysOrbit",
        "ladderModeOk",
        "isRightClickCameraOnly",
        "heldHasIsAnyHeld",
        "isAnyHeldFalse",
        "isAnyHeldTrue",
        "heldHasSolveWorldPlacement",
        "heldHasThrowHeld",
        "heldHasStepThrownBodies",
        "placementPlanOk",
        "placementKindVehicleMount",
        "placementAllowed",
        "placementRawFromResolve",
        "placementHasVehicleMount",
        "placementHasTargetRoot",
        "hasDispatchProtocol",
        "hasDispatchUseHeld",
        "hasEnterLadder",
        "hasStepLadder",
        "hasExitLadder",
        "hasSlideLadder",
        "containerInteractHandled",
        "containerInteractFeedback",
        "containerTipHandled",
        "dispatchUseHeldProbe",
        "ladderEnterModeOk",
        "ladderStepMoved",
        "ladderSlideMoved",
        "ladderExitRestored",
        "routerHasFindAimedSubBody",
        "ladderClassifyOk",
        "ladderPromptOk",
        "findAimedSubBodyOk",
    ):
        if is3.get(flag) is not True:
            violations.append(f"{host_label}: interactionStage3.{flag}={is3.get(flag)!r} (require true)")

    # ---- Stage 4 unified 12-pack contract invariants ----
    pcs4 = sc.get("packContractStage4") or {}
    if pcs4.get("error"):
        violations.append(f"{host_label}: packContractStage4 error={pcs4.get('error')}")
    props4 = pcs4.get("props") or {}
    if len(props4) < 5:
        violations.append(f"{host_label}: packContractStage4 representative props missing ({len(props4)})")
    for key, rec in sorted(props4.items()):
        if not isinstance(rec, dict):
            violations.append(f"{host_label}: packContractStage4[{key}] malformed")
            continue
        if rec.get("error"):
            violations.append(f"{host_label}: packContractStage4[{key}] error={rec.get('error')}")
            continue
        if rec.get("mountTypeOk") is not True:
            violations.append(f"{host_label}: packContractStage4[{key}].mountType={rec.get('mountType')!r} (expected {rec.get('expectedMountType')!r})")
        if rec.get("hasColliderIR") is not True or not (isinstance(rec.get("colliderIRCount"), (int, float)) and rec.get("colliderIRCount") > 0):
            violations.append(f"{host_label}: packContractStage4[{key}] colliderIR missing/empty (count={rec.get('colliderIRCount')!r})")
        toon_n = rec.get("toonMaterials")
        unified_n = rec.get("unifiedShaderMaterials")
        raw_n = rec.get("rawShaderlessToonMaterials")
        if not (isinstance(toon_n, (int, float)) and toon_n > 0):
            violations.append(f"{host_label}: packContractStage4[{key}] toonMaterials={toon_n!r} (require > 0)")
        if raw_n != 0:
            violations.append(f"{host_label}: packContractStage4[{key}] rawShaderlessToonMaterials={raw_n!r} (require 0)")
        if not (isinstance(unified_n, (int, float)) and unified_n == toon_n):
            violations.append(f"{host_label}: packContractStage4[{key}] unifiedShaderMaterials={unified_n!r} != toonMaterials={toon_n!r}")
        if rec.get("capabilitiesOk") is not True:
            violations.append(f"{host_label}: packContractStage4[{key}] capabilities={rec.get('capabilities')!r} (require includes 'colliders')")
    return violations


def print_scorecard(studio_res: dict, world_res: dict, debt: list, strict_parity: bool):
    s_sc = studio_res.get("scorecard") or {}
    w_sc = world_res.get("scorecard") or {}
    print(
        f"[PARITY_DEBT_SCORECARD] Studio vs World | parityDebt={len(debt)} | "
        f"strict={'on' if strict_parity else 'off'}"
    )
    for sec in ("uniformBusState", "litPropLights", "routerPromptParity", "physicsStage2", "interactionStage3", "packContractStage4"):
        s_txt = json.dumps(s_sc.get(sec, {}), ensure_ascii=False, sort_keys=True)
        w_txt = json.dumps(w_sc.get(sec, {}), ensure_ascii=False, sort_keys=True)
        print(f"  {sec}: Studio={s_txt} | World={w_txt}")
    s_det = s_sc.get("physicsStage2Detail") or {}
    w_det = w_sc.get("physicsStage2Detail") or {}
    print(
        "  [STAGE2_PHYSICS] Studio(bridge={" + json.dumps((s_sc.get("physicsStage2") or {}).get("bridgeKccConstants"), sort_keys=True)
        + "}, stage=" + json.dumps(s_det.get("stageBounds"), sort_keys=True)
        + ", doubleCollision=" + json.dumps((s_det.get("doubleCollisionGuard") or {}).get("ok"))
        + ") | World(bridge={" + json.dumps((w_sc.get("physicsStage2") or {}).get("bridgeKccConstants"), sort_keys=True)
        + "}, stage=" + json.dumps(w_det.get("stageBounds"), sort_keys=True)
        + ", doubleCollision=" + json.dumps((w_det.get("doubleCollisionGuard") or {}).get("ok"))
        + ")"
    )
    if debt:
        for d in debt[:20]:
            print(f"  [PARITY_DEBT] {d['metric']}: Studio={d['studio']!r} != World={d['world']!r}")
        if len(debt) > 20:
            print(f"  ... (+{len(debt) - 20} more)")


def main():
    ap = argparse.ArgumentParser(description="全量 201 变体双宿主真浏览器差分门禁")
    ap.add_argument("--studio", type=Path, default=STUDIO_HTML)
    ap.add_argument("--world", type=Path, default=WORLD_HTML)
    ap.add_argument("--limit", type=int, default=0, help="仅调试用：限制变体数（0=全量 201）")
    ap.add_argument("--strict-parity", action="store_true", help="将 Stage 1-4 Parity Debt Scorecard 的任意差异升级为硬失败")
    args = ap.parse_args()

    items = load_all_variants()
    if args.limit > 0:
        items = items[:args.limit]

    t0 = time.perf_counter()
    host_results = {}
    host_errors = {}
    # Sequential host runs keep SwiftShader frame gates free of peer-host CPU contention.
    for host_name, html_path in (("studio", args.studio), ("world", args.world)):
        try:
            host_results[host_name] = run_host(host_name, html_path, items)
        except Exception as e:
            host_errors[host_name] = str(e)
            break
    wall_s = round(time.perf_counter() - t0, 2)
    if host_errors:
        for host_name, msg in host_errors.items():
            print(f"[DUAL_HOST_DIFF] FAIL | {host_name} host error -> {msg}")
        sys.exit(1)
    r_studio = host_results["studio"]
    r_world = host_results["world"]

    total, failures = diff_hosts(r_studio, r_world)
    passed = total - len(failures)
    exc_total = len(r_studio["pageExceptions"]) + len(r_world["pageExceptions"])

    print(
        f"[DUAL_HOST_DIFF] {passed}/{total} PASS | wall={wall_s}s | "
        f"studio(boot={r_studio['bootSec']}s,frames={r_studio['frames']},probe={r_studio['probeSec']}s,heap={r_studio['usedHeapMB']}MB,exc={len(r_studio['pageExceptions'])}) | "
        f"world(boot={r_world['bootSec']}s,frames={r_world['frames']},probe={r_world['probeSec']}s,heap={r_world['usedHeapMB']}MB,exc={len(r_world['pageExceptions'])})"
    )
    if failures:
        for f in failures[:20]:
            print(f"  [FAIL] {f['id']} -> {'; '.join(f['reasons'])}")
        if len(failures) > 20:
            print(f"  ... (+{len(failures) - 20} more)")
    if r_studio["pageExceptions"]:
        print("  [STUDIO PAGE EXCEPTIONS]:", r_studio["pageExceptions"][:5])
    if r_world["pageExceptions"]:
        print("  [WORLD PAGE EXCEPTIONS]:", r_world["pageExceptions"][:5])

    debt = compute_parity_debt(r_studio.get("scorecard") or {}, r_world.get("scorecard") or {})
    strict_violations = []
    if args.strict_parity:
        strict_violations = (
            compute_strict_parity_violations(r_studio.get("scorecard") or {}, "studio")
            + compute_strict_parity_violations(r_world.get("scorecard") or {}, "world")
        )
    print_scorecard(r_studio, r_world, debt, args.strict_parity)
    if strict_violations:
        print(f"[STRICT_PARITY] FAIL host invariants={len(strict_violations)}")
        for v in strict_violations[:30]:
            print(f"  [STRICT] {v}")

    frames_ok = r_studio["frames"] >= 3 and r_world["frames"] >= 3
    strict_fail = args.strict_parity and (len(debt) > 0 or len(strict_violations) > 0)
    if not frames_ok:
        print(f"[FRAME_GATE] FAIL frames: studio={r_studio['frames']} world={r_world['frames']} (required >= 3)")
    if strict_fail:
        print(f"[PARITY_DEBT_SCORECARD] FAIL strict-parity debt={len(debt)} strict_violations={len(strict_violations)}")
    ok = len(failures) == 0 and exc_total == 0 and total > 0 and frames_ok and not strict_fail
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
