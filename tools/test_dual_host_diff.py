#!/usr/bin/env python3
"""
tools/test_dual_host_diff.py — 全量 201 变体双宿主（Prop Studio vs 主世界宿主壳）真浏览器差分门禁
====================================================================================================
Clean 5-layer static overview kernel parity gate (ZERO FP / ZERO rigid-body physics).

从 core/props/manifest.json 自动枚举全部 12 包 / 66 族 / 201 变体，依次在无头 Chrome 中启动：
  1. Prop Studio: dist/prop_studio_all.html (12/12 packs)
  2. Main World Host Sandbox: dist/world_host_sandbox.html (100% 相同主世界静态概览运行时 + 12/12 packs)
对全部 201 个变体逐一执行双宿主差分验证：
  [1] 实例化（buildById + buildXxx 零分叉、标准返回形态、0 报错）
  [2] 能力契约（propSource / colliders / colliderIR / interactables / electronic / seatSpec /
      hkPortable / __vehiclePhysics / __tabletopPhysics / __containerPhysics / __swingPhysics）
  [3] 精确可视网格数量 + 碰撞 IR 签名（meshCount / primitive 数量与图元形状分布 100% 一致）
  [4] 材质统一（所有 MeshToonMaterial 必须走 paint_unified_v1，rawShaderlessToonMaterials === 0）
  [5] 射线命中（场景挂载后 Raycaster 命中一致性）
  [6] 交互状态迁移（机械/电子交互触发无报错且状态迁移一致）
  [7] 卸载清理（disposeProp 后 HKRuntime.lifecycle 登记计数回归基线、0 泄漏）
另执行 Clean Overview 记分卡差分（parityDebt 必须为 0）：
  - uniformBusState（时间/天气/风 uniform 总线）
  - litPropLights（3 个代表通电资产实机灯光数与零灯池剥离）
  - lightingGovernor（HKLightBudgetGovernor 6 盏动态灯预算 / decay 门禁 / 滞回限幅）
  - overviewInteractStage（HKOverviewInteract 全局点击分类 + 平滑多帧 tween 0<mid<1 -> end===1）
  - packContractStage4（mountType / colliderIR / 统一 toon 材质）
  - ZERO FP globals（FPController === undefined）
--strict-parity 要求 201/201 全过且 parityDebt=0。
"""
import argparse
import base64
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
    """Minimal stdlib-only CDP WebSocket client."""

    def __init__(self, ws_url: str, timeout: float = 120.0):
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
      meshCount: 0,
      colliderCount: 0,
      irSig: 'none',
      toonMaterials: 0,
      unifiedShaderMaterials: 0,
      customShaderMaterials: 0,
      rawShaderlessToonMaterials: 0,
      caps: {},
      raycastHit: false,
      hasHudPrompt: false,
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

      // 2) Visual mesh census + unified toon material contract
      if (root) {
        root.traverse((n) => {
          if (!n) return;
          if (n.isMesh) rec.meshCount++;
          if (!n.isMesh) return;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (!m || !m.isMeshToonMaterial) continue;
            rec.toonMaterials++;
            const ownHook = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
            const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
            let progKey = '';
            try { progKey = typeof m.customProgramCacheKey === 'function' ? String(m.customProgramCacheKey()) : ''; } catch (_e) {}
            const unified = ownHook && ownKey && progKey === 'paint_unified_v1';
            const customShader = ownHook && ownKey && !unified;
            if (unified) rec.unifiedShaderMaterials++;
            else if (customShader) rec.customShaderMaterials++;
            else rec.rawShaderlessToonMaterials++;
          }
        });
      }

      // 3) Capability contract snapshot (host-agnostic canonical capabilities)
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

      // 4) Verify buildXxx direct call matches buildById on same host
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

      // 5) Raycast hit check against mounted prop geometry (aim at first visible solid mesh center)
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

      // 6) HUD prompt availability check (canonical capability-driven)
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

      // 7) Interaction state transition check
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

      // 8) Unmount & cleanup check (0 leaked lifecycle entries)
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

      rec.ok = rec.shapeOk && rec.directMatch && rec.caps.electronicSynced && rec.raycastHit &&
        rec.unmountClean && rec.meshCount > 0 && rec.rawShaderlessToonMaterials === 0;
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


SCORECARD_JS = r"""
(hostName, expectedMode) => {
  const T = THREE;
  const HKP = window.HKProps;
  const rt = window.HKRuntime || {};
  const lc = rt.lifecycle || null;
  const bus = rt.uniformBus || null;
  const targetScene = (typeof scene !== 'undefined' && scene && scene.isObject3D)
    ? scene
    : ((window.__hkStudio && window.__hkStudio.scene) || new T.Group());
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

  // ---- Lit prop lights parity (all three representative lit props) ----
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

  // ---- HKLightBudgetGovernor deterministic 6-light budget / decay / hysteresis probe ----
  const lightingGovernor = {
    present: false,
    hasRegisterLight: false,
    hasTick: false,
    hasGetStats: false,
    modeOk: false,
    maxActiveBudget: null,
    probeActiveCount: null,
    probeLocalLights: null,
    probeNearestRamped: false,
    probeCulledZero: false,
    probeRectAreaLights: null,
    probeLowDecayLights: null,
    probeAllDecayOk: false,
    error: null,
  };
  try {
    const gov = window.HKLightBudgetGovernor;
    lightingGovernor.present = !!gov;
    if (gov) {
      lightingGovernor.hasRegisterLight = typeof gov.registerLight === 'function';
      lightingGovernor.hasTick = typeof gov.tick === 'function';
      lightingGovernor.hasGetStats = typeof gov.getStats === 'function';
      const initialStats = typeof gov.getStats === 'function' ? gov.getStats() : {};
      lightingGovernor.modeOk = initialStats.mode === expectedMode;
      const probeScene = new T.Scene();
      const probeLights = [];
      for (let i = 0; i < 8; i++) {
        const pl = new T.PointLight(0xffcf78, 5.8, 6.0, 2.0);
        pl.position.set(2 + i * 1.2, 1.5, 0);
        probeScene.add(pl);
        probeLights.push(pl);
      }
      const probeFlash = new T.SpotLight(0xfff3d4, 2.0, 18, Math.PI * 0.25, 0.7, 2.0);
      probeFlash.name = 'parityProbeFlashlight';
      probeFlash.position.set(0, 1.5, 0);
      probeScene.add(probeFlash);
      if (typeof gov.collectLocalLights === 'function') gov.collectLocalLights(probeScene);
      for (let f = 0; f < 30; f++) gov.tick(0.1, null, { origin: { x: 0, y: 1.6, z: 0 } });
      const stats = gov.getStats();
      lightingGovernor.maxActiveBudget = stats.maxActiveBudget != null ? stats.maxActiveBudget : stats.maxActive;
      lightingGovernor.probeActiveCount = stats.activeCount != null ? stats.activeCount : stats.activeLocalLights;
      lightingGovernor.probeLocalLights = stats.totalLocalLights;
      lightingGovernor.probeNearestRamped = probeLights[0].intensity > 4.0;
      lightingGovernor.probeCulledZero = probeLights[7].intensity < 0.01;
      lightingGovernor.probeRectAreaLights = stats.rectAreaLights;
      lightingGovernor.probeLowDecayLights = stats.lowDecayLights;
      lightingGovernor.probeAllDecayOk = probeLights.every((l) => l.decay >= 1.5) && probeFlash.decay >= 1.5;
      // Restore the live scene's light set after the isolated probe.
      const realScene = (typeof scene !== 'undefined' && scene && scene.isObject3D)
        ? scene
        : (window.scene || (window.__hkStudio && window.__hkStudio.scene) || null);
      if (realScene && typeof gov.collectLocalLights === 'function') gov.collectLocalLights(realScene);
    }
  } catch (e) {
    lightingGovernor.error = String((e && e.message) || e);
    errors.push(`lightingGovernor: ${lightingGovernor.error}`);
  }

  // ---- HKOverviewInteract global click classification + smooth multi-frame tween ----
  const overviewInteractStage = {
    present: false,
    hasAnimate: false,
    hasTick: false,
    hasClassify: false,
    hasPerform: false,
    phoneBoothDoor: null,
    valveAssemblyWheel: null,
    overallOk: false,
    error: null,
  };
  const runClickTweenProbe = (pack, family, variant, interactableId, seed) => {
    const holder = makeHolder(`interact_${family}`);
    let root = null;
    const rec = { kind: null, id: null, start: null, mid: null, end: null, midInRange: false, endOne: false, error: null };
    try {
      const res = HKP.buildById(pack, family, holder, { variant, seed, weathering: 0.35 });
      root = res && res.root;
      if (!root) throw new Error('missing root');
      const its = (root.userData && Array.isArray(root.userData.interactables)) ? root.userData.interactables : [];
      const it = its.find((x) => x && x.id === interactableId && typeof x.setValue === 'function');
      if (!it) throw new Error(`missing interactable ${interactableId}`);
      const node = it.node || it.pivot || it.mesh || it.target || root;
      const OI = window.HKOverviewInteract;
      if (!OI) throw new Error('missing HKOverviewInteract');
      const cls = OI.classifyHit(node);
      rec.kind = cls && cls.kind != null ? cls.kind : null;
      rec.id = (cls && cls.target && cls.target.id) || null;
      if (!cls || cls.kind !== 'mechanical' || cls.target !== it) {
        throw new Error(`classifyHit failed (kind=${rec.kind}, id=${rec.id})`);
      }
      rec.start = toNum(it.value != null ? it.value : 0, 6);
      const acted = OI._performClassified(cls, node, null);
      if (!acted) throw new Error('_performClassified returned false');
      OI.tick(0.05);
      rec.mid = toNum(it.value, 6);
      for (let f = 0; f < 20; f++) OI.tick(0.05);
      rec.end = toNum(it.value, 6);
      rec.midInRange = (rec.mid > 0.0005 && rec.mid < 0.9995);
      rec.endOne = Math.abs(Number(rec.end) - 1.0) < 1e-3;
    } catch (e) {
      rec.error = String((e && e.message) || e);
      errors.push(`overviewInteract:${family}:${interactableId}: ${rec.error}`);
    } finally {
      disposeClean(holder, root);
    }
    return rec;
  };
  try {
    const OI = window.HKOverviewInteract;
    overviewInteractStage.present = !!OI;
    if (OI) {
      overviewInteractStage.hasAnimate = typeof OI.animateInteractable === 'function';
      overviewInteractStage.hasTick = typeof OI.tick === 'function';
      overviewInteractStage.hasClassify = typeof OI.classifyHit === 'function';
      overviewInteractStage.hasPerform = typeof OI._performClassified === 'function';
      overviewInteractStage.phoneBoothDoor = runClickTweenProbe('street_municipal', 'phoneBooth', 'greenGlass', 'door', 42);
      overviewInteractStage.valveAssemblyWheel = runClickTweenProbe('industrial_infra', 'pipesAndValves', 'valveAssembly', 'valveWheel', 42);
      const p = overviewInteractStage.phoneBoothDoor;
      const v = overviewInteractStage.valveAssemblyWheel;
      overviewInteractStage.overallOk = !!(
        overviewInteractStage.hasAnimate && overviewInteractStage.hasTick &&
        overviewInteractStage.hasClassify && overviewInteractStage.hasPerform &&
        p && p.kind === 'mechanical' && p.id === 'door' && p.midInRange && p.endOne && !p.error &&
        v && v.kind === 'mechanical' && v.id === 'valveWheel' && v.midInRange && v.endOne && !v.error
      );
    }
  } catch (e) {
    overviewInteractStage.error = String((e && e.message) || e);
    errors.push(`overviewInteractStage: ${overviewInteractStage.error}`);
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
        hasColliders: false,
        colliderCount: 0,
        meshCount: 0,
        toonMaterials: 0,
        unifiedShaderMaterials: 0,
        customShaderMaterials: 0,
        rawShaderlessToonMaterials: 0,
        error: null,
      };
      try {
        const res = HKP.buildById(pack, family, holder, { variant, seed: 42, weathering: 0.35 });
        root = res && res.root;
        if (!root) throw new Error('missing root');
        const ud = root.userData || {};
        rec.mountType = ud.mountType || null;
        rec.mountTypeOk = typeof ud.mountType === 'string' && validMount.indexOf(ud.mountType) >= 0 && ud.mountType === expectedMount;
        rec.hasColliders = Array.isArray(ud.colliders) && ud.colliders.length > 0;
        rec.colliderCount = Array.isArray(ud.colliders) ? ud.colliders.length : 0;
        root.traverse((n) => {
          if (!n || !n.isMesh) return;
          rec.meshCount++;
          const mats = Array.isArray(n.material) ? n.material : [n.material];
          for (const m of mats) {
            if (!m || !m.isMeshToonMaterial) continue;
            rec.toonMaterials++;
            const ownHook = Object.prototype.hasOwnProperty.call(m, 'onBeforeCompile');
            const ownKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
            let progKey = '';
            try { progKey = typeof m.customProgramCacheKey === 'function' ? String(m.customProgramCacheKey()) : ''; } catch (_e) {}
            const unified = ownHook && ownKey && progKey === 'paint_unified_v1';
            const customShader = ownHook && ownKey && !unified;
            if (unified) rec.unifiedShaderMaterials++;
            else if (customShader) rec.customShaderMaterials++;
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

  // ---- Zero FP globals check (clean static overview kernel) ----
  const hostChecks = {
    FPControllerUndefined: (typeof FPController === 'undefined') && (typeof window.FPController === 'undefined'),
    worldUnifierAbsent: typeof window.HKWorldUnifier === 'undefined',
    overviewInteractPresent: !!window.HKOverviewInteract && !!rt.overviewInteract,
    lightGovernorPresent: !!window.HKLightBudgetGovernor,
    colliderRegistryPresent: !!window.HKColliderRegistry,
  };

  return {
    host: hostName,
    uniformBusState,
    litPropLights,
    lightingGovernor,
    overviewInteractStage,
    packContractStage4,
    hostChecks,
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

        cdp = MiniCDP(ws_url, timeout=180.0)
        cdp.call("Runtime.enable")
        ready = False
        for _ in range(120):
            r = cdp.call("Runtime.evaluate", {
                "expression": "document.readyState === 'complete' && typeof THREE !== 'undefined' && !!(window.HKProps && window.HKProps.buildById && window.HKRuntime && window.HKRuntime.lifecycle && window.HKOverviewInteract && window.HKLightBudgetGovernor)",
                "returnByValue": True,
            })
            if r.get("result", {}).get("value") is True:
                ready = True
                break
            time.sleep(0.25)
        if not ready:
            raise RuntimeError(f"{host_name}: timed out waiting for HKProps + HKRuntime + clean overview kernel")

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
        expected_mode = "studio" if host_name == "studio" else "world"
        t_sc = time.perf_counter()
        sc_res = cdp.call("Runtime.evaluate", {
            "expression": f"({SCORECARD_JS})({json.dumps(host_name)}, {json.dumps(expected_mode)})",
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
                reasons.append(
                    f"studio_not_ok(shape={s['shapeOk']},direct={s['directMatch']},ray={s['raycastHit']},"
                    f"unmount={s['unmountClean']},meshes={s.get('meshCount')},rawToon={s.get('rawShaderlessToonMaterials')})"
                )
            if not w.get("ok"):
                reasons.append(
                    f"world_not_ok(shape={w['shapeOk']},direct={w['directMatch']},ray={w['raycastHit']},"
                    f"unmount={w['unmountClean']},meshes={w.get('meshCount')},rawToon={w.get('rawShaderlessToonMaterials')})"
                )
            if s.get("propSource") != w.get("propSource"):
                reasons.append(f"propSource:{s.get('propSource')}!={w.get('propSource')}")
            if s.get("mountType") != w.get("mountType"):
                reasons.append(f"mountType:{s.get('mountType')}!={w.get('mountType')}")
            valid_mounts = {"ground", "surface", "wall", "ceiling", "water"}
            if s.get("mountType") not in valid_mounts:
                reasons.append(f"studio_mountType_invalid:{s.get('mountType')!r}")
            if w.get("mountType") not in valid_mounts:
                reasons.append(f"world_mountType_invalid:{w.get('mountType')!r}")
            if s.get("meshCount") != w.get("meshCount"):
                reasons.append(f"meshCount:{s.get('meshCount')}!={w.get('meshCount')}")
            if s.get("colliderCount") != w.get("colliderCount"):
                reasons.append(f"colliders:{s.get('colliderCount')}!={w.get('colliderCount')}")
            if s.get("irSig") != w.get("irSig"):
                reasons.append(f"irSig:{s.get('irSig')}!={w.get('irSig')}")
            if s.get("toonMaterials") != w.get("toonMaterials"):
                reasons.append(f"toonMaterials:{s.get('toonMaterials')}!={w.get('toonMaterials')}")
            if s.get("unifiedShaderMaterials") != w.get("unifiedShaderMaterials"):
                reasons.append(f"unifiedShaderMaterials:{s.get('unifiedShaderMaterials')}!={w.get('unifiedShaderMaterials')}")
            if s.get("customShaderMaterials") != w.get("customShaderMaterials"):
                reasons.append(f"customShaderMaterials:{s.get('customShaderMaterials')}!={w.get('customShaderMaterials')}")
            if s.get("rawShaderlessToonMaterials") != w.get("rawShaderlessToonMaterials"):
                reasons.append(f"rawShaderlessToonMaterials:{s.get('rawShaderlessToonMaterials')}!={w.get('rawShaderlessToonMaterials')}")
            if s.get("rawShaderlessToonMaterials") != 0:
                reasons.append(f"studio_rawShaderlessToonMaterials={s.get('rawShaderlessToonMaterials')} (require 0)")
            if w.get("rawShaderlessToonMaterials") != 0:
                reasons.append(f"world_rawShaderlessToonMaterials={w.get('rawShaderlessToonMaterials')} (require 0)")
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


def summarize_items(res: dict):
    items = res.get("items") or []
    return {
        "variants": len(items),
        "meshes": sum(int(x.get("meshCount") or 0) for x in items),
        "colliders": sum(int(x.get("colliderCount") or 0) for x in items),
        "toonMaterials": sum(int(x.get("toonMaterials") or 0) for x in items),
        "unifiedShaderMaterials": sum(int(x.get("unifiedShaderMaterials") or 0) for x in items),
        "customShaderMaterials": sum(int(x.get("customShaderMaterials") or 0) for x in items),
        "rawShaderlessToonMaterials": sum(int(x.get("rawShaderlessToonMaterials") or 0) for x in items),
        "failed": sum(1 for x in items if not x.get("ok")),
    }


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


PARITY_SECTIONS = (
    "uniformBusState",
    "litPropLights",
    "lightingGovernor",
    "overviewInteractStage",
    "packContractStage4",
)


def compute_parity_debt(studio_score: dict, world_score: dict):
    diffs = []
    for sec in PARITY_SECTIONS:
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


def compute_strict_parity_violations(scorecard: dict, host_label: str):
    """Strict host invariants beyond pure Studio==World equality (clean static overview kernel)."""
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

    lg = sc.get("lightingGovernor") or {}
    if lg.get("error"):
        violations.append(f"{host_label}: lightingGovernor error={lg.get('error')}")
    for flag in ("present", "hasRegisterLight", "hasTick", "hasGetStats", "modeOk",
                 "probeNearestRamped", "probeCulledZero", "probeAllDecayOk"):
        if lg.get(flag) is not True:
            violations.append(f"{host_label}: lightingGovernor.{flag}={lg.get(flag)!r} (require true)")
    if lg.get("maxActiveBudget") != 6:
        violations.append(f"{host_label}: lightingGovernor.maxActiveBudget={lg.get('maxActiveBudget')!r} (expected 6)")
    if not (isinstance(lg.get("probeActiveCount"), (int, float)) and 1 <= lg.get("probeActiveCount") <= 6):
        violations.append(f"{host_label}: lightingGovernor.probeActiveCount={lg.get('probeActiveCount')!r} (expected 1..6)")
    if lg.get("probeLocalLights") != 9:
        violations.append(f"{host_label}: lightingGovernor.probeLocalLights={lg.get('probeLocalLights')!r} (expected 9 incl. flashlight)")
    if lg.get("probeRectAreaLights") != 0:
        violations.append(f"{host_label}: lightingGovernor.probeRectAreaLights={lg.get('probeRectAreaLights')!r} (expected 0)")
    if lg.get("probeLowDecayLights") != 0:
        violations.append(f"{host_label}: lightingGovernor.probeLowDecayLights={lg.get('probeLowDecayLights')!r} (expected 0)")

    oi = sc.get("overviewInteractStage") or {}
    if oi.get("error"):
        violations.append(f"{host_label}: overviewInteractStage error={oi.get('error')}")
    for flag in ("present", "hasAnimate", "hasTick", "hasClassify", "hasPerform", "overallOk"):
        if oi.get(flag) is not True:
            violations.append(f"{host_label}: overviewInteractStage.{flag}={oi.get(flag)!r} (require true)")
    for subkey, expected_id in (("phoneBoothDoor", "door"), ("valveAssemblyWheel", "valveWheel")):
        rec = oi.get(subkey)
        if not isinstance(rec, dict):
            violations.append(f"{host_label}: overviewInteractStage.{subkey} missing")
            continue
        if rec.get("error"):
            violations.append(f"{host_label}: overviewInteractStage.{subkey} error={rec.get('error')}")
        if rec.get("kind") != "mechanical":
            violations.append(f"{host_label}: overviewInteractStage.{subkey}.kind={rec.get('kind')!r} (expected 'mechanical')")
        if rec.get("id") != expected_id:
            violations.append(f"{host_label}: overviewInteractStage.{subkey}.id={rec.get('id')!r} (expected {expected_id!r})")
        mid = rec.get("mid")
        end = rec.get("end")
        if not (isinstance(mid, (int, float)) and 0.0 < mid < 1.0):
            violations.append(f"{host_label}: overviewInteractStage.{subkey}.mid={mid!r} (require 0 < mid < 1 smooth tween)")
        if not (isinstance(end, (int, float)) and abs(end - 1.0) < 1e-3):
            violations.append(f"{host_label}: overviewInteractStage.{subkey}.end={end!r} (require end === 1)")

    hc = sc.get("hostChecks") or {}
    for flag in ("FPControllerUndefined", "worldUnifierAbsent", "overviewInteractPresent", "lightGovernorPresent", "colliderRegistryPresent"):
        if hc.get(flag) is not True:
            violations.append(f"{host_label}: hostChecks.{flag}={hc.get(flag)!r} (require true)")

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
        if rec.get("hasColliders") is not True or not (isinstance(rec.get("colliderCount"), (int, float)) and rec.get("colliderCount") > 0):
            violations.append(f"{host_label}: packContractStage4[{key}] colliders missing/empty (count={rec.get('colliderCount')!r})")
        if not (isinstance(rec.get("meshCount"), (int, float)) and rec.get("meshCount") > 0):
            violations.append(f"{host_label}: packContractStage4[{key}] meshCount={rec.get('meshCount')!r} (require > 0)")
        toon_n = rec.get("toonMaterials")
        unified_n = rec.get("unifiedShaderMaterials")
        raw_n = rec.get("rawShaderlessToonMaterials")
        if not (isinstance(toon_n, (int, float)) and toon_n > 0):
            violations.append(f"{host_label}: packContractStage4[{key}] toonMaterials={toon_n!r} (require > 0)")
        if raw_n != 0:
            violations.append(f"{host_label}: packContractStage4[{key}] rawShaderlessToonMaterials={raw_n!r} (require 0)")
        if not (isinstance(unified_n, (int, float)) and unified_n == toon_n):
            violations.append(f"{host_label}: packContractStage4[{key}] unifiedShaderMaterials={unified_n!r} != toonMaterials={toon_n!r}")

    errs = sc.get("errors") or []
    if errs:
        violations.append(f"{host_label}: scorecard errors={errs}")
    return violations


def print_scorecard(studio_res: dict, world_res: dict, debt: list, strict_parity: bool):
    s_sc = studio_res.get("scorecard") or {}
    w_sc = world_res.get("scorecard") or {}
    print(
        f"[PARITY_DEBT_SCORECARD] Studio vs World | parityDebt={len(debt)} | "
        f"strict={'on' if strict_parity else 'off'}"
    )
    for sec in PARITY_SECTIONS:
        s_txt = json.dumps(s_sc.get(sec, {}), ensure_ascii=False, sort_keys=True)
        w_txt = json.dumps(w_sc.get(sec, {}), ensure_ascii=False, sort_keys=True)
        print(f"  {sec}: Studio={s_txt} | World={w_txt}")
    print(
        "  [HOST_CHECKS] Studio=" + json.dumps(s_sc.get("hostChecks", {}), ensure_ascii=False, sort_keys=True)
        + " | World=" + json.dumps(w_sc.get("hostChecks", {}), ensure_ascii=False, sort_keys=True)
    )
    if debt:
        for d in debt[:20]:
            print(f"  [PARITY_DEBT] {d['metric']}: Studio={d['studio']!r} != World={d['world']!r}")
        if len(debt) > 20:
            print(f"  ... (+{len(debt) - 20} more)")


def main():
    ap = argparse.ArgumentParser(description="全量 201 变体双宿主真浏览器差分门禁（Clean Static Overview）")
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
    sum_s = summarize_items(r_studio)
    sum_w = summarize_items(r_world)

    print(
        f"[DUAL_HOST_DIFF] {passed}/{total} PASS | wall={wall_s}s | "
        f"studio(boot={r_studio['bootSec']}s,frames={r_studio['frames']},probe={r_studio['probeSec']}s,heap={r_studio['usedHeapMB']}MB,exc={len(r_studio['pageExceptions'])}) | "
        f"world(boot={r_world['bootSec']}s,frames={r_world['frames']},probe={r_world['probeSec']}s,heap={r_world['usedHeapMB']}MB,exc={len(r_world['pageExceptions'])})"
    )
    print(
        f"[MESH_COLLIDER_MATERIAL_PARITY] studio={json.dumps(sum_s, ensure_ascii=False, sort_keys=True)} | "
        f"world={json.dumps(sum_w, ensure_ascii=False, sort_keys=True)}"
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
    if ok:
        print(f"[DUAL_HOST_DIFF] RESULT: PASS | parityDebt={len(debt)} | FPController===undefined studio/world OK")
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
