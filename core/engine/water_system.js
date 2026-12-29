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

  const MAX_RIPPLES = 16;
  const MAX_FALLS = 8;
  let _noiseTex = null;
  let _noiseTexTried = false;
  let _norioTried = false;
  const _norioTex = { normal: null, foam: null, caustic: null, noisePack: null };
  let _norioLoadedCount = 0;
  let _qualityLodSubscribed = false;
  const _depthCamProj = new Float32Array(16);
  const _depthCamWorld = new Float32Array(16);
  let _depthCamValid = false;
  const _fallFields = new Map();
  const _fallZoneOrder = [];
  let _fallActiveCount = 0;

  function _hkHash2i(ix, iy, seed) {
    let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iy | 0, 668265263) ^ Math.imul(seed | 0, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967295;
  }
  function _hkWrapCell(i, n) {
    const r = i % n;
    return r < 0 ? r + n : r;
  }
  function _hkTileValue(x, y, cells, seed) {
    const fx = x * cells, fy = y * cells;
    const x0 = Math.floor(fx), y0 = Math.floor(fy);
    const tx = fx - x0, ty = fy - y0;
    const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
    const cx0 = _hkWrapCell(x0, cells), cx1 = _hkWrapCell(x0 + 1, cells);
    const cy0 = _hkWrapCell(y0, cells), cy1 = _hkWrapCell(y0 + 1, cells);
    const a = _hkHash2i(cx0, cy0, seed), b = _hkHash2i(cx1, cy0, seed);
    const c = _hkHash2i(cx0, cy1, seed), d = _hkHash2i(cx1, cy1, seed);
    const top = a + (b - a) * ux;
    const bot = c + (d - c) * ux;
    return top + (bot - top) * uy;
  }
  function _hkTileFbm(x, y, base, octaves, seed) {
    let sum = 0, amp = 0.5, norm = 0, cells = base;
    for (let o = 0; o < octaves; o++) {
      sum += amp * _hkTileValue(x, y, cells, seed + o * 101);
      norm += amp;
      cells *= 2;
      amp *= 0.5;
    }
    return norm > 0 ? sum / norm : 0;
  }
  function _hkTileCells(x, y, cells, seed) {
    const fx = x * cells, fy = y * cells;
    const ix = Math.floor(fx), iy = Math.floor(fy);
    const tx = fx - ix, ty = fy - iy;
    let best = 1;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const wx = _hkWrapCell(ix + ox, cells), wy = _hkWrapCell(iy + oy, cells);
        const jx = _hkHash2i(wx, wy, seed);
        const jy = _hkHash2i(wx, wy, seed + 37);
        const dx = ox + jx - tx, dy = oy + jy - ty;
        const d2 = dx * dx + dy * dy;
        if (d2 < best) best = d2;
      }
    }
    return Math.min(1, Math.sqrt(best));
  }
  // Procedural tileable 256² RGBA8 noise: R=dissolve fbm, G=foam cell/fbm, B=low-freq UV warp, A=fine.
  // Built lazily once; if DataTexture is unavailable (minimal Node sandbox) returns null and the GLSL
  // falls back to its analytic periodic noise path.
  function _ensureNoiseTexture(T) {
    if (_noiseTex) return _noiseTex;
    if (_noiseTexTried) return null;
    _noiseTexTried = true;
    if (!T || typeof T.DataTexture !== 'function') return null;
    try {
      const S = 256;
      const data = new Uint8Array(S * S * 4);
      const toByte = (v) => Math.max(0, Math.min(255, Math.round(v * 255)));
      for (let y = 0; y < S; y++) {
        const v = (y + 0.5) / S;
        for (let x = 0; x < S; x++) {
          const u = (x + 0.5) / S;
          const r = _hkTileFbm(u, v, 4, 4, 11);
          const gFbm = _hkTileFbm(u, v, 6, 3, 37);
          const gCell = 1 - _hkTileCells(u, v, 9, 53);
          const g = Math.max(0, Math.min(1, gFbm * 0.45 + gCell * 0.55));
          const b = _hkTileFbm(u, v, 2, 3, 71);
          const a = _hkTileFbm(u, v, 24, 2, 97);
          const i = (y * S + x) * 4;
          data[i] = toByte(r);
          data[i + 1] = toByte(g);
          data[i + 2] = toByte(b);
          data[i + 3] = toByte(a);
        }
      }
      const tex = new T.DataTexture(data, S, S, T.RGBAFormat);
      tex.wrapS = T.RepeatWrapping;
      tex.wrapT = T.RepeatWrapping;
      tex.minFilter = T.LinearMipmapLinearFilter;
      tex.magFilter = T.LinearFilter;
      tex.generateMipmaps = true;
      if (T.NoColorSpace !== undefined) tex.colorSpace = T.NoColorSpace;
      else if ('colorSpace' in tex) tex.colorSpace = '';
      tex.needsUpdate = true;
      tex.name = 'hk_water_noise_rgba_256';
      _noiseTex = tex;
      return tex;
    } catch (_e) {
      _noiseTex = null;
      return null;
    }
  }

  // Lazy-load the 4 real MIT-licensed norio/three-stylized-water PNG textures in browser only.
  // Node test sandboxes never touch network or Image().
  function _ensureNorioTextures(T, shared) {
    if (_norioTried || !T || typeof T.TextureLoader !== 'function') return;
    const isBrowserHttp = (
      typeof window !== 'undefined' &&
      typeof Image !== 'undefined' &&
      window.location &&
      /^https?:/i.test(String(window.location.href || '')) &&
      !(global.navigator && global.navigator.userAgent === 'node-perf-gate')
    );
    if (!isBrowserHttp) return;
    _norioTried = true;
    try {
      const loader = new T.TextureLoader();
      const entries = [
        ['normal', '/core/assets/textures/water/normal1.png', 'uNorioNormal'],
        ['foam', '/core/assets/textures/water/foam1.png', 'uNorioFoam'],
        ['caustic', '/core/assets/textures/water/caustic1.png', 'uNorioCaustic'],
        ['noisePack', '/core/assets/textures/water/noise_pack_rgba.png', 'uNorioNoisePack'],
      ];
      entries.forEach(([key, url, uniKey]) => {
        loader.load(
          url,
          (tex) => {
            try {
              tex.wrapS = T.RepeatWrapping;
              tex.wrapT = T.RepeatWrapping;
              tex.minFilter = T.LinearMipmapLinearFilter;
              tex.magFilter = T.LinearFilter;
              tex.generateMipmaps = true;
              if ('anisotropy' in tex) tex.anisotropy = 8;
              if (T.NoColorSpace !== undefined) tex.colorSpace = T.NoColorSpace;
              else if ('colorSpace' in tex) tex.colorSpace = '';
              tex.needsUpdate = true;
              _norioTex[key] = tex;
              if (shared && shared[uniKey]) shared[uniKey].value = tex;
              _norioLoadedCount++;
              if (_norioLoadedCount >= 4 && shared && shared.uHasNorioTex) {
                shared.uHasNorioTex.value = 1.0;
              }
            } catch (_e) {}
          },
          undefined,
          () => { /* fallback stays active on offline/error */ }
        );
      });
    } catch (_e) {}
  }

  function _readQualityWaterLod() {
    try {
      const q = global.HKQuality;
      if (q && typeof q.getConfig === 'function') {
        const cfg = q.getConfig();
        if (cfg && cfg.waterLod != null) return Number(cfg.waterLod) || 0;
      }
    } catch (_e) {}
    return null;
  }

  const _WATER_REFLECTION_GLSL = `
    uniform sampler2D uWaterReflMap;
    uniform float uWaterReflReady;
    uniform mat4 uWaterReflMatrix;
    uniform float uWaterReflY;
  `;

  function _ensureSharedUniforms() {
    if (_sharedUniforms) return _sharedUniforms;
    const T = _getTHREE();
    const mkV4 = (x, y, z, w) => (T && T.Vector4 ? new T.Vector4(x, y, z, w) : { x, y, z, w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; }, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; this.w = v.w; } });
    const mkV3 = (x, y, z) => (T && T.Vector3 ? new T.Vector3(x, y, z) : { x, y, z, set(a, b, c) { this.x = a; this.y = b; this.z = c; }, copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; } });
    const mkV2 = (x, y) => (T && T.Vector2 ? new T.Vector2(x, y) : { x, y, set(a, b) { this.x = a; this.y = b; } });

    const lightPos = [];
    const lightCol = [];
    for (let i = 0; i < MAX_WATER_LIGHTS; i++) {
      lightPos.push(mkV4(0, -999, 0, 1));
      lightCol.push(mkV4(0, 0, 0, 0));
    }
    const ripples = [];
    for (let i = 0; i < MAX_RIPPLES; i++) ripples.push(mkV4(0, 0, -999, 0));
    const fallA = [], fallB = [], fallC = [];
    for (let i = 0; i < MAX_FALLS; i++) {
      fallA.push(mkV4(99, 99, 0.35, 0));
      fallB.push(mkV4(1, 0, 0.5, 0));
      fallC.push(mkV4(0, 0, 0, 0));
    }

    const wx = global.HKWeatherUniforms || {};
    if (wx.uSceneLightPos) wx.uSceneLightPos.value = lightPos;
    if (wx.uSceneLightCol) wx.uSceneLightCol.value = lightCol;

    const qLod = _readQualityWaterLod();
    const noiseTex = _ensureNoiseTexture(T);
    const foamTintVal = (T && T.Color)
      ? new T.Color(0.93, 0.98, 0.97)
      : { r: 0.93, g: 0.98, b: 0.97, setRGB(r, g, b) { this.r = r; this.g = g; this.b = b; } };
    const mkv4 = T && T.Matrix4 ? new T.Matrix4() : null;
    const mkv4b = T && T.Matrix4 ? new T.Matrix4() : null;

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
      // Shared scene-depth & opaque color (single _depthPrepassRT) for true screen-space refraction.
      uSceneDepth: { value: null },
      uHasSceneDepth: { value: 0.0 },
      uSceneColor: { value: null },
      uHasSceneColor: { value: 0.0 },
      uDepthRes: { value: mkV2(1, 1) },
      uInvProj: { value: mkv4 },
      uInvView: { value: mkv4b },
      uWaterLod: { value: qLod != null ? qLod : 1.0 },
      uWaterLevelDelta: { value: 0.0 },
      uNoiseTex: { value: noiseTex || null },
      uHasNoiseTex: { value: noiseTex ? 1.0 : 0.0 },
      // Real MIT norio/three-stylized-water textures (shared by HKWaterSystem + HKWaterfallFX).
      uNorioNormal: { value: _norioTex.normal || null },
      uNorioFoam: { value: _norioTex.foam || null },
      uNorioCaustic: { value: _norioTex.caustic || null },
      uNorioNoisePack: { value: _norioTex.noisePack || null },
      uHasNorioTex: { value: _norioLoadedCount >= 4 ? 1.0 : 0.0 },
      uFoamTint: { value: foamTintVal },
      uRipples: { value: ripples },
      uRippleCount: { value: 16.0 },
      uFallA: { value: fallA },
      uFallB: { value: fallB },
      uFallC: { value: fallC },
      uFallCount: { value: 0.0 },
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
    // Kick off lazy browser-only load of the 4 real MIT norio PNG textures.
    _ensureNorioTextures(T, _sharedUniforms);
    // Keep uWaterLod in lockstep with HKQuality tier changes without ever touching shader code.
    if (!_qualityLodSubscribed) {
      _qualityLodSubscribed = true;
      try {
        const q = global.HKQuality;
        if (q && typeof q.onChange === 'function') {
          q.onChange((cfg) => {
            if (_sharedUniforms && _sharedUniforms.uWaterLod && cfg && cfg.waterLod != null) {
              _sharedUniforms.uWaterLod.value = Number(cfg.waterLod) || 0;
            }
          });
        }
      } catch (_e) {}
    }
    return _sharedUniforms;
  }

  // Exact norio/three-stylized-water "tropical" preset palette (crystal turquoise, airy shallows, crisp depth).
  const PRESETS = {
    pond: {
      shallowDay: 0x56efe0,
      deepDay: 0x1b88a0,
      shallowNight: 0x1a536c,
      deepNight: 0x062038,
      alphaRange: [0.18, 0.76],
      waterDepth: 1.05,
      roughness: 0.08,
      envMapIntensity: 0.52,
      indoor: 0.0,
      isFlow: 0.0,
    },
    interior: {
      shallowDay: 0x42b8b6,
      deepDay: 0x1b5c6c,
      shallowNight: 0x103042,
      deepNight: 0x071826,
      alphaRange: [0.14, 0.54],
      waterDepth: 0.55,
      roughness: 0.12,
      envMapIntensity: 0.30,
      indoor: 1.0,
      isFlow: 0.0,
    },
    stream: {
      shallowDay: 0x5cf0e4,
      deepDay: 0x1f8fa4,
      shallowNight: 0x1d5770,
      deepNight: 0x082640,
      alphaRange: [0.18, 0.70],
      waterDepth: 0.85,
      roughness: 0.09,
      envMapIntensity: 0.50,
      indoor: 0.0,
      isFlow: 1.0,
    },
    river: {
      shallowDay: 0x52ece0,
      deepDay: 0x168099,
      shallowNight: 0x164c66,
      deepNight: 0x051c32,
      alphaRange: [0.18, 0.80],
      waterDepth: 1.38,
      roughness: 0.08,
      envMapIntensity: 0.55,
      indoor: 0.0,
      isFlow: 1.0,
    },
  };

  const WATER_GLSL_COMMON = `
    varying vec3 vWaterWorld;

    uniform float uTime, uNightK, uSunsetK, uRainLevel, uStormIntensity, uIndoor, uIsFlow;
    uniform vec3 uSunDir, uSkyRefl;
    uniform float uWaterLod, uWaterLevelDelta;
    uniform vec2 uFlowVec, uAlphaRange;
    uniform vec3 uShallowDay, uDeepDay, uShallowNight, uDeepNight;
    uniform vec3 uFoamTint;
    uniform float uWaterDepth, uInterWidth, uInterDissolve;
    uniform float uSLWaterDepth, uSLSpeed, uSLAmmount, uSLThickness;
    uniform sampler2D uSceneDepth;
    uniform float uHasSceneDepth;
    uniform sampler2D uSceneColor;
    uniform float uHasSceneColor;
    uniform vec2 uDepthRes;
    uniform mat4 uInvProj, uInvView;
    uniform float uDepthValid;
    uniform sampler2D uNoiseTex;
    uniform float uHasNoiseTex;
    uniform sampler2D uNorioNormal;
    uniform sampler2D uNorioFoam;
    uniform sampler2D uNorioCaustic;
    uniform sampler2D uNorioNoisePack;
    uniform float uHasNorioTex;
    uniform vec4 uRipples[16];
    uniform float uRippleCount;
    uniform vec4 uFallA[8];
    uniform vec4 uFallB[8];
    uniform vec4 uFallC[8];
    uniform float uFallCount;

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
    float hkWNoiseFbm(vec2 p) {
      return hkWNoise(p) * 0.55 + hkWNoise(p * 2.03 + vec2(7.7, 3.1)) * 0.30 + hkWNoise(p * 4.01 - vec2(3.1, 5.3)) * 0.15;
    }
    float hkWPeriodicNoise(vec2 p, float period) {
      vec2 i = floor(p);
      vec2 f = fract(p);
      vec2 u = f * f * (3.0 - 2.0 * f);
      vec2 i0 = mod(i, vec2(period));
      vec2 i1 = mod(i + 1.0, vec2(period));
      float a = hkWHash(i0);
      float b = hkWHash(vec2(i1.x, i0.y));
      float c = hkWHash(vec2(i0.x, i1.y));
      float d = hkWHash(i1);
      return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
    }
    float hkWPeriodicFbm(vec2 uv, float baseCells, float octaves) {
      float sum = 0.0;
      float amp = 0.5;
      float norm = 0.0;
      float cells = baseCells;
      for (int i = 0; i < 4; i++) {
        if (float(i) >= octaves) break;
        sum += amp * hkWPeriodicNoise(uv * cells, cells);
        norm += amp;
        cells *= 2.0;
        amp *= 0.5;
      }
      return sum / max(norm, 0.001);
    }
    float hkWPeriodicCells(vec2 uv, float cells) {
      vec2 p = uv * cells;
      vec2 ip = floor(p);
      vec2 fp = fract(p);
      float best = 1.0;
      for (int oy = -1; oy <= 1; oy++) {
        for (int ox = -1; ox <= 1; ox++) {
          vec2 g = vec2(float(ox), float(oy));
          vec2 cell = mod(ip + g, vec2(cells));
          float h1 = hkWHash(cell + vec2(17.3, 5.1));
          float h2 = hkWHash(cell - vec2(9.2, 3.7));
          vec2 jit = vec2(h1, h2);
          vec2 d = g + jit - fp;
          best = min(best, dot(d, d));
        }
      }
      return clamp(sqrt(best), 0.0, 1.0);
    }
    vec4 hkNoiseSample(vec2 uv) {
      vec4 res = vec4(0.5);
      if (uHasNoiseTex > 0.5) {
        res = texture2D(uNoiseTex, uv);
      } else {
        float diss = hkWPeriodicFbm(uv, 4.0, 4.0);
        float foamF = hkWPeriodicFbm(uv, 6.0, 3.0) * 0.45 + (1.0 - hkWPeriodicCells(uv, 9.0)) * 0.55;
        float low = hkWPeriodicFbm(uv, 2.0, 3.0);
        float fine = hkWPeriodicFbm(uv, 24.0, 2.0);
        res = vec4(diss, clamp(foamF, 0.0, 1.0), low, fine);
      }
      return res;
    }
    float hkDissolveNoise(vec2 uv) { return hkNoiseSample(uv).r; }
    float hkFoamNoise(vec2 uv) { return hkNoiseSample(uv).g; }
    float hkLowNoise(vec2 uv) { return hkNoiseSample(uv).b; }
    float hkFineNoise(vec2 uv) { return hkNoiseSample(uv).a; }

    // Real MIT norio/three-stylized-water texture samplers with clean procedural fallbacks.
    // noise_pack_rgba.png channels: R=noise1 (surface distort), G=noise2 (intersection), B=noise3 (shoreline), A=noise4 (caustics distort).
    vec4 hkNorioNoisePackSample(vec2 uv) {
      vec4 res = vec4(0.5);
      if (uHasNorioTex > 0.5) {
        res = texture2D(uNorioNoisePack, uv);
      } else {
        vec4 fb = hkNoiseSample(uv);
        res = vec4(fb.b, fb.g, fb.r, fb.a);
      }
      return res;
    }
    float hkNorioFoamTex(vec2 uv) {
      float res = 0.0;
      if (uHasNorioTex > 0.5) {
        res = texture2D(uNorioFoam, uv).r;
      } else {
        res = hkFoamNoise(uv);
      }
      return res;
    }
    float hkNorioCausticSample(vec2 uv) {
      float res = 0.0;
      if (uHasNorioTex > 0.5) {
        res = texture2D(uNorioCaustic, uv).r;
      } else {
        float c0 = hkFoamNoise(uv * 1.45);
        res = smoothstep(0.45, 0.90, c0);
      }
      return res;
    }
    vec3 hkNorioNormalBlend(vec2 worldUv, vec2 flowOffset, float strength) {
      vec3 res = vec3(0.0, 0.0, 1.0);
      if (uHasNorioTex > 0.5) {
        vec2 uv1 = worldUv * 1.42 + flowOffset * 0.52;
        vec2 rUv = mat2(0.80, -0.60, 0.60, 0.80) * worldUv;
        vec2 uv2 = rUv * 2.18 - flowOffset * 0.36 + vec2(0.37, 0.61);
        vec3 n1 = texture2D(uNorioNormal, uv1).xyz * 2.0 - 1.0;
        vec3 n2 = texture2D(uNorioNormal, uv2).xyz * 2.0 - 1.0;
        vec3 nb = normalize(vec3((n1.xy + n2.xy) * strength, max(0.05, n1.z * n2.z)));
        res = nb;
      }
      return res;
    }

    // Pure normal-gradient raindrop splash + delicate wavefront glint (returns vec3(gx, gz, crest))
    vec3 hkWSplash(vec2 p, float t, float duty) {
      vec2 grid = floor(p);
      float seed = hkWHash(grid + 0.56);
      float life = fract(seed * 7.0 + t * (1.35 + seed * 0.75));
      if (life > duty) return vec3(0.0);
      float nl = life / duty;
      vec2 v = fract(p) - 0.34 - 0.32 * vec2(seed, hkWHash(grid - 2.2));
      float radius = length(v);
      float front = radius - 0.34 * nl;
      float env = (1.0 - nl) * smoothstep(0.0, 0.10, nl);
      float wave = exp(-260.0 * front * front) * env;
      vec2 grad = v / max(0.001, radius) * sin(90.0 * front) * wave;
      float crest = exp(-680.0 * front * front) * env;
      return vec3(grad, crest);
    }
    // 3-layer drifting capillary wave height with distance fine-detail fadeout
    float hkWHeight(vec2 p, float t, float fine, vec2 flowV) {
      vec2 pf = p - flowV * t * 0.55;
      vec2 p2 = mat2(0.8, -0.6, 0.6, 0.8) * pf;
      vec2 p3 = mat2(0.28, 0.96, -0.96, 0.28) * pf;
      return hkWNoise(pf * 4.5 + vec2(t * 0.28, t * 0.17)) * 0.55
           + hkWNoise(p2 * 11.5 - vec2(t * 0.34, t * 0.21)) * 0.30
           + hkWNoise(p3 * 23.0 + vec2(t * 0.42, -t * 0.29)) * 0.15 * fine;
    }

    // World-space opaque scene surface Y reconstructed from the shared prepass depth texture.
    float hkSceneRawDepth(vec2 uv) {
      return texture2D(uSceneDepth, clamp(uv, vec2(0.0015), vec2(0.9985))).x;
    }
    vec3 hkRawDepthToWorld(float raw, vec2 uv) {
      vec4 ndc = vec4(uv * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0);
      vec4 viewP = uInvProj * ndc;
      if (abs(viewP.w) > 1e-6) viewP.xyz /= viewP.w;
      return (uInvView * vec4(viewP.xyz, 1.0)).xyz;
    }
    float hkSceneSurfaceY(vec2 uv, float waterY) {
      vec2 safeUv = clamp(uv, vec2(0.0015), vec2(0.9985));
      float rawNear = hkSceneRawDepth(safeUv);
      float bestY = hkRawDepthToWorld(rawNear, safeUv).y;
      if (uWaterLod >= 1.5) {
        vec2 texel = 1.0 / max(uDepthRes, vec2(1.0));
        float capY = waterY + 0.04;
        float r1 = hkSceneRawDepth(safeUv + vec2(texel.x, 0.0));
        if (r1 < rawNear) {
          float y1 = hkRawDepthToWorld(r1, safeUv + vec2(texel.x, 0.0)).y;
          if (y1 <= capY) { rawNear = r1; bestY = y1; }
        }
        float r2 = hkSceneRawDepth(safeUv + vec2(0.0, texel.y));
        if (r2 < rawNear) {
          float y2 = hkRawDepthToWorld(r2, safeUv + vec2(0.0, texel.y)).y;
          if (y2 <= capY) { rawNear = r2; bestY = y2; }
        }
        float r3 = hkSceneRawDepth(safeUv + texel);
        if (r3 < rawNear) {
          float y3 = hkRawDepthToWorld(r3, safeUv + texel).y;
          if (y3 <= capY) { rawNear = r3; bestY = y3; }
        }
      }
      return bestY;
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
    const alphaRange = Array.isArray(o.alphaRange) ? o.alphaRange : preset.alphaRange;
    const numOpt = (key, fallback) => (o[key] != null && Number.isFinite(Number(o[key])) ? Number(o[key]) : fallback);

    const uniforms = {
      uTime: shared.uTime,
      uSunDir: shared.uSunDir,
      uSkyRefl: shared.uSkyRefl,
      uNightK: shared.uNightK,
      uSunsetK: shared.uSunsetK,
      uRainLevel: shared.uRainLevel,
      uStormIntensity: shared.uStormIntensity,
      uIndoor: { value: o.indoor != null ? Number(o.indoor) : preset.indoor },
      uIsFlow: { value: o.isFlow != null ? Number(o.isFlow) : preset.isFlow },
      uFlowVec: { value: flowVec },
      uAlphaRange: { value: new T.Vector2(alphaRange[0], alphaRange[1]) },
      uShallowDay: { value: new T.Color(o.shallowDay != null ? o.shallowDay : preset.shallowDay) },
      uDeepDay: { value: new T.Color(o.deepDay != null ? o.deepDay : preset.deepDay) },
      uShallowNight: { value: new T.Color(o.shallowNight != null ? o.shallowNight : preset.shallowNight) },
      uDeepNight: { value: new T.Color(o.deepNight != null ? o.deepNight : preset.deepNight) },
      uWaterDepth: { value: numOpt('waterDepth', preset.waterDepth != null ? preset.waterDepth : 1.0) },
      uInterWidth: { value: numOpt('interWidth', 0.13) },
      uInterDissolve: { value: numOpt('interDissolve', 1.95) },
      uSLWaterDepth: { value: numOpt('slWaterDepth', 0.34) },
      uSLSpeed: { value: numOpt('slSpeed', 1.05) },
      uSLAmmount: { value: numOpt('slAmmount', 0.46) },
      uSLThickness: { value: numOpt('slThickness', 0.040) },
      uDepthValid: { value: 0.0 },
      // Shared depth / opaque color / noise / norio MIT maps / foam / ripples / fall field.
      uSceneDepth: shared.uSceneDepth,
      uHasSceneDepth: shared.uHasSceneDepth,
      uSceneColor: shared.uSceneColor,
      uHasSceneColor: shared.uHasSceneColor,
      uDepthRes: shared.uDepthRes,
      uInvProj: shared.uInvProj,
      uInvView: shared.uInvView,
      uWaterLod: shared.uWaterLod,
      uWaterLevelDelta: shared.uWaterLevelDelta,
      uNoiseTex: shared.uNoiseTex,
      uHasNoiseTex: shared.uHasNoiseTex,
      uNorioNormal: shared.uNorioNormal,
      uNorioFoam: shared.uNorioFoam,
      uNorioCaustic: shared.uNorioCaustic,
      uNorioNoisePack: shared.uNorioNoisePack,
      uHasNorioTex: shared.uHasNorioTex,
      uFoamTint: shared.uFoamTint,
      uRipples: shared.uRipples,
      uRippleCount: shared.uRippleCount,
      uFallA: shared.uFallA,
      uFallB: shared.uFallB,
      uFallC: shared.uFallC,
      uFallCount: shared.uFallCount,
      // Live planar reflection uniforms.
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
    material.userData.spawnRipple = (lx, lz, str) => spawnRipple(lx, lz, str);
    material.customProgramCacheKey = () => 'hk_water_pbr_v3';

    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>\nvarying vec3 vWaterWorld;`)
        .replace('#include <project_vertex>', `#include <project_vertex>\nvWaterWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`);
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\n${WATER_GLSL_COMMON}\n${_WATER_REFLECTION_GLSL}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          // ===== 1:1 norio/three-stylized-water (tropical preset) WebGL2 pipeline =====
          vec2 hkWorldUv = vec2(vWaterWorld.x, -vWaterWorld.z) * 0.105;
          vec2 hkFlowUv = uFlowVec * uTime * 0.14;
          float hkIndoorK = clamp(uIndoor, 0.0, 1.0);
          float hkNightCl = clamp(uNightK, 0.0, 1.0);
          float hkSunsetCl = clamp(uSunsetK, 0.0, 1.0);
          vec3 hkViewPre = normalize(cameraPosition - vWaterWorld);
          float hkViewY = max(hkViewPre.y, 0.34);

          // [1] Dual-scrolling normal1.png (normals.ts)
          float hkNormStr = 0.28 * mix(1.0, 0.48, hkIndoorK) * mix(1.0, 1.18, clamp(uIsFlow, 0.0, 1.0));
          vec3 hkNorioN = hkNorioNormalBlend(hkWorldUv, hkFlowUv, hkNormStr);
          vec2 hkBaseGrad = (uHasNorioTex > 0.5) ? (hkNorioN.xy * 0.22) : vec2(0.0);

          // [2] Real scene-depth + screen-space refraction with foreground rejection (depth.ts + refraction.ts)
          float hkDepthAvail = uHasSceneDepth * uDepthValid;
          float hkSignedDepth = 1.0;
          float hkWorldDepth = 0.0;
          float hkRefrDepth = 0.65;
          float hkOverhangGuard = 1.0;
          float hkShoreFade = 1.0;
          float hkDepthK = 0.58;
          vec2 hkUvS = gl_FragCoord.xy / max(uDepthRes, vec2(1.0));
          vec2 hkRefrUv = hkUvS;
          float hkHasRefr = 0.0;
          vec3 hkSceneCol = vec3(0.0);
          if (hkDepthAvail > 0.5) {
            float hkSceneY = hkSceneSurfaceY(hkUvS, vWaterWorld.y);
            hkSignedDepth = vWaterWorld.y - hkSceneY;
            hkOverhangGuard = smoothstep(-0.06, 0.005, hkSignedDepth);
            hkWorldDepth = max(hkSignedDepth, 0.0);
            hkShoreFade = smoothstep(0.0, 0.095, hkWorldDepth);
            // Screen-space refraction offset driven by norio normal1.png
            vec2 hkRefrOff = hkNorioN.xy * (0.014 * hkShoreFade * mix(1.0, 0.52, hkIndoorK));
            hkRefrUv = clamp(hkUvS + hkRefrOff, vec2(0.002), vec2(0.998));
            float hkOffSceneY = hkSceneSurfaceY(hkRefrUv, vWaterWorld.y);
            // Foreground rejection: cancel offset if refracted pixel is above water surface!
            if (hkOffSceneY > vWaterWorld.y + 0.025) {
              hkRefrUv = hkUvS;
              hkOffSceneY = hkSceneY;
            }
            hkRefrDepth = max(vWaterWorld.y - hkOffSceneY, 0.0);
            float hkBaseDepthK = clamp(exp(-hkWorldDepth / max(uWaterDepth, 0.05)), 0.0, 1.0);
            float hkRefrDepthK = clamp(exp(-hkRefrDepth / max(uWaterDepth, 0.05)), 0.0, 1.0);
            hkDepthK = hkOverhangGuard > 0.01 ? mix(hkBaseDepthK, hkRefrDepthK, 0.85) : 0.28;
            if (uHasSceneColor > 0.5) {
              hkSceneCol = texture2D(uSceneColor, hkRefrUv).rgb;
              hkHasRefr = 1.0;
            }
          } else {
            hkDepthK = clamp(0.56 + (hkFineNoise(hkWorldUv * 1.7 + hkFlowUv * 0.2) - 0.5) * 0.20, 0.0, 1.0);
          }

          // [3] Base color (tropical crystal turquoise) + Beer-Lambert underwater absorption (baseColor.ts)
          vec3 hkShallowCol = mix(uShallowDay, uShallowNight, hkNightCl);
          vec3 hkDeepCol = mix(uDeepDay, uDeepNight, hkNightCl);
          vec3 hkWarmCol = vec3(1.12, 0.95, 0.86);
          float hkWarmK = hkSunsetCl * 0.42 * (1.0 - hkIndoorK);
          hkShallowCol = mix(hkShallowCol, hkShallowCol * hkWarmCol, hkWarmK);
          hkDeepCol = mix(hkDeepCol, hkDeepCol * hkWarmCol, hkWarmK);
          vec3 hkWaterTint = mix(hkDeepCol, hkShallowCol, hkDepthK);
          vec3 hkBeer = clamp(exp(-hkRefrDepth * vec3(1.32, 0.44, 0.24) / max(uWaterDepth, 0.14)), 0.0, 1.0);
          vec3 hkUnderCol = hkSceneCol * mix(vec3(0.32, 0.80, 0.88), vec3(1.0), hkBeer);
          if (hkDepthAvail > 0.5) {
            hkWaterTint = mix(hkDeepCol, hkShallowCol, clamp(exp(-hkRefrDepth * vec3(1.10, 0.40, 0.25) / max(uWaterDepth, 0.14)), 0.0, 1.0));
          }

          // [4] Parallax-projected dual caustic1.png distorted by noise4.png (caustics.ts)
          vec4 hkPackBase = hkNorioNoisePackSample(hkWorldUv * 1.15 + hkFlowUv * 0.35);
          vec2 hkPackShift = hkWorldUv * 1.15 + hkFlowUv * 0.35 + vec2(0.41, 0.23);
          vec4 hkPackB = hkNorioNoisePackSample(hkPackShift);
          vec2 hkWarpUv = hkWorldUv + (vec2(hkPackBase.r, hkPackB.r) - 0.5) * 0.095;
          vec3 hkCaustAdd = vec3(0.0);
          if (hkDepthAvail > 0.5) {
            vec2 hkCaustP = (hkViewPre.xz / hkViewY) * (1.0 - hkDepthK) * 0.072;
            vec2 hkCDist = (vec2(hkPackBase.a, hkPackB.a) - 0.5) * 0.058;
            float hkCA = hkNorioCausticSample(hkWorldUv * 2.10 + hkCaustP + hkCDist + hkFlowUv * 0.42 + vec2(uTime * 0.022, -uTime * 0.017));
            float hkCB = hkNorioCausticSample(hkWorldUv * 2.45 + hkCaustP - hkCDist - hkFlowUv * 0.30 + vec2(-uTime * 0.018, uTime * 0.024));
            float hkCaustMask = clamp(exp(-hkRefrDepth * 0.48 / max(uWaterDepth, 0.25)), 0.0, 1.0)
                              * smoothstep(0.018, 0.16, hkRefrDepth) * hkOverhangGuard
                              * (1.0 - hkNightCl * 0.90) * (1.0 - hkIndoorK * 0.45);
            float hkCaustVal = clamp(min(hkCA, hkCB) * 1.45 + hkCA * hkCB * 0.65, 0.0, 1.0) * hkCaustMask;
            vec3 hkCaustTint = mix(vec3(0.45, 0.94, 0.92), vec3(0.95, 0.80, 0.58), hkSunsetCl * 0.55);
            hkCaustAdd = hkCaustTint * hkCaustVal * 0.68;
            hkUnderCol += hkCaustAdd;
          }

          float hkWaterOpac = mix(uAlphaRange.y, uAlphaRange.x, hkDepthK);
          diffuseColor.rgb = hkWaterTint + hkCaustAdd * (1.0 - hkHasRefr) * 0.75;
          diffuseColor.a = clamp(hkWaterOpac, 0.06, 0.94);
          if (hkDepthAvail > 0.5) {
            diffuseColor.a *= mix(1.0, hkShoreFade, hkOverhangGuard);
          }

          // [5] Intersection foam (noise2.png, intersection.ts)
          float hkIntersectionMask = 0.0;
          // [6] Animated rolling shoreline waves (noise3.png, shoreline.ts)
          float hkShoreMask = 0.0;
          // [7] Underwater parallax foam shadow layer (surfaceFoam.ts buildUnderwaterLayer)
          float hkUnderFoamMask = 0.0;
          vec2 hkParOff = (hkViewPre.xz / hkViewY) * 0.016 * mix(0.4, 1.0, 1.0 - hkDepthK);
          vec2 hkParUv = hkWarpUv + hkParOff;

          if (hkDepthAvail > 0.5) {
            // True norio intersection.ts dissolve (ZERO solid white sticker collar!)
            float hkInterW = max(uInterWidth, 0.035) * mix(1.0, 0.48, hkIndoorK);
            float hkBand = 1.0 - smoothstep(0.0, hkInterW, hkWorldDepth);
            float hkInterN = hkNorioNoisePackSample(hkWarpUv * 5.2 + hkFlowUv * 0.72 + vec2(0.0, uTime * 0.028)).g;
            float hkInterLace = hkNorioFoamTex(hkWarpUv * 4.4 - hkFlowUv * 0.35);
            float hkDm = 1.0 - hkInterN * clamp(uInterDissolve, 1.35, 2.65);
            float hkInterEdge = smoothstep(0.08, 0.30, hkBand * (hkBand + hkDm + 0.06)) * smoothstep(0.0, 0.18, hkBand);
            hkIntersectionMask = hkInterEdge * mix(0.45, 1.0, smoothstep(0.18, 0.72, hkInterLace)) * hkOverhangGuard;
            hkIntersectionMask *= mix(0.86, 0.36, hkIndoorK);

            float hkSlN = hkNorioNoisePackSample(hkWarpUv * 3.1 + hkFlowUv * 0.48).b;
            float hkSlPhase = fract(hkWorldDepth / max(uSLWaterDepth, 0.10) * 1.35 - uTime * max(uSLSpeed, 0.05) * 0.22 + hkSlN * 0.38);
            float hkSlFade = 1.0 - smoothstep(0.04, max(uSLWaterDepth * 1.65, 0.18), hkWorldDepth);
            float hkSlLine = smoothstep(0.78, 0.90, hkSlPhase) * (1.0 - smoothstep(0.93, 0.995, hkSlPhase));
            float hkSlBreak = smoothstep(0.32, 0.76, hkSlN);
            hkShoreMask = hkSlLine * hkSlBreak * hkSlFade * clamp(uSLAmmount, 0.0, 1.0) * 0.78 * hkOverhangGuard * (1.0 - hkIndoorK);

            // Shifted lacy intersection silhouette for thick translucent jelly depth under shore foam
            float hkInterNSub = hkNorioNoisePackSample(hkParUv * 5.2 + hkFlowUv * 0.72 + vec2(0.0, uTime * 0.028)).g;
            float hkDmSub = 1.0 - hkInterNSub * clamp(uInterDissolve, 1.35, 2.65);
            float hkInterBandSub = 1.0 - smoothstep(0.0, hkInterW * 1.15, max(0.0, hkWorldDepth - 0.015));
            hkUnderFoamMask = max(hkUnderFoamMask, smoothstep(0.10, 0.32, hkInterBandSub * (hkInterBandSub + hkDmSub + 0.06)) * smoothstep(0.0, 0.18, hkInterBandSub) * hkOverhangGuard * 0.52 * (1.0 - hkIndoorK * 0.5));
          }

          // [8] Flow-driven surface foam web (foam1.png + noise1.png) + parallax shadow copy (fine miniature scale!)
          float hkFlowK = clamp(length(uFlowVec), 0.0, 1.6);
          float hkFoamTexA = hkNorioFoamTex(hkWarpUv * 2.85 + hkFlowUv * 0.58);
          float hkFoamTexB = hkNorioFoamTex(mat2(0.76, -0.65, 0.65, 0.76) * hkWarpUv * 4.10 - hkFlowUv * 0.42);
          float hkFoamWeb = smoothstep(0.48, 0.80, hkFoamTexA * 0.66 + hkFoamTexB * 0.34);
          float hkSurfFoam = hkFoamWeb * clamp(0.06 + hkFlowK * 0.52, 0.0, 0.62) * (0.58 + 0.42 * hkPackBase.r);
          hkSurfFoam = clamp(hkSurfFoam, 0.0, 1.0);
          float hkFoamSubA = hkNorioFoamTex(hkParUv * 2.85 + hkFlowUv * 0.58);
          float hkFoamSubB = hkNorioFoamTex(mat2(0.76, -0.65, 0.65, 0.76) * hkParUv * 4.10 - hkFlowUv * 0.42);
          hkUnderFoamMask = max(hkUnderFoamMask, smoothstep(0.50, 0.82, hkFoamSubA * 0.66 + hkFoamSubB * 0.34) * clamp(0.05 + hkFlowK * 0.44, 0.0, 0.50) * 0.60);

          // [9] Dynamic creature/boat/tram ripples (uRipples[16])
          float hkRippleFoam = 0.0;
          for (int i = 0; i < 16; i++) {
            if (float(i) >= uRippleCount) break;
            vec4 hkRp = uRipples[i];
            float hkAge = uTime - hkRp.z;
            if (hkRp.w > 0.01 && hkAge >= 0.0 && hkAge < 2.8) {
              float hkLife = 1.0 - hkAge / 2.8;
              vec2 hkRd = vWaterWorld.xz - hkRp.xy;
              float hkRdist = length(hkRd * vec2(1.0, 0.94));
              float hkRad = 0.05 + hkAge * 0.46;
              float hkRing = 1.0 - smoothstep(0.010, 0.055, abs(hkRdist - hkRad));
              float hkBreakup = 0.55 + 0.45 * hkNorioFoamTex(vWaterWorld.xz * 0.42 + vec2(uTime * 0.06, 0.0));
              hkRippleFoam += hkRing * hkBreakup * hkLife * hkLife * hkRp.w;
            }
          }
          hkRippleFoam = clamp(hkRippleFoam * 0.85, 0.0, 1.0);

          // [10] Plan A feathered lacy waterfall plunge foam & gentle downstream tail wake (foam1.png)
          float hkFallFoam = 0.0;
          for (int i = 0; i < 8; i++) {
            if (float(i) >= uFallCount) break;
            vec4 hkFa = uFallA[i];
            vec4 hkFb = uFallB[i];
            vec4 hkFc = uFallC[i];
            float hkFAmt = abs(hkFa.w);
            if (hkFAmt > 0.01) {
              float hkLevelMask = 1.0 - smoothstep(0.24, 0.62, abs(vWaterWorld.y - hkFc.x));
              vec2 hkDv = vWaterWorld.xz - hkFa.xy;
              float hkFdist = length(hkDv);
              float hkFrad = max(hkFa.z, 0.06);
              float hkDfe = max(hkFdist - max(hkFc.y, 0.0), 0.0);
              float hkNfa = hkNorioFoamTex(vWaterWorld.xz * 0.24 + vec2(hkFc.z * 3.7 - hkFb.x * uTime * 0.14, hkFc.z - hkFb.y * uTime * 0.14));
              float hkNfb = hkNorioFoamTex(vWaterWorld.xz * 0.48 - vec2(hkFb.x * uTime * 0.08, hkFc.z * 2.1 + uTime * 0.06));
              float hkNLace = smoothstep(0.32, 0.72, hkNfa * 0.56 + hkNfb * 0.44);
              // Plan A: gentle organic concentric rings feathering out smoothly into turquoise water
              float hkRingPulse = smoothstep(0.36, 0.82, sin(hkFdist * 5.2 - uTime * 3.2 + hkFc.z * 6.2831) * 0.5 + 0.5);
              vec2 hkFdir = normalize(hkFb.xy + vec2(1e-4, 0.0));
              vec2 hkFperp = vec2(-hkFdir.y, hkFdir.x);
              float hkFallAlong = dot(hkDv, hkFdir);
              float hkFallLat = abs(dot(hkDv, hkFperp));
              float hkWakeLen = max(hkFb.z, 0.08);
              float hkWakeT = clamp(hkFallAlong / hkWakeLen, 0.0, 1.0);
              float hkWakeW = hkFrad * (0.85 + 0.95 * hkWakeT);
              float hkWakeShape = exp(-(hkFallLat * hkFallLat) / max(hkWakeW * hkWakeW, 0.004)) * (1.0 - smoothstep(0.35, 1.0, hkWakeT));
              float hkWakeMask = step(0.0, hkFallAlong) * hkWakeShape * smoothstep(0.0, 0.08, hkWakeT);
              float hkWakeFoam = hkWakeMask * hkNLace * 0.78;
              float hkImpactCore = exp(-(hkDfe * hkDfe) / max(hkFrad * hkFrad * 0.95, 0.01));
              float hkImpactRing = exp(-(hkDfe * hkDfe) / max(hkFrad * hkFrad * 2.6, 0.02)) * hkRingPulse * hkNLace * 0.85;
              float hkSwirl = 0.5 + 0.5 * sin(atan(hkDv.y, hkDv.x) * 3.0 + hkFdist * 8.0 - uTime * 2.4 + hkFc.z * 6.2831);
              float hkSwirlBand = smoothstep(0.42, 0.78, hkSwirl) * exp(-hkFdist * hkFdist / max(hkFrad * hkFrad * 4.2, 0.02)) * (1.0 - smoothstep(hkFrad * 0.9, hkFrad * 2.1, hkFdist));
              float hkInward = step(hkFa.w, 0.0);
              float hkGain = clamp(hkFb.w, 0.0, 1.5);
              hkFallFoam += (hkImpactCore * 0.86 + hkImpactRing + hkWakeFoam + hkSwirlBand * (0.28 + 0.55 * hkInward)) * hkFAmt * hkGain * hkLevelMask;
            }
          }
          hkFallFoam = clamp(hkFallFoam, 0.0, 1.0);

          float hkFoamMask = clamp(hkIntersectionMask * 1.0 + hkShoreMask * 0.82 + hkSurfFoam * 0.42 + hkRippleFoam * 0.72 + hkFallFoam * 0.94, 0.0, 1.0);
          diffuseColor.rgb = mix(diffuseColor.rgb, mix(diffuseColor.rgb, uFoamTint, 0.65), hkFoamMask * 0.40);`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float hkRainCrest = 0.0;
          vec3 hkWaveWorldN = vec3(0.0, 1.0, 0.0);
          {
            vec2 hkWp = vWaterWorld.xz;
            float hkPx = length(fwidth(hkWp));
            float hkFine = 1.0 - smoothstep(0.008, 0.03, hkPx);
            float hkEps = max(0.012, hkPx * 1.5);
            vec2 hkGrad = hkBaseGrad;
            if (uHasNorioTex < 0.5) {
              float hkH0 = hkWHeight(hkWp, uTime, hkFine, uFlowVec);
              hkGrad += vec2(
                hkWHeight(hkWp + vec2(hkEps, 0.0), uTime, hkFine, uFlowVec) - hkH0,
                hkWHeight(hkWp + vec2(0.0, hkEps), uTime, hkFine, uFlowVec) - hkH0
              ) / hkEps * (0.026 * mix(0.55, 1.0, hkFine) * mix(1.0, 0.42, uIndoor) * mix(1.0, 1.25, uIsFlow));
            }
            // Dynamic ripple normal perturbation (ducks / boat / bike / fish)
            for (int ri = 0; ri < 16; ri++) {
              if (float(ri) >= uRippleCount) break;
              vec4 hkRpN = uRipples[ri];
              float hkAgeN = uTime - hkRpN.z;
              if (hkRpN.w > 0.01 && hkAgeN >= 0.0 && hkAgeN < 2.8) {
                float hkLifeN = 1.0 - hkAgeN / 2.8;
                vec2 hkRdN = hkWp - hkRpN.xy;
                float hkDistN = length(hkRdN);
                float hkRadN = 0.05 + hkAgeN * 0.46;
                float hkFrontN = hkDistN - hkRadN;
                float hkEnvN = exp(-hkFrontN * hkFrontN * 42.0) * hkLifeN * hkRpN.w;
                hkGrad += (hkRdN / max(hkDistN, 0.04)) * sin(hkFrontN * 48.0) * hkEnvN * 0.045;
              }
            }
            // Churning fall impact waves & inward intake swirl normals
            for (int fi = 0; fi < 8; fi++) {
              if (float(fi) >= uFallCount) break;
              vec4 hkFaN = uFallA[fi];
              vec4 hkFcN = uFallC[fi];
              float hkAmtN = abs(hkFaN.w);
              if (hkAmtN > 0.01) {
                float hkLvlN = 1.0 - smoothstep(0.24, 0.62, abs(vWaterWorld.y - hkFcN.x));
                vec2 hkDvN = hkWp - hkFaN.xy;
                float hkDn = length(hkDvN);
                float hkRn = max(hkFaN.z, 0.08);
                float hkEnvFN = exp(-hkDn * hkDn / max(hkRn * hkRn * 3.8, 0.04)) * hkAmtN * hkLvlN;
                float hkSignN = hkFaN.w < 0.0 ? -1.0 : 1.0;
                hkGrad += (hkDvN / max(hkDn, 0.05)) * sin(hkDn * 11.0 - uTime * 5.2 * hkSignN + hkFcN.z * 6.2831) * hkEnvFN * 0.055;
              }
            }
            if (uRainLevel > 0.01 && uIndoor < 0.5) {
              float hkRainK = clamp(uRainLevel, 0.0, 1.0);
              float hkStormK = clamp(uStormIntensity, 0.0, 1.0);
              float hkDuty = mix(0.40, 0.72, hkStormK);
              float hkRippleGain = mix(0.55, 1.0, hkStormK);
              vec3 hkSp1 = hkWSplash(hkWp * 2.1, uTime, hkDuty);
              vec3 hkSp2 = hkWSplash(hkWp * 3.1 - 3.2, uTime + 0.47, hkDuty);
              vec2 hkGradSum = hkSp1.xy + hkSp2.xy * 0.78;
              float hkCrestSum = hkSp1.z + hkSp2.z * 0.78;
              if (hkStormK > 0.35) {
                vec3 hkSp3 = hkWSplash(hkWp * 4.3 + 1.7, uTime + 0.83, hkDuty);
                hkGradSum += hkSp3.xy * 0.58;
                hkCrestSum += hkSp3.z * 0.58;
              }
              hkGrad += hkGradSum * hkRainK * hkRippleGain * mix(0.22, 0.58, hkFine);
              hkRainCrest = clamp(hkCrestSum * hkRainK * hkRippleGain * mix(0.45, 1.0, hkFine), 0.0, 1.0);
            }
            hkWaveWorldN = normalize(vec3(-hkGrad.x, 1.0, -hkGrad.y));
            normal = normalize(normal - mat3(viewMatrix) * vec3(hkGrad.x, 0.0, hkGrad.y));
          }`)
        .replace('#include <opaque_fragment>', `
          vec3 hkViewW = normalize(cameraPosition - vWaterWorld);
          float hkNdotV = clamp(dot(hkWaveWorldN, hkViewW), 0.0, 1.0);
          float hkFoamVis = clamp(hkFoamMask + hkRainCrest * 0.28, 0.0, 1.0);
          float hkReflH = 1.0 - smoothstep(0.38, 1.15, abs(vWaterWorld.y - uWaterReflY));
          vec3 hkFinalCol = outgoingLight;
          if (hkHasRefr > 0.5) {
            // True norio liquid compositing: refracted riverbed + caustics -> tropical tint -> underwater parallax foam shadow
            hkFinalCol = mix(hkUnderCol, hkWaterTint, clamp(hkWaterOpac, 0.14, 0.82));
            hkFinalCol = mix(hkFinalCol, hkDeepCol * 0.44, hkUnderFoamMask * (1.0 - hkFoamVis) * 0.65);
          } else {
            hkFinalCol = mix(hkFinalCol, hkDeepCol * 0.48, hkUnderFoamMask * (1.0 - hkFoamVis) * 0.45);
          }
          // [Real Planar Water Reflection] Trees, piers, bridge, tram, dam & glowing lights.
          if (uWaterReflReady > 0.5 && hkReflH > 0.01 && gl_FrontFacing) {
            vec2 hkRipOff = hkWaveWorldN.xz * 0.042;
            vec4 hkReflClip = uWaterReflMatrix * vec4(vWaterWorld.x + hkRipOff.x, uWaterReflY, vWaterWorld.z + hkRipOff.y, 1.0);
            vec2 hkRuv = hkReflClip.xy / max(hkReflClip.w, 1e-4);
            float hkBorder = smoothstep(0.0, 0.04, hkRuv.x) * smoothstep(0.0, 0.04, 1.0 - hkRuv.x)
                           * smoothstep(0.0, 0.04, hkRuv.y) * smoothstep(0.0, 0.04, 1.0 - hkRuv.y);
            vec2 hkRuvC = clamp(hkRuv, vec2(0.002), vec2(0.998));
            vec3 hr0 = texture2D(uWaterReflMap, hkRuvC).rgb;
            vec3 hr1 = texture2D(uWaterReflMap, clamp(hkRuvC + vec2(0.0022, 0.0038), vec2(0.002), vec2(0.998))).rgb;
            vec3 hr2 = texture2D(uWaterReflMap, clamp(hkRuvC - vec2(0.0022, 0.0038), vec2(0.002), vec2(0.998))).rgb;
            vec3 hkReflRaw = hr0 * 0.56 + (hr1 + hr2) * 0.22;
            vec3 hkReflTint = mix(vec3(0.86, 0.98, 0.99), vec3(0.74, 0.88, 0.99), uNightK);
            vec3 hkReflCol = mix(hkReflRaw, hkReflRaw * hkReflTint, 0.20);
            float hkFresnel = 0.14 + 0.68 * pow(1.0 - hkNdotV, 2.5);
            float hkReflK = clamp(hkFresnel, 0.0, 0.78) * hkBorder * hkReflH * (1.0 - hkFoamVis * 0.88);
            hkFinalCol = mix(hkFinalCol, hkReflCol, hkReflK);
            if (hkHasRefr < 0.5) diffuseColor.a = clamp(diffuseColor.a + hkReflK * 0.28, 0.02, 0.94);
            float hkReflLum = dot(hkReflRaw, vec3(0.299, 0.587, 0.114));
            vec3 hkEmRefl = hkReflRaw * smoothstep(0.42, 0.80, hkReflLum);
            hkEmRefl = hkEmRefl / (vec3(1.0) + hkEmRefl * 0.6);
            hkFinalCol += hkEmRefl * hkBorder * hkReflH * (0.10 + 0.42 * hkFresnel) * mix(0.45, 1.0, uNightK);
          } else {
            float hkSkyF = pow(1.0 - hkNdotV, 2.4) * 0.34 * (1.0 - clamp(uIndoor, 0.0, 1.0) * 0.72) * (1.0 - hkFoamVis * 0.84);
            hkFinalCol = mix(hkFinalCol, uSkyRefl * mix(0.88, 0.25, uNightK), hkSkyF);
          }
          // Crisp anime/tropical specular highlight (specular.ts)
          float hkSunDayK = (1.0 - clamp(uNightK, 0.0, 1.0)) * (1.0 - clamp(uIndoor, 0.0, 1.0));
          if (hkSunDayK > 0.01) {
            vec3 hkHalf = normalize(normalize(uSunDir) + hkViewW);
            float hkSpecRaw = pow(clamp(dot(hkWaveWorldN, hkHalf), 0.0, 1.0), 140.0);
            float hkSpecCel = smoothstep(0.22, 0.58, hkSpecRaw);
            float hkSparkN = smoothstep(0.50, 0.84, hkNorioFoamTex(vWaterWorld.xz * 0.34 + uFlowVec * uTime * 0.12));
            float hkGlint = (hkSpecCel * 0.72 + hkSpecRaw * hkSparkN * 0.90) * hkSunDayK * (1.0 - hkFoamVis * 0.88);
            hkFinalCol += mix(vec3(0.96, 1.0, 0.99), vec3(1.0, 0.84, 0.60), clamp(uSunsetK, 0.0, 1.0)) * hkGlint * 0.92;
          }
          // Surface foam compositing on top
          vec3 hkFoamLit = uFoamTint;
          hkFinalCol = mix(hkFinalCol, hkFoamLit, hkFoamVis * 0.90);
          outgoingLight = hkFinalCol;
          if (hkHasRefr > 0.5) {
            // Opaque inside refracted water body (prevents double-blending unrefracted seabed); feathers smoothly to 0 at shore!
            diffuseColor.a = clamp(mix(1.0, hkShoreFade, hkOverhangGuard), 0.0, 1.0);
            diffuseColor.a = max(diffuseColor.a, hkFoamVis * 0.92 * hkOverhangGuard);
          } else {
            diffuseColor.a = clamp(mix(diffuseColor.a, max(diffuseColor.a, 0.82), hkFoamVis), 0.0, 0.94);
            diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.3333)) * 0.55, 0.0, 0.94);
          }
          #include <opaque_fragment>`);
    };
    material.onBeforeRender = function (_renderer, _scene, camera, _geometry, object) {
      try { _updateWaterPlane(); } catch (_e) {}
      try { _syncDynamicUniforms(); } catch (_e) {}
      try { _updateWaterLevelDelta(object); } catch (_e) {}
      if (uniforms.uDepthValid) uniforms.uDepthValid.value = _cameraMatchesDepth(camera) ? 1.0 : 0.0;
    };

    _materials.push(material);
    return material;
  }

  // ===========================================================================
  // Shared dynamic uniform upkeep + depth signature + fall/ripple field APIs
  // ===========================================================================
  function _cameraMatchesDepth(cam) {
    if (!_depthCamValid || !cam || !cam.projectionMatrix || !cam.matrixWorld) return false;
    const pe = cam.projectionMatrix.elements;
    const we = cam.matrixWorld.elements;
    if (!pe || !we) return false;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(pe[i] - _depthCamProj[i]) > 1e-4) return false;
      if (Math.abs(we[i] - _depthCamWorld[i]) > 1e-4) return false;
    }
    return true;
  }

  function _syncDynamicUniforms() {
    const shared = _ensureSharedUniforms();
    const wx = global.HKWeatherUniforms || null;
    let nightK = 0, sunsetK = 0;
    try {
      if (wx && wx.uNightMix) nightK = Number(wx.uNightMix.value) || 0;
      else if (typeof globalNightK !== 'undefined' && globalNightK) nightK = Number(globalNightK.value) || 0;
    } catch (_e) {}
    try {
      if (typeof globalSunsetK !== 'undefined' && globalSunsetK) sunsetK = Number(globalSunsetK.value) || 0;
      else if (shared.uSunsetK) sunsetK = Number(shared.uSunsetK.value) || 0;
    } catch (_e) {}
    nightK = Math.max(0, Math.min(1, nightK));
    sunsetK = Math.max(0, Math.min(1, sunsetK));
    const tint = shared.uFoamTint && shared.uFoamTint.value;
    if (tint) {
      // Crisp linear-space anime foam tint (day bright white-aqua, sunset warm cream, night moonlit slate-blue).
      let r = 0.94, g = 0.98, b = 0.99;
      r += (0.98 - r) * sunsetK * 0.55; g += (0.82 - g) * sunsetK * 0.55; b += (0.64 - b) * sunsetK * 0.55;
      r += (0.07 - r) * nightK * 0.92; g += (0.13 - g) * nightK * 0.92; b += (0.20 - b) * nightK * 0.92;
      if (typeof tint.setRGB === 'function') tint.setRGB(r, g, b);
      else { tint.r = r; tint.g = g; tint.b = b; }
    }
    const lod = Number(shared.uWaterLod && shared.uWaterLod.value) || 0;
    shared.uRippleCount.value = lod < 0.5 ? 4 : (lod < 1.5 ? 8 : 16);
    const cap = lod < 0.5 ? 2 : (lod < 1.5 ? 4 : 8);
    shared.uFallCount.value = Math.min(_fallActiveCount, cap);
  }

  function _updateWaterLevelDelta(object) {
    const shared = _ensureSharedUniforms();
    if (!shared.uWaterLevelDelta) return;
    let y = null;
    try {
      if (object && object.position && Number.isFinite(Number(object.position.y))) y = Number(object.position.y);
    } catch (_e) {}
    if (y == null) { shared.uWaterLevelDelta.value = 0; return; }
    if (object.userData) {
      if (!Number.isFinite(Number(object.userData.__hkWaterBaseY))) object.userData.__hkWaterBaseY = y;
      shared.uWaterLevelDelta.value = Math.max(-1.5, Math.min(1.5, y - Number(object.userData.__hkWaterBaseY)));
    }
  }

  function _waterChainVisible(obj) {
    if (!obj || obj.visible === false) return false;
    let p = obj.parent, guard = 0, hasScene = obj.isScene === true;
    while (p && guard++ < 128) {
      if (p.visible === false) return false;
      if (p.isScene) { hasScene = true; break; }
      p = p.parent;
    }
    return hasScene;
  }

  function needsSceneDepth(_camera) {
    for (let i = 0; i < _waterMeshes.length; i++) {
      const m = _waterMeshes[i];
      if (!m || m.visible === false || !m.material) continue;
      if (_waterChainVisible(m)) return true;
    }
    return false;
  }

  function spawnRipple(x, z, strength, _radius) {
    const shared = _ensureSharedUniforms();
    const arr = shared.uRipples && shared.uRipples.value;
    if (!arr || !arr.length) return;
    for (let i = arr.length - 1; i > 0; i--) {
      if (arr[i] && arr[i - 1] && typeof arr[i].copy === 'function') arr[i].copy(arr[i - 1]);
      else { arr[i].x = arr[i - 1].x; arr[i].y = arr[i - 1].y; arr[i].z = arr[i - 1].z; arr[i].w = arr[i - 1].w; }
    }
    const s = Number(strength);
    const str = Number.isFinite(s) ? Math.max(0, Math.min(2.5, s)) : 0.6;
    arr[0].set(Number(x) || 0, Number(z) || 0, Number(shared.uTime.value) || 0, str);
  }

  function _packFallUniforms() {
    const shared = _ensureSharedUniforms();
    const A = shared.uFallA && shared.uFallA.value;
    const B = shared.uFallB && shared.uFallB.value;
    const C = shared.uFallC && shared.uFallC.value;
    if (!A || !B || !C) { _fallActiveCount = 0; return; }
    for (let i = 0; i < MAX_FALLS; i++) {
      A[i].set(99, 99, 0.35, 0);
      B[i].set(1, 0, 0.5, 0);
      C[i].set(0, 0, 0, 0);
    }
    let idx = 0;
    for (let z = 0; z < _fallZoneOrder.length && idx < MAX_FALLS; z++) {
      const list = _fallFields.get(_fallZoneOrder[z]);
      if (!Array.isArray(list)) continue;
      for (let j = 0; j < list.length && idx < MAX_FALLS; j++) {
        const r = list[j];
        if (!r) continue;
        const dir = Array.isArray(r.dir) ? r.dir : null;
        const x = Number(r.x) || 0;
        const zc = Number(r.z) || 0;
        const radius = Math.max(0.05, Number(r.radius) || 0.35);
        let strength = r.signedStrength != null ? Number(r.signedStrength) : (r.strength != null ? Number(r.strength) : 0);
        if (!Number.isFinite(strength)) strength = 0;
        let dirX = r.dirX != null ? Number(r.dirX) : (dir ? Number(dir[0]) : 1);
        let dirZ = r.dirZ != null ? Number(r.dirZ) : (dir ? Number(dir[1]) : 0);
        if (!Number.isFinite(dirX)) dirX = 1;
        if (!Number.isFinite(dirZ)) dirZ = 0;
        const wakeLen = Math.max(0.05, Number(r.wakeLen) || 0.5);
        const foamAmount = Math.max(0, Number(r.foamAmount) || 0.8);
        const waterY = Number.isFinite(Number(r.waterY)) ? Number(r.waterY) : 0;
        const foamStart = Math.max(0, Number(r.foamStart) || 0);
        const seed = Number(r.seed) || 0;
        const kind = Number(r.kind) || 0;
        A[idx].set(x, zc, radius, strength);
        B[idx].set(dirX, dirZ, wakeLen, foamAmount);
        C[idx].set(waterY, foamStart, seed, kind);
        idx++;
      }
    }
    _fallActiveCount = idx;
    const lod = Number(shared.uWaterLod && shared.uWaterLod.value) || 0;
    const cap = lod < 0.5 ? 2 : (lod < 1.5 ? 4 : 8);
    shared.uFallCount.value = Math.min(idx, cap);
  }

  function setFallField(zoneId, records) {
    const key = String(zoneId == null ? '' : zoneId);
    if (!key) return false;
    const empty = !Array.isArray(records) || records.length === 0;
    const existed = _fallFields.has(key);
    if (empty) {
      if (existed) {
        _fallFields.delete(key);
        const pos = _fallZoneOrder.indexOf(key);
        if (pos >= 0) _fallZoneOrder.splice(pos, 1);
      }
    } else {
      _fallFields.set(key, records);
      if (!existed) _fallZoneOrder.push(key);
    }
    _packFallUniforms();
    return true;
  }

  function clearFallField(zoneId) {
    const key = String(zoneId == null ? '' : zoneId);
    const had = _fallFields.delete(key);
    if (had) {
      const pos = _fallZoneOrder.indexOf(key);
      if (pos >= 0) _fallZoneOrder.splice(pos, 1);
    }
    _packFallUniforms();
    return had;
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
          // 垂直断面与水平水面同源清透：Beer-Lambert 纵深过渡 + 顶部半月面折射亮边 + 轻微竖向折射波纹
          vec3 hkSecBody = mix(hkSecDeep, hkSecShallow, mix(0.60, 1.0, hkSecT));
          float hkSecCaust = (sin(vHkSectionWorld.x * 3.2 + vHkSectionWorld.z * 3.2 + uTime * 1.4) * 0.5 + 0.5)
                           * (sin(vHkSectionWorld.x * 1.7 - vHkSectionWorld.z * 2.1 - uTime * 0.9) * 0.5 + 0.5);
          hkSecBody += hkSecShallow * hkSecCaust * (0.12 + 0.14 * hkSecT) * (1.0 - uNightK * 0.72);
          float hkMeniscus = smoothstep(0.93, 1.0, hkSecT) * (1.0 - uNightK * 0.72);
          hkSecBody = mix(hkSecBody, mix(vec3(0.76, 0.94, 0.96), vec3(0.95, 0.84, 0.70), uSunsetK * 0.45), hkMeniscus * 0.65);
          diffuseColor.rgb = hkSecBody;
          diffuseColor.a = clamp(mix(uAlphaRange.x + (uAlphaRange.y - uAlphaRange.x) * 0.36, uAlphaRange.x + 0.06, hkSecT) + hkMeniscus * 0.22, 0.08, 0.86);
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
    try { _syncDynamicUniforms(); } catch (_e) {}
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

  // Compatibility no-op: retained for older zones/props that still call it. No edge-distance
  // attribute is authored; color/foam now derive exclusively from true scene depth.
  function _attachEdgeDistAttr(_T, _geometry, _fn) {
    return null;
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

    const material = createWaterMaterial(kind || 'pond', o);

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
    obj.userData.__hkWaterBaseY = obj.position.y;
    obj.userData.waterKind = kind || 'pond';
    // World-space XZ footprint (geometry vertices are baked in world XZ; mesh position only holds height)
    obj.userData.__hkWaterXZ = { x: cx, z: cz, rx, rz };
    _waterMeshes.push(obj);
    _attachWaterMeshHook(obj);
    _updateWaterPlane();
    return obj;
  }

  function syncDepth(depthTex, fullW, fullH, cam, colorTex) {
    syncOpaque(depthTex, fullW, fullH, cam, colorTex);
  }

  function syncOpaque(depthTex, fullW, fullH, cam, colorTex) {
    const shared = _ensureSharedUniforms();
    shared.uSceneDepth.value = depthTex || null;
    shared.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
    if (shared.uSceneColor) shared.uSceneColor.value = colorTex || null;
    if (shared.uHasSceneColor) shared.uHasSceneColor.value = colorTex ? 1.0 : 0.0;
    if (shared.uDepthRes && shared.uDepthRes.value) {
      shared.uDepthRes.value.set(Math.max(1, Number(fullW) || 1), Math.max(1, Number(fullH) || 1));
    }
    if (cam) {
      shared.uCamNear.value = Number.isFinite(cam.near) ? cam.near : 0.1;
      shared.uCamFar.value = Number.isFinite(cam.far) ? cam.far : 130.0;
      shared.uIsOrtho.value = cam.isOrthographicCamera ? 1.0 : 0.0;
      if (typeof cam.getWorldDirection === 'function' && shared.uCamForward && shared.uCamForward.value) {
        cam.getWorldDirection(shared.uCamForward.value);
      }
      try {
        if (cam.projectionMatrix && shared.uInvProj && shared.uInvProj.value && typeof shared.uInvProj.value.copy === 'function') {
          shared.uInvProj.value.copy(cam.projectionMatrix).invert();
        }
        if (cam.matrixWorld && shared.uInvView && shared.uInvView.value && typeof shared.uInvView.value.copy === 'function') {
          shared.uInvView.value.copy(cam.matrixWorld);
        }
        if (cam.projectionMatrix && cam.matrixWorld && cam.projectionMatrix.elements && cam.matrixWorld.elements) {
          _depthCamProj.set(cam.projectionMatrix.elements);
          _depthCamWorld.set(cam.matrixWorld.elements);
          _depthCamValid = true;
        }
      } catch (_e) {}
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
      const my = Number(meshObj.position && meshObj.position.y);
      if (!Number.isFinite(Number(meshObj.userData.__hkWaterBaseY))) {
        meshObj.userData.__hkWaterBaseY = Number.isFinite(my) ? my : 0;
      }
      _attachWaterMeshHook(meshObj);
    }
    _updateWaterPlane();
  }

  function syncPlanar() {
    return _updateWaterPlane();
  }

  const api = {
    __hkWaterSystem: true,
    version: '4.0.0',
    MAX_WATER_LIGHTS,
    MAX_BIO_LIGHTS: MAX_BIO3D_LIGHTS,
    MAX_RIPPLES,
    MAX_FALLS,
    WATER_LAYER,
    PRESETS,
    createWaterMaterial,
    createWaterSectionMaterial,
    createPolygonWater,
    attachEdgeDistAttr: _attachEdgeDistAttr,
    registerExternalWater,
    getWaterMeshes: () => _waterMeshes,
    needsSceneDepth,
    syncDepth,
    syncOpaque,
    spawnRipple,
    setFallField,
    clearFallField,
    syncLights,
    syncPlanar,
    getSharedUniforms,
    getMaterialCount: () => _materials.length,
  };

  global.HKWaterSystem = api;
  HKRuntime.waterSystem = api;
})(typeof window !== 'undefined' ? window : globalThis);
