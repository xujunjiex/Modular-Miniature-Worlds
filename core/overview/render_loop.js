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
      if (_rMode === 'water' || _rMode === 'only') {
        const _splitZoneId = window.__HIKARI_SPLIT_TARGET_ZONE || '';
        const _waterY = _splitZoneId === '06_north_river_east_wetland' ? -2.15 : -0.106;
        window.HKPlanarReflector.registerPlane('water', { y: _waterY, role: 'water' });
      }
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
  renderer.setPixelRatio(pixelRatio);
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
let _fpsFrames = 0;
let _fpsWindowStart = started;
let _fpsShadowUpdates = 0;
let _perfEnvSum = 0, _perfLifeSum = 0, _perfAnimSum = 0, _perfFxSum = 0, _perfGovSum = 0, _perfRenderSum = 0, _perfFrameSum = 0;
const _hkPerf = {
  fps: 0, frameMs: 0, cpuMs: 0,
  envMs: 0, lifecycleMs: 0, animatorsMs: 0, lightingFxMs: 0, governorMs: 0, renderMs: 0,
  drawCalls: 0, triangles: 0, programs: 0, shadowUpdatesPerSec: 0,
  pixelRatio: 1, canvasW: 0, canvasH: 0, tier: 'medium', tiltMode: 'off',
};
window.__HK_PERF = _hkPerf;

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
  _fpsFrames = 0;
  _fpsShadowUpdates = 0;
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
  const shouldRender = _isStudioLoop ? true : (dirty || moved || _timeFastFwd || !still);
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

    const _recordLoopError = (tag, err) => {
      console.error(`[HKRenderLoop] ${tag} error:`, err);
      if (!Array.isArray(window.__HK_LOOP_ERRORS)) window.__HK_LOOP_ERRORS = [];
      if (window.__HK_LOOP_ERRORS.length < 50) {
        window.__HK_LOOP_ERRORS.push(`${tag}: ${err && err.message ? err.message : String(err)}`);
      }
    };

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
      if (!moved && (!_shadowFrustumFitted || focusChanged)) {
        try {
          if (RT.envDirector.syncShadowToCamera({ sun, world, camera: _activeRenderCam, controls, renderer })) {
            _shadowFrustumFitted = true;
            _shadowFittedZoom = curZ;
            _shadowFittedTargetX = fx;
            _shadowFittedTargetY = fy;
            _shadowFittedTargetZ = fz;
            _shadowFittedViewR = fr;
          }
        } catch (err) { _recordLoopError('syncShadowToCamera', err); }
      }
    }
    // Decoupled shadow-map throttling (glass-town benchmark: sun change + 10-15Hz creature cadence, ZERO camera-move trigger!)
    if (renderer && renderer.shadowMap) {
      if (renderer.shadowMap.enabled === false) {
        _lastShadowSunX = _lastShadowSunY = _lastShadowSunZ = NaN;
        _shadowFrustumFitted = false;
      } else {
        _shadowFrameCounter++;
        let shadowDirty = false;
        const _sunObj = (typeof sun !== 'undefined' && sun) ? sun : null;
        if (_sunObj && _sunObj.position) {
          const sx = _sunObj.position.x, sy = _sunObj.position.y, sz = _sunObj.position.z;
          if (!Number.isFinite(_lastShadowSunX) ||
              Math.hypot(sx - _lastShadowSunX, sy - _lastShadowSunY, sz - _lastShadowSunZ) > 0.12) {
            _lastShadowSunX = sx; _lastShadowSunY = sy; _lastShadowSunZ = sz;
            shadowDirty = true;
          }
        }
        const _shadowInterval = Math.max(1, Number(_getQualityCfg().shadowInterval) || 6);
        if (_shadowFrameCounter % _shadowInterval === 0) shadowDirty = true;
        if (shadowDirty) renderer.shadowMap.needsUpdate = true;
      }
    }
    if (window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.tick === 'function') {
      try { window.HKLightBudgetGovernor.tick(frameDt, _activeRenderCam); } catch (err) { _recordLoopError('HKLightBudgetGovernor', err); }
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
    // [Worker 3 / AO] Unified post path whenever Bloom OR GTAO is active; otherwise zero-overhead direct render.
    const _postBloom = window.HKPostBloom;
    const _tiltActive = !!(!_isStudioLoop && !_binoActive && _postBloom && typeof _postBloom.isTiltEnabled === 'function' && _postBloom.isTiltEnabled());
    const _postBloomOn = !!(_postBloom && typeof _postBloom.render === 'function' && (
      (typeof _postBloom.isEnabled === 'function' && _postBloom.isEnabled()) ||
      (typeof _postBloom.isAOEnabled === 'function' && _postBloom.isAOEnabled()) ||
      _tiltActive
    ));
    if (_postBloomOn) {
      try {
        _postBloom.render(renderer, scene, _activeRenderCam, _renderSceneMain, {
          moving: moved,
          focusTarget: (typeof controls !== 'undefined' && controls && controls.target) ? controls.target : null,
          suppressTilt: _isStudioLoop || _binoActive,
        });
      } catch (err) {
        _recordLoopError('HKPostBloom', err);
        try { if (renderer && typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(null); } catch (rtErr) { console.warn('[HKRenderLoop] render target reset warning:', rtErr); }
        _renderSceneMain();
      }
    } else {
      _renderSceneMain();
    }
    const _tRen1 = performance.now();
    _perfEnvSum += (_tEnv1 - _tFrame0);
    _perfLifeSum += (_tLife1 - _tEnv1);
    _perfAnimSum += (_tAnim1 - _tLife1);
    _perfFxSum += (_tFx1 - _tAnim1);
    _perfGovSum += (_tGov1 - _tFx1);
    _perfRenderSum += (_tRen1 - _tGov1);
    _perfFrameSum += (_tRen1 - _tFrame0);
    _fpsFrames++;
    const _fpsSpan = now - _fpsWindowStart;
    if (_fpsSpan >= 350) {
      const n = Math.max(1, _fpsFrames);
      const fps = Math.round((_fpsFrames * 1000) / _fpsSpan);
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
      _hkPerf.shadowUpdatesPerSec = +((_fpsShadowUpdates * 1000) / _fpsSpan).toFixed(1);
      _hkPerf.pixelRatio = +pixelRatio.toFixed(2);
      if (renderer && renderer.info && renderer.info.render) {
        _hkPerf.drawCalls = renderer.info.render.calls || 0;
        _hkPerf.triangles = renderer.info.render.triangles || 0;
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
      _fpsFrames = 0;
      _fpsShadowUpdates = 0;
      _fpsWindowStart = now;
      _perfEnvSum = _perfLifeSum = _perfAnimSum = _perfFxSum = _perfGovSum = _perfRenderSum = _perfFrameSum = 0;
    }
    lastRender = now;
    dirty = false;
  }
  _scheduleFrame();
}

// Auto-start (all bundles: studio / world / split / sandbox). HKRenderLoop.start() remains idempotent.
window.HKRenderLoop.start();
