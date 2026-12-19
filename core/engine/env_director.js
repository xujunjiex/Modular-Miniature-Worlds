/**
 * core/runtime/env_director.js — Stage 1: Unified Environment / Time / Weather / Lighting Director
 * =============================================================================
 * Single source of truth for Spec 05 lighting anchors, canonical weather targets,
 * moonlight shadow/intensity clamping, Studio preset application and full-frame
 * environment publishing to HKRuntime.uniformBus (shared by Prop Studio & Main World).
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  // Spec 05 canonical lighting anchors (shared by Prop Studio & Main World).
  const PRESETS = {
    day: {
      nightK: 0.0,
      sunsetK: 0.0,
      sunIntensity: 2.30,
      sunColor: 0xffe8b6,
      sunShadowRadius: 2,
      skyIntensity: 1.55,
      exposure: 1.04,
      fogColor: 0xcde2ec,
      fogDensity: 0.0045,
    },
    dusk: {
      nightK: 0.45,
      sunsetK: 1.0,
      sunIntensity: 1.55,
      sunColor: 0xffa86a,
      sunShadowRadius: 3.5,
      skyIntensity: 1.05,
      exposure: 1.00,
      fogColor: 0xe6a882,
      fogDensity: 0.0068,
    },
    night: {
      nightK: 1.0,
      sunsetK: 0.0,
      sunIntensity: 0.36,
      sunColor: 0x8fb5e8,
      sunShadowRadius: 4,
      skyIntensity: 0.58,
      exposure: 0.96,
      fogColor: 0x162235,
      fogDensity: 0.0095,
    },
  };

  // Canonical weather targets: Studio & Main World read these exact values.
  const WEATHER_TARGETS = {
    clear:     { rain: 0.00, wind: 0.15, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xffffff, sunMul: 1.00 },
    rain:      { rain: 1.00, wind: 0.35, snow: 0.00, snowGround: 0.00, wet: 0.85, bgTint: 0xdbe3e6, sunMul: 0.72 },
    storm:     { rain: 1.50, wind: 0.78, snow: 0.00, snowGround: 0.00, wet: 1.00, bgTint: 0xbac5ce, sunMul: 0.56 },
    snow:      { rain: 0.00, wind: 0.22, snow: 1.00, snowGround: 0.82, wet: 0.15, bgTint: 0xe6eff5, sunMul: 0.86 },
    sunshower: { rain: 0.48, wind: 0.26, snow: 0.00, snowGround: 0.00, wet: 0.45, bgTint: 0xf7f2e4, sunMul: 0.94 },
    windy:     { rain: 0.00, wind: 1.00, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xf2eee4, sunMul: 0.95 },
    snowAfter: { rain: 0.00, wind: 0.14, snow: 0.00, snowGround: 1.00, wet: 0.20, bgTint: 0xf2f7fc, sunMul: 1.08 },
  };

  // Non-Spec-05 atmosphere companions for Studio presets (kept internal so PRESETS stays canonical).
  const STAGE_ATMOS = {
    day:   { skyColor: 0xeffdff, skyGroundColor: 0x89aba3, bounceColor: 0xbceaf4, bounceIntensity: 0.55, sunPos: [-4, 18, 14] },
    dusk:  { skyColor: 0xffcfa6, skyGroundColor: 0x6e5f7c, bounceColor: 0x9a89b8, bounceIntensity: 0.60, sunPos: [-16, 7, 10] },
    night: { skyColor: 0x224058, skyGroundColor: 0x112029, bounceColor: 0x32586e, bounceIntensity: 0.42, sunPos: [10, 14, -10] },
  };

  const _state = {
    time: 0,
    windStrength: 0.15,
    windDir: { x: 0.92, y: 0.39 },
    rainLevel: 0,
    wetness: 0,
    snowCover: 0,
    nightK: 0,
    sunsetK: 0,
    season: 'summer',
    waterLevel: 0.24,
    sunDir: { x: 0.55, y: 0.72, z: 0.42 },
    sunCol: 0xffe8b6,
    skyRefl: 0xcde2ec,
    playerPos: { x: 0, y: -999, z: 0 },
    playerVel: { x: 0, y: 0, z: 0 },
    brushDrop: { x: 0, y: 0, z: 0, w: 0 },
  };

  function _getTHREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  function _colorRGB(input) {
    if (input == null) return null;
    if (typeof input === 'number' && Number.isFinite(input)) {
      return { r: ((input >> 16) & 255) / 255, g: ((input >> 8) & 255) / 255, b: (input & 255) / 255 };
    }
    if (typeof input === 'object') {
      if (typeof input.getHex === 'function') return _colorRGB(input.getHex());
      if (typeof input.r === 'number' && typeof input.g === 'number' && typeof input.b === 'number') {
        const scale = (input.r > 1 || input.g > 1 || input.b > 1) ? (1 / 255) : 1;
        return { r: input.r * scale, g: input.g * scale, b: input.b * scale };
      }
      if (typeof input.hex === 'number') return _colorRGB(input.hex);
    }
    return null;
  }

  function _setColor(target, input) {
    if (!target || input == null) return;
    const rgb = _colorRGB(input);
    if (!rgb) return;
    if (typeof target.setRGB === 'function') target.setRGB(rgb.r, rgb.g, rgb.b);
    else if (typeof target.setHex === 'function' && typeof input === 'number') target.setHex(input);
    else if (typeof target.copy === 'function' && input && typeof input === 'object' && typeof input.r === 'number') target.copy(input);
    else if (typeof target.set === 'function' && typeof input === 'number') target.set(input);
  }

  /**
   * Spec 05 §3.2: never toggle sun.castShadow; coordinate moon direction-light shadow
   * softness & clamp nocturnal intensity (<= 0.36) via nightK only.
   */
  function applyMoonlightClamp(sunLight, nightK) {
    if (!sunLight) return sunLight;
    const k = Number.isFinite(Number(nightK)) ? Number(nightK) : 0;
    if (sunLight.shadow) {
      if (k >= 0.70) sunLight.shadow.radius = 4;
      else if (k > 0.20) sunLight.shadow.radius = 3.5;
      else sunLight.shadow.radius = 2;
    }
    if (k >= 0.70) {
      sunLight.intensity = Math.min(Number(sunLight.intensity) || 0, 0.36);
    }
    return sunLight;
  }

  /**
   * Apply a canonical Spec 05 day/dusk/night preset to Studio (or any refs bundle).
   * refs = { sun, sky, bounce, renderer, scene, weather, flashBoost } (globals used as fallback).
   */
  function applyStudioPreset(mode, refs) {
    const r = refs || {};
    const key = PRESETS[mode] ? mode : 'day';
    const p = PRESETS[key];
    const atm = STAGE_ATMOS[key] || STAGE_ATMOS.day;
    const T = r.THREE || _getTHREE();
    const _sun = r.sun !== undefined ? r.sun : (typeof sun !== 'undefined' ? sun : null);
    const _sky = r.sky !== undefined ? r.sky : (typeof sky !== 'undefined' ? sky : null);
    const _bounce = r.bounce !== undefined ? r.bounce : (typeof bounce !== 'undefined' ? bounce : null);
    const _renderer = r.renderer !== undefined ? r.renderer : (typeof renderer !== 'undefined' ? renderer : null);
    const _scene = r.scene !== undefined ? r.scene : (typeof scene !== 'undefined' ? scene : null);
    const wt = r.weather || null;
    const flash = Math.max(0, Number(r.flashBoost) || 0);
    const sunMul = (wt && typeof wt.sunMul === 'number') ? wt.sunMul : 1.0;

    if (_sun) {
      _setColor(_sun.color, p.sunColor);
      _sun.intensity = p.sunIntensity * sunMul + flash * 1.4;
      if (_sun.position && typeof _sun.position.set === 'function' && !r.sunPos) {
        _sun.position.set(atm.sunPos[0], atm.sunPos[1], atm.sunPos[2]);
      }
      applyMoonlightClamp(_sun, p.nightK);
    }
    if (_sky) {
      _setColor(_sky.color, atm.skyColor);
      _setColor(_sky.groundColor, atm.skyGroundColor);
      _sky.intensity = p.skyIntensity * (0.85 + sunMul * 0.15) + flash * 0.6;
    }
    if (_bounce) {
      _setColor(_bounce.color, atm.bounceColor);
      _bounce.intensity = atm.bounceIntensity;
    }
    if (_renderer) _renderer.toneMappingExposure = p.exposure;

    let bgHex = p.fogColor;
    if (wt && typeof wt.bgTint === 'number' && T && T.Color) {
      bgHex = new T.Color(p.fogColor).multiply(new T.Color(wt.bgTint)).getHex();
    }
    if (flash > 0.01 && T && T.Color) {
      bgHex = new T.Color(bgHex).lerp(new T.Color(0xdcebf7), Math.min(1, flash * 0.55)).getHex();
    }
    if (_scene) {
      if (_scene.background && typeof _scene.background.setHex === 'function') {
        _scene.background.setHex(bgHex);
      } else if (T && T.Color) {
        _scene.background = new T.Color(bgHex);
      }
      if (_scene.fog) {
        if (_scene.fog.color) _setColor(_scene.fog.color, bgHex);
        if ('density' in _scene.fog) _scene.fog.density = p.fogDensity;
      } else if (T && typeof T.FogExp2 === 'function') {
        _scene.fog = new T.FogExp2(bgHex, p.fogDensity);
      }
    }

    // Keep canonical globals immediately coherent even outside the frame publish path.
    if (typeof globalNightK !== 'undefined' && globalNightK && typeof globalNightK === 'object') globalNightK.value = p.nightK;
    if (typeof globalSunsetK !== 'undefined' && globalSunsetK && typeof globalSunsetK === 'object') globalSunsetK.value = p.sunsetK;
    if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uNightMix) {
      globalWeatherUniforms.uNightMix.value = p.nightK;
    }
    if (typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value) _setColor(globalSunCol.value, p.sunColor);
    if (typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value) _setColor(globalSkyRefl.value, p.fogColor);

    _state.nightK = p.nightK;
    _state.sunsetK = p.sunsetK;
    _state.sunCol = p.sunColor;
    _state.skyRefl = p.fogColor;
    if (_sun && _sun.position && typeof _sun.position.x === 'number') {
      const _sx = Number(_sun.position.x) || 0, _sy = Number(_sun.position.y) || 0, _sz = Number(_sun.position.z) || 0;
      const _sl = Math.hypot(_sx, _sy, _sz) || 1;
      _state.sunDir = { x: _sx / _sl, y: _sy / _sl, z: _sz / _sl };
    }

    if (HKRuntime.uniformBus && typeof HKRuntime.uniformBus.publish === 'function') {
      HKRuntime.uniformBus.publish({
        nightK: p.nightK,
        sunsetK: p.sunsetK,
        sunDir: _state.sunDir,
        sunCol: p.sunColor,
        skyRefl: p.fogColor,
      });
    }
    return p;
  }

  /**
   * Publish a full canonical environment snapshot into the single uniform bus.
   * Missing fields fall back to the last known state so partial snapshots never clobber values.
   */
  function publishFrame(snapshot) {
    const snap = snapshot && typeof snapshot === 'object' ? snapshot : {};
    const bus = HKRuntime.uniformBus;
    const base = (bus && typeof bus.getState === 'function') ? bus.getState() : _state;
    const fields = [
      'time', 'windStrength', 'windDir', 'rainLevel', 'wetness', 'snowCover',
      'nightK', 'sunsetK', 'season', 'waterLevel', 'sunDir', 'sunCol', 'skyRefl',
      'playerPos', 'playerVel', 'brushDrop',
    ];
    const patch = {};
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      if (snap[f] !== undefined) patch[f] = snap[f];
      else if (base && base[f] !== undefined) patch[f] = base[f];
      else if (_state[f] !== undefined) patch[f] = _state[f];
    }
    for (let i = 0; i < fields.length; i++) {
      const f = fields[i];
      const v = patch[f];
      if (v && typeof v === 'object') {
        if (Array.isArray(patch[f]) || v.isVector2 || v.isVector3 || v.isVector4 || v.isColor) {
          _state[f] = v;
        } else {
          const dst = _state[f] && typeof _state[f] === 'object' ? _state[f] : (_state[f] = {});
          for (const k in v) {
            if (Object.prototype.hasOwnProperty.call(v, k)) dst[k] = v[k];
          }
        }
      } else if (v !== undefined) {
        _state[f] = v;
      }
    }
    if (bus && typeof bus.publish === 'function') return bus.publish(patch);
    return patch;
  }

  function getState() {
    return _state;
  }

  function getPreset(mode) {
    return PRESETS[mode] || PRESETS.day;
  }

  function getWeatherTarget(mode) {
    return WEATHER_TARGETS[mode] || WEATHER_TARGETS.clear;
  }

  HKRuntime.envDirector = {
    PRESETS,
    WEATHER_TARGETS,
    applyMoonlightClamp,
    applyStudioPreset,
    publishFrame,
    getState,
    getPreset,
    getWeatherTarget,
  };
})(typeof window !== 'undefined' ? window : globalThis);

/**
 * Spec 05 controlled local light budget governor shared by Prop Studio, Main World,
 * split previews and the world host sandbox:
 *   - Hysteresis band (18m enter / 22m exit) around the orbit focus (controls.target)
 *     so studio showcase lights are never culled by a distant orbit camera.
 *   - Hard budget of at most 6 active local PointLight/SpotLight (plus pinned flashlight).
 *   - Smooth proportional fade-in / fade-out in overview/world mode (no boundary pops).
 *   - Tracks RectAreaLight / decay < 1.5 violations for strict parity gates.
 * Exposes window.HKLightBudgetGovernor + HKRuntime.lightGovernor.
 */
(function installHKLightBudgetGovernor(global) {
  'use strict';

  const TT = (typeof T !== 'undefined')
    ? T
    : (global.THREE || (global.DioramaThree && global.DioramaThree.THREE));
  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  const isStudio = !!(global.HIKARI_STAGE_CONFIG && global.HIKARI_STAGE_CONFIG.kind === 'studio');
  const MAX_ACTIVE = 6;
  const ENTER_DIST_SQ = 18.0 * 18.0;
  const EXIT_DIST_SQ = 22.0 * 22.0;
  const TAU_SEC = 0.25;

  const stats = {
    mode: isStudio ? 'studio' : 'world',
    initialized: false,
    maxActive: MAX_ACTIVE,
    maxActiveBudget: MAX_ACTIVE,
    activeCount: 0,
    activeLocalLights: 0,
    totalLocalLights: 0,
    rectAreaLights: 0,
    lowDecayLights: 0,
    flashlightPinned: false,
    maxLightDelta: 0,
    registeredLights: 0,
  };

  const _registered = new Set();
  const _recByLight = new WeakMap();
  let _records = [];
  let _activeScene = null;
  let _lastCollectAt = -Infinity;
  const _focus = TT ? new TT.Vector3() : { x: 0, y: 0, z: 0 };

  function _resolveScene(target) {
    if (target && typeof target.traverse === 'function') return target;
    if (global.scene && typeof global.scene.traverse === 'function') return global.scene;
    try {
      if (typeof scene !== 'undefined' && scene && typeof scene.traverse === 'function') return scene;
    } catch (_e) {}
    if (global.__hkStudio && global.__hkStudio.scene && typeof global.__hkStudio.scene.traverse === 'function') {
      return global.__hkStudio.scene;
    }
    return null;
  }

  function registerLight(light, cfg) {
    if (!light) return light;
    _registered.add(light);
    stats.registeredLights = _registered.size;
    if (cfg && cfg.zoneId && light.userData) {
      light.userData.__hkZoneLight = light.userData.__hkZoneLight || cfg.zoneId;
    }
    return light;
  }

  function collectLocalLights(targetScene) {
    const sc = _resolveScene(targetScene) || _activeScene;
    if (!sc) return stats;
    _activeScene = sc;
    _records = [];
    stats.rectAreaLights = 0;
    stats.lowDecayLights = 0;
    const flash = global.fpFlashlight || null;
    sc.traverse((o) => {
      if (!o) return;
      if (o.isRectAreaLight) stats.rectAreaLights++;
      if (!o.isPointLight && !o.isSpotLight) return;
      if (o.decay != null && o.decay < 1.5) stats.lowDecayLights++;
      const initial = Number(o.intensity) || 0;
      let rec = _recByLight.get(o);
      if (!rec) {
        rec = {
          light: o,
          targetIntensity: initial,
          lastApplied: initial,
          weight: initial > 0.001 ? 1.0 : 0.0,
          inBand: false,
          isFlashlight: o === flash,
          distSq: 0,
          pos: TT ? new TT.Vector3() : { x: 0, y: 0, z: 0 },
        };
        _recByLight.set(o, rec);
      } else {
        rec.isFlashlight = (o === flash);
      }
      _records.push(rec);
    });
    // In full/zone world scenes (>4 local lights), only the global sun DirectionalLight
    // casts shadows: disabling local SpotLight/PointLight castShadow avoids compiling
    // NUM_SPOT_LIGHT_SHADOWS into every D3D11/WebGL shader and skips redundant shadow passes.
    if (stats.mode === 'world' && _records.length > 4) {
      for (let i = 0; i < _records.length; i++) {
        const L = _records[i].light;
        if (L && L.castShadow) L.castShadow = false;
      }
    }
    stats.totalLocalLights = _records.length;
    stats.initialized = true;
    _lastCollectAt = _nowMs();
    return stats;
  }

  function _nowMs() {
    return (typeof performance !== 'undefined' && typeof performance.now === 'function')
      ? performance.now()
      : Date.now();
  }

  function _resolveFocus(activeCam, opts) {
    if (opts && opts.origin) {
      _focus.set(Number(opts.origin.x) || 0, Number(opts.origin.y) || 0, Number(opts.origin.z) || 0);
      return;
    }
    const ctrls = (global.__hkStudio && global.__hkStudio.controls)
      || (typeof controls !== 'undefined' ? controls : null);
    if (ctrls && ctrls.target) {
      _focus.set(Number(ctrls.target.x) || 0, Number(ctrls.target.y) || 0, Number(ctrls.target.z) || 0);
      return;
    }
    if (activeCam && typeof activeCam.getWorldPosition === 'function') {
      activeCam.getWorldPosition(_focus);
      return;
    }
    if (global.HKOverviewCamera && global.HKOverviewCamera.controls && global.HKOverviewCamera.controls.target) {
      const t = global.HKOverviewCamera.controls.target;
      _focus.set(Number(t.x) || 0, Number(t.y) || 0, Number(t.z) || 0);
      return;
    }
    _focus.set(0, 0, 0);
  }

  function tick(dt, activeCam, opts) {
    const cdt = Math.min(0.1, Math.max(0.001, Number(dt) || 0.016));
    const now = _nowMs();
    const collectPeriod = (stats.mode === 'studio') ? 500 : 10000;
    if (!_activeScene || now - _lastCollectAt > collectPeriod) collectLocalLights();
    if (!_records.length) {
      stats.activeCount = 0;
      stats.activeLocalLights = 0;
      return stats;
    }
    _resolveFocus(activeCam, opts);
    const isStudioHost = stats.mode === 'studio';
    const blend = Math.min(1, 1 - Math.exp(-cdt / TAU_SEC));

    const candidates = [];
    let pinnedCount = 0;
    stats.flashlightPinned = false;
    stats.maxLightDelta = 0;

    for (let i = 0; i < _records.length; i++) {
      const rec = _records[i];
      const L = rec.light;
      if (!L) continue;
      const currentI = Number(L.intensity) || 0;
      if (Math.abs(currentI - rec.lastApplied) > 1e-4) rec.targetIntensity = currentI;
      if (rec.isFlashlight) {
        if (rec.targetIntensity > 0.001) {
          pinnedCount++;
          stats.flashlightPinned = true;
        }
        rec.lastApplied = rec.targetIntensity;
        L.intensity = rec.targetIntensity;
        if (stats.mode === 'world') L.visible = rec.targetIntensity > 0.001;
        continue;
      }
      if (typeof L.getWorldPosition === 'function' && rec.pos && rec.pos.set) L.getWorldPosition(rec.pos);
      else if (rec.pos) {
        rec.pos.x = (L.position && L.position.x) || 0;
        rec.pos.y = (L.position && L.position.y) || 0;
        rec.pos.z = (L.position && L.position.z) || 0;
      }
      const dx = rec.pos.x - _focus.x, dy = rec.pos.y - _focus.y, dz = rec.pos.z - _focus.z;
      rec.distSq = dx * dx + dy * dy + dz * dz;
      if (!rec.inBand && rec.distSq <= ENTER_DIST_SQ) rec.inBand = true;
      else if (rec.inBand && rec.distSq > EXIT_DIST_SQ) rec.inBand = false;
      if (rec.inBand && rec.targetIntensity > 0.001) candidates.push(i);
    }

    candidates.sort((a, b) => _records[a].distSq - _records[b].distSq);
    const remainSlots = Math.max(0, MAX_ACTIVE - pinnedCount);
    const chosen = new Set();
    for (let k = 0; k < Math.min(remainSlots, candidates.length); k++) chosen.add(candidates[k]);

    let activeCount = pinnedCount;
    for (let i = 0; i < _records.length; i++) {
      const rec = _records[i];
      if (rec.isFlashlight || !rec.light) continue;
      const wantOn = chosen.has(i);
      const targetW = wantOn ? 1.0 : 0.0;
      let nextW = isStudioHost ? targetW : (rec.weight + (targetW - rec.weight) * blend);
      if (!isStudioHost && Math.abs(nextW - rec.weight) > 0.12) {
        nextW = rec.weight + Math.sign(nextW - rec.weight) * 0.12;
      }
      let nextI = rec.targetIntensity * nextW;
      if (!isStudioHost) {
        const maxStep = Math.max(0.12, Math.abs(rec.targetIntensity) * 0.12);
        if (Math.abs(nextI - rec.lastApplied) > maxStep) {
          nextI = rec.lastApplied + Math.sign(nextI - rec.lastApplied) * maxStep;
        }
      }
      if (nextI < 0.002 && !wantOn) nextI = 0;
      const deltaW = Math.abs(nextW - rec.weight);
      if (deltaW > stats.maxLightDelta) stats.maxLightDelta = deltaW;
      rec.weight = nextW;
      rec.lastApplied = nextI;
      rec.light.intensity = nextI;
      if (stats.mode === 'world') rec.light.visible = (nextI > 0.001);
      if (nextI > 0.001) activeCount++;
    }

    if (activeCount > MAX_ACTIVE) {
      let excess = activeCount - MAX_ACTIVE;
      for (let i = _records.length - 1; i >= 0 && excess > 0; i--) {
        const rec = _records[i];
        if (!rec.isFlashlight && !chosen.has(i) && rec.light && rec.light.intensity > 0.001) {
          rec.light.intensity = 0;
          if (stats.mode === 'world') rec.light.visible = false;
          rec.lastApplied = 0;
          rec.weight = 0;
          excess--;
          activeCount--;
        }
      }
    }
    stats.activeCount = activeCount;
    stats.activeLocalLights = activeCount;
    return stats;
  }

  function getStats() {
    return {
      mode: stats.mode,
      initialized: stats.initialized,
      maxActive: MAX_ACTIVE,
      maxActiveBudget: MAX_ACTIVE,
      activeCount: stats.activeCount,
      activeLocalLights: stats.activeLocalLights,
      totalLocalLights: stats.totalLocalLights,
      rectAreaLights: stats.rectAreaLights,
      lowDecayLights: stats.lowDecayLights,
      flashlightPinned: stats.flashlightPinned,
      maxLightDelta: stats.maxLightDelta,
      registeredLights: stats.registeredLights,
    };
  }

  const api = {
    registerLight,
    collectLocalLights,
    tick,
    getStats,
    resolveScene: _resolveScene,
  };
  global.HKLightBudgetGovernor = api;
  HKRuntime.lightGovernor = api;
})(typeof window !== 'undefined' ? window : globalThis);
