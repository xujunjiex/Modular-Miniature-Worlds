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
        .replace('#include <common>', `#include <common>\n${WATER_GLSL_COMMON}`)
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
            normal = normalize(normal - mat3(viewMatrix) * vec3(g.x, 0.0, g.y));
          }`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += mix(hkShallow, hkDeepCol, hkWDeep) * (0.015 + uNightK * 0.14) * (1.0 - uIndoor * 0.90);
          vec3 hkCrestCol = mix(vec3(0.45, 0.62, 0.68), vec3(0.16, 0.28, 0.42), uNightK);
          totalEmissiveRadiance += hkCrestCol * hkRainCrest * 0.42 * (1.0 - uIndoor);`)
        .replace('#include <opaque_fragment>', `
          diffuseColor.a = clamp(diffuseColor.a + dot(reflectedLight.directSpecular + reflectedLight.indirectSpecular, vec3(0.3333)) * 0.9 + hkRainCrest * 0.22, 0.0, 1.0);
          #include <opaque_fragment>`);
    };

    _materials.push(material);
    return material;
  }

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
    _waterMeshes.push(obj);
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
  }

  function getSharedUniforms() {
    return _ensureSharedUniforms();
  }

  function registerExternalWater(mat, meshObj) {
    if (mat && _materials.indexOf(mat) < 0) _materials.push(mat);
    if (meshObj && _waterMeshes.indexOf(meshObj) < 0) _waterMeshes.push(meshObj);
  }

  const api = {
    __hkWaterSystem: true,
    version: '3.0.0',
    MAX_WATER_LIGHTS,
    WATER_LAYER,
    PRESETS,
    createWaterMaterial,
    createPolygonWater,
    attachEdgeDistAttr: _attachEdgeDistAttr,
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
