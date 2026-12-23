/**
 * tools/audit_wildlife_interaction.js
 * ============================================================================
 * Unified Wildlife Interaction & Pointer-Cursor Gate:
 *   [W1] Static Gate: ZERO rogue pointer/click addEventListener calls under core/wildlife/.
 *   [W2] Runtime Registration & Hover/Click Gate: Every interactive animal in world_adapter.js
 *        registers in HKOverviewInteract (`category === 'wildlife'`), switches canvas cursor to
 *        'pointer' + shows clean tooltip on hover, resets cursor to '' on leave, and triggers
 *        cleanly via HKOverviewInteract.clickAt() with 0 errors.
 *   [W3] Mode Blocking & Occlusion Gate:
 *        - Binocular mode (__hkBinocularActive), Modular Edit (__HK_MODULAR_EDIT_ACTIVE), and
 *          Workbench (__HIKARI_WORKBENCH_ACTIVE) block both hover and click and keep cursor ''.
 *        - An opaque foreground wall between camera and animal blocks hover & click (0 wall-hack).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const violations = [];

// ---------------------------------------------------------------------------
// [W1] Static Gate: zero rogue pointer/click listeners under core/wildlife/
// ---------------------------------------------------------------------------
function walkJs(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walkJs(p, out);
    else if (ent.isFile() && ent.name.endsWith('.js')) out.push(p);
  }
  return out;
}
const wildlifeFiles = walkJs(path.join(ROOT, 'core/wildlife'));
const rogueRe = /addEventListener\s*\(\s*['"](pointerup|pointerdown|pointermove|click)['"]/g;
for (const f of wildlifeFiles) {
  const src = fs.readFileSync(f, 'utf8');
  let m;
  while ((m = rogueRe.exec(src)) !== null) {
    const rel = path.relative(ROOT, f);
    violations.push(`[W1] Rogue ${m[1]} listener in ${rel}`);
  }
}

// ---------------------------------------------------------------------------
// [W2 + W3] Headless Runtime Probe with real HKOverviewInteract + wildlife
// ---------------------------------------------------------------------------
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
    style: { cursor: '', opacity: '0', left: '0px', top: '0px' },
    className: '', id: '', innerHTML: '', textContent: '',
    width: 1280, height: 720, clientWidth: 1280, clientHeight: 720,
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

const bodyEl = makeFakeElement('body');
const fakeDoc = {
  body: bodyEl, head: makeFakeElement('head'), documentElement: makeFakeElement('html'),
  createElement: (tag) => makeFakeElement(tag),
  createElementNS: (_ns, tag) => makeFakeElement(tag),
  getElementById: (id) => bodyEl.children.find(c => c.id === id) || makeFakeElement('div'),
  querySelector: () => makeFakeElement('div'),
  querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
};

const win = {
  document: fakeDoc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  location: { search: '', href: 'http://127.0.0.1:8765/', pathname: '/' },
  navigator: { userAgent: 'node-wildlife-interact-gate' },
  performance: { now: () => 1000 },
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  HTMLCanvasElement: function () {},
  HIKARI_STAGE_CONFIG: { kind: 'world' },
};
win.window = win; win.self = win; win.globalThis = win;

Object.assign(win, {
  console, Math: Object.create(Math), Date, JSON, Object, Array, Number, String, Boolean,
  Map, Set, WeakMap, WeakSet, RegExp, Error, TypeError, RangeError, Promise, Symbol,
  Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Uint8ClampedArray,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
  ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
  Image: function () { this.src = ''; },
  AudioContext: function () { return { state: 'suspended', createGain: () => ({ gain: { value: 1 }, connect() {} }), destination: {} }; },
});
const sb = vm.createContext(win);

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

const loadSeq = [
  'core/engine/engine_core.js', 'core/engine/scene_helpers.js', 'core/engine/time_lighting_kernel.js',
  'core/engine/env_director.js', 'core/engine/uniform_bus.js', 'core/engine/audio_engine.js',
  'core/engine/prop_lifecycle.js', 'core/engine/batch_static.js', 'core/props/shared_props.js',
  'core/engine/water_bridge.js', 'core/engine/optional/water_spec.js',
  'core/overview/overview_camera.js', 'core/overview/overview_interact.js',
  'core/wildlife/wildlife_base.js',
  'core/wildlife/species/aquatic.js',
  'core/wildlife/species/insects_cave.js',
  'core/wildlife/species/mammals_pets.js',
  'core/wildlife/species/mammals_wild.js',
  'core/wildlife/species/perching_birds.js',
  'core/wildlife/species/sky_birds.js',
  'core/wildlife/species/waterfowl.js',
  'core/wildlife/world_adapter.js',
];
for (const rel of loadSeq) {
  loadJs(rel);
  if (rel === 'core/props/shared_props.js') vm.runInContext('var HKProps = window.HKProps;', sb);
  if (rel === 'core/overview/overview_interact.js') {
    vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch(_){} } }', sb);
  }
}

const runtimeRes = vm.runInContext(`(function(){
  const T = window.THREE;
  const oi = window.HKOverviewInteract;
  const wv3 = window.__HIKARI_WILDLIFE_V3__;
  const errs = [];
  if (!oi) { errs.push('[W2] Missing HKOverviewInteract'); return { errs, checked: 0 }; }
  if (!wv3) { errs.push('[W2] Missing __HIKARI_WILDLIFE_V3__'); return { errs, checked: 0 }; }

  // Bind renderer/camera/scene to HKOverviewInteract
  if (typeof oi.init === 'function') oi.init({ renderer, camera, scene });
  else if (typeof oi.attach === 'function') oi.attach(renderer, camera, scene);

  const targets = oi.getClickTargets().filter(t => t && t.category === 'wildlife');
  if (targets.length === 0) {
    errs.push('[W2] ZERO wildlife targets registered in HKOverviewInteract');
    return { errs, checked: 0 };
  }

  scene.updateMatrixWorld(true);
  const wp = new T.Vector3();
  const rect = renderer.domElement.getBoundingClientRect();
  const cx = rect.left + rect.width * 0.5;
  const cy = rect.top + rect.height * 0.5;

  let checked = 0;
  for (const t of targets) {
    const hitObj = Array.isArray(t.objects) ? t.objects[0] : (t.object || t.mesh);
    if (!hitObj) { errs.push('[W2] Target missing object: ' + t.id); continue; }
    hitObj.getWorldPosition(wp);
    camera.position.set(wp.x, wp.y + 0.6, wp.z + 2.2);
    camera.lookAt(wp);
    camera.updateMatrixWorld(true);
    camera.updateProjectionMatrix();

    // 1) Hover ON animal -> pointer cursor + tooltip
    const hov = oi.hoverAt(cx, cy);
    if (!hov || !hov.cls || hov.cls.kind !== 'registered') {
      errs.push('[W2] Hover missed wildlife target: ' + t.id + ' (' + t.label + ')');
      continue;
    }
    if (renderer.domElement.style.cursor !== 'pointer') {
      errs.push('[W2] Cursor did not switch to pointer for: ' + t.id);
    }
    if (!hov.label || /[（(]/.test(hov.label)) {
      errs.push('[W2] Tooltip label dirty/empty for: ' + t.id + ' -> ' + hov.label);
    }

    // 2) Hover OFF animal (far corner) -> cursor resets to ''
    oi.hoverAt(2, 2);
    if (renderer.domElement.style.cursor !== '') {
      errs.push('[W2] Cursor did not reset after leaving: ' + t.id);
    }

    // 3) Click ON animal -> triggers via HKOverviewInteract cleanly
    const clk = oi.clickAt(cx, cy);
    if (!clk || clk.kind !== 'registered') {
      errs.push('[W2] Click missed wildlife target: ' + t.id);
    }
    checked++;
  }

  // [W3] Mode blocking & foreground occlusion check on first target
  const first = targets[0];
  const firstObj = first.objects[0];
  firstObj.getWorldPosition(wp);
  camera.position.set(wp.x, wp.y + 0.6, wp.z + 2.2);
  camera.lookAt(wp);
  camera.updateMatrixWorld(true);

  for (const flag of ['__hkBinocularActive', '__HK_MODULAR_EDIT_ACTIVE', '__HIKARI_WORKBENCH_ACTIVE']) {
    window[flag] = true;
    const hBlk = oi.hoverAt(cx, cy);
    const cBlk = oi.clickAt(cx, cy);
    if (hBlk !== null || cBlk !== null || renderer.domElement.style.cursor !== '') {
      errs.push('[W3] Mode flag failed to block wildlife interaction: ' + flag);
    }
    window[flag] = false;
  }

  // Opaque foreground wall occlusion test (Plan B)
  const wall = new T.Mesh(
    new T.BoxGeometry(4, 4, 0.2),
    new T.MeshStandardMaterial({ color: 0x666666 })
  );
  wall.position.set(wp.x, wp.y + 0.3, wp.z + 1.1);
  scene.add(wall);
  scene.updateMatrixWorld(true);
  const hOcc = oi.hoverAt(cx, cy);
  if (hOcc !== null || renderer.domElement.style.cursor !== '') {
    errs.push('[W3] Opaque foreground wall failed to occlude wildlife hover!');
  }
  scene.remove(wall);

  return { errs, checked, totalTargets: targets.length };
})();`, sb);

for (const e of runtimeRes.errs) violations.push(e);

console.log('=== UNIFIED WILDLIFE INTERACTION & POINTER-CURSOR GATE ===');
console.log(`[W1] Wildlife files scanned for rogue listeners : ${wildlifeFiles.length}`);
console.log(`[W2] Registered wildlife targets verified       : ${runtimeRes.checked}/${runtimeRes.totalTargets || 0}`);
console.log(`[W3] Mode-block (bino/edit/workbench) & wall occlusion: ${violations.filter(v => v.startsWith('[W3]')).length === 0 ? 'PASS' : 'FAIL'}`);
console.log(`TOTAL VIOLATIONS = ${violations.length}`);
if (violations.length) {
  for (const v of violations) console.error('  ✗', v);
  process.exit(1);
}
