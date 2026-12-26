#!/usr/bin/env node
/**
 * tools/test_quality_tiers_and_perf_budget.js
 * ============================================================================
 * Frozen Acceptance Gate for Batch 1 (Performance Overhaul + Low/Medium/High
 * Global Lighting & Quality Tiers + Lighting Profile SSOT):
 *
 *   [Q1] core/engine/lighting_profiles.js SSOT + decay >= 1.5 / penumbra >= 0.85
 *   [Q2] core/engine/quality_director.js Low/Medium/High ZGD tier contract + HUD
 *   [Q3] HKLightingFX.renderWithDepthTruncation depth-only overrideMaterial +
 *        zero double shadow-pass + low-tier zero prepass
 *   [Q4] Zero per-frame waste: shadowMap.autoUpdate=false, single lighting apply,
 *        no empty catches in render_loop, no fake _groundVisibleFlush update,
 *        makeToonMat shared cache, firefly anchors centroid, zero cafeLight dead light
 *   [Q5] Real 3D post-batch performance budgets across zones 01 / 02 / 06 / 07
 *        (11-slot pool, Draw Call drop, Unique Material drop, micro-prop castShadow=false)
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const failures = [];
const okLog = [];

function check(cond, msg) {
  if (cond) okLog.push(msg);
  else failures.push(msg);
}

function makeCanvas2DContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({
    fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, globalCompositeOperation: 'source-over',
    shadowColor: 'transparent', shadowBlur: 0, shadowOffsetX: 0, shadowOffsetY: 0,
    measureText: (s) => ({ width: String(s || '').length * 7 }),
    getLineDash: () => [],
    createLinearGradient: () => grad, createRadialGradient: () => grad, createPattern: () => ({}),
    getImageData: (_x, _y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w || 1) * Math.max(1, h || 1) * 4), width: w || 1, height: h || 1 }),
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w || 1) * Math.max(1, h || 1) * 4), width: w || 1, height: h || 1 }),
  }, { get: (t, p) => (p in t ? t[p] : noop) });
}

function makeFakeElement(tag) {
  const style = new Proxy({}, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return t[k] || ''; } });
  const classes = new Set();
  return {
    tagName: String(tag || 'div').toUpperCase(),
    style, className: '', id: '', innerHTML: '', textContent: '', value: '-2.15',
    width: 128, height: 128, clientWidth: 1280, clientHeight: 720,
    children: [], dataset: {},
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { const i = this.children.indexOf(c); if (i >= 0) this.children.splice(i, 1); return c; },
    remove() {},
    addEventListener() {}, removeEventListener() {},
    getRootNode() { return { addEventListener() {}, removeEventListener() {} }; },
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
    setAttribute(k, v) { this[k] = v; }, getAttribute(k) { return this[k] || null; },
    querySelector() { return makeFakeElement('div'); },
    querySelectorAll() { return []; },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    classList: {
      add(c) { classes.add(c); },
      remove(c) { classes.delete(c); },
      toggle(c, f) { if (f === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); } else if (f) classes.add(c); else classes.delete(c); },
      contains(c) { return classes.has(c); },
    },
    getContext: () => makeCanvas2DContext(),
    toDataURL: () => 'data:image/png;base64,',
  };
}

function bootEngineSandbox(zoneId, opts = {}) {
  const warnings = [];
  const storage = {};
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
    document: fakeDoc, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 2,
    location: { search: opts.search || (zoneId ? '?zone=' + zoneId : ''), href: 'http://127.0.0.1:8765/', pathname: '/' },
    navigator: { userAgent: 'node-perf-gate' },
    performance: { now: () => 1000 },
    localStorage: {
      getItem: (k) => (k in storage ? storage[k] : null),
      setItem: (k, v) => { storage[k] = String(v); },
      removeItem: (k) => { delete storage[k]; },
    },
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    HTMLCanvasElement: function () {},
    HIKARI_STAGE_CONFIG: zoneId ? { kind: 'zone', zone: zoneId } : { kind: 'world' },
  };
  win.window = win; win.self = win; win.globalThis = win;

  const sb = vm.createContext({
    window: win, self: win, globalThis: win, document: fakeDoc, localStorage: win.localStorage,
    console: {
      log() {},
      info() {},
      debug() {},
      warn(...args) { warnings.push(args.map(String).join(' ')); },
      error(...args) { warnings.push('[ERR] ' + args.map(String).join(' ')); },
    },
    Math: Object.create(Math), Date, JSON, Object, Array, Number, String, Boolean,
    Map, Set, WeakMap, WeakSet, RegExp, Error, TypeError, RangeError, Promise, Symbol,
    Float32Array, Float64Array, Int32Array, Uint32Array, Uint16Array, Int16Array, Uint8Array, Uint8ClampedArray,
    performance: win.performance, navigator: win.navigator, location: win.location, matchMedia: win.matchMedia,
    devicePixelRatio: 2, innerWidth: 1280, innerHeight: 720,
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
      this.shadowMap = { enabled: false, type: 0, autoUpdate: true, needsUpdate: false };
      this.capabilities = { isWebGL2: true, maxTextureSize: 4096, getMaxAnisotropy: () => 4 };
      this.toneMapping = 0; this.toneMappingExposure = 1; this.outputColorSpace = '';
      this._pixelRatio = 1; this._w = 1280; this._h = 720;
      this.setPixelRatio = (pr) => { this._pixelRatio = pr; };
      this.getPixelRatio = () => this._pixelRatio;
      this.setSize = (w, h) => { this._w = w; this._h = h; };
      this.getDrawingBufferSize = (v) => v.set(this._w * this._pixelRatio, this._h * this._pixelRatio);
      this.setClearColor = () => {};
      this.setRenderTarget = () => {};
      this.clear = () => {};
      this.render = () => {};
      this.dispose = () => {};
      this.state = { buffers: { color: { setMask() {} } } };
      this.getContext = () => ({ getExtension: () => null, getParameter: () => 4096, colorMask() {} });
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
    'core/engine/lighting_profiles.js',
    'core/engine/quality_director.js',
    'core/engine/scene_helpers.js',
    'core/engine/time_lighting_kernel.js',
    'core/engine/env_director.js',
    'core/engine/uniform_bus.js',
    'core/engine/lighting_fx.js',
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
    if (rel === 'core/props/shared_props.js') vm.runInContext('var HKProps = window.HKProps;', sb);
  }
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch(_){} } }', sb);
  if (opts.loadAllProps !== false) {
    const propsDir = path.join(ROOT, 'core/props');
    for (const f of fs.readdirSync(propsDir).filter(f => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js').sort()) {
      loadJs('core/props/' + f);
    }
  }
  if (zoneId) {
    loadJs('core/zones/split_runtime_shim.js');
    loadJs(`zones/${zoneId}/layout.js`);
    vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks();', sb);
  }
  return { sb, win, warnings, storage };
}

// ============================================================================
// [Q1] Lighting Profiles SSOT & Physical Redlines
// ============================================================================
const lpPath = path.join(ROOT, 'core/engine/lighting_profiles.js');
check(fs.existsSync(lpPath), 'Q1.1: core/engine/lighting_profiles.js exists');

const qdPath = path.join(ROOT, 'core/engine/quality_director.js');
check(fs.existsSync(qdPath), 'Q2.1: core/engine/quality_director.js exists');

const rtManifestSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
check(rtManifestSrc.includes('core/engine/lighting_profiles.js'), 'Q1.2: runtime_manifest.py registers core/engine/lighting_profiles.js');
check(rtManifestSrc.includes('core/engine/quality_director.js'), 'Q2.2: runtime_manifest.py registers core/engine/quality_director.js');

const shellHeadSrc = fs.readFileSync(path.join(ROOT, 'core/engine/shell_head.html'), 'utf8');
check(
  shellHeadSrc.includes('data-quality="low"') &&
  shellHeadSrc.includes('data-quality="medium"') &&
  shellHeadSrc.includes('data-quality="high"'),
  'Q2.3: shell_head.html exposes low/medium/high quality buttons'
);

// ============================================================================
// [Q4 static checks] Zero per-frame waste & clean error tracking
// ============================================================================
const engineCoreSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
check(
  /renderer\.shadowMap\.autoUpdate\s*=\s*false/.test(engineCoreSrc) &&
  !/renderer\.shadowMap\.autoUpdate\s*=\s*true/.test(engineCoreSrc),
  'Q4.1: engine_core.js sets renderer.shadowMap.autoUpdate = false'
);

const renderLoopSrc = fs.readFileSync(path.join(ROOT, 'core/overview/render_loop.js'), 'utf8');
check(
  !/HKModularEdit\.tick[\s\S]{0,80}catch\s*\([^)]*\)\s*\{\s*\}/.test(renderLoopSrc) &&
  !/syncShadowToCamera[\s\S]{0,120}catch\s*\([^)]*\)\s*\{\s*\}/.test(renderLoopSrc) &&
  !/HKLightBudgetGovernor\.tick[\s\S]{0,120}catch\s*\([^)]*\)\s*\{\s*\}/.test(renderLoopSrc),
  'Q4.2: render_loop.js routes HKModularEdit/syncShadowToCamera/HKLightBudgetGovernor errors to _recordLoopError (0 empty catches)'
);

const audioSrc = fs.readFileSync(path.join(ROOT, 'core/engine/audio_engine.js'), 'utf8');
check(
  !/TimeSystem\.applyContinuousLighting\s*\(/.test(audioSrc),
  'Q4.3: audio_engine.js WeatherSystem.tick does not redundantly call TimeSystem.applyContinuousLighting()'
);

const z02Src = fs.readFileSync(path.join(ROOT, 'zones/02_east_shops/layout.js'), 'utf8');
check(!/\bconst\s+cafeLight\s*=/.test(z02Src), 'Q4.4: zones/02_east_shops/layout.js removes unused dead cafeLight');

// ============================================================================
// Runtime Engine Sandbox Tests (Q1, Q2, Q3, Q4)
// ============================================================================
const coreRun = bootEngineSandbox(null, { loadAllProps: true });
const { sb, win } = coreRun;

const runtimeChecks = vm.runInContext(`(function(){
  const out = {};
  const LP = window.HKLightingProfiles;
  out.hasLP = !!LP;
  if (LP && window.HKProps && window.HKLightingFX) {
    const pProps = window.HKProps.LIGHT_PROFILES;
    const pFx = window.HKLightingFX.EMITTER_PROFILES;
    out.sameBioMushroom = !!(pProps && pFx && pProps.bio_mushroom && pFx.bio_mushroom &&
      pProps.bio_mushroom.distance === pFx.bio_mushroom.distance &&
      pProps.bio_mushroom.maxIntensity === pFx.bio_mushroom.maxIntensity &&
      pProps.bio_mushroom.decay === pFx.bio_mushroom.decay);
    out.sameFirefly = !!(pProps && pFx && pProps.bio_firefly && pFx.bio_firefly &&
      pProps.bio_firefly.distance === pFx.bio_firefly.distance &&
      pProps.bio_firefly.maxIntensity === pFx.bio_firefly.maxIntensity &&
      pProps.bio_firefly.decay === pFx.bio_firefly.decay);
    let minDecay = 999, minPenumbra = 999;
    const allProfs = Object.values(pFx || {});
    for (const pr of allProfs) {
      if (!pr || typeof pr !== 'object') continue;
      if (typeof pr.decay === 'number') minDecay = Math.min(minDecay, pr.decay);
      if (typeof pr.penumbra === 'number') minPenumbra = Math.min(minPenumbra, pr.penumbra);
      if (typeof pr.spotPenumbra === 'number') minPenumbra = Math.min(minPenumbra, pr.spotPenumbra);
    }
    out.minDecay = minDecay;
    out.minPenumbra = minPenumbra;
    // Runtime clamp check on registerEmitter
    const testG = new THREE.Group();
    const em = window.HKLightingFX.registerEmitter(testG, {
      id: '__gate_clamp_test',
      profile: 'fixture_spot',
      decay: 0.7,
      spotPenumbra: 0.4,
      distance: 4.0,
      maxIntensity: 1.5,
      lightType: 'spot',
    });
    out.clampedDecay = em && em.light ? em.light.decay : (em && em.decay);
    out.clampedPenumbra = em && em.light ? em.light.penumbra : (em && em.spotPenumbra);
  }

  // Q2: HKQuality contract
  const Q = window.HKQuality || (window.HKRuntime && window.HKRuntime.quality);
  out.hasQ = !!Q;
  if (Q) {
    out.defaultTier = Q.getTier();
    const cfgLow = Q.getConfig('low');
    const cfgMed = Q.getConfig('medium');
    const cfgHigh = Q.getConfig('high');
    out.cfgLow = cfgLow;
    out.cfgMed = cfgMed;
    out.cfgHigh = cfgHigh;

    // Test shadow map resize + dispose on switch
    let disposedCount = 0;
    if (typeof sun !== 'undefined' && sun && sun.shadow) {
      sun.shadow.map = { dispose() { disposedCount++; } };
    }
    Q.setTier('low');
    out.tierAfterLow = Q.getTier();
    out.sunSizeLow = (typeof sun !== 'undefined' && sun && sun.shadow) ? sun.shadow.mapSize.x : -1;
    out.shadowEnabledLow = (typeof renderer !== 'undefined' && renderer && renderer.shadowMap) ? renderer.shadowMap.enabled : null;
    out.govMaxLow = window.HKLightBudgetGovernor ? window.HKLightBudgetGovernor.getStats().maxActive : -1;
    out.fxQualLow = window.HKLightingFX ? window.HKLightingFX.getQuality() : null;
    out.waterLodLow = (window.HKWaterBridge && window.HKWaterBridge.uniforms && window.HKWaterBridge.uniforms.uWaterLod) ? window.HKWaterBridge.uniforms.uWaterLod.value : null;
    out.lowQualUniformLow = (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uLowQuality) ? globalWeatherUniforms.uLowQuality.value : null;

    if (typeof sun !== 'undefined' && sun && sun.shadow) {
      sun.shadow.map = { dispose() { disposedCount++; } };
    }
    Q.setTier('high');
    out.tierAfterHigh = Q.getTier();
    out.sunSizeHigh = (typeof sun !== 'undefined' && sun && sun.shadow) ? sun.shadow.mapSize.x : -1;
    out.shadowEnabledHigh = (typeof renderer !== 'undefined' && renderer && renderer.shadowMap) ? renderer.shadowMap.enabled : null;
    out.govMaxHigh = window.HKLightBudgetGovernor ? window.HKLightBudgetGovernor.getStats().maxActive : -1;
    out.fxQualHigh = window.HKLightingFX ? window.HKLightingFX.getQuality() : null;
    out.waterLodHigh = (window.HKWaterBridge && window.HKWaterBridge.uniforms && window.HKWaterBridge.uniforms.uWaterLod) ? window.HKWaterBridge.uniforms.uWaterLod.value : null;
    out.lowQualUniformHigh = (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uLowQuality) ? globalWeatherUniforms.uLowQuality.value : null;

    Q.setTier('medium');
    out.tierAfterMed = Q.getTier();
    out.sunSizeMed = (typeof sun !== 'undefined' && sun && sun.shadow) ? sun.shadow.mapSize.x : -1;
    out.shadowEnabledMed = (typeof renderer !== 'undefined' && renderer && renderer.shadowMap) ? renderer.shadowMap.enabled : null;
    out.govMaxMed = window.HKLightBudgetGovernor ? window.HKLightBudgetGovernor.getStats().maxActive : -1;
    out.shadowDisposed = disposedCount;
  }

  // Q6.1: env_director.applyTimeLighting must NOT dirty shadowMap on every static frame
  // when worldBox radius (56) differs from view-focused shadow.camera.right (52).
  if (window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.applyTimeLighting === 'function') {
    const mockW = new THREE.Group();
    const bigBox = new THREE.Mesh(new THREE.BoxGeometry(100, 14, 100), new THREE.MeshBasicMaterial());
    mockW.add(bigBox);
    mockW.updateMatrixWorld(true);
    const mockCam = new THREE.OrthographicCamera(-20, 20, 12, -12, 0.1, 200);
    mockCam.position.set(20, 20, 20);
    mockCam.zoom = 1.6;
    mockCam.updateMatrixWorld(true);
    const mockCtrl = { target: new THREE.Vector3(0, 0, 0) };
    const mockRen = { shadowMap: { enabled: true, autoUpdate: false, needsUpdate: false } };
    let dirtyCount = 0;
    for (let f = 0; f < 10; f++) {
      mockRen.shadowMap.needsUpdate = false;
      window.HKRuntime.envDirector.applyTimeLighting(12.0 + f * 0.0001, 'clear', 0, {
        sun, sky, bounce, scene, world: mockW, camera: mockCam, controls: mockCtrl, renderer: mockRen,
      });
      if (mockRen.shadowMap.needsUpdate) dirtyCount++;
    }
    out.staticShadowDirtyIn10Frames = dirtyCount;
  }

  // Q4.8: Anti-shader-poisoning (bio_mushroom + vine flowers + hero trees + static vcol must NOT collide)
  if (window.HKProps && typeof window.HKProps.buildBioMushrooms === 'function' && typeof window.HKProps.buildWallVinesAndIvy === 'function') {
    const tmpG = new THREE.Group();
    const mRes = window.HKProps.buildBioMushrooms(tmpG, { x: 0, y: 0, z: 0, variant: 'wallCluster' });
    const vRes = window.HKProps.buildWallVinesAndIvy(tmpG, { x: 2, y: 0, z: 0, variant: 'blossomCascade' });
    const mMats = new Set(), vMats = new Set();
    if (mRes && mRes.root) mRes.root.traverse(o => { if (o.isMesh && o.material) mMats.add(o.material); });
    if (vRes && vRes.root) vRes.root.traverse(o => { if (o.isMesh && o.material) vMats.add(o.material); });
    let overlap = 0;
    mMats.forEach(m => { if (vMats.has(m)) overlap++; });
    out.bioVineMatOverlap = overlap;
    out.bioMushroomDist = window.HKLightingProfiles && window.HKLightingProfiles.bio_mushroom ? window.HKLightingProfiles.bio_mushroom.distance : 0;
    out.bioMushroomInt = window.HKLightingProfiles && window.HKLightingProfiles.bio_mushroom ? window.HKLightingProfiles.bio_mushroom.maxIntensity : 0;
  }

  // Q3: Depth prepass overrideMaterial & zero double shadow pass
  if (window.HKLightingFX && typeof window.HKLightingFX.renderWithDepthTruncation === 'function') {
    const testScene = new THREE.Scene();
    const boxMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial());
    testScene.add(boxMesh);
    const vol = window.HKLightingFX.addVolumetricZone(testScene, {
      id: '__gate_vol_test',
      center: [0, 2, 0],
      size: [3, 3, 3],
      color: 0xffe8b0,
      opacity: 0.4,
    });
    if (vol && vol.mesh) vol.mesh.visible = true;
    const cam = new THREE.OrthographicCamera(-5, 5, 5, -5, 0.1, 50);
    const renderCalls = [];
    const mockRen = {
      shadowMap: { enabled: true, autoUpdate: false, needsUpdate: true },
      capabilities: { isWebGL2: true, maxTextureSize: 4096 },
      state: { buffers: { color: { setMask() {} } } },
      getContext: () => ({ colorMask() {} }),
      getDrawingBufferSize: (v) => v.set(1280, 720),
      setRenderTarget() {},
      clear() {},
      render(sc) {
        renderCalls.push({
          overrideType: sc.overrideMaterial ? sc.overrideMaterial.type : null,
          shadowNeedsUpdate: this.shadowMap.needsUpdate,
          shadowAutoUpdate: this.shadowMap.autoUpdate,
        });
        if (this.shadowMap.needsUpdate) this.shadowMap.needsUpdate = false;
      },
    };
    if (Q) Q.setTier('medium');
    window.HKLightingFX.renderWithDepthTruncation(mockRen, testScene, cam);
    out.medRenderCalls = renderCalls.slice();
    out.overrideRestored = testScene.overrideMaterial === null;

    // Low tier must skip prepass completely (1 render call)
    renderCalls.length = 0;
    mockRen.shadowMap.needsUpdate = true;
    if (Q) Q.setTier('low');
    window.HKLightingFX.renderWithDepthTruncation(mockRen, testScene, cam);
    out.lowRenderCalls = renderCalls.slice();
    if (Q) Q.setTier('medium');
  }

  // Q4.5: makeToonMat defaults to shared material (not unique)
  if (window.HKProps && typeof window.HKProps.makeToonMat === 'function') {
    const m1 = window.HKProps.makeToonMat({ color: 0x778899, paint: 'plain' });
    const m2 = window.HKProps.makeToonMat({ color: 0x778899, paint: 'plain' });
    const m3 = window.HKProps.makeToonMat({ color: 0x778899, paint: 'plain', unique: true });
    out.matShared = (m1 === m2);
    out.matUniqueOpt = (m1 !== m3);
  }

  // Q4.6: Packs 07-12 static prop has NO fake _groundVisibleFlush userData.update
  if (window.HKProps && typeof window.HKProps.buildUwabakiShoes === 'function') {
    const tmpG = new THREE.Group();
    const res = window.HKProps.buildUwabakiShoes(tmpG, { x: 0, y: 0, z: 0, variant: 'pair' });
    out.uwabakiHasFakeUpdate = !!(res && res.root && typeof res.root.userData.update === 'function');
  }

  // Q4.7: buildFireflySwarm with opts.anchors puts hitProxy near anchors centroid
  if (window.HKProps && typeof window.HKProps.buildFireflySwarm === 'function') {
    const tmpG = new THREE.Group();
    const ff = window.HKProps.buildFireflySwarm(tmpG, {
      x: 0, y: 0, z: 0,
      anchors: [
        { x: 10.0, y: 0.6, z: -4.0, r: 1.0 },
        { x: 12.0, y: 0.8, z: -6.0, r: 1.0 },
      ],
      name: 'gate_ff',
    });
    let hitPos = null;
    if (ff && ff.root) {
      ff.root.updateMatrixWorld(true);
      ff.root.traverse((o) => {
        if (o.name && o.name.includes('_hitProxy')) {
          hitPos = { x: o.position.x, y: o.position.y, z: o.position.z };
        }
      });
    }
    out.fireflyHitPos = hitPos;
  }
  return out;
})();`, sb);

check(runtimeChecks.hasLP, 'Q1.3: window.HKLightingProfiles exported');
check(runtimeChecks.sameBioMushroom, 'Q1.4: bio_mushroom profile identical between HKProps and HKLightingFX');
check(runtimeChecks.sameFirefly, 'Q1.5: bio_firefly profile identical between HKProps and HKLightingFX');
check(runtimeChecks.minDecay >= 1.5, `Q1.6: all lighting profiles have decay >= 1.5 (min=${runtimeChecks.minDecay})`);
check(runtimeChecks.minPenumbra >= 0.85, `Q1.7: all spot profiles have penumbra >= 0.85 (min=${runtimeChecks.minPenumbra})`);
check(runtimeChecks.clampedDecay >= 1.5 && runtimeChecks.clampedPenumbra >= 0.85,
  `Q1.8: registerEmitter clamps decay>=1.5 (${runtimeChecks.clampedDecay}) and penumbra>=0.85 (${runtimeChecks.clampedPenumbra})`);

check(runtimeChecks.hasQ, 'Q2.4: window.HKQuality / HKRuntime.quality exported');
check(runtimeChecks.defaultTier === 'medium', `Q2.5: default quality tier is 'medium' (got ${runtimeChecks.defaultTier})`);
if (runtimeChecks.cfgLow && runtimeChecks.cfgMed && runtimeChecks.cfgHigh) {
  const L = runtimeChecks.cfgLow, M = runtimeChecks.cfgMed, H = runtimeChecks.cfgHigh;
  check(L.maxActive <= 6 && L.shadowSpotLimit === 0 && L.sunShadowRes <= 1024 && L.volumetricDepthPass === false && L.maxDpr <= 1.0 && L.waterLod === 0,
    `Q2.6: low tier contract valid (${JSON.stringify(L)})`);
  check(M.maxActive <= 8 && M.shadowSpotLimit <= 2 && M.sunShadowRes === 2048 && M.volumetricDepthPass === true && M.depthPrepassScale <= 0.5 && M.waterLod === 1,
    `Q2.7: medium tier contract valid (${JSON.stringify(M)})`);
  check(H.maxActive <= 11 && H.shadowSpotLimit <= 2 && H.sunShadowRes >= 2048 && H.volumetricDepthPass === true && H.depthPrepassScale === 1.0 && H.waterLod === 2,
    `Q2.8: high tier contract valid (${JSON.stringify(H)})`);
}
check(runtimeChecks.sunSizeLow === 1024 && runtimeChecks.sunSizeMed === 2048 && runtimeChecks.sunSizeHigh === 4096,
  `Q2.9: setTier updates sun.shadow.mapSize (low=${runtimeChecks.sunSizeLow}, med=${runtimeChecks.sunSizeMed}, high=${runtimeChecks.sunSizeHigh})`);
check(runtimeChecks.shadowDisposed >= 2, `Q2.10: changing shadow map resolution disposes old shadow.map (disposed=${runtimeChecks.shadowDisposed})`);
check(runtimeChecks.govMaxLow <= 6 && runtimeChecks.govMaxMed <= 8 && runtimeChecks.govMaxHigh <= 11,
  `Q2.11: setTier syncs HKLightBudgetGovernor maxActive (low=${runtimeChecks.govMaxLow}, med=${runtimeChecks.govMaxMed}, high=${runtimeChecks.govMaxHigh})`);
check(runtimeChecks.waterLodLow === 0 && runtimeChecks.waterLodHigh === 2,
  `Q2.12: setTier syncs water_bridge uWaterLod (low=${runtimeChecks.waterLodLow}, high=${runtimeChecks.waterLodHigh})`);

const mc = runtimeChecks.medRenderCalls || [];
check(mc.length === 2 && mc[0].overrideType === 'MeshDepthMaterial' && mc[1].overrideType === null,
  `Q3.1: medium prepass uses MeshDepthMaterial overrideMaterial and main pass uses null (${JSON.stringify(mc)})`);
check(mc.length === 2 && mc[0].shadowNeedsUpdate === false && mc[1].shadowNeedsUpdate === true,
  `Q3.2: prepass suppresses shadowMap.needsUpdate so shadow renders ONCE on main pass (${JSON.stringify(mc)})`);
check(runtimeChecks.overrideRestored === true, 'Q3.3: scene.overrideMaterial restored to null after prepass');
const lc = runtimeChecks.lowRenderCalls || [];
check(lc.length === 1 && lc[0].overrideType === null, `Q3.4: low tier skips depth prepass completely (calls=${lc.length})`);

check(runtimeChecks.matShared === true && runtimeChecks.matUniqueOpt === true,
  `Q4.5: makeToonMat shares cache by default and honors unique:true (shared=${runtimeChecks.matShared}, uniqueOpt=${runtimeChecks.matUniqueOpt})`);
check(runtimeChecks.uwabakiHasFakeUpdate === false,
  `Q4.6: Packs 07-12 static prop has no fake _groundVisibleFlush userData.update (hasUpdate=${runtimeChecks.uwabakiHasFakeUpdate})`);
check(runtimeChecks.fireflyHitPos && Math.abs(runtimeChecks.fireflyHitPos.x - 11.0) < 1.0 && Math.abs(runtimeChecks.fireflyHitPos.z - (-5.0)) < 1.0,
  `Q4.7: buildFireflySwarm anchors hitProxy centered at centroid (${JSON.stringify(runtimeChecks.fireflyHitPos)})`);
check(runtimeChecks.bioVineMatOverlap === 0,
  `Q4.8: bioMushrooms and wallVinesAndIvy share 0 mutable custom-shader materials (overlap=${runtimeChecks.bioVineMatOverlap})`);
check(runtimeChecks.bioMushroomDist >= 4.0 && runtimeChecks.bioMushroomInt >= 2.0,
  `Q4.9: bio_mushroom restored to visible world ambient glow (dist=${runtimeChecks.bioMushroomDist}, int=${runtimeChecks.bioMushroomInt})`);

// [Q6] Batch 3 Real-Hardware Perf Surgery Contract
check(runtimeChecks.shadowEnabledLow === false && runtimeChecks.shadowEnabledMed === true && runtimeChecks.shadowEnabledHigh === true,
  `Q6.1: low tier disables real-time shadows; med/high keep shadows enabled (low=${runtimeChecks.shadowEnabledLow}, med=${runtimeChecks.shadowEnabledMed}, high=${runtimeChecks.shadowEnabledHigh})`);
check(runtimeChecks.lowQualUniformLow === 1 && runtimeChecks.lowQualUniformHigh === 0,
  `Q6.2: uLowQuality shader uniform toggles 1 on low, 0 on high (low=${runtimeChecks.lowQualUniformLow}, high=${runtimeChecks.lowQualUniformHigh})`);
check(typeof runtimeChecks.staticShadowDirtyIn10Frames === 'number' && runtimeChecks.staticShadowDirtyIn10Frames <= 2,
  `Q6.3: env_director static shadow dirty check fires <=2 times in 10 static frames (got ${runtimeChecks.staticShadowDirtyIn10Frames})`);

const petsSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife/species/mammals_pets.js'), 'utf8');
check(
  !(/\brabbitEpochT\b/.test(petsSrc) && !/(?:let|var)\s+rabbitEpochT\b/.test(petsSrc)),
  'Q6.4: core/wildlife/species/mammals_pets.js declares rabbitEpoch/rabbitEpochT cleanly (0 ReferenceError)'
);
const wbSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife/wildlife_base.js'), 'utf8');
check(
  /spatialHash|_propGrid|colliderGrid|_queryNearbyPropRoots/i.test(wbSrc),
  'Q6.5: core/wildlife/wildlife_base.js uses 2D spatial grid index for prop collider queries (no O(N*M) full scan)'
);

// ============================================================================
// [Q5] Real 3D Single-Zone Performance Budget Gate (01, 02, 06, 07)
// ============================================================================
const ZONE_BUDGETS = {
  '01_core_street': { maxDC: 1300, maxMats: 275, maxLines: 45 },
  '02_east_shops': { maxDC: 950, maxMats: 225, maxLines: 40 },
  '06_north_river_east_wetland': { maxDC: 1300, maxMats: 265, maxLines: 55 },
  '07_east_school': { maxDC: 1200, maxMats: 235, maxLines: 50 },
};

for (const [zoneId, budget] of Object.entries(ZONE_BUDGETS)) {
  const zr = bootEngineSandbox(zoneId, { loadAllProps: true });
  const zStats = vm.runInContext(`(function(){
    var w = (typeof world !== 'undefined' && world) ? world : window.world;
    if (typeof batchStatic === 'function') batchStatic([w]);
    var sc = (typeof scene !== 'undefined' && scene) ? scene : window.scene;
    if (window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.collectLocalLights === 'function') {
      window.HKLightBudgetGovernor.collectLocalLights(sc);
    }
    const countVisiblePool = () => {
      let vp = 0, vs = 0, vos = 0;
      sc.traverse((o) => {
        if (o.isLight && o.userData && o.userData.__hkLightPoolSlot && o.visible) {
          if (o.name.startsWith('__hk_pool_point_')) vp++;
          else if (o.name.startsWith('__hk_pool_open_spot_')) vos++;
          else if (o.name.startsWith('__hk_pool_spot_')) vs++;
        }
      });
      return { vp, vs, vos, total: vp + vs + vos };
    };
    const Q = window.HKQuality;
    let visLow = null, visMed = null, visHigh = null, lowLinesVis = -1;
    if (Q) {
      Q.setTier('low');
      visLow = countVisiblePool();
      lowLinesVis = 0;
      sc.traverse((o) => { if (o.isLine && o.visible && o.userData && o.userData.__hkOutlineLine) lowLinesVis++; });
      Q.setTier('high');
      visHigh = countVisiblePool();
      Q.setTier('medium');
      visMed = countVisiblePool();
    }
    let dc = 0, lines = 0, poolP = 0, poolS = 0, poolOS = 0, uwabakiShadow = 0, transShadow = 0;
    const mats = new Set();
    sc.traverse((o) => {
      if (o.isLight && o.userData && o.userData.__hkLightPoolSlot) {
        if (o.name.startsWith('__hk_pool_point_')) poolP++;
        else if (o.name.startsWith('__hk_pool_open_spot_')) poolOS++;
        else if (o.name.startsWith('__hk_pool_spot_')) poolS++;
        return;
      }
      if (!o.visible) return;
      if (o.isMesh || o.isPoints || o.isLine) {
        dc++;
        if (o.isLine) lines++;
        const ms = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        let isTrans = false;
        for (const m of ms) {
          if (m) {
            mats.add(m);
            if (m.transparent) isTrans = true;
          }
        }
        if (o.castShadow) {
          if (isTrans) transShadow++;
          let c = o;
          while (c) {
            if (c.userData && c.userData.propSource === 'station_campus/uwabakiShoes') { uwabakiShadow++; break; }
            c = c.parent;
          }
        }
      }
    });
    return { dc, lines, mats: mats.size, poolP, poolS, poolOS, uwabakiShadow, transShadow, visLow, visMed, visHigh, lowLinesVis };
  })();`, zr.sb);

  check(zStats.poolP === 6 && zStats.poolS === 2 && zStats.poolOS === 3,
    `Q5[${zoneId}]: fixed light pool is 6P+2S+3OS=11 (got ${zStats.poolP}P+${zStats.poolS}S+${zStats.poolOS}OS)`);
  check(zStats.visLow && zStats.visLow.total <= 5 && zStats.visLow.vs === 0 && zStats.visMed && zStats.visMed.total <= 8 && zStats.visHigh && zStats.visHigh.total === 11,
    `Q6.6[${zoneId}]: per-tier visible pool lights scale truly (low=${JSON.stringify(zStats.visLow)}, med=${JSON.stringify(zStats.visMed)}, high=${JSON.stringify(zStats.visHigh)})`);
  check(zStats.dc <= budget.maxDC,
    `Q5[${zoneId}]: post-batch DC ${zStats.dc} <= ${budget.maxDC}`);
  check(zStats.lines <= budget.maxLines,
    `Q6.7[${zoneId}]: batched LineSegments ${zStats.lines} <= ${budget.maxLines}`);
  check(zStats.transShadow === 0,
    `Q6.8[${zoneId}]: transparent meshes casting shadows === 0 (got ${zStats.transShadow})`);
  check(zStats.mats <= budget.maxMats,
    `Q5[${zoneId}]: unique materials ${zStats.mats} <= ${budget.maxMats}`);
  if (zoneId === '07_east_school') {
    check(zStats.uwabakiShadow === 0,
      `Q5[07_east_school]: micro-prop uwabakiShoes castShadow count === 0 (got ${zStats.uwabakiShadow})`);
  }
  const flatWarn = zr.warnings.filter(w => w.includes('flatShading'));
  if (zoneId === '06_north_river_east_wetland') {
    check(flatWarn.length === 0,
      `Q5[06_north_river]: zero MeshToonMaterial flatShading warnings (got ${flatWarn.length})`);
  }
}

console.log(`=== Quality Tiers & Performance Budget Gate ===`);
console.log(`Passed: ${okLog.length} | Failed: ${failures.length}`);
for (const f of failures) console.error('  [FAIL]', f);
if (failures.length > 0) process.exit(1);
console.log('[PASS] All Batch 1 quality tier, lighting SSOT, and performance budget gates passed.');
