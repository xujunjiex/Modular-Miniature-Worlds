/**
 * tools/audit_zone_boundaries.js
 * ============================================================================
 * Permanent cross-zone boundary & 3D volumetric culvert waterfall audit gate:
 *   1. Zone 06 (`06_north_river_east_wetland`):
 *      - Reads official `bounds.z[1]` (-7.25) from `zone.meta.json`.
 *      - Verifies ZERO world meshes/props/water protrude south past `z > -7.25 + 0.08`.
 *      - Verifies Zone 06 does NOT claim `window.__hkBasementWaterOwner`.
 *      - Verifies Zone 06 source has zero leaked `basementWaterMat` / `waterfallMat` / basement books & crates.
 *   2. Zone 02 (`02_east_shops`):
 *      - Verifies `window.__hkBasementWaterOwner === '02_east_shops'`.
 *      - Verifies all 5 migrated basement props (3 bookStack + 2 woodCrate) exist inside Zone 02 bounds.
 *      - Verifies `zone02_volumetric_waterfall` is a genuine 3D volumetric multi-stream waterfall
 *        (5 closed-cross-section 3D stream meshes with non-zero X/Y/Z thickness + 3 InstancedMesh 3D particle layers,
 *         zero flat textured card `waterfallMat`).
 *      - Runs 3-state water-level state machine probe:
 *          * Dry (`riverY = -3.20m`): waterfall & basement water 100% hidden.
 *          * Pouring (`riverY = -2.15m`): all 5 3D volumetric streams + 3 particle layers active, `impactZ > -7.15`.
 *          * Submerged (`riverY = -1.65m`): all 5 3D streams hidden (no underwater waterfall), surge bubbles active.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');

function makeCanvas2DContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over',
    shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    fillRect: noop, strokeRect: noop, clearRect: noop, beginPath: noop, closePath: noop,
    moveTo: noop, lineTo: noop, quadraticCurveTo: noop, bezierCurveTo: noop, arc: noop, arcTo: noop,
    ellipse: noop, rect: noop, fill: noop, stroke: noop, clip: noop, save: noop, restore: noop,
    translate: noop, rotate: noop, scale: noop, transform: noop, setTransform: noop, resetTransform: noop,
    fillText: noop, strokeText: noop, measureText: (s) => ({ width: String(s || '').length * 7 }),
    drawImage: noop, setLineDash: noop, getLineDash: () => [],
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}),
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w || 1) * Math.max(1, h || 1) * 4), width: w || 1, height: h || 1 }),
    putImageData: noop, createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w || 1) * Math.max(1, h || 1) * 4), width: w || 1, height: h || 1 }),
  };
}

function makeFakeElement(tag) {
  return {
    tagName: String(tag || 'div').toUpperCase(),
    style: {}, className: '', id: '', innerHTML: '', textContent: '', value: '-2.15',
    width: 128, height: 128, clientWidth: 1280, clientHeight: 720,
    children: [], dataset: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    addEventListener() {}, removeEventListener() {},
    getRootNode() { return { addEventListener() {}, removeEventListener() {} }; },
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] || null; },
    querySelector() { return makeFakeElement('div'); },
    querySelectorAll() { return []; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    getContext: () => makeCanvas2DContext(),
  };
}

function bootZoneSandbox(zoneId) {
  const fakeDoc = {
    body: makeFakeElement('body'), head: makeFakeElement('head'), documentElement: makeFakeElement('html'),
    createElement: (tag) => makeFakeElement(tag),
    createElementNS: (_ns, tag) => makeFakeElement(tag),
    getElementById: () => makeFakeElement('div'),
    querySelector: () => makeFakeElement('div'),
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: fakeDoc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    location: { search: '', href: 'http://127.0.0.1:8765/', pathname: '/' },
    navigator: { userAgent: 'node-boundary-audit' },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    HTMLCanvasElement: function () {},
    HIKARI_STAGE_CONFIG: { kind: 'zone', zone: zoneId },
  };
  win.window = win; win.self = win; win.globalThis = win;

  const sb = vm.createContext({
    window: win, self: win, globalThis: win, document: fakeDoc,
    console, Math: Object.create(Math), Date, JSON, Object, Array, Number, String, Boolean,
    Map, Set, WeakMap, WeakSet, RegExp, Error, TypeError, RangeError, Promise, Symbol,
    Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Uint8ClampedArray,
    performance: win.performance, navigator: win.navigator, location: win.location, matchMedia: win.matchMedia,
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame: win.cancelAnimationFrame,
    setTimeout, clearTimeout, setInterval, clearInterval,
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    Image: function () { this.src = ''; },
    AudioContext: function () { return { state: 'suspended', createGain: () => ({ gain: { value: 1 }, connect() {} }), destination: {} }; },
  });

  const loadJs = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb, { filename: rel });
  loadJs('core/engine/three_bundle.js');
  vm.runInContext(`(function(){
    const origT = DioramaThree.THREE;
    function MockWebGLRenderer(){
      this.domElement = document.createElement('canvas');
      this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
      this.capabilities = { isWebGL2: true, getMaxAnisotropy: () => 4 };
      this.toneMapping = 0; this.toneMappingExposure = 1; this.outputColorSpace = '';
      this.setPixelRatio = () => {}; this.setSize = () => {}; this.setClearColor = () => {};
      this.render = () => {}; this.dispose = () => {};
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
    'core/engine/engine_core.js', 'core/engine/scene_helpers.js', 'core/engine/time_lighting_kernel.js',
    'core/engine/env_director.js', 'core/engine/uniform_bus.js', 'core/engine/audio_engine.js',
    'core/engine/prop_lifecycle.js', 'core/engine/batch_static.js', 'core/props/shared_props.js',
    'core/engine/water_bridge.js', 'core/engine/optional/water_spec.js',
    'core/overview/overview_camera.js', 'core/overview/overview_interact.js',
    'core/overview/collider_registry.js', 'core/zones/zone_assembly.js',
  ];
  for (const rel of preScripts) {
    if (fs.existsSync(path.join(ROOT, rel))) loadJs(rel);
    if (rel === 'core/props/shared_props.js') vm.runInContext('var HKProps = window.HKProps;', sb);
  }
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch(_){} } }', sb);
  const propsDir = path.join(ROOT, 'core/props');
  for (const f of fs.readdirSync(propsDir).filter(f => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js').sort()) {
    loadJs('core/props/' + f);
  }
  loadJs('core/engine/lighting_fx.js');
  loadJs(`zones/${zoneId}/layout.js`);
  vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks();', sb);
  return sb;
}

const violations = [];

// ---------------------------------------------------------------------------
// 1. Static source check on Zone 06 (zero leaked Zone 02 basement code)
// ---------------------------------------------------------------------------
const z06Src = fs.readFileSync(path.join(ROOT, 'zones/06_north_river_east_wetland/layout.js'), 'utf8');
for (const forbidden of ['basementWaterMat', 'waterfallMat', '地下室散落旧书堆', '地下室旧木箱', "__hkBasementWaterOwner = '06_"]) {
  if (z06Src.includes(forbidden)) {
    violations.push(`Z06_STATIC_LEAK: found forbidden token "${forbidden}" in zones/06_north_river_east_wetland/layout.js`);
  }
}

// ---------------------------------------------------------------------------
// 2. Runtime boundary audit on Zone 06 (`z <= -7.25 + 0.08`)
// ---------------------------------------------------------------------------
const z06Meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'zones/06_north_river_east_wetland/zone.meta.json'), 'utf8'));
const z06MaxZ = z06Meta.bounds.z[1];
const SEAM_TOL = 0.08;

const sb06 = bootZoneSandbox('06_north_river_east_wetland');
const z06Report = vm.runInContext(`(function(){
  const T = window.THREE;
  const _world = (typeof world !== 'undefined' ? world : window.world);
  _world.updateMatrixWorld(true);
  const box3 = new T.Box3();
  const sz = new T.Vector3();
  const leaks = [];
  let checkedMeshes = 0;

  _world.traverse((obj) => {
    if (!obj.isMesh || !obj.visible || !obj.geometry) return;
    // Skip infinite sky/horizon domes or giant global env backdrops
    box3.setFromObject(obj);
    if (box3.isEmpty()) return;
    box3.getSize(sz);
    if (sz.x > 120 || sz.z > 120) return;
    checkedMeshes++;
    if (box3.max.z > ${z06MaxZ + SEAM_TOL}) {
      // Allow only the elevated railway viaduct bridge overhang (x >= 14.6 && minY >= 2.0) connecting to Zone 05
      const isViaductOverhang = (box3.min.x >= 14.6 && box3.min.y >= 2.0);
      if (isViaductOverhang) return;
      let label = obj.name || '';
      let p = obj.parent;
      while (!label && p && p !== _world) { label = p.name || ''; p = p.parent; }
      leaks.push({
        name: label || '(unnamed mesh)',
        minZ: Number(box3.min.z.toFixed(3)),
        maxZ: Number(box3.max.z.toFixed(3)),
        minX: Number(box3.min.x.toFixed(2)),
        maxX: Number(box3.max.x.toFixed(2)),
        minY: Number(box3.min.y.toFixed(2)),
      });
    }
  });
  return {
    checkedMeshes,
    basementOwner: window.__hkBasementWaterOwner || null,
    leaks,
  };
})();`, sb06);

if (z06Report.basementOwner === '06_north_river_east_wetland') {
  violations.push('Z06_OWNER_LEAK: Zone 06 still claims window.__hkBasementWaterOwner');
}
for (const lk of z06Report.leaks) {
  violations.push(`Z06_SOUTH_BOUNDARY_LEAK: "${lk.name}" protrudes to maxZ=${lk.maxZ} (> ${z06MaxZ} + ${SEAM_TOL})`);
}

// ---------------------------------------------------------------------------
// 3. Runtime ownership + Plan A 3D Volumetric Waterfall 3-State Probe on Zone 02
// ---------------------------------------------------------------------------
const z02Meta = JSON.parse(fs.readFileSync(path.join(ROOT, 'zones/02_east_shops/zone.meta.json'), 'utf8'));
const z02Bounds = z02Meta.bounds;

const sb02 = bootZoneSandbox('02_east_shops');
const z02Report = vm.runInContext(`(function(){
  const T = window.THREE;
  const _world = (typeof world !== 'undefined' ? world : window.world);
  _world.updateMatrixWorld(true);

  const probs = [];
  if (window.__hkBasementWaterOwner !== '02_east_shops') {
    probs.push('Z02_OWNER_MISMATCH: expected 02_east_shops, got ' + window.__hkBasementWaterOwner);
  }
  if (typeof window.__hkZone02WaterfallDebug !== 'function') {
    probs.push('Z02_MISSING_WATERFALL_DEBUG_HOOK');
    return { probs };
  }

  // Check 5 migrated basement props
  let bookCount = 0, crateCount = 0;
  const wp = new T.Vector3();
  _world.traverse((obj) => {
    const nm = obj.name || '';
    if (nm === '地下室散落旧书堆') {
      bookCount++;
      obj.getWorldPosition(wp);
      if (wp.x < ${z02Bounds.x[0]} || wp.x > ${z02Bounds.x[1]} || wp.z < ${z02Bounds.z[0]} || wp.z > ${z02Bounds.z[1]}) {
        probs.push('Z02_MIGRATED_BOOK_OUT_OF_BOUNDS: ' + JSON.stringify(wp));
      }
    }
    if (nm === '地下室旧木箱') {
      crateCount++;
      obj.getWorldPosition(wp);
      if (wp.x < ${z02Bounds.x[0]} || wp.x > ${z02Bounds.x[1]} || wp.z < ${z02Bounds.z[0]} || wp.z > ${z02Bounds.z[1]}) {
        probs.push('Z02_MIGRATED_CRATE_OUT_OF_BOUNDS: ' + JSON.stringify(wp));
      }
    }
  });
  if (bookCount !== 3) probs.push('Z02_BOOK_COUNT_MISMATCH: expected 3, got ' + bookCount);
  if (crateCount !== 2) probs.push('Z02_CRATE_COUNT_MISMATCH: expected 2, got ' + crateCount);

  // Verify volumetric 3D waterfall structure
  const wfGroup = _world.getObjectByName('zone02_volumetric_waterfall');
  if (!wfGroup || !wfGroup.userData || !wfGroup.userData.isVolumetric3D) {
    probs.push('Z02_MISSING_VOLUMETRIC_WATERFALL_GROUP');
  }
  const instNames = ['zone02_wf_surface_foam_3d', 'zone02_wf_impact_billows_3d', 'zone02_wf_splash_drops_3d'];
  for (const iname of instNames) {
    const inst = _world.getObjectByName(iname);
    if (!inst || !inst.isInstancedMesh || !(inst.count >= 24)) {
      probs.push('Z02_MISSING_3D_PARTICLE_LAYER: ' + iname);
    }
  }

  function testWaterLevel(ry) {
    if (!window.WorldState) window.WorldState = {};
    window.WorldState.waterY = ry;
    window.__hkRiverWaterY = ry;
    window.__hkSyncZone02BasementWater();
    return window.__hkZone02WaterfallDebug();
  }

  // State 1: Dry (-3.20m)
  const stDry = testWaterLevel(-3.20);
  if (stDry.state !== 'dry' || stDry.groupVisible !== false || stDry.basementWaterVisible !== false) {
    probs.push('Z02_STATE_DRY_FAILED: ' + JSON.stringify(stDry));
  }

  // State 2: Pouring (-2.15m)
  const stPour = testWaterLevel(-2.15);
  if (stPour.state !== 'pouring' || stPour.groupVisible !== true || stPour.streamsVisible !== 5 ||
      !stPour.surfaceFoamVisible || !stPour.billowsVisible || !stPour.splashVisible || !(stPour.impactZ > -7.15)) {
    probs.push('Z02_STATE_POURING_FAILED: ' + JSON.stringify(stPour));
  }

  // Verify genuine 3D volumetric thickness of all 5 stream tubes in Pouring state
  const streamMetrics = [];
  if (wfGroup) {
    const b3 = new T.Box3();
    const s3 = new T.Vector3();
    for (const ch of wfGroup.children) {
      if (!ch.userData || !ch.userData.isVolumetric3D || !ch.isMesh) continue;
      ch.geometry.computeBoundingBox();
      b3.copy(ch.geometry.boundingBox);
      b3.getSize(s3);
      streamMetrics.push({
        name: ch.name,
        sx: Number(s3.x.toFixed(3)),
        sy: Number(s3.y.toFixed(3)),
        sz: Number(s3.z.toFixed(3)),
        minZ: Number(b3.min.z.toFixed(3)),
      });
      if (s3.x < 0.08 || s3.y < 0.35 || s3.z < 0.30) {
        probs.push('Z02_STREAM_NOT_VOLUMETRIC_3D: ' + ch.name + ' size=' + JSON.stringify(s3));
      }
    }
    if (streamMetrics.length !== 5) {
      probs.push('Z02_STREAM_COUNT_MISMATCH: expected 5, got ' + streamMetrics.length);
    }
  }

  // State 3: Submerged (-1.65m)
  const stSub = testWaterLevel(-1.65);
  if (stSub.state !== 'submerged' || stSub.streamsVisible !== 0 || stSub.surfaceFoamVisible !== false ||
      !stSub.billowsVisible || !stSub.splashVisible || !stSub.basementWaterVisible) {
    probs.push('Z02_STATE_SUBMERGED_FAILED: ' + JSON.stringify(stSub));
  }

  return { probs, bookCount, crateCount, stDry, stPour, stSub, streamMetrics };
})();`, sb02);

for (const p of (z02Report.probs || [])) violations.push(p);

console.log('=== Cross-Zone Boundary & 3D Volumetric Waterfall Audit ===');
console.log(`Zone 06 checked meshes: ${z06Report.checkedMeshes} | maxZ boundary: ${z06MaxZ} (+${SEAM_TOL} tol) | leaks: ${z06Report.leaks.length}`);
console.log(`Zone 02 migrated props: bookStack=${z02Report.bookCount}, woodCrate=${z02Report.crateCount}`);
console.log(`Zone 02 3D streams (${(z02Report.streamMetrics || []).length}):`, JSON.stringify(z02Report.streamMetrics));
console.log('Zone 02 3-State Machine:', JSON.stringify({
  dry: { state: z02Report.stDry.state, groupVisible: z02Report.stDry.groupVisible, waterVis: z02Report.stDry.basementWaterVisible },
  pouring: { state: z02Report.stPour.state, streams: z02Report.stPour.streamsVisible, impactZ: Number(z02Report.stPour.impactZ.toFixed(3)), dropH: Number(z02Report.stPour.dropH.toFixed(3)) },
  submerged: { state: z02Report.stSub.state, streams: z02Report.stSub.streamsVisible, billows: z02Report.stSub.billowsVisible, bubbles: z02Report.stSub.splashVisible },
}));

if (violations.length > 0) {
  console.error('\nFAIL — Violations:', violations.length);
  for (const v of violations) console.error('  -', v);
  process.exit(1);
}
console.log('\nPASS — 0 boundary leaks, 0 waterfall state violations.');
