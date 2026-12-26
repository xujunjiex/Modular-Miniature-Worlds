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
      sunIntensity: 0.34,
      sunColor: 0x7ea8e8,
      sunShadowRadius: 4,
      skyIntensity: 0.44,
      exposure: 1.02,
      fogColor: 0x0d182b,
      fogDensity: 0.0115,
    },
  };

  // Canonical weather targets: Studio & Main World read these exact values.
  // Explicit `storm` (0..1) cleanly separates soft steady drizzle (`rain`) from
  // violent thunderstorm (`storm`) in sky, rain curtain, water ripples and audio.
  const WEATHER_TARGETS = {
    clear:     { rain: 0.00, storm: 0.00, wind: 0.14, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xffffff, sunMul: 1.00, fogMul: 1.00, fogTint: 0xffffff, exposureMul: 1.00 },
    rain:      { rain: 0.45, storm: 0.00, wind: 0.26, snow: 0.00, snowGround: 0.00, wet: 0.72, bgTint: 0xd4e2ee, sunMul: 0.76, fogMul: 1.32, fogTint: 0x8eaac4, exposureMul: 0.97 },
    storm:     { rain: 1.00, storm: 1.00, wind: 0.86, snow: 0.00, snowGround: 0.00, wet: 1.00, bgTint: 0x7b92aa, sunMul: 0.38, fogMul: 2.15, fogTint: 0x334b66, exposureMul: 0.86 },
    snow:      { rain: 0.00, storm: 0.00, wind: 0.22, snow: 1.00, snowGround: 0.82, wet: 0.15, bgTint: 0xe6eff5, sunMul: 0.86, fogMul: 1.35, fogTint: 0xd8e6f2, exposureMul: 1.00 },
    windy:     { rain: 0.00, storm: 0.00, wind: 1.00, snow: 0.00, snowGround: 0.00, wet: 0.00, bgTint: 0xf2eee4, sunMul: 0.95, fogMul: 1.08, fogTint: 0xeae5d8, exposureMul: 1.00 },
    snowAfter: { rain: 0.00, storm: 0.00, wind: 0.14, snow: 0.00, snowGround: 1.00, wet: 0.20, bgTint: 0xf2f7fc, sunMul: 1.08, fogMul: 0.92, fogTint: 0xf2f7fc, exposureMul: 1.04 },
  };

  // Non-Spec-05 atmosphere companions for Studio presets (kept internal so PRESETS stays canonical).
  const STAGE_ATMOS = {
    day:   { skyColor: 0xeffdff, skyGroundColor: 0x89aba3, bounceColor: 0xbceaf4, bounceIntensity: 0.55, sunPos: [-4, 18, 14] },
    dusk:  { skyColor: 0xffcfa6, skyGroundColor: 0x6e5f7c, bounceColor: 0x9a89b8, bounceIntensity: 0.60, sunPos: [-16, 7, 10] },
    night: { skyColor: 0x1a3152, skyGroundColor: 0x0a1320, bounceColor: 0x264468, bounceIntensity: 0.34, sunPos: [10, 14, -10] },
  };

  const _state = {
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
    if (typeof input === 'number' && Number.isFinite(input)) {
      if (typeof target.setHex === 'function') { target.setHex(input); return; }
      if (typeof target.set === 'function') { target.set(input); return; }
    }
    if (typeof input === 'object' && input.isColor && typeof target.copy === 'function') {
      target.copy(input);
      return;
    }
    const rgb = _colorRGB(input);
    if (!rgb) return;
    if (typeof target.setRGB === 'function') target.setRGB(rgb.r, rgb.g, rgb.b);
    else if (typeof target.copy === 'function' && input && typeof input === 'object' && typeof input.r === 'number') target.copy(input);
  }

  // [Batch 4/5] 24h global shadow / rim palette uniforms (v3 luminous anime day -> dusk -> night smooth blend).
  const MOOD_UNIFORMS = {
    shadowDay: 0x6f96c4, shadowDusk: 0x7a5c9e, shadowNight: 0x3b689e,
    rimDay: 0xfff4dc, rimDusk: 0xffb366, rimNight: 0x92ccff,
    rimStrengthDay: 0.035, rimStrengthDusk: 0.14, rimStrengthNight: 0.16,
  };

  // [Phase 3] Animated zero-WebGL-cost Makoto Shinkai / Ghibli starlit night sky:
  // Pre-renders static Milky Way haze + fine dim background stars ONCE onto an offscreen buffer,
  // then animates ~64 twinkling 4-point anime stars, gently drifting layered moonlit clouds,
  // and occasional graceful shooting stars at ~20Hz only when nightK > 0.25 (< 0.15ms CPU).
  let _nightSkyKey = '';
  let _nightSkyBaseCanvas = null;
  let _twinkleStars = [];
  let _cloudLayers = [];
  let _nightSkyOpacity = 0;
  let _nightSkyLastDrawMs = 0;

  function _initStarrySkyCache(w, h) {
    const key = `${w}x${h}`;
    if (_nightSkyKey === key && _nightSkyBaseCanvas) return;
    _nightSkyKey = key;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;
    const base = document.createElement('canvas');
    base.width = w;
    base.height = h;
    const ctx = base.getContext && base.getContext('2d');
    if (!ctx) return;

    // 1) Translucent indigo-lavender horizon glow + subtle diagonal Milky Way nebula band
    const haze = ctx.createRadialGradient(w * 0.48, h * 0.45, h * 0.06, w * 0.48, h * 0.52, Math.max(w, h) * 0.70);
    haze.addColorStop(0.0, 'rgba(98, 142, 206, 0.22)');
    haze.addColorStop(0.40, 'rgba(72, 94, 158, 0.14)');
    haze.addColorStop(0.78, 'rgba(26, 40, 78, 0.05)');
    haze.addColorStop(1.0, 'rgba(10, 18, 36, 0.0)');
    ctx.fillStyle = haze;
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(w * 0.52, h * 0.26);
    ctx.rotate(-0.28);
    ctx.scale(w * 0.65, h * 0.14);
    const mw = ctx.createRadialGradient(0, 0, 0.05, 0, 0, 1.0);
    mw.addColorStop(0.0, 'rgba(148, 184, 240, 0.12)');
    mw.addColorStop(0.55, 'rgba(102, 134, 198, 0.06)');
    mw.addColorStop(1.0, 'rgba(40, 62, 118, 0.0)');
    ctx.fillStyle = mw;
    ctx.beginPath(); ctx.arc(0, 0, 1.0, 0, Math.PI * 2); ctx.fill();
    ctx.restore();

    let s = 20261224;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

    // 2) 180 faint static background stars (deep cosmos depth)
    for (let i = 0; i < 180; i++) {
      const x = rnd() * w;
      const y = Math.pow(rnd(), 1.30) * h * 0.70;
      const r = 0.38 + rnd() * 0.62;
      const fadeY = 1.0 - Math.max(0, (y / (h * 0.70) - 0.52) / 0.48);
      const a = (0.18 + rnd() * 0.40) * fadeY;
      const tint = rnd() < 0.22 ? '255,238,210' : (rnd() < 0.65 ? '215,234,255' : '255,255,255');
      ctx.fillStyle = `rgba(${tint},${a.toFixed(3)})`;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }

    // 3) 64 animated twinkling hero stars (with delicate 4-point cross sparkles on brightest 16)
    _twinkleStars = [];
    for (let i = 0; i < 64; i++) {
      const x = rnd() * w;
      const y = Math.pow(rnd(), 1.38) * h * 0.62;
      const fadeY = 1.0 - Math.max(0, (y / (h * 0.62) - 0.56) / 0.44);
      const isHero = i < 18;
      _twinkleStars.push({
        x, y,
        r: isHero ? (1.05 + rnd() * 0.85) : (0.55 + rnd() * 0.65),
        baseA: (isHero ? 0.55 : 0.34) * fadeY,
        freq: 0.9 + rnd() * 2.4,
        phase: rnd() * Math.PI * 2,
        hero: isHero,
        rgb: rnd() < 0.25 ? '255,240,214' : (rnd() < 0.68 ? '210,235,255' : '255,255,255'),
      });
    }

    // 4) Soft multi-puff drifting moonlit anime cloud wisps
    _cloudLayers = [
      { x: 0.14, y: 0.30, rx: 0.14, ry: 0.036, spd: 0.0042, a: 0.095, puffs: [[-0.45, 0.12, 0.68], [0, 0, 1.0], [0.48, 0.14, 0.72]] },
      { x: 0.82, y: 0.25, rx: 0.16, ry: 0.042, spd: 0.0034, a: 0.090, puffs: [[-0.50, 0.10, 0.65], [0, 0, 1.0], [0.45, 0.16, 0.70]] },
      { x: 0.58, y: 0.42, rx: 0.15, ry: 0.032, spd: 0.0026, a: 0.060, puffs: [[-0.40, 0.08, 0.75], [0.15, -0.04, 0.95], [0.55, 0.10, 0.62]] },
      { x: 0.22, y: 0.47, rx: 0.13, ry: 0.030, spd: 0.0029, a: 0.055, puffs: [[-0.35, 0.05, 0.72], [0.10, 0, 1.0], [0.50, 0.08, 0.64]] },
    ];
    _nightSkyBaseCanvas = base;
  }

  function _drawAnimatedStarrySky(cv, elapsedSec, forceNow) {
    if (!cv || typeof cv.getContext !== 'function') return;
    const nowMs = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!forceNow && nowMs - _nightSkyLastDrawMs < 46) return; // ~21Hz smooth & ultra-cheap
    _nightSkyLastDrawMs = nowMs;

    const w = Math.max(640, Math.min(1920, (typeof window !== 'undefined' && window.innerWidth) || 1280));
    const h = Math.max(400, Math.min(1200, (typeof window !== 'undefined' && window.innerHeight) || 720));
    if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; }
    _initStarrySkyCache(w, h);
    const ctx = cv.getContext('2d');
    if (!ctx || !_nightSkyBaseCanvas) return;

    const rainLvl = (global.HKWeatherUniforms && global.HKWeatherUniforms.uRainLevel)
      ? Math.max(0, Math.min(1, Number(global.HKWeatherUniforms.uRainLevel.value) || 0))
      : 0;
    const starVis = Math.max(0.0, 1.0 - rainLvl * 1.18);

    ctx.clearRect(0, 0, w, h);
    ctx.save();
    ctx.globalAlpha = 0.20 + 0.80 * starVis;
    ctx.drawImage(_nightSkyBaseCanvas, 0, 0);
    ctx.restore();

    if (rainLvl > 0.02) {
      // Soft overcast rain-cloud veil over the upper night sky
      const ov = ctx.createLinearGradient(0, 0, 0, h * 0.72);
      ov.addColorStop(0.0, `rgba(18, 28, 48, ${(0.52 * rainLvl).toFixed(3)})`);
      ov.addColorStop(0.55, `rgba(26, 40, 66, ${(0.34 * rainLvl).toFixed(3)})`);
      ov.addColorStop(1.0, 'rgba(26, 40, 66, 0)');
      ctx.fillStyle = ov;
      ctx.fillRect(0, 0, w, h * 0.72);
    }

    const t = Number.isFinite(elapsedSec) ? elapsedSec : 0;

    // 1) Gently drifting layered moonlit anime clouds (thicken into moody rain clouds during rain)
    const cloudBoost = 1.0 + rainLvl * 0.85;
    for (let i = 0; i < _cloudLayers.length; i++) {
      const cl = _cloudLayers[i];
      const cx = (((cl.x + t * cl.spd * (1.0 + rainLvl * 0.9)) % 1.36) - 0.18) * w;
      const cy = cl.y * h;
      const ca = Math.min(0.24, cl.a * cloudBoost);
      for (let p = 0; p < cl.puffs.length; p++) {
        const [ox, oy, sc] = cl.puffs[p];
        const px = cx + ox * cl.rx * w;
        const py = cy + oy * cl.ry * h;
        const rx = cl.rx * w * sc * (1.0 + rainLvl * 0.25);
        const ry = cl.ry * h * sc * (1.0 + rainLvl * 0.25);
        ctx.save();
        ctx.translate(px, py);
        ctx.scale(rx, ry);
        const cg = ctx.createRadialGradient(0, -0.15, 0.05, 0, 0, 1.0);
        cg.addColorStop(0.0, `rgba(${rainLvl > 0.3 ? '124, 152, 192' : '182, 212, 250'}, ${ca.toFixed(4)})`);
        cg.addColorStop(0.50, `rgba(92, 122, 174, ${(ca * 0.48).toFixed(4)})`);
        cg.addColorStop(1.0, 'rgba(42, 62, 108, 0)');
        ctx.fillStyle = cg;
        ctx.beginPath(); ctx.arc(0, 0, 1.0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }

    // 2) Twinkling stars & delicate 4-point cross glints (obscured naturally by rain clouds)
    if (starVis > 0.02) {
      for (let i = 0; i < _twinkleStars.length; i++) {
        const st = _twinkleStars[i];
        const tw = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(t * st.freq + st.phase));
        const a = Math.min(0.96, st.baseA * (0.65 + 0.75 * tw)) * starVis;
        if (a < 0.03) continue;
        ctx.fillStyle = `rgba(${st.rgb},${a.toFixed(3)})`;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r * (0.85 + 0.25 * tw), 0, Math.PI * 2); ctx.fill();
        if (st.hero && tw > 0.52) {
          const arm = st.r * (2.6 + 3.4 * tw);
          ctx.strokeStyle = `rgba(${st.rgb},${(a * 0.52).toFixed(3)})`;
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(st.x - arm, st.y); ctx.lineTo(st.x + arm, st.y);
          ctx.moveTo(st.x, st.y - arm); ctx.lineTo(st.x, st.y + arm);
          ctx.stroke();
        }
      }

      // 3) Rare delicate Makoto Shinkai shooting star (clear nights only, every 11.5s)
      const cycle = t % 11.5;
      if (cycle > 1.2 && cycle < 1.92) {
        const u = (cycle - 1.2) / 0.72;
        const seedIdx = Math.floor(t / 11.5);
        const sx0 = (0.18 + ((seedIdx * 37) % 62) * 0.01) * w;
        const sy0 = (0.08 + ((seedIdx * 19) % 24) * 0.01) * h;
        const dx = 0.16 * w, dy = 0.095 * h;
        const hx = sx0 + dx * u, hy = sy0 + dy * u;
        const tailLen = 0.34 * (1.0 - Math.abs(u - 0.5) * 1.4);
        const tx = hx - dx * Math.max(0.05, tailLen), ty = hy - dy * Math.max(0.05, tailLen);
        const env = Math.sin(u * Math.PI) * starVis;
        const lg = ctx.createLinearGradient(hx, hy, tx, ty);
        lg.addColorStop(0.0, `rgba(255,250,235,${(0.90 * env).toFixed(3)})`);
        lg.addColorStop(0.35, `rgba(175,222,255,${(0.42 * env).toFixed(3)})`);
        lg.addColorStop(1.0, 'rgba(130,180,245,0)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(hx, hy); ctx.lineTo(tx, ty); ctx.stroke();
      }
    }
  }

  function _syncNightSkyBackdrop(nightK) {
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    if (global.HIKARI_STAGE_CONFIG && global.HIKARI_STAGE_CONFIG.kind === 'studio') return;
    const cv = document.getElementById('hkNightSkyBackdrop');
    if (!cv || !cv.style) return;
    // When true 3D HKSkyDome is active, retire the legacy 2D screen-space canvas backdrop completely.
    if (global.HKSkyDome && typeof global.HKSkyDome.isActive === 'function' && global.HKSkyDome.isActive()) {
      cv.style.display = 'none';
      cv.style.opacity = '0';
      _nightSkyOpacity = 0;
      return;
    }
    const nk = Math.max(0, Math.min(1, Number(nightK) || 0));
    const u = Math.max(0, Math.min(1, (nk - 0.28) / 0.57));
    const op = u * u * (3 - 2 * u);
    const wasOff = _nightSkyOpacity <= 0.01;
    _nightSkyOpacity = op;
    if (op > 0.01) {
      const elapsed = (typeof clockUniform !== 'undefined' && clockUniform) ? Number(clockUniform.value) || 0 : 0;
      _drawAnimatedStarrySky(cv, elapsed, wasOff);
    }
    cv.style.opacity = op.toFixed(3);
  }

  function tickNightSky(elapsedSec) {
    if (_nightSkyOpacity <= 0.01) return;
    if (typeof document === 'undefined' || typeof document.getElementById !== 'function') return;
    const cv = document.getElementById('hkNightSkyBackdrop');
    if (cv) _drawAnimatedStarrySky(cv, elapsedSec, false);
  }

  function _applyMoodUniforms(nightK, sunsetK, kernel) {
    const wu = (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms)
      ? globalWeatherUniforms
      : (global.HKWeatherUniforms || null);
    if (!wu) return;
    const nk = Math.max(0, Math.min(1, Number(nightK) || 0));
    const sk = Math.max(0, Math.min(1, Number(sunsetK) || 0));
    const lh = (kernel && typeof kernel.lerpHex === 'function') ? kernel.lerpHex : ((a) => a);
    const shadowHex = lh(lh(MOOD_UNIFORMS.shadowDay, MOOD_UNIFORMS.shadowDusk, sk), MOOD_UNIFORMS.shadowNight, nk);
    const rimHex = lh(lh(MOOD_UNIFORMS.rimDay, MOOD_UNIFORMS.rimDusk, sk), MOOD_UNIFORMS.rimNight, nk);
    const dayToDusk = MOOD_UNIFORMS.rimStrengthDay + (MOOD_UNIFORMS.rimStrengthDusk - MOOD_UNIFORMS.rimStrengthDay) * sk;
    const rimStrength = dayToDusk + (MOOD_UNIFORMS.rimStrengthNight - dayToDusk) * nk;
    if (wu.uShadowTint && wu.uShadowTint.value) _setColor(wu.uShadowTint.value, shadowHex);
    if (wu.uRimColor && wu.uRimColor.value) _setColor(wu.uRimColor.value, rimHex);
    if (wu.uRimStrength && typeof wu.uRimStrength === 'object') wu.uRimStrength.value = rimStrength;
    if (wu.uSunsetK && typeof wu.uSunsetK === 'object') wu.uSunsetK.value = sk;
  }

  /**
   * Spec 05 §3.2: never toggle sun.castShadow; coordinate moon direction-light shadow
   * softness & clamp nocturnal intensity (<= 0.36) via nightK only.
   */
  function applyMoonlightClamp(sunLight, nightK) {
    if (!sunLight) return sunLight;
    const k = Number.isFinite(Number(nightK)) ? Number(nightK) : 0;
    if (sunLight.shadow) {
      // Tight 1.35..2.1m soft edge (16-tap PCF on High) — the old radius=4 produced
      // a visible 3x3 ghost fringe on thin geometry and no longer fits the pipeline.
      if (k >= 0.70) sunLight.shadow.radius = 2.1;
      else if (k > 0.20) sunLight.shadow.radius = 1.75;
      else sunLight.shadow.radius = 1.35;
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
    _applyMoodUniforms(p.nightK, p.sunsetK, HKRuntime.timeLightingKernel || global.HKTimeLightingKernel);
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
      'time', 'windStrength', 'windDir', 'rainLevel', 'stormIntensity', 'wetness', 'snowCover',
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

  let _lastShadowSunPos = null;
  let _lastShadowDir = null;
  let _lastFittedShadowDir = null;
  let _lastBodyBgCss = '';
  let _cachedWorldBox = null;
  let _cachedWorldChildCount = -1;
  let _lastFrustumRadius = -1;
  let _lastWorldFitR = -1;
  // Module-level scratch vectors/quaternions: zero per-frame allocations during shadow refit / shaft clipping.
  let _shCenter = null;
  let _shSize = null;
  let _shTargetDir = null;
  let _shUpVec = null;
  let _shLowPt = null;
  let _shShaftDir = null;

  function _ensureShadowScratch(T) {
    if (_shCenter || !T || !T.Vector3) return;
    _shCenter = new T.Vector3();
    _shSize = new T.Vector3();
    _shTargetDir = new T.Vector3();
    _shUpVec = new T.Vector3(0, 1, 0);
    _shLowPt = new T.Vector3();
    _shShaftDir = new T.Vector3();
  }

  function _resolveViewFocus(cam, ctrl) {
    if (!cam) return null;
    // Orthographic overview camera: exact visible half-extents in world metres.
    if (cam.isOrthographicCamera && ctrl && ctrl.target) {
      const z = Math.max(0.25, Number(cam.zoom) || 1);
      const left = Number.isFinite(Number(cam.left)) ? Number(cam.left) : -12;
      const right = Number.isFinite(Number(cam.right)) ? Number(cam.right) : 12;
      const top = Number.isFinite(Number(cam.top)) ? Number(cam.top) : 9;
      const bottom = Number.isFinite(Number(cam.bottom)) ? Number(cam.bottom) : -9;
      const halfW = Math.abs(right - left) * 0.5 / z;
      const halfH = Math.abs(top - bottom) * 0.5 / z;
      const viewRadius = Math.hypot(halfW, halfH) * 1.15;
      return {
        target: { x: ctrl.target.x, y: ctrl.target.y, z: ctrl.target.z },
        viewRadius,
      };
    }
    // First-person / perspective camera: fixed 18m radius centred 6m ahead of the eye.
    if (cam.isPerspectiveCamera) {
      const p = cam.position || { x: 0, y: 0, z: 0 };
      let fx = 0, fy = 0, fz = -1;
      const TT = _getTHREE();
      try {
        if (typeof cam.getWorldDirection === 'function' && TT && TT.Vector3) {
          const d = cam.getWorldDirection(new TT.Vector3());
          fx = d.x; fy = d.y; fz = d.z;
        } else if (TT && TT.Vector3 && cam.quaternion) {
          const d = new TT.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
          fx = d.x; fy = d.y; fz = d.z;
        }
      } catch (_e) {}
      return {
        target: { x: p.x + fx * 6.0, y: p.y + fy * 6.0, z: p.z + fz * 6.0 },
        viewRadius: 18.0,
      };
    }
    return null;
  }

  function _resolveWorldBox(worldObj, T) {
    if (!worldObj || !T || !T.Box3) return null;
    const count = Array.isArray(worldObj.children) ? worldObj.children.length : 0;
    if (count <= 0) return null;
    if (!_cachedWorldBox || count !== _cachedWorldChildCount) {
      const box = new T.Box3().setFromObject(worldObj);
      if (!box.isEmpty()) {
        _cachedWorldBox = box;
        _cachedWorldChildCount = count;
      }
    }
    return _cachedWorldBox;
  }

  /**
   * Single Source of Truth (SSOT) 24h continuous lighting + dynamic shadow applicator.
   * Pipeline: TimeSystem -> time_lighting_kernel -> EnvDirector.applyTimeLighting -> UniformBus.
   */
  function applyTimeLighting(hour, refs) {
    const kernel = HKRuntime.timeLightingKernel || global.HKTimeLightingKernel;
    if (!kernel || typeof kernel.evaluate !== 'function') return null;

    const r = refs || {};
    const T = r.THREE || _getTHREE();
    const _sun = r.sun !== undefined ? r.sun : (typeof sun !== 'undefined' ? sun : null);
    const _sky = r.sky !== undefined ? r.sky : (typeof sky !== 'undefined' ? sky : null);
    const _bounce = r.bounce !== undefined ? r.bounce : (typeof bounce !== 'undefined' ? bounce : null);
    const _renderer = r.renderer !== undefined ? r.renderer : (typeof renderer !== 'undefined' ? renderer : null);
    const _scene = r.scene !== undefined ? r.scene : (typeof scene !== 'undefined' ? scene : null);
    const _world = r.world !== undefined ? r.world : (typeof world !== 'undefined' ? world : null);

    const weatherMode = r.weatherMode || (global.WorldState && global.WorldState._weatherMode) || 'clear';
    const wt = r.weatherTarget || WEATHER_TARGETS[weatherMode] || WEATHER_TARGETS.clear;
    const stormFlash = r.stormFlash !== undefined ? r.stormFlash : (global.WorldState ? global.WorldState.stormFlash : 0);

    const ev = kernel.evaluate(hour, wt, { weatherMode, stormFlash });
    if (ev && ev.shadowDir) _lastShadowDir = ev.shadowDir;

    if (_sun) {
      _setColor(_sun.color, ev.sunColor);
      _sun.intensity = ev.sunIntensity;
      if (_sun.shadow) _sun.shadow.radius = Math.max(1.35, Math.min(2.1, Number(ev.shadowRadius) || 1.35));

      const prevX = _lastShadowSunPos ? _lastShadowSunPos[0] : NaN;
      const prevY = _lastShadowSunPos ? _lastShadowSunPos[1] : NaN;
      const prevZ = _lastShadowSunPos ? _lastShadowSunPos[2] : NaN;

      const autoUpdateShadow = !(_renderer && _renderer.shadowMap && _renderer.shadowMap.autoUpdate === false);
      const worldBox = _resolveWorldBox(_world, T);
      const _cam = r.camera !== undefined ? r.camera : (typeof camera !== 'undefined' ? camera : null);
      const _ctrl = r.controls !== undefined ? r.controls : (typeof controls !== 'undefined' ? controls : null);
      const viewFocus = _resolveViewFocus(_cam, _ctrl);
      const thresh = kernel.SHADOW_MOVE_THRESHOLD || 0.14;

      // Class Q 架构不变量：autoUpdate=false 时严禁在未同步触发 shadowMap.needsUpdate 的帧修改 sun.position / 阴影矩阵
      // [Batch 3] 影子应在以下任一状态真正变化时才重拟合：太阳候选光源位移 / 全城包围球半径 / 太阳方向。
      // 注意：viewFocus 会把 camera.right 收窄到 fitR（例如 26），不能用全城 worldFitR（56）与它对比，
      // 否则 |56 - 26| > 0.25 恒成立，shadowMap 每帧被迫重绘并架空 render_loop 的 shadowInterval。
      let candX = ev.sunPos[0], candY = ev.sunPos[1], candZ = ev.sunPos[2];
      let candWorldFitR = _lastWorldFitR;
      let candDir = null;
      let hasCand = false;
      if (worldBox && ev.shadowDir && T && T.Vector3) {
        _ensureShadowScratch(T);
        const c = _shCenter;
        const s = _shSize;
        worldBox.getCenter(c);
        worldBox.getSize(s);
        const rad = Math.hypot(s.x * 0.5, s.y * 0.5, s.z * 0.5);
        candWorldFitR = Math.max(12.0, Math.min(56.0, rad * 1.12));
        const dist = Math.max(48.0, candWorldFitR * 1.85);
        const dl = Math.hypot(ev.shadowDir[0], ev.shadowDir[1], ev.shadowDir[2]) || 1;
        candDir = [ev.shadowDir[0] / dl, ev.shadowDir[1] / dl, ev.shadowDir[2] / dl];
        candX = c.x + candDir[0] * dist;
        candY = c.y + candDir[1] * dist;
        candZ = c.z + candDir[2] * dist;
        hasCand = true;
      }
      let shouldFit = autoUpdateShadow || !Number.isFinite(prevX);
      if (!shouldFit) {
        const candMoved = Math.hypot(candX - prevX, candY - prevY, candZ - prevZ);
        let dirChanged = false;
        if (candDir) {
          if (!_lastFittedShadowDir) {
            dirChanged = true;
          } else {
            const ddx = candDir[0] - _lastFittedShadowDir[0];
            const ddy = candDir[1] - _lastFittedShadowDir[1];
            const ddz = candDir[2] - _lastFittedShadowDir[2];
            dirChanged = Math.hypot(ddx, ddy, ddz) > 0.004;
          }
        }
        if (candMoved > thresh ||
            Math.abs(candWorldFitR - _lastWorldFitR) > 0.25 ||
            dirChanged) {
          shouldFit = true;
        }
      }

      if (shouldFit) {
        let fitted = false;
        if (worldBox && typeof kernel.fitShadowFrustum === 'function') {
          fitted = !!kernel.fitShadowFrustum(_sun, worldBox, ev.shadowDir, undefined, viewFocus);
        }
        if (!fitted && _sun.position && typeof _sun.position.set === 'function') {
          _sun.position.set(ev.sunPos[0], ev.sunPos[1], ev.sunPos[2]);
          if (typeof _sun.updateMatrixWorld === 'function') _sun.updateMatrixWorld(true);
        }

        const curR = (_sun.shadow && _sun.shadow.camera && typeof _sun.shadow.camera.right === 'number') ? _sun.shadow.camera.right : -1;
        _lastFrustumRadius = curR;
        // Cache the source (pre-fit) light candidate, never the view-focused fitted position:
        // a view-focus fit intentionally snapshots sun near controls.target instead of world center.
        _lastShadowSunPos = [candX, candY, candZ, hasCand ? 1 : 0];
        if (hasCand) {
          _lastWorldFitR = candWorldFitR;
          _lastFittedShadowDir = candDir;
        }
        if (!autoUpdateShadow && _renderer && _renderer.shadowMap) {
          _renderer.shadowMap.needsUpdate = true;
        }
      }
    }

    if (_sky) {
      _setColor(_sky.color, ev.skyTop);
      _setColor(_sky.groundColor, ev.skyBot);
      _sky.intensity = ev.skyIntensity;
    }
    if (_bounce) {
      _setColor(_bounce.color, ev.bounceColor);
      _bounce.intensity = ev.bounceIntensity;
    }
    if (_renderer) {
      _renderer.toneMappingExposure = ev.exposure;
    }
    if (_scene) {
      if (_scene.fog) {
        if (_scene.fog.color) _setColor(_scene.fog.color, ev.fogColor);
        if ('density' in _scene.fog) _scene.fog.density = ev.fogDensity;
      }
      if (_scene.background && typeof _scene.background.setHex === 'function') {
        _scene.background.setHex(ev.fogColor);
      }
    }
    if (typeof document !== 'undefined' && document.body && document.body.style && !(global.HIKARI_STAGE_CONFIG && global.HIKARI_STAGE_CONFIG.kind === 'studio')) {
      const bgCss = ev.bgCss || '';
      if (bgCss !== _lastBodyBgCss) {
        _lastBodyBgCss = bgCss;
        document.body.style.background = bgCss;
      }
    }

    // Sync canonical global uniforms & dynamic Tyndall shafts
    if (typeof globalSunDir !== 'undefined' && globalSunDir && globalSunDir.value && typeof globalSunDir.value.set === 'function') {
      globalSunDir.value.set(ev.sunDir[0], ev.sunDir[1], ev.sunDir[2]);
    }
    if (typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value) {
      _setColor(globalSunCol.value, ev.sunColor);
    }
    if (typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value) {
      _setColor(globalSkyRefl.value, ev.skyRefl);
    }
    if (typeof globalNightK !== 'undefined' && globalNightK && typeof globalNightK === 'object') {
      globalNightK.value = ev.nightK;
    }
    if (typeof globalSunsetK !== 'undefined' && globalSunsetK && typeof globalSunsetK === 'object') {
      globalSunsetK.value = ev.sunsetK;
    }
    if (typeof globalShaftFade !== 'undefined' && globalShaftFade && typeof globalShaftFade === 'object') {
      globalShaftFade.value = ev.shaftFade;
    }
    if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uNightMix) {
      globalWeatherUniforms.uNightMix.value = ev.nightK;
    }
    _applyMoodUniforms(ev.nightK, ev.sunsetK, kernel);
    _syncNightSkyBackdrop(ev.nightK);
    // Night Unlit-Ink SSOT coupling: attenuate unlit LineBasicMaterial (glass cracks, road cracks, ink outlines)
    // continuously with nightK & sunsetK so zero white/cyan neon lines float in dark cinematic night.
    const _inks = global.HKInkMaterials || {
      glassInk: (typeof glassInk !== 'undefined') ? glassInk : null,
      crackInk: (typeof crackInk !== 'undefined') ? crackInk : null,
      lineInk: (typeof lineInk !== 'undefined') ? lineInk : null,
    };
    const _nk = ev.nightK || 0;
    const _sk = ev.sunsetK || 0;
    const _lerpHex = kernel.lerpHex || ((a) => a);
    if (_inks.glassInk) {
      const gDay = _sk > 0.01 ? _lerpHex(0xd3fff0, 0xffd9b8, _sk * 0.55) : 0xd3fff0;
      _setColor(_inks.glassInk.color, _lerpHex(gDay, 0x22303c, _nk));
      _inks.glassInk.opacity = 0.63 + (0.14 - 0.63) * _nk;
    }
    if (_inks.crackInk) {
      _setColor(_inks.crackInk.color, _lerpHex(0x4b5950, 0x162028, _nk));
      _inks.crackInk.opacity = 0.72 + (0.24 - 0.72) * _nk;
    }
    if (_inks.lineInk) {
      _setColor(_inks.lineInk.color, _lerpHex(0x384843, 0x121c24, _nk));
      _inks.lineInk.opacity = 0.36 + (0.18 - 0.36) * _nk;
    }
    const _shafts = (HKRuntime && Array.isArray(HKRuntime.dynamicShafts))
      ? HKRuntime.dynamicShafts
      : ((global && Array.isArray(global.dynamicShafts))
        ? global.dynamicShafts
        : (typeof dynamicShafts !== 'undefined' && Array.isArray(dynamicShafts) ? dynamicShafts : null));
    if (T && T.Vector3 && ev.shadowDir) {
      // 严格物理裁剪随动：沿真实太阳/月亮阴影方向对 floorY 与室内 bounds 做射线截断，绝不硬甩穿墙/穿地
      _ensureShadowScratch(T);
      const targetDir = _shTargetDir.set(ev.shadowDir[0], Math.max(0.20, ev.shadowDir[1]), ev.shadowDir[2]).normalize();
      if (HKRuntime.envDirector) HKRuntime.envDirector._lastShaftDir = _shShaftDir.copy(targetDir);
      if (_shafts && _shafts.length) {
        const upVec = _shUpVec;
        const dx = -targetDir.x, dy = -targetDir.y, dz = -targetDir.z;
        for (let i = 0; i < _shafts.length; i++) {
          const sh = _shafts[i];
          if (!sh || !sh.cone || !sh.anchorTop) continue;
          const ax = sh.anchorTop.x, ay = sh.anchorTop.y, az = sh.anchorTop.z;
          const baseLen = Math.max(0.5, sh.baseLen || 5.0);
          let curLen = baseLen * 1.45;
          // 1) Ray-Plane against floorY
          if (Number.isFinite(sh.floorY) && dy < -1e-4) {
            const tFloor = (sh.floorY - ay) / dy;
            if (tFloor >= 0 && tFloor < curLen) curLen = tFloor;
          }
          // 2) Ray-AABB exit clip against interior bounds (prevents punching through walls)
          let wallBlocked = false;
          if (sh.bounds) {
            const b = sh.bounds;
            const checkAxis = (orig, dir, minV, maxV) => {
              if (Math.abs(dir) < 1e-5) return;
              const edge = dir > 0 ? maxV : minV;
              const tExit = (edge - orig) / dir;
              if (tExit >= 0 && tExit < curLen) {
                curLen = tExit;
                wallBlocked = true;
              }
            };
            checkAxis(ax, dx, b.minX, b.maxX);
            checkAxis(az, dz, b.minZ, b.maxZ);
          }
          curLen = Math.max(0.0, curLen);
          // 3) Aperture entry cone gate + short-clip wall dissolve
          let apFade = 1.0;
          if (Array.isArray(sh.apertureNormal) && sh.apertureNormal.length === 3) {
            const nx = sh.apertureNormal[0], ny = sh.apertureNormal[1], nz = sh.apertureNormal[2];
            const nl = Math.hypot(nx, ny, nz) || 1;
            const ndot = (nx * targetDir.x + ny * targetDir.y + nz * targetDir.z) / nl;
            const cMin = Number.isFinite(sh.coneCos) ? sh.coneCos : 0.22;
            const u = Math.max(0, Math.min(1, (ndot - cMin) / Math.max(0.08, 0.35)));
            apFade *= u * u * (3 - 2 * u);
          }
          if (wallBlocked && curLen < 2.2) {
            const wu = Math.max(0, Math.min(1, (curLen - 0.55) / 1.65));
            apFade *= wu * wu * (3 - 2 * wu);
          }
          sh.curDir = sh.curDir ? sh.curDir.copy(targetDir) : targetDir.clone();
          sh.curLen = curLen;
          if (sh.uApertureFade && typeof sh.uApertureFade === 'object') {
            sh.uApertureFade.value = apFade;
          }
          const scaleY = Math.max(0.01, curLen / baseLen);
          if (sh.cone.scale && typeof sh.cone.scale.set === 'function') {
            sh.cone.scale.set(1.0, scaleY, 1.0);
          }
          const lowPt = _shLowPt.copy(sh.anchorTop).addScaledVector(targetDir, -curLen);
          sh.cone.position.copy(sh.anchorTop).lerp(lowPt, 0.5);
          sh.cone.quaternion.setFromUnitVectors(upVec, targetDir);
          sh.cone.visible = (apFade > 0.015 && curLen > 0.25);
          if (typeof sh.cone.updateMatrixWorld === 'function') sh.cone.updateMatrixWorld();
        }
      }
    }

    // [Batch 4] Lightweight PMREM sky IBL: switch day/dusk/night pre-baked env + PBR wetness boost.
    const _ibl = global.HKSkyIBL || (HKRuntime && HKRuntime.skyIBL);
    if (_ibl && typeof _ibl.sync === 'function' && _scene) {
      try {
        const _wet = (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms && globalWeatherUniforms.uWetness)
          ? (Number(globalWeatherUniforms.uWetness.value) || 0)
          : (Number(_state.wetness) || 0);
        _ibl.sync(_scene, { nightK: ev.nightK, sunsetK: ev.sunsetK, wetness: _wet });
      } catch (_e) {}
    }

    // Environment snapshot publication is owned by render_loop._publishEnvironmentSnapshot()
    // so lighting is evaluated exactly once per frame.
    return ev;
  }

  function syncShadowToCamera(refs) {
    const kernel = HKRuntime.timeLightingKernel || global.HKTimeLightingKernel;
    if (!kernel || typeof kernel.fitShadowFrustum !== 'function' || !_lastShadowDir) return false;
    const r = refs || {};
    const T = r.THREE || _getTHREE();
    const _sun = r.sun !== undefined ? r.sun : (typeof sun !== 'undefined' ? sun : null);
    const _world = r.world !== undefined ? r.world : (typeof world !== 'undefined' ? world : null);
    const _cam = r.camera !== undefined ? r.camera : (typeof camera !== 'undefined' ? camera : null);
    const _ctrl = r.controls !== undefined ? r.controls : (typeof controls !== 'undefined' ? controls : null);
    const _renderer = r.renderer !== undefined ? r.renderer : (typeof renderer !== 'undefined' ? renderer : null);
    if (!_sun || !_world) return false;
    const worldBox = _resolveWorldBox(_world, T);
    if (!worldBox) return false;
    const viewFocus = _resolveViewFocus(_cam, _ctrl);
    const ok = !!kernel.fitShadowFrustum(_sun, worldBox, _lastShadowDir, undefined, viewFocus);
    if (ok && _renderer && _renderer.shadowMap) {
      _renderer.shadowMap.needsUpdate = true;
    }
    return ok;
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
    applyTimeLighting,
    tickNightSky,
    syncShadowToCamera,
    resolveViewFocus: _resolveViewFocus,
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
  const _qCfg0 = (global.HKQuality && typeof global.HKQuality.getConfig === 'function')
    ? global.HKQuality.getConfig() : null;
  let _maxActive = Math.max(1, Number((_qCfg0 && _qCfg0.maxActive)) || 8);
  let _shadowSpotLimit = Math.max(0, Number((_qCfg0 && _qCfg0.shadowSpotLimit)) || 2);
  if (_qCfg0 && _qCfg0.shadowSpotLimit === 0) _shadowSpotLimit = 0;
  const ENTER_DIST_SQ = 18.0 * 18.0;
  const EXIT_DIST_SQ = 22.0 * 22.0;
  const TAU_SEC = 0.25;

  const stats = {
    mode: isStudio ? 'studio' : 'world',
    initialized: false,
    maxActive: _maxActive,
    maxActiveBudget: _maxActive,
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
  const _poolByScene = new WeakMap();
  const POOL_POINTS = 6;
  const POOL_SPOTS = 2;
  const POOL_OPEN_SPOTS = 3;
  const _poolList = [];
  // [Batch 3] Per-tier visible pool slots: keep all 11 fixed pool objects in the scene
  // (zero structural churn / Q5 11-slot assertion) and toggle `.visible` to scale the
  // number of compiled lights (low 2P+0S+3OS=5, medium 4P+1S+3OS=8, high 6P+2S+3OS=11).
  let _visiblePoints = Math.max(0, Math.min(POOL_POINTS, Number(_qCfg0 && _qCfg0.visiblePoints != null ? _qCfg0.visiblePoints : POOL_POINTS)));
  let _visibleShadowSpots = Math.max(0, Math.min(POOL_SPOTS, Number(_qCfg0 && _qCfg0.visibleShadowSpots != null ? _qCfg0.visibleShadowSpots : POOL_SPOTS)));
  let _visibleOpenSpots = Math.max(0, Math.min(POOL_OPEN_SPOTS, Number(_qCfg0 && _qCfg0.visibleOpenSpots != null ? _qCfg0.visibleOpenSpots : POOL_OPEN_SPOTS)));
  let _records = [];
  let _activeScene = null;
  let _lastCollectAt = -Infinity;
  const _focus = TT ? new TT.Vector3() : { x: 0, y: 0, z: 0 };
  const _tmpTargetPos = TT ? new TT.Vector3() : { x: 0, y: 0, z: 0 };

  function _applyPoolVisibility(pool) {
    if (!pool) return;
    if (Array.isArray(pool.points)) {
      for (let i = 0; i < pool.points.length; i++) pool.points[i].visible = i < _visiblePoints;
    }
    if (Array.isArray(pool.spots)) {
      for (let i = 0; i < pool.spots.length; i++) {
        pool.spots[i].visible = i < _visibleShadowSpots;
        if (pool.spots[i].target) pool.spots[i].target.visible = i < _visibleShadowSpots;
      }
    }
    if (Array.isArray(pool.openSpots)) {
      for (let i = 0; i < pool.openSpots.length; i++) {
        pool.openSpots[i].visible = i < _visibleOpenSpots;
        if (pool.openSpots[i].target) pool.openSpots[i].target.visible = i < _visibleOpenSpots;
      }
    }
  }

  function _ensureLightPool(sc) {
    if (stats.mode !== 'world' || !sc || !TT || !TT.PointLight || !TT.SpotLight) return null;
    let pool = _poolByScene.get(sc);
    if (pool) return pool;
    const points = [];
    for (let i = 0; i < POOL_POINTS; i++) {
      const pl = new TT.PointLight(0xffffff, 0, 8, 2.0);
      pl.name = `__hk_pool_point_${i}`;
      pl.castShadow = false;
      pl.visible = i < _visiblePoints;
      pl.userData.__hkLightPoolSlot = true;
      sc.add(pl);
      points.push(pl);
    }
    const spots = [];
    for (let i = 0; i < POOL_SPOTS; i++) {
      const sl = new TT.SpotLight(0xffffff, 0, 14, Math.PI * 0.25, 0.5, 2.0);
      sl.name = `__hk_pool_spot_${i}`;
      // Class S 修复：2 槽带阴影池化 SpotLight 专供室内/贴墙灯具，杜绝招牌/壁灯穿透背面实墙
      sl.castShadow = true;
      if (sl.shadow) {
        if (sl.shadow.mapSize && typeof sl.shadow.mapSize.set === 'function') sl.shadow.mapSize.set(256, 256);
        if (sl.shadow.camera) { sl.shadow.camera.near = 0.08; sl.shadow.camera.far = 6.0; }
        sl.shadow.bias = -0.003;
        sl.shadow.normalBias = 0.02;
        sl.shadow.radius = 2;
        // Static wall/indoor lamps do not move every frame: cache their 256x256 shadow map
        // and only re-render when the slot's pose/range/active state actually changes.
        sl.shadow.autoUpdate = false;
        sl.shadow.needsUpdate = true;
      }
      sl.visible = i < _visibleShadowSpots;
      sl.userData.__hkLightPoolSlot = true;
      sl.userData.__hkShadowSig = '';
      sl.userData.__hkShadowActive = false;
      sl.userData.__hkShadowFrame = 0;
      sl.target.userData.__hkLightPoolSlot = true;
      sl.target.visible = sl.visible;
      sc.add(sl);
      sc.add(sl.target);
      spots.push(sl);
    }
    // 3 槽无阴影开阔户外池化 SpotLight（专供高杆公路路灯等开阔顶光，彻底消除 256x256 方形阴影视锥在路面切出矩形硬边！）
    const openSpots = [];
    for (let i = 0; i < POOL_OPEN_SPOTS; i++) {
      const osl = new TT.SpotLight(0xffffff, 0, 22, Math.PI * 0.42, 0.90, 1.5);
      osl.name = `__hk_pool_open_spot_${i}`;
      osl.castShadow = false;
      osl.visible = i < _visibleOpenSpots;
      osl.userData.__hkLightPoolSlot = true;
      osl.target.userData.__hkLightPoolSlot = true;
      osl.target.visible = osl.visible;
      sc.add(osl);
      sc.add(osl.target);
      openSpots.push(osl);
    }
    pool = { points, spots, openSpots };
    _poolByScene.set(sc, pool);
    _poolList.push(pool);
    return pool;
  }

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
      if (o.userData && o.userData.__hkLightPoolSlot) return;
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
    // Zero-Recompile Fixed GPU Light Pool (world mode):
    // Keep a constant pool of 4 PointLights + 2 SpotLights permanently visible=true and hide all
    // scattered source local lights permanently once on collection. Toggling light.visible per frame
    // changes Three.js #define NUM_POINT_LIGHTS/NUM_SPOT_LIGHTS and stalls D3D11 HLSL compilation for 5-8s!
    if (stats.mode === 'world' && _records.length > 0) {
      _ensureLightPool(sc);
      for (let i = 0; i < _records.length; i++) {
        const L = _records[i].light;
        if (!L) continue;
        if (L.castShadow) {
          if (L.userData) L.userData.__hkWantShadow = true;
          L.castShadow = false;
        }
        if (L.visible) L.visible = false;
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

    const focusUnderground = _focus.y < -0.5;
    const scoreSort = (a, b) => {
      const ra = _records[a], rb = _records[b];
      const basePa = (ra.light && ra.light.userData && Number(ra.light.userData.lightPriority)) || 0;
      const basePb = (rb.light && rb.light.userData && Number(rb.light.userData.lightPriority)) || 0;
      if (basePb !== basePa) return basePb - basePa;
      return ra.distSq - rb.distSq;
    };
    // Dual-pool guaranteed budget within _maxActive (quality tier controlled):
    // Surface lights (y >= -0.5) and underground cave/subway lights (y < -0.5) never starve each other,
    // even in isometric overview where OrbitControls target.y stays >= 0 while the cutaway is visible.
    const surfaceCands = [];
    const underCands = [];
    for (let k = 0; k < candidates.length; k++) {
      const idx = candidates[k];
      const r = _records[idx];
      if (r.pos && r.pos.y < -0.5) underCands.push(idx);
      else surfaceCands.push(idx);
    }
    surfaceCands.sort(scoreSort);
    underCands.sort(scoreSort);

    const remainSlots = Math.max(0, _maxActive - pinnedCount);
    const chosen = new Set();
    if (surfaceCands.length === 0) {
      for (let k = 0; k < Math.min(remainSlots, underCands.length); k++) chosen.add(underCands[k]);
    } else if (underCands.length === 0) {
      for (let k = 0; k < Math.min(remainSlots, surfaceCands.length); k++) chosen.add(surfaceCands[k]);
    } else {
      const targetUnder = focusUnderground
        ? Math.min(Math.max(2, Math.ceil(remainSlots * 0.65)), remainSlots)
        : Math.min(2, Math.floor(remainSlots * 0.35));
      const takeUnder = Math.min(targetUnder, underCands.length);
      const takeSurf = Math.min(remainSlots - takeUnder, surfaceCands.length);
      for (let k = 0; k < takeUnder; k++) chosen.add(underCands[k]);
      for (let k = 0; k < takeSurf; k++) chosen.add(surfaceCands[k]);
      // Spillover any unused slots to the other pool so all 6 slots remain available
      let uPtr = takeUnder, sPtr = takeSurf;
      while (chosen.size < remainSlots && (uPtr < underCands.length || sPtr < surfaceCands.length)) {
        if (focusUnderground && uPtr < underCands.length) chosen.add(underCands[uPtr++]);
        else if (sPtr < surfaceCands.length) chosen.add(surfaceCands[sPtr++]);
        else if (uPtr < underCands.length) chosen.add(underCands[uPtr++]);
      }
    }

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
      const fastFlicker = !!(rec.light && rec.light.userData && rec.light.userData.__hkFastFlicker);
      if (!isStudioHost && !fastFlicker) {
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
      if (nextI > 0.001) activeCount++;
    }

    if (activeCount > _maxActive) {
      let excess = activeCount - _maxActive;
      for (let i = _records.length - 1; i >= 0 && excess > 0; i--) {
        const rec = _records[i];
        if (!rec.isFlashlight && !chosen.has(i) && rec.light && rec.light.intensity > 0.001) {
          rec.light.intensity = 0;
          rec.lastApplied = 0;
          rec.weight = 0;
          excess--;
          activeCount--;
        }
      }
    }
    // Sync active lights into the fixed GPU light pool (zero runtime shader recompilation!)
    // Class V 修复：按优先级(降序) + 距焦点距离(升序)排布填槽，避免先遍历的地下/远端灯挤掉近景萤火虫/菌菇/招牌实光
    let poolAssignedActive = 0;
    if (stats.mode === 'world' && _activeScene) {
      const pool = _poolByScene.get(_activeScene) || _ensureLightPool(_activeScene);
      if (pool) {
        const poolOrder = [];
        for (let i = 0; i < _records.length; i++) {
          const rec = _records[i];
          if (rec && rec.light && rec.lastApplied > 0.001) poolOrder.push(rec);
        }
        poolOrder.sort((a, b) => {
          if (a.isFlashlight !== b.isFlashlight) return a.isFlashlight ? -1 : 1;
          const pa = (a.light && a.light.userData && Number(a.light.userData.lightPriority)) || 0;
          const pb = (b.light && b.light.userData && Number(b.light.userData.lightPriority)) || 0;
          if (pb !== pa) return pb - pa;
          return (a.distSq || 0) - (b.distSq || 0);
        });
        let pIdx = 0;
        let sIdx = 0;
        let osIdx = 0;
        let assignedCount = 0;
        const openPool = Array.isArray(pool.openSpots) ? pool.openSpots : [];
        const maxPts = Math.min(pool.points.length, _visiblePoints);
        const maxShadowSpots = Math.min(pool.spots.length, _visibleShadowSpots, _shadowSpotLimit);
        const maxOpenSpots = Math.min(openPool.length, _visibleOpenSpots);
        for (let i = 0; i < poolOrder.length; i++) {
          const rec = poolOrder[i];
          const L = rec.light;
          const isActive = rec.lastApplied > 0.001;
          if (L.isPointLight) {
            if (pIdx < maxPts) {
              const slot = pool.points[pIdx++];
              slot.position.set(rec.pos.x, rec.pos.y, rec.pos.z);
              slot.color.copy(L.color);
              slot.intensity = rec.lastApplied;
              slot.distance = L.distance;
              slot.decay = L.decay;
              if (isActive) assignedCount++;
            }
          } else if (L.isSpotLight) {
            const preferOpen = !!(L.userData && L.userData.noShadowPool);
            let slot = null;
            const shadowAllowed = sIdx < maxShadowSpots;
            const openAllowed = osIdx < maxOpenSpots;
            if (preferOpen) {
              if (openAllowed) slot = openPool[osIdx++];
              else if (shadowAllowed) slot = pool.spots[sIdx++];
            } else {
              if (shadowAllowed) slot = pool.spots[sIdx++];
              else if (openAllowed) slot = openPool[osIdx++];
            }
            if (slot) {
              slot.position.set(rec.pos.x, rec.pos.y, rec.pos.z);
              slot.color.copy(L.color);
              slot.intensity = rec.lastApplied;
              slot.distance = L.distance;
              slot.angle = L.angle;
              slot.penumbra = L.penumbra;
              slot.decay = L.decay;
              if (slot.castShadow && slot.shadow && slot.shadow.camera) {
                const wantFar = Math.max(1.5, (L.distance || 4.0) + 0.5);
                if (Math.abs(slot.shadow.camera.far - wantFar) > 0.2) {
                  slot.shadow.camera.far = wantFar;
                  if (typeof slot.shadow.camera.updateProjectionMatrix === 'function') slot.shadow.camera.updateProjectionMatrix();
                }
              }
              if (L.target && typeof L.target.getWorldPosition === 'function') {
                L.target.getWorldPosition(_tmpTargetPos);
                slot.target.position.copy(_tmpTargetPos);
                slot.target.updateMatrixWorld();
              }
              if (slot.castShadow && slot.shadow) {
                const _far = slot.shadow.camera ? Number(slot.shadow.camera.far) || 6 : 6;
                const _tp = slot.target ? slot.target.position : _tmpTargetPos;
                const _sig = `${rec.pos.x.toFixed(2)},${rec.pos.y.toFixed(2)},${rec.pos.z.toFixed(2)}|${_tp.x.toFixed(2)},${_tp.y.toFixed(2)},${_tp.z.toFixed(2)}|${(Number(L.angle) || 0).toFixed(3)}|${_far.toFixed(2)}`;
                const _sf = ((slot.userData.__hkShadowFrame || 0) + 1) | 0;
                slot.userData.__hkShadowFrame = _sf;
                if (!slot.userData.__hkShadowActive || slot.userData.__hkShadowSig !== _sig || (_sf % 90 === 0)) {
                  slot.shadow.needsUpdate = true;
                  slot.userData.__hkShadowSig = _sig;
                  slot.userData.__hkShadowActive = true;
                }
              }
              if (isActive) assignedCount++;
            }
          }
        }
        while (pIdx < pool.points.length) pool.points[pIdx++].intensity = 0;
        while (sIdx < pool.spots.length) {
          const unusedSpot = pool.spots[sIdx++];
          unusedSpot.intensity = 0;
          if (unusedSpot.userData) unusedSpot.userData.__hkShadowActive = false;
          if (unusedSpot.shadow) unusedSpot.shadow.needsUpdate = false;
        }
        while (osIdx < openPool.length) openPool[osIdx++].intensity = 0;
        poolAssignedActive = assignedCount;

        // [Phase 3/4] Feed top 6 active visible local lights into HKWaterSystem / wet-road & rain shaders!
        // Prioritize above-ground outdoor/surface lights first so underground cave lights never starve street reflections.
        if (global.HKWaterSystem && typeof global.HKWaterSystem.syncLights === 'function') {
          const surfaceLights = [];
          const otherLights = [];
          for (let i = 0; i < poolOrder.length; i++) {
            const rec = poolOrder[i];
            if (!rec || !rec.light || rec.lastApplied <= 0.01) continue;
            const c = rec.light.color;
            const item = {
              x: rec.pos.x, y: rec.pos.y, z: rec.pos.z,
              distance: rec.light.distance || 6.0,
              r: c ? c.r : 1.0, g: c ? c.g : 0.85, b: c ? c.b : 0.6,
              intensity: rec.lastApplied,
            };
            if (rec.pos.y > -0.35) surfaceLights.push(item);
            else otherLights.push(item);
          }
          const waterLights = surfaceLights.concat(otherLights).slice(0, 6);
          global.HKWaterSystem.syncLights(waterLights);
        }
      }
    }
    if (stats.mode === 'world' && _activeScene) {
      // Only lights that truly own a fixed GPU pool slot count as active.
      stats.activeCount = poolAssignedActive;
      stats.activeLocalLights = poolAssignedActive;
    } else {
      stats.activeCount = activeCount;
      stats.activeLocalLights = activeCount;
    }
    return stats;
  }

  function applyQualityConfig(cfg) {
    if (!cfg || typeof cfg !== 'object') return getStats();
    const nextMax = Math.max(1, Number(cfg.maxActive) || _maxActive);
    _maxActive = nextMax;
    if (cfg.shadowSpotLimit != null) _shadowSpotLimit = Math.max(0, Number(cfg.shadowSpotLimit) || 0);
    if (cfg.visiblePoints != null) _visiblePoints = Math.max(0, Math.min(POOL_POINTS, Number(cfg.visiblePoints) || 0));
    if (cfg.visibleShadowSpots != null) _visibleShadowSpots = Math.max(0, Math.min(POOL_SPOTS, Number(cfg.visibleShadowSpots) || 0));
    if (cfg.visibleOpenSpots != null) _visibleOpenSpots = Math.max(0, Math.min(POOL_OPEN_SPOTS, Number(cfg.visibleOpenSpots) || 0));
    for (let i = 0; i < _poolList.length; i++) _applyPoolVisibility(_poolList[i]);
    stats.maxActive = _maxActive;
    stats.maxActiveBudget = _maxActive;
    return getStats();
  }
  function setMaxActive(n, limit) {
    return applyQualityConfig({ maxActive: n, shadowSpotLimit: limit != null ? limit : _shadowSpotLimit });
  }

  function hasDirtySpotShadow(sc) {
    const targetScene = sc || _activeScene;
    const pool = targetScene ? _poolByScene.get(targetScene) : null;
    if (!pool || !Array.isArray(pool.spots)) return false;
    for (let i = 0; i < pool.spots.length; i++) {
      const sl = pool.spots[i];
      if (sl && sl.visible && sl.castShadow && sl.intensity > 0.001 && sl.shadow && sl.shadow.needsUpdate) {
        return true;
      }
    }
    return false;
  }

  function getStats() {
    return {
      mode: stats.mode,
      initialized: stats.initialized,
      maxActive: _maxActive,
      maxActiveBudget: _maxActive,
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
    applyQualityConfig,
    setMaxActive,
    hasDirtySpotShadow,
    resolveScene: _resolveScene,
  };
  global.HKLightBudgetGovernor = api;
  HKRuntime.lightGovernor = api;
})(typeof window !== 'undefined' ? window : globalThis);
