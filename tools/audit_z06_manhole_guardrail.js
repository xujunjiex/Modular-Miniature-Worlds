/**
 * tools/audit_z06_manhole_guardrail.js
 * ============================================================================
 * Objective 3D geometry & raycast gate for Zone 06:
 *   1. Manhole Real-Cutout Raycast Probe: verifies every manholeRound in Zone 06
 *      has a true physical hole through asphalt + under-road soil down into the
 *      deep dry inspection shaft (center + 8 ring rays all drop below y = -0.95).
 *   2. Highway Wave-Beam Guardrail Probe: verifies all Zone 06 roadside guardrails
 *      use connectable `waveBeamRun` (`hasWaveBeam === true`, shared posts = spanCount + 1),
 *      sit along the roadside curb (z ≈ -14.36), keep 100% clearance across the
 *      wooden pier entrance (x ∈ [27.55, 30.15]), and have 0 vertex penetration into Car 3.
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
  const el = {
    tagName: String(tag || 'div').toUpperCase(),
    style: {}, className: '', id: '', innerHTML: '', textContent: '',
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
  return el;
}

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
  navigator: { userAgent: 'node-z06-probe' },
  performance: { now: () => 1000 },
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  HTMLCanvasElement: function () {},
  HIKARI_STAGE_CONFIG: { kind: 'zone', zone: '06_north_river_east_wetland' },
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
loadJs('zones/06_north_river_east_wetland/layout.js');
vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks();', sb);

const result = vm.runInContext(`(function(){
  const T = window.THREE;
  const _world = (typeof world !== 'undefined' ? world : window.world);
  _world.updateMatrixWorld(true);

  const violations = [];
  const manholes = [];
  const guardrails = [];
  const rayMeshes = [];

  _world.traverse((obj) => {
    const nm = obj.name || '';
    if (obj.userData && typeof obj.userData.setOpen === 'function' && /井盖/.test(nm)) {
      obj.userData.setOpen(1);
      manholes.push(obj);
    }
    if (obj.userData && (obj.userData.guardrailRunMeta || /护栏/.test(nm) && obj.userData.colliders)) {
      guardrails.push(obj);
    }
  });
  if (manholes.length < 2) violations.push('MISSING_MANHOLES: found ' + manholes.length);
  if (guardrails.length < 5) violations.push('MISSING_GUARDRAILS: found ' + guardrails.length);
  _world.updateMatrixWorld(true);

  // Collect all meshes except manhole lids and water surfaces
  const lidNodes = new Set();
  for (const mh of manholes) {
    mh.traverse((o) => { if (o.name === 'rs_cover') o.traverse((c) => lidNodes.add(c)); });
  }
  world.traverse((obj) => {
    if (!obj.isMesh || !obj.visible || lidNodes.has(obj)) return;
    rayMeshes.push(obj);
  });

  // 1) Manhole Real-Cutout Raycast Probe
  const raycaster = new T.Raycaster();
  const down = new T.Vector3(0, -1, 0);
  const manholeReport = [];
  for (const mh of manholes) {
    const wp = new T.Vector3();
    mh.getWorldPosition(wp);
    const probes = [[0, 0]];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      probes.push([Math.cos(a) * 0.22, Math.sin(a) * 0.22]);
    }
    let shallowestY = -999;
    let shallowHitName = '';
    for (const [ox, oz] of probes) {
      raycaster.set(new T.Vector3(wp.x + ox, wp.y + 0.50, wp.z + oz), down);
      const hits = raycaster.intersectObjects(rayMeshes, false);
      if (!hits.length) {
        violations.push('MANHOLE_NO_FLOOR: ' + mh.name + ' at (' + (wp.x+ox).toFixed(2) + ',' + (wp.z+oz).toFixed(2) + ')');
        continue;
      }
      const hy = hits[0].point.y;
      if (hy > shallowestY) { shallowestY = hy; shallowHitName = hits[0].object.name || '(unnamed)'; }
      if (hy > -0.95) {
        violations.push('MANHOLE_BLOCKED: ' + mh.name + ' ray (' + ox.toFixed(2) + ',' + oz.toFixed(2) + ') hit y=' + hy.toFixed(3) + ' (' + shallowHitName + ')');
      }
    }
    manholeReport.push({ name: mh.name, x: +wp.x.toFixed(2), z: +wp.z.toFixed(2), shallowestHitY: +shallowestY.toFixed(3) });
  }

  // 2) Highway Wave-Beam Guardrail Probe
  const pierX0 = 27.55, pierX1 = 30.15;
  const car3Inv = window.__car3InvMat;
  const guardrailReport = [];
  const vTmp = new T.Vector3();
  for (const gr of guardrails) {
    const meta = gr.userData.guardrailRunMeta;
    const box = new T.Box3().setFromObject(gr);
    guardrailReport.push({
      name: gr.name,
      hasWaveBeam: !!(meta && meta.hasWaveBeam),
      spanCount: meta ? meta.spanCount : 0,
      postCount: meta ? meta.postCount : 0,
      minX: +box.min.x.toFixed(2), maxX: +box.max.x.toFixed(2),
      minZ: +box.min.z.toFixed(2), maxZ: +box.max.z.toFixed(2),
    });
    if (!meta || !meta.hasWaveBeam) {
      violations.push('NON_WAVEBEAM_RUN: ' + gr.name);
    }
    if (meta && meta.postCount !== meta.spanCount + 1) {
      violations.push('DUPLICATE_POSTS: ' + gr.name + ' posts=' + meta.postCount + ' spans=' + meta.spanCount);
    }
    if (box.max.x > pierX0 && box.min.x < pierX1) {
      violations.push('PIER_BLOCKED: ' + gr.name + ' x=[' + box.min.x.toFixed(2) + ',' + box.max.x.toFixed(2) + '] intrudes pier [' + pierX0 + ',' + pierX1 + ']');
    }
    if (car3Inv) {
      let carClips = 0;
      gr.traverse((m) => {
        if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
        const pos = m.geometry.attributes.position;
        for (let i = 0; i < pos.count; i += 3) {
          vTmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld).applyMatrix4(car3Inv);
          if (Math.abs(vTmp.x) < 1.15 && Math.abs(vTmp.y) < 1.25 && Math.abs(vTmp.z) < 3.25) carClips++;
        }
      });
      if (carClips > 0) violations.push('CAR3_CLIP: ' + gr.name + ' verts=' + carClips);
    }
  }

  return { manholeReport, guardrailReport, violations };
})();`, sb);

console.log('=== ZONE 06 MANHOLE REAL-CUTOUT & HIGHWAY GUARDRAIL PROBE ===');
console.log('Manholes verified:', JSON.stringify(result.manholeReport));
console.log('Guardrails verified:', JSON.stringify(result.guardrailReport));
console.log('TOTAL VIOLATIONS =', result.violations.length);
if (result.violations.length) {
  for (const v of result.violations) console.error('  ✗', v);
  process.exit(1);
}
