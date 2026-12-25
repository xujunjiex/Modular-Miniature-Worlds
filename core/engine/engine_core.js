'use strict';

const _stageCfg = window.HIKARI_STAGE_CONFIG || { kind: 'world', viewportId: 'street' };
const _isStudioStage = _stageCfg.kind === 'studio';
const USE_WORLD_SHELTERS = _isStudioStage ? 0.0 : 1.0;

const { THREE: T, OrbitControls, RoundedBoxGeometry, mergeGeometries } = DioramaThree;
if (window.HIKARI_LOCAL_DEV && !T.Object3D.prototype.__hikariZoneTagged) {
  const __origAdd = T.Object3D.prototype.add;
  T.Object3D.prototype.add = function (...objs) {
    const zid = window.__HIKARI_BUILDING_ZONE;
    if (zid) {
      for (let i = 0; i < objs.length; i++) {
        const o = objs[i];
        if (o && o.isObject3D && !(o.userData && o.userData.__hikariZoneId === zid)) {
          o.traverse((node) => {
            if (node.userData && !node.userData.__hikariZoneId) node.userData.__hikariZoneId = zid;
          });
        }
      }
    }
    return __origAdd.apply(this, objs);
  };
  const __origClone = T.Object3D.prototype.clone;
  T.Object3D.prototype.clone = function (recursive) {
    const res = __origClone.call(this, recursive);
    const zid = window.__HIKARI_BUILDING_ZONE;
    if (res && res.isObject3D) {
      res.traverse((node) => {
        if (node.userData) {
          if (zid) node.userData.__hikariZoneId = zid;
          else delete node.userData.__hikariZoneId;
        }
      });
    }
    return res;
  };
  T.Object3D.prototype.__hikariZoneTagged = true;
}
const viewport = document.getElementById(_stageCfg.viewportId) || document.getElementById('street') || document.getElementById('viewport');
const scene = new T.Scene();
if (_isStudioStage) {
  scene.background = new T.Color(0xe6e4d6);
  scene.fog = new T.FogExp2(0xcde2ec, 0.0045);
}
const world = new T.Group();
world.name = '被自然收回的城市街角';
scene.add(world);

const TAU = Math.PI * 2;
const UP = new T.Vector3(0, 1, 0);
const V = (x, y, z) => new T.Vector3(x, y, z);
const clockUniform = { value: 0 };
const snowCoverUniform = { value: 0.0 };
const wetnessUniform = { value: 0.0 };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const mix = T.MathUtils.lerp;
const clamp = T.MathUtils.clamp;
let seed = 740321;
function random() {
  seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
  return seed / 4294967296;
}
const range = (a, b) => mix(a, b, random());
const pick = (items) => items[Math.floor(random() * items.length)];

const camera = new T.OrthographicCamera(-12, 12, _isStudioStage ? 12 : 9, _isStudioStage ? -12 : -9, .1, _isStudioStage ? 200 : 130);
const initialTarget = _isStudioStage ? new T.Vector3(0, 0.8, 0) : new T.Vector3(0.2, 2.0, 5.2);
if (_isStudioStage) {
  camera.position.set(5, 4, 6);
  camera.zoom = 6.0;
} else {
  camera.position.set(31.5, 31.5, 48.5);
  camera.zoom = 0.84;
}
camera.updateProjectionMatrix();
camera.lookAt(initialTarget);

const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
window.__HK_SHADER_ERRORS = window.__HK_SHADER_ERRORS || [];
if (renderer && renderer.debug) {
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = function (gl, program, vertexShader, fragmentShader) {
    const vLog = (gl && vertexShader) ? (gl.getShaderInfoLog(vertexShader) || '') : '';
    const fLog = (gl && fragmentShader) ? (gl.getShaderInfoLog(fragmentShader) || '') : '';
    const pLog = (gl && program) ? (gl.getProgramInfoLog(program) || '') : '';
    const msg = `[WebGLShaderError] ${[pLog, vLog, fLog].filter(Boolean).join(' | ').slice(0, 400)}`;
    if (window.__HK_SHADER_ERRORS.length < 30) window.__HK_SHADER_ERRORS.push(msg);
    if (Array.isArray(window.__HK_LOOP_ERRORS) && window.__HK_LOOP_ERRORS.length < 50) {
      window.__HK_LOOP_ERRORS.push(msg);
    }
    console.error(msg);
  };
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = T.SRGBColorSpace;
renderer.toneMapping = T.NeutralToneMapping;
renderer.toneMappingExposure = 1.04;
renderer.shadowMap.enabled = true;
// PCFShadowMap (hardware PCF, zero deprecated PCFSoftShadowMap warning).
// High tier upgrades getShadow() to 16-tap rotated Vogel-Disk PCF inside paint_unified_v1;
// Medium/Low keep the stock 5-tap fast path. Both avoid the old radius=4 3x3 ghost fringe.
renderer.shadowMap.type = T.PCFShadowMap;
// Class Q: on-demand shadow updates (dirty-driven from render_loop / envDirector / quality tiers)
renderer.shadowMap.autoUpdate = false;
renderer.domElement.setAttribute('aria-label', viewport.getAttribute('aria-label'));
renderer.domElement.setAttribute('role', 'img');
viewport.appendChild(renderer.domElement);

const controls = new OrbitControls(camera, renderer.domElement);
controls.target.copy(initialTarget);
controls.enableDamping = true;
controls.dampingFactor = .095;
controls.rotateSpeed = .6;
controls.panSpeed = .65;
controls.zoomSpeed = .79;
controls.zoomToCursor = true;
controls.minZoom = _isStudioStage ? .25 : .32;
controls.maxZoom = _isStudioStage ? 18 : 5.4;
controls.minPolarAngle = _isStudioStage ? .02 : .12;
controls.maxPolarAngle = _isStudioStage ? Math.PI * .495 : Math.PI * .657;
controls.update();
controls.saveState();

const sun = new T.DirectionalLight(0xffe8b6, 2.30);
if (_isStudioStage) {
  sun.position.set(-4, 18, 14);
  sun.target.position.set(0, 0.4, 0);
  Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6, near: .5, far: 50 });
} else {
  sun.position.set(-2.5, 29, 22.0);
  sun.target.position.set(0.5, 0.5, -6.0);
  Object.assign(sun.shadow.camera, { left: -48, right: 48, top: 52, bottom: -52, near: .5, far: 155 });
}
// 全局天体光照与水体反射同步 Uniform（由 TimeSystem 24h 真实日出日落弧线实时驱动！）
const globalSunDir  = { value: new T.Vector3(0.42, 0.82, 0.38).normalize() };
const globalSunCol  = { value: new T.Color(0xffe8b6) };
const globalSkyRefl = { value: new T.Color(0xcde2ec) };
const globalNightK  = { value: 0.0 };
const globalSunsetK = { value: 0.0 };
// v3.0 公共资产库统一天气/风场/积雪桥接（与独立资产工坊 100% 同源）
const globalSnowUniform = snowCoverUniform;
const _defaultShelterTex = (() => {
  const tex = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat, T.UnsignedByteType);
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();
// [Soft-edge] 1x1 dummy soft roof-coverage map until HKShelterMap.bake publishes its live texture.
const _defaultShelterSoftTex = (() => {
  const tex = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat, T.UnsignedByteType);
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();
// [Planar Reflection] 1x1 black dummy until HKPlanarReflector publishes its live target.
const _defaultStreetReflTex = (() => {
  const tex = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat, T.UnsignedByteType);
  tex.minFilter = T.LinearFilter;
  tex.magFilter = T.LinearFilter;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
})();
const globalWeatherUniforms = {
  uWindTime:     clockUniform,
  uWindStrength: { value: 0.15 },
  uRainLevel:    { value: 0.0 },
  uStormIntensity: { value: 0.0 },
  uWetness:      wetnessUniform,
  uWindDir:      { value: new T.Vector2(0.92, 0.39) },
  uSnowCover:    snowCoverUniform,
  uStudioSnow:   snowCoverUniform,
  uNightMix:     globalNightK,
  uLowQuality:   { value: 0.0 },
  // [High Quality Shadows] 1.0 on High tier => 16-tap Vogel-Disk rotated PCF, 0.0 => 5-tap fast path.
  uHighShadowPCF: { value: 0.0 },
  // [Bio 3D Lights] 16 world-space submerged-/night-bioluminescent light slots (x,y,z,radius / r,g,b,intensity).
  uBio3DPos:   { value: Array.from({ length: 16 }, () => new T.Vector4(0, -999, 0, 1)) },
  uBio3DCol:   { value: Array.from({ length: 16 }, () => new T.Vector4(0, 0, 0, 0)) },
  uBio3DCount: { value: 0.0 },
  // [Batch 4] 全局 24h 通透阴影/边缘光色板（由 EnvDirector.applyTimeLighting 平滑驱动）
  uShadowTint:   { value: new T.Color(0x7fa8cc) },
  uRimColor:     { value: new T.Color(0xfff4dc) },
  uRimStrength:  { value: 0.06 },
  uSunsetK:      globalSunsetK,
  // [Phase 4] 全世界 256x256 屋檐/棚顶/树冠遮蔽高度图（HKShelterMap.bake 烘焙注入）
  uShelterMap:    { value: _defaultShelterTex },
  uShelterBounds: { value: new T.Vector4(-20, -20, 0.025, 0.025) },
  uHasShelterMap: { value: 0.0 },
  // [Soft-edge] 9-texel feather-blurred roof coverage (R channel) for organic wetness / reflection boundaries
  uShelterSoftMap:    { value: _defaultShelterSoftTex },
  uHasShelterSoftMap: { value: 0.0 },
  // [Phase 4b] 实时 6 盏动态场景光源反射数组（与 HKWaterSystem 同源同步，驱动雨夜湿路水洼各向异性拉丝倒影）
  uSceneLightPos: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -999, 0, 1)) },
  uSceneLightCol: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
  // [Phase 4c] 真实平面反射（HKPlanarReflector 驱动，湿路 + 水体双通道 Mipmap 粗糙度分级）
  uStreetReflMap:    { value: _defaultStreetReflTex },
  uStreetReflMatrix: { value: new T.Matrix4() },
  uStreetReflReady:  { value: 0.0 },
  uStreetReflMaxLod: { value: 5.0 },
  uStreetReflY:      { value: 0.05 },
  uWaterReflMap:     { value: _defaultStreetReflTex },
  uWaterReflMatrix:  { value: new T.Matrix4() },
  uWaterReflReady:   { value: 0.0 },
  uWaterReflMaxLod:  { value: 5.0 },
  uWaterReflY:       { value: -0.106 },
  uReflClipY:        { value: -9999.0 },
  uReflectDebug:     { value: 0.0 },
};
window.HKWeatherUniforms = globalWeatherUniforms;
// [Phase 5] 共享湿路灯光倒影柱 Uniform：零初始化顺序依赖，HKLightingFX 每帧把 6 盏灯同步写入此处
if (!window.HKRoadLightUniforms) {
  window.HKRoadLightUniforms = {
    uRoadLightPos: { value: Array.from({ length: 6 }, () => new T.Vector4(0, -999, 0, 1)) },
    uRoadLightCol: { value: Array.from({ length: 6 }, () => new T.Vector4(0, 0, 0, 0)) },
  };
}
const globalRoadLightUniforms = window.HKRoadLightUniforms;

// ============================================================================
// [Bio 3D Lights] World-space bioluminescent light receiver (max 16 lights)
// ----------------------------------------------------------------------------
// True 3D spherical falloff + facing term evaluated inside paint_unified_v1 for
// opaque 3D meshes only (riverbed, pebbles, bridge piers, submerged carriage …).
// NEVER a 2D water-surface decal; unregister/re-register never flickers slots.
// ============================================================================
(function installHKBio3DLights(global) {
  const MAX = 16;
  const posUniform = globalWeatherUniforms.uBio3DPos;
  const colUniform = globalWeatherUniforms.uBio3DCol;
  const countUniform = globalWeatherUniforms.uBio3DCount;
  const registry = new Map();
  const _tmpPos = new T.Vector3();
  const _debugPos = new T.Vector3();
  const _safeNum = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  };
  const _normColor = (c) => {
    if (Array.isArray(c) || (c && typeof c === 'object' && typeof c.length === 'number')) {
      return [_safeNum(c[0], 0.55), _safeNum(c[1], 0.92), _safeNum(c[2], 0.72)];
    }
    if (c && typeof c === 'object' && Number.isFinite(Number(c.r)) && Number.isFinite(Number(c.g)) && Number.isFinite(Number(c.b))) {
      return [_safeNum(c.r, 0.55), _safeNum(c.g, 0.92), _safeNum(c.b, 0.72)];
    }
    if (typeof c === 'string' && /^#?[0-9a-f]{6}$/i.test(c)) {
      const n = parseInt(c.replace('#', ''), 16);
      return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
    }
    if (typeof c === 'number' && Number.isFinite(c)) {
      return [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255];
    }
    return [0.55, 0.92, 0.72];
  };
  const _resolveAnchor = (anchor, out) => {
    if (!anchor) return out.set(0, 0, 0);
    if (typeof anchor.getWorldPosition === 'function') {
      anchor.getWorldPosition(out);
      return out;
    }
    if (Array.isArray(anchor)) {
      return out.set(_safeNum(anchor[0], 0), _safeNum(anchor[1], 0), _safeNum(anchor[2], 0));
    }
    if (typeof anchor === 'object') {
      return out.set(_safeNum(anchor.x, 0), _safeNum(anchor.y, 0), _safeNum(anchor.z, 0));
    }
    return out.set(0, 0, 0);
  };

  function register(id, anchorObjOrPos, opts) {
    if (id === undefined || id === null) return null;
    const key = String(id);
    const o = opts || {};
    const rec = {
      id: key,
      anchor: anchorObjOrPos || { x: 0, y: 0, z: 0 },
      color: _normColor(o.color),
      radius: Math.max(0.05, _safeNum(o.radius, 4.0)),
      intensity: Math.max(0, _safeNum(o.intensity, 1.0)),
      getIntensity: (typeof o.getIntensity === 'function') ? o.getIntensity : null,
      offsetY: _safeNum(o.offsetY, 0),
      enabled: o.enabled !== false,
    };
    registry.set(key, rec);
    return rec;
  }

  function unregister(id) {
    if (id === undefined || id === null) return false;
    return registry.delete(String(id));
  }

  function clear() {
    registry.clear();
    return tick(0);
  }

  function tick(t) {
    const time = _safeNum(t, 0);
    let count = 0;
    for (const rec of registry.values()) {
      if (!rec.enabled) continue;
      if (count >= MAX) break;
      _resolveAnchor(rec.anchor, _tmpPos);
      let intensity = rec.intensity;
      if (rec.getIntensity) {
        try { intensity = _safeNum(rec.getIntensity(time, rec), 0); } catch (_e) { intensity = 0; }
      }
      intensity = Math.max(0, intensity);
      posUniform.value[count].set(_tmpPos.x, _tmpPos.y + rec.offsetY, _tmpPos.z, rec.radius);
      colUniform.value[count].set(rec.color[0], rec.color[1], rec.color[2], intensity);
      count++;
    }
    for (let i = count; i < MAX; i++) {
      posUniform.value[i].set(0, -999, 0, 1);
      colUniform.value[i].set(0, 0, 0, 0);
    }
    countUniform.value = count;
    return count;
  }

  function getDebugState() {
    const lights = [];
    let count = 0;
    for (const rec of registry.values()) {
      if (!rec.enabled) continue;
      let intensity = rec.intensity;
      if (rec.getIntensity) {
        try { intensity = _safeNum(rec.getIntensity(0, rec), 0); } catch (_e) { intensity = 0; }
      }
      _resolveAnchor(rec.anchor, _debugPos);
      lights.push({
        id: rec.id,
        pos: [_debugPos.x, _debugPos.y + rec.offsetY, _debugPos.z],
        radius: rec.radius,
        color: rec.color.slice(),
        intensity: Math.max(0, intensity),
        active: count < MAX,
      });
      count++;
    }
    return { max: MAX, registered: registry.size, active: Math.min(count, MAX), count: Math.min(count, MAX), lights };
  }

  global.HKBio3DLights = {
    MAX,
    register,
    unregister,
    clear,
    tick,
    getDebugState,
    uniforms: {
      uBio3DPos: posUniform,
      uBio3DCol: colUniform,
      uBio3DCount: countUniform,
    },
  };
})(typeof window !== 'undefined' ? window : globalThis);

const HK_SNOW_SOLID_PARAMS   = { value: new T.Vector3(0.24, 0.96, 0.20) };
const HK_SNOW_FOLIAGE_PARAMS = { value: new T.Vector3(0.52, 0.78, 0.42) };
function applyHKSnowV2Shader(shader, isFoliage = false, extraFragCommon = '', extraColorChunk = '') {
  shader.uniforms.uSnowCover = globalSnowUniform;
  shader.uniforms.uWetness = globalWeatherUniforms.uWetness;
  shader.uniforms.uSnowParams = isFoliage ? HK_SNOW_FOLIAGE_PARAMS : HK_SNOW_SOLID_PARAMS;
  shader.uniforms.uNightMix = globalWeatherUniforms.uNightMix;
  if (!shader.vertexShader.includes('varying vec3 vWorldPos;')) {
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldNorm;\nvarying vec3 vWorldPos;')
      .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
vec3 hkWn = objectNormal;
#ifdef USE_INSTANCING
  hkWn = mat3(instanceMatrix) * hkWn;
#endif
vWorldNorm = normalize(mat3(modelMatrix) * hkWn);`)
      .replace('#include <project_vertex>', `#include <project_vertex>
vec4 hkWp = vec4(transformed, 1.0);
#ifdef USE_INSTANCING
  hkWp = instanceMatrix * hkWp;
#endif
vWorldPos = (modelMatrix * hkWp).xyz;`);
  }
  if (!shader.fragmentShader.includes('float hkSnowNoise')) {
    const _declSnow  = shader.fragmentShader.includes('uniform float uSnowCover;') ? '' : 'uniform float uSnowCover;\n';
    const _declWet   = shader.fragmentShader.includes('uniform float uWetness;') ? '' : 'uniform float uWetness;\n';
    const _declPar   = shader.fragmentShader.includes('uniform vec3 uSnowParams;') ? '' : 'uniform vec3 uSnowParams;\n';
    const _declNight = (shader.fragmentShader.includes('uniform float uNightMix;') || (extraFragCommon && extraFragCommon.includes('uniform float uNightMix;'))) ? '' : 'uniform float uNightMix;\n';
    const _declWN    = shader.fragmentShader.includes('varying vec3 vWorldNorm;') ? '' : 'varying vec3 vWorldNorm;\n';
    const _declWP    = shader.fragmentShader.includes('varying vec3 vWorldPos;') ? '' : 'varying vec3 vWorldPos;\n';
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
${_declSnow}${_declWet}${_declPar}${_declNight}${_declWN}${_declWP}${extraFragCommon}
float hkSnowNoise(vec3 p) {
  float n1 = sin(p.x * 4.6 + sin(p.z * 4.1 + p.y * 2.4)) * cos(p.z * 4.9 - cos(p.x * 3.8));
  float n2 = sin(p.x * 15.2 + p.z * 13.4 + p.y * 7.5) * cos(p.z * 14.8 - p.x * 12.6);
  return (n1 * 0.62 + n2 * 0.38) * 0.5 + 0.5;
}
`)
      .replace('#include <color_fragment>', `#include <color_fragment>
${extraColorChunk}
float hkSnAmt = 0.0;
if (uWetness > 0.01) {
  diffuseColor.rgb *= mix(1.0, 0.78, uWetness * 0.72);
}
if (uSnowCover > 0.01) {
  vec3 hkNW = normalize(vWorldNorm);
  if (!gl_FrontFacing) hkNW = -hkNW;
  float hkSnN = hkSnowNoise(vWorldPos);
  float hkThresh = mix(0.84, uSnowParams.x, uSnowCover);
  float hkSnEdge = hkNW.y + (hkSnN - 0.5) * uSnowParams.z;
  hkSnAmt = smoothstep(hkThresh, hkThresh + 0.09, hkSnEdge) * smoothstep(0.01, 0.28, uSnowCover) * uSnowParams.y;
  vec3 hkSnowAlbedo = mix(vec3(0.85, 0.91, 0.98), vec3(0.95, 0.98, 1.0), smoothstep(0.45, 0.95, hkNW.y));
  diffuseColor.rgb = mix(diffuseColor.rgb, hkSnowAlbedo, hkSnAmt);
}`)
      .replace('#include <opaque_fragment>', `if (hkSnAmt > 0.05) {
  float hkLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
  outgoingLight *= mix(vec3(1.0), vec3(0.91, 0.97, 1.07), hkSnAmt * 0.62);
  float hkShadowBand = (1.0 - smoothstep(0.18, 0.72, hkLum)) * smoothstep(0.02, 0.22, hkLum);
  outgoingLight += vec3(0.032, 0.068, 0.145) * hkSnAmt * hkShadowBand;
}
#include <opaque_fragment>`);
  }
}
const _maxShadowTex = (typeof renderer !== 'undefined' && renderer && renderer.capabilities && renderer.capabilities.maxTextureSize) || 2048;
const _initialQualityCfg = (window.HKQuality && typeof window.HKQuality.getConfig === 'function')
  ? window.HKQuality.getConfig() : { sunShadowRes: 2048 };
const _shadowMapRes = Math.max(256, Math.min(Number(_initialQualityCfg.sunShadowRes) || 2048, _maxShadowTex || 2048));
sun.shadow.mapSize.set(_shadowMapRes, _shadowMapRes);
sun.shadow.normalBias = 0.014;
sun.shadow.bias = -0.00012;
sun.shadow.radius = 1.35;
sun.castShadow = true;
renderer.shadowMap.needsUpdate = true;
const sky = new T.HemisphereLight(0xeffdff, 0x89aba3, 1.05);
const bounce = new T.DirectionalLight(0xbceaf4, .32);
bounce.position.set(9, 8, -7);
const roomGlow = _isStudioStage ? null : new T.PointLight(0xffd494, 1.55, 4.2, 2.0);
if (roomGlow) {
  roomGlow.position.set(-.65, 2.05, -.15);
  roomGlow.userData.lightPriority = 2;
}
scene.add(sky, sun, sun.target, bounce);
if (roomGlow) scene.add(roomGlow);

// Studio stage shares a minimal canonical WorldState (unified overview kernel owns the full one).
if (_isStudioStage && typeof window.WorldState === 'undefined') {
  window.WorldState = {
    weather: 'clear',
    rainLevel: 0.0,
    wetness: 0.0,
    windStrength: 0.15,
    snowLevel: 0.0,
    stormFlash: 0.0,
    waterLevel: 0.24,
  };
}

// [Batch 4] 32 纹素平滑肩部 toonRamp：保留清晰明暗块面分层，阶跃以约 2-3 纹素 LinearFilter 过渡，根除锯齿硬切
const toonRampData = new Uint8Array(32);
(() => {
  const levels = [0.16, 0.32, 0.52, 0.74, 1.0];
  const stops = [0.16, 0.38, 0.60, 0.80];
  const half = 0.045;
  const sstep = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  for (let i = 0; i < 32; i++) {
    const u = i / 31;
    let v = levels[0];
    for (let k = 0; k < stops.length; k++) {
      v += (levels[k + 1] - levels[k]) * sstep(stops[k] - half, stops[k] + half, u);
    }
    toonRampData[i] = Math.round(Math.min(1, Math.max(0, v)) * 255);
  }
})();
const toonRamp = new T.DataTexture(toonRampData, 32, 1, T.RedFormat);
toonRamp.minFilter = toonRamp.magFilter = T.LinearFilter;
toonRamp.wrapS = toonRamp.wrapT = T.ClampToEdgeWrapping;
toonRamp.generateMipmaps = false;
toonRamp.needsUpdate = true;

const paintFunctions = `
varying vec3 vSite;
uniform float uTime;
float grainHash(vec3 p) {
  p = fract(p * .3183099 + vec3(.15, .47, .73));
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float paintNoise(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(grainHash(i), grainHash(i+vec3(1,0,0)), f.x),
                 mix(grainHash(i+vec3(0,1,0)), grainHash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(grainHash(i+vec3(0,0,1)), grainHash(i+vec3(1,0,1)), f.x),
                 mix(grainHash(i+vec3(0,1,1)), grainHash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
float waterLace(vec2 p, float time) {
  float a = sin(p.x * 3.3 + cos(p.y * 1.65 + time * .62) * 1.9);
  float b = sin(p.y * 4.1 + sin(p.x * 1.49 - time * .49) * 2.4);
  return pow(clamp((a + b) * .5, 0.0, 1.0), 11.0);
}
// [Batch 3] Low-quality path: skip the expensive 3D value-noise lattice (8 grainHash taps)
// and fall back to two cheap hashes so UHD iGPU can keep its fill-rate budget.
float hkPaintNoise(vec3 p) {
  if (uLowQuality > 0.5) {
    vec3 q = floor(p);
    return grainHash(q + 0.5) * 0.55 + grainHash(q * 1.37 + 7.3) * 0.45;
  }
  return paintNoise(p);
}
// [Phase 4] 全世界屋檐/建筑/桥梁遮蔽采样: x = openToSky (0=室内/屋檐下, 1=露天), y = canopyCover (0..1)
// z = horizontal feather-soft roof open-sky (9-texel blurred coverage, used for wetness/reflection/AO edges).
// Single-return form prevents D3D11 FXC X4000 uninitialized-var warnings & speeds up shader compilation.
vec3 hkSampleShelter(vec3 pos) {
  vec3 res = vec3(1.0, 0.0, 1.0);
  if (uHasShelterMap > 0.5) {
    vec2 sUv = (pos.xz - uShelterBounds.xy) * uShelterBounds.zw;
    if (sUv.x >= 0.0 && sUv.x <= 1.0 && sUv.y >= 0.0 && sUv.y <= 1.0) {
      vec4 sh = texture2D(uShelterMap, sUv);
      float roofY = mix(-2.0, 18.0, sh.r);
      float underRoof = (sh.r > 0.008) ? (1.0 - smoothstep(roofY - 0.42, roofY - 0.14, pos.y)) : 0.0;
      float underCanopy = sh.g * (1.0 - smoothstep(4.2, 6.2, pos.y));
      float softCover = (sh.r > 0.008) ? 1.0 : 0.0;
      if (uHasShelterSoftMap > 0.5) softCover = texture2D(uShelterSoftMap, sUv).r;
      res = vec3(1.0 - underRoof, underCanopy, 1.0 - softCover);
    }
  }
  return res;
}
// [P0 Speed Fix] Branchless 2-cell raindrop ripple (ZERO nested for-loop for fast D3D11 FXC compile!)
vec3 hkRoadRainRipple(vec2 xz, float t) {
  vec2 p = xz * 2.35;
  vec2 c0 = floor(p);
  vec2 f0 = fract(p);
  float h1 = fract(sin(dot(c0, vec2(127.1, 311.7))) * 43758.5453);
  float h2 = fract(sin(dot(c0, vec2(269.5, 183.3))) * 43758.5453);
  float cyc = fract(t * (0.44 + 0.28 * h2) + h1 * 3.17);
  float isAct = step(cyc, 0.34);
  float life = clamp(cyc / 0.34, 0.0, 1.0);
  vec2 diff = f0 - vec2(0.22 + 0.56 * h1, 0.22 + 0.56 * h2);
  float d = length(diff);
  float rad = life * 0.32;
  float band = exp(-pow((d - rad) * 26.0, 2.0)) * (1.0 - life) * smoothstep(0.0, 0.10, life) * isAct;
  vec2 grad = (diff / (d + 0.015)) * sin((d - rad) * 40.0) * band;
  return vec3(grad, clamp(band, 0.0, 1.0));
}
`;

// 方向光保留 32 纹素平滑肩部 toonRamp 三渲二色阶；局部 PointLight/SpotLight 使用极简平滑漫反射 + 轻量湿润微高光
// [P0 Speed Fix] 严禁在 11 次展开的局部光循环内采样纹理、3D 噪声或 2x2 涟漪循环（否则 D3D11 FXC 编译阻塞 60s+！）
const _RE_DIRECT_LOCAL_SMOOTH_PARS = `#include <lights_toon_pars_fragment>
void RE_Direct_LocalSmooth( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
  float dotNL = dot( geometryNormal, directLight.direction );
  float softWrap = smoothstep( -0.18, 0.92, dotNL );
  vec3 irradiance = vec3( softWrap * 0.90 ) * directLight.color;
  reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
  if ( uWetness > 0.04 && vWorldN.y > 0.65 && uPaintMode > 1.5 && uPaintMode < 3.5 && dotNL > 0.02 ) {
    vec3 halfVec = normalize( directLight.direction + geometryViewDir );
    float nh = max( dot( geometryNormal, halfVec ), 0.0 );
    float nv = max( dot( geometryNormal, geometryViewDir ), 0.0 );
    float fres = 0.22 + 0.78 * pow( 1.0 - nv, 2.4 );
    float spec = ( pow( nh, 48.0 ) * 0.42 + pow( nh, 16.0 ) * 0.12 ) * fres * uWetness * smoothstep( 0.02, 0.22, dotNL );
    reflectedLight.directDiffuse += directLight.color * min( spec, 0.45 );
  }
}`;
const _SMOOTH_LOCAL_LIGHTS_BEGIN = (() => {
  const src = (T.ShaderChunk && T.ShaderChunk.lights_fragment_begin) || '';
  if (!src) return '#include <lights_fragment_begin>';
  const dirMarker = '#if ( NUM_SUN_LIGHTS > 0 )';
  const splitIdx = src.indexOf(dirMarker);
  if (splitIdx < 0) return '#include <lights_fragment_begin>';
  return src.slice(0, splitIdx).replace(/\bRE_Direct\s*\(/g, 'RE_Direct_LocalSmooth(') + src.slice(splitIdx);
})();

const _toonMatCache = new Map();
// [High Quality Shadows] Build the toon fragment's shadow parser with a 16-tap
// Vogel-Disk + Interleaved-Gradient-Noise PCF branch for High tier. We replace
// the whole `shadowmap_pars_fragment` include (never re-declare getShadow) so
// the GLSL stays zero-duplicate and Medium/Low keep the stock 5-tap fast path.
const _HK_HQ_SHADOW_PARS_FRAGMENT = (() => {
  const src = (T.ShaderChunk && T.ShaderChunk.shadowmap_pars_fragment) || '';
  if (!src) return '';
  const sig = 'float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {';
  const fnAt = src.indexOf(sig);
  if (fnAt < 0) return '';
  const blockStart = src.indexOf('vec2 texelSize = vec2( 1.0 ) / shadowMapSize;', fnAt);
  const tail = ') * 0.2;';
  const tailAt = src.indexOf(tail, blockStart);
  if (blockStart < 0 || tailAt < 0) return '';
  const blockEnd = tailAt + tail.length;
  const original = src.slice(blockStart, blockEnd);
  const assignAt = original.indexOf('shadow = (');
  if (assignAt < 0) return '';
  const tapsStart = original.indexOf('\n', assignAt) + 1;
  const tapsEnd = original.indexOf(') * 0.2;', assignAt);
  const fiveTaps = original.slice(tapsStart, tapsEnd).replace(/\s+$/, '');
  const firstTapLine = fiveTaps.split('\n')[0] || '';
  const tapIndent = (firstTapLine.match(/^\s*/) || [''])[0];
  const rows = [];
  for (let i = 0; i < 16; i++) {
    rows.push(`${tapIndent}texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( ${i}, 16, phi ) * radius, shadowCoord.z ) )${i === 15 ? '' : ' +'}`);
  }
  const sixteenTaps = rows.join('\n');
  const hqBlock = `vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * PI2;
				if ( uHighShadowPCF > 0.5 ) {
					vec2 radius = ( shadowRadius * 1.65 ) * texelSize;
					shadow = (
${sixteenTaps}
					) * 0.0625;
				} else {
					vec2 radius = shadowRadius * texelSize;
					shadow = (
${fiveTaps}
					) * 0.2;
				}`;
  const upgraded = src.slice(0, blockStart) + hqBlock + src.slice(blockEnd);
  return 'uniform float uHighShadowPCF;\n' + upgraded;
})();

const _PAINT_MODE_ID = { plain: 0, cement: 1, tile: 2, road: 3, soil: 4, rust: 5, wood: 6, canopy: 7, leaf: 8, road_paint: 9 };
function toon(color, options = {}) {
  const { paint = 'plain', wind = 0, vertices = false, side = T.FrontSide, noSnow = false, unique = false, transparent = false, opacity = 1.0 } = options;
  const _opacity = Number(opacity);
  const _opacitySafe = Number.isFinite(_opacity) ? _opacity : 1.0;
  const _isOpaque = !transparent && _opacitySafe >= 1.0;
  const _alphaKey = _isOpaque ? '' : `|t${transparent ? 1 : 0}|o${_opacitySafe}`;
  const _tKey = !unique ? `${color}|${paint}|${wind}|${vertices?1:0}|${side}|${noSnow?1:0}${_alphaKey}` : null;
  if (_tKey && _toonMatCache.has(_tKey)) return _toonMatCache.get(_tKey);
  const material = new T.MeshToonMaterial({
    color,
    gradientMap: toonRamp,
    vertexColors: vertices,
    side,
    transparent: !!transparent,
    opacity: _opacitySafe,
  });
  // [Clean overview material unification] Every MeshToonMaterial (including noSnow plain)
  // shares the single paint_unified_v1 program; never bypass onBeforeCompile.
  const paintModeVal = _PAINT_MODE_ID[paint] || 0;
  const windAmpVal = Number(wind) || 0;
  const noSnowVal = noSnow ? 1.0 : 0.0;
  material.userData.__toonOpts = { paint, wind: windAmpVal, side, noSnow: !!noSnow };
  // Shared cached toon materials are referenced by the engine cache; resource_pool must skip disposing them.
  if (_tKey) material.userData.__hkSharedMat = true;
  material.customProgramCacheKey = () => 'paint_unified_v1';
  if (_tKey) _toonMatCache.set(_tKey, material);
  material.onBeforeCompile = (program) => {
    program.uniforms.uTime = clockUniform;
    program.uniforms.uSnowCover = snowCoverUniform;
    program.uniforms.uWetness = wetnessUniform;
    program.uniforms.uNightMix = globalNightK;
    program.uniforms.uLowQuality = globalWeatherUniforms.uLowQuality;
    program.uniforms.uRainLevel = globalWeatherUniforms.uRainLevel;
    program.uniforms.uPaintMode = { value: paintModeVal };
    program.uniforms.uWindAmp = { value: windAmpVal };
    program.uniforms.uWindDir = globalWeatherUniforms.uWindDir;
    program.uniforms.uWindStrength = globalWeatherUniforms.uWindStrength;
    program.uniforms.uNoSnow = { value: noSnowVal };
    program.uniforms.uUseWorldShelters = { value: USE_WORLD_SHELTERS };
    program.uniforms.uShadowTint = globalWeatherUniforms.uShadowTint;
    program.uniforms.uRimColor = globalWeatherUniforms.uRimColor;
    program.uniforms.uRimStrength = globalWeatherUniforms.uRimStrength;
    program.uniforms.uSunsetK = globalWeatherUniforms.uSunsetK;
    program.uniforms.uShelterMap = globalWeatherUniforms.uShelterMap;
    program.uniforms.uShelterBounds = globalWeatherUniforms.uShelterBounds;
    program.uniforms.uHasShelterMap = globalWeatherUniforms.uHasShelterMap;
    program.uniforms.uShelterSoftMap = globalWeatherUniforms.uShelterSoftMap;
    program.uniforms.uHasShelterSoftMap = globalWeatherUniforms.uHasShelterSoftMap;
    program.uniforms.uSceneLightPos = globalWeatherUniforms.uSceneLightPos;
    program.uniforms.uSceneLightCol = globalWeatherUniforms.uSceneLightCol;
    program.uniforms.uRoadLightPos = globalRoadLightUniforms.uRoadLightPos;
    program.uniforms.uRoadLightCol = globalRoadLightUniforms.uRoadLightCol;
    program.uniforms.uStreetReflMap = globalWeatherUniforms.uStreetReflMap;
    program.uniforms.uStreetReflMatrix = globalWeatherUniforms.uStreetReflMatrix;
    program.uniforms.uStreetReflReady = globalWeatherUniforms.uStreetReflReady;
    program.uniforms.uStreetReflMaxLod = globalWeatherUniforms.uStreetReflMaxLod;
    program.uniforms.uStreetReflY = globalWeatherUniforms.uStreetReflY;
    program.uniforms.uReflClipY = globalWeatherUniforms.uReflClipY;
    program.uniforms.uReflectDebug = globalWeatherUniforms.uReflectDebug;
    program.uniforms.uHighShadowPCF = globalWeatherUniforms.uHighShadowPCF;
    program.uniforms.uBio3DPos = globalWeatherUniforms.uBio3DPos;
    program.uniforms.uBio3DCol = globalWeatherUniforms.uBio3DCol;
    program.uniforms.uBio3DCount = globalWeatherUniforms.uBio3DCount;
    program.vertexShader = program.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vSite;\nvarying vec3 vWorldN;\nuniform float uTime;\nuniform float uWindAmp;\nuniform vec2 uWindDir;\nuniform float uWindStrength;')
      .replace('#include <begin_vertex>', `
        #include <begin_vertex>
        vSite = (modelMatrix * vec4(transformed, 1.0)).xyz;
        vWorldN = normalize(mat3(modelMatrix) * objectNormal);
        if (uWindAmp > 0.0001) {
          float wStr = 0.65 + max(0.0, uWindStrength) * 1.15;
          // [Tri-tear fix] Continuous traveling wave (no cell-quantized phase hash jump across triangles!)
          float travelPhase = dot(vSite.xz, uWindDir) * 0.65;
          float branchHash = 0.5 + 0.5 * sin(travelPhase * 0.37 + vSite.y * 0.55);
          float fMul = 0.86 + branchHash * 0.24;
          float sway = sin(uTime * (.95 * fMul) + travelPhase)
                     + .35 * sin(uTime * (1.72 * fMul) + travelPhase * 0.62 + vSite.y * 0.85);
          float crossF = sin(uTime * (1.35 * fMul) + travelPhase * 1.15 + vSite.y * 1.1) * 0.20;
          float windWeight = uWindAmp > 0.04 ? smoothstep(6.4, 10.4, vSite.y) : smoothstep(0.0, .9, position.y + .16);
          float amp = clamp(uWindAmp * wStr * (.20 + .80 * windWeight), 0.0, 0.14);
          vec2 wOff = uWindDir * (sway * amp) + vec2(-uWindDir.y, uWindDir.x) * (crossF * amp);
          transformed.x += wOff.x;
          transformed.z += wOff.y;
        }
      `);
    const unifiedTreatment = `
      if (vSite.y < uReflClipY) discard;
      if (uPaintMode > 0.5 && uPaintMode < 6.5) {
        vec3 pScale = uPaintMode > 5.5 ? vec3(7.5,.65,7.5) : (uPaintMode > 4.5 ? vec3(7.2,2.4,7.2) : vec3(1.7,2.05,1.7));
        float paintPatch = hkPaintNoise(vSite * pScale);
        float stain = hkPaintNoise(vSite * vec3(4.25,.87,4.25) + 3.7);
        float flecks = grainHash(floor(vSite * 99.0));
        float broad = smoothstep(.50, .72, paintPatch);
        if (uPaintMode < 1.5) {
          diffuseColor.rgb *= mix(vec3(1.04,1.00,.91), vec3(.68,.77,.72), broad*.74 + stain*.19);
        } else if (uPaintMode < 2.5) {
          diffuseColor.rgb *= mix(vec3(1.02,1.02,.97), vec3(.69,.82,.71), broad*.52);
        } else if (uPaintMode < 3.5) {
          diffuseColor.rgb *= (.86 + .21 * paintPatch + .08 * smoothstep(.82,1.0,flecks));
        } else if (uPaintMode < 4.5) {
          float sediment = .50 + .50 * sin(vSite.y * 22.0 + hkPaintNoise(vSite * 1.8) * 3.5);
          diffuseColor.rgb *= (.76 + .26 * paintPatch + .14 * sediment);
        } else if (uPaintMode < 5.5) {
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb*vec3(.67,.48,.39), broad*.76 + stain*.10);
        } else {
          diffuseColor.rgb *= (.81 + .25 * smoothstep(.22,.71,paintPatch));
        }
        diffuseColor.rgb *= .965 + .071 * flecks;
      } else if (uPaintMode > 6.5 && uPaintMode < 7.5) {
        vec3 p = vSite * vec3(7.7, 9.6, 7.7);
        float leafGroups = hkPaintNoise(p) + .24 * hkPaintNoise(p*2.33);
        float stipple = smoothstep(.51,.69,leafGroups);
        diffuseColor.rgb *= mix(vec3(.74,.85,.86), vec3(1.14,1.12,.98), stipple);
      }
    `;
    const unifiedSnow = `
      if (uNoSnow < 0.5 && (uSnowCover > 0.001 || uWetness > 0.001)) {
        // 5区西南露天塌方坑口（顶板已坍塌直面天空）放行积雪，其余地下车厢底/有顶站台/地下室仍保持干燥无雪
        float inZ05Crater = smoothstep(-19.8, -19.2, vSite.x) * (1.0 - smoothstep(-11.6, -10.8, vSite.x))
                          * smoothstep(12.0, 12.6, vSite.z) * (1.0 - smoothstep(18.0, 18.6, vSite.z))
                          * smoothstep(-3.45, -2.80, vSite.y);
        float sAbove = clamp(smoothstep(-3.6, -2.5, vSite.y) + inZ05Crater, 0.0, 1.0);
        float sShelter = 1.0;
        float sWetShelter = 1.0;
        float sCanopyMul = 1.0;
        if (uHasShelterMap > 0.5) {
          vec3 shInfo = hkSampleShelter(vSite);
          sShelter = shInfo.x;
          // [Soft-edge] Wet darkening uses the 9-texel blurred roof coverage (soft feather)
          // while snow keeps the razor-exact roof mask for crisp dry/snow-hidden boundaries.
          sWetShelter = shInfo.z;
          sCanopyMul = mix(1.0, 0.42, shInfo.y);
        } else {
          float inOrigRoof = uUseWorldShelters * smoothstep(-5.75, -5.25, vSite.x) * (1.0 - smoothstep(0.95, 1.45, vSite.x))
                           * smoothstep(-5.85, -5.35, vSite.z) * (1.0 - smoothstep(0.55, 1.05, vSite.z))
                           * (1.0 - smoothstep(5.55, 6.05, vSite.y));
          float inEastRoof = uUseWorldShelters * smoothstep(7.85, 8.35, vSite.x) * (1.0 - smoothstep(13.25, 13.75, vSite.x))
                           * smoothstep(-6.05, -5.55, vSite.z) * (1.0 - smoothstep(0.65, 1.15, vSite.z))
                           * (1.0 - smoothstep(6.25, 6.75, vSite.y));
          float inSubCan   = uUseWorldShelters * smoothstep(4.30, 4.60, vSite.x) * (1.0 - smoothstep(8.75, 9.05, vSite.x))
                           * smoothstep(8.45, 8.70, vSite.z) * (1.0 - smoothstep(11.15, 11.40, vSite.z))
                           * (1.0 - smoothstep(1.85, 2.20, vSite.y));
          sShelter = 1.0 - clamp(inOrigRoof + inEastRoof + inSubCan, 0.0, 1.0);
          sWetShelter = sShelter;
          float sUnderTree = (1.0 - smoothstep(3.2, 6.8, length((vSite.xz - vec2(-1.45, -0.40)) * vec2(1.0, 0.78))))
                           * (1.0 - smoothstep(4.6, 5.5, vSite.y));
          sCanopyMul = mix(1.0, 0.36, sUnderTree);
        }
        float sNoise     = hkPaintNoise(vSite * 1.18);
        // Low-frequency organic feathering keeps the soft roof mask from cutting a ruler line
        float sWetFeather = hkPaintNoise(vSite * vec3(0.62, 0.09, 0.62) + 2.7);
        sWetShelter      = smoothstep(0.06, 0.94, sWetShelter + (sWetFeather - 0.5) * 0.30);
        // 放宽山坡/陡坡草皮与塌方泥坡的法线积雪阈值（0.18..0.50），立面直墙(n.y≈0)仍严格无雪，消除陡坡绿/棕缺雪空洞
        float sUp        = (uPaintMode > 6.5 && uPaintMode < 8.5)
          ? smoothstep(0.08, 0.65, vWorldN.y + 0.34 + (sNoise - 0.5) * 0.25) * 0.76
          : smoothstep(0.18, 0.50, vWorldN.y + (sNoise - 0.5) * 0.16);
        float snowAmt    = clamp(uSnowCover * 1.18 * sUp * sAbove * sShelter * sCanopyMul, 0.0, 1.0);
        // [Stylized Wetness] Clean -28% wet darkening on open-sky asphalt/tile (preserves hand-painted grain!);
        // road_paint (mode 9, zebra stripes & yellow lines) darkens only 8% so markings stay crisp!
        float dampDark = smoothstep(0.04, 0.65, uWetness);
        float wetStr = (uPaintMode > 8.5) ? 0.08 : ((uPaintMode > 1.5 && uPaintMode < 3.5) ? 0.28 : 0.20);
        diffuseColor.rgb *= 1.0 - wetStr * dampDark * sAbove * sWetShelter * (1.0 - snowAmt);
        diffuseColor.rgb  = mix(diffuseColor.rgb, vec3(0.95, 0.97, 1.00), snowAmt);
      }
    `;
    const unifiedFinish = `
      float rainVis = sqrt(clamp(uRainLevel / 0.45, 0.0, 1.0));
      if (uUseWorldShelters > 0.5 && ((uPaintMode > 0.5 && uPaintMode < 3.5) || (uPaintMode > 5.5 && uPaintMode < 6.5))) {
        vec2 hkBncD = vSite.xz - vec2(-.8, -.92);
        float hkBncD2 = dot(hkBncD, hkBncD);
        if (hkBncD2 < 10.0 && vSite.y > 0.34 && vSite.y < 2.78) {
          float bounceArea = exp(-.47 * hkBncD2) * smoothstep(.34,1.3,vSite.y)*(1.0-smoothstep(2.45,2.78,vSite.y));
          float lace = waterLace(vSite.xz*1.86 + vec2(vSite.y * 1.25,-vSite.y*.61), uTime);
          outgoingLight += vec3(.29,.54,.39) * bounceArea * (.052 + lace*.47) * mix(1.0, 0.22, uNightMix);
        }
      } else if (uPaintMode > 6.5 && uPaintMode < 8.5) {
        float rim = pow(1.0-abs(dot(normalize(vViewPosition), normal)), 2.8);
        float translucent = (.65 + .35 * sin(vSite.x*2.4 + vSite.z*2.0));
        float moonTop = smoothstep(0.05, 0.82, vWorldN.y);
        vec3 dayLeafRim = diffuseColor.rgb * vec3(.38,.47,.15) * (.08 + rim*.30) * translucent;
        vec3 nightLeafTop = mix(diffuseColor.rgb * vec3(0.48, 0.96, 0.74), vec3(0.11, 0.40, 0.34), 0.34) * moonTop;
        vec3 nightLeafRim = (diffuseColor.rgb * 0.68 + vec3(.04,.13,.20)) * (0.035 + rim * 0.22) * translucent;
        outgoingLight += mix(dayLeafRim, nightLeafTop * 0.44 + nightLeafRim, uNightMix);
      }
      // [0-Lag Painterly Planar Reflection — Restrained Anime Wet Street]
      //  - Real synchronized street-plane reflection (rendered BEFORE main frame, 0-frame orbit lag!)
      //  - 5-tap softened filter (UV ±0.0042) + wide brushstroke/ripple jitter -> watercolor, not CAD rectangles
      //  - Multi-frequency organic puddle mask carves curved rain puddles instead of ruler-cut roof shadows
      //  - Luminance-masked real emissive/lamp reflections (never tints night sky neon-blue!)
      //  - Zebra road_paint (mode 9) stays completely outside this block so lane stripes stay razor-crisp!
      bool hkReflDebug = false;
      vec3 hkReflDebugCol = vec3(0.0);
      if ((uWetness > 0.015 || uReflectDebug > 0.5) && uSnowCover < 0.35 && vWorldN.y > 0.68 && (uPaintMode > 1.5 && uPaintMode < 3.5)) {
        vec3 hkShelterInfo = hkSampleShelter(vSite);
        float softOpenSky = hkShelterInfo.z;
        // [Organic Puddles] Multi-frequency curve mask + low/mid noise feathering breaks the
        // bridge's 90-degree straight roof-shadow edge into natural curved rain puddles.
        float pLow = hkPaintNoise(vSite * vec3(0.24, 0.05, 0.24) - 1.7);
        float pMid = hkPaintNoise(vSite * vec3(0.68, 0.10, 0.68) + 4.1);
        float pFine = hkPaintNoise(vSite * vec3(1.55, 0.18, 1.55) - 3.2);
        float roadPuddle = smoothstep(0.32, 0.72, pLow * 0.60 + pMid * 0.28 + pFine * 0.12);
        // [Soft-edge] Feathered wetness boundary: 9-texel shelter blur + strong low/mid organic noise,
        // with a >=0.12 damp base so eaves/bridges never end in a razor-cut straight dry/reflection line!
        float hkWetFeather = smoothstep(0.08, 0.92, softOpenSky + (pLow - 0.5) * 0.52 + (pMid - 0.5) * 0.22);
        float wetAmt = smoothstep(0.22, 0.94, uWetness)
                     * max(hkWetFeather, 0.12 * smoothstep(0.02, 0.34, softOpenSky));
        if (uStreetReflReady > 0.5 && (softOpenSky > 0.02 || uReflectDebug > 0.5)) {
          float brushN = hkPaintNoise(vSite * vec3(3.4, 0.5, 3.4) + 1.3);
          float dampVar = 0.74 + 0.26 * smoothstep(0.20, 0.80, hkPaintNoise(vSite * vec3(0.45, 0.08, 0.45) - 1.7));
          vec3 roadRip = (uRainLevel > 0.03)
            ? hkRoadRainRipple(vSite.xz, uTime)
            : vec3(0.0);
          // Hand-painted brushstroke + raindrop micro-perturbation (softens rigid photoreal edges into watercolor!)
          vec2 reflOff = vec2(brushN - 0.5, hkPaintNoise(vSite * vec3(3.4, 0.5, 3.4) + 7.1) - 0.5) * 0.065
                       + roadRip.xy * (0.14 * rainVis);
          vec4 reflClip = uStreetReflMatrix * vec4(vSite.x + reflOff.x, uStreetReflY, vSite.z + reflOff.y, 1.0);
          vec2 uvR = reflClip.xy / max(reflClip.w, 1e-4);
          float border = smoothstep(0.0, 0.04, uvR.x) * smoothstep(0.0, 0.04, 1.0 - uvR.x)
                       * smoothstep(0.0, 0.04, uvR.y) * smoothstep(0.0, 0.04, 1.0 - uvR.y);
          vec2 uvC = clamp(uvR, vec2(0.002), vec2(0.998));
          // 5-tap softened cross filter (UV ±0.0042): dissolves CAD-sharp bridge/tram reflections into watercolor ripples
          vec3 r0 = texture2D(uStreetReflMap, uvC).rgb;
          vec3 r1 = texture2D(uStreetReflMap, clamp(uvC + vec2(0.0042, 0.0), vec2(0.002), vec2(0.998))).rgb;
          vec3 r2 = texture2D(uStreetReflMap, clamp(uvC - vec2(0.0042, 0.0), vec2(0.002), vec2(0.998))).rgb;
          vec3 r3 = texture2D(uStreetReflMap, clamp(uvC + vec2(0.0, 0.0042), vec2(0.002), vec2(0.998))).rgb;
          vec3 r4 = texture2D(uStreetReflMap, clamp(uvC - vec2(0.0, 0.0042), vec2(0.002), vec2(0.998))).rgb;
          vec3 reflRaw = r0 * 0.36 + (r1 + r2 + r3 + r4) * 0.16;
          if (uReflectDebug > 0.5) {
            hkReflDebugCol = reflRaw * border;
            hkReflDebug = true;
          } else {
            vec3 wViewDir = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
            vec3 wetN = normalize(vec3((brushN - 0.5) * 0.04 + roadRip.x * 0.14 * rainVis, 1.0, (brushN - 0.5) * 0.04 + roadRip.y * 0.14 * rainVis));
            float NdotV = clamp(dot(wetN, wViewDir), 0.0, 1.0);
            float wetF = 0.20 + 0.80 * pow(1.0 - NdotV, 2.4);
            // Harmonize reflected darks/midtones 22% toward scene atmosphere so reflection matches hand-painted cel look!
            vec3 atmoTint = mix(vec3(0.46, 0.56, 0.62), clamp(uShadowTint * 1.15, vec3(0.05), vec3(0.32)), uNightMix);
            vec3 reflStyled = mix(reflRaw, mix(reflRaw, atmoTint, 0.24), 1.0 - smoothstep(0.28, 0.68, dot(reflRaw, vec3(0.299, 0.587, 0.114))));
            // Restrained painterly mirror weight (0.16..0.32 -> unmistakable real reflection, NEVER glossy black glass!)
            // Only the curved puddle mask (roadPuddle) retains full reflection; 14% stays as damp sheen.
            float reflK = clamp(wetAmt * dampVar * (0.16 + 0.20 * wetF), 0.0, 0.34) * border * mix(0.14, 1.0, roadPuddle);
            outgoingLight = mix(outgoingLight, reflStyled, reflK);
            // Vivid luminous lamp / traffic-signal / shop-sign highlights via luminance mask (zero blue-sky glow!)
            // High luminance threshold (0.68..0.98) rejects night-sky stars so they never dot the road as pixel blocks.
            float rLum = dot(reflRaw, vec3(0.299, 0.587, 0.114));
            vec3 emRefl = reflRaw * smoothstep(0.68, 0.98, rLum);
            emRefl = emRefl / (vec3(1.0) + emRefl * 0.50);
            outgoingLight += emRefl * wetAmt * dampVar * border * mix(0.14, 1.0, roadPuddle) * (0.32 + 0.68 * wetF) * mix(0.28, 0.40, uNightMix);
            // Delicate raindrop ripple glint in wet street reflection (kept on low tier too, rainVis-driven)
            if (rainVis > 0.01) {
              vec3 ripC = mix(vec3(0.55, 0.68, 0.76), vec3(0.22, 0.36, 0.54), uNightMix);
              outgoingLight += ripC * roadRip.z * wetAmt * rainVis * (0.06 + 0.10 * wetF);
            }
          }
        } else if (softOpenSky > 0.02 && uWetness > 0.015) {
          // Low-tier fallback (planar RT off): subtle clean satin wet sheen, ZERO fake grey cloud blobs!
          vec3 wViewDir = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
          float NdotV = clamp(wViewDir.y, 0.0, 1.0);
          float wetF = 0.06 + 0.36 * pow(1.0 - NdotV, 2.8);
          vec3 sheenCol = mix(vec3(0.38, 0.48, 0.56), vec3(0.05, 0.09, 0.18), uNightMix);
          outgoingLight += sheenCol * wetAmt * wetF * 0.24;
        }
        // [Phase 5] 雨夜湿路真实灯光倒影柱：各向异性 GGX 垂直拉丝高光 + 有机积水洼遮罩（6 盏同步局部动态灯）
        // 无宽幅橙色漫反射地毯；只有成片水洼内才显影细窄（0.4–0.6m）的垂直灯影丝。
        if (softOpenSky > 0.02 && uWetness > 0.015) {
          float lWetAmt = wetAmt;
          float lPuddle = smoothstep(0.36, 0.72, hkPaintNoise(vSite * vec3(0.38, 0.08, 0.38) - 1.7));
          float lDampVar = 0.74 + 0.26 * smoothstep(0.20, 0.80, hkPaintNoise(vSite * vec3(0.45, 0.08, 0.45) - 1.7));
          vec3 lRip = (uRainLevel > 0.03)
            ? hkRoadRainRipple(vSite.xz, uTime)
            : vec3(0.0);
          float lBrush = hkPaintNoise(vSite * vec3(3.4, 0.5, 3.4) + 1.3);
          vec3 lWetN = normalize(vec3((lBrush - 0.5) * 0.05 + lRip.x * 0.16 * rainVis, 1.0, (lBrush - 0.5) * 0.05 + lRip.y * 0.16 * rainVis));
          vec3 lViewDir = normalize((vec4(vViewPosition, 0.0) * viewMatrix).xyz);
          float lNdotV = clamp(dot(lWetN, lViewDir), 0.001, 1.0);
          float lFres = 0.22 + 0.78 * pow(1.0 - lNdotV, 2.4);
          vec3 lTraw = lViewDir - lWetN * dot(lViewDir, lWetN);
          float lTlen = length(lTraw);
          vec3 lT = lTlen > 0.001 ? lTraw / lTlen : vec3(0.0, 0.0, 1.0);
          vec3 lB = normalize(cross(lWetN, lT));
          float lFlicker = 0.74 + 0.26 * (1.0 - clamp(lRip.z * 1.55, 0.0, 1.0))
                         + 0.08 * (hkPaintNoise(vSite * vec3(1.9, 0.4, 1.9) + uTime * 0.55) - 0.5);
          vec3 lAccum = vec3(0.0);
          for (int li = 0; li < 6; li++) {
            vec4 lp = uRoadLightPos[li];
            vec4 lc = uRoadLightCol[li];
            float lInt = lc.w;
            if (lInt > 0.01) {
              vec3 lPos = lp.xyz;
              float lRange = max(lp.w, 0.5);
              vec3 toL = lPos - vSite;
              float d2 = dot(toL, toL);
              float lRangeC = min(lRange, 6.5);
              float distAtt = 1.0 / (1.0 + d2 / (lRangeC * lRangeC * 0.22));
              distAtt *= 1.0 - smoothstep(lRangeC * 0.72, lRangeC, sqrt(d2));
              vec3 L = toL * inversesqrt(max(d2, 0.0001));
              vec3 Hsum = lViewDir + L;
              vec3 H = Hsum * inversesqrt(max(dot(Hsum, Hsum), 0.0001));
              float NdotL = max(dot(lWetN, L), 0.0);
              float NdotH = max(dot(lWetN, H), 0.0);
              float TdotH = dot(lT, H);
              float BdotH = dot(lB, H);
              // 沿视线方向适度拉丝(aView=0.24) + 横向极细窄收紧(aSide=0.052) => 0.4–0.6m 垂直灯影丝
              float aView = 0.24;
              float aSide = 0.052;
              float denom = (TdotH * TdotH) / (aView * aView) + (BdotH * BdotH) / (aSide * aSide) + NdotH * NdotH;
              float D = 1.0 / (3.14159265 * aView * aSide * denom * denom + 0.0001);
              float spec = D * NdotL * lFres * distAtt * 0.16;
              vec3 lightCol = lc.rgb * min(lInt * 2.6, 3.0);
              // 旧版 lRange*0.40 超宽橙色漫反射地毯已彻底删除，仅保留水洼内的窄丝高光
              lAccum += lightCol * (spec * lFlicker);
            }
          }
          float lWeight = lWetAmt * lDampVar * lPuddle * mix(0.32, 1.0, uNightMix);
          vec3 lAdd = lAccum * lWeight;
          lAdd = lAdd / (vec3(1.0) + lAdd * 0.72);
          outgoingLight += lAdd;
        }
      }
      // [Batch 4] 全局通透冷调阴影着色：保留材质本色饱和度，向 24h 环境色（uShadowTint）做乘性冷/紫调偏移，杜绝灰白发粉
      float hkLum = dot(outgoingLight, vec3(0.299, 0.587, 0.114));
      float hkShadowK = (1.0 - smoothstep(0.02, 0.34, hkLum)) * 0.28;
      vec3 hkShadowMul = mix(vec3(1.0), clamp(uShadowTint * 1.42, vec3(0.55), vec3(1.32)), hkShadowK);
      outgoingLight = outgoingLight * hkShadowMul + uShadowTint * (hkShadowK * 0.0045 * (0.30 + 0.70 * diffuseColor.rgb));
      // [Phase 5] 三层 AO 第一层：全材质零开销遮蔽腔体 & 折角染色 AO
      // 1) 墙根/路缘 0..0.38m 接地暗角  2) 屋檐/天桥/树冠遮蔽腔体  3) 朝下/斜下法线折角腔体
      // 总压暗上限 0.42 (Low 0.28)，暗部混入 uShadowTint 保持手绘通透冷调，绝不发灰发黑
      float hkGroundBand = (1.0 - smoothstep(0.0, 0.38, vSite.y)) * smoothstep(-0.30, -0.02, vSite.y);
      float hkFoldK = 1.0 - smoothstep(0.55, 0.96, vWorldN.y);
      float hkAOGround = hkGroundBand * hkFoldK * 0.24;
      float hkAOShelter = 0.0;
      if (uHasShelterMap > 0.5) {
        vec3 shAO = hkSampleShelter(vSite);
        // Horizontal ground (vWorldN.y > 0.65) uses the 9-texel soft roof feather (shAO.z) so
        // bridge/eave shadow AO never ends in a straight ruler-cut edge; walls keep crisp shAO.x.
        float aoRoof = (vWorldN.y > 0.65) ? shAO.z : shAO.x;
        hkAOShelter += (1.0 - clamp(aoRoof, 0.0, 1.0)) * 0.24;
        hkAOShelter += clamp(shAO.y, 0.0, 1.0) * 0.14;
      }
      float hkAOUnder = (1.0 - smoothstep(-0.15, 0.55, vWorldN.y)) * 0.15;
      if (uPaintMode > 6.5 && uPaintMode < 8.5) hkAOUnder = 0.0;
      float hkAOMax = mix(0.42, 0.28, step(0.5, uLowQuality));
      float hkContactAO = clamp(hkAOGround + hkAOShelter + hkAOUnder, 0.0, hkAOMax);
      vec3 hkAOTint = clamp(uShadowTint * 1.15, vec3(0.32), vec3(0.82));
      outgoingLight *= mix(vec3(1.0), hkAOTint, hkContactAO);
      // [Batch 4] 克制菲涅尔轮廓边缘光（hkRim）：锐利高次衰减 + 压制水平顶面与树冠，杜绝发白结霜感
      vec3 hkRimN = normalize(normal);
      float hkFresnel = pow(1.0 - clamp(abs(dot(normalize(vViewPosition), hkRimN)), 0.0, 1.0), 4.0);
      float hkSideMask = 1.0 - smoothstep(0.72, 0.96, abs(vWorldN.y));
      float hkFoliageDamp = (uPaintMode > 6.5 && uPaintMode < 8.5) ? 0.18 : 1.0;
      float hkRimW = (0.28 + 0.72 * clamp(vWorldN.y + 0.40, 0.0, 1.0)) * (0.25 + 0.75 * hkSideMask) * hkFoliageDamp;
      float hkRimK = hkFresnel * uRimStrength * hkRimW * mix(1.0, 0.5, step(0.5, uLowQuality));
      vec3 hkRimTint = mix(vec3(0.32), diffuseColor.rgb + vec3(0.16), 0.55);
      vec3 hkRimCol = mix(uRimColor, uRimColor * vec3(1.08, 0.97, 0.86), uSunsetK) * hkRimTint;
      outgoingLight += hkRimCol * hkRimK;
      if (hkReflDebug) outgoingLight = hkReflDebugCol;
      // [Bio 3D Lights] True world-space bioluminescent receiver for opaque 3D
      // geometry only (riverbed / pebbles / piers / submerged carriage). No 2D
      // water-surface decal and no per-frame local-light pool slot contention.
      if (uNightMix > 0.12 && uBio3DCount > 0.5) {
        vec3 hkBioGlow = vec3(0.0);
        vec3 hkBioN = normalize(vWorldN);
        for (int bi = 0; bi < 16; bi++) {
          if (float(bi) >= uBio3DCount) break;
          vec4 hkBioP = uBio3DPos[bi];
          vec4 hkBioC = uBio3DCol[bi];
          vec3 hkBioTo = hkBioP.xyz - vSite;
          float hkBioD = length(hkBioTo);
          float hkBioFall = pow(clamp(1.0 - hkBioD / max(hkBioP.w, 0.001), 0.0, 1.0), 2.15);
          float hkBioFacing = mix(0.28, 1.0, max(0.0, dot(hkBioN, hkBioTo / max(hkBioD, 0.0001))));
          hkBioGlow += hkBioC.rgb * (hkBioC.a * hkBioFall * hkBioFacing);
        }
        hkBioGlow *= smoothstep(0.18, 0.78, uNightMix);
        diffuseColor.rgb += hkBioGlow * 0.22;
        outgoingLight += hkBioGlow;
      }
    `;
    program.fragmentShader = program.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorldN;\nuniform float uSnowCover;\nuniform float uWetness;\nuniform float uNightMix;\nuniform float uLowQuality;\nuniform float uRainLevel;\nuniform float uPaintMode;\nuniform float uNoSnow;\nuniform float uUseWorldShelters;\nuniform vec3 uShadowTint;\nuniform vec3 uRimColor;\nuniform float uRimStrength;\nuniform float uSunsetK;\nuniform sampler2D uShelterMap;\nuniform sampler2D uShelterSoftMap;\nuniform vec4 uShelterBounds;\nuniform float uHasShelterMap;\nuniform float uHasShelterSoftMap;\nuniform vec4 uSceneLightPos[6];\nuniform vec4 uSceneLightCol[6];\nuniform vec4 uRoadLightPos[6];\nuniform vec4 uRoadLightCol[6];\nuniform sampler2D uStreetReflMap;\nuniform mat4 uStreetReflMatrix;\nuniform float uStreetReflReady;\nuniform float uStreetReflMaxLod;\nuniform float uStreetReflY;\nuniform float uReflClipY;\nuniform float uReflectDebug;\nuniform vec4 uBio3DPos[16];\nuniform vec4 uBio3DCol[16];\nuniform float uBio3DCount;\n' + paintFunctions)
      .replace('#include <lights_toon_pars_fragment>', _RE_DIRECT_LOCAL_SMOOTH_PARS)
      .replace('#include <lights_fragment_begin>', _SMOOTH_LOCAL_LIGHTS_BEGIN)
      .replace('#include <shadowmap_pars_fragment>', _HK_HQ_SHADOW_PARS_FRAGMENT || '#include <shadowmap_pars_fragment>')
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + unifiedTreatment + unifiedSnow)
      .replace('#include <opaque_fragment>', unifiedFinish + '\n#include <opaque_fragment>');
  };
  return material;
}

const M = {
  slab: toon(0xc5bfaa, { paint: 'cement' }),
  concrete: toon(0xdbd3ba, { paint: 'cement' }),
  inside: toon(0xdce1bf, { paint: 'cement' }),
  cold: toon(0x9fae9f, { paint: 'cement' }),
  mortar: toon(0x92998c, { paint: 'cement' }),
  broken: toon(0xa18d71, { paint: 'cement' }),
  brick: toon(0xb56b50, { paint: 'cement' }),
  asphalt: toon(0x677a78, { paint: 'road' }),
  tar: toon(0x414e4c, { paint: 'road' }),
  dust: toon(0x90927e, { paint: 'road' }),
  soil: toon(0x736653, { paint: 'soil' }),
  earth: toon(0x81724f, { paint: 'soil' }),
  riverbed: toon(0x728e63, { paint: 'soil' }),
  base: toon(0x53605a, { paint: 'soil' }),
  stripe: toon(0xf1e1af, { paint: 'road_paint', side: T.DoubleSide }),
  yellow: toon(0xe6b86a, { paint: 'road_paint', side: T.DoubleSide }),
  dark: toon(0x3a5351, { paint: 'rust' }),
  rubber: toon(0x313c3a, { paint: 'rust' }),
  rust: toon(0x9b5338, { paint: 'rust' }),
  steel: toon(0x738c85, { paint: 'rust' }),
  jade: toon(0x4e8d79, { paint: 'rust' }),
  red: toon(0xbb6551, { paint: 'rust' }),
  coral: toon(0xe88e60, { paint: 'rust' }),
  cream: toon(0xf0dfaf, { paint: 'tile' }),
  wood: toon(0x795340, { paint: 'wood' }),
  oak: toon(0xa37f55, { paint: 'wood' }),
  root: toon(0x8a6e4d, { paint: 'wood' }),
  rootDark: toon(0x625440, { paint: 'wood' }),
  barkLight: toon(0xa18b61, { paint: 'wood' }),
  paper: toon(0xeee0b6, { paint: 'tile', side: T.DoubleSide }),
  glass: new T.MeshPhongMaterial({ color: 0x9de3da, shininess: 95, specular: 0xffffe0, transparent: true, opacity: .42, depthWrite: false, side: T.DoubleSide, forceSinglePass: true }),
  pane: new T.MeshPhongMaterial({ color: 0x537e76, shininess: 85, specular: 0xa6c6ae }),
};
const tileColors = [0xcbd1ae, 0xb5c5b1, 0xd3ceb1, 0x8eb09e, 0xa1b6a3, 0xd3c7a2].map((color) => toon(color, { paint: 'tile' }));
const rockColors = [0x9ba291, 0xb5ab91, 0x778f83, 0xb4a388, 0xd1c09a, 0x667766].map((color) => toon(color, { paint: 'cement' }));
const lineInk = new T.LineBasicMaterial({ color: 0x384843, transparent: true, opacity: .36, depthWrite:false });
const glassInk = new T.LineBasicMaterial({ color: 0xd3fff0, transparent: true, opacity: .63, depthWrite:false });
const crackInk = new T.LineBasicMaterial({ color: 0x4b5950, transparent: true, opacity: .72, depthWrite:false });
window.HKInkMaterials = { lineInk, glassInk, crackInk };

const cube = new T.BoxGeometry(1, 1, 1);
const pebbleShape = new T.IcosahedronGeometry(1, 0);
const smoothStone = new T.IcosahedronGeometry(1, 1);
const sphere = new T.SphereGeometry(1, 14, 9);
const ringGeometry = new Map();
const unitCylinders = new Map();

function group(parent = world, x = 0, y = 0, z = 0, name = '') {
  const g = new T.Group();
  g.name = name;
  g.position.set(x, y, z);
  parent.add(g);
  return g;
}

function mesh(geometry, material, parent = world, cast = true, receive = true) {
  const object = new T.Mesh(geometry, material);
  object.castShadow = cast;
  object.receiveShadow = receive;
  parent.add(object);
  return object;
}

function outline(object, material = lineInk, threshold = 27) {
  const edges = new T.LineSegments(new T.EdgesGeometry(object.geometry, threshold), material);
  edges.raycast = () => {};
  edges.castShadow = false;
  edges.userData.__hkOutlineLine = true;
  object.add(edges);
  return edges;
}

function box(parent, material, x, y, z, w, h, d, ink = false) {
  const object = mesh(cube, material, parent);
  object.position.set(x, y, z);
  object.scale.set(w, h, d);
  if (ink) outline(object);
  return object;
}

function rounded(parent, material, x, y, z, w, h, d, radius = .06) {
  const object = mesh(new RoundedBoxGeometry(w, h, d, 2, radius), material, parent);
  object.position.set(x, y, z);
  return object;
}

function ellipsoid(parent, material, x, y, z, w, h, d, geometry = sphere) {
  const object = mesh(geometry, material, parent);
  object.position.set(x, y, z);
  object.scale.set(w, h, d);
  return object;
}

function arbitraryGeometry(vertices, normal = null, colors = null) {
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  if (normal) geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
  else geometry.computeVertexNormals();
  if (colors) geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
  return geometry;
}

function line(parent, points, material = crackInk) {
  const positions = [];
  for (let index = 1; index < points.length; index++) {
    positions.push(...points[index - 1], ...points[index]);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  const object = new T.LineSegments(geometry, material);
  parent.add(object);
  return object;
}

function cylinder(parent, material, from, to, radius, sides = 8) {
  if (!unitCylinders.has(sides)) unitCylinders.set(sides, new T.CylinderGeometry(1, 1, 1, sides));
  const a = V(...from);
  const b = V(...to);
  const axis = b.clone().sub(a);
  const object = mesh(unitCylinders.get(sides), material, parent);
  object.position.copy(a).lerp(b, .5);
  object.quaternion.setFromUnitVectors(UP, axis.clone().normalize());
  object.scale.set(radius, axis.length(), radius);
  return object;
}

function torus(parent, material, x, y, z, radius, thickness, segments = 32) {
  const key = [radius, thickness, segments].join('/');
  if (!ringGeometry.has(key)) ringGeometry.set(key, new T.TorusGeometry(radius, thickness, 6, segments));
  const object = mesh(ringGeometry.get(key), material, parent);
  object.position.set(x, y, z);
  return object;
}

// [v69] 公共双层车削中空水桶/垃圾桶构造器（杜绝单面透明桶与实心圆柱桶！）
const _v69BucketGeoCache = new Map();
function buildHollowBucket(parent, matOuter, opts = {}) {
  const rBot = opts.rBot ?? 0.11;
  const rTop = opts.rTop ?? 0.142;
  const h = opts.h ?? 0.26;
  const wall = opts.wall ?? 0.011;
  const segs = opts.segs ?? 14;
  const key = [rBot, rTop, h, wall, segs].join('/');
  if (!_v69BucketGeoCache.has(key)) {
    const h2 = h * 0.5;
    const pts = [
      new T.Vector2(0.001, -h2),
      new T.Vector2(rBot, -h2),
      new T.Vector2(rTop, h2 - 0.012),
      new T.Vector2(rTop + 0.009, h2 - 0.005),
      new T.Vector2(rTop + 0.008, h2 + 0.005),
      new T.Vector2(rTop - wall, h2 + 0.003),
      new T.Vector2(rBot - wall, -h2 + wall * 1.3),
      new T.Vector2(0.001, -h2 + wall * 1.3),
    ];
    _v69BucketGeoCache.set(key, new T.LatheGeometry(pts, segs));
  }
  const body = mesh(_v69BucketGeoCache.get(key), matOuter, parent, true, true);
  if (opts.rimMat) {
    torus(parent, opts.rimMat, 0, h * 0.5, 0, rTop + 0.004, 0.009, 12).rotation.x = Math.PI / 2;
  }
  if (opts.ribs) {
    for (const fy of [-0.28, 0.0, 0.28]) {
      const ry = h * fy;
      const rr = mix(rBot, rTop, fy + 0.5) + 0.004;
      torus(parent, opts.rimMat || matOuter, 0, ry, 0, rr, 0.007, 12).rotation.x = Math.PI / 2;
    }
  }
  if (opts.handle) {
    const hm = opts.handleMat || opts.rimMat || matOuter;
    const bailGeo = new T.TorusGeometry(rTop + 0.016, 0.0055, 5, 14, Math.PI);
    const bail = mesh(bailGeo, hm, parent, true, false);
    bail.position.set(0, h * 0.44, 0);
    bail.rotation.x = opts.handleTilt ?? 0.68;
    for (const sx of [-1, 1]) {
      box(parent, hm, sx * (rTop + 0.006), h * 0.43, 0, 0.014, 0.026, 0.022, false);
    }
  }
  return body;
}

// [v69] 公共车削收肩玻璃瓶构造器（告别细直圆柱棍！）
const _v69BottleGeoCache = new Map();
function buildLatheBottle(parent, matBody, x, y, z, opts = {}) {
  const r = opts.r ?? 0.038;
  const h = opts.h ?? 0.18;
  const segs = opts.segs ?? 10;
  const key = [r, h, segs].join('/');
  if (!_v69BottleGeoCache.has(key)) {
    const nr = r * 0.36;
    const pts = [
      new T.Vector2(0.001, 0),
      new T.Vector2(r * 0.94, 0),
      new T.Vector2(r, h * 0.06),
      new T.Vector2(r, h * 0.56),
      new T.Vector2(r * 0.82, h * 0.68),
      new T.Vector2(nr * 1.12, h * 0.77),
      new T.Vector2(nr, h * 0.93),
      new T.Vector2(nr * 1.24, h * 0.96),
      new T.Vector2(nr * 1.10, h),
      new T.Vector2(0.001, h),
    ];
    _v69BottleGeoCache.set(key, new T.LatheGeometry(pts, segs));
  }
  const g = group(parent, x, y, z);
  mesh(_v69BottleGeoCache.get(key), matBody, g, true, true);
  if (opts.capMat) {
    cylinder(g, opts.capMat, [0, h * 0.995, 0], [0, h * 1.085, 0], r * 0.45, 8);
  }
  if (opts.labelMat) {
    const lbl = mesh(new T.CylinderGeometry(r * 1.025, r * 1.025, h * 0.28, segs, 1, true), opts.labelMat, g, false, false);
    lbl.position.y = h * 0.34;
  }
  return g;
}

function curve(parent, material, points, radius, steps = 22, sides = 6) {
  const path = new T.CatmullRomCurve3(points.map((point) => V(...point)));
  return mesh(new T.TubeGeometry(path, steps, radius, sides, false), material, parent);
}

function taper(parent, material, points, radii, options = {}) {
  const { sides = 10, steps = points.length * 5, rugged = .1 } = options;
  const path = new T.CatmullRomCurve3(points.map((point) => V(...point)));
  const frames = path.computeFrenetFrames(steps, false);
  const vertices = [], indices = [];
  const phase = range(0, TAU);
  for (let step = 0; step <= steps; step++) {
    const u = step / steps;
    const parameter = u * (radii.length - 1);
    const i = Math.min(radii.length - 2, Math.floor(parameter));
    const center = path.getPoint(u);
    const radius = mix(radii[i], radii[i + 1], parameter - i);
    for (let edge = 0; edge < sides; edge++) {
      const angle = edge * TAU / sides;
      const bulge = 1 + rugged * (Math.sin(angle * 3 + phase + u * 3) + .47 * Math.cos(angle * 5 + u * 8));
      const position = center.clone()
        .addScaledVector(frames.normals[step], Math.cos(angle) * radius * bulge)
        .addScaledVector(frames.binormals[step], Math.sin(angle) * radius * bulge);
      vertices.push(position.x, position.y, position.z);
      if (step > 0) {
        const last = (step - 1) * sides + edge;
        const next = (step - 1) * sides + (edge + 1) % sides;
        indices.push(last, next, next + sides, last, next + sides, last + sides);
      }
    }
  }
  // [Class 59 水密封口] 强制封闭起点与终点端面，杜绝全 8 区任意 taper() 树枝/树根出现空心截口！
  const pStart = path.getPoint(0);
  const startCenterIdx = vertices.length / 3;
  vertices.push(pStart.x, pStart.y, pStart.z);
  for (let edge = 0; edge < sides; edge++) {
    const next = (edge + 1) % sides;
    indices.push(startCenterIdx, next, edge);
  }
  const pEnd = path.getPoint(1);
  const endCenterIdx = vertices.length / 3;
  vertices.push(pEnd.x, pEnd.y, pEnd.z);
  const endBase = steps * sides;
  for (let edge = 0; edge < sides; edge++) {
    const next = (edge + 1) % sides;
    indices.push(endCenterIdx, endBase + edge, endBase + next);
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return mesh(geometry, material, parent);
}

function shapeGeometry(points, holes = []) {
  if (!points || points.length < 3) return new T.BufferGeometry();
  const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
  for (const hole of holes) shape.holes.push(new T.Path(hole.map(([x,z]) => new T.Vector2(x, -z))));
  return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
}

function surface(parent, material, points, y, holes = [], cast = false) {
  const object = mesh(shapeGeometry(points, holes), material, parent, cast);
  object.position.y = y;
  return object;
}

function underside(parent, material, points, y, holes = []) {
  const bottom = surface(parent, material, points, y, holes, true);
  const indices = bottom.geometry.index.array;
  for (let i = 0; i < indices.length; i += 3) {
    [indices[i + 1], indices[i + 2]] = [indices[i + 2], indices[i + 1]];
  }
  bottom.geometry.computeVertexNormals();
}

function edgeWalls(parent, material, top, bottom, yTop, yBottom, invert = false) {
  const vertices = [];
  for (let i = 0; i < top.length; i++) {
    const j = (i + 1) % top.length;
    const a = [top[i][0], typeof yTop === 'number' ? yTop : yTop[i], top[i][1]];
    const b = [top[j][0], typeof yTop === 'number' ? yTop : yTop[j], top[j][1]];
    const c = [bottom[j][0], typeof yBottom === 'number' ? yBottom : yBottom[j], bottom[j][1]];
    const d = [bottom[i][0], typeof yBottom === 'number' ? yBottom : yBottom[i], bottom[i][1]];
    if (invert) vertices.push(...a, ...d, ...b, ...b, ...d, ...c);
    else vertices.push(...a, ...b, ...d, ...b, ...c, ...d);
  }
  return mesh(arbitraryGeometry(vertices), material, parent);
}

function signedArea(points) {
  let area = 0;
  for (let i = 0; i < points.length; i++) {
    const a = points[i], b = points[(i+1) % points.length];
    area += a[0] * b[1] - a[1] * b[0];
  }
  return area / 2;
}

function slab(parent, points, top, depth, topMaterial = M.slab, edgeMaterial = M.broken, holes = []) {
  surface(parent, topMaterial, points, top, holes, true);
  underside(parent, M.cold, points, top-depth, holes);
  edgeWalls(parent, edgeMaterial, points, points, top, top-depth, signedArea(points) < 0);
  for (const hole of holes) edgeWalls(parent, edgeMaterial, hole, hole, top, top-depth, signedArea(hole) > 0);
}

function panel(parent, points, front, depth, material, edgeMaterial = material) {
  const shape = new T.Shape(points.map(([x,y]) => new T.Vector2(x,y)));
  const geometry = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: false, steps: 1, curveSegments: 1 });
  const body = mesh(geometry, [material, edgeMaterial], parent);
  body.position.z = front-depth;
  return body;
}

function cobble(parent, x, y, z, scale, material = pick(rockColors), flattened = .55, smooth = false) {
  const object = ellipsoid(parent, material, x, y, z, scale * range(.82, 1.38), scale * flattened, scale * range(.62, 1.14), smooth ? smoothStone : pebbleShape);
  object.rotation.y = range(0, TAU);
  object.rotation.x = range(-.25,.25);
  return object;
}

function imageTexture(width, height, draw) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext('2d');
  draw(context, width, height);
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

function plaque(parent, width, height, x, y, z, texture, transparent = false) {
  const material = new T.MeshLambertMaterial({ map: texture, transparent, depthWrite: !transparent, side: T.DoubleSide });
  const plane = mesh(new T.PlaneGeometry(width, height), material, parent, false, false);
  plane.position.set(x, y, z);
  return plane;
}

function vintagePrint(title, caption, color, ink, border = false, width = 512, height = 168) {
  return imageTexture(width, height, (g,w,h) => {
    g.fillStyle = color;
    g.fillRect(0,0,w,h);
    if (border) {
      g.strokeStyle = ink; g.lineWidth = 4;
      g.strokeRect(10,10,w-20,h-20);
      g.lineWidth = 1; g.strokeRect(17,17,w-34,h-34);
    }
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = ink;
    g.font = `700 ${Math.min(h*.45, w/(title.length+.75))}px "Yu Gothic", "Meiryo", sans-serif`;
    g.fillText(title, w/2, h*(caption ? .40 : .52));
    if (caption) {
      g.font = `600 ${Math.min(h*.175,w/(caption.length+.5))}px "Yu Gothic", "Meiryo", sans-serif`;
      g.fillText(caption,w/2,h*.75);
    }
    for (let i=0; i<w*.48; i++) {
      g.globalAlpha = range(.035,.38);
      g.fillStyle = pick([color, color, '#7c7153', '#d1b98a']);
      g.fillRect(range(0,w),range(0,h),range(1,9),range(.5,4));
    }
  });
}

function inPolygon(x, z, polygon) {
  let inside = false;
  for (let i=0, j=polygon.length-1; i<polygon.length; j=i++) {
    const a=polygon[i], b=polygon[j];
    if ((a[1]>z)!==(b[1]>z) && x<(b[0]-a[0])*(z-a[1])/(b[1]-a[1])+a[0]) inside = !inside;
  }
  return inside;
}

function organicOutline(x, z, rx, rz, count = 24, wobble = .13) {
  const ellipse = [];
  const offset = range(0, TAU);
  for (let i=0; i<count; i++) {
    const a = i*TAU/count;
    const factor = 1 + wobble*(.66*Math.sin(a*3+offset)+.34*Math.cos(a*7+offset*.8)) + range(-.027,.027);
    ellipse.push([x+Math.cos(a)*rx*factor,z+Math.sin(a)*rz*factor]);
  }
  return ellipse;
}

const staticRoots = [];
const animators = [];
function moving(parent = world, x = 0, y = 0, z = 0) {
  const object = group(parent,x,y,z);
  object.userData.dynamic = true;
  return object;
}

// ============================================================================
// [HIKARIZAKA ZONE EXTENSION API v3.0 — Static Overview]
// 供所有区块（含外部网页端扩展区 08+）在 SLOT:TARGET_ZONE 中统一接入：
//   - 概览边界扩展与相机阴影范围扩展
//   - 自定义地面/坡地/多层楼板/地下高度查询
//   - 静态碰撞体（HKColliderRegistry + HK.Collide 双端自动同步）与动物圆形禁区
//   - 室内防雨雪遮挡盒
//   - HK 动物引擎就绪延迟回调 onWildlifeReady(api) / onPostCoreReady(zoneId, fn)
// ============================================================================
window.HikarizakaZoneAPI = (() => {
  const walkBounds = [];
  const floorProviders = [];
  const snowShelters = [];
  const pendingStaticBoxes = [];
  const openPassages = [];
  const pendingWildlifeBoxes = [];
  const pendingWildlifeCircles = [];
  const wildlifeCallbacks = [];
  const postCoreHooks = [];
  let postCoreFlushed = false;
  let wildlifeReadyPayload = null;

  const normBox = (b) => {
    const x0 = b.x0 !== undefined ? b.x0 : b.minX;
    const x1 = b.x1 !== undefined ? b.x1 : b.maxX;
    const y0 = b.y0 !== undefined ? b.y0 : (b.minY !== undefined ? b.minY : -1.0);
    const y1 = b.y1 !== undefined ? b.y1 : (b.maxY !== undefined ? b.maxY : 4.0);
    const z0 = b.z0 !== undefined ? b.z0 : b.minZ;
    const z1 = b.z1 !== undefined ? b.z1 : b.maxZ;
    if (![x0, x1, y0, y1, z0, z1].every(Number.isFinite)) return null;
    return {
      x0: Math.min(x0, x1), x1: Math.max(x0, x1),
      y0: Math.min(y0, y1), y1: Math.max(y0, y1),
      z0: Math.min(z0, z1), z1: Math.max(z0, z1),
      aquaticPass: !!b.aquaticPass,
    };
  };

  function expandRenderBoundsIfNeeded(x0, x1, z0, z1) {
    const sc = sun.shadow.camera;
    const margin = 12;
    let changed = false;
    if (x0 - margin < sc.left)   { sc.left   = Math.floor(x0 - margin); changed = true; }
    if (x1 + margin > sc.right)  { sc.right  = Math.ceil(x1 + margin);  changed = true; }
    if (-z1 - margin < sc.bottom){ sc.bottom = Math.floor(-z1 - margin); changed = true; }
    if (-z0 + margin > sc.top)   { sc.top    = Math.ceil(-z0 + margin);  changed = true; }
    if (changed) {
      sc.updateProjectionMatrix();
      renderer.shadowMap.needsUpdate = true;
    }
    const maxSpan = Math.max(Math.abs(x0), Math.abs(x1), Math.abs(z0), Math.abs(z1));
    if (maxSpan * 2.8 > camera.far) {
      camera.far = Math.ceil(maxSpan * 3.0);
      camera.updateProjectionMatrix();
    }
  }

  function registerWalkBounds(bounds) {
    if (!bounds) return;
    const x0 = Array.isArray(bounds.x) ? bounds.x[0] : bounds.x0;
    const x1 = Array.isArray(bounds.x) ? bounds.x[1] : bounds.x1;
    const z0 = Array.isArray(bounds.z) ? bounds.z[0] : bounds.z0;
    const z1 = Array.isArray(bounds.z) ? bounds.z[1] : bounds.z1;
    if (![x0, x1, z0, z1].every(Number.isFinite)) return;
    const rec = { x0: Math.min(x0, x1), x1: Math.max(x0, x1), z0: Math.min(z0, z1), z1: Math.max(z0, z1) };
    if (!walkBounds.some(w => w.x0 === rec.x0 && w.x1 === rec.x1 && w.z0 === rec.z0 && w.z1 === rec.z1)) {
      walkBounds.push(rec);
    }
    expandRenderBoundsIfNeeded(rec.x0, rec.x1, rec.z0, rec.z1);
  }

  function registerFloorHeight(boundsOrPredicate, fn) {
    if (typeof boundsOrPredicate === 'function' && !fn) {
      floorProviders.push({ pred: boundsOrPredicate, fn: boundsOrPredicate });
      return;
    }
    if (typeof fn !== 'function') return;
    if (typeof boundsOrPredicate === 'function') {
      floorProviders.push({ pred: boundsOrPredicate, fn });
    } else if (boundsOrPredicate && boundsOrPredicate.x && boundsOrPredicate.z) {
      const x0 = Math.min(boundsOrPredicate.x[0], boundsOrPredicate.x[1]);
      const x1 = Math.max(boundsOrPredicate.x[0], boundsOrPredicate.x[1]);
      const z0 = Math.min(boundsOrPredicate.z[0], boundsOrPredicate.z[1]);
      const z1 = Math.max(boundsOrPredicate.z[0], boundsOrPredicate.z[1]);
      floorProviders.push({ pred: (x, z) => x >= x0 && x <= x1 && z >= z0 && z <= z1, fn });
    }
  }

  function registerSnowShelter(boxDef) {
    const b = normBox(boxDef);
    if (b) snowShelters.push(b);
  }

  function registerStaticBox(boxDef, opts = {}) {
    const b = normBox(boxDef);
    if (!b) return { ok: false, reason: 'invalid_box' };
    registerStaticBoxes([boxDef], opts);
    return { ok: true, box: b };
  }

  function registerOpenPassage(boxDef) {
    const b = normBox(boxDef);
    if (!b) return null;
    const rec = { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1 };
    openPassages.push(rec);
    return rec;
  }

  function registerStaticBoxes(boxes, opts = {}) {
    if (!Array.isArray(boxes)) return;
    const blockWildlife = opts.blockWildlife !== false;
    const targetPhysics = (window.Hikarizaka && window.Hikarizaka.Physics3D && Array.isArray(window.Hikarizaka.Physics3D.staticBoxes))
      ? window.Hikarizaka.Physics3D.staticBoxes : null;
    for (const raw of boxes) {
      const b = normBox(raw);
      if (!b) continue;
      if (targetPhysics) targetPhysics.push(b);
      else pendingStaticBoxes.push(b);
      if (blockWildlife) registerWildlifeObstacles([b]);
    }
  }

  function registerWildlifeObstacles(items) {
    if (!Array.isArray(items)) return;
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    const hkCol = (window.HK && window.HK.Collide && typeof window.HK.Collide.registerBoxes === 'function') ? window.HK.Collide : null;
    const circlesTarget = (wv3 && Array.isArray(wv3.STATIC_OBSTACLES)) ? wv3.STATIC_OBSTACLES : null;
    const boxesToReg = [];
    for (const it of items) {
      if (!it) continue;
      if (typeof it.r === 'number' && Number.isFinite(it.x) && Number.isFinite(it.z)) {
        const c = { x: it.x, z: it.z, r: it.r };
        if (circlesTarget) circlesTarget.push(c);
        else pendingWildlifeCircles.push(c);
      } else {
        const b = normBox(it);
        if (b) {
          if (hkCol) boxesToReg.push(b);
          else pendingWildlifeBoxes.push(b);
        }
      }
    }
    if (hkCol && boxesToReg.length) hkCol.registerBoxes(boxesToReg);
  }

  function onWildlifeReady(fn) {
    if (typeof fn !== 'function') return;
    if (wildlifeReadyPayload) {
      try { fn(wildlifeReadyPayload); } catch (err) { console.error('[ZoneAPI] onWildlifeReady error:', err); }
    } else {
      wildlifeCallbacks.push(fn);
    }
  }

  function onPostCoreReady(zoneId, fn) {
    if (typeof zoneId === 'function' && !fn) { fn = zoneId; zoneId = null; }
    if (typeof fn !== 'function') return;
    if (postCoreFlushed) {
      const prev = window.__HIKARI_BUILDING_ZONE;
      if (zoneId) window.__HIKARI_BUILDING_ZONE = zoneId;
      try { fn(); } catch (err) { console.error('[ZoneAPI] onPostCoreReady error:', err); }
      finally { window.__HIKARI_BUILDING_ZONE = prev; }
    } else {
      postCoreHooks.push({ zoneId, fn });
    }
  }

  // 自动根据 WORLD_CONTEXT 或 HIKARI_WORLD_MANIFEST 登记超出原 7 区边界的新扩展区
  const srcZones = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.zones) ? window.WORLD_CONTEXT.zones : null)
    || (window.HIKARI_WORLD_MANIFEST && Array.isArray(window.HIKARI_WORLD_MANIFEST.zones) ? window.HIKARI_WORLD_MANIFEST.zones : null);
  if (srcZones) {
    for (const z of srcZones) {
      if (!z || !z.bounds || !z.bounds.x || !z.bounds.z) continue;
      const [x0, x1] = z.bounds.x, [z0, z1] = z.bounds.z;
      const outsideLegacy = (z.num > 7) || x0 < -19.25 || x1 > 35.5 || z0 < -34.75 || z1 > 25.5 || (z1 > 18.0 && x0 < 19.5 && z0 >= 18.0);
      if (outsideLegacy) registerWalkBounds(z.bounds);
    }
  }

  return {
    registerWalkBounds,
    registerFloorHeight,
    registerSnowShelter,
    registerStaticBox,
    registerStaticBoxes,
    registerOpenPassage,
    getOpenPassages: () => openPassages,
    registerWildlifeObstacles,
    onWildlifeReady,
    onPostCoreReady,
    hasExtraWalkBounds: () => walkBounds.length > 0,
    getExtraWalkBounds: () => walkBounds,
    queryFloorHeight: (x, z, curY) => {
      for (let i = floorProviders.length - 1; i >= 0; i--) {
        const p = floorProviders[i];
        if (p.pred(x, z, curY)) {
          const h = p.fn(x, z, curY);
          if (typeof h === 'number' && Number.isFinite(h)) return h;
        }
      }
      return null;
    },
    isInsideSnowShelter: (x, y, z) => {
      for (let i = 0; i < snowShelters.length; i++) {
        const s = snowShelters[i];
        if (x >= s.x0 && x <= s.x1 && y >= s.y0 && y <= s.y1 && z >= s.z0 && z <= s.z1) return true;
      }
      return false;
    },
    _drainStaticBoxes: (targetArr) => {
      if (!Array.isArray(targetArr) || !pendingStaticBoxes.length) return;
      for (const b of pendingStaticBoxes) targetArr.push(b);
      pendingStaticBoxes.length = 0;
    },
    _drainWildlifeObstacles: (hkCol, staticCircles) => {
      if (hkCol && typeof hkCol.registerBoxes === 'function' && pendingWildlifeBoxes.length) {
        hkCol.registerBoxes(pendingWildlifeBoxes.splice(0));
      }
      if (Array.isArray(staticCircles) && pendingWildlifeCircles.length) {
        for (const c of pendingWildlifeCircles.splice(0)) staticCircles.push(c);
      }
    },
    _notifyWildlifeReady: (payload) => {
      wildlifeReadyPayload = payload;
      for (const cb of wildlifeCallbacks.splice(0)) {
        try { cb(payload); } catch (err) { console.error('[ZoneAPI] onWildlifeReady error:', err); }
      }
    },
    _flushPostCoreHooks: () => {
      postCoreFlushed = true;
      for (const item of postCoreHooks.splice(0)) {
        const prev = window.__HIKARI_BUILDING_ZONE;
        if (item.zoneId) window.__HIKARI_BUILDING_ZONE = item.zoneId;
        try { item.fn(); } catch (err) { console.error('[ZoneAPI] onPostCoreReady error:', err); }
        finally { window.__HIKARI_BUILDING_ZONE = prev; }
      }
    },
  };
})();
