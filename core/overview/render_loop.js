/**
 * core/overview/render_loop.js — Overview Layer: Unified Render / Tick Loop
 * =============================================================================
 * ONE render loop shared by Prop Studio, Main World, Split previews and the
 * zero-terrain world host sandbox. Pure static overview kernel (no character
 * controller, no pointer lock, no dynamic rigid-body physics):
 *   - ticks envDirector -> uniformBus (time/weather/light/water)
 *   - ticks propLifecycle (userData.update / electronic FX / mech polish)
 *   - ticks overviewInteract (cubic ease-in-out mechanical tweens)
 *   - ticks overviewCamera (smooth camera presets, OrbitControls damping)
 *   - ticks colliderRegistry ([B] dynamic collider wireframe sync)
 *   - ticks animators and renders the single active orbit camera
 */
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === 'function') {
  window.HikarizakaZoneAPI._flushPostCoreHooks();
}
if (typeof window.__syncLateZoneProps === 'function') {
  window.__syncLateZoneProps();
}
// Build the unified static collider snapshot BEFORE batchStatic merges geometry away.
if (window.HKColliderRegistry && typeof window.HKColliderRegistry.syncScene === 'function') {
  try { window.HKColliderRegistry.syncScene((typeof scene !== 'undefined') ? scene : null); } catch (err) { console.warn('[HKRenderLoop] collider sync error:', err); }
}
function _recordLoopError(tag, err) {
  console.error(`[HKRenderLoop] ${tag} error:`, err);
  try {
    if (!Array.isArray(window.__HK_LOOP_ERRORS)) window.__HK_LOOP_ERRORS = [];
    if (window.__HK_LOOP_ERRORS.length < 50) {
      window.__HK_LOOP_ERRORS.push(`${tag}: ${err && err.message ? err.message : String(err)}`);
    }
  } catch (logErr) {
    console.warn('[HKRenderLoop] loop error log warning:', logErr);
  }
}
const _isStudioBoot = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');
// Local dev: snapshot every HKProps root's exact world Box3 BEFORE batchStatic merges static meshes away,
// so Single-Zone Modular Asset Edit Mode can highlight & click-select every static AND interactive asset in 3D!
if (!_isStudioBoot && window.HIKARI_LOCAL_DEV && typeof world !== 'undefined' && world && typeof T !== 'undefined' && T.Box3) {
  try {
    world.updateMatrixWorld(true);
    const _propSnaps = [];
    const _tmpBox = new T.Box3();
    const _packLabelMap = new Map();
    if (window.HKProps && typeof window.HKProps.listPacks === 'function') {
      const _pks = window.HKProps.listPacks();
      for (let pi = 0; pi < _pks.length; pi++) {
        const pk = _pks[pi];
        for (let ii = 0; ii < (pk.items || []).length; ii++) {
          const it = pk.items[ii];
          _packLabelMap.set(`${pk.id}/${it.id}`, { label: it.label || it.id, packLabel: pk.label || pk.id });
        }
      }
    }
    const _walkSnap = (node) => {
      if (!node || node.visible === false) return;
      const ud = node.userData || {};
      const ps = ud.propSource;
      if (ps && typeof ps === 'string' && ps.includes('/')) {
        _tmpBox.setFromObject(node);
        if (!_tmpBox.isEmpty()) {
          const sx = _tmpBox.max.x - _tmpBox.min.x;
          const sy = _tmpBox.max.y - _tmpBox.min.y;
          const sz = _tmpBox.max.z - _tmpBox.min.z;
          if (sx > 0.01 && sy > 0.01 && sz > 0.01 && sx < 45 && sz < 45) {
            const parts = ps.split('/');
            const info = _packLabelMap.get(ps);
            _propSnaps.push({
              idx: _propSnaps.length,
              propSource: ps,
              packId: parts[0],
              propId: parts[1],
              variant: ud.variant || ud.hkVariant || 'default',
              label: (info && info.label) || ud.label || parts[1],
              packLabel: (info && info.packLabel) || parts[0],
              zoneId: ud.__hikariZoneId || null,
              min: [+_tmpBox.min.x.toFixed(3), +_tmpBox.min.y.toFixed(3), +_tmpBox.min.z.toFixed(3)],
              max: [+_tmpBox.max.x.toFixed(3), +_tmpBox.max.y.toFixed(3), +_tmpBox.max.z.toFixed(3)],
            });
          }
        }
        return; // do not descend into child meshes of an already captured prop root
      }
      const ch = node.children;
      if (ch && ch.length) {
        for (let i = 0; i < ch.length; i++) _walkSnap(ch[i]);
      }
    };
    _walkSnap(world);
    window.__HK_SCENE_PROP_INSTANCES = _propSnaps;
  } catch (err) {
    console.warn('[HKRenderLoop] prop instance snapshot warning:', err);
  }
}
// [Phase 4] Bake 256x256 world roof/eave/canopy shelter heightmap BEFORE batchStatic merges meshes away.
if (!_isStudioBoot && window.HKShelterMap && typeof window.HKShelterMap.bake === 'function' && typeof world !== 'undefined' && world) {
  try { window.HKShelterMap.bake(world); } catch (err) { console.warn('[HKRenderLoop] shelter map bake error:', err); }
}
if (typeof batchStatic === 'function') {
  if (!_isStudioBoot && typeof world !== 'undefined' && world && world.children && world.children.length > 0) {
    batchStatic([world]);
  } else if (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots) && staticRoots.length > 0) {
    batchStatic(staticRoots);
  }
}
// [P0 Perf Guard] Three.js MeshPhysicalMaterial.transmission > 0 triggers an internal
// full-scene mipmapped renderTransmissionPass() inside WebGLRenderer.render() (+2x DC,
// +2x tris, +145ms/frame on Intel UHD, PLUS nested inside planar reflections!).
// Convert any transmissive material in multi-zone world to native alpha-blended PBR.
if (!_isStudioBoot && typeof scene !== 'undefined' && scene && typeof scene.traverse === 'function') {
  try {
    let _sanitizedTrans = 0;
    const _seenMats = new Set();
    scene.traverse((o) => {
      if (!o || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || _seenMats.has(m)) continue;
        _seenMats.add(m);
        if (typeof m.transmission === 'number' && m.transmission > 0) {
          m.transmission = 0;
          m.transparent = true;
          if (!(Number(m.opacity) < 0.99)) m.opacity = 0.72;
          m.needsUpdate = true;
          _sanitizedTrans++;
        }
      }
    });
    if (_sanitizedTrans > 0) {
      console.info('[HKRenderLoop] Sanitized ' + _sanitizedTrans + ' transmissive material(s) to alpha PBR (prevents 2x full-scene renderTransmissionPass).');
    }
  } catch (err) {
    console.warn('[HKRenderLoop] transmission sanitizer warning:', err);
  }
}
// Pre-initialize the fixed GPU light pool BEFORE the very first renderer.render()
// so Frame 1 compiles shaders with constant NUM_POINT_LIGHTS / NUM_SPOT_LIGHTS (zero recompile stalls!).
if (!_isStudioBoot && window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.collectLocalLights === 'function' && typeof scene !== 'undefined') {
  try { window.HKLightBudgetGovernor.collectLocalLights(scene); } catch (err) { console.warn('[HKRenderLoop] light pool pre-init warning:', err); }
}
// [Batch 4] Pre-bake day/dusk/night PMREM sky IBL once BEFORE the very first render.
if (window.HKSkyIBL && typeof window.HKSkyIBL.init === 'function' && typeof renderer !== 'undefined' && typeof scene !== 'undefined') {
  try { window.HKSkyIBL.init(renderer, scene); } catch (err) { console.warn('[HKRenderLoop] sky IBL init error:', err); }
}
// [Phase 4b] Initialize real 3D world-space Sky Dome (replaces flat 2D screen-space backdrop).
if (!_isStudioBoot && window.HKSkyDome && typeof window.HKSkyDome.init === 'function' && typeof scene !== 'undefined') {
  try { window.HKSkyDome.init(scene); } catch (err) { console.warn('[HKRenderLoop] HKSkyDome init error:', err); }
}
// [Phase 4c] Initialize real wet-road planar reflection ('street' plane ONLY by default; runs ONLY when wet!).
// Water stays on clean P0 native transparent PBR (opt in water planar plane via ?reflect=water or ?reflect=only).
if (!_isStudioBoot && window.HKPlanarReflector && typeof window.HKPlanarReflector.init === 'function' && typeof renderer !== 'undefined' && typeof scene !== 'undefined') {
  try {
    const _rMode = (() => {
      try { return (new URLSearchParams((window.location && window.location.search) || '').get('reflect') || '').toLowerCase(); }
      catch (_e) { return ''; }
    })();
    if (_rMode !== 'off') {
      window.HKPlanarReflector.init(renderer, scene);
      window.HKPlanarReflector.registerPlane('street', { y: 0.055, role: 'street' });
      // Register real planar water reflection by default on Medium/High (Low auto-skips via WATER_TIER_PRESETS.low.enabled=false)
      // BEFORE tagReflectable so banks, bridge piers, steps, boats, and tram are properly tagged into REFLECT_LAYER.
      const _splitZoneId = window.__HIKARI_SPLIT_TARGET_ZONE || '';
      const _waterY = (_splitZoneId === '06_north_river_east_wetland' || _splitZoneId === '10_west_dam_river') ? -2.15 : -0.106;
      window.HKPlanarReflector.registerPlane('water', { y: _waterY, role: 'water' });
      window.HKPlanarReflector.tagReflectable(scene);
    }
  } catch (err) { console.warn('[HKRenderLoop] HKPlanarReflector init error:', err); }
}
// [Phase 4] Initialize multi-layer lit slanted rain curtain & ground/roof splash rings.
if (!_isStudioBoot && window.HKWeatherFX && typeof window.HKWeatherFX.init === 'function') {
  try { window.HKWeatherFX.init((typeof effects !== 'undefined' && effects) ? effects : scene); } catch (err) { console.warn('[HKRenderLoop] HKWeatherFX init error:', err); }
}
// [Worker 3 / AO] Build optional HKContactShadows exactly once after the scene is ready.
// Retried lazily on the first frames only if the module is loaded late.
let _hkContactShadowsBuilt = false;
function _tryBuildHKContactShadows() {
  if (_hkContactShadowsBuilt) return;
  const cs = window.HKContactShadows;
  if (!cs || typeof cs.build !== 'function') return;
  if (typeof scene === 'undefined' || !scene) return;
  try {
    cs.build(scene);
    _hkContactShadowsBuilt = true;
  } catch (err) {
    _hkContactShadowsBuilt = true;
    console.warn('[HKRenderLoop] HKContactShadows build error:', err);
    try {
      if (!Array.isArray(window.__HK_LOOP_ERRORS)) window.__HK_LOOP_ERRORS = [];
      if (window.__HK_LOOP_ERRORS.length < 50) {
        window.__HK_LOOP_ERRORS.push(`HKContactShadows.build: ${err && err.message ? err.message : String(err)}`);
      }
    } catch (logErr) {
      console.warn('[HKRenderLoop] loop error log warning:', logErr);
    }
  }
}
_tryBuildHKContactShadows();

if (typeof renderer !== 'undefined' && renderer && renderer.info) {
  renderer.info.autoReset = false;
}
let dirty = true;
let _shadowFrustumFitted = false;
let _shadowFittedZoom = NaN;
let _shadowFittedTargetX = NaN, _shadowFittedTargetY = NaN, _shadowFittedTargetZ = NaN;
let _shadowFittedViewR = NaN;
let pixelRatio = 1;
const _isStudioLoop = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');
const _isIntegratedGPU = (() => {
  try {
    const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const ren = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
    return /Intel|UHD|Iris|HD Graphics|SwiftShader|llvmpipe|Software/i.test(ren);
  } catch (err) { console.warn('[HKRenderLoop] GPU detect warning:', err); return false; }
})();

// ---- A2/A3/A4 runtime state: Smart LOD, adaptive resolution, GPU fence queue ----
let _lodFrameCounter = 0;
let _lodLastChunksRef = null;
let _lodAppliedState = false;
let _lodFarMode = false;
let _lodMicroHidden = false;
let _lodMedHidden = false;
let _lodNanoHidden = false;
let _lodLastTier = '';
let _lodLastTiltMode = '';
let _lodLastShowOutlines = true;
let _lodLastViewSpan = NaN;
let _lodTmpV1 = null, _lodTmpV2 = null;
let _lodFrustum = null;
let _lodFrustumMatrix = null;
let _lodTmpSphere = null;
let _lodZoneEntries = null;
let _lodZoneById = null;
let _lodZoneRootMap = null;
let _lodZoneEnabled = false;
let _lodZonePropsApplied = false;
let _lodPropEntries = null;
let _lodPropListLen = -1;
let _lodPropUpdLen = -1;
let _lodPropColLen = -1;
let _lodPropIntLen = -1;
let _lodZonesCulledCount = 0;
let _fpsShadowSkipped = 0;
let _lastShadowWeatherSig = '';
let _dynResScale = 1;
let _dynStillScale = 1;
let _dynResSamples = [];
let _dynResFrameCounter = 0;
let _dynResP60 = 0, _dynResP80 = 0;
let _lastCameraMoveAt = -1e9;
const _gpuSyncQueue = [];
let _gpuGl = null;
let _gpuSkippedFrames = 0;

function _getQualityCfg() {
  try {
    if (window.HKQuality && typeof window.HKQuality.getConfig === 'function') {
      const cfg = window.HKQuality.getConfig();
      if (cfg) return cfg;
    }
  } catch (err) { console.warn('[HKRenderLoop] quality config warning:', err); }
  return { maxDpr: 1.5, maxDprIntegrated: 1.35, pxBudget: 2200000, shadowInterval: 4, resolutionScale: 1 };
}

function resize() {
  if (_isStudioLoop && typeof window.__hkStudioResize === 'function') {
    try { window.__hkStudioResize(); } catch (err) { console.warn('[HKRenderLoop] studio resize warning:', err); }
    return;
  }
  const el = (typeof viewport !== 'undefined') ? viewport : null;
  if (!el) return;
  const width = el.clientWidth, height = el.clientHeight;
  if (!width || !height) return;
  if (_isStudioLoop) {
    const asp = width / height, vis = Math.max(24, 30 / asp);
    camera.left = -vis * asp * 0.5; camera.right = vis * asp * 0.5;
    camera.top = vis * 0.5; camera.bottom = -vis * 0.5;
  } else {
    const aspect = width / height;
    const visible = Math.max(30.5, 37.5 / aspect);
    camera.left = -visible * aspect * .5;
    camera.right = visible * aspect * .5;
    camera.top = visible * .5;
    camera.bottom = -visible * .5;
  }
  camera.updateProjectionMatrix();
  // Quality-tier driven DPR / pixel budget (single SSOT in HKQuality)
  const qCfg = _getQualityCfg();
  const maxDpr = _isIntegratedGPU
    ? (Number(qCfg.maxDprIntegrated) || Number(qCfg.maxDpr) || 1.5)
    : (Number(qCfg.maxDpr) || 1.5);
  const pxBudget = Number(qCfg.pxBudget) || 2200000;
  // [Batch 3] Per-tier render resolution scale (low 0.75 => 1200x750 at 1600x1000, -44% fill).
  const resScale = Math.max(0.5, Math.min(1, Number(qCfg.resolutionScale) || 1));
  const renderW = Math.max(1, Math.round(width * resScale));
  const renderH = Math.max(1, Math.round(height * resScale));
  pixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(pxBudget / Math.max(1, renderW * renderH)));
  renderer.setPixelRatio(pixelRatio * _dynResScale);
  renderer.setSize(renderW, renderH, false);
  dirty = true;
}
if (typeof ResizeObserver !== 'undefined' && typeof viewport !== 'undefined') {
  try { new ResizeObserver(resize).observe(viewport); } catch (err) { console.warn('[HKRenderLoop] ResizeObserver warning:', err); }
}
if (_isStudioLoop) {
  // Studio UI owns its ortho framing / resize; call its hook when available.
  if (typeof window.__hkStudioResize === 'function') {
    try { window.__hkStudioResize(); } catch (err) { console.warn('[HKRenderLoop] studio resize init warning:', err); }
  } else { resize(); }
} else {
  resize();
}
if (typeof controls !== 'undefined' && controls && typeof controls.addEventListener === 'function') {
  controls.addEventListener('change', () => { dirty = true; });
}
if (typeof reducedMotion !== 'undefined' && reducedMotion && typeof reducedMotion.addEventListener === 'function') {
  reducedMotion.addEventListener('change', () => { dirty = true; });
}
if (typeof renderer !== 'undefined' && renderer && renderer.domElement) {
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    renderer.shadowMap.needsUpdate = true;
    dirty = true;
  });
  renderer.domElement.addEventListener('webglcontextlost', () => {
    _clearGpuSyncQueue();
  });
  renderer.shadowMap.needsUpdate = true;
}
window.__markSceneDirty = () => { dirty = true; };

const started = performance.now();
let lastRender = -Infinity;
let _rafStarted = false;
let _rafScheduled = false;
let _rafId = 0;
let _tabHidden = (typeof document !== 'undefined' && document.visibilityState === 'hidden');
let _rafLastNow = -1;
let _lastElapsed = 0;
let _shadowFrameCounter = 0;
let _lastShadowSunX = NaN, _lastShadowSunY = NaN, _lastShadowSunZ = NaN;
let _lastShadowCamX = NaN, _lastShadowCamY = NaN, _lastShadowCamZ = NaN;
let _lastShadowTargetX = NaN, _lastShadowTargetY = NaN, _lastShadowTargetZ = NaN;
let _lastShadowZoom = NaN;
let _fpsMeterEl = null;
let _fpsRenderedFrames = 0;
let _fpsSkippedInWindow = 0;
let _fpsWindowStart = started;
let _fpsShadowUpdates = 0;
let _perfEnvSum = 0, _perfLifeSum = 0, _perfAnimSum = 0, _perfFxSum = 0, _perfGovSum = 0, _perfRenderSum = 0, _perfFrameSum = 0;
const _hkPerf = {
  fps: 0, frameMs: 0, cpuMs: 0,
  envMs: 0, lifecycleMs: 0, animatorsMs: 0, lightingFxMs: 0, governorMs: 0, renderMs: 0,
  drawCalls: 0, triangles: 0, programs: 0, shadowUpdatesPerSec: 0,
  pixelRatio: 1, canvasW: 0, canvasH: 0, tier: 'medium', tiltMode: 'off',
  smartLod: _smartLodEnabledFlag(), lodScale: 0, lodDetailHidden: 0, lodOutlineHidden: 0,
  lodFiligreeMeshes: 0, lodTrisSaved: 0, shadowSkipped: 0,
  gpuSkippedFrames: 0, fpsSkippedInWindow: 0,
  lodZonesCulled: 0, lodPropsFrustumCulled: 0, lodPropsSizeCulled: 0, lodPropsTotal: 0,
  lodWildlifeCulled: 0,
};
window.__HK_PERF = _hkPerf;

// ---------------------------------------------------------------------------
// Smart LOD A2/A3 + adaptive resolution A4 + WebGL2 GPU in-flight frame limiter
// ---------------------------------------------------------------------------
function _hkLoopTHREE() {
  return (typeof T !== 'undefined' && T) || window.THREE || (window.DioramaThree && window.DioramaThree.THREE) || null;
}

function _smartLodEnabledFlag() {
  const q = window.HKQuality;
  if (q && typeof q.isSmartLodEnabled === 'function') {
    try { return !!q.isSmartLodEnabled(); } catch (err) { console.warn('[HKRenderLoop] smart LOD state warning:', err); }
  }
  return true;
}

function _qualityShowOutlines() {
  const q = window.HKQuality;
  if (q && typeof q.getConfig === 'function') {
    try {
      const cfg = q.getConfig();
      return !(cfg && cfg.showOutlines === false);
    } catch (err) { console.warn('[HKRenderLoop] outline state warning:', err); }
  }
  return true;
}

function _zeroLodStats(smartLod) {
  _hkPerf.smartLod = !!smartLod;
  _hkPerf.lodScale = 0;
  _hkPerf.lodDetailHidden = 0;
  _hkPerf.lodOutlineHidden = 0;
  _hkPerf.lodFiligreeMeshes = 0;
  _hkPerf.lodTrisSaved = 0;
  _hkPerf.lodZonesCulled = 0;
  _hkPerf.lodPropsFrustumCulled = 0;
  _hkPerf.lodPropsSizeCulled = 0;
  _hkPerf.lodPropsTotal = (_lodPropEntries && _lodPropEntries.length) || 0;
  _hkPerf.lodWildlifeCulled = 0;
  _lodZonesCulledCount = 0;
}

function _restoreLodChunk(chunk, showOutlines) {
  if (!chunk || !chunk.mesh) return;
  const mesh = chunk.mesh;
  if (chunk.origGeo && mesh.geometry !== chunk.origGeo) mesh.geometry = chunk.origGeo;
  mesh.visible = chunk.tier === 'outline' ? !!showOutlines : true;
  mesh.castShadow = !!chunk.origCastShadow;
  chunk.outerState = false;
}

// ---------------------------------------------------------------------------
// Camera-driven zone frustum culling + screen-pixel HKProps LOD (zero per-frame GC)
// ---------------------------------------------------------------------------
const _LOD_MACRO_FAMILIES = [
  'heroTrees', 'toriiGate', 'schoolClockTower', 'vintageCar', 'parkSwing', 'parkSlide',
  'woodenRowboat', 'highwayLamp', 'utilityPole', 'guardrail',
  'sculptedRock', 'landscapeRocks',
];
const _LOD_MICRO_FAMILIES = [
  'bottlesAndCans', 'produceItems', 'cafeDessertSet', 'frozenTreats', 'uwabakiShoes',
  'campusStationery', 'bioMushrooms', 'bioFish', 'bioWaterweed', 'fireflySwarm',
  'debrisScatter', 'cleaningAndPaper',
];
// Pure-zoom "nano" tier: tiny INDOOR / TABLETOP clutter only. Never include outdoor ground
// flora, waterweed, mushrooms, benches, posts, signs or building parts here.
const _LOD_NANO_PROP_SOURCES = [
  'atomic_food_drink/bottlesAndCans',
  'atomic_food_drink/dishesAndCutlery',
  'atomic_food_drink/smallFood',
  'station_campus/uwabakiShoes',
  'station_campus/campusStationery',
  'containers_debris/cleaningAndPaper',
];

function _lodEnsureCore() {
  const TT = _hkLoopTHREE();
  if (!TT || !TT.Frustum || !TT.Matrix4 || !TT.Sphere || !TT.Box3 || !TT.Vector3) return null;
  if (!_lodFrustum) _lodFrustum = new TT.Frustum();
  if (!_lodFrustumMatrix) _lodFrustumMatrix = new TT.Matrix4();
  if (!_lodTmpSphere) _lodTmpSphere = new TT.Sphere();
  if (!_lodTmpV1) _lodTmpV1 = new TT.Vector3();
  if (!_lodTmpV2) _lodTmpV2 = new TT.Vector3();
  return TT;
}

function _lodCollectManifestZones() {
  const out = [];
  const seen = Object.create(null);
  const add = (src) => {
    const arr = (src && Array.isArray(src.zones)) ? src.zones : null;
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const z = arr[i];
      if (!z || !z.bounds || !Array.isArray(z.bounds.x) || !Array.isArray(z.bounds.z)) continue;
      const x0 = Math.min(Number(z.bounds.x[0]), Number(z.bounds.x[1]));
      const x1 = Math.max(Number(z.bounds.x[0]), Number(z.bounds.x[1]));
      const z0 = Math.min(Number(z.bounds.z[0]), Number(z.bounds.z[1]));
      const z1 = Math.max(Number(z.bounds.z[0]), Number(z.bounds.z[1]));
      if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(z0) || !Number.isFinite(z1)) continue;
      const id = z.id ? String(z.id) : ('zone_' + i);
      if (seen[id]) continue;
      seen[id] = true;
      out.push({ id: id, x0: x0, x1: x1, z0: z0, z1: z1 });
    }
  };
  if (typeof window !== 'undefined') {
    add(window.HIKARI_WORLD_MANIFEST);
    add(window.WORLD_CONTEXT);
  }
  return out;
}

function _lodZoneForBox(box, defs) {
  if (!box || !defs || !defs.length) return '';
  const nx0 = box.min.x, nx1 = box.max.x, nz0 = box.min.z, nz1 = box.max.z;
  const nodeArea = Math.max(0, nx1 - nx0) * Math.max(0, nz1 - nz0);
  if (!(nodeArea > 1e-9)) {
    const cx = (nx0 + nx1) * 0.5;
    const cz = (nz0 + nz1) * 0.5;
    for (let i = 0; i < defs.length; i++) {
      const d = defs[i];
      if (cx >= d.x0 && cx <= d.x1 && cz >= d.z0 && cz <= d.z1) return d.id;
    }
    return '';
  }
  let bestId = '';
  let bestScore = 0;
  for (let i = 0; i < defs.length; i++) {
    const d = defs[i];
    const ox = Math.min(nx1, d.x1) - Math.max(nx0, d.x0);
    const oz = Math.min(nz1, d.z1) - Math.max(nz0, d.z0);
    if (ox <= 0 || oz <= 0) continue;
    const score = (ox * oz) / nodeArea;
    if (score > bestScore) {
      bestScore = score;
      bestId = d.id;
    }
  }
  return bestScore >= 0.72 ? bestId : '';
}

function _lodInitZones() {
  if (_lodZoneEntries) return;
  _lodZoneEntries = [];
  _lodZoneById = new Map();
  _lodZoneRootMap = new Map();
  _lodZoneEnabled = false;
  const TT = _lodEnsureCore();
  const w = (typeof world !== 'undefined') ? world : null;
  if (!TT || !w || !w.children) return;
  if (typeof window !== 'undefined' && window.__HIKARI_SPLIT_TARGET_ZONE) return;
  if (typeof w.updateMatrixWorld === 'function') w.updateMatrixWorld(true);
  const defs = _lodCollectManifestZones();
  const byZone = new Map();
  const usedRoots = new Set();
  const skipNames = {
    '静态场景几何': 1, 'wildlife_v3_root': 1, '共享水、阳光和微风': 1,
    'GlobalColliderVisualizer': 1, '__HK_COLLIDER_REGISTRY_VIS__': 1, '__HK_OVERVIEW_DEBUG__': 1,
  };
  const addRoot = (zoneId, root, box) => {
    if (!zoneId || !root || usedRoots.has(root) || !box || box.isEmpty()) return;
    usedRoots.add(root);
    const zid = String(zoneId);
    let entry = byZone.get(zid);
    if (!entry) {
      entry = { zoneId: zid, roots: [], box: new TT.Box3(), center: new TT.Vector3(), culled: false };
      byZone.set(zid, entry);
    }
    const expanded = box.clone();
    expanded.min.x -= 6.0; expanded.max.x += 6.0;
    expanded.min.y -= 4.0; expanded.max.y += 4.0;
    expanded.min.z -= 6.0; expanded.max.z += 6.0;
    const rec = { root: root, origVisible: root.visible !== false, box: expanded };
    entry.roots.push(rec);
    entry.box.union(expanded);
  };
  const visit = (node, depth) => {
    if (!node || !node.isObject3D) return;
    const ud = node.userData || {};
    if (node.name && skipNames[node.name]) return;
    if (ud.__hkLodTier || ud.__hkOutlineLine || ud.__hkBatchProxy) return;
    if (ud.__hkBatchHidden === true || ud.__hkStaticColliderBaked === true) return;
    // HKProps roots are individually controlled by the asset pixel LOD pass.
    if (ud.propSource) return;
    const explicit = ud.__hikariZoneId;
    const box = new TT.Box3().setFromObject(node);
    if (explicit) {
      if (!box.isEmpty()) addRoot(explicit, node, box);
      return;
    }
    if (!box.isEmpty()) {
      const zid = _lodZoneForBox(box, defs);
      if (zid) { addRoot(zid, node, box); return; }
    }
    if (node.isGroup && node.children && node.children.length && depth < 5) {
      for (let i = 0; i < node.children.length; i++) visit(node.children[i], depth + 1);
    }
  };
  for (let i = 0; i < w.children.length; i++) visit(w.children[i], 0);
  const entries = [];
  byZone.forEach((entry) => {
    entry.box.getCenter(entry.center);
    entries.push(entry);
    _lodZoneById.set(entry.zoneId, entry);
    for (let i = 0; i < entry.roots.length; i++) _lodZoneRootMap.set(entry.roots[i].root, entry);
  });
  _lodZoneEntries = entries;
  _lodZoneEnabled = entries.length >= 2;
}

function _lodPropMatchesAny(ps, families) {
  if (!ps) return false;
  for (let i = 0; i < families.length; i++) {
    if (ps.indexOf(families[i]) !== -1) return true;
  }
  return false;
}

function _lodPropIsNanoSource(ps) {
  if (!ps) return false;
  for (let i = 0; i < _LOD_NANO_PROP_SOURCES.length; i++) {
    if (ps === _LOD_NANO_PROP_SOURCES[i]) return true;
  }
  return false;
}

function _lodPropTierFor(ps, maxDim) {
  // Nano (tiny indoor/tabletop clutter) is strictly zoom-gated by _lodNanoHidden and must be
  // resolved before the generic micro-family list (bottlesAndCans / uwabakiShoes etc.).
  if (_lodPropIsNanoSource(ps) && Number.isFinite(maxDim) && maxDim < 0.75) return 'nano';
  // Check explicit micro families FIRST so glow discs / multi-item clusters
  // (e.g. bioMushrooms 2.35m halo, fireflySwarm) never get promoted to macro!
  if (_lodPropMatchesAny(ps, _LOD_MICRO_FAMILIES)) return 'micro';
  if (_lodPropMatchesAny(ps, _LOD_MACRO_FAMILIES)) return 'macro';
  if (maxDim >= 3.6) return 'macro';
  if (maxDim < 0.95) return 'micro';
  return 'medium';
}

// Bounds of a prop's still-live geometry. Static shells already merged into the static scene
// batch are marked `__hkBatchHidden` on their child meshes; skipping them keeps LOD centered
// on the remaining dynamic parts. If every child was batch-hidden the box stays empty and the
// caller drops the prop from LOD management entirely.
function _lodComputeLivePropBox(root, box) {
  const TT = _hkLoopTHREE();
  if (!TT || !TT.Box3 || !box || !root) return false;
  box.makeEmpty();
  const tmp = new TT.Box3();
  let found = false;
  const visit = (node) => {
    if (!node) return;
    const ud = node.userData || {};
    if (ud.__hkOutlineLine === true || ud.__hkBatchHidden === true) return;
    if (node !== root && node.visible === false) return;
    if (node.geometry && (node.isMesh || node.isLine || node.isPoints || node.isSprite)) {
      try {
        tmp.setFromObject(node);
        if (!tmp.isEmpty()) { box.union(tmp); found = true; }
      } catch (err) {
        console.warn('[HKRenderLoop] prop LOD bounds warning:', err);
      }
    }
    const ch = node.children;
    if (ch && ch.length) {
      for (let i = 0; i < ch.length; i++) visit(ch[i]);
    }
  };
  visit(root);
  return found && !box.isEmpty();
}

function _lodCollectProps(preList) {
  const TT = _lodEnsureCore();
  const w = (typeof world !== 'undefined') ? world : null;
  const out = [];
  if (!TT || !w) return out;
  const candidates = new Set();
  const isCandidate = (node, requireSource) => {
    if (!node || node === w || !node.parent || !node.userData) return false;
    const ud = node.userData;
    if (requireSource && !ud.propSource) return false;
    if (ud.__hkBatchHidden === true || ud.__hkStaticColliderBaked === true) return false;
    if (ud.__hkLodTier === 'macro' || ud.__hkLodTier === 'detail' || ud.__hkLodTier === 'outline') return false;
    if (ud.__hkBatchProxy || ud.__hkOutlineLine) return false;
    if (node.name && String(node.name).indexOf('local_batch_') === 0) return false;
    if (_lodZoneRootMap && _lodZoneRootMap.has(node)) return false;
    let cur = node;
    while (cur) {
      if (cur === w) return true;
      cur = cur.parent;
    }
    return false;
  };
  if (Array.isArray(preList)) {
    for (let i = 0; i < preList.length; i++) {
      const root = preList[i];
      if (isCandidate(root, false)) candidates.add(root);
    }
  }
  if (w.children) {
    const walk = (node) => {
      if (!node || !node.isObject3D) return;
      const ud = node.userData || {};
      if (ud.propSource) {
        if (isCandidate(node, true)) candidates.add(node);
        return;
      }
      const ch = node.children;
      if (ch && ch.length) {
        for (let i = 0; i < ch.length; i++) walk(ch[i]);
      }
    };
    for (let i = 0; i < w.children.length; i++) walk(w.children[i]);
  }
  if (typeof w.updateMatrixWorld === 'function') w.updateMatrixWorld(true);
  const box = new TT.Box3();
  const sphere = new TT.Sphere();
  candidates.forEach((root) => {
    let nested = false;
    let cur = root.parent;
    while (cur) {
      if (candidates.has(cur)) { nested = true; break; }
      cur = cur.parent;
    }
    if (nested) return;
    if (_lodZoneRootMap && _lodZoneRootMap.has(root)) return;
    if (!root.parent) return;
    if (typeof root.updateMatrixWorld === 'function') root.updateMatrixWorld(true);
    if (!_lodComputeLivePropBox(root, box)) return;
    box.getBoundingSphere(sphere);
    const radius = Number(sphere.radius) || 0;
    if (!(radius > 0)) return;
    const sx = box.max.x - box.min.x;
    const sy = box.max.y - box.min.y;
    const sz = box.max.z - box.min.z;
    const maxDim = Math.max(sx, sy, sz);
    const propSource = (root.userData && root.userData.propSource) ? String(root.userData.propSource) : '';
    const center = new TT.Vector3().copy(sphere.center);
    let zone = null;
    let anc = root.parent;
    while (anc && anc !== w) {
      if (_lodZoneRootMap && _lodZoneRootMap.has(anc)) { zone = _lodZoneRootMap.get(anc); break; }
      anc = anc.parent;
    }
    if (!zone && _lodZoneEntries && _lodZoneEntries.length) {
      for (let i = 0; i < _lodZoneEntries.length; i++) {
        const ze = _lodZoneEntries[i];
        if (ze.box.containsPoint(center)) { zone = ze; break; }
      }
    }
    const shadowMeshes = [];
    if (typeof root.traverse === 'function') {
      root.traverse((o) => {
        if (o && o.isMesh && o.castShadow === true) shadowMeshes.push(o);
      });
    }
    const origVisible = root.visible !== false;
    const _me = root.matrixWorld && root.matrixWorld.elements;
    const _bx = _me ? _me[12] : (root.position ? root.position.x : 0);
    const _by = _me ? _me[13] : (root.position ? root.position.y : 0);
    const _bz = _me ? _me[14] : (root.position ? root.position.z : 0);
    out.push({
      root: root,
      center: center,
      baseCenter: center.clone(),
      baseX: _bx,
      baseY: _by,
      baseZ: _bz,
      radius: radius,
      maxDim: maxDim,
      propSource: propSource,
      tier: _lodPropTierFor(propSource, maxDim),
      origVisible: origVisible,
      hidden: !origVisible,
      hiddenByZone: false,
      shadowOff: false,
      shadowMeshes: shadowMeshes,
      zone: zone,
    });
  });
  return out;
}

function _lodSyncPropLod(periodic) {
  const lc = (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.lifecycle)
    ? window.HKRuntime.lifecycle : null;
  const updLen = (lc && lc.updaters) ? lc.updaters.length : 0;
  const colLen = (lc && lc.colliderRoots) ? lc.colliderRoots.length : 0;
  const intLen = (lc && lc.interactives) ? lc.interactives.length : 0;
  const first = !_lodPropEntries;
  let list = null;
  let listLen = -1;
  // Only probe listProps on the initial build / periodic refresh to keep the
  // per-frame camera path allocation-free.
  if ((first || periodic === true) && lc && typeof lc.listProps === 'function') {
    try {
      const got = lc.listProps();
      if (Array.isArray(got)) { list = got; listLen = got.length; }
    } catch (err) {
      console.warn('[HKRenderLoop] smart LOD prop list warning:', err);
    }
  }
  const changed = first || (periodic === true && (
    listLen !== _lodPropListLen || updLen !== _lodPropUpdLen ||
    colLen !== _lodPropColLen || intLen !== _lodPropIntLen));
  if (!changed) return;
  // Restore the previous baseline before rebuilding so shadow/visibility snapshots
  // always reflect the authored state, not a prior LOD pass.
  if (_lodPropEntries && _lodPropEntries.length) {
    for (let i = 0; i < _lodPropEntries.length; i++) {
      const pe = _lodPropEntries[i];
      const pr = pe.root;
      if (!pr) continue;
      if (pr.userData) pr.userData.__hkLodCulled = false;
      pr.visible = pe.origVisible;
      for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = true;
    }
  }
  _lodPropListLen = listLen;
  _lodPropUpdLen = updLen;
  _lodPropColLen = colLen;
  _lodPropIntLen = intLen;
  _lodPropEntries = _lodCollectProps(list);
  _hkPerf.lodPropsTotal = _lodPropEntries.length;
}

function _lodUpdateLodFrustum(cam) {
  if (!cam || !cam.projectionMatrix || !cam.matrixWorldInverse) return false;
  const TT = _lodEnsureCore();
  if (!TT) return false;
  _lodFrustumMatrix.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
  _lodFrustum.setFromProjectionMatrix(_lodFrustumMatrix);
  return true;
}

function _lodRestoreAllZoneProps() {
  if (_lodZoneEntries && _lodZoneEntries.length) {
    for (let i = 0; i < _lodZoneEntries.length; i++) {
      const ze = _lodZoneEntries[i];
      for (let j = 0; j < ze.roots.length; j++) ze.roots[j].root.visible = ze.roots[j].origVisible;
      ze.culled = false;
    }
  }
  if (_lodPropEntries && _lodPropEntries.length) {
    for (let i = 0; i < _lodPropEntries.length; i++) {
      const pe = _lodPropEntries[i];
      const pr = pe.root;
      if (pr) {
        if (pr.userData) pr.userData.__hkLodCulled = false;
        pr.visible = pe.origVisible;
        for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = true;
      }
      pe.hidden = !pe.origVisible;
      pe.hiddenByZone = false;
      pe.shadowOff = false;
    }
  }
  _lodZonesCulledCount = 0;
}

function _lodApplyZonesFrustum(cam) {
  let culled = 0;
  if (!_lodZoneEnabled || !_lodZoneEntries || !_lodZoneEntries.length) {
    _lodZonesCulledCount = 0;
    return;
  }
  for (let i = 0; i < _lodZoneEntries.length; i++) {
    const ze = _lodZoneEntries[i];
    if (_lodFrustum.intersectsBox(ze.box)) {
      for (let j = 0; j < ze.roots.length; j++) ze.roots[j].root.visible = ze.roots[j].origVisible;
      ze.culled = false;
    } else {
      for (let j = 0; j < ze.roots.length; j++) ze.roots[j].root.visible = false;
      ze.culled = true;
      culled++;
    }
  }
  // Safety: never cull every zone at once; keep the one nearest to the orbit target.
  if (culled === _lodZoneEntries.length) {
    const ctrl = (typeof controls !== 'undefined') ? controls : null;
    let tx = NaN, ty = NaN, tz = NaN;
    if (ctrl && ctrl.target) {
      tx = Number(ctrl.target.x); ty = Number(ctrl.target.y); tz = Number(ctrl.target.z);
    } else if (cam && cam.position) {
      tx = Number(cam.position.x); ty = Number(cam.position.y); tz = Number(cam.position.z);
    }
    if (!Number.isFinite(tx) || !Number.isFinite(ty) || !Number.isFinite(tz)) {
      tx = 0; ty = 0; tz = 0;
    }
    let best = null;
    let bestD2 = Infinity;
    for (let i = 0; i < _lodZoneEntries.length; i++) {
      const ze = _lodZoneEntries[i];
      const b = ze.box;
      const dx = tx < b.min.x ? b.min.x - tx : (tx > b.max.x ? tx - b.max.x : 0);
      const dy = ty < b.min.y ? b.min.y - ty : (ty > b.max.y ? ty - b.max.y : 0);
      const dz = tz < b.min.z ? b.min.z - tz : (tz > b.max.z ? tz - b.max.z : 0);
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 < bestD2) { bestD2 = d2; best = ze; }
    }
    if (best && best.culled) {
      for (let j = 0; j < best.roots.length; j++) best.roots[j].root.visible = best.roots[j].origVisible;
      best.culled = false;
      culled--;
    }
  }
  _lodZonesCulledCount = culled;
}

function _lodApplyPropsFrame(cam, metersPerPx, viewSpanY, tiltMode) {
  const entries = _lodPropEntries || [];
  let frustumCulled = 0;
  let sizeCulled = 0;
  // Pure zoom-driven global LOD thresholds (100% pan-invariant at constant camera height!).
  // Never tie prop visibility to screen-center distance or Tilt-Shift outer rings, so panning
  // horizontally at the same height can NEVER cause waterweed or small props to pop in/out.
  // On medium/low tiers, activate micro clutter culling at overview zoom (>31m, restore <27m)
  // so toggling SmartLOD ON vs OFF delivers a clear, crisp FPS boost while keeping 100% of
  // buildings, sidewalk tiles, roads, bridges, trees, lamps, cars & benches intact.
  const _lodTier = (window.HKQuality && typeof window.HKQuality.getTier === 'function') ? window.HKQuality.getTier() : 'medium';
  const _isHighTier = _lodTier === 'high';
  const _microHi = _isHighTier ? 48 : 31;
  const _microLo = _isHighTier ? 44 : 27;
  const _medHi = _isHighTier ? 64 : 48;
  const _medLo = _isHighTier ? 58 : 43;
  _lodMicroHidden = viewSpanY > _microHi ? true : (viewSpanY < _microLo ? false : _lodMicroHidden);
  _lodMedHidden = viewSpanY > _medHi ? true : (viewSpanY < _medLo ? false : _lodMedHidden);
  // Nano tier (indoor/tabletop clutter): pure zoom hysteresis, 100% pan-invariant.
  // Default overview (~36m) hides it; zooming to street/indoor views (<26m) reveals everything.
  _lodNanoHidden = viewSpanY > 29 ? true : (viewSpanY < 25 ? false : _lodNanoHidden);
  const shadowCutoff = viewSpanY > 36;
  for (let i = 0; i < entries.length; i++) {
    const pe = entries[i];
    const root = pe.root;
    if (!root || !root.parent) continue;
    const ud = root.userData || (root.userData = {});
    const forced = !!(ud.__hkHeld || ud.__hkForceVisible);
    if (forced) {
      if (pe.zone && pe.zone.culled) {
        const zr = pe.zone.roots;
        for (let j = 0; j < zr.length; j++) zr[j].root.visible = zr[j].origVisible;
        pe.zone.culled = false;
        if (_lodZonesCulledCount > 0) _lodZonesCulledCount--;
      }
      pe.hiddenByZone = false;
      pe.hidden = false;
      root.visible = true;
      ud.__hkLodCulled = false;
      if (pe.shadowOff) {
        for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = true;
        pe.shadowOff = false;
      }
      continue;
    }
    if (!pe.origVisible) {
      root.visible = false;
      ud.__hkLodCulled = false;
      pe.hidden = true;
      pe.hiddenByZone = false;
      continue;
    }
    const zone = pe.zone;
    if (zone && zone.culled) {
      root.visible = false;
      ud.__hkLodCulled = true;
      pe.hiddenByZone = true;
      frustumCulled++;
      continue;
    }
    if (pe.hiddenByZone) {
      pe.hiddenByZone = false;
    }
    // Sync live root world translation delta (O(1), zero allocation) so buoyant, floating,
    // or relocated props always frustum-cull against their actual current position.
    if (pe.baseCenter) {
      const _me = root.matrixWorld && root.matrixWorld.elements;
      const _cx = _me ? _me[12] : (root.position ? root.position.x : pe.baseX);
      const _cy = _me ? _me[13] : (root.position ? root.position.y : pe.baseY);
      const _cz = _me ? _me[14] : (root.position ? root.position.z : pe.baseZ);
      pe.center.set(
        pe.baseCenter.x + (_cx - pe.baseX),
        pe.baseCenter.y + (_cy - pe.baseY),
        pe.baseCenter.z + (_cz - pe.baseZ)
      );
    }
    // Generous +4.0m offscreen margin so nothing near the viewport edge ever flickers
    // (Three.js's built-in frustum culler still culls exact meshes outside the screen).
    _lodTmpSphere.center.copy(pe.center);
    _lodTmpSphere.radius = pe.radius + 4.0;
    if (!_lodFrustum.intersectsSphere(_lodTmpSphere)) {
      root.visible = false;
      ud.__hkLodCulled = true;
      frustumCulled++;
      continue;
    }
    let sizeHide = false;
    if (pe.tier === 'micro') sizeHide = _lodMicroHidden;
    else if (pe.tier === 'medium') sizeHide = _lodMedHidden;
    else if (pe.tier === 'nano') sizeHide = _lodNanoHidden;
    if (sizeHide) {
      root.visible = false;
      ud.__hkLodCulled = true;
      pe.hidden = true;
      sizeCulled++;
      continue;
    }
    pe.hidden = false;
    root.visible = pe.origVisible;
    ud.__hkLodCulled = false;
    if (pe.tier !== 'macro') {
      if (shadowCutoff) {
        if (!pe.shadowOff) {
          for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = false;
          pe.shadowOff = true;
        }
      } else if (pe.shadowOff) {
        for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = true;
        pe.shadowOff = false;
      }
    } else if (pe.shadowOff) {
      for (let j = 0; j < pe.shadowMeshes.length; j++) pe.shadowMeshes[j].castShadow = true;
      pe.shadowOff = false;
    }
  }
  _hkPerf.lodPropsFrustumCulled = frustumCulled;
  _hkPerf.lodPropsSizeCulled = sizeCulled;
  _hkPerf.lodPropsTotal = entries.length;
}

function _lodUpdateZonesAndProps(cam, metersPerPx, viewSpanY, tiltMode, periodic) {
  _lodInitZones();
  _lodSyncPropLod(periodic);
  if (!_lodUpdateLodFrustum(cam)) {
    _lodRestoreAllZoneProps();
    _hkPerf.lodZonesCulled = 0;
    _hkPerf.lodPropsFrustumCulled = 0;
    _hkPerf.lodPropsSizeCulled = 0;
    _hkPerf.lodPropsTotal = (_lodPropEntries && _lodPropEntries.length) || 0;
    _lodZonePropsApplied = false;
    return;
  }
  _lodApplyZonesFrustum(cam);
  _lodApplyPropsFrame(cam, metersPerPx, viewSpanY, tiltMode);
  _hkPerf.lodZonesCulled = _lodZonesCulledCount;
  _hkPerf.smartLod = true;
  _lodZonePropsApplied = true;
}

function _updateSmartLod(cam, moved) {
  const chunks = (typeof window !== 'undefined' && Array.isArray(window.__HK_LOD_CHUNKS)) ? window.__HK_LOD_CHUNKS : [];
  const enabled = _smartLodEnabledFlag();
  const binoActive = !!(window.__hkBinocularActive && window.__hkBinoCamera);
  const blocked = !enabled || _isStudioLoop || binoActive || !!window.__HK_MODULAR_EDIT_PAUSED;
  if (blocked) {
    const showOutlines = _qualityShowOutlines();
    if (_lodAppliedState || _lodLastChunksRef !== chunks) {
      for (let i = 0; i < chunks.length; i++) _restoreLodChunk(chunks[i], showOutlines);
      _lodAppliedState = false;
    }
    if (_lodZonePropsApplied) {
      _lodRestoreAllZoneProps();
      _lodZonePropsApplied = false;
    }
    _lodLastChunksRef = chunks;
    _lodFarMode = false;
    _lodMicroHidden = false;
    _lodMedHidden = false;
    _lodNanoHidden = false;
    _lodLastTier = '';
    _lodLastTiltMode = '';
    _lodLastShowOutlines = !showOutlines;
    _lodLastViewSpan = NaN;
    const _wl = window.__HIKARI_WILDLIFE_V3__;
    if (_wl && typeof _wl.applyCameraLod === 'function') {
      try { _wl.applyCameraLod(null, 0, false); } catch (err) { console.warn('[HKRenderLoop] wildlife camera LOD restore warning:', err); }
    }
    _zeroLodStats(false);
    return;
  }

  if (cam && typeof cam.updateMatrixWorld === 'function') cam.updateMatrixWorld();
  let viewSpanY = 35;
  if (cam && Number.isFinite(cam.top) && Number.isFinite(cam.bottom)) {
    viewSpanY = (cam.top - cam.bottom) / Math.max(0.05, Number(cam.zoom) || 1);
  } else if (cam && Number.isFinite(cam.fov)) {
    const ctrlP = (typeof controls !== 'undefined') ? controls : null;
    const dist = (cam.position && ctrlP && ctrlP.target && typeof cam.position.distanceTo === 'function')
      ? cam.position.distanceTo(ctrlP.target) : 30;
    viewSpanY = (2 * Math.max(1, dist) * Math.tan((Math.max(1, Number(cam.fov) || 50) * Math.PI) / 360)) / Math.max(0.05, Number(cam.zoom) || 1);
  }
  // Use CSS logical viewport height (capped at 900px) rather than high-DPR physical canvas.height,
  // so 'high' quality (1.5x-1.75x DPR) gets identical camera-driven LOD culling instead of 2x weaker!
  const cssH = ((typeof viewport !== 'undefined' && viewport && Number(viewport.clientHeight))
    || (typeof window !== 'undefined' && Number(window.innerHeight)) || 720);
  const metersPerPx = viewSpanY / Math.max(1, Math.min(900, cssH));
  const q = window.HKQuality;
  const tier = (q && typeof q.getTier === 'function') ? q.getTier() : 'medium';
  const showOutlines = _qualityShowOutlines();
  const pb = window.HKPostBloom;
  let tiltMode = 'off';
  if (!_isStudioLoop && !binoActive && pb && typeof pb.getTiltMode === 'function') {
    try { tiltMode = pb.getTiltMode() || 'off'; } catch (err) { console.warn('[HKRenderLoop] tilt mode probe warning:', err); }
  }

  _lodFrameCounter++;
  const periodic = (_lodFrameCounter % 4) === 0;
  const stateChanged = chunks !== _lodLastChunksRef || tier !== _lodLastTier ||
    tiltMode !== _lodLastTiltMode || showOutlines !== _lodLastShowOutlines ||
    !Number.isFinite(_lodLastViewSpan) || Math.abs(viewSpanY - _lodLastViewSpan) > 0.005;
  if (!moved && !periodic && !stateChanged) return;

  _lodLastChunksRef = chunks;
  _lodLastTier = tier;
  _lodLastTiltMode = tiltMode;
  _lodLastShowOutlines = showOutlines;
  _lodLastViewSpan = viewSpanY;
  _lodAppliedState = true;
  _hkPerf.smartLod = true;
  _hkPerf.lodScale = +metersPerPx.toFixed(4);

  let detailHidden = 0, outlineHidden = 0, filigreeMeshes = 0, trisSaved = 0;
  const filigree = window.HKFiligreeLOD;
  const hasFiligree = !!(filigree && typeof filigree.simplifyMesh === 'function');

  // Zone frustum culling + unbatched HKProps pixel LOD, applied before chunk passes.
  _lodUpdateZonesAndProps(cam, metersPerPx, viewSpanY, tiltMode, periodic);

  // Wildlife Camera LOD (Worker 1): feed the freshly rebuilt LOD frustum + pure-zoom span.
  {
    const _wl = window.__HIKARI_WILDLIFE_V3__;
    if (_wl && typeof _wl.applyCameraLod === 'function') {
      try {
        _wl.applyCameraLod(_lodFrustum, viewSpanY, true);
        if (typeof _wl.getLodStats === 'function') {
          const _wlStats = _wl.getLodStats();
          let _wlCulled = 0;
          if (typeof _wlStats === 'number') {
            _wlCulled = Number.isFinite(_wlStats) ? _wlStats : 0;
          } else if (_wlStats) {
            const _raw = (_wlStats.culled != null) ? _wlStats.culled
              : (_wlStats.hidden != null) ? _wlStats.hidden
              : (_wlStats.lodCulled != null) ? _wlStats.lodCulled
              : (_wlStats.wildlifeCulled != null) ? _wlStats.wildlifeCulled
              : (_wlStats.culledCount != null) ? _wlStats.culledCount
              : (_wlStats.count != null) ? _wlStats.count : 0;
            const _n = Number(_raw);
            _wlCulled = Number.isFinite(_n) ? _n : 0;
          }
          _hkPerf.lodWildlifeCulled = _wlCulled;
        } else {
          _hkPerf.lodWildlifeCulled = 0;
        }
      } catch (err) {
        console.warn('[HKRenderLoop] wildlife camera LOD warning:', err);
      }
    }
  }

  const _isChunkCulled = (chunk) => {
    const _cz = (chunk && chunk.zoneId && _lodZoneById) ? _lodZoneById.get(chunk.zoneId) : null;
    if (_cz && _cz.culled) return true;
    if (_lodFrustum && _lodTmpSphere && chunk && chunk.boundSphere && chunk.boundSphere.center) {
      _lodTmpSphere.center.copy(chunk.boundSphere.center);
      _lodTmpSphere.radius = (Number(chunk.boundSphere.radius) || 0) + 5.0;
      if (!_lodFrustum.intersectsSphere(_lodTmpSphere)) return true;
    }
    return false;
  };

  // [Round 3] Pan-invariant zoom hysteresis is shared by every tilt mode, so the
  // Tilt-Shift path never resurrects ground-flora/outline chunks that the plain
  // overview path has already dropped at the same view span.
  const _farHi = tier === 'high' ? 48 : 31;
  const _farLo = tier === 'high' ? 44 : 27;
  _lodFarMode = viewSpanY > _farHi ? true : (viewSpanY <= _farLo ? false : _lodFarMode);

  if (tiltMode === 'soft' || tiltMode === 'mini') {
    const TT = _hkLoopTHREE();
    if (TT && TT.Vector3) {
      if (!_lodTmpV1) _lodTmpV1 = new TT.Vector3();
      if (!_lodTmpV2) _lodTmpV2 = new TT.Vector3();
    }
    const hasTmp = !!(_lodTmpV1 && _lodTmpV2 && cam && cam.matrixWorldInverse && cam.projectionMatrix);
    const effSpan = Math.max(10, viewSpanY);
    const deadzone = tiltMode === 'mini' ? 0.165 : 0.235;
    let focusZ = 0;
    const ctrlNow = (typeof controls !== 'undefined') ? controls : null;
    if (hasTmp && ctrlNow && ctrlNow.target) {
      _lodTmpV1.set(Number(ctrlNow.target.x) || 0, Number(ctrlNow.target.y) || 0, Number(ctrlNow.target.z) || 0)
        .applyMatrix4(cam.matrixWorldInverse);
      focusZ = Math.max(0, -_lodTmpV1.z);
    }
    for (let i = 0; i < chunks.length; i++) {
      const chunk = chunks[i];
      if (!chunk || !chunk.mesh) continue;
      const mesh = chunk.mesh;
      if (_isChunkCulled(chunk)) {
        mesh.visible = false;
        continue;
      }
      const sph = chunk.boundSphere;
      let outer = !!chunk.outerState;
      if (hasTmp && sph && sph.center) {
        _lodTmpV1.copy(sph.center).applyMatrix4(cam.matrixWorldInverse);
        const viewZ = -_lodTmpV1.z;
        _lodTmpV2.copy(sph.center).applyMatrix4(cam.matrixWorldInverse).applyMatrix4(cam.projectionMatrix);
        // Protect chunks overlapping the screen-center auto-focus band from ever being
        // misclassified as outer-blurred when controls.target drifts off-plane.
        const ndcRad = (Number(sph.radius) || 0) / Math.max(0.5, effSpan * 0.5);
        const centerGuard = 0.30 + Math.min(0.24, ndcRad * 0.32);
        if (Math.hypot(_lodTmpV2.x, _lodTmpV2.y) <= centerGuard) {
          outer = false;
        } else {
          const f = 0.827 * ((viewZ - focusZ) / effSpan) + 0.173 * (_lodTmpV2.y * 0.5);
          const radWeight = chunk.tier === 'macro' ? 0.827 : 0.52;
          const chunkF = Math.max(0, Math.abs(f) - (radWeight * (Number(sph.radius) || 0) / effSpan));
          if (!outer) { if (chunkF > deadzone + 0.10) outer = true; }
          else if (chunkF < deadzone + 0.05) outer = false;
        }
      } else {
        outer = false;
      }
      chunk.outerState = outer;
      // [Round 3] Tilt-Shift shares the same pan-invariant overview LOD as Tilt OFF.
      // Ground-flora-only and outline chunks are zoom-hidden in far mode regardless of the
      // screen-space outer/center focus band (no pan-dependent popping; kills the +862 DC Tilt tax).
      if (_lodFarMode && (chunk.isGroundFloraOnly === true || chunk.tier === 'outline')) {
        mesh.visible = false;
        mesh.castShadow = false;
        chunk.outerState = false;
        if (chunk.isGroundFloraOnly === true) detailHidden++;
        else outlineHidden++;
      } else if (outer) {
        if (chunk.isGroundFloraOnly === true && _lodMicroHidden) {
          mesh.visible = false;
          mesh.castShadow = false;
          detailHidden++;
        } else if (chunk.tier === 'detail') {
          // Never hide generic small static geometry (sidewalk tiles, bricks, curb blocks)
          // because bounding-box size cannot distinguish paving tiles from clutter.
          mesh.visible = true;
          mesh.castShadow = false;
        } else if (chunk.tier === 'outline') {
          mesh.visible = false;
          mesh.castShadow = false;
          outlineHidden++;
        } else {
          mesh.visible = true;
          mesh.castShadow = (sph && Number.isFinite(sph.radius) && sph.radius < 3.5) ? false : !!chunk.origCastShadow;
          if (hasFiligree) filigree.simplifyMesh(chunk, Math.max(metersPerPx * 2.2, 0.18));
          if (mesh.geometry !== chunk.origGeo) {
            filigreeMeshes++;
            if (chunk.origGeo && chunk.origGeo.index && mesh.geometry && mesh.geometry.index) {
              trisSaved += Math.max(0, (chunk.origGeo.index.count - mesh.geometry.index.count) / 3);
            }
          }
        }
      } else {
        _restoreLodChunk(chunk, showOutlines);
        if (chunk.tier === 'outline' && !mesh.visible) outlineHidden++;
      }
    }
  } else {
    if (_lodFarMode) {
      const scale = metersPerPx * (viewSpanY > 85 ? 1.45 : 1.0);
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (!chunk || !chunk.mesh) continue;
        const mesh = chunk.mesh;
        if (_isChunkCulled(chunk)) {
          mesh.visible = false;
          continue;
        }
        chunk.outerState = false;
        if (chunk.isGroundFloraOnly === true) {
          mesh.visible = false;
          mesh.castShadow = false;
          detailHidden++;
        } else if (chunk.tier === 'detail') {
          // Never hide generic small static geometry (sidewalk tiles, bricks, curb blocks).
          mesh.visible = true;
          mesh.castShadow = false;
        } else if (chunk.tier === 'outline') {
          mesh.visible = false;
          mesh.castShadow = !!chunk.origCastShadow;
          outlineHidden++;
        } else {
          mesh.visible = true;
          mesh.castShadow = !!chunk.origCastShadow;
          if (hasFiligree) filigree.simplifyMesh(chunk, scale);
          if (mesh.geometry !== chunk.origGeo) {
            filigreeMeshes++;
            if (chunk.origGeo && chunk.origGeo.index && mesh.geometry && mesh.geometry.index) {
              trisSaved += Math.max(0, (chunk.origGeo.index.count - mesh.geometry.index.count) / 3);
            }
          }
        }
      }
    } else {
      for (let i = 0; i < chunks.length; i++) {
        const chunk = chunks[i];
        if (!chunk || !chunk.mesh) continue;
        if (_isChunkCulled(chunk)) {
          chunk.mesh.visible = false;
          continue;
        }
        _restoreLodChunk(chunk, showOutlines);
        if (chunk.tier === 'outline' && !chunk.mesh.visible) outlineHidden++;
      }
    }
  }
  _hkPerf.lodDetailHidden = detailHidden;
  _hkPerf.lodOutlineHidden = outlineHidden;
  _hkPerf.lodFiligreeMeshes = filigreeMeshes;
  _hkPerf.lodTrisSaved = Math.round(trisSaved);
}

// ---- Adaptive resolution (P60/P80 frame-time pressure, only under pressure) ----
function _applyDynPixelRatio() {
  try {
    if (typeof renderer !== 'undefined' && renderer && typeof renderer.setPixelRatio === 'function') {
      renderer.setPixelRatio(pixelRatio * _dynResScale);
      _hkPerf.pixelRatio = +(pixelRatio * _dynResScale).toFixed(2);
    }
  } catch (err) { console.warn('[HKRenderLoop] adaptive pixel ratio warning:', err); }
}

function _updateDynResolution(now, moved, frameSampleMs) {
  // [Crisp Native Resolution Fix] Never crush DPR below native 1:1 under CPU draw-call load:
  // sub-native scaling (0.75-0.82x) creates heavy staircase jaggies & drag-resize stutters
  // while saving <2ms on integrated GPUs. Always keep _dynResScale at 1.0.
  if (_dynResScale !== 1 || _dynStillScale !== 1) {
    _dynResScale = 1;
    _dynStillScale = 1;
    _applyDynPixelRatio();
    dirty = true;
  }
  if (_dynResSamples.length) _dynResSamples.length = 0;
  _dynResFrameCounter = 0;
  _dynResP60 = 0;
  _dynResP80 = 0;
}

// ---- WebGL2 fenceSync GPU in-flight frame limiter (queue <= 2) ----
function _getLoopGL() {
  try {
    if (typeof renderer !== 'undefined' && renderer && typeof renderer.getContext === 'function') return renderer.getContext();
  } catch (err) { console.warn('[HKRenderLoop] getContext warning:', err); }
  return null;
}

function _isGpuFenceEligible(gl) {
  // Disabled: Chromium's out-of-process WebGL2 command buffer returns TIMEOUT_EXPIRED for
  // 100-300ms on ANGLE D3D11 clientWaitSync(sync, 0, 0), throttling 24 FPS scenes down to 3 FPS.
  // Chromium's compositor rAF swap-chain already enforces backpressure natively.
  return false;
}

function _clearGpuSyncQueue() {
  if (!_gpuSyncQueue.length) { _gpuGl = null; return; }
  const gl = _gpuGl || _getLoopGL();
  for (let i = 0; i < _gpuSyncQueue.length; i++) {
    const sync = _gpuSyncQueue[i];
    if (sync && gl && typeof gl.deleteSync === 'function') {
      try { gl.deleteSync(sync); } catch (err) { console.warn('[HKRenderLoop] deleteSync warning:', err); }
    }
  }
  _gpuSyncQueue.length = 0;
  _gpuGl = null;
}

function _pollGpuSyncQueue(gl) {
  if (!gl || !_gpuSyncQueue.length) return;
  const timeoutExpired = Number.isFinite(gl.TIMEOUT_EXPIRED) ? gl.TIMEOUT_EXPIRED : 0x911B;
  while (_gpuSyncQueue.length) {
    const sync = _gpuSyncQueue[0];
    let status = 0;
    try { status = gl.clientWaitSync(sync, 0, 0); }
    catch (err) { console.warn('[HKRenderLoop] clientWaitSync warning:', err); status = 0; }
    if (status === timeoutExpired) break;
    if (typeof gl.deleteSync === 'function') {
      try { gl.deleteSync(sync); } catch (err) { console.warn('[HKRenderLoop] deleteSync warning:', err); }
    }
    _gpuSyncQueue.shift();
  }
}

function _pushGpuSyncFence(gl) {
  if (!gl || !_isGpuFenceEligible(gl)) return;
  let sync = null;
  try {
    sync = gl.fenceSync(Number.isFinite(gl.SYNC_GPU_COMMANDS_COMPLETE) ? gl.SYNC_GPU_COMMANDS_COMPLETE : 0x9117, 0);
    if (sync && typeof gl.flush === 'function') gl.flush();
  } catch (err) { console.warn('[HKRenderLoop] fenceSync warning:', err); return; }
  if (!sync) return;
  _gpuSyncQueue.push(sync);
  while (_gpuSyncQueue.length > 2) {
    const old = _gpuSyncQueue.shift();
    if (old && typeof gl.deleteSync === 'function') {
      try { gl.deleteSync(old); } catch (err) { console.warn('[HKRenderLoop] deleteSync warning:', err); }
    }
  }
  _gpuGl = gl;
}

function _scheduleFrame() {
  if (_tabHidden) return false;
  if (_rafScheduled) return false;
  _rafScheduled = true;
  _rafId = requestAnimationFrame(frame);
  return true;
}

// P0-2: Pause rendering/audio while the tab is backgrounded and reset timing
// accumulators on return so the first resumed frame never sees a huge dt.
function _handleVisibilityChange() {
  if (typeof document === 'undefined') return;
  const hidden = document.visibilityState === 'hidden';
  const ae = window.AudioEngine || (typeof AudioEngine !== 'undefined' ? AudioEngine : null);
  if (hidden) {
    _tabHidden = true;
    _clearGpuSyncQueue();
    if (_rafScheduled && _rafId) {
      try { cancelAnimationFrame(_rafId); } catch (err) { console.warn('[HKRenderLoop] cancelAnimationFrame warning:', err); }
      _rafScheduled = false;
      _rafId = 0;
    } else if (_rafScheduled) {
      // Some test harnesses stub requestAnimationFrame with id 0; still release the slot.
      _rafScheduled = false;
      _rafId = 0;
    }
    if (ae && typeof ae.suspendForBackground === 'function') {
      try { ae.suspendForBackground(); } catch (err) { console.warn('[HKRenderLoop] audio background suspend warning:', err); }
    }
    return;
  }
  _tabHidden = false;
  const now = performance.now();
  lastRender = now;
  _fpsWindowStart = now;
  _fpsRenderedFrames = 0;
  _fpsSkippedInWindow = 0;
  _fpsShadowUpdates = 0;
  _fpsShadowSkipped = 0;
  _lastShadowWeatherSig = '';
  _perfEnvSum = 0; _perfLifeSum = 0; _perfAnimSum = 0; _perfFxSum = 0; _perfGovSum = 0; _perfRenderSum = 0; _perfFrameSum = 0;
  if (ae && typeof ae.resumeFromBackground === 'function') {
    try { ae.resumeFromBackground(); } catch (err) { console.warn('[HKRenderLoop] audio background resume warning:', err); }
  }
  if (!_isStudioLoop && !window.__HK_MODULAR_EDIT_PAUSED) {
    const ts = (typeof TimeSystem !== 'undefined' && TimeSystem) || window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
    if (ts && typeof ts.applyContinuousLighting === 'function' && typeof ts.getHour === 'function') {
      try { ts.applyContinuousLighting(ts.getHour()); } catch (err) { console.warn('[HKRenderLoop] resume lighting warning:', err); }
    }
  }
  dirty = true;
  if (_rafStarted) _scheduleFrame();
}
if (typeof document !== 'undefined' && typeof document.addEventListener === 'function') {
  document.addEventListener('visibilitychange', _handleVisibilityChange);
}
window.HKRenderLoop = {
  start() {
    if (_rafStarted || _rafScheduled) return false;
    _rafStarted = true;
    return _scheduleFrame();
  },
  isRunning() { return _rafStarted; },
  getFrameCount() { return window.__HIKARI_FRAME_ID || 0; },
  getPerf() { return Object.assign({}, _hkPerf); },
  requestRender() { dirty = true; },
  resize() { resize(); },
};

// Reused per-frame environment snapshot (zero per-frame object allocations).
const _envSnap = {
  time: 0,
  windStrength: 0.15,
  windDir: { x: 0.92, y: 0.39 },
  rainLevel: 0,
  stormIntensity: 0,
  wetness: 0,
  snowCover: 0,
  nightK: 0,
  sunsetK: 0,
  season: 'summer',
  waterLevel: 0.24,
  sunDir: { x: 0.55, y: 0.72, z: 0.42 },
  sunCol: 0xffe8b6,
  skyRefl: 0xcde2ec,
  playerPos: { x: 0, y: 0, z: 0 },
  playerVel: { x: 0, y: 0, z: 0 },
  brushDrop: { x: 0, y: 0, z: 0, w: 0 },
};

function _publishEnvironmentSnapshot(elapsed) {
  const RT = window.HKRuntime;
  if (!RT) return;
  const ws = (typeof WorldState !== 'undefined' && WorldState) ? WorldState : null;
  const wu = (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms) ? globalWeatherUniforms : null;
  const sunObj = (typeof sun !== 'undefined' && sun) ? sun : null;
  let sdx = 0.55, sdy = 0.72, sdz = 0.42;
  if (typeof globalSunDir !== 'undefined' && globalSunDir && globalSunDir.value) {
    sdx = Number(globalSunDir.value.x) || 0; sdy = Number(globalSunDir.value.y) || 0; sdz = Number(globalSunDir.value.z) || 0;
  } else if (sunObj && sunObj.position) {
    sdx = sunObj.position.x - (controls && controls.target ? controls.target.x : 0);
    sdy = sunObj.position.y; sdz = sunObj.position.z - (controls && controls.target ? controls.target.z : 0);
  }
  const sl = Math.hypot(sdx, sdy, sdz) || 1;
  const waterLvl = (ws && typeof ws.waterLevel === 'number')
    ? ws.waterLevel
    : ((window.HKProps && window.HKProps.Water && typeof window.HKProps.Water.getWaterLevel === 'function') ? window.HKProps.Water.getWaterLevel() : 0.24);
  const sunCol = (sunObj && sunObj.color && typeof sunObj.color.getHex === 'function')
    ? sunObj.color.getHex()
    : ((typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value && typeof globalSunCol.value.getHex === 'function') ? globalSunCol.value.getHex() : 0xffe8b6);
  const skyRefl = (typeof scene !== 'undefined' && scene && scene.fog && scene.fog.color && typeof scene.fog.color.getHex === 'function')
    ? scene.fog.color.getHex()
    : ((typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value && typeof globalSkyRefl.value.getHex === 'function') ? globalSkyRefl.value.getHex() : 0xcde2ec);
  const target = (typeof controls !== 'undefined' && controls && controls.target) ? controls.target : { x: 0, y: 0, z: 0 };
  const snap = _envSnap;
  snap.time = elapsed;
  snap.windStrength = (ws && ws.windStrength != null) ? ws.windStrength : 0.15;
  if (ws && ws.windDir) { snap.windDir.x = ws.windDir.x; snap.windDir.y = ws.windDir.y; }
  else if (wu && wu.uWindDir && wu.uWindDir.value) { snap.windDir.x = wu.uWindDir.value.x; snap.windDir.y = wu.uWindDir.value.y; }
  else { snap.windDir.x = 0.92; snap.windDir.y = 0.39; }
  snap.rainLevel = (ws && ws.rainLevel != null) ? ws.rainLevel : 0.0;
  snap.stormIntensity = (ws && ws.stormIntensity != null) ? ws.stormIntensity : 0.0;
  snap.wetness = (ws && ws.wetness != null) ? ws.wetness : (typeof wetnessUniform !== 'undefined' && wetnessUniform ? wetnessUniform.value : 0.0);
  snap.snowCover = (ws && ws.snowDepth != null) ? ws.snowDepth : (typeof snowCoverUniform !== 'undefined' && snowCoverUniform ? snowCoverUniform.value : 0.0);
  snap.nightK = (typeof globalNightK !== 'undefined' && globalNightK) ? globalNightK.value : 0.0;
  snap.sunsetK = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? globalSunsetK.value : 0.0;
  snap.season = (ws && ws.season) ? ws.season : 'summer';
  snap.waterLevel = waterLvl;
  snap.sunDir.x = sdx / sl; snap.sunDir.y = sdy / sl; snap.sunDir.z = sdz / sl;
  snap.sunCol = sunCol;
  snap.skyRefl = skyRefl;
  snap.playerPos.x = target.x; snap.playerPos.y = target.y; snap.playerPos.z = target.z;
  snap.playerVel.x = 0; snap.playerVel.y = 0; snap.playerVel.z = 0;
  snap.brushDrop.x = 0; snap.brushDrop.y = 0; snap.brushDrop.z = 0; snap.brushDrop.w = 0;
  if (RT.envDirector && typeof RT.envDirector.publishFrame === 'function') RT.envDirector.publishFrame(snap);
  else if (RT.uniformBus && typeof RT.uniformBus.publish === 'function') RT.uniformBus.publish(snap);
}

function frame(now) {
  if (Number.isFinite(now) && now === _rafLastNow) return;
  _rafLastNow = now;
  _rafScheduled = false;
  _rafStarted = true;
  if (!Number.isFinite(now)) now = performance.now();

  // ---- WebGL2 GPU fence limiter: skip only GPU submission while 2 prior submits are in flight ----
  // Never return before controls/time/lifecycle/animators so simulation & clocks stay unified at 60fps (Rule 101).
  let _gpuGlThisFrame = null;
  let _skipRenderForFence = false;
  try {
    const _glNow = _getLoopGL();
    if (_isGpuFenceEligible(_glNow)) {
      _gpuGlThisFrame = _glNow;
      _gpuGl = _glNow;
      _pollGpuSyncQueue(_glNow);
      if (_gpuSyncQueue.length >= 2 && !dirty) {
        _gpuSkippedFrames++;
        _fpsSkippedInWindow++;
        _skipRenderForFence = true;
      }
    } else if (_gpuSyncQueue.length) {
      _clearGpuSyncQueue();
    }
  } catch (err) {
    _recordLoopError('GpuFenceLimiter', err);
  }

  const RT = window.HKRuntime || null;
  const still = (typeof reducedMotion !== 'undefined' && reducedMotion && reducedMotion.matches) ? true : false;

  // ---- camera (OrbitControls damping / preset tween; paused while binocular view is active) ----
  const _binoActive = !!(window.__hkBinocularActive && window.__hkBinoCamera);
  let moved = false;
  if (!_binoActive) {
    if (RT && RT.overviewCamera && typeof RT.overviewCamera.tick === 'function') {
      moved = !!RT.overviewCamera.tick(0.016);
    } else if (typeof controls !== 'undefined' && controls) {
      moved = !!controls.update();
    }
  }

  // ---- studio hook (stage weather FX / platter spin) ----
  let studioNeedsRender = false;
  if (typeof window.__hkStudioTick === 'function') {
    try { studioNeedsRender = !!window.__hkStudioTick(now); } catch (err) { console.warn('[HKRenderLoop] studio tick error:', err); }
  }

  const _tsLoop = (typeof TimeSystem !== 'undefined' && TimeSystem) || window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
  const _timeFastFwd = !!(_tsLoop && _tsLoop.isFastForwarding);
  // Under prefers-reduced-motion (still=true), keep ticking until camera settle completes
  // (>180ms after last motion) so depthRT and shadow frustum always get their crisp settle frame.
  const _needsSettleFrame = !!(still && window.__hkCameraMoving === true);
  const shouldRender = _isStudioLoop ? true : (dirty || moved || _timeFastFwd || _needsSettleFrame || !still);
  let _frameSampleMs = 0;
  // Rule 101: Studio 与主场景统一 60fps vsync 帧步进（严禁对主场景做静默 30fps 节流导致 dt 分叉）
  if (shouldRender) {
    if (typeof renderer !== 'undefined' && renderer && renderer.info && typeof renderer.info.reset === 'function') {
      renderer.info.reset();
    }
    window.__HIKARI_FRAME_ID = (window.__HIKARI_FRAME_ID || 0) + 1;
    const _rawFrameDt = lastRender > 0 ? Math.max(0.001, (now - lastRender) * 0.001) : 0.016;
    const _interactDt = Math.min(0.35, _rawFrameDt);
    const frameDt = Math.min(0.05, _rawFrameDt);
    const _paused = !!window.__HK_MODULAR_EDIT_PAUSED;
    const elapsed = (still || _paused) ? (_lastElapsed || 3.85) : (now - started) / 1000;
    _lastElapsed = elapsed;
    if (typeof clockUniform !== 'undefined' && clockUniform) clockUniform.value = elapsed;

    const _tFrame0 = performance.now();
    // ---- world environment (time -> lighting, weather -> state targets) ----
    if (!_isStudioLoop && !_paused) {
      const _TS = (typeof TimeSystem !== 'undefined' && TimeSystem) || window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
      const _WS = (typeof WeatherSystem !== 'undefined' && WeatherSystem) || window.WeatherSystem || (window.Hikarizaka && window.Hikarizaka.WeatherSystem);
      // Weather first, then Time -> lighting is evaluated exactly once per frame.
      if (_WS && typeof _WS.tick === 'function') {
        try { _WS.tick(frameDt, elapsed); } catch (err) { _recordLoopError('WeatherSystem', err); }
      }
      if (_TS && typeof _TS.tick === 'function') {
        try { _TS.tick(frameDt); } catch (err) { _recordLoopError('TimeSystem', err); }
      }
    }
    _publishEnvironmentSnapshot(elapsed);
    const _tEnv1 = performance.now();

    // ---- prop lifecycle / interactions / colliders / animators ----
    if (!_paused) {
      if (RT && RT.lifecycle && typeof RT.lifecycle.tickUpdaters === 'function') {
        const playerPos = (typeof controls !== 'undefined' && controls && controls.target)
          ? { x: controls.target.x, y: controls.target.y, z: controls.target.z }
          : null;
        try { RT.lifecycle.tickUpdaters(frameDt, { elapsed, still: false, playerPos }); } catch (err) { _recordLoopError('lifecycle', err); }
      }
      if (RT && RT.overviewInteract && typeof RT.overviewInteract.tick === 'function') {
        try { RT.overviewInteract.tick(_interactDt); } catch (err) { _recordLoopError('overviewInteract', err); }
      }
    }
    const _tLife1 = performance.now();
    if (!_paused) {
      if (typeof animators !== 'undefined' && Array.isArray(animators)) {
        for (let ai = 0; ai < animators.length; ai++) {
          try { animators[ai](elapsed); } catch (err) { _recordLoopError(`animator[${ai}]`, err); }
        }
      }
      if (RT && RT.buoyancy && typeof RT.buoyancy.tick === 'function') {
        try { RT.buoyancy.tick(elapsed); } catch (err) { _recordLoopError('buoyancy', err); }
      }
    }
    const _tAnim1 = performance.now();
    if (!_paused) {
      if (window.HKLightingFX && typeof window.HKLightingFX.tick === 'function') {
        try { window.HKLightingFX.tick(frameDt, elapsed); } catch (err) { _recordLoopError('HKLightingFX', err); }
      }
    }
    // [Worker 3 / AO] Optional contact shadows: build once, then tick every rendered frame.
    _tryBuildHKContactShadows();
    if (window.HKContactShadows && typeof window.HKContactShadows.tick === 'function') {
      try { window.HKContactShadows.tick(frameDt, _envSnap); } catch (err) { _recordLoopError('HKContactShadows', err); }
    }
    const _tFx1 = performance.now();
    if (RT && RT.colliderRegistry && typeof RT.colliderRegistry.tick === 'function') {
      try { RT.colliderRegistry.tick(frameDt); } catch (err) { _recordLoopError('colliderRegistry', err); }
    }
    if (window.HKModularEdit && typeof window.HKModularEdit.tick === 'function') {
      try { window.HKModularEdit.tick(now * 0.001); } catch (err) { _recordLoopError('HKModularEdit', err); }
    }
    if (typeof viewScale !== 'undefined' && viewScale && viewScale.value != null) {
      const vh = (typeof viewport !== 'undefined' && viewport) ? viewport.clientHeight : 400;
      viewScale.value = clamp(vh / 230, 1.9, 6.4) * pixelRatio * Math.sqrt(camera.zoom || 1);
    }
    const _activeRenderCam = _binoActive ? window.__hkBinoCamera : camera;
    const _curZoomNow = Number(_activeRenderCam && _activeRenderCam.zoom) || 1;
    const _hasPrevZoom = Number.isFinite(window.__hkLastZoom);
    if (moved || (_hasPrevZoom && Math.abs(_curZoomNow - window.__hkLastZoom) > 1e-4)) {
      _lastCameraMoveAt = now;
    }
    window.__hkLastZoom = _curZoomNow;
    window.__hkCameraMoving = !!(moved || (now - _lastCameraMoveAt < 180));
    let _shadowSyncedThisFrame = false;
    // A2/A3 runtime tree LOD (spatial chunks + detail hide + filigree simplification + tilt focus).
    try { _updateSmartLod(_activeRenderCam, moved); } catch (err) { _recordLoopError('SmartLOD', err); }
    // Camera-fitted shadow frustum: compute the live visible radius every frame and
    // refit once the orbit/FP camera settles after a zoom or pan beyond threshold.
    // High tier (shadowInterval=1) then keeps the 4096 map seamlessly camera-locked.
    if (!_isStudioLoop && !(renderer && renderer.shadowMap && renderer.shadowMap.enabled === false)
        && RT && RT.envDirector && typeof RT.envDirector.syncShadowToCamera === 'function') {
      const curZ = Number(_activeRenderCam && _activeRenderCam.zoom) || 1;
      const focus = (typeof RT.envDirector.resolveViewFocus === 'function')
        ? RT.envDirector.resolveViewFocus(_activeRenderCam, (typeof controls !== 'undefined') ? controls : null)
        : null;
      const fx = focus && focus.target ? Number(focus.target.x) : NaN;
      const fy = focus && focus.target ? Number(focus.target.y) : NaN;
      const fz = focus && focus.target ? Number(focus.target.z) : NaN;
      const fr = focus ? Number(focus.viewRadius) : NaN;
      const zoomChanged = !Number.isFinite(_shadowFittedZoom) || Math.abs(curZ - _shadowFittedZoom) > 0.06;
      const targetMoved = !Number.isFinite(_shadowFittedTargetX) ||
        Math.hypot(fx - _shadowFittedTargetX, fy - _shadowFittedTargetY, fz - _shadowFittedTargetZ) > 0.35;
      const radiusChanged = !Number.isFinite(_shadowFittedViewR) || Math.abs(fr - _shadowFittedViewR) > 0.5;
      const focusChanged = zoomChanged || targetMoved || radiusChanged;
      if (!moved && !window.__hkCameraMoving && (!_shadowFrustumFitted || focusChanged)) {
        try {
          if (RT.envDirector.syncShadowToCamera({ sun, world, camera: _activeRenderCam, controls, renderer })) {
            _shadowFrustumFitted = true;
            _shadowFittedZoom = curZ;
            _shadowFittedTargetX = fx;
            _shadowFittedTargetY = fy;
            _shadowFittedTargetZ = fz;
            _shadowFittedViewR = fr;
            _shadowSyncedThisFrame = true;
          }
        } catch (err) { _recordLoopError('syncShadowToCamera', err); }
      }
    }
    // A4 shadow policy: separate Sun shadow updates from pooled SpotLight shadow updates
    // via per-light shadow.autoUpdate = false. Normal 1x time drift is tracked directly by
    // _sunMovedNow (>0.12m) rather than forcing 60Hz 4096x4096 shadow redraws on every frame,
    // and camera orbit alone never re-renders the sun shadow until the frustum refits.
    if (renderer && renderer.shadowMap) {
      if (renderer.shadowMap.enabled === false) {
        _lastShadowSunX = _lastShadowSunY = _lastShadowSunZ = NaN;
        _shadowFrustumFitted = false;
      } else {
        _shadowFrameCounter++;
        const _extShadowReq = renderer.shadowMap.needsUpdate === true;
        let sunShadowDirty = _extShadowReq;
        let _sunMovedNow = false;
        const _sunObj = (typeof sun !== 'undefined' && sun) ? sun : null;
        if (_sunObj && _sunObj.shadow && _sunObj.shadow.autoUpdate !== false) {
          _sunObj.shadow.autoUpdate = false;
          sunShadowDirty = true;
        }
        if (_sunObj && _sunObj.position) {
          const sx = _sunObj.position.x, sy = _sunObj.position.y, sz = _sunObj.position.z;
          if (!Number.isFinite(_lastShadowSunX) ||
              Math.hypot(sx - _lastShadowSunX, sy - _lastShadowSunY, sz - _lastShadowSunZ) > 0.12) {
            _lastShadowSunX = sx; _lastShadowSunY = sy; _lastShadowSunZ = sz;
            sunShadowDirty = true;
            _sunMovedNow = true;
          }
        }
        const _rawShadowInterval = Math.max(1, Number(_getQualityCfg().shadowInterval) || 6);
        const _isWideWorld = !window.__HIKARI_SPLIT_TARGET_ZONE;
        const _shadowInterval = _isWideWorld ? Math.max(_rawShadowInterval, 3) : _rawShadowInterval;
        const _smartOn = _smartLodEnabledFlag();
        const _wsAct = (typeof WorldState !== 'undefined' && WorldState) || window.WorldState || null;
        const _flashNow = !!(
          (typeof WorldState !== 'undefined' && WorldState && WorldState.stormFlash > 0.005) ||
          (window.WorldState && window.WorldState.stormFlash > 0.005)
        );
        const _wSig = _wsAct ? [
          Math.round((Number(_wsAct.rainLevel) || 0) * 1000),
          Math.round((Number(_wsAct.stormIntensity) || 0) * 1000),
          Math.round((Number(_wsAct.wetness) || 0) * 1000),
          Math.round((Number(_wsAct.snowDepth) || 0) * 1000),
          _wsAct._weatherMode || '',
        ].join('|') : '';
        const _weatherMoving = _wSig !== _lastShadowWeatherSig;
        _lastShadowWeatherSig = _wSig;
        let _dynMotion = false;
        if (window.__hkActiveMotion === true || window.__hkDynamicActive === true) _dynMotion = true;
        const _wr = window.__hkWorldRuntime;
        if (!_dynMotion && _wr && typeof _wr.hasActiveMotion === 'function') {
          try { _dynMotion = !!_wr.hasActiveMotion(); } catch (err) { console.warn('[HKRenderLoop] active motion probe warning:', err); }
        }
        // NOTE: Do NOT include `dirty` (triggered on every OrbitControls camera pan/orbit)
        // in shadow refresh — moving the camera does not move the sun! Otherwise every single
        // drag frame re-renders the entire 2048px sun shadow map (+950 DC / +1.4M tris).
        const _urgentShadowMotion = !!(
          _shadowSyncedThisFrame || _timeFastFwd || _flashNow || _weatherMoving
        );
        const _curShadowTier = (_getQualityCfg && _getQualityCfg().id) || 'medium';
        const _isMedWideSmart = !!(_smartOn && _isWideWorld && _curShadowTier !== 'high');
        if (_sunMovedNow || _shadowSyncedThisFrame) {
          sunShadowDirty = true;
        } else if (!_smartOn || _urgentShadowMotion) {
          if (_shadowFrameCounter % _shadowInterval === 0) sunShadowDirty = true;
        } else if (_dynMotion) {
          // On full-city medium + SmartLOD, ambient wildlife/tram motion must NOT force
          // 5.5Hz 2048px full-city shadow redraws during camera panning (saves ~1.44M tris / ~25ms).
          // Refresh lazily while stationary; sun/time/weather/frustum-refit changes still update immediately.
          if (_isMedWideSmart) {
            if (!moved && !window.__hkCameraMoving && (_shadowFrameCounter % 24 === 0)) sunShadowDirty = true;
            else if (_shadowFrameCounter % _shadowInterval === 0) {
              _fpsShadowSkipped++;
              _hkPerf.shadowSkipped = _fpsShadowSkipped;
            }
          } else if (_shadowFrameCounter % _shadowInterval === 0) {
            sunShadowDirty = true;
          }
        } else {
          if (!moved && !window.__hkCameraMoving && _shadowFrameCounter % 45 === 0) sunShadowDirty = true;
          else if (_shadowFrameCounter % _shadowInterval === 0) {
            _fpsShadowSkipped++;
            _hkPerf.shadowSkipped = _fpsShadowSkipped;
          }
        }
        if (sunShadowDirty && _sunObj && _sunObj.shadow) {
          _sunObj.shadow.needsUpdate = true;
        }
        if (sunShadowDirty) renderer.shadowMap.needsUpdate = true;
      }
    }
    if (window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.tick === 'function') {
      try { window.HKLightBudgetGovernor.tick(frameDt, _activeRenderCam); } catch (err) { _recordLoopError('HKLightBudgetGovernor', err); }
      if (renderer && renderer.shadowMap && renderer.shadowMap.enabled !== false &&
          typeof window.HKLightBudgetGovernor.hasDirtySpotShadow === 'function' &&
          window.HKLightBudgetGovernor.hasDirtySpotShadow(scene)) {
        renderer.shadowMap.needsUpdate = true;
      }
    }
    if (window.HKSkyDome && typeof window.HKSkyDome.tick === 'function') {
      try { window.HKSkyDome.tick(frameDt, _activeRenderCam); } catch (err) { _recordLoopError('HKSkyDome', err); }
    }
    // World-space bio / underwater 3D lights: sync anchors + intensities into the
    // shared uBio3DPos/uBio3DCol/uBio3DCount uniforms every frame (max 16 lights).
    if (window.HKBio3DLights && typeof window.HKBio3DLights.tick === 'function') {
      try { window.HKBio3DLights.tick(elapsed); } catch (err) { _recordLoopError('HKBio3DLights', err); }
    }
    const _edSky = (window.HKRuntime && window.HKRuntime.envDirector) || window.EnvDirector;
    if (_edSky && typeof _edSky.tickNightSky === 'function') {
      try { _edSky.tickNightSky(elapsed); } catch (err) { console.warn('[HKRenderLoop] tickNightSky warning:', err); }
    }
    const _tGov1 = performance.now();
    if (!_skipRenderForFence) {
      const _willShadow = !!(renderer && renderer.shadowMap && (renderer.shadowMap.autoUpdate || renderer.shadowMap.needsUpdate));
      if (_willShadow) _fpsShadowUpdates++;
      const _renderSceneMain = () => {
        if (window.HKLightingFX && typeof window.HKLightingFX.renderWithDepthTruncation === 'function') {
          window.HKLightingFX.renderWithDepthTruncation(renderer, scene, _activeRenderCam);
        } else {
          renderer.render(scene, _activeRenderCam);
        }
      };
      // [0-Lag Fix] Render wet-road planar reflection BEFORE the main frame so uStreetReflMap & uStreetReflMatrix
      // match the current camera pixel-for-pixel on every frame (ZERO 1-frame orbit/pan ghosting!).
      if (!_isStudioLoop && window.HKPlanarReflector && typeof window.HKPlanarReflector.renderScheduled === 'function') {
        try { window.HKPlanarReflector.renderScheduled(renderer, scene, _activeRenderCam, controls); }
        catch (err) { _recordLoopError('HKPlanarReflector', err); }
      }
      // [Worker 3 / AO] Unified post path whenever Bloom, GTAO, Tilt-Shift, or iGPU Fast-FXAA is active.
      const _postBloom = window.HKPostBloom;
      const _tiltActive = !!(!_isStudioLoop && !_binoActive && _postBloom && typeof _postBloom.isTiltEnabled === 'function' && _postBloom.isTiltEnabled());
      const _curTierPost = (_getQualityCfg && _getQualityCfg().id) || 'medium';
      // On integrated GPUs (Intel UHD/Iris), hardware 4x MSAA on the default 1280x800 backbuffer
      // costs ~12-15ms/frame; routing low/medium through samples:0 HDR + FXAA 3.11 stays crisp and much faster.
      const _iGpuFastFxaa = !!(!_isStudioLoop && _isIntegratedGPU && (_curTierPost === 'medium' || _curTierPost === 'low'));
      const _postBloomOn = !!(_postBloom && typeof _postBloom.render === 'function' && (
        (typeof _postBloom.isEnabled === 'function' && _postBloom.isEnabled()) ||
        (typeof _postBloom.isAOEnabled === 'function' && _postBloom.isAOEnabled()) ||
        _tiltActive ||
        _iGpuFastFxaa
      ));
      if (_postBloomOn) {
        try {
          _postBloom.render(renderer, scene, _activeRenderCam, _renderSceneMain, {
            moving: moved,
            focusTarget: (typeof controls !== 'undefined' && controls && controls.target) ? controls.target : null,
            suppressTilt: _isStudioLoop || _binoActive,
            forceFxaa: _iGpuFastFxaa,
          });
        } catch (err) {
          _recordLoopError('HKPostBloom', err);
          try { if (renderer && typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(null); } catch (rtErr) { console.warn('[HKRenderLoop] render target reset warning:', rtErr); }
          _renderSceneMain();
        }
      } else {
        _renderSceneMain();
      }
      // A4 GPU in-flight frame limiter: after rendering (and any post pass), enqueue a new fence.
      if (_gpuGlThisFrame) _pushGpuSyncFence(_gpuGlThisFrame);
    }
    _frameSampleMs = _rawFrameDt * 1000;
    const _tRen1 = performance.now();
    // Fence-skipped frames submit NOTHING to the GPU: they must never inflate FPS,
    // frameMs or renderMs. Only real rendered frames enter the perf window below.
    if (!_skipRenderForFence) {
      _perfEnvSum += (_tEnv1 - _tFrame0);
      _perfLifeSum += (_tLife1 - _tEnv1);
      _perfAnimSum += (_tAnim1 - _tLife1);
      _perfFxSum += (_tFx1 - _tAnim1);
      _perfGovSum += (_tGov1 - _tFx1);
      _perfRenderSum += (_tRen1 - _tGov1);
      _perfFrameSum += (_tRen1 - _tFrame0);
      _fpsRenderedFrames++;
    }
    const _fpsSpan = now - _fpsWindowStart;
    if (_fpsSpan >= 1000 || (_fpsSpan >= 350 && _fpsRenderedFrames > 0)) {
      const n = Math.max(1, _fpsRenderedFrames);
      const fps = Math.round((_fpsRenderedFrames * 1000) / _fpsSpan);
      const frameMs = _fpsSpan / n;
      _hkPerf.fps = fps;
      _hkPerf.frameMs = +frameMs.toFixed(1);
      _hkPerf.cpuMs = +(_perfFrameSum / n).toFixed(2);
      _hkPerf.envMs = +(_perfEnvSum / n).toFixed(2);
      _hkPerf.lifecycleMs = +(_perfLifeSum / n).toFixed(2);
      _hkPerf.animatorsMs = +(_perfAnimSum / n).toFixed(2);
      _hkPerf.lightingFxMs = +(_perfFxSum / n).toFixed(2);
      _hkPerf.governorMs = +(_perfGovSum / n).toFixed(2);
      _hkPerf.renderMs = +(_perfRenderSum / n).toFixed(2);
      _hkPerf.gpuSkippedFrames = _gpuSkippedFrames;
      _hkPerf.fpsSkippedInWindow = _fpsSkippedInWindow;
      _hkPerf.shadowUpdatesPerSec = +((_fpsShadowUpdates * 1000) / _fpsSpan).toFixed(1);
      _hkPerf.shadowSkipped = _fpsShadowSkipped;
      _hkPerf.pixelRatio = +(pixelRatio * _dynResScale).toFixed(2);
      if (renderer && renderer.info && renderer.info.render) {
        const _rCalls = renderer.info.render.calls || 0;
        if (_rCalls > 0) {
          _hkPerf.drawCalls = _rCalls;
          _hkPerf.triangles = renderer.info.render.triangles || 0;
        }
        _hkPerf.programs = Array.isArray(renderer.info.programs) ? renderer.info.programs.length : 0;
      }
      if (renderer && renderer.domElement) {
        _hkPerf.canvasW = renderer.domElement.width || 0;
        _hkPerf.canvasH = renderer.domElement.height || 0;
      }
      const qTier = (window.HKQuality && typeof window.HKQuality.getTier === 'function') ? window.HKQuality.getTier() : 'medium';
      const qLbl = qTier === 'low' ? '低' : (qTier === 'high' ? '高' : '中');
      _hkPerf.tier = qTier;
      const pbPerf = window.HKPostBloom;
      _hkPerf.tiltMode = (pbPerf && typeof pbPerf.getTiltMode === 'function') ? (pbPerf.getTiltMode() || 'off') : 'off';
      if (!_fpsMeterEl && typeof document !== 'undefined') _fpsMeterEl = document.getElementById('fpsMeterPill');
      if (_fpsMeterEl) {
        const triK = _hkPerf.triangles >= 1000 ? `${Math.round(_hkPerf.triangles / 1000)}k` : `${_hkPerf.triangles}`;
        _fpsMeterEl.textContent = `${fps} FPS · ${_hkPerf.frameMs}ms · DC ${_hkPerf.drawCalls} · ${triK}△ · ${qLbl}`;
        _fpsMeterEl.style.color = fps >= 48 ? '#157347' : (fps >= 24 ? '#b45309' : '#c92a2a');
      }
      _fpsRenderedFrames = 0;
      _fpsSkippedInWindow = 0;
      _fpsShadowUpdates = 0;
      _fpsShadowSkipped = 0;
      _fpsWindowStart = now;
      _perfEnvSum = _perfLifeSum = _perfAnimSum = _perfFxSum = _perfGovSum = _perfRenderSum = _perfFrameSum = 0;
    }
    lastRender = now;
    dirty = false;
  }
  // A4 adaptive resolution (P60/P80): only intervenes under sustained pressure; resets
  // to 1.0x immediately when Smart LOD is disabled (also runs on non-render frames).
  try { _updateDynResolution(now, moved, _frameSampleMs); } catch (err) { _recordLoopError('DynResolution', err); }
  _scheduleFrame();
}

// Auto-start (all bundles: studio / world / split / sandbox). HKRenderLoop.start() remains idempotent.
window.HKRenderLoop.start();
