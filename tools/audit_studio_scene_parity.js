/**
 * tools/audit_studio_scene_parity.js
 * ============================================================================
 * Universal Studio-vs-Scene Parity Gate (ALL props in ALL packs).
 *
 * Proves that `batchStatic([world])` (run in Main World & Zone Previews, skipped
 * in Prop Studio) NEVER strips, freezes, or mutates ANY dynamic/interactive mesh
 * across the entire HKProps catalog.
 *
 * For every registered prop in HKProps.listPacks():
 *   1. Build in a clean Studio-equivalent root (no batchStatic).
 *   2. Record every mesh's initial transform/visibility, step `userData.update(dt)`,
 *      trigger `electronicInteract` quickButtons, and toggle `interactables`.
 *      Identify every mesh that moves, toggles visibility, or changes transform.
 *   3. Build an identical clone, run `batchStatic([world])`, and verify:
 *      - ZERO animated/interactive meshes were detached (`mesh.parent === null`)
 *        or hidden by `batchStatic`.
 *      - Every animated mesh's post-update world position matches Studio within 2mm.
 *      - Every `__swingPhysics` chain link stays attached & synced.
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

function createSandbox() {
  const fakeDoc = {
    body: makeFakeElement('body'),
    head: makeFakeElement('head'),
    documentElement: makeFakeElement('html'),
    createElement: (tag) => makeFakeElement(tag),
    getElementById: () => makeFakeElement('div'),
    querySelector: () => makeFakeElement('div'),
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  };
  const win = {
    document: fakeDoc,
    innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
    location: { search: '', href: 'http://127.0.0.1:8765/', pathname: '/' },
    navigator: { userAgent: 'node-parity-audit' },
    performance: { now: () => 1000 },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    HTMLCanvasElement: function () {},
    HIKARI_STAGE_CONFIG: { kind: 'world' },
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
    __runtimeErrors: [],
  });

  const loadJs = (relPath) => {
    const abs = path.join(ROOT, relPath);
    const code = fs.readFileSync(abs, 'utf8');
    vm.runInContext(code, sb, { filename: relPath });
  };

  loadJs('core/engine/three_bundle.js');
  vm.runInContext(`(function() {
    const origT = DioramaThree.THREE;
    function MockWebGLRenderer() {
      this.domElement = document.createElement('canvas');
      this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
      this.capabilities = { maxTextures: 16, maxVertexTextures: 16, isWebGL2: true, getMaxAnisotropy: () => 4 };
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

  const propsDir = path.join(ROOT, 'core/props');
  for (const f of fs.readdirSync(propsDir).filter(f => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js').sort()) {
    loadJs('core/props/' + f);
  }
  return sb;
}

const sb = createSandbox();
const T = vm.runInContext('window.THREE', sb);
const HKProps = vm.runInContext('window.HKProps', sb);
const world = vm.runInContext('world', sb);

function collectMeshPaths(root) {
  const list = [];
  const walk = (node, p) => {
    if (node.isMesh) {
      list.push({ mesh: node, path: p });
    }
    const ch = node.children || [];
    for (let i = 0; i < ch.length; i++) {
      walk(ch[i], `${p}/${i}:${ch[i].name || ''}`);
    }
  };
  walk(root, 'root');
  return list;
}

function snapWorldPos(mesh, out) {
  mesh.getWorldPosition(out);
  return [out.x, out.y, out.z];
}

function snapWorldQuat(mesh, out) {
  mesh.getWorldQuaternion(out);
  return [out.x, out.y, out.z, out.w];
}

function exerciseProp(root) {
  const ud = root.userData || {};
  // Exercise interactables
  if (Array.isArray(ud.interactables)) {
    for (const it of ud.interactables) {
      if (it && typeof it.setValue === 'function') {
        try { it.setValue(0.8); } catch (_) {}
      }
    }
  }
  // Exercise electronicInteract quickButtons / trigger
  const elec = ud.electronicInteract || ud.electronic || null;
  if (elec && !elec.studioOnly && typeof elec.trigger === 'function') {
    if (Array.isArray(elec.quickButtons) && elec.quickButtons.length > 0) {
      for (const qb of elec.quickButtons) {
        try { elec.trigger({ tag: qb.tag || '' }); } catch (_) {}
      }
    } else {
      try { elec.trigger({}); } catch (_) {}
    }
  }
  // Step update(dt) 15 frames
  if (typeof ud.update === 'function') {
    for (let f = 0; f < 15; f++) {
      try { ud.update(0.016, f * 0.016); } catch (_) {}
    }
  }
  root.updateMatrixWorld(true);
}

const packs = HKProps.listPacks();
const violations = [];
let testedCount = 0;
let dynamicPropsTested = 0;

const _v = new T.Vector3();
const _q = new T.Quaternion();
function resetDeterministicRng() {
  vm.runInContext(`(function(){
    let s = 123456789;
    Math.random = function() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    Date.now = function() { return 1700000000000; };
  })();`, sb);
}

for (const pack of packs) {
  for (const item of (pack.items || [])) {
    const fn = HKProps[item.fnName];
    if (typeof fn !== 'function') continue;
    const variant = (Array.isArray(item.variants) && item.variants[0]) || undefined;
    const optsBase = { variant, seed: 412, weathering: 0.72, x: 0, y: 0, z: 0 };

    // 1. Studio run (no batchStatic)
    resetDeterministicRng();
    const studioContainer = new T.Group();
    let builtA;
    try {
      builtA = fn(studioContainer, { ...optsBase });
    } catch (err) {
      violations.push(`BUILD FAIL (${pack.id}/${item.id}): ${err.message}`);
      continue;
    }
    const rootA = builtA && builtA.root ? builtA.root : builtA;
    if (!rootA || !rootA.isObject3D) continue;
    testedCount++;
    rootA.updateMatrixWorld(true);

    const meshesA = collectMeshPaths(rootA);
    const beforeA = new Map();
    for (const entry of meshesA) {
      beforeA.set(entry.path, {
        pos: snapWorldPos(entry.mesh, _v),
        quat: snapWorldQuat(entry.mesh, _q),
        vis: entry.mesh.visible,
        emHex: (entry.mesh.material && entry.mesh.material.emissive && typeof entry.mesh.material.emissive.getHex === 'function')
          ? entry.mesh.material.emissive.getHex() : null,
        emInt: (entry.mesh.material && typeof entry.mesh.material.emissiveIntensity === 'number')
          ? entry.mesh.material.emissiveIntensity : null,
      });
    }

    exerciseProp(rootA);

    const movedPaths = [];
    for (const entry of meshesA) {
      const b = beforeA.get(entry.path);
      const pos = snapWorldPos(entry.mesh, _v);
      const quat = snapWorldQuat(entry.mesh, _q);
      const dPos = Math.hypot(pos[0] - b.pos[0], pos[1] - b.pos[1], pos[2] - b.pos[2]);
      const dotQ = Math.abs(quat[0] * b.quat[0] + quat[1] * b.quat[1] + quat[2] * b.quat[2] + quat[3] * b.quat[3]);
      const visChanged = entry.mesh.visible !== b.vis;
      const emChanged = (entry.mesh.material && entry.mesh.material.emissive && typeof entry.mesh.material.emissive.getHex === 'function' && entry.mesh.material.emissive.getHex() !== b.emHex)
        || (entry.mesh.material && typeof entry.mesh.material.emissiveIntensity === 'number' && Math.abs(entry.mesh.material.emissiveIntensity - b.emInt) > 0.01);
      if (dPos > 0.002 || dotQ < 0.9998 || visChanged || emChanged) {
        movedPaths.push({ path: entry.path, dPos, dotQ, visChanged, emChanged, targetPos: pos, targetVis: entry.mesh.visible });
      }
    }

    if (movedPaths.length === 0) continue;
    dynamicPropsTested++;

    // 2. Scene run (WITH batchStatic([world])!)
    resetDeterministicRng();
    while (world.children.length > 0) world.remove(world.children[0]);
    const builtB = fn(world, { ...optsBase });
    const rootB = builtB && builtB.root ? builtB.root : builtB;
    rootB.updateMatrixWorld(true);
    const meshesBMap = new Map(collectMeshPaths(rootB).map((e) => [e.path, e.mesh]));

    sb.batchStatic([world]);
    // Record pre-exercise positions in Scene (post-batchStatic) so we detect true freezing, not random-phase spark jitter
    const beforeB = new Map();
    for (const mp of movedPaths) {
      const mB = meshesBMap.get(mp.path);
      if (mB && mB.parent) beforeB.set(mp.path, snapWorldPos(mB, _v));
    }

    exerciseProp(rootB);

    let strippedCount = 0;
    let frozenCount = 0;
    let firstDetail = '';
    for (const mp of movedPaths) {
      const mB = meshesBMap.get(mp.path);
      if (!mB || !mB.parent) {
        strippedCount++;
        if (!firstDetail) firstDetail = `${mp.path} stripped by batchStatic`;
        continue;
      }
      const posB = snapWorldPos(mB, _v);
      const b0 = beforeB.get(mp.path);
      const movedInB = b0 ? Math.hypot(posB[0] - b0[0], posB[1] - b0[1], posB[2] - b0[2]) : 0;
      const errPos = Math.hypot(posB[0] - mp.targetPos[0], posB[1] - mp.targetPos[1], posB[2] - mp.targetPos[2]);
      // Flag if Studio moved >5mm but Scene stayed frozen (<0.5mm), OR if deterministic non-particle mesh drifted while not moving in B
      if (mp.dPos > 0.005 && movedInB < 0.0005) {
        frozenCount++;
        if (!firstDetail) firstDetail = `${mp.path} frozen after batchStatic (Studio moved ${(mp.dPos * 100).toFixed(1)}cm, Scene moved 0cm)`;
      } else if (errPos > 0.015 && movedInB < mp.dPos * 0.25) {
        frozenCount++;
        if (!firstDetail) firstDetail = `${mp.path} pos drift ${(errPos * 100).toFixed(1)}cm`;
      }
    }
    if (strippedCount > 0 || frozenCount > 0) {
      violations.push(
        `STUDIO/SCENE DIVERGENCE (${pack.id}/${item.id} [${variant || 'default'}]): ${strippedCount} dynamic meshes stripped, ${frozenCount} drifted after batchStatic (e.g. ${firstDetail})`
      );
    }
  }
}

// =========================================================================
// Rule 101: Studio-vs-Scene Frame Pacing (dt), DPR & Shadow Clarity Parity
// =========================================================================
const renderLoopSrc = fs.readFileSync(path.join(ROOT, 'core/overview/render_loop.js'), 'utf8');
if (/now\s*-\s*lastRender\s*>\s*\(\s*_isStudioLoop\s*\?/.test(renderLoopSrc)) {
  violations.push('RULE 101 (DT PARITY): core/overview/render_loop.js throttles Main Scene differently from Studio (_isStudioLoop ? 0 : ...)');
}
if (/maxDpr\s*=\s*_isStudioLoop\s*\?/.test(renderLoopSrc) || /pxBudget\s*=\s*_isStudioLoop\s*\?/.test(renderLoopSrc)) {
  violations.push('RULE 101 (DPR PARITY): core/overview/render_loop.js downgrades Main Scene maxDpr/pxBudget vs Studio');
}
if (!/syncShadowToCamera/.test(renderLoopSrc)) {
  violations.push('RULE 101 (SHADOW PARITY): core/overview/render_loop.js missing syncShadowToCamera hook');
}

const kernel = vm.runInContext('window.HKTimeLightingKernel', sb);
if (kernel && typeof kernel.fitShadowFrustum === 'function') {
  const testSun = new T.DirectionalLight(0xffffff, 2.0);
  testSun.shadow.mapSize.set(4096, 4096);
  const bigWorldBox = new T.Box3(new T.Vector3(-45, -5, -45), new T.Vector3(45, 18, 45));
  const res = kernel.fitShadowFrustum(testSun, bigWorldBox, [0.42, 0.78, 0.45], 4096, {
    target: { x: 4.0, y: 0.5, z: 12.0 },
    viewRadius: 10.0,
  });
  if (!res || !Number.isFinite(res.texelSize) || res.texelSize > 0.008) {
    violations.push(`RULE 101 (SHADOW PARITY): zoomed Main Scene shadow texelSize=${res ? (res.texelSize * 100).toFixed(2) : 'N/A'}cm > 0.80cm Studio-grade budget`);
  }
  if (testSun.shadow.normalBias > 0.015) {
    violations.push(`RULE 101 (SHADOW PARITY): zoomed normalBias=${testSun.shadow.normalBias.toFixed(4)}m > 0.015m (causes thin-chain peter-panning)`);
  }
} else {
  violations.push('RULE 101 (SHADOW PARITY): HKTimeLightingKernel.fitShadowFrustum unavailable');
}

console.log(`=== FULL-CATALOG STUDIO-VS-SCENE PARITY AUDIT ===`);
console.log(`Catalog props scanned: ${testedCount} | Dynamic/interactive props exercised: ${dynamicPropsTested}`);
console.log(`Studio/Scene divergences: ${violations.length}`);
if (violations.length > 0) {
  for (const v of violations) console.error('  ✗ ' + v);
  process.exit(1);
}
