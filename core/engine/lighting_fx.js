/**
 * core/engine/lighting_fx.js — 光坂町全局光效引擎 (HKLightingFX v3.0.0)
 * =============================================================================
 * 统一托管三大正交光效子系统（单区预览 / 完整合批世界 / 资产库工坊三端同构）：
 *   1. 子系统 A: Shadow-Map 真实遮挡混合丁达尔 (addVolumetricZone + addApertureRays)
 *      - Alpha 隔离纯加色混合 (CustomBlending: ONE/ONE RGB + ZERO/ONE Alpha)：
 *        在 WebGLRenderer({ alpha: true }) 下完全不污染帧缓冲 Alpha，彻底根除白天天空灰黑雾块
 *      - 屋顶斜坡裁切面 (uRoofClip) + 实时 Ray-AABB/Ray-Floor 截断 + directionalShadowMap[0]
 *        像素级真实遮挡：光束严格始于屋顶/树冠破口下方、止于室内地面/墙面，天空区 ΔRGB = 0
 *      - 新海诚电影感多缕斜射光丝 (addApertureRays) + 同步受光浮尘粒子
 *      - 时段窗 + 日月仰角双重门控：仅在晨光、午后斜阳与晴夜高月浮现
 *   2. 子系统 B: 全局发光体注册中心 (EMITTER_PROFILES / registerEmitter)
 *      - 贴墙发光体（如 bio_mushroom）自动升级为「朝室内定向宽角 SpotLight」，
 *        实现 3.6m–4.2m 梦幻幽蓝青绿室内照明，同时外墙背面零漏光 (ΔRGB = 0)
 *      - bio_firefly: 领航萤火虫跟飞柔光 + 最小离地净空软化，根治地面荧光绿死斑
 *   3. 子系统 C: 统一灯光预算与生命周期调度 (HKLightBudgetGovernor 代理)
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const EMITTER_PROFILES = Object.freeze({
    bio_firefly: {
      color: 0xd8ff72,
      distance: 3.60,
      decay: 1.35,
      maxIntensity: 0.24,
      priority: 1,
      mode: 'lead_firefly',
      freq: 1.75,
      minMul: 0.28,
      drift: 0.30,
      floorClearance: 1.05,
      rainDim: 0.28,
    },
    bio_mushroom: {
      color: 0x36f5e0,
      distance: 4.20,
      decay: 1.45,
      maxIntensity: 1.75,
      priority: 1,
      mode: 'breathe',
      freq: 1.05,
      minMul: 0.70,
      drift: 0.0,
      floorClearance: 0.0,
      rainDim: 1.0,
    },
    fixture_warm: {
      color: 0xffbe6b,
      distance: 3.40,
      decay: 2.0,
      maxIntensity: 1.45,
      priority: 2,
      mode: 'steady',
      freq: 0.0,
      minMul: 1.00,
      drift: 0.0,
      floorClearance: 0.0,
      rainDim: 1.0,
    },
    fixture_spot: {
      color: 0xffd28a,
      distance: 7.50,
      decay: 1.8,
      maxIntensity: 2.10,
      priority: 2,
      mode: 'steady',
      freq: 0.0,
      minMul: 1.00,
      drift: 0.0,
      floorClearance: 0.0,
      rainDim: 1.0,
    },
    spark_arc: {
      color: 0x8ce2ff,
      distance: 2.20,
      decay: 2.0,
      maxIntensity: 2.10,
      priority: 2,
      mode: 'spark',
      freq: 46.0,
      minMul: 0.25,
      drift: 0.0,
      floorClearance: 0.0,
      rainDim: 1.0,
    },
  });

  const PROFILE_ALIASES = Object.freeze({
    firefly_swarm: 'bio_firefly',
    warm_window: 'fixture_warm',
    electric_spark: 'spark_arc',
  });

  // 默认丁达尔有效时段窗（24 小时制）：晨光斜射 / 午后黄金斜阳 / 晴朗高月夜
  const DEFAULT_TIME_WINDOWS = Object.freeze([
    { start: 6.75, end: 11.15, feather: 0.75, weight: 1.00 },
    { start: 13.25, end: 17.75, feather: 0.75, weight: 1.00 },
    { start: 20.25, end: 27.75, feather: 0.85, weight: 0.88 }, // 20:15 ~ 次日 03:45
  ]);

  const _emitters = [];
  const _volumetricZones = [];
  const _apertureRaySystems = [];
  const _shadowBoundMaterials = [];
  let _quality = 'high'; // 'high' (28 steps) | 'medium' (18 steps) | 'off' (0)
  let _fireflyLightEnabled = true;

  let _tmpSunDir = null;
  let _tmpRayDir = null;
  let _tmpDownAxis = null;
  let _tmpSunRight = null;
  let _tmpSunUp = null;
  let _tmpWorldUp = null;
  let _tmpCamFwd = null;
  let _tmpTint = null;
  let _tmpDayTint = null;
  let _tmpSunsetTint = null;
  let _tmpNightTint = null;

  function _getTHREE() {
    return (typeof T !== 'undefined' && T) || global.THREE || null;
  }

  function _ensureScratch(THREE_REF) {
    if (!_tmpSunDir && THREE_REF && THREE_REF.Vector3) {
      _tmpSunDir = new THREE_REF.Vector3(0.45, 0.78, 0.42);
      _tmpRayDir = new THREE_REF.Vector3(-0.45, -0.78, -0.42);
      _tmpDownAxis = new THREE_REF.Vector3(0, -1, 0);
      _tmpSunRight = new THREE_REF.Vector3(1, 0, 0);
      _tmpSunUp = new THREE_REF.Vector3(0, 1, 0);
      _tmpWorldUp = new THREE_REF.Vector3(0, 1, 0);
      _tmpCamFwd = new THREE_REF.Vector3(0, -0.5, -0.866);
      _tmpTint = new THREE_REF.Color(0xfff1cc);
      _tmpDayTint = new THREE_REF.Color(0xfff2cf);
      _tmpSunsetTint = new THREE_REF.Color(0xffaa5c);
      _tmpNightTint = new THREE_REF.Color(0xa6d2ff);
    }
  }

  /**
   * Alpha 隔离纯加色混合：
   *   RGB: dstRGB = srcRGB * 1 + dstRGB * 1 （无 alpha² 衰减，明亮通透）
   *   Alpha: dstAlpha = srcAlpha * 0 + dstAlpha * 1 （完全不写入帧缓冲 Alpha，彻底杜绝亮天空出现灰黑脏云）
   */
  function _applyAlphaSafeAdditive(mat, THREE_REF) {
    if (!mat || !THREE_REF) return mat;
    mat.transparent = true;
    mat.depthWrite = false;
    if (
      THREE_REF.CustomBlending != null &&
      THREE_REF.AddEquation != null &&
      THREE_REF.OneFactor != null &&
      THREE_REF.ZeroFactor != null
    ) {
      mat.blending = THREE_REF.CustomBlending;
      mat.blendEquation = THREE_REF.AddEquation;
      mat.blendSrc = THREE_REF.OneFactor;
      mat.blendDst = THREE_REF.OneFactor;
      mat.blendEquationAlpha = THREE_REF.AddEquation;
      mat.blendSrcAlpha = THREE_REF.ZeroFactor;
      mat.blendDstAlpha = THREE_REF.OneFactor;
    } else {
      mat.blending = THREE_REF.AdditiveBlending;
    }
    return mat;
  }

  function _resolveProfile(profileId) {
    const key = PROFILE_ALIASES[profileId] || profileId;
    return {
      key: EMITTER_PROFILES[key] ? key : 'bio_mushroom',
      prof: EMITTER_PROFILES[key] || EMITTER_PROFILES.bio_mushroom,
    };
  }

  function _smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
    return t * t * (3 - 2 * t);
  }

  function _getEnvState() {
    const wx = global.HKWeatherUniforms || null;
    const nMix = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : ((typeof globalNightK !== 'undefined' && globalNightK) ? (Number(globalNightK.value) || 0) : 0);
    const sunsetK = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? (Number(globalSunsetK.value) || 0) : 0;
    const wMode = (global.WorldState && global.WorldState._weatherMode) || 'clear';
    const ts = (typeof TimeSystem !== 'undefined' && TimeSystem) || global.TimeSystem || (global.Hikarizaka && global.Hikarizaka.TimeSystem) || null;
    let hour = 10.0;
    if (ts && Number.isFinite(ts.hours)) hour = ts.hours;
    else if (ts && Number.isFinite(ts.timeOfDay)) hour = ts.timeOfDay;
    else if (global.WorldState && Number.isFinite(global.WorldState.timeOfDay)) hour = global.WorldState.timeOfDay;
    hour = ((hour % 24) + 24) % 24;
    const isStudio = !!(global.__HK_STUDIO_MODE || global.__hkStudio || (global.HIKARI_STAGE_CONFIG && global.HIKARI_STAGE_CONFIG.kind === 'studio'));
    return { nMix, sunsetK, wMode, hour, isStudio };
  }

  function _evalTimeWindow(hour, windows) {
    const list = Array.isArray(windows) && windows.length > 0 ? windows : DEFAULT_TIME_WINDOWS;
    let best = 0.0;
    for (let i = 0; i < list.length; i++) {
      const w = list[i];
      const f = Math.max(0.15, Number(w.feather) || 0.75);
      const wt = w.weight != null ? Number(w.weight) : 1.0;
      const h = (w.end > 24 && hour < 6) ? (hour + 24) : hour;
      const inK = _smoothstep(w.start - f, w.start + f * 0.5, h);
      const outK = 1.0 - _smoothstep(w.end - f * 0.5, w.end + f, h);
      const val = inK * outK * wt;
      if (val > best) best = val;
    }
    return best;
  }

  function _evalAngleWindow(elevDeg, angleWin) {
    const aw = angleWin || {};
    const minE = Number.isFinite(aw.minElevDeg) ? Number(aw.minElevDeg) : 20.0;
    const maxE = Number.isFinite(aw.maxElevDeg) ? Number(aw.maxElevDeg) : 70.0;
    const lowK = _smoothstep(minE - 6.0, minE + 5.0, elevDeg);
    const highK = 1.0 - _smoothstep(maxE - 6.0, maxE + 8.0, elevDeg);
    return lowK * highK;
  }

  // ===========================================================================
  // 子系统 B：全局发光体注册中心 (EmitterRegistry + 贴墙定向 SpotLight 防穿墙)
  // ===========================================================================
  function _analyzeWallProximity(parent, pos, wallSafeBounds) {
    if (!wallSafeBounds || typeof wallSafeBounds !== 'object') {
      return { minD: Infinity, inwardDir: null };
    }
    let wx = pos[0], wy = pos[1], wz = pos[2];
    if (parent && parent.position) {
      wx += Number(parent.position.x) || 0;
      wy += Number(parent.position.y) || 0;
      wz += Number(parent.position.z) || 0;
    }
    let minD = Infinity;
    let ix = 0, iz = 0;
    const nearThresh = 1.25;

    if (Number.isFinite(wallSafeBounds.minX)) {
      const d = Math.max(0, wx - wallSafeBounds.minX);
      minD = Math.min(minD, d);
      if (d < nearThresh) ix += (nearThresh - d);
    }
    if (Number.isFinite(wallSafeBounds.maxX)) {
      const d = Math.max(0, wallSafeBounds.maxX - wx);
      minD = Math.min(minD, d);
      if (d < nearThresh) ix -= (nearThresh - d);
    }
    if (Number.isFinite(wallSafeBounds.minZ)) {
      const d = Math.max(0, wz - wallSafeBounds.minZ);
      minD = Math.min(minD, d);
      if (d < nearThresh) iz += (nearThresh - d);
    }
    if (Number.isFinite(wallSafeBounds.maxZ)) {
      const d = Math.max(0, wallSafeBounds.maxZ - wz);
      minD = Math.min(minD, d);
      if (d < nearThresh) iz -= (nearThresh - d);
    }
    const len = Math.hypot(ix, iz);
    const inwardDir = len > 1e-4 ? [ix / len, -0.32, iz / len] : null;
    return { minD, inwardDir };
  }

  function registerEmitter(parent, profileId, opts) {
    const o = opts || {};
    const { key, prof } = _resolveProfile(profileId);
    const THREE_REF = _getTHREE();
    if (!THREE_REF || !THREE_REF.PointLight) return null;

    const color = o.color != null ? o.color : prof.color;
    let distance = Math.min(Math.max(0.50, Number(o.distance) || prof.distance), 8.5);
    const decay = Number.isFinite(o.decay) ? Number(o.decay) : prof.decay;
    const scaleI = o.intensityScale != null ? Number(o.intensityScale) : 1.0;
    let maxIntensity = Math.max(0, (o.maxIntensity != null ? Number(o.maxIntensity) : prof.maxIntensity) * scaleI);

    if (key === 'bio_firefly') {
      maxIntensity = Math.min(maxIntensity, 0.28);
    }

    const pos = Array.isArray(o.leadAnchor)
      ? o.leadAnchor
      : (Array.isArray(o.pos) ? o.pos : [0, Math.max(0.25, prof.floorClearance || 0.25), 0]);
    const baseX = Number(pos[0]) || 0;
    const baseY = Number(pos[1]) || 0;
    const baseZ = Number(pos[2]) || 0;

    const floorY = Number.isFinite(o.floorY) ? Number(o.floorY) : 0.0;
    const floorClearance = Number.isFinite(o.floorClearance) ? Number(o.floorClearance) : (prof.floorClearance || 0.0);
    const minLightY = floorY + floorClearance;

    const seed = Number(o.seed) || 1;
    const leadSeed = Array.isArray(o.leadSeed) && o.leadSeed.length >= 3
      ? [Number(o.leadSeed[0]) || 0, Number(o.leadSeed[1]) || 0.85, Number(o.leadSeed[2]) || 0.9]
      : [(seed * 1.6180339) % (Math.PI * 2), 0.78, 0.92];
    const driftAmp = Number.isFinite(o.driftAmp) ? Number(o.driftAmp) : (prof.drift || 0.28);

    // 墙体防穿墙策略：
    //   - 贴墙发光体（明确给出 inwardDir 或 bio_mushroom 距外墙 < 1.25m）：
    //     自动启用「朝室内定向宽角 SpotLight」，保留完整 3.6–4.2m 室内照明半径，外墙背面 0 漏光！
    //   - 室内中央发光体：按安全半径使用 PointLight，避免压死半径。
    let inwardDir = Array.isArray(o.inwardDir) && o.inwardDir.length >= 3
      ? [Number(o.inwardDir[0]) || 0, Number(o.inwardDir[1]) || -0.32, Number(o.inwardDir[2]) || 0]
      : null;
    const prox = _analyzeWallProximity(parent, [baseX, baseY, baseZ], o.wallSafeBounds);
    if (!inwardDir && key === 'bio_mushroom' && prox.inwardDir) {
      inwardDir = prox.inwardDir;
    }

    let light;
    let targetObj = null;
    let wallSafeMode = 'unbounded_pointlight';

    if (inwardDir && THREE_REF.SpotLight && key !== 'bio_firefly') {
      const iLen = Math.hypot(inwardDir[0], inwardDir[1], inwardDir[2]) || 1;
      const dx = inwardDir[0] / iLen;
      const dy = inwardDir[1] / iLen;
      const dz = inwardDir[2] / iLen;

      const spotAngle = Number.isFinite(o.spotAngle) ? Number(o.spotAngle) : (Math.PI * 0.42);
      const spotPenumbra = Number.isFinite(o.spotPenumbra) ? Number(o.spotPenumbra) : 0.78;
      light = new THREE_REF.SpotLight(color, 0, distance, spotAngle, spotPenumbra, decay);
      // 沿室内法向微偏 0.14m、抬高至菌伞上方 0.44m，朝室内斜下方投射宽角梦幻荧光
      const lx = baseX + dx * 0.14;
      const ly = Math.max(baseY + 0.44, minLightY);
      const lz = baseZ + dz * 0.14;
      light.position.set(lx, ly, lz);
      if (light.target && light.target.position) {
        light.target.position.set(lx + dx * 2.10, ly + dy * 1.45 - 0.12, lz + dz * 2.10);
        targetObj = light.target;
      }
      wallSafeMode = 'inward_spotlight';
    } else {
      if (o.wallSafeBounds && Number.isFinite(prox.minD)) {
        const margin = Number.isFinite(o.wallMargin) ? Number(o.wallMargin) : 0.08;
        const floorMinDist = (key === 'bio_mushroom') ? 2.40 : 0.45;
        distance = Math.min(distance, Math.max(floorMinDist, prox.minD + margin));
        wallSafeMode = 'interior_pointlight';
      }
      light = new THREE_REF.PointLight(color, 0, distance, decay);
      light.position.set(baseX, Math.max(baseY + (key === 'bio_mushroom' ? 0.34 : 0), minLightY), baseZ);
    }

    light.castShadow = false;
    light.name = o.name || `hkfx_${key}_${_emitters.length}`;
    light.userData = light.userData || {};
    light.userData.lightProfile = key;
    light.userData.lightPriority = o.priority != null ? Number(o.priority) : prof.priority;
    light.userData.wallSafeMode = wallSafeMode;
    light.userData.hkLightingFX = true;

    if (parent && typeof parent.add === 'function') {
      parent.add(light);
      if (targetObj) parent.add(targetObj);
    }
    if (global.HKLightBudgetGovernor && typeof global.HKLightBudgetGovernor.registerLight === 'function') {
      try { global.HKLightBudgetGovernor.registerLight(light); } catch (_e) {}
    }

    const rec = {
      id: light.name,
      profile: key,
      prof,
      light,
      targetObj,
      parent,
      baseX,
      baseY,
      baseZ,
      minLightY,
      leadSeed,
      driftAmp,
      maxIntensity,
      alwaysOn: !!o.alwaysOn,
      phase: leadSeed[0],
      wallSafeMode,
    };
    _emitters.push(rec);

    return {
      light,
      profile: key,
      maxIntensity,
      distance,
      wallSafeMode,
      record: rec,
      dispose() {
        const idx = _emitters.indexOf(rec);
        if (idx >= 0) _emitters.splice(idx, 1);
        if (light.parent) light.parent.remove(light);
        if (targetObj && targetObj.parent) targetObj.parent.remove(targetObj);
      },
    };
  }

  function _tickEmitter(rec, t, env) {
    const { prof, light } = rec;
    if (!light) return;

    if (rec.profile === 'bio_firefly' && !_fireflyLightEnabled) {
      light.intensity = 0;
      return;
    }

    const isSnow = (env.wMode === 'snow' || env.wMode === 'snowAfter');
    let weatherK = 1.0;
    if (rec.profile === 'bio_firefly') {
      weatherK = isSnow ? 0.0 : (env.wMode === 'storm' ? Math.min(prof.rainDim, 0.12) : (env.wMode === 'rain' ? prof.rainDim : 1.0));
    } else if (prof.rainDim < 1.0) {
      weatherK = (env.wMode === 'storm') ? Math.min(prof.rainDim, 0.15) : (env.wMode === 'rain' ? prof.rainDim : 1.0);
    }

    let nightRamp = rec.alwaysOn ? 1.0 : (env.nMix > 0.18 ? Math.min(1.0, (env.nMix - 0.18) / 0.48) : 0.0);
    if (env.isStudio && (rec.profile === 'bio_firefly' || rec.profile === 'bio_mushroom') && nightRamp < 0.70) {
      nightRamp = 0.70;
    }

    let wave = 1.0;
    if (prof.mode === 'lead_firefly') {
      const sx = rec.leadSeed[0];
      const sy = rec.leadSeed[1];
      const sz = rec.leadSeed[2];
      const amp = rec.driftAmp;
      const px = rec.baseX + amp * Math.sin(t * 0.46 * sy + sx);
      const rawPy = rec.baseY + (amp * 0.76) * Math.cos(t * 0.64 * sy + sx * 1.3);
      const pz = rec.baseZ + (amp * 0.90) * Math.sin(t * 0.40 * sy + sx * 2.1);
      const py = Math.max(rawPy, rec.minLightY);
      light.position.set(px, py, pz);
      const s = 0.5 + 0.5 * Math.sin(t * prof.freq * sz + sx);
      wave = prof.minMul + (1.0 - prof.minMul) * (s * s);
    } else if (prof.mode === 'breathe') {
      wave = prof.minMul + (1.0 - prof.minMul) * (0.5 + 0.5 * Math.sin(t * prof.freq + rec.phase));
    } else if (prof.mode === 'spark') {
      wave = Math.sin(t * prof.freq + rec.phase) > 0.2 ? 1.0 : prof.minMul;
    }

    light.intensity = rec.maxIntensity * nightRamp * wave * weatherK;
  }

  // ===========================================================================
  // 子系统 A1：屋顶裁切 + Alpha 隔离 Shadow-Map 体积大气 (addVolumetricZone)
  // ===========================================================================
  const VOLUMETRIC_VERTEX_SHADER = `
    varying vec3 vWorldPos;
    void main() {
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const VOLUMETRIC_FRAGMENT_SHADER = `
    #include <common>
    #include <packing>
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #if defined( SHADOWMAP_TYPE_PCF )
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #else
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #endif
    #endif

    varying vec3 vWorldPos;

    uniform float uTime;
    uniform mat4 uShadowMatrix;
    uniform float uShadowBias;
    uniform vec3 uSunDir;
    uniform vec3 uSunRight;
    uniform vec3 uSunUp;
    uniform vec3 uCamForward;
    uniform float uIsOrtho;
    uniform vec3 uBoxMin;
    uniform vec3 uBoxMax;
    uniform vec4 uRoofClip;
    uniform vec3 uTint;
    uniform float uStrength;
    uniform float uDensity;
    uniform float uStriation;
    uniform float uHeightFalloff;
    uniform float uSteps;

    float hkIgnNoise(vec2 p) {
      return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
    }

    float hkSampleShadowLit(vec3 worldP) {
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec4 sc = uShadowMatrix * vec4(worldP, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 0.00001);
        if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z < 0.0 || proj.z > 1.0) {
          return 0.0;
        }
        #if defined( SHADOWMAP_TYPE_PCF )
          return texture( directionalShadowMap[ 0 ], vec3( proj.xy, proj.z - uShadowBias ) );
        #else
          float sDepth = unpackRGBAToDepth( texture2D( directionalShadowMap[ 0 ], proj.xy ) );
          return ( proj.z - uShadowBias <= sDepth ) ? 1.0 : 0.0;
        #endif
      #else
        return 0.0;
      #endif
    }

    float hkBoxExitDist(vec3 ro, vec3 rd, vec3 bMin, vec3 bMax) {
      vec3 safeRd = vec3(
        abs(rd.x) < 0.00001 ? 0.00001 : rd.x,
        abs(rd.y) < 0.00001 ? 0.00001 : rd.y,
        abs(rd.z) < 0.00001 ? 0.00001 : rd.z
      );
      float tx = (safeRd.x > 0.0 ? (bMax.x - ro.x) : (bMin.x - ro.x)) / safeRd.x;
      float ty = (safeRd.y > 0.0 ? (bMax.y - ro.y) : (bMin.y - ro.y)) / safeRd.y;
      float tz = (safeRd.z > 0.0 ? (bMax.z - ro.z) : (bMin.z - ro.z)) / safeRd.z;
      return max(0.0, min(tx, min(ty, tz)));
    }

    float hkHGPhase(float cosTheta, float g) {
      float g2 = g * g;
      float denom = max(0.001, pow(1.0 + g2 - 2.0 * g * cosTheta, 1.5));
      return (1.0 - g2) / (4.0 * 3.14159265 * denom);
    }

    void main() {
      int iSteps = int(uSteps + 0.5);
      if (iSteps <= 0 || uStrength < 0.005) discard;

      vec3 rayDir = (uIsOrtho > 0.5)
        ? normalize(uCamForward)
        : normalize(vWorldPos - cameraPosition);

      float rayLen = hkBoxExitDist(vWorldPos, rayDir, uBoxMin, uBoxMax);
      if (rayLen < 0.05) discard;

      vec3 sunN = normalize(uSunDir);
      float viewDotSun = abs(dot(rayDir, sunN));
      float axialFade = 1.0 - smoothstep(0.74, 0.97, viewDotSun);
      float cosTheta = dot(rayDir, -sunN);
      float hg = clamp(hkHGPhase(cosTheta, 0.56) * 2.2, 0.65, 1.85);

      vec3 boxSpan = max(uBoxMax - uBoxMin, vec3(0.05));
      float jitter = hkIgnNoise(gl_FragCoord.xy);
      float stepLen = rayLen / float(iSteps);
      float stepWeight = stepLen * 0.32;
      float drift = uTime * 0.09;

      float accum = 0.0;
      for (int i = 0; i < 40; i++) {
        if (i >= iSteps) break;
        float dist = (float(i) + jitter) * stepLen;
        vec3 p = vWorldPos + rayDir * dist;

        // 屋顶人字坡包络面硬裁切：绝不渲染屋顶上方天空像素
        if (uRoofClip.w > 0.5) {
          float roofMaxY = uRoofClip.y - abs(p.z - uRoofClip.x) * uRoofClip.z;
          if (p.y > roofMaxY) continue;
        }

        float lit = hkSampleShadowLit(p);
        if (lit > 0.02) {
          vec3 uvw = clamp((p - uBoxMin) / boxSpan, 0.0, 1.0);
          vec3 edge = smoothstep(vec3(0.0), vec3(0.11), uvw) * (1.0 - smoothstep(vec3(0.89), vec3(1.0), uvw));
          float edgeFade = edge.x * edge.y * edge.z;
          // 顶部破口处更清透集中，向下自然过渡到室内地面
          float vGrad = mix(1.0 - uHeightFalloff, 1.32, pow(uvw.y, 0.65));

          // 3D 空气微尘自然密度起伏（无生硬 2D 窗帘条纹）
          float su = dot(p, uSunRight);
          float sv = dot(p, uSunUp);
          float haze = 0.78 + 0.22 * sin(su * 1.85 + drift) * cos(sv * 1.65 - drift * 0.7);
          float micro = 0.86 + 0.14 * sin(su * 3.90 - sv * 2.10 + drift * 0.5);
          float modVal = mix(1.0, haze * micro, uStriation * 0.65);

          accum += lit * edgeFade * vGrad * modVal * stepWeight;
        }
      }

      float optical = accum * uDensity * uStrength * axialFade * hg;
      float energy = clamp((1.0 - exp(-optical * 2.15)) * 0.42, 0.0, 0.38);
      if (energy < 0.002) discard;
      // Alpha 输出严格为 0.0，配合 CustomBlending (ONE/ONE RGB, ZERO/ONE Alpha) 实现天空零污染
      gl_FragColor = vec4(uTint * energy, 0.0);
    }
  `;

  function addVolumetricZone(spec) {
    if (!spec || typeof spec !== 'object') return null;
    const THREE_REF = _getTHREE();
    if (!THREE_REF || !THREE_REF.BoxGeometry || !THREE_REF.ShaderMaterial) return null;
    _ensureScratch(THREE_REF);

    const id = spec.id || `vol_zone_${_volumetricZones.length}`;
    const existing = _volumetricZones.find((z) => z.id === id);
    if (existing) return existing;

    const b = spec.bounds || {};
    const bMin = Array.isArray(b.min)
      ? [Number(b.min[0]) || 0, Number(b.min[1]) || 0, Number(b.min[2]) || 0]
      : [Number(b.minX) || -4, Number(b.minY) || 0, Number(b.minZ) || -4];
    const bMax = Array.isArray(b.max)
      ? [Number(b.max[0]) || 1, Number(b.max[1]) || 1, Number(b.max[2]) || 1]
      : [Number(b.maxX) || 4, Number(b.maxY) || 6, Number(b.maxZ) || 4];

    const sx = Math.max(0.2, bMax[0] - bMin[0]);
    const sy = Math.max(0.2, bMax[1] - bMin[1]);
    const sz = Math.max(0.2, bMax[2] - bMin[2]);
    const cx = (bMin[0] + bMax[0]) * 0.5;
    const cy = (bMin[1] + bMax[1]) * 0.5;
    const cz = (bMin[2] + bMax[2]) * 0.5;

    const rc = spec.roofClip || null;
    const roofClipVec = rc
      ? new THREE_REF.Vector4(Number(rc.ridgeZ) || 0, Number(rc.ridgeY) || 7.0, Number(rc.slope) || 0, 1.0)
      : new THREE_REF.Vector4(0, 999.0, 0, 0.0);

    const customUniforms = {
      uTime: { value: 0.0 },
      uShadowMatrix: { value: new THREE_REF.Matrix4() },
      uShadowBias: { value: Number.isFinite(spec.shadowBias) ? Number(spec.shadowBias) : 0.0022 },
      uSunDir: { value: new THREE_REF.Vector3(0.45, 0.78, 0.42).normalize() },
      uSunRight: { value: new THREE_REF.Vector3(1, 0, 0) },
      uSunUp: { value: new THREE_REF.Vector3(0, 1, 0) },
      uCamForward: { value: new THREE_REF.Vector3(0, -0.5, -0.866).normalize() },
      uIsOrtho: { value: 1.0 },
      uBoxMin: { value: new THREE_REF.Vector3(bMin[0], bMin[1], bMin[2]) },
      uBoxMax: { value: new THREE_REF.Vector3(bMax[0], bMax[1], bMax[2]) },
      uRoofClip: { value: roofClipVec },
      uTint: { value: new THREE_REF.Color(0xfff2cf) },
      uStrength: { value: Number.isFinite(spec.power) ? Number(spec.power) : 0.48 },
      uDensity: { value: Number.isFinite(spec.density) ? Number(spec.density) : 0.65 },
      uStriation: { value: Number.isFinite(spec.striation) ? Number(spec.striation) : 0.78 },
      uHeightFalloff: { value: Number.isFinite(spec.heightFalloff) ? Number(spec.heightFalloff) : 0.28 },
      uSteps: { value: _quality === 'high' ? 40.0 : (_quality === 'medium' ? 24.0 : 0.0) },
    };

    const uniforms = (THREE_REF.UniformsUtils && THREE_REF.UniformsLib && THREE_REF.UniformsLib.lights)
      ? THREE_REF.UniformsUtils.merge([THREE_REF.UniformsLib.lights, customUniforms])
      : customUniforms;
    if (typeof clockUniform !== 'undefined' && clockUniform) {
      uniforms.uTime = clockUniform;
    }

    const material = _applyAlphaSafeAdditive(new THREE_REF.ShaderMaterial({
      uniforms,
      vertexShader: VOLUMETRIC_VERTEX_SHADER,
      fragmentShader: VOLUMETRIC_FRAGMENT_SHADER,
      lights: true,
      depthTest: true,
      side: THREE_REF.FrontSide,
    }), THREE_REF);

    const geo = new THREE_REF.BoxGeometry(sx, sy, sz);
    const mesh = new THREE_REF.Mesh(geo, material);
    mesh.position.set(cx, cy, cz);
    mesh.name = `hkfx_vol_${id}`;
    mesh.renderOrder = 6;
    mesh.castShadow = false;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    mesh.userData = mesh.userData || {};
    mesh.userData.hkVolumetricZone = id;
    mesh.userData.noBatch = true;

    const parent = spec.parent || ((typeof effects !== 'undefined' && effects) ? effects : ((typeof scene !== 'undefined' && scene) ? scene : null));
    if (parent && typeof parent.add === 'function') {
      parent.add(mesh);
    }

    const rec = {
      id,
      mesh,
      material,
      uniforms,
      basePower: Number.isFinite(spec.power) ? Number(spec.power) : 0.48,
      timeWindows: Array.isArray(spec.timeWindows) ? spec.timeWindows : null,
      angleWindow: spec.angleWindow || null,
      bounds: { min: bMin, max: bMax },
      roofClip: rc,
      dispose() {
        const idx = _volumetricZones.indexOf(rec);
        if (idx >= 0) _volumetricZones.splice(idx, 1);
        if (mesh.parent) mesh.parent.remove(mesh);
        geo.dispose();
        material.dispose();
      },
    };
    _volumetricZones.push(rec);
    return rec;
  }

  // ===========================================================================
  // 子系统 A2：新海诚电影感 Shadow-Masked 破口多缕斜射光丝 + 受光浮尘 (addApertureRays)
  // ===========================================================================
  const SHINKAI_RAY_VERTEX_SHADER = `
    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vWorldNormal = normalize(mat3(modelMatrix) * normal);
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const SHINKAI_RAY_FRAGMENT_SHADER = `
    #include <common>
    #include <packing>
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #if defined( SHADOWMAP_TYPE_PCF )
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #else
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #endif
    #endif

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;

    uniform float uTime;
    uniform mat4 uShadowMatrix;
    uniform float uShadowBias;
    uniform vec3 uSunDir;
    uniform vec3 uSunRight;
    uniform vec3 uCamForward;
    uniform float uIsOrtho;
    uniform vec3 uTint;
    uniform float uStrength;
    uniform float uPhase;
    uniform vec4 uRoofClip;

    float hkSampleShadow(vec3 worldP) {
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec4 sc = uShadowMatrix * vec4(worldP, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 0.00001);
        if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z < 0.0 || proj.z > 1.0) {
          return 0.0;
        }
        #if defined( SHADOWMAP_TYPE_PCF )
          return texture( directionalShadowMap[ 0 ], vec3( proj.xy, proj.z - uShadowBias ) );
        #else
          float sDepth = unpackRGBAToDepth( texture2D( directionalShadowMap[ 0 ], proj.xy ) );
          return ( proj.z - uShadowBias <= sDepth ) ? 1.0 : 0.0;
        #endif
      #else
        return 1.0;
      #endif
    }

    void main() {
      if (uStrength < 0.004) discard;
      if (uRoofClip.w > 0.5) {
        float roofMaxY = uRoofClip.y - abs(vWorldPos.z - uRoofClip.x) * uRoofClip.z;
        if (vWorldPos.y > roofMaxY) discard;
      }

      // 3-tap 沿光轴侧向轻采 ShadowMap，让真实椽条与树枝在光丝中切出锐利亮暗缝
      float s0 = hkSampleShadow(vWorldPos);
      float s1 = hkSampleShadow(vWorldPos + uSunRight * 0.045);
      float s2 = hkSampleShadow(vWorldPos - uSunRight * 0.045);
      float shadowMask = s0 * 0.52 + (s1 + s2) * 0.24;
      // 保留极低底噪以防止窄缝 PCF 抖动闪烁，同时完全受真实遮挡主导
      float lit = smoothstep(0.08, 0.72, shadowMask);
      if (lit < 0.01) discard;

      // 纵向：顶部破口清亮集中（顶部 10% 柔边消除硬切线），向下丝滑发散并在落地端柔和消融
      float topFeather = smoothstep(1.0, 0.88, vUv.y);
      float botFeather = smoothstep(0.0, 0.24, vUv.y);
      float vGrad = topFeather * botFeather * mix(0.32, 1.35, pow(vUv.y, 0.62));

      // 横向柔边（彻底杜绝硬片边缘）
      float lat = sin(clamp(vUv.x, 0.0, 1.0) * 3.14159265);
      float latFade = pow(max(0.0, lat), 1.45);

      // 新海诚电影感：4~6 缕纤细锐利斜射光丝 + 缓慢空气浮尘流明波动
      float drift = uTime * 0.16 + uPhase;
      float r1 = pow(0.5 + 0.5 * sin(vUv.x * 18.8495 + uPhase * 2.1 + drift * 0.35), 3.4);
      float r2 = pow(0.5 + 0.5 * sin(vUv.x * 31.4159 - uPhase * 1.4 - drift * 0.25), 4.2);
      float r3 = pow(0.5 + 0.5 * sin(vUv.x * 9.4247 + uPhase * 0.8), 2.0);
      float filaments = 0.22 + 0.78 * clamp(r1 * 0.58 + r2 * 0.34 + r3 * 0.32, 0.0, 1.25);

      // 视角法向防掠射硬边 + 防俯视爆白
      vec3 viewDir = (uIsOrtho > 0.5)
        ? normalize(-uCamForward)
        : normalize(cameraPosition - vWorldPos);
      float faceK = smoothstep(0.08, 0.42, abs(dot(normalize(vWorldNormal), viewDir)));
      float axialFade = 1.0 - smoothstep(0.76, 0.96, abs(dot(viewDir, normalize(uSunDir))));

      float energy = lit * vGrad * latFade * filaments * faceK * axialFade * uStrength;
      energy = clamp(energy, 0.0, 0.46);
      if (energy < 0.002) discard;

      // 丝芯略带暖白高光，外缘保留太阳/月光色温；Alpha 严格 0.0
      vec3 col = mix(uTint, vec3(1.0, 0.985, 0.94), clamp(filaments * 0.28, 0.0, 0.32));
      gl_FragColor = vec4(col * energy, 0.0);
    }
  `;

  const SHINKAI_DUST_VERTEX_SHADER = `
    attribute vec4 aSeed;
    varying float vAlpha;
    varying vec3 vWorldPos;

    uniform float uTime;
    uniform float uStrength;
    uniform vec3 uRayDir;
    uniform float uRayLen;

    void main() {
      float tAlong = fract(aSeed.x + uTime * (0.012 + aSeed.y * 0.010));
      float spread = 0.14 + tAlong * 0.34;
      vec3 drift = vec3(
        sin(uTime * 0.55 + aSeed.z * 6.2831) * spread,
        cos(uTime * 0.42 + aSeed.w * 6.2831) * 0.08,
        cos(uTime * 0.48 + aSeed.z * 4.7123) * spread
      );
      vec3 p = position + uRayDir * (tAlong * uRayLen) + drift;
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldPos = wp.xyz;

      float edgeY = smoothstep(0.02, 0.18, tAlong) * (1.0 - smoothstep(0.82, 0.98, tAlong));
      float twinkle = 0.55 + 0.45 * sin(uTime * (1.6 + aSeed.y * 2.2) + aSeed.z * 12.566);
      vAlpha = edgeY * twinkle * uStrength;

      vec4 mv = viewMatrix * wp;
      gl_Position = projectionMatrix * mv;
      gl_PointSize = clamp((2.6 + aSeed.w * 3.4) * (18.0 / max(6.0, -mv.z)), 1.8, 7.5);
    }
  `;

  const SHINKAI_DUST_FRAGMENT_SHADER = `
    #include <common>
    #include <packing>
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #if defined( SHADOWMAP_TYPE_PCF )
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #else
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #endif
    #endif

    varying float vAlpha;
    varying vec3 vWorldPos;

    uniform mat4 uShadowMatrix;
    uniform float uShadowBias;
    uniform vec3 uTint;

    float hkSampleDustShadow(vec3 worldP) {
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec4 sc = uShadowMatrix * vec4(worldP, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 0.00001);
        if (proj.x < 0.002 || proj.x > 0.998 || proj.y < 0.002 || proj.y > 0.998 || proj.z < 0.0 || proj.z > 1.0) {
          return 0.0;
        }
        #if defined( SHADOWMAP_TYPE_PCF )
          return texture( directionalShadowMap[ 0 ], vec3( proj.xy, proj.z - uShadowBias ) );
        #else
          float sDepth = unpackRGBAToDepth( texture2D( directionalShadowMap[ 0 ], proj.xy ) );
          return ( proj.z - uShadowBias <= sDepth ) ? 1.0 : 0.0;
        #endif
      #else
        return 1.0;
      #endif
    }

    void main() {
      vec2 c = gl_PointCoord - vec2(0.5);
      float r2 = dot(c, c);
      if (r2 > 0.25) discard;
      float disc = pow(1.0 - r2 * 4.0, 2.2);
      float lit = hkSampleDustShadow(vWorldPos);
      float e = disc * vAlpha * (0.18 + 0.82 * lit);
      if (e < 0.004) discard;
      vec3 col = mix(uTint, vec3(1.0, 0.99, 0.94), 0.45);
      gl_FragColor = vec4(col * e, 0.0);
    }
  `;

  function _buildCrossedRibbonGeometry(THREE_REF, topW, botW) {
    // 2 张交叉光片（±30° 绕局部 Y 轴），局部 Y 从 0（破口顶部）向下延伸至 -1（落地端）
    // uv.y = 1.0 在顶部破口，uv.y = 0.0 在底部落地端
    const positions = [];
    const normals = [];
    const uvs = [];
    const indices = [];
    const angles = [-Math.PI / 6, Math.PI / 6];
    for (let p = 0; p < angles.length; p++) {
      const a = angles[p];
      const ca = Math.cos(a), sa = Math.sin(a);
      const nx = -sa, nz = ca;
      const base = p * 4;
      const hwTop = topW * 0.5;
      const hwBot = botW * 0.5;
      // 0: top-left, 1: top-right, 2: bot-right, 3: bot-left
      positions.push(
        -hwTop * ca, 0.0, -hwTop * sa,
         hwTop * ca, 0.0,  hwTop * sa,
         hwBot * ca, -1.0,  hwBot * sa,
        -hwBot * ca, -1.0, -hwBot * sa
      );
      for (let k = 0; k < 4; k++) normals.push(nx, 0.0, nz);
      uvs.push(0, 1, 1, 1, 1, 0, 0, 0);
      indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
    }
    const geo = new THREE_REF.BufferGeometry();
    geo.setAttribute('position', new THREE_REF.Float32BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE_REF.Float32BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE_REF.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  function _computeRayClipLen(origin, rayDir, floorY, bounds, maxLen) {
    let best = Number.isFinite(maxLen) ? maxLen : 7.0;
    if (Number.isFinite(floorY) && rayDir.y < -0.02) {
      const tf = (floorY - origin[1]) / rayDir.y;
      if (tf > 0) best = Math.min(best, tf);
    }
    if (bounds && bounds.min && bounds.max) {
      const mn = bounds.min;
      const mx = bounds.max;
      if (rayDir.x > 1e-4) best = Math.min(best, (mx[0] - origin[0]) / rayDir.x);
      else if (rayDir.x < -1e-4) best = Math.min(best, (mn[0] - origin[0]) / rayDir.x);
      if (rayDir.y > 1e-4) best = Math.min(best, (mx[1] - origin[1]) / rayDir.y);
      else if (rayDir.y < -1e-4) best = Math.min(best, (mn[1] - origin[1]) / rayDir.y);
      if (rayDir.z > 1e-4) best = Math.min(best, (mx[2] - origin[2]) / rayDir.z);
      else if (rayDir.z < -1e-4) best = Math.min(best, (mn[2] - origin[2]) / rayDir.z);
    }
    return Math.max(0.22, Math.min(Number.isFinite(maxLen) ? maxLen : 7.0, best));
  }

  /**
   * 创建新海诚电影感 Shadow-Masked 破口斜射光丝组 + 同步受光浮尘
   */
  function addApertureRays(spec) {
    if (!spec || typeof spec !== 'object' || !Array.isArray(spec.apertures) || !spec.apertures.length) return null;
    const THREE_REF = _getTHREE();
    if (!THREE_REF || !THREE_REF.BufferGeometry || !THREE_REF.ShaderMaterial) return null;
    _ensureScratch(THREE_REF);

    const id = spec.id || `aperture_rays_${_apertureRaySystems.length}`;
    const existing = _apertureRaySystems.find((r) => r.id === id);
    if (existing) return existing;

    const parent = spec.parent || ((typeof effects !== 'undefined' && effects) ? effects : ((typeof scene !== 'undefined' && scene) ? scene : null));
    const root = new THREE_REF.Group();
    root.name = `hkfx_rays_${id}`;
    root.userData = { hkApertureRays: id, noBatch: true };
    if (parent && typeof parent.add === 'function') parent.add(root);

    const b = spec.bounds || null;
    const normBounds = b ? {
      min: Array.isArray(b.min) ? b.min : [Number(b.minX) || -20, Number(b.minY) || -5, Number(b.minZ) || -20],
      max: Array.isArray(b.max) ? b.max : [Number(b.maxX) || 20, Number(b.maxY) || 12, Number(b.maxZ) || 20],
    } : null;

    const rc = spec.roofClip || null;
    const roofClipVec = rc
      ? new THREE_REF.Vector4(Number(rc.ridgeZ) || 0, Number(rc.ridgeY) || 7.0, Number(rc.slope) || 0, 1.0)
      : new THREE_REF.Vector4(0, 999.0, 0, 0.0);

    const rays = [];
    for (let i = 0; i < spec.apertures.length; i++) {
      const ap = spec.apertures[i];
      const origin = Array.isArray(ap.origin) ? ap.origin.slice(0, 3) : [0, 5, 0];
      const topW = Number(ap.topWidth) || 0.48;
      const botW = Number(ap.botWidth) || (topW * 2.15);
      const maxLen = Number(ap.maxLen) || 5.8;
      const power = Number.isFinite(ap.power) ? Number(ap.power) : (Number.isFinite(spec.power) ? Number(spec.power) : 0.34);

      const customUniforms = {
        uTime: { value: 0.0 },
        uShadowMatrix: { value: new THREE_REF.Matrix4() },
        uShadowBias: { value: Number.isFinite(spec.shadowBias) ? Number(spec.shadowBias) : 0.0024 },
        uSunDir: { value: new THREE_REF.Vector3(0.45, 0.78, 0.42).normalize() },
        uSunRight: { value: new THREE_REF.Vector3(1, 0, 0) },
        uCamForward: { value: new THREE_REF.Vector3(0, -0.5, -0.866).normalize() },
        uIsOrtho: { value: 1.0 },
        uTint: { value: new THREE_REF.Color(0xfff2cf) },
        uStrength: { value: power },
        uPhase: { value: i * 1.37 + 0.45 },
        uRoofClip: { value: roofClipVec.clone() },
      };
      const uniforms = (THREE_REF.UniformsUtils && THREE_REF.UniformsLib && THREE_REF.UniformsLib.lights)
        ? THREE_REF.UniformsUtils.merge([THREE_REF.UniformsLib.lights, customUniforms])
        : customUniforms;
      if (typeof clockUniform !== 'undefined' && clockUniform) uniforms.uTime = clockUniform;

      const mat = _applyAlphaSafeAdditive(new THREE_REF.ShaderMaterial({
        uniforms,
        vertexShader: SHINKAI_RAY_VERTEX_SHADER,
        fragmentShader: SHINKAI_RAY_FRAGMENT_SHADER,
        lights: true,
        depthTest: true,
        side: THREE_REF.DoubleSide,
      }), THREE_REF);

      const geo = _buildCrossedRibbonGeometry(THREE_REF, topW, botW);
      const mesh = new THREE_REF.Mesh(geo, mat);
      mesh.position.set(origin[0], origin[1], origin[2]);
      mesh.renderOrder = 7;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      mesh.userData = { hkApertureRay: `${id}_${i}`, noBatch: true };
      root.add(mesh);

      rays.push({
        origin,
        floorY: Number.isFinite(ap.floorY) ? Number(ap.floorY) : (Number.isFinite(spec.floorY) ? Number(spec.floorY) : 0.0),
        maxLen,
        basePower: power,
        mesh,
        geo,
        mat,
        uniforms,
      });
    }

    // 同步受光浮尘粒子（严格分布在各破口光丝内，仅在受光且时段有效时闪烁）
    let dustObj = null;
    const dustCount = Number.isFinite(spec.dustCount) ? Math.max(0, Math.floor(spec.dustCount)) : 48;
    if (dustCount > 0 && THREE_REF.Points) {
      const dPos = new Float32Array(dustCount * 3);
      const dSeed = new Float32Array(dustCount * 4);
      let s = 1337 + _apertureRaySystems.length * 97;
      const rnd = () => { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; };
      for (let i = 0; i < dustCount; i++) {
        const ap = rays[i % rays.length];
        dPos[i * 3 + 0] = ap.origin[0] + (rnd() - 0.5) * 0.36;
        dPos[i * 3 + 1] = ap.origin[1] - rnd() * 0.18;
        dPos[i * 3 + 2] = ap.origin[2] + (rnd() - 0.5) * 0.36;
        dSeed[i * 4 + 0] = rnd();
        dSeed[i * 4 + 1] = rnd();
        dSeed[i * 4 + 2] = rnd();
        dSeed[i * 4 + 3] = rnd();
      }
      const dGeo = new THREE_REF.BufferGeometry();
      dGeo.setAttribute('position', new THREE_REF.BufferAttribute(dPos, 3));
      dGeo.setAttribute('aSeed', new THREE_REF.BufferAttribute(dSeed, 4));
      const dCustom = {
        uTime: { value: 0.0 },
        uShadowMatrix: { value: new THREE_REF.Matrix4() },
        uShadowBias: { value: 0.0024 },
        uTint: { value: new THREE_REF.Color(0xfff2cf) },
        uStrength: { value: 0.72 },
        uRayDir: { value: new THREE_REF.Vector3(-0.45, -0.78, -0.42).normalize() },
        uRayLen: { value: 3.2 },
      };
      const dUniforms = (THREE_REF.UniformsUtils && THREE_REF.UniformsLib && THREE_REF.UniformsLib.lights)
        ? THREE_REF.UniformsUtils.merge([THREE_REF.UniformsLib.lights, dCustom])
        : dCustom;
      if (typeof clockUniform !== 'undefined' && clockUniform) dUniforms.uTime = clockUniform;

      const dMat = _applyAlphaSafeAdditive(new THREE_REF.ShaderMaterial({
        uniforms: dUniforms,
        vertexShader: SHINKAI_DUST_VERTEX_SHADER,
        fragmentShader: SHINKAI_DUST_FRAGMENT_SHADER,
        lights: true,
        depthTest: true,
      }), THREE_REF);
      const dPoints = new THREE_REF.Points(dGeo, dMat);
      dPoints.renderOrder = 8;
      dPoints.receiveShadow = true;
      dPoints.frustumCulled = false;
      dPoints.userData = { hkApertureDust: id, noBatch: true };
      root.add(dPoints);
      dustObj = { points: dPoints, geo: dGeo, mat: dMat, uniforms: dUniforms };
    }

    const rec = {
      id,
      root,
      rays,
      dust: dustObj,
      bounds: normBounds,
      timeWindows: Array.isArray(spec.timeWindows) ? spec.timeWindows : null,
      angleWindow: spec.angleWindow || null,
      dispose() {
        const idx = _apertureRaySystems.indexOf(rec);
        if (idx >= 0) _apertureRaySystems.splice(idx, 1);
        rays.forEach((r) => { r.geo.dispose(); r.mat.dispose(); });
        if (dustObj) { dustObj.geo.dispose(); dustObj.mat.dispose(); }
        if (root.parent) root.parent.remove(root);
      },
    };
    _apertureRaySystems.push(rec);
    return rec;
  }

  function bindShadowUniforms(material) {
    if (!material || !material.uniforms) return null;
    const THREE_REF = _getTHREE();
    if (!THREE_REF) return null;
    _ensureScratch(THREE_REF);
    if (!material.uniforms.uShadowMatrix) material.uniforms.uShadowMatrix = { value: new THREE_REF.Matrix4() };
    if (!material.uniforms.uShadowStrength) material.uniforms.uShadowStrength = { value: 1.0 };
    _shadowBoundMaterials.push(material);
    return material;
  }

  function _tickVolumetrics(t, env) {
    if (_volumetricZones.length === 0 && _apertureRaySystems.length === 0 && _shadowBoundMaterials.length === 0) return;
    const THREE_REF = _getTHREE();
    if (!THREE_REF) return;
    _ensureScratch(THREE_REF);

    const sunObj = (typeof sun !== 'undefined' && sun) ? sun : (global.sun || null);
    const camObj = (global.__hkBinocularActive && global.__hkBinoCamera)
      ? global.__hkBinoCamera
      : ((typeof camera !== 'undefined' && camera) ? camera : (global.camera || null));

    const hasShadowMatrix = !!(sunObj && sunObj.shadow && sunObj.shadow.matrix);

    if (typeof globalSunDir !== 'undefined' && globalSunDir && globalSunDir.value) {
      _tmpSunDir.copy(globalSunDir.value).normalize();
    } else if (sunObj && sunObj.position && sunObj.target) {
      _tmpSunDir.copy(sunObj.position).sub(sunObj.target.position).normalize();
    }
    _tmpRayDir.copy(_tmpSunDir).negate().normalize();

    if (Math.abs(_tmpSunDir.y) > 0.96) {
      _tmpWorldUp.set(0, 0, 1);
    } else {
      _tmpWorldUp.set(0, 1, 0);
    }
    _tmpSunRight.crossVectors(_tmpWorldUp, _tmpSunDir).normalize();
    _tmpSunUp.crossVectors(_tmpSunDir, _tmpSunRight).normalize();

    const isOrtho = !!(camObj && camObj.isOrthographicCamera);
    if (camObj && typeof camObj.getWorldDirection === 'function') {
      camObj.getWorldDirection(_tmpCamFwd);
    }

    // 24h 平滑色温：晨/午清透暖金 -> 黄昏琥珀橘 -> 晴夜清冷银蓝月光
    _tmpTint.copy(_tmpDayTint);
    if (env.sunsetK > 0.005) {
      _tmpTint.lerp(_tmpSunsetTint, Math.min(1.0, env.sunsetK * 0.85));
    }
    if (env.nMix > 0.005) {
      _tmpTint.lerp(_tmpNightTint, Math.min(1.0, env.nMix * 0.92));
    }

    const weatherFade = env.wMode === 'storm' ? 0.08 : (env.wMode === 'rain' ? 0.22 : (env.wMode === 'snow' ? 0.30 : 1.0));
    const elevDeg = Math.asin(Math.max(-1, Math.min(1, _tmpSunDir.y))) * (180 / Math.PI);
    const stepCount = _quality === 'high' ? 40.0 : (_quality === 'medium' ? 24.0 : 0.0);

    let maxZoneMul = 0.0;
    for (let i = 0; i < _volumetricZones.length; i++) {
      const z = _volumetricZones[i];
      const u = z.uniforms;
      if (u.uTime && (typeof clockUniform === 'undefined' || u.uTime !== clockUniform)) {
        u.uTime.value = t;
      }
      if (hasShadowMatrix) u.uShadowMatrix.value.copy(sunObj.shadow.matrix);
      u.uSunDir.value.copy(_tmpSunDir);
      u.uSunRight.value.copy(_tmpSunRight);
      u.uSunUp.value.copy(_tmpSunUp);
      u.uCamForward.value.copy(_tmpCamFwd);
      u.uIsOrtho.value = isOrtho ? 1.0 : 0.0;
      u.uTint.value.copy(_tmpTint);

      const timeK = _evalTimeWindow(env.hour, z.timeWindows);
      const angleK = _evalAngleWindow(elevDeg, z.angleWindow);
      const zoneMul = weatherFade * timeK * angleK;
      if (zoneMul > maxZoneMul) maxZoneMul = zoneMul;

      u.uStrength.value = z.basePower * zoneMul;
      u.uSteps.value = stepCount;
      z.mesh.visible = (stepCount > 0 && zoneMul > 0.01);
    }

    // 更新所有新海诚电影感破口多缕光丝 + 受光浮尘
    for (let i = 0; i < _apertureRaySystems.length; i++) {
      const sys = _apertureRaySystems[i];
      const timeK = _evalTimeWindow(env.hour, sys.timeWindows);
      const angleK = _evalAngleWindow(elevDeg, sys.angleWindow);
      const zoneMul = (_quality === 'off') ? 0.0 : (weatherFade * timeK * angleK);
      if (zoneMul > maxZoneMul) maxZoneMul = zoneMul;

      const active = (zoneMul > 0.01 && _tmpRayDir.y < -0.15);
      sys.root.visible = active;
      if (!active) continue;

      let avgLen = 0.0;
      for (let j = 0; j < sys.rays.length; j++) {
        const r = sys.rays[j];
        const curLen = _computeRayClipLen(r.origin, _tmpRayDir, r.floorY, sys.bounds, r.maxLen);
        avgLen += curLen;
        r.mesh.quaternion.setFromUnitVectors(_tmpDownAxis, _tmpRayDir);
        r.mesh.scale.set(1, curLen, 1);

        const u = r.uniforms;
        if (u.uTime && (typeof clockUniform === 'undefined' || u.uTime !== clockUniform)) u.uTime.value = t;
        if (hasShadowMatrix) u.uShadowMatrix.value.copy(sunObj.shadow.matrix);
        u.uSunDir.value.copy(_tmpSunDir);
        u.uSunRight.value.copy(_tmpSunRight);
        u.uCamForward.value.copy(_tmpCamFwd);
        u.uIsOrtho.value = isOrtho ? 1.0 : 0.0;
        u.uTint.value.copy(_tmpTint);
        u.uStrength.value = r.basePower * zoneMul;
      }

      if (sys.dust) {
        const du = sys.dust.uniforms;
        if (du.uTime && (typeof clockUniform === 'undefined' || du.uTime !== clockUniform)) du.uTime.value = t;
        if (hasShadowMatrix) du.uShadowMatrix.value.copy(sunObj.shadow.matrix);
        du.uTint.value.copy(_tmpTint);
        du.uRayDir.value.copy(_tmpRayDir);
        du.uRayLen.value = Math.max(0.8, avgLen / Math.max(1, sys.rays.length));
        du.uStrength.value = 0.78 * zoneMul;
      }
    }

    for (let i = 0; i < _shadowBoundMaterials.length; i++) {
      const m = _shadowBoundMaterials[i];
      if (!m || !m.uniforms) continue;
      if (hasShadowMatrix && m.uniforms.uShadowMatrix) m.uniforms.uShadowMatrix.value.copy(sunObj.shadow.matrix);
      if (m.uniforms.uShadowStrength) m.uniforms.uShadowStrength.value = maxZoneMul;
    }
  }

  function tick(dt, elapsed, _ev) {
    const t = Number.isFinite(elapsed) ? elapsed : 0;
    const env = _getEnvState();
    for (let i = 0; i < _emitters.length; i++) {
      _tickEmitter(_emitters[i], t, env);
    }
    _tickVolumetrics(t, env);
  }

  const api = {
    version: '3.0.0',
    EMITTER_PROFILES,
    DEFAULT_TIME_WINDOWS,
    registerEmitter,
    addVolumetricZone,
    addApertureRays,
    bindShadowUniforms,
    getEmitters() { return _emitters.slice(); },
    getVolumetricZones() { return _volumetricZones.slice(); },
    getApertureRaySystems() { return _apertureRaySystems.slice(); },
    setQuality(q) {
      if (q === 'high' || q === 'medium' || q === 'off') _quality = q;
      return _quality;
    },
    getQuality() { return _quality; },
    setFireflyLightEnabled(flag) {
      _fireflyLightEnabled = !!flag;
      return _fireflyLightEnabled;
    },
    isFireflyLightEnabled() { return _fireflyLightEnabled; },
    get budget() { return global.HKLightBudgetGovernor || null; },
    tick,
  };

  global.HKLightingFX = api;
  HKRuntime.lightingFX = api;
})(typeof window !== 'undefined' ? window : globalThis);
