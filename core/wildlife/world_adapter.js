// ============================================================================
// core/wildlife/world_adapter.js — 主世界与单区预览动物宿主适配器（只读核心）
// ============================================================================
// 职责：
//   1. 桥接主世界天气、时间、北岸水位、真实地形高程与 HK.Collide 静态障碍物
//   2. 按 HIKARI_ACTIVE_WILDLIFE 按需实例化已加载的物种包（未加载的物种自动跳过）
//   3. 统一接入全局概览模式点击交互（彻底移除旧版第一人称 [E]/[Q] 准星死代码）
// ============================================================================
(function initHikariMainWildlifeWorld(_MAIN_T, _MAIN_SCENE, _MAIN_ANIMATORS) {
  'use strict';
  const W = window.HKWildlife;
  if (!W || !W.kit) {
    console.error('[WildlifeWorldAdapter] HKWildlife base not loaded!');
    return;
  }
  const {
    T, V, clamp, mix, HK, HKAnimalCtx, HKSceneMap, addHitSphere
  } = W.kit;
  const THREE = _MAIN_T || T;
  const animators = [];
  const wildlifeRoot = new T.Group();
  wildlifeRoot.name = 'HikariWildlifeV3Root';
  _MAIN_SCENE.add(wildlifeRoot);
  const debugGroup = new T.Group();
  debugGroup.name = 'HikariWildlifeV3Debug';
  debugGroup.visible = false;
  wildlifeRoot.add(debugGroup);
  const effects = new T.Group();
  effects.name = 'HikariWildlifeEffects';
  wildlifeRoot.add(effects);

  // 2) 各分区旧版手写低模动物已彻底移除；仅保留旧 WildlifeSystem 空壳隐藏兼容
  try {
    if (typeof WildlifeSystem !== 'undefined' && WildlifeSystem) {
      if (WildlifeSystem.gingerCat) WildlifeSystem.gingerCat.visible = false;
      if (WildlifeSystem.flockRoot) WildlifeSystem.flockRoot.visible = false;
      if (Array.isArray(WildlifeSystem.sparrows)) {
        for (const sp of WildlifeSystem.sparrows) if (sp && sp.g) sp.g.visible = false;
      }
    }
  } catch (e) { console.warn('[WildlifeV3] Legacy hide notice:', e); }

  // 3) 实时桥接主场景环境状态（天气、时间、北侧河道水位、真实地形高程、电线曲线）
  const EnvState = {
    mode: 'auto', activeId: null, lockedAction: null, actionSeq: 0,
    weather: 'clear', time: 'day', hour: 13.5, needShelter: false,
    debugBounds: false
  };
  // [Stage 1] Live nightK source: share HKWeatherUniforms.uNightMix with uniformBus (no private stepped approximation).
  const globalNightK = (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix)
    ? window.HKWeatherUniforms.uNightMix
    : { value: 0 };
  function syncEnvState() {
    const wm = (typeof WeatherSystem !== 'undefined' && WeatherSystem.mode) ? WeatherSystem.mode : 'clear';
    EnvState.weather = wm;
    EnvState.needShelter = (wm === 'rain' || wm === 'storm' || wm === 'snow');
    if (typeof TimeSystem !== 'undefined') {
      if (typeof TimeSystem.hour === 'number') EnvState.hour = TimeSystem.hour;
      if (TimeSystem.period) EnvState.time = TimeSystem.period;
    }
    const h = EnvState.hour;
    const isNight = (EnvState.time === 'night' || h >= 19.5 || h < 5.5);
    const isDuskDawn = (!isNight && (h >= 17.5 || h < 7.0));
    const _bus = window.HKRuntime && window.HKRuntime.uniformBus;
    const _busState = (_bus && typeof _bus.getState === 'function') ? _bus.getState() : null;
    const _uNightMix = window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix;
    let liveNightK = null;
    if (_busState && typeof _busState.nightK === 'number' && Number.isFinite(_busState.nightK)) {
      liveNightK = _busState.nightK;
    } else if (_uNightMix && typeof _uNightMix.value === 'number' && Number.isFinite(_uNightMix.value)) {
      liveNightK = _uNightMix.value;
    }
    if (liveNightK === null) liveNightK = isNight ? 1.0 : (isDuskDawn ? 0.45 : 0.0);
    globalNightK.value = liveNightK;
    if (_uNightMix && _uNightMix !== globalNightK) _uNightMix.value = liveNightK;
  }
  const dynamicAgents = [];
  const STATIC_OBSTACLES = [];
  syncEnvState();

  function isHarshWeather(key) {
    const k = key || EnvState.weather;
    return k === 'rain' || k === 'storm' || k === 'snow' || k === 'sunshower';
  }
  function isShelterEnv() { return EnvState.needShelter || EnvState.time === 'night'; }
  function createDeparture(cfg = {}) {
    const outRate = cfg.outRate || 1.6, inRate = cfg.inRate || 1.1;
    const dx = cfg.dx === undefined ? 3.8 : cfg.dx;
    const dy = cfg.dy === undefined ? 2.2 : cfg.dy;
    const dz = cfg.dz === undefined ? -2.8 : cfg.dz;
    const st = { k: 0, hidden: false, returning: false };
    st.update = (dt, want, gate) => {
      const g = gate === undefined ? 1 : gate;
      st.k = mix(st.k, want ? 1 : 0, Math.min(1, dt * (want ? outRate : inRate) * g));
      st.returning = !want && st.k > 0.02;
      if (st.k > 0.94) st.hidden = true; else if (st.k < 0.10) st.hidden = false;
      return st.k;
    };
    st.offset = (k) => [dx * k, dy * (0.6 * k + 0.4 * Math.sin(k * Math.PI * 0.5)), dz * k];
    st.visible = () => !st.hidden;
    return st;
  }
  const _wState = (typeof WorldState !== 'undefined' && WorldState) ? WorldState : { wetness: 0, snowDepth: 0 };

  const northApi = window.__legacyNorthAnimals || {};
  const getNorthWaterY = () => (typeof northApi.getWaterY === 'function' ? northApi.getWaterY() : -2.15);
  const getRiverBedY = (x, z) => {
    const raw = (typeof northApi.riverBedY === 'function' ? northApi.riverBedY(x, z) : -3.65);
    return (typeof window.__riverStoneSurfaceY === 'function') ? window.__riverStoneSurfaceY(x, z, raw) : raw;
  };

  // 洞穴蝾螈锚点（直接读取主场景地下溶洞湿石顶，旧手写蝾螈网格移除后改读显式锚点）
  const caveSalaAnchor = window.__caveSalaAnchor;
  const salaPos = (caveSalaAnchor && Number.isFinite(caveSalaAnchor.x))
    ? [caveSalaAnchor.x, caveSalaAnchor.y, caveSalaAnchor.z]
    : [-5.25, -4.009, -5.15];

  // 主场景真实地形高程查询（v3.6 统一动物与玩家地面物理高程，彻底杜绝室内/人行道陷地！）
  function groundYAt(x, z) {
    if (z <= -15.35) {
      if (x < -5.88 && typeof window.__nwBankY === 'function') return window.__nwBankY(x, z);
      if (x > 19.45 && typeof window.__eastBankY === 'function') return window.__eastBankY(x, z);
      return getRiverBedY(x, z);
    }
    if (x >= 19.5 && typeof window.__eastFloorY === 'function') return window.__eastFloorY(x, z, 0.5);
    if (x < -7.25 && typeof window.__westTerrainY === 'function') {
      let wy = window.__westTerrainY(x, z);
      if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function') {
        const climbCols = [];
        for (let i = 0; i < window.__HIKARI_PROP_COLLIDER_ROOTS.length; i++) {
          const pr = window.__HIKARI_PROP_COLLIDER_ROOTS[i];
          if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
          const sp = pr.userData && pr.userData.__hkWorldColSpan;
          if (sp && (x < sp.x0 - 1.5 || x > sp.x1 + 1.5 || z < sp.z0 - 1.5 || z > sp.z1 + 1.5)) continue;
          window.HKProps.getWorldColliders(pr, climbCols);
        }
        if (climbCols.length) {
          const topY = window.HKProps.queryClimbableTopY(x, z, wy + 0.15, 0.55, climbCols);
          if (topY > wy) wy = topY;
        }
      }
      return wy;
    }
    if (typeof Physics3D !== 'undefined' && typeof Physics3D.getFloorHeight === 'function') {
      const py = Physics3D.getFloorHeight(x, z, 0.52);
      if (Number.isFinite(py) && py > -1.0 && py < 1.2) return py;
    }
    if (x >= -7.05 && x <= 3.15 && z >= 9.05 && z <= 17.85) return 0.10;   // 西南口袋公园真实草地高程
    if (x >= -7.25 && x <= 19.50 && z >= 7.25 && z <= 9.05) return 0.165; // 南侧人行道砖面真实高程
    return 0.08;
  }
  function pondDepthAt(x, z) {
    // 地下溶洞蝾螈区域：返回溶洞湿石高度，防止贴地求解器把它拉到地表
    if (Math.hypot(x - salaPos[0], z - salaPos[2]) < 2.6) return salaPos[1];
    // 北侧河道、沙洲与两岸斜坡：返回真实岸坡/河床高程
    if (z <= -15.35) return groundYAt(x, z);
    // 地表草地与校园
    return groundYAt(x, z);
  }
  globalThis.pondDepthAt = pondDepthAt;

  // 北侧河道动态水体适配器（完整驱动绿头鸭、幼年小黄鸭、白鹭、鱼群、锦鲤、蜻蜓）
  const POND_CX = 2.2, POND_CZ = -23.8;
  const POND_SWIM = { rx: 5.4, rz: 3.1 };
  // [v73] 全量注册西南街区 + 口袋公园静态障碍物，彻底杜绝三花猫/橘猫穿车、穿招牌、穿花坛、穿公园矮墙！
  STATIC_OBSTACLES.push(
    // 旧红车本体 + 车后废旧轮胎堆 (x: -5.65..-3.25, z: 4.15..5.80)
    { x: -5.25, z: 4.95, r: 0.78 }, { x: -4.40, z: 5.00, r: 0.86 }, { x: -3.65, z: 5.05, r: 0.75 },
    // 倒地「喫茶 KISSA」霓虹招牌 (x: -1.68, z: 3.96)
    { x: -2.15, z: 3.92, r: 0.56 }, { x: -1.60, z: 3.96, r: 0.62 }, { x: -1.05, z: 4.02, r: 0.56 },
    // 商店前花坛与红邮筒/路灯柱
    { x:  0.25, z: 2.85, r: 0.85 }, { x: -0.95, z: 2.85, r: 0.55 }, { x: -6.45, z: 3.12, r: 0.55 },
    // 昭和公用电话亭 (x: -6.15, z: 8.45)
    { x: -6.15, z: 8.45, r: 0.78 },
    // 西南口袋公园北侧矮围墙（仅留出中间破墙通道 x: -3.55..-0.55 供猫自然进出！）
    { x: -6.30, z: 9.15, r: 0.55 }, { x: -5.45, z: 9.15, r: 0.55 }, { x: -4.60, z: 9.15, r: 0.55 }, { x: -3.95, z: 9.15, r: 0.45 },
    { x: -0.15, z: 9.15, r: 0.52 }, { x:  0.70, z: 9.15, r: 0.55 }, { x:  1.55, z: 9.15, r: 0.55 }, { x:  2.40, z: 9.15, r: 0.55 },
    // 西南口袋公园内全部设施：滑梯、沙坑、秋千架柱、完好长椅、侧翻长椅、倾倒路灯、枯死老树、倒塌残墙
    { x: -5.30, z: 12.60, r: 0.78 }, { x: -4.35, z: 12.65, r: 0.78 }, { x: -3.45, z: 12.80, r: 0.65 },
    { x: -2.20, z: 11.40, r: 1.48 },
    { x: -0.68, z: 14.20, r: 0.55 }, { x:  1.95, z: 14.80, r: 0.55 },
    { x:  1.20, z: 10.60, r: 0.65 }, { x: -3.15, z: 15.85, r: 0.82 },
    { x: -5.95, z: 14.35, r: 0.55 }, { x: -4.85, z: 14.55, r: 0.55 }, { x: -4.15, z: 14.65, r: 0.48 },
    { x: -5.55, z: 16.25, r: 0.92 }, { x: -6.65, z: 15.35, r: 0.75 }
  );
  // 统一把北岸河滩全部障碍物（42河石 + 5沙洲大石 + 枯木 + 6木桩 + 船/轮胎/路牌/桥墩/护岸墙）注入 HK.Collide
  if (typeof HK !== 'undefined' && HK.Collide && typeof HK.Collide.registerBoxes === 'function') {
    if (Array.isArray(window.__northObstacles)) HK.Collide.registerBoxes(window.__northObstacles);
    // [Static Overview] Static authored boxes are synced to HK.Collide through the unified HKColliderRegistry
    // (readonly static facade; zero dynamic rigid-body physics).
    if (window.HKColliderRegistry && typeof window.HKColliderRegistry.syncScene === 'function') {
      window.HKColliderRegistry.syncScene(window.scene || _MAIN_SCENE);
    }
    if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._drainWildlifeObstacles(HK.Collide, STATIC_OBSTACLES);
  }
  const _isRiverClear = (x, z, r = 0.30) => {
    const bed = groundYAt(x, z);
    if (HK.Collide && HK.Collide.built) {
      if (HK.Collide.penetration({ x, z, y: Math.max(bed + 0.05, getNorthWaterY() - 0.15), r, h: 0.45 })) return false;
    }
    return true;
  };
  const water = {
    surfaceY: () => getNorthWaterY(),
    bedY: () => -3.65,
    isLowWater: (x, z) => {
      if (typeof x === 'number' && typeof z === 'number') {
        return (getNorthWaterY() - groundYAt(x, z)) < 0.14;
      }
      return (getNorthWaterY() - (-3.65)) <= 0.72;
    },
    depthAt: (x, z) => getNorthWaterY() - groundYAt(x, z),
    hasDryShore: true,
    floatY: () => getNorthWaterY() - 0.025,
    landY: (x, z) => Math.max(getNorthWaterY() - 0.025, groundYAt(x, z) + 0.004),
    isWater: (x, z) => (z <= -15.35) && (getNorthWaterY() - groundYAt(x, z) >= 0.14),
    // [v63] 放宽西侧包络至 -14.80，支持鸭群夜晚游至西岸石阶旁缓坡草岸（图2 红圈1）安稳上岸入睡
    clampRiverArea: (x, z) => {
      let cx = clamp(x, -16.60, 11.80);
      let cz = clamp(z, -30.15, -19.65);
      if (groundYAt(cx, cz) > -0.75) {
        cx = mix(cx, POND_CX, 0.08);
        cz = mix(cz, POND_CZ, 0.08);
      }
      return [cx, cz];
    },
    clampWater: (x, z) => [clamp(x, -16.60, 11.80), clamp(z, -29.85, -19.65)],
    clampLand: (x, z) => [clamp(x, -16.60, 11.80), clamp(z, -29.85, -19.65)],
    pickWaterTarget: (rng) => {
      const rfn = rng || Math.random;
      for (let tries = 0; tries < 14; tries++) {
        const cx = mix(-4.10, 9.80, rfn());
        const cz = mix(-27.40, -20.15, rfn());
        if ((getNorthWaterY() - groundYAt(cx, cz)) >= 0.32 && _isRiverClear(cx, cz, 0.36)) return [cx, cz];
      }
      return [POND_CX + (rfn() - 0.5) * 2.0, POND_CZ + (rfn() - 0.5) * 1.4];
    },
    pickLandTarget: (rng) => {
      const rfn = rng || Math.random;
      // 沙洲南侧开阔干滩与无障碍浅滩取样（避免跨枯木来回穿行引发抖动）
      const spots = [[-1.25, -28.35], [-0.85, -28.35], [-0.45, -28.28], [0.25, -28.20], [0.75, -28.45], [-1.45, -28.25]];
      for (let tries = 0; tries < 10; tries++) {
        const s = spots[Math.floor(rfn() * spots.length)];
        const cx = s[0] + (rfn() - 0.5) * 0.24;
        const cz = s[1] + (rfn() - 0.5) * 0.18;
        if ((getNorthWaterY() - groundYAt(cx, cz)) <= 0.20 && _isRiverClear(cx, cz, 0.30)) return [cx, cz];
      }
      return [-0.95, -28.35];
    },
    spawn: (i) => i === 0 ? [1.8, -23.4] : [0.9, -24.1],
    shore: (i) => i === 0 ? [-1.25, -28.55] : [-0.62, -28.52],
    home: V(POND_CX, 0, POND_CZ),
    normalDepth: () => 1.35,
    pickTarget: (rng) => water.pickWaterTarget(rng),
    spawnSwimRipple: (x, z, scale) => {
      if (_worldRipples) _worldRipples.spawn(x, z, scale);
    },
    // [v63] 夜晚休息点迁至西岸石阶码头右侧、两块大河石之间的缓坡草岸（图2 红圈1）
    sleep: (i) => i === 0 ? [-15.10, -21.58] : [-14.32, -21.62],
  };
  const _worldRipples = (W.kit && typeof W.kit.createWaterRipplePool === 'function')
    ? W.kit.createWaterRipplePool(wildlifeRoot, () => getNorthWaterY(), null)
    : null;
  if (_worldRipples) animators.push((t) => _worldRipples.update(t));

  // 主场景全图真实生态坐标清单（完整覆写 HKSceneMap.MAP 的全部标准锚点）
  const baseMap = HKSceneMap.MAP;
  const foxY = (typeof window.__westTerrainY === 'function' ? window.__westTerrainY(-15.8, -1.2) : 3.85);
  const egretY = getRiverBedY(0.75, -29.15);
  const wireMid = (typeof wirePath !== 'undefined' && wirePath) ? wirePath.getPointAt(0.5) : V(0, 4.2, 2.0);
  const mainAnchors = Object.assign({}, baseMap.anchors || {}, {
    'pond.splash':     { x: -3.45, y: getNorthWaterY(), z: -25.10 },
    'pond.fishSchool': { x: 5.20,  y: getNorthWaterY() - 0.45, z: -23.20 },
    'pond.riverFish':  { x: -0.60, y: getNorthWaterY() - 0.25, z: -23.40 },
    'pond.dragonfly':  { x: -0.45, y: getNorthWaterY() + 0.40, z: -27.20 },
    'pond.perch':      (window.__kfPostTopWorld ? { x: window.__kfPostTopWorld.x, y: window.__kfPostTopWorld.y, z: window.__kfPostTopWorld.z } : { x: -5.35, y: -3.65 + 2.45, z: -25.80 }),
    'pond.egretBank':  { x: 0.75,  y: egretY, z: -29.15, yaw: -2.4 },
    'pond.salamander': { x: salaPos[0], y: salaPos[1], z: salaPos[2], yaw: 0.5 },
    'pond.butterfly':  { x: -2.65, y: 0.12, z: 13.55 },
    'garden.foxPost':  { x: -15.8, y: foxY, z: -1.20 },
    'garden.catPatch': { x: -4.40, y: 1.43, z: 5.02 },
    'garden.rabbitRun':{ x: 21.05, y: 0.088, z: 8.35 },
    'cave.batRoost':   { x: -4.40, y: -1.62, z: -3.90 },
    'wire.roost':      { x: wireMid.x, y: wireMid.y, z: wireMid.z },
    'sky.swallow':     { x: -2.00, y: 11.50, z: -6.00 },
    'sky.swallowB':    { x: -2.00, y: 11.50, z: -6.00 },
    'hutch.home':      { x: 21.05, y: 0.72, z: 8.35 },
    'hutch.door':      { x: 22.10, y: 0.08, z: 8.35 },
    'shelter.eave':    { x: -4.15, y: 1.43, z: 4.65 },
    'shelter.pavilion':{ x: -5.25, y: 0.12, z: 12.20 },
    'cave.fish':       { x: -3.80, y: -4.16, z: -4.20 },
    'koi.home':        { x: 2.60,  y: getNorthWaterY() - 0.42, z: -22.20 }
  });
  const mainMap = Object.assign({}, baseMap, {
    stage: { cx: 4.0, cz: -8.0, w: 56.0, d: 52.0, hw: 28.0, hd: 26.0, topY: 0.002 },
    pond: Object.assign({}, baseMap.pond, {
      cx: POND_CX, cz: POND_CZ, scale: 1.4,
      bedY: -3.65, levelY: getNorthWaterY(), landY: 0.004,
      centroid: [POND_CX, POND_CZ],
      swim: POND_SWIM,
      reeds: {
        perches: (window.__sandbarPerches ? window.__sandbarPerches.map(p => [p.x, p.y, p.z]) : [[-1.12, -1.96, -29.06], [-0.18, -1.98, -28.75], [-0.40, -1.73, -29.80]])
      },
      reedPerches: (window.__sandbarPerches ? window.__sandbarPerches.map(p => ({ x: p.x, y: p.y, z: p.z })) : [
        { x: -1.12, y: -1.96, z: -29.06 },
        { x: -0.18, y: -1.98, z: -28.75 },
        { x: -0.40, y: -1.73, z: -29.80 }
      ])
    }),
    ground: {
      rabbitA: { home: [22.95, 7.65], exit: [23.45, 7.35], wps: [[22.95, 7.65], [24.30, 6.20], [23.40, 4.40], [25.60, 7.80]] },
      rabbitB: { home: [24.45, 5.20], exit: [23.85, 8.35], wps: [[24.45, 5.20], [26.80, 4.80], [25.20, 2.20], [27.50, 7.40]] },
      rabbitC: { home: [25.85, 9.10], exit: [23.55, 9.25], wps: [[25.85, 9.10], [28.40, 8.60], [27.20, 11.40], [29.40, 6.40]] },
      catCalico: { home: [-2.65, 5.35] },
      catGinger: { home: [ 9.85, 2.85] },
      fox: {
        home: [-14.6, 0.65],
        yaw: 0.65,
        wps: [[-14.6, 0.65], [-13.4, 1.35], [-15.6, 0.35], [-14.3, -0.55]]
      },
      egret: { home: [0.75, -29.15] },
      salamander: { home: [salaPos[0], salaPos[2]] }
    },
    air: Object.assign({}, baseMap.air, {
      scale: 1.5,
      egret: Object.assign({}, baseMap.air.egret, { radius: 3.2, rise: 2.8 }),
      bat: Object.assign({}, baseMap.air.bat, { radius: 1.6, rise: 0.45 }),
      swallow: Object.assign({}, baseMap.air.swallow, { cx: -2.0, cy: 11.5, cz: -6.0, rx: 14.0, rz: 10.0 })
    }),
    anchors: mainAnchors
  });

  // 同步覆写 HKSceneMap.MAP.pond 与 mainMap.anchor()，确保所有直读 HKSceneMap.MAP 或 ctx.anchor() 的模块全部落位到主场景真实坐标
  Object.assign(HKSceneMap.MAP.stage, mainMap.stage);
  Object.assign(HKSceneMap.MAP.pond, mainMap.pond);
  Object.assign(HKSceneMap.MAP.air, mainMap.air);
  mainMap.anchor = function (key, who) {
    const a = mainMap.anchors && mainMap.anchors[key];
    if (a) { const _r = (a.clone ? a.clone() : V(a.x, a.y, a.z)); if (typeof a.yaw === 'number') _r.yaw = a.yaw; return _r; }
    if (typeof baseMap.anchor === 'function') {
      try { return baseMap.anchor(key, who); } catch (_) {}
    }
    return V(0, 0, 0);
  };
  HKAnimalCtx.anchor = mainMap.anchor;

  // 电线曲线直接接入主场景真实电线 wirePath
  const wireCurve = (typeof wirePath !== 'undefined' && wirePath)
    ? wirePath
    : new T.CatmullRomCurve3([V(-4, 4.2, 2), V(0, 4.0, 2), V(4, 4.2, 2)]);

  const StudioVFX = HK.VFX.build({ THREE: T, scene: _MAIN_SCENE });
  animators.push((t) => {
    const dt = HK.math.frameDt(t, StudioVFX.__lastT || 0);
    StudioVFX.__lastT = t;
    StudioVFX.update(dt);
  });

  const bridgeToast = (msg) => {
    if (typeof showToast === 'function') showToast(msg, 3200);
    else if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) InteractionSystem.showToast(msg, 3200);
  };

  // groupToken is already registered by solvers.js (duckDesync)

  const reedPerches = [
    V(-1.2, getNorthWaterY() + 0.35, -27.2),
    V(-0.4, getNorthWaterY() + 0.38, -27.6),
    V( 1.1, getNorthWaterY() + 0.34, -27.4)
  ];

  HKAnimalCtx.reg({
    THREE: T,
    scene: _MAIN_SCENE,
    stage: wildlifeRoot,
    sceneMap: mainMap,
    EnvState,
    WorldState: _wState,
    lowWaterMode: false,
    animators,
    StudioVFX,
    showToast: bridgeToast,
    water,
    wireCurve,
    groundYAt,
    pondDepthAt,
    isHarshWeather,
    isShelterEnv,
    createDeparture,
    reedPerches,
    REED_PERCHES: mainMap.pond.reedPerches,
    dynamicAgents,
    globalNightK,
    anchor: HKAnimalCtx.anchor,
    get poolY() { return getNorthWaterY(); },
    set poolY(v) {}
  });


  // 将主世界动态上下文绑定至 HKWildlife 公共底座（同步 solvers 避障/水位/地盘）
  W.bindRuntime({
    hostMode: 'world',
    scene: _MAIN_SCENE,
    wildlifeRoot,
    debugGroup,
    effects,
    dynamicAgents,
    STATIC_OBSTACLES,
    animators,
    EnvState,
    WorldState: _wState,
    StudioVFX,
    globalNightK,
    groundYAt,
    pondDepthAt,
    getNorthWaterY,
    water,
    wireCurve,
    reedPerches,
    showToast: bridgeToast,
    roam: W.getDefaultWorldRoam(),
  });

  // 初始化所有已按需加载的物种包工厂
  W.initRegisteredPacks();

  // 按当前场景 HIKARI_ACTIVE_WILDLIFE 实例化对应动物（仅实例化已加载物种包中的条目）
  const entities = [];
  const orderedSpawnKeys = [
    'rabbit_daifuku', 'rabbit_kuri', 'rabbit_goma',
    'cat_calico', 'cat_ginger',
    'fox',
    'duck', 'duckling', 'egret',
    'kingfisher', 'sparrow_flock', 'river_fish', 'sparrow_hero',
    'koi', 'salamander', 'butterflies', 'dragonfly',
    'bat', 'underground_fish', 'swallow'
  ];
  for (let i = 0; i < orderedSpawnKeys.length; i++) {
    const key = orderedSpawnKeys[i];
    if (window.HIKARI_ACTIVE_WILDLIFE && !window.HIKARI_ACTIVE_WILDLIFE.has(key)) continue;
    if (!W.getActorRecipe(key)) continue;
    try {
      const res = W.spawnActor(key);
      if (Array.isArray(res)) entities.push(...res);
      else if (res) entities.push(res);
    } catch (err) {
      console.error('[WildlifeV3] Build failed for ' + key + ':', err);
    }
  }

  HKAnimalCtx.reg({ entities });

  // 隐藏蝙蝠工坊自带的临时小岩棚（主场景地下溶洞已有真实岩顶）
  const batEnt = entities.find(e => e.id === 'cave_bat');
  if (batEnt && batEnt.root) {
    for (let ci = 0; ci < Math.min(5, batEnt.root.children.length); ci++) {
      const ch = batEnt.root.children[ci];
      if (ch && ch.isMesh) ch.visible = false;
    }
  }

  // 挂载非蒙皮隐形点击球 + 概览点击交互（纯全局概览模式，零 FP 依赖）
  const hitTargets = [];
  for (const ent of entities) {
    if (Array.isArray(ent.hitMembers) && ent.hitMembers.length) {
      for (const hm of ent.hitMembers) {
        if (hm && hm.obj) hitTargets.push({ obj: hm.obj, onHit: hm.onHit });
      }
    } else if (ent.root && typeof ent.interact === 'function') {
      const hs = addHitSphere(ent.root, 0.34, 0, ent.targetOffsetY || 0.16, 0);
      hitTargets.push({ obj: hs, onHit: () => ent.interact() });
    }
  }
  const hitMeshes = hitTargets.map(h => h.obj);
  const wRay = new T.Raycaster();
  const wPtr = new T.Vector2();
  let pdX = 0, pdY = 0;
  window.addEventListener('pointerdown', (e) => { pdX = e.clientX; pdY = e.clientY; }, { passive: true });
  window.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || window.__HIKARI_WORKBENCH_ACTIVE) return;
    if (Math.hypot(e.clientX - pdX, e.clientY - pdY) > 7) return;
    if (e.target && e.target.tagName !== 'CANVAS') return;
    if (typeof renderer === 'undefined' || !renderer || !renderer.domElement) return;
    const rect = renderer.domElement.getBoundingClientRect();
    wPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    wPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const activeCam = (window.__hkBinocularActive && window.__hkBinoCamera) ? window.__hkBinoCamera : camera;
    wRay.setFromCamera(wPtr, activeCam);
    const hits = wRay.intersectObjects(hitMeshes, false);
    if (hits.length) {
      const target = hitTargets.find(h => h.obj === hits[0].object);
      if (target && typeof target.onHit === 'function') target.onHit();
    }
  });

  // 桥接主场景电线电击事件 -> 小麻雀群触电坠落 + 大麻雀飞离
  const spFlock = entities.find(e => e.id === 'sparrow_wire_flock');
  const spHero  = entities.find(e => e.id === 'sparrow_hero');
  if (typeof WildlifeSystem !== 'undefined' && WildlifeSystem && spFlock) {
    const _origStun = WildlifeSystem.stunSparrows;
    WildlifeSystem.stunSparrows = function (zapPos) {
      if (zapPos) StudioVFX.spawnElectricSparks(zapPos.x, zapPos.y, zapPos.z, 22);
      if (spFlock.zapNearest) spFlock.zapNearest(zapPos);
      if (spHero && spHero.onWireZap) spHero.onWireZap();
      if (typeof _origStun === 'function') { try { _origStun(zapPos); } catch (_) {} }
    };
  }

  // 接入主场景帧循环
  _MAIN_ANIMATORS.push((t) => {
    syncEnvState();
    for (let i = 0; i < animators.length; i++) {
      animators[i](t);
    }
  });

  // 单区/多区预览边界外动物自动隐藏，杜绝悬空浮在空白边界外
  const _splitB = window.__HIKARI_SPLIT_ACTIVE_BOUNDS;
  if (_splitB && Number.isFinite(_splitB.x0) && Number.isFinite(_splitB.x1) && Number.isFinite(_splitB.z0) && Number.isFinite(_splitB.z1)) {
    const _wp = new T.Vector3();
    const _pad = 0.45;
    if (wildlifeRoot && Array.isArray(wildlifeRoot.children)) {
      wildlifeRoot.updateMatrixWorld(true);
      for (let i = 0; i < wildlifeRoot.children.length; i++) {
        const ch = wildlifeRoot.children[i];
        if (!ch || !ch.position) continue;
        ch.getWorldPosition(_wp);
        if (_wp.x < _splitB.x0 - _pad || _wp.x > _splitB.x1 + _pad || _wp.z < _splitB.z0 - _pad || _wp.z > _splitB.z1 + _pad) {
          ch.visible = false;
        }
      }
    }
  }

  window.__HIKARI_WILDLIFE_V3__ = {
    entities, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, HK, STATIC_OBSTACLES, HKAnimalCtx,
  };
  if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._notifyWildlifeReady(window.__HIKARI_WILDLIFE_V3__);
})(T, scene, animators);
