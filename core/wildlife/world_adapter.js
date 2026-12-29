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
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const sc = clamp(Number(scale) || 0.5, 0.22, 1.6);
      const ws = (typeof window !== 'undefined') ? window.HKWaterSystem : null;
      if (ws && typeof ws.spawnRipple === 'function') {
        try { ws.spawnRipple(x, z, clamp(0.42 + sc * 0.52, 0.35, 1.10), 0.26 + sc * 0.34); } catch (_e) {}
        return;
      }
      if (_worldRipples && typeof _worldRipples.spawn === 'function') _worldRipples.spawn(x, z, scale);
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
      try { return baseMap.anchor(key, who); }
      catch (err) {
        // Explicit fallback: missing anchors resolve to the origin (never an empty catch).
        return V(0, 0, 0);
      }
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
  // Actor-level LOD classes: tiny insects/fish/cave critters, small birds/rabbits, medium mammals/waders.
  const _LOD_CLASS_BY_KEY = {
    butterflies: 'tiny', dragonfly: 'tiny', river_fish: 'tiny', koi: 'tiny',
    underground_fish: 'tiny', salamander: 'tiny', bat: 'tiny',
    sparrow_flock: 'small', sparrow_hero: 'small', kingfisher: 'small', swallow: 'small',
    duckling: 'small', rabbit_daifuku: 'small', rabbit_kuri: 'small', rabbit_goma: 'small',
    cat_calico: 'medium', cat_ginger: 'medium', fox: 'medium', duck: 'medium', egret: 'medium',
  };
  const _actorLodGroups = [];
  const _animGroupByIndex = [];
  for (let i = 0; i < orderedSpawnKeys.length; i++) {
    const key = orderedSpawnKeys[i];
    if (window.HIKARI_ACTIVE_WILDLIFE && !window.HIKARI_ACTIVE_WILDLIFE.has(key)) continue;
    if (!W.getActorRecipe(key)) continue;
    const animStart = animators.length;
    try {
      const res = W.spawnActor(key);
      const animEnd = animators.length;
      const spawned = Array.isArray(res) ? res.filter(Boolean) : (res ? [res] : []);
      if (!spawned.length) continue;
      entities.push(...spawned);
      // Bind this spawn's entities to the animators it synchronously registered.
      const group = {
        key,
        lodClass: _LOD_CLASS_BY_KEY[key] || 'medium',
        entities: spawned,
        animIndices: [],
        culled: false,
      };
      for (let ai = animStart; ai < animEnd; ai++) {
        group.animIndices.push(ai);
        _animGroupByIndex[ai] = group;
      }
      _actorLodGroups.push(group);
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
        try { pickedIdx = spFlock.zapNearest(zapPos); }
        catch (err) { console.warn('[WildlifeV3] sparrow flock zap failed:', err); }
      }
      const flockHit = (typeof pickedIdx === 'number' && pickedIdx >= 0);
      let heroHit = false;
      if (spHero && typeof spHero.onWireZap === 'function') {
        try { spHero.onWireZap(); heroHit = true; }
        catch (err) { console.warn('[WildlifeV3] sparrow hero zap failed:', err); }
      }
      if (zapPos) {
        try {
          const zx = Number(zapPos.x) || 0;
          const zy = Number(zapPos.y) || 0;
          const zz = Number(zapPos.z) || 0;
          StudioVFX.spawnElectricSparks(zx, zy, zz, 26);
          StudioVFX.spawnElectricSparks(zx - 0.42, zy + 0.05, zz, 14);
          StudioVFX.spawnElectricSparks(zx + 0.42, zy - 0.04, zz, 14);
        } catch (err) {
          console.warn('[WildlifeV3] zap spark VFX failed:', err);
        }
      }
      if (typeof _origStun === 'function') {
        try { _origStun(zapPos); }
        catch (err) { console.warn('[WildlifeV3] legacy stunSparrows callback failed:', err); }
      }
      return flockHit || heroHit;
    };
    window.WildlifeSystem = _wlSys;
    if (window.Hikarizaka) window.Hikarizaka.WildlifeSystem = _wlSys;
  }

  // 接入主场景帧循环（逐动物异常隔离，防止单个物种报错拖垮电线麻雀状态机）
  const _loggedAnimErr = new Set();
  let _wildTickCounter = 0;
  let _qualityWarned = false;
  // 全物种 onStall 看门狗：移动连续受阻/位移停滞 > 2.5s（且非 rest/perch/preen 等主动静止）自动脱困
  const _entityStallWatch = (typeof W.createEntityStallWatchdog === 'function')
    ? W.createEntityStallWatchdog({ stallSeconds: 2.5, cooldown: 1.0, minSpeed: 0.035 })
    : null;
  const _activeStallEntities = [];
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
    } catch (err) {
      _wildDiv = 1;
      if (!_qualityWarned) {
        _qualityWarned = true;
        console.warn('[WildlifeV3] HKQuality config read failed (falling back to 1):', err);
      }
    }
    if (_wildDiv > 1) {
      _wildTickCounter++;
      if ((_wildTickCounter % _wildDiv) !== 0) return;
    } else {
      _wildTickCounter = 0;
    }
    for (let i = 0; i < animators.length; i++) {
      const _lg = _animGroupByIndex[i];
      if (_lg && _lg.culled) continue;
      try {
        animators[i](t);
      } catch (err) {
        if (!_loggedAnimErr.has(i)) {
          _loggedAnimErr.add(i);
          console.error('[WildlifeV3] animator[' + i + '] error:', err);
        }
      }
    }
    // 动画器更新完位置后统一巡检停滞看门狗（休眠/边界外动物不参与，防止误判卡死）
    if (_entityStallWatch) {
      try {
        _activeStallEntities.length = 0;
        for (let i = 0; i < entities.length; i++) {
          const ent = entities[i];
          if (ent && !ent._wildLodHidden && !ent._wildLodSplitHidden) _activeStallEntities.push(ent);
        }
        _entityStallWatch.tick(_activeStallEntities, t);
      } catch (_e) {
        console.warn('[WildlifeV3] stall watchdog tick failed:', _e);
      }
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

  // ---- Actor-level LOD metadata (captured AFTER split-boundary hiding) ----
  const _lodNow = () => (typeof performance !== 'undefined' && performance && typeof performance.now === 'function')
    ? performance.now() : Date.now();
  const _lodBox = new T.Box3();
  const _lodSize = new T.Vector3();
  for (let gi = 0; gi < _actorLodGroups.length; gi++) {
    const grp = _actorLodGroups[gi];
    for (let ei = 0; ei < grp.entities.length; ei++) {
      const ent = grp.entities[ei];
      if (!ent || !ent.root) continue;
      ent._wildLodGroup = grp;
      // splitHidden: the preview bounds pass already hid this root before LOD ever ran.
      ent._wildLodSplitHidden = ent.root.visible === false;
      ent._wildLodCulled = false;
      ent._wildLodHidden = ent._wildLodSplitHidden;
      ent._wildLodSavedRootVis = true;
      ent._wildLodSavedMemberVis = null;
      // Multi-member clusters keep their moving holders (hit targets) under root or wildlifeRoot.
      const memberNodes = [];
      const seen = new Set();
      const hitMemberCount = Array.isArray(ent.hitMembers) ? ent.hitMembers.length : 0;
      const multiMember = hitMemberCount > 1;
      if (multiMember) {
        for (let mi = 0; mi < hitMemberCount; mi++) {
          const hm = ent.hitMembers[mi];
          const par = hm && hm.obj && hm.obj.parent;
          if (!par || par === ent.root || par === wildlifeRoot) continue;
          if (par === debugGroup || par === effects) continue;
          if (seen.has(par)) continue;
          seen.add(par);
          memberNodes.push(par);
        }
      }
      ent._wildLodMemberNodes = memberNodes;
      ent._wildLodCluster = multiMember;
      ent._wildLodClusterCenter = new T.Vector3();
      ent._wildLodClusterRadius = 0;
      ent._wildLodClusterSampleAt = -1e9;
      // Conservative fixed base radius (rotation-safe); minimum 1.5m enforced at cull time.
      let baseRadius = 1.5;
      try {
        ent.root.updateWorldMatrix(true, true);
        _lodBox.setFromObject(ent.root);
        if (_lodBox.isEmpty()) baseRadius = 1.5;
        else { _lodBox.getSize(_lodSize); baseRadius = Math.max(1.5, _lodSize.length() * 0.5); }
      } catch (err) {
        console.warn('[WildlifeV3] LOD base radius fallback for ' + (ent.id || grp.key) + ':', err);
      }
      ent._wildLodBaseRadius = baseRadius;
    }
  }

  // ==========================================================================
  // [Round 3] World-only static-leaf merge helpers for articulated wildlife.
  // This adapter is the main-world host; /wildlife_studio never loads it, so
  // these passes can never touch the studio stage.
  // ==========================================================================
  const _wlBakedMatCache = new Map();

  function _hkWildlifeCanBakeMat(mat) {
    if (!mat) return false;
    if (mat.transparent || mat.alphaTest || mat.emissiveMap || mat.alphaMap) return false;
    const emI = Number(mat.emissiveIntensity) || 0;
    if (mat.emissive && emI > 0 && mat.emissive.getHex() !== 0) return false;
    if (mat.userData && mat.userData.noColorBake) return false;
    const supported = !!(mat.isMeshToonMaterial || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial || mat.isMeshStandardMaterial);
    if (!supported) return false;
    const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
    if (mat.isMeshToonMaterial && pk === 'paint_unified_v1' && mat.userData && mat.userData.__toonOpts) return true;
    if (mat.onBeforeCompile && typeof mat.onBeforeCompile === 'function') {
      const base = (T.Material && T.Material.prototype && T.Material.prototype.onBeforeCompile) || null;
      if (mat.onBeforeCompile !== base) {
        const src = String(mat.onBeforeCompile);
        if (src.length >= 48 || src.indexOf('shader') >= 0) return false;
      }
    }
    return true;
  }

  function _hkWildlifeMatDedupKey(mat) {
    if (!mat) return 'null';
    if (typeof window !== 'undefined' && typeof window.__hkMatDedupKey === 'function') {
      try { return window.__hkMatDedupKey(mat); } catch (err) { /* use local fallback */ }
    }
    const pk = (typeof mat.customProgramCacheKey === 'function') ? mat.customProgramCacheKey() : '';
    const mapId = mat.map ? mat.map.uuid : '';
    const noSn = (mat.userData && mat.userData.noSnow) ? 1 : 0;
    if (_hkWildlifeCanBakeMat(mat)) {
      return `vcol:${mat.type}:${pk}:${mapId}:${mat.side}:${noSn}`;
    }
    const col = mat.color ? mat.color.getHex() : 0xffffff;
    return `val:${mat.type}:${pk}:${mapId}:${col}:${mat.side}:${mat.transparent ? 1 : 0}:${noSn}`;
  }

  function _hkWildlifeResolveBakedMat(mat) {
    if (!mat || !_hkWildlifeCanBakeMat(mat)) return mat;
    const cacheKey = _hkWildlifeMatDedupKey(mat);
    if (_wlBakedMatCache.has(cacheKey)) return _wlBakedMatCache.get(cacheKey);
    const baked = mat.clone();
    if (baked.color && typeof baked.color.setHex === 'function') baked.color.setHex(0xffffff);
    baked.vertexColors = true;
    baked.userData = Object.assign({}, mat.userData || {}, { __hkSharedMat: true });
    if (typeof mat.onBeforeCompile === 'function') baked.onBeforeCompile = mat.onBeforeCompile;
    if (typeof mat.customProgramCacheKey === 'function') baked.customProgramCacheKey = mat.customProgramCacheKey;
    baked.needsUpdate = true;
    _wlBakedMatCache.set(cacheKey, baked);
    return baked;
  }

  // Geometry merge with per-leaf matrices relative to the pivot. Mirrors the proven
  // __hkSafeMergeMeshes contract (indexed/non-indexed, vertex-color baking) without
  // mutating shared source geometries or relying on batch_static internals.
  function _hkWildlifeMergeGeoSafe(items, getMatrixFn, doBake) {
    if (!items || items.length < 2 || typeof T === 'undefined') return null;
    let allIndexed = true, anyUv = false, anyCol = !!doBake, colSize = doBake ? 3 : 0;
    for (let i = 0; i < items.length; i++) {
      const g = items[i] && items[i].geometry;
      if (!g || !g.attributes || !g.attributes.position) return null;
      if (!g.index) allIndexed = false;
      if (g.attributes.uv) anyUv = true;
      if (!doBake && g.attributes.color) {
        anyCol = true;
        colSize = Math.max(colSize, g.attributes.color.itemSize || 3);
      }
    }
    const useIndex = allIndexed;
    let totalVerts = 0, totalIdx = 0;
    const srcGeos = [];
    for (let i = 0; i < items.length; i++) {
      const raw = items[i].geometry;
      const g = (!useIndex && raw.index) ? raw.toNonIndexed() : raw;
      srcGeos.push({ g, owned: g !== raw, item: items[i] });
      totalVerts += g.attributes.position.count;
      if (useIndex) totalIdx += g.index.count;
    }
    if (totalVerts === 0) {
      for (let i = 0; i < srcGeos.length; i++) if (srcGeos[i].owned) srcGeos[i].g.dispose();
      return null;
    }
    const outPos = new Float32Array(totalVerts * 3);
    const outNorm = new Float32Array(totalVerts * 3);
    const outUv = anyUv ? new Float32Array(totalVerts * 2) : null;
    const outCol = anyCol ? new Float32Array(totalVerts * colSize) : null;
    const outIdx = useIndex ? (totalVerts > 65535 ? new Uint32Array(totalIdx) : new Uint16Array(totalIdx)) : null;
    const nMat = new T.Matrix3();
    let vOff = 0, iOff = 0;
    for (let i = 0; i < srcGeos.length; i++) {
      const { g, item } = srcGeos[i];
      const mat4 = getMatrixFn(item);
      if (!mat4 || !mat4.elements) {
        if (srcGeos[i].owned) g.dispose();
        continue;
      }
      const m = mat4.elements;
      const m0 = m[0], m1 = m[1], m2 = m[2], m4 = m[4], m5 = m[5], m6 = m[6];
      const m8 = m[8], m9 = m[9], m10 = m[10], m12 = m[12], m13 = m[13], m14 = m[14];
      const pos = g.attributes.position;
      const vc = pos.count;
      for (let j = 0; j < vc; j++) {
        const x = pos.getX(j), y = pos.getY(j), z = pos.getZ(j);
        const o3 = (vOff + j) * 3;
        outPos[o3] = m0 * x + m4 * y + m8 * z + m12;
        outPos[o3 + 1] = m1 * x + m5 * y + m9 * z + m13;
        outPos[o3 + 2] = m2 * x + m6 * y + m10 * z + m14;
      }
      const norm = g.attributes.normal;
      nMat.getNormalMatrix(mat4);
      const nm = nMat.elements;
      for (let j = 0; j < vc; j++) {
        const nx = norm ? norm.getX(j) : 0, ny = norm ? norm.getY(j) : 0, nz = norm ? norm.getZ(j) : 1;
        const rx = nm[0] * nx + nm[3] * ny + nm[6] * nz;
        const ry = nm[1] * nx + nm[4] * ny + nm[7] * nz;
        const rz = nm[2] * nx + nm[5] * ny + nm[8] * nz;
        const invL = 1 / (Math.hypot(rx, ry, rz) || 1);
        const o3 = (vOff + j) * 3;
        outNorm[o3] = rx * invL; outNorm[o3 + 1] = ry * invL; outNorm[o3 + 2] = rz * invL;
      }
      if (outUv && g.attributes.uv) {
        const uv = g.attributes.uv;
        for (let j = 0; j < vc; j++) {
          const o2 = (vOff + j) * 2;
          outUv[o2] = uv.getX(j); outUv[o2 + 1] = uv.getY(j);
        }
      }
      if (outCol) {
        const cAttr = g.attributes.color;
        if (doBake) {
          const mc = (item.material && item.material.color) ? item.material.color : { r: 1, g: 1, b: 1 };
          const mr = mc.r, mg = mc.g, mb = mc.b;
          if (cAttr && item.material && item.material.vertexColors) {
            for (let j = 0; j < vc; j++) {
              const oc = (vOff + j) * 3;
              outCol[oc] = cAttr.getX(j) * mr; outCol[oc + 1] = cAttr.getY(j) * mg; outCol[oc + 2] = cAttr.getZ(j) * mb;
            }
          } else {
            for (let j = 0; j < vc; j++) {
              const oc = (vOff + j) * 3;
              outCol[oc] = mr; outCol[oc + 1] = mg; outCol[oc + 2] = mb;
            }
          }
        } else if (cAttr) {
          for (let j = 0; j < vc; j++) {
            const oc = (vOff + j) * colSize;
            outCol[oc] = cAttr.getX(j); outCol[oc + 1] = cAttr.getY(j); outCol[oc + 2] = cAttr.getZ(j);
            if (colSize === 4) outCol[oc + 3] = cAttr.itemSize >= 4 ? cAttr.getW(j) : 1;
          }
        } else {
          for (let j = 0; j < vc; j++) {
            const oc = (vOff + j) * colSize;
            outCol[oc] = 1; outCol[oc + 1] = 1; outCol[oc + 2] = 1;
            if (colSize === 4) outCol[oc + 3] = 1;
          }
        }
      }
      if (outIdx) {
        const ia = g.index.array;
        for (let j = 0; j < ia.length; j++) outIdx[iOff + j] = ia[j] + vOff;
        iOff += ia.length;
      }
      vOff += vc;
      if (srcGeos[i].owned) g.dispose();
    }
    const merged = new T.BufferGeometry();
    merged.setAttribute('position', new T.BufferAttribute(outPos, 3));
    merged.setAttribute('normal', new T.BufferAttribute(outNorm, 3));
    if (outUv) merged.setAttribute('uv', new T.BufferAttribute(outUv, 2));
    if (outCol) merged.setAttribute('color', new T.BufferAttribute(outCol, colSize));
    if (outIdx) merged.setIndex(new T.BufferAttribute(outIdx, 1));
    return merged;
  }

  // Exhaustive animation reference discovery for the merger. Object3D refs reachable
  // from the animator array are walked up to depth 6 (cycle-safe). Top-level scene/parent
  // refs are deliberately skipped so we do not mark the whole stage as animated.
  function _buildWildlifeAnimatedRefSet() {
    const set = new Set();
    const addObj = (n) => { if (n && n.isObject3D) set.add(n); };
    addObj(debugGroup);
    addObj(effects);
    if (Array.isArray(hitMeshes)) {
      for (let i = 0; i < hitMeshes.length; i++) {
        const h = hitMeshes[i];
        addObj(h);
        if (h && h.parent && h.parent.isObject3D) addObj(h.parent);
      }
    }
    try {
      if (Array.isArray(hitTargets)) {
        for (let ti = 0; ti < hitTargets.length; ti++) {
          const ht = hitTargets[ti];
          if (!ht) continue;
          addObj(ht.obj);
          if (ht.obj && ht.obj.parent && ht.obj.parent.isObject3D) addObj(ht.obj.parent);
          if (Array.isArray(ht.objects)) {
            for (let oi = 0; oi < ht.objects.length; oi++) {
              const o = ht.objects[oi];
              addObj(o);
              if (o && o.parent && o.parent.isObject3D) addObj(o.parent);
            }
          }
        }
      }
    } catch (err) { /* optional guard */ }
    const visited = (typeof WeakSet === 'function') ? new WeakSet() : new Set();
    function addSubtree(node) {
      if (!node || !node.isObject3D) return;
      addObj(node);
      const kids = node.children;
      if (!kids) return;
      for (let i = 0; i < kids.length; i++) addSubtree(kids[i]);
    }
    function walk(v, depth) {
      if (v == null || depth > 6) return;
      const ty = typeof v;
      if (ty !== 'object' && ty !== 'function') return;
      try {
        if (visited.has(v)) return;
        visited.add(v);
      } catch (err) { return; }
      if (v.isObject3D) addSubtree(v);
      let keys;
      try { keys = Object.keys(v); } catch (err) { return; }
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'parent' || k === 'scene' || k === 'world' || k === 'root') continue;
        let child;
        try { child = v[k]; } catch (err) { continue; }
        if (child && (typeof child === 'object' || typeof child === 'function')) walk(child, depth + 1);
      }
    }
    try {
      for (let ai = 0; ai < animators.length; ai++) walk(animators[ai], 0);
    } catch (err) {
      console.warn('[WildlifeV3] animated-ref walk warning:', err);
    }
    try {
      wildlifeRoot.traverse((o) => {
        if (!o) return;
        if (o.isSkinnedMesh || o.isBone) set.add(o);
      });
    } catch (err) {
      console.warn('[WildlifeV3] skinned-ref walk warning:', err);
    }
    return set;
  }

  // Conservative per-pivot static-leaf merger. Every entry in animatedRefSet, every Bone
  // and every SkinnedMesh is a hard barrier: we never merge them, and we never collect a
  // leaf across one. Each bucket is merged into a single mesh attached to the pivot so
  // every prior ancestor rotation/translation/scale animates the merged geometry identically.
  function _mergeWildlifeBoneStaticLeaves(stageRoot, animatedRefSet) {
    if (!stageRoot || !stageRoot.isObject3D) return 0;
    const barriers = animatedRefSet || new Set();
    const roots = new Set();
    for (let gi = 0; gi < _actorLodGroups.length; gi++) {
      const grp = _actorLodGroups[gi];
      for (let ei = 0; ei < grp.entities.length; ei++) {
        const ent = grp.entities[ei];
        if (ent && ent.root && ent.root.isObject3D) roots.add(ent.root);
      }
    }
    // Structural safety net: the major body/head/wing groups attached directly to an actor
    // root or to a Bone/SkinnedMesh are pivots whose own transform is animated by species
    // code. Keep them as barriers so merged geometry stays attached to (and moves with)
    // those pivots instead of collapsing into the actor root. This does not prevent leaf
    // merging inside each pivot, so the DC reduction is preserved.
    const structuralPivots = new Set();
    try {
      roots.forEach((root) => {
        const kids = root.children;
        if (!kids) return;
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (!ch || !ch.isObject3D || ch.isMesh) continue;
          structuralPivots.add(ch);
          // The actor's own body group is animated wholesale (bounce/scale/rotation), and
          // its direct part pivots (head/ear/leg/wing groups on non-skinned critters such
          // as rabbits) carry their own animation. Protect those one level down too.
          const grand = ch.children;
          if (!grand) continue;
          for (let j = 0; j < grand.length; j++) {
            const g = grand[j];
            if (g && g.isObject3D && !g.isMesh) structuralPivots.add(g);
          }
        }
      });
      stageRoot.traverse((o) => {
        if (!o || (!o.isSkinnedMesh && !o.isBone)) return;
        const kids = o.children;
        if (!kids) return;
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (ch && ch.isObject3D && !ch.isMesh) structuralPivots.add(ch);
        }
      });
    } catch (err) { /* structural guard is best-effort */ }
    const isBarrier = (n) => {
      if (!n) return true;
      if (barriers.has(n) || structuralPivots.has(n) || n.isSkinnedMesh || n.isBone) return true;
      const ud = n.userData;
      return !!(ud && (ud.clickTarget || ud.hitTarget || ud.dynamic || ud.noBatch || ud.__hkHitProxy));
    };
    const visited = new Set();
    let removedCount = 0;

    function isMergeableLeaf(ch) {
      if (!ch || !ch.isMesh || ch.isSkinnedMesh || ch.isInstancedMesh) return false;
      if (ch.children && ch.children.length > 0) return false;
      if (ch.visible === false) return false;
      if (!ch.material || Array.isArray(ch.material)) return false;
      const m = ch.material;
      if (m.alphaTest) return false;
      if (m.blending === T.AdditiveBlending) return false;
      if (m.depthWrite === false) return false;
      const emI = Number(m.emissiveIntensity) || 0;
      if (m.emissive && emI > 0 && m.emissive.getHex() !== 0) return false;
      const ud = ch.userData || {};
      if (ud.clickTarget || ud.hitTarget || ud.dynamic || ud.noBatch || ud.__hkHitProxy) return false;
      const g = ch.geometry;
      if (!g || !g.attributes || !g.attributes.position) return false;
      if (g.attributes.aSway || g.attributes.aPivot || g.attributes.aDrop) return false;
      if (g.morphAttributes && Object.keys(g.morphAttributes).length) return false;
      ch.updateMatrix();
      return ch.matrix.determinant() > 0;
    }

    function mergeBucket(items, pivot) {
      if (!items || items.length < 2) return;
      let cache, inv;
      try {
        pivot.updateWorldMatrix(true, false);
        inv = new T.Matrix4().copy(pivot.matrixWorld).invert();
        cache = new Map();
      } catch (err) { return; }
      const live = [];
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (!it || !it.parent) continue;
        try {
          it.updateWorldMatrix(true, false);
          const rel = new T.Matrix4().multiplyMatrices(inv, it.matrixWorld);
          const det = rel.determinant();
          if (!Number.isFinite(det) || Math.abs(det) < 1e-12) continue;
          cache.set(it, rel);
          live.push(it);
        } catch (err) { /* skip this leaf */ }
      }
      if (live.length < 2) return;
      const first = live[0];
      let doBake = false;
      try {
        doBake = _hkWildlifeCanBakeMat(first.material) && live.every((it) => _hkWildlifeCanBakeMat(it.material));
      } catch (err) { doBake = false; }
      let mergedGeo = null;
      try { mergedGeo = _hkWildlifeMergeGeoSafe(live, (it) => cache.get(it), doBake); }
      catch (err) { mergedGeo = null; }
      if (!mergedGeo) return;
      const mergedMat = doBake ? _hkWildlifeResolveBakedMat(first.material) : first.material;
      const mergedMesh = new T.Mesh(mergedGeo, mergedMat);
      mergedMesh.castShadow = !!first.castShadow;
      mergedMesh.receiveShadow = !!first.receiveShadow;
      mergedMesh.renderOrder = first.renderOrder || 0;
      mergedMesh.name = 'wl_merged_leaf';
      if (!mergedMesh.userData) mergedMesh.userData = {};
      mergedMesh.userData.ignoreReflection = true;
      mergedMesh.userData.__hkWildlifeMergedLeaf = true;
      pivot.add(mergedMesh);
      for (let i = 0; i < live.length; i++) {
        const it = live[i];
        if (it.parent) it.parent.remove(it);
        removedCount++;
      }
    }

    function processPivot(pivot) {
      if (!pivot || visited.has(pivot)) return;
      visited.add(pivot);
      const buckets = new Map();
      const collect = (n) => {
        const kids = n.children;
        if (!kids) return;
        for (let i = 0; i < kids.length; i++) {
          const ch = kids[i];
          if (!ch) continue;
          if (isBarrier(ch)) continue;
          if (ch.isMesh) {
            if (!isMergeableLeaf(ch)) continue;
            const mk = _hkWildlifeMatDedupKey(ch.material);
            if (!mk) continue;
            const key = mk + '|' + (ch.castShadow ? 1 : 0) + '|' + (ch.receiveShadow ? 1 : 0) + '|' + (ch.renderOrder || 0);
            let arr = buckets.get(key);
            if (!arr) { arr = []; buckets.set(key, arr); }
            arr.push(ch);
          } else if (ch.children && ch.children.length) {
            collect(ch);
          }
        }
      };
      collect(pivot);
      buckets.forEach((items) => mergeBucket(items, pivot));
      const kids = pivot.children.slice();
      for (let i = 0; i < kids.length; i++) {
        const ch = kids[i];
        if (!ch) continue;
        if (ch.isMesh && !isBarrier(ch)) continue;
        if (ch.children && ch.children.length) processPivot(ch);
      }
    }

    roots.forEach((root) => {
      if (!root || !root.parent) return;
      try { processPivot(root); } catch (err) {
        console.warn('[WildlifeV3] per-bone static-leaf merge warning:', err);
      }
    });
    return removedCount;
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
        } catch (err) {
          // Fall back to the name-pattern tiny classification when Box3 sampling fails.
          console.warn('[WildlifeV3] tiny Box3 sample failed for ' + (crit.name || 'critter') + ':', err);
        }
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
    // [Round 3] Safe world-only per-bone static-leaf merge (never touches /wildlife_studio).
    try {
      const _animRefSet = _buildWildlifeAnimatedRefSet();
      _mergeWildlifeBoneStaticLeaves(wildlifeRoot, _animRefSet);
    } catch (err) {
      console.warn('[WildlifeV3] per-bone static-leaf merge pass failed:', err);
    }
  } catch (err) {
    console.warn('[WildlifeV3] tiny-shadow / leaf-merge pass failed:', err);
  }

  // Planar-reflector skip for every wildlife node (after merge so freshly merged meshes are tagged too),
  // plus shadow shutoff for all tiny-class actors (insects / fish / cave critters).
  try {
    wildlifeRoot.traverse((o) => {
      if (!o) return;
      if (!o.userData) o.userData = {};
      o.userData.ignoreReflection = true;
    });
    for (let gi = 0; gi < _actorLodGroups.length; gi++) {
      const grp = _actorLodGroups[gi];
      if (grp.lodClass !== 'tiny') continue;
      for (let ei = 0; ei < grp.entities.length; ei++) {
        const ent = grp.entities[ei];
        if (!ent || !ent.root) continue;
        const nodes = [ent.root].concat(ent._wildLodMemberNodes || []);
        for (let ni = 0; ni < nodes.length; ni++) {
          const node = nodes[ni];
          if (!node || typeof node.traverse !== 'function') continue;
          node.traverse((o) => {
            if (!o) return;
            if (!o.userData) o.userData = {};
            o.userData.ignoreReflection = true;
            if (o.isMesh || o.isSkinnedMesh) o.castShadow = false;
          });
        }
      }
    }
  } catch (err) {
    console.warn('[WildlifeV3] LOD reflector/tiny-shadow marking failed:', err);
  }

  // ---- [Round 3] Ground-flora zoom-LOD nodes (direct children of wildlifeRoot named 地表植被_*) ----
  // HKProps.buildGroundFlora() roots spawned inside the wildlife stage are NOT part of any
  // _actorLodGroups entry, so they used to stay visible at overview zoom (e.g. 2 roots x 14 DC).
  // Collect them once (after all spawns/merges) so the zoom-only LOD below can hide them
  // pan-invariantly and apply safe frustum culling inside the near band.
  const _floraLodNodes = [];
  const _floraLodInitVisible = [];
  const _floraLodRadii = [];
  try {
    const _floraBox = new T.Box3();
    const _floraSize = new T.Vector3();
    wildlifeRoot.updateMatrixWorld(true);
    for (let ci = 0; ci < wildlifeRoot.children.length; ci++) {
      const ch = wildlifeRoot.children[ci];
      if (!ch || ch.name == null || !/^地表植被_/.test(ch.name)) continue;
      _floraLodNodes.push(ch);
      _floraLodInitVisible.push(ch.visible !== false);
      if (!ch.userData) ch.userData = {};
      ch.userData.ignoreReflection = true;
      try {
        ch.traverse((o) => {
          if (!o) return;
          if (!o.userData) o.userData = {};
          o.userData.ignoreReflection = true;
          if (o.isMesh || o.isSkinnedMesh) o.castShadow = false;
        });
      } catch (err) { /* geometry-only traversal guard */ }
      let rad = 1.5;
      try {
        _floraBox.setFromObject(ch);
        if (!_floraBox.isEmpty()) {
          _floraBox.getSize(_floraSize);
          rad = Math.max(1.5, _floraSize.length() * 0.5);
        }
      } catch (err) {
        console.warn('[WildlifeV3] flora LOD bounds warning:', err);
      }
      _floraLodRadii.push(rad);
    }
  } catch (err) {
    console.warn('[WildlifeV3] flora LOD collection failed:', err);
  }

  // ---- Actor-level LOD: zoom-only global thresholds + safe frustum culling + animator sleep ----
  let _lodTinyHidden = false, _lodSmallHidden = false, _lodMedHidden = false;
  let _lodFloraHidden = false, _floraLodHiddenCount = 0;
  const _lodTmpPos = new T.Vector3();
  const _lodTmpSphere = new T.Sphere(new T.Vector3(0, 0, 0), 1);
  const _lodClusterRefreshMs = 250;

  function _lodRefreshClusterBounds(ent, now) {
    const members = ent._wildLodMemberNodes;
    if (!members || !members.length) return;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let any = false;
    if (ent.root && typeof ent.root.getWorldPosition === 'function') {
      ent.root.getWorldPosition(_lodTmpPos);
      minX = Math.min(minX, _lodTmpPos.x); maxX = Math.max(maxX, _lodTmpPos.x);
      minY = Math.min(minY, _lodTmpPos.y); maxY = Math.max(maxY, _lodTmpPos.y);
      minZ = Math.min(minZ, _lodTmpPos.z); maxZ = Math.max(maxZ, _lodTmpPos.z);
      any = true;
    }
    for (let i = 0; i < members.length; i++) {
      const n = members[i];
      if (!n || typeof n.getWorldPosition !== 'function') continue;
      n.getWorldPosition(_lodTmpPos);
      minX = Math.min(minX, _lodTmpPos.x); maxX = Math.max(maxX, _lodTmpPos.x);
      minY = Math.min(minY, _lodTmpPos.y); maxY = Math.max(maxY, _lodTmpPos.y);
      minZ = Math.min(minZ, _lodTmpPos.z); maxZ = Math.max(maxZ, _lodTmpPos.z);
      any = true;
    }
    if (!any) {
      ent._wildLodClusterCenter.set(0, 0, 0);
      ent._wildLodClusterRadius = 6.0;
    } else {
      const hx = (maxX - minX) * 0.5, hy = (maxY - minY) * 0.5, hz = (maxZ - minZ) * 0.5;
      ent._wildLodClusterCenter.set((minX + maxX) * 0.5, (minY + maxY) * 0.5, (minZ + maxZ) * 0.5);
      // +6.0m safety margin so no on-screen fish/school/small flock is ever falsely culled.
      ent._wildLodClusterRadius = Math.sqrt(hx * hx + hy * hy + hz * hz) + 6.0;
    }
    ent._wildLodClusterSampleAt = now;
  }

  function _lodEntityInFrustum(ent, frustum, now) {
    if (ent._wildLodCluster) {
      if ((now - ent._wildLodClusterSampleAt) > _lodClusterRefreshMs) _lodRefreshClusterBounds(ent, now);
      _lodTmpSphere.center.copy(ent._wildLodClusterCenter);
      _lodTmpSphere.radius = ent._wildLodClusterRadius || 6.0;
    } else {
      ent.root.getWorldPosition(_lodTmpPos);
      _lodTmpSphere.center.copy(_lodTmpPos);
      _lodTmpSphere.radius = Math.max(ent._wildLodBaseRadius || 1.5, 1.5) + 5.5;
    }
    return frustum.intersectsSphere(_lodTmpSphere);
  }

  function _lodRestoreEntity(ent, forceVisible) {
    if (!ent || !ent.root) return;
    if (ent._wildLodCulled) {
      if (!ent._wildLodSplitHidden) {
        if (forceVisible) ent.root.visible = true;
        else ent.root.visible = ent._wildLodSavedRootVis !== false;
      } else {
        ent.root.visible = false;
      }
      const members = ent._wildLodMemberNodes || [];
      const saved = ent._wildLodSavedMemberVis;
      if (saved && saved.length === members.length) {
        for (let mi = 0; mi < members.length; mi++) {
          const n = members[mi];
          if (n) n.visible = saved[mi] !== false;
        }
      }
      ent._wildLodCulled = false;
    } else if (forceVisible && !ent._wildLodSplitHidden) {
      ent.root.visible = true;
    }
    ent._wildLodSavedMemberVis = null;
    ent._wildLodHidden = !!ent._wildLodSplitHidden;
    if (ent.root.userData) ent.root.userData.__hkLodCulled = false;
  }

  /**
   * Public LOD entry (used by render_loop.js smart-LOD):
   *   - enabled === false or no frustum: restore every non-splitHidden root, wake all animators.
   *   - enabled: pure zoom thresholds (pan-invariant) + safe frustum culling; sleeps animator groups.
   */
  function applyCameraLod(frustum, viewSpanY, enabled) {
    const canFrustum = !!(frustum && typeof frustum.intersectsSphere === 'function');
    if (enabled === false || !canFrustum) {
      for (let gi = 0; gi < _actorLodGroups.length; gi++) {
        const grp = _actorLodGroups[gi];
        grp.culled = false;
        for (let ei = 0; ei < grp.entities.length; ei++) _lodRestoreEntity(grp.entities[ei], true);
      }
      for (let fi = 0; fi < _floraLodNodes.length; fi++) {
        const fn = _floraLodNodes[fi];
        if (fn) fn.visible = _floraLodInitVisible[fi] !== false;
      }
      _lodTinyHidden = false; _lodSmallHidden = false; _lodMedHidden = false;
      _lodFloraHidden = false; _floraLodHiddenCount = 0;
      return;
    }
    if (Number.isFinite(viewSpanY)) {
      const _qTier = (window.HKQuality && typeof window.HKQuality.getTier === 'function') ? window.HKQuality.getTier() : 'medium';
      const _isHigh = _qTier === 'high';
      const _tHi = _isHigh ? 34 : 28, _tLo = _isHigh ? 30 : 24;
      const _sHi = _isHigh ? 56 : 33, _sLo = _isHigh ? 50 : 29;
      const _mHi = _isHigh ? 78 : 56, _mLo = _isHigh ? 70 : 50;
      // Ground flora uses the alpha-friendly high-tier band (40m/36m) while low/medium
      // share the tiny-actor pan-invariant band (28m/24m).
      const _fHi = _isHigh ? 40 : 28, _fLo = _isHigh ? 36 : 24;
      _lodTinyHidden = viewSpanY > _tHi ? true : (viewSpanY < _tLo ? false : _lodTinyHidden);
      _lodSmallHidden = viewSpanY > _sHi ? true : (viewSpanY < _sLo ? false : _lodSmallHidden);
      _lodMedHidden = viewSpanY > _mHi ? true : (viewSpanY < _mLo ? false : _lodMedHidden);
      _lodFloraHidden = viewSpanY > _fHi ? true : (viewSpanY < _fLo ? false : _lodFloraHidden);
    } else {
      _lodTinyHidden = false; _lodSmallHidden = false; _lodMedHidden = false;
      _lodFloraHidden = false;
    }
    const now = _lodNow();
    for (let gi = 0; gi < _actorLodGroups.length; gi++) {
      const grp = _actorLodGroups[gi];
      let allHidden = true;
      for (let ei = 0; ei < grp.entities.length; ei++) {
        const ent = grp.entities[ei];
        if (!ent || !ent.root) continue;
        const isSplit = !!ent._wildLodSplitHidden;
        let hide = isSplit;
        if (!isSplit) {
          let zoomHide = false;
          if (grp.lodClass === 'tiny') zoomHide = _lodTinyHidden;
          else if (grp.lodClass === 'small') zoomHide = _lodSmallHidden;
          else zoomHide = _lodMedHidden;
          hide = zoomHide || !_lodEntityInFrustum(ent, frustum, now);
        }
        if (hide) {
          if (!isSplit) {
            if (!ent._wildLodCulled) {
              ent._wildLodSavedRootVis = ent.root.visible;
              const members = ent._wildLodMemberNodes || [];
              const saved = [];
              for (let mi = 0; mi < members.length; mi++) saved.push(!!(members[mi] && members[mi].visible));
              ent._wildLodSavedMemberVis = saved;
              ent._wildLodCulled = true;
            }
            ent.root.visible = false;
            const members = ent._wildLodMemberNodes || [];
            for (let mi = 0; mi < members.length; mi++) { if (members[mi]) members[mi].visible = false; }
            if (ent.root.userData) ent.root.userData.__hkLodCulled = true;
          } else {
            // split-hidden at startup: never resurrect, never mark as LOD-culled.
            ent.root.visible = false;
            if (ent.root.userData) ent.root.userData.__hkLodCulled = false;
          }
          ent._wildLodHidden = true;
        } else {
          if (ent._wildLodCulled) _lodRestoreEntity(ent, false);
          if (ent.root.userData) ent.root.userData.__hkLodCulled = false;
          ent._wildLodHidden = false;
          allHidden = false;
        }
      }
      grp.culled = allHidden;
    }
    // Ground-flora zoom-LOD: same pan-invariant far band + safe +5m frustum culling.
    _floraLodHiddenCount = 0;
    for (let fi = 0; fi < _floraLodNodes.length; fi++) {
      const fn = _floraLodNodes[fi];
      if (!fn) continue;
      let hideF = _lodFloraHidden;
      if (!hideF) {
        try {
          if (typeof fn.getWorldPosition === 'function') {
            fn.getWorldPosition(_lodTmpPos);
            _lodTmpSphere.center.copy(_lodTmpPos);
            _lodTmpSphere.radius = Math.max(1.5, Number(_floraLodRadii[fi]) || 1.5) + 5.0;
            if (!frustum.intersectsSphere(_lodTmpSphere)) hideF = true;
          }
        } catch (err) { hideF = false; }
      }
      if (hideF) {
        fn.visible = false;
        _floraLodHiddenCount++;
      } else {
        fn.visible = _floraLodInitVisible[fi] !== false;
      }
    }
  }

  function getLodStats() {
    let culled = 0;
    let total = 0;
    for (let gi = 0; gi < _actorLodGroups.length; gi++) {
      const grp = _actorLodGroups[gi];
      total += grp.entities.length;
      for (let ei = 0; ei < grp.entities.length; ei++) {
        if (grp.entities[ei] && grp.entities[ei]._wildLodHidden) culled++;
      }
    }
    return {
      culled, total, groups: _actorLodGroups.length,
      floraCulled: _floraLodHiddenCount, floraTotal: _floraLodNodes.length,
    };
  }

  window.__HIKARI_WILDLIFE_V3__ = {
    entities, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, HK, STATIC_OBSTACLES, HKAnimalCtx,
    internalAnimators: animators,
    stallWatchdog: _entityStallWatch,
    lodGroups: _actorLodGroups,
    actorLodGroups: _actorLodGroups,
    applyCameraLod,
    getLodStats,
  };
  if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._notifyWildlifeReady(window.__HIKARI_WILDLIFE_V3__);
})(T, scene, animators);
