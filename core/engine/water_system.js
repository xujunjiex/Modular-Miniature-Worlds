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
  const WATER_LAYER = 3;
  const _materials = [];
  const _waterMeshes = [];
  let _sharedUniforms = null;
  // HKUnderwaterBioLights compatibility layer -> 16-slot real 3D riverbed light registry.
  // The old 2D water-plane bioluminescence slot pool (and its planar light blobs/caustics) is gone:
  // registrations are queued until window.HKBio3DLights is ready, then flushed automatically.
  const MAX_BIO3D_LIGHTS = 16;
  const _bio3dPending = new Map();
  const _bio3dOwned = new Set();
  let _bio3dRafQueued = false;

  const _WATER_REFLECTION_GLSL = `
    uniform sampler2D uWaterReflMap;
    uniform float uWaterReflReady;
    uniform mat4 uWaterReflMatrix;
    uniform float uWaterReflY;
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
      uStormIntensity: wx.uStormIntensity || { value: 0 },
      uWetness: wx.uWetness || { value: 0 },
      uLowQuality: wx.uLowQuality || { value: 0 },
      // Live planar water reflection (HKPlanarReflector role:'water'); reference the bus uniforms directly.
      uWaterReflMap: wx.uWaterReflMap || { value: null },
      uWaterReflReady: wx.uWaterReflReady || { value: 0 },
      uWaterReflMatrix: wx.uWaterReflMatrix || { value: T ? new T.Matrix4() : null },
      uWaterReflY: wx.uWaterReflY || { value: -0.106 },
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
    };

    const MatCtor = T.MeshPhysicalMaterial || T.MeshStandardMaterial;
    const matOpts = {
      color: 0xffffff,
      roughness: o.roughness != null ? Number(o.roughness) : preset.roughness,
      metalness: 0.0,
      envMapIntensity: o.envMapIntensity != null ? Number(o.envMapIntensity) : preset.envMapIntensity,
      transparent: true,
      depthWrite: false,
      // Horizontal water is strictly FrontSide: never draw the underside/back faces through the
      // vertical section (which caused double translucent color bands at low side angles).
      side: T.FrontSide,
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
            // 3-layer anti-aliased wave normal in world space (drives physical liquid reflection distortion)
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
            // [No 2D water-surface bioluminescence] Underwater bio light now lives in the real
            // 3D riverbed registry (HKBio3DLights); the water sheet only carries physical optics.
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
          // 垂直断面与水平水面同源清透：主体保持浅水色（底部仅极轻压深），透明度整体通透均匀，
          // 彻底消除低视角侧面看“发灰上层/深蓝下层”的断层色带。
          vec3 hkSecBody = mix(hkSecDeep, hkSecShallow, mix(0.72, 1.0, hkSecT));
          diffuseColor.rgb = hkSecBody;
          diffuseColor.a = mix(uAlphaRange.x + (uAlphaRange.y - uAlphaRange.x) * 0.32, uAlphaRange.x, hkSecT);
        `)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += hkSecBody * (0.015 + uNightK * 0.14);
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
  // HKUnderwaterBioLights — compatibility forwarding to the 16-slot 3D riverbed light registry
  // ===========================================================================
  // No 2D water-surface glow / caustic projection is kept here. Every underwater light
  // registration (waterweeds, lilies, glow fish, Z06 layout, ...) is forwarded to
  // window.HKBio3DLights.register(id, anchor, opts), which lights real 3D riverbed
  // cobbles/riverbed/bridge piers with a 16-slot pool (no 8-slot eviction flicker).
  // If HKBio3DLights has not initialized yet, registrations queue and flush automatically.
  function _getBio3DRegistry() {
    const reg = global.HKBio3DLights;
    return (reg && typeof reg.register === 'function') ? reg : null;
  }

  function _forwardBio3DLight(id, anchor, opts) {
    const reg = _getBio3DRegistry();
    if (!reg) return false;
    try {
      reg.register(id, anchor, opts || {});
      _bio3dOwned.add(id);
      return true;
    } catch (_e) {
      return false;
    }
  }

  function _scheduleBio3DFlush() {
    if (_bio3dRafQueued || !_bio3dPending.size) return;
    const raf = (typeof global.requestAnimationFrame === 'function') ? global.requestAnimationFrame : null;
    if (!raf) return;
    _bio3dRafQueued = true;
    try {
      raf(() => {
        _bio3dRafQueued = false;
        try { flushBio3DLights(); } catch (_e) {}
      });
    } catch (_e) {
      _bio3dRafQueued = false;
    }
  }

  function flushBio3DLights() {
    if (!_bio3dPending.size) return 0;
    const reg = _getBio3DRegistry();
    if (!reg) {
      _scheduleBio3DFlush();
      return 0;
    }
    let flushed = 0;
    const ids = [];
    _bio3dPending.forEach((_rec, id) => ids.push(id));
    for (let i = 0; i < ids.length; i++) {
      const rec = _bio3dPending.get(ids[i]);
      if (!rec) continue;
      if (_forwardBio3DLight(ids[i], rec.anchor, rec.opts)) {
        _bio3dPending.delete(ids[i]);
        flushed++;
      }
    }
    return flushed;
  }

  function registerBioLight(id, anchorOrGetter, opts) {
    if (!id) return null;
    const key = String(id);
    const o = opts || {};
    _bio3dPending.delete(key);
    if (_forwardBio3DLight(key, anchorOrGetter, o)) {
      return { id: key, pending: false, forwarded: true };
    }
    _bio3dPending.set(key, { anchor: anchorOrGetter, opts: o });
    _bio3dOwned.delete(key);
    _scheduleBio3DFlush();
    return { id: key, pending: true, forwarded: false };
  }

  function unregisterBioLight(id) {
    if (!id) return false;
    const key = String(id);
    let removed = _bio3dPending.delete(key);
    const reg = _getBio3DRegistry();
    if (reg && typeof reg.unregister === 'function') {
      try {
        if (reg.unregister(key) !== false) removed = true;
      } catch (_e) {}
    }
    removed = _bio3dOwned.delete(key) || removed;
    return removed;
  }

  function syncBioLights(cameraOrTarget) {
    flushBio3DLights();
    const reg = _getBio3DRegistry();
    if (reg && typeof reg.sync === 'function') {
      try { reg.sync(cameraOrTarget); } catch (_e) {}
    }
    return _bio3dOwned.size + _bio3dPending.size;
  }

  function clearBioLights() {
    const ids = new Set();
    _bio3dPending.forEach((_rec, id) => ids.add(id));
    _bio3dOwned.forEach((id) => ids.add(id));
    ids.forEach((id) => unregisterBioLight(id));
    _bio3dPending.clear();
    _bio3dOwned.clear();
  }

  const bioApi = {
    __hkUnderwaterBioLightsForwarder: true,
    MAX_LIGHTS: MAX_BIO3D_LIGHTS,
    registry: 'HKBio3DLights',
    register: registerBioLight,
    unregister: unregisterBioLight,
    sync: syncBioLights,
    flush: flushBio3DLights,
    clear: clearBioLights,
    get count() { return _bio3dOwned.size + _bio3dPending.size; },
    get pending() { return _bio3dPending.size; },
    get ready() { return !!_getBio3DRegistry(); },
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
    MAX_BIO_LIGHTS: MAX_BIO3D_LIGHTS,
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
