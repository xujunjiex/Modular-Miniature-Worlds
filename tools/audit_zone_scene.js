#!/usr/bin/env node
'use strict';

/**
 * tools/audit_zone_scene.js — Universal Real-3D Scene-Tree Geometric Gate
 * =========================================================================
 * Runs any zone (01..08) inside a real headless Node.js Three.js sandbox,
 * executes `world.updateMatrixWorld(true)`, and audits the ACTUAL 3D meshes:
 *   [1] Ground / Support Multi-Point Raycast (hovering > 15mm, deep sink < -50mm)
 *   [2] Prop <-> Prop Real 3D World Box3 Interpenetration (> 40mm on all 3 axes)
 *   [3] Coplanar Horizontal Surface Z-Fighting (XZ overlap > 0.1m & |topY1-topY2| < 12mm)
 *   [4] Above-Ground Debris/Structure Piercing Into Underground Void (minY < -0.10)
 *   [5] Placement Contract Violations (rx/rz + ry without explicit rotOrder, skipClearance bypass)
 *
 * Usage:
 *   node tools/audit_zone_scene.js --zone 03_viaduct_rail
 *   node tools/audit_zone_scene.js --zone 02_east_shops
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const zoneArgIdx = args.indexOf('--zone');
const targetZone = zoneArgIdx >= 0 ? args[zoneArgIdx + 1] : '03_viaduct_rail';

function makeCanvas2DContext() {
  const grad = { addColorStop() {} };
  return new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
    globalAlpha: 1, globalCompositeOperation: 'source-over', shadowColor: '', shadowBlur: 0,
    fillRect() {}, clearRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, ellipse() {}, rect() {}, fill() {}, stroke() {}, clip() {},
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    drawImage() {}, fillText() {}, strokeText() {}, setLineDash() {},
    measureText: (s) => ({ width: String(s || '').length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => ({}),
    getImageData: (_x, _y, w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    createImageData: (w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    putImageData() {},
  }, { get: (t, p) => (p in t ? t[p] : () => {}) });
}

function makeFakeElement(tag) {
  const style = new Proxy({}, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return t[k] || ''; } });
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    style, className: '', id: '', textContent: '', innerHTML: '', value: '',
    width: 256, height: 256, clientWidth: 1280, clientHeight: 720,
    children: [], dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { return c; },
    remove() {},
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute: () => null,
    querySelector: () => null, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    getContext: () => makeCanvas2DContext(),
    toDataURL: () => 'data:image/png;base64,',
    getRootNode: () => ({ addEventListener() {}, removeEventListener() {} }),
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
  };
  return el;
}

function loadZoneInSandbox(zoneId) {
  const noopTimer = () => 1;
  const noopClear = () => {};
  const idCache = new Map();
  const doc = {
    body: makeFakeElement('body'),
    head: makeFakeElement('head'),
    documentElement: makeFakeElement('html'),
    createElement: (tag) => makeFakeElement(tag),
    createElementNS: (_ns, tag) => makeFakeElement(tag),
    getElementById: (id) => {
      if (!idCache.has(id)) { const el = makeFakeElement('div'); el.id = id; idCache.set(id, el); }
      return idCache.get(id);
    },
    querySelector: () => makeFakeElement('div'),
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: doc,
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    location: { search: '', hash: '', href: 'file:///audit' },
    navigator: { userAgent: 'node-audit', maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    setTimeout: noopTimer, clearTimeout: noopClear,
    setInterval: noopTimer, clearInterval: noopClear,
    performance: { now: () => Date.now() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  };
  win.window = win;
  win.self = win;

  const runtimeErrors = [];
  const sandboxConsole = {
    log: (...args) => console.log(...args),
    info: (...args) => console.info(...args),
    warn: (...args) => console.warn(...args),
    error: (...args) => {
      runtimeErrors.push(args.map((a) => (a && a.stack) ? a.stack : String(a)).join(' '));
      console.error(...args);
    },
  };
  const sb = vm.createContext({
    window: win, self: win, globalThis: win, document: doc,
    location: win.location, navigator: win.navigator, localStorage: win.localStorage,
    matchMedia: win.matchMedia, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    addEventListener: () => {}, removeEventListener: () => {},
    AudioContext: function() { this.state = 'suspended'; this.createGain = () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }); this.destination = {}; },
    MutationObserver: function() { this.observe = () => {}; this.disconnect = () => {}; },
    ResizeObserver: function() { this.observe = () => {}; this.disconnect = () => {}; },
    console: sandboxConsole, Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, WeakMap, Promise, Error, TypeError,
    Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray,
    performance: win.performance,
    setTimeout: noopTimer, clearTimeout: noopClear, setInterval: noopTimer, clearInterval: noopClear,
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  });
  sb.__runtimeErrors = runtimeErrors;

  const loadJs = (rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return;
    vm.runInContext(fs.readFileSync(abs, 'utf8'), sb, { filename: rel });
  };

  loadJs('core/engine/three_bundle.js');
  vm.runInContext(`(function() {
    const origT = DioramaThree.THREE;
    function MockWebGLRenderer() {
      this.domElement = document.createElement('canvas');
      this.shadowMap = { enabled: false, type: 0 };
      this.capabilities = { isWebGL2: true, getMaxAnisotropy: () => 4 };
      this.outputColorSpace = '';
      this.toneMapping = 0;
      this.toneMappingExposure = 1;
      this.setPixelRatio = () => {};
      this.setSize = () => {};
      this.setClearColor = () => {};
      this.render = () => {};
      this.dispose = () => {};
      this.getContext = () => ({ getExtension: () => null, getParameter: () => 4096 });
    }
    const proxied = new Proxy(origT, {
      get(t, p) { return p === 'WebGLRenderer' ? MockWebGLRenderer : t[p]; }
    });
    DioramaThree = Object.assign({}, DioramaThree, { THREE: proxied });
    window.DioramaThree = DioramaThree;
    window.THREE = proxied;
  })();`, sb);

  const preScripts = [
    'core/engine/engine_core.js',
    'core/engine/scene_helpers.js',
    'core/engine/time_lighting_kernel.js',
    'core/engine/env_director.js',
    'core/engine/uniform_bus.js',
    'core/engine/audio_engine.js',
    'core/engine/prop_lifecycle.js',
    'core/engine/batch_static.js',
    'core/props/shared_props.js',
    'core/engine/water_bridge.js',
    'core/engine/optional/water_spec.js',
    'core/overview/overview_camera.js',
    'core/overview/overview_interact.js',
    'core/overview/collider_registry.js',
    'core/zones/zone_assembly.js',
  ];
  for (const rel of preScripts) {
    loadJs(rel);
    if (rel === 'core/props/shared_props.js') {
      vm.runInContext('var HKProps = window.HKProps;', sb);
    }
  }
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch(_){} } }', sb);

  // Load all prop packs (skip browser-only studio_ux_meta.js)
  const propsDir = path.join(ROOT, 'core/props');
  for (const f of fs.readdirSync(propsDir).filter(f => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js').sort()) {
    loadJs('core/props/' + f);
  }
  loadJs('core/engine/lighting_fx.js');

  loadJs(`zones/${zoneId}/layout.js`);
  vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks(); world.updateMatrixWorld(true);', sb);
  return sb;
}

const sb = loadZoneInSandbox(targetZone);
const T = vm.runInContext('window.THREE', sb);
const world = vm.runInContext('world', sb);

// Collect prop roots (top-level HKProps objects) and static architectural meshes
const propRoots = [];
const propRootSet = new Set();

function isInsideProp(obj) {
  let p = obj.parent;
  while (p) {
    if (propRootSet.has(p)) return true;
    p = p.parent;
  }
  return false;
}

world.traverse((obj) => {
  if (obj.userData && obj.userData.propSource && !isInsideProp(obj)) {
    propRoots.push(obj);
    propRootSet.add(obj);
  }
});

const archMeshes = [];
world.traverse((obj) => {
  if (!obj.isMesh || !obj.visible || !obj.geometry) return;
  if (isInsideProp(obj) || propRootSet.has(obj)) return;
  const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
  if (mat && (mat.isShaderMaterial || mat.depthWrite === false || (mat.transparent && mat.opacity < 0.85))) return;
  archMeshes.push(obj);
});

const violations = {
  groundHoverOrSink: [],
  propPenetration: [],
  zFighting: [],
  subgroundPierce: [],
  eulerOrPlacement: [],
  unstablePerch: [],
  guardrailCoherence: [],
  batchStaticIntegrity: [],
};

// Helper: raycast downward onto archMeshes (with AABB pre-filter for 20x speedup)
const raycaster = new T.Raycaster();
const downDir = new T.Vector3(0, -1, 0);
const rayOrigin = new T.Vector3();
const archMeshBoxes = archMeshes.map((m) => ({ mesh: m, box: new T.Box3().setFromObject(m) }));

function sampleSupportY(x, z, startY, extraMeshes) {
  const candidates = [];
  for (let i = 0; i < archMeshBoxes.length; i++) {
    const b = archMeshBoxes[i].box;
    if (x >= b.min.x - 0.02 && x <= b.max.x + 0.02 && z >= b.min.z - 0.02 && z <= b.max.z + 0.02 && b.min.y <= startY + 0.02) {
      candidates.push(archMeshBoxes[i].mesh);
    }
  }
  if (extraMeshes && extraMeshes.length) {
    for (let i = 0; i < extraMeshes.length; i++) candidates.push(extraMeshes[i]);
  }
  if (!candidates.length) return null;
  rayOrigin.set(x, startY, z);
  raycaster.set(rayOrigin, downDir);
  const hits = raycaster.intersectObjects(candidates, false);
  if (!hits.length) return null;
  return hits[0].point.y;
}

function getPropCategory(prop) {
  const src = String(prop.userData.propSource || '');
  const name = String(prop.name || '');
  if (/fireflySwarm|bioFish/i.test(src) || /萤火虫|荧光鱼/.test(name)) return 'airborne';
  if (/wallVinesAndIvy|hangingCurtain/i.test(src) || /藤|苔/.test(name)) return 'vine_or_moss';
  if (/heroTrees/i.test(src)) return 'tree';
  if (/groundFlora/i.test(src) || /草|蕨|灌木|蒲公英|菌菇/.test(name)) return 'flora';
  if (/zone\d+\/(haiden|chozuPad|deck|roofSlab)|stoneStairs/i.test(src)) return 'structure';
  if (/landscapeRocks|sculptedRock/i.test(src) || /巨石|碎石|落石堆|乱石|石块|岩石/.test(name)) return 'rock';
  if (/newspaper|cleaningAndPaper/i.test(src) || /报纸/.test(name)) return 'paper';
  return 'solid';
}

function isShelfOrTableProp(prop) {
  const src = String(prop.userData.propSource || '');
  return /shelving|steelRack|table|desk|counter|parkBench|zone\d+\/(deck|chozuPad|haiden)/i.test(src);
}

// Precompute prop bounding boxes & shelf/table/rock support meshes so shelf-mounted items and stacked rocks are checked against real support geometry
const propEntries = [];
const shelfProps = [];
const rockProps = [];
for (const prop of propRoots) {
  const box = new T.Box3();
  prop.traverse((m) => {
    if (!m.isMesh || !m.visible || !m.geometry) return;
    if (m.userData && m.userData.ignoreBounds) return;
    box.expandByObject(m);
  });
  if (box.isEmpty()) continue;
  const cat = getPropCategory(prop);
  const entry = { prop, box, cat, isShelf: isShelfOrTableProp(prop), meshes: null };
  if (entry.isShelf || cat === 'rock') {
    const ms = [];
    prop.traverse((m) => { if (m.isMesh && m.visible && m.geometry) ms.push(m); });
    entry.meshes = ms;
    if (entry.isShelf) shelfProps.push(entry);
    if (cat === 'rock') rockProps.push(entry);
  }
  propEntries.push(entry);
}

// Check [1] Ground / Support Multi-Point Raycast & [5] Euler Order
const solidProps = [];
const shelfSupportedPairs = new Set();
for (const entry of propEntries) {
  const { prop, box, cat } = entry;

  // Check Euler order hazard on ANY prop
  const rx = Math.abs(prop.rotation.x || 0);
  const ry = Math.abs(prop.rotation.y || 0);
  const rz = Math.abs(prop.rotation.z || 0);
  if ((rx > 0.05 || rz > 0.05) && ry > 0.05 && prop.rotation.order === 'XYZ') {
    violations.eulerOrPlacement.push(
      `${prop.name} (${prop.userData.propSource}): rx=${prop.rotation.x.toFixed(2)}, ry=${prop.rotation.y.toFixed(2)}, rz=${prop.rotation.z.toFixed(2)} uses default XYZ order (high clipping risk; use rotOrder:'YXZ')`
    );
  }

  if (cat === 'solid') {
    solidProps.push({ prop, box });
  }

  // Skip airborne particles, wall-mounted vines, hkGroundExempt structural items, or train-mounted items from ground-floor raycast
  if (cat === 'airborne' || cat === 'vine_or_moss' || (prop.userData && prop.userData.hkGroundExempt)) continue;
  let insideRaisedParent = false;
  let cur = prop.parent;
  while (cur) {
    if (/电车|train/i.test(cur.name || '')) { insideRaisedParent = true; break; }
    cur = cur.parent;
  }
  if (insideRaisedParent) continue;

  const cx = (box.min.x + box.max.x) * 0.5;
  const cz = (box.min.z + box.max.z) * 0.5;
  const sx = (box.max.x - box.min.x) * 0.35;
  const sz = (box.max.z - box.min.z) * 0.35;
  const extraSupportMeshes = [];
  let insideShelf = false;
  if (!entry.isShelf && cat !== 'tree' && cat !== 'structure') {
    for (const sh of shelfProps) {
      if (sh.prop === prop) continue;
      if (cx >= sh.box.min.x - 0.05 && cx <= sh.box.max.x + 0.05 && cz >= sh.box.min.z - 0.05 && cz <= sh.box.max.z + 0.05 && box.min.y >= sh.box.min.y + 0.05 && box.min.y <= sh.box.max.y + 0.10) {
        insideShelf = true;
        for (const sm of sh.meshes) extraSupportMeshes.push(sm);
        shelfSupportedPairs.add(`${prop.uuid}|${sh.prop.uuid}`);
        shelfSupportedPairs.add(`${sh.prop.uuid}|${prop.uuid}`);
      }
    }
  }
  if (cat === 'rock') {
    for (const rk of rockProps) {
      if (rk.prop === prop) continue;
      if (rk.box.max.x >= box.min.x - 0.05 && rk.box.min.x <= box.max.x + 0.05 && rk.box.max.z >= box.min.z - 0.05 && rk.box.min.z <= box.max.z + 0.05 && rk.box.min.y <= box.min.y + 0.25) {
        for (const rm of rk.meshes) extraSupportMeshes.push(rm);
      }
    }
  }
  const probeY = insideShelf ? (box.min.y + 0.05) : (box.min.y + Math.max(0.25, (box.max.y - box.min.y) * 0.5));

  const pts = [
    [cx, cz],
    [cx - sx, cz - sz],
    [cx + sx, cz - sz],
    [cx - sx, cz + sz],
    [cx + sx, cz + sz],
  ];
  const hitYs = [];
  for (const [px, pz] of pts) {
    const hy = sampleSupportY(px, pz, probeY, extraSupportMeshes);
    if (hy !== null) hitYs.push(hy);
  }
  if (!hitYs.length) continue;
  const supportMaxY = Math.max(...hitYs);
  const supportMinY = Math.min(...hitYs);
  const gap = box.min.y - supportMaxY;
  const sinkGap = box.min.y - supportMinY;

  if (gap > 0.015) {
    violations.groundHoverOrSink.push(
      `HOVER ${(gap * 1000).toFixed(1)}mm: ${prop.name} at (${cx.toFixed(2)}, ${cz.toFixed(2)}) box.minY=${box.min.y.toFixed(3)} vs supportY=${supportMaxY.toFixed(3)}`
    );
  } else if (sinkGap < -0.055 && cat === 'solid') {
    violations.groundHoverOrSink.push(
      `SINK ${(sinkGap * 1000).toFixed(1)}mm: ${prop.name} at (${cx.toFixed(2)}, ${cz.toFixed(2)}) box.minY=${box.min.y.toFixed(3)} vs supportMinY=${supportMinY.toFixed(3)}`
    );
  }

  // Check [6] Ground Support Footprint / Single-Point Perch (Center-of-Mass over Support Hull)
  const fullDx = box.max.x - box.min.x;
  const fullDz = box.max.z - box.min.z;
  const fullDiag = Math.hypot(fullDx, fullDz);
  const isAnchoredCantileverPole = /highwayLamp|trafficSignal|streetPost/i.test(String(prop.userData.propSource || ''));
  if (cat === 'solid' && !isAnchoredCantileverPole && Math.max(fullDx, fullDz) >= 0.45 && Math.abs(gap) <= 0.055) {
    let cMinX = Infinity, cMaxX = -Infinity, cMinZ = Infinity, cMaxZ = -Infinity;
    let contactVerts = 0;
    const vTmp = new T.Vector3();
    const contactCutoffY = box.min.y + 0.055;
    prop.traverse((m) => {
      if (!m.isMesh || !m.visible || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
      const pos = m.geometry.attributes.position;
      for (let vi = 0; vi < pos.count; vi++) {
        vTmp.fromBufferAttribute(pos, vi).applyMatrix4(m.matrixWorld);
        if (vTmp.y <= contactCutoffY) {
          contactVerts++;
          if (vTmp.x < cMinX) cMinX = vTmp.x;
          if (vTmp.x > cMaxX) cMaxX = vTmp.x;
          if (vTmp.z < cMinZ) cMinZ = vTmp.z;
          if (vTmp.z > cMaxZ) cMaxZ = vTmp.z;
        }
      }
    });
    if (contactVerts > 0) {
      const contactDiag = Math.hypot(cMaxX - cMinX, cMaxZ - cMinZ);
      const overhangX = Math.max(0, cMinX - cx, cx - cMaxX);
      const overhangZ = Math.max(0, cMinZ - cz, cz - cMaxZ);
      const overhang = Math.hypot(overhangX, overhangZ);
      if ((contactDiag / fullDiag < 0.22 && contactDiag < 0.25) || overhang > 0.22) {
        violations.unstablePerch.push(
          `SINGLE-POINT PERCH: ${prop.name} (${prop.userData.propSource}) contactSpan=${(contactDiag * 100).toFixed(1)}cm / body=${(fullDiag * 100).toFixed(1)}cm, CoM overhang=${(overhang * 100).toFixed(1)}cm (resting on a single tip/stick while body floats)`
        );
      }
    }
  }
}

// Check [2] Solid Prop <-> Solid Prop Real 3D Box3 Interpenetration
for (let i = 0; i < solidProps.length; i++) {
  for (let j = i + 1; j < solidProps.length; j++) {
    const A = solidProps[i], B = solidProps[j];
    if (shelfSupportedPairs.has(`${A.prop.uuid}|${B.prop.uuid}`)) continue;
    const ox = Math.min(A.box.max.x, B.box.max.x) - Math.max(A.box.min.x, B.box.min.x);
    const oy = Math.min(A.box.max.y, B.box.max.y) - Math.max(A.box.min.y, B.box.min.y);
    const oz = Math.min(A.box.max.z, B.box.max.z) - Math.max(A.box.min.z, B.box.min.z);
    if (ox > 0.04 && oy > 0.04 && oz > 0.04) {
      violations.propPenetration.push(
        `OVERLAP (${(ox * 100).toFixed(1)}x${(oy * 100).toFixed(1)}x${(oz * 100).toFixed(1)}cm): ${A.prop.name} <-> ${B.prop.name}`
      );
    }
  }
}

// Check [2b] Solid Prop <-> Rock & Tree Trunk Base <-> Rock / Solid / Tree Penetration
// Prevents man-made furniture/props (e.g. park benches) and hero tree trunks from clipping into boulders!
for (const A of solidProps) {
  if (/半埋|埋入/.test(A.prop.name || '')) continue;
  for (const R of rockProps) {
    const ox = Math.min(A.box.max.x, R.box.max.x) - Math.max(A.box.min.x, R.box.min.x);
    const oy = Math.min(A.box.max.y, R.box.max.y) - Math.max(A.box.min.y, R.box.min.y);
    const oz = Math.min(A.box.max.z, R.box.max.z) - Math.max(A.box.min.z, R.box.min.z);
    if (ox > 0.10 && oy > 0.10 && oz > 0.10) {
      violations.propPenetration.push(
        `PROP-ROCK OVERLAP (${(ox * 100).toFixed(1)}x${(oy * 100).toFixed(1)}x${(oz * 100).toFixed(1)}cm): ${A.prop.name} <-> ${R.prop.name || R.prop.userData.propSource}`
      );
    }
  }
}
const treeTrunks = propEntries
  .filter((e) => e.cat === 'tree')
  .map((e) => {
    const px = e.prop.position ? e.prop.position.x : (e.box.min.x + e.box.max.x) * 0.5;
    const pz = e.prop.position ? e.prop.position.z : (e.box.min.z + e.box.max.z) * 0.5;
    const trunkR = 0.36;
    const tBox = new T.Box3(
      new T.Vector3(px - trunkR, e.box.min.y, pz - trunkR),
      new T.Vector3(px + trunkR, e.box.min.y + 1.60, pz + trunkR)
    );
    return { prop: e.prop, box: tBox };
  });
for (let i = 0; i < treeTrunks.length; i++) {
  const Tr = treeTrunks[i];
  for (const R of rockProps) {
    const ox = Math.min(Tr.box.max.x, R.box.max.x) - Math.max(Tr.box.min.x, R.box.min.x);
    const oy = Math.min(Tr.box.max.y, R.box.max.y) - Math.max(Tr.box.min.y, R.box.min.y);
    const oz = Math.min(Tr.box.max.z, R.box.max.z) - Math.max(Tr.box.min.z, R.box.min.z);
    if (ox > 0.08 && oy > 0.08 && oz > 0.08) {
      violations.propPenetration.push(
        `TREE-ROCK OVERLAP (${(ox * 100).toFixed(1)}x${(oy * 100).toFixed(1)}x${(oz * 100).toFixed(1)}cm): ${Tr.prop.name} <-> ${R.prop.name || R.prop.userData.propSource}`
      );
    }
  }
  for (const S of solidProps) {
    const ox = Math.min(Tr.box.max.x, S.box.max.x) - Math.max(Tr.box.min.x, S.box.min.x);
    const oy = Math.min(Tr.box.max.y, S.box.max.y) - Math.max(Tr.box.min.y, S.box.min.y);
    const oz = Math.min(Tr.box.max.z, S.box.max.z) - Math.max(Tr.box.min.z, S.box.min.z);
    if (ox > 0.08 && oy > 0.08 && oz > 0.08) {
      violations.propPenetration.push(
        `TREE-PROP OVERLAP (${(ox * 100).toFixed(1)}x${(oy * 100).toFixed(1)}x${(oz * 100).toFixed(1)}cm): ${Tr.prop.name} <-> ${S.prop.name}`
      );
    }
  }
  for (let j = i + 1; j < treeTrunks.length; j++) {
    const Tr2 = treeTrunks[j];
    const ox = Math.min(Tr.box.max.x, Tr2.box.max.x) - Math.max(Tr.box.min.x, Tr2.box.min.x);
    const oy = Math.min(Tr.box.max.y, Tr2.box.max.y) - Math.max(Tr.box.min.y, Tr2.box.min.y);
    const oz = Math.min(Tr.box.max.z, Tr2.box.max.z) - Math.max(Tr.box.min.z, Tr2.box.min.z);
    if (ox > 0.10 && oy > 0.10 && oz > 0.10) {
      violations.propPenetration.push(
        `TREE-TREE OVERLAP (${(ox * 100).toFixed(1)}x${(oy * 100).toFixed(1)}x${(oz * 100).toFixed(1)}cm): ${Tr.prop.name} <-> ${Tr2.prop.name}`
      );
    }
  }
}

// Check [2c] Non-HKProps Fallen Log / Capsule Colliders <-> Structural OBB (e.g. roofSlab) Penetration
// Catches hand-built taper() fallen trunks piercing collapsed concrete slabs or structural decks!
{
  const structOBBs = [];
  const logCapsules = [];
  world.traverse((obj) => {
    const cols = obj.userData && Array.isArray(obj.userData.colliders) ? obj.userData.colliders : null;
    if (!cols) return;
    obj.updateMatrixWorld(true);
    const invM = new T.Matrix4();
    for (const c of cols) {
      if ((c.shape === 'obb' || c.type === 'box') && /slab|roof|deck|platform/i.test(`${c.id || ''} ${obj.userData.propSource || ''}`)) {
        const sz = c.size || [1, 1, 1];
        const ctr = c.center || [0, 0, 0];
        const localM = new T.Matrix4().makeTranslation(ctr[0], ctr[1], ctr[2]);
        const worldM = new T.Matrix4().multiplyMatrices(obj.matrixWorld, localM);
        invM.copy(worldM).invert();
        structOBBs.push({
          label: c.id || obj.userData.propSource || obj.name || 'structure_obb',
          invMatrix: invM.clone(),
          hx: sz[0] * 0.5, hy: sz[1] * 0.5, hz: sz[2] * 0.5,
        });
      }
      if ((c.shape === 'capsule' || c.type === 'capsule') && /pine|log|trunk|fallen/i.test(`${c.id || ''} ${c.tag || ''}`)) {
        const a = new T.Vector3(...(c.a || [0, 0, 0])).applyMatrix4(obj.matrixWorld);
        const b = new T.Vector3(...(c.b || [0, 0, 0])).applyMatrix4(obj.matrixWorld);
        logCapsules.push({
          label: c.id || obj.name || 'fallen_log_capsule',
          a, b, r: Number(c.radius) || 0.10,
        });
      }
    }
  });
  for (const obb of structOBBs) {
    let worstPen = 0;
    let worstLog = null;
    for (const cap of logCapsules) {
      for (let s = 0; s <= 4; s++) {
        const pt = cap.a.clone().lerp(cap.b, s / 4).applyMatrix4(obb.invMatrix);
        const dx = Math.max(0, Math.abs(pt.x) - obb.hx);
        const dy = Math.max(0, Math.abs(pt.y) - obb.hy);
        const dz = Math.max(0, Math.abs(pt.z) - obb.hz);
        const dist = Math.hypot(dx, dy, dz);
        const pen = cap.r - dist;
        if (pen > worstPen) { worstPen = pen; worstLog = cap.label; }
      }
    }
    if (worstPen > 0.04) {
      violations.propPenetration.push(
        `LOG-SLAB OVERLAP (${(worstPen * 100).toFixed(1)}cm): ${worstLog} <-> ${obb.label}`
      );
    }
  }
}

// Check [3] Coplanar Horizontal Surface Z-Fighting among archMeshes
// Only include meshes that actually have a top-facing horizontal plane (flat surface/plane or BoxGeometry, not hollow vertical edgeWalls)
const horizSurfaces = [];
for (const { mesh: m, box: b } of archMeshBoxes) {
  if (b.isEmpty()) continue;
  const dx = b.max.x - b.min.x;
  const dy = b.max.y - b.min.y;
  const dz = b.max.z - b.min.z;
  const gType = m.geometry && m.geometry.type ? m.geometry.type : '';
  const hasTopFace = dy < 0.02 || gType === 'BoxGeometry';
  if (hasTopFace && dx >= 1.5 && dz >= 1.5) {
    horizSurfaces.push({ mesh: m, box: b, topY: b.max.y, dy, gType });
  }
}
for (let i = 0; i < horizSurfaces.length; i++) {
  for (let j = i + 1; j < horizSurfaces.length; j++) {
    const A = horizSurfaces[i], B = horizSurfaces[j];
    const ox = Math.min(A.box.max.x, B.box.max.x) - Math.max(A.box.min.x, B.box.min.x);
    const oz = Math.min(A.box.max.z, B.box.max.z) - Math.max(A.box.min.z, B.box.min.z);
    const dTop = Math.abs(A.topY - B.topY);
    if (ox > 0.2 && oz > 0.2 && dTop < 0.012) {
      violations.zFighting.push(
        `Z-FIGHT topY=${A.topY.toFixed(4)} vs ${B.topY.toFixed(4)} (gap=${(dTop * 1000).toFixed(1)}mm, overlap=${ox.toFixed(2)}x${oz.toFixed(2)}m)`
      );
    }
  }
}

// Check [4] Fallen/Above-ground structures piercing below ground plane (y < -0.10)
world.traverse((obj) => {
  if (!obj.name) return;
  if (/坠落高架残段|fallenDeck/i.test(obj.name)) {
    const b = new T.Box3().setFromObject(obj);
    if (b.min.y < -0.05) {
      violations.subgroundPierce.push(
        `SUBGROUND PIERCE: ${obj.name} minY=${b.min.y.toFixed(3)}m penetrates below earth plane (y=0.020)`
      );
    }
  }
});

// Check [7] Guardrail Row Coherence (no highway/sidewalk variant mixing, no excessive damage ratio, aligned curb heading, no unlinked micro-gaps)
{
  const guardrails = propRoots.filter((p) => /guardrail/i.test(String(p.userData.propSource || '') + ' ' + String(p.name || '')));
  const rows = [];
  for (const g of guardrails) {
    const gz = g.position ? g.position.z : 0;
    let row = rows.find((r) => Math.abs(r.zRef - gz) <= 0.8);
    if (!row) { row = { zRef: gz, items: [] }; rows.push(row); }
    row.items.push(g);
  }
  for (const row of rows) {
    const totalSpans = row.items.reduce((sum, g) => sum + ((g.userData && g.userData.guardrailRunMeta && g.userData.guardrailRunMeta.spanCount) || 1), 0);
    if (totalSpans < 3) continue;
    const names = row.items.map((g) => String(g.name || ''));
    const hasSidewalkPipe = names.some((n) => /standard|curvedEnd|linkedRun|linkedSpan|linkedEnd/i.test(n)) ||
      row.items.some((g) => g.userData && g.userData.guardrailRunMeta && !g.userData.guardrailRunMeta.hasWaveBeam);
    const hasHighwayWave = names.some((n) => /waveBeam/i.test(n)) ||
      row.items.some((g) => g.userData && g.userData.guardrailRunMeta && g.userData.guardrailRunMeta.hasWaveBeam);
    if (hasSidewalkPipe && hasHighwayWave) {
      violations.guardrailCoherence.push(
        `VARIANT MIX (z≈${row.zRef.toFixed(2)}): highway waveBeam guardrail mixed into sidewalk pipe-guardrail row (${totalSpans} spans)`
      );
    }
    const damagedSpans = row.items.reduce((sum, g) => {
      if (g.userData && g.userData.guardrailRunMeta) return sum + (g.userData.guardrailRunMeta.damagedCount || 0);
      return sum + (/_T[23]\b/i.test(String(g.name || '')) ? 1 : 0);
    }, 0);
    const maxAllowedDamaged = Math.max(2, Math.floor(totalSpans * 0.35));
    if (totalSpans >= 4 && damagedSpans > maxAllowedDamaged) {
      violations.guardrailCoherence.push(
        `EXCESSIVE DAMAGE (z≈${row.zRef.toFixed(2)}): ${damagedSpans}/${totalSpans} guardrail spans damaged (max ${maxAllowedDamaged}; keep most spans intact & aligned)`
      );
    }
    for (const g of row.items) {
      const isIntact = !(g.userData && g.userData.guardrailRunMeta && g.userData.guardrailRunMeta.damagedCount > 0) &&
        !/_T[23]\b/i.test(String(g.name || ''));
      const ry = Math.abs(g.rotation ? g.rotation.y : 0);
      const modPi = Math.min(ry % Math.PI, Math.PI - (ry % Math.PI));
      if (isIntact && modPi > 0.08) {
        violations.guardrailCoherence.push(
          `MISALIGNED ROW (z≈${row.zRef.toFixed(2)}): ${g.name} at x=${g.position.x.toFixed(2)} has yaw=${g.rotation.y.toFixed(2)}rad (curb row should stay aligned)`
        );
      }
    }
    // Check for unlinked micro-gaps (0.05m..0.45m) between adjacent guardrails along the same curb
    const boxes = row.items
      .map((g) => ({ g, box: new sb.THREE.Box3().setFromObject(g) }))
      .sort((a, b) => a.box.min.x - b.box.min.x);
    for (let i = 0; i < boxes.length - 1; i++) {
      const gap = boxes[i + 1].box.min.x - boxes[i].box.max.x;
      if (gap > 0.05 && gap < 0.45) {
        violations.guardrailCoherence.push(
          `UNLINKED GAP (z≈${row.zRef.toFixed(2)}): ${boxes[i].g.name} -> ${boxes[i + 1].g.name} has ${gap.toFixed(2)}m micro-gap (use variant:'linkedRun' or 'linkedSpan' for continuous shared-post guardrails)`
        );
      }
    }
  }
}

// Check [8] BatchStatic Dynamic-Prop Integrity (ensure batchStatic never freezes/detaches Verlet chains or animated subparts)
{
  const swingProps = propRoots.filter((p) => p.userData && p.userData.__swingPhysics);
  if (typeof sb.batchStatic === 'function') {
    try {
      sb.batchStatic([world]);
    } catch (err) {
      violations.batchStaticIntegrity.push(`batchStatic([world]) threw: ${err && err.message ? err.message : String(err)}`);
    }
  }
  for (const sp of swingProps) {
    const phys = sp.userData.__swingPhysics;
    const chains = Array.isArray(phys.chains) ? phys.chains : [];
    let detachedLinks = 0;
    for (const ch of chains) {
      for (const m of (ch.links || [])) {
        if (!m.parent || m.visible === false) detachedLinks++;
      }
    }
    if (detachedLinks > 0) {
      violations.batchStaticIntegrity.push(
        `BATCHED DYNAMIC CHAIN: ${sp.name} had ${detachedLinks} Verlet chain link meshes stripped/frozen by batchStatic (Studio vs Scene divergence!)`
      );
    }
    if (typeof sp.userData.update === 'function') {
      for (let f = 0; f < 20; f++) sp.userData.update(0.016);
    }
    for (const p of (phys.pendulums || [])) {
      if (p.tailChain && p.outerCorner) {
        const n0 = p.tailChain.nodes[0];
        const d = Math.hypot(n0.x - p.outerCorner.x, n0.y - p.outerCorner.y, n0.z - p.outerCorner.z);
        if (d > 0.02) {
          violations.batchStaticIntegrity.push(
            `TAIL CHAIN DETACHED: ${sp.name} (${p.id}) tailChain root drifted ${(d * 100).toFixed(1)}cm from seat outerCorner`
          );
        }
      }
      if (p.seatNode && !p.isChainOnly && p.chains && p.chains.length === 2) {
        const cL = p.chains[0], cR = p.chains[1];
        const linkL = cL.links[cL.links.length - 1];
        const linkR = cR.links[cR.links.length - 1];
        const midX = (linkL.position.x + linkR.position.x) * 0.5;
        const midY = (linkL.position.y + linkR.position.y) * 0.5;
        const midZ = (linkL.position.z + linkR.position.z) * 0.5;
        const d = Math.hypot(midX - p.seatNode.position.x, midY - p.seatNode.position.y, midZ - p.seatNode.position.z);
        if (d > 0.08) {
          violations.batchStaticIntegrity.push(
            `SEAT CHAIN GAP: ${sp.name} (${p.id}) bottom chain links drifted ${(d * 100).toFixed(1)}cm from seatNode`
          );
        }
      }
    }
  }
}

// Summary report
const runtimeErrors = sb.__runtimeErrors || [];
const total =
  runtimeErrors.length +
  violations.groundHoverOrSink.length +
  violations.propPenetration.length +
  violations.zFighting.length +
  violations.subgroundPierce.length +
  violations.eulerOrPlacement.length +
  violations.unstablePerch.length +
  violations.guardrailCoherence.length +
  violations.batchStaticIntegrity.length;

console.log(`=== UNIVERSAL 3D SCENE-TREE AUDIT (${targetZone}) ===`);
console.log(`Scanned: ${propRoots.length} HKProps (${solidProps.length} solid) | ${archMeshes.length} arch meshes`);
console.log(`[0] Runtime / PostCore Hook Errors: ${runtimeErrors.length}`);
console.log(`[1] Ground Hover / Deep Sink      : ${violations.groundHoverOrSink.length}`);
console.log(`[2] Solid Prop <-> Prop Overlap   : ${violations.propPenetration.length}`);
console.log(`[3] Coplanar Surface Z-Fighting   : ${violations.zFighting.length}`);
console.log(`[4] Sub-Ground Structure Piercing : ${violations.subgroundPierce.length}`);
console.log(`[5] Euler Order / Placement Risk  : ${violations.eulerOrPlacement.length}`);
console.log(`[6] Single-Point Perch / Cantilever: ${violations.unstablePerch.length}`);
console.log(`[7] Guardrail Row Coherence       : ${violations.guardrailCoherence.length}`);
console.log(`[8] BatchStatic Dynamic Integrity : ${violations.batchStaticIntegrity.length}`);
console.log(`TOTAL VIOLATIONS = ${total}`);

const showAll = process.argv.includes('--all');
if (total > 0) {
  const show = (title, arr) => {
    if (!arr.length) return;
    console.error(`\n--- ${title} (${arr.length}) ---`);
    const limit = showAll ? arr.length : 25;
    for (const line of arr.slice(0, limit)) console.error('  ✗ ' + line);
    if (arr.length > limit) console.error(`  ... and ${arr.length - limit} more`);
  };
  show('Runtime / PostCore Hook Errors', runtimeErrors);
  show('Ground Hover / Sink', violations.groundHoverOrSink);
  show('Prop Penetration', violations.propPenetration);
  show('Z-Fighting', violations.zFighting);
  show('Sub-Ground Piercing', violations.subgroundPierce);
  show('Euler Order / Placement Risk', violations.eulerOrPlacement);
  show('Single-Point Perch / Cantilever', violations.unstablePerch);
  show('Guardrail Row Coherence', violations.guardrailCoherence);
  show('BatchStatic Dynamic Integrity', violations.batchStaticIntegrity);
  process.exit(1);
}
