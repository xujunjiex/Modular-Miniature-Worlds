/**
 * tools/audit_z06_lighting_and_lamps.js
 * ============================================================================
 * Permanent Zone 06 Night Lighting, Hard-Cutout Fix & Abandoned HighwayLamp Diversity Gate:
 *   [Check A] Road Hard-Cutout & Legacy Light Gate:
 *     - Static: zero executable `northStreetLight1` / `northStreetLight2` in Zone 06 layout;
 *       sculpted road uses `toon(..., { vertices: true, paint: 'road' })` (no raw MeshToonMaterial).
 *     - Runtime: sculpted road meshes use `paint_unified_v1` (`RE_Direct_LocalSmooth`);
 *       all Zone 06 `highwayLamp` SpotLights have `castShadow === false`, `noShadowPool === true`,
 *       `distance >= 18`, `penumbra >= 0.85`; after running electronic-FX updates at night and
 *       `HKLightBudgetGovernor.tick(...)`, all 3 Zone 06 highway lamps route to non-shadowed
 *       `__hk_pool_open_spot_*` slots (zero shadowed 256x256 frustum self-shadow slicing).
 *   [Check B] Night Lighting Hierarchy Gate:
 *     - Every Zone 06 `bioWaterweed` (`>= 6`) has `toneMapped: true`, `hasVerticalBillboard: false`,
 *       `maxBladeEmissive <= 0.65`, `maxHaloOpacity <= 0.30` (soft mid/far cyan glow, zero HDR blowout).
 *     - `bioWaterLily` petals & water halo use `toneMapped: true`.
 *     - Every Zone 06 `highwayLamp` (`>= 3`) has `spotMaxIntensity >= 24.0` with warm orange sodium
 *       color (`#ff9d36` / `#ffb24c`), strictly dominating underwater micro-glow (>= 35x ratio).
 *   [Check C] Abandoned HighwayLamp Zero-Clone Structural Diversity Gate:
 *     - All 3 Zone 06 abandoned `highwayLamp` instances (seeds 901, 902, 903) have 3 distinct
 *       `dmgProfile` and `wireTopology` values and non-zero pairwise deltas across `poleLeanZ`,
 *       `armDroop`, `vineMaxH`, and `hatchOpenY`.
 *     - Synthesized seeds 901..904 cover all 4 distinct `wireTopology` structures with 0 clones.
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

function bootZone06() {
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
    navigator: { userAgent: 'node-z06-lighting-audit' },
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
  return sb;
}

const violations = [];

// ---------------------------------------------------------------------------
// Check A (Static): Legacy orphan point lights & raw sculpted road material
// ---------------------------------------------------------------------------
const z06Src = fs.readFileSync(path.join(ROOT, 'zones/06_north_river_east_wetland/layout.js'), 'utf8');
if (/\b(?:const|let|var)\s+northStreetLight[12]\b|\bnorthStreetLight[12]\s*[.=]/.test(z06Src)) {
  violations.push('CHECK_A_LEGACY_LIGHT: found executable northStreetLight1/2 reference in zones/06_north_river_east_wetland/layout.js');
}
if (/new\s+T\.MeshToonMaterial\(\{\s*color:\s*0xffffff,\s*vertexColors:\s*true/.test(z06Src)) {
  violations.push('CHECK_A_RAW_ROAD_MAT: found raw MeshToonMaterial bypassing toon() RE_Direct_LocalSmooth in Zone 06 layout');
}

// ---------------------------------------------------------------------------
// Boot Zone 06 & Run Runtime Checks A, B, C
// ---------------------------------------------------------------------------
const sb = bootZone06();

const report = vm.runInContext(`(function(){
  const T = window.THREE;
  const _scene = (typeof scene !== 'undefined' ? scene : window.scene);
  const _world = (typeof world !== 'undefined' ? world : window.world);
  const _cam = (typeof camera !== 'undefined' ? camera : window.camera) || new T.PerspectiveCamera(45, 16/9, 0.1, 200);
  _cam.position.set(18, 12, -2);
  _cam.lookAt(18, 0, -12);
  _cam.updateMatrixWorld(true);
  _scene.updateMatrixWorld(true);

  // Set night time uniforms & run electronic-FX / prop update loops so highway lamps & waterweed reach night steady state
  if (typeof uNightMix !== 'undefined' && uNightMix) uNightMix.value = 1.0;
  if (window.uNightMix) window.uNightMix.value = 1.0;
  if (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) window.HKWeatherUniforms.uNightMix.value = 1.0;
  else window.HKWeatherUniforms = { uNightMix: { value: 1.0 } };
  window.__hkNightMix = 1.0;

  for (let frame = 0; frame < 20; frame++) {
    _world.traverse((o) => {
      if (o.userData && typeof o.userData.update === 'function') {
        try { o.userData.update(0.1); } catch(_) {}
      }
    });
  }

  // --- Check A: Sculpted Road Material & Light Pool Routing ---
  const smoothRoadMeshes = [];
  const highwayLamps = [];
  const waterweeds = [];
  const waterlilies = [];

  _world.traverse((o) => {
    if (o.isMesh && o.geometry && o.geometry.attributes && o.geometry.attributes.color && o.material && o.material.vertexColors) {
      const cacheKey = (typeof o.material.customProgramCacheKey === 'function') ? o.material.customProgramCacheKey() : null;
      if (cacheKey === 'paint_unified_v1') {
        smoothRoadMeshes.push({ name: o.name || '(sculpted-road)', cacheKey });
      }
    }
    if (o.userData && o.userData.lightingSpec && o.userData.damageSignature) {
      let spot = null;
      o.traverse((c) => { if (c.isSpotLight && !spot) spot = c; });
      highwayLamps.push({
        name: o.name || '(highwayLamp)',
        spec: o.userData.lightingSpec,
        sig: o.userData.damageSignature,
        spot: spot ? {
          castShadow: !!spot.castShadow,
          noShadowPool: !!(spot.userData && spot.userData.noShadowPool),
          distance: spot.distance,
          penumbra: spot.penumbra,
          intensity: Number(spot.intensity.toFixed(2)),
          colorHex: spot.color.getHexString(),
          hex: spot.color.getHex(),
        } : null,
      });
    }
    if (o.userData && o.userData.glowBudget) {
      waterweeds.push({
        name: o.name || '(bioWaterweed)',
        budget: o.userData.glowBudget,
      });
    }
  });

  // Test HKLightBudgetGovernor routing at night
  let poolCheck = { openActive: 0, openCastShadowCount: 0, shadowedActive: 0, openSlotsTotal: 0 };
  if (window.HKLightBudgetGovernor) {
    if (typeof window.HKLightBudgetGovernor.collectLocalLights === 'function') {
      window.HKLightBudgetGovernor.collectLocalLights(_scene);
    }
    for (let i = 0; i < 8; i++) {
      window.HKLightBudgetGovernor.tick(0.25, _cam, { scene: _scene, mode: 'world', focus: new T.Vector3(20, 0, -12) });
    }
    _scene.traverse((o) => {
      if (o.isSpotLight && o.name && o.name.startsWith('__hk_pool_open_spot_')) {
        poolCheck.openSlotsTotal++;
        if (o.intensity > 0.05) poolCheck.openActive++;
        if (o.castShadow) poolCheck.openCastShadowCount++;
      }
      if (o.isSpotLight && o.name && o.name.startsWith('__hk_pool_spot_')) {
        if (o.intensity > 0.05) poolCheck.shadowedActive++;
      }
    });
  }

  // Test bioWaterLily toneMapped directly via HKProps
  let lilyUnmappedCount = 0;
  if (window.HKProps && typeof window.HKProps.buildBioWaterLily === 'function') {
    const tmpParent = new T.Group();
    const lilyRes = window.HKProps.buildBioWaterLily(tmpParent, { seed: 101 });
    const lilyObj = (lilyRes && lilyRes.root) || (lilyRes && typeof lilyRes.traverse === 'function' ? lilyRes : tmpParent);
    lilyObj.traverse((c) => {
      if (c.isMesh && c.material && c.material.toneMapped === false) lilyUnmappedCount++;
    });
    waterlilies.push({ checked: true, unmappedCount: lilyUnmappedCount });
  }

  // Test 4 synthesized seeds (901..904) of abandoned highwayLamp for 4 distinct profiles/topologies
  const synthLamps = [];
  if (window.HKProps && typeof window.HKProps.buildHighwayLamp === 'function') {
    for (const s of [901, 902, 903, 904]) {
      const tmpParent = new T.Group();
      const res = window.HKProps.buildHighwayLamp(tmpParent, { variant: 'abandoned', seed: s });
      const g = (res && res.root) || (res && typeof res.traverse === 'function' ? res : tmpParent.children[0]);
      g.updateMatrixWorld(true);
      const b = new T.Box3().setFromObject(g);
      const sz = new T.Vector3();
      b.getSize(sz);
      synthLamps.push({
        seed: s,
        sig: g.userData.damageSignature,
        meshCount: (() => { let n = 0; g.traverse(c => { if (c.isMesh) n++; }); return n; })(),
        bbox: [Number(sz.x.toFixed(3)), Number(sz.y.toFixed(3)), Number(sz.z.toFixed(3))],
      });
    }
  }

  return { smoothRoadMeshes, highwayLamps, waterweeds, waterlilies, poolCheck, synthLamps };
})();`, sb);

// Evaluate Check A
if (report.smoothRoadMeshes.length < 3) {
  violations.push(`CHECK_A_ROAD_SHADER: expected >= 3 vertex-colored sculpted road/crater meshes with paint_unified_v1, got ${report.smoothRoadMeshes.length}`);
}
if (report.highwayLamps.length < 3) {
  violations.push(`CHECK_A_LAMP_COUNT: expected >= 3 highwayLamp instances in Zone 06, got ${report.highwayLamps.length}`);
}
for (const lamp of report.highwayLamps) {
  if (!lamp.spot) {
    violations.push(`CHECK_A_NO_SPOT: ${lamp.name} missing SpotLight`);
    continue;
  }
  if (lamp.spot.castShadow) violations.push(`CHECK_A_CAST_SHADOW: ${lamp.name} SpotLight has castShadow=true (causes rectangular frustum slice)`);
  if (!lamp.spot.noShadowPool) violations.push(`CHECK_A_NO_OPEN_POOL: ${lamp.name} SpotLight missing userData.noShadowPool=true`);
  if (lamp.spot.distance < 18) violations.push(`CHECK_A_SHORT_DIST: ${lamp.name} SpotLight distance=${lamp.spot.distance} < 18`);
  if (lamp.spot.penumbra < 0.85) violations.push(`CHECK_A_HARD_PENUMBRA: ${lamp.name} SpotLight penumbra=${lamp.spot.penumbra} < 0.85`);
}
if (report.poolCheck.openSlotsTotal < 3) {
  violations.push(`CHECK_A_POOL_SLOTS: expected >= 3 non-shadowed openSpots in light pool, got ${report.poolCheck.openSlotsTotal}`);
}
if (report.poolCheck.openCastShadowCount > 0) {
  violations.push(`CHECK_A_POOL_SHADOW: ${report.poolCheck.openCastShadowCount} openSpots slot(s) illegally have castShadow=true`);
}
if (report.poolCheck.openActive < 3) {
  violations.push(`CHECK_A_POOL_ACTIVE: expected >= 3 active openSpots at night for Zone 06 highway lamps, got ${report.poolCheck.openActive}`);
}

// Evaluate Check B (Night Lighting Hierarchy)
if (report.waterweeds.length < 6) {
  violations.push(`CHECK_B_WEED_COUNT: expected >= 6 bioWaterweed instances in Zone 06, got ${report.waterweeds.length}`);
}
let maxWeedEmissive = 0;
for (const w of report.waterweeds) {
  const b = w.budget;
  if (!b.toneMapped) violations.push(`CHECK_B_WEED_HDR: ${w.name} has toneMapped=false (causes white blowout)`);
  if (b.hasVerticalBillboard) violations.push(`CHECK_B_WEED_BILLBOARD: ${w.name} still has overexposed vertical halo billboard`);
  if (b.maxBladeEmissive > 0.65) violations.push(`CHECK_B_WEED_EMISSIVE: ${w.name} maxBladeEmissive=${b.maxBladeEmissive} > 0.65`);
  if (b.maxHaloOpacity > 0.30) violations.push(`CHECK_B_WEED_HALO: ${w.name} maxHaloOpacity=${b.maxHaloOpacity} > 0.30`);
  if (b.maxBladeEmissive > maxWeedEmissive) maxWeedEmissive = b.maxBladeEmissive;
}
if (report.waterlilies.length === 0 || report.waterlilies[0].unmappedCount > 0) {
  violations.push('CHECK_B_LILY_HDR: bioWaterLily has toneMapped=false materials');
}
let minLampSpotMax = Infinity;
for (const lamp of report.highwayLamps) {
  const sm = lamp.spec.spotMaxIntensity || 0;
  if (sm < 24.0) violations.push(`CHECK_B_LAMP_WEAK: ${lamp.name} spotMaxIntensity=${sm} < 24.0`);
  if (sm < minLampSpotMax) minLampSpotMax = sm;
  if (lamp.spot) {
    const r = (lamp.spot.hex >> 16) & 0xff;
    const g = (lamp.spot.hex >> 8) & 0xff;
    const b = lamp.spot.hex & 0xff;
    if (!(r >= 240 && g >= 135 && g <= 200 && b <= 95)) {
      violations.push(`CHECK_B_LAMP_COLOR: ${lamp.name} color #${lamp.spot.colorHex} is not warm orange sodium`);
    }
  }
}
const hierarchyRatio = maxWeedEmissive > 0 ? (minLampSpotMax / maxWeedEmissive) : 0;
if (hierarchyRatio < 35.0) {
  violations.push(`CHECK_B_HIERARCHY: highwayLamp/bioWaterweed intensity ratio ${hierarchyRatio.toFixed(1)} < 35.0`);
}

// Evaluate Check C (Zero-Clone Structural Diversity)
const sceneProfiles = new Set(report.highwayLamps.map(l => l.sig.dmgProfile));
const sceneWires = new Set(report.highwayLamps.map(l => l.sig.wireTopology));
if (sceneProfiles.size < report.highwayLamps.length) {
  violations.push(`CHECK_C_SCENE_CLONE_PROFILE: Zone 06 lamps share duplicate dmgProfile (${report.highwayLamps.map(l => l.sig.dmgProfile).join(', ')})`);
}
if (sceneWires.size < report.highwayLamps.length) {
  violations.push(`CHECK_C_SCENE_CLONE_WIRE: Zone 06 lamps share duplicate wireTopology (${report.highwayLamps.map(l => l.sig.wireTopology).join(', ')})`);
}
for (let i = 0; i < report.highwayLamps.length; i++) {
  for (let j = i + 1; j < report.highwayLamps.length; j++) {
    const a = report.highwayLamps[i].sig;
    const b = report.highwayLamps[j].sig;
    const sameCount =
      (Math.abs(a.poleLeanZ - b.poleLeanZ) < 1e-4 ? 1 : 0) +
      (Math.abs(a.armDroop - b.armDroop) < 1e-4 ? 1 : 0) +
      (Math.abs(a.vineMaxH - b.vineMaxH) < 1e-3 ? 1 : 0) +
      (Math.abs(a.hatchOpenY - b.hatchOpenY) < 1e-4 ? 1 : 0);
    if (sameCount > 0) {
      violations.push(`CHECK_C_PAIR_CLONE: ${report.highwayLamps[i].name} and ${report.highwayLamps[j].name} share ${sameCount} identical structural damage parameters`);
    }
  }
}
const synthTopos = new Set(report.synthLamps.map(l => l.sig.wireTopology));
if (synthTopos.size < 4) {
  violations.push(`CHECK_C_SYNTH_TOPOS: seeds 901..904 only produced ${synthTopos.size}/4 distinct wireTopology variants`);
}

console.log('=== ZONE 06 NIGHT LIGHTING, HARD-CUTOUT & ABANDONED LAMP DIVERSITY AUDIT ===');
console.log(`[Check A] Sculpted road smooth-local-light meshes: ${report.smoothRoadMeshes.length} | openSpots active at night: ${report.poolCheck.openActive}/${report.poolCheck.openSlotsTotal} (castShadow=0)`);
console.log(`[Check B] Night Hierarchy: highwayLamp spotMax=${minLampSpotMax} vs bioWaterweed maxEmissive=${maxWeedEmissive} (ratio=${hierarchyRatio.toFixed(1)}x) | bioWaterweed count=${report.waterweeds.length}`);
console.log(`[Check C] Zone 06 abandoned lamps (${report.highwayLamps.length}):`, JSON.stringify(report.highwayLamps.map(l => ({
  name: l.name,
  profile: l.sig.dmgProfile,
  wire: l.sig.wireTopology,
  leanZ: l.sig.poleLeanZ,
  armDroop: l.sig.armDroop,
  vineMaxH: l.sig.vineMaxH,
  hatchOpenY: l.sig.hatchOpenY,
  spotIntAtNight: l.spot ? l.spot.intensity : 0,
}))));
console.log(`[Check C] Synthesized 4-profile coverage (seeds 901..904): ${Array.from(synthTopos).join(', ')}`);

if (violations.length > 0) {
  console.error('\nVIOLATIONS:');
  for (const v of violations) console.error('  ✗ ' + v);
  process.exit(1);
}
console.log('\nPASS — 0 lighting/hard-cutout/clone violations.');
