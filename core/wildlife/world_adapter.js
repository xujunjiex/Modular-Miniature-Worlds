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
      if (st.k > 0.94) st.hidden = true; else if (st.k < 0.92) st.hidden = false;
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

  // 从各激活区的 zone.meta.json (wildlifeConfig) 动态聚合动物出生坐标、巡逻点、水域范围与静态障碍物
  // （彻底解耦核心与区块坐标：修改任意区的 zone.meta.json 即可独立移动该区动物，无需碰 world_adapter.js）
  function _collectZoneWildlifeConfig() {
    const agg = { anchors: {}, ground: {}, air: {}, pond: null, obstacles: [] };
    const ctxZones = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.zones)) ? window.WORLD_CONTEXT.zones : [];
    const manZones = (window.HIKARI_WORLD_MANIFEST && Array.isArray(window.HIKARI_WORLD_MANIFEST.zones)) ? window.HIKARI_WORLD_MANIFEST.zones : [];
    const allZones = ctxZones.length ? ctxZones : manZones;
    const activeSet = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds) && window.WORLD_CONTEXT.activeZoneIds.length)
      ? new Set(window.WORLD_CONTEXT.activeZoneIds)
      : null;

    const applyCfg = (cfg, includeObstacles) => {
      if (!cfg || typeof cfg !== 'object') return;
      if (cfg.anchors && typeof cfg.anchors === 'object') {
        for (const [k, v] of Object.entries(cfg.anchors)) {
          if (v && typeof v === 'object') agg.anchors[k] = Object.assign({}, v);
        }
      }
      if (cfg.ground && typeof cfg.ground === 'object') {
        for (const [k, v] of Object.entries(cfg.ground)) {
          if (v && typeof v === 'object') agg.ground[k] = Object.assign({}, v);
        }
      }
      if (cfg.air && typeof cfg.air === 'object') {
        for (const [k, v] of Object.entries(cfg.air)) {
          if (v && typeof v === 'object') agg.air[k] = Object.assign({}, v);
        }
      }
      if (cfg.pond && typeof cfg.pond === 'object') {
        agg.pond = Object.assign({}, agg.pond || {}, cfg.pond);
      }
      if (includeObstacles && Array.isArray(cfg.obstacles)) {
        for (let i = 0; i < cfg.obstacles.length; i++) {
          const ob = cfg.obstacles[i];
          if (ob && typeof ob.x === 'number' && typeof ob.z === 'number') agg.obstacles.push(ob);
        }
      }
    };

    // 先聚合全图区配置作为跨边界参考，再用当前激活区覆写并仅注入激活区的静态障碍物
    for (let i = 0; i < allZones.length; i++) {
      const z = allZones[i];
      if (!z || !z.wildlifeConfig) continue;
      if (!activeSet || !activeSet.has(z.id)) applyCfg(z.wildlifeConfig, !activeSet);
    }
    if (activeSet) {
      for (let i = 0; i < allZones.length; i++) {
        const z = allZones[i];
        if (!z || !z.wildlifeConfig || !activeSet.has(z.id)) continue;
        applyCfg(z.wildlifeConfig, true);
      }
    }
    return agg;
  }
  const _zoneWL = _collectZoneWildlifeConfig();

  // 洞穴蝾螈锚点（优先读取运行时湿石顶锚点，其次读取所在区 zone.meta.json 的 wildlifeConfig）
  const _cfgSala = _zoneWL.anchors['pond.salamander'];
  const caveSalaAnchor = window.__caveSalaAnchor;
  const salaPos = (caveSalaAnchor && Number.isFinite(caveSalaAnchor.x))
    ? [caveSalaAnchor.x, caveSalaAnchor.y, caveSalaAnchor.z]
    : (_cfgSala ? [_cfgSala.x, _cfgSala.y, _cfgSala.z] : [0, 0, 0]);

  // [Batch 3] Reused scratch for the 2D prop-grid climbable-top queries (no per-call allocation).
  const _adapterNearPropRoots = [];
  const _adapterNearPropRootsOut = [];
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
      if (window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function' &&
          window.HK && window.HK.Collide && typeof window.HK.Collide._queryNearbyPropRoots === 'function') {
        const climbCols = _adapterNearPropRoots;
        climbCols.length = 0;
        const nearRoots = window.HK.Collide._queryNearbyPropRoots(x, z, 1.5, _adapterNearPropRootsOut);
        for (let i = 0; i < nearRoots.length; i++) {
          window.HKProps.getWorldColliders(nearRoots[i], climbCols);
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

  // 动态水体适配器（水域参数完全由所在区 zone.meta.json 的 wildlifeConfig.pond 驱动，零硬编码区坐标）
  const _pondCfg = _zoneWL.pond || {};
  const POND_CX = Number.isFinite(_pondCfg.cx) ? _pondCfg.cx : 0;
  const POND_CZ = Number.isFinite(_pondCfg.cz) ? _pondCfg.cz : 0;
  const POND_SWIM = _pondCfg.swim || { rx: 4.0, rz: 2.5 };
  const POND_BED_Y = Number.isFinite(_pondCfg.bedY) ? _pondCfg.bedY : -3.65;
  const POND_LAND_Y = Number.isFinite(_pondCfg.landY) ? _pondCfg.landY : 0.004;
  const WATER_Z_MAX = Number.isFinite(_pondCfg.waterZMax) ? _pondCfg.waterZMax : 9999;
  const RIVER_X = (_pondCfg.riverBounds && _pondCfg.riverBounds.x) || [POND_CX - 6, POND_CX + 6];
  const RIVER_Z = (_pondCfg.riverBounds && _pondCfg.riverBounds.z) || [POND_CZ - 5, POND_CZ + 5];
  const CLAMP_X = (_pondCfg.clampBounds && _pondCfg.clampBounds.x) || RIVER_X;
  const CLAMP_Z = (_pondCfg.clampBounds && _pondCfg.clampBounds.z) || RIVER_Z;
  const TARGET_X = (_pondCfg.waterTargetRange && _pondCfg.waterTargetRange.x) || [POND_CX - POND_SWIM.rx, POND_CX + POND_SWIM.rx];
  const TARGET_Z = (_pondCfg.waterTargetRange && _pondCfg.waterTargetRange.z) || [POND_CZ - POND_SWIM.rz, POND_CZ + POND_SWIM.rz];
  const LAND_SPOTS = Array.isArray(_pondCfg.landSpots) && _pondCfg.landSpots.length ? _pondCfg.landSpots : [[POND_CX, POND_CZ - POND_SWIM.rz]];
  const DUCK_SPAWNS = Array.isArray(_pondCfg.duckSpawns) && _pondCfg.duckSpawns.length ? _pondCfg.duckSpawns : [[POND_CX, POND_CZ], [POND_CX - 0.8, POND_CZ - 0.5]];
  const DUCK_SHORES = Array.isArray(_pondCfg.duckShores) && _pondCfg.duckShores.length ? _pondCfg.duckShores : LAND_SPOTS;
  const DUCK_SLEEPS = Array.isArray(_pondCfg.duckSleeps) && _pondCfg.duckSleeps.length ? _pondCfg.duckSleeps : DUCK_SHORES;
  const REED_PERCHES_CFG = Array.isArray(_pondCfg.reedPerches) ? _pondCfg.reedPerches : [];

  // 注入当前激活区在 zone.meta.json (wildlifeConfig.obstacles) 中声明的静态障碍物
  for (let i = 0; i < _zoneWL.obstacles.length; i++) STATIC_OBSTACLES.push(_zoneWL.obstacles[i]);
  // 统一把北岸河滩全部障碍物注入 HK.Collide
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
    bedY: () => POND_BED_Y,
    isLowWater: (x, z) => {
      if (typeof x === 'number' && typeof z === 'number') {
        return (getNorthWaterY() - groundYAt(x, z)) < 0.14;
      }
      return (getNorthWaterY() - POND_BED_Y) <= 0.72;
    },
    depthAt: (x, z) => getNorthWaterY() - groundYAt(x, z),
    hasDryShore: true,
    floatY: () => getNorthWaterY() - 0.025,
    landY: (x, z) => Math.max(getNorthWaterY() - 0.025, groundYAt(x, z) + 0.004),
    isWater: (x, z) => (z <= WATER_Z_MAX) && (getNorthWaterY() - groundYAt(x, z) >= 0.14),
    clampRiverArea: (x, z) => {
      let cx = clamp(x, RIVER_X[0], RIVER_X[1]);
      let cz = clamp(z, RIVER_Z[0], RIVER_Z[1]);
      if (groundYAt(cx, cz) > -0.75) {
        cx = mix(cx, POND_CX, 0.08);
        cz = mix(cz, POND_CZ, 0.08);
      }
      return [cx, cz];
    },
    clampWater: (x, z) => [clamp(x, CLAMP_X[0], CLAMP_X[1]), clamp(z, CLAMP_Z[0], CLAMP_Z[1])],
    clampLand: (x, z) => [clamp(x, CLAMP_X[0], CLAMP_X[1]), clamp(z, CLAMP_Z[0], CLAMP_Z[1])],
    pickWaterTarget: (rng) => {
      const rfn = rng || Math.random;
      for (let tries = 0; tries < 14; tries++) {
        const cx = mix(TARGET_X[0], TARGET_X[1], rfn());
        const cz = mix(TARGET_Z[0], TARGET_Z[1], rfn());
        if ((getNorthWaterY() - groundYAt(cx, cz)) >= 0.32 && _isRiverClear(cx, cz, 0.36)) return [cx, cz];
      }
      return [POND_CX + (rfn() - 0.5) * 2.0, POND_CZ + (rfn() - 0.5) * 1.4];
    },
    pickLandTarget: (rng) => {
      const rfn = rng || Math.random;
      for (let tries = 0; tries < 10; tries++) {
        const s = LAND_SPOTS[Math.floor(rfn() * LAND_SPOTS.length)];
        const cx = s[0] + (rfn() - 0.5) * 0.24;
        const cz = s[1] + (rfn() - 0.5) * 0.18;
        if ((getNorthWaterY() - groundYAt(cx, cz)) <= 0.20 && _isRiverClear(cx, cz, 0.30)) return [cx, cz];
      }
      const fb = LAND_SPOTS[0];
      return [fb[0], fb[1]];
    },
    spawn: (i) => DUCK_SPAWNS[i % DUCK_SPAWNS.length],
    shore: (i) => DUCK_SHORES[i % DUCK_SHORES.length],
    home: V(POND_CX, 0, POND_CZ),
    normalDepth: () => 1.35,
    pickTarget: (rng) => water.pickWaterTarget(rng),
    spawnSwimRipple: (x, z, scale) => {
      if (_worldRipples) _worldRipples.spawn(x, z, scale);
    },
    sleep: (i) => DUCK_SLEEPS[i % DUCK_SLEEPS.length],
  };
  const _worldRipples = (W.kit && typeof W.kit.createWaterRipplePool === 'function')
    ? W.kit.createWaterRipplePool(wildlifeRoot, () => getNorthWaterY(), null)
    : null;
  if (_worldRipples) animators.push((t) => _worldRipples.update(t));

  // 从各区 zone.meta.json (wildlifeConfig) 解析动态锚点（支持 waterOffset / riverBed / terrainY 实时贴合）
  const baseMap = HKSceneMap.MAP;
  const wireMid = (typeof wirePath !== 'undefined' && wirePath) ? wirePath.getPointAt(0.5) : V(0, 4.2, 2.0);
  const resolvedAnchors = {};
  for (const [key, spec] of Object.entries(_zoneWL.anchors)) {
    if (!spec || typeof spec !== 'object') continue;
    const ax = Number(spec.x) || 0;
    const az = Number(spec.z) || 0;
    let ay = Number.isFinite(spec.y) ? spec.y : 0;
    if (typeof spec.waterOffset === 'number') {
      ay = getNorthWaterY() + spec.waterOffset;
    } else if (spec.riverBed) {
      ay = getRiverBedY(ax, az);
    } else if (spec.terrainY === 'west' && typeof window.__westTerrainY === 'function') {
      ay = window.__westTerrainY(ax, az);
    }
    const entry = { x: ax, y: ay, z: az };
    if (typeof spec.yaw === 'number') entry.yaw = spec.yaw;
    resolvedAnchors[key] = entry;
  }
  // 运行时实时地标锚点优先（如翠鸟栖木顶、溶洞湿石顶、电线中点）
  if (window.__kfPostTopWorld) {
    resolvedAnchors['pond.perch'] = { x: window.__kfPostTopWorld.x, y: window.__kfPostTopWorld.y, z: window.__kfPostTopWorld.z };
  }
  if (caveSalaAnchor && Number.isFinite(caveSalaAnchor.x)) {
    resolvedAnchors['pond.salamander'] = Object.assign({}, resolvedAnchors['pond.salamander'] || { yaw: 0.5 }, { x: salaPos[0], y: salaPos[1], z: salaPos[2] });
  }
  resolvedAnchors['wire.roost'] = { x: wireMid.x, y: wireMid.y, z: wireMid.z };

  const mainAnchors = Object.assign({}, baseMap.anchors || {}, resolvedAnchors);
  const resolvedGround = Object.assign({}, baseMap.ground || {}, _zoneWL.ground);
  if (caveSalaAnchor && Number.isFinite(caveSalaAnchor.x)) {
    resolvedGround.salamander = Object.assign({}, resolvedGround.salamander || {}, { home: [salaPos[0], salaPos[2]] });
  }
  const resolvedAir = Object.assign({}, baseMap.air, { scale: 1.5 });
  for (const [k, v] of Object.entries(_zoneWL.air)) {
    resolvedAir[k] = Object.assign({}, baseMap.air && baseMap.air[k] ? baseMap.air[k] : {}, v);
  }

  const mainMap = Object.assign({}, baseMap, {
    stage: { cx: 4.0, cz: -8.0, w: 56.0, d: 52.0, hw: 28.0, hd: 26.0, topY: 0.002 },
    pond: Object.assign({}, baseMap.pond, {
      cx: POND_CX, cz: POND_CZ, scale: Number.isFinite(_pondCfg.scale) ? _pondCfg.scale : 1.4,
      bedY: POND_BED_Y, levelY: getNorthWaterY(), landY: POND_LAND_Y,
      centroid: [POND_CX, POND_CZ],
      swim: POND_SWIM,
      reeds: {
        perches: (window.__sandbarPerches ? window.__sandbarPerches.map(p => [p.x, p.y, p.z]) : REED_PERCHES_CFG)
      },
      reedPerches: (window.__sandbarPerches ? window.__sandbarPerches.map(p => ({ x: p.x, y: p.y, z: p.z })) : REED_PERCHES_CFG.map(p => ({ x: p[0], y: p[1], z: p[2] })))
    }),
    ground: resolvedGround,
    air: resolvedAir,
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

  // 挂载非蒙皮隐形点击球并 100% 统一注册进 HKOverviewInteract 总览交互总线（零私自 pointerup / 零双轨射线）
  const _cleanAnimalLabel = (ent) => {
    const raw = (ent && (ent.name || ent.id)) ? String(ent.name || ent.id) : '小动物';
    return raw.replace(/[（(][^）)]*[）)]/g, '').trim() || raw;
  };
  const hitTargets = [];
  const _oi = window.HKOverviewInteract;
  const _canReg = !!(_oi && typeof _oi.registerClickTarget === 'function');
  for (let ei = 0; ei < entities.length; ei++) {
    const ent = entities[ei];
    if (!ent) continue;
    const label = _cleanAnimalLabel(ent);
    if (Array.isArray(ent.hitMembers) && ent.hitMembers.length) {
      for (let mi = 0; mi < ent.hitMembers.length; mi++) {
        const hm = ent.hitMembers[mi];
        if (!hm || !hm.obj) continue;
        hm.obj.userData.allowTransparentRaycast = true;
        hm.obj.userData.__hkHitProxy = true;
        const objs = [hm.obj];
        if (hm.obj.parent && hm.obj.parent !== ent.root && hm.obj.parent !== wildlifeRoot) {
          objs.push(hm.obj.parent);
        }
        const tid = `wildlife:${ent.id || ei}:${mi}`;
        hm.obj.userData.__hkWildlifeTargetId = tid;
        hitTargets.push({ id: tid, obj: hm.obj, objects: objs, label, onHit: hm.onHit });
        if (_canReg) {
          _oi.registerClickTarget(tid, {
            label,
            category: 'wildlife',
            objects: objs,
            onClick: () => {
              if (typeof hm.onHit === 'function') hm.onHit();
              return true;
            },
          });
        }
      }
    } else if (ent.root && typeof ent.interact === 'function') {
      const hs = addHitSphere(ent.root, 0.34, 0, ent.targetOffsetY || 0.16, 0);
      const objs = [hs, ent.root];
      const tid = `wildlife:${ent.id || ei}`;
      hs.userData.__hkWildlifeTargetId = tid;
      hitTargets.push({ id: tid, obj: hs, objects: objs, label, onHit: () => ent.interact() });
      if (_canReg) {
        _oi.registerClickTarget(tid, {
          label,
          category: 'wildlife',
          objects: objs,
          onClick: () => {
            ent.interact();
            return true;
          },
        });
      }
    }
  }
  const hitMeshes = hitTargets.map(h => h.obj);

  // 桥接主场景电线电击事件 -> 小麻雀群触电坠落 + 同伴惊飞 + 大麻雀飞离
  const spFlock = entities.find(e => e.id === 'sparrow_wire_flock');
  const spHero  = entities.find(e => e.id === 'sparrow_hero');
  const _wlSys = (window.Hikarizaka && window.Hikarizaka.WildlifeSystem) || window.WildlifeSystem || (typeof WildlifeSystem !== 'undefined' ? WildlifeSystem : null);
  if (_wlSys && (spFlock || spHero)) {
    const _origStun = _wlSys.stunSparrows;
    _wlSys.stunSparrows = function (zapPos) {
      // 先投递命中电线坐标给雀群状态机，再放 VFX / 主角闪避 / 旧链式回调；
      // 每一步独立 try/catch，任何一处特效或旧监听异常都不会吞掉电击掉落。
      let pickedIdx = -1;
      if (spFlock && typeof spFlock.zapNearest === 'function') {
        try { pickedIdx = spFlock.zapNearest(zapPos); } catch (_e) {}
      }
      const flockHit = (typeof pickedIdx === 'number' && pickedIdx >= 0);
      let heroHit = false;
      if (spHero && typeof spHero.onWireZap === 'function') {
        try { spHero.onWireZap(); heroHit = true; } catch (_e) {}
      }
      if (zapPos) {
        try {
          const zx = Number(zapPos.x) || 0;
          const zy = Number(zapPos.y) || 0;
          const zz = Number(zapPos.z) || 0;
          StudioVFX.spawnElectricSparks(zx, zy, zz, 26);
          StudioVFX.spawnElectricSparks(zx - 0.42, zy + 0.05, zz, 14);
          StudioVFX.spawnElectricSparks(zx + 0.42, zy - 0.04, zz, 14);
        } catch (_e) {}
      }
      if (typeof _origStun === 'function') { try { _origStun(zapPos); } catch (_e) {} }
      return flockHit || heroHit;
    };
    window.WildlifeSystem = _wlSys;
    if (window.Hikarizaka) window.Hikarizaka.WildlifeSystem = _wlSys;
  }

  // 接入主场景帧循环（逐动物异常隔离，防止单个物种报错拖垮电线麻雀状态机）
  const _loggedAnimErr = new Set();
  let _wildTickCounter = 0;
  // 全物种 onStall 看门狗：移动连续受阻/位移停滞 > 2.5s（且非 rest/perch/preen 等主动静止）自动脱困
  const _entityStallWatch = (typeof W.createEntityStallWatchdog === 'function')
    ? W.createEntityStallWatchdog({ stallSeconds: 2.5, cooldown: 1.0, minSpeed: 0.035 })
    : null;
  _MAIN_ANIMATORS.push((t) => {
    syncEnvState();
    // [Batch 3] Low-tier wildlife throttle: step AI every 2 frames; species compute dt from
    // their own lastT, so the skipped frame naturally doubles dt on the next AI step.
    let _wildDiv = 1;
    try {
      if (window.HKQuality && typeof window.HKQuality.getConfig === 'function') {
        const _qc = window.HKQuality.getConfig();
        _wildDiv = Math.max(1, Math.floor(Number(_qc && _qc.wildlifeTickDiv) || 1));
      }
    } catch (_e) {}
    if (_wildDiv > 1) {
      _wildTickCounter++;
      if ((_wildTickCounter % _wildDiv) !== 0) return;
    } else {
      _wildTickCounter = 0;
    }
    for (let i = 0; i < animators.length; i++) {
      try {
        animators[i](t);
      } catch (err) {
        if (!_loggedAnimErr.has(i)) {
          _loggedAnimErr.add(i);
          console.error('[WildlifeV3] animator[' + i + '] error:', err);
        }
      }
    }
    // 动画器更新完位置后统一巡检停滞看门狗（onStall 脱困回调）
    if (_entityStallWatch) {
      try { _entityStallWatch.tick(entities, t); } catch (_e) {}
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

  // [Batch 3 / P1] Wildlife ink lines / transparent overlays / sprites / sub-20cm insects & underwater koi never cast shadows,
  // and static leaf siblings inside each articulated body-part Group merge cleanly (preserving 100% of wing/head/tail/leg pivots!).
  try {
    const _tinyBox = new T.Box3();
    const _tinySz = new T.Vector3();
    wildlifeRoot.updateMatrixWorld(true);
    for (let ci = 0; ci < wildlifeRoot.children.length; ci++) {
      const crit = wildlifeRoot.children[ci];
      if (!crit || crit === debugGroup || crit === effects) continue;
      let isTiny = /dragonfly|butterfly|fish|koi|bee|frog|insect/i.test(crit.name || '');
      if (!isTiny) {
        try {
          _tinyBox.setFromObject(crit);
          _tinyBox.getSize(_tinySz);
          if (Math.max(_tinySz.x, _tinySz.y, _tinySz.z) < 0.24) isTiny = true;
        } catch (_e) {}
      }
      crit.traverse((o) => {
        if (!o) return;
        if (o.isLine || o.isSprite || o.isPoints) {
          o.castShadow = false;
          if (o.isLineSegments) {
            if (!o.userData) o.userData = {};
            o.userData.__hkOutlineLine = true;
          }
          return;
        }
        if (!o.isMesh) return;
        if (isTiny) o.castShadow = false;
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (let i = 0; i < mats.length; i++) {
          if (mats[i] && mats[i].transparent === true) { o.castShadow = false; break; }
        }
      });
    }
    if (typeof window.__hkMergeSameParentLeaves === 'function') {
      window.__hkMergeSameParentLeaves(wildlifeRoot, { skipNodes: [debugGroup, effects, ...(Array.isArray(hitMeshes) ? hitMeshes : [])] });
    }
  } catch (_e) {}

  window.__HIKARI_WILDLIFE_V3__ = {
    entities, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, HK, STATIC_OBSTACLES, HKAnimalCtx,
    internalAnimators: animators,
    stallWatchdog: _entityStallWatch,
  };
  if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._notifyWildlifeReady(window.__HIKARI_WILDLIFE_V3__);
})(T, scene, animators);
