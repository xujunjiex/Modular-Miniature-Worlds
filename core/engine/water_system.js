/**
 * core/engine/water_system.js — Unified Stylized Anime Water & Flow System (HKWaterSystem)
 * =============================================================================
 * Phase 3 Foundation Pillar:
 *   - True water-depth Beer-Lambert absorption & crystal-clear shallow shoreline
 *     (combines geometric coastline distance + real opaque uSceneDepth when available)
 *   - Dual-phase directional flow normals (pond / interior / stream / river)
 *   - Dynamic real-light water reflections (uWaterLightPos[4] / uWaterLightCol[4]
 *     fed live from HKLightBudgetGovernor — ZERO hardcoded zone coordinates!)
 *   - Fresnel sky / sunset / moon mirror + organic pebble/shore foam
 *   - Procedural 2x2 cell-hashed expanding raindrop ripples driven by uRainLevel
 *
 * Exposes window.HKWaterSystem + window.HKRuntime.waterSystem.
 */
(function installHKWaterSystem(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  if (global.HKWaterSystem && global.HKWaterSystem.__hkWaterSystem) {
    HKRuntime.waterSystem = global.HKWaterSystem;
    return;
  }

  function _getTHREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  const MAX_WATER_LIGHTS = 6;
  const WATER_LAYER = 3;
  const _materials = [];
  const _waterMeshes = [];
  let _sharedUniforms = null;

  function _ensureSharedUniforms() {
    if (_sharedUniforms) return _sharedUniforms;
    const T = _getTHREE();
    const mkV4 = (x, y, z, w) => (T && T.Vector4 ? new T.Vector4(x, y, z, w) : { x, y, z, w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; } });
    const mkV3 = (x, y, z) => (T && T.Vector3 ? new T.Vector3(x, y, z) : { x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; }, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } });
    const mkV2 = (x, y) => (T && T.Vector2 ? new T.Vector2(x, y) : { x, y, set(a, b) { this.x = a; this.y = b; } });

    const lightPos = [];
    const lightCol = [];
    for (let i = 0; i < MAX_WATER_LIGHTS; i++) {
      lightPos.push(mkV4(0, -999, 0, 1));
      lightCol.push(mkV4(0, 0, 0, 0));
    }

    const wx = global.HKWeatherUniforms || {};
    if (wx.uSceneLightPos) wx.uSceneLightPos.value = lightPos;
    if (wx.uSceneLightCol) wx.uSceneLightCol.value = lightCol;
    const dummyTex = (T && T.DataTexture)
      ? (() => {
          const dt = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat, T.UnsignedByteType);
          dt.minFilter = T.LinearFilter; dt.magFilter = T.LinearFilter; dt.generateMipmaps = false; dt.needsUpdate = true;
          return dt;
        })()
      : null;

    _sharedUniforms = {
      uTime: (typeof clockUniform !== 'undefined' && clockUniform) ? clockUniform : { value: 0 },
      uSunDir: (typeof globalSunDir !== 'undefined' && globalSunDir) ? globalSunDir : { value: mkV3(0.42, 0.82, 0.38) },
      uSunCol: (typeof globalSunCol !== 'undefined' && globalSunCol) ? globalSunCol : { value: T ? new T.Color(0xffe8b6) : { r: 1, g: 0.91, b: 0.71 } },
      uSkyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl) ? globalSkyRefl : { value: T ? new T.Color(0xcde2ec) : { r: 0.8, g: 0.89, b: 0.93 } },
      uNightK: (typeof globalNightK !== 'undefined' && globalNightK) ? globalNightK : { value: 0 },
      uSunsetK: (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? globalSunsetK : { value: 0 },
      uRainLevel: wx.uRainLevel || { value: 0 },
      uWetness: wx.uWetness || { value: 0 },
      uLowQuality: wx.uLowQuality || { value: 0 },
      uSceneDepth: { value: null },
      uHasSceneDepth: { value: 0.0 },
      uRefractedMap: { value: dummyTex },
      uHasRefracted: { value: 0.0 },
      uRefractIsLinear: { value: 0.0 },
      uWaterReflMap: wx.uWaterReflMap || { value: dummyTex },
      uWaterReflMatrix: wx.uWaterReflMatrix || { value: (T && T.Matrix4) ? new T.Matrix4() : null },
      uWaterReflReady: wx.uWaterReflReady || { value: 0.0 },
      uWaterReflY: wx.uWaterReflY || { value: -0.106 },
      uDepthRes: { value: mkV2(1, 1) },
      uCamNear: { value: 0.1 },
      uCamFar: { value: 130.0 },
      uIsOrtho: { value: 1.0 },
      uCamForward: { value: mkV3(0, -0.5, -0.866) },
      uWaterLightPos: { value: lightPos },
      uWaterLightCol: { value: lightCol },
    };
    return _sharedUniforms;
  }

  function _buildFragmentShader(edgeCount) {
    const N = Math.max(3, Math.min(64, edgeCount | 0));
    return `
      #include <packing>
      varying vec3 vSite;
      uniform float uTime, uDeep, uFlow, uIndoor, uNightK, uSunsetK, uRainLevel, uLowQuality;
      uniform vec2 uFlowVec;
      uniform vec3 uSunDir, uSunCol, uSkyRefl, uCamForward;
      uniform float uIsOrtho, uCamNear, uCamFar, uHasSceneDepth, uHasRefracted, uRefractIsLinear, uWaterReflReady, uWaterReflY;
      uniform sampler2D uSceneDepth;
      uniform sampler2D uRefractedMap;
      uniform sampler2D uWaterReflMap;
      uniform mat4 uWaterReflMatrix;
      uniform vec2 uDepthRes;
      uniform vec2 uFirst[${N}], uLast[${N}];
      uniform vec4 uRipples[3];
      uniform vec4 uWaterLightPos[${MAX_WATER_LIGHTS}];
      uniform vec4 uWaterLightCol[${MAX_WATER_LIGHTS}];

      float hkHash21(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      vec2 hkHash22(vec2 p) {
        vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
        p3 += dot(p3, p3.yzx + 33.33);
        return fract((p3.xx + p3.yz) * p3.zy);
      }

      float hkNoise2(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hkHash21(i);
        float b = hkHash21(i + vec2(1.0, 0.0));
        float c = hkHash21(i + vec2(0.0, 1.0));
        float d = hkHash21(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
      }

      // Dual-phase flowing wave height field (zero static sine-grid artifacts)
      float hkWaterHeight(vec2 p, float t, vec2 flowV) {
        float flowSpd = length(flowV);
        vec2 dir = flowSpd > 0.001 ? (flowV / flowSpd) : vec2(0.35, 0.94);
        vec2 perp = vec2(-dir.y, dir.x);
        vec2 uvFlow = vec2(dot(p, perp), dot(p, dir));
        // Dual-phase scroll blended with triangle wave to prevent stretching
        float ph0 = fract(t * (0.22 + flowSpd * 0.45));
        float ph1 = fract(ph0 + 0.5);
        float blend = abs(2.0 * ph0 - 1.0);
        vec2 q0 = uvFlow * vec2(2.3, 1.8) - vec2(0.0, ph0 * (1.2 + flowSpd * 3.2));
        vec2 q1 = uvFlow * vec2(2.3, 1.8) - vec2(0.0, ph1 * (1.2 + flowSpd * 3.2)) + vec2(3.7, 5.1);
        float nFlow = mix(hkNoise2(q0), hkNoise2(q1), blend);
        float fine = hkNoise2(p * 4.8 + vec2(t * 0.45, -t * 0.32) - flowV * t * 2.2);
        float swell = 0.5 + 0.5 * sin(2.1 * p.x + 0.9 * p.y + t * 0.95 - dot(p, flowV) * 3.0);
        return (nFlow * 0.58 + fine * 0.28 + swell * 0.14);
      }

      float hkCoastline(vec2 p) {
        float dMin = 24.0;
        for (int i = 0; i < ${N}; i++) {
          vec2 a = uFirst[i], b = uLast[i], ab = b - a;
          float s = clamp(dot(p - a, ab) / max(dot(ab, ab), 0.0001), 0.0, 1.0);
          dMin = min(dMin, length(p - a - s * ab));
        }
        return dMin;
      }

      float hkAmbientRipple(vec2 p, vec2 center, float age) {
        float r = length((p - center) * vec2(1.0, 0.96));
        float ring = abs(r - age * 0.34);
        float ang = atan(p.y - center.y, p.x - center.x);
        float arc = 0.28 + 0.72 * smoothstep(-0.45, 0.55, cos(ang * 2.0 + age + 0.6));
        return (1.0 - smoothstep(0.009, 0.030, ring)) * arc
             * smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.24, 1.55, age));
      }

      // Procedural 2x2 cell-hashed expanding raindrop rings (returns vec3(dnx, dnz, crest))
      vec3 hkRainRipples(vec2 p, float t, float rainK) {
        if (rainK < 0.02 || uLowQuality > 0.5) return vec3(0.0);
        vec2 uv = p * 2.35;
        vec2 cell = floor(uv);
        vec2 f = fract(uv);
        vec3 acc = vec3(0.0);
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 id = cell + g;
            vec2 rnd = hkHash22(id);
            float period = 0.75 + rnd.x * 0.85;
            float age = fract(t / period + rnd.y);
            vec2 center = g + 0.18 + 0.64 * hkHash22(id + 19.7);
            vec2 dv = f - center;
            float d = length(dv);
            float rad = age * 0.48;
            float env = smoothstep(0.0, 0.08, age) * (1.0 - smoothstep(0.25, 0.96, age));
            float ring = smoothstep(0.065, 0.0, abs(d - rad)) * env;
            float ring2 = smoothstep(0.050, 0.0, abs(d - max(0.0, rad - 0.11))) * env * 0.50;
            float total = ring + ring2;
            if (total > 0.001 && d > 0.001) {
              vec2 dir = dv / d;
              acc.xy += dir * total * 0.22;
              acc.z += total;
            }
          }
        }
        return acc * clamp(rainK, 0.0, 1.0);
      }

      void main() {
        vec2 p = vSite.xz;
        float edge = hkCoastline(p);

        // 1. True physical water depth (combines opaque uSceneDepth + geometric coastline)
        float physDepth = 0.65;
        if (uHasSceneDepth > 0.5 && uLowQuality < 0.5) {
          vec2 sUv = clamp(gl_FragCoord.xy / max(uDepthRes, vec2(1.0)), vec2(0.001), vec2(0.999));
          float rawD = texture2D(uSceneDepth, sUv).r;
          float fragD, sceneD;
          if (uIsOrtho > 0.5) {
            fragD = mix(uCamNear, uCamFar, gl_FragCoord.z);
            sceneD = mix(uCamNear, uCamFar, rawD);
          } else {
            float cosA = max(0.001, dot(normalize(vSite - cameraPosition), normalize(uCamForward)));
            fragD = (-perspectiveDepthToViewZ(gl_FragCoord.z, uCamNear, uCamFar)) / cosA;
            sceneD = (-perspectiveDepthToViewZ(rawD, uCamNear, uCamFar)) / cosA;
          }
          physDepth = max(0.0, sceneD - fragD);
        }
        float edgeDepth = smoothstep(0.03, 0.95, edge);
        float depthFactor = clamp(min(edgeDepth, smoothstep(0.02, 0.68, physDepth)), 0.0, 1.0);
        float deep = depthFactor * mix(0.55, 1.0, uDeep);

        // 2. Perturbed flowing surface normal N + sparse glass-town splash() raindrop wavefront gradient
        float eps = 0.06;
        float h0 = hkWaterHeight(p, uTime, uFlowVec);
        float hx = hkWaterHeight(p + vec2(eps, 0.0), uTime, uFlowVec);
        float hz = hkWaterHeight(p + vec2(0.0, eps), uTime, uFlowVec);
        float normalStrength = mix(0.20, 0.36, uFlow);
        vec2 grad = vec2(hx - h0, hz - h0) / eps * normalStrength;

        // Sparse organic concentric raindrop wavefronts (zero dense soap-bubble dots)
        vec3 rainRip = hkRainRipples(p, uTime, uRainLevel * (1.0 - uIndoor * 0.85));
        grad += rainRip.xy * 0.85;

        // Ambient koi / drip ripples
        float rings = 0.0;
        for (int i = 0; i < 3; i++) {
          vec4 ev = uRipples[i];
          float age = mod(uTime + ev.w, ev.z);
          rings += hkAmbientRipple(p, ev.xy, age) + hkAmbientRipple(p, ev.xy, max(0.0, age - 0.20)) * 0.55;
        }
        rings *= uDeep * smoothstep(0.02, 0.16, edge);
        rings += (1.0 - uDeep) * (1.0 - uFlow) * hkAmbientRipple(p, vec2(0.43, -0.54), mod(uTime + 1.4, 6.0)) * 0.45;
        grad += vec2(rings * 0.14);

        vec3 N = normalize(vec3(-grad.x, 1.0, -grad.y));
        vec3 viewDir = uIsOrtho > 0.5 ? normalize(-uCamForward) : normalize(cameraPosition - vSite);
        float NdotV = max(dot(N, viewDir), 0.0);
        // Clean anime Fresnel: crystal-clear top-down refraction, crisp oblique planar mirror (never grey foil!)
        float fresnel = 0.05 + 0.72 * pow(1.0 - NdotV, 3.2);

        // 3. True Underwater Refraction (tRefracted) + Stylized Anime Beer-Lambert Depth Absorption & Caustics
        // Plan A (Makoto Shinkai / Ghibli hand-painted crystal water):
        // - Outdoor pond: vibrant turquoise-emerald (day) / midnight sapphire (night) with razor-sharp koi & pebbles
        // - Indoor tree-base puddle (uIndoor=1): ultra-clear thin shadowed rainwater over wet stone tiles (zero milky cyan / zero cow-spots!)
        float outdoor = 1.0 - uIndoor;
        vec3 dayShallow   = mix(vec3(0.20, 0.56, 0.50), vec3(0.08, 0.13, 0.14), uIndoor);
        vec3 dayDeep      = mix(vec3(0.04, 0.26, 0.34), vec3(0.05, 0.09, 0.10), uIndoor);
        vec3 nightShallow = mix(vec3(0.032, 0.12, 0.20), vec3(0.010, 0.022, 0.036), uIndoor);
        vec3 nightDeep    = mix(vec3(0.012, 0.048, 0.11), vec3(0.006, 0.014, 0.024), uIndoor);
        vec3 depthTint    = mix(mix(dayShallow, dayDeep, deep), mix(nightShallow, nightDeep, deep), uNightK);

        // Soft underwater caustics on sunlit/moonlit outdoor pond pebbles ONLY (suppressed 92% inside shaded tree-base puddle!)
        float cWarp = hkNoise2(p * 3.1 + vec2(uTime * 0.28, -uTime * 0.20) - uFlowVec * uTime * 1.2);
        float cWarp2 = hkNoise2(p * 4.8 - vec2(uTime * 0.20, uTime * 0.32));
        float caustic = pow(clamp(cWarp * cWarp2 * 2.05, 0.0, 1.0), 4.2)
                      * (1.0 - deep * 0.52) * smoothstep(0.03, 0.18, edge) * (1.0 - uIndoor * 0.92);
        vec3 caustCol = mix(vec3(0.58, 0.90, 0.78), vec3(0.24, 0.54, 0.76), uNightK);

        vec3 waterBody = depthTint;
        bool hasTrueRefract = (uHasRefracted > 0.5 && uLowQuality < 0.5);
        if (hasTrueRefract) {
          vec2 screenUv = gl_FragCoord.xy / max(uDepthRes, vec2(1.0));
          // Depth-scaled gentle refraction offset (clamped smoothly to 0 at shoreline so dry stones never bleed in!)
          float refrAmp = (0.005 + 0.011 * depthFactor) * smoothstep(0.02, 0.20, edge) * mix(1.0, 0.42, uIndoor);
          vec2 refrUv = clamp(screenUv + grad * refrAmp, vec2(0.002), vec2(0.998));
          vec3 underRaw = texture2D(uRefractedMap, refrUv).rgb;
          // Auto-match color space: Bloom HDR blit is already Linear; direct-screen FramebufferTexture is sRGB -> decode to Linear!
          vec3 underCol = (uRefractIsLinear > 0.5) ? max(underRaw, vec3(0.0)) : pow(max(underRaw, vec3(0.0)), vec3(2.2));
          // Beer-Lambert stylized absorption: indoor puddle stays thin & transparent over dark tiles; pond gets rich jewel depth!
          float absorbD = clamp(physDepth * 0.95 + depthFactor * 0.22, 0.0, 1.25) * mix(1.0, 0.18, uIndoor);
          vec3 transmittance = exp(-absorbD * mix(vec3(0.68, 0.28, 0.20), vec3(0.56, 0.30, 0.18), uNightK));
          // Slightly dampen wet tiles beneath indoor puddle so it reads naturally moist instead of milky-bright
          vec3 wetUnder = underCol * mix(1.0, mix(0.76, 0.68, uNightK), uIndoor * smoothstep(0.01, 0.14, edge));
          waterBody = wetUnder * transmittance + depthTint * (1.0 - transmittance) * mix(0.52, 0.44, uNightK);
          waterBody += caustCol * caustic * mix(0.20, 0.10, uNightK);
        } else {
          waterBody = mix(depthTint * mix(1.0, 0.35, uNightK), depthTint, uNightK * 0.7);
          waterBody += caustCol * caustic * mix(0.18, 0.09, uNightK);
        }

        // 4. Makoto Shinkai / Ghibli Stylized Sky Wash + Celestial Glint (ZERO harsh photoreal black-glass mirror!)
        vec3 sunDirN = normalize(uSunDir);
        vec3 reflDir = reflect(-viewDir, N);
        float skyGrad = clamp(reflDir.y * 0.85 + 0.15, 0.0, 1.0);
        // Subtle 2-band hand-painted anime sky wash (soft cel zenith/horizon transition)
        float celSky = mix(skyGrad, floor(skyGrad * 3.0 + 0.35) / 3.0, 0.35);
        vec3 daySkyMirror = mix(uSkyRefl * 0.92, mix(uSkyRefl, uSunCol, 0.30 + uSunsetK * 0.44), 1.0 - celSky * 0.58);
        vec3 nightSkyMirror = mix(vec3(0.08, 0.16, 0.30), vec3(0.03, 0.065, 0.14), celSky);
        vec3 indoorShadeMirror = mix(vec3(0.09, 0.14, 0.15), vec3(0.012, 0.024, 0.040), uNightK);
        vec3 reflCol = mix(mix(daySkyMirror, nightSkyMirror, uNightK), indoorShadeMirror, uIndoor);
        vec3 emissiveReflBoost = vec3(0.0);

        // Optional planar reflection only when explicitly enabled via ?reflect=planar / ?reflect=only
        if (uWaterReflReady > 0.5 && uIndoor < 0.5) {
          vec2 wOff = grad * 0.18;
          vec4 rClip = uWaterReflMatrix * vec4(vSite.x + wOff.x, uWaterReflY, vSite.z + wOff.y, 1.0);
          vec2 uvR = rClip.xy / max(rClip.w, 1e-4);
          float rBorder = smoothstep(0.0, 0.04, uvR.x) * smoothstep(0.0, 0.04, 1.0 - uvR.x)
                        * smoothstep(0.0, 0.04, uvR.y) * smoothstep(0.0, 0.04, 1.0 - uvR.y);
          vec2 uvC = clamp(uvR, vec2(0.002), vec2(0.998));
          vec3 pRefl = texture2D(uWaterReflMap, uvC).rgb;
          reflCol = mix(reflCol, pRefl, rBorder * 0.42);
          float pReflLum = dot(pRefl, vec3(0.299, 0.587, 0.114));
          emissiveReflBoost = pRefl * smoothstep(0.38, 0.74, pReflLum) * rBorder * mix(0.35, 0.85, uNightK);
        }

        // Crisp sun / moon specular glints on perturbed ripples
        vec3 sunHalf = normalize(sunDirN + viewDir);
        float sunSpec = pow(max(dot(N, sunHalf), 0.0), mix(68.0, 112.0, uNightK));
        float celGlint = smoothstep(0.28, 0.56, sunSpec) * 0.55 + sunSpec * 0.45;
        vec3 celestialCol = mix(uSunCol, vec3(0.62, 0.84, 1.0), uNightK);
        vec3 reflContrib = reflCol + celestialCol * celGlint * outdoor * mix(0.42, 0.24, uNightK);

        // Soft anime stream whitewater glints along flow (never harsh opaque white stripes!)
        float streamFoam = 0.0;
        if (uFlow > 0.5) {
          float flowLine = hkNoise2(vec2(p.x * 6.0, p.y * 1.9 - uTime * 2.1));
          streamFoam = smoothstep(0.64, 0.88, flowLine) * mix(0.24, 0.08, uNightK);
        }

        // 5. Makoto Shinkai Painterly Light-Source Reflections on Water Ripples (zero lag, zero ghosting!)
        vec3 localRefl = vec3(0.0);
        for (int i = 0; i < ${MAX_WATER_LIGHTS}; i++) {
          vec4 lp = uWaterLightPos[i];
          vec4 lc = uWaterLightCol[i];
          if (lc.w <= 0.01) continue;
          vec3 toL = lp.xyz - vSite;
          float dist = length(toL);
          float maxR = max(lp.w, 1.2) * 1.35;
          if (dist > maxR) continue;
          vec3 Ldir = toL / max(dist, 0.001);
          float atten = pow(clamp(1.0 - dist / maxR, 0.0, 1.0), 1.65);
          // Stretched water-wave specular ribbon aligned strictly with real 3D light direction!
          vec3 H = normalize(Ldir + viewDir);
          float NdotH = max(dot(N, H), 0.0);
          float softBand = pow(NdotH, 16.0) * 0.34;
          float crispGlint = smoothstep(0.32, 0.62, pow(NdotH, 52.0)) * 0.65;
          float waveBreak = 0.65 + 0.35 * sin(p.x * 11.0 + p.y * 7.5 + uTime * 2.4);
          localRefl += lc.rgb * lc.w * atten * (softBand + crispGlint) * waveBreak
                     * mix(1.0, 0.24, uIndoor) * (0.38 + 0.62 * fresnel);
        }

        // 6. Delicate shoreline & rock-contact foam (suppressed on still indoor tree-base puddle!)
        float foamNoise = hkNoise2(p * 5.8 + vec2(uTime * 0.24, -uTime * 0.18) - uFlowVec * uTime * 1.1);
        float shoreLine = (1.0 - smoothstep(0.010, 0.075, edge + (foamNoise - 0.5) * 0.035))
                        * smoothstep(0.40, 0.74, foamNoise);
        float obsFoam = (uHasSceneDepth > 0.5 && uLowQuality < 0.5)
                        ? (1.0 - smoothstep(0.012, 0.085, physDepth + (foamNoise - 0.5) * 0.030)) * smoothstep(0.42, 0.78, foamNoise) * 0.52
                        : 0.0;
        float totalFoam = clamp((shoreLine * 0.44 + obsFoam * 0.40) * (1.0 - uIndoor * 0.94) + streamFoam, 0.0, 0.52) * mix(1.0, 0.46, uNightK);
        vec3 foamCol = mix(mix(vec3(0.88, 0.96, 0.95), uSunCol, uSunsetK * 0.30), vec3(0.24, 0.42, 0.58), uNightK);

        // Compose stylized anime crystal water: crystal-clear underwater + restrained sky wash + painterly lamp glints
        float reflWeight = clamp(fresnel * mix(0.36, 0.44, uNightK) * mix(1.0, 0.22, uIndoor), 0.03, 0.44);
        vec3 col = mix(waterBody, reflContrib, reflWeight);
        col += emissiveReflBoost * (0.35 + 0.65 * fresnel) + localRefl;
        col = mix(col, foamCol, totalFoam);
        vec3 ripTint = mix(vec3(0.74, 0.90, 0.92), vec3(0.38, 0.66, 0.84), uNightK);
        col += ripTint * (rings * 0.22 * mix(1.0, 0.35, uIndoor) + rainRip.z * 0.16 * outdoor) * mix(0.78, 0.44, uNightK);

        // When tRefracted is active, water surface already contains refracted pebbles/koi -> clean full opacity inside shore!
        // On Low tier fallback (no tRefracted), use crisp translucent alpha so pebbles remain visible.
        float finalAlpha = hasTrueRefract
          ? smoothstep(0.002, 0.036, edge)
          : (clamp(mix(0.20, 0.70, depthFactor) + uIndoor * 0.08 + reflWeight * 0.22 + totalFoam * 0.28, 0.14, 0.84) * smoothstep(0.002, 0.032, edge));

        gl_FragColor = vec4(col, finalAlpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `;
  }

  function createPolygonWater(points, height, kind, opts) {
    const T = _getTHREE();
    if (!T || !Array.isArray(points) || points.length < 3) return null;
    const o = opts || {};
    const shared = _ensureSharedUniforms();
    const shapeGeo = (typeof shapeGeometry === 'function')
      ? shapeGeometry(points)
      : (() => {
          const sh = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
          const g = new T.ShapeGeometry(sh);
          g.rotateX(-Math.PI / 2);
          return g;
        })();

    const attribute = shapeGeo.attributes.position;
    if (kind === 'stream' && attribute) {
      const mixFn = (a, b, t) => a + (b - a) * t;
      const clampFn = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
      for (let i = 0; i < attribute.count; i++) {
        const z = attribute.getZ(i);
        const y = z < 1.19 ? 0.362 : (z < 2.15 ? mixFn(0.305, 0.085, clampFn((z - 1.19) / 0.96, 0, 1)) : mixFn(0.085, -0.105, clampFn((z - 2.15) / 0.83, 0, 1)));
        attribute.setY(i, y);
      }
      shapeGeo.computeVertexNormals();
    }

    const edgesA = points.map(([x, z]) => new T.Vector2(x, z));
    const edgesB = edgesA.map((_, i) => edgesA[(i + 1) % edgesA.length]);
    const flowVec = Array.isArray(o.flowVec)
      ? new T.Vector2(Number(o.flowVec[0]) || 0, Number(o.flowVec[1]) || 0)
      : (kind === 'stream' ? new T.Vector2(0.0, 0.65) : (kind === 'river' ? new T.Vector2(0.45, 0.0) : new T.Vector2(0.06, 0.04)));

    const ripples = Array.isArray(o.ripples) && o.ripples.length === 3
      ? o.ripples
      : [
          new T.Vector4(3.45, 3.68, 3.83, 0.64),
          new T.Vector4(4.82, 4.83, 6.37, 2.13),
          new T.Vector4(2.34, 5.78, 6.89, 4.31),
        ];

    const material = new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      uniforms: {
        uTime: shared.uTime,
        uSunDir: shared.uSunDir,
        uSunCol: shared.uSunCol,
        uSkyRefl: shared.uSkyRefl,
        uNightK: shared.uNightK,
        uSunsetK: shared.uSunsetK,
        uRainLevel: shared.uRainLevel,
        uLowQuality: shared.uLowQuality,
        uSceneDepth: shared.uSceneDepth,
        uHasSceneDepth: shared.uHasSceneDepth,
        uRefractedMap: shared.uRefractedMap,
        uHasRefracted: shared.uHasRefracted,
        uRefractIsLinear: shared.uRefractIsLinear,
        uWaterReflMap: shared.uWaterReflMap,
        uWaterReflMatrix: shared.uWaterReflMatrix,
        uWaterReflReady: shared.uWaterReflReady,
        uWaterReflY: shared.uWaterReflY,
        uDepthRes: shared.uDepthRes,
        uCamNear: shared.uCamNear,
        uCamFar: shared.uCamFar,
        uIsOrtho: shared.uIsOrtho,
        uCamForward: shared.uCamForward,
        uWaterLightPos: shared.uWaterLightPos,
        uWaterLightCol: shared.uWaterLightCol,
        uFirst: { value: edgesA },
        uLast: { value: edgesB },
        uDeep: { value: kind === 'pond' || kind === 'river' ? 1.0 : 0.0 },
        uFlow: { value: kind === 'stream' || kind === 'river' ? 1.0 : 0.0 },
        uIndoor: { value: kind === 'interior' ? 1.0 : 0.0 },
        uFlowVec: { value: flowVec },
        uRipples: { value: ripples },
      },
      vertexShader: `
        varying vec3 vSite;
        void main() {
          vSite = (modelMatrix * vec4(position, 1.0)).xyz;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: _buildFragmentShader(points.length),
    });
    material.name = `hk_water_${kind || 'pond'}`;
    _materials.push(material);

    const parent = o.parent || ((typeof effects !== 'undefined' && effects) ? effects : null);
    const obj = (typeof mesh === 'function' && parent)
      ? mesh(shapeGeo, material, parent, false, false)
      : (() => {
          const m = new T.Mesh(shapeGeo, material);
          if (parent && typeof parent.add === 'function') parent.add(m);
          return m;
        })();
    obj.position.y = Number(height) || 0;
    obj.renderOrder = 2;
    obj.userData = obj.userData || {};
    obj.userData.__hkWater = true;
    obj.userData.waterKind = kind || 'pond';
    if (obj.layers && typeof obj.layers.enable === 'function') obj.layers.enable(WATER_LAYER);
    _waterMeshes.push(obj);
    return obj;
  }

  function syncDepth(depthTex, fullW, fullH, cam) {
    syncOpaque(null, depthTex, fullW, fullH, cam);
  }

  function syncOpaque(colorTex, depthTex, fullW, fullH, cam, isLinear) {
    const shared = _ensureSharedUniforms();
    shared.uSceneDepth.value = depthTex || null;
    shared.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
    if (shared.uRefractedMap && colorTex) shared.uRefractedMap.value = colorTex;
    if (shared.uHasRefracted) shared.uHasRefracted.value = colorTex ? 1.0 : 0.0;
    if (shared.uRefractIsLinear) shared.uRefractIsLinear.value = isLinear ? 1.0 : 0.0;
    const wx = global.HKWeatherUniforms;
    if (wx) {
      if (wx.uWaterReflMap && shared.uWaterReflMap) shared.uWaterReflMap.value = wx.uWaterReflMap.value;
      if (wx.uWaterReflMatrix && shared.uWaterReflMatrix) shared.uWaterReflMatrix.value = wx.uWaterReflMatrix.value;
      if (wx.uWaterReflReady && shared.uWaterReflReady) shared.uWaterReflReady.value = wx.uWaterReflReady.value;
      if (wx.uWaterReflY && shared.uWaterReflY) shared.uWaterReflY.value = wx.uWaterReflY.value;
    }
    if (shared.uDepthRes && shared.uDepthRes.value) shared.uDepthRes.value.set(Math.max(1, fullW || 1), Math.max(1, fullH || 1));
    if (cam) {
      shared.uCamNear.value = Number.isFinite(cam.near) ? cam.near : 0.1;
      shared.uCamFar.value = Number.isFinite(cam.far) ? cam.far : 130.0;
      shared.uIsOrtho.value = cam.isOrthographicCamera ? 1.0 : 0.0;
      if (typeof cam.getWorldDirection === 'function' && shared.uCamForward && shared.uCamForward.value) {
        cam.getWorldDirection(shared.uCamForward.value);
      }
    }
  }

  function syncLights(activeLights) {
    const shared = _ensureSharedUniforms();
    const posArr = shared.uWaterLightPos.value;
    const colArr = shared.uWaterLightCol.value;
    const list = Array.isArray(activeLights) ? activeLights : [];
    for (let i = 0; i < MAX_WATER_LIGHTS; i++) {
      const it = list[i];
      if (it && it.intensity > 0.01) {
        posArr[i].set(it.x, it.y, it.z, Math.max(1.2, it.distance || 5.0));
        colArr[i].set(it.r, it.g, it.b, Math.min(2.2, it.intensity * 0.26));
      } else {
        posArr[i].set(0, -999, 0, 1.0);
        colArr[i].set(0, 0, 0, 0);
      }
    }
    const wx = global.HKWeatherUniforms;
    if (wx) {
      if (wx.uSceneLightPos && wx.uSceneLightPos.value !== posArr) wx.uSceneLightPos.value = posArr;
      if (wx.uSceneLightCol && wx.uSceneLightCol.value !== colArr) wx.uSceneLightCol.value = colArr;
    }
  }

  function getSharedUniforms() {
    return _ensureSharedUniforms();
  }

  function registerExternalWater(mat, meshObj) {
    if (mat && _materials.indexOf(mat) < 0) _materials.push(mat);
    if (meshObj && _waterMeshes.indexOf(meshObj) < 0) {
      if (meshObj.layers && typeof meshObj.layers.enable === 'function') meshObj.layers.enable(WATER_LAYER);
      _waterMeshes.push(meshObj);
    }
  }

  const api = {
    __hkWaterSystem: true,
    version: '2.2.0',
    MAX_WATER_LIGHTS,
    WATER_LAYER,
    createPolygonWater,
    registerExternalWater,
    getWaterMeshes: () => _waterMeshes,
    syncDepth,
    syncOpaque,
    syncLights,
    getSharedUniforms,
    getMaterialCount: () => _materials.length,
  };

  global.HKWaterSystem = api;
  HKRuntime.waterSystem = api;
})(typeof window !== 'undefined' ? window : globalThis);
