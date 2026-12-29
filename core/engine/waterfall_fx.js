/**
 * core/engine/waterfall_fx.js — HKWaterfallFX v1.0
 * =============================================================================
 * Unified 3D stylized waterfall / outfall system (two draw calls per zone rig):
 *   DrawCall 1: instanced closed-lens gravity curtain (parabolic ballistic sheet,
 *               double-layer Voronoi/flow ribs, 4-step anime bands, Fresnel thickness,
 *               back/front-face core split, bottom dissolve, 8-slot obstacle SDF clipping).
 *   DrawCall 2: single instanced 3D foam-bubble pool (ballistic splash / submerged
 *               upwelling, pool-surface clamp, obstacle SDF deflection, 3D-noise dissolve).
 * Zero new lights / cameras / render targets. Feeds outfall + intake records into
 * HKWaterSystem.setFallField(zoneId, records) on every tick.
 *
 * Exposes window.HKWaterfallFX + window.HKRuntime.waterfallFX.
 */
(function installHKWaterfallFX(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  if (global.HKWaterfallFX && global.HKWaterfallFX.__hkWaterfallFX) {
    HKRuntime.waterfallFX = global.HKWaterfallFX;
    return;
  }

  function _getTHREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  const MAX_OUTFALLS = 16;
  const MAX_OBS = 8;
  const MAX_BUBBLES = 512;
  const _rigs = new Map();

  function _clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function _tierToBubbles(tier) {
    if (tier === 'low') return 128;
    if (tier === 'medium') return 320;
    return 512;
  }
  function _readBubbleLimit() {
    try {
      const q = global.HKQuality;
      if (q && typeof q.getTier === 'function') return _tierToBubbles(q.getTier());
    } catch (_e) {}
    return 512;
  }
  function _parseState(v) {
    if (typeof v === 'string') {
      const s = v.toLowerCase();
      if (s === 'dry' || s === 'off' || s === 'idle') return 0;
      if (s === 'submerged' || s === 'flooded' || s === 'intake') return 2;
      return 1;
    }
    const n = Number(v);
    if (!Number.isFinite(n)) return 1;
    return n < 0.5 ? 0 : (n < 1.5 ? 1 : 2);
  }
  function _parseType(v) {
    if (typeof v === 'string') return /pipe|culvert|drain|intake/i.test(v) ? 1 : 0;
    return Number(v) >= 0.5 ? 1 : 0;
  }
  function _parseLip(v) {
    if (Array.isArray(v)) return [Number(v[0]) || 0, Number(v[1]) || 0, Number(v[2]) || 0];
    if (v && typeof v === 'object') return [Number(v.x) || 0, Number(v.y) || 0, Number(v.z) || 0];
    return [0, 0, 0];
  }
  function _parseDir(v) {
    let x = 1, y = 0, z = 0;
    if (Array.isArray(v)) {
      if (v.length >= 3) {
        x = Number(v[0]); y = Number(v[1]); z = Number(v[2]);
      } else {
        x = Number(v[0]); y = 0; z = Number(v[1]);
      }
    } else if (v && typeof v === 'object') {
      x = Number(v.x); y = Number(v.y); z = Number(v.z);
    } else {
      return [1, 0, 0];
    }
    x = Number.isFinite(x) ? x : 0;
    y = Number.isFinite(y) ? y : 0;
    z = Number.isFinite(z) ? z : 0;
    if (x * x + y * y + z * z < 1e-10) return [1, 0, 0];
    return [x, y, z];
  }
  function _makeAttr(T, array, itemSize) {
    const attr = new T.InstancedBufferAttribute(array, itemSize);
    if (T.DynamicDrawUsage !== undefined && typeof attr.setUsage === 'function') attr.setUsage(T.DynamicDrawUsage);
    return attr;
  }

  // ---------------------------------------------------------------------------
  // DrawCall 1 — dual-shell instanced Plan A (RiME / Ghibli) waterfall veil
  //   position.x = 0.0 (inner glassy turquoise core) | 1.0 (outer silky whitewater veil)
  // ---------------------------------------------------------------------------
  const CURTAIN_VERT = `
    attribute vec3 aCross;
    attribute vec4 iOutA; // lip.xyz, width
    attribute vec4 iOutB; // dir.xyz, exitSpeed
    attribute vec4 iOutC; // thickness, waterY, flow, seed
    attribute vec4 iOutD; // type, state, 0, 0
    uniform float uTime;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vT;
    varying float vAngle;
    varying float vFallDist;
    varying float vSeed;
    varying float vFlow;
    varying float vType;
    varying float vState;
    varying float vShell;

    void main() {
      vec3 iLip = iOutA.xyz;
      float iWidth = iOutA.w;
      vec3 iDir = iOutB.xyz;
      float iExitSpeed = iOutB.w;
      float iThickness = iOutC.x;
      float iWaterY = iOutC.y;
      float iFlow = iOutC.z;
      float iSeed = iOutC.w;
      float iType = iOutD.x;
      float iState = iOutD.y;
      float hkShell = position.x;
      vec3 hkDir = normalize(iDir + vec3(0.0, 0.0, 0.0001));
      vec3 hkSide = vec3(-hkDir.z, 0.0, hkDir.x);
      float hkSideLen = length(hkSide);
      if (hkSideLen > 0.0001) hkSide /= hkSideLen;
      else hkSide = vec3(1.0, 0.0, 0.0);
      float hkG = 9.81;
      float hkFlow = clamp(iFlow, 0.0, 1.0);
      float hkV0 = max(iExitSpeed, 0.05) * mix(0.55, 1.0, hkFlow);
      float hkVy = hkDir.y * hkV0;
      float hkH = max(iLip.y - iWaterY + 0.36, 0.08);
      float hkDisc = hkVy * hkVy + 2.0 * hkG * hkH;
      float hkTEnd = (hkVy + sqrt(max(hkDisc, 0.0001))) / hkG;
      hkTEnd = clamp(hkTEnd, 0.06, 4.0);
      float hkT = clamp(aCross.z, 0.0, 1.0);
      float hkTime = hkT * hkTEnd;
      vec3 hkCenter = iLip + hkDir * (hkV0 * hkTime) + vec3(0.0, -0.5 * hkG * hkTime * hkTime, 0.0);
      float hkSpill = 1.0 - clamp(iType, 0.0, 1.0);
      float hkLipFlat = smoothstep(0.0, 0.14, hkT);
      float hkSpread = 1.0 + mix(0.24, 0.13, hkSpill) * hkT * hkFlow;
      float hkThin = mix(1.0, mix(0.55, 0.72, hkSpill), hkT);
      // Spillway: tuck lip flat into the concrete sluice weir; inner core + outer silky veil offset (+0.05m)
      float hkCrossY = mix(aCross.y * iThickness * 0.5 * hkThin, aCross.y * iThickness * 0.40 * mix(0.32, 1.0, hkLipFlat), hkSpill);
      float hkCrown = hkSpill * (1.0 - aCross.x * aCross.x) * 0.06 * hkLipFlat;
      // Gentle WPO breathing displacement on outer veil for organic Ghibli life
      float hkBreath = sin(hkT * 6.8 - uTime * 3.6 + iSeed * 9.0 + aCross.x * 2.4) * (0.014 + 0.022 * hkShell) * hkT;
      float hkFlutter = sin(hkT * 9.0 - uTime * 4.2 + iSeed * 7.0) * 0.009 * hkT;
      float hkShellPush = hkShell * mix(0.022, 0.052, hkSpill) * mix(0.35, 1.0, hkLipFlat);
      vec3 hkN = hkSide * (aCross.x / max(iWidth, 0.03)) + hkDir * (aCross.y / max(iThickness, 0.015));
      if (length(hkN) < 0.00001) hkN = hkDir;
      vec3 hkNUnit = normalize(hkN);
      vec3 hkOffset = hkSide * (aCross.x * iWidth * 0.5 * hkSpread + hkFlutter)
                    + hkDir * (hkCrossY + hkCrown + hkBreath)
                    + hkNUnit * hkShellPush;
      vec3 hkPos = hkCenter + hkOffset;
      vec4 hkWorld = modelMatrix * vec4(hkPos, 1.0);
      vWorldPos = hkWorld.xyz;
      vNormalW = normalize(mat3(modelMatrix) * hkNUnit);
      vT = hkT;
      vAngle = mix(aCross.x, atan(aCross.y, aCross.x), clamp(iType, 0.0, 1.0));
      vFallDist = length(hkCenter - iLip);
      vSeed = iSeed;
      vFlow = hkFlow;
      vType = iType;
      vState = iState;
      vShell = hkShell;
      vec4 hkClip = projectionMatrix * viewMatrix * hkWorld;
      if (iState < 0.5 || iState > 1.5) hkClip = vec4(2.0, 2.0, 2.0, 1.0);
      gl_Position = hkClip;
    }
  `;

  const CURTAIN_FRAG = `
    uniform float uTime, uNightK, uSunsetK;
    uniform sampler2D uNorioFoam;
    uniform sampler2D uNorioNoisePack;
    uniform float uHasNorioTex;
    uniform vec4 uObsA[8];
    uniform vec4 uObsB[8];
    uniform float uObsCount;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying float vT;
    varying float vAngle;
    varying float vFallDist;
    varying float vSeed;
    varying float vFlow;
    varying float vType;
    varying float vState;
    varying float vShell;

    float hkVHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float hkVNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hkVHash(i), hkVHash(i + vec2(1.0, 0.0)), u.x),
                 mix(hkVHash(i + vec2(0.0, 1.0)), hkVHash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    float hkFallFoamSample(vec2 uv) {
      float res = 0.0;
      if (uHasNorioTex > 0.5) {
        res = texture2D(uNorioFoam, uv).r;
      } else {
        res = hkVNoise(uv * 8.0) * 0.65 + hkVNoise(uv * 17.0) * 0.35;
      }
      return res;
    }
    float hkFallWarpSample(vec2 uv) {
      float res = 0.5;
      if (uHasNorioTex > 0.5) {
        res = texture2D(uNorioNoisePack, uv).r;
      } else {
        res = hkVNoise(uv * 5.0);
      }
      return res;
    }

    void main() {
      for (int i = 0; i < 8; i++) {
        if (float(i) >= uObsCount) break;
        vec4 oa = uObsA[i];
        vec4 ob = uObsB[i];
        if (vWorldPos.y >= oa.w && vWorldPos.y <= ob.x) {
          float hkObsD = length(vWorldPos.xz - oa.xy) - oa.z;
          if (hkObsD < 0.0) discard;
        }
      }
      vec3 hkN = normalize(vNormalW);
      vec3 hkV = normalize(cameraPosition - vWorldPos);
      float hkFres = pow(1.0 - clamp(abs(dot(hkN, hkV)), 0.0, 1.0), 2.1);
      float hkSpd = mix(1.05, 0.72, vType) + vFlow * 0.45;
      float hkNight = clamp(uNightK, 0.0, 1.0);
      float hkSunset = clamp(uSunsetK, 0.0, 1.0) * 0.34;
      float hkTopFeather = smoothstep(0.0, 0.065, vT);
      float hkSideAO = 1.0 - (1.0 - vType) * smoothstep(0.68, 1.0, abs(vAngle)) * 0.28;

      // Warp UVs using real norio noise1.png (uNorioNoisePack.r) for silky Ghibli ribbon streaks
      float hkLatScale = mix(1.45, 0.58, vType);
      float hkWarp = (hkFallWarpSample(vec2(vAngle * 0.42 + vSeed, vFallDist * 0.16 - uTime * 0.34)) - 0.5) * 0.12;
      vec2 hkUvA = vec2(vAngle * hkLatScale + hkWarp + vSeed * 0.71, vFallDist * 0.14 - uTime * hkSpd * 0.62);
      vec2 hkUvB = vec2(vAngle * hkLatScale * 2.05 - hkWarp * 1.1 - vSeed * 0.43, vFallDist * 0.24 - uTime * hkSpd);
      float hkRibA = hkFallFoamSample(hkUvA);
      float hkRibB = hkFallFoamSample(hkUvB);

      // Luminous norio tropical turquoise palette (day) -> calm moonlit slate-teal (night)
      vec3 hkDeepC = mix(vec3(0.05, 0.42, 0.56), vec3(0.015, 0.06, 0.12), hkNight);
      vec3 hkMidC  = mix(vec3(0.18, 0.76, 0.84), vec3(0.04, 0.12, 0.20), hkNight);
      vec3 hkSSS   = mix(vec3(0.42, 0.94, 0.90), vec3(0.08, 0.19, 0.28), hkNight);
      vec3 hkFoamC = mix(vec3(0.95, 0.99, 1.0),  vec3(0.16, 0.26, 0.36), hkNight);
      hkMidC  = mix(hkMidC,  hkMidC  * vec3(1.06, 0.94, 0.82), hkSunset);
      hkFoamC = mix(hkFoamC, hkFoamC * vec3(1.06, 0.91, 0.78), hkSunset);

      vec3 hkCol = hkMidC;
      float hkAlpha = 0.75;

      if (vShell < 0.5) {
        // Inner Shell: glassy translucent turquoise water core + fake Subsurface Scattering glow
        float hkCoreGrad = smoothstep(0.08, 0.88, hkRibA * 0.38 + (1.0 - vT) * 0.36 + hkFres * 0.52);
        hkCol = mix(hkDeepC, hkMidC, hkCoreGrad) * hkSideAO;
        float hkSSSMask = (1.0 - smoothstep(0.08, 0.52, vT)) * (0.45 + 0.55 * hkFres) + hkFres * 0.38;
        hkCol = mix(hkCol, hkSSS, clamp(hkSSSMask * 0.52, 0.0, 0.65));
        float hkInnerCrest = (1.0 - smoothstep(0.0, 0.15, vT)) * 0.38;
        hkCol = mix(hkCol, hkFoamC, hkInnerCrest);
        hkAlpha = mix(0.68, 0.86, clamp(vT * 0.55 + hkFres * 0.45, 0.0, 1.0)) * mix(0.55, 1.0, hkTopFeather);
      } else {
        // Outer Shell: delicate silky whitewater veil streaks + feathery crest + aerated foot
        float hkRibbon = smoothstep(0.34, 0.78, hkRibA * 0.60 + hkRibB * 0.40);
        float hkSilk   = smoothstep(0.54, 0.92, hkRibB);
        float hkCrest  = (1.0 - smoothstep(0.0, 0.16, vT)) * (1.0 - vType * 0.25);
        float hkFoot   = smoothstep(0.58, 0.98, vT) * (0.55 + 0.45 * hkRibA);
        float hkVeilEdge = (1.0 - vType) * smoothstep(0.76, 1.0, abs(vAngle)) * 0.35;
        float hkWhiteMask = clamp(hkRibbon * 0.74 + hkSilk * 0.48 + hkCrest * 0.72 + hkFoot * 0.88 + hkVeilEdge, 0.0, 1.0);
        hkCol = mix(hkMidC, hkFoamC, smoothstep(0.18, 0.86, hkWhiteMask)) * hkSideAO;
        hkAlpha = hkWhiteMask * mix(0.78, 0.92, smoothstep(0.45, 0.95, vT)) * hkTopFeather;
        hkAlpha = clamp(hkAlpha + hkFres * 0.16, 0.0, 0.92);
      }

      if (vType > 0.5) {
        float hkBottom = smoothstep(0.76, 1.0, vT);
        float hkBreakN = hkVNoise(vec2(vAngle * 3.1 + vSeed * 9.0, vFallDist * 7.0 - uTime * 3.2)) * 0.65
                       + hkVNoise(vec2(vAngle * 7.0, vFallDist * 13.0 - uTime * 5.0)) * 0.35;
        if (hkBottom * 0.88 > hkBreakN + 0.14) discard;
      }
      if (!gl_FrontFacing) {
        hkCol = mix(hkCol, hkDeepC * 0.85, 0.48);
        hkAlpha *= 0.62;
      }
      gl_FragColor = vec4(hkCol, clamp(hkAlpha, 0.0, 0.94));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  // ---------------------------------------------------------------------------
  // DrawCall 2 — instanced soft volumetric billowing mist & frothy boil cushion
  //   (ZERO hard cartoon soap-bubble sphere edges!)
  // ---------------------------------------------------------------------------
  const BUBBLE_VERT = `
    attribute vec3 aStart;
    attribute vec3 aVel;
    attribute vec4 aMisc;
    attribute float aWater;
    attribute float aKind;
    uniform float uTime;
    uniform vec4 uObsA[8];
    uniform vec4 uObsB[8];
    uniform float uObsCount;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying vec3 vLocalPos;
    varying float vAge;
    varying float vSeed;
    varying float vKind;

    void main() {
      float hkAge = uTime - aMisc.y;
      float hkLife = max(aMisc.z, 0.05);
      float hkTn = clamp(hkAge / hkLife, 0.0, 1.0);
      // Kind 0 = low frothy boil cushion hugging waterline; Kind 1 = buoyant drifting spray mist
      float hkGrav = aKind > 0.5 ? -0.18 : -0.95;
      vec3 hkP = aStart + aVel * hkAge + vec3(0.0, hkGrav * hkAge * hkAge, 0.0);
      hkP.y = max(hkP.y, aWater + (aKind > 0.5 ? 0.06 : -0.02));
      for (int i = 0; i < 8; i++) {
        if (float(i) >= uObsCount) break;
        vec4 oa = uObsA[i];
        vec4 ob = uObsB[i];
        if (hkP.y >= oa.w && hkP.y <= ob.x) {
          vec2 hkDd = hkP.xz - oa.xy;
          float hkDist = length(hkDd);
          float hkRr = oa.z + aMisc.x * 0.65;
          if (hkDist < hkRr) {
            vec2 hkNn = hkDist > 0.0001 ? hkDd / hkDist : vec2(1.0, 0.0);
            hkP.xz = oa.xy + hkNn * hkRr;
          }
        }
      }
      float hkGrow = mix(0.55, 1.45, hkTn) * (aKind > 0.5 ? 1.18 : 1.0);
      float hkRad = max(aMisc.x * hkGrow, 0.01);
      // Flatten frothy base pillows wide on waterline; keep rising mist puffs airy and organic
      float hkYScale = aKind > 0.5 ? 0.85 : 0.40;
      float hkPuff = sin(position.x * 4.4 + aMisc.w * 11.0 + uTime * 1.8)
                   * cos(position.y * 4.0 - aMisc.w * 7.0 + uTime * 1.5)
                   * sin(position.z * 4.8 + aMisc.w * 13.0);
      vec3 hkLocal = position * vec3(1.0 + hkPuff * 0.16, hkYScale * (1.0 + hkPuff * 0.14), 1.0 + hkPuff * 0.16);
      vec4 hkWorld = modelMatrix * vec4(hkP + hkLocal * hkRad, 1.0);
      vWorldPos = hkWorld.xyz;
      vNormalW = normalize(mat3(modelMatrix) * (normal / vec3(1.0, hkYScale, 1.0)));
      vLocalPos = position;
      vAge = hkTn;
      vSeed = aMisc.w;
      vKind = aKind;
      vec4 hkClip = projectionMatrix * viewMatrix * hkWorld;
      if (hkAge < 0.0 || hkAge > hkLife) hkClip = vec4(2.0, 2.0, 2.0, 1.0);
      gl_Position = hkClip;
    }
  `;

  const BUBBLE_FRAG = `
    uniform float uNightK, uSunsetK;
    uniform float uTime;
    uniform sampler2D uSceneDepth;
    uniform float uHasSceneDepth;
    uniform vec2 uDepthRes;
    uniform mat4 uInvProj, uInvView;
    varying vec3 vWorldPos;
    varying vec3 vNormalW;
    varying vec3 vLocalPos;
    varying float vAge;
    varying float vSeed;
    varying float vKind;

    float hkVHash3(vec3 p) {
      p = fract(p * 0.1031);
      p += dot(p, p.yzx + 33.33);
      return fract((p.x + p.y) * p.z);
    }
    float hkVNoise3(vec3 p) {
      vec3 i = floor(p);
      vec3 f = fract(p);
      vec3 u = f * f * (3.0 - 2.0 * f);
      float a = hkVHash3(i + vec3(0.0, 0.0, 0.0));
      float b = hkVHash3(i + vec3(1.0, 0.0, 0.0));
      float c = hkVHash3(i + vec3(0.0, 1.0, 0.0));
      float d = hkVHash3(i + vec3(1.0, 1.0, 0.0));
      float e = hkVHash3(i + vec3(0.0, 0.0, 1.0));
      float f1 = hkVHash3(i + vec3(1.0, 0.0, 1.0));
      float g = hkVHash3(i + vec3(0.0, 1.0, 1.0));
      float h = hkVHash3(i + vec3(1.0, 1.0, 1.0));
      float x00 = mix(a, b, u.x);
      float x10 = mix(c, d, u.x);
      float x01 = mix(e, f1, u.x);
      float x11 = mix(g, h, u.x);
      return mix(mix(x00, x10, u.y), mix(x01, x11, u.y), u.z);
    }

    void main() {
      vec3 hkN = normalize(vNormalW);
      vec3 hkV = normalize(cameraPosition - vWorldPos);
      // Smooth Fresnel volume falloff -> alpha ALWAYS feathers to 0.0 at every silhouette edge!
      float hkEdgeSoft = pow(clamp(abs(dot(hkN, hkV)), 0.0, 1.0), 1.80);
      float hkN1 = hkVNoise3(vLocalPos * 2.1 + vec3(vSeed * 11.0, -uTime * 0.45 + vAge * 1.1, vSeed * 7.0));
      float hkN2 = hkVNoise3(vLocalPos * 4.3 - vec3(vSeed * 5.0, uTime * 0.72 + vAge * 1.8, 2.3));
      float hkCloud = smoothstep(0.20, 0.78, hkN1 * 0.62 + hkN2 * 0.38);
      float hkLifeEnv = sin(clamp(vAge, 0.0, 1.0) * 3.14159265);
      // Soft-particle depth fade against concrete piers & water surface
      float hkDepthFade = 1.0;
      if (uHasSceneDepth > 0.5) {
        vec2 hkSuv = clamp(gl_FragCoord.xy / max(uDepthRes, vec2(1.0)), vec2(0.002), vec2(0.998));
        float hkRaw = texture2D(uSceneDepth, hkSuv).x;
        vec4 hkNdc = vec4(hkSuv * 2.0 - 1.0, hkRaw * 2.0 - 1.0, 1.0);
        vec4 hkVp = uInvProj * hkNdc;
        if (abs(hkVp.w) > 1e-6) hkVp.xyz /= hkVp.w;
        vec3 hkSceneW = (uInvView * vec4(hkVp.xyz, 1.0)).xyz;
        float hkDist = distance(hkSceneW, vWorldPos);
        hkDepthFade = smoothstep(0.0, 0.42, hkDist);
      }
      float hkUp = clamp(hkN.y * 0.5 + 0.5, 0.0, 1.0);
      float hkNight = clamp(uNightK, 0.0, 1.0);
      vec3 hkDayTop = vKind > 0.5 ? vec3(0.96, 0.99, 1.0) : vec3(0.94, 0.99, 1.0);
      vec3 hkDayBot = vKind > 0.5 ? vec3(0.76, 0.92, 0.96) : vec3(0.54, 0.86, 0.92);
      vec3 hkNightTop = vec3(0.16, 0.25, 0.34);
      vec3 hkNightBot = vec3(0.06, 0.12, 0.19);
      vec3 hkTopC = mix(hkDayTop, hkNightTop, hkNight);
      vec3 hkBotC = mix(hkDayBot, hkNightBot, hkNight);
      float hkSunset = clamp(uSunsetK, 0.0, 1.0) * 0.32;
      hkTopC = mix(hkTopC, hkTopC * vec3(1.06, 0.92, 0.78), hkSunset);
      vec3 hkCol = mix(hkBotC, hkTopC, smoothstep(0.18, 0.88, hkUp * 0.72 + hkN1 * 0.28));
      float hkBaseOpac = vKind > 0.5 ? 0.24 : 0.62;
      float hkAlpha = hkBaseOpac * hkEdgeSoft * hkCloud * hkLifeEnv * hkDepthFade;
      gl_FragColor = vec4(hkCol, clamp(hkAlpha, 0.0, 0.66));
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `;

  function _buildCurtainGeometry(T) {
    const LEN_SEG = 20;
    const RAD_SEG = 12;
    const ringVerts = (LEN_SEG + 1) * RAD_SEG;
    const shellVerts = ringVerts + 2;
    const total = shellVerts * 2;
    const pos = new Float32Array(total * 3);
    const cross = new Float32Array(total * 3);
    const idx = [];
    let v = 0;
    // Emit 2 nested shells in the same BufferGeometry:
    //   position.x = 0.0 -> inner glassy turquoise core
    //   position.x = 1.0 -> outer silky whitewater veil
    for (let sh = 0; sh < 2; sh++) {
      const baseV = v;
      for (let i = 0; i <= LEN_SEG; i++) {
        const t = i / LEN_SEG;
        for (let j = 0; j < RAD_SEG; j++) {
          const a = (j / RAD_SEG) * Math.PI * 2;
          const cx = Math.cos(a), cy = Math.sin(a);
          pos[v * 3] = sh; pos[v * 3 + 1] = t; pos[v * 3 + 2] = cy * 0.5;
          cross[v * 3] = cx; cross[v * 3 + 1] = cy; cross[v * 3 + 2] = t;
          v++;
        }
      }
      for (let i = 0; i < LEN_SEG; i++) {
        for (let j = 0; j < RAD_SEG; j++) {
          const a = baseV + i * RAD_SEG + j;
          const b = baseV + i * RAD_SEG + ((j + 1) % RAD_SEG);
          const c = baseV + (i + 1) * RAD_SEG + j;
          const d = baseV + (i + 1) * RAD_SEG + ((j + 1) % RAD_SEG);
          idx.push(a, c, b, b, c, d);
        }
      }
      const topCenter = v;
      pos[topCenter * 3] = sh; pos[topCenter * 3 + 1] = 0;
      cross[topCenter * 3 + 2] = 0;
      v++;
      const botCenter = v;
      pos[botCenter * 3] = sh; pos[botCenter * 3 + 1] = 1;
      cross[botCenter * 3 + 2] = 1;
      v++;
      const baseRing = baseV + LEN_SEG * RAD_SEG;
      for (let j = 0; j < RAD_SEG; j++) {
        const j2 = (j + 1) % RAD_SEG;
        idx.push(topCenter, baseV + j, baseV + j2);
        idx.push(botCenter, baseRing + j2, baseRing + j);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('aCross', new T.BufferAttribute(cross, 3));
    geo.setIndex(idx);
    return geo;
  }

  function _registerFallClear(zoneId) {
    const ws = global.HKWaterSystem;
    if (ws && typeof ws.clearFallField === 'function') {
      try { ws.clearFallField(zoneId); } catch (_e) {}
    }
  }

  function _createRig(opts) {
    const T = _getTHREE();
    const o = opts || {};
    const zoneId = String(o.zoneId != null ? o.zoneId : 'default');
    if (!T) return null;

    const parentTarget = o.parent || o.scene || null;
    const group = new T.Group();
    group.name = 'hk_waterfall_rig_' + zoneId;
    group.userData.noBatch = true;
    group.userData.noMerge = true;
    if (parentTarget && typeof parentTarget.add === 'function') parentTarget.add(group);

    // --- outfall slot attribute arrays (packed into 4 vec4s -> 10 total vertex attr slots) ---
    const outAArr = new Float32Array(MAX_OUTFALLS * 4);
    const outBArr = new Float32Array(MAX_OUTFALLS * 4);
    const outCArr = new Float32Array(MAX_OUTFALLS * 4);
    const outDArr = new Float32Array(MAX_OUTFALLS * 4);
    for (let i = 0; i < MAX_OUTFALLS; i++) {
      const i4 = i * 4;
      outAArr[i4 + 3] = 0.9;        // width
      outBArr[i4 + 0] = 1;          // dir.x
      outBArr[i4 + 3] = 1.8;        // exitSpeed
      outCArr[i4 + 0] = 0.16;       // thickness
      outCArr[i4 + 2] = 0.8;        // flow
      outCArr[i4 + 3] = i * 0.137;  // seed
    }

    const curtainGeo = _buildCurtainGeometry(T);
    curtainGeo.setAttribute('iOutA', _makeAttr(T, outAArr, 4));
    curtainGeo.setAttribute('iOutB', _makeAttr(T, outBArr, 4));
    curtainGeo.setAttribute('iOutC', _makeAttr(T, outCArr, 4));
    curtainGeo.setAttribute('iOutD', _makeAttr(T, outDArr, 4));

    const obsVecA = [];
    const obsVecB = [];
    for (let i = 0; i < MAX_OBS; i++) {
      obsVecA.push(new T.Vector4(0, 0, 0.25, -1000));
      obsVecB.push(new T.Vector4(1000, 1, 0, 0));
    }
    const wsShared = (global.HKWaterSystem && typeof global.HKWaterSystem.getSharedUniforms === 'function')
      ? global.HKWaterSystem.getSharedUniforms()
      : null;
    const mkIdMat4 = () => (T.Matrix4 ? new T.Matrix4() : null);
    const sharedRigUniforms = {
      uTime: { value: 0 },
      uNightK: { value: 0 },
      uSunsetK: { value: 0 },
      uObsA: { value: obsVecA },
      uObsB: { value: obsVecB },
      uObsCount: { value: 0 },
      uNorioFoam: (wsShared && wsShared.uNorioFoam) ? wsShared.uNorioFoam : { value: null },
      uNorioNoisePack: (wsShared && wsShared.uNorioNoisePack) ? wsShared.uNorioNoisePack : { value: null },
      uHasNorioTex: (wsShared && wsShared.uHasNorioTex) ? wsShared.uHasNorioTex : { value: 0.0 },
      uSceneDepth: (wsShared && wsShared.uSceneDepth) ? wsShared.uSceneDepth : { value: null },
      uHasSceneDepth: (wsShared && wsShared.uHasSceneDepth) ? wsShared.uHasSceneDepth : { value: 0.0 },
      uDepthRes: (wsShared && wsShared.uDepthRes) ? wsShared.uDepthRes : { value: new T.Vector2(1, 1) },
      uInvProj: (wsShared && wsShared.uInvProj) ? wsShared.uInvProj : { value: mkIdMat4() },
      uInvView: (wsShared && wsShared.uInvView) ? wsShared.uInvView : { value: mkIdMat4() },
    };

    const curtainMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.DoubleSide,
      uniforms: sharedRigUniforms,
      vertexShader: CURTAIN_VERT,
      fragmentShader: CURTAIN_FRAG,
    });
    curtainMat.name = 'hk_waterfall_curtain_mat';
    const curtainMesh = new T.InstancedMesh(curtainGeo, curtainMat, MAX_OUTFALLS);
    curtainMesh.name = 'hk_waterfall_curtains';
    curtainMesh.renderOrder = 3;
    curtainMesh.frustumCulled = false;
    curtainMesh.count = 1;
    curtainMesh.visible = false;
    curtainMesh.userData.noBatch = true;
    curtainMesh.userData.noMerge = true;
    curtainMesh.userData.__hkWaterDepthExclude = true;
    group.add(curtainMesh);

    // --- DrawCall 2: single instanced 3D foam bubble pool ---
    const bubbleGeo = new T.IcosahedronGeometry(1, 1);
    const bStartArr = new Float32Array(MAX_BUBBLES * 3);
    const bVelArr = new Float32Array(MAX_BUBBLES * 3);
    const bMiscArr = new Float32Array(MAX_BUBBLES * 4);
    const bWaterArr = new Float32Array(MAX_BUBBLES);
    const bKindArr = new Float32Array(MAX_BUBBLES);
    bubbleGeo.setAttribute('aStart', _makeAttr(T, bStartArr, 3));
    bubbleGeo.setAttribute('aVel', _makeAttr(T, bVelArr, 3));
    bubbleGeo.setAttribute('aMisc', _makeAttr(T, bMiscArr, 4));
    bubbleGeo.setAttribute('aWater', _makeAttr(T, bWaterArr, 1));
    bubbleGeo.setAttribute('aKind', _makeAttr(T, bKindArr, 1));

    const bubbleMat = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: true,
      side: T.FrontSide,
      uniforms: sharedRigUniforms,
      vertexShader: BUBBLE_VERT,
      fragmentShader: BUBBLE_FRAG,
    });
    bubbleMat.name = 'hk_waterfall_bubble_mat';
    const bubbleMesh = new T.InstancedMesh(bubbleGeo, bubbleMat, MAX_BUBBLES);
    bubbleMesh.name = 'hk_waterfall_bubbles';
    bubbleMesh.renderOrder = 4;
    bubbleMesh.frustumCulled = false;
    bubbleMesh.count = 1;
    bubbleMesh.visible = false;
    bubbleMesh.userData.noBatch = true;
    bubbleMesh.userData.noMerge = true;
    bubbleMesh.userData.__hkWaterDepthExclude = true;
    group.add(bubbleMesh);

    const attrs = curtainGeo.attributes;
    const bAttrs = bubbleGeo.attributes;

    let disposed = false;
    let bubbleCount = 0;
    let bubbleDirty = false;
    let tierBubbles = _readBubbleLimit();
    let usedSlots = 0;
    const outfalls = new Array(MAX_OUTFALLS).fill(null);
    const slotById = new Map();
    const obstacles = [];
    const activeRecords = [];

    function _applyOutfall(cfg) {
      const s4 = cfg.slot * 4;
      outAArr[s4] = cfg.lipX; outAArr[s4 + 1] = cfg.lipY; outAArr[s4 + 2] = cfg.lipZ; outAArr[s4 + 3] = cfg.width;
      outBArr[s4] = cfg.dirX; outBArr[s4 + 1] = cfg.dirY; outBArr[s4 + 2] = cfg.dirZ; outBArr[s4 + 3] = cfg.exitSpeed;
      outCArr[s4] = cfg.thickness; outCArr[s4 + 1] = cfg.waterY; outCArr[s4 + 2] = cfg.flow; outCArr[s4 + 3] = cfg.seed;
      outDArr[s4] = cfg.type; outDArr[s4 + 1] = cfg.state; outDArr[s4 + 2] = 0; outDArr[s4 + 3] = 0;
      const dl = Math.hypot(cfg.dirX, cfg.dirY, cfg.dirZ) || 1;
      cfg._dx = cfg.dirX / dl;
      cfg._dy = cfg.dirY / dl;
      cfg._dz = cfg.dirZ / dl;
      const hlen = Math.hypot(cfg._dx, cfg._dz);
      if (hlen > 1e-4) { cfg._hdx = cfg._dx / hlen; cfg._hdz = cfg._dz / hlen; }
      else { cfg._hdx = 1; cfg._hdz = 0; }
      cfg._flow = _clamp(cfg.flow, 0, 1);
      cfg._v0 = Math.max(0.05, cfg.exitSpeed) * (0.55 + 0.45 * cfg._flow);
      const vy = cfg._dy * cfg._v0;
      const h = Math.max(0.02, cfg.lipY - cfg.waterY);
      const disc = vy * vy + 2 * 9.81 * h;
      cfg._tEnd = _clamp((vy + Math.sqrt(Math.max(0.0001, disc))) / 9.81, 0.06, 4.0);
      cfg._impactX = cfg.lipX + cfg._dx * cfg._v0 * cfg._tEnd;
      cfg._impactZ = cfg.lipZ + cfg._dz * cfg._v0 * cfg._tEnd;
    }

    function _markCurtainAttrs() {
      attrs.iOutA.needsUpdate = true;
      attrs.iOutB.needsUpdate = true;
      attrs.iOutC.needsUpdate = true;
      attrs.iOutD.needsUpdate = true;
    }

    function _refreshUsedSlots() {
      let hi = -1;
      for (let i = MAX_OUTFALLS - 1; i >= 0; i--) {
        if (outfalls[i]) { hi = i; break; }
      }
      usedSlots = hi + 1;
      if (hi < 0) {
        curtainMesh.visible = false;
        curtainMesh.count = 1;
      } else {
        curtainMesh.visible = true;
        curtainMesh.count = Math.max(1, hi + 1);
      }
    }

    function _updateObstacleUniforms() {
      for (let i = 0; i < MAX_OBS; i++) {
        const ob = obstacles[i];
        if (ob) {
          obsVecA[i].set(ob.x, ob.z, Math.max(0.01, ob.radius), ob.yMin);
          obsVecB[i].set(ob.yMax, Math.max(0, ob.strength), ob.kind, ob.phase);
        } else {
          obsVecA[i].set(0, 0, 0.25, -1000);
          obsVecB[i].set(1000, 1, 0, 0);
        }
      }
      sharedRigUniforms.uObsCount.value = Math.min(obstacles.length, MAX_OBS);
    }

    function addOutfall(cfg) {
      if (disposed) return null;
      const c = cfg || {};
      if (c.id != null && slotById.has(String(c.id))) {
        updateOutfall(c.id, c);
        return String(c.id);
      }
      let slot = -1;
      for (let i = 0; i < MAX_OUTFALLS; i++) { if (!outfalls[i]) { slot = i; break; } }
      if (slot < 0) return null;
      const lip = _parseLip(c.lip != null ? c.lip : (c.position || c.pos));
      const dir = _parseDir(c.dir != null ? c.dir : c.direction);
      const id = c.id != null ? String(c.id) : ('outfall_' + slot);
      const seedRaw = c.seed != null ? Number(c.seed) : (slot * 0.6180339 + 0.271);
      const seed = Number.isFinite(seedRaw) ? seedRaw : 0.5;
      const outfall = {
        id,
        slot,
        lipX: lip[0], lipY: lip[1], lipZ: lip[2],
        dirX: dir[0], dirY: dir[1], dirZ: dir[2],
        exitSpeed: c.exitSpeed != null ? Number(c.exitSpeed) : 1.8,
        width: c.width != null ? Number(c.width) : 0.9,
        thickness: c.thickness != null ? Number(c.thickness) : 0.16,
        waterY: c.waterY != null ? Number(c.waterY) : 0,
        flow: c.flow != null ? Number(c.flow) : 0.8,
        type: _parseType(c.type),
        state: _parseState(c.state != null ? c.state : 1),
        seed,
        foamStart: c.foamStart != null ? Math.max(0, Number(c.foamStart) || 0) : 0,
        intake: c.intake,
        mode: c.mode != null ? String(c.mode) : '',
        strength: c.strength != null ? Number(c.strength) : 1,
        rng: (Math.abs(Math.floor(seed * 100000)) % 2147483646) + 1,
        emitAccum: 0,
        lastTick: -1,
        overwrite: 0,
        _dx: 1, _dy: 0, _dz: 0, _hdx: 1, _hdz: 0, _flow: 0.8, _v0: 1.8, _tEnd: 0.2, _impactX: 0, _impactZ: 0,
        record: { x: 0, z: 0, radius: 0.4, signedStrength: 0, dirX: 1, dirZ: 0, wakeLen: 0.5, foamAmount: 0.8, waterY: 0, foamStart: 0, seed, kind: 0 },
      };
      outfalls[slot] = outfall;
      slotById.set(id, slot);
      _applyOutfall(outfall);
      _markCurtainAttrs();
      _refreshUsedSlots();
      return id;
    }

    function updateOutfall(id, patch) {
      if (disposed || id == null) return false;
      const key = String(id);
      const slot = slotById.get(key);
      if (slot == null) return false;
      const o = outfalls[slot];
      const p = patch || {};
      if (p.lip != null || p.position != null || p.pos != null) {
        const lip = _parseLip(p.lip != null ? p.lip : (p.position || p.pos));
        o.lipX = lip[0]; o.lipY = lip[1]; o.lipZ = lip[2];
      }
      if (p.dir != null || p.direction != null) {
        const dir = _parseDir(p.dir != null ? p.dir : p.direction);
        o.dirX = dir[0]; o.dirY = dir[1]; o.dirZ = dir[2];
      }
      if (p.exitSpeed != null) o.exitSpeed = Number(p.exitSpeed) || 0;
      if (p.width != null) o.width = Number(p.width) || 0;
      if (p.thickness != null) o.thickness = Number(p.thickness) || 0;
      if (p.waterY != null) o.waterY = Number(p.waterY) || 0;
      if (p.flow != null) o.flow = _clamp(Number(p.flow) || 0, 0, 1);
      if (p.type != null) o.type = _parseType(p.type);
      if (p.state != null) o.state = _parseState(p.state);
      if (p.foamStart != null) o.foamStart = Math.max(0, Number(p.foamStart) || 0);
      if (p.intake !== undefined) o.intake = p.intake;
      if (p.mode != null) o.mode = String(p.mode);
      if (p.strength != null) o.strength = Number(p.strength);
      if (p.seed != null) {
        const ns = Number(p.seed);
        if (Number.isFinite(ns)) { o.seed = ns; o.rng = (Math.abs(Math.floor(ns * 100000)) % 2147483646) + 1; }
      }
      _applyOutfall(o);
      _markCurtainAttrs();
      return true;
    }

    function setWaterLevel(id, waterY, flowK, state) {
      if (disposed || id == null) return false;
      const patch = {};
      if (waterY != null && Number.isFinite(Number(waterY))) patch.waterY = Number(waterY);
      if (flowK != null && Number.isFinite(Number(flowK))) patch.flow = _clamp(Number(flowK), 0, 1);
      if (state != null) patch.state = state;
      return updateOutfall(id, patch);
    }

    function addObstacle(obs) {
      if (disposed || !obs) return -1;
      const x = Number(obs.x != null ? obs.x : (Array.isArray(obs.center) ? obs.center[0] : 0)) || 0;
      const z = Number(obs.z != null ? obs.z : (Array.isArray(obs.center) ? obs.center[1] : 0)) || 0;
      const radius = Math.max(0.02, Number(obs.radius) || 0.35);
      const yMin = Number.isFinite(Number(obs.yMin)) ? Number(obs.yMin) : -1000;
      const yMax = Number.isFinite(Number(obs.yMax)) ? Number(obs.yMax) : 1000;
      const entry = {
        id: obs.id != null ? String(obs.id) : null,
        x, z, radius, yMin, yMax,
        strength: obs.strength != null ? Number(obs.strength) : 1,
        kind: obs.kind != null ? Number(obs.kind) : 0,
        phase: obs.phase != null ? Number(obs.phase) : 0,
      };
      if (entry.id) {
        for (let i = 0; i < obstacles.length; i++) {
          if (obstacles[i] && obstacles[i].id === entry.id) { obstacles[i] = entry; _updateObstacleUniforms(); return i; }
        }
      }
      if (obstacles.length >= MAX_OBS) return -1;
      const idx = obstacles.length;
      obstacles.push(entry);
      _updateObstacleUniforms();
      return idx;
    }

    function _copyBubble(src, dst) {
      const s3 = src * 3, d3 = dst * 3;
      bStartArr[d3] = bStartArr[s3]; bStartArr[d3 + 1] = bStartArr[s3 + 1]; bStartArr[d3 + 2] = bStartArr[s3 + 2];
      bVelArr[d3] = bVelArr[s3]; bVelArr[d3 + 1] = bVelArr[s3 + 1]; bVelArr[d3 + 2] = bVelArr[s3 + 2];
      const s4 = src * 4, d4 = dst * 4;
      bMiscArr[d4] = bMiscArr[s4]; bMiscArr[d4 + 1] = bMiscArr[s4 + 1]; bMiscArr[d4 + 2] = bMiscArr[s4 + 2]; bMiscArr[d4 + 3] = bMiscArr[s4 + 3];
      bWaterArr[dst] = bWaterArr[src];
      bKindArr[dst] = bKindArr[src];
    }

    function _writeBubble(index, o, time) {
      o.rng = (Math.imul(o.rng | 0, 1664525) + 1013904223) >>> 0;
      const r1 = (o.rng >>> 8) / 16777216;
      o.rng = (Math.imul(o.rng | 0, 1664525) + 1013904223) >>> 0;
      const r2 = (o.rng >>> 8) / 16777216;
      o.rng = (Math.imul(o.rng | 0, 1664525) + 1013904223) >>> 0;
      const r3 = (o.rng >>> 8) / 16777216;
      o.rng = (Math.imul(o.rng | 0, 1664525) + 1013904223) >>> 0;
      const r4 = (o.rng >>> 8) / 16777216;
      o.rng = (Math.imul(o.rng | 0, 1664525) + 1013904223) >>> 0;
      const r5 = (o.rng >>> 8) / 16777216;
      let radius, life, sx, sy, sz, vx, vy, vz;
      let kindVal = o.state === 1 ? 0 : 1;
      const ang = r1 * Math.PI * 2;
      if (o.state === 1 && o.type === 0) {
        // Plan A (RiME / Ghibli): cohesive lower frothy boil cushion + airy rising billowing mist wisps
        const isSpray = r3 > 0.54;
        kindVal = isSpray ? 1 : 0;
        const lat = (r4 - 0.5) * Math.max(0.45, o.width * (isSpray ? 1.48 : 1.24));
        const sideX = -o._hdz, sideZ = o._hdx;
        if (isSpray) {
          radius = 0.40 + r2 * 0.36;
          life = 0.95 + r5 * 0.85;
          sx = o._impactX + sideX * lat + o._hdx * (-0.25 + r1 * 0.90);
          sz = o._impactZ + sideZ * lat + o._hdz * (-0.25 + r1 * 0.90);
          sy = o.waterY + 0.22 + r2 * 0.28;
          const dirSpd = 0.22 + r5 * 0.42;
          vx = o._hdx * dirSpd + Math.cos(ang) * (0.12 + r2 * 0.24);
          vz = o._hdz * dirSpd + Math.sin(ang) * (0.12 + r3 * 0.24);
          vy = 0.34 + r4 * (0.42 + o._flow * 0.22);
        } else {
          radius = 0.28 + r2 * 0.24;
          life = 0.72 + r5 * 0.55;
          sx = o._impactX + sideX * lat + o._hdx * (-0.30 + r1 * 0.85);
          sz = o._impactZ + sideZ * lat + o._hdz * (-0.30 + r1 * 0.85);
          sy = o.waterY + 0.04;
          const dirSpd = 0.28 + r5 * 0.40;
          vx = o._hdx * dirSpd + Math.cos(ang) * (0.10 + r2 * 0.20);
          vz = o._hdz * dirSpd + Math.sin(ang) * (0.10 + r3 * 0.20);
          vy = 0.14 + r4 * 0.22;
        }
      } else if (o.state === 1) {
        const isMist = r3 > 0.62;
        kindVal = isMist ? 1 : 0;
        radius = (isMist ? 0.14 + r2 * 0.16 : 0.10 + r2 * 0.12) * (0.72 + 0.42 * _clamp(o.width, 0.25, 2.5));
        life = isMist ? 0.75 + r5 * 0.65 : 0.52 + r3 * 0.48;
        const spread = Math.max(0.10, o.width * 0.42);
        const rr = Math.sqrt(r4) * spread;
        sx = o._impactX + Math.cos(ang) * rr;
        sz = o._impactZ + Math.sin(ang) * rr;
        sy = o.waterY + (isMist ? 0.09 : 0.02);
        const dirSpd = 0.25 + r5 * 0.55;
        vx = o._hdx * dirSpd + Math.cos(ang) * (0.10 + r2 * 0.25);
        vz = o._hdz * dirSpd + Math.sin(ang) * (0.10 + r3 * 0.25);
        vy = isMist ? 0.24 + r4 * 0.34 : 0.14 + r4 * 0.26;
      } else {
        radius = 0.14 + r2 * 0.18;
        life = 0.75 + r3 * 0.75;
        const mx = o.lipX;
        const mz = o.lipZ;
        const rr = Math.max(0.14, o.width * 0.48) * Math.sqrt(r4);
        sx = mx + Math.cos(ang) * rr + o._hdx * 0.35;
        sz = mz + Math.sin(ang) * rr + o._hdz * 0.35;
        sy = Math.max(o.waterY + 0.02, Math.min(o.lipY, o.waterY + 0.16));
        vx = Math.cos(ang) * (0.12 + r5 * 0.24) + o._hdx * 0.22;
        vz = Math.sin(ang) * (0.12 + r4 * 0.24) + o._hdz * 0.22;
        vy = 0.12 + r1 * 0.28;
      }
      const i3 = index * 3, i4 = index * 4;
      bStartArr[i3] = sx; bStartArr[i3 + 1] = sy; bStartArr[i3 + 2] = sz;
      bVelArr[i3] = vx; bVelArr[i3 + 1] = vy; bVelArr[i3 + 2] = vz;
      bMiscArr[i4] = radius; bMiscArr[i4 + 1] = time; bMiscArr[i4 + 2] = life; bMiscArr[i4 + 3] = r5;
      bWaterArr[index] = o.waterY;
      bKindArr[index] = kindVal;
    }

    function _emitBubble(o, time) {
      let index;
      if (bubbleCount < MAX_BUBBLES) {
        index = bubbleCount;
        bubbleCount++;
      } else {
        o.overwrite = (o.overwrite + 1) % MAX_BUBBLES;
        index = o.overwrite;
      }
      _writeBubble(index, o, time);
      bubbleDirty = true;
    }

    function _syncEnvUniforms(time) {
      let nightK = 0, sunsetK = 0;
      try {
        const wx = global.HKWeatherUniforms;
        if (wx && wx.uNightMix) nightK = Number(wx.uNightMix.value) || 0;
        else if (typeof globalNightK !== 'undefined' && globalNightK) nightK = Number(globalNightK.value) || 0;
      } catch (_e) {}
      try {
        if (typeof globalSunsetK !== 'undefined' && globalSunsetK) sunsetK = Number(globalSunsetK.value) || 0;
      } catch (_e) {}
      sharedRigUniforms.uTime.value = time;
      sharedRigUniforms.uNightK.value = _clamp(nightK, 0, 1);
      sharedRigUniforms.uSunsetK.value = _clamp(sunsetK, 0, 1);
    }

    function tick(t) {
      if (disposed) return;
      let time = Number(t);
      if (!Number.isFinite(time)) {
        try {
          if (typeof clockUniform !== 'undefined' && clockUniform && Number.isFinite(Number(clockUniform.value))) {
            time = Number(clockUniform.value);
          } else if (global.clockUniform && Number.isFinite(Number(global.clockUniform.value))) {
            time = Number(global.clockUniform.value);
          } else {
            time = (typeof performance !== 'undefined' && performance.now ? performance.now() : Date.now()) / 1000;
          }
        } catch (_e) { time = Date.now() / 1000; }
      }
      _syncEnvUniforms(time);

      // Expire old bubbles (compact live ones into the front of the pool arrays).
      for (let i = bubbleCount - 1; i >= 0; i--) {
        const spawnT = bMiscArr[i * 4 + 1];
        const life = bMiscArr[i * 4 + 2];
        if (time > spawnT + life || time < spawnT - 0.01) {
          bubbleCount--;
          if (i !== bubbleCount) _copyBubble(bubbleCount, i);
          bubbleDirty = true;
        }
      }

      activeRecords.length = 0;
      const rateScale = tierBubbles <= 128 ? 0.5 : (tierBubbles <= 320 ? 0.8 : 1.0);
      for (let s = 0; s < MAX_OUTFALLS; s++) {
        const o = outfalls[s];
        if (!o) continue;
        if (o.state < 0.5) { o.lastTick = time; o.emitAccum = 0; continue; }
        const firstRun = o.lastTick < 0;
        if (firstRun || time < o.lastTick || time - o.lastTick > 0.25) o.lastTick = time - 0.016;
        const dt = _clamp(time - o.lastTick, 0, 0.1);
        o.lastTick = time;
        const flowK = _clamp(o.flow, 0, 1);
        const baseRate = o.state === 1 ? (o.type === 0 ? 115 : 26) : 18;
        const rate = baseRate * (0.35 + 0.65 * flowK) * rateScale;
        // Pre-warm soft mist/cushion particles on first tick so Frame 1 already has a lush Ghibli plume!
        if (firstRun) {
          const preCount = Math.min(o.type === 0 ? 72 : 18, Math.floor(tierBubbles * 0.22));
          for (let pk = 0; pk < preCount; pk++) {
            const ageBack = (pk / Math.max(1, preCount)) * (o.type === 0 ? 1.35 : 0.72);
            _emitBubble(o, time - ageBack);
          }
        }
        o.emitAccum += rate * dt;
        let n = Math.floor(o.emitAccum);
        const capEmit = o.type === 0 ? 22 : 6;
        if (n > capEmit) { n = capEmit; o.emitAccum = 0; } else { o.emitAccum -= n; }
        for (let k = 0; k < n; k++) _emitBubble(o, time);

        // Push the active outfall / submerged-intake field into HKWaterSystem.
        const r = o.record;
        r.x = o.state === 2 ? o.lipX + o._hdx * 0.35 : o._impactX;
        r.z = o.state === 2 ? o.lipZ + o._hdz * 0.35 : o._impactZ;
        if (o.type === 0 && o.state === 1) {
          r.radius = Math.max(0.85, o.width * 0.62);
          r.wakeLen = 4.2;
          r.foamAmount = 0.92;
        } else if (o.state === 2) {
          r.radius = Math.max(0.55, o.width * 0.65);
          r.wakeLen = 3.2;
          r.foamAmount = 0.72;
        } else {
          r.radius = Math.max(0.18, o.width * 0.55);
          r.wakeLen = Math.max(0.35, o._v0 * o._tEnd * 1.5);
          r.foamAmount = 0.95;
        }
        r.dirX = o._hdx;
        r.dirZ = o._hdz;
        const neg = (o.intake === true) || (o.mode === 'intake') ||
          (o.intake !== false && o.state === 2 && o.type === 1);
        let sAmt = flowK * (o.type === 0 && o.state === 1 ? 1.15 : (o.state === 1 ? 1.0 : 0.75)) * (Number.isFinite(o.strength) ? o.strength : 1);
        if (neg) sAmt = -sAmt;
        r.signedStrength = sAmt;
        r.waterY = o.waterY;
        r.foamStart = o.foamStart;
        r.seed = o.seed;
        r.kind = o.type;
        activeRecords.push(r);
      }

      const ws = global.HKWaterSystem;
      if (ws && typeof ws.setFallField === 'function') {
        try { ws.setFallField(zoneId, activeRecords); } catch (_e) {}
      }

      if (bubbleDirty) {
        bAttrs.aStart.needsUpdate = true;
        bAttrs.aVel.needsUpdate = true;
        bAttrs.aMisc.needsUpdate = true;
        bAttrs.aWater.needsUpdate = true;
        bAttrs.aKind.needsUpdate = true;
        bubbleDirty = false;
      }
      const shown = Math.min(bubbleCount, tierBubbles);
      if (shown > 0) {
        bubbleMesh.visible = true;
        bubbleMesh.count = shown;
      } else {
        bubbleMesh.visible = false;
        bubbleMesh.count = 1;
      }
    }

    let unsubscribeQuality = null;
    try {
      const q = global.HKQuality;
      if (q && typeof q.onChange === 'function') {
        unsubscribeQuality = q.onChange((cfg, tier) => {
          tierBubbles = _tierToBubbles(tier || (cfg && cfg.id));
          if (!disposed) {
            const shown = Math.min(bubbleCount, tierBubbles);
            if (shown > 0) { bubbleMesh.visible = true; bubbleMesh.count = shown; }
            else { bubbleMesh.visible = false; bubbleMesh.count = 1; }
          }
        });
      }
    } catch (_e) {}

    function dispose() {
      if (disposed) return;
      disposed = true;
      if (typeof unsubscribeQuality === 'function') {
        try { unsubscribeQuality(); } catch (_e) {}
      }
      unsubscribeQuality = null;
      if (group.parent && typeof group.parent.remove === 'function') group.parent.remove(group);
      curtainGeo.dispose();
      curtainMat.dispose();
      bubbleGeo.dispose();
      bubbleMat.dispose();
      _registerFallClear(zoneId);
      const current = _rigs.get(zoneId);
      if (current === rigApi) _rigs.delete(zoneId);
    }

    const rigApi = {
      zoneId,
      addOutfall,
      updateOutfall,
      setWaterLevel,
      addObstacle,
      tick,
      dispose,
      getStats: () => ({
        zoneId,
        outfalls: activeRecords.length,
        outfallSlots: usedSlots,
        bubbles: bubbleCount,
        bubbleDrawCount: bubbleMesh.visible ? bubbleMesh.count : 0,
        drawCalls: (curtainMesh.visible ? 1 : 0) + (bubbleMesh.visible ? 1 : 0),
        maxOutfalls: MAX_OUTFALLS,
        tierBubbles,
      }),
    };
    return rigApi;
  }

  function createRig(opts) {
    const o = opts || {};
    const zoneId = String(o.zoneId != null ? o.zoneId : 'default');
    const prev = _rigs.get(zoneId);
    if (prev && typeof prev.dispose === 'function') prev.dispose();
    const rig = _createRig(o);
    if (rig) _rigs.set(zoneId, rig);
    return rig;
  }

  function tick(t) {
    _rigs.forEach((rig) => { try { rig.tick(t); } catch (_e) {} });
  }

  function unregisterZone(zoneId) {
    const key = String(zoneId);
    const rig = _rigs.get(key);
    if (rig) {
      try { rig.dispose(); } catch (_e) {}
      _rigs.delete(key);
    }
    _registerFallClear(key);
    return !!rig;
  }

  function getStats() {
    let outfalls = 0, bubbles = 0, drawCalls = 0, slots = 0;
    _rigs.forEach((rig) => {
      const st = rig.getStats ? rig.getStats() : null;
      if (!st) return;
      outfalls += st.outfalls || 0;
      slots += st.outfallSlots || 0;
      bubbles += st.bubbles || 0;
      drawCalls += st.drawCalls || 0;
    });
    return {
      rigs: _rigs.size,
      zones: _rigs.size,
      outfalls,
      outfallSlots: slots,
      bubbles,
      drawCalls,
      maxOutfalls: MAX_OUTFALLS,
      maxBubbles: MAX_BUBBLES,
    };
  }

  const api = {
    __hkWaterfallFX: true,
    version: '1.0.0',
    MAX_OUTFALLS,
    MAX_OBS,
    MAX_BUBBLES,
    createRig,
    tick,
    unregisterZone,
    getStats,
  };
  global.HKWaterfallFX = api;
  HKRuntime.waterfallFX = api;
})(typeof window !== 'undefined' ? window : globalThis);
