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
  try { window.HKColliderRegistry.syncScene((typeof scene !== 'undefined') ? scene : null); } catch (err) { console.error('[HKRenderLoop] collider sync error:', err); }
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
  try { window.HKLightBudgetGovernor.collectLocalLights(scene); } catch (_e) {}
}

let dirty = true;
let pixelRatio = 1;
const _isStudioLoop = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');
const _isIntegratedGPU = (() => {
  try {
    const gl = renderer && typeof renderer.getContext === 'function' ? renderer.getContext() : null;
    if (!gl) return false;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const ren = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : String(gl.getParameter(gl.RENDERER) || '');
    return /Intel|UHD|Iris|HD Graphics|SwiftShader|llvmpipe|Software/i.test(ren);
  } catch (_e) { return false; }
})();

function _getQualityCfg() {
  try {
    if (window.HKQuality && typeof window.HKQuality.getConfig === 'function') {
      const cfg = window.HKQuality.getConfig();
      if (cfg) return cfg;
    }
  } catch (_e) {}
  return { maxDpr: 1.5, maxDprIntegrated: 1.35, pxBudget: 2200000, shadowInterval: 3 };
}

function resize() {
  if (_isStudioLoop && typeof window.__hkStudioResize === 'function') {
    try { window.__hkStudioResize(); } catch (_e) {}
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
  pixelRatio = Math.min(window.devicePixelRatio || 1, maxDpr, Math.sqrt(pxBudget / (width * height)));
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(width, height, false);
  dirty = true;
}
if (typeof ResizeObserver !== 'undefined' && typeof viewport !== 'undefined') {
  try { new ResizeObserver(resize).observe(viewport); } catch (_e) {}
}
if (_isStudioLoop) {
  // Studio UI owns its ortho framing / resize; call its hook when available.
  if (typeof window.__hkStudioResize === 'function') {
    try { window.__hkStudioResize(); } catch (_e) {}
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
let _rafLastNow = -1;
let _lastElapsed = 0;
let _shadowFrameCounter = 0;
let _lastShadowSunX = NaN, _lastShadowSunY = NaN, _lastShadowSunZ = NaN;
let _lastShadowCamX = NaN, _lastShadowCamY = NaN, _lastShadowCamZ = NaN;
let _lastShadowTargetX = NaN, _lastShadowTargetY = NaN, _lastShadowTargetZ = NaN;
let _lastShadowZoom = NaN;

function _scheduleFrame() {
  if (_rafScheduled) return false;
  _rafScheduled = true;
  requestAnimationFrame(frame);
  return true;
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
  const snap = {
    time: elapsed,
    windStrength: (ws && ws.windStrength != null) ? ws.windStrength : 0.15,
    windDir: (ws && ws.windDir) ? { x: ws.windDir.x, y: ws.windDir.y } : ((wu && wu.uWindDir && wu.uWindDir.value) ? { x: wu.uWindDir.value.x, y: wu.uWindDir.value.y } : { x: 0.92, y: 0.39 }),
    rainLevel: (ws && ws.rainLevel != null) ? ws.rainLevel : 0.0,
    wetness: (ws && ws.wetness != null) ? ws.wetness : (typeof wetnessUniform !== 'undefined' && wetnessUniform ? wetnessUniform.value : 0.0),
    snowCover: (ws && ws.snowDepth != null) ? ws.snowDepth : (typeof snowCoverUniform !== 'undefined' && snowCoverUniform ? snowCoverUniform.value : 0.0),
    nightK: (typeof globalNightK !== 'undefined' && globalNightK) ? globalNightK.value : 0.0,
    sunsetK: (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? globalSunsetK.value : 0.0,
    season: (ws && ws.season) ? ws.season : 'summer',
    waterLevel: waterLvl,
    sunDir: { x: sdx / sl, y: sdy / sl, z: sdz / sl },
    sunCol,
    skyRefl,
    playerPos: { x: target.x, y: target.y, z: target.z },
    playerVel: { x: 0, y: 0, z: 0 },
    brushDrop: { x: 0, y: 0, z: 0, w: 0 },
  };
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
    try { studioNeedsRender = !!window.__hkStudioTick(now); } catch (err) { console.error('[HKRenderLoop] studio tick error:', err); }
  }

  const _tsLoop = (typeof TimeSystem !== 'undefined' && TimeSystem) || window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
  const _timeFastFwd = !!(_tsLoop && _tsLoop.isFastForwarding);
  const shouldRender = _isStudioLoop ? true : (dirty || moved || _timeFastFwd || !still);
  // Rule 101: Studio 与主场景统一 60fps vsync 帧步进（严禁对主场景做静默 30fps 节流导致 dt 分叉）
  if (shouldRender) {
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
      if (typeof animators !== 'undefined' && Array.isArray(animators)) {
        for (let ai = 0; ai < animators.length; ai++) {
          try { animators[ai](elapsed); } catch (err) { _recordLoopError(`animator[${ai}]`, err); }
        }
      }
      if (RT && RT.buoyancy && typeof RT.buoyancy.tick === 'function') {
        try { RT.buoyancy.tick(elapsed); } catch (err) { _recordLoopError('buoyancy', err); }
      }
      if (window.HKLightingFX && typeof window.HKLightingFX.tick === 'function') {
        try { window.HKLightingFX.tick(frameDt, elapsed); } catch (err) { _recordLoopError('HKLightingFX', err); }
      }
    }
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
    if (!_isStudioLoop && (moved || dirty) && RT && RT.envDirector && typeof RT.envDirector.syncShadowToCamera === 'function') {
      try { RT.envDirector.syncShadowToCamera({ sun, world, camera: _activeRenderCam, controls, renderer }); } catch (err) { _recordLoopError('syncShadowToCamera', err); }
    }
    // Dirty-driven shadow-map throttling: sun angle / camera pan-zoom / dynamic creatures.
    if (renderer && renderer.shadowMap) {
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
      const _cam = _activeRenderCam || (typeof camera !== 'undefined' ? camera : null);
      if (_cam && _cam.position) {
        const cx = _cam.position.x, cy = _cam.position.y, cz = _cam.position.z;
        const zoom = Number.isFinite(Number(_cam.zoom)) ? Number(_cam.zoom) : 1;
        let camMoved = !Number.isFinite(_lastShadowCamX) ||
          Math.hypot(cx - _lastShadowCamX, cy - _lastShadowCamY, cz - _lastShadowCamZ) > 0.05 ||
          Math.abs(zoom - _lastShadowZoom) > 0.01;
        if (typeof controls !== 'undefined' && controls && controls.target) {
          const tx = controls.target.x, ty = controls.target.y, tz = controls.target.z;
          if (!Number.isFinite(_lastShadowTargetX) ||
              Math.hypot(tx - _lastShadowTargetX, ty - _lastShadowTargetY, tz - _lastShadowTargetZ) > 0.05) {
            camMoved = true;
          }
          _lastShadowTargetX = tx; _lastShadowTargetY = ty; _lastShadowTargetZ = tz;
        }
        if (camMoved) {
          _lastShadowCamX = cx; _lastShadowCamY = cy; _lastShadowCamZ = cz; _lastShadowZoom = zoom;
          shadowDirty = true;
        }
      }
      const _shadowInterval = Math.max(1, Number(_getQualityCfg().shadowInterval) || 3);
      if (_shadowFrameCounter % _shadowInterval === 0) shadowDirty = true;
      if (shadowDirty) renderer.shadowMap.needsUpdate = true;
    }
    if (window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.tick === 'function') {
      try { window.HKLightBudgetGovernor.tick(frameDt, _activeRenderCam); } catch (err) { _recordLoopError('HKLightBudgetGovernor', err); }
    }
    if (window.HKLightingFX && typeof window.HKLightingFX.renderWithDepthTruncation === 'function') {
      window.HKLightingFX.renderWithDepthTruncation(renderer, scene, _activeRenderCam);
    } else {
      renderer.render(scene, _activeRenderCam);
    }
    lastRender = now;
    dirty = false;
  }
  _scheduleFrame();
}

// Auto-start (all bundles: studio / world / split / sandbox). HKRenderLoop.start() remains idempotent.
window.HKRenderLoop.start();
