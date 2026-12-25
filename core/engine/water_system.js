/**
 * core/engine/water_system.js — Unified Single-Program PBR Water Kernel (HKWaterSystem v3.0)
 * =============================================================================
 * Modeled directly on clean miniature optics (YiHuiShiBY/glass-town benchmark):
 *   - ONE single MeshPhysicalMaterial shader program shared by ALL zones
 *     (Zone 01 pond / indoor puddle / stream + Zone 06 river + future zones)
 *   - Native PBR transparency + receiveShadow + IBL + real scene lights + HDR Bloom
 *     (ZERO full-screen refraction copy/blit, ZERO MSAA conflicts, ZERO per-N GLSL variants)
 *   - 3-layer drifting height field with screen-footprint fwidth() anti-aliasing
 *     and restrained physical normal strength k = 0.019 (ZERO leopard/waffle artifacts)
 *   - Pure-gradient raindrop splash() perturbing normals ONLY (ZERO painted white rings)
 *   - Specular alpha preservation so real lamp/sun/moon reflections glisten cleanly over clear shallows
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
  const MAX_BIO_LIGHTS = 8;
  const WATER_LAYER = 3;
  const _materials = [];
  const _waterMeshes = [];
  let _sharedUniforms = null;
  // Underwater bioluminescent source registry (zero per-frame allocation).
  const _bioById = new Map();
  const _bioEntries = [];
  const _bioTopEntries = new Array(MAX_BIO_LIGHTS).fill(null);
  const _bioTopScore = new Float32Array(MAX_BIO_LIGHTS);
  let _bioFocus = { x: 0, y: 0, z: 0 };
  let _bioTmp = { x: 0, y: 0, z: 0 };
  let _bioTmpColor = null;

  const _WATER_REFLECTION_GLSL = `
    uniform sampler2D uWaterReflMap;
    uniform float uWaterReflReady;
    uniform mat4 uWaterReflMatrix;
    uniform float uWaterReflY;
    uniform vec4 uSubBioPos[${MAX_BIO_LIGHTS}];
    uniform vec4 uSubBioCol[${MAX_BIO_LIGHTS}];
  `;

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
    const bioPos = [];
    const bioCol = [];
    for (let i = 0; i < MAX_BIO_LIGHTS; i++) {
      bioPos.push(mkV4(0, -999, 0, 1));
      bioCol.push(mkV4(0, 0, 0, 0));
    }

    const wx = global.HKWeatherUniforms || {};
    if (wx.uSceneLightPos) wx.uSceneLightPos.value = lightPos;
    if (wx.uSceneLightCol) wx.uSceneLightCol.value = lightCol;
    // Publish the 8-slot underwater bio-light uniforms on the shared weather uniform bus too,
    // so any future shader/material can sample the same pool without extra wiring.
    if (!wx.uSubBioPos) wx.uSubBioPos = { value: bioPos };
    if (!wx.uSubBioCol) wx.uSubBioCol = { value: bioCol };

    _sharedUniforms = {
      uTime: (typeof clockUniform !== 'undefined' && clockUniform) ? clockUniform : { value: 0 },
      uSunDir: (typeof globalSunDir !== 'undefined' && globalSunDir) ? globalSunDir : { value: mkV3(0.42, 0.82, 0.38) },
      uSunCol: (typeof globalSunCol !== 'undefined' && globalSunCol) ? globalSunCol : { value: T ? new T.Color(0xffe8b6) : { r: 1, g: 0.91, b: 0.71 } },
      uSkyRefl: (typeof globalSkyRefl !== 'undefined' && globalSkyRefl) ? globalSkyRefl : { value: T ? new T.Color(0xcde2ec) : { r: 0.8, g: 0.89, b: 0.93 } },
      uNightK: (typeof globalNightK !== 'undefined' && globalNightK) ? globalNightK : { value: 0 },
      uSunsetK: (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? globalSunsetK : { value: 0 },
      uRainLevel: wx.uRainLevel || { value: 0 },
      uStormIntensity: wx.uStormIntensity || { value: 0 },
      uWetness: wx.uWetness || { value: 0 },
      uLowQuality: wx.uLowQuality || { value: 0 },
      // Live planar water reflection (HKPlanarReflector role:'water'); reference the bus uniforms directly.
      uWaterReflMap: wx.uWaterReflMap || { value: null },
      uWaterReflReady: wx.uWaterReflReady || { value: 0 },
      uWaterReflMatrix: wx.uWaterReflMatrix || { value: T ? new T.Matrix4() : null },
      uWaterReflY: wx.uWaterReflY || { value: -0.106 },
      uSubBioPos: { value: bioPos },
      uSubBioCol: { value: bioCol },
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
    // Ensure the weather uniform bus exposes the same uniform objects (hosts that pre-date the water
    // reflection uniforms get them lazily so HKPlanarReflector can publish into the live references).
    const wu = global.HKWeatherUniforms;
    if (wu) {
      if (!wu.uWaterReflMap) wu.uWaterReflMap = _sharedUniforms.uWaterReflMap;
      if (!wu.uWaterReflReady) wu.uWaterReflReady = _sharedUniforms.uWaterReflReady;
      if (!wu.uWaterReflMatrix) wu.uWaterReflMatrix = _sharedUniforms.uWaterReflMatrix;
      if (!wu.uWaterReflY) wu.uWaterReflY = _sharedUniforms.uWaterReflY;
      if (!wu.uSubBioPos) wu.uSubBioPos = _sharedUniforms.uSubBioPos;
      if (!wu.uSubBioCol) wu.uSubBioCol = _sharedUniforms.uSubBioCol;
    }
    return _sharedUniforms;
  }

  const PRESETS = {
    pond: {
      shallowDay: 0x7dd6c8,
      deepDay: 0x196e7d,
      shallowNight: 0x265d75,
      deepNight: 0x07263f,
      alphaRange: [0.24, 0.56],
      roughness: 0.185,
      envMapIntensity: 0.52,
      indoor: 0.0,
      isFlow: 0.0,
    },
    interior: {
      shallowDay: 0x38585c,
      deepDay: 0x223b42,
      shallowNight: 0x122633,
      deepNight: 0x0a1824,
      alphaRange: [0.10, 0.24],
      roughness: 0.16,
      envMapIntensity: 0.28,
      indoor: 1.0,
      isFlow: 0.0,
    },
    stream: {
      shallowDay: 0x8be0d4,
      deepDay: 0x2f8e98,
      shallowNight: 0x28627a,
      deepNight: 0x0d3048,
      alphaRange: [0.28, 0.48],
      roughness: 0.19,
      envMapIntensity: 0.48,
      indoor: 0.0,
      isFlow: 1.0,
    },
    river: {
      shallowDay: 0x6ecac0,
      deepDay: 0x145a6e,
      shallowNight: 0x1f556e,
      deepNight: 0x05213a,
      alphaRange: [0.34, 0.68],
      roughness: 0.185,
      envMapIntensity: 0.54,
      indoor: 0.0,
      isFlow: 1.0,
    },
  };

  const WATER_GLSL_COMMON = `
    varying vec3 vWaterWorld;
    varying float vEdgeDist;
    uniform float uTime, uNightK, uSunsetK, uRainLevel, uStormIntensity, uIndoor, uIsFlow, uUseEdgeAttr;
    uniform vec2 uFlowVec, uWaterCenter, uWaterRadius, uAlphaRange;
    uniform vec3 uShallowDay, uDeepDay, uShallowNight, uDeepNight;

    float hkWHash(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float hkWNoise(vec2 p) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      return mix(mix(hkWHash(i), hkWHash(i + vec2(1.0, 0.0)), u.x),
                 mix(hkWHash(i + vec2(0.0, 1.0)), hkWHash(i + vec2(1.0, 1.0)), u.x), u.y);
    }
    // Pure normal-gradient raindrop splash + delicate wavefront glint (returns vec3(gx, gz, crest))
    // duty: sparse/light cells for gentle drizzle (0.40) -> dense layered cells for thunderstorm (0.72)
    vec3 hkWSplash(vec2 p, float t, float duty) {
      vec2 grid = floor(p);
      float seed = hkWHash(grid + 0.56);
      float life = fract(seed * 7.0 + t * (1.35 + seed * 0.75));
      // Natural duty cycle so raindrops feel organic, never a uniform polka-dot grid
      if (life > duty) return vec3(0.0);
      float nl = life / duty;
      vec2 v = fract(p) - 0.34 - 0.32 * vec2(seed, hkWHash(grid - 2.2));
      float radius = length(v);
      float front = radius - 0.34 * nl;
      float env = (1.0 - nl) * smoothstep(0.0, 0.10, nl);
      float wave = exp(-260.0 * front * front) * env;
      vec2 grad = v / max(0.001, radius) * sin(90.0 * front) * wave;
      // Razor-thin delicate capillary crest (never thick grey bullseye rings!)
      float crest = exp(-680.0 * front * front) * env;
      return vec3(grad, crest);
    }
    // 3-layer drifting capillary wave height with distance fine-detail fadeout (ZERO aliasing / ZERO waffle grid)
    float hkWHeight(vec2 p, float t, float fine, vec2 flowV) {
      vec2 pf = p - flowV * t * 0.55;
      vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * pf;
      vec2 p3 = mat2(0.28, 0.96, -0.96, 0.28) * pf;
      return hkWNoise(pf * 4.5 + vec2(t * 0.28, t * 0.17)) * 0.55
           + hkWNoise(p2 * 11.5 - vec2(t * 0.34, t * 0.21)) * 0.30
           + hkWNoise(p3 * 23.0 + vec2(t * 0.42, -t * 0.29)) * 0.15 * fine;
    }
  `;

  function createWaterMaterial(kind, opts) {
    const T = _getTHREE();
    if (!T) return null;
    const o = opts || {};
    const shared = _ensureSharedUniforms();
    const preset = PRESETS[kind] || PRESETS.pond;

    const flowVec = Array.isArray(o.flowVec)
      ? new T.Vector2(Number(o.flowVec[0]) || 0, Number(o.flowVec[1]) || 0)
      : (kind === 'stream' ? new T.Vector2(0.0, 0.55) : (kind === 'river' ? new T.Vector2(0.42, 0.0) : new T.Vector2(0.04, 0.03)));
    const center = Array.isArray(o.center)
      ? new T.Vector2(Number(o.center[0]) || 0, Number(o.center[1]) || 0)
      : new T.Vector2(0, 0);
    const radius = Array.isArray(o.radius)
      ? new T.Vector2(Math.max(0.15, Number(o.radius[0]) || 1), Math.max(0.15, Number(o.radius[1]) || 1))
      : new T.Vector2(2.0, 2.0);
    const alphaRange = Array.isArray(o.alphaRange) ? o.alphaRange : preset.alphaRange;

    const uniforms = {
      uTime: shared.uTime,
      uNightK: shared.uNightK,
      uSunsetK: shared.uSunsetK,
      uRainLevel: shared.uRainLevel,
      uStormIntensity: shared.uStormIntensity,
      uIndoor: { value: o.indoor != null ? Number(o.indoor) : preset.indoor },
      uIsFlow: { value: o.isFlow != null ? Number(o.isFlow) : preset.isFlow },
      uUseEdgeAttr: { value: o.useEdgeAttr ? 1.0 : 0.0 },
      uFlowVec: { value: flowVec },
      uWaterCenter: { value: center },
      uWaterRadius: { value: radius },
      uAlphaRange: { value: new T.Vector2(alphaRange[0], alphaRange[1]) },
      uShallowDay: { value: new T.Color(o.shallowDay != null ? o.shallowDay : preset.shallowDay) },
      uDeepDay: { value: new T.Color(o.deepDay != null ? o.deepDay : preset.deepDay) },
      uShallowNight: { value: new T.Color(o.shallowNight != null ? o.shallowNight : preset.shallowNight) },
      uDeepNight: { value: new T.Color(o.deepNight != null ? o.deepNight : preset.deepNight) },
      uWaterReflMap: shared.uWaterReflMap,
      uWaterReflReady: shared.uWaterReflReady,
      uWaterReflMatrix: shared.uWaterReflMatrix,
      uWaterReflY: shared.uWaterReflY,
      uSubBioPos: shared.uSubBioPos,
      uSubBioCol: shared.uSubBioCol,
    };

    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const matOpts = {
      color: 0xffffff,
      roughness: o.roughness != null ? Number(o.roughness) : preset.roughness,
      metalness: 0.0,
      envMapIntensity: o.envMapIntensity != null ? Number(o.envMapIntensity) : preset.envMapIntensity,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    };
    if (T.MeshPhysicalMaterial) {
      matOpts.ior = 1.33;
      matOpts.specularIntensity = 0.31;
    }
    const material = new MatCtor(matOpts);
    material.name = `hk_water_${kind || 'pond'}`;
    material.userData = material.userData || {};
    material.userData.__hkWaterMat = true;
    material.userData.waterUniforms = uniforms;
    material.customProgramCacheKey = () => 'hk_water_pbr_v3';

    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nattribute float aEdgeDist;\nvarying vec3 vWaterWorld;\nvarying float vEdgeDist;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvEdgeDist = aEdgeDist;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${WATER_GLSL_COMMON}\n${_WATER_REFLECTION_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float hkWDeep = (uUseEdgeAttr > 0.5)
            ? clamp(vEdgeDist, 0.0, 1.0)
            : clamp(1.0 - length((vWaterWorld.xz - uWaterCenter) / max(uWaterRadius, vec2(0.12))), 0.0, 1.0);
          hkWDeep = smoothstep(0.0, 0.92, hkWDeep);
          vec3 hkShallow = mix(uShallowDay, uShallowNight, uNightK);
          vec3 hkDeepCol = mix(uDeepDay, uDeepNight, uNightK);
          hkShallow = mix(hkShallow, hkShallow * vec3(1.12, 0.95, 0.86), uSunsetK * (1.0 - uIndoor) * 0.45);
          diffuseColor.rgb = mix(hkShallow, hkDeepCol, hkWDeep);
          diffuseColor.a = mix(uAlphaRange.x, uAlphaRange.y, hkWDeep);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float hkRainCrest = 0.0;
          vec3 hkWaveWorldN = vec3(0.0, 1.0, 0.0);
          {
            vec2 wp = vWaterWorld.xz;
            float px = length(fwidth(wp));
            float fine = 1.0 - smoothstep(0.008, 0.03, px);
            float e = max(0.012, px * 1.5);
            float h0 = hkWHeight(wp, uTime, fine, uFlowVec);
            vec2 g = vec2(
              hkWHeight(wp + vec2(e, 0.0), uTime, fine, uFlowVec) - h0,
              hkWHeight(wp + vec2(0.0, e), uTime, fine, uFlowVec) - h0
            ) / e;
            float k = 0.019 * mix(0.52, 1.0, fine) * mix(1.0, 0.42, uIndoor) * mix(1.0, 1.25, uIsFlow);
            g *= k;
            if (uRainLevel > 0.01 && uIndoor < 0.5) {
              float rK = clamp(uRainLevel, 0.0, 1.0);
              float stormK = clamp(uStormIntensity, 0.0, 1.0);
              float duty = mix(0.40, 0.72, stormK);
              float rippleGain = mix(0.55, 1.0, stormK);
              vec3 sp1 = hkWSplash(wp * 2.1, uTime, duty);
              vec3 sp2 = hkWSplash(wp * 3.1 - 3.2, uTime + 0.47, duty);
              vec2 gradSum = sp1.xy + sp2.xy * 0.78;
              float crestSum = sp1.z + sp2.z * 0.78;
              if (stormK > 0.35) {
                vec3 sp3 = hkWSplash(wp * 4.3 + 1.7, uTime + 0.83, duty);
                gradSum += sp3.xy * 0.58;
                crestSum += sp3.z * 0.58;
              }
              g += gradSum * rK * rippleGain * mix(0.22, 0.58, fine);
              hkRainCrest = clamp(crestSum * rK * rippleGain * mix(0.45, 1.0, fine), 0.0, 1.0);
            }
            // 3-layer anti-aliased wave normal in world space (drives liquid reflection distortion + bio caustics)
            hkWaveWorldN = normalize(vec3(-g.x, 1.0, -g.y));
            normal = normalize(normal - mat3(viewMatrix) * vec3(g.x, 0.0, g.y));
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += mix(hkShallow, hkDeepCol, hkWDeep) * (0.015 + uNightK * 0.14) * (1.0 - uIndoor * 0.90);
          vec3 hkCrestCol = mix(vec3(0.45, 0.62, 0.68), vec3(0.16, 0.28, 0.42), uNightK);
          totalEmissiveRadiance += hkCrestCol * hkRainCrest * 0.42 * (1.0 - uIndoor);`)
        .replace('#include <opaque_fragment>', `
          vec3 hkViewW = normalize(cameraPosition - vWaterWorld);
          float hkNdotV = clamp(dot(hkWaveWorldN, hkViewW), 0.0, 1.0);
          {
            // [Real Planar Water Reflection] 3-tap 1.5-texel liquid-normal distortion (zero ghosting,
            // hand-painted watercolor feel) fused with physical grazing-angle Fresnel. Top-down stays
            // crystal clear (cobbles / koi / waterweed visible); grazing angles mirror tram, dock,
            // broken bridge, bank trees and warm lamps.
            if (uWaterReflReady > 0.5 && gl_FrontFacing) {
              vec2 hkRipOff = hkWaveWorldN.xz * 0.055;
              vec4 hkReflClip = uWaterReflMatrix * vec4(vWaterWorld.x + hkRipOff.x, uWaterReflY, vWaterWorld.z + hkRipOff.y, 1.0);
              vec2 hkRuv = hkReflClip.xy / max(hkReflClip.w, 1e-4);
              float hkBorder = smoothstep(0.0, 0.04, hkRuv.x) * smoothstep(0.0, 0.04, 1.0 - hkRuv.x)
                             * smoothstep(0.0, 0.04, hkRuv.y) * smoothstep(0.0, 0.04, 1.0 - hkRuv.y);
              vec2 hkRuvC = clamp(hkRuv, vec2(0.002), vec2(0.998));
              vec3 hr0 = texture2D(uWaterReflMap, hkRuvC).rgb;
              vec3 hr1 = texture2D(uWaterReflMap, clamp(hkRuvC + vec2(0.0028, 0.0048), vec2(0.002), vec2(0.998))).rgb;
              vec3 hr2 = texture2D(uWaterReflMap, clamp(hkRuvC - vec2(0.0028, 0.0048), vec2(0.002), vec2(0.998))).rgb;
              vec3 hkReflRaw = hr0 * 0.50 + (hr1 + hr2) * 0.25;
              // Tint reflected darks toward clear glass-town teal so water never turns into a black mirror
              vec3 hkReflTint = mix(vec3(0.84, 0.95, 0.96), vec3(0.74, 0.88, 0.99), uNightK);
              vec3 hkReflCol = mix(hkReflRaw, hkReflRaw * hkReflTint, 0.30);
              float hkFresnel = 0.14 + 0.62 * pow(1.0 - hkNdotV, 3.0);
              float hkReflK = clamp(hkFresnel, 0.0, 0.78) * hkBorder;
              outgoingLight = mix(outgoingLight, hkReflCol, hkReflK);
              // Luminous lamp/sign reflections glisten on the water at night
              float hkReflLum = dot(hkReflRaw, vec3(0.299, 0.587, 0.114));
              vec3 hkEmRefl = hkReflRaw * smoothstep(0.42, 0.80, hkReflLum);
              hkEmRefl = hkEmRefl / (vec3(1.0) + hkEmRefl * 0.6);
              outgoingLight += hkEmRefl * hkBorder * (0.10 + 0.42 * hkFresnel) * mix(0.40, 1.0, uNightK);
            }
            // [Underwater Bio Lights] Tight pinpoint bioluminescence + wave-crest caustic shimmer:
            // each slot radius is already pre-scaled by 0.48 (see registerBioLight), broad milky
            // volume scatter is kept at 18% of the old level, and the highlight energy moves
            // into razor-tight jade/amber caustic threads that twinkle with the 3-layer wave
            // crests — dark, clear indigo river water instead of 4 white flashlight discs.
            vec3 hkBioAcc = vec3(0.0);
            if (uIndoor < 0.5) {
              float hkCrest = pow(clamp(length(hkWaveWorldN.xz) * 7.5, 0.0, 1.0), 1.8);
              for (int i = 0; i < ${MAX_BIO_LIGHTS}; i++) {
                vec4 hkBp = uSubBioPos[i];
                vec4 hkBc = uSubBioCol[i];
                if (hkBc.w > 0.001) {
                  vec2 hkDxz = vWaterWorld.xz - hkBp.xz;
                  float hkD2 = dot(hkDxz, hkDxz);
                  float hkR2 = max(0.02, hkBp.w * hkBp.w);
                  float hkVol = exp(-hkD2 / (hkR2 * 0.42));
                  float hkCrestVol = exp(-hkD2 / (hkR2 * 0.24)) * hkCrest;
                  float hkAtt = (hkVol * 0.18 + hkCrestVol * 1.35) * hkBc.w;
                  hkBioAcc += hkBc.rgb * hkAtt;
                }
              }
              // Only true night / late dusk wakes the scatter (white-day baseline is exactly 0.0).
              float hkBioNight = smoothstep(0.18, 0.78, uNightK);
              vec3 hkBioGlow = hkBioAcc * hkBioNight;
              hkBioGlow = hkBioGlow / (vec3(1.0) + hkBioGlow * 1.35);
              outgoingLight += hkBioGlow * 0.82;
            }
          }
          diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.3333)) * 0.9 + hkRainCrest * 0.22, 0.0, 0.94);
          #include <opaque_fragment>`);
    };
    material.onBeforeRender = _onWaterBeforeRender;

    _materials.push(material);
    return material;
  }

  // ===========================================================================
  // createWaterSectionMaterial(kind, opts) — 全图统一垂直水断面材质
  //   opts: { topY, bottomY, side, autoBounds }
  //   复用 PRESETS[kind] 的浅/深水色、alphaRange 与共享 uTime/uNightK/uSunsetK，
  //   沿 topY -> bottomY 平滑过渡到同一套清透蓝青水色与透明度，彻底取代乳白磨砂白条。
  // ===========================================================================
  let _sectionBox = null;
  function createWaterSectionMaterial(kind, opts) {
    const T = _getTHREE();
    if (!T) return null;
    const o = opts || {};
    const shared = _ensureSharedUniforms();
    const preset = PRESETS[kind] || PRESETS.pond;
    const alphaRange = Array.isArray(o.alphaRange) ? o.alphaRange : preset.alphaRange;
    const topY = Number.isFinite(Number(o.topY)) ? Number(o.topY) : 0.0;
    const bottomY = Number.isFinite(Number(o.bottomY)) ? Number(o.bottomY) : (topY - 1.0);
    const sideVal = typeof o.side === 'string'
      ? (o.side === 'double' ? T.DoubleSide : (o.side === 'back' ? T.BackSide : T.FrontSide))
      : (o.side != null ? o.side : T.DoubleSide);

    const uniforms = {
      uTime: shared.uTime,
      uNightK: shared.uNightK,
      uSunsetK: shared.uSunsetK,
      uShallowDay: { value: new T.Color(o.shallowDay != null ? o.shallowDay : preset.shallowDay) },
      uDeepDay: { value: new T.Color(o.deepDay != null ? o.deepDay : preset.deepDay) },
      uShallowNight: { value: new T.Color(o.shallowNight != null ? o.shallowNight : preset.shallowNight) },
      uDeepNight: { value: new T.Color(o.deepNight != null ? o.deepNight : preset.deepNight) },
      uAlphaRange: { value: new T.Vector2(alphaRange[0], alphaRange[1]) },
      uHkSecTopY: { value: topY },
      uHkSecBottomY: { value: bottomY },
    };

    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const matOpts = {
      color: 0xffffff,
      roughness: o.roughness != null ? Number(o.roughness) : preset.roughness,
      metalness: 0.0,
      envMapIntensity: o.envMapIntensity != null ? Number(o.envMapIntensity) : preset.envMapIntensity,
      transparent: true,
      depthWrite: false,
      side: sideVal,
      forceSinglePass: true,
    };
    if (T.MeshPhysicalMaterial) {
      matOpts.ior = 1.33;
      matOpts.specularIntensity = 0.31;
    }
    const material = new MatCtor(matOpts);
    material.name = `hk_water_section_${kind || 'pond'}`;
    material.userData = material.userData || {};
    material.userData.__hkWaterSectionMat = true;
    material.userData.hkReceiveShadow = true;
    material.userData.receiveShadow = true;
    material.userData.waterUniforms = uniforms;
    material.userData.setSectionBounds = (tY, bY) => {
      const tn = Number(tY), bn = Number(bY);
      if (Number.isFinite(tn)) uniforms.uHkSecTopY.value = tn;
      if (Number.isFinite(bn)) uniforms.uHkSecBottomY.value = bn;
    };
    material.customProgramCacheKey = () => 'hk_water_section_v1';

    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vHkSectionWorld;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvHkSectionWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          varying vec3 vHkSectionWorld;
          uniform float uTime, uNightK, uSunsetK;
          uniform vec3 uShallowDay, uDeepDay, uShallowNight, uDeepNight;
          uniform vec2 uAlphaRange;
          uniform float uHkSecTopY, uHkSecBottomY;
        `)
        .replace('#include <color_fragment>', `#include <color_fragment>
          float hkSecT = clamp((vHkSectionWorld.y - uHkSecBottomY) / max(0.001, uHkSecTopY - uHkSecBottomY), 0.0, 1.0);
          hkSecT = smoothstep(0.0, 1.0, hkSecT);
          vec3 hkSecShallow = mix(uShallowDay, uShallowNight, uNightK);
          vec3 hkSecDeep = mix(uDeepDay, uDeepNight, uNightK);
          vec3 hkSecWarm = vec3(1.12, 0.95, 0.86);
          hkSecShallow = mix(hkSecShallow, hkSecShallow * hkSecWarm, uSunsetK * 0.45);
          hkSecDeep = mix(hkSecDeep, hkSecDeep * hkSecWarm, uSunsetK * 0.45);
          // 顶清透浅蓝青 -> 底浓郁深水青，与水平水面同一套 PRESETS 发色/透明度，无乳白白条
          diffuseColor.rgb = mix(hkSecDeep, hkSecShallow, hkSecT);
          diffuseColor.a = mix(uAlphaRange.y, uAlphaRange.x, hkSecT);
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += mix(hkSecDeep, hkSecShallow, hkSecT) * (0.015 + uNightK * 0.14);
        `);
    };
    // 自动跟踪被渲染网格的真实上下沿（水体涨落/平面缩放时渐变永远贴合水面到河床）
    const autoBounds = o.autoBounds !== false;
    material.onBeforeRender = function (_renderer, _scene, _camera, _geometry, object) {
      if (object && object.isMesh && object.receiveShadow !== true) object.receiveShadow = true;
      if (!autoBounds || !object || !object.isMesh) return;
      const TT = _getTHREE();
      if (!TT || !TT.Box3) return;
      if (!_sectionBox) _sectionBox = new TT.Box3();
      try {
        _sectionBox.setFromObject(object);
        if (Number.isFinite(_sectionBox.min.y) && Number.isFinite(_sectionBox.max.y)
            && _sectionBox.max.y > _sectionBox.min.y + 0.002) {
          uniforms.uHkSecTopY.value = _sectionBox.max.y;
          uniforms.uHkSecBottomY.value = _sectionBox.min.y;
        }
      } catch (_e) {}
    };
    _materials.push(material);
    return material;
  }

  // ===========================================================================
  // Live planar water reflection registration (HKPlanarReflector role:'water')
  // ===========================================================================
  function _pickWaterPlaneY(focus) {
    if (!_waterMeshes.length) return null;
    const splitZone = global.__HIKARI_SPLIT_TARGET_ZONE || '';
    let riverY = null, pondY = null, anyY = null;
    let bestY = null, bestD2 = Infinity;
    let bestRiverY = null, bestRiverD2 = Infinity;
    let fx = 0, fz = 0, hasFocus = false;
    if (focus && Number.isFinite(Number(focus.x)) && Number.isFinite(Number(focus.z))) {
      fx = Number(focus.x); fz = Number(focus.z); hasFocus = true;
    }
    for (let i = 0; i < _waterMeshes.length; i++) {
      const m = _waterMeshes[i];
      if (!m || !m.position) continue;
      const y = Number(m.position.y);
      if (!Number.isFinite(y)) continue;
      const kind = (m.userData && m.userData.waterKind) || '';
      const xz = m.userData && m.userData.__hkWaterXZ;
      const px = (xz ? Number(xz.x) || 0 : 0) + (Number(m.position.x) || 0);
      const pz = (xz ? Number(xz.z) || 0 : 0) + (Number(m.position.z) || 0);
      const dx = px - fx, dz = pz - fz;
      const d2 = dx * dx + dz * dz;
      if (kind === 'river') {
        if (riverY == null) riverY = y;
        if (d2 < bestRiverD2) { bestRiverD2 = d2; bestRiverY = y; }
      } else if (kind !== 'stream') {
        if (pondY == null) pondY = y;
      }
      if (anyY == null) anyY = y;
      if (hasFocus && d2 < bestD2) { bestD2 = d2; bestY = y; }
    }
    // Zone 06 split preview: river is the hero surface.
    if (splitZone === '06_north_river_east_wetland') {
      if (bestRiverY != null) return bestRiverY;
      if (riverY != null) return riverY;
    }
    // Full world / outdoor overview: mirror the water sheet nearest the current focus (pond vs river).
    if (hasFocus && bestY != null) return bestY;
    if (pondY != null) return pondY;
    if (riverY != null) return riverY;
    if (anyY != null) return anyY;
    const ry = Number(global.__hkRiverWaterY);
    return Number.isFinite(ry) ? ry : -0.106;
  }

  function _updateWaterPlane() {
    let focus = null;
    try {
      const oc = global.HKOverviewCamera;
      if (oc && oc.controls && oc.controls.target && Number.isFinite(Number(oc.controls.target.x))) {
        focus = oc.controls.target;
      } else {
        const cams = [
          global.__hkWorldRuntime && global.__hkWorldRuntime.fpCamera,
          global.camera,
          oc && oc.camera,
        ];
        for (let i = 0; i < cams.length; i++) {
          const c = cams[i];
          if (c && c.isCamera && c.position) { focus = c.position; break; }
        }
      }
    } catch (_e) {}
    const y = _pickWaterPlaneY(focus);
    if (y == null) return null;
    const wu = global.HKWeatherUniforms || null;
    if (wu && wu.uWaterReflY && wu.uWaterReflY.value != null && wu.uWaterReflY.value !== y) {
      wu.uWaterReflY.value = y;
    }
    const R = global.HKPlanarReflector;
    if (R) {
      const plane = (typeof R.getPlane === 'function') ? R.getPlane('water') : null;
      if (!plane) {
        if (typeof R.registerPlane === 'function') R.registerPlane('water', { y: y, role: 'water' });
      } else if (typeof R.updatePlane === 'function') {
        R.updatePlane('water', { y: y });
      } else if (plane.y !== y) {
        plane.y = y;
        plane.ready = false;
        plane.lastFrame = -9999;
        plane.lastCamSig = '';
      }
    }
    return y;
  }

  function _onWaterBeforeRender(_renderer, _scene, camera) {
    try { _updateWaterPlane(); } catch (_e) {}
    try { syncBioLights(camera); } catch (_e) {}
  }

  function _attachWaterMeshHook(meshObj) {
    if (!meshObj || meshObj.__hkPlanarHook) return;
    meshObj.__hkPlanarHook = true;
    const prev = (typeof meshObj.onBeforeRender === 'function') ? meshObj.onBeforeRender : null;
    meshObj.onBeforeRender = function () {
      try { _updateWaterPlane(); } catch (_e) {}
      if (prev) prev.apply(this, arguments);
    };
  }

  // ===========================================================================
  // HKUnderwaterBioLights — global 8-slot underwater bioluminescence pool
  // ===========================================================================
  // Effective water-volume radius multiplier: keeps weeds ~0.9-1.25m, lilies
  // ~0.55-0.75m and glow fish ~0.45-0.60m across the scene (see registrations).
  const BIO_EFFECTIVE_RADIUS_SCALE = 0.48;
  function _setBioColor(entry, color) {
    let r = 0.36, g = 0.95, b = 0.82;
    if (Array.isArray(color) && color.length >= 3) {
      r = Number(color[0]); g = Number(color[1]); b = Number(color[2]);
    } else if (typeof color === 'number') {
      const T = _getTHREE();
      if (T && T.Color) {
        if (!_bioTmpColor) _bioTmpColor = new T.Color();
        _bioTmpColor.setHex(color);
        r = _bioTmpColor.r; g = _bioTmpColor.g; b = _bioTmpColor.b;
      } else {
        r = ((color >> 16) & 255) / 255; g = ((color >> 8) & 255) / 255; b = (color & 255) / 255;
      }
    } else if (typeof color === 'string') {
      const T = _getTHREE();
      if (T && T.Color) {
        if (!_bioTmpColor) _bioTmpColor = new T.Color();
        _bioTmpColor.set(color);
        r = _bioTmpColor.r; g = _bioTmpColor.g; b = _bioTmpColor.b;
      }
    } else if (color && typeof color === 'object') {
      r = Number(color.r); g = Number(color.g); b = Number(color.b);
    }
    if (!Number.isFinite(r)) r = 0;
    if (!Number.isFinite(g)) g = 0;
    if (!Number.isFinite(b)) b = 0;
    if (r > 1.5 || g > 1.5 || b > 1.5) { r /= 255; g /= 255; b /= 255; }
    entry.r = Math.max(0, Math.min(2.0, r));
    entry.g = Math.max(0, Math.min(2.0, g));
    entry.b = Math.max(0, Math.min(2.0, b));
  }

  function registerBioLight(id, objOrGetter, opts) {
    if (!id) return null;
    const key = String(id);
    const o = opts || {};
    let entry = _bioById.get(key);
    if (!entry) {
      entry = {
        id: key,
        source: null,
        getter: null,
        getIntensity: null,
        r: 0.36, g: 0.95, b: 0.82,
        radius: 2.2,
        intensity: 1.0,
        maxDistance: 60,
        enabled: true,
        cx: 0, cy: 0, cz: 0, score: 0, selInten: 0,
      };
      _bioById.set(key, entry);
      _bioEntries.push(entry);
    }
    entry.source = (typeof objOrGetter === 'function') ? null : (objOrGetter || null);
    entry.getter = (typeof objOrGetter === 'function')
      ? objOrGetter
      : (typeof o.getPos === 'function' ? o.getPos : null);
    entry.radius = Math.max(0.1, (Number(o.radius) || 2.2) * BIO_EFFECTIVE_RADIUS_SCALE);
    entry.intensity = (o.intensity != null && Number.isFinite(Number(o.intensity))) ? Number(o.intensity) : 1.0;
    entry.maxDistance = (o.maxDistance != null && Number.isFinite(Number(o.maxDistance))) ? Number(o.maxDistance) : 60;
    entry.enabled = o.enabled !== false;
    entry.getIntensity = (typeof o.getIntensity === 'function') ? o.getIntensity : null;
    _setBioColor(entry, o.color != null ? o.color : 0x5cf2d6);
    return entry;
  }

  function unregisterBioLight(id) {
    if (!id) return false;
    const key = String(id);
    const entry = _bioById.get(key);
    if (!entry) return false;
    _bioById.delete(key);
    const idx = _bioEntries.indexOf(entry);
    if (idx >= 0) _bioEntries.splice(idx, 1);
    return true;
  }

  function _resolveBioFocus(cameraOrTarget) {
    const f = cameraOrTarget;
    if (f && typeof f === 'object') {
      if ((f.isCamera || f.isObject3D) && typeof f.getWorldPosition === 'function') {
        const T = _getTHREE();
        if (T && T.Vector3) {
          if (!(_bioFocus instanceof T.Vector3)) _bioFocus = new T.Vector3();
          f.getWorldPosition(_bioFocus);
          return _bioFocus;
        }
      }
      if (f.x !== undefined && Number.isFinite(Number(f.x))) {
        _bioFocus.x = Number(f.x);
        _bioFocus.y = Number(f.y) || 0;
        _bioFocus.z = Number(f.z) || 0;
        return _bioFocus;
      }
    }
    try {
      const ctrls = (global.HKOverviewCamera && global.HKOverviewCamera.controls)
        || (typeof controls !== 'undefined' ? controls : null);
      if (ctrls && ctrls.target && Number.isFinite(Number(ctrls.target.x))) {
        _bioFocus.x = Number(ctrls.target.x);
        _bioFocus.y = Number(ctrls.target.y) || 0;
        _bioFocus.z = Number(ctrls.target.z) || 0;
        return _bioFocus;
      }
    } catch (_e) {}
    const cams = [
      global.__hkWorldRuntime && global.__hkWorldRuntime.fpCamera,
      global.camera,
      global.HKOverviewCamera && global.HKOverviewCamera.camera,
      global.__hkStudio && global.__hkStudio.camera,
    ];
    for (let i = 0; i < cams.length; i++) {
      const c = cams[i];
      if (c && c.isCamera && typeof c.getWorldPosition === 'function') {
        const T = _getTHREE();
        if (T && T.Vector3) {
          if (!(_bioFocus instanceof T.Vector3)) _bioFocus = new T.Vector3();
          c.getWorldPosition(_bioFocus);
          return _bioFocus;
        }
      }
    }
    _bioFocus.x = 0; _bioFocus.y = 0; _bioFocus.z = 0;
    return _bioFocus;
  }

  // Per-frame (zero-allocation) selection of the up-to-8 nearest/brightest underwater emitters,
  // written into the fixed uniform slots consumed by the water volume-scatter shader.
  function syncBioLights(cameraOrTarget) {
    const shared = _ensureSharedUniforms();
    const posArr = shared.uSubBioPos.value;
    const colArr = shared.uSubBioCol.value;
    const focus = _resolveBioFocus(cameraOrTarget);
    const fx = focus.x, fy = focus.y, fz = focus.z;
    let count = 0;
    for (let i = 0; i < MAX_BIO_LIGHTS; i++) {
      _bioTopEntries[i] = null;
      _bioTopScore[i] = -Infinity;
    }
    const entries = _bioEntries;
    for (let eIdx = 0; eIdx < entries.length; eIdx++) {
      const e = entries[eIdx];
      if (!e.enabled) continue;
      let src = e.getter ? e.getter() : e.source;
      if (typeof src === 'function') src = src();
      if (!src) continue;
      let cx, cy, cz;
      if (src.isObject3D && typeof src.getWorldPosition === 'function') {
        const T = _getTHREE();
        if (!T || !T.Vector3) continue;
        if (!(_bioTmp instanceof T.Vector3)) _bioTmp = new T.Vector3();
        src.getWorldPosition(_bioTmp);
        cx = _bioTmp.x; cy = _bioTmp.y; cz = _bioTmp.z;
      } else if (src.position && Number.isFinite(Number(src.position.x))) {
        cx = Number(src.position.x); cy = Number(src.position.y) || 0; cz = Number(src.position.z) || 0;
      } else if (Number.isFinite(Number(src.x))) {
        cx = Number(src.x); cy = Number(src.y) || 0; cz = Number(src.z) || 0;
      } else {
        continue;
      }
      if (!Number.isFinite(cx) || !Number.isFinite(cy) || !Number.isFinite(cz)) continue;
      let inten = e.intensity;
      if (e.getIntensity) {
        const ig = Number(e.getIntensity());
        if (Number.isFinite(ig)) inten *= ig;
      }
      if (!(inten > 0.001)) continue;
      const dx = cx - fx, dy = cy - fy, dz = cz - fz;
      const d2 = dx * dx + dy * dy + dz * dz;
      if (d2 > e.maxDistance * e.maxDistance) continue;
      const dist = Math.sqrt(d2);
      const score = (inten * (0.65 + 0.35 * Math.min(1.5, e.radius)))
        / (1.0 + Math.max(0, dist - e.radius) * 0.5);
      if (count < MAX_BIO_LIGHTS || score > _bioTopScore[MAX_BIO_LIGHTS - 1]) {
        e.cx = cx; e.cy = cy; e.cz = cz; e.score = score; e.selInten = inten;
        let slot = count < MAX_BIO_LIGHTS ? count : MAX_BIO_LIGHTS - 1;
        while (slot > 0 && _bioTopScore[slot - 1] < score) {
          _bioTopScore[slot] = _bioTopScore[slot - 1];
          _bioTopEntries[slot] = _bioTopEntries[slot - 1];
          slot--;
        }
        _bioTopScore[slot] = score;
        _bioTopEntries[slot] = e;
        if (count < MAX_BIO_LIGHTS) count++;
      }
    }
    for (let i = 0; i < MAX_BIO_LIGHTS; i++) {
      const e = i < count ? _bioTopEntries[i] : null;
      if (e) {
        posArr[i].set(e.cx, e.cy, e.cz, e.radius);
        colArr[i].set(e.r, e.g, e.b, e.selInten);
      } else {
        posArr[i].set(0, -999, 0, 1);
        colArr[i].set(0, 0, 0, 0);
      }
    }
    return count;
  }

  function clearBioLights() {
    _bioById.clear();
    _bioEntries.length = 0;
    for (let i = 0; i < MAX_BIO_LIGHTS; i++) {
      _bioTopEntries[i] = null;
      _bioTopScore[i] = -Infinity;
    }
  }

  const bioApi = {
    MAX_LIGHTS: MAX_BIO_LIGHTS,
    register: registerBioLight,
    unregister: unregisterBioLight,
    sync: syncBioLights,
    clear: clearBioLights,
    get count() { return _bioEntries.length; },
    get uSubBioPos() { return _ensureSharedUniforms().uSubBioPos.value; },
    get uSubBioCol() { return _ensureSharedUniforms().uSubBioCol.value; },
  };
  global.HKUnderwaterBioLights = bioApi;
  HKRuntime.underwaterBioLights = bioApi;

  function _attachEdgeDistAttr(T, geometry, fn) {
    const pos = geometry && geometry.attributes && geometry.attributes.position;
    if (!T || !pos) return;
    const arr = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) {
      arr[i] = typeof fn === 'function' ? fn(pos.getX(i), pos.getY(i), pos.getZ(i), i) : 1.0;
    }
    geometry.setAttribute('aEdgeDist', new T.BufferAttribute(arr, 1));
  }

  function createPolygonWater(points, height, kind, opts) {
    const T = _getTHREE();
    if (!T || !Array.isArray(points) || points.length < 3) return null;
    const o = opts || {};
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

    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < points.length; i++) {
      const px = points[i][0], pz = points[i][1];
      if (px < minX) minX = px;
      if (px > maxX) maxX = px;
      if (pz < minZ) minZ = pz;
      if (pz > maxZ) maxZ = pz;
    }
    const cx = (minX + maxX) * 0.5;
    const cz = (minZ + maxZ) * 0.5;
    const rx = Math.max(0.25, (maxX - minX) * 0.5);
    const rz = Math.max(0.25, (maxZ - minZ) * 0.5);

    _attachEdgeDistAttr(T, shapeGeo, () => (kind === 'stream' ? 0.45 : 0.0));

    const material = createWaterMaterial(kind || 'pond', Object.assign({}, o, {
      center: [cx, cz],
      radius: [rx, rz],
      useEdgeAttr: kind === 'stream',
    }));

    const parent = o.parent || ((typeof effects !== 'undefined' && effects) ? effects : null);
    const obj = (typeof mesh === 'function' && parent)
      ? mesh(shapeGeo, material, parent, false, true)
      : (() => {
          const m = new T.Mesh(shapeGeo, material);
          m.castShadow = false;
          m.receiveShadow = true;
          if (parent && typeof parent.add === 'function') parent.add(m);
          return m;
        })();
    obj.position.y = Number(height) || 0;
    obj.renderOrder = 2;
    obj.userData = obj.userData || {};
    obj.userData.__hkWater = true;
    obj.userData.waterKind = kind || 'pond';
    // World-space XZ footprint (geometry vertices are baked in world XZ; mesh position only holds height)
    obj.userData.__hkWaterXZ = { x: cx, z: cz, rx, rz };
    _waterMeshes.push(obj);
    _attachWaterMeshHook(obj);
    _updateWaterPlane();
    return obj;
  }

  function syncDepth(depthTex, fullW, fullH, cam) {
    syncOpaque(null, depthTex, fullW, fullH, cam, false);
  }

  function syncOpaque(_colorTex, depthTex, fullW, fullH, cam) {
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
    // Keep the water reflection mirror height in lockstep with live river/pond level changes.
    try { _updateWaterPlane(); } catch (_e) {}
  }

  function getSharedUniforms() {
    return _ensureSharedUniforms();
  }

  function registerExternalWater(mat, meshObj) {
    if (mat && _materials.indexOf(mat) < 0) _materials.push(mat);
    if (meshObj) {
      meshObj.userData = meshObj.userData || {};
      if (!meshObj.userData.waterKind) {
        const n = (mat && typeof mat.name === 'string') ? mat.name : '';
        meshObj.userData.waterKind = n.indexOf('river') >= 0 ? 'river' : (n.indexOf('stream') >= 0 ? 'stream' : 'pond');
      }
      if (_waterMeshes.indexOf(meshObj) < 0) _waterMeshes.push(meshObj);
      _attachWaterMeshHook(meshObj);
    }
    _updateWaterPlane();
  }

  function syncPlanar() {
    return _updateWaterPlane();
  }

  const api = {
    __hkWaterSystem: true,
    version: '3.0.0',
    MAX_WATER_LIGHTS,
    MAX_BIO_LIGHTS,
    WATER_LAYER,
    PRESETS,
    createWaterMaterial,
    createWaterSectionMaterial,
    createPolygonWater,
    attachEdgeDistAttr: _attachEdgeDistAttr,
    registerExternalWater,
    getWaterMeshes: () => _waterMeshes,
    syncDepth,
    syncOpaque,
    syncLights,
    syncPlanar,
    getSharedUniforms,
    getMaterialCount: () => _materials.length,
  };

  global.HKWaterSystem = api;
  HKRuntime.waterSystem = api;
})(typeof window !== 'undefined' ? window : globalThis);
