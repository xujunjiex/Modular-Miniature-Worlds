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
if (typeof batchStatic === 'function') {
  if (!_isStudioBoot && typeof world !== 'undefined' && world && world.children && world.children.length > 0) {
    batchStatic([world]);
  } else if (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots) && staticRoots.length > 0) {
    batchStatic(staticRoots);
  }
}

let dirty = true;
let pixelRatio = 1;
const _isStudioLoop = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');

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
  pixelRatio = Math.min(window.devicePixelRatio || 1, _isStudioLoop ? 1.75 : 1.25, Math.sqrt((_isStudioLoop ? 3100000 : 1850000) / (width * height)));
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
    windDir: (wu && wu.uWindDir && wu.uWindDir.value) ? { x: wu.uWindDir.value.x, y: wu.uWindDir.value.y } : { x: 0.92, y: 0.39 },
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

function _stepWestAnim(elapsed) {
  const wa = window.__westAnim;
  if (!wa) return;
  wa.pinwheelBoost = Math.max(0, wa.pinwheelBoost - 0.04);
  if (wa.pinwheel) wa.pinwheel.rotation.z -= (0.025 + wa.pinwheelBoost * 0.015);
  for (const sp of wa.swayProps) {
    if (!sp || !sp.obj || !sp.obj.rotation) continue;
    const axis = sp.axis || 'z';
    const base = Number.isFinite(sp.base) ? sp.base : (Number.isFinite(sp.baseZ) ? sp.baseZ : 0);
    const amp = Number.isFinite(sp.amp) ? sp.amp : 0.08;
    const spd = Number.isFinite(sp.spd) ? sp.spd : 2.2;
    const phase = Number.isFinite(sp.phase) ? sp.phase : 0;
    sp.obj.rotation[axis] = base + Math.sin(elapsed * spd + phase) * amp;
  }
  if (wa.bellGroup) { wa.bellSwing = Math.max(0, wa.bellSwing - 0.012); wa.bellGroup.rotation.x = Math.sin(elapsed * 16) * 0.35 * wa.bellSwing; }
  const isNight = (typeof TimeSystem !== 'undefined') && (TimeSystem.hour >= 18.5 || TimeSystem.hour <= 5.5);
  const isSnow = (typeof WeatherSystem !== 'undefined') && (WeatherSystem.current === 'snow' || WeatherSystem.current === 'snowAfter');
  for (const gl of wa.ginkgoLeaves) {
    gl.m.visible = !isSnow;
    if (!isSnow) {
      gl.m.position.y -= 0.012 * gl.spd;
      gl.m.position.x = gl.bx + Math.sin(elapsed * 1.4 + gl.phase) * 0.55;
      gl.m.rotation.set(elapsed * gl.spd, elapsed * 0.8 + gl.phase, Math.sin(elapsed + gl.phase));
      if (gl.m.position.y < (window.__westTerrainY ? window.__westTerrainY(gl.m.position.x, gl.m.position.z) : 3.8)) gl.m.position.y = 8.4 + (gl.phase % 1.4);
    }
  }
  for (const ff of wa.fireflies) {
    ff.m.visible = isNight && !isSnow;
    if (ff.m.visible) ff.m.position.set(ff.bx + Math.sin(elapsed * 0.9 + ff.phase) * 0.55, ff.by + Math.sin(elapsed * 1.6 + ff.phase * 1.3) * 0.28, ff.bz + Math.cos(elapsed * 0.8 + ff.phase) * 0.55);
  }
  for (const sf of wa.subFish) {
    sf.g.position.x = sf.bx + Math.sin(elapsed * 0.65 + sf.phase) * 1.4;
    sf.g.position.z = sf.bz + Math.cos(elapsed * 0.45 + sf.phase) * 0.35;
    sf.g.rotation.y = Math.cos(elapsed * 0.65 + sf.phase) >= 0 ? 0 : Math.PI;
  }
  if (typeof salamander !== 'undefined' && salamander && salamander.userData && salamander.userData.baseY !== undefined) {
    if (salamander.userData.diveT > 0) {
      salamander.userData.diveT = Math.max(0, salamander.userData.diveT - 0.016);
      const dip = Math.sin(clamp(salamander.userData.diveT / 2.4, 0, 1) * Math.PI);
      salamander.position.y = salamander.userData.baseY - dip * 0.26;
    } else {
      salamander.position.y = salamander.userData.baseY;
    }
    if (typeof salaTail !== 'undefined' && salaTail) salaTail.rotation.y = Math.sin(elapsed * 3.8) * 0.28;
  }
  if (typeof egretNeck !== 'undefined' && typeof egretAI !== 'undefined' && egretAI && egretAI.state === 'idle') {
    const peck = Math.max(0, Math.sin(elapsed * 1.1) - 0.82) * 4.5;
    egretNeck.rotation.z = -peck * 0.65;
  }
  if (wa.fox) {
    const fx = wa.fox, shelter = isNight || isSnow, tgt = shelter ? [-14.6, -3.0] : fx.waypoints[fx.wpIdx];
    const dx = tgt[0] - fx.x, dz = tgt[1] - fx.z, dist = Math.hypot(dx, dz);
    let tDrop = 0, tHeadZ = 0, tHeadY = Math.sin(elapsed * 1.2) * 0.22, tTailY = Math.sin(elapsed * 2.4) * 0.22, pounceY = 0;
    if (fx.petTimer > 0) {
      fx.petTimer = Math.max(0, fx.petTimer - 0.016);
      tTailY = Math.sin(elapsed * 14) * 0.58;
      tHeadZ = Math.sin(elapsed * 6) * 0.24;
      for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0, 0.2);
    } else if (dist > 0.14) {
      const spd = shelter ? 0.045 : 0.022;
      fx.x += (dx / dist) * spd; fx.z += (dz / dist) * spd; fx.g.rotation.y = Math.atan2(dx, dz);
      for (let li = 0; li < fx.legs.length; li++) fx.legs[li].rotation.x = Math.sin(elapsed * 8.5 + li * Math.PI * 0.5) * 0.42;
      tTailY = Math.sin(elapsed * 3.4) * 0.28;
    } else if (!shelter) {
      fx.timer += 0.016;
      if (fx.wpIdx === 1 && fx.timer < 5.0) {
        tDrop = 0.11; tTailY = 0.85; tHeadY = 0.45;
        for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0.95, 0.14);
      } else if (fx.wpIdx === 2 && fx.timer < 2.2) {
        if (fx.timer < 0.8) { tDrop = 0.06; tTailY = Math.sin(elapsed * 11) * 0.32; tHeadZ = 0.08; }
        else if (fx.timer < 1.5) {
          const u = (fx.timer - 0.8) / 0.7;
          pounceY = Math.sin(u * Math.PI) * 0.18;
          for (const lg of fx.legs) lg.rotation.x = -0.55 * Math.sin(u * Math.PI);
        }
      } else {
        tHeadZ = Math.sin(elapsed * 1.8) > 0.3 ? 0.28 : -0.18;
        for (const lg of fx.legs) lg.rotation.x = mix(lg.rotation.x, 0, 0.16);
      }
      if (fx.timer > (fx.wpIdx === 1 ? 5.5 : 3.2)) { fx.timer = 0; fx.wpIdx = (fx.wpIdx + 1) % fx.waypoints.length; }
    }
    const gy = window.__westTerrainY ? window.__westTerrainY(fx.x, fx.z) : 3.85;
    fx.g.position.set(fx.x, gy - tDrop + pounceY, fx.z);
    fx.head.rotation.z = mix(fx.head.rotation.z, tHeadZ, 0.15);
    fx.head.rotation.y = mix(fx.head.rotation.y, tHeadY, 0.15);
    fx.tail.rotation.y = mix(fx.tail.rotation.y, tTailY, 0.18);
  }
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

  const shouldRender = _isStudioLoop ? true : (dirty || moved || !still);
  if (shouldRender && (now - lastRender > (_isStudioLoop ? 0 : (moved ? 11 : 25)))) {
    window.__HIKARI_FRAME_ID = (window.__HIKARI_FRAME_ID || 0) + 1;
    const frameDt = lastRender > 0 ? Math.min(0.05, Math.max(0.001, (now - lastRender) * 0.001)) : 0.016;
    const elapsed = still ? 3.85 : (now - started) / 1000;
    _lastElapsed = elapsed;
    if (typeof clockUniform !== 'undefined' && clockUniform) clockUniform.value = elapsed;

    // ---- world environment (time -> lighting, weather -> state targets) ----
    if (!_isStudioLoop) {
      if (typeof TimeSystem !== 'undefined' && TimeSystem && typeof TimeSystem.tick === 'function') {
        try { TimeSystem.tick(frameDt); } catch (err) { console.error('[HKRenderLoop] TimeSystem error:', err); }
      }
      if (typeof WeatherSystem !== 'undefined' && WeatherSystem && typeof WeatherSystem.tick === 'function') {
        try { WeatherSystem.tick(frameDt, elapsed); } catch (err) { console.error('[HKRenderLoop] WeatherSystem error:', err); }
      }
    }
    _publishEnvironmentSnapshot(elapsed);

    // ---- prop lifecycle / interactions / colliders / animators ----
    if (RT && RT.lifecycle && typeof RT.lifecycle.tickUpdaters === 'function') {
      const playerPos = (typeof controls !== 'undefined' && controls && controls.target)
        ? { x: controls.target.x, y: controls.target.y, z: controls.target.z }
        : null;
      try { RT.lifecycle.tickUpdaters(frameDt, { elapsed, still: false, playerPos }); } catch (err) { console.error('[HKRenderLoop] lifecycle tick error:', err); }
    }
    if (RT && RT.overviewInteract && typeof RT.overviewInteract.tick === 'function') {
      try { RT.overviewInteract.tick(frameDt); } catch (err) { console.error('[HKRenderLoop] overviewInteract tick error:', err); }
    }
    if (RT && RT.colliderRegistry && typeof RT.colliderRegistry.tick === 'function') {
      try { RT.colliderRegistry.tick(frameDt); } catch (err) { console.error('[HKRenderLoop] colliderRegistry tick error:', err); }
    }
    if (typeof window.__westAnim !== 'undefined') _stepWestAnim(elapsed);
    if (typeof animators !== 'undefined' && Array.isArray(animators)) {
      for (let ai = 0; ai < animators.length; ai++) {
        try { animators[ai](elapsed); } catch (_e) {}
      }
    }
    if (typeof viewScale !== 'undefined' && viewScale && viewScale.value != null) {
      const vh = (typeof viewport !== 'undefined' && viewport) ? viewport.clientHeight : 400;
      viewScale.value = clamp(vh / 230, 1.9, 6.4) * pixelRatio * Math.sqrt(camera.zoom || 1);
    }
    const _activeRenderCam = _binoActive ? window.__hkBinoCamera : camera;
    if (window.HKLightBudgetGovernor && typeof window.HKLightBudgetGovernor.tick === 'function') {
      try { window.HKLightBudgetGovernor.tick(frameDt, _activeRenderCam); } catch (_e) {}
    }
    renderer.render(scene, _activeRenderCam);
    lastRender = now;
    dirty = false;
  }
  _scheduleFrame();
}

// Auto-start (all bundles: studio / world / split / sandbox). HKRenderLoop.start() remains idempotent.
window.HKRenderLoop.start();
