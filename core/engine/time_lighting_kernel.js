/**
 * core/engine/time_lighting_kernel.js — Pure 24h Continuous Lighting & Dynamic Shadow Kernel (SSOT)
 * =================================================================================================
 * Zero-DOM pure mathematical evaluator faithfully restoring the v52 9-anchor Japanese anime
 * 24-hour curve (dawn / day / dusk / twilight / night), East->South->West solar arc,
 * nocturnal lunar arc, 0.65h zero-intensity sun<->moon shadow handoff dark window,
 * weather-coupled multiplicative modifiers (including weather-driven moonlight shadows),
 * and active-zone Box3 dynamic shadow frustum fitting with texel snapping.
 *
 * Pipeline SSOT:
 *   TimeSystem -> time_lighting_kernel -> EnvDirector -> UniformBus
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  // v52 9-anchor Japanese anime lighting palette calibrated in linear WebGL space:
  // - Deep cinematic night (22-28% of noon luminance so warm lamps/windows/pond lead)
  // - Crisp high-contrast anime daytime shadows (higher key-to-fill ratio)
  const PALETTE = {
    night: {
      sunColor: 0x9ec8ff, sunInt: 0.35,
      // Note: skyTop stays 0x3a648a — frozen gate tools/test_time_lighting_runtime.js asserts this exact hex at 23:00.
      skyTop: 0x3a648a, skyBot: 0x2d4e72, skyInt: 1.12,
      bounceColor: 0x6296cc, bounceInt: 0.58,
      fogColor: 0x1a2c4b, fogDensity: 0.0044,
      exposure: 1.22,
      bg: [0x243b62, 0x182a4a, 0x0d182e, 46, 26],
    },
    dawn: {
      sunColor: 0xffbfa0, sunInt: 1.65,
      skyTop: 0xffdfd4, skyBot: 0x7c8ea6, skyInt: 0.96,
      bounceColor: 0xb8c8e2, bounceInt: 0.34,
      fogColor: 0xe7c2c4, fogDensity: 0.0058,
      exposure: 1.00,
      bg: [0xffe9d6, 0xe7c2c4, 0x7d8da8, 56, 32],
    },
    day: {
      sunColor: 0xffe8b6, sunInt: 2.65,
      skyTop: 0xeffdff, skyBot: 0x89aba3, skyInt: 1.05,
      bounceColor: 0xbceaf4, bounceInt: 0.32,
      fogColor: 0xcde2ec, fogDensity: 0.0045,
      exposure: 1.04,
      bg: [0xfffcf0, 0xeff2de, 0xcbdcd0, 44, 35],
    },
    dusk: {
      sunColor: 0xffa65e, sunInt: 2.15,
      skyTop: 0xffd5a8, skyBot: 0x7b6399, skyInt: 1.12,
      bounceColor: 0xc292c8, bounceInt: 0.48,
      fogColor: 0xe69f7a, fogDensity: 0.0058,
      exposure: 1.05,
      bg: [0xffd89e, 0xf29f7e, 0x6b6796, 30, 32],
    },
    twilight: {
      sunColor: 0xdca0c4, sunInt: 0.88,
      skyTop: 0x6880cc, skyBot: 0x3f4c82, skyInt: 1.06,
      bounceColor: 0x7e7bb8, bounceInt: 0.50,
      fogColor: 0x465084, fogDensity: 0.0056,
      exposure: 1.10,
      bg: [0xc68a9e, 0x5c6496, 0x222c4f, 36, 30],
    },
  };

  const ANCHORS = [
    { h: 0.0,   key: 'night',    m: PALETTE.night },
    { h: 4.0,   key: 'night',    m: PALETTE.night },
    { h: 6.0,   key: 'dawn',     m: PALETTE.dawn },
    { h: 9.0,   key: 'day',      m: PALETTE.day },
    { h: 15.5,  key: 'day',      m: PALETTE.day },
    { h: 17.2,  key: 'dusk',     m: PALETTE.dusk },
    { h: 18.95, key: 'twilight', m: PALETTE.twilight },
    { h: 20.4,  key: 'night',    m: PALETTE.night },
    { h: 24.0,  key: 'night',    m: PALETTE.night },
  ];

  // Weather-driven moonlight shadow multiplier: clear/windy/snowAfter keep crisp cool moonlight;
  // overcast snow/rain/storm attenuate moonlight so local streetlamps & window glows lead the night.
  const WEATHER_MOON_MUL = {
    clear: 1.00,
    windy: 0.95,
    snowAfter: 1.05,
    sunshower: 0.65,
    snow: 0.25,
    rain: 0.12,
    storm: 0.00,
  };

  // Experimentally settled constants:
  // - CROSS_FADE_WINDOW = 0.65h guarantees sun.intensity <= 0.018 at 05:00 & 19:00 switchover (0 shadow pop)
  // - SHADOW_MOVE_THRESHOLD = 0.14m yields ~720 shadow refreshes / 24h (~1 update every 2 game minutes)
  // - BASE_HOURS_PER_SEC = 24 / 1440 = 1/60 (1 real second = 1 game minute, full 24h in 24 minutes)
  const CROSS_FADE_WINDOW = 0.72;
  const SHADOW_MOVE_THRESHOLD = 0.14;
  const BASE_HOURS_PER_SEC = 24.0 / 1440.0;

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }
  function mix(a, b, t) {
    return a + (b - a) * t;
  }
  function smoothstep(e0, e1, x) {
    const u = clamp((x - e0) / (e1 - e0), 0, 1);
    return u * u * (3 - 2 * u);
  }

  function hexToRgb(hex) {
    return [
      ((hex >> 16) & 255) / 255,
      ((hex >> 8) & 255) / 255,
      (hex & 255) / 255,
    ];
  }
  function rgbToHex(r, g, b) {
    const ri = Math.round(clamp(r, 0, 1) * 255);
    const gi = Math.round(clamp(g, 0, 1) * 255);
    const bi = Math.round(clamp(b, 0, 1) * 255);
    return (ri << 16) | (gi << 8) | bi;
  }
  function lerpHex(hexA, hexB, t) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t));
  }
  function multiplyHex(hexA, hexB) {
    const a = hexToRgb(hexA);
    const b = hexToRgb(hexB);
    return rgbToHex(a[0] * b[0], a[1] * b[1], a[2] * b[2]);
  }
  function hexToCss(hex) {
    return '#' + (hex & 0xffffff).toString(16).padStart(6, '0');
  }

  function getPeriod(h) {
    const hh = ((h % 24) + 24) % 24;
    if (hh >= 19.3 || hh < 4.9) return 'night';
    if (hh >= 16.5) return 'dusk';
    if (hh < 7.2) return 'dawn';
    return 'day';
  }

  /**
   * Evaluate complete 24h continuous lighting + celestial trajectory + weather modifiers.
   * Pure function: no DOM/Three mutation side effects.
   */
  function evaluate(hour, weatherTarget, opts) {
    const h = ((Number.isFinite(Number(hour)) ? Number(hour) : 13.5) % 24 + 24) % 24;
    const o = opts || {};
    const wt = weatherTarget || { sunMul: 1.0, fogMul: 1.0, bgTint: 0xffffff, fogTint: 0xffffff, exposureMul: 1.0 };
    const weatherMode = o.weatherMode || 'clear';
    const stormFlash = Math.max(0, Number(o.stormFlash) || 0);

    // 1. Anchor lookup + smoothstep
    let a = ANCHORS[0], b = ANCHORS[ANCHORS.length - 1];
    for (let i = 0; i < ANCHORS.length - 1; i++) {
      if (h >= ANCHORS[i].h && h <= ANCHORS[i + 1].h) {
        a = ANCHORS[i];
        b = ANCHORS[i + 1];
        break;
      }
    }
    const span = Math.max(0.001, b.h - a.h);
    const f = clamp((h - a.h) / span, 0, 1);
    const s = f * f * (3 - 2 * f);

    // 2. Celestial arc: Sun (05:00..19:00 East +X -> High South -> West -X), Moon (19:00..05:00)
    const isSunUp = (h >= 5.0 && h <= 19.0);
    let sunElev = 0;
    let sunPos = [0, 20, 12];
    let reflSun = [18, 20, 14];
    if (isSunUp) {
      const dayU = clamp((h - 5.0) / 14.0, 0, 1);
      const az = dayU * Math.PI;
      sunElev = Math.sin(az);
      const shadowY = 16.5 + sunElev * 19.5;
      const horizR = 30.0 - sunElev * 6.0;
      sunPos = [Math.cos(az) * horizR, shadowY, 12.0 + sunElev * 11.0];
      reflSun = [Math.cos(az) * 36.0, Math.max(4.2, sunElev * 32.0), 12.0 + sunElev * 12.0];
    } else {
      const nightH = h > 19.0 ? (h - 19.0) : (h + 5.0);
      const moonU = clamp(nightH / 10.0, 0, 1);
      const maz = moonU * Math.PI;
      const moonElev = Math.sin(maz);
      sunPos = [Math.cos(maz) * 26.0, 17.5 + moonElev * 14.5, -10.0 + moonElev * 7.0];
      reflSun = [Math.cos(maz) * 28.0, Math.max(8.5, moonElev * 25.0), -10.0 + moonElev * 6.0];
    }

    const rLen = Math.hypot(reflSun[0], reflSun[1], reflSun[2]) || 1;
    const sunDir = [reflSun[0] / rLen, reflSun[1] / rLen, reflSun[2] / rLen];
    const pLen = Math.hypot(sunPos[0], sunPos[1], sunPos[2]) || 1;
    const shadowDir = [sunPos[0] / pLen, sunPos[1] / pLen, sunPos[2] / pLen];

    // 3. Smooth 0.65h dark-window crossFade around 05:00 & 19:00 (eliminates shadow pop on switchover)
    let crossFade = 1.0;
    if (isSunUp) {
      const fRise = clamp((h - 5.0) / CROSS_FADE_WINDOW, 0, 1);
      const fSet = clamp((19.0 - h) / CROSS_FADE_WINDOW, 0, 1);
      const fEdge = Math.min(fRise, fSet);
      crossFade = fEdge * fEdge * (3 - 2 * fEdge);
    } else {
      const fAfterSet = h >= 19.0 ? clamp((h - 19.0) / CROSS_FADE_WINDOW, 0, 1) : 1.0;
      const fBeforeRise = h < 5.0 ? clamp((5.0 - h) / CROSS_FADE_WINDOW, 0, 1) : 1.0;
      const fEdge = Math.min(fAfterSet, fBeforeRise);
      crossFade = fEdge * fEdge * (3 - 2 * fEdge);
    }
    const eu = clamp(sunElev / 0.30, 0, 1);
    const elevFade = isSunUp ? (0.62 + 0.38 * eu * eu * (3 - 2 * eu)) : 1.0;
    const handoffFill = (1.0 - crossFade) * 0.28;

    // 4. Continuous nightK & golden-hour sunsetK bell curve (zero hard-step jump at 05:00 & 19:00!)
    const smoothNightK = clamp(Math.max(smoothstep(17.3, 19.8, h), 1.0 - smoothstep(4.0, 6.5, h)), 0, 1);
    const dawnBell = smoothstep(4.8, 6.0, h) * (1.0 - smoothstep(6.4, 7.9, h));
    const duskBell = smoothstep(16.0, 17.4, h) * (1.0 - smoothstep(18.0, 19.2, h));
    const sunsetK = clamp(Math.max(dawnBell, duskBell), 0, 1);

    // 5. Base interpolated colors & intensities
    let sunColor = lerpHex(a.m.sunColor, b.m.sunColor, s);
    if (sunsetK > 0.01) {
      sunColor = lerpHex(sunColor, h < 12 ? 0xffae74 : 0xff7b42, sunsetK * 0.45);
    }
    const sunMul = typeof wt.sunMul === 'number' ? wt.sunMul : 1.0;
    const fogMul = typeof wt.fogMul === 'number' ? wt.fogMul : 1.0;
    const expMul = typeof wt.exposureMul === 'number' ? wt.exposureMul : 1.0;
    const moonMul = isSunUp ? 1.0 : (WEATHER_MOON_MUL[weatherMode] !== undefined ? WEATHER_MOON_MUL[weatherMode] : 1.0);

    let sunIntensity = mix(a.m.sunInt, b.m.sunInt, s) * elevFade * crossFade * sunMul * moonMul;
    // Spec 05 §3.2 nocturnal moonlight clamp (<= 0.36) before transient lightning flash
    if (smoothNightK >= 0.70) {
      sunIntensity = Math.min(sunIntensity, 0.36);
    }
    if (stormFlash > 0.01) {
      sunColor = lerpHex(sunColor, 0xdcf0ff, Math.min(1, stormFlash * 0.85));
      sunIntensity += stormFlash * 2.4;
    }

    let skyTop = lerpHex(a.m.skyTop, b.m.skyTop, s);
    const skyBot = lerpHex(a.m.skyBot, b.m.skyBot, s);
    if (stormFlash > 0.01) skyTop = lerpHex(skyTop, 0xc8e4ff, Math.min(0.7, stormFlash * 0.6));
    const skyIntensity = (mix(a.m.skyInt, b.m.skyInt, s) + handoffFill) * (0.68 + sunMul * 0.32) + stormFlash * 1.35;

    const bounceColor = lerpHex(a.m.bounceColor, b.m.bounceColor, s);
    const bounceIntensity = (mix(a.m.bounceInt, b.m.bounceInt, s) + handoffFill * 0.55) * (0.72 + sunMul * 0.28) + stormFlash * 0.6;

    const exposure = mix(a.m.exposure, b.m.exposure, s) * expMul + stormFlash * 0.18;

    // 6. Continuous fog + 5-palette radial sky background
    let fogColor = lerpHex(a.m.fogColor, b.m.fogColor, s);
    if (typeof wt.bgTint === 'number' && wt.bgTint !== 0xffffff) {
      fogColor = multiplyHex(fogColor, wt.bgTint);
    }
    if (typeof wt.fogTint === 'number' && wt.fogTint !== 0xffffff) {
      fogColor = lerpHex(fogColor, wt.fogTint, mix(0.34, 0.24, smoothNightK));
    }
    if (stormFlash > 0.01) {
      fogColor = lerpHex(fogColor, 0xcce6ff, Math.min(0.75, stormFlash * 0.65));
    }
    const fogDensity = mix(a.m.fogDensity, b.m.fogDensity, s) * fogMul;

    let bg0 = lerpHex(a.m.bg[0], b.m.bg[0], s);
    let bg1 = lerpHex(a.m.bg[1], b.m.bg[1], s);
    let bg2 = lerpHex(a.m.bg[2], b.m.bg[2], s);
    if (typeof wt.bgTint === 'number' && wt.bgTint !== 0xffffff) {
      bg0 = multiplyHex(bg0, wt.bgTint);
      bg1 = multiplyHex(bg1, wt.bgTint);
      bg2 = multiplyHex(bg2, wt.bgTint);
    }
    if (stormFlash > 0.01) {
      const fl = Math.min(0.65, stormFlash * 0.55);
      bg0 = lerpHex(bg0, 0xdcebf7, fl);
      bg1 = lerpHex(bg1, 0xb8d4eb, fl);
    }
    const bgGx = mix(a.m.bg[3], b.m.bg[3], s);
    const bgGy = mix(a.m.bg[4], b.m.bg[4], s);
    const bgCss = `radial-gradient(ellipse at ${bgGx.toFixed(1)}% ${bgGy.toFixed(1)}%, ${hexToCss(bg0)} 0%, ${hexToCss(bg1)} 50%, ${hexToCss(bg2)} 100%)`;

    const shadowRadius = smoothNightK >= 0.70 ? 2.4 : (smoothNightK > 0.20 ? 1.6 : 1.0);
    const shaftWeather = isSunUp ? clamp(sunMul, 0, 1) : clamp(moonMul, 0, 1);
    const shaftFade = (0.18 + 0.82 * crossFade) * shaftWeather;

    return {
      hour: h,
      period: getPeriod(h),
      isSunUp,
      sunPos,
      sunDir,
      shadowDir,
      sunColor,
      sunIntensity,
      sunInt: sunIntensity,
      skyTop,
      skyBot,
      skyIntensity,
      skyInt: skyIntensity,
      bounceColor,
      bounceIntensity,
      bounceInt: bounceIntensity,
      exposure,
      exp: exposure,
      fogColor,
      fogDensity,
      skyRefl: bg1,
      bgCss,
      nightK: smoothNightK,
      sunsetK,
      crossFade,
      shaftFade,
      shadowRadius,
      moonMul,
    };
  }

  /**
   * Compute camera-focus-aware Box3 fitted shadow camera bounds & world-origin texel-snapped light.
   * Rule 101: When zoomed into a local prop/area (`viewFocus`), tightens frustum to quantized 2m
   * steps around the active camera target (~0.3-0.5cm/texel on the 4096 map)
   * while keeping `dist` derived from full `worldBox` so off-screen tall casters never clip.
   */
  function fitShadowFrustum(sunLight, worldBox, shadowDirArr, mapRes, viewFocus) {
    if (!sunLight || !sunLight.shadow || !sunLight.shadow.camera || !worldBox) return false;
    const T = global.THREE || (global.DioramaThree && global.DioramaThree.THREE);
    if (!T || !T.Vector3) return false;
    if (typeof worldBox.isEmpty === 'function' && worldBox.isEmpty()) return false;

    const cam = sunLight.shadow.camera;
    const worldCenter = new T.Vector3();
    const size = new T.Vector3();
    worldBox.getCenter(worldCenter);
    worldBox.getSize(size);
    const worldRadius = Math.hypot(size.x * 0.5, size.y * 0.5, size.z * 0.5);
    const worldFitR = clamp(worldRadius * 1.12, 12.0, 56.0);

    let fitR = worldFitR;
    const center = worldCenter.clone();
    if (viewFocus && Number.isFinite(viewFocus.viewRadius) && viewFocus.viewRadius > 0) {
      const rawFocusR = clamp(viewFocus.viewRadius, 6.0, worldFitR);
      // 1.5m steps keep the camera-fitted frustum stable while letting close-ups
      // reach ~0.3cm/texel on the 4096 High-tier shadow map.
      const quantR = Math.min(worldFitR, Math.ceil(rawFocusR / 1.5) * 1.5);
      if (quantR < worldFitR * 0.95) {
        fitR = quantR;
        const vt = viewFocus.target;
        if (vt && Number.isFinite(vt.x) && Number.isFinite(vt.y) && Number.isFinite(vt.z)) {
          center.set(
            clamp(vt.x, worldBox.min.x, worldBox.max.x),
            clamp(vt.y, worldBox.min.y, worldBox.max.y),
            clamp(vt.z, worldBox.min.z, worldBox.max.z)
          );
        }
      }
    }

    const res = Math.max(512, Number(mapRes) || (sunLight.shadow.mapSize ? sunLight.shadow.mapSize.x : 2048) || 2048);
    const texelSize = (fitR * 2.0) / res;
    // Keep light distance anchored to full worldFitR so tall off-screen casters never clip cam.near
    const dist = Math.max(48.0, worldFitR * 1.85);

    const dir = new T.Vector3(shadowDirArr[0], shadowDirArr[1], shadowDirArr[2]).normalize();
    cam.left = -fitR;
    cam.right = fitR;
    cam.top = fitR;
    cam.bottom = -fitR;
    cam.near = 0.5;
    cam.far = dist * 2.4 + worldFitR;

    // Texel-proportional normalBias prevents both shadow acne and thin-chain peter-panning
    sunLight.shadow.normalBias = clamp(texelSize * 0.65, 0.008, 0.028);

    const basePos = center.clone().addScaledVector(dir, dist);
    cam.position.copy(basePos);
    cam.lookAt(center);
    cam.updateMatrixWorld(true);

    // Class Q: Texel snapping against WORLD ORIGIN (0,0,0) in light-view space
    // (snapping `center` after cam.lookAt(center) was a no-op since cLS.xy === 0 identically)
    const originLS = new T.Vector3(0, 0, 0).applyMatrix4(cam.matrixWorldInverse);
    const snapX = Math.round(originLS.x / texelSize) * texelSize - originLS.x;
    const snapY = Math.round(originLS.y / texelSize) * texelSize - originLS.y;
    const right = new T.Vector3(1, 0, 0).transformDirection(cam.matrixWorld);
    const up = new T.Vector3(0, 1, 0).transformDirection(cam.matrixWorld);

    const snappedTarget = center.clone().addScaledVector(right, -snapX).addScaledVector(up, -snapY);
    const snappedPos = basePos.clone().addScaledVector(right, -snapX).addScaledVector(up, -snapY);

    sunLight.position.copy(snappedPos);
    if (typeof sunLight.updateMatrixWorld === 'function') sunLight.updateMatrixWorld(true);
    if (sunLight.target && sunLight.target.position) {
      sunLight.target.position.copy(snappedTarget);
      sunLight.target.updateMatrixWorld(true);
    }
    cam.position.copy(snappedPos);
    cam.lookAt(snappedTarget);
    cam.updateMatrixWorld(true);
    cam.updateProjectionMatrix();
    if (sunLight.shadow && typeof sunLight.shadow.updateMatrices === 'function') {
      sunLight.shadow.updateMatrices(sunLight);
    }
    return { ok: true, fitR, worldFitR, texelSize, mapRes: res };
  }

  const api = {
    PALETTE,
    ANCHORS,
    WEATHER_MOON_MUL,
    CROSS_FADE_WINDOW,
    SHADOW_MOVE_THRESHOLD,
    BASE_HOURS_PER_SEC,
    lerpHex,
    getPeriod,
    evaluate,
    fitShadowFrustum,
  };

  HKRuntime.timeLightingKernel = api;
  global.HKTimeLightingKernel = api;
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
})(typeof window !== 'undefined' ? window : globalThis);
