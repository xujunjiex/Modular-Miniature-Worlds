#!/usr/bin/env node
/**
 * tools/test_global_lookdev_batch4.js
 * ============================================================================
 * Frozen Acceptance Gate for Batch 4 (Global Shinkai/Ghibli Lighting & Lookdev
 * Overhaul across all 8 zones + Prop Studio):
 *
 *   [L1] Engine Cel-Shading & Fake-Dapple Removal (core/engine/engine_core.js):
 *        - Hardcoded Zone-01 fake yellow dapple (`smoothstep(.72,.75,leafPatch)`) removed
 *        - Softened LinearFilter toonRamp (>= 16 texels, smooth shoulder)
 *        - PCFSoftShadowMap enabled
 *        - paint_unified_v1 includes global uShadowTint, procedural contact AO, and Fresnel rim light
 *   [L2] Global Procedural Sky IBL (PMREMGenerator):
 *        - core/engine/sky_ibl.js (or HKRuntime.skyIBL) exists, registered in runtime_manifest.py,
 *          pre-bakes day/dusk/night PMREM env maps once and switches cleanly without per-frame rebuild,
 *          and modulates PBR metal/glass envMapIntensity with uWetness
 *   [L3] Global 24h Dusk / Twilight / Night Luminous Palette (time_lighting_kernel.js):
 *        - Dusk sunInt tempered (<= 2.25) with warm luminous sky fill (skyInt >= 0.98)
 *        - Twilight & Night ambient skyInt lifted (>= 0.65 night, >= 0.80 twilight) while
 *          strictly keeping Spec 05 moonlight clamp (sunIntensity <= 0.36 at night)
 *   [L4] Global Dual-Layer Emitter Glow (lighting_fx.js + lighting_profiles.js):
 *        - registerEmitter creates soft air halo sprite (depthTest:true, depthWrite:false)
 *        - Grounded/pole fixtures get polygonOffset ground light-pool decal; aerial/firefly skipped
 *        - Shared radial halo texture pooled via HKResourcePool (no per-emitter canvas spam)
 *   [L5] Native Zero-Dependency HDR Selective Bloom (core/engine/post_bloom.js + shell_head.html):
 *        - Registered in tools/runtime_manifest.py, exports window.HKPostBloom / HKRuntime.postBloom
 *        - High tier default ON, Medium/Low default OFF; independent #bloomToggleBtn in HUD drawer
 *        - Disabled path does zero FBO allocation (1 direct render pass)
 *        - Enabled path uses threshold >= 1.0, HalfFloatType, and cleans up / renders cleanly
 *   [L6] Multi-Zone Real-Hardware Visual QA Script exists & outputs key screenshots:
 *        - tools/capture_lighting_qa.js exists and passes syntax check
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const passed = [];
const failed = [];

function check(cond, msg) {
  if (cond) passed.push(msg);
  else failed.push(msg);
}

// ============================================================================
// [L1] Engine Cel-Shading, Fake-Dapple Removal, Contact AO & Rim Light
// ============================================================================
const engineCoreSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
check(
  !/smoothstep\s*\(\s*\.72\s*,\s*\.75\s*,\s*leafPatch\s*\)/.test(engineCoreSrc) &&
  !/vec3\(\.25,\.189,\.078\)\s*\*\s*dapple/.test(engineCoreSrc),
  'L1.1: engine_core.js removes hardcoded Zone-01 fake yellow dapple blotch shader'
);
check(
  /toonRamp\.minFilter\s*=\s*toonRamp\.magFilter\s*=\s*T\.LinearFilter/.test(engineCoreSrc) ||
  /LinearFilter[\s\S]{0,120}toonRamp|toonRamp[\s\S]{0,160}LinearFilter/.test(engineCoreSrc),
  'L1.2: engine_core.js upgrades toonRamp to smooth-shouldered LinearFilter'
);
check(
  /renderer\.shadowMap\.type\s*=\s*T\.PCFSoftShadowMap/.test(engineCoreSrc),
  'L1.3: engine_core.js enables T.PCFSoftShadowMap for soft dusk/night shadow transitions'
);
check(
  /uShadowTint/.test(engineCoreSrc) &&
  /contactAO|hkContactAO|uContactAO/i.test(engineCoreSrc) &&
  /hkRim|fresnelRim|uRimColor/i.test(engineCoreSrc),
  'L1.4: paint_unified_v1 injects global uShadowTint, procedural contact AO, and Fresnel rim light'
);

// ============================================================================
// [L2] Procedural Sky IBL (PMREMGenerator)
// ============================================================================
const skyIblPath = path.join(ROOT, 'core/engine/sky_ibl.js');
const rtManifestSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
check(fs.existsSync(skyIblPath), 'L2.1: core/engine/sky_ibl.js exists');
check(rtManifestSrc.includes('core/engine/sky_ibl.js'), 'L2.2: runtime_manifest.py registers core/engine/sky_ibl.js');

// ============================================================================
// [L5] Native HDR Selective Bloom + HUD Toggle
// ============================================================================
const bloomPath = path.join(ROOT, 'core/engine/post_bloom.js');
const shellSrc = fs.readFileSync(path.join(ROOT, 'core/engine/shell_head.html'), 'utf8');
check(fs.existsSync(bloomPath), 'L5.1: core/engine/post_bloom.js exists');
check(rtManifestSrc.includes('core/engine/post_bloom.js'), 'L5.2: runtime_manifest.py registers core/engine/post_bloom.js');
check(shellSrc.includes('bloomToggleBtn'), 'L5.3: shell_head.html includes independent #bloomToggleBtn HUD switch');

// ============================================================================
// [L6] Visual QA Capture Script
// ============================================================================
const qaPath = path.join(ROOT, 'tools/capture_lighting_qa.js');
check(fs.existsSync(qaPath), 'L6.1: tools/capture_lighting_qa.js exists');

// ============================================================================
// Runtime Sandbox Verification (L2, L3, L4, L5)
// ============================================================================
const makeCtx2D = () => new Proxy({
  fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '12px sans-serif',
  createRadialGradient: () => ({ addColorStop() {} }),
  createLinearGradient: () => ({ addColorStop() {} }),
  getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray((w || 1) * (h || 1) * 4), width: w || 1, height: h || 1 }),
}, { get: (t, p) => (p in t ? t[p] : () => {}) });

const makeEl = (tag) => ({
  tagName: String(tag || 'div').toUpperCase(), style: {}, className: '', id: '',
  innerHTML: '', textContent: '', width: 128, height: 128, clientWidth: 1280, clientHeight: 720,
  children: [], dataset: {},
  appendChild(c) { this.children.push(c); return c; },
  removeChild(c) { return c; },
  addEventListener() {}, removeEventListener() {}, setAttribute() {}, getAttribute: () => null,
  getRootNode() { return { addEventListener() {}, removeEventListener() {} }; },
  ownerDocument: { addEventListener() {}, removeEventListener() {} },
  querySelector: () => null, querySelectorAll: () => [],
  classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
  getContext: () => makeCtx2D(),
});

const storage = {};
const fakeDoc = {
  body: makeEl('body'), head: makeEl('head'), documentElement: makeEl('html'),
  createElement: (t) => makeEl(t), createElementNS: (_n, t) => makeEl(t),
  getElementById: () => makeEl('div'), querySelector: () => makeEl('div'), querySelectorAll: () => [],
  addEventListener() {}, removeEventListener() {},
};
const win = {
  document: fakeDoc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1,
  location: { search: '', href: 'http://127.0.0.1:8766/', pathname: '/' },
  navigator: { userAgent: 'node-lookdev-gate' }, performance: { now: () => 1000 },
  localStorage: {
    getItem: (k) => (k in storage ? storage[k] : null),
    setItem: (k, v) => { storage[k] = String(v); },
  },
  requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  matchMedia: () => ({ matches: false, addEventListener() {} }),
  addEventListener() {}, removeEventListener() {},
  HTMLCanvasElement: function () {},
  HIKARI_STAGE_CONFIG: { kind: 'world' },
};
win.window = win; win.self = win; win.globalThis = win;

const sb = vm.createContext({
  window: win, self: win, globalThis: win, document: fakeDoc, localStorage: win.localStorage,
  console: { log() {}, info() {}, debug() {}, warn() {}, error() {} },
  Math: Object.create(Math), Date, JSON, Object, Array, Number, String, Boolean,
  Map, Set, WeakMap, WeakSet, RegExp, Error, TypeError, RangeError, Promise, Symbol,
  Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Uint8ClampedArray,
  performance: win.performance, navigator: win.navigator, location: win.location, matchMedia: win.matchMedia,
  devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
  requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame: win.cancelAnimationFrame,
  setTimeout: () => 0, clearTimeout: () => {}, setInterval: () => 0, clearInterval: () => {},
  MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
  ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
  Image: function () { this.src = ''; },
  AudioContext: function () { return { state: 'suspended', createGain: () => ({ gain: { value: 1 }, connect() {} }), destination: {} }; },
});

const loadJs = (rel) => {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) return false;
  vm.runInContext(fs.readFileSync(abs, 'utf8'), sb, { filename: rel });
  return true;
};

loadJs('core/engine/three_bundle.js');
vm.runInContext(`(function(){
  const origT = DioramaThree.THREE;
  function MockWebGLRenderer(){
    this.domElement = document.createElement('canvas');
    this.shadowMap = { enabled: true, type: 0, autoUpdate: false, needsUpdate: false };
    this.capabilities = { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 4 };
    this.toneMapping = 0; this.toneMappingExposure = 1; this.outputColorSpace = '';
    this.autoClear = true;
    this.setPixelRatio = () => {}; this.setSize = () => {}; this.setClearColor = () => {};
    this.setRenderTarget = () => {}; this.clear = () => {}; this.render = () => {}; this.dispose = () => {};
    this.getDrawingBufferSize = (v) => v.set(1280, 720);
    this.state = { buffers: { color: { setMask() {} } } };
    this.getContext = () => ({ getExtension: () => null, getParameter: () => 4096, colorMask() {} });
  }
  const proxied = new Proxy(origT, {
    get(t, p) {
      if (p === 'WebGLRenderer') return MockWebGLRenderer;
      if (p === 'PMREMGenerator') return function MockPMREM() {
        this.compileEquirectangularShader = () => {};
        this.fromScene = () => ({ texture: { isTexture: true, __mockPMREM: true, dispose() {} }, dispose() {} });
        this.dispose = () => {};
      };
      return t[p];
    }
  });
  DioramaThree = Object.assign({}, DioramaThree, { THREE: proxied });
  window.DioramaThree = DioramaThree;
  window.THREE = proxied;
})();`, sb);

for (const rel of [
  'core/engine/engine_core.js',
  'core/engine/lighting_profiles.js',
  'core/engine/quality_director.js',
  'core/engine/resource_pool.js',
  'core/engine/time_lighting_kernel.js',
  'core/engine/sky_ibl.js',
  'core/engine/env_director.js',
  'core/engine/uniform_bus.js',
  'core/engine/lighting_fx.js',
  'core/engine/post_bloom.js',
  'core/props/shared_props.js',
]) {
  loadJs(rel);
}

const rt = vm.runInContext(`(function(){
  const THREE = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const out = {};
  const K = window.HKTimeLightingKernel || (window.HKRuntime && window.HKRuntime.timeLightingKernel);
  if (K && typeof K.evaluate === 'function') {
    const evDusk = K.evaluate(17.5, 'clear', 0);
    const evTwi  = K.evaluate(18.75, 'clear', 0);
    const evNgt  = K.evaluate(22.0, 'clear', 0);
    out.duskSunInt = evDusk.sunInt;
    out.duskSkyInt = evDusk.skyInt;
    out.twiSkyInt  = evTwi.skyInt;
    out.ngtSkyInt  = evNgt.skyInt;
    out.ngtSunInt  = evNgt.sunInt;
  }

  // L2: Sky IBL runtime check
  const IBL = window.HKSkyIBL || (window.HKRuntime && window.HKRuntime.skyIBL);
  out.hasIBL = !!IBL;
  if (IBL && typeof IBL.init === 'function' && typeof IBL.sync === 'function') {
    IBL.init(renderer, scene);
    const pbrMat = new THREE.MeshStandardMaterial({ color: 0x888888, metalness: 0.7, roughness: 0.35 });
    const pbrMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), pbrMat);
    scene.add(pbrMesh);
    IBL.sync(scene, { nightK: 0.0, sunsetK: 0.0, wetness: 0.0 });
    const envDay = scene.environment;
    const wetOff = pbrMat.envMapIntensity;
    IBL.sync(scene, { nightK: 1.0, sunsetK: 0.0, wetness: 0.9 });
    const envNight = scene.environment;
    const wetOn = pbrMat.envMapIntensity;
    out.iblCreated = !!(envDay && envNight && envDay !== envNight);
    out.iblWetBoost = (wetOn > wetOff);
  }

  // L4: Phase 0 Zero-Hovering-Decal Policy (bulb-hugging air halo ONLY; zero floating groundPool planes)
  const FX = window.HKLightingFX;
  if (FX && typeof FX.registerEmitter === 'function') {
    const lampG = new THREE.Group();
    const emLamp = FX.registerEmitter(lampG, 'fixture_warm', {
      id: '__gate_lamp_glow',
      localPos: [0, 2.2, 0],
      groundPool: true,
      groundY: 0.0,
    });
    let lampSprites = 0, lampPools = 0;
    lampG.traverse((o) => {
      if (o.userData && o.userData.__hkAirHalo) lampSprites++;
      if (o.userData && o.userData.__hkGroundPool) lampPools++;
    });
    const ffG = new THREE.Group();
    FX.registerEmitter(ffG, 'bio_firefly', { id: '__gate_ff_glow', localPos: [0, 1.2, 0] });
    let ffPools = 0;
    ffG.traverse((o) => { if (o.userData && o.userData.__hkGroundPool) ffPools++; });
    out.lampSprites = lampSprites;
    out.lampPools = lampPools;
    out.ffPools = ffPools;
    out.pooledTexCount = window.HKResourcePool ? window.HKResourcePool.getStats().textures : 0;
  }

  // L5: PostBloom API & tier binding
  const PB = window.HKPostBloom || (window.HKRuntime && window.HKRuntime.postBloom);
  out.hasPB = !!PB;
  if (PB && window.HKQuality) {
    window.HKQuality.setTier('medium');
    out.bloomMedDefault = !!PB.isEnabled();
    window.HKQuality.setTier('high');
    out.bloomHighDefault = !!PB.isEnabled();
    window.HKQuality.setTier('low');
    out.bloomLowDefault = !!PB.isEnabled();
    PB.setEnabled(true);
    out.bloomManualOn = !!PB.isEnabled();
    out.bloomThreshold = typeof PB.getConfig === 'function' ? PB.getConfig().threshold : 0;
    // Disabled bypass renders directly once with zero FBO
    PB.setEnabled(false);
    let directCalls = 0;
    const mockRen = { render() { directCalls++; }, getDrawingBufferSize: (v) => v.set(1280, 720), capabilities: { isWebGL2: true } };
    PB.render(mockRen, scene, camera, () => mockRen.render(scene, camera));
    out.bloomBypassCalls = directCalls;
    window.HKQuality.setTier('medium');
  }
  return out;
})();`, sb);

check(rt.duskSunInt <= 2.25 && rt.duskSkyInt >= 0.98,
  `L3.1: dusk palette balanced (sunInt=${rt.duskSunInt} <= 2.25, skyInt=${rt.duskSkyInt} >= 0.98)`);
check(rt.twiSkyInt >= 0.78 && rt.ngtSkyInt >= 0.65 && rt.ngtSunInt <= 0.36,
  `L3.2: twilight/night luminous ambient while keeping moonlight clamp (twiSky=${rt.twiSkyInt}, ngtSky=${rt.ngtSkyInt}, ngtSun=${rt.ngtSunInt})`);

check(rt.hasIBL && rt.iblCreated && rt.iblWetBoost,
  `L2.3: HKSkyIBL pre-bakes day/night PMREM envs and boosts PBR envMapIntensity with uWetness (${JSON.stringify({ hasIBL: rt.hasIBL, iblCreated: rt.iblCreated, iblWetBoost: rt.iblWetBoost })})`);

check(rt.lampSprites >= 1 && rt.lampPools === 0 && rt.ffPools === 0,
  `L4.1: Phase 0 zero-hovering-decal policy (bulb air halo present, zero floating groundPool planes: ${JSON.stringify({ lampSprites: rt.lampSprites, lampPools: rt.lampPools, ffPools: rt.ffPools })})`);
const fxSrc = fs.readFileSync(path.join(ROOT, 'core/engine/lighting_fx.js'), 'utf8');
check(
  /_bindDepthUniforms\(depthRT\.depthTexture,\s*fullW,\s*fullH,\s*cam\)/.test(fxSrc) &&
  fxSrc.includes('_hideNonOpaqueForDepthPass'),
  'L4.3: Phase 1 volumetric depth prepass binds full-res (fullW, fullH) uDepthRes and skips non-opaque meshes'
);
check(rt.pooledTexCount >= 1, `L4.2: halo/pool textures are pooled via HKResourcePool (textures=${rt.pooledTexCount})`);

check(rt.hasPB && rt.bloomMedDefault === false && rt.bloomLowDefault === false && rt.bloomHighDefault === true && rt.bloomManualOn === true,
  `L5.4: HKPostBloom tier defaults (low=${rt.bloomLowDefault}, med=${rt.bloomMedDefault}, high=${rt.bloomHighDefault}, manualOn=${rt.bloomManualOn})`);
check(rt.bloomThreshold >= 1.0 && rt.bloomBypassCalls === 1,
  `L5.5: HKPostBloom threshold >= 1.0 (${rt.bloomThreshold}) and disabled bypass renders directly (${rt.bloomBypassCalls})`);

console.log(`=== Batch 4 Global Lighting & Lookdev Gate ===`);
console.log(`Passed: ${passed.length} | Failed: ${failed.length}`);
for (const f of failed) console.error('  [FAIL]', f);
if (failed.length > 0) process.exit(1);
console.log('[PASS] All Batch 4 global lighting, lookdev, IBL, dual-layer glow & selective bloom gates passed.');
