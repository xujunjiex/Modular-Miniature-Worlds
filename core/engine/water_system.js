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
  const _materials = [];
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
      uniform float uIsOrtho, uCamNear, uCamFar, uHasSceneDepth;
      uniform sampler2D uSceneDepth;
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

        // 2. Perturbed flowing surface normal N + raindrop ripple perturbation
        float eps = 0.06;
        float h0 = hkWaterHeight(p, uTime, uFlowVec);
        float hx = hkWaterHeight(p + vec2(eps, 0.0), uTime, uFlowVec);
        float hz = hkWaterHeight(p + vec2(0.0, eps), uTime, uFlowVec);
        float normalStrength = mix(0.26, 0.44, uFlow);
        vec2 grad = vec2(hx - h0, hz - h0) / eps * normalStrength;

        vec3 rainRip = hkRainRipples(p, uTime, uRainLevel * (1.0 - uIndoor * 0.85));
        grad += rainRip.xy * 0.95;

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
        float fresnel = 0.06 + 0.94 * pow(1.0 - NdotV, 3.4);

        // 3. Beer-Lambert water absorption palette (crystal shallow -> rich deep glass, zero plastic opacity!)
        float outdoor = 1.0 - uIndoor;
        float dayK = 1.0 - uNightK;
        float nightDim = mix(1.0, 0.24, uNightK);

        vec3 dayShallow = vec3(0.24, 0.58, 0.48);
        vec3 dayDeep    = vec3(0.04, 0.28, 0.30);
        vec3 dayWater   = mix(dayShallow, dayDeep, deep);
        dayWater = mix(dayWater, vec3(0.09, 0.36, 0.35), uIndoor * 0.65);

        vec3 nightShallow = vec3(0.032, 0.135, 0.195);
        vec3 nightDeep    = vec3(0.010, 0.046, 0.096);
        vec3 nightWater   = mix(nightShallow, nightDeep, deep);
        vec3 waterBody    = mix(dayWater * nightDim, nightWater, uNightK * 0.85);

        // Subtle underwater caustic shimmer (daytime & soft moonlit shallow)
        float cWarp = hkNoise2(p * 3.4 + vec2(uTime * 0.35, -uTime * 0.28) - uFlowVec * uTime * 1.4);
        float cWarp2 = hkNoise2(p * 5.2 - vec2(uTime * 0.28, uTime * 0.40));
        float caustic = pow(clamp(cWarp * cWarp2 * 2.2, 0.0, 1.0), 4.0) * (1.0 - deep * 0.65);
        vec3 caustCol = mix(vec3(0.55, 0.86, 0.72), vec3(0.24, 0.56, 0.74), uNightK);
        waterBody += caustCol * caustic * mix(0.24, 0.12, uNightK) * smoothstep(0.02, 0.15, edge);

        // 4. Fresnel Sky / Sunset / Moon mirror reflection
        vec3 sunDirN = normalize(uSunDir);
        vec3 reflDir = reflect(-viewDir, N);
        float skyGrad = clamp(reflDir.y * 0.85 + 0.15, 0.0, 1.0);
        vec3 daySkyMirror = mix(uSkyRefl, mix(uSkyRefl, uSunCol, 0.42 + uSunsetK * 0.45), 1.0 - skyGrad * 0.55);
        vec3 nightSkyMirror = mix(vec3(0.11, 0.21, 0.36), vec3(0.04, 0.09, 0.18), skyGrad);
        vec3 skyMirror = mix(daySkyMirror, nightSkyMirror, uNightK);

        // Crisp sun / moon specular glints on perturbed ripples
        vec3 sunHalf = normalize(sunDirN + viewDir);
        float sunSpec = pow(max(dot(N, sunHalf), 0.0), mix(56.0, 92.0, uNightK));
        float celGlint = smoothstep(0.22, 0.48, sunSpec) * 0.65 + sunSpec * 0.55;
        vec3 celestialCol = mix(uSunCol, vec3(0.62, 0.84, 1.0), uNightK);
        vec3 skyContrib = skyMirror + celestialCol * celGlint * outdoor * mix(0.55, 0.38, uNightK);

        // Stream whitewater streaks along flow
        float streamFoam = 0.0;
        if (uFlow > 0.5) {
          float flowLine = hkNoise2(vec2(p.x * 6.5, p.y * 1.9 - uTime * 2.2));
          streamFoam = smoothstep(0.58, 0.82, flowLine) * 0.45 * (1.0 - uNightK * 0.55);
        }

        // 5. Dynamic Real-Light Water Reflections (ZERO hardcoded coordinates!)
        vec3 localRefl = vec3(0.0);
        for (int i = 0; i < ${MAX_WATER_LIGHTS}; i++) {
          vec4 lp = uWaterLightPos[i];
          vec4 lc = uWaterLightCol[i];
          if (lc.w <= 0.005) continue;
          vec3 toL = lp.xyz - vSite;
          float dist = length(toL);
          float maxR = max(lp.w, 1.0);
          if (dist > maxR * 1.45) continue;
          vec3 Ldir = toL / max(dist, 0.001);
          float atten = pow(clamp(1.0 - dist / (maxR * 1.45), 0.0, 1.0), 1.65);
          // Liquid shimmering specular reflection ribbon (selective crisp highlights on deep glassy water)
          vec3 H = normalize(Ldir + viewDir);
          float NdotH = max(dot(N, H), 0.0);
          float specRibbon = pow(NdotH, 52.0) * 0.82 + pow(NdotH, 16.0) * 0.10;
          // Subtle localized shimmer without washing out deep water contrast
          float waterScatter = clamp(Ldir.y + 0.15, 0.0, 1.0) * 0.025;
          float indoorDamp = mix(1.0, 0.32, uIndoor);
          localRefl += lc.rgb * lc.w * atten * indoorDamp * (specRibbon * (0.40 + 0.60 * fresnel) + waterScatter);
        }

        // 6. Organic broken shoreline & rock-contact foam + raindrop ring glints
        float foamNoise = hkNoise2(p * 5.8 + vec2(uTime * 0.24, -uTime * 0.18) - uFlowVec * uTime * 1.1);
        float shoreLine = (1.0 - smoothstep(0.012, 0.095, edge + (foamNoise - 0.5) * 0.045))
                        * smoothstep(0.32, 0.70, foamNoise);
        float obsFoam = (uHasSceneDepth > 0.5 && uLowQuality < 0.5)
                        ? (1.0 - smoothstep(0.015, 0.11, physDepth + (foamNoise - 0.5) * 0.04)) * smoothstep(0.38, 0.74, foamNoise) * 0.72
                        : 0.0;
        float totalFoam = clamp(shoreLine * 0.58 + obsFoam * 0.52 + streamFoam, 0.0, 0.72);
        vec3 foamCol = mix(mix(vec3(0.86, 0.95, 0.94), uSunCol, uSunsetK * 0.30), vec3(0.30, 0.52, 0.66), uNightK);

        // Compose glassy water: Beer-Lambert body + Fresnel mirror + real light ribbons + foam & ripples
        float reflWeight = clamp(fresnel * mix(0.68, 0.78, uNightK) * (0.35 + 0.65 * outdoor), 0.06, 0.76);
        vec3 col = mix(waterBody, skyContrib, reflWeight);
        col += localRefl;
        col = mix(col, foamCol, totalFoam);
        vec3 ripTint = mix(vec3(0.75, 0.90, 0.92), vec3(0.45, 0.76, 0.94), uNightK);
        col += ripTint * (rings * 0.34 + rainRip.z * 0.24) * mix(0.85, 0.52, uNightK);

        // Crystal-clear shallow shoreline alpha -> rich translucent deep glass (NEVER an opaque plastic plate!)
        float baseAlpha = mix(0.20, 0.74, depthFactor) + uIndoor * 0.10;
        float specAlpha = clamp(reflWeight * 0.24 + length(localRefl) * 0.28 + totalFoam * 0.30 + rainRip.z * 0.12, 0.0, 0.38);
        float finalAlpha = clamp(baseAlpha + specAlpha, 0.14, 0.88) * smoothstep(0.002, 0.032, edge);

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
    return obj;
  }

  function syncDepth(depthTex, fullW, fullH, cam) {
    const shared = _ensureSharedUniforms();
    shared.uSceneDepth.value = depthTex || null;
    shared.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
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

  const api = {
    __hkWaterSystem: true,
    version: '1.0.0',
    MAX_WATER_LIGHTS,
    createPolygonWater,
    syncDepth,
    syncLights,
    getSharedUniforms,
    getMaterialCount: () => _materials.length,
  };

  global.HKWaterSystem = api;
  HKRuntime.waterSystem = api;
})(typeof window !== 'undefined' ? window : globalThis);
