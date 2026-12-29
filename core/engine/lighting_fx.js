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

  // Fallback mirrors core/engine/lighting_profiles.js (single source of truth) so
  // standalone/offline builds stay numerically identical to the SSOT table.
  function _fallbackEmitterProfiles() {
    const P = {};
    const _fireflyFallback = {
      bio_firefly: {
        color: 0xe6ff7a, distance: 3.20, decay: 1.75, maxIntensity: 1.15, priority: 2,
        mode: 'lead_firefly', freq: 1.75, minMul: 0.45, drift: 0.28, floorClearance: 0.58,
        rainDim: 0.28, penumbra: 0.90, spotPenumbra: 0.90,
      },
    };
    P.bio_firefly = Object.freeze(_fireflyFallback.bio_firefly);
    P.bio_mushroom = Object.freeze({
      color: 0x3ef5dc, distance: 4.80, decay: 1.65, maxIntensity: 2.60, priority: 2,
      mode: 'breathe', freq: 1.05, minMul: 0.80, drift: 0.0, floorClearance: 0.32,
      rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88,
    });
    P.cave_ambient_bio = Object.freeze({
      color: 0x3ef5dc, distance: 8.50, decay: 1.55, maxIntensity: 5.20, priority: 3,
      mode: 'breathe', freq: 0.72, minMul: 0.88, drift: 0.0, floorClearance: 0.35,
      rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88,
    });
    P.bio_fish = Object.freeze({
      color: 0x52fff0, distance: 3.40, decay: 1.60, maxIntensity: 2.20, priority: 1,
      mode: 'breathe', freq: 1.85, minMul: 0.72, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88,
    });
    P.fixture_warm = Object.freeze({
      color: 0xffbe6b, distance: 5.20, decay: 1.65, maxIntensity: 2.20, priority: 2,
      mode: 'steady', freq: 0.0, minMul: 1.00, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, penumbra: 0.90, spotPenumbra: 0.90,
    });
    P.fixture_point = Object.freeze({
      color: 0xffd7a8, distance: 5.50, decay: 1.65, maxIntensity: 2.30, priority: 2,
      mode: 'steady', freq: 0.0, minMul: 1.0, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, penumbra: 0.90, spotPenumbra: 0.90,
    });
    P.fixture_spot = Object.freeze({
      color: 0xffd28a, distance: 9.00, decay: 1.60, maxIntensity: 3.20, priority: 2,
      mode: 'steady', freq: 0.0, minMul: 1.0, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, spotAngle: Math.PI * 0.42, penumbra: 0.90, spotPenumbra: 0.90,
    });
    P.ambient_warm = Object.freeze({
      color: 0xffcf88, distance: 5.0, decay: 2.0, maxIntensity: 1.55, priority: 2,
      mode: 'steady', freq: 0.0, minMul: 1.0, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88,
    });
    P.spark_arc = Object.freeze({
      color: 0x8ce2ff, distance: 2.20, decay: 2.0, maxIntensity: 2.10, priority: 2,
      mode: 'spark', freq: 46.0, minMul: 0.25, drift: 0.0, floorClearance: 0.0,
      rainDim: 1.0, penumbra: 0.88, spotPenumbra: 0.88,
    });
    P.firefly_swarm = P.bio_firefly;
    P.warm_window = P.fixture_warm;
    P.electric_spark = P.spark_arc;
    return Object.freeze(P);
  }
  // EMITTER_PROFILES must mirror HKLightingProfiles (the SSOT) exactly — no per-subsystem
  // distance/decay overrides (enforced by Q1.4/Q1.6 and physical decay >= 1.5 redlines).
  const EMITTER_PROFILES = Object.freeze(Object.assign({}, (function () {
    return (global.HKLightingProfiles && typeof global.HKLightingProfiles === 'object')
      ? global.HKLightingProfiles
      : _fallbackEmitterProfiles();
  })()));

  const PROFILE_ALIASES = Object.freeze({
    firefly_swarm: 'bio_firefly',
    warm_window: 'fixture_warm',
    electric_spark: 'spark_arc',
  });

  // 默认丁达尔有效时段窗（24 小时制）：晴朗清晨 06:15–10:15（金暖晨光）、
  // 黄昏 15:45–18:45（琥珀斜阳）与晴夜 20:00–28:30（清透冷蓝月光斜束，强度由各系统 nightScale 单独控制，避免二次叠加衰减）。
  // 雨/雷暴/雪由 _tickVolumetrics 的 weatherFade 平滑归零。
  const DEFAULT_TIME_WINDOWS = Object.freeze([
    { start: 6.25, end: 10.25, feather: 0.55, weight: 1.00 },
    { start: 15.75, end: 18.75, feather: 0.6, weight: 0.95 },
    { start: 20.0, end: 28.5, feather: 0.55, weight: 0.85 },
  ]);

  const _emitters = [];
  const _volumetricZones = [];
  const _canopyShaftSystems = [];
  const _apertureRaySystems = [];
  const _shadowBoundMaterials = [];
  let _quality = (global.HKQuality && typeof global.HKQuality.getTier === 'function'
    && ['low', 'medium', 'high'].includes(global.HKQuality.getTier()))
    ? global.HKQuality.getTier() : 'medium';
  let _fireflyLightEnabled = true;

  const _QUALITY_FALLBACK = Object.freeze({
    low: Object.freeze({ id: 'low', volumetricDepthPass: false, depthPrepassScale: 0, volumetricSteps: 8 }),
    medium: Object.freeze({ id: 'medium', volumetricDepthPass: true, depthPrepassScale: 0.5, volumetricSteps: 20 }),
    high: Object.freeze({ id: 'high', volumetricDepthPass: true, depthPrepassScale: 1.0, volumetricSteps: 36 }),
    off: Object.freeze({ id: 'off', volumetricDepthPass: false, depthPrepassScale: 0, volumetricSteps: 0 }),
  });
  function _qualityCfg() {
    if (_quality === 'off') return _QUALITY_FALLBACK.off;
    const q = global.HKQuality;
    if (q && typeof q.getConfig === 'function') {
      const cfg = q.getConfig(_quality);
      if (cfg && cfg.id === _quality) return cfg;
    }
    return _QUALITY_FALLBACK[_quality] || _QUALITY_FALLBACK.medium;
  }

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
  let _tmpUpY = null;
  let _tmpSwingDir = null;
  let _tmpSwingQuat = null;
  let _tmpIdentityQuat = null;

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
      _tmpUpY = new THREE_REF.Vector3(0, 1, 0);
      _tmpSwingDir = new THREE_REF.Vector3();
      if (THREE_REF.Quaternion) {
        _tmpSwingQuat = new THREE_REF.Quaternion();
        _tmpIdentityQuat = new THREE_REF.Quaternion();
      }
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

  const _envStateObj = { nMix: 0, sunsetK: 0, wMode: 'clear', hour: 10.0, isStudio: false };

  function _getEnvState() {
    const wx = global.HKWeatherUniforms || null;
    const nMix = (wx && wx.uNightMix) ? (Number(wx.uNightMix.value) || 0) : ((typeof globalNightK !== 'undefined' && globalNightK) ? (Number(globalNightK.value) || 0) : 0);
    const sunsetK = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? (Number(globalSunsetK.value) || 0) : 0;
    const wMode = (global.WorldState && global.WorldState._weatherMode) || 'clear';
    const ts = (typeof TimeSystem !== 'undefined' && TimeSystem) || global.TimeSystem || (global.Hikarizaka && global.Hikarizaka.TimeSystem) || null;
    let hour = 10.0;
    // TimeSystem exposes getHour() / hour getter (never ts.hours): read the real clock
    // so volumetric shafts are no longer permanently evaluated at 10:00.
    const _h = (ts && typeof ts.getHour === 'function') ? ts.getHour() : (ts && Number.isFinite(ts.hour) ? ts.hour : NaN);
    if (Number.isFinite(_h)) hour = _h;
    else if (ts && Number.isFinite(ts.timeOfDay)) hour = ts.timeOfDay;
    else if (global.WorldState && Number.isFinite(global.WorldState.timeOfDay)) hour = global.WorldState.timeOfDay;
    hour = ((hour % 24) + 24) % 24;
    const isStudio = !!(global.__HK_STUDIO_MODE || global.__hkStudio || (global.HIKARI_STAGE_CONFIG && global.HIKARI_STAGE_CONFIG.kind === 'studio'));
    _envStateObj.nMix = nMix;
    _envStateObj.sunsetK = sunsetK;
    _envStateObj.wMode = wMode;
    _envStateObj.hour = hour;
    _envStateObj.isStudio = isStudio;
    return _envStateObj;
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
    const minE = Number.isFinite(aw.minElevDeg) ? Number(aw.minElevDeg) : 5.0;
    const maxE = Number.isFinite(aw.maxElevDeg) ? Number(aw.maxElevDeg) : 70.0;
    const lowK = _smoothstep(minE - 4.0, minE + 5.0, elevDeg);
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

  // [Batch 4] Shared soft radial halo texture — created ONCE via HKResourcePool
  // (never one canvas per emitter) and reused by every air halo + ground light pool.
  let _softHaloTex = null;
  let _softHaloResolved = false;
  function _getSoftHaloTexture(THREE_REF) {
    if (_softHaloResolved) return _softHaloTex;
    _softHaloResolved = true;
    const doc = global.document;
    const factory = () => {
      if (!doc || typeof doc.createElement !== 'function' || !THREE_REF || !THREE_REF.CanvasTexture) return null;
      const cv = doc.createElement('canvas');
      if (!cv) return null;
      cv.width = 128;
      cv.height = 128;
      const ctx = cv.getContext && cv.getContext('2d');
      if (!ctx) return null;
      try {
        const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
        g.addColorStop(0, 'rgba(255,255,255,0.92)');
        g.addColorStop(0.20, 'rgba(255,255,255,0.40)');
        g.addColorStop(0.46, 'rgba(255,255,255,0.10)');
        g.addColorStop(0.76, 'rgba(255,255,255,0.02)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 128, 128);
      } catch (_e) { return null; }
      const tex = new THREE_REF.CanvasTexture(cv);
      tex.name = 'hk_fx_soft_halo_v1';
      if (THREE_REF.SRGBColorSpace && 'colorSpace' in tex) tex.colorSpace = THREE_REF.SRGBColorSpace;
      tex.needsUpdate = true;
      return tex;
    };
    const pool = global.HKResourcePool;
    try {
      if (pool && typeof pool.acquireTexture === 'function') _softHaloTex = pool.acquireTexture('hk_fx_soft_halo_v1', factory);
      else _softHaloTex = factory();
    } catch (_e) { _softHaloTex = null; }
    return _softHaloTex;
  }

  function _disposeEmitterDecor(rec) {
    if (!rec) return;
    for (const key of ['halo', 'groundPool']) {
      const obj = rec[key];
      if (!obj) continue;
      try { if (obj.parent) obj.parent.remove(obj); } catch (_e) {}
      try { if (obj.material && typeof obj.material.dispose === 'function') obj.material.dispose(); } catch (_e) {}
      if (key === 'groundPool') {
        try { if (obj.geometry && typeof obj.geometry.dispose === 'function') obj.geometry.dispose(); } catch (_e) {}
      }
      rec[key] = null;
    }
  }

  function registerEmitter(parent, profileId, opts) {
    let o = opts || {};
    if (profileId && typeof profileId === 'object') {
      if (!opts) o = profileId;
      profileId = profileId.profile || profileId.profileId || profileId.profileType || 'bio_mushroom';
    }
    const { key, prof } = _resolveProfile(profileId);
    const THREE_REF = _getTHREE();
    if (!THREE_REF || !THREE_REF.PointLight) return null;

    const color = o.color != null ? o.color : prof.color;
    let distance = Math.min(Math.max(0.50, Number(o.distance) || prof.distance), 10.0);
    const rawDecay = (o.decay != null && Number.isFinite(Number(o.decay))) ? Number(o.decay) : Number(prof.decay);
    const decay = Math.max(1.5, Number.isFinite(rawDecay) ? rawDecay : 2.0);
    const rawPenumbra = (o.spotPenumbra != null && Number.isFinite(Number(o.spotPenumbra)))
      ? Number(o.spotPenumbra)
      : ((o.penumbra != null && Number.isFinite(Number(o.penumbra)))
        ? Number(o.penumbra)
        : (Number.isFinite(Number(prof.spotPenumbra)) ? Number(prof.spotPenumbra)
          : (Number.isFinite(Number(prof.penumbra)) ? Number(prof.penumbra) : 0.88)));
    const spotPenumbra = Math.max(0.85, Number.isFinite(rawPenumbra) ? rawPenumbra : 0.88);
    const scaleI = o.intensityScale != null ? Number(o.intensityScale) : 1.0;
    let maxIntensity = Math.max(0, (o.maxIntensity != null ? Number(o.maxIntensity) : prof.maxIntensity) * scaleI);

    if (key === 'bio_firefly') {
      maxIntensity = Math.min(maxIntensity, 1.60);
    }

    const pos = Array.isArray(o.leadAnchor)
      ? o.leadAnchor
      : (Array.isArray(o.localPos) ? o.localPos
        : (Array.isArray(o.pos) ? o.pos : [0, Math.max(0.25, prof.floorClearance || 0.25), 0]));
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
    const forceSpot = (o.lightType === 'spot' || (o.lightType == null && key === 'fixture_spot'));

    if ((inwardDir || forceSpot) && THREE_REF.SpotLight && key !== 'bio_firefly') {
      const spotAngle = Number.isFinite(Number(o.spotAngle))
        ? Number(o.spotAngle)
        : (Number.isFinite(Number(prof.spotAngle)) ? Number(prof.spotAngle) : (Math.PI * 0.42));
      light = new THREE_REF.SpotLight(color, 0, distance, spotAngle, spotPenumbra, decay);
      if (inwardDir) {
        const iLen = Math.hypot(inwardDir[0], inwardDir[1], inwardDir[2]) || 1;
        const dx = inwardDir[0] / iLen;
        const dy = inwardDir[1] / iLen;
        const dz = inwardDir[2] / iLen;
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
        light.position.set(baseX, Math.max(baseY, minLightY), baseZ);
        if (light.target && light.target.position) {
          light.target.position.set(baseX, Math.max(0, baseY - 1.0), baseZ);
          targetObj = light.target;
        }
        wallSafeMode = 'fixture_spotlight';
      }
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
      halo: null,
      groundPool: null,
    };

    // [Phase 0] Zero-Hovering-Decal Policy:
    // Tight bulb-hugging air halo ONLY — never spawn floating PlaneGeometry groundPool decals
    // (which overhang diorama cliffs and clip through crates/barricades). Real ground reflections
    // belong in Phase 2 wet-surface shader speculars, never floating planes.
    const haloTexture = _getSoftHaloTexture(THREE_REF);
    let haloOpacityMul = 0.22;
    let haloScale = Math.max(0.24, Math.min(0.56, distance * 0.09));
    if (key === 'bio_firefly') {
      haloScale = 0.20;
      haloOpacityMul = 0.14;
    } else if (key === 'bio_mushroom') {
      haloScale = Math.max(0.22, Math.min(0.44, distance * 0.09));
      haloOpacityMul = 0.22;
    } else if (key === 'bio_fish') {
      haloScale = 0.24;
      haloOpacityMul = 0.18;
    } else if (key === 'fixture_spot') {
      haloScale = Math.max(0.32, Math.min(0.64, distance * 0.08));
      haloOpacityMul = 0.26;
    } else if (key === 'spark_arc') {
      haloScale = 0.30;
      haloOpacityMul = 0.28;
    }
    rec.haloOpacityMul = haloOpacityMul;
    if (haloTexture && THREE_REF.Sprite && THREE_REF.SpriteMaterial && parent && typeof parent.add === 'function') {
      const haloMat = new THREE_REF.SpriteMaterial({
        map: haloTexture,
        color,
        transparent: true,
        opacity: 0,
        depthTest: true,
        depthWrite: false,
        blending: THREE_REF.AdditiveBlending,
        toneMapped: true,
      });
      const halo = new THREE_REF.Sprite(haloMat);
      halo.name = `${rec.id}_airHalo`;
      halo.userData = halo.userData || {};
      halo.userData.__hkAirHalo = true;
      halo.scale.set(haloScale, haloScale, 1);
      halo.position.set(light.position.x, light.position.y, light.position.z);
      halo.renderOrder = 5;
      parent.add(halo);
      rec.halo = halo;
    }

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
        _disposeEmitterDecor(rec);
      },
    };
  }

  function _tickEmitter(rec, t, env) {
    const { prof, light } = rec;
    if (!light) return;

    if (rec.profile === 'bio_firefly' && !_fireflyLightEnabled) {
      light.intensity = 0;
      if (rec.halo && rec.halo.material) rec.halo.material.opacity = 0;
      if (rec.groundPool && rec.groundPool.material) rec.groundPool.material.opacity = 0;
      return;
    }

    const isSnow = (env.wMode === 'snow' || env.wMode === 'snowAfter');
    const wxU = global.HKWeatherUniforms;
    const rainLvl = (wxU && wxU.uRainLevel) ? (Number(wxU.uRainLevel.value) || 0) : 0;
    let weatherK = 1.0;
    if (rec.profile === 'bio_firefly') {
      const isCaveSpore = (rec.baseY < -0.35);
      if (isCaveSpore) {
        weatherK = isSnow ? 0.5 : 1.0;
      } else if (isSnow || env.wMode === 'rain' || env.wMode === 'storm' || rainLvl > 0.04) {
        weatherK = (env.wMode === 'rain' || env.wMode === 'storm' || isSnow) ? 0.0 : Math.max(0.0, 1.0 - rainLvl * 3.5);
      }
    } else if (prof.rainDim < 1.0) {
      weatherK = (env.wMode === 'storm') ? Math.min(prof.rainDim, 0.15) : (env.wMode === 'rain' ? prof.rainDim : 1.0);
    }

    let nightRamp = rec.alwaysOn ? 1.0 : (env.nMix > 0.12 ? Math.min(1.0, (env.nMix - 0.12) / 0.50) : 0.0);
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

    // [Batch 4] Dual-layer glow: air halo (always) + ground light pool (grounded fixtures).
    // Driven by the same night ramp / breathe / flicker wave as the emitter, independent of
    // whether the light holds a real GPU pool slot.
    const glowK = Math.max(0, Math.min(1, nightRamp * weatherK * (0.45 + 0.55 * wave)));
    if (rec.halo) {
      if (rec.profile === 'bio_firefly') rec.halo.position.copy(light.position);
      const hm = rec.halo.material;
      const hMul = Number.isFinite(rec.haloOpacityMul) ? rec.haloOpacityMul : 0.30;
      if (hm) hm.opacity = Math.max(0, Math.min(0.42, glowK * hMul));
    }
    if (rec.groundPool && rec.groundPool.material) {
      rec.groundPool.material.opacity = Math.max(0, Math.min(0.22, glowK * 0.19));
    }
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
    uniform float uCamNear;
    uniform float uCamFar;
    uniform sampler2D uSceneDepth;
    uniform float uHasSceneDepth;
    uniform vec2 uDepthRes;
    uniform vec3 uBoxMin;
    uniform vec3 uBoxMax;
    uniform vec4 uRoofClip;
    uniform vec4 uFlatRoofClip;
    uniform float uShapeMode;
    uniform float uCrepuscular;
    uniform float uBottomFade;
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

    vec2 hkRayBoxIntersect(vec3 ro, vec3 rd, vec3 bMin, vec3 bMax) {
      vec3 safeRd = vec3(
        abs(rd.x) < 0.00001 ? 0.00001 : rd.x,
        abs(rd.y) < 0.00001 ? 0.00001 : rd.y,
        abs(rd.z) < 0.00001 ? 0.00001 : rd.z
      );
      vec3 invD = 1.0 / safeRd;
      vec3 t0 = (bMin - ro) * invD;
      vec3 t1 = (bMax - ro) * invD;
      vec3 tSmall = min(t0, t1);
      vec3 tBig = max(t0, t1);
      float tNear = max(max(tSmall.x, tSmall.y), tSmall.z);
      float tFar = min(min(tBig.x, tBig.y), tBig.z);
      return vec2(tNear, tFar);
    }

    float hkHGPhase(float cosTheta, float g) {
      float g2 = g * g;
      float denom = max(0.001, pow(1.0 + g2 - 2.0 * g * cosTheta, 1.5));
      return (1.0 - g2) / (4.0 * 3.14159265 * denom);
    }

    // 紧邻域阴影对比度探测（半径 0.65m）：排除空旷露天空气，防止建筑外侧误触发
    float hkSampleSurroundDark(vec3 p) {
      float r = 0.65;
      float s0 = hkSampleShadowLit(p + uSunRight * r);
      float s1 = hkSampleShadowLit(p - uSunRight * r);
      float s2 = hkSampleShadowLit(p + uSunUp * r);
      float s3 = hkSampleShadowLit(p - uSunUp * r);
      float avgLit = 0.25 * (s0 + s1 + s2 + s3);
      return clamp(1.0 - avgLit, 0.0, 1.0);
    }

    void main() {
      int iSteps = int(uSteps + 0.5);
      if (iSteps <= 0 || uStrength < 0.005) discard;

      vec3 rayOrigin;
      vec3 rayDir;
      float tStart;
      float tEnd;

      if (uIsOrtho > 0.5) {
        rayDir = normalize(uCamForward);
        float fragViewDist = mix(uCamNear, uCamFar, gl_FragCoord.z);
        rayOrigin = vWorldPos - rayDir * fragViewDist;
        vec2 hit = hkRayBoxIntersect(rayOrigin, rayDir, uBoxMin, uBoxMax);
        tStart = max(uCamNear, hit.x);
        tEnd = min(fragViewDist, hit.y);
        if (uHasSceneDepth > 0.5) {
          vec2 screenUv = gl_FragCoord.xy / max(uDepthRes, vec2(1.0));
          float rawDepth = texture2D(uSceneDepth, screenUv).r;
          float sceneViewDist = mix(uCamNear, uCamFar, rawDepth);
          tEnd = min(tEnd, sceneViewDist - 0.045);
        }
      } else {
        vec3 camToFrag = vWorldPos - cameraPosition;
        float fragRayDist = length(camToFrag);
        rayDir = camToFrag / max(fragRayDist, 0.0001);
        rayOrigin = cameraPosition;
        vec2 hit = hkRayBoxIntersect(rayOrigin, rayDir, uBoxMin, uBoxMax);
        float cosAlpha = max(0.001, dot(rayDir, normalize(uCamForward)));
        tStart = max(uCamNear / cosAlpha, hit.x);
        tEnd = min(fragRayDist, hit.y);
        if (uHasSceneDepth > 0.5) {
          vec2 screenUv = gl_FragCoord.xy / max(uDepthRes, vec2(1.0));
          float rawDepth = texture2D(uSceneDepth, screenUv).r;
          float sceneViewZ = perspectiveDepthToViewZ(rawDepth, uCamNear, uCamFar);
          float sceneRayDist = (-sceneViewZ) / cosAlpha;
          tEnd = min(tEnd, sceneRayDist - 0.045);
        }
      }

      float rayLen = tEnd - tStart;
      if (rayLen < 0.02) discard;
      float depthSoft = smoothstep(0.02, 0.55, rayLen);

      vec3 sunN = normalize(uSunDir);
      float viewDotSun = abs(dot(rayDir, sunN));
      float axialFade = 1.0 - smoothstep(0.74, 0.97, viewDotSun);
      float cosTheta = dot(rayDir, -sunN);
      float hg = clamp(hkHGPhase(cosTheta, 0.56) * 2.2, 0.65, 1.85);

      vec3 boxSpan = max(uBoxMax - uBoxMin, vec3(0.05));
      float jitter = hkIgnNoise(gl_FragCoord.xy);
      float stepLen = rayLen / float(iSteps);
      float stepWeight = stepLen * 0.34 * depthSoft;
      float drift = uTime * 0.09;

      float accum = 0.0;
      for (int i = 0; i < 40; i++) {
        if (i >= iSteps) break;
        float curT = tStart + (float(i) + jitter) * stepLen;
        vec3 p = rayOrigin + rayDir * curT;

        // 分段屋顶包络面硬裁切：人字坡段 + 东侧平屋顶（水塔下方）严格零溢光
        if (uFlatRoofClip.z > 0.5 && p.x > uFlatRoofClip.x && p.y > uFlatRoofClip.y) {
          continue;
        }
        if (uRoofClip.w > 0.5) {
          float roofMaxY = uRoofClip.y - abs(p.z - uRoofClip.x) * uRoofClip.z;
          if (p.y > roofMaxY) continue;
        }

        // 树冠体积光（uShapeMode > 0.5）：用沿太阳垂直平面的 3-tap 柔化采样，把细碎树叶针孔融合成柔和厚实的电影感斜射光柱，彻底告别「细灰雨丝/条形码刮痕」
        float lit = hkSampleShadowLit(p);
        if (uShapeMode > 0.5) {
          float lr = 0.24;
          float litA = hkSampleShadowLit(p + uSunRight * lr);
          float litB = hkSampleShadowLit(p - uSunRight * lr);
          float litC = hkSampleShadowLit(p + uSunUp * (lr * 0.65));
          float litD = hkSampleShadowLit(p - uSunUp * (lr * 0.65));
          lit = lit * 0.36 + (litA + litB) * 0.20 + (litC + litD) * 0.12;
        }
        if (lit > 0.025) {
          vec3 uvw = clamp((p - uBoxMin) / boxSpan, 0.0, 1.0);
          float edgeNoise = 0.05 * sin(p.x * 1.45 + p.z * 1.20) * cos(p.y * 1.15 - p.x * 0.85);
          float horizFade;
          float shaftShape = 1.0;
          if (uShapeMode > 0.5) {
            // 沿光线方向反推回树冠入射平面 (y = uBoxMax.y)：
            // 仅允许真正透过树冠缝隙斜射下来的光线显现，彻底杜绝垂直圆柱切斜光导致的「顶部暗、半空亮」悬空感
            float dyTop = max(0.0, uBoxMax.y - p.y);
            vec2 pCanopyXZ = p.xz + sunN.xz * (dyTop / max(0.28, sunN.y));
            vec2 canopyUv = (pCanopyXZ - uBoxMin.xz) / max(boxSpan.xz, vec2(0.05));
            vec2 centered = (canopyUv - vec2(0.5)) * 2.0;
            float rDist = length(centered) + edgeNoise;
            horizFade = 1.0 - smoothstep(0.52, 0.96, rDist);
            vec2 boxEdge = smoothstep(vec2(0.0), vec2(0.10), uvw.xz) * (1.0 - smoothstep(vec2(0.90), vec2(1.0), uvw.xz));
            horizFade *= boxEdge.x * boxEdge.y;

            // 在树冠平面投影空间塑形 3~4 束宽柔主光柱（拉开亮柱与暗隙的层次，而不是糊成灰雾或碎成细丝）
            float cCoord = dot(pCanopyXZ - (uBoxMin.xz + uBoxMax.xz) * 0.5, normalize(uSunRight.xz + vec2(0.0001)));
            float beamA = pow(0.5 + 0.5 * sin(cCoord * 2.15 + 0.6 + drift * 0.12), 2.4);
            float beamB = pow(0.5 + 0.5 * sin(cCoord * 3.85 - 1.3 - drift * 0.08), 3.0);
            shaftShape = 0.28 + 0.72 * clamp(beamA * 0.68 + beamB * 0.42, 0.0, 1.0);
          } else {
            vec2 ex = smoothstep(vec2(0.0), vec2(0.18), uvw.xz + vec2(edgeNoise))
                    * (1.0 - smoothstep(vec2(0.82), vec2(1.0), uvw.xz - vec2(edgeNoise)));
            horizFade = ex.x * ex.y;
          }
          float botFade = smoothstep(0.0, max(0.14, uBottomFade), uvw.y + edgeNoise * 0.5);
          float topFade = 1.0 - smoothstep(0.91, 1.0, uvw.y - edgeNoise * 0.5);
          float sdfFade = horizFade * botFade * topFade;
          if (sdfFade < 0.005) continue;

          // 邻域阴影对比度门控：仅在真正穿过树冠/破屋顶进入暗部的光束区域显现
          float crepK = 1.0;
          if (uCrepuscular > 0.01) {
            float surroundDark = hkSampleSurroundDark(p);
            crepK = mix(1.0, smoothstep(0.10, 0.44, surroundDark), uCrepuscular);
            if (crepK < 0.01) continue;
          }

          float vGrad = mix(1.0 - uHeightFalloff, 1.38, pow(uvw.y, 0.62));

          float su = dot(p, uSunRight);
          float sv = dot(p, uSunUp);
          float haze = 0.74 + 0.26 * sin(su * 1.45 + drift) * cos(sv * 1.35 - drift * 0.7);
          float modVal = mix(1.0, haze, uStriation * 0.50) * shaftShape;

          // 对细碎针孔做柔和非线性提纯：暗缝沉下去、主光柱亮起来
          float litShaped = (uShapeMode > 0.5) ? smoothstep(0.08, 0.78, lit) : lit;
          accum += litShaped * sdfFade * crepK * vGrad * modVal * stepWeight;
        }
      }

      float optical = accum * uDensity * uStrength * axialFade * hg;
      // Clean toe removes muddy grey veil; brighter peak gives crisp luminous shafts
      float rawE = 1.0 - exp(-optical * 2.85);
      float energy = (uShapeMode > 0.5)
        ? clamp(smoothstep(0.04, 0.92, rawE) * 0.58, 0.0, 0.54)
        : clamp(rawE * 0.46, 0.0, 0.42);
      if (energy < 0.003) discard;
      // 丝芯混入清透高光白，消除暗蓝灰污浊感（Alpha 严格 0.0，绝不污染帧缓冲）
      vec3 coreTint = mix(uTint, vec3(0.95, 0.985, 1.0), clamp(energy * 0.62, 0.0, 0.36));
      gl_FragColor = vec4(coreTint * energy, 0.0);
    }
  `;

  function addVolumetricZone(specOrParent, maybeSpec) {
    let spec = specOrParent;
    let parentOverride = null;
    if (specOrParent && specOrParent.isObject3D && maybeSpec && typeof maybeSpec === 'object') {
      parentOverride = specOrParent;
      spec = maybeSpec;
    }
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
    const frc = spec.flatRoofClip || null;
    const flatRoofClipVec = frc
      ? new THREE_REF.Vector4(Number(frc.splitX) || 12.0, Number(frc.maxY) || 6.0, 1.0, 0.0)
      : new THREE_REF.Vector4(999.0, 999.0, 0.0, 0.0);
    const shapeModeVal = (spec.shape === 'cylinder' || spec.shape === 'ellipsoid') ? 1.0 : 0.0;
    const crepVal = Number.isFinite(spec.crepuscular) ? Number(spec.crepuscular) : 1.0;
    const botFadeVal = Number.isFinite(spec.bottomFade) ? Number(spec.bottomFade) : 0.26;

    const customUniforms = {
      uTime: { value: 0.0 },
      uShadowMatrix: { value: new THREE_REF.Matrix4() },
      uShadowBias: { value: Number.isFinite(spec.shadowBias) ? Number(spec.shadowBias) : 0.0022 },
      uSunDir: { value: new THREE_REF.Vector3(0.45, 0.78, 0.42).normalize() },
      uSunRight: { value: new THREE_REF.Vector3(1, 0, 0) },
      uSunUp: { value: new THREE_REF.Vector3(0, 1, 0) },
      uCamForward: { value: new THREE_REF.Vector3(0, -0.5, -0.866).normalize() },
      uIsOrtho: { value: 1.0 },
      uCamNear: { value: 0.1 },
      uCamFar: { value: 130.0 },
      uSceneDepth: { value: null },
      uHasSceneDepth: { value: 0.0 },
      uDepthRes: { value: new THREE_REF.Vector2(1, 1) },
      uBoxMin: { value: new THREE_REF.Vector3(bMin[0], bMin[1], bMin[2]) },
      uBoxMax: { value: new THREE_REF.Vector3(bMax[0], bMax[1], bMax[2]) },
      uRoofClip: { value: roofClipVec },
      uFlatRoofClip: { value: flatRoofClipVec },
      uShapeMode: { value: shapeModeVal },
      uCrepuscular: { value: crepVal },
      uBottomFade: { value: botFadeVal },
      uTint: { value: new THREE_REF.Color(0xfff2cf) },
      uStrength: { value: Number.isFinite(spec.power) ? Number(spec.power) : 0.48 },
      uDensity: { value: Number.isFinite(spec.density) ? Number(spec.density) : 0.65 },
      uStriation: { value: Number.isFinite(spec.striation) ? Number(spec.striation) : 0.78 },
      uHeightFalloff: { value: Number.isFinite(spec.heightFalloff) ? Number(spec.heightFalloff) : 0.28 },
      uSteps: { value: Number(_qualityCfg().volumetricSteps) || 0.0 },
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
      depthTest: false,
      side: THREE_REF.BackSide,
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

    const parent = parentOverride || spec.parent || ((typeof effects !== 'undefined' && effects) ? effects : ((typeof scene !== 'undefined' && scene) ? scene : null));
    if (parent && typeof parent.add === 'function') {
      parent.add(mesh);
    }

    const rec = {
      id,
      mesh,
      material,
      uniforms,
      basePower: Number.isFinite(spec.power) ? Number(spec.power) : 0.48,
      dayScale: Number.isFinite(spec.dayScale) ? Number(spec.dayScale) : 0.62,
      nightScale: Number.isFinite(spec.nightScale) ? Number(spec.nightScale) : 1.18,
      timeWindows: Array.isArray(spec.timeWindows) ? spec.timeWindows : null,
      angleWindow: spec.angleWindow || null,
      bounds: { min: bMin, max: bMax },
      roofClip: rc,
      flatRoofClip: frc,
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

  // ===========================================================================
  // 子系统 A3：原版丝绸圆台光锥 + 软深度裁切 + Alpha-Safe 纯加色 (addCanopyShafts)
  //   复刻 hikarizaka-modular lightShaft 美学（pow(abs(vNormal.z), 2.1) + 纵向羽化 + 暖金/暮橘/银蓝色温），
  //   补齐 uSceneDepth 软深度遮挡、Alpha 隔离、24h/天气门控与 ±15° 安全跟随摆动。
  // ===========================================================================
  const CANOPY_SHAFT_VERTEX_SHADER = `
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec3 vAxisW;
    void main() {
      vUv = uv;
      vec4 wp = modelMatrix * vec4(position, 1.0);
      vWorldPos = wp.xyz;
      vNormal = normalize(normalMatrix * normal);
      vAxisW = normalize(mat3(modelMatrix) * vec3(0.0, 1.0, 0.0));
      gl_Position = projectionMatrix * viewMatrix * wp;
    }
  `;

  const CANOPY_SHAFT_FRAGMENT_SHADER = `
    #include <packing>
    varying vec2 vUv;
    varying vec3 vNormal;
    varying vec3 vWorldPos;
    varying vec3 vAxisW;
    uniform float uTime;
    uniform float uStrength;
    uniform float uPhase;
    uniform float uNightK;
    uniform float uSunsetK;
    uniform float uShaftFade;
    uniform float uNightAtten;
    uniform float uIsOrtho;
    uniform float uCamNear;
    uniform float uCamFar;
    uniform vec3 uCamForward;
    uniform sampler2D uSceneDepth;
    uniform float uHasSceneDepth;
    uniform vec2 uDepthRes;

    void main() {
      if (uStrength < 0.003 || uShaftFade < 0.004) discard;
      // Low tier without opaque depth prepass: avoid raw hardware-clipped geometric cone cuts.
      if (uHasSceneDepth < 0.5) discard;

      // [Phase 1] Full-resolution UV aligned soft-depth truncation (1.25m silky dissolution into trunks/slabs)
      vec2 screenUv = clamp(gl_FragCoord.xy / max(uDepthRes, vec2(1.0)), vec2(0.001), vec2(0.999));
      float rawDepth = texture2D(uSceneDepth, screenUv).r;
      float fragDist;
      float sceneDist;
      if (uIsOrtho > 0.5) {
        fragDist = mix(uCamNear, uCamFar, gl_FragCoord.z);
        sceneDist = mix(uCamNear, uCamFar, rawDepth);
      } else {
        float cosAlpha = max(0.001, dot(normalize(vWorldPos - cameraPosition), normalize(uCamForward)));
        fragDist = (-perspectiveDepthToViewZ(gl_FragCoord.z, uCamNear, uCamFar)) / cosAlpha;
        sceneDist = (-perspectiveDepthToViewZ(rawDepth, uCamNear, uCamFar)) / cosAlpha;
      }
      float gap = sceneDist - fragDist;
      if (gap <= 0.0) discard;
      float depthFade = smoothstep(0.0, 0.55, gap);

      // Single-sided smooth radial & axial view falloff (zero hollow-cylinder edge creases)
      vec3 viewDirW = uIsOrtho > 0.5 ? normalize(-uCamForward) : normalize(cameraPosition - vWorldPos);
      float axialFade = 1.0 - smoothstep(0.62, 0.92, abs(dot(viewDirW, normalize(vAxisW))));
      // 宽幅轴向羽化（顶部前 38% 渐入、底部末 38% 渐出）+ 柔和径向 pow(2.0)，
      // 让圆锥上端隐入树冠/雨棚内部、下端消散于地面，杜绝平头硬切与半空截断。
      float crossSection = pow(max(0.0, normalize(vNormal).z), 2.0);
      float fades = smoothstep(0.0, 0.38, vUv.y) * (1.0 - smoothstep(0.62, 1.0, vUv.y));
      float pollen = 0.88 + 0.12 * sin(vUv.y * 13.0 + uTime * 0.52 + uPhase);
      float brightness = 0.82 + 0.18 * sin(uTime * 0.41 + uPhase);

      vec3 dayCol = mix(vec3(0.99, 0.87, 0.56), vec3(1.0, 0.64, 0.36), uSunsetK * 0.72);
      vec3 moonCol = vec3(0.62, 0.78, 0.98);
      vec3 beamCol = mix(dayCol, moonCol, uNightK);
      float nightAtten = mix(1.0, uNightAtten, uNightK);

      float energy = crossSection * axialFade * fades * pollen * brightness * uStrength * 0.72 * nightAtten * uShaftFade * depthFade;
      if (energy < 0.002) discard;
      // Alpha-Safe 纯加色混合：严格输出 alpha = 0.0，绝不污染透明画布
      gl_FragColor = vec4(beamCol * energy, 0.0);
    }
  `;

  function addCanopyShafts(spec) {
    if (!spec || typeof spec !== 'object') return null;
    const THREE_REF = _getTHREE();
    if (!THREE_REF || !THREE_REF.CylinderGeometry || !THREE_REF.ShaderMaterial) return null;
    _ensureScratch(THREE_REF);

    const id = spec.id || `canopy_shafts_${_canopyShaftSystems.length}`;
    const existing = _canopyShaftSystems.find((s) => s.id === id);
    if (existing) return existing;

    const list = Array.isArray(spec.shafts) ? spec.shafts : [];
    if (list.length === 0) return null;

    const root = new THREE_REF.Group();
    root.name = `hkfx_canopy_${id}`;
    root.userData = { hkCanopyShafts: id, noBatch: true };
    const parent = spec.parent || ((typeof effects !== 'undefined' && effects) ? effects : ((typeof scene !== 'undefined' && scene) ? scene : null));
    if (parent && typeof parent.add === 'function') parent.add(root);

    const nightAtten = Number.isFinite(spec.nightAtten) ? Number(spec.nightAtten) : 1.0;
    const maxSwingRad = (Number.isFinite(spec.maxSwingDeg) ? Number(spec.maxSwingDeg) : 15) * (Math.PI / 180);
    const maxX = Number.isFinite(spec.maxX) ? Number(spec.maxX) : Infinity;
    const upAxis = new THREE_REF.Vector3(0, 1, 0);
    const shafts = [];

    for (let i = 0; i < list.length; i++) {
      const data = list[i];
      const top = new THREE_REF.Vector3(data.top[0], data.top[1], data.top[2]);
      const low = new THREE_REF.Vector3(data.low[0], data.low[1], data.low[2]);
      const span = top.clone().sub(low);
      const baseLen = span.length();
      const baseDir = span.clone().normalize();
      const rTop = Array.isArray(data.r) ? data.r[0] : 0.13;
      const rBot = Array.isArray(data.r) ? data.r[1] : 0.55;
      const power = Number.isFinite(data.power) ? Number(data.power) : 0.34;

      const uniforms = {
        uTime: (typeof clockUniform !== 'undefined' && clockUniform) ? clockUniform : { value: 0.0 },
        uStrength: { value: power },
        uPhase: { value: i * 1.6 },
        uNightK: { value: 0.0 },
        uSunsetK: { value: 0.0 },
        uShaftFade: { value: 1.0 },
        uNightAtten: { value: nightAtten },
        uIsOrtho: { value: 1.0 },
        uCamNear: { value: 0.1 },
        uCamFar: { value: 130.0 },
        uCamForward: { value: new THREE_REF.Vector3(0, -0.5, -0.866).normalize() },
        uSceneDepth: { value: null },
        uHasSceneDepth: { value: 0.0 },
        uDepthRes: { value: new THREE_REF.Vector2(1, 1) },
      };

      const mat = _applyAlphaSafeAdditive(new THREE_REF.ShaderMaterial({
        uniforms,
        vertexShader: CANOPY_SHAFT_VERTEX_SHADER,
        fragmentShader: CANOPY_SHAFT_FRAGMENT_SHADER,
        side: THREE_REF.FrontSide,
        depthTest: true,
        depthWrite: false,
      }), THREE_REF);

      const geo = new THREE_REF.CylinderGeometry(rTop, rBot, baseLen, 36, 1, true);
      const cone = new THREE_REF.Mesh(geo, mat);
      cone.position.copy(top).lerp(low, 0.5);
      cone.quaternion.setFromUnitVectors(upAxis, baseDir);
      cone.renderOrder = 5;
      cone.castShadow = false;
      cone.receiveShadow = false;
      cone.userData = { hkCanopyShaft: `${id}_${i}`, noBatch: true };
      root.add(cone);

      shafts.push({
        cone, geo, mat, uniforms,
        anchorTop: top,
        baseDir,
        baseLen,
        basePower: power,
      });
    }

    const rec = {
      id,
      root,
      shafts,
      maxSwingRad,
      maxX,
      timeWindows: Array.isArray(spec.timeWindows) ? spec.timeWindows : null,
      angleWindow: spec.angleWindow || null,
      dayScale: Number.isFinite(Number(spec.dayScale)) ? Number(spec.dayScale) : 1.0,
      nightScale: Number.isFinite(Number(spec.nightScale)) ? Number(spec.nightScale) : 0.45,
      dispose() {
        const idx = _canopyShaftSystems.indexOf(rec);
        if (idx >= 0) _canopyShaftSystems.splice(idx, 1);
        shafts.forEach((s) => { s.geo.dispose(); s.mat.dispose(); });
        if (root.parent) root.parent.remove(root);
      },
    };
    _canopyShaftSystems.push(rec);
    return rec;
  }

  function _tickVolumetrics(t, env) {
    if (_volumetricZones.length === 0 && _canopyShaftSystems.length === 0 && _apertureRaySystems.length === 0 && _shadowBoundMaterials.length === 0) return;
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

    // 体积盒/破口光丝仍在夜晚平滑收束；树冠/穿窗 addCanopyShafts 另按各自 nightScale 保留晴夜月光。
    // 雨/暴风雨/雪（或雨量 uRainLevel > 0.12）对所有体积光统一平滑归零。
    const nightVis = 1.0 - _smoothstep(0.15, 0.42, env.nMix);
    const _wxU = global.HKWeatherUniforms;
    const _rainLvl = (_wxU && _wxU.uRainLevel) ? (Number(_wxU.uRainLevel.value) || 0) : 0;
    const wetMode = (env.wMode === 'rain' || env.wMode === 'storm' || env.wMode === 'snow' || env.wMode === 'snowAfter');
    const weatherFade = wetMode ? 0.0 : (1.0 - _smoothstep(0.12, 0.30, _rainLvl));
    const elevDeg = Math.asin(Math.max(-1, Math.min(1, _tmpSunDir.y))) * (180 / Math.PI);
    const stepCount = Number(_qualityCfg().volumetricSteps) || 0.0;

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
      const nightWeight = _smoothstep(0.15, 0.85, env.nMix);
      const dayNightScale = z.dayScale + (z.nightScale - z.dayScale) * nightWeight;
      const zoneMul = weatherFade * timeK * angleK * nightVis;
      if (zoneMul > maxZoneMul) maxZoneMul = zoneMul;

      u.uStrength.value = z.basePower * dayNightScale * zoneMul;
      u.uSteps.value = stepCount;
      z.mesh.visible = (stepCount > 0 && zoneMul > 0.01);
    }

    // 更新原版风格丝绸树冠光锥（±15° 安全跟随太阳倾斜 + 东墙内侧钳位）
    if (_canopyShaftSystems.length > 0 && THREE_REF.Vector3) {
      const upY = _tmpUpY;
      const swingDir = _tmpSwingDir;
      const qSwing = _tmpSwingQuat;
      const qIdentity = _tmpIdentityQuat;
      for (let i = 0; i < _canopyShaftSystems.length; i++) {
        const sys = _canopyShaftSystems[i];
        const timeK = _evalTimeWindow(env.hour, sys.timeWindows);
        const nightWeight = _smoothstep(0.15, 0.85, env.nMix);
        // 晴夜月光不再被白昼太阳高度角窗口误杀：夜晚平滑释放 angleK，确保 20:00–28:30
        // 的极淡月光斜束在整段晴夜都只受 timeWindows 与 weatherFade 控制。
        const dayAngleK = _evalAngleWindow(elevDeg, sys.angleWindow);
        const angleK = dayAngleK + (1.0 - dayAngleK) * _smoothstep(0.55, 0.92, env.nMix);
        // 亮度完全由 dayScale(晨昏) -> nightScale(晴夜月光) 插值；不再叠加 nightVis 双重衰减，
        // 只有雨/雷暴/雪 (weatherFade) 会把光束平滑归零。
        const dayNightScale = sys.dayScale + (sys.nightScale - sys.dayScale) * nightWeight;
        const zoneMul = (_quality === 'off') ? 0.0 : (weatherFade * timeK * angleK * dayNightScale);
        if (zoneMul > maxZoneMul) maxZoneMul = zoneMul;
        sys.root.visible = zoneMul > 0.01;
        if (!sys.root.visible) continue;

        for (let j = 0; j < sys.shafts.length; j++) {
          const s = sys.shafts[j];
          swingDir.copy(s.baseDir).lerp(_tmpSunDir, 0.28).normalize();
          const dotBase = Math.max(-1, Math.min(1, s.baseDir.dot(swingDir)));
          const ang = Math.acos(dotBase);
          if (ang > sys.maxSwingRad && ang > 0.0001) {
            qSwing.setFromUnitVectors(s.baseDir, swingDir);
            qSwing.slerp(qIdentity, 1.0 - sys.maxSwingRad / ang);
            swingDir.copy(s.baseDir).applyQuaternion(qSwing).normalize();
          }
          const halfLen = s.baseLen * 0.5;
          const lowX = s.anchorTop.x - swingDir.x * s.baseLen;
          if (lowX > sys.maxX && Math.abs(swingDir.x) > 0.001) {
            const clampX = (s.anchorTop.x - sys.maxX) / s.baseLen;
            swingDir.x = Math.min(swingDir.x, clampX);
            swingDir.normalize();
          }
          const cx = s.anchorTop.x - swingDir.x * halfLen;
          const cy = s.anchorTop.y - swingDir.y * halfLen;
          const cz = s.anchorTop.z - swingDir.z * halfLen;
          s.cone.position.set(cx, cy, cz);
          s.cone.quaternion.setFromUnitVectors(upY, swingDir);

          const u = s.uniforms;
          if (u.uTime && (typeof clockUniform === 'undefined' || u.uTime !== clockUniform)) u.uTime.value = t;
          u.uNightK.value = env.nMix;
          u.uSunsetK.value = env.sunsetK;
          u.uShaftFade.value = zoneMul;
          u.uIsOrtho.value = isOrtho ? 1.0 : 0.0;
          u.uCamForward.value.copy(_tmpCamFwd);
        }
      }
    }

    // 更新所有新海诚电影感破口多缕光丝 + 受光浮尘
    for (let i = 0; i < _apertureRaySystems.length; i++) {
      const sys = _apertureRaySystems[i];
      const timeK = _evalTimeWindow(env.hour, sys.timeWindows);
      const angleK = _evalAngleWindow(elevDeg, sys.angleWindow);
      const zoneMul = (_quality === 'off') ? 0.0 : (weatherFade * timeK * angleK * nightVis);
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

  // ===========================================================================
  // 真实场景深度缓冲截断管线 (Option A: DepthTexture Pre-Pass vs Option B: MSAA RT Blit)
  // ===========================================================================
  let _depthMode = 'prepass'; // 'prepass' | 'msaa_rt'
  let _depthPrepassRT = null;
  let _msaaRT = null;
  let _drawBufSize = null;
  let _blitScene = null;
  let _blitCam = null;
  let _blitMat = null;

  function _ensureDepthRT(THREE_REF, w, h) {
    if (_depthPrepassRT && _depthPrepassRT.width === w && _depthPrepassRT.height === h) {
      return _depthPrepassRT;
    }
    if (_depthPrepassRT) {
      if (_depthPrepassRT.depthTexture) _depthPrepassRT.depthTexture.dispose();
      _depthPrepassRT.dispose();
      _depthPrepassRT = null;
    }
    const depthTex = new THREE_REF.DepthTexture(w, h, THREE_REF.UnsignedIntType);
    depthTex.format = THREE_REF.DepthFormat;
    depthTex.minFilter = THREE_REF.NearestFilter;
    depthTex.magFilter = THREE_REF.NearestFilter;
    _depthPrepassRT = new THREE_REF.WebGLRenderTarget(w, h, {
      minFilter: THREE_REF.LinearFilter,
      magFilter: THREE_REF.LinearFilter,
      format: THREE_REF.RGBAFormat,
      type: THREE_REF.UnsignedByteType,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
      depthTexture: depthTex,
    });
    return _depthPrepassRT;
  }

  function _ensureMsaaRT(THREE_REF, w, h) {
    if (_msaaRT && _msaaRT.width === w && _msaaRT.height === h) {
      return _msaaRT;
    }
    if (_msaaRT) {
      _msaaRT.dispose();
      _msaaRT = null;
    }
    _msaaRT = new THREE_REF.WebGLRenderTarget(w, h, {
      minFilter: THREE_REF.LinearFilter,
      magFilter: THREE_REF.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 4,
    });
    if (!_blitScene) {
      _blitScene = new THREE_REF.Scene();
      _blitCam = new THREE_REF.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      _blitMat = new THREE_REF.ShaderMaterial({
        uniforms: { tDiffuse: { value: null } },
        vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
        fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ gl_FragColor = texture2D(tDiffuse, vUv); }',
        depthTest: false,
        depthWrite: false,
        transparent: true,
        toneMapped: false,
      });
      _blitScene.add(new THREE_REF.Mesh(new THREE_REF.PlaneGeometry(2, 2), _blitMat));
    }
    return _msaaRT;
  }

  function _bindDepthUniforms(depthTex, w, h, cam) {
    const camNear = (cam && Number.isFinite(cam.near)) ? cam.near : 0.1;
    const camFar = (cam && Number.isFinite(cam.far)) ? cam.far : 130.0;
    for (let i = 0; i < _volumetricZones.length; i++) {
      const u = _volumetricZones[i].uniforms;
      if (u.uSceneDepth) u.uSceneDepth.value = depthTex || null;
      if (u.uHasSceneDepth) u.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
      if (u.uDepthRes && u.uDepthRes.value) u.uDepthRes.value.set(w, h);
      if (u.uCamNear) u.uCamNear.value = camNear;
      if (u.uCamFar) u.uCamFar.value = camFar;
    }
    for (let i = 0; i < _canopyShaftSystems.length; i++) {
      const sys = _canopyShaftSystems[i];
      for (let j = 0; j < sys.shafts.length; j++) {
        const u = sys.shafts[j].uniforms;
        if (u.uSceneDepth) u.uSceneDepth.value = depthTex || null;
        if (u.uHasSceneDepth) u.uHasSceneDepth.value = depthTex ? 1.0 : 0.0;
        if (u.uDepthRes && u.uDepthRes.value) u.uDepthRes.value.set(w, h);
        if (u.uCamNear) u.uCamNear.value = camNear;
        if (u.uCamFar) u.uCamFar.value = camFar;
      }
    }
  }

  let _depthOverrideMat = null;
  const _depthCamProj = new Float32Array(16);
  const _depthCamWorld = new Float32Array(16);
  const _depthPrepassMeta = { valid: false, w: 0, h: 0, scale: 0, frame: -999, nightK: -1, hasColor: false };
  let _depthRenderFrame = 0;

  function _ensureDepthOverrideMat(THREE_REF) {
    if (!_depthOverrideMat && THREE_REF && THREE_REF.MeshDepthMaterial) {
      _depthOverrideMat = new THREE_REF.MeshDepthMaterial({
        depthPacking: (THREE_REF.BasicDepthPacking != null ? THREE_REF.BasicDepthPacking : 0),
        side: THREE_REF.FrontSide,
      });
      _depthOverrideMat.name = 'hk_depth_prepass_override';
    }
    return _depthOverrideMat;
  }

  function _depthPrepassNeeded(cam, w, h, scale, hasWater) {
    if (!_depthPrepassMeta.valid || !_depthPrepassRT) return true;
    if (hasWater && !_depthPrepassMeta.hasColor) return true;
    if (_depthPrepassMeta.w !== w || _depthPrepassMeta.h !== h || _depthPrepassMeta.scale !== scale) return true;
    // Refresh refracted underwater color periodically when animated fish/lighting change
    const curNK = (global.HKWeatherUniforms && global.HKWeatherUniforms.uNightMix) ? (Number(global.HKWeatherUniforms.uNightMix.value) || 0) : 0;
    if (hasWater && (Math.abs(curNK - _depthPrepassMeta.nightK) > 0.015 || (_depthRenderFrame - _depthPrepassMeta.frame) >= 4)) {
      return true;
    }
    if (!cam || !cam.projectionMatrix || !cam.matrixWorld) return true;
    const pe = cam.projectionMatrix.elements;
    const we = cam.matrixWorld.elements;
    for (let i = 0; i < 16; i++) {
      if (Math.abs(pe[i] - _depthCamProj[i]) > 1e-7) return true;
      if (Math.abs(we[i] - _depthCamWorld[i]) > 1e-7) return true;
    }
    return false;
  }

  // [Phase 1] Purify opaque depth prepass: skip transparent meshes, sprites, points, lines,
  // water, glass, mist, rain, and volumetric meshes so scene.overrideMaterial never writes
  // bogus opaque depth for transparent overlays.
  function _hideNonOpaqueForDepthPass(scene) {
    const hidden = [];
    if (!scene || typeof scene.traverse !== 'function') return hidden;
    scene.traverse((obj) => {
      if (!obj || !obj.visible) return;
      if (obj.isSprite || obj.isPoints || obj.isLine || obj.isLineSegments) {
        obj.visible = false;
        hidden.push(obj);
        return;
      }
      if (obj.userData && obj.userData.__hkWaterDepthExclude) {
        obj.visible = false;
        hidden.push(obj);
        return;
      }
      const attrs = (obj.geometry && obj.geometry.attributes) ? obj.geometry.attributes : null;
      // Shader-displaced wind foliage (merged leaf cards / instanced blades) would write
      // rest-pose rectangular leaf depth into the water depth buffer -> ghost foam. Skip it.
      if (attrs && (attrs.aSway || attrs.aPivot)) {
        obj.visible = false;
        hidden.push(obj);
        return;
      }
      if (obj.isMesh && obj.material) {
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        let allNonOpaque = mats.length > 0;
        let cutoutMat = false;
        for (let i = 0; i < mats.length; i++) {
          const m = mats[i];
          if (!m) continue;
          if ((m.alphaTest && m.alphaTest > 0) || m.alphaMap || m.alphaToCoverage) {
            cutoutMat = true;
            break;
          }
          if (!m.transparent && m.depthWrite !== false) {
            allNonOpaque = false;
          }
        }
        if (cutoutMat || allNonOpaque) {
          obj.visible = false;
          hidden.push(obj);
        }
      }
    });
    return hidden;
  }

  function _markDepthPrepass(cam, w, h, scale) {
    if (cam && cam.projectionMatrix && cam.matrixWorld) {
      _depthCamProj.set(cam.projectionMatrix.elements);
      _depthCamWorld.set(cam.matrixWorld.elements);
    }
    _depthPrepassMeta.valid = true;
    _depthPrepassMeta.w = w;
    _depthPrepassMeta.h = h;
    _depthPrepassMeta.scale = scale;
    _depthPrepassMeta.frame = _depthRenderFrame;
    _depthPrepassMeta.nightK = (global.HKWeatherUniforms && global.HKWeatherUniforms.uNightMix) ? (Number(global.HKWeatherUniforms.uNightMix.value) || 0) : 0;
  }

  function _syncWaterDepth(depthTex, fullW, fullH, cam, colorTex) {
    const ws = global.HKWaterSystem;
    if (ws && typeof ws.syncOpaque === 'function') {
      try { ws.syncOpaque(depthTex, fullW, fullH, cam, colorTex || null); } catch (_e) {}
    }
  }

  function renderWithDepthTruncation(renderer, scene, cam) {
    if (!renderer || !scene || !cam) return;
    const THREE_REF = _getTHREE();
    // [Batch 4] Preserve the caller's render target (HKPostBloom renders into its HDR sceneRT).
    const _prevRenderTarget = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
    let hasActiveVol = false;
    for (let i = 0; i < _volumetricZones.length; i++) {
      if (_volumetricZones[i].mesh && _volumetricZones[i].mesh.visible) {
        hasActiveVol = true;
        break;
      }
    }
    if (!hasActiveVol) {
      for (let i = 0; i < _canopyShaftSystems.length; i++) {
        if (_canopyShaftSystems[i].root && _canopyShaftSystems[i].root.visible) {
          hasActiveVol = true;
          break;
        }
      }
    }
    const qCfg = _qualityCfg();

    if (!_drawBufSize) _drawBufSize = new THREE_REF.Vector2(1, 1);
    renderer.getDrawingBufferSize(_drawBufSize);
    const fullW = Math.max(1, Math.floor(_drawBufSize.x));
    const fullH = Math.max(1, Math.floor(_drawBufSize.y));

    // [Phase 1] Wait for opaque depth (+ linear opaque scene color for real water refraction)
    // using the SINGLE existing _depthPrepassRT (ZERO new RenderTarget, ZERO extra render pass).
    const waterNeedsDepth = Boolean(
      global.HKWaterSystem &&
      typeof global.HKWaterSystem.needsSceneDepth === 'function' &&
      global.HKWaterSystem.needsSceneDepth(cam)
    );
    const needDepth = hasActiveVol || waterNeedsDepth;
    if (!needDepth || _quality === 'off' || qCfg.volumetricDepthPass === false ||
        !THREE_REF || !THREE_REF.DepthTexture || !THREE_REF.WebGLRenderTarget) {
      _bindDepthUniforms(null, 1, 1, cam);
      _syncWaterDepth(null, 1, 1, cam, null);
      renderer.render(scene, cam);
      return;
    }
    _depthRenderFrame++;

    const isFullWorld = !(global && global.__HIKARI_SPLIT_TARGET_ZONE);
    const maxScale = isFullWorld ? 0.5 : 1.0;
    const requestedScale = Number(qCfg.depthPrepassScale) || 0.5;
    // Water-only depth prepass is clamped to <= 0.5 resolution in full-world; single-zone high may use up to 0.75.
    const effectiveMax = waterNeedsDepth && !hasActiveVol
      ? (isFullWorld ? Math.min(maxScale, 0.5) : Math.min(maxScale, 0.75))
      : maxScale;
    const prepassScale = Math.max(0.25, Math.min(effectiveMax, requestedScale));
    const w = Math.max(1, Math.floor(fullW * prepassScale));
    const h = Math.max(1, Math.floor(fullH * prepassScale));

    // Skip heavy full-scene depth prepass during active zoom/pan motion in multi-zone world
    // so scroll-wheel zooming never spikes triangles by +1,500k-2,000k; refreshes cleanly once settled.
    if (isFullWorld && global && global.__hkCameraMoving === true) {
      const canReuse = _depthPrepassRT && _depthPrepassRT.depthTexture && _depthPrepassMeta.valid;
      if (canReuse) {
        _bindDepthUniforms(_depthPrepassRT.depthTexture, fullW, fullH, cam);
      } else {
        _bindDepthUniforms(null, 1, 1, cam);
      }
      // Never hand stale prepass depth/color to water while the camera is moving (ghost foam / smear).
      _syncWaterDepth(waterNeedsDepth ? null : (canReuse ? _depthPrepassRT.depthTexture : null), fullW, fullH, cam, null);
      renderer.render(scene, cam);
      return;
    }

    const depthRT = _ensureDepthRT(THREE_REF, w, h);
    const prevAutoUpdate = renderer.shadowMap ? renderer.shadowMap.autoUpdate : false;
    const prevNeedsUpdate = renderer.shadowMap ? renderer.shadowMap.needsUpdate : false;
    const prevVis = [];
    for (let i = 0; i < _volumetricZones.length; i++) prevVis.push(_volumetricZones[i].mesh.visible);
    const prevCanopyVis = [];
    for (let i = 0; i < _canopyShaftSystems.length; i++) prevCanopyVis.push(_canopyShaftSystems[i].root.visible);

    if (_depthMode === 'msaa_rt' && renderer.capabilities && renderer.capabilities.isWebGL2 &&
        typeof renderer.properties !== 'undefined' && renderer.properties) {
      const gl = renderer.getContext();
      const msaaRT = _ensureMsaaRT(THREE_REF, fullW, fullH);
      renderer.setRenderTarget(depthRT);
      renderer.clear(false, true, false);
      for (let i = 0; i < _volumetricZones.length; i++) _volumetricZones[i].mesh.visible = false;
      for (let i = 0; i < _canopyShaftSystems.length; i++) _canopyShaftSystems[i].root.visible = false;
      renderer.setRenderTarget(msaaRT);
      renderer.clear(true, true, false);
      renderer.render(scene, cam);

      const msaaProps = renderer.properties && renderer.properties.get ? renderer.properties.get(msaaRT) : null;
      const depthProps = renderer.properties && renderer.properties.get ? renderer.properties.get(depthRT) : null;
      const srcFbo = msaaProps && (msaaProps.__webglMultisampledFramebuffer || msaaProps.__webglFramebuffer);
      const dstFbo = depthProps && depthProps.__webglFramebuffer;
      if (srcFbo && dstFbo && typeof gl.blitFramebuffer === 'function') {
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, srcFbo);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, dstFbo);
        gl.blitFramebuffer(0, 0, fullW, fullH, 0, 0, w, h, gl.DEPTH_BUFFER_BIT, gl.NEAREST);
        gl.bindFramebuffer(gl.READ_FRAMEBUFFER, null);
        gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, null);
        _bindDepthUniforms(depthRT.depthTexture, fullW, fullH, cam);
        _syncWaterDepth(depthRT.depthTexture, fullW, fullH, cam);
        renderer.setRenderTarget(null);
        renderer.clear(true, true, false);
        _blitMat.uniforms.tDiffuse.value = msaaRT.texture;
        renderer.render(_blitScene, _blitCam);
        for (let i = 0; i < _volumetricZones.length; i++) _volumetricZones[i].mesh.visible = prevVis[i];
        for (let i = 0; i < _canopyShaftSystems.length; i++) _canopyShaftSystems[i].root.visible = prevCanopyVis[i];
        const prevAutoClear = renderer.autoClear;
        renderer.autoClear = false;
        if (renderer.shadowMap) renderer.shadowMap.autoUpdate = false;
        const hiddenNonVol = [];
        scene.traverse((obj) => {
          if (obj && obj.isMesh && !(obj.userData && (obj.userData.hkVolumetricZone || obj.userData.hkCanopyShaft)) && obj.visible) {
            obj.visible = false;
            hiddenNonVol.push(obj);
          }
        });
        renderer.render(scene, cam);
        for (let i = 0; i < hiddenNonVol.length; i++) hiddenNonVol[i].visible = true;
        if (renderer.shadowMap) renderer.shadowMap.autoUpdate = prevAutoUpdate;
        renderer.autoClear = prevAutoClear;
        return;
      }
      renderer.setRenderTarget(null);
    }

    // Option A (默认):
    //   - Volumetric-only (waterNeedsDepth === false): pure depth prepass (colorMask=false + depthOverride, preserves frozen [Q3] gate).
    //   - Visible water (waterNeedsDepth === true): single-pass opaque color + depth into the SAME _depthPrepassRT for true refraction!
    const needsPrepass = _depthPrepassNeeded(cam, w, h, prepassScale, waterNeedsDepth);
    if (needsPrepass) {
      for (let i = 0; i < _volumetricZones.length; i++) _volumetricZones[i].mesh.visible = false;
      for (let i = 0; i < _canopyShaftSystems.length; i++) _canopyShaftSystems[i].root.visible = false;

      const colorBuf = renderer.state && renderer.state.buffers && renderer.state.buffers.color;
      const gl = renderer.getContext ? renderer.getContext() : null;
      const prevOverride = scene.overrideMaterial;
      const depthOverride = _ensureDepthOverrideMat(THREE_REF);
      const captureColor = waterNeedsDepth;
      // Ensure water never samples the render target currently being rendered to (feedback loop guard).
      if (captureColor) _syncWaterDepth(null, 1, 1, cam, null);
      renderer.setRenderTarget(depthRT);
      if (typeof renderer.clear === 'function') renderer.clear(captureColor, true, false);
      if (!captureColor) {
        if (colorBuf && typeof colorBuf.setMask === 'function') colorBuf.setMask(false);
        else if (gl && typeof gl.colorMask === 'function') gl.colorMask(false, false, false, false);
      }
      if (renderer.shadowMap) {
        renderer.shadowMap.autoUpdate = false;
        renderer.shadowMap.needsUpdate = false;
      }
      const hiddenTransparent = _hideNonOpaqueForDepthPass(scene);
      if (!captureColor) scene.overrideMaterial = depthOverride;
      try {
        renderer.render(scene, cam);
      } finally {
        scene.overrideMaterial = prevOverride;
        for (let i = 0; i < hiddenTransparent.length; i++) hiddenTransparent[i].visible = true;
        if (renderer.shadowMap) {
          renderer.shadowMap.autoUpdate = prevAutoUpdate;
          renderer.shadowMap.needsUpdate = prevNeedsUpdate;
        }
        if (!captureColor) {
          if (colorBuf && typeof colorBuf.setMask === 'function') colorBuf.setMask(true);
          else if (gl && typeof gl.colorMask === 'function') gl.colorMask(true, true, true, true);
        }
        if (typeof renderer.setRenderTarget === 'function') renderer.setRenderTarget(_prevRenderTarget);
        for (let i = 0; i < _volumetricZones.length; i++) _volumetricZones[i].mesh.visible = prevVis[i];
        for (let i = 0; i < _canopyShaftSystems.length; i++) _canopyShaftSystems[i].root.visible = prevCanopyVis[i];
      }
      _markDepthPrepass(cam, w, h, prepassScale);
      _depthPrepassMeta.hasColor = captureColor;
    }

    // [Phase 1/P0] Always bind full drawingBuffer resolution (fullW, fullH) for uDepthRes!
    const colorTex = (waterNeedsDepth && _depthPrepassMeta.hasColor && depthRT.texture) ? depthRT.texture : null;
    _bindDepthUniforms(depthRT.depthTexture, fullW, fullH, cam);
    _syncWaterDepth(depthRT.depthTexture, fullW, fullH, cam, colorTex);
    renderer.render(scene, cam);
  }

  // ===========================================================================
  // [Phase 5] 第二层 AO：1-DrawCall 自动接地接触阴影池 HKContactShadows
  // ===========================================================================
  let _contactShadowBuilt = false;
  const _contactShadowState = {
    built: false,
    scene: null,
    mesh: null,
    mat: null,
    geo: null,
    tex: null,
    count: 0,
    opacity: 0.34,
    targetOpacity: 0.34,
    entries: [],
  };

  function _csEnsureUniformArrays() {
    const road = global.HKRoadLightUniforms;
    if (!road) return null;
    const T = _getTHREE();
    const mkV4 = (x, y, z, w) => (T && T.Vector4 ? new T.Vector4(x, y, z, w) : { x, y, z, w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; } });
    const ensure = (key, fill) => {
      if (!road[key] || !Array.isArray(road[key].value) || road[key].value.length < 6) {
        const arr = [];
        for (let i = 0; i < 6; i++) arr.push(fill(i));
        road[key] = { value: arr };
      }
      return road[key].value;
    };
    const pos = ensure('uRoadLightPos', () => mkV4(0, -999, 0, 1));
    const col = ensure('uRoadLightCol', () => mkV4(0, 0, 0, 0));
    return { pos, col, T };
  }

  // 每帧把 HKWaterSystem / HKWeatherUniforms 同步的 6 盏局部动态灯原样拷贝给湿路 shader
  function _syncRoadLightUniforms() {
    const dst = _csEnsureUniformArrays();
    if (!dst) return;
    let srcPos = null;
    let srcCol = null;
    try {
      const ws = global.HKWaterSystem;
      if (ws && typeof ws.getSharedUniforms === 'function') {
        const su = ws.getSharedUniforms();
        if (su && su.uWaterLightPos && Array.isArray(su.uWaterLightPos.value)) {
          srcPos = su.uWaterLightPos.value;
          srcCol = (su.uWaterLightCol && Array.isArray(su.uWaterLightCol.value)) ? su.uWaterLightCol.value : null;
        }
      }
    } catch (_e) {}
    if (!srcPos) {
      const wx = global.HKWeatherUniforms;
      if (wx && wx.uSceneLightPos && Array.isArray(wx.uSceneLightPos.value)) {
        srcPos = wx.uSceneLightPos.value;
        srcCol = (wx.uSceneLightCol && Array.isArray(wx.uSceneLightCol.value)) ? wx.uSceneLightCol.value : null;
      }
    }
    if (!srcPos) return;
    for (let i = 0; i < 6; i++) {
      const sp = srcPos[i];
      const dp = dst.pos[i];
      if (dp && dp.set) {
        if (sp) dp.set(Number(sp.x) || 0, Number(sp.y) || 0, Number(sp.z) || 0, Number(sp.w) || 1);
        else dp.set(0, -999, 0, 1);
      }
      const sc = srcCol ? srcCol[i] : null;
      const dc = dst.col[i];
      if (dc && dc.set) {
        if (sc) dc.set(Number(sc.x) || 0, Number(sc.y) || 0, Number(sc.z) || 0, Number(sc.w) || 0);
        else dc.set(0, 0, 0, 0);
      }
    }
  }

  function _csCreateTexture(THREE_REF) {
    const S = 64;
    const data = new Uint8Array(S * S * 4);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const dx = ((x + 0.5) / S) * 2.0 - 1.0;
        const dy = ((y + 0.5) / S) * 2.0 - 1.0;
        const r = Math.min(1.0, Math.sqrt(dx * dx + dy * dy));
        // 柔和径向渐变：中心饱满、边缘平滑归零，绝无硬圈
        const t = Math.max(0.0, 1.0 - r);
        const a = Math.round(255 * t * t * (3.0 - 2.0 * t));
        const idx = (y * S + x) * 4;
        data[idx] = 255; data[idx + 1] = 255; data[idx + 2] = 255; data[idx + 3] = a;
      }
    }
    const tex = new THREE_REF.DataTexture(data, S, S, THREE_REF.RGBAFormat, THREE_REF.UnsignedByteType);
    tex.minFilter = THREE_REF.LinearFilter;
    tex.magFilter = THREE_REF.LinearFilter;
    if (THREE_REF.ClampToEdgeWrapping != null) {
      tex.wrapS = THREE_REF.ClampToEdgeWrapping;
      tex.wrapT = THREE_REF.ClampToEdgeWrapping;
    }
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
    return tex;
  }

  function _csIsExcludedProp(obj, ud) {
    const src = String(ud.propSource || '').toLowerCase();
    if (!src) return true;
    if (/(^|[_\/\-])(sky|water|particle|rain|snow|vine|ivy|climber|wall|ceiling|hanging|suspended|aerial|overhead|backdrop)([_\/\-]|$)/.test(src)) return true;
    if (/climber|hanging|suspended|aerial|overhead/.test(src)) return true;
    const mt = String(ud.mountType || '').toLowerCase();
    if (mt === 'wall' || mt === 'ceiling' || mt === 'hanging') return true;
    const nm = String(obj.name || '').toLowerCase();
    if (/sky|water|particle|rain|snow|vine|ivy|climber|ceiling|hanging|backdrop/.test(nm)) return true;
    return false;
  }

  const _contactShadowsApi = (function () {
    function build(scene, opts) {
      const T = _getTHREE();
      const sc = scene || ((typeof scene !== 'undefined' && scene) ? scene : null) || global.scene || null;
      if (!T || !sc || typeof sc.traverse !== 'function') return _contactShadowsApi.getStats();
      const force = !!(opts && opts.force);
      if (!force && _contactShadowState.built && _contactShadowState.scene === sc) {
        if (!_contactShadowState.mesh || _contactShadowState.mesh.parent === sc) {
          return _contactShadowsApi.getStats();
        }
      }
      _contactShadowsApi.dispose();
      try { sc.updateMatrixWorld(true); } catch (_e) {}
      const box = new T.Box3();
      const size = new T.Vector3();
      const entries = [];
      const hasAncestorProp = (obj) => {
        let p = obj.parent;
        while (p) {
          if (p.userData && p.userData.propSource) return true;
          p = p.parent;
        }
        return false;
      };
      sc.traverse((obj) => {
        if (!obj || !obj.isObject3D) return;
        if (obj === sc) return;
        if (obj.isSprite || obj.isPoints || obj.isLine) return;
        if (obj.visible === false) return;
        const ud = obj.userData || {};
        if (!ud.propSource) return;
        if (hasAncestorProp(obj)) return;
        if (obj.name === 'hk_contact_shadows_pool' || ud.hkContactShadowPool) return;
        if (ud.noContactShadow || ud.ignoreContactShadow || ud.hkContactShadowSkip) return;
        if (_csIsExcludedProp(obj, ud)) return;
        try {
          box.setFromObject(obj);
          if (box.isEmpty && box.isEmpty()) return;
          box.getSize(size);
          const minY = Number(box.min.y);
          const sx0 = Math.abs(Number(size.x));
          const sy0 = Math.abs(Number(size.y));
          const sz0 = Math.abs(Number(size.z));
          if (!Number.isFinite(minY) || !Number.isFinite(sx0) || !Number.isFinite(sy0) || !Number.isFinite(sz0)) return;
          // 合理接地层 + 微缩道具尺度门禁
          if (minY < -0.25 || minY > 2.2) return;
          if (sx0 < 0.16 || sx0 > 6.2 || sz0 < 0.16 || sz0 > 6.2) return;
          if (sy0 < 0.14) return;
          const cx = (Number(box.min.x) + Number(box.max.x)) * 0.5;
          const cz = (Number(box.min.z) + Number(box.max.z)) * 0.5;
          if (!Number.isFinite(cx) || !Number.isFinite(cz)) return;
          entries.push({
            cx, cz,
            y: minY + 0.008,
            sx: Math.min(5.8, Math.max(0.24, sx0 * 1.08)),
            sz: Math.min(5.8, Math.max(0.24, sz0 * 1.08)),
          });
        } catch (_e) {}
      });
      _contactShadowState.scene = sc;
      _contactShadowState.entries = entries;
      _contactShadowState.count = entries.length;
      _contactShadowState.built = true;
      _contactShadowState.opacity = 0.34;
      _contactShadowState.targetOpacity = 0.34;
      if (entries.length > 0 && T.InstancedMesh && T.PlaneGeometry && T.MeshBasicMaterial) {
        const geo = new T.PlaneGeometry(1, 1);
        if (geo.rotateX) geo.rotateX(-Math.PI / 2);
        const tex = _csCreateTexture(T);
        const mat = new T.MeshBasicMaterial({
          map: tex,
          transparent: true,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          polygonOffsetUnits: -2,
          color: 0x162238,
          opacity: 0.34,
        });
        const mesh = new T.InstancedMesh(geo, mat, entries.length);
        mesh.name = 'hk_contact_shadows_pool';
        mesh.userData.noBatch = true;
        mesh.userData.noMerge = true;
        mesh.userData.ignoreReflection = true;
        mesh.userData.ignoreShelterMap = true;
        mesh.userData.hkContactShadowPool = true;
        mesh.renderOrder = 2;
        mesh.castShadow = false;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
        const mtx = new T.Matrix4();
        const q = new T.Quaternion();
        const pos = new T.Vector3();
        const scl = new T.Vector3();
        for (let i = 0; i < entries.length; i++) {
          const e = entries[i];
          pos.set(e.cx, e.y, e.cz);
          scl.set(e.sx, 1.0, e.sz);
          mtx.compose(pos, q, scl);
          mesh.setMatrixAt(i, mtx);
        }
        mesh.instanceMatrix.needsUpdate = true;
        if (typeof mesh.computeBoundingSphere === 'function') {
          try { mesh.computeBoundingSphere(); } catch (_e) {}
        }
        sc.add(mesh);
        _contactShadowState.mesh = mesh;
        _contactShadowState.mat = mat;
        _contactShadowState.geo = geo;
        _contactShadowState.tex = tex;
      }
      _contactShadowBuilt = true;
      return _contactShadowsApi.getStats();
    }

    function tick(dt, envState) {
      const env = envState || _getEnvState();
      const wx = global.HKWeatherUniforms || {};
      let nightK = (wx.uNightMix && Number.isFinite(Number(wx.uNightMix.value))) ? Number(wx.uNightMix.value) : 0;
      let sunsetK = (wx.uSunsetK && Number.isFinite(Number(wx.uSunsetK.value))) ? Number(wx.uSunsetK.value) : 0;
      let wetness = (wx.uWetness && Number.isFinite(Number(wx.uWetness.value))) ? Number(wx.uWetness.value) : 0;
      if (env && typeof env === 'object') {
        if (Number.isFinite(Number(env.nightK))) nightK = Number(env.nightK);
        else if (Number.isFinite(Number(env.nMix))) nightK = Number(env.nMix);
        else if (Number.isFinite(Number(env.nightMix))) nightK = Number(env.nightMix);
        if (Number.isFinite(Number(env.sunsetK))) sunsetK = Number(env.sunsetK);
        if (Number.isFinite(Number(env.wetness))) wetness = Number(env.wetness);
        else if (Number.isFinite(Number(env.wet))) wetness = Number(env.wet);
      }
      nightK = Math.max(0, Math.min(1, nightK));
      sunsetK = Math.max(0, Math.min(1, sunsetK));
      wetness = Math.max(0, Math.min(1, wetness));
      // 白天 0.36 / 黄昏 0.30 / 夜晚 0.20 / 雨天湿地 0.24（夜雨路灯光束下不死黑）
      let target = 0.36;
      const duskK = _smoothstep(0.2, 0.85, sunsetK) * (1.0 - nightK * 0.6);
      target += (0.30 - target) * duskK;
      target += (0.20 - target) * _smoothstep(0.12, 0.85, nightK);
      target += (0.24 - target) * _smoothstep(0.08, 0.55, wetness);
      _contactShadowState.targetOpacity = target;
      const dtSafe = (Number.isFinite(dt) && dt > 0) ? Math.min(dt, 0.1) : 0.016;
      const blend = 1.0 - Math.exp(-dtSafe * 3.2);
      _contactShadowState.opacity += (target - _contactShadowState.opacity) * blend;
      if (Math.abs(_contactShadowState.opacity - target) < 0.0005) _contactShadowState.opacity = target;
      const mat = _contactShadowState.mat;
      if (mat) mat.opacity = _contactShadowState.opacity;
      return _contactShadowState.opacity;
    }

    function dispose() {
      const st = _contactShadowState;
      try {
        if (st.mesh && st.mesh.parent) st.mesh.parent.remove(st.mesh);
      } catch (_e) {}
      try { if (st.mesh && typeof st.mesh.dispose === 'function') st.mesh.dispose(); } catch (_e) {}
      try { if (st.geo && typeof st.geo.dispose === 'function') st.geo.dispose(); } catch (_e) {}
      try { if (st.mat && typeof st.mat.dispose === 'function') st.mat.dispose(); } catch (_e) {}
      try { if (st.tex && typeof st.tex.dispose === 'function') st.tex.dispose(); } catch (_e) {}
      st.mesh = null;
      st.mat = null;
      st.geo = null;
      st.tex = null;
      st.scene = null;
      st.entries = [];
      st.count = 0;
      st.built = false;
      st.opacity = 0.34;
      st.targetOpacity = 0.34;
      _contactShadowBuilt = false;
    }

    function getStats() {
      const st = _contactShadowState;
      return {
        built: !!st.built,
        count: st.count,
        opacity: st.opacity,
        targetOpacity: st.targetOpacity,
        meshName: st.mesh ? st.mesh.name : 'hk_contact_shadows_pool',
        hasMesh: !!st.mesh,
        material: st.mat,
      };
    }

    return {
      build,
      tick,
      dispose,
      getStats,
      name: 'HKContactShadows',
    };
  })();
  global.HKContactShadows = _contactShadowsApi;

  function _resolveLightingScene() {
    try {
      if (typeof scene !== 'undefined' && scene && typeof scene.traverse === 'function') return scene;
    } catch (_e) {}
    if (global.scene && typeof global.scene.traverse === 'function') return global.scene;
    return null;
  }

  function _sceneHasMeshes(sc) {
    if (!sc || typeof sc.traverse !== 'function') return false;
    let found = false;
    try {
      sc.traverse((o) => {
        if (o && o.isMesh && o.name !== 'hk_contact_shadows_pool' && !(o.userData && o.userData.hkContactShadowPool)) found = true;
      });
    } catch (_e) {}
    return found;
  }

  function _syncContactShadowsAndLights(dt, env) {
    _syncRoadLightUniforms();
    const cs = global.HKContactShadows;
    if (cs && typeof cs.getStats === 'function') {
      try {
        const st = cs.getStats();
        if (st && st.built) _contactShadowBuilt = true;
      } catch (_e) {}
    }
    if (!_contactShadowBuilt) {
      const sc = _resolveLightingScene();
      if (sc && _sceneHasMeshes(sc)) {
        if (cs && typeof cs.build === 'function') {
          try { cs.build(sc); } catch (_e) {}
          _contactShadowBuilt = true;
        } else {
          _contactShadowBuilt = true;
        }
      }
    }
    if (cs && typeof cs.tick === 'function') {
      try { cs.tick(dt, env); } catch (_e) {}
    }
  }

  function disposeEmittersUnder(root) {
    if (!root) return 0;
    const belongs = (obj) => {
      let cur = obj;
      while (cur) {
        if (cur === root) return true;
        cur = cur.parent;
      }
      return false;
    };
    let removed = 0;
    for (let i = _emitters.length - 1; i >= 0; i--) {
      const rec = _emitters[i];
      if (!rec) continue;
      if (belongs(rec.parent) || belongs(rec.light) || belongs(rec.targetObj)) {
        _emitters.splice(i, 1);
        try { if (rec.light && rec.light.parent) rec.light.parent.remove(rec.light); } catch (_e) {}
        try { if (rec.targetObj && rec.targetObj.parent) rec.targetObj.parent.remove(rec.targetObj); } catch (_e) {}
        _disposeEmitterDecor(rec);
        removed++;
      }
    }
    return removed;
  }

  function tick(dt, elapsed, _ev) {
    const t = Number.isFinite(elapsed) ? elapsed : 0;
    const env = _getEnvState();
    for (let i = 0; i < _emitters.length; i++) {
      _tickEmitter(_emitters[i], t, env);
    }
    _tickVolumetrics(t, env);
    _syncContactShadowsAndLights(dt, env);
    // 水下体积散射每帧同步（Worker 1/2 提供 window.HKUnderwaterBioLights；缺失时静默跳过）
    try {
      if (global.HKUnderwaterBioLights && typeof global.HKUnderwaterBioLights.sync === 'function') {
        global.HKUnderwaterBioLights.sync();
      }
    } catch (_e) {}
  }

  const api = {
    version: '3.2.0',
    EMITTER_PROFILES,
    DEFAULT_TIME_WINDOWS,
    registerEmitter,
    disposeEmittersUnder,
    addVolumetricZone,
    addCanopyShafts,
    addApertureRays,
    bindShadowUniforms,
    renderWithDepthTruncation,
    setDepthMode(mode) {
      if (mode === 'prepass' || mode === 'msaa_rt') _depthMode = mode;
      return _depthMode;
    },
    getDepthMode() { return _depthMode; },
    getEmitters() { return _emitters.slice(); },
    getVolumetricZones() { return _volumetricZones.slice(); },
    getCanopyShaftSystems() { return _canopyShaftSystems.slice(); },
    getApertureRaySystems() { return _apertureRaySystems.slice(); },
    setQuality(q) {
      if (q === 'low' || q === 'high' || q === 'medium' || q === 'off') _quality = q;
      return _quality;
    },
    getQuality() { return _quality; },
    setFireflyLightEnabled(flag) {
      _fireflyLightEnabled = !!flag;
      return _fireflyLightEnabled;
    },
    isFireflyLightEnabled() { return _fireflyLightEnabled; },
    get budget() { return global.HKLightBudgetGovernor || null; },
    syncRoadLightUniforms: _syncRoadLightUniforms,
    tick,
    update: tick,
  };

  global.HKLightingFX = api;
  HKRuntime.lightingFX = api;
})(typeof window !== 'undefined' ? window : globalThis);
