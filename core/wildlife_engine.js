// ============================================================================
// [HIKARI MAIN SCENE WILDLIFE v3.0] 全 18 组工坊精模动物无损接入主场景
// ============================================================================
(function initHikariMainWildlife(_MAIN_T, _MAIN_SCENE, _MAIN_ANIMATORS) {
  'use strict';

  // 1) 为工坊模块准备独立作用域的基础工具（与主场景零命名冲突）
  const THREE = _MAIN_T;
  const globalThis_local = globalThis;
  const TAU = Math.PI * 2;
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const V2 = (x, y) => new T.Vector2(x, y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth01 = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const gradData = new Uint8Array([82, 82, 82, 255, 168, 168, 168, 255, 255, 255, 255, 255]);
  const gradMap = new T.DataTexture(gradData, 3, 1, T.RGBAFormat);
  gradMap.minFilter = T.NearestFilter; gradMap.magFilter = T.NearestFilter; gradMap.needsUpdate = true;

  // 局部 animators 数组（由主场景动画循环统一驱动）
  const animators = [];
  const wildlifeRoot = new T.Group();
  wildlifeRoot.name = 'HikariWildlifeV3Root';
  _MAIN_SCENE.add(wildlifeRoot);
  const debugGroup = new T.Group();
  debugGroup.name = 'HikariWildlifeV3Debug';
  debugGroup.visible = false;
  wildlifeRoot.add(debugGroup);

/* ========== src/kit/hikari-core.js ========== */
/* ============================================================================
 * hikari-core.js — 「ひかり坂 / 小动物」三渲二微缩场景公共内核（单一来源）
 * ----------------------------------------------------------------------------
 * 目的：把 动物工坊.html 与 主场景.html 里重复维护的**基础系统**抽成唯一实现，
 *       两边只保留各自场景专属的适配层（素材、机位、灯光锚点、碰撞体、音效）。
 *
 * 本文件是唯一可编辑来源。两个 HTML 里的实现由 `node _tools/build-shared.mjs`
 * 注入（内联），因此每个 HTML 仍然是**可单独双击打开的自包含单文件**。
 * 直接改 HTML 里的注入区块会在下次构建时被覆盖；`--check` 会检测这种漂移。
 *
 * 已统一（原先两份实现、行为还不一致）：
 *   HK.Time      24 小时时钟（Day N · HH:MM）+ 单向快进 + 变速 + 太阳/月亮真实弧线
 *   HK.Weather   7 状态天气表（晴/风/雨/太阳雨/雷暴/雪/雪后）+ 目标曲线 + 雨雪积累融化结冰积分
 *   HK.World     统一环境状态总线 WorldState（雨量/湿度/积水/积雪/结冰/风力/气温）
 *   HK.Precip    雨丝 / 雪片 / 彩虹弧 粒子层（数量、范围、颜色可配）
 *   HK.FPInput   第一人称输入（WASD + 鼠标视角 + 指针锁定 + 失焦防粘键）
 *   HK.FP        第一人称运动学（移动向量、冰面滑行、跳跃重力、涉水、视高、走步摇晃）
 *   HK.VFX       轻量粒子池（电火花 / 爱心 / 水花 / 金色光点 / 飘叶）
 *   HK.Toast     统一吐司提示
 *   HK.Guard     单资产故障隔离（一只动物抛错不再冻结整帧）
 *   HK.Face      朝向数学（模型前向轴 → yaw）+ 背向运动审计器（杜绝倒着走/倒着飞）
 *
 * 约定：除 HK.Precip / HK.VFX 需要显式传入 THREE 外，其余模块不依赖 THREE，
 *       因此可以在 Node 里直接单测（见 _tools/unit-core.mjs）。
 * ========================================================================== */
(function (root) {
  'use strict';

  var HK = root.HK || {};

  // ---------------------------------------------------------------------------
  // 0. 数学与通用工具
  // ---------------------------------------------------------------------------
  var TAU = Math.PI * 2;

  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function mix(a, b, t) { return a + (b - a) * t; }
  function smooth01(x) { var c = clamp(x, 0, 1); return c * c * (3 - 2 * c); }
  function smoothstep(a, b, x) { return smooth01((x - a) / (b - a || 1e-9)); }
  function lerpAngle(a, b, t) {
    var d = ((b - a + Math.PI) % TAU + TAU) % TAU - Math.PI;
    return a + d * t;
  }
  /** 帧间 dt（秒），带上下限钳制：动画系统统一入口，避免切标签页回来时闪现。 */
  function frameDt(now, last, lo, hi) {
    lo = lo === undefined ? 0.001 : lo;
    hi = hi === undefined ? 0.05 : hi;
    return clamp(now - last, lo, hi);
  }

  HK.math = {
    TAU: TAU, clamp: clamp, mix: mix, smooth01: smooth01, smoothstep: smoothstep,
    lerpAngle: lerpAngle, frameDt: frameDt,
    wrapHours: function (h) { return ((h % 24) + 24) % 24; },
  };

  // ---------------------------------------------------------------------------
  // 1. HK.Time —— 统一时钟 + 日光/月光弧线
  // ---------------------------------------------------------------------------
  // 时段划分（比旧版工坊「dayFactor<0.25 就算夜里」更贴近真实天光，也和主场景一致）
  var PERIOD = { dawn: 'dawn', day: 'day', dusk: 'dusk', night: 'night' };
  var PERIOD_LABEL = { dawn: '🌅 黎明', day: '☀️ 白昼', dusk: '🌇 黄昏', night: '🌙 深夜' };
  // 一天 4 个可快进节点（单向，不允许倒流）
  var NODE_HOURS = { dawn: 5.5, day: 13.0, dusk: 17.5, night: 22.0 };
  var NODE_LABEL = { dawn: '黎明 (05:30)', day: '午后 (13:00)', dusk: '黄昏 (17:30)', night: '深夜 (22:00)' };
  var SUNRISE = 5.0, SUNSET = 19.0;

  function periodOf(hour) {
    if (hour >= 19.3 || hour < 4.9) return PERIOD.night;
    if (hour >= 16.5) return PERIOD.dusk;
    if (hour < 7.2) return PERIOD.dawn;
    return PERIOD.day;
  }
  function formatClock(hour) {
    // 用“总分钟数”换算并带极小 epsilon，避免 7.05 这种值因浮点误差掉成 07:02
    var totalMin = Math.floor(hour * 60 + 1e-6);
    var h = Math.floor(totalMin / 60) % 24;
    var m = totalMin % 60;
    return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
  }

  /**
   * 太阳/月亮真实弧线（东 +X 升 → 南高空 +Y/+Z → 西 −X 落）。
   * 两端场景共用同一条轨迹：同一时刻两边天光方向一致，不再各算一套。
   * 返回 elevation 为 0..1（正弦仰角），dayFactor/duskFactor 为 0..1 调光系数。
   */
  function sunArc(hour) {
    var isSunUp = (hour >= SUNRISE && hour <= SUNSET);
    var elevation = 0, azimuth = 0, cosA = 0, sinA = 0;
    if (isSunUp) {
      var dayU = clamp((hour - SUNRISE) / (SUNSET - SUNRISE), 0, 1);
      azimuth = dayU * Math.PI;
      elevation = Math.sin(azimuth);
      cosA = Math.cos(azimuth); sinA = elevation;
    } else {
      var nightH = hour > SUNSET ? (hour - SUNSET) : (hour + (24 - SUNSET));
      var moonU = clamp(nightH / (24 - (SUNSET - SUNRISE)), 0, 1);
      azimuth = moonU * Math.PI;
      elevation = Math.sin(azimuth);
      cosA = Math.cos(azimuth); sinA = elevation;
    }
    // 阴影投射用的方向（大场景只需要方向；工坊用小场景半径）
    var dir = isSunUp
      ? { x: cosA * (30 - elevation * 6), y: 16.5 + elevation * 19.5, z: 12 + elevation * 11 }
      : { x: cosA * 26, y: 17.5 + elevation * 14.5, z: -10 + elevation * 7 };
    // 水体高光/天光反射方向
    var refl = isSunUp
      ? { x: cosA * 36, y: Math.max(4.2, elevation * 32), z: 12 + elevation * 12 }
      : { x: cosA * 28, y: Math.max(8.5, elevation * 25), z: -10 + elevation * 6 };
    // 统一调光系数（工坊旧的 dayFactor 用 gaussian 近似，现改为同一套）
    var dayFactor = isSunUp ? smooth01((elevation + 0.15) / 0.55) : 0;
    var duskFactor = Math.exp(-Math.pow((hour - 17.8) / 1.15, 2)) + Math.exp(-Math.pow((hour - 6.3) / 1.05, 2));
    return {
      isSunUp: isSunUp, elevation: elevation, azimuth: azimuth,
      dir: dir, refl: refl,
      dayFactor: clamp(dayFactor, 0, 1), duskFactor: clamp(duskFactor, 0, 1),
      period: periodOf(hour),
    };
  }

  /**
   * 时钟本体：Day N · HH:MM，默认 1x（1 现实秒 ≈ 1 游戏分钟），支持 10x/60x 与单向节点快进。
   * 与主场景旧 TimeSystem 的数值行为逐一等价（见 _tools/unit-core.mjs 的 20 组对照）。
   */
  function createClock(opts) {
    opts = opts || {};
    var totalHours = opts.hours === undefined ? 13.5 : opts.hours;
    var timeScale = opts.scale === undefined ? 1 : opts.scale;
    var fastFwdRemaining = 0;
    var lastSimHoursDt = 0;
    var hoursPerSecond = opts.hoursPerSecond === undefined ? (1 / 60) : opts.hoursPerSecond;
    var autoForward = opts.autoForward !== false;

    function getDay() { return Math.floor(totalHours / 24) + 1; }
    function getHour() { return ((totalHours % 24) + 24) % 24; }

    return {
      get totalHours() { return totalHours; },
      get day() { return getDay(); },
      get hour() { return getHour(); },
      get period() { return periodOf(getHour()); },
      get timeScale() { return timeScale; },
      get isFastForwarding() { return fastFwdRemaining > 0.02; },

      /** 直接设定绝对小时（工坊的 24h 游标用；主场景走 advance）。返回跨了几次日。 */
      setHour: function (h) {
        var prevDay = getDay();
        totalHours = Math.floor(totalHours / 24) * 24 + ((h % 24) + 24) % 24;
        return getDay() - prevDay;
      },
      setTimeScale: function (s) { timeScale = Math.max(0, s); },
      /** 单向推进（永不倒流）。 */
      advance: function (deltaH) { if (deltaH > 0) totalHours += deltaH; },
      /**
       * 外部拨动/跳点推进：既推进时钟，也计入"本帧模拟小时"，
       * 这样雨雪积累积分（consumeSimHoursDt）不会漏掉用户手动拨动的那段时间。
       */
      scrub: function (deltaH) { if (deltaH > 0) { totalHours += deltaH; lastSimHoursDt += deltaH; } },
      /** 快进到下一个时段节点（若已过则跨日）。返回本次快进的小时数。 */
      skipToNode: function (name) {
        var targetH = NODE_HOURS[name];
        if (targetH === undefined) return 0;
        var curH = getHour();
        var delta = targetH - curH;
        if (delta <= 0.15) delta += 24.0;
        fastFwdRemaining = delta;
        return delta;
      },
      /** 每帧推进入口：返回本帧推进的游戏小时数（并累计到 lastSimHoursDt）。 */
      tick: function (dt) {
        var h = 0;
        if (fastFwdRemaining > 0) {
          var rate = Math.max(2.4, fastFwdRemaining * 1.05);
          var step = Math.min(fastFwdRemaining, rate * dt);
          fastFwdRemaining -= step;
          h += step;
        } else if (timeScale > 0 && autoForward) {
          h += dt * hoursPerSecond * timeScale;
        }
        if (h > 0) totalHours += h;
        lastSimHoursDt += h;
        return h;
      },
      /** 取走并清零累计的模拟小时（雨雪积累积分用）。 */
      consumeSimHoursDt: function () { var v = lastSimHoursDt; lastSimHoursDt = 0; return v; },
      peekSimHoursDt: function () { return lastSimHoursDt; },
    };
  }

  HK.Time = {
    PERIOD: PERIOD, PERIOD_LABEL: PERIOD_LABEL,
    NODE_HOURS: NODE_HOURS, NODE_LABEL: NODE_LABEL,
    SUNRISE: SUNRISE, SUNSET: SUNSET,
    periodOf: periodOf, formatClock: formatClock, sunArc: sunArc,
    createClock: createClock,
  };

  // ---------------------------------------------------------------------------
  // 2. HK.Weather —— 7 状态天气表 + 目标曲线 + 雨雪演化积分
  // ---------------------------------------------------------------------------
  // 每个状态只描述“世界应该变成什么样”，具体渲染由宿主决定。
  var WEATHER_STATES = {
    clear:     { key: 'clear',     label: '晴朗',       rain: 0.0,  snow: 0.0, wind: 0.15, fog: 0.0,    rainbow: 0.0,
                 toast: '天空放晴了，微风轻拂过街角。' },
    windy:     { key: 'windy',     label: '强风',       rain: 0.0,  snow: 0.0, wind: 1.0, fog: 0.0,    rainbow: 0.0,
                 toast: '🌬️ 强风呼啸！落叶与旧报纸漫天翻飞。' },
    rain:      { key: 'rain',      label: '细雨',       rain: 1.0,  snow: 0.0, wind: 0.35, fog: 0.0065, rainbow: 0.0,
                 toast: '下起了绵密细雨，路面湿滑，水洼荡开层层涟漪。' },
    sunshower: { key: 'sunshower', label: '太阳雨',     rain: 0.48, snow: 0.0, wind: 0.35, fog: 0.011, rainbow: 0.24,
                 toast: '淡雾与太阳雨一同漫过街区，远空浮现出一道淡雅彩虹。' },
    storm:     { key: 'storm',     label: '雷暴雨',     rain: 1.5,  snow: 0.0, wind: 0.78, fog: 0.013, rainbow: 0.0,
                 toast: '⛈️ 雷暴雨袭来！狂雨与闪电在残破电线间游走……' },
    snow:      { key: 'snow',      label: '降雪',       rain: 0.0,  snow: 1.0, wind: 0.15, fog: 0.010, rainbow: 0.0,
                 toast: '❄️ 初冬微雪悄然飘落，街区陷入静谧。' },
    snowAfter: { key: 'snowAfter', label: '雪后初霁',   rain: 0.0,  snow: 0.0, wind: 0.15, fog: 0.0,   rainbow: 0.0,
                 toast: '☃️ 雪后初霁，路面结起薄冰。' },
  };
  var WEATHER_ORDER = ['clear', 'windy', 'rain', 'sunshower', 'storm', 'snow', 'snowAfter'];

  function weatherIsWet(k) { return k === 'rain' || k === 'storm' || k === 'sunshower'; }
  function weatherIsSnowfall(k) { return k === 'snow'; }

  /**
   * 雨/雪/风的平滑逼近（把状态表的目标值积分到世界）。
   * 两边原本速率不同（工坊 4.0/3.5/3.0，主场景 3.0/2.5/2.5），这里统一取主场景的调参。
   */
  function stepLevels(world, weatherKey, dt) {
    var st = WEATHER_STATES[weatherKey] || WEATHER_STATES.clear;
    var kR = 1 - Math.min(1, dt * 3.0);
    var kS = 1 - Math.min(1, dt * 2.5);
    world.rainLevel = mix(world.rainLevel, st.rain, 1 - kR);
    world.snowLevel = mix(world.snowLevel, st.snow, 1 - kS);
    world.windStrength = mix(world.windStrength, st.wind, 1 - kS);
    return st;
  }

  /**
   * 连续雨雪演化积分：直接搬自主场景 SnowDioramaSystem 的成熟模型
   * （雨→湿度/积水↑ 融雪融冰；雪→积雪↑ 低温结冰；雪后→缓慢残雪；晴/风→蒸发+融雪）。
   * 纯函数：除了 world 自身字段不碰任何别的东西，方便单测。
   *
   * @param world   HK.World.create() 出来的对象
   * @param ctx     { weather, isDay, isNight, dt, simHoursDt }
   */
  function evolveWorld(world, ctx) {
    var weather = ctx.weather;
    var dt = Math.max(0, ctx.dt || 0);
    // 每现实秒最少推进多少「游戏小时」的地面演化（即使 1x 也保留极柔和的实时响应）。
    // 主场景用 0.008（配合 1x/10x/60x 发条）；工坊试验台可以传大一点的系数，几秒内就看到雨雪积累/结冰。
    var stepHPerSecond = ctx.stepHPerSecond === undefined ? 0.008 : ctx.stepHPerSecond;
    var stepH = Math.max(ctx.simHoursDt || 0, dt * stepHPerSecond);

    if (weatherIsWet(weather)) {
      var rate = weather === 'storm' ? 1.15 : (weather === 'rain' ? 0.58 : 0.32);
      var rtWet = weather === 'storm' ? 0.45 : (weather === 'rain' ? 0.28 : 0.22);
      var rtPud = weather === 'storm' ? 0.22 : (weather === 'rain' ? 0.13 : 0.10);
      world.wetness = clamp(world.wetness + Math.max(rate * stepH, rtWet * dt), 0, 1);
      if (world.wetness > 0.18) {
        world.puddleDepth = clamp(world.puddleDepth + Math.max(rate * 0.65 * stepH, rtPud * dt), 0, 1);
      }
      if (world.snowDepth > 0) world.snowDepth = clamp(world.snowDepth - 0.50 * stepH, 0, 1);
      if (world.iceThickness > 0) world.iceThickness = clamp(world.iceThickness - 0.55 * stepH, 0, 1);
    } else if (weather === 'snow') {
      world.snowDepth = clamp(world.snowDepth + 0.42 * stepH, 0, 1);
      world.wetness = clamp(world.wetness - 0.25 * stepH, 0, 1);
      if (world.snowDepth > 0.30) {
        world.iceThickness = clamp(world.iceThickness + (ctx.isNight ? 0.48 : 0.32) * stepH, 0, 1);
      }
    } else if (weather === 'snowAfter') {
      var meltR = ctx.isDay ? 0.035 : 0.0;
      if (meltR > 0 && world.snowDepth > 0) {
        world.snowDepth = clamp(world.snowDepth - meltR * stepH, 0, 1);
        world.wetness = clamp(world.wetness + meltR * 0.55 * stepH, 0, 0.45);
      }
      if (world.snowDepth < 0.35) {
        world.iceThickness = clamp(world.iceThickness - 0.25 * stepH, 0, 1);
      }
    } else {
      // 晴朗 / 强风：蒸发积水 + 融化残雪
      var dryR = (weather === 'windy' ? 0.48 : 0.28) * (ctx.isDay ? 1.0 : 0.30);
      world.wetness = clamp(world.wetness - Math.max(dryR * stepH, 0.08 * dt), 0, 1);
      world.puddleDepth = clamp(world.puddleDepth - Math.max(dryR * 0.55 * stepH, 0.075 * dt), 0, 1);
      if (world.snowDepth > 0) {
        var mR = (ctx.isDay ? 0.24 : 0.04) * stepH;
        world.snowDepth = clamp(world.snowDepth - mR, 0, 1);
        world.wetness = clamp(world.wetness + mR * 0.65, 0, 0.75);
      }
      if (world.snowDepth < 0.35 && world.iceThickness > 0) {
        world.iceThickness = clamp(world.iceThickness - (ctx.isDay ? 0.32 : 0.06) * stepH, 0, 1);
      }
    }

    // 体感气温：晴暖雪寒，夜里再降 5~10℃
    world.ambientTemp = mix(ctx.isNight ? 12 : 22, ctx.isNight ? -5 : -1, clamp(world.snowDepth * 1.15, 0, 1));
    return world;
  }

  /** 是否需要躲雨/避寒（两场景统一判据：下雨/雷暴/下雪，或者地面积水已经很湿） */
  function needShelter(weatherKey, world) {
    if (weatherKey === 'rain' || weatherKey === 'storm' || weatherKey === 'snow') return true;
    return !!(world && world.wetness > 0.42);
  }

  HK.Weather = {
    STATES: WEATHER_STATES,
    ORDER: WEATHER_ORDER,
    isWet: weatherIsWet,
    isSnowfall: weatherIsSnowfall,
    stepLevels: stepLevels,
    evolveWorld: evolveWorld,
    needShelter: needShelter,
    label: function (k) { return (WEATHER_STATES[k] || WEATHER_STATES.clear).label; },
    toastOf: function (k) { return (WEATHER_STATES[k] || WEATHER_STATES.clear).toast; },
    /** 给 HUD 按钮用：颜色/图标表（两场景共用一套配色） */
    UI: {
      clear:     { icon: '☀️',  name: '晴朗' },
      windy:     { icon: '🌬️', name: '强风' },
      rain:      { icon: '🌧️', name: '细雨' },
      sunshower: { icon: '🌈', name: '太阳雨' },
      storm:     { icon: '⛈️', name: '雷暴雨' },
      snow:      { icon: '❄️', name: '降雪' },
      snowAfter: { icon: '⛄', name: '雪后初霁' },
    },
  };

  // ---------------------------------------------------------------------------
  // 3. HK.World —— 统一环境状态总线（所有模块只读订阅）
  // ---------------------------------------------------------------------------
  function createWorld(seed) {
    var w = {
      // 降水与风力
      rainLevel: 0,        // 0..1.5 雨的视觉强度
      snowLevel: 0,        // 0..1   正在下雪的强度（≠ 地面积雪）
      windStrength: 0.15,  // 0..1   风力
      stormFlash: 0,       // 闪电余辉，宿主自行衰减
      // 地面状态（由 HK.Weather.evolveWorld 积分）
      wetness: 0,          // 0..1   地面湿度
      puddleDepth: 0,      // 0..1   积水深度
      snowDepth: 0,        // 0..1   地面积雪
      iceThickness: 0,     // 0..1   结冰厚度
      ambientTemp: 22,     // ℃
      // 天气/时段（由宿主注入 getter 覆盖，默认走内置）
      weather: 'clear',
      timeOfDay: 'day',
      _forcedMode: null,
    };
    // 兼容旧名字：主场景用 windStrength，工坊旧代码用 windLevel —— 两者指向同一个值
    Object.defineProperty(w, 'windLevel', {
      get: function () { return this.windStrength; },
      set: function (v) { this.windStrength = v; },
      enumerable: false, configurable: true,
    });
    // 兼容旧名字：工坊没有 snowLevel，旧代码读 snowDepth 当降雪强度
    Object.defineProperty(w, 'isFrozen', {
      get: function () { return this.iceThickness > 0.55; },
      enumerable: false, configurable: true,
    });
    if (seed) for (var k in seed) if (Object.prototype.hasOwnProperty.call(seed, k)) w[k] = seed[k];
    return w;
  }

  HK.World = { create: createWorld };

  // ---------------------------------------------------------------------------
  // 4. HK.Precip —— 雨丝 / 雪片 / 彩虹弧 粒子层（THREE 由宿主传入）
  // ---------------------------------------------------------------------------
  /**
   * @param cfg {
   *   THREE, parent,
   *   rain:  { count, bounds:{x0,x1,y0,y1,z0,z1}, spdMin, spdMax, len, color, opacityScale, drift },
   *   snow:  { count, bounds, spdMin, spdMax, size, color, opacityScale },
   *   rainbow:{ radius, pos:[x,y,z], colors[], arcDir }
   * }
   */
  function buildPrecip(cfg) {
    var T = cfg.THREE, out = { meshes: [] }, rnd = cfg.random || Math.random;
    var R = cfg.rain, S = cfg.snow, RB = cfg.rainbow;

    // --- 雨丝 ---
    var rainCount = (R && R.count) || 360;
    var rb = (R && R.bounds) || { x0: -5, x1: 5, y0: 0, y1: 6, z0: -5, z1: 5 };
    var rainArr = new Float32Array(rainCount * 6);
    var rainSeeds = [];
    for (var i = 0; i < rainCount; i++) {
      rainSeeds.push({
        x: rb.x0 + rnd() * (rb.x1 - rb.x0),
        y: rb.y0 + rnd() * (rb.y1 - rb.y0),
        z: rb.z0 + rnd() * (rb.z1 - rb.z0),
        spd: (R.spdMin || 8) + rnd() * ((R.spdMax || 12) - (R.spdMin || 8)),
        len: (R.len || 0.24) * (0.85 + rnd() * 0.3),
      });
    }
    var rainGeo = new T.BufferGeometry();
    rainGeo.setAttribute('position', new T.BufferAttribute(rainArr, 3));
    var rainMat = new T.LineBasicMaterial({ color: (R && R.color) || 0xdff6f8, transparent: true, opacity: 0, depthWrite: false });
    var rainLines = new T.LineSegments(rainGeo, rainMat);
    rainLines.frustumCulled = false;
    rainLines.visible = false;
    if (cfg.parent) cfg.parent.add(rainLines);

    // --- 雪片 ---
    var snowCount = (S && S.count) || 420;
    var sb = (S && S.bounds) || rb;
    var snowArr = new Float32Array(snowCount * 3);
    var snowSeeds = [];
    for (var j = 0; j < snowCount; j++) {
      snowSeeds.push({
        x: sb.x0 + rnd() * (sb.x1 - sb.x0),
        y: sb.y0 + rnd() * (sb.y1 - sb.y0),
        z: sb.z0 + rnd() * (sb.z1 - sb.z0),
        spd: (S.spdMin || 0.75) + rnd() * ((S.spdMax || 1.4) - (S.spdMin || 0.75)),
        ph: rnd() * TAU,
      });
      snowArr[j * 3] = snowSeeds[j].x; snowArr[j * 3 + 1] = snowSeeds[j].y; snowArr[j * 3 + 2] = snowSeeds[j].z;
    }
    var snowGeo = new T.BufferGeometry();
    snowGeo.setAttribute('position', new T.BufferAttribute(snowArr, 3));
    var snowMat = new T.PointsMaterial({ color: (S && S.color) || 0xf8fcff, size: (S && S.size) || 0.08, transparent: true, opacity: 0, depthWrite: false });
    var snowPoints = new T.Points(snowGeo, snowMat);
    snowPoints.frustumCulled = false;
    snowPoints.visible = false;
    if (cfg.parent) cfg.parent.add(snowPoints);

    // --- 彩虹弧 ---
    var rainbowGroup = null, rbMats = [];
    if (RB && cfg.parent) {
      rainbowGroup = new T.Group();
      rainbowGroup.position.set(RB.pos[0], RB.pos[1], RB.pos[2]);
      rainbowGroup.name = '太阳雨彩虹';
      cfg.parent.add(rainbowGroup);
      for (var ci = 0; ci < RB.colors.length; ci++) {
        var r = RB.radius - ci * (RB.bandGap || 0.42);
        var mat = new T.MeshBasicMaterial({ color: RB.colors[ci], transparent: true, opacity: 0, side: T.DoubleSide, depthWrite: false });
        rbMats.push(mat);
        rainbowGroup.add(new T.Mesh(new T.RingGeometry(r - (RB.band || 0.42), r, 40, 1, 0, Math.PI), mat));
      }
      rainbowGroup.visible = false;
    }

    out.rainLines = rainLines;
    out.rainMat = rainMat;
    out.snowPoints = snowPoints;
    out.snowMat = snowMat;
    out.rainbowGroup = rainbowGroup;
    out.rbMats = rbMats;

    /**
     * 每帧更新。dt/t 由宿主传入；levels 取自 WorldState。
     * @returns {{ rainVisible:boolean, snowVisible:boolean, rainbowVisible:boolean }}
     */
    out.update = function (dt, t, levels) {
      var rainLevel = levels.rainLevel || 0;
      var snowLevel = levels.snowLevel || 0;
      var wind = levels.windStrength || 0;
      var isNight = !!levels.isNight;
      var wantRainbow = (levels.rainbowTarget === undefined ? 0 : levels.rainbowTarget) * (isNight ? 0 : 1);

      // 雨
      rainMat.opacity = rainLevel * ((R && R.opacityScale) || 0.52);
      rainLines.visible = rainMat.opacity > 0.02;
      if (rainLines.visible) {
        var windX = wind * ((R && R.windGain) === undefined ? 1.45 : R.windGain);
        var drift = (R && R.drift) || 0;
        var slant = (R && R.slant) !== undefined ? R.slant : (windX + drift) * 0.035;
        for (var i2 = 0; i2 < rainCount; i2++) {
          var s = rainSeeds[i2];
          s.y -= s.spd * dt;
          s.x += (windX + drift) * dt;
          if (s.y < rb.y0) { s.y = rb.y1; s.x = rb.x0 + rnd() * (rb.x1 - rb.x0); }
          if (s.x > rb.x1) s.x = rb.x0; else if (s.x < rb.x0) s.x = rb.x1;
          var idx = i2 * 6;
          rainArr[idx] = s.x;                rainArr[idx + 1] = s.y;              rainArr[idx + 2] = s.z;
          rainArr[idx + 3] = s.x - slant;    rainArr[idx + 4] = s.y + s.len;      rainArr[idx + 5] = s.z;
        }
        rainGeo.attributes.position.needsUpdate = true;
      }

      // 雪
      snowMat.opacity = mix(snowMat.opacity, snowLevel * ((S && S.opacityScale) || 0.88), Math.min(1, dt * 3.0));
      snowPoints.visible = snowMat.opacity > 0.02;
      if (snowPoints.visible) {
        var xBias = (S && S.xBias) || 0;
        var zAmp = (S && S.zAmp) || 0;
        for (var k2 = 0; k2 < snowCount; k2++) {
          var f = snowSeeds[k2];
          f.y -= f.spd * dt;
          f.x += (Math.sin(t * 1.4 + f.ph) * 0.32 + xBias + wind * 0.4) * dt;
          f.z += Math.cos(t * 1.1 + f.ph) * zAmp * dt;
          if (f.y < sb.y0) { f.y = sb.y1; f.x = sb.x0 + rnd() * (sb.x1 - sb.x0); }
          if (f.z > sb.z1) f.z = sb.z0; else if (f.z < sb.z0) f.z = sb.z1;
          snowArr[k2 * 3] = f.x; snowArr[k2 * 3 + 1] = f.y; snowArr[k2 * 3 + 2] = f.z;
        }
        snowGeo.attributes.position.needsUpdate = true;
      }

      // 彩虹
      if (rainbowGroup) {
        for (var m2 = 0; m2 < rbMats.length; m2++) rbMats[m2].opacity = mix(rbMats[m2].opacity, wantRainbow, Math.min(1, dt * 2.5));
        rainbowGroup.visible = rbMats[0].opacity > 0.01;
      }
      return { rainVisible: rainLines.visible, snowVisible: snowPoints.visible, rainbowVisible: !!(rainbowGroup && rainbowGroup.visible) };
    };

    return out;
  }

  HK.Precip = { build: buildPrecip };

  // ---------------------------------------------------------------------------
  // 5. HK.FPInput —— 第一人称输入（键盘 + 鼠标视角 + 指针锁定 + 失焦防粘键）
  // ---------------------------------------------------------------------------
  var DEFAULT_LOOK = { sensX: 0.0028, sensY: 0.0024, pitchMin: -1.30, pitchMax: 1.30 };

  /**
   * @param cfg { dom:canvas, getEnabled():boolean, initialYaw, initialPitch, look:{...},
   *              onToggleKey(e), onActionKey(e), extraKeys:{ 'KeyC':fn }, enablePointerLockDblClick }
   */
  function attachInput(cfg) {
    var dom = cfg.dom;
    var look = Object.assign({}, DEFAULT_LOOK, cfg.look || {});
    var keys = Object.create(null);
    // 允许宿主直接传入自己的状态对象（例如主场景的 `fp`），这样 `fp.yaw/fp.pitch` 的旧代码全部照常可读
    var st = cfg.state || { yaw: cfg.initialYaw || 0, pitch: cfg.initialPitch || 0 };
    if (st.yaw === undefined) st.yaw = cfg.initialYaw || 0;
    if (st.pitch === undefined) st.pitch = cfg.initialPitch || 0;
    st.dragging = false; st.lastX = 0; st.lastY = 0;
    var enabled = cfg.getEnabled || function () { return true; };

    function clearAll() { for (var k in keys) keys[k] = false; st.dragging = false; }

    // 失焦/切标签/退出指针锁定都要清空按键，否则会“自己一直往前走”
    var onBlur = clearAll;
    var onVis = function () { if (document.hidden) clearAll(); };
    var onPl = clearAll;
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVis);
    document.addEventListener('pointerlockchange', onPl);

    function onKeyDown(e) {
      var c = e.code;
      keys[c] = true;
      if (cfg.onToggleKey) { if (cfg.onToggleKey(e, c, st) === true) return; }
      if (!enabled()) return;
      if (cfg.extraKeys && cfg.extraKeys[c]) { cfg.extraKeys[c](e, c); return; }
      if (cfg.onActionKey) cfg.onActionKey(e, c);
    }
    function onKeyUp(e) { keys[e.code] = false; }
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    function onMouseDown(e) {
      if (!enabled()) return;
      if (document.pointerLockElement === dom) return;
      st.dragging = true; st.lastX = e.clientX; st.lastY = e.clientY;
    }
    function onMouseUp() { st.dragging = false; }
    function onMouseMove(e) {
      if (!enabled()) return;
      var dx = 0, dy = 0;
      if (document.pointerLockElement === dom) { dx = e.movementX || 0; dy = e.movementY || 0; }
      else if (st.dragging) { dx = e.clientX - st.lastX; dy = e.clientY - st.lastY; st.lastX = e.clientX; st.lastY = e.clientY; }
      else return;
      st.yaw -= dx * look.sensX;
      st.pitch = clamp(st.pitch - dy * look.sensY, look.pitchMin, look.pitchMax);
    }
    if (dom) {
      dom.addEventListener('mousedown', onMouseDown);
      window.addEventListener('mouseup', onMouseUp);
      window.addEventListener('mousemove', onMouseMove);
      if (cfg.enablePointerLockDblClick !== false) {
        dom.addEventListener('dblclick', function () {
          if (enabled() && dom.requestPointerLock) { try { dom.requestPointerLock(); } catch (_) {} }
        });
      }
    }

    return {
      keys: keys, state: st, look: look,
      isDown: function (c) { return !!keys[c]; },
      anyDown: function (list) { for (var i = 0; i < list.length; i++) if (keys[list[i]]) return true; return false; },
      clearAll: clearAll,
      setEnabled: function (fn) { enabled = fn; },
      detach: function () {
        window.removeEventListener('blur', onBlur);
        document.removeEventListener('visibilitychange', onVis);
        document.removeEventListener('pointerlockchange', onPl);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        window.removeEventListener('mouseup', onMouseUp);
        window.removeEventListener('mousemove', onMouseMove);
        if (dom) dom.removeEventListener('mousedown', onMouseDown);
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 6. HK.FP —— 第一人称运动学（两场景共用同一套手感常数与积分）
  // ---------------------------------------------------------------------------
  var FP_DEFAULTS = {
    gravity: 13.5,        // m/s²
    jumpVel: 4.65,        // m/s
    walkSpd: 3.3,         // m/s
    runSpd: 5.0,          // m/s（Shift）
    crouchMul: 0.65,
    waterMul: 0.74,
    snowMul: 0.88,
    iceMul: 1.15,
    iceGlideK: 2.4,       // 冰面低摩擦惯性保持系数（越小越滑）
    groundGlideK: 18.0,   // 普通地面干脆停步
    eyeStand: 1.48,
    eyeCrouch: 0.78,
    eyeSwim: 1.25,
    eyeLerp: 10.0,
    bobAmp: 0.032,
    bobAmpCrouch: 0.016,
    bobFreq: 9.5,
    swimBobAmp: 0.035,
    swimBobFreq: 2.6,
    swimDepthEnter: 1.05, // 水深超过这个开始游泳
    swimDepthStay: 0.82,
    swimSurfOffset: 0.88, // 浮出水面时眼睛比水面低多少
    swimUpSpd: 2.25,
    swimLerp: 6.5,
  };

  /** 输入 → 世界空间移动方向（WASD 相对 yaw；两处公式完全一致，抽出来杜绝各写一遍） */
  function moveDirection(yaw, fwd, strafe) {
    if (fwd === 0 && strafe === 0) return { x: 0, z: 0, len: 0 };
    var len = Math.hypot(fwd, strafe);
    var fn = fwd / len, sn = strafe / len;
    var sinY = Math.sin(yaw), cosY = Math.cos(yaw);
    return { x: -sinY * fn + cosY * sn, z: -cosY * fn - sinY * sn, len: 1 };
  }

  /**
   * 创建第一人称角色状态 + 每帧步进器。
   * 宿主只提供“场景相关”的钩子，通用积分全部在这里。
   *
   * @param cfg {
   *   camera, body:{x,y,z,yaw,pitch,vy,onGround,crouch,inSwim},
   *   input,                     // attachInput 的返回值
   *   k: {...FP_DEFAULTS 覆盖},
   *   bounds:{minX,maxX,minZ,maxZ} 或 clampXZ(body),
   *   floorHeight(body) -> y,
   *   waterInfo(body) -> {waterY} | null,
   *   resolve(body, dt, t),      // 静态碰撞 / 刚体推动 / 管道限制
   *   speedScale(body, ctx) -> number,
   *   canJump(body) -> boolean,
   *   canCrouch(body) -> boolean,
   *   afterMove(body, dt, t, ctx) // 脚步声、野生动物反应等
   * }
   */
  function createBody(cfg) {
    var k = Object.assign({}, FP_DEFAULTS, cfg.k || {});
    var body = cfg.body;
    if (body.vy === undefined) body.vy = 0;
    if (body.onGround === undefined) body.onGround = true;
    if (body.crouch === undefined) body.crouch = false;
    if (body.inSwim === undefined) body.inSwim = false;
    if (body.eyeH === undefined) body.eyeH = k.eyeStand;
    if (body.radius === undefined) body.radius = 0.30;
    if (body.glideX === undefined) { body.glideX = 0; body.glideZ = 0; }
    var input = cfg.input;

    /** 返回本帧遥测，宿主可据此做脚步/涉水/野生动物的后续处理 */
    body.step = function (dt, t) {
      var keys = input.keys;
      var fwd = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0);
      var str = (keys.KeyD || keys.ArrowRight ? 1 : 0) - (keys.KeyA || keys.ArrowLeft ? 1 : 0);
      // 左右箭头在“不用鼠标”时也能转视角（工坊旧行为，保留兼容）
      if (keys.ArrowLeft && !keys.KeyA) input.state.yaw += 2.0 * dt;
      if (keys.ArrowRight && !keys.KeyD) input.state.yaw -= 2.0 * dt;

      var water = null;
      var floorY = cfg.floorHeight ? cfg.floorHeight(body) : 0;
      var wInfo = cfg.waterInfo ? cfg.waterInfo(body) : null;

      // ---- 场景表面归一化（水/冰/雪/能否游泳）----
      // 主场景有三套并行水体（河道水位 / AssetRegistry 水区 / 管道），
      // 所以允许 host 用 surfaceOf 一次性给出权威判定；工坊这种简单场景用下面的简易字段即可。
      var surf = {
        waterY: wInfo ? wInfo.waterY : null,
        depth: wInfo ? (wInfo.waterY - floorY) : 0,
        inWater: !!wInfo,
        onIce: false,
        inSnow: false,
        canSwim: cfg.canSwim !== false,
      };
      if (cfg.isIce) surf.onIce = !!cfg.isIce(body);
      else if (cfg.worldIsFrozen) surf.onIce = !!(surf.inWater && surf.waterY > -1.0 && cfg.worldIsFrozen());
      if (cfg.isSnowy) surf.inSnow = !!cfg.isSnowy(body);
      if (cfg.swimAllowed) surf.canSwim = !!cfg.swimAllowed(body, wInfo, surf.depth);
      if (cfg.surfaceOf) {
        var custom = cfg.surfaceOf(body, surf) || {};
        for (var ck in custom) if (custom[ck] !== undefined) surf[ck] = custom[ck];
      }
      if (surf.inWater) water = { waterY: surf.waterY };
      var waterDepth = surf.depth;
      var frozenIce = surf.onIce;

      var dir = moveDirection(input.state.yaw, fwd, str);
      var baseSpd = (keys.ShiftLeft || keys.ShiftRight) ? k.runSpd : k.walkSpd;
      var mul = 1;
      if (frozenIce) mul = k.iceMul;
      else if (surf.inWater) mul = k.waterMul;
      else if (surf.inSnow) mul = k.snowMul;
      if (body.crouch) mul *= k.crouchMul;
      if (cfg.speedScale) mul *= cfg.speedScale(body, { surf: surf, frozenIce: frozenIce, floorY: floorY });
      var tvx = dir.x * baseSpd * mul;
      var tvz = dir.z * baseSpd * mul;

      // 冰面低摩擦惯性滑行；普通地面干脆停步
      var blendK = Math.min(1, dt * (frozenIce ? k.iceGlideK : k.groundGlideK));
      body.glideX = mix(body.glideX, tvx, blendK);
      body.glideZ = mix(body.glideZ, tvz, blendK);
      var mvx = frozenIce ? body.glideX : tvx;
      var mvz = frozenIce ? body.glideZ : tvz;

      var prevX = body.x, prevZ = body.z;
      body.x += mvx * dt;
      body.z += mvz * dt;
      if (cfg.clampXZ) cfg.clampXZ(body, prevX, prevZ);
      else if (cfg.bounds) {
        body.x = clamp(body.x, cfg.bounds.minX, cfg.bounds.maxX);
        body.z = clamp(body.z, cfg.bounds.minZ, cfg.bounds.maxZ);
      }
      if (cfg.resolve) cfg.resolve(body, dt, t, mvx, mvz);

      // ---- 垂直：涉水游泳 / 地面重力 ----
      var wantSwim = !!(surf.inWater && surf.canSwim && (body.inSwim ? surf.depth > k.swimDepthStay : surf.depth > k.swimDepthEnter));
      if (wantSwim && !body.inSwim) { body.inSwim = true; body.crouch = false; body.onGround = false; if (cfg.onWaterEnter) cfg.onWaterEnter(body); }
      else if (!wantSwim && body.inSwim) { body.inSwim = false; if (cfg.onWaterExit) cfg.onWaterExit(body); }

      floorY = cfg.floorHeight ? cfg.floorHeight(body) : floorY;
      if (body.inSwim && water) {
        var up = keys.Space ? 1 : 0;
        var dn = (keys.ShiftLeft || keys.ShiftRight) ? 1 : 0;
        body.vy = mix(body.vy, (up - dn) * k.swimUpSpd, Math.min(1, dt * k.swimLerp));
        body.y += body.vy * dt;
        var minBedY = floorY + 0.05;
        var maxSurfY = water.waterY - k.swimSurfOffset;
        if (body.y < minBedY) { body.y = minBedY; body.vy = Math.max(0, body.vy); }
        if (body.y > maxSurfY) { body.y = maxSurfY; body.vy = Math.min(0, body.vy); }
        body.onGround = false;
      } else {
        var canJump = cfg.canJump ? cfg.canJump(body) : true;
        // 跳跃按「按下那一次」触发（等价旧版的 keydown 语义，按住空格不会连跳）
        if (keys.Space) {
          if (!body.__jumpHeld) {
            body.__jumpHeld = true;
            if (body.onGround && canJump) { body.vy = k.jumpVel; body.onGround = false; }
          }
        } else body.__jumpHeld = false;
        body.vy -= k.gravity * dt;
        body.y += body.vy * dt;
        if (body.y <= floorY) { body.y = floorY; body.vy = 0; body.onGround = true; }
        else if (body.y - floorY > 0.35) body.onGround = false;
      }

      // ---- 视高与走步摇晃 ----
      var targetEye = body.inSwim ? k.eyeSwim : (body.crouch ? k.eyeCrouch : k.eyeStand);
      body.eyeH = mix(body.eyeH, targetEye, Math.min(1, dt * k.eyeLerp));
      var stepSpd = Math.hypot(mvx, mvz);
      var isMoving = Math.abs(body.x - prevX) + Math.abs(body.z - prevZ) > 1e-5;
      var bob = body.inSwim
        ? Math.sin(t * k.swimBobFreq) * k.swimBobAmp
        : (isMoving && body.onGround ? Math.sin(t * k.bobFreq) * (body.crouch ? k.bobAmpCrouch : k.bobAmp) : 0);

      if (cfg.camera) {
        cfg.camera.position.set(body.x, body.y + body.eyeH + bob, body.z);
        cfg.camera.rotation.order = 'YXZ';
        cfg.camera.rotation.set(input.state.pitch, input.state.yaw, 0);
      }

      var ctx = {
        mvx: mvx, mvz: mvz, stepSpd: stepSpd, moving: isMoving,
        water: water, waterDepth: waterDepth, frozenIce: frozenIce,
        floorY: floorY, bob: bob, dt: dt, t: t,
      };
      if (cfg.afterMove) cfg.afterMove(body, dt, t, ctx);
      return ctx;
    };

    /** 蹲伏切换（返回是否成功；宿主可用 canCrouch 拒绝在管子里起身） */
    body.toggleCrouch = function () {
      if (!body.crouch && cfg.canCrouch && !cfg.canCrouch(body)) return false;
      body.crouch = !body.crouch;
      return true;
    };

    return body;
  }

  HK.FP = {
    DEFAULT_LOOK: DEFAULT_LOOK,
    DEFAULTS: FP_DEFAULTS,
    moveDirection: moveDirection,
    createBody: createBody,
    attachInput: attachInput,
  };
  /** 输入层单独也能用（例如只想给某个调试相机加 WASD，不需要整套 body） */
  HK.FPInput = { attach: attachInput };

  // ---------------------------------------------------------------------------
  // 7. HK.VFX —— 轻量粒子池（电火花 / 爱心 / 水花 / 金点 / 飘叶）
  // ---------------------------------------------------------------------------
  function buildVFX(cfg) {
    var T = cfg.THREE, scene = cfg.scene;
    var pool = [];
    var geoms = {
      spark: new T.BoxGeometry(0.014, 0.014, 0.11),
      heart: new T.SphereGeometry(0.036, 8, 6),
      splash: new T.SphereGeometry(0.028, 6, 5),
      gold: new T.OctahedronGeometry(0.025, 0),
      // 起飞/落地用的羽毛片与细尘：羽毛是窄扁片，落地时慢慢打着旋儿飘
      feather: new T.BoxGeometry(0.012, 0.0025, 0.040),
      dust: new T.SphereGeometry(0.013, 6, 4),
    };
    var mats = {
      spark: new T.MeshBasicMaterial({ color: 0xffe84a }),
      heart: new T.MeshBasicMaterial({ color: 0xff6b8b }),
      splash: new T.MeshBasicMaterial({ color: 0xdff6ff, transparent: true, opacity: 0.85 }),
      gold: new T.MeshBasicMaterial({ color: 0xffe27a, transparent: true, opacity: 0.92 }),
      feather: new T.MeshBasicMaterial({ color: 0xb08b63, transparent: true, opacity: 0.95, side: T.DoubleSide }),
      dust: new T.MeshBasicMaterial({ color: 0xf3e9d6, transparent: true, opacity: 0.30 }),
    };
    var owner = cfg.parent || scene;

    function spawn(geo, mat, x, y, z, vx, vy, vz, life, grav) {
      var m = new T.Mesh(geo, mat);
      m.position.set(x, y, z);
      owner.add(m);
      pool.push({ m: m, vx: vx, vy: vy, vz: vz, life: life, maxLife: life, grav: grav });
    }
    function each(n, fn) { for (var i = 0; i < n; i++) fn(i); }

    var api = {
      /** 通用：一次性爆散 n 个粒子 */
      burst: function (kind, x, y, z, n, speed, up, life) {
        var a0 = Math.random() * TAU;
        for (var i = 0; i < n; i++) {
          var a = a0 + (i / n) * TAU + Math.random() * 0.4;
          var sp = speed * (0.6 + Math.random() * 0.8);
          spawn(geoms[kind], mats[kind], x, y, z, Math.cos(a) * sp, up * (0.7 + Math.random() * 0.6), Math.sin(a) * sp, life, 7.5);
        }
      },
      spawnElectricSparks: function (x, y, z, n) {
        n = n || 14;
        each(n, function () {
          var a = Math.random() * TAU, sp = 1.2 + Math.random() * 2.2;
          spawn(geoms.spark, mats.spark, x, y, z, Math.cos(a) * sp, 0.8 + Math.random() * 1.8, Math.sin(a) * sp, 0.45 + Math.random() * 0.25, 7.5);
        });
      },
      spawnGoldSparkles: function (x, y, z, n) {
        n = n || 10;
        each(n, function (i) {
          var a = (i / n) * TAU + Math.random() * 0.5, r = 0.14 + Math.random() * 0.18;
          spawn(geoms.gold, mats.gold, x + Math.cos(a) * r, y + Math.random() * 0.12, z + Math.sin(a) * r,
            Math.cos(a) * 0.16, 0.55 + Math.random() * 0.4, Math.sin(a) * 0.16, 1.25, 0.12);
        });
      },
      spawnHearts: function (x, y, z, n) {
        n = n || 5;
        each(n, function (i) {
          spawn(geoms.heart, mats.heart, x + (Math.random() - 0.5) * 0.22, y + 0.1 + i * 0.05, z + (Math.random() - 0.5) * 0.22,
            (Math.random() - 0.5) * 0.25, 0.65 + Math.random() * 0.35, (Math.random() - 0.5) * 0.25, 1.15, -0.15);
        });
      },
      spawnSplash: function (x, y, z, n, scale) {
        n = n || 10;
        var sc = scale || 1;
        each(n, function () {
          var a = Math.random() * TAU, sp = (0.6 + Math.random() * 1.4) * sc;
          spawn(geoms.splash, mats.splash, x, y + 0.03, z, Math.cos(a) * sp, (1.2 + Math.random() * 1.4) * sc, Math.sin(a) * sp, 0.55 + Math.random() * 0.25, 6.8);
        });
      },
      /** 起飞/落地：蓬起的细羽片（轻重力、慢慢打旋落下）+ 一点尘。用来遮住「收腿」那一下 */
      spawnFeatherPuff: function (x, y, z, n, scale) {
        n = n || 5;
        var sc = scale || 1;
        each(n, function () {
          var a = Math.random() * TAU, sp = (0.16 + Math.random() * 0.28) * sc;
          spawn(geoms.feather, mats.feather, x + (Math.random() - 0.5) * 0.05, y, z + (Math.random() - 0.5) * 0.05,
            Math.cos(a) * sp, (0.28 + Math.random() * 0.30) * sc, Math.sin(a) * sp, 0.85 + Math.random() * 0.5, 0.55);
        });
        api.spawnDustPuff(x, y, z, Math.max(2, Math.round(n * 0.6)), sc);
      },
      /** 细尘：贴地/贴线的一小团白雾，瞬间散开 */
      spawnDustPuff: function (x, y, z, n, scale) {
        n = n || 3;
        var sc = scale || 1;
        each(n, function () {
          var a = Math.random() * TAU, sp = (0.10 + Math.random() * 0.22) * sc;
          spawn(geoms.dust, mats.dust, x, y + 0.01, z, Math.cos(a) * sp, (0.16 + Math.random() * 0.22) * sc, Math.sin(a) * sp, 0.34 + Math.random() * 0.18, 1.2);
        });
      },
      /** 每帧推进；宿主把它塞进自己的 animators 即可 */
      update: function (dt) {
        for (var i = pool.length - 1; i >= 0; i--) {
          var p = pool[i];
          p.life -= dt;
          if (p.life <= 0) { owner.remove(p.m); pool.splice(i, 1); continue; }
          p.vy -= p.grav * dt;
          p.m.position.x += p.vx * dt;
          p.m.position.y += p.vy * dt;
          p.m.position.z += p.vz * dt;
          p.m.scale.setScalar(Math.max(0.01, p.life / p.maxLife));
        }
      },
      get count() { return pool.length; },
      clear: function () { while (pool.length) owner.remove(pool.pop().m); },
    };
    return api;
  }

  HK.VFX = { build: buildVFX };

  // ---------------------------------------------------------------------------
  // 8. HK.Toast —— 统一吐司
  // ---------------------------------------------------------------------------
  function createToast(el, defaultMs) {
    var timer = null;
    var ms0 = defaultMs || 2800;
    return {
      el: el,
      show: function (msg, ms) {
        if (!el || !msg) return;
        el.textContent = msg;
        el.classList.add('show');
        if (timer) clearTimeout(timer);
        timer = setTimeout(function () { el.classList.remove('show'); }, ms || ms0);
      },
    };
  }
  HK.Toast = { create: createToast };

  // ---------------------------------------------------------------------------
  // 9. HK.Guard —— 单资产故障隔离
  // ---------------------------------------------------------------------------
  /**
   * 把每个动画步进包进 try/catch：某只动物抛错只停它自己，不会让整帧渲染中断。
   * @param cfg { onFault(label, err, all) }
   */
  function createGuard(cfg) {
    cfg = cfg || {};
    var faults = [];
    var api = {
      faults: faults,
      run: function (label, fn) {
        try { fn(); return true; }
        catch (err) {
          var rec = null;
          for (var i = 0; i < faults.length; i++) if (faults[i].label === label) { rec = faults[i]; break; }
          if (!rec) {
            rec = { label: label, count: 0, first: String((err && err.stack) || err).slice(0, 800) };
            faults.push(rec);
            if (cfg.onFault) cfg.onFault(label, err, faults);
            else console.error('[HK.Guard] 「' + label + '」抛错（已隔离）：', err);
          }
          rec.count++;
          return false;
        }
      },
      /** 批量包一层：animators 数组 → 每帧顺序执行并隔离 */
      runAll: function (list, arg) {
        for (var i = 0; i < list.length; i++) {
          (function (idx) { api.run('animator#' + idx, function () { list[idx](arg); }); })(i);
        }
      },
      hasFaults: function () { return faults.length > 0; },
      summary: function () {
        return faults.map(function (f) { return f.label + ' × ' + f.count; }).join(' | ');
      },
      clear: function () { faults.length = 0; },
    };
    return api;
  }
  HK.Guard = { create: createGuard };

  // ---------------------------------------------------------------------------
  // 10. HK.Face —— 朝向（模型局部前向轴 → 世界 yaw）+ 背向运动审计
  // ---------------------------------------------------------------------------
  // 为什么需要这一层：
  //   工坊里的动物模型前向轴并不统一 —— 绝大多数是 +Z（放样从尾到头沿 z 递增），
  //   三花/橘猫却是 +X（脊椎沿 x 放样，尾巴挂 -x）。于是每个调用点都得手写一次
  //   「(dx,dz) → root.rotation.y」的换算，写反就变成**倒着走**（猫就是 π/2-a 写成了 a-π/2）。
  //   这里把换算收敛成唯一实现：只要声明前向轴，任何方向都只有一种 yaw 写法。
  //
  // 约定：yaw 的世界前向是 (sin yaw, cos yaw)，即 yaw=0 朝 +Z（与 atan2(dx,dz) 同一套）。
  var FACING = {
    z:  { name: '+Z', f: [0, 1] },
    x:  { name: '+X', f: [1, 0] },
    '-z': { name: '-Z', f: [0, -1] },
    '-x': { name: '-X', f: [-1, 0] },
  };
  // yaw = a + offset(axis)，a = atan2(dx, dz)
  var FACING_OFFSET = { z: 0, x: -Math.PI / 2, '-z': Math.PI, '-x': Math.PI / 2 };

  function faceAxis(axis) { return FACING[axis] ? axis : 'z'; }

  /** 目标方向 → 该模型前向轴下应有的 rotation.y */
  function yawForDir(dx, dz, axis) {
    var a = Math.atan2(dx, dz);
    return a + (FACING_OFFSET[faceAxis(axis)] || 0);
  }

  /** rotation.y → 该模型的世界前向（单位向量，x/z） */
  function dirOf(yaw, axis) {
    var f = FACING[faceAxis(axis)].f;
    var c = Math.cos(yaw), s = Math.sin(yaw);
    // R_y(yaw)：局部 (x,z) -> (x*c + z*s, -x*s + z*c)
    return { x: f[0] * c + f[1] * s, z: -f[0] * s + f[1] * c };
  }

  /** 夹角包裹到 (-π, π] */
  function wrapAngle(a) {
    a = (a + Math.PI) % TAU;
    if (a < 0) a += TAU;
    return a - Math.PI;
  }

  /**
   * 按比例系数插值（k ∈ [0,1]，调用方自己乘 dt）。
   * ⚠️ k 是**增益**不是**限速**：k=0.15 时剩余 180° 的第一帧就是 0.47 rad —— 那就是硬切。
   * 朝向一律用 turnYaw；这里只留给「已经算好混合权重」的场合（landBlend 之类）。
   */
  function alignYaw(cur, target, k) {
    return cur + wrapAngle(target - cur) * clamp(k, 0, 1);
  }

  /**
   * 真·限速转向：**每帧转角上限 = rate·dt**（rate 单位 rad/s）。
   * 为什么必须这样：alignYaw(cur,tgt,dt*rate) 是比例控制器，转角正比于**剩余角度**，
   * 剩余 3 rad 时一帧就转 0.45 rad（≈27°），画面上就是「瞬间拧头」。限速后不管剩多少，
   * 一帧最多 rate·dt —— 60fps、rate=9 时 0.15 rad，肉眼是连续转身。
   * 大角度段是匀速（转到接近目标时指数收尾），所以既不会冲过头也不会顿。
   * @param {number} rate 角速度 rad/s（60fps 下每帧 = rate/60，门禁阈值 0.25 ⇒ 上限约 15）
   */
  function turnYaw(cur, target, rate, dt) {
    rate = Math.max(0, rate || 0);
    dt = Math.max(0, dt || 0);
    if (!(rate > 0) || !(dt > 0)) return wrapAngle(cur);
    const d = wrapAngle(target - cur);
    let step = d * (1 - Math.exp(-rate * dt));
    const cap = rate * dt;                       // 真限速：这一步不许超过 cap
    if (step > cap) step = cap; else if (step < -cap) step = -cap;
    return wrapAngle(cur + step);
  }

  /**
   * 前向 × 位移 的点积（两者都会归一化；位移为 0 返回 0）。
   * >0 面朝运动方向；<0 就是「倒着走/倒着飞」。
   */
  function forwardDot(yaw, dx, dz, axis) {
    var len = Math.hypot(dx, dz);
    if (len < 1e-9) return 0;
    var f = dirOf(yaw, axis);
    return (f.x * dx + f.z * dz) / len;
  }

  /**
   * 背向运动审计器（纯数值，可在 Node 里单测）。
   * 逐帧喂 (id, 世界 x/z, rotation.y, 轴)，内部按 id 记上次采样。
   * 判据：横向速度 ≥ minSpeed 且 前向·位移 < backDot → 记一次 backward（真·倒行）；
   *       < sideDot → 记一次 sideways（横着走，只是不好看，不算倒行）。
   */
  function createFacingAudit(cfg) {
    cfg = cfg || {};
    var minSpeed = cfg.minSpeed === undefined ? 0.10 : cfg.minSpeed;
    var maxSpeed = cfg.maxSpeed === undefined ? 8.0 : cfg.maxSpeed;
    var backDot = cfg.backDot === undefined ? -0.35 : cfg.backDot;
    var sideDot = cfg.sideDot === undefined ? 0.35 : cfg.sideDot;
    var maxRec = cfg.maxRecords === undefined ? 400 : cfg.maxRecords;
    var mem = {}, violations = [], stats = { samples: 0, moving: 0, teleports: 0, backward: 0, sideways: 0, worstDot: 1 };

    function sample(id, x, z, yaw, axis, dt) {
      var prev = mem[id];
      mem[id] = { x: x, z: z, yaw: yaw, axis: axis };
      if (!prev || !(dt > 0)) return null;
      var dx = x - prev.x, dz = z - prev.z;
      var speed = Math.hypot(dx, dz) / dt;
      stats.samples++;
      if (speed < minSpeed) return null;
      // 瞬移（上岸/进笼/落桩这种脚本硬切）不是行走，不参与朝向判定
      if (speed > maxSpeed) { stats.teleports++; return null; }
      stats.moving++;
      var dot = forwardDot(yaw, dx, dz, axis);
      if (dot < stats.worstDot) stats.worstDot = dot;
      var out = { id: id, dot: dot, speed: speed, angleDeg: Math.acos(clamp(dot, -1, 1)) * 180 / Math.PI, at: stats.moving };
      if (dot < backDot) {
        stats.backward++;
        if (violations.length < maxRec) { out.kind = 'backward'; violations.push(out); }
        return out;
      }
      if (dot < sideDot) {
        stats.sideways++;
        if (violations.length < maxRec) { out.kind = 'sideways'; violations.push(out); }
        return out;
      }
      return null;
    }
    return {
      violations: violations,
      stats: stats,
      minSpeed: minSpeed,
      sample: sample,
      /** 每个 id 的 backward / sideways 计数，验收用 */
      byId: function () {
        var m = {};
        for (var i = 0; i < violations.length; i++) {
          var v = violations[i];
          if (!m[v.id]) m[v.id] = { id: v.id, backward: 0, sideways: 0, worstDot: 1 };
          m[v.id][v.kind]++;
          if (v.dot < m[v.id].worstDot) m[v.id].worstDot = v.dot;
        }
        return m;
      },
      reset: function () { mem = {}; violations.length = 0; stats.samples = stats.moving = stats.teleports = stats.backward = stats.sideways = 0; stats.worstDot = 1; },
      /**
       * 丢掉某个 id 的记忆。用于「实体隐藏 → 再出现」：
       * 隐藏期间位置没被采样，再出现那一帧会被算成一次横跨全场的位移，
       * 速度刚好卡在 teleport 阈值以下时就变成一条假的「倒行」。
       */
      forget: function (id) { delete mem[id]; },
    };
  }

  HK.Face = {
    AXES: FACING,
    axis: faceAxis,
    yawForDir: yawForDir,
    dirOf: dirOf,
    wrapAngle: wrapAngle,
    alignYaw: alignYaw,
    turnYaw: turnYaw,
    forwardDot: forwardDot,
    createAudit: createFacingAudit,
  };

  // ---------------------------------------------------------------------------
  // 11. HK.Motion —— 「动了才算移动」：位移停滞看门狗
  // ---------------------------------------------------------------------------
  // 为什么需要这一层：
  //   每个物种的动作机都是「随机挑一个动作 → 播放 N 秒」。走路/小跑/潜行这类动作里含
  //   高频的腿脚循环，可是**身体到底有没有位移**是另一套代码决定的：目标点到了、被同伴
  //   顶住、贴墙滑不动、转身闸门还没放开……任何一条都会让动物原地踩踏步。
  //   这类「移动动画 + 零位移」在画面上比任何穿模都显眼，而且每个物种各写一遍必然写歪。
  //   这里把它收敛成一个纯数值看门狗：调用方每帧喂 (id, x, z, dt, {want, grace})，
  //   它只回答三件事 —— 当前速度、已经原地磨了多久、是否该中止这个位移动作。
  //   want=false（当前动作不是位移动作）会立刻清零，所以只统计「声称在自己走」的时间。
  // ---------------------------------------------------------------------------
  function createStallWatch(cfg) {
    cfg = cfg || {};
    var defGrace = cfg.grace === undefined ? 0.55 : cfg.grace;
    var defMinSpeed = cfg.minSpeed === undefined ? 0.045 : cfg.minSpeed;
    var maxEpisodes = cfg.maxEpisodes === undefined ? 200 : cfg.maxEpisodes;
    var mem = {}, episodes = [];
    var stats = { samples: 0, checks: 0, stalls: 0, episodes: 0, worst: 0, byId: {}, maxSpeed: 0, maxSpeedId: null, maxSpeedById: {} };

    function rec(id) {
      var r = mem[id];
      if (!r) r = mem[id] = { x: 0, z: 0, t: 0, stalled: false, seen: false };
      return r;
    }

    /**
     * @param {string} id  实体 id（群体会用 id#1 区分成员）
     * @param {number} x   当前世界 x
     * @param {number} z   当前世界 z
     * @param {number} dt  帧间隔（秒）
     * @param {object} [opts] {want:boolean, grace:number, minSpeed:number}
     * @returns {{speed:number, stallT:number, stalled:boolean, justStalled:boolean}}
     */
    function sample(id, x, z, dt, opts) {
      opts = opts || {};
      var r = rec(id);
      var speed = 0;
      if (r.seen && dt > 0) {
        speed = Math.hypot(x - r.x, z - r.z) / dt;
        stats.samples++;
        // 每实体单帧最大位移速度：真瞬移会在这里出现几十上百 m/s。
        // 用**应用自己的 dt** 算，所以不受外部采样脚本漏帧影响（外部脚本的 dt 会把「漏了 6 帧」
        // 误报成一次 50m/s 的瞬移，这个坑踩过）。
        if (speed > stats.maxSpeed) { stats.maxSpeed = speed; stats.maxSpeedId = id; }
        var prevMax = stats.maxSpeedById[id];
        if (prevMax === undefined || speed > prevMax) stats.maxSpeedById[id] = speed;
      }
      r.x = x; r.z = z; r.seen = true;
      if (!(dt > 0)) return { speed: 0, stallT: r.t, stalled: r.stalled, justStalled: false };

      if (!opts.want) {
        r.t = 0; r.stalled = false;
        return { speed: speed, stallT: 0, stalled: false, justStalled: false };
      }

      var grace = opts.grace === undefined ? defGrace : opts.grace;
      var minSpeed = opts.minSpeed === undefined ? defMinSpeed : opts.minSpeed;
      stats.checks++;

      if (speed >= minSpeed) {
        r.t = 0; r.stalled = false;
        return { speed: speed, stallT: 0, stalled: false, justStalled: false };
      }

      r.t += dt;
      var was = r.stalled;
      r.stalled = r.t >= grace;
      if (r.stalled && !was) {
        stats.stalls++;
        if (r.t > stats.worst) stats.worst = r.t;
        var b = stats.byId[id] || (stats.byId[id] = { id: id, count: 0, worst: 0 });
        b.count++; if (r.t > b.worst) b.worst = r.t;
        if (episodes.length < maxEpisodes) episodes.push({ id: id, stallT: r.t, grace: grace, speed: speed, at: stats.stalls });
      }
      return { speed: speed, stallT: r.t, stalled: r.stalled, justStalled: r.stalled && !was };
    }

    return {
      sample: sample,
      stats: stats,
      episodes: episodes,
      /** 手动清零单个 id（比如动物被脚本瞬移到别处，不该算进停滞） */
      forget: function (id) { delete mem[id]; },
      reset: function () {
        mem = {}; episodes.length = 0;
        stats.samples = stats.checks = stats.stalls = stats.episodes = 0; stats.worst = 0; stats.byId = {};
        stats.maxSpeed = 0; stats.maxSpeedId = null; stats.maxSpeedById = {};
      },
    };
  }

  // ---------------------------------------------------------------------------
  // 12. HK.Motion —— 盘旋轨迹：「沿当前朝向起飞、绕一圈、落回原地」
  // ---------------------------------------------------------------------------
  // 为什么需要这一层：
  //   会飞的动物一旦「起飞」，最容易写歪的就是朝向 —— 轨迹常被写死在世界上
  //   （位移永远先朝 +X），于是不管它朝哪站，起飞那一帧都会**瞬间转身**、每次绕同一条固定轨道。
  //   把轨迹放进「朝向相对坐标系」里就自然不会写歪：
  //     前向 F = (sin yaw, cos yaw)，右向 R = (cos yaw, -sin yaw)
  //     P(fu) = P0 + R·(1-cosθ)·osg + F·sinθ,  θ = 2π·s(fu)
  //   性质（单测逐条验过）：
  //     ① P(0) = P(1) = P0 —— 起飞点就是落回点；
  //     ② 切线 = F·cosθ + R·sinθ·osg，θ=0 与 θ=2π 两处都恰好等于 F
  //        —— 起飞第一帧、落地最后一帧的朝向都等于起飞前的朝向，零甩头，任意 yaw 成立；
  //     ③ s 用两端零斜率的缓动 → 起跳与落地两端水平速度归零，不需要「刹车瞬移」；
  //     ④ osg=±1 只决定左绕还是右绕，不影响①② —— 所以可以交替盘旋。
  function createOrbit(cfg) {
    cfg = cfg || {};
    var R = cfg.radius === undefined ? 2.0 : cfg.radius;
    var N = Math.max(4, cfg.samples === undefined ? 120 : cfg.samples);
    var ease = cfg.ease === undefined ? 0.14 : cfg.ease;
    var TAUc = Math.PI * 2;
    function smooth01(x) { var c = x < 0 ? 0 : x > 1 ? 1 : x; return c * c * (3 - 2 * c); }
    // s(fu)：速度包络两端为 0 的归一化积分（先缓入、中段匀、再缓出）
    var tbl = new Array(N + 1), prev = 0, tot = 0, i;
    for (i = 0; i <= N; i++) {
      var fu = i / N;
      var w = smooth01(fu / ease) * smooth01((1 - fu) / ease);
      if (i > 0) tot += (w + prev) * 0.5 / N;
      prev = w; tbl[i] = tot;
    }
    tot = tot || 1;
    for (i = 0; i <= N; i++) tbl[i] /= tot;
    function sOf(fu) {
      var x = (fu < 0 ? 0 : fu > 1 ? 1 : fu) * N;
      var k = Math.min(N - 1, Math.floor(x)), f = x - k;
      return tbl[k] * (1 - f) + tbl[k + 1] * f;
    }
    function osgOf(osg) { return osg < 0 ? -1 : 1; }
    function point(fu, x, z, yaw, osg, out) {
      var th = TAUc * sOf(fu), cosT = Math.cos(th), sinT = Math.sin(th), o = osgOf(osg);
      var offF = R * sinT, offR = R * (1 - cosT) * o;
      out = out || {};
      out.x = x + Math.sin(yaw) * offF + Math.cos(yaw) * offR;
      out.z = z + Math.cos(yaw) * offF - Math.sin(yaw) * offR;
      out.theta = th;
      return out;
    }
    function tangentYaw(fu, yaw, osg) {
      var th = TAUc * sOf(fu), o = osgOf(osg);
      var cosT = Math.cos(th), sinT = Math.sin(th);
      var t = Math.atan2(Math.sin(yaw) * cosT + Math.cos(yaw) * sinT * o,
                         Math.cos(yaw) * cosT - Math.sin(yaw) * sinT * o);
      // 归到 yaw 附近：方向等价，但**数值连续**（不然 rotation.y 会从 6.06 跳到 -0.22）
      var d = t - yaw;
      d -= TAUc * Math.floor(d / TAUc + 0.5);
      return yaw + d;
    }
    return { radius: R, ease: ease, s: sOf, point: point, tangentYaw: tangentYaw };
  }

  // ---------------------------------------------------------------------------
  // 13. HK.Motion —— 群体脱同步（「三只麻雀同时起飞、同时拍翅」的通用解）
  // ---------------------------------------------------------------------------
  // 为什么需要这一层：
  //   凡是「N 个成员各自跑一套动作状态机」的群居动物，只要计时器/相位是同一套常数，
  //   画面上就一定是**同一个动作、同一拍**：三只麻雀一起起飞、一起落线、一起抖毛，
  //   蝴蝶四只同频扇翅。这类同步不是某个物种写错了，而是「每个成员各自写一遍随机」必然的结局 ——
  //   随机数各抽各的，但抽的**时刻**相同，看上去就是整齐划一（人眼对同步极度敏感）。
  //   这里把「成员的随机时刻」本身也群化成一条规则：
  //     ① phase(i)：动画相位按金比例铺开，永不重合（同一频率也不会同步呼吸/扇翅）；
  //     ② freqK(i)：频率 ±14% 抖动（同相位错开后仍有呼吸感差异）；
  //     ③ claim(i, now)：**群令牌** —— 同一时刻只允许一个成员换动作，且两次换动作至少隔 gap 秒；
  //        于是就算 N 个成员的计时器同时到点，也会被摊成间隔 > gap 的先后顺序；
  //     ④ commit(i, now, act, hold)：登记这次换动作，并给成员一个随机的下一次到点时间；
  //     ⑤ stagger(spread, minStep)：群体事件（一起出发/一起进场）的延迟表，**乱序**分配，
  //        不同场次顺序也不同（不会永远 1 号先飞）。
  //   纯数值层：不含任何 THREE / DOM 依赖，可以直接单测。
  function hash01(n) {
    var x = Math.sin(n * 12.9898) * 43758.5453;
    return x - Math.floor(x);
  }

  function createGroupDesync(cfg) {
    cfg = cfg || {};
    var count = Math.max(1, cfg.count | 0);
    var seed = cfg.seed === undefined ? 1 : cfg.seed;
    var gap = cfg.gap === undefined ? 0.42 : cfg.gap;
    var rng = typeof cfg.rng === 'function' ? cfg.rng : Math.random;
    var GS = 0.6180339887;
    var basePh = hash01(seed * 7.13);   // 整群共用一个相位原点，成员之间只差金比例步长
    var mem = [], lastAnyAt = -1e9, lastAnyAct = null, lastAnyIdx = -1;
    var stats = { claims: 0, blocked: 0, commits: 0, picks: 0, sameTime: 0 };

    for (var i = 0; i < count; i++) {
      var h1 = hash01(seed * 7.13 + i * 1.6180339887);
      var h2 = hash01(seed * 3.77 + i * 2.4142135623);
      var h3 = hash01(seed * 5.31 + i * 0.7320508076);
      mem.push({
        phase: (basePh + i * GS) % 1,       // 动画相位：金比例铺开（同一 group 内两两不重合）
        freqK: 0.86 + h2 * 0.28,           // 频率抖动 0.86 ~ 1.14
        wseed: h3 * 97.3,
        nextAt: 0,
        act: null,
        firstAt: 0.30 + h1 * 2.20,         // 首次决策也错开，别让 t≈0 时整群一起换动作
      });
    }

    function phase(i) { return mem[i].phase; }
    /** 直接喂给 sin/cos 的相位偏移：wave(i, 2πf) 就是频率 f 下的成员偏移 */
    function wave(i, freq) { return mem[i].phase * freq; }
    function freqK(i) { return mem[i].freqK; }
    function wseed(i) { return mem[i].wseed; }
    function jitter(i) { return mem[i].freqK * 2 - 2; }   // 约 -0.28 .. +0.28

    /** 群令牌：这次允许成员 i 换动作吗？（不登记，需再 commit） */
    function claim(i, now) {
      var m = mem[i];
      if (!m) return false;
      if (now < m.firstAt) { stats.blocked++; return false; }
      if (now < m.nextAt) { stats.blocked++; return false; }
      if (now < lastAnyAt + gap) { stats.blocked++; return false; }
      stats.claims++;
      return true;
    }

    /** 登记一次换动作：写动作名 + 给下一次到点时间（hold=[min,max] 秒，随机） */
    function commit(i, now, act, hold) {
      var m = mem[i];
      if (!m) return;
      var hr = hold || [2.2, 5.0];
      var h = hr[0] + rng() * Math.max(0, hr[1] - hr[0]);
      if (m.act !== null && now - m.nextAt < 1e-6) stats.sameTime++;
      m.act = act === undefined ? null : act;
      m.nextAt = now + h;
      lastAnyAt = now; lastAnyAct = m.act; lastAnyIdx = i;
      stats.commits++;
    }

    /** 只有真的抢到令牌才返回 true —— 调用方据此决定「这一帧换不换动作」 */
    function trySwitch(i, now, hold) {
      if (!claim(i, now)) return false;
      commit(i, now, null, hold);
      return true;
    }

    /** 从池子里挑一个动作，尽量避开「群里上一次用过的那个」 */
    function pick(i, pool) {
      if (!pool || !pool.length) return null;
      stats.picks++;
      var cand = pool;
      if (pool.length > 1 && lastAnyAct !== null) {
        var f = [];
        for (var k = 0; k < pool.length; k++) if (pool[k] !== lastAnyAct) f.push(pool[k]);
        if (f.length) cand = f;
      }
      var j = Math.floor(rng() * cand.length);
      if (j >= cand.length) j = cand.length - 1;
      return cand[j];
    }

    /** 群体事件错峰：成员顺序打乱后按 spread 摊开，每个再抖动 +0~0.7 步长。
     *  salt 换一个值就是「另一场」—— 同一场里所有成员必须传同一个 salt 才会得到同一张表。 */
    function stagger(spread, minStep, salt) {
      var ord = [], out = new Array(count), k;
      var sd = seed + (salt || 0) * 1.7137;
      for (k = 0; k < count; k++) ord.push(k);
      for (k = count - 1; k > 0; k--) {
        var j = Math.floor(hash01(sd * 11.37 + k * 7.71) * (k + 1));
        var tmp = ord[k]; ord[k] = ord[j]; ord[j] = tmp;
      }
      var step = Math.max(minStep === undefined ? 0 : minStep, (spread || 0) / count);
      for (k = 0; k < count; k++) {
        out[ord[k]] = k * step + hash01(sd * 3.19 + ord[k] * 9.07) * step * 0.7;
      }
      return out;
    }

    return {
      count: count, gap: gap, stats: stats,
      phase: phase, wave: wave, freqK: freqK, wseed: wseed, jitter: jitter,
      claim: claim, commit: commit, trySwitch: trySwitch, pick: pick, stagger: stagger,
      lastAct: function () { return lastAnyAct; },
      lastIdx: function () { return lastAnyIdx; },
      reset: function () {
        lastAnyAt = -1e9; lastAnyAct = null; lastAnyIdx = -1;
        stats.claims = stats.blocked = stats.commits = stats.picks = stats.sameTime = 0;
        for (var k = 0; k < mem.length; k++) { mem[k].nextAt = 0; mem[k].act = null; }
      },
    };
  }

  /** 点是否在多边形内（偶奇射线法）。落点禁区（池塘/水洼）判定用，避免动物把目标点选进水里 */
  function insidePoly(x, z, poly) {
    if (!poly || poly.length < 3) return false;
    var inside = false;
    for (var i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      var xi = poly[i][0], zi = poly[i][1], xj = poly[j][0], zj = poly[j][1];
      if (((zi > z) !== (zj > z)) && (x < (xj - xi) * (z - zi) / ((zj - zi) || 1e-9) + xi)) inside = !inside;
    }
    return inside;
  }

  HK.Motion = {
    createStallWatch: createStallWatch,
    createOrbit: createOrbit,
    createGroupDesync: createGroupDesync,
    insidePoly: insidePoly,
    hash01: hash01,
  };

  // ---------------------------------------------------------------------------
  // 版本
  // ---------------------------------------------------------------------------
  HK.version = '1.4.0';
  HK.builtAt = '__BUILD_STAMP__';

  root.HK = HK;
  if (typeof module !== 'undefined' && module.exports) module.exports = HK;
})(typeof window !== 'undefined' ? window : globalThis);

/* ========== /src/kit/hikari-core.js ========== */
/* ========== src/animals/_ctx.js ========== */
'use strict';
/* ============================================================================
 * shared/animals/_ctx.js —— 动物模块的场景上下文（第二轮：单一来源）
 * ----------------------------------------------------------------------------
 * 为什么需要它：
 *   物种模块原先闭包引用"试验台"的全局（scene / EnvState / poolY / REED_PERCHES …）。
 *   主场景里这些名字要么不存在，要么含义不同，所以模块没法直接复用。
 *   把场景数据收进一个显式上下文后，谁提供、提供什么，一目了然；
 *   缺一个就抛错并列出缺哪个，而不是让某个物种"看起来没加载"。
 *
 * 装载顺序：本文件必须是第一个脚本（任何场景数据登记之前）。
 *
 * 使用方式（接入方）：
 *   HKAnimalCtx.reg({ scene, EnvState, animators, ... });          // 普通值：按引用登记
 *   Object.defineProperty(HKAnimalCtx.data, 'poolY', {               // 可变标量：登记访问器
 *     get: () => poolY, set: (v) => { poolY = v; }, configurable: true });
 *
 * 使用方式（物种模块，由 _tools/ctxify.mjs 自动生成）：
 *   HKAnimalCtx.require(['scene', 'EnvState'], 'duck.js');           // 装载期契约检查
 *   var __a = (function (ctx, scene, EnvState) { …原正文… return { buildX }; })(
 *     HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState);
 *   Object.assign(globalThis, __a);
 * ========================================================================== */
(function (root) {
  'use strict';

  var Ctx = root.HKAnimalCtx || {};

  // 契约：物种模块允许向接入方索取的场景符号（纯工具 TAU/V/clamp/mix 不在此列，它们到处都有）
  Ctx.SYMBOLS = [
    'scene', 'stage', 'sceneMap', 'EnvState', 'WorldState', 'animators', 'StudioVFX', 'showToast',
    'createDeparture', 'isHarshWeather', 'isShelterEnv', 'groundYAt',
    'dynamicAgents', 'wireCurve', 'globalNightK',
    'poolY', 'lowWaterMode', 'water', 'groupToken',
    'createSparrowModel', 'createFishSchool',
  ];

  Ctx.data = Ctx.data || {};

  /**
   * 取场景锚点（物种模块唯一允许的空间定位方式）。
   *   var PERCH = ctx.anchor('pond.perch', 'kingfisher.js');
   * 缺名字**立刻抛错**并列出本场景提供了哪些 —— 绝不返回默认值。
   * 为什么不做默认值：默认值 = 动物悄悄站在错误的地方，这种错最难发现。
   */
  Ctx.data.anchor = function (name, who) {
    var m = Ctx.data.sceneMap;
    if (!m) {
      throw new Error('[' + (who || '物种模块') + '] 场景没有登记 sceneMap'
        + '（接入方必须先 HKAnimalCtx.reg({ sceneMap: ... })）');
    }
    return m.anchor(name, who);
  };
  /** 舞台根：所有动物的父节点。舞台一挪，动物全部跟走（物理跟随，不靠自觉） */
  Object.defineProperty(Ctx.data, 'animalRoot', {
    get: function () { return Ctx.data.stage || Ctx.data.scene; },
    configurable: true, enumerable: true,
  });

  // ---------------------------------------------------------------------------
  // 水域契约（ctx.water）：地图侧实现，动物侧只读。
  // 为什么水位/水域边界不写在动物里：这是**地图属性**。写进动物就等于把同一片水
  // 在 N 个物种里各抄一份，且场地一改（涨水、换水体）动物全错。所以动物只问、不存数。
  //
  //   water.home                { x, z }            这片水的家点（取随机目标的中心）
  //   water.spawn(i)            -> [x, z]           第 i 个成员的出生点
  //   water.shore(i)            -> [x, z]           第 i 个成员的上岸目标点
  //   water.sleep(i)            -> [x, z]           第 i 个成员的睡觉点
  //   water.surfaceY(x, z)      -> number           该点水面高度（动态：涨落水/潮汐）
  //   water.isWater(x, z)       -> boolean          该点是不是水（决定走水面分支还是岸上分支）
  //   water.isLowWater(x, z)    -> boolean          该点是否已枯到「只能走、不能游」（按水深推导）
  //   water.floatY(x, z)        -> number           浮在水面时动物根节点的高度
  //   water.landY(x, z)         -> number           站在岸/滩上时动物根节点的高度（含岸线过渡）
  //   water.clampWater(x, z)    -> [x, z]           拉回水域内最近点
  //   water.spawnSwimRipple(x, z, s) -> void      在该点发射一道一次性涟漪（游动/划水的可见痕迹）
  //   water.clampLand(x, z)     -> [x, z]           拉回岸上可行走范围
  //   water.pickTarget(rng)     -> [x, z]           水域内随机一点（避让由动物自己做）
  // ---------------------------------------------------------------------------
  Ctx.WATER_API = ['home', 'spawn', 'shore', 'sleep', 'surfaceY', 'isWater', 'isLowWater',
    'floatY', 'landY', 'clampWater', 'clampLand', 'pickTarget', 'spawnSwimRipple'];

  Ctx.data = Ctx.data || {};

  /** 登记场景符号；值为 undefined 的会被忽略（避免把"还没定义"盖成坑） */
  Ctx.reg = function (map) {
    for (var k in map) {
      if (Object.prototype.hasOwnProperty.call(map, k) && map[k] !== undefined) Ctx.data[k] = map[k];
    }
    return Ctx.data;
  };

  /** 还差哪些符号 */
  Ctx.missing = function (names) {
    var list = names || Ctx.SYMBOLS;
    var out = [];
    for (var i = 0; i < list.length; i++) if (Ctx.data[list[i]] === undefined) out.push(list[i]);
    return out;
  };

  /** 装载期契约检查：缺任何一个就立刻抛错，错误信息里写清是谁、缺什么 */
  Ctx.require = function (names, who) {
    var miss = Ctx.missing(names);
    if (miss.length) {
      throw new Error('[' + (who || '动物模块') + '] 场景上下文缺少符号：' + miss.join(', ')
        + '（接入方必须在装载物种模块之前调用 HKAnimalCtx.reg({...})）');
    }
    return true;
  };

  root.HKAnimalCtx = Ctx;
})(typeof window !== 'undefined' ? window : globalThis);

/* ========== /src/animals/_ctx.js ========== */
/* ========== src/shell/scene-map.js ========== */
/* ============================================================================
 * app/scene-map.js —— 场景清单：**所有空间定位的唯一来源**
 * ----------------------------------------------------------------------------
 * 为什么要有这个文件：
 *   以前每个物种把「我住在 (x, z)」写死在自己文件里，池塘一挪，14 个物种全留在原地。
 *   现在反过来：地图在这里声明「池塘在哪、栖木偏池塘多少、洞口在哪、电线从哪到哪」，
 *   场景按它建，动物按它取。物种文件里**一个空间数字都不许出现**。
 *
 * 三条硬规则（_tools/coord-audit.mjs 会检查）：
 *   1. 锚点一律写成「某个道具的偏移量」，不写世界坐标。
 *      ref: 'pond'   → 偏移量 × pond.scale，池塘放大动物一起放大
 *      ref: 'stage'  → 偏移量 1:1（场地本来就不缩放）
 *      ref: 'wire' / 'cave' / 'garden' → 同上，挂在该道具上
 *   2. 缺名字就抛错，不允许「用默认值顶上」（默认值 = 悄悄站错地方）。
 *   3. validate() 在装载末尾跑一遍：陆生锚点不许在水里、水生锚点不许在岸上。
 *
 * 迁移到别的场景 = 新场景提供同名 PARAMS，物种模块一个字不改。
 * ========================================================================== */
(function (root, factory) {
  'use strict';
  var api = factory();
  root.HKSceneMap = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  var TAU = Math.PI * 2;

  // ==========================================================================
  // 1. 意图参数（只有这一处可以出现数字）
  // ==========================================================================
  var PARAMS = {
    // ---- 场地底台 ----
    stage: { cx: 3.00, cz: 0.50, w: 16.00, d: 10.00, topY: 0.002 },

    // ---- 池塘 ----
    // poly 是**未放大**的原始轮廓（围绕 baseCx 那版的坐标），运行时按 scale 放大。
    pond: {
      cx: 6.60, cz: 1.00,
      baseCx: 2.35, baseCz: 0.00,
      scale: 1.5,
      poly: [[0.7, -1.7], [2.4, -2.1], [4.1, -1.3], [4.4, 0.4], [3.6, 1.8], [1.6, 2.0], [0.4, 0.9], [0.3, -0.5]],
      bedY: -1.28,          // 池底（水下鱼、枯水判定用）
      levelY: -0.16,        // 水面基准高度（涨落水从这里算）
      landY: 0.004,         // 岸上站立高度
      swim: { rx: 1.15, rz: 0.94 },     // 可游范围半轴（× scale）
      pick: { rx: 1.08, rz: 0.88 },     // 取随机目标半轴（× scale，略小于可游）
      shore: [1.75, 0.05],              // 上岸点（相对池心，× scale）
      shoreBox: { x0: -1.00, x1: 1.87, z0: -0.88, z1: 0.88 },   // 岸上可行走范围（× scale）
      landFalloff: { near: 1.10, far: 1.55 },
      // 水面常年呼吸波纹（相对池心、未放大；这里以前写死在 stage.js 里，池塘挪了它没挪）
      ripples: [[-0.45, 0.10, 3.6, 0.4], [-0.05, -0.40, 4.5, 1.8], [-0.85, 0.50, 4.1, 2.9]],
      reeds: { vertexIdx: [1, 4, 6], inset: 0.94, stems: [5, 5, 4], hBase: [0.44, 0.48, 0.42],
               perchStems: 2, perchR: 0.09 },
      pebbles: { spec: [[1, 0.52, 0.22], [3, 0.44, 0.26], [2, 0.58, 0.19], [5, 0.40, 0.21], [0, 0.30, 0.17]] },
      stones: { r: 0.30, y: -0.04, rx: 0.30, ry: 0.14, rz: 0.24 },   // 岸沿一圈石头（r × scale）
    },

    // ---- 电线 ----
    wire: { points: [[-3.4, 2.35, -2.8], [-0.6, 2.05, -2.5], [2.2, 2.35, -2.8]],
            poleY: 2.50, poleR: 0.06 },

    // ---- 洞穴（蝙蝠的洞）----
    cave: { pillars: [[-1.01, -3.39], [0.31, -3.39]], r: 0.18, h: 1.80, mouthY: 1.65 },

    // ---- 庭园道具（网格和碰撞共用同一份）----
    garden: {
      hutch: { x: -3.25, z: 0.00, r: 0.72, h: 1.15 },
      bench: { x: -1.20, z: 2.85, legDx: 0.54, legR: 0.20, legH: 0.78 },
      pavilion: { x: -3.15, z: -1.95, dx: 0.58, dz: 0.48, r: 0.16, h: 1.25 },
      steps: { n: 6, x0: -1.60, dx: 0.45, z0: 2.20, dz: 0.12, hw: 0.18, hd: 0.15, h: 0.04 },
    },

    // ========================================================================
    // 2. 物种驻点：ref = 挂在哪个道具上，ox/oz = 该道具的原始偏移
    //    pond 类偏移会乘 pond.scale —— 池塘放大，动物跟着放大，不用手改
    // ========================================================================
    homes: {
      // ---- 水边（pond 参考系：池塘一挪全部跟走）----
      'pond.perch':       { ref: 'pond', ox: -0.80, oz: -1.85, y: 1.05, face: 'pond' },  // 翠鸟栖木
      'pond.splash':      { ref: 'pond', ox: -0.80, oz: -0.62, y: 0 },                     // 翠鸟扎水点
      'pond.egretBank':   { ref: 'pond', ox: -2.50, oz: -0.35, y: 0, face: 'pond' },       // 白鹭站滩
      'pond.salamander':  { ref: 'pond', ox:  2.48, oz:  0.42, y: 0.002, face: 'pond' },   // 蝾螈上岸处（平岸贴地）
      'pond.dragonfly':   { ref: 'pond', ox: -0.15, oz:  0.20, y: 0.48 },                  // 蜻蜓群
      'pond.butterfly':   { ref: 'pond', ox: -2.35, oz:  1.35, y: 0.65 },                  // 蝴蝶群（池西花丛）
      'pond.fishSchool':  { ref: 'pond', ox:  0.80, oz: -0.50, y: 0 },                     // 池鱼群

      // ---- 洞穴（蝙蝠）----
      'cave.batRoost':    { ref: 'cave', ox: 0.00, oz: 0.00, y: 1.65, face: 'out' },

      // ---- 电线（麻雀）----
      'wire.roost':       { ref: 'wire', ox: 0.00, oz: 0.00, y: 2.05 },                    // 麻雀主角：电线中点
      'wire.roostA':      { ref: 'wire', ox: 0.60, oz: 0.00, y: 2.05 },                    // 麻雀群第一只
      'wire.depart':      { ref: 'wire', ox: 1.20, oz: 0.00, y: 2.35 },                    // 飞走后回来的落点

      // ---- 庭园地面（猫/兔/狐/燕）----
      'garden.foxPost':   { ref: 'stage', ox: -4.55, oz: -1.80, y: 0, yaw: 0.40 },         // 狐狸巡场点
      'garden.catPatch':  { ref: 'stage', ox: -1.20, oz:  2.20, y: 0 },                     // 猫常待的石阶区
      'garden.rabbitRun': { ref: 'garden', ox: 0.00, oz: 0.00, y: 0 },                      // 兔笼
      'sky.swallow':      { ref: 'stage', ox: -4.20, oz: -1.50, y: 3.02 },                  // 燕子群中心
      'sky.swallowB':     { ref: 'stage', ox: -7.00, oz: -2.50, y: 3.12 },                  // 燕群第二起点
    },

    // ========================================================================
    // 4. 空中动作的尺度（起飞盘旋 / 飞离场景）
    //    scale 是**全局倍率**：工坊里白鹭绕 2m 的圈就够看；搬到主场景把 scale 调到 5~8，
    //    同一段代码就变成「绕整张地图一圈再落回来」。物种代码一个字都不用改。
    // ========================================================================
    air: {
      scale: 1.0,
      // 白鹭起降盘旋：半径、最高爬升、起跳前冲（前冲让离地不再直上直下）
      egret: { radius: 2.05, rise: 2.35, ease: 0.14, launchFwd: 0.34, launchUp: 0.22 },
      // 蝙蝠出洞盘旋：椭圆半轴 rx/rz、爬升、出洞下坠、初始前推
      bat: { rx: 1.18, rz: 0.95, rise: 0.62, drop: 0.24, push: 0.22 },
      // 黄昏家燕群：**闭合椭圆航线**（以前是直线平移 + 取模回绕：一帧跨 15.2m、yaw 同时翻 180°）。
      // 椭圆天然 C∞ 连续，位置和朝向都不会跳；整圈都在可视窗内，所以也没有「边缘进出」的闪现。
      swallow: { cx: 0.00, cz: -0.55, rx: 5.00, rz: 3.15, lap: 13.0 },
      // 「飞离场景」类（麻雀/蝶/燕）的离场距离倍率
      depart: { scale: 1.0 },
    },
    // ========================================================================
    // 3'. 地面动物的活动地盘（兔/猫/狐）：家点 + 巡游路点 + 出笼点，全部是
    //    「相对场地中心」的偏移。以前这些数字写在 ui.js 的 createRabbit({home:[…]})
    //    和 fox.js 的 wps 里 —— 场地一挪，兔子和猫全留在原地。
    // ========================================================================
    ground: {      rabbitA: { home: [-4.55, -0.25], exit: [-3.55, -2.05],
                 wps: [[-4.55, -0.25], [-4.70, -1.35], [-4.15, -0.85], [-4.60, 0.35]] },
      rabbitB: { home: [-3.85, -1.35], exit: [-2.90, -1.10],
                 wps: [[-3.85, -1.35], [-3.45, -1.75], [-4.25, -1.65], [-3.55, -0.85]] },
      rabbitC: { home: [-4.05, 0.45], exit: [-3.75, 0.70],
                 wps: [[-4.05, 0.45], [-3.45, 1.35], [-3.85, 1.95], [-4.65, 1.55]] },
      catCalico: { home: [-5.15, 1.05] },
      catGinger: { home: [-3.35, 1.45] },
      fox: { home: [-4.55, -1.80], yaw: 0.40,
             wps: [[-4.55, -1.80], [-3.80, -2.45], [-4.95, -1.15], [-4.05, -1.05]] },
    },
  };

  // ==========================================================================
  // 3. 派生
  // ==========================================================================
  var clamp = function (v, a, b) { return v < a ? a : v > b ? b : v; };
  var r4 = function (v) { return Math.round(v * 10000) / 10000; };

  // ---- URL 参数覆盖：?map=pond.cx:9.5,pond.cz:3 ----
  // 用途：不换场景文件、只改一个参数重载，验证「清单是唯一来源」是否真的成立。
  // 池塘往东挪 3.5m 之后，池底石/芦苇/岸石/鸭子/蜻蜓/池鱼必须全部跟走；
  // 谁没跟走，谁就还在自己文件里写死坐标。这是迁移能力的动态证明。
  function applyUrlOverrides(P) {
    if (typeof window === 'undefined' || !window.location) return;
    var m = /[?&]map=([^&]+)/.exec(window.location.search);
    if (!m) return;
    decodeURIComponent(m[1]).split(',').forEach(function (kv) {
      var i = kv.indexOf(':');
      if (i < 0) return;
      var path = kv.slice(0, i).trim().split('.');
      var v = Number(kv.slice(i + 1));
      if (!isFinite(v)) return;
      var o = P;
      for (var k = 0; k < path.length - 1; k++) { if (!o[path[k]]) return; o = o[path[k]]; }
      o[path[path.length - 1]] = v;
    });
  }
  applyUrlOverrides(PARAMS);

  function build(P) {
    var S = P.stage, PD = P.pond, K = PD.scale;

    // ---------- 场地 ----------
    var stage = {
      cx: S.cx, cz: S.cz, w: S.w, d: S.d, topY: S.topY,
      hw: S.w * 0.5, hd: S.d * 0.5,
      poly: [[S.cx - S.w * 0.5, S.cz - S.d * 0.5], [S.cx + S.w * 0.5, S.cz - S.d * 0.5],
             [S.cx + S.w * 0.5, S.cz + S.d * 0.5], [S.cx - S.w * 0.5, S.cz + S.d * 0.5]],
    };

    // ---------- 池塘 ----------
    var pond = {
      cx: PD.cx, cz: PD.cz, scale: K,
      bedY: PD.bedY, levelY: PD.levelY, landY: PD.landY,
      landFalloff: PD.landFalloff,
      poly: PD.poly.map(function (p) { return [PD.cx + (p[0] - PD.baseCx) * K, PD.cz + (p[1] - PD.baseCz) * K]; }),
    };
    pond.centroid = pond.poly.reduce(function (a, p) {
      return [a[0] + p[0] / pond.poly.length, a[1] + p[1] / pond.poly.length];
    }, [0, 0]);
    /** 池心朝第 vi 个顶点方向、t 比例处的点（t=1 在岸线上） */
    pond.dir = function (vi, t) {
      var v = pond.poly[((vi % pond.poly.length) + pond.poly.length) % pond.poly.length];
      return [pond.centroid[0] + (v[0] - pond.centroid[0]) * t,
              pond.centroid[1] + (v[1] - pond.centroid[1]) * t];
    };
    pond.swim = { rx: PD.swim.rx * K, rz: PD.swim.rz * K };
    pond.pick = { rx: PD.pick.rx * K, rz: PD.pick.rz * K };
    pond.shore = [PD.cx + PD.shore[0] * K, PD.cz + PD.shore[1] * K];
    pond.shoreBox = { x0: PD.cx + PD.shoreBox.x0 * K, x1: PD.cx + PD.shoreBox.x1 * K,
                      z0: PD.cz + PD.shoreBox.z0 * K, z1: PD.cz + PD.shoreBox.z1 * K };
    pond.spawn = [[PD.cx + 0.50 * K, PD.cz + 0.42 * K], [PD.cx - 0.60 * K, PD.cz - 0.35 * K]];
    pond.sleep = [[PD.cx + 1.70 * K, PD.cz - 0.22 * K], [PD.cx + 1.83 * K, PD.cz + 0.24 * K]];
    // 水面呼吸波纹：和池塘轮廓用同一个变换，池塘挪到哪波纹跟到哪
    // （以前这三个点写死在 stage.js 的 waterSurface() 里，池塘东移 4.25m 之后它们还留在旧池心）
    pond.ripples = PD.ripples.map(function (r) {
      return { x: PD.cx + r[0] * K, z: PD.cz + r[1] * K, period: r[2], offset: r[3] };
    });
    // 芦苇丛：贴在岸线内侧，方向由多边形顶点给出
    pond.reeds = PD.reeds.vertexIdx.map(function (vi, i) {
      var p = pond.dir(vi, PD.reeds.inset);
      return { x: p[0], z: p[1], stems: PD.reeds.stems[i], hBase: PD.reeds.hBase[i], idx: i };
    });
    // 芦苇停枝（蜻蜓夜间/休息落脚点）
    pond.reedPerches = [];
    pond.reeds.forEach(function (rc, ci) {
      for (var k = 0; k < PD.reeds.perchStems; k++) {
        var ang = (k / rc.stems) * TAU + ci * 0.6;
        var sh = rc.hBase + (k % 3) * 0.07;
        pond.reedPerches.push({
          x: rc.x + Math.cos(ang) * PD.reeds.perchR,
          y: sh + 0.04,
          z: rc.z + Math.sin(ang) * PD.reeds.perchR,
        });
      }
    });
    // 池底鹅卵石
    pond.pebbles = PD.pebbles.spec.map(function (s) {
      var p = pond.dir(s[0], s[1]);
      return { x: p[0], z: p[1], r: s[2] * K };
    });
    // 岸沿一圈石头：边中点，渲染和碰撞共用这一份
    pond.stones = [];
    for (var i = 0; i < pond.poly.length; i++) {
      var a = pond.poly[i], b = pond.poly[(i + 1) % pond.poly.length];
      pond.stones.push({ x: (a[0] + b[0]) * 0.5, z: (a[1] + b[1]) * 0.5, r: PD.stones.r * K });
    }

    // ---------- 洞穴 / 电线 ----------
    var cave = {
      mouth: { x: (P.cave.pillars[0][0] + P.cave.pillars[1][0]) * 0.5,
               y: P.cave.mouthY,
               z: (P.cave.pillars[0][1] + P.cave.pillars[1][1]) * 0.5 },
      pillars: P.cave.pillars.map(function (p) { return { x: p[0], z: p[1], r: P.cave.r, h: P.cave.h }; }),
    };
    var wire = {
      points: P.wire.points, poleY: P.wire.poleY, poleR: P.wire.poleR,
      // 电线中点 = 麻雀落点（points[1] 就是那根线的中间控制点）
      mid: { x: P.wire.points[1][0], y: P.wire.points[1][1], z: P.wire.points[1][2] },
    };

    // ---------- 庭园 ----------
    var garden = {
      hutch: P.garden.hutch,
      bench: P.garden.bench,
      benchLegs: [-1, 1].map(function (s) {
        return { x: P.garden.bench.x + s * P.garden.bench.legDx, z: P.garden.bench.z,
                 r: P.garden.bench.legR, h: P.garden.bench.legH };
      }),
      pavilion: P.garden.pavilion,
      pillars: [],
      steps: [],
    };
    [-1, 1].forEach(function (sx) {
      [-1, 1].forEach(function (sz) {
        garden.pillars.push({ x: P.garden.pavilion.x + sx * P.garden.pavilion.dx,
                              z: P.garden.pavilion.z + sz * P.garden.pavilion.dz,
                              r: P.garden.pavilion.r, h: P.garden.pavilion.h });
      });
    });
    for (var s = 0; s < P.garden.steps.n; s++) {
      var cx = P.garden.steps.x0 + s * P.garden.steps.dx;
      var cz = P.garden.steps.z0 + (s % 2) * P.garden.steps.dz;
      garden.steps.push({ x: cx, z: cz, h: P.garden.steps.h,
                          x0: cx - P.garden.steps.hw, x1: cx + P.garden.steps.hw,
                          z0: cz - P.garden.steps.hd, z1: cz + P.garden.steps.hd });
    }

    // ---------- 地面动物地盘 ----------
    var ground = {};
    Object.keys(P.ground || {}).forEach(function (k) {
      var g = P.ground[k];
      var toXZ = function (p) { return { x: r4(S.cx + p[0]), z: r4(S.cz + p[1]) }; };
      var toPair = function (p) { return [r4(S.cx + p[0]), r4(S.cz + p[1])]; };
      var out = { home: toPair(g.home), pos: toXZ(g.home) };
      if (g.wps) out.wps = g.wps.map(toPair);
      if (g.exit) out.exit = toPair(g.exit);
      if (g.yaw !== undefined) out.yaw = g.yaw;
      ground[k] = out;
    });

    // ---------- 物种驻点 ----------
    var refs = {
      pond: function (h, key) { return { x: PD.cx + (h.ox || 0) * K, z: PD.cz + (h.oz || 0) * K }; },
      stage: function (h) { return { x: S.cx + (h.ox || 0), z: S.cz + (h.oz || 0) }; },
      wire: function (h) { return { x: wire.mid.x + (h.ox || 0), z: wire.mid.z + (h.oz || 0) }; },
      cave: function (h) { return { x: cave.mouth.x + (h.ox || 0), z: cave.mouth.z + (h.oz || 0) }; },
      garden: function (h) { return { x: garden.hutch.x + (h.ox || 0), z: garden.hutch.z + (h.oz || 0) }; },
    };

    var anchors = {};
    Object.keys(P.homes).forEach(function (name) {
      var h = P.homes[name];
      var get = refs[h.ref];
      if (!get) throw new Error('[scene-map] 锚点 ' + name + ' 的 ref 未知：' + h.ref
        + '（可用：' + Object.keys(refs).join(' / ') + '）');
      var p = get(h, name);
      var a = { x: r4(p.x), y: r4(h.y === undefined ? 0 : h.y), z: r4(p.z), ref: h.ref, name: name };
      if (h.yaw !== undefined) a.yaw = h.yaw;
      else if (h.face === 'pond') a.yaw = Math.atan2(PD.cx - a.x, PD.cz - a.z);
      else if (h.face === 'out') a.yaw = Math.atan2(a.x - cave.mouth.x, a.z - cave.mouth.z) || 0;
      else a.yaw = null;
      anchors[name] = a;
    });

    // ---------- 派生查询（和锚点同一个源）----------
    var map = {
      params: P, stage: stage, pond: pond, cave: cave, wire: wire, garden: garden,
      ground: ground, air: P.air,
      anchors: anchors,
      /** 缺名字就抛错：绝不返回默认值 */
      anchor: function (name, who) {
        var a = anchors[name];
        if (!a) {
          throw new Error('[' + (who || '物种模块') + '] 场景清单缺少锚点「' + name + '」'
            + '\n  本场景提供的有：' + Object.keys(anchors).join(', ')
            + '\n  修法：在地图侧的 scene-map.js 的 homes 里补一条，或改用已有锚点名。');
        }
        return a;
      },
      /** 批量取（装载期一次问清） */
      anchorList: function (names, who) {
        return names.map(function (n) { return map.anchor(n, who); });
      },
      /** 锚点是否在水里（validate 用，也供物种判断） */
      anchorInWater: function (name) {
        var a = anchors[name];
        var ex = (a.x - pond.cx) / pond.swim.rx, ez = (a.z - pond.cz) / pond.swim.rz;
        return ex * ex + ez * ez <= 1.0;
      },
    };

    // ---------- 自检：陆生/水生不许放反 ----------
    // 必须在**水域内**的锚点（掉到岸上 = 鱼在草上、蜻蜓悬在草上）
    var WATER_ANCHORS = ['pond.splash', 'pond.dragonfly', 'pond.fishSchool'];
    // 必须在**陆地上**的锚点（掉进水里 = 白鹭踩水、蝙蝠泡池）
    var LAND_ANCHORS = ['pond.perch', 'pond.egretBank', 'pond.salamander', 'pond.butterfly',
                        'garden.foxPost', 'garden.catPatch', 'garden.rabbitRun',
                        'cave.batRoost', 'wire.roost', 'sky.swallow'];
    map.validate = function () {
      var errs = [];
      WATER_ANCHORS.forEach(function (n) {
        if (!map.anchorInWater(n)) errs.push('「' + n + '」应该在水里但落在岸上（原来是贴着水的动物）');
      });
      LAND_ANCHORS.forEach(function (n) {
        if (map.anchorInWater(n)) errs.push('「' + n + '」应该在岸上但掉进水里了');
      });
      if (errs.length) {
        throw new Error('[scene-map] 清单自检失败（' + errs.length + ' 项）：\n  - '
          + errs.join('\n  - ')
          + '\n  修法：改 scene-map.js 的 homes 里对应的 ox/oz。');
      }
      return true;
    };

    return map;
  }

  var MAP = build(PARAMS);
  return { PARAMS: PARAMS, build: build, MAP: MAP };
});

/* ========== /src/shell/scene-map.js ========== */
/* ========== src/shell/collide.js ========== */
/* ============================================================================
 * shell/collide.js —— 统一碰撞世界（人、动物、飞行物共用一套）
 * ----------------------------------------------------------------------------
 * 设计口径见 docs/06-碰撞规范.md。三条铁律：
 *   ① 一场一世界：只有这里能回答「这个点能不能站、会不会撞」，别处不许再写第二份圆表。
 *   ② 从几何体自动生成：每 mesh 一个 AABB；分类靠 userData.collide，缺省按材质/尺寸推断。
 *   ③ 带高度：圆 vs 盒必须**纵向重叠**才推 —— 猫钻长椅座面下不是穿模，撞椅腿才是。
 *
 * 三层：
 *   solid   —— 挡人挡动物（AABB）
 *   trigger —— 不挡，穿过时发事件（圆柱 zone，兼容主场景 foliageZones）
 *   none    —— 玻璃/贴片/地面/水面/调试物，谁都不挡
 * ========================================================================== */
(function (ctx) {
  'use strict';

  const FLAT_H = 0.06;        // 比这更薄的横向大面 = 地面/水面/贴片，不参与
  const MIN_THICK = 0.02;     // 薄于此的贴片按规范排除
  const CELL = 2.0;           // 均匀网格边长（m）

  const world = {
    boxes: [],      // { x0,x1,y0,y1,z0,z1, label, root, kind:'solid' }
    zones: [],      // { x,y,z,r, label, root, kind:'trigger' }
    skipped: [],    // { label, why }
    grid: null,
    bounds: null,
    built: false,
  };

  const isFlatMat = (m) => !!m && (m.transparent || m.opacity < 0.35);

  function wantKind(obj, rootTag) {
    // 显式标注优先：对象自己 → 祖先 root
    let o = obj;
    while (o) { if (o.userData && o.userData.collide) return { kind: o.userData.collide, why: 'userData' }; o = o.parent; }
    // 命名要看**祖先链**：mesh 自己通常没名字，「池边芦苇丛_0」是它父组的名字
    let names = '', p = obj, hop = 0;
    while (p && hop++ < 4) { if (p.name) names += ' ' + p.name; p = p.parent; }
    const name = names + ' ' + (rootTag || '');
    const m = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (isFlatMat(m)) return { kind: 'none', why: '透明/玻璃' };
    // 叶簇/草丛：不挡但有反应
    if (/leaf|leaves|foliage|grass|bush|shrub|canopy|reed|blossom|petal|叶|草|丛|灌|芦苇|花/i.test(name)) {
      return { kind: 'trigger', why: '植被命名/材质' };
    }
    return { kind: 'auto', why: '' };
  }

  /** 最近的具名祖先（否则门禁只会打印 "OriginalStyleStage×80"，没法定位） */
  function labelOf(obj, rootTag, i) {
    if (obj.name) return obj.name;
    let o = obj.parent, hop = 0;
    while (o && hop++ < 6) {
      if (o.name && o.name !== rootTag) return o.name + '#' + i;
      o = o.parent;
    }
    return (rootTag || 'mesh') + '#' + i;
  }

  let _box = null;   // 懒建：装载时 boot.js 还没跑，T 还不存在

  /**
   * 扫描 root 子树建世界。flat 判定用「横向大面 + 极薄」而不是只看高度，
   * 否则一块 4cm 的石阶也会被当成地面排除掉。
   */
  world.build = function (roots, opts) {
    opts = opts || {};
    if (!_box) _box = new T.Box3();
    const ignore = new Set(opts.ignore || []);
    world.boxes.length = 0; world.zones.length = 0; world.skipped.length = 0;
    let n = 0;
    for (const root of roots) {
      if (!root || ignore.has(root)) continue;
      const rootTag = root.name || '';
      root.updateMatrixWorld(true);
      root.traverse((obj) => {
        if (!obj.isMesh || !obj.geometry || obj.isPoints || obj.isLine || obj.isLineSegments) return;
        if (obj.visible === false) return;
        if (obj.userData && obj.userData.noCollide) return;
        _box.setFromObject(obj);
        if (_box.isEmpty()) return;
        const sx = _box.max.x - _box.min.x, sy = _box.max.y - _box.min.y, sz = _box.max.z - _box.min.z;
        if (sx < MIN_THICK && sz < MIN_THICK) { world.skipped.push({ label: labelOf(obj, rootTag, n), why: '细于 2cm' }); return; }
        const typ = wantKind(obj, rootTag);
        if (typ.kind === 'none') { world.skipped.push({ label: obj.name || rootTag || '(无名)', why: typ.why }); return; }
        n++;
        if (typ.kind === 'trigger') {
          // 触发体用圆柱包住整个 AABB（和主场景 foliageZones 同一口径）
          const cx = (_box.min.x + _box.max.x) * 0.5, cz = (_box.min.z + _box.max.z) * 0.5;
          const r = Math.max(0.18, Math.min(1.6, Math.max(sx, sz) * 0.5));
          world.zones.push({ x: cx, y: (_box.min.y + _box.max.y) * 0.5, z: cz, r, label: labelOf(obj, rootTag, n), root: obj, baseRx: obj.rotation.x, baseRz: obj.rotation.z, h: sy });
          return;
        }
        // ① 地形/埋地：整个盒都在步行面以下 —— 它是「地」，不是墙。
        //    池底石、台座土层、半埋的池边石全靠这条；以前它们正好卡在脚面高度，
        //    于是玩家被一圈看不见的盒子挡在水外（用户实测：莫名其妙的圆圈碰撞）。
        if (_box.max.y <= 0.02) { world.skipped.push({ label: labelOf(obj, rootTag, n), why: '地形/埋地' }); return; }
        // ② 薄片：只有**贴地**的薄片才算可踩台阶。长椅坐板离地 0.45m，
        //    旧规则按厚度一律放行 —— 于是整条长椅可以直接穿过去。
        const flat = sy <= 0.10 && _box.max.y <= 0.32;
        if (flat) { world.skipped.push({ label: labelOf(obj, rootTag, n), why: '贴地薄片/可踩' }); return; }
        // 细长管/电线：整条弧线的 AABB 是一块大板，鸟停上去就被判成穿模 ——
        // 主场景对 cables 也是同一处理（「垂落电线绝不做实心墙碰撞」）。
        if (Math.min(sx, sz) < 0.06 && Math.max(sx, sz) > 1.0) {
          world.skipped.push({ label: labelOf(obj, rootTag, n), why: '细长管/电线' }); return;
        }
        world.boxes.push({
          aquaticPass: false,
          x0: _box.min.x, x1: _box.max.x, y0: _box.min.y, y1: _box.max.y, z0: _box.min.z, z1: _box.max.z,
          label: labelOf(obj, rootTag, n) + ' ' + sx.toFixed(2) + '×' + sy.toFixed(2) + '×' + sz.toFixed(2), root,
        });
      });
    }
    // 池塘里的石头对水生实体放行：它们本来就泡在水下，鱼鸭撞上它们只会被卡在原地。
    // 判定：盒顶低于「水位 + 0.12」且盒心落在池塘椭圆内 → 水生放行（陆生照样挡）。
    if (opts.water) {
      const w = opts.water;
      for (const b of world.boxes) {
        const cx = (b.x0 + b.x1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
        const half = Math.max(b.x1 - b.x0, b.z1 - b.z0) * 0.5;
        const ex = (cx - w.cx) / (w.rx + half), ez = (cz - w.cz) / (w.rz + half);
        // 池底的石头本来就会露出水面一点；判「盒底贴着水面」而不是「盒顶在水下」
        // 只有**确实泡在游动水层里**的盒子才对水生放行；
        // 池边石已经外移+下埋，正常情况下这条不该命中任何东西（命中说明场景又长回了水里）。
        if (ex * ex + ez * ez <= 1.0 && b.y0 <= w.levelY + 0.06) b.aquaticPass = true;
      }
    }
    // 均匀网格索引
    const minX = -20, maxX = 20, minZ = -20, maxZ = 20;
    const nx = Math.ceil((maxX - minX) / CELL), nz = Math.ceil((maxZ - minZ) / CELL);
    const cells = new Array(nx * nz);
    for (let i = 0; i < cells.length; i++) cells[i] = null;
    world.bounds = { minX, minZ, nx, nz };
    for (let b = 0; b < world.boxes.length; b++) {
      const bx = world.boxes[b];
      const i0 = Math.max(0, Math.floor((bx.x0 - minX) / CELL)), i1 = Math.min(nx - 1, Math.floor((bx.x1 - minX) / CELL));
      const j0 = Math.max(0, Math.floor((bx.z0 - minZ) / CELL)), j1 = Math.min(nz - 1, Math.floor((bx.z1 - minZ) / CELL));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = i * nz + j;
        (cells[k] || (cells[k] = [])).push(b);
      }
    }
    world.grid = cells;
    world.built = true;
    buildDebugLines(opts.debugGroup);
    return world.stats();
  };

  /** 碰撞盒线框：挂到现有「碰撞圈」开关所在的 debugGroup，开一下就能看见 */
  function buildDebugLines(group) {
    if (!group) return;
    const verts = [];
    const edge = (a, b) => { verts.push(a[0], a[1], a[2], b[0], b[1], b[2]); };
    for (const b of world.boxes) {
      const x0 = b.x0, x1 = b.x1, y0 = b.y0, y1 = b.y1, z0 = b.z0, z1 = b.z1;
      const c = [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [x0, y1, z0], [x1, y1, z0], [x1, y1, z1], [x0, y1, z1]];
      for (const [i, j] of [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]]) edge(c[i], c[j]);
    }
    for (const zn of world.zones) {           // 触发体：绿色竖圆
      const N = 14;
      for (let i = 0; i < N; i++) {
        const a0 = (i / N) * Math.PI * 2, a1 = ((i + 1) / N) * Math.PI * 2;
        edge([zn.x + Math.cos(a0) * zn.r, zn.y, zn.z + Math.sin(a0) * zn.r],
             [zn.x + Math.cos(a1) * zn.r, zn.y, zn.z + Math.sin(a1) * zn.r]);
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(verts, 3));
    const lines = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xd9483b, transparent: true, opacity: 0.55 }));
    lines.name = 'CollideBoxes';
    group.add(lines);
    world.debugLines = lines;
  }

  world.stats = function () {
    return { boxes: world.boxes.length, zones: world.zones.length, skipped: world.skipped.length };
  };

  /** 取 (x,z) 半径 r 覆盖到的所有盒（网格查询） */
  world.queryCells = function (x, z, r, out) {
    out = out || [];
    out.length = 0;
    if (!world.grid) return out;
    const B = world.bounds;
    const i0 = Math.max(0, Math.floor((x - r - B.minX) / CELL)), i1 = Math.min(B.nx - 1, Math.floor((x + r - B.minX) / CELL));
    const j0 = Math.max(0, Math.floor((z - r - B.minZ) / CELL)), j1 = Math.min(B.nz - 1, Math.floor((z + r - B.minZ) / CELL));
    const seen = world._seen || (world._seen = new Set());
    seen.clear();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
      const cell = world.grid[i * B.nz + j];
      if (!cell) continue;
      for (let k = 0; k < cell.length; k++) {
        const idx = cell[k];
        if (seen.has(idx)) continue;
        seen.add(idx);
        out.push(world.boxes[idx]);
      }
    }
    return out;
  };

  const _list = [];

  /**
   * 圆（竖直圆柱）vs 实心世界：把圆心推到外面。
   * @param {{x:number,z:number,y:number,r:number,h:number}} body
   * @returns {{x,z,hit:boolean,hits:Array}} hits 里带深度，门禁直接用它算穿模
   */
  world.resolveCircle = function (body, out) {
    out = out || { x: body.x, z: body.z, hit: false, hits: [] };
    out.hits.length = 0;
    out.x = body.x; out.z = body.z; out.hit = false;
    if (!world.grid) return out;
    const r = body.r, y0 = body.y, y1 = body.y + (body.h === undefined ? 0.42 : body.h);
    const near = world.queryCells(body.x, body.z, r, _list);
    for (let it = 0; it < 2; it++) {                 // 两轮：夹在两条边之间时也能解开
      let moved = false;
      for (let k = 0; k < near.length; k++) {
        const b = near[k];
        if (body.aquatic && b.aquaticPass) continue;  // 水生实体不吃水下石头
        if (y1 <= b.y0 || y0 >= b.y1) continue;       // 纵向不重叠 → 不挡
        const cx = Math.max(b.x0, Math.min(out.x, b.x1)), cz = Math.max(b.z0, Math.min(out.z, b.z1));
        let dx = out.x - cx, dz = out.z - cz;
        let d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d < 1e-6) {
          // 圆心在盒内：沿最浅的一条边推出去
          const l = out.x - b.x0, rr = b.x1 - out.x, t = out.z - b.z0, bt = b.z1 - out.z;
          const m = Math.min(l, rr, t, bt);
          if (m === l) { dx = -1; dz = 0; d = 0; out.x = b.x0 - r; }
          else if (m === rr) { dx = 1; dz = 0; d = 0; out.x = b.x1 + r; }
          else if (m === t) { dx = 0; dz = -1; d = 0; out.z = b.z0 - r; }
          else { dx = 0; dz = 1; d = 0; out.z = b.z1 + r; }
          out.hits.push({ label: b.label, depth: r, box: b });
          out.hit = true; moved = true;
          continue;
        }
        const push = (r - d);
        out.x += (dx / d) * push; out.z += (dz / d) * push;
        out.hits.push({ label: b.label, depth: push, box: b });
        out.hit = true; moved = true;
      }
      if (!moved) break;
    }
    // [Class 48] 统一基于 __hkWorldColSpan 世界包围盒的粗筛，避免原点在 (0,0,0) 的石阶/观景台被静默跳过
    function _hkPropRootNear(pr, qx, qz, pad) {
      let sp = pr.userData && pr.userData.__hkWorldColSpan;
      if (!sp && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
        const tmp = [];
        window.HKProps.getWorldColliders(pr, tmp);
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (let k = 0; k < tmp.length; k++) {
          const c = tmp[k];
          if (c.x0 < x0) x0 = c.x0; if (c.x1 > x1) x1 = c.x1;
          if (c.z0 < z0) z0 = c.z0; if (c.z1 > z1) z1 = c.z1;
        }
        sp = Number.isFinite(x0) ? { x0, x1, z0, z1 } : { x0: pr.position.x, x1: pr.position.x, z0: pr.position.z, z1: pr.position.z };
        if (pr.userData) pr.userData.__hkWorldColSpan = sp;
      }
      if (sp) return !(qx < sp.x0 - pad || qx > sp.x1 + pad || qz < sp.z0 - pad || qz > sp.z1 + pad);
      return Math.abs(pr.position.x - qx) <= pad && Math.abs(pr.position.z - qz) <= pad;
    }
    // [v3.2] 同步将 HKProps 公共资产库多原语碰撞体接入野生动物避障（跳过水生鱼类与动态可推刚体）
    if (!body.aquatic && Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pCols = [];
      for (let i = 0; i < window.__HIKARI_PROP_COLLIDER_ROOTS.length; i++) {
        const pr = window.__HIKARI_PROP_COLLIDER_ROOTS[i];
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        if (!_hkPropRootNear(pr, out.x, out.z, 4.2)) continue;
        window.HKProps.getWorldColliders(pr, pCols);
      }
      if (pCols.length && typeof window.HKProps.resolveCircleAgainstColliders === 'function') {
        const px0 = out.x, pz0 = out.z;
        const rProp = window.HKProps.resolveCircleAgainstColliders(out, r, y0, y1, pCols);
        if (rProp && rProp.hit) {
          out.hit = true;
          out.hits.push({ label: 'HKProps_v32', depth: Math.hypot(out.x - px0, out.z - pz0) || 0.05, box: null });
        }
      }
    }
    return out;
  };

  /** 当前插入深度（不改位置）—— 门禁用 */
  world.penetration = function (body) {
    let worst = null;
    if (!world.grid) return worst;
    const r = body.r, y0 = body.y, y1 = body.y + (body.h === undefined ? 0.42 : body.h);
    const near = world.queryCells(body.x, body.z, r, _list);
    for (let k = 0; k < near.length; k++) {
      const b = near[k];
      if (body.aquatic && b.aquaticPass) continue;   // 与 resolveCircle 同一条规则
      if (y1 <= b.y0 || y0 >= b.y1) continue;
      const cx = Math.max(b.x0, Math.min(body.x, b.x1)), cz = Math.max(b.z0, Math.min(body.z, b.z1));
      const d = Math.hypot(body.x - cx, body.z - cz);
      const depth = d < 1e-6 ? r : Math.max(0, r - d);
      if (depth > 0 && (!worst || depth > worst.depth)) worst = { label: b.label, depth, box: b };
    }
    if (!body.aquatic && Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pCols = [];
      for (let i = 0; i < window.__HIKARI_PROP_COLLIDER_ROOTS.length; i++) {
        const pr = window.__HIKARI_PROP_COLLIDER_ROOTS[i];
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        let sp = pr.userData && pr.userData.__hkWorldColSpan;
        if (!sp) {
          const tmp = [];
          window.HKProps.getWorldColliders(pr, tmp);
          let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
          for (let k = 0; k < tmp.length; k++) {
            const c = tmp[k];
            if (c.x0 < x0) x0 = c.x0; if (c.x1 > x1) x1 = c.x1;
            if (c.z0 < z0) z0 = c.z0; if (c.z1 > z1) z1 = c.z1;
          }
          sp = Number.isFinite(x0) ? { x0, x1, z0, z1 } : { x0: pr.position.x, x1: pr.position.x, z0: pr.position.z, z1: pr.position.z };
          if (pr.userData) pr.userData.__hkWorldColSpan = sp;
        }
        if (body.x < sp.x0 - 4.2 || body.x > sp.x1 + 4.2 || body.z < sp.z0 - 4.2 || body.z > sp.z1 + 4.2) continue;
        window.HKProps.getWorldColliders(pr, pCols);
      }
      if (pCols.length && typeof window.HKProps.resolveCircleAgainstColliders === 'function') {
        const probe = { x: body.x, z: body.z };
        const rp = window.HKProps.resolveCircleAgainstColliders(probe, r, y0, y1, pCols);
        if (rp && rp.hit) {
          const depth = Math.hypot(probe.x - body.x, probe.z - body.z) || 0.05;
          if (!worst || depth > worst.depth) worst = { label: 'HKProps_v32', depth, box: null };
        }
      }
    }
    return worst;
  };

  /** 命中第一个触发体（植被）；返回 null 或 zone */
  world.triggerAt = function (x, y, z, pad) {
    pad = pad || 0;
    for (let i = 0; i < world.zones.length; i++) {
      const zn = world.zones[i];
      if (Math.abs(y - zn.y) > (zn.h * 0.5 + 0.6 + pad)) continue;
      if (Math.hypot(x - zn.x, z - zn.z) < zn.r + pad) return zn;
    }
    return null;
  };

  /** 某个点上方最高的实心顶面（踩上去用，含 HKProps climbable 石阶/台阶/岩石） */
  world.floorAt = function (x, z, curY, maxStep) {
    maxStep = maxStep === undefined ? 0.48 : maxStep;
    let y = -Infinity;
    const near = world.queryCells(x, z, 0.02, _list);
    for (let k = 0; k < near.length; k++) {
      const b = near[k];
      if (x < b.x0 || x > b.x1 || z < b.z0 || z > b.z1) continue;
      if (b.y1 <= curY + maxStep && b.y1 > y) y = b.y1;
    }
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
        const topY = window.HKProps.queryClimbableTopY(x, z, curY, Math.max(maxStep, 0.48), climbCols);
        if (topY > y && topY > -5.0) y = topY;
      }
    }
    const baseY = ctx.groundYAt ? ctx.groundYAt(x, z) : 0;
    return y === -Infinity ? baseY : Math.max(y, baseY);
  };

  world.registerBoxes = function (extraBoxes) {
    if (!Array.isArray(extraBoxes) || !extraBoxes.length) return world.stats();
    for (let i = 0; i < extraBoxes.length; i++) world.boxes.push(extraBoxes[i]);
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (let i = 0; i < world.boxes.length; i++) {
      const b = world.boxes[i];
      if (b.x0 < minX) minX = b.x0; if (b.x1 > maxX) maxX = b.x1;
      if (b.z0 < minZ) minZ = b.z0; if (b.z1 > maxZ) maxZ = b.z1;
    }
    minX -= CELL; maxX += CELL; minZ -= CELL; maxZ += CELL;
    const nx = Math.max(1, Math.ceil((maxX - minX) / CELL));
    const nz = Math.max(1, Math.ceil((maxZ - minZ) / CELL));
    world.bounds = { minX, minZ, nx, nz };
    const cells = new Array(nx * nz);
    for (let b = 0; b < world.boxes.length; b++) {
      const bx = world.boxes[b];
      const i0 = Math.max(0, Math.floor((bx.x0 - minX) / CELL)), i1 = Math.min(nx - 1, Math.floor((bx.x1 - minX) / CELL));
      const j0 = Math.max(0, Math.floor((bx.z0 - minZ) / CELL)), j1 = Math.min(nz - 1, Math.floor((bx.z1 - minZ) / CELL));
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) {
        const k = i * nz + j;
        (cells[k] || (cells[k] = [])).push(b);
      }
    }
    world.grid = cells;
    world.built = true;
    return world.stats();
  };
  HK.Collide = world;
  HKAnimalCtx.reg({ collideWorld: world });
})(HKAnimalCtx.data);

/* ========== /src/shell/collide.js ========== */
/* ========== src/kit/scene-kit.js ========== */
/* ============================================================================
 * shared/scene-kit.js —— 三渲二材质、画布贴图、SDF 与表面放样网（跨物种共用）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L5898–L6075（178 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
// SOURCE BEGIN —— 下面每一行都与源文件逐字节相同，禁止手改
  const _wToonCache = new Map();
  function toon(hex, opts = {}) {
    const side = opts.side || T.FrontSide;
    const transparent = !!opts.transparent;
    const opacity = opts.opacity ?? 1.0;
    const vertexColors = !!opts.vertexColors;
    const wKey = (!opts.map && !opts.unique) ? `${hex}|${side}|${transparent?1:0}|${opacity}|${vertexColors?1:0}` : null;
    if (wKey && _wToonCache.has(wKey)) return _wToonCache.get(wKey);
    const cfg = { color: hex, gradientMap: gradMap, side, transparent, opacity, vertexColors };
    if (opts.map) cfg.map = opts.map;
    const mat = new T.MeshToonMaterial(cfg);
    if (wKey) _wToonCache.set(wKey, mat);
    return mat;
  }
  const highResSphere = new T.SphereGeometry(1, 18, 12);
  function makeCanvasTex(w, h, drawFn) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const ctx = c.getContext && c.getContext('2d');
    if (!ctx) return null;
    drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.wrapS = T.RepeatWrapping; tex.wrapT = T.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }

  // ============================================================================
  // SDF 隐式平滑融合 + Surface Nets 单网格提取 + Taubin 保体积平滑引擎
  // 真正将躯干、脖颈、头骨、颊毛、吻部、四肢、三趾软爪与大尾融为一整张无接缝素体网格！
  // ============================================================================
  function smin(a, b, k) {
    const h = Math.max(k - Math.abs(a - b), 0.0) / k;
    return Math.min(a, b) - h * h * k * 0.25;
  }
  function sdCapsule(px, py, pz, ax, ay, az, bx, by, bz, rA, rB) {
    const pax = px - ax, pay = py - ay, paz = pz - az;
    const bax = bx - ax, bay = by - ay, baz = bz - az;
    const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz + 1e-8), 0.0, 1.0);
    const dx = pax - bax * h, dy = pay - bay * h, dz = paz - baz * h;
    return Math.hypot(dx, dy, dz) - (rA + (rB - rA) * h);
  }
  function sdEllipsoid(px, py, pz, cx, cy, cz, rx, ry, rz) {
    const x = (px - cx) / rx, y = (py - cy) / ry, z = (pz - cz) / rz;
    const k0 = Math.hypot(x, y, z);
    if (k0 < 1e-6) return -Math.min(rx, ry, rz);
    const k1 = Math.hypot(x / rx, y / ry, z / rz);
    return k0 * (k0 - 1.0) / k1;
  }
  function buildSurfaceNetGeo(sdfFn, boundsMin, boundsMax, step, smoothPasses = 3) {
    const nx = Math.ceil((boundsMax[0] - boundsMin[0]) / step) + 1;
    const ny = Math.ceil((boundsMax[1] - boundsMin[1]) / step) + 1;
    const nz = Math.ceil((boundsMax[2] - boundsMin[2]) / step) + 1;
    const nxy = nx * ny;
    const vals = new Float32Array(nx * ny * nz);
    for (let k = 0; k < nz; k++) {
      const z = boundsMin[2] + k * step;
      for (let j = 0; j < ny; j++) {
        const y = boundsMin[1] + j * step;
        const row = k * nxy + j * nx;
        for (let i = 0; i < nx; i++) {
          vals[row + i] = sdfFn(boundsMin[0] + i * step, y, z);
        }
      }
    }
    const cellVert = new Int32Array(nx * ny * nz).fill(-1);
    const pos = [];
    const C_OFF = [[0,0,0],[1,0,0],[0,1,0],[1,1,0],[0,0,1],[1,0,1],[0,1,1],[1,1,1]];
    const EDGES = [[0,1],[2,3],[4,5],[6,7],[0,2],[1,3],[4,6],[5,7],[0,4],[1,5],[2,6],[3,7]];
    const cv = new Float32Array(8);
    for (let k = 0; k < nz - 1; k++) {
      for (let j = 0; j < ny - 1; j++) {
        for (let i = 0; i < nx - 1; i++) {
          let mask = 0;
          for (let c = 0; c < 8; c++) {
            const v = vals[(k + C_OFF[c][2]) * nxy + (j + C_OFF[c][1]) * nx + (i + C_OFF[c][0])];
            cv[c] = v;
            if (v < 0) mask |= (1 << c);
          }
          if (mask === 0 || mask === 255) continue;
          let sx = 0, sy = 0, sz = 0, cnt = 0;
          for (let e = 0; e < 12; e++) {
            const a = EDGES[e][0], b = EDGES[e][1];
            if ((cv[a] < 0) !== (cv[b] < 0)) {
              const t = cv[a] / (cv[a] - cv[b]);
              sx += C_OFF[a][0] + (C_OFF[b][0] - C_OFF[a][0]) * t;
              sy += C_OFF[a][1] + (C_OFF[b][1] - C_OFF[a][1]) * t;
              sz += C_OFF[a][2] + (C_OFF[b][2] - C_OFF[a][2]) * t;
              cnt++;
            }
          }
          const vid = pos.length / 3;
          cellVert[k * nxy + j * nx + i] = vid;
          pos.push(boundsMin[0] + (i + sx / cnt) * step, boundsMin[1] + (j + sy / cnt) * step, boundsMin[2] + (k + sz / cnt) * step);
        }
      }
    }
    const idx = [];
    const emitQuad = (a, b, c, d, flip) => {
      if (a < 0 || b < 0 || c < 0 || d < 0) return;
      if (flip) idx.push(a, d, c, a, c, b);
      else idx.push(a, b, c, a, c, d);
    };
    // 沿 X / Y / Z 内部过零边生成严格朝外的流形四边形
    for (let k = 1; k < nz - 1; k++) {
      for (let j = 1; j < ny - 1; j++) {
        for (let i = 1; i < nx - 1; i++) {
          const v0 = vals[k * nxy + j * nx + i];
          const s0 = v0 < 0;
          // X 边: (i,j,k) -> (i+1,j,k)
          if (s0 !== (vals[k * nxy + j * nx + (i + 1)] < 0)) {
            emitQuad(
              cellVert[(k - 1) * nxy + (j - 1) * nx + i],
              cellVert[(k - 1) * nxy + j * nx + i],
              cellVert[k * nxy + j * nx + i],
              cellVert[k * nxy + (j - 1) * nx + i],
              !s0
            );
          }
          // Y 边: (i,j,k) -> (i,j+1,k)
          if (s0 !== (vals[k * nxy + (j + 1) * nx + i] < 0)) {
            emitQuad(
              cellVert[(k - 1) * nxy + j * nx + (i - 1)],
              cellVert[k * nxy + j * nx + (i - 1)],
              cellVert[k * nxy + j * nx + i],
              cellVert[(k - 1) * nxy + j * nx + i],
              !s0
            );
          }
          // Z 边: (i,j,k) -> (i,j,k+1)
          if (s0 !== (vals[(k + 1) * nxy + j * nx + i] < 0)) {
            emitQuad(
              cellVert[k * nxy + (j - 1) * nx + (i - 1)],
              cellVert[k * nxy + (j - 1) * nx + i],
              cellVert[k * nxy + j * nx + i],
              cellVert[k * nxy + j * nx + (i - 1)],
              !s0
            );
          }
        }
      }
    }
    // Taubin 保体积平滑（消除全部体素阶梯感，同时绝不萎缩脚趾与尖耳细节！）
    const vCount = pos.length / 3;
    const pArr = new Float32Array(pos);
    const tmpArr = new Float32Array(pos.length);
    const adj = Array.from({ length: vCount }, () => []);
    for (let t = 0; t < idx.length; t += 3) {
      const a = idx[t], b = idx[t + 1], c = idx[t + 2];
      adj[a].push(b, c); adj[b].push(a, c); adj[c].push(a, b);
    }
    const smoothStep = (factor) => {
      for (let i = 0; i < vCount; i++) {
        const nb = adj[i], nLen = nb.length;
        if (!nLen) { tmpArr[i*3] = pArr[i*3]; tmpArr[i*3+1] = pArr[i*3+1]; tmpArr[i*3+2] = pArr[i*3+2]; continue; }
        let ax = 0, ay = 0, az = 0;
        for (let m = 0; m < nLen; m++) { const k = nb[m] * 3; ax += pArr[k]; ay += pArr[k+1]; az += pArr[k+2]; }
        ax /= nLen; ay /= nLen; az /= nLen;
        tmpArr[i*3]     = pArr[i*3]     + (ax - pArr[i*3])     * factor;
        tmpArr[i*3 + 1] = pArr[i*3 + 1] + (ay - pArr[i*3 + 1]) * factor;
        tmpArr[i*3 + 2] = pArr[i*3 + 2] + (az - pArr[i*3 + 2]) * factor;
      }
      pArr.set(tmpArr);
    };
    for (let pass = 0; pass < smoothPasses; pass++) {
      smoothStep(0.46);
      smoothStep(-0.48);
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pArr, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // ============================================================================
  // 鸟类通用精模与微动套件（DioramaAvianKit — v2.3 规范）
  // 含：2段可折叠真羽翼、可张合上下喙、鸟类快转头定点扫视微动层
  // ============================================================================
  // 一体连续翼型 3 骨蒙皮羽翼（前缘圆润、后缘流畅收薄、真实机翼拱弧，彻底告别“土豆+叉子”拼接翼！）

/* ========== /src/kit/scene-kit.js ========== */
/* ========== src/animals/_parts.js ========== */
/* ============================================================================
 * shared/animals/_parts.js —— 通用解剖部件：双态羽翼/喙/飞行副骨/放样躯干/头/耳/须/四肢/尾/眼/口/次级运动
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L6076–L7149（1074 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
// SOURCE BEGIN —— 下面每一行都与源文件逐字节相同，禁止手改
  function createFeatheredWing(parent, side, opts) {
    const span = opts.span || 0.36;
    const rootChord = opts.chord || 0.14;
    const maxThick = opts.thick || 0.018;
    const sweepBack = opts.sweepBack ?? 0.08;
    const foldLen = opts.foldLen || (span * 0.56);
    const foldH = opts.foldH || (rootChord * 0.62);
    const foldThick = opts.foldThick || (maxThick * 0.95);
    const bodyR = opts.bodyR || 0.095; // 躯干截面半径：让合翼内弧自然包覆躯干，正面零“竖煎饼”台阶！
    const foldDropY = opts.foldDropY ?? 0.016;
    const tipMat = opts.tipMat || opts.foldMat || opts.mat;

    const wingRoot = group(parent, 0, 0, 0);

    // === A. 收拢态：贴体包覆躯干弧度的多层叠羽精模（主翼覆羽壳 + 次级羽阶 + 4片错落初级飞羽尖）===
    const foldPivot = group(wingRoot, 0, 0, 0);

    // A1. 主翼表面共形包覆壳（直接采样躯干真实 3D 表面 surfX(y, z)：俯视零“()”浮空缝、侧视零躯干穿模！）
    const fSegU = 22, fSegV = 18;
    const fPos = [], fUvs = [], fIdx = [];
    const surfFn = opts.sampleSurfaceX || null;
    const [mWx, mWy, mWz] = opts.mountBodyPos || [0, 0, 0];
    for (let i = 0; i <= fSegU; i++) {
      const u = i / fSegU; // 0=肩前完全吃进躯干表皮 -> 1=后掠翼尖
      const z = (opts.foldFrontOffset ?? (foldLen * 0.08)) - u * foldLen;
      const hEnv = (i === 0 || i === fSegU) ? 0.002 : Math.pow(Math.sin(Math.pow(u, 0.78) * Math.PI), 0.76);
      const halfH = foldH * 0.5 * hEnv;
      // 厚度在肩前 u=0 处平滑归零融入躯干，中段柔和隆起呈现饱满覆羽厚度
      const thick = (i === 0 || i === fSegU) ? 0.0008 : foldThick * Math.pow(Math.sin(Math.pow(u, 0.75) * Math.PI), 0.85);
      const cy = Math.sin(u * Math.PI * 0.68) * foldDropY * 0.32 - u * foldDropY;

      for (let j = 0; j <= fSegV; j++) {
        const a = (j / fSegV) * TAU; // a=0 上缘, a=PI/2 外羽面, a=PI 下缘, a=3PI/2 内贴面
        const ca = Math.cos(a), sa = Math.sin(a);
        const yOff = ca * halfH;
        const yLoc = cy + yOff;
        let xLoc;
        if (surfFn) {
          // 真实表面共形投影：内面吃进表皮 3.5mm 杜绝缝隙，外面从表皮顺滑鼓起 +thick 杜绝穿模！
          const surfX = surfFn(mWy + yLoc, mWz + z);
          const baseLocalX = surfX - mWx;
          const depthOffset = sa >= 0 ? (-0.0025 + sa * thick) : (-0.005 + sa * 0.002);
          xLoc = side * (baseLocalX + depthOffset);
        } else {
          const rearTaper = u > 0.62 ? Math.pow((u - 0.62) / 0.38, 1.6) * (opts.rearInset ?? 0.016) : 0;
          const frontTaper = u < 0.16 ? Math.pow((0.16 - u) / 0.16, 1.8) * 0.008 : 0;
          const insetX = side * ((opts.midOutset ?? 0.008) * Math.sin(u * Math.PI) - rearTaper - frontTaper);
          const wrapX = -0.34 * (yOff * yOff) / (2.0 * Math.max(0.05, bodyR));
          xLoc = insetX + side * (wrapX + sa * thick * (sa >= 0 ? 1.0 : 0.25));
        }
        fPos.push(xLoc, yLoc, z);
        fUvs.push(u, 0.5 - ca * 0.48);
      }
    }
    const fStride = fSegV + 1;
    for (let i = 0; i < fSegU; i++) {
      for (let j = 0; j < fSegV; j++) {
        const a = i * fStride + j, b = (i + 1) * fStride + j, c = (i + 1) * fStride + (j + 1), d = i * fStride + (j + 1);
        if (side > 0) fIdx.push(a, d, b, b, d, c);
        else fIdx.push(a, b, d, b, c, d);
      }
    }
    const fGeo = new T.BufferGeometry();
    fGeo.setAttribute('position', new T.Float32BufferAttribute(fPos, 3));
    fGeo.setAttribute('uv', new T.Float32BufferAttribute(fUvs, 2));
    fGeo.setIndex(fIdx);
    fGeo.computeVertexNormals();
    const foldMesh = mesh(fGeo, opts.foldMat || opts.mat, foldPivot, true, true);

    // A2. 4 片错落叠瓦初级飞羽尖 + 2 片肩覆羽层（赋予清晰的二次元层次羽剪影！）
    const makeFeatherBlade = (len, w, th, mat, px, py, pz, rx, ry, rz) => {
      const bU = 10, bV = 10;
      const bp = [], buv = [], bi = [];
      for (let i = 0; i <= bU; i++) {
        const u = i / bU;
        const zz = -u * len;
        const we = (i === 0 || i === bU) ? 0.001 : Math.pow(Math.sin(Math.pow(u, 0.72) * Math.PI), 0.72);
        const te = (i === 0 || i === bU) ? 0.0005 : th * (1 - 0.65 * u) * Math.sin(u * Math.PI);
        const yy = Math.sin(u * Math.PI) * len * 0.04;
        for (let j = 0; j <= bV; j++) {
          const a = (j / bV) * TAU;
          const ca = Math.cos(a), sa = Math.sin(a);
          bp.push(side * sa * te, yy + ca * w * 0.5 * we, zz);
          buv.push(u, 0.5 - ca * 0.45);
        }
      }
      const st = bV + 1;
      for (let i = 0; i < bU; i++) {
        for (let j = 0; j < bV; j++) {
          const a = i * st + j, b = (i + 1) * st + j, c = (i + 1) * st + (j + 1), d = i * st + (j + 1);
          if (side > 0) bi.push(a, d, b, b, d, c);
          else bi.push(a, b, d, b, c, d);
        }
      }
      const bg = new T.BufferGeometry();
      bg.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
      bg.setAttribute('uv', new T.Float32BufferAttribute(buv, 2));
      bg.setIndex(bi);
      bg.computeVertexNormals();
      const bm = mesh(bg, mat, foldPivot, true, true);
      bm.position.set(px, py, pz);
      bm.rotation.set(rx, ry, rz);
      return bm;
    };
    // 4 片阶梯错落初级飞羽尖（从翼中后部自然伸向尾端，轮廓优雅灵动）
    const tipYawSign = opts.tuckTipsInward ? -1 : 1;
    const tipLenScale = opts.tuckTipsInward ? 0.65 : 1.0;
    for (let k = 0; k < 4; k++) {
      const fk = k / 3;
      const bLen = foldLen * (0.32 + fk * 0.10) * tipLenScale;
      const bW = foldH * (0.24 - fk * 0.04);
      const pz = -foldLen * (0.50 + fk * 0.09);
      const py = foldH * (0.10 - fk * 0.09) - foldDropY * (0.50 + fk * 0.20);
      let px;
      if (surfFn) {
        const sxSurf = surfFn(mWy + py, mWz + pz);
        px = side * ((sxSurf - mWx) + foldThick * (0.28 - fk * 0.08));
      } else {
        px = side * (foldThick * (0.50 - fk * 0.10) + (opts.midOutset ?? 0.008) * 0.45 - fk * 0.006);
      }
      makeFeatherBlade(bLen, bW, foldThick * 0.20, tipMat, px, py, pz, -0.02 - fk * 0.02, side * tipYawSign * (0.12 + fk * 0.05), side * (-0.04 + fk * 0.03));
    }

    // === B. 展开态：3 骨流线弧面大翼展飞翼（后缘带柔和飞羽锯齿波浪轮廓）===
    const uSegs = 26, vSegs = 16;
    const pos = [], uvs = [], idx = [], sIdx = [], sWgt = [];
    for (let i = 0; i <= uSegs; i++) {
      const u = i / uSegs;
      const x = side * u * span;
      const baseChord = (i === uSegs) ? 0.01 : Math.pow(Math.sin(Math.pow(clamp(u * 0.92 + 0.08, 0, 1), 0.78) * Math.PI), 0.72);
      // 外翼后缘增加柔和飞羽分瓣起伏，剪影更精致
      const featherRipple = u > 0.45 && i < uSegs ? (1.0 + Math.sin(u * Math.PI * 14.0) * 0.045 * (u - 0.45)) : 1.0;
      // 翼根圆角过渡：u<0.16 时弦长与厚度一起收到 6%，管口自然收成一个小圆头，
      // 而不是「一整块宽板突然截断」。配合 openPivot 埋进躯干的 3cm，翼根就完全藏在体侧轮廓里。
      const rootX = clamp(u / 0.16, 0, 1);
      const rootEase = 0.06 + 0.94 * (rootX * rootX * (3 - 2 * rootX));
      const chord = rootChord * Math.max(0.01, baseChord * featherRipple) * rootEase;
      const zLead = Math.sin(u * Math.PI * 0.65) * rootChord * 0.24 - u * u * sweepBack;
      const thick = (i === uSegs) ? 0.0005 : maxThick * (1.0 - 0.72 * u) * Math.sqrt(Math.max(0.04, baseChord)) * rootEase;
      // 真拱度：中弧线向上隆 4.5%~6.5% 弦长（旧版只是把上下表面等量鼓起来 = 对称透镜，看着像板子）
      const camberAmt = chord * (0.045 + 0.020 * Math.sin(u * Math.PI));
      const yArch = Math.sin(u * Math.PI * 0.85) * span * 0.045;

      const bf = clamp(u, 0, 0.9999) * 2.0;
      const b0 = Math.floor(bf), b1 = Math.min(2, b0 + 1);
      const w1 = bf - b0, w0 = 1 - w1;

      for (let j = 0; j <= vSegs; j++) {
        const a = (j / vSegs) * TAU;
        const t = (1 - Math.cos(a)) * 0.5;
        const sa = Math.sin(a);
        // NACA 式厚度分布：前缘圆润、后缘收尖。归一化到峰值 = 1，保持与原厚度一致
        const ytRaw = 1.4845 * Math.sqrt(t) - 0.63 * t - 1.758 * t * t + 1.4215 * t * t * t - 0.5075 * t * t * t * t;
        const yt = Math.max(0, ytRaw) / 0.55;
        const yc = camberAmt * Math.sin(Math.PI * Math.pow(clamp(t, 0, 1), 0.85));
        const z = zLead - t * chord;
        const y = yArch + yc + sa * thick * 0.5 * yt;
        pos.push(x, y, z);
        uvs.push(u, t);
        sIdx.push(b0, b1, 0, 0);
        sWgt.push(w0, w1, 0, 0);
      }
    }
    const stride = vSegs + 1;
    for (let i = 0; i < uSegs; i++) {
      for (let j = 0; j < vSegs; j++) {
        const a = i * stride + j, b = (i + 1) * stride + j, c = (i + 1) * stride + (j + 1), d = i * stride + (j + 1);
        if (side > 0) idx.push(a, b, d, b, c, d);
        else idx.push(a, d, b, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(sIdx, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(sWgt, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const openPivot = group(wingRoot, 0, 0, 0);
    // 展开态的翼根必须**埋进躯干里**（按翼展 10%，最多 3cm）：翅膀抬起 40~50° 时，如果翼根正好
    // 贴在体表，翼面会以翼根为轴整片转出去，体表与翼根之间直接裂开一条缝 —— 俯视就是「翅膀悬空」。
    // 真实鸟的翼根藏在体侧轮廓以内，这里照做（foldPivot 的贴体壳不受影响）。
    openPivot.position.set(-side * Math.min(0.030, span * 0.10), 0, 0);
    const w0 = new T.Bone(); w0.position.set(0, 0, 0);
    const w1 = new T.Bone(); w1.position.set(side * span * 0.48, 0, 0); w0.add(w1);
    const w2 = new T.Bone(); w2.position.set(side * span * 0.52, 0, -sweepBack * 0.45); w1.add(w2);
    const sm = new T.SkinnedMesh(geo, opts.mat);
    sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.add(w0); openPivot.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(new T.Skeleton([w0, w1, w2]));

    // 双态丝滑切换
    // ⚠ 「贴体壳」的职责是**贴住躯干**，不是扮演张开的翅膀。旧版在壳还是满尺寸的时候
    //   就按 lift=(1-fk)/0.65 给它套上 0.14/0.24/0.18 的旋转，0.22m 长的壳远端直接被甩出
    //   躯干 ~3cm（实测 fk=0.60 时 rot=[0.086,0.147,0.108]），画面上就是「翅膀悬空/脱体」。
    //   现在只有**壳已经开始缩小**（fk<0.52）时才允许一个 ≤5° 的翻起，满尺寸时旋转恒为 0。
    const setWingPose = (foldK, flapZ, whipZ = 0) => {
      const fk = clamp(foldK, 0, 1);
      const showOpen = fk < 0.52;
      const showFold = fk >= 0.34;
      foldPivot.visible = showFold;
      sm.visible = showOpen;
      if (showFold) {
        const s = clamp((fk - 0.34) / 0.18, 0.01, 1);        // 0.34→0（缩没），0.52→1（满尺寸贴体）
        const peel = clamp((0.52 - fk) / 0.18, 0, 1);        // 只有缩小过程才允许离开躯干
        foldPivot.scale.set(s, s, s);
        foldPivot.position.set(0, peel * 0.004, 0);
        foldPivot.rotation.set(peel * 0.05, side * peel * 0.06, side * (peel * 0.05 + flapZ * 0.05 * peel));
      }
      if (showOpen) {
        const openK = clamp((0.52 - fk) / 0.52, 0.04, 1);
        openPivot.scale.set(openK, 1.0, mix(0.65, 1.0, openK));
        w0.rotation.set(0.06, side * 0.12, flapZ);
        w1.rotation.set(0, side * 0.08, whipZ);
        w2.rotation.set(0, 0, whipZ * 0.82);
      }
    };
    setWingPose(1, 0, 0);
    return { root: wingRoot, mesh: sm, foldMesh, foldPivot, bones: [w0, w1, w2], setWingPose };
  }

  function createArticulatedBeak(parent, opts) {
    const bg = group(parent, 0, 0, 0);
    const len = opts.len || 0.08, w = opts.w || 0.024, h = opts.h || 0.016;
    const mat = opts.mat, tipMat = opts.tipMat || null;
    const mouthDark = toon(0x522622);
    const upper = group(bg, 0, 0, 0);
    const lower = group(bg, 0, -h * 0.05, 0);

    // 辅助：生成平滑双色渐变锥形喙（绝不用额外拼一个大圆锥在尖端导致“鱼叉三角形”！）
    const makeTaperedBeakGeo = (rW, rH, bLen, isUpper, baseColor, tipColor) => {
      const segZ = 10, segR = 12;
      const bp = [], bi = [], bc = [];
      const cBase = new T.Color(baseColor || 0xf0bd3a);
      const cTip = new T.Color(tipColor || baseColor || 0xf0bd3a);
      const tmpC = new T.Color();
      for (let i = 0; i <= segZ; i++) {
        const u = i / segZ; // 0=喙根(深嵌头内) -> 1=光滑锐尖
        const z = -bLen * 0.10 + u * bLen * 1.10;
        const radK = Math.pow(Math.max(0.004, 1 - u), 0.92);
        const dropY = isUpper ? (-u * u * rH * 0.25) : (u * u * rH * 0.12);
        const tipBlend = tipColor ? clamp((u - 0.68) / 0.22, 0, 1) : 0;
        tmpC.copy(cBase).lerp(cTip, tipBlend);
        for (let j = 0; j <= segR; j++) {
          const a = (j / segR) * TAU;
          const ca = Math.cos(a), sa = Math.sin(a);
          // 上喙底面微平、上背圆拱；下喙顶面微平、下底圆拱，闭合时严丝合缝零缝隙！
          let yOff;
          if (isUpper) yOff = ca >= 0 ? ca * rH * radK : ca * rH * 0.22 * radK;
          else yOff = ca <= 0 ? ca * rH * 0.78 * radK : ca * rH * 0.22 * radK;
          bp.push(sa * rW * radK, yOff + dropY, z);
          bc.push(tmpC.r, tmpC.g, tmpC.b);
        }
      }
      const st = segR + 1;
      for (let i = 0; i < segZ; i++) {
        for (let j = 0; j < segR; j++) {
          const a = i * st + j, b = (i + 1) * st + j, c = (i + 1) * st + (j + 1), d = i * st + (j + 1);
          bi.push(a, d, b, b, d, c);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(bp, 3));
      g.setAttribute('color', new T.Float32BufferAttribute(bc, 3));
      g.setIndex(bi);
      g.computeVertexNormals();
      return g;
    };

    if (opts.style === 'duck') {
      ellipsoid(bg, mat, 0, 0, 0.002, w * 0.56, h * 0.62, len * 0.26, highResSphere);
      ellipsoid(upper, mat, 0, h * 0.22, len * 0.36, w * 0.54, h * 0.46, len * 0.62, highResSphere);
      if (tipMat) ellipsoid(upper, tipMat, 0, h * 0.18, len * 0.92, w * 0.20, h * 0.22, 0.008, highResSphere);
      ellipsoid(lower, mat, 0, -h * 0.16, len * 0.32, w * 0.45, h * 0.32, len * 0.54, highResSphere);
      ellipsoid(lower, mouthDark, 0, -h * 0.05, len * 0.24, w * 0.34, h * 0.14, len * 0.36, highResSphere);
    } else {
      // 单一体平滑锥形上下喙（白鹭/翠鸟/麻雀通用，顶点色平滑渐变黑尖，零三角形箭头、闭合零缝隙！）
      const baseHex = (mat && mat.color) ? mat.color.getHex() : 0xf0bd3a;
      const tipHex = (tipMat && tipMat.color) ? tipMat.color.getHex() : null;
      const beakMat = toon(0xffffff, { vertexColors: true });
      const uGeo = makeTaperedBeakGeo(w * 0.52, h * 0.62, len, true, baseHex, tipHex);
      const lGeo = makeTaperedBeakGeo(w * 0.46, h * 0.52, len * 0.94, false, baseHex, tipHex);
      mesh(uGeo, beakMat, upper, true, true);
      mesh(lGeo, beakMat, lower, true, true);
    }
    return {
      group: bg, upper, lower,
      setOpen(rad) {
        const a = clamp(rad, 0, 0.40);
        upper.rotation.x = -a * 0.25;
        lower.rotation.x = a;
      }
    };
  }

  function createAvianSecondaryRig(opts) {
    const seed = opts.seed || (Math.random() * 50);
    const st = {
      blinkCd: 2.0 + Math.random() * 2.8, blinkT: 0,
      saccadeCd: 0.9 + Math.random() * 1.8, lookY: 0, lookZ: 0, lookYT: 0, lookZT: 0,
      headSacCd: 1.4 + Math.random() * 2.2, headYawT: 0, headRollT: 0, headYaw: 0, headRoll: 0,
      chirpCd: 2.5 + Math.random() * 3.5, chirpT: 0
    };
    return function updateAvian(t, dt, mode = {}) {
      // 1. 灵动双层鸟眼（正圆扫视 + 眨眼/笑眼/睡眼贴片切换，严禁压扁！）
      if (opts.eyes && opts.eyes.length) {
        st.blinkCd -= dt;
        if (st.blinkCd <= 0) { st.blinkCd = 2.2 + Math.random() * 3.2; st.blinkT = 0.13; }
        if (st.blinkT > 0) st.blinkT = Math.max(0, st.blinkT - dt);
        st.saccadeCd -= dt;
        if (st.saccadeCd <= 0) { st.saccadeCd = 0.8 + Math.random() * 1.6; st.lookYT = (Math.random() - 0.5) * 0.004; st.lookZT = (Math.random() - 0.5) * 0.005; }
        st.lookY = mix(st.lookY, st.lookYT, Math.min(1, dt * 14));
        st.lookZ = mix(st.lookZ, st.lookZT, Math.min(1, dt * 14));
        const eyeMode = mode.eye || (st.blinkT > 0 ? 'sleep' : 'open');
        for (const e of opts.eyes) {
          e.setMode(eyeMode);
          if (eyeMode === 'open') { e.pupilPivot.position.y = st.lookY; e.pupilPivot.position.z = st.lookZ; }
        }
      }
      // 2. 鸟类标志性快速转头定点扫视（Head Saccade）
      if (opts.allowHeadSaccade !== false) {
        st.headSacCd -= dt;
        if (st.headSacCd <= 0) {
          st.headSacCd = 1.3 + Math.random() * 2.2;
          st.headYawT = (Math.random() - 0.5) * 0.44;
          st.headRollT = (Math.random() - 0.5) * 0.22;
        }
        const k = mode.suppressSaccade ? 0 : 1;
        st.headYaw = mix(st.headYaw, st.headYawT * k, Math.min(1, dt * 11));
        st.headRoll = mix(st.headRoll, st.headRollT * k, Math.min(1, dt * 11));
      }
      // 3. 上下喙随机轻鸣或动作指定开合
      if (opts.beak) {
        st.chirpCd -= dt;
        if (st.chirpCd <= 0) { st.chirpCd = 2.8 + Math.random() * 4.0; st.chirpT = 0.35; }
        if (st.chirpT > 0) st.chirpT = Math.max(0, st.chirpT - dt);
        const autoChirp = (mode.eye === 'sleep') ? 0 : (st.chirpT > 0 ? Math.abs(Math.sin(st.chirpT * 18.0)) * 0.14 : 0);
        opts.beak.setOpen(mode.beakOpen ?? autoChirp);
      }
      // 4. 风吹冠羽微颤
      if (opts.plumes) {
        for (let i = 0; i < opts.plumes.length; i++) {
          opts.plumes[i].rotation.x = opts.plumes[i].userData.baseRx + Math.sin(t * 3.8 + seed + i) * 0.08;
          opts.plumes[i].rotation.y = Math.cos(t * 2.7 + seed + i) * 0.06;
        }
      }
      return { headYaw: st.headYaw, headRoll: st.headRoll };
    };
  }

  // 真 4 节脊椎 SkinnedMesh 连续放样躯干（臀b0 -> 腰b1 -> 胸b2 -> 颈b3，支持真实弓背、塌腰伸懒腰与呼吸起伏）
  function createSkinnedLoftBody(parent, mat, rings, segs = 30, radSegs = 24, boneCount = 4, upRef = V(0, 1, 0), rigidHeadFromU = 1.1) {
    const posCrv = new T.CatmullRomCurve3(rings.map(r => V(...r.p)));
    const sampleScalar = (key, u) => {
      const f = u * (rings.length - 1);
      const i = Math.min(rings.length - 2, Math.floor(f));
      const t = f - i;
      const s = t * t * (3 - 2 * t);
      return mix(rings[i][key], rings[i + 1][key], s);
    };
    const pos = [], uvs = [], idx = [], skinIndices = [], skinWeights = [];
    const pushSkin = (u) => {
      // 头部 100% 刚性绑定顶层头骨：彻底杜绝转头/歪头时头皮只转50%而眼睛/鸟喙转100%导致眼喙拉脱悬空！
      if (u >= rigidHeadFromU) {
        skinIndices.push(boneCount - 1, 0, 0, 0);
        skinWeights.push(1.0, 0, 0, 0);
        return;
      }
      const uNorm = rigidHeadFromU < 1.0 ? clamp(u / rigidHeadFromU, 0, 0.9999) : clamp(u, 0, 0.9999);
      const bf = uNorm * (boneCount - 1);
      const b0 = Math.floor(bf), b1 = Math.min(boneCount - 1, b0 + 1);
      const w1 = bf - b0, w0 = 1 - w1;
      skinIndices.push(b0, b1, 0, 0);
      skinWeights.push(w0, w1, 0, 0);
    };
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const c = posCrv.getPointAt(u);
      const tang = posCrv.getTangentAt(u).normalize();
      // 平行传输对称标架：彻底消除垂直 S 形长颈在经过竖直切线时 180° 翻转拧出“竹节断层”的 Bug！
      let right;
      if (Math.abs(tang.x) < 0.92 && Math.abs(upRef.y) > 0.5) {
        right = V(-1, 0, 0).addScaledVector(tang, tang.x);
        right.normalize();
      } else {
        right = new T.Vector3().crossVectors(tang, upRef);
        if (right.lengthSq() < 1e-5) right.set(-1, 0, 0);
        else right.normalize();
      }
      const up = new T.Vector3().crossVectors(right, tang).normalize();
      const rwEff = (i === 0 || i === segs) ? 0.0005 : sampleScalar('rw', u);
      const rhEff = (i === 0 || i === segs) ? 0.0005 : sampleScalar('rh', u);
      const flat = sampleScalar('flat', u);
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * TAU;
        const sa = Math.sin(a), ca = Math.cos(a);
        const yMul = ca < 0 ? (1.0 - flat * 0.25) : 1.0;
        const xOff = sa * rwEff, yOff = ca * rhEff * yMul;
        pos.push(c.x + right.x * xOff + up.x * yOff, c.y + right.y * xOff + up.y * yOff, c.z + right.z * xOff + up.z * yOff);
        uvs.push(j / radSegs, u);
        pushSkin(u);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j, b = (i + 1) * stride + j, c = (i + 1) * stride + (j + 1), d = i * stride + (j + 1);
        idx.push(a, d, b, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeights, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const bones = [];
    const boneWorldPos = [];
    let prevP = V(0, 0, 0);
    for (let bi = 0; bi < boneCount; bi++) {
      const b = new T.Bone();
      const bu = (bi / (boneCount - 1)) * 0.88 + 0.06;
      const bp = posCrv.getPointAt(bu);
      boneWorldPos.push(bp.clone());
      if (bi === 0) b.position.copy(bp);
      else { b.position.copy(bp).sub(prevP); bones[bi - 1].add(b); }
      prevP = bp;
      bones.push(b);
    }
    const sm = new T.SkinnedMesh(geo, mat);
    sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.add(bones[0]);
    parent.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(new T.Skeleton(bones));
    const sampleSurfaceX = (targetY, targetZ) => {
      // 平滑反距离加权表面采样：返回放样网格在 (targetY, targetZ) 处的精确外轮廓半宽（用于眼睛与表面共形合翼零缝贴合！）
      let wSum = 0, xSum = 0, bestX = 0.02, bestD = 1e9;
      for (let i = 0; i < pos.length; i += 3) {
        const px = pos[i], py = pos[i + 1], pz = pos[i + 2];
        if (px <= 0.0005) continue;
        const d2 = (py - targetY) ** 2 + (pz - targetZ) ** 2;
        if (d2 < bestD) { bestD = d2; bestX = px; }
        if (d2 < 0.00065) { // 半径 ~2.5cm 邻域平滑插值
          const w = 1.0 / (d2 + 1e-6);
          wSum += w; xSum += px * w;
        }
      }
      return wSum > 0 ? (xSum / wSum) : bestX;
    };
    return { mesh: sm, bones, bonePos: boneWorldPos, sampleSurfaceX };
  }

  // 一体平滑位移雕塑头部（单网格无接缝雕出吻部、蓬松颊毛、额骨与眼窝）
  function createSculptedHeadGeo(rx, ry, rz, deformFn) {
    const geo = new T.SphereGeometry(1, 36, 26);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i);
      const out = deformFn(nx, ny, nz, rx, ry, rz);
      p.setXYZ(i, out[0], out[1], out[2]);
    }
    p.needsUpdate = true;
    geo.computeVertexNormals();
    return geo;
  }

  // 闭合圆润雕塑耳（宽大贴颅耳根 + 圆润包边 + 自然内凹耳窝）
  function createCuppedEarGeo(w, h, thick = 0.018, cup = 0.012, vSeg = 16, radSeg = 20) {
    const pos = [], uvs = [], idx = [];
    for (let iv = 0; iv <= vSeg; iv++) {
      const v = iv / vSeg;
      const widthScale = iv === vSeg ? 0.002 : Math.pow(1.0 - v * 0.94, 0.56);
      const halfW = w * 0.5 * widthScale;
      const tScale = iv === vSeg ? 0.002 : (1.0 - 0.58 * v);
      const y = v * h;
      const backBend = -0.008 * v * v;
      const cupDepth = cup * Math.sin(v * Math.PI) * widthScale;
      for (let j = 0; j <= radSeg; j++) {
        const u = j / radSeg;
        const ang = u * TAU;
        const x = Math.cos(ang) * halfW;
        const sa = Math.sin(ang);
        let z;
        if (sa >= 0) {
          const centerMask = Math.pow(sa, 1.3);
          z = backBend + thick * 0.28 * tScale * sa - cupDepth * centerMask;
        } else {
          z = backBend + thick * 0.85 * tScale * sa;
        }
        pos.push(x, y, z);
        uvs.push(u, v);
      }
    }
    const stride = radSeg + 1;
    for (let iv = 0; iv < vSeg; iv++) {
      for (let j = 0; j < radSeg; j++) {
        const a = iv * stride + j, b = (iv + 1) * stride + j, c = (iv + 1) * stride + (j + 1), d = iv * stride + (j + 1);
        idx.push(a, b, d, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // 柔和渐细 3D 立体胡须单根几何体
  function createTaperedWhiskerGeo(pts, rBase = 0.0018, segs = 8, radSegs = 5) {
    const crv = new T.CatmullRomCurve3(pts.map(q => V(...q)));
    const frames = crv.computeFrenetFrames(segs, false);
    const pos = [], idx = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = crv.getPointAt(u);
      const r = Math.max(0.00025, rBase * (1.0 - 0.86 * u));
      const N = frames.normals[i], B = frames.binormals[i];
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(p.x + r * (ca * N.x + sa * B.x), p.y + r * (ca * N.y + sa * B.y), p.z + r * (ca * N.z + sa * B.z));
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j, b = (i + 1) * stride + j, c = (i + 1) * stride + (j + 1), d = i * stride + (j + 1);
        idx.push(a, d, b, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  }

  // 真 2 段关节 SkinnedMesh 无缝四肢（上臂/大腿 bone0 + 肘/膝关节 bone1，圆润无毛刺软爪，零脱臼露切面）
  function createSkinnedLimb(parent, mat, pts, rFn, pawFwdAxis = 'x', pawLen = 0.018, segs = 18, radSegs = 14) {
    const crv = new T.CatmullRomCurve3(pts.map(q => V(...q)));
    const pos = [], uvs = [], idx = [], skinIndices = [], skinWeights = [];
    const fwdRef = pawFwdAxis === 'x' ? V(1, 0, 0) : V(0, 0, 1);
    const sideRef = pawFwdAxis === 'x' ? V(0, 0, 1) : V(-1, 0, 0);
    for (let i = 0; i <= segs; i++) {
      const u = i / segs; // 0=肩/髋圆顶(埋入躯干内), 0.48=肘/膝, 1.0=爪底
      const c = crv.getPointAt(u);
      // 顶部平滑收圆(防露出方切面)，底部平滑收圆(防尖刺毛刺)
      const capTop = u < 0.12 ? Math.sin((u / 0.12) * Math.PI * 0.5) : 1.0;
      const capBot = u > 0.90 ? Math.cos(((u - 0.90) / 0.10) * Math.PI * 0.5) : 1.0;
      const rBase = (i === 0 || i === segs) ? 0.0005 : Math.max(0.002, rFn(u) * capTop * capBot);
      const pawBell = u > 0.78 ? Math.sin(clamp((u - 0.78) / 0.22, 0, 1) * Math.PI) : 0;
      const fwdShift = pawLen * 0.65 * pawBell;
      // 2 节关节权重平滑过渡（肘/膝关节 u ∈ [0.34, 0.62]）
      const w1 = clamp((u - 0.34) / 0.28, 0, 1);
      const sw1 = w1 * w1 * (3 - 2 * w1), sw0 = 1 - sw1;
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        const fOff = ca * rBase * (1.0 + 0.38 * pawBell) + fwdShift;
        const sOff = sa * rBase * (1.0 + 0.16 * pawBell);
        const yOff = (i === segs) ? -0.002 : (i === 0 ? 0.006 : 0);
        pos.push(
          c.x + fwdRef.x * fOff + sideRef.x * sOff,
          c.y + yOff,
          c.z + fwdRef.z * fOff + sideRef.z * sOff
        );
        uvs.push(j / radSegs, u);
        skinIndices.push(0, 1, 0, 0);
        skinWeights.push(sw0, sw1, 0, 0);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j, b = (i + 1) * stride + j, c = (i + 1) * stride + (j + 1), d = i * stride + (j + 1);
        idx.push(a, d, b, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeights, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const b0 = new T.Bone(); b0.position.copy(crv.getPointAt(0));
    const b1 = new T.Bone(); b1.position.copy(crv.getPointAt(0.48)).sub(b0.position);
    b0.add(b1);
    const sm = new T.SkinnedMesh(geo, mat);
    sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.add(b0);
    parent.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(new T.Skeleton([b0, b1]));
    const tipProbe = new T.Object3D(); tipProbe.position.copy(crv.getPointAt(1.0)).sub(crv.getPointAt(0.48));
    b1.add(tipProbe);
    return { mesh: sm, upper: b0, lower: b1, knee: b1, tip: tipProbe };
  }

  // 真 SkinnedMesh 5 节链式柔性尾巴
  function createSkinnedTail(parent, mat, pts, rFn, segs = 24, radSegs = 14, boneCount = 5) {
    const crv = new T.CatmullRomCurve3(pts.map(q => V(...q)));
    const frames = crv.computeFrenetFrames(segs, false);
    const pos = [], uvs = [], idx = [], skinIndices = [], skinWeights = [];
    const pushSkin = (u) => {
      const bf = clamp(u, 0, 0.9999) * (boneCount - 1);
      const b0 = Math.floor(bf), b1 = Math.min(boneCount - 1, b0 + 1);
      const w1 = bf - b0, w0 = 1 - w1;
      skinIndices.push(b0, b1, 0, 0);
      skinWeights.push(w0, w1, 0, 0);
    };
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const p = crv.getPointAt(u);
      const r = (i === segs) ? 0.0006 : Math.max(0.002, rFn(u));
      const N = frames.normals[i], B = frames.binormals[i];
      for (let j = 0; j <= radSegs; j++) {
        const a = (j / radSegs) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        pos.push(p.x + r * (ca * N.x + sa * B.x), p.y + r * (ca * N.y + sa * B.y), p.z + r * (ca * N.z + sa * B.z));
        uvs.push(j / radSegs, u);
        pushSkin(u);
      }
    }
    const stride = radSegs + 1;
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * stride + j, b = (i + 1) * stride + j, c = (i + 1) * stride + (j + 1), d = i * stride + (j + 1);
        idx.push(a, d, b, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndices, 4));
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeights, 4));
    geo.setIndex(idx);
    geo.computeVertexNormals();

    const bones = [];
    let prevP = V(0, 0, 0);
    for (let bi = 0; bi < boneCount; bi++) {
      const b = new T.Bone();
      const bp = crv.getPointAt(bi / (boneCount - 1));
      if (bi === 0) b.position.copy(bp);
      else { b.position.copy(bp).sub(prevP); bones[bi - 1].add(b); }
      prevP = bp;
      bones.push(b);
    }
    const sm = new T.SkinnedMesh(geo, mat);
    sm.castShadow = true; sm.receiveShadow = true; sm.frustumCulled = false;
    sm.add(bones[0]);
    parent.add(sm);
    sm.updateMatrixWorld(true);
    sm.bind(new T.Skeleton(bones));
    return { mesh: sm, bones };
  }

  // 二次元灵动双层眼（绝不压扁眼球！睁眼态正圆大眼+瞳孔随机扫视；闭眼/笑眼/眯眼切换纯正手绘弯月眼贴片）
  const ANIME_EYE_EXPR_TEX = (() => {
    const cache = {};
    const mk = (name, fn) => {
      cache[name] = makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.strokeStyle = '#281d17'; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        fn(ctx, w, h);
      });
    };
    mk('happy', (ctx) => {
      // 治愈弯月笑眼 ^
      ctx.lineWidth = 11;
      ctx.beginPath(); ctx.moveTo(18, 76); ctx.quadraticCurveTo(64, 24, 110, 76); ctx.stroke();
      ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(98, 66); ctx.lineTo(114, 58); ctx.stroke();
    });
    mk('sleep', (ctx) => {
      // 恬静闭眼 u（自然垂睫）
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(18, 52); ctx.quadraticCurveTo(64, 96, 110, 52); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(46, 76); ctx.lineTo(42, 90); ctx.moveTo(82, 76); ctx.lineTo(86, 90); ctx.stroke();
    });
    mk('squint', (ctx) => {
      // 舒服伸懒腰眯眼 >
      ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(22, 40); ctx.quadraticCurveTo(92, 64, 22, 88); ctx.stroke();
    });
    return cache;
  })();

  function buildAnimeEye(parent, irisHex, rx, ry, rz, foxStyle = false) {
    const eg = group(parent, 0, 0, 0);
    // 1. 睁眼层（保持正圆饱满，瞳孔+双高光可独立视线扫视）
    const openGroup = group(eg, 0, 0, 0);
    const irisM = toon(irisHex), pupilM = toon(0x1b1512), hiM = toon(0xffffff);
    ellipsoid(openGroup, irisM, 0, 0, 0, rx, ry, rz, highResSphere);
    const pupilPivot = group(openGroup, rx * 0.28, 0, 0);
    const pupil = ellipsoid(pupilPivot, pupilM, 0, 0, 0, rx * 0.85, ry * 0.72, rz * 0.68, highResSphere);
    const pupilBaseScale = pupil.scale.clone();
    ellipsoid(pupilPivot, hiM, rx * 0.42, ry * 0.36, rz * 0.22, rx * 0.36, ry * 0.32, rz * 0.28, highResSphere);
    ellipsoid(pupilPivot, hiM, rx * 0.38, -ry * 0.30, -rz * 0.22, rx * 0.19, ry * 0.17, rz * 0.17, highResSphere);
    // 柔美贴合上眼线（狐狸模式带微挑丹凤眼尾，随 openGroup 同步显隐）
    if (foxStyle) {
      line(openGroup, [
        [rx * 0.25, ry * 0.92, -rz * 1.08],
        [rx * 0.78, ry * 1.16, 0],
        [rx * 0.15, ry * 1.24, rz * 1.18]
      ], lineInk);
    } else {
      line(openGroup, [
        [rx * 0.3, ry * 1.05, -rz * 0.95],
        [rx * 0.75, ry * 1.18, 0],
        [rx * 0.2, ry * 0.96, rz * 0.95]
      ], lineInk);
    }

    // 2. 闭眼/笑眼/眯眼曲面表情贴片层（沿眼球外凸曲率弯曲并置于表面外侧 rx * 1.04，绝不穿进面颊毛里！）
    const eSize = Math.max(ry, rz) * 2.40;
    const eGeo = new T.PlaneGeometry(eSize, eSize, 6, 6);
    const ep = eGeo.attributes.position;
    for (let i = 0; i < ep.count; i++) {
      const px = ep.getX(i), py = ep.getY(i);
      ep.setZ(i, -(px * px + py * py) * 5.2);
    }
    ep.needsUpdate = true;
    const eMat = new T.MeshBasicMaterial({
      map: ANIME_EYE_EXPR_TEX.happy, transparent: true, alphaTest: 0.08, depthWrite: false,
      side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4
    });
    const exprMesh = new T.Mesh(eGeo, eMat);
    exprMesh.rotation.y = Math.PI * 0.5;
    exprMesh.position.set(rx * 1.06, 0, 0);
    exprMesh.visible = false;
    eg.add(exprMesh);

    let curMode = 'open';
    return {
      group: eg, openGroup, pupilPivot, pupil, pupilBaseScale, exprMesh, irisM,
      setNightGlow(k, glowHex) {
        if (!irisM || !irisM.emissive) return;
        irisM.emissive.setHex(glowHex || irisHex);
        irisM.emissiveIntensity = k * 0.72;
      },
      setMode(mode) {
        if (mode === curMode) return;
        curMode = mode;
        if (mode === 'open') {
          openGroup.visible = true; exprMesh.visible = false;
        } else if (ANIME_EYE_EXPR_TEX[mode]) {
          openGroup.visible = false; exprMesh.visible = true;
          eMat.map = ANIME_EYE_EXPR_TEX[mode]; eMat.needsUpdate = true;
        }
      }
    };
  }

  // 放大版多帧动态手绘嘴巴贴图（idle / sleep / hiss + 3帧动态lick舔舌 + 2帧动态happy呼噜）
  const ANIME_MOUTH_TEXTURES = (() => {
    const cache = {};
    const makeExpr = (name, drawFn) => {
      cache[name] = makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.clearRect(0, 0, w, h);
        ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        drawFn(ctx, w, h);
      });
    };
    const drawBaseW = (ctx, yMid = 46) => {
      ctx.strokeStyle = '#362720'; ctx.lineWidth = 7;
      ctx.beginPath(); ctx.moveTo(64, 22); ctx.lineTo(64, yMid); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(18, yMid + 12); ctx.quadraticCurveTo(42, yMid + 30, 64, yMid);
      ctx.quadraticCurveTo(86, yMid + 30, 110, yMid + 12);
      ctx.stroke();
    };
    makeExpr('idle', (ctx) => drawBaseW(ctx, 48));
    makeExpr('sleep', (ctx) => {
      ctx.strokeStyle = '#4a382f'; ctx.lineWidth = 6;
      ctx.beginPath(); ctx.moveTo(34, 56); ctx.quadraticCurveTo(49, 68, 64, 54); ctx.quadraticCurveTo(79, 68, 94, 56); ctx.stroke();
    });
    const drawAnimeTongue = (ctx, tipX, tipY, halfW) => {
      // 从嘴内自然伸出的日系 U 形小软舌（绝非独立椭圆！）
      ctx.fillStyle = '#f6889a'; ctx.strokeStyle = '#7c2e3a'; ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(64 - halfW, 50);
      ctx.quadraticCurveTo(64 - halfW * 1.05, tipY, tipX, tipY);
      ctx.quadraticCurveTo(64 + halfW * 1.05, tipY, 64 + halfW, 50);
      ctx.closePath();
      ctx.fill(); ctx.stroke();
      // 柔和舌中线
      ctx.strokeStyle = '#d45e72'; ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(64, 54);
      ctx.quadraticCurveTo((64 + tipX) * 0.5, (54 + tipY) * 0.56, tipX, tipY - 8);
      ctx.stroke();
    };
    makeExpr('happy0', (ctx) => {
      // 先画柔和唇线，再画下方开口与干净小粉舌，绝不交叉重叠！
      ctx.fillStyle = '#8b2f3c';
      ctx.beginPath(); ctx.moveTo(36, 52); ctx.quadraticCurveTo(64, 96, 92, 52); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f6889a';
      ctx.beginPath(); ctx.ellipse(64, 72, 16, 12, 0, 0, Math.PI * 2); ctx.fill();
      drawBaseW(ctx, 48);
    });
    makeExpr('happy1', (ctx) => {
      ctx.fillStyle = '#8b2f3c';
      ctx.beginPath(); ctx.moveTo(32, 50); ctx.quadraticCurveTo(64, 104, 96, 50); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f6889a';
      ctx.beginPath(); ctx.ellipse(64, 76, 18, 15, 0, 0, Math.PI * 2); ctx.fill();
      drawBaseW(ctx, 46);
    });
    // 3 帧动态 U 形粉舌（微吐 -> 伸长轻舔 -> 歪向右侧轻舔）
    makeExpr('lick0', (ctx) => {
      ctx.fillStyle = '#92323f';
      ctx.beginPath(); ctx.moveTo(34, 48); ctx.quadraticCurveTo(64, 88, 94, 48); ctx.closePath(); ctx.fill();
      drawAnimeTongue(ctx, 64, 82, 16);
      drawBaseW(ctx, 46);
    });
    makeExpr('lick1', (ctx) => {
      ctx.fillStyle = '#92323f';
      ctx.beginPath(); ctx.moveTo(30, 46); ctx.quadraticCurveTo(64, 102, 98, 46); ctx.closePath(); ctx.fill();
      drawAnimeTongue(ctx, 74, 106, 20);
      drawBaseW(ctx, 44);
    });
    makeExpr('lick2', (ctx) => {
      ctx.fillStyle = '#92323f';
      ctx.beginPath(); ctx.moveTo(30, 46); ctx.quadraticCurveTo(64, 102, 98, 46); ctx.closePath(); ctx.fill();
      drawAnimeTongue(ctx, 54, 104, 20);
      drawBaseW(ctx, 44);
    });
    makeExpr('hiss', (ctx) => {
      ctx.fillStyle = '#8a2b36'; ctx.strokeStyle = '#2d1e18'; ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(20, 48); ctx.quadraticCurveTo(64, 32, 108, 48);
      ctx.quadraticCurveTo(100, 114, 64, 110); ctx.quadraticCurveTo(28, 114, 20, 48);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ec7a8a';
      ctx.beginPath(); ctx.ellipse(64, 92, 22, 12, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#fffdf8';
      ctx.beginPath(); ctx.moveTo(34, 46); ctx.lineTo(42, 70); ctx.lineTo(50, 44); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(78, 44); ctx.lineTo(86, 70); ctx.lineTo(94, 46); ctx.closePath(); ctx.fill();
    });
    return cache;
  })();

  function buildAnimatedMouth(parent, axis = 'x', size = 0.060) {
    const geo = new T.PlaneGeometry(size, size, 6, 4);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i), py = pos.getY(i);
      pos.setZ(i, -(px * px + py * py) * 4.2);
    }
    pos.needsUpdate = true;
    const mat = new T.MeshBasicMaterial({
      map: ANIME_MOUTH_TEXTURES.idle,
      transparent: true, alphaTest: 0.08, depthWrite: false,
      side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2
    });
    const m = new T.Mesh(geo, mat);
    if (axis === 'x') m.rotation.y = Math.PI * 0.5;
    parent.add(m);
    let curExpr = 'idle';
    return {
      mesh: m,
      setExpr(expr) {
        if (expr === curExpr || !ANIME_MOUTH_TEXTURES[expr]) return;
        curExpr = expr;
        mat.map = ANIME_MOUTH_TEXTURES[expr];
        mat.needsUpdate = true;
      }
    };
  }

  // 全五官 + 尾巴 + 耳朵 + 胡须 程序化微动叠加层（Layer 3：灵动扫视眼 + 弯月眼贴片 + 多帧动态贴图嘴）
  function createSecondaryMotionRig(opts) {
    const seed = opts.seed || (Math.random() * 50);
    const noseBaseScale = opts.nose ? opts.nose.scale.clone() : null;
    const st = {
      earCd: [1.0 + Math.random() * 2.0, 1.5 + Math.random() * 2.4],
      earTwitch: [0, 0],
      earRadar: [0, 0],
      earRadarTarget: [0, 0],
      radarCd: 1.8 + Math.random() * 2.2,
      whiskerCd: 1.2 + Math.random() * 2.2,
      whiskerBurst: 0,
      whiskerSweep: 0,
      whiskerSweepTarget: 0,
      sweepCd: 1.6 + Math.random() * 2.4,
      blinkCd: 2.2 + Math.random() * 3.0,
      blinkT: 0,
      saccadeCd: 1.1 + Math.random() * 2.0,
      lookY: 0, lookZ: 0, lookYTarget: 0, lookZTarget: 0,
      noseCd: 1.5 + Math.random() * 2.5,
      noseBurst: 0,
      tailSwishCd: 1.4 + Math.random() * 2.2,
      tailSwishEnv: 0,
      tailSwishDir: 1,
      tailFlickCd: 2.0 + Math.random() * 2.8,
      tailFlickEnv: 0
    };
    return function updateSecondary(t, dt, mood, facial = {}) {
      const isPet     = facial.eye === 'happy' || mood === 'cat_pet_purr' || mood === 'cat_belly_roll' || mood === 'fox_shrine_bow' || mood === 'fox_happy_spin';
      const isSleep   = facial.eye === 'sleep' || mood === 'cat_loaf_nap' || mood === 'fox_tail_sleep';
      const isSquint  = facial.eye === 'squint';
      const isWalk    = mood === 'cat_prowl_walk' || mood === 'fox_trot_patrol';
      const isPlay    = facial.eye === 'alert' || mood === 'fox_snow_pounce' || mood === 'cat_stretch_bow';
      const isStartle = facial.eye === 'startle' || mood === 'cat_startle_arch' || mood === 'fox_startle_leap';
      const isGroom   = mood === 'cat_groom_paw';

      // 1. 5 节柔性尾链波浪（内置步态灵动S浪 + 随机大幅横扫 tailSwish + 随机尾尖轻扬 tailFlick，严禁笔直僵硬！）
      if (opts.tailBones && opts.tailBones.length) {
        st.tailSwishCd -= dt;
        if (st.tailSwishCd <= 0) {
          st.tailSwishCd = isWalk ? (1.1 + Math.random() * 1.8) : (1.8 + Math.random() * 2.8);
          st.tailSwishEnv = 1.0;
          st.tailSwishDir = Math.random() > 0.5 ? 1 : -1;
        }
        if (st.tailSwishEnv > 0) st.tailSwishEnv = Math.max(0, st.tailSwishEnv - dt * 1.45);
        st.tailFlickCd -= dt;
        if (st.tailFlickCd <= 0) {
          st.tailFlickCd = 1.6 + Math.random() * 2.6;
          st.tailFlickEnv = 1.0;
        }
        if (st.tailFlickEnv > 0) st.tailFlickEnv = Math.max(0, st.tailFlickEnv - dt * 2.1);

        const tailMode = facial.tail || (isStartle ? 'bristle' : isSleep ? 'curl' : isPet ? 'happy' : isWalk ? 'walk' : isPlay ? 'alert' : 'idle');
        const speed = tailMode === 'bristle' ? 16.0 : tailMode === 'happy' ? 9.5 : tailMode === 'walk' ? 5.8 : tailMode === 'curl' ? 0.7 : 1.9;
        const ampY  = tailMode === 'bristle' ? 0.06 : tailMode === 'happy' ? 0.30 : tailMode === 'walk' ? 0.25 : tailMode === 'curl' ? 0.04 : 0.18;
        const ampP  = tailMode === 'bristle' ? 0.04 : tailMode === 'happy' ? 0.12 : tailMode === 'walk' ? 0.14 : tailMode === 'alert' ? 0.12 : 0.07;
        const isWrap = (tailMode === 'pillow_curl' || tailMode === 'groom_curl' || tailMode === 'sit_wrap' || tailMode === 'chase_curl');
        const curlPerBone = tailMode === 'groom_curl' ? 0.46 : tailMode === 'pillow_curl' ? 0.42 : tailMode === 'chase_curl' ? 0.38 : tailMode === 'sit_wrap' ? 0.30 : tailMode === 'curl' ? 0.28 : 0;
        const liftBias = tailMode === 'bristle' ? 0.34 : tailMode === 'happy' ? 0.14 : tailMode === 'walk' ? 0.12 : tailMode === 'stretch' ? 0.20 : tailMode === 'sit_wrap' ? -0.40 : tailMode === 'pillow_curl' ? -0.44 : tailMode === 'groom_curl' ? -0.22 : 0.05;
        const pitchAxis = opts.tailPitchAxis || 'z';
        const swishWave = Math.sin(st.tailSwishEnv * Math.PI) * st.tailSwishDir;
        const flickWave = Math.sin(st.tailFlickEnv * Math.PI);
        for (let i = 0; i < opts.tailBones.length; i++) {
          const b = opts.tailBones[i];
          const k = (i + 1) / opts.tailBones.length;
          const lag = i * 0.68;
          const noiseY = Math.sin(t * speed - lag + seed) + 0.42 * Math.sin(t * (speed * 0.57) - lag * 1.3 + seed * 1.7);
          const noiseP = Math.sin(t * (speed * 0.86) - lag + seed * 2.3) + 0.35 * Math.cos(t * (speed * 0.43) - lag + seed);
          const randSwish = isWrap ? 0 : (swishWave * 0.22 * (0.35 + 0.85 * k));
          const randFlick = (isWrap || isSleep) ? 0 : (flickWave * 0.18 * k * k);
          // 走路态自然形成柔和 S 型拱弧（尾根微扬、中段微垂、尾尖微翘）+ 随机横扫轻扬
          const walkArc = (tailMode === 'walk') ? (i === 0 ? 0.16 : i === 1 ? -0.10 : i === 2 ? -0.06 : 0.14) : 0;
          const targetY = (isWrap ? (curlPerBone * (i === 0 ? 1.15 : 0.92)) : (curlPerBone * (0.4 + 0.8 * k))) + noiseY * ampY * (isWrap ? 0.18 : (0.35 + 0.85 * k)) + randSwish;
          const targetP = liftBias * (i === 0 ? 0.95 : 0.18) + walkArc + noiseP * ampP * (0.35 + 0.75 * k) + randFlick;
          b.rotation.y = mix(b.rotation.y, targetY, Math.min(1, dt * 10));
          b.rotation[pitchAxis] = mix(b.rotation[pitchAxis], targetP, Math.min(1, dt * 10));
        }
      }

      // 2. 双耳随机抽动 + 雷达转耳 + 飞机耳
      if (opts.ears && opts.ears.length === 2) {
        st.radarCd -= dt;
        if (st.radarCd <= 0) {
          st.radarCd = (mood === 'fox_sit_listen' || mood === 'cat_sit_watch') ? (1.1 + Math.random() * 1.6) : (2.2 + Math.random() * 3.0);
          const dir = (Math.random() - 0.5) * 0.38;
          st.earRadarTarget[0] = dir; st.earRadarTarget[1] = dir * (0.4 + Math.random() * 0.7);
        }
        const flatten = isStartle ? 0.58 : (isPet || isSleep) ? 0.28 : (isPlay ? -0.14 : 0);
        for (let i = 0; i < 2; i++) {
          st.earCd[i] -= dt;
          if (st.earCd[i] <= 0) { st.earCd[i] = 1.4 + Math.random() * 3.2; st.earTwitch[i] = 1.0; }
          if (st.earTwitch[i] > 0) st.earTwitch[i] = Math.max(0, st.earTwitch[i] - dt * 5.6);
          st.earRadar[i] = mix(st.earRadar[i], st.earRadarTarget[i], Math.min(1, dt * 4.5));
          const twitchWave = Math.sin(st.earTwitch[i] * Math.PI * 2.0) * st.earTwitch[i] * 0.26;
          const e = opts.ears[i];
          e.pivot.rotation.x = e.baseRx + e.side * (flatten + twitchWave);
          e.pivot.rotation.y = e.baseRy + (isStartle ? -e.side * 0.25 : st.earRadar[i]);
          e.pivot.rotation.z = e.baseRz - e.side * twitchWave * 0.4;
        }
      }

      // 3. 动态情绪胡须
      if (opts.whiskers && opts.whiskers.length) {
        st.whiskerCd -= dt;
        if (st.whiskerCd <= 0) {
          st.whiskerCd = (isPet || isGroom || isPlay) ? (0.65 + Math.random() * 1.1) : (1.5 + Math.random() * 2.6);
          st.whiskerBurst = 1.0;
        }
        if (st.whiskerBurst > 0) st.whiskerBurst = Math.max(0, st.whiskerBurst - dt * 3.0);
        st.sweepCd -= dt;
        if (st.sweepCd <= 0) { st.sweepCd = 1.8 + Math.random() * 2.6; st.whiskerSweepTarget = (Math.random() - 0.5) * 0.28; }
        st.whiskerSweep = mix(st.whiskerSweep, st.whiskerSweepTarget, Math.min(1, dt * 3.2));

        const moodForward = isStartle ? 0.36 : isPlay ? 0.26 : isWalk ? 0.14 : isSleep ? -0.28 : isPet ? 0.16 : 0.0;
        const moodDroop   = isSleep ? -0.22 : isPet ? 0.14 : isStartle ? 0.16 : isPlay ? 0.08 : -0.04;
        const moodSpread  = isStartle ? 1.48 : isPlay ? 1.32 : isSleep ? 0.62 : 1.0;
        for (const wg of opts.whiskers) {
          for (let wi = 0; wi < wg.strands.length; wi++) {
            const s = wg.strands[wi];
            const phase = seed + wi * 1.35 + (wg.side > 0 ? 0.7 : 0);
            const breath = Math.sin(t * 2.4 + phase) * 0.09;
            const flutter = Math.sin(t * (isStartle ? 38.0 : 28.0) + phase * 2.0) * (isStartle ? 0.16 : st.whiskerBurst * 0.18);
            const fwdRot = wg.side * (moodForward + st.whiskerSweep + breath + flutter);
            const pitchRot = s.basePitch * moodSpread + moodDroop + Math.cos(t * 2.1 + phase) * 0.07 + flutter * 0.5;
            if (wg.forwardAxis === 'x') { s.pivot.rotation.y = s.baseYaw + fwdRot; s.pivot.rotation.x = pitchRot; }
            else { s.pivot.rotation.y = s.baseYaw - fwdRot; s.pivot.rotation.z = wg.side * pitchRot; }
          }
        }
      }

      // 4. 灵动眼睛（严禁压扁眼球！睁眼态瞳孔扫视 + 弯月/闭眼/眯眼贴片自然切换）
      if (opts.eyes && opts.eyes.length) {
        st.blinkCd -= dt;
        if (st.blinkCd <= 0) { st.blinkCd = 2.4 + Math.random() * 3.2; st.blinkT = 0.14; }
        if (st.blinkT > 0) st.blinkT = Math.max(0, st.blinkT - dt);

        st.saccadeCd -= dt;
        if (st.saccadeCd <= 0) {
          st.saccadeCd = 1.0 + Math.random() * 2.2;
          st.lookYTarget = (Math.random() - 0.5) * 0.0052;
          st.lookZTarget = (Math.random() - 0.5) * 0.0065;
        }
        st.lookY = mix(st.lookY, st.lookYTarget, Math.min(1, dt * 10));
        st.lookZ = mix(st.lookZ, st.lookZTarget, Math.min(1, dt * 10));

        const eyeMode = isSleep ? 'sleep' : isSquint ? 'squint' : isPet ? 'happy' : (st.blinkT > 0 && !isStartle) ? 'sleep' : 'open';
        const targetPupilZ = isStartle ? 0.36 : isPlay ? 1.12 : 1.0;
        for (const e of opts.eyes) {
          e.setMode(eyeMode);
          if (eyeMode === 'open') {
            e.pupilPivot.position.y = st.lookY;
            e.pupilPivot.position.z = st.lookZ;
            e.pupil.scale.z = mix(e.pupil.scale.z, e.pupilBaseScale.z * targetPupilZ, Math.min(1, dt * 14));
          }
        }
      }

      // 5. 鼻子呼吸轻嗅 & 随机抽动
      if (opts.nose && noseBaseScale) {
        st.noseCd -= dt;
        if (st.noseCd <= 0) { st.noseCd = (isWalk || isPlay || mood === 'fox_sit_listen') ? (0.8 + Math.random() * 1.2) : (2.0 + Math.random() * 3.0); st.noseBurst = 1.0; }
        if (st.noseBurst > 0) st.noseBurst = Math.max(0, st.noseBurst - dt * 2.8);
        const breathY = Math.sin(t * 2.6 + seed) * 0.0010;
        const twitchY = Math.sin(t * 28.0 + seed) * st.noseBurst * 0.0016;
        opts.nose.position.y = opts.noseBaseY + breathY + twitchY;
        const sc = 1.0 + Math.sin(t * 2.6 + seed) * 0.05 + st.noseBurst * 0.08;
        opts.nose.scale.set(noseBaseScale.x * sc, noseBaseScale.y * sc, noseBaseScale.z * sc);
      }

      // 6. 多帧动态手绘嘴巴贴图切换（大粉舌舔动 + 呼噜张合 + 受惊双虎牙）
      if (opts.mouth) {
        const baseM = facial.mouth || (isStartle ? 'hiss' : isGroom ? 'lick' : isPet ? 'happy' : isSleep ? 'sleep' : 'idle');
        let frameKey = baseM;
        if (baseM === 'lick') {
          const f = Math.floor(t * 6.5) % 4;
          frameKey = f === 0 ? 'lick0' : f === 1 ? 'lick1' : f === 2 ? 'lick2' : 'lick1';
        } else if (baseM === 'happy') {
          frameKey = (Math.floor(t * 4.0) % 2 === 0) ? 'happy0' : 'happy1';
        }
        opts.mouth.setExpr(frameKey);
      }
    };
  }

  const lineInk = new T.LineBasicMaterial({ color: 0x2c221b, transparent: true, opacity: 0.72 });
  const sphere = new T.SphereGeometry(1, 14, 10);
  const smoothStone = new T.SphereGeometry(1, 20, 14);
  const HIT_SPHERE_MAT = new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });
  const HIT_SPHERE_GEO = new T.SphereGeometry(1, 10, 8);
  const addHitSphere = (parent, radius = 0.16, ox = 0, oy = 0, oz = 0) => {
    const m = new T.Mesh(HIT_SPHERE_GEO, HIT_SPHERE_MAT);
    m.position.set(ox, oy, oz); m.scale.setScalar(radius);
    m.userData.isHitSphere = true;
    parent.add(m); return m;
  };

/* ========== /src/animals/_parts.js ========== */
/* ========== src/kit/geo-kit.js ========== */
/* ============================================================================
 * shared/geo-kit.js —— 几何构造助手与共享材质表（group/mesh/outline/ellipsoid/box/rounded/torus/cylinder/curve/line/surface）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L7150–L7243（94 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
// SOURCE BEGIN —— 下面每一行都与源文件逐字节相同，禁止手改
  function group(p, x = 0, y = 0, z = 0, name = '') {
    const g = new T.Group(); if (name) g.name = name; g.position.set(x, y, z); p.add(g); return g;
  }
  function mesh(geo, mat, p = scene, cast = true, recv = true) {
    const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; p.add(m); return m;
  }
  function outline(m, mat = lineInk, threshold = 30) {
    if (!m || !m.geometry) return null;
    const e = new T.LineSegments(new T.EdgesGeometry(m.geometry, threshold), mat);
    m.add(e); return e;
  }
  function ellipsoid(p, mat, x, y, z, rx, ry, rz, geo = sphere) {
    const m = mesh(geo, mat, p, true, true); m.position.set(x, y, z); m.scale.set(rx, ry, rz); return m;
  }
  function box(p, mat, x, y, z, w, h, d, addOut = false) {
    const m = mesh(new T.BoxGeometry(w, h, d), mat, p, true, true); m.position.set(x, y, z);
    if (addOut) outline(m, lineInk, 32); return m;
  }
  function rounded(p, mat, x, y, z, w, h, d, r = 0.02) {
    const m = mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, p, true, true);
    m.position.set(x, y, z); return m;
  }
  function torus(p, mat, x, y, z, R, r, seg = 12) {
    const m = mesh(new T.TorusGeometry(R, r, 8, seg), mat, p, true, true);
    m.position.set(x, y, z); return m;
  }
  function cylinder(p, mat, a, b, r, seg = 8) {
    const va = V(...a), vb = V(...b), dir = vb.clone().sub(va), len = dir.length();
    if (len < 1e-4) return null;
    const m = mesh(new T.CylinderGeometry(r, r, len, seg), mat, p, true, true);
    m.position.copy(va).add(vb).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(UP, dir.normalize());
    return m;
  }
  function curve(p, mat, pts, r, segs = 10, radSegs = 6) {
    const c = new T.CatmullRomCurve3(pts.map(q => V(...q)));
    return mesh(new T.TubeGeometry(c, segs, r, radSegs, false), mat, p, true, true);
  }
  function line(p, pts, mat = lineInk) {
    const g = new T.BufferGeometry().setFromPoints(pts.map(q => V(...q)));
    const l = new T.Line(g, mat); p.add(l); return l;
  }
  function shapeGeometry(points, holes = []) {
    const shape = new T.Shape(points.map(([x, z]) => new T.Vector2(x, -z)));
    for (const hole of holes) shape.holes.push(new T.Path(hole.map(([x, z]) => new T.Vector2(x, -z))));
    return new T.ShapeGeometry(shape).rotateX(-Math.PI / 2);
  }
  function surface(p, mat, pts2d, y = 0, holes = [], cast = false) {
    const m = mesh(shapeGeometry(pts2d, holes), mat, p, cast, true);
    m.position.y = y;
    return m;
  }
  function arbitraryGeometry(vertices) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(vertices, 3));
    g.computeVertexNormals();
    return g;
  }
  function organicOutline(cx, cz, rx, rz, n = 10, jit = 0.08) {
    const pts = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU, k = 1 + Math.sin(i * 3.7 + cx) * jit;
      pts.push([cx + Math.cos(a) * rx * k, cz + Math.sin(a) * rz * k]);
    }
    return pts;
  }

  const M = {
    cream: toon(0xfaf4e6), dark: toon(0x28211b), oak: toon(0x7c5737), rust: toon(0x9a4f2d),
    steel: toon(0x7b858c), grass: toon(0x5b7a42), earth: toon(0x6d583d), stone: toon(0x888479),
    slab: toon(0xb5afa0), yellow: toon(0xe6b43c), leaf: toon(0x4f783b), rootDark: toon(0x523c28)
  };
  const EM = { egretWhite: toon(0xfaf7ef), catOrange: toon(0xe38a42), catDark: toon(0x3a322c) };
  const EP = { cedar: toon(0x7d5838), cedarDark: toon(0x533822), cedarLite: toon(0x986f49), tinRust: toon(0x944c2e), ginkgo: toon(0xe6c844) };
  const WB = {
    duckBody: toon(0x7e766b), duckBreast: toon(0x724938), duckWing: toon(0x5d5750),
    duckHead: toon(0x276847), duckNeckRing: toon(0xf8f4ea), duckBeak: toon(0xe6b53a),
    duckFoot: toon(0xd97d28), kingfisher: toon(0x1f6fa8), kfBelly: toon(0xe07834),
    kfWhite: toon(0xfaf5eb), speculum: toon(0x2d5fa8)
  };
  const catPinkMat = toon(0xe89ea0);

  function wireMatCache(rx = 2.4, ry = 2.4) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
    const ctx = cv.getContext('2d'); ctx.strokeStyle = 'rgba(55,58,62,0.85)'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(64, 64); ctx.moveTo(64, 0); ctx.lineTo(0, 64); ctx.stroke();
    const tx = new T.CanvasTexture(cv); tx.wrapS = tx.wrapT = T.RepeatWrapping; tx.repeat.set(rx, ry);
    return new T.MeshBasicMaterial({ map: tx, transparent: true, side: T.DoubleSide });
  }

  // ============================================================================
  // 1. 100% 复用原场景 waterSurface() 标准三渲二水体 Shader！（透明透底看水下鱼和卵石！）
  // ============================================================================
  const effects = group(scene, 0, 0, 0, 'Effects');

/* ========== /src/kit/geo-kit.js ========== */
/* ========== src/kit/solvers.js ========== */
/* ============================================================================
 * shared/solvers.js —— 地面高度、圆形障碍分离、自由点采样、领地漫游、群体脱同步令牌、朝向对齐、坡道高度
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L7477–L7722（246 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
// SOURCE BEGIN —— 下面每一行都与源文件逐字节相同，禁止手改

  // 朝向平滑 = 内核 HK.Face.turnYaw（唯一实现，杜绝这里正负写反）
  // 签名 (cur, tgt, rate, dt)：rate 是**角速度 rad/s**，每帧转角上限 rate·dt。
  // 以前是 (cur, tgt, k) 的比例插值 —— 剩余角度越大转得越快，正是「一帧拧头」的来源。
  function rotateYawSmooth(curYaw, tgtYaw, rate, dt) {
    return HK.Face.turnYaw(curYaw, tgtYaw, rate, dt);
  }

  // 每个动物模型的「局部前向轴」声明表。绝大多数是 +Z（放样尾→头沿 z 递增），
  // 三花/橘猫是 +X（脊椎沿 x 放样、尾巴挂 -x）。写错这个就是倒着走。
  // 模型前向轴 ↔ 世界 (dx,dz) 的换算统一走 HK.Face.yawForDir，任何调用点都不许手写。
  const FORWARD_AXIS = { cat_calico: 'x', cat_ginger: 'x' };
  const axisOfEntity = (id) => FORWARD_AXIS[id] || 'z';

  function registerDynamicCollider(id, x, z, r) {
    const ring = new T.Mesh(new T.RingGeometry(r - 0.02, r, 24), new T.MeshBasicMaterial({ color: 0x2878c8, side: T.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(x, 0.015, z);
    debugGroup.add(ring);
    const ag = { id, x, z, r, ring, yaw: 0.4, stuckT: 0, lastCheckX: x, lastCheckZ: z };
    dynamicAgents.push(ag);
    return ag;
  }

  // [Class 75] 动态有效活动边界（同步主场景 HKSceneMap.MAP.stage 与单区拆分边界，杜绝初始化冻结越界导致 pickRoamPoint 恒返 null！）
  function _getDynamicStageBounds() {
    const curStg = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.stage) || _STG;
    let x0 = curStg.cx - curStg.w * 0.5 + 0.45;
    let x1 = curStg.cx + curStg.w * 0.5 - 0.45;
    let z0 = curStg.cz - curStg.d * 0.5 + 0.45;
    let z1 = curStg.cz + curStg.d * 0.5 - 0.45;
    const sb = window.__HIKARI_SPLIT_ACTIVE_BOUNDS;
    if (sb && Number.isFinite(sb.x0) && Number.isFinite(sb.x1) && Number.isFinite(sb.z0) && Number.isFinite(sb.z1)) {
      x0 = Math.max(x0, sb.x0 + 0.45);
      x1 = Math.min(x1, sb.x1 - 0.45);
      z0 = Math.max(z0, sb.z0 + 0.45);
      z1 = Math.min(z1, sb.z1 - 0.45);
    }
    return { x0, x1, z0, z1 };
  }

  function _sampleWildlifeGroundY(x, z) {
    if (typeof groundYAt === 'function') {
      const y = groundYAt(x, z);
      if (Number.isFinite(y)) return y;
    }
    if (typeof pondDepthAt === 'function') {
      const y = pondDepthAt(x, z);
      if (Number.isFinite(y)) return y;
    }
    return 0;
  }

  function _isTerrainSlopeWalkable(x, z, refY, maxStep = 0.46) {
    const gy = _sampleWildlifeGroundY(x, z);
    if (refY !== undefined && Math.abs(gy - refY) > maxStep) return false;
    const probeR = 0.36;
    if (Math.abs(_sampleWildlifeGroundY(x + probeR, z) - gy) > maxStep) return false;
    if (Math.abs(_sampleWildlifeGroundY(x - probeR, z) - gy) > maxStep) return false;
    if (Math.abs(_sampleWildlifeGroundY(x, z + probeR) - gy) > maxStep) return false;
    if (Math.abs(_sampleWildlifeGroundY(x, z - probeR) - gy) > maxStep) return false;
    return true;
  }

  // 检查目标点是否被其他同伴、静态障碍、HK.Collide 墙体或 HKProps 占据（使用真实地形高程！）
  function isPointOccupied(x, z, selfAgent, margin = 0.34) {
    const ar = (selfAgent && selfAgent.r) ? selfAgent.r : 0.25;
    for (const ob of STATIC_OBSTACLES) {
      if (Math.hypot(x - ob.x, z - ob.z) < ob.r + ar + 0.12) return true;
    }
    const gY = _sampleWildlifeGroundY(x, z);
    if (HK.Collide && HK.Collide.built) {
      if (HK.Collide.penetration({ x, z, y: gY + 0.08, r: ar + 0.14, h: 0.62 })) return true;
    }
    const propRoots = window.__HIKARI_PROP_COLLIDER_ROOTS;
    if (propRoots && propRoots.length && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pad = ar + 0.16;
      for (let i = 0; i < propRoots.length; i++) {
        const pr = propRoots[i];
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        const wcs = window.HKProps.getWorldColliders(pr);
        for (let k = 0; k < wcs.length; k++) {
          const c = wcs[k];
          if (c.kind === 'trigger') continue;
          if (c.kind === 'climbable' && c.y1 <= gY + 0.42) continue;
          if (c.y1 < gY + 0.14 || c.y0 > gY + 1.15) continue;
          if (x >= c.x0 - pad && x <= c.x1 + pad && z >= c.z0 - pad && z <= c.z1 + pad) return true;
        }
      }
    }
    for (const other of dynamicAgents) {
      if (other === selfAgent || (other.isPlayer && !other.active)) continue;
      if (Math.hypot(x - other.x, z - other.z) < other.r + ar + margin) return true;
    }
    return false;
  }

  // 智能挑选未被占据的空闲目标点（彻底杜绝两只动物抢同一个点顶牛或兜底把动物拉回旧工坊坐标！）
  function pickFreeWaypoint(wps, selfAgent, curIdx) {
    const sb = _getDynamicStageBounds();
    const curY = _sampleWildlifeGroundY(selfAgent.x, selfAgent.z);
    for (let k = 1; k <= wps.length; k++) {
      const idx = (curIdx + k) % wps.length;
      const [wx, wz] = wps[idx];
      if (Math.hypot(wx - selfAgent.x, wz - selfAgent.z) < 0.30) continue;
      if (wx < sb.x0 || wx > sb.x1 || wz < sb.z0 || wz > sb.z1) continue;
      if (!isPointOccupied(wx, wz, selfAgent, 0.32) && _isTerrainSlopeWalkable(wx, wz, curY, 0.65)) {
        return { idx, x: wx, z: wz };
      }
    }
    // 全被占：在自身周围做扇形安全探索，绝不使用硬编码旧工坊坐标！
    for (let tries = 0; tries < 18; tries++) {
      const a = (tries / 18) * TAU + Math.random() * 0.35;
      const rr = 0.85 + Math.random() * 1.25;
      const cx = clamp(selfAgent.x + Math.cos(a) * rr, sb.x0, sb.x1);
      const cz = clamp(selfAgent.z + Math.sin(a) * rr, sb.z0, sb.z1);
      if (!isPointOccupied(cx, cz, selfAgent, 0.28) && _isTerrainSlopeWalkable(cx, cz, curY, 0.55)) {
        return { idx: (curIdx + 1) % wps.length, x: cx, z: cz };
      }
    }
    let bestIdx = -1, bestClear = -Infinity;
    for (let k = 1; k <= wps.length; k++) {
      const idx = (curIdx + k) % wps.length;
      const [wx, wz] = wps[idx];
      if (Math.hypot(wx - selfAgent.x, wz - selfAgent.z) < 0.30) continue;
      let clear = Infinity;
      for (const other of dynamicAgents) {
        if (other === selfAgent) continue;
        clear = Math.min(clear, Math.hypot(wx - other.x, wz - other.z) - (other.r + selfAgent.r));
      }
      for (const ob of STATIC_OBSTACLES) {
        clear = Math.min(clear, Math.hypot(wx - ob.x, wz - ob.z) - (ob.r + selfAgent.r));
      }
      if (clear > bestClear) { bestClear = clear; bestIdx = idx; }
    }
    if (bestIdx >= 0) return { idx: bestIdx, x: wps[bestIdx][0], z: wps[bestIdx][1] };
    const idx2 = (curIdx + 1) % wps.length;
    return { idx: idx2, x: wps[idx2][0], z: wps[idx2][1] };
  }

  // ---------------------------------------------------------------------------
  // 大范围巡游取点（动态读取最新主场景/单区边界 + 真实地形坡度与直线通畅校验）
  // ---------------------------------------------------------------------------
  const _STG = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.stage) || { cx: 3.0, cz: 0.5, w: 16.0, d: 10.0 };
  const _PND = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.pond) || { cx: 6.6, cz: 1.0, swim: { rx: 1.725, rz: 1.41 } };
  const ROAM = {
    // [v71] 严格分区领地：狐狸仅在山上神社境内；三花猫在公园/滑梯/旧红车周边；橘猫在书店/纯喫茶周边
    fox_shrine: { x0: -16.80, x1: -12.20, z0: -1.05, z1:  2.65, minLeg: 0.85, maxLeg: 3.6 },
    cat_calico: { x0:  -6.30, x1:   3.80, z0:  2.20, z1: 14.50, minLeg: 0.90, maxLeg: 4.4 },
    cat_ginger: { x0:   5.80, x1:  13.60, z0: -5.40, z1:  2.85, minLeg: 0.90, maxLeg: 4.2 },
    // [v64] 兔子活动范围严格限定在校园操场区域（x: 21.8..31.4, z: -4.2..14.2），绝不跑出校门外！
    rabbit:     { x0:  21.80, x1:  31.40, z0: -4.20, z1: 14.20, minLeg: 0.75, maxLeg: 3.6 },
  };
  function pointFreeForRoam(x, z, agent, margin) {
    const curPnd = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.pond) || _PND;
    const sb = _getDynamicStageBounds();
    const m = (margin || 0.30) + agent.r;
    if (curPnd && curPnd.swim) {
      const ex = (x - curPnd.cx) / (curPnd.swim.rx + m), ez = (z - curPnd.cz) / (curPnd.swim.rz + m);
      if (ex * ex + ez * ez < 1.0) return false;
    }
    if (curPnd && curPnd.poly && HK.Motion.insidePoly(x, z, curPnd.poly)) return false;
    if (typeof roadPuddlePoly !== 'undefined' && Array.isArray(roadPuddlePoly) && HK.Motion.insidePoly(x, z, roadPuddlePoly)) return false;
    if (x < sb.x0 || x > sb.x1 || z < sb.z0 || z > sb.z1) return false;
    if (!_isTerrainSlopeWalkable(x, z, undefined, 0.48)) return false;
    return !isPointOccupied(x, z, agent, margin === undefined ? 0.34 : margin);
  }
  function _isSegmentWalkable(ax, az, bx, bz, agent, margin) {
    const d = Math.hypot(bx - ax, bz - az);
    const steps = Math.max(3, Math.ceil(d / 0.42));
    let prevY = _sampleWildlifeGroundY(ax, az);
    for (let s = 1; s <= steps; s++) {
      const u = s / steps;
      const px = ax + (bx - ax) * u;
      const pz = az + (bz - az) * u;
      const py = _sampleWildlifeGroundY(px, pz);
      if (Math.abs(py - prevY) > 0.44) return false;
      prevY = py;
      if (s < steps && !pointFreeForRoam(px, pz, agent, margin * 0.72)) return false;
    }
    return true;
  }
  function pickRoamPoint(agent, terr, opts = {}) {
    const T = terr || ROAM.cat_calico;
    const sb = _getDynamicStageBounds();
    const tx0 = Math.max(T.x0, sb.x0), tx1 = Math.min(T.x1, sb.x1);
    const tz0 = Math.max(T.z0, sb.z0), tz1 = Math.min(T.z1, sb.z1);
    if (tx1 <= tx0 + 0.2 || tz1 <= tz0 + 0.2) return null;
    const minLeg = opts.minLeg === undefined ? (T.minLeg || 0.9) : opts.minLeg;
    const maxLeg = opts.maxLeg === undefined ? (T.maxLeg || 4.4) : opts.maxLeg;
    const margin = opts.margin === undefined ? 0.34 : opts.margin;
    for (let k = 0; k < 56; k++) {
      const x = tx0 + Math.random() * (tx1 - tx0);
      const z = tz0 + Math.random() * (tz1 - tz0);
      const d = Math.hypot(x - agent.x, z - agent.z);
      if (d < minLeg || d > maxLeg) continue;
      if (!pointFreeForRoam(x, z, agent, margin)) continue;
      if (!_isSegmentWalkable(agent.x, agent.z, x, z, agent, margin)) continue;
      return { x, z, idx: -1 };
    }
    // 兜底：从当前有效位置出发做 16 方向安全射线搜索，保证选到真正可走通且无墙的开阔点
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * TAU + Math.random() * 0.25;
      const r = 0.95 + Math.random() * 1.15;
      const x = clamp(agent.x + Math.cos(a) * r, tx0, tx1);
      const z = clamp(agent.z + Math.sin(a) * r, tz0, tz1);
      if (Math.hypot(x - agent.x, z - agent.z) < 0.45) continue;
      if (pointFreeForRoam(x, z, agent, margin * 0.82) && _isSegmentWalkable(agent.x, agent.z, x, z, agent, margin * 0.82)) {
        return { x, z, idx: -1 };
      }
    }
    return null;
  }

  // 群体脱同步器（每个群一份；成员索引按实体 id 固定，同一时刻只允许一只换动作）
  const CAT_IDX = { cat_calico: 0, cat_ginger: 1 };
  const RABBIT_IDX = { rabbit_daifuku: 0, rabbit_kuri: 1, rabbit_goma: 2 };
  const catDesync = HK.Motion.createGroupDesync({ count: 2, seed: 77.3, gap: 0.70 });
  const rabbitDesync = HK.Motion.createGroupDesync({ count: 3, seed: 91.4, gap: 0.55 });
  const duckDesync = HK.Motion.createGroupDesync({ count: 2, seed: 13.9, gap: 1.10 });
  const bfDesync = HK.Motion.createGroupDesync({ count: 4, seed: 24.6, gap: 0.80 });
  const dfDesync = HK.Motion.createGroupDesync({ count: 3, seed: 36.2, gap: 0.90 });
  const batDesync = HK.Motion.createGroupDesync({ count: 3, seed: 48.5, gap: 0.85 });
  HKAnimalCtx.reg({ groupToken: duckDesync });
  let rabbitEpoch = 0, rabbitEpochT = -1;

  // [Class 75] 通用全物种零瞬移、零撞墙避障移动核心（多角度前向触须 + 真实地形高度 + 陡坡防跌落 + 反瞬移回退守卫）
  const _rb = { x: 0, z: 0, hit: false, hits: [] };
  const _probe = { x: 0, z: 0, y: 0.10, r: 0.22, h: 0.55 };
  function _probeDirectionClear(ax, az, baseY, r, yaw, maxDist) {
    const sx = Math.sin(yaw), cz = Math.cos(yaw);
    let prevY = baseY;
    const dists = [0.32, 0.65, maxDist];
    for (let i = 0; i < dists.length; i++) {
      const L = dists[i];
      const px = ax + sx * L, pz = az + cz * L;
      const py = _sampleWildlifeGroundY(px, pz);
      if (Math.abs(py - prevY) > 0.44) return L * 0.5;
      prevY = py;
      if (HK.Collide && HK.Collide.built) {
        _probe.x = px; _probe.z = pz; _probe.y = py + 0.08; _probe.r = r; _probe.h = 0.58;
        if (HK.Collide.penetration(_probe)) return L * 0.5;
      }
    }
    return maxDist;
  }

  function steerAndResolveMove(agent, tx, tz, stepDist, dt = 0.016, ignoreStaticPool = false) {
    dt = Math.min(0.05, Math.max(0.001, dt || 0.016));
    stepDist = Math.min(Math.max(0, stepDist), 2.2 * dt);
    const prevX = agent.x, prevZ = agent.z;
    const dx = tx - prevX, dz = tz - prevZ;
    const dist = Math.hypot(dx, dz);
    if (dist < 1e-4) return { x: prevX, z: prevZ, yaw: agent.yaw, blocked: false };
    const dirX = dx / dist, dirZ = dz / dist;
    const _agentGroundY = _sampleWildlifeGroundY(prevX, prevZ);

    // 1) 右手法则切向避障（静态圆障碍 + 真实高度 HKProps + 同伴/玩家）
    let steerX = 0, steerZ = 0;
    for (const ob of STATIC_OBSTACLES) {
      if (ignoreStaticPool && ob.label && ob.label.includes('池塘')) continue;
      const ox = prevX - ob.x, oz = prevZ - ob.z, od = Math.hypot(ox, oz);
      const safeD = ob.r + agent.r + (ob.pad === undefined ? 0.42 : ob.pad);
      if (od < safeD && od > 1e-4) {
        const push = Math.pow((safeD - od) / safeD, 1.4);
        const nx = ox / od, nz = oz / od;
        steerX += (nx * 1.15 - nz * 0.85) * push * 2.2;
        steerZ += (nz * 1.15 + nx * 0.85) * push * 2.2;
      }
    }
    const _propRoots = window.__HIKARI_PROP_COLLIDER_ROOTS;
    if (_propRoots && _propRoots.length && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      for (let i = 0; i < _propRoots.length; i++) {
        const pr = _propRoots[i];
        if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
        const wcs = window.HKProps.getWorldColliders(pr);
        for (let k = 0; k < wcs.length; k++) {
          const c = wcs[k];
          if (c.kind === 'trigger') continue;
          if (c.kind === 'climbable' && c.y1 <= _agentGroundY + 0.42) continue;
          if (c.y1 < _agentGroundY + 0.14 || c.y0 > _agentGroundY + 1.15) continue;
          const clx = Math.max(c.x0, Math.min(prevX, c.x1));
          const clz = Math.max(c.z0, Math.min(prevZ, c.z1));
          const ox = prevX - clx, oz = prevZ - clz, od = Math.hypot(ox, oz);
          const safeD = agent.r + 0.38;
          if (od < safeD) {
            const nx = od > 1e-4 ? ox / od : (prevX - (c.x0 + c.x1) * 0.5 >= 0 ? 1 : -1);
            const nz = od > 1e-4 ? oz / od : (prevZ - (c.z0 + c.z1) * 0.5 >= 0 ? 1 : -1);
            const push = Math.pow((safeD - od) / safeD, 1.3);
            steerX += (nx * 1.25 - nz * 0.90) * push * 2.5;
            steerZ += (nz * 1.25 + nx * 0.90) * push * 2.5;
          }
        }
      }
    }
    for (const other of dynamicAgents) {
      if (other === agent || (other.isPlayer && !other.active)) continue;
      const ox = prevX - other.x, oz = prevZ - other.z, od = Math.hypot(ox, oz);
      const safeD = agent.r + other.r + 0.50;
      if (od < safeD && od > 1e-4) {
        const push = Math.pow((safeD - od) / safeD, 1.3);
        const nx = ox / od, nz = oz / od;
        steerX += (nx * 1.05 - nz * 1.15) * push * 2.4;
        steerZ += (nz * 1.05 + nx * 1.15) * push * 2.4;
      }
    }

    let vx = dirX + steerX, vz = dirZ + steerZ;
    const vLen = Math.hypot(vx, vz) || 1;
    vx /= vLen; vz /= vLen;

    // 1.5) 五向主动触须避障（中 / ±32° / ±65°）：同时识别墙体与陡崖，动态择优向开阔侧平滑绕行，彻底杜绝对着墙傻跑！
    let feelerBlocked = false;
    {
      const baseYaw = Math.atan2(vx, vz);
      const probeDist = 1.05;
      const cClear = _probeDirectionClear(prevX, prevZ, _agentGroundY, agent.r, baseYaw, probeDist);
      if (cClear < probeDist * 0.92) {
        const l1 = _probeDirectionClear(prevX, prevZ, _agentGroundY, agent.r, baseYaw + 0.56, probeDist);
        const r1 = _probeDirectionClear(prevX, prevZ, _agentGroundY, agent.r, baseYaw - 0.56, probeDist);
        const l2 = _probeDirectionClear(prevX, prevZ, _agentGroundY, agent.r, baseYaw + 1.12, probeDist);
        const r2 = _probeDirectionClear(prevX, prevZ, _agentGroundY, agent.r, baseYaw - 1.12, probeDist);
        const leftScore = l1 * 1.15 + l2 * 0.85;
        const rightScore = r1 * 1.15 + r2 * 0.85;
        const bestSide = Math.max(l1, r1, l2, r2);
        if (bestSide < 0.36) {
          feelerBlocked = true;
        }
        let sign = agent._avoidSign || (agent.turnPref !== undefined ? (agent.turnPref >= 0 ? 1 : -1) : 1);
        if (Math.abs(leftScore - rightScore) > 0.14) {
          sign = leftScore > rightScore ? 1 : -1;
          agent._avoidSign = sign;
        }
        const turnAng = (Math.max(l1, r1) >= 0.72) ? 0.62 * sign : 1.18 * sign;
        const newYaw = baseYaw + turnAng;
        const urge = clamp(1.15 - cClear / probeDist, 0.35, 1.0);
        vx = mix(vx, Math.sin(newYaw), urge);
        vz = mix(vz, Math.cos(newYaw), urge);
        const l2n = Math.hypot(vx, vz) || 1;
        vx /= l2n; vz /= l2n;
      } else {
        agent._avoidSign = 0;
      }
    }

    // 2) 平滑转向角速度限制（先转身再迈步，杜绝倒走与瞬间 180° 抽搐）
    const desiredYaw = Math.atan2(vx, vz);
    const turnDiff = Math.abs(HK.Face.wrapAngle(desiredYaw - agent.yaw));
    agent.yaw = rotateYawSmooth(agent.yaw, desiredYaw, 9.0, dt);
    const alignK = Math.max(0, Math.cos(turnDiff));
    const stepA = stepDist * alignK;
    const moveX = Math.sin(agent.yaw) * stepA;
    const moveZ = Math.cos(agent.yaw) * stepA;

    const sb = _getDynamicStageBounds();
    let nx = clamp(prevX + moveX, sb.x0, sb.x1);
    let nz = clamp(prevZ + moveZ, sb.z0, sb.z1);

    // 3) 两轮硬碰撞推离（使用真实地形高程，100% 匹配地面与坡地墙体）
    let hitWall = false;
    for (let pass = 0; pass < 2; pass++) {
      if (HK.Collide && HK.Collide.built) {
        const _rbY = _sampleWildlifeGroundY(nx, nz) + 0.06;
        const rb = { x: nx, z: nz, y: _rbY, r: agent.r, h: 0.65 };
        HK.Collide.resolveCircle(rb, _rb);
        nx = _rb.x; nz = _rb.z;
        if (_rb.hit) {
          hitWall = true;
          if (agent.hits) agent.hits.push(_rb.hits);
        }
      } else {
        for (const ob of STATIC_OBSTACLES) {
          if (ignoreStaticPool && ob.label && ob.label.includes('池塘')) continue;
          const px = nx - ob.x, pz = nz - ob.z, pd = Math.hypot(px, pz), minD = ob.r + agent.r;
          if (pd < minD && pd > 1e-4) { nx = ob.x + (px / pd) * minD; nz = ob.z + (pz / pd) * minD; hitWall = true; }
        }
      }
      for (const ob of STATIC_OBSTACLES) {
        if (!ob.isPond || ignoreStaticPool) continue;
        const px = nx - ob.x, pz = nz - ob.z, pd = Math.hypot(px, pz), minD = ob.r + agent.r;
        if (pd < minD && pd > 1e-4) { nx = ob.x + (px / pd) * minD; nz = ob.z + (pz / pd) * minD; hitWall = true; }
      }
      for (const other of dynamicAgents) {
        if (other === agent || (other.isPlayer && !other.active)) continue;
        const px = nx - other.x, pz = nz - other.z, pd = Math.hypot(px, pz), minD = agent.r + other.r;
        if (pd < minD && pd > 1e-4) { nx = other.x + (px / pd) * minD; nz = other.z + (pz / pd) * minD; }
      }
    }
    nx = clamp(nx, sb.x0, sb.x1);
    nz = clamp(nz, sb.z0, sb.z1);

    // 3.4) 陡崖跌落与反瞬移硬守卫：
    //      任何单帧净位移超过 maxSafeDisp（例如被碰撞盒中心弹出）或跨过陡崖（|Δy| > 0.48m）一律回退到上一帧安全位并立即汇报 blocked，彻底消灭瞬移穿墙！
    const netDisp = Math.hypot(nx - prevX, nz - prevZ);
    const maxSafeDisp = Math.max(stepDist * 1.65 + 0.03, 0.14);
    const nextGroundY = _sampleWildlifeGroundY(nx, nz);
    let emergencyBlocked = false;
    if (netDisp > maxSafeDisp || Math.abs(nextGroundY - _agentGroundY) > 0.48) {
      nx = prevX;
      nz = prevZ;
      emergencyBlocked = true;
      hitWall = true;
    }

    // 3.5) 净位移朝向校正（防止被推开时倒滑）
    const mvX = nx - prevX, mvZ = nz - prevZ;
    if (Math.hypot(mvX, mvZ) > 1e-5) {
      const d = HK.Face.forwardDot(agent.yaw, mvX, mvZ, 'z');
      if (d < 0) agent.yaw = HK.Face.turnYaw(agent.yaw, Math.atan2(mvX, mvZ), 14.0, dt);
      else if (d < 0.32) agent.yaw = HK.Face.turnYaw(agent.yaw, Math.atan2(mvX, mvZ), 9.0, dt);
    }

    // 4) 快速撞墙/卡滞检测：连续撞墙 >= 0.25s 或 0.65s 内净位移 < 0.10m 立即触发 blocked 换路，杜绝原地对着墙跑！
    agent._wallHitT = (hitWall || feelerBlocked) ? ((agent._wallHitT || 0) + dt) : Math.max(0, (agent._wallHitT || 0) - dt * 2.0);
    agent.stuckT += dt;
    let blocked = emergencyBlocked || (agent._wallHitT >= 0.28);
    if (agent.stuckT >= 0.65) {
      const moved = Math.hypot(nx - agent.lastCheckX, nz - agent.lastCheckZ);
      if (moved < 0.10) blocked = true;
      agent.stuckT = 0; agent.lastCheckX = nx; agent.lastCheckZ = nz;
    }
    if (blocked) agent._wallHitT = 0;

    agent.x = nx; agent.z = nz;
    agent.ring.position.set(nx, _sampleWildlifeGroundY(nx, nz) + 0.015, nz);
    return { x: nx, z: nz, yaw: agent.yaw, blocked };
  }

  function sampleHutchRampY(x, z) {
    if (Math.abs(z) < 0.36 && x <= -1.98 && x >= -3.65) {
      if (x <= -2.72) return 0.64;
      return mix(0.0, 0.64, (-1.98 - x) / (2.72 - 1.98));
    }
    return 0.0;
  }

  // ============================================================================
  // 4. 动作库与状态配置
  // ============================================================================

/* ========== /src/kit/solvers.js ========== */

  // 2) 隐藏主场景旧版低模动物（保留变量与音频/编年史兼容，无重复穿模）
  try {
    if (typeof calicoCat !== 'undefined' && calicoCat) calicoCat.visible = false;
    if (typeof egret !== 'undefined' && egret) egret.visible = false;
    if (typeof salamander !== 'undefined' && salamander) salamander.visible = false;
    if (typeof caveBats !== 'undefined' && Array.isArray(caveBats)) {
      for (const cb of caveBats) if (cb && cb.g) cb.g.visible = false;
    }
    if (typeof caveFishes !== 'undefined' && Array.isArray(caveFishes)) {
      for (const cf of caveFishes) if (cf && cf.g) cf.g.visible = false;
    }
    if (typeof window.__heroBird !== 'undefined' && window.__heroBird && window.__heroBird.bird) {
      window.__heroBird.bird.visible = false;
    }
    if (typeof WildlifeSystem !== 'undefined' && WildlifeSystem) {
      if (WildlifeSystem.gingerCat) WildlifeSystem.gingerCat.visible = false;
      if (WildlifeSystem.flockRoot) WildlifeSystem.flockRoot.visible = false;
      if (Array.isArray(WildlifeSystem.sparrows)) {
        for (const sp of WildlifeSystem.sparrows) if (sp && sp.g) sp.g.visible = false;
      }
    }
    if (window.__westAnim && window.__westAnim.fox && window.__westAnim.fox.g) {
      window.__westAnim.fox.g.visible = false;
    }
    if (window.__legacyNorthAnimals) {
      const ln = window.__legacyNorthAnimals;
      if (ln.kfG) ln.kfG.visible = false;
      if (ln.egretG) ln.egretG.visible = false;
      if (Array.isArray(ln.duckFleet)) for (const d of ln.duckFleet) if (d && d.g) d.g.visible = false;
      if (Array.isArray(ln.riverFish)) for (const f of ln.riverFish) if (f && f.g) f.g.visible = false;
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

  // 洞穴蝾螈锚点（直接读取主场景地下溶洞湿石顶）
  const salaPos = (typeof salamander !== 'undefined' && salamander)
    ? [salamander.position.x, (salamander.userData.baseY !== undefined ? salamander.userData.baseY : salamander.position.y), salamander.position.z]
    : [-4.6, -3.72, -4.8];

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
    // 陨石水坑（避免猫直接踩进深水坑）
    { x:  2.45, z: 4.95, r: 1.55 },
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
    // [v3.6 人兽碰撞全图统一] 先确保 HKWorldUnifier 完成场景 colliderIR 同步，再将全图地表静态碰撞框统一同步至 HK.Collide！
    if (window.HKWorldUnifier && typeof window.HKWorldUnifier.init === 'function') {
      window.HKWorldUnifier.init();
    }
    if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.staticBoxes)) {
      const unifiedForWildlife = Physics3D.staticBoxes.filter(b =>
        b && b.y1 > -0.35 && b.z0 >= -15.6 &&
        !(b.x0 >= 20.4 && b.x1 <= 22.3 && b.z0 >= 7.3 && b.z1 <= 8.9)
      );
      HK.Collide.registerBoxes(unifiedForWildlife);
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
    pickTarget: (rng) => water.pickWaterTarget(rng),
    spawnSwimRipple: () => {},
    // [v63] 夜晚休息点迁至西岸石阶码头右侧、两块大河石之间的缓坡草岸（图2 红圈1）
    sleep: (i) => i === 0 ? [-15.10, -21.58] : [-14.32, -21.62],
  };

  // 主场景全图真实生态坐标清单（完整覆写 HKSceneMap.MAP 的全部标准锚点）
  const baseMap = HKSceneMap.MAP;
  const foxY = (typeof window.__westTerrainY === 'function' ? window.__westTerrainY(-15.8, -1.2) : 3.85);
  const egretY = getRiverBedY(0.75, -29.15);
  const wireMid = (typeof wirePath !== 'undefined' && wirePath) ? wirePath.getPointAt(0.5) : V(0, 4.2, 2.0);
  const mainAnchors = Object.assign({}, baseMap.anchors || {}, {
    'pond.splash':     { x: -3.45, y: getNorthWaterY(), z: -25.10 },
    'pond.fishSchool': { x: 5.20,  y: getNorthWaterY() - 0.45, z: -23.20 },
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

/* ========== src/animals/rabbit.js ========== */
/* ============================================================================
 * shared/animals/rabbit.js —— 兔子工厂（骨骼精模 + 蹲跳/警戒/洗脸/觅食/打盹/逃窜）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L8010–L8290（281 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["scene","EnvState","animators","StudioVFX","showToast","isShelterEnv","groundYAt","dynamicAgents"], 'rabbit.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __rabbit_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, isShelterEnv, groundYAt, dynamicAgents) {
  function createRabbit(cfg) {
    const furM = toon(cfg.furColor), belM = toon(cfg.bellyColor), earInM = toon(0xe8b5b2);
    const eyeM = toon(0x1f1918), noseM = toon(0xd98a88), spotM = cfg.spotColor ? toon(cfg.spotColor) : null;
    const root = group(ctx.animalRoot, cfg.home[0], 0, cfg.home[1], cfg.id);
    const body = group(root, 0, 0, 0); body.scale.setScalar(cfg.scale);

    ellipsoid(body, furM, 0, 0.145, -0.045, 0.126, 0.112, 0.156, smoothStone);
    ellipsoid(body, furM, 0, 0.168,  0.078, 0.098, 0.096, 0.106, smoothStone);
    ellipsoid(body, belM, 0, 0.112,  0.015, 0.094, 0.072, 0.132, smoothStone);
    if (spotM) {
      ellipsoid(body, spotM,  0.076, 0.185, -0.05, 0.062, 0.055, 0.075, smoothStone);
      ellipsoid(body, spotM, -0.068, 0.155,  0.03, 0.055, 0.048, 0.062, smoothStone);
    }
    const tail = group(body, 0, 0.135, -0.185);
    ellipsoid(tail, belM, 0, 0.014, -0.028, 0.056, 0.054, 0.054, smoothStone);
    ellipsoid(tail, belM, 0, 0.036, -0.048, 0.038, 0.036, 0.036, smoothStone);

    const head = group(body, 0, 0.235, 0.135);
    ellipsoid(head, furM, 0, 0.015, 0.035, 0.084, 0.078, 0.096, smoothStone);
    for (const sx of [-1, 1]) ellipsoid(head, belM, sx * 0.032, -0.012, 0.085, 0.038, 0.032, 0.038, smoothStone);
    ellipsoid(head, noseM, 0, 0.005, 0.132, 0.015, 0.011, 0.012, smoothStone);
    if (spotM) ellipsoid(head, spotM, -0.042, 0.042, 0.03, 0.045, 0.038, 0.048, smoothStone);
    for (const sx of [-1, 1]) {
      ellipsoid(head, eyeM, sx * 0.058, 0.028, 0.088, 0.015, 0.018, 0.013, smoothStone);
      ellipsoid(head, M.cream, sx * 0.062, 0.035, 0.098, 0.005, 0.005, 0.005, smoothStone);
    }
    const ears = [];
    for (const sx of [-1, 1]) {
      const ep = group(head, sx * 0.036, 0.072, 0.012);
      if (cfg.earStyle === 'lop') ep.rotation.set(0.18, sx * 0.12, sx * -2.25);
      else ep.rotation.set(-0.22, sx * 0.18, sx * -0.18);
      ellipsoid(ep, spotM || furM, 0, 0.085, 0, 0.024, 0.096, 0.016, smoothStone);
      ellipsoid(ep, earInM, 0, 0.082, 0.008, 0.014, 0.070, 0.008, smoothStone);
      ears.push({ p: ep, sx, baseRx: ep.rotation.x, baseRz: ep.rotation.z });
    }
    const fls = [], bls = [];
    for (const sx of [-1, 1]) {
      const fl = group(body, sx * 0.056, 0.095, 0.095);
      ellipsoid(fl, belM, 0, -0.048, 0.012, 0.024, 0.052, 0.028, smoothStone);
      for (const tx of [-0.010, 0.010]) ellipsoid(fl, belM, tx, -0.084, 0.032, 0.011, 0.013, 0.022, smoothStone);
      fls.push(fl);
      const bl = group(body, sx * 0.088, 0.095, -0.072);
      ellipsoid(bl, furM, 0, -0.015, 0.0, 0.044, 0.068, 0.064, smoothStone);
      for (const tx of [-0.012, 0.012]) ellipsoid(bl, belM, tx, -0.078, 0.044, 0.013, 0.016, 0.046, smoothStone);
      bls.push(bl);
    }

    const agent = registerDynamicCollider(cfg.id, cfg.home[0], cfg.home[1], 0.24);
    // 兔笼坡道的连续高度函数：x 从 RAMP_BASE_X(地面) 线性走到 HUT_IN_X(笼内地板)，
    // 高度用 smoothstep 过渡（两端斜率 0，起坡和到顶都不会有台阶感）。
    // 和老 sampleHutchRampY 的区别：老函数在 x<=-2.72 处直接跳成 0.64，且顶面比地板低 3cm。
    const _HUTCH_A = ctx.anchor('garden.rabbitRun', 'rabbit.js');
    const HUT_BASE_Y = _HUTCH_A.y || 0.088;
    const RAMP_BASE_X = _HUTCH_A.x + 1.28, HUT_IN_X = _HUTCH_A.x + 0.06, HUT_FLOOR_Y = HUT_BASE_Y + 0.65;
    const hutchY = (x) => {
      if (!(x < RAMP_BASE_X)) return HUT_BASE_Y;
      const u = clamp((RAMP_BASE_X - x) / 0.80, 0, 1);
      return mix(HUT_BASE_Y, HUT_FLOOR_Y, u * u * (3 - 2 * u));
    };
    const st = {
      id: cfg.id, name: cfg.name, root, action: 'forage_nibble', timer: 2.0, wpIdx: 0,
      x: cfg.home[0], y: 0, z: cfg.home[1], tx: cfg.home[0], tz: cfg.home[1],
      yaw: 0.4, hopPhase: 0, hopSmooth: 0, inHutch: false, hut: 'out', hutStage: 0,
      pose: { bRx: 0, bSx: 1, bSy: 1, bSz: 1, bY: 0, hRx: 0, hRy: 0, hRz: 0, flL: 0, flR: 0, flRzL: 0, flRzR: 0, bl: 0, earRx: 0 }
    };
    // 路点缺省值也必须是「相对家点的偏移」，不能是写死的世界坐标
    const wps = cfg.wps || [cfg.home, [cfg.home[0] + 0.40, cfg.home[1] + 0.50], [cfg.home[0] - 0.30, cfg.home[1] + 1.45], [cfg.home[0] - 0.40, cfg.home[1] + 0.95]];
    // 兔子地盘：笼子周边整块空地（旧版 4 个点跨度不到 1.5m，出笼后就在笼口那一小圈打转）
    const RABBIT_TERR = ROAM.rabbit;
    const rabbitIdx = RABBIT_IDX[cfg.id] === undefined ? 0 : RABBIT_IDX[cfg.id];
    // 挑下一个活动目标：先在地盘里随机取远处空位，取不到再退回固定路点（保证永远有目标）
    const isInsideCampusOpen = (x, z) => {
      if (x < 21.75 || x > 31.45 || z < -4.25 || z > 14.30) return false;
      if (x < 25.85 && z > 9.35) return false;   // 避开 L 型校舍西翼
      if (x > 30.25 && z < -1.05) return false;  // 避开朝礼台与旗杆台
      if (x < 22.85 && z > 7.45 && z < 9.25) return false; // 避开兔笼主体占用区
      return true;
    };
    const pickRabbitTarget = () => {
      for (let tries = 0; tries < 18; tries++) {
        const nxt = pickRoamPoint(agent, RABBIT_TERR);
        if (nxt && isInsideCampusOpen(nxt.x, nxt.z)) { st.tx = nxt.x; st.tz = nxt.z; return nxt; }
      }
      const alt = pickFreeWaypoint(wps, agent, st.wpIdx);
      st.wpIdx = alt.idx; st.tx = alt.x; st.tz = alt.z;
      return alt;
    };
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto'), shelter = auto && isShelterEnv();
      const act = (!auto && EnvState.activeId === cfg.id && EnvState.lockedAction) ? EnvState.lockedAction : st.action;
      // —— 进出兔笼：一律走坡道，禁止任何坐标硬切 ——
      // 旧版：进笼在目标点附近把 y 直接写成 0.64；出笼更狠 —— 一帧把 (-3.15, 0.64) 写成
      // (-1.85, 0)，1.3m 水平 + 0.64m 垂直的瞬移，所以「进出笼都像闪现」。
      // 现在拆成两段：先走到坡道口（地面 y=0），再沿坡道上下（y = hutchY(x) 连续），
      // 速度有上限、y 没有跳变；笼外/笼内都只是这条路径的两个端点。
      // 笼内团抱站位：0.30 的间距刚好大于两只兔子的碰撞半径和（0.48），
      // 旧值是 0.26 → 夜里三只团在一起时 HUD 会一直报「检测到擦碰」。
      const slotZ = _HUTCH_A.z + (cfg.slotZ || 0) * 0.24;
      // 回笼也错峰（0 / 1.7 / 3.4s），并且用「电平」而不是「边沿」触发：
      // 只要它现在站在笼外（hut==='out'）又在下雨/入夜，就重新武装倒计时。
      // 边沿触发的旧写法会漏掉「下雨那一刻它正在 exit/enter 段里」的情况 —— 那只兔子就永远不回笼了。
      // 进出笼错峰改「每场重抽」：旧版写死 0 / 1.7 / 3.4s，永远 1 号先走、3 号最后，
      // 连间隔都一样，看上去是排好的队。现在顺序打乱、间隔抖动，每场都不同。
      if (shelter && st.hut === 'out' && !st.enterArmed) {
        st.enterArmed = true;
        if (rabbitEpochT !== t) { rabbitEpoch++; rabbitEpochT = t; }
        st.enterWait = rabbitDesync.stagger(3.6, 0.70, rabbitEpoch)[rabbitIdx];
      }
      if (!shelter) st.enterArmed = false;
      if (shelter && st.hut === 'out' && st.enterArmed) {
        st.enterWait = Math.max(0, (st.enterWait || 0) - dt);
        if (st.enterWait <= 0) { st.hut = 'enter'; st.hutStage = 0; st.enterArmed = false; }
      }
      // 出笼错峰（0 / 1.7 / 3.4s）：三只同时从同一条坡道口挤出来时，动态碰撞会在**一帧里**
      // 把它们彼此推开 0.26m，看起来就是「出笼瞬移」；而且三只会叠在门口。
      // 用 exitArmed 记住「这一轮躲雨结束了」，等它真的进到笼里再开始倒计时 ——
      // 旧写法只在 shelter true→false 那一帧写 leaveWait，若那只兔子当时还在爬坡（hut==='enter'），
      // 进笼时倒计时是 undefined→0，于是立刻冲出门，正好撞在前一只身上。
      if (!shelter && st.hut === 'in' && !st.exitArmed) {
        st.exitArmed = true;
        if (rabbitEpochT !== t) { rabbitEpoch++; rabbitEpochT = t; }
        st.leaveWait = rabbitDesync.stagger(3.6, 0.70, rabbitEpoch + 1)[rabbitIdx];
      }
      if (shelter) st.exitArmed = false;
      st.prevShelter = shelter;
      if (!shelter && st.hut === 'in' && st.exitArmed) {
        st.leaveWait = Math.max(0, (st.leaveWait || 0) - dt);
        if (st.leaveWait <= 0) { st.hut = 'leave'; st.hutStage = 1; st.exitArmed = false; }
      }

      if (st.hut === 'enter' || st.hut === 'leave') {
        const entering = (st.hut === 'enter');
        const spd = entering ? 1.05 : 1.15;
        if (st.hutStage === 0) {
          // 段一：地面 → 坡道口（含 z 对齐），全程 y = 0
          const gate = entering ? (RAMP_BASE_X + 0.10) : (RAMP_BASE_X + 0.34);
          const dx = gate - st.x, dz = slotZ - st.z, dist = Math.hypot(dx, dz);
          if (dist > 0.05) {
            // 朝向走真限速（不再直接赋值）：身体按 9 rad/s 追目标方向，
            // 没转过来之前用 cos 对齐度当闸门原地转身，避免「横着平移过去」。
            const want = Math.atan2(dx, dz);
            st.yaw = HK.Face.turnYaw(st.yaw, want, 9, dt);
            agent.yaw = st.yaw;
            const gateK = Math.max(0, Math.cos(HK.Face.wrapAngle(want - st.yaw)));
            const step = Math.min(dist, spd * dt) * gateK;
            st.x += (dx / dist) * step; st.z += (dz / dist) * step;
          } else if (entering) { st.hutStage = 1; }
          else {
            // 出来了：进入独立的「离门口」状态机（下一段），去自己专用的 exitSpot。
            // 旧版这里直接 forage_nibble，第一只兔子就杵在门口 (RAMP_BASE_X+0.34, slotZ) 啃了 4 秒，
            // 后面出来的那只正好落到它身上 —— 实测两两最近 0.20m（身体半径 0.48m），就是「挤在一起」。
            // 目标点必须由状态机独占：交给日常路点逻辑会被 isPointOccupied 判成「被占」而原地重挑，
            // 第一只兔子就会拐回笼口（实测它走到 (−1.58, 0.20) 直接停住，正好挡住第三只的出笼路线）。
            st.hut = 'exit'; st.inHutch = false; st.exitT = 0;
            agent.yaw = st.yaw;   // 交接给移动核心：朝向从当前值接着转，不重置
            st.action = 'crouch_hop'; st.timer = 3.4;
            st.dbgExit = { t: +t.toFixed(2), spot: cfg.exitSpot || null };
          }
          // 高度始终跟坡道函数走：走出坡道范围后它自然返回 0，
          // 不会在「最后 3cm」出现一次 8cm 的落差。
          st.y = hutchY(st.x);
        } else {
          // 段二：沿坡道直线上下，x 单调推进，y 由 hutchY(x) 连续给出
          const tx = entering ? HUT_IN_X : (RAMP_BASE_X + 0.10);
          const step = Math.min(Math.abs(tx - st.x), spd * dt);
          st.x += Math.sign(tx - st.x) * step;
          st.z = mix(st.z, slotZ, Math.min(1, dt * 6));
          if (Math.abs(tx - st.x) > 1e-3) {
            st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(tx - st.x, 0, 'z'), 9, dt);
            agent.yaw = st.yaw;
          }
          st.y = hutchY(st.x);
          if (Math.abs(tx - st.x) <= 0.03) {
            if (entering) { st.hut = 'in'; st.inHutch = true; st.y = HUT_FLOOR_Y; st.action = 'loaf_nap'; }
            else { st.hutStage = 0; }
          }
        }
        if (st.hut === 'enter') st.action = 'flee_dash';
        else if (st.hut === 'leave') st.action = 'crouch_hop';
        agent.x = st.x; agent.z = st.z; agent.ring.position.set(st.x, st.y + 0.015, st.z);
      } else if (st.hut === 'exit') {
        // 段三：从坡道口走开 → 自己专用的 exitSpot（三只的落点彼此隔开 >1m，且都离笼口 1.4~1.9m）
        // 这一段的目标点只由状态机给，任何「路点被占就重挑」的逻辑都不许插手，
        // 否则第一只兔子会拐回笼口，正好堵住第二/第三只的出笼路线。
        st.exitT = (st.exitT || 0) + dt;
        const spot = cfg.exitSpot || [RAMP_BASE_X + 1.15, slotZ * 2];
        const dx = spot[0] - st.x, dz = spot[1] - st.z, dist = Math.hypot(dx, dz);
        if (dist > 0.10 && st.exitT < 6.0) {
          const res = steerAndResolveMove(agent, spot[0], spot[1], Math.min(dist, 1.15 * dt), dt);
          st.x = res.x; st.z = res.z; st.yaw = res.yaw;
          st.action = 'crouch_hop';
        } else {
          // 到点（或被堵超时）：交回日常行为，先挑个空闲路点再说
          st.hut = 'out'; st.inHutch = false;
          agent.yaw = st.yaw;   // 同理：交回日常行为时朝向连续
          pickRabbitTarget();
          st.action = 'forage_nibble'; st.timer = 1.6 + Math.random() * 1.6;
        }
        st.y = hutchY(st.x);
        agent.x = st.x; agent.z = st.z; agent.ring.position.set(st.x, st.y + 0.015, st.z);
      } else if (st.inHutch) {
        st.action = 'loaf_nap'; st.y = HUT_FLOOR_Y;
        agent.x = st.x; agent.z = st.z;
      }

      let bRx = 0, bSx = 1, bSy = 1, bSz = 1, bY = 0, hRx = 0, hRy = 0, hRz = 0, flL = 0, flR = 0, flRzL = 0, flRzR = 0, bl = 0, earRx = 0, hopLift = 0;
      const curAct = st.inHutch ? 'loaf_nap' : act;
      if (curAct === 'crouch_hop' || curAct === 'flee_dash') {
        const isFlee = (curAct === 'flee_dash');
        // 进出笼的路径由上面的 hut 状态机独占，这里不许再抢着改 st.x/st.z（否则两套位移打架）
        if (!shelter && st.hut === 'out') {
          const dx = st.tx - st.x, dz = st.tz - st.z, dist = Math.hypot(dx, dz);
          // 重挑限频：目标被判「被占」时不能每帧重挑（否则被占的点会让兔子一步都不挪，
          // 实测就卡在笼口啃草不动）。挑完给它 1.2s 真正走过去，靠移动核心自己绕开。
          st.repickCd = Math.max(0, (st.repickCd || 0) - dt);
          if (dist < 0.26) {
            pickRabbitTarget();
            if (auto) { st.action = 'forage_nibble'; st.timer = 2.0 + Math.random() * 2.0; }
          } else if (st.repickCd <= 0 && isPointOccupied(st.tx, st.tz, agent, 0.28)) {
            pickRabbitTarget(); st.repickCd = 1.2;
          } else {
            const wasX = st.x, wasZ = st.z, wasAX = agent.x, wasAZ = agent.z;
            const stepDist = Math.min(dist, (isFlee ? 1.75 : 1.02) * dt);
            agent.x = st.x; agent.z = st.z;
            const res = steerAndResolveMove(agent, st.tx, st.tz, stepDist, dt);
            st.x = res.x; st.z = res.z; st.yaw = res.yaw; st.y = sampleHutchRampY(st.x, st.z);
            st._res = { from: [+wasX.toFixed(3), +wasZ.toFixed(3)], to: [+res.x.toFixed(3), +res.z.toFixed(3)], agent: [+wasAX.toFixed(3), +wasAZ.toFixed(3)], step: +stepDist.toFixed(4), tgt: [+st.tx.toFixed(2), +st.tz.toFixed(2)] };
            if (Math.hypot(res.x - wasX, res.z - wasZ) > 0.12) {
              st._res.near = dynamicAgents.filter((a) => a !== agent).map((a) => ({ id: a.id, d: +Math.hypot(a.x - wasX, a.z - wasZ).toFixed(3), r: a.r })).sort((p, q) => p.d - q.d).slice(0, 3);
            }
            if (res.blocked && auto) {
              pickRabbitTarget();
              st.action = 'stand_alert'; st.timer = 1.4; // 遇到同伴主动礼让直立张望一眼！
            }
          }
        }
        st.hopPhase += dt * (isFlee ? 6.5 : 4.2);
        const cyc = st.hopPhase % 1;
        if (cyc < 0.22) { const p = cyc / 0.22; bSx = 1.08; bSy = 0.84; bSz = 0.92; bY = -0.024 * p; bRx = 0.14 * p; bl = -0.35 * p; }
        else if (cyc < 0.72) { const u = (cyc - 0.22) / 0.50, air = Math.sin(u * Math.PI); hopLift = air * (isFlee ? 0.22 : 0.16); bRx = -Math.cos(u * Math.PI) * 0.34; bSx = 0.92; bSy = 0.96; bSz = 1.14; flL = -0.65 * air; flR = -0.65 * air; bl = 1.05 * air; earRx = -0.35 * air; }
        else { const u = (cyc - 0.72) / 0.28; bSx = 1.05; bSy = 0.89 + 0.11 * u; bSz = 0.96; bRx = 0.12 * (1 - u); }
      } else if (curAct === 'stand_alert') {
        bRx = -0.66; bY = 0.055; bSy = 1.04; flL = 0.85; flR = 0.85; flRzL = -0.22; flRzR = 0.22; bl = 0.45; hRx = 0.52; hRy = Math.sin(t * 1.8) * 0.52; earRx = 0.18;
      } else if (curAct === 'groom_face') {
        bRx = -0.32; bY = 0.025; const w = Math.sin(t * 12.5); flL = -0.95 + w * 0.36; flR = -0.95 - w * 0.36; flRzL = -0.28; flRzR = 0.28; hRx = 0.48 + Math.sin(t * 6.2) * 0.12; hRz = Math.sin(t * 3.5) * 0.18; earRx = -0.22 + Math.abs(w) * 0.22;
      } else if (curAct === 'loaf_nap') {
        bSx = 1.10; bSy = 0.84 + Math.sin(t * 2.0) * 0.025; bSz = 0.94; bY = -0.022; hRx = 0.18; earRx = -0.58;
      } else {
        const glance = Math.sin(t * 1.3) > 0.78; bRx = glance ? -0.08 : 0.14; hRx = glance ? -0.10 : 0.50 + Math.sin(t * 10.5) * 0.065; hRy = glance ? Math.sin(t * 5.0) * 0.38 : Math.sin(t * 1.6) * 0.14;
      }
      if (auto && !shelter && st.hut === 'out' && curAct !== 'crouch_hop') {
        st.timer -= dt;
        if (st.timer <= 0) {
          // 三只兔子走同一个脱同步令牌：一只换动作，另外两只至少等 0.55s，
          // 而且不挑「群里刚用过的那个动作」—— 旧版各抽各的，三只会同时坐下/同时洗脸。
          const list = cfg.actions.filter(a => a !== 'flee_dash');
          if (rabbitDesync.claim(rabbitIdx, t)) {
            st.action = rabbitDesync.pick(rabbitIdx, list);
            st.timer = 2.4 + Math.random() * 2.2;
            rabbitDesync.commit(rabbitIdx, t, st.action, [2.8, 5.6]);
            if (st.action === 'crouch_hop') { pickRabbitTarget(); }
          } else st.timer = 0.15;
        }
      }
      const al = Math.min(1, dt / 0.18), p = st.pose;
      p.bRx = mix(p.bRx, bRx, al); p.bSx = mix(p.bSx, bSx, al); p.bSy = mix(p.bSy, bSy, al); p.bSz = mix(p.bSz, bSz, al);
      p.bY = mix(p.bY, bY, al); p.hRx = mix(p.hRx, hRx, al); p.hRy = mix(p.hRy, hRy, al); p.hRz = mix(p.hRz, hRz, al);
      p.flL = mix(p.flL, flL, al); p.flR = mix(p.flR, flR, al); p.flRzL = mix(p.flRzL, flRzL, al); p.flRzR = mix(p.flRzR, flRzR, al);
      p.bl = mix(p.bl, bl, al); p.earRx = mix(p.earRx, earRx, al);
      body.rotation.x = p.bRx; body.scale.set(cfg.scale * p.bSx, cfg.scale * p.bSy, cfg.scale * p.bSz); body.position.y = p.bY;
      head.rotation.set(p.hRx, p.hRy, p.hRz);
      fls[0].rotation.set(p.flL, 0, p.flRzL); fls[1].rotation.set(p.flR, 0, p.flRzR); bls[0].rotation.x = p.bl; bls[1].rotation.x = p.bl;
      for (const e of ears) { e.p.rotation.x = e.baseRx + p.earRx; e.p.rotation.z = e.baseRz + e.sx * Math.sin(t * 3.4) * 0.04; }
      // 起跳高度平滑一下：动作切换那一帧 hopLift 会被直接清 0（0.2m 的掉落等于一个小瞬移），
      // 用 20/s 的一阶跟随收掉，视觉上就是正常落地屈膝。
      st.hopSmooth = mix(st.hopSmooth, hopLift, Math.min(1, dt * 20));
      // 自检：单帧水平位移超过 0.12m 就记一笔（坡道 1.15m/s、蹦跳 1.75m/s，单帧都远小于它）
      if (st._lastX !== undefined) {
        const jumpD = Math.hypot(st.x - st._lastX, st.z - st._lastZ);
        if (jumpD > 0.12) {
          st.dbg = st.dbg || [];
          if (st.dbg.length < 8) st.dbg.push({ d: +jumpD.toFixed(3), x: +st.x.toFixed(3), z: +st.z.toFixed(3), hut: st.hut, stage: st.hutStage, act: st.action, dt: +dt.toFixed(4), res: st._res || null });
        }
      }
      st._lastX = st.x; st._lastZ = st.z;
      const _rGy = groundYAt(st.x, st.z);
      st.gy = (st.gy === undefined) ? _rGy : mix(st.gy, _rGy, Math.min(1, dt * 12));
      root.position.set(st.x, st.y + st.hopSmooth + st.gy, st.z); root.rotation.y = st.yaw;
    });
    return { ...cfg, root, camOffset: V(1.3, 0.85, 1.5), nudge: (dx, dz) => { st.x += dx; st.z += dz; return { x: st.x, z: st.z }; }, getInfo: () => ({ state: st.inHutch ? 'loaf_nap(笼内)' : st.action, pos: [st.x, st.y, st.z] }),
      // 位移停滞看门狗：蹦跳/躲雨途中一步没挪动就地直立张望 + 换路点
      onStall: (state) => {
        if (state !== 'crouch_hop' && state !== 'flee_dash') return;
        if (st.hut !== 'out' || st.inHutch) return;   // 进出笼的坡道路径自己保证位移，不在这里抢
        st.action = 'stand_alert'; st.timer = 1.6;
        pickRabbitTarget();
      },
      // 验收探针：暴露进出笼状态机（坡道路径逐帧可见）
      probe: () => ({ x: +st.x.toFixed(3), z: +st.z.toFixed(3), y: +st.y.toFixed(3), hut: st.hut, stage: st.hutStage, act: st.action, tx: +st.tx.toFixed(3), tz: +st.tz.toFixed(3), timer: +st.timer.toFixed(2), dbgExit: st.dbgExit || null, dbg: st.dbg || [] }),
      interact: () => { st.action = 'stand_alert'; st.timer = 1.6; StudioVFX.spawnHearts(root.position.x, root.position.y + 0.35, root.position.z, 5); showToast(cfg.toast); } };
  }

  // B. 一体化连续放样三渲二精模猫（零拼接缝躯干 + 雕塑脸颊吻部 + 曲面薄壳耳 + 5节软骨尾 + 随机耳/尾/胡须微动）

  return { createRabbit };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.isShelterEnv, HKAnimalCtx.data.groundYAt, HKAnimalCtx.data.dynamicAgents);
Object.assign(globalThis, __rabbit_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__rabbit_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/rabbit.js ========== */
/* ========== src/animals/cat.js ========== */
/* ============================================================================
 * shared/animals/cat.js —— 猫工厂（三花/橘猫 + 潜行/端坐/舔爪/伸懒腰/团卧/撸猫/炸毛/翻肚）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L8291–L8758（468 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
    // 复用临时向量：动画器每帧调用，不能在里面 new（GC 抖动会体现为偶发掉帧）
    let _tmpV_cat = null;
  HKAnimalCtx.require(["scene","EnvState","animators","StudioVFX","showToast","groundYAt","globalNightK"], 'cat.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __cat_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, groundYAt, globalNightK) {
  function createCat(cfg) {
    const style = cfg.style, isCalico = (style === 'calico');
    const chub = isCalico ? 1.0 : 1.10;
    const creamFur = toon(0xfaf2e4), darkFur = toon(0x322721);

    // 1. 躯干+胸+颈 一体无缝贴图（v=0 臀部 -> v=1 颈部；u=0/1 脊背，u=0.5 肚皮/胸口）
    const bodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = isCalico ? '#f6f0e6' : '#df8234';
      ctx.fillRect(0, 0, w, h);
      if (isCalico) {
        const blob = (cx, cy, rx, ry, rot, col) => {
          ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot);
          ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(0, 0, rx, ry, 0, 0, TAU); ctx.fill();
          ctx.restore();
        };
        // 背部与体侧温暖三花色块，平滑无缝贴合放样曲面
        blob(44, 118, 42, 54, 0.2, '#da7630');
        blob(216, 134, 46, 52, -0.22, '#332822');
        blob(18, 178, 34, 42, 0.15, '#332822');
        blob(242, 184, 32, 38, -0.1, '#da7630');
        blob(68, 72, 26, 30, -0.3, '#e3873f');
      } else {
        // 橘猫奶油白肚皮+胸口围兜（u=0.5 -> cx=128）
        const bellyG = ctx.createLinearGradient(w * 0.25, 0, w * 0.5, 0);
        bellyG.addColorStop(0, 'rgba(250,242,228,0)'); bellyG.addColorStop(1, '#faf2e4');
        ctx.fillStyle = bellyG; ctx.fillRect(w * 0.25, 0, w * 0.25, h);
        const bellyG2 = ctx.createLinearGradient(w * 0.5, 0, w * 0.75, 0);
        bellyG2.addColorStop(0, '#faf2e4'); bellyG2.addColorStop(1, 'rgba(250,242,228,0)');
        ctx.fillStyle = bellyG2; ctx.fillRect(w * 0.5, 0, w * 0.25, h);
        // 脊背虎斑纵纹（u=0/1 附近）与体侧柔和条纹
        ctx.fillStyle = '#bd5b1d'; ctx.fillRect(0, 0, 18, h); ctx.fillRect(w - 18, 0, 18, h);
        ctx.strokeStyle = '#b45318'; ctx.lineWidth = 9; ctx.lineCap = 'round';
        for (const y of [58, 108, 158, 204]) {
          ctx.beginPath(); ctx.moveTo(8, y); ctx.quadraticCurveTo(38, y + 10, 68, y + 4); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(w - 8, y); ctx.quadraticCurveTo(w - 38, y + 10, w - 68, y + 4); ctx.stroke();
        }
      }
    });

    // 2. 一体雕塑头部贴图（+X 朝前 u=0.5 -> cx=128, 头顶 cy=0, 下巴 cy=256）
    const headTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = isCalico ? '#f6f0e6' : '#df8234';
      ctx.fillRect(0, 0, w, h);
      // 奶油白口鼻与下颌区（一体过渡，无需外贴嘴球）
      ctx.fillStyle = '#faf2e4';
      ctx.beginPath(); ctx.ellipse(128, 176, 48, 42, 0, 0, TAU); ctx.fill();
      if (isCalico) {
        ctx.fillStyle = '#da7630'; ctx.beginPath(); ctx.ellipse(96, 56, 46, 42, -0.35, 0, TAU); ctx.fill();
        ctx.fillStyle = '#332822'; ctx.beginPath(); ctx.ellipse(166, 52, 42, 38, 0.3, 0, TAU); ctx.fill();
      } else {
        // 橘猫额头经典「M」虎斑 + 脸颊细纹
        ctx.strokeStyle = '#ad4f17'; ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(106, 94); ctx.lineTo(116, 62); ctx.lineTo(128, 84); ctx.lineTo(140, 62); ctx.lineTo(150, 94);
        ctx.stroke();
        ctx.lineWidth = 5;
        for (const dx of [-14, 0, 14]) { ctx.beginPath(); ctx.moveTo(128 + dx, 22); ctx.lineTo(128 + dx * 0.7, 50); ctx.stroke(); }
        ctx.lineWidth = 4;
        for (const s of [-1, 1]) {
          ctx.beginPath(); ctx.moveTo(128 + s * 44, 128); ctx.lineTo(128 + s * 72, 122); ctx.stroke();
          ctx.beginPath(); ctx.moveTo(128 + s * 44, 142); ctx.lineTo(128 + s * 70, 144); ctx.stroke();
        }
      }
    });

    // 3. 单片连续四肢贴图（v=0 腿根 -> v=1 白袜爪尖）
    const limbTex = makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = isCalico ? '#f6f0e6' : '#df8234';
      ctx.fillRect(0, 0, w, h);
      const sockG = ctx.createLinearGradient(0, h * 0.56, 0, h * 0.72);
      sockG.addColorStop(0, isCalico ? '#f6f0e6' : '#df8234'); sockG.addColorStop(1, '#faf5ec');
      ctx.fillStyle = sockG; ctx.fillRect(0, h * 0.56, w, h * 0.44);
      ctx.fillStyle = '#faf5ec'; ctx.fillRect(0, h * 0.70, w, h * 0.30);
    });

    // 4. 闭合圆润双面耳贴图（u:[0..0.5] 正面柔粉内耳+宽毛边，u:[0.5..1.0] 背面饱满外耳毛色）
    const makeCatEarMat = (outerHex) => {
      const tex = makeCanvasTex(128, 128, (ctx, w, h) => {
        ctx.fillStyle = outerHex; ctx.fillRect(0, 0, w, h);
        // 正面内耳窝柔粉（留出圆润毛色外沿包边）
        ctx.fillStyle = '#f4bcc0';
        ctx.beginPath(); ctx.ellipse(w * 0.25, h * 0.60, w * 0.16, h * 0.34, 0, 0, TAU); ctx.fill();
        // 耳根温暖白绒毛过渡
        const g = ctx.createLinearGradient(0, h * 0.68, 0, h);
        g.addColorStop(0, 'rgba(250,242,228,0)'); g.addColorStop(1, '#faf2e4');
        ctx.fillStyle = g; ctx.fillRect(0, h * 0.68, w * 0.5, h * 0.32);
      });
      return tex ? toon(0xffffff, { map: tex }) : toon(outerHex);
    };

    // 5. 5节柔性尾贴图
    const tailTex = !isCalico ? makeCanvasTex(128, 256, (ctx, w, h) => {
      ctx.fillStyle = '#df8234'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#b45318';
      for (let y = 26; y < h; y += 38) ctx.fillRect(0, y, w, 14);
      ctx.fillStyle = '#faf2e4'; ctx.fillRect(0, 0, w, 28);
    }) : null;

    const bodyMat = bodyTex ? toon(0xffffff, { map: bodyTex }) : toon(isCalico ? 0xf6f0e6 : 0xdf8234);
    const headMat = headTex ? toon(0xffffff, { map: headTex }) : toon(isCalico ? 0xf6f0e6 : 0xdf8234);
    const limbMat = limbTex ? toon(0xffffff, { map: limbTex }) : toon(isCalico ? 0xf6f0e6 : 0xdf8234);
    const tailMat = isCalico ? darkFur : (tailTex ? toon(0xffffff, { map: tailTex }) : toon(0xdf8234));

    const root = group(ctx.animalRoot, cfg.home[0], 0, cfg.home[1], cfg.id);
    const bodyG = group(root, 0, 0, 0);

    // 1. 真 4 节脊椎 SkinnedMesh 一体放样躯干（臀b0 -> 腰b1 -> 胸b2 -> 颈b3，支持真实弓背与塌腰！）
    const catBody = createSkinnedLoftBody(bodyG, bodyMat, [
      { p: [-0.205, 0.132, 0], rw: 0.015, rh: 0.015, flat: 0.0 },
      { p: [-0.165, 0.140, 0], rw: 0.095 * chub, rh: 0.088 * chub, flat: 0.12 },
      { p: [-0.070, 0.136, 0], rw: 0.112 * chub, rh: 0.104 * chub, flat: 0.25 },
      { p: [ 0.045, 0.138, 0], rw: 0.104 * chub, rh: 0.098 * chub, flat: 0.22 },
      { p: [ 0.138, 0.156, 0], rw: 0.088 * chub, rh: 0.088 * chub, flat: 0.10 },
      { p: [ 0.192, 0.205, 0], rw: 0.056, rh: 0.056, flat: 0.0 },
      { p: [ 0.214, 0.228, 0], rw: 0.020, rh: 0.020, flat: 0.0 }
    ], 30, 24, 4);
    const [spHip, spWaist, spChest, spNeck] = catBody.bones;
    const [bpHip, bpWaist, bpChest, bpNeck] = catBody.bonePos;

    // 2. 专属手工项圈（挂在胸/颈骨上，随脊柱弯曲自然联动）
    const collarG = group(spNeck, 0.172 - bpNeck.x, 0.188 - bpNeck.y, 0);
    collarG.rotation.z = -0.62;
    const colTorus = torus(collarG, toon(isCalico ? 0x263b5e : 0xc9382e), 0, 0, 0, 0.064, 0.010, 20);
    colTorus.rotation.x = Math.PI / 2;
    if (isCalico) {
      ellipsoid(collarG, toon(0x1d2d4a), 0.065, -0.008, 0, 0.014, 0.011, 0.016, highResSphere);
      ellipsoid(collarG, toon(0xe9d8b4), 0.074, -0.017, 0, 0.010, 0.013, 0.005, highResSphere);
    } else {
      ellipsoid(collarG, toon(0xf2c44d), 0.070, -0.016, 0, 0.017, 0.017, 0.017, highResSphere);
      ellipsoid(collarG, darkFur, 0.080, -0.023, 0, 0.008, 0.004, 0.012, highResSphere);
    }

    // 3. 真 2 段关节 SkinnedMesh 无缝四肢（挂在对应胸骨/臀骨上，肩/髋圆顶藏入躯干内，肘/膝真折收零脱臼！）
    const legs = [];
    const catFrontPts = [[0, 0.012, 0], [0.005, -0.036, 0], [0.008, -0.078, 0], [0.012, -0.110, 0]];
    const catRearPts  = [[0, 0.014, 0], [-0.016, -0.036, 0], [-0.014, -0.074, 0], [0.006, -0.110, 0]];
    const legSpecs = [
      { parentBone: spChest, bp: bpChest, x:  0.118, z: -0.052 * chub, rear: false },
      { parentBone: spChest, bp: bpChest, x:  0.118, z:  0.052 * chub, rear: false },
      { parentBone: spHip,   bp: bpHip,   x: -0.118, z: -0.060 * chub, rear: true },
      { parentBone: spHip,   bp: bpHip,   x: -0.118, z:  0.060 * chub, rear: true }
    ];
    for (const ls of legSpecs) {
      const lg = group(ls.parentBone, ls.x - ls.bp.x, 0.112 - ls.bp.y, ls.z);
      const sk = createSkinnedLimb(
        lg, limbMat, ls.rear ? catRearPts : catFrontPts,
        ls.rear ? ((u) => 0.036 - 0.016 * u) : ((u) => 0.030 - 0.011 * u),
        'x', 0.018, 18, 14
      );
      legs.push({ root: lg, upper: sk.upper, lower: sk.lower, knee: sk.knee, tip: sk.tip });
    }

    // 4. 一体平滑雕塑头部（挂在颈骨 spNeck 上，随伸懒腰/弓背丝滑联动）
    const head = group(spNeck, 0.215 - bpNeck.x, 0.232 - bpNeck.y, 0);
    const catHeadGeo = createSculptedHeadGeo(0.088, 0.079, 0.090, (nx, ny, nz, rx, ry, rz) => {
      let x = nx * rx, y = ny * ry, z = nz * rz;
      const cheek = Math.exp(-((nx - 0.22) ** 2 / 0.25 + (ny + 0.28) ** 2 / 0.22));
      z *= 1.0 + 0.12 * cheek;
      const muzzle = Math.exp(-((nx - 0.92) ** 2 / 0.12 + (ny + 0.22) ** 2 / 0.16 + (nz ** 2) / 0.18));
      x += 0.022 * muzzle;
      const lipL = Math.exp(-((nx - 0.88) ** 2 / 0.10 + (ny + 0.26) ** 2 / 0.08 + (nz - 0.24) ** 2 / 0.07));
      const lipR = Math.exp(-((nx - 0.88) ** 2 / 0.10 + (ny + 0.26) ** 2 / 0.08 + (nz + 0.24) ** 2 / 0.07));
      x += 0.008 * (lipL + lipR);
      if (ny < -0.55) y *= 0.94;
      return [x, y, z];
    });
    mesh(catHeadGeo, headMat, head, true, true);

    // 精致动态小粉鼻 + 放大版多帧动态手绘嘴巴
    const noseMesh = ellipsoid(head, catPinkMat, 0.108, -0.010, 0, 0.0095, 0.007, 0.0115, highResSphere);
    const catMouth = buildAnimatedMouth(head, 'x', 0.056);
    catMouth.mesh.position.set(0.112, -0.030, 0);
    catMouth.mesh.rotation.z = -0.14; // 顺着吻部下颌微倾贴合

    // 灵动双层眼 + 宽基圆润闭合耳 + 3根独立动态渐细3D软胡须
    const eyeIrisHex = isCalico ? 0xd89d34 : 0x6ca454;
    const catEarGeo = createCuppedEarGeo(0.064, 0.068, 0.020, 0.011, 16, 20);
    const earMatL = makeCatEarMat(isCalico ? '#332822' : '#df8234');
    const earMatR = makeCatEarMat(isCalico ? '#da7630' : '#df8234');
    const whiskerMat = toon(isCalico ? 0x5c4d44 : 0xfff8ee, { transparent: true, opacity: 0.88 });
    const earsRig = [], whiskersRig = [], eyesRig = [];

    for (const side of [-1, 1]) {
      const eye = buildAnimeEye(head, eyeIrisHex, 0.012, 0.017, 0.014);
      eye.group.position.set(0.078, 0.015, side * 0.039);
      eye.group.rotation.y = -side * 0.42;
      eyesRig.push(eye);

      const earPivot = group(head, -0.004, 0.044, side * 0.046);
      const baseRx = side * 0.24, baseRy = Math.PI * 0.5 - side * 0.24, baseRz = -0.06;
      earPivot.rotation.set(baseRx, baseRy, baseRz);
      mesh(catEarGeo, side > 0 ? earMatR : earMatL, earPivot, true, true);
      earsRig.push({ pivot: earPivot, side, baseRx, baseRy, baseRz });

      const strands = [];
      const wSpecs = [
        { y: -0.013, z: 0.032, len: 0.064, pitch:  0.16, yaw: -side * 0.14 },
        { y: -0.021, z: 0.035, len: 0.074, pitch:  0.00, yaw: -side * 0.20 },
        { y: -0.029, z: 0.032, len: 0.060, pitch: -0.18, yaw: -side * 0.26 }
      ];
      for (const ws of wSpecs) {
        const sp = group(head, 0.082, ws.y, side * ws.z);
        const wGeo = createTaperedWhiskerGeo([
          [0, 0, 0], [-0.004, 0.003, side * ws.len * 0.48], [-0.014, -0.004, side * ws.len]
        ], 0.0017, 8, 5);
        mesh(wGeo, whiskerMat, sp, false, false);
        strands.push({ pivot: sp, basePitch: ws.pitch, baseYaw: ws.yaw });
      }
      whiskersRig.push({ side, forwardAxis: 'x', strands });
    }

    // 5. 真 SkinnedMesh 5 节链式柔性 S 型猫尾（挂在臀骨 spHip 上）
    const tailAnchor = group(spHip, -0.185 - bpHip.x, 0.140 - bpHip.y, 0);
    const tailSkinned = createSkinnedTail(
      tailAnchor, tailMat,
      [[0, 0, 0], [-0.072, 0.036, 0], [-0.132, 0.120, 0], [-0.118, 0.208, 0], [-0.088, 0.258, 0]],
      (u) => 0.024 - 0.009 * u,
      24, 12, 5
    );

    const updateSecondary = createSecondaryMotionRig({
      tailBones: tailSkinned.bones, tailPitchAxis: 'z',
      ears: earsRig, whiskers: whiskersRig, eyes: eyesRig,
      nose: noseMesh, noseBaseY: -0.010, mouth: catMouth,
      seed: isCalico ? 3.1 : 17.4
    });

    const agent = registerDynamicCollider(cfg.id, cfg.home[0], cfg.home[1], 0.28);
    const pace = isCalico ? 1.08 : 0.86;
    const st = {
      action: 'cat_sit_watch', lastAct: '', lastSeq: -1, clipT: 0, timer: 3.6 + (isCalico ? 0 : 1.9),
      interactAct: null, interactT: 0, clickCount: 0, shelterAbort: 0, repickCd: 0,
      x: cfg.home[0], z: cfg.home[1], yaw: 0.4, tx: cfg.home[0], tz: cfg.home[1], wpIdx: 0,
      pose: {
        bY: 0, bRx: 0, sp0: 0, sp1: 0, sp2: 0, sp3: 0,
        hRx: 0, hRy: 0, hRz: 0,
        fuL: 0, flL: 0, fuR: 0, flR: 0, fuRx: 0, flRy: 0,
        buL: 0, blL: 0, buR: 0, blR: 0
      }
    };
    const wps = [cfg.home, [cfg.home[0] + 0.95, cfg.home[1] + 0.45], [cfg.home[0] - 0.45, cfg.home[1] + 0.65]];
    // 巡游地盘（整块草坪减去池塘/兔笼/长椅/亭柱），不再是这 3 个点之间的小圈
    const terr = ROAM[cfg.id] || ROAM.cat_calico;
    const catIdx = CAT_IDX[cfg.id] === undefined ? 0 : CAT_IDX[cfg.id];
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === cfg.id && EnvState.lockedAction);
      const act = st.interactT > 0 ? st.interactAct : (isManual ? EnvState.lockedAction : st.action);
      if (st.interactT > 0) st.interactT = Math.max(0, st.interactT - dt);

      if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
        st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
      }
      st.clipT += dt;
      const ct = st.clipT;

      // 全身骨骼姿态通道（4节脊椎 + 4×2节屈伸关节腿，彻底消灭穿模扎地！）
      let bY = 0, bRx = 0, sp0 = 0, sp1 = 0, sp2 = 0, sp3 = 0;
      let hRx = 0, hRy = 0, hRz = 0;
      let fuL = 0, flL = 0, fuR = 0, flR = 0, fuRx = 0, flRy = 0;
      let buL = 0, blL = 0, buR = 0, blR = 0;
      let facial = {};

      const isBadWeather = (EnvState.weather === 'rain' || EnvState.weather === 'storm' || EnvState.weather === 'snow' || EnvState.weather === 'sunshower' || (typeof WorldState !== 'undefined' && WorldState.rainLevel > 0.15));
      const isNightNow = (EnvState.time === 'night');
      if (st.shelterAbort > 0) st.shelterAbort = Math.max(0, st.shelterAbort - dt);
      if (st.perchCd > 0) st.perchCd = Math.max(0, st.perchCd - dt);
      for (const e of eyesRig) { if (e.setNightGlow) e.setNightGlow(globalNightK.value, isCalico ? 0xd9a226 : 0x56c862); }

      // [v71] 真实室内避雨点：三花猫进「みずき商店 1F 室内」，橘猫进「ひかり堂书店/纯喫茶 1F 室内」
      const shelterSpot = isCalico ? [-2.35, -1.65] : [10.15, -2.35];
      const shelterDoor = isCalico ? [-2.25,  1.45] : [10.15,  1.35];
      const shelterFloorY = 0.34;
      // [v71] 高处跳跃休息点（车顶、滑梯顶台、公园长椅、书店木箱/吧台边）
      const PERCHES = isCalico ? [
        { name: '旧红车车顶',   launch: [-2.75,  5.30], land: [-4.38,  4.98], y: 1.38 },
        { name: '公园滑梯顶台', launch: [-6.15, 12.60], land: [-5.30, 12.60], y: 1.54 },
        { name: '公园木长椅',   launch: [ 1.20, 11.42], land: [ 1.20, 10.60], y: 0.50 },
      ] : [
        { name: '书店街角木箱', launch: [ 8.22,  2.05], land: [ 7.65,  1.45], y: 0.58 },
        { name: '纯喫茶吧台边', launch: [ 9.55, -1.35], land: [ 9.55, -2.45], y: 0.85 },
        { name: '书店一楼窗边', launch: [11.65, -0.15], land: [11.65, -1.05], y: 0.36 },
      ];
      if (!st.perchInit) {
        st.perchInit = true;
        st.perchMode = 'ground'; // 'ground' | 'approach' | 'jump_up' | 'perched' | 'jump_down'
        st.perchObj = null; st.perchT = 0; st.jumpT = 0; st.perchCd = isCalico ? 2.5 : 5.0;
        st.inIndoorShelter = false;
      }

      // 下雨时若正在高处休息，立刻优雅跳回地面去室内避雨
      if (isBadWeather && st.perchMode === 'perched') {
        st.perchMode = 'jump_down'; st.jumpT = 0;
        st.jumpFrom = [st.x, st.gy || st.perchObj.y, st.z];
        st.jumpTo   = [st.perchObj.launch[0], groundYAt(st.perchObj.launch[0], st.perchObj.launch[1]), st.perchObj.launch[1]];
      } else if (isBadWeather && st.perchMode === 'approach') {
        st.perchMode = 'ground'; st.perchObj = null;
      }

      const atShelter = Math.hypot(st.x - shelterSpot[0], st.z - shelterSpot[1]) < 0.36;
      st.inIndoorShelter = isBadWeather && atShelter;
      const isJumping = (st.perchMode === 'jump_up' || st.perchMode === 'jump_down');
      const effectiveAct = isJumping ? 'cat_leap_perch'
        : (st.perchMode === 'approach') ? 'cat_prowl_walk'
        : (st.perchMode === 'perched') ? (st.perchRestAct || 'cat_loaf_nap')
        : (auto && st.interactT <= 0 && isBadWeather && !atShelter && st.shelterAbort <= 0) ? 'cat_prowl_walk'
        : act;

      if (effectiveAct === 'cat_leap_perch') {
        const dur = 0.62;
        st.jumpT = Math.min(dur, st.jumpT + dt);
        const u = st.jumpT / dur;
        const su = u * u * (3 - 2 * u);
        st.x = mix(st.jumpFrom[0], st.jumpTo[0], su);
        st.z = mix(st.jumpFrom[2], st.jumpTo[2], su);
        const arcH = 0.44 * Math.sin(u * Math.PI);
        st.jumpY = mix(st.jumpFrom[1], st.jumpTo[1], su) + arcH;
        const jdx = st.jumpTo[0] - st.jumpFrom[0], jdz = st.jumpTo[2] - st.jumpFrom[2];
        if (Math.hypot(jdx, jdz) > 0.05) st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(jdx, jdz, 'x'), 12, dt);
        agent.x = st.x; agent.z = st.z;
        const air = Math.sin(u * Math.PI);
        const pitch = -Math.cos(u * Math.PI);
        bY = 0; sp0 = pitch * 0.28 * air; sp1 = pitch * 0.16 * air; sp2 = -0.08 * air; sp3 = -pitch * 0.14 * air;
        fuL = -0.72 * air; flL = -0.18 * air; fuR = -0.72 * air; flR = -0.18 * air;
        buL =  0.76 * air; blL = -0.22 * air; buR =  0.76 * air; blR = -0.22 * air;
        facial = { mouth: 'idle', eye: 'open', tail: 'stretch' };
        if (st.jumpT >= dur) {
          if (st.perchMode === 'jump_up') {
            st.perchMode = 'perched';
            st.perchRestAct = Math.random() < 0.65 ? 'cat_loaf_nap' : 'cat_groom_paw';
            st.perchT = 7.5 + Math.random() * 5.5;
          } else {
            st.perchMode = 'ground';
            st.perchObj = null;
            st.perchCd = 10.0 + Math.random() * 8.0;
            st.action = 'cat_prowl_walk';
            const nxt = pickRoamPoint(agent, terr);
            if (nxt) { st.tx = nxt.x; st.tz = nxt.z; }
          }
        }
      } else if (effectiveAct === 'cat_prowl_walk') {
        // 避雨两段式进屋：先经门口再进干燥室内，防止被外墙挡住
        const needDoorFirst = isBadWeather && st.z > 0.85 && Math.hypot(st.x - shelterDoor[0], st.z - shelterDoor[1]) > 0.55;
        const tgtX = isBadWeather ? (needDoorFirst ? shelterDoor[0] : shelterSpot[0])
                   : (st.perchMode === 'approach' && st.perchObj ? st.perchObj.launch[0] : st.tx);
        const tgtZ = isBadWeather ? (needDoorFirst ? shelterDoor[1] : shelterSpot[1])
                   : (st.perchMode === 'approach' && st.perchObj ? st.perchObj.launch[1] : st.tz);
        const dx = tgtX - st.x, dz = tgtZ - st.z, dist = Math.hypot(dx, dz);
        st.repickCd = Math.max(0, (st.repickCd || 0) - dt);
        if (st.perchMode === 'approach' && st.perchObj && dist < 0.32) {
          // 抵达起跳点 -> 抛物线起跳上车顶/滑梯/长椅/木箱！
          st.perchMode = 'jump_up'; st.jumpT = 0;
          st.jumpFrom = [st.x, st.gy || groundYAt(st.x, st.z), st.z];
          st.jumpTo   = [st.perchObj.land[0], st.perchObj.y, st.perchObj.land[1]];
        } else if (!isBadWeather && st.perchMode === 'ground' && (dist < 0.22 || (st.repickCd <= 0 && isPointOccupied(st.tx, st.tz, agent, 0.30)))) {
          const nxt = pickRoamPoint(agent, terr);
          if (nxt) { st.tx = nxt.x; st.tz = nxt.z; st.repickCd = 1.1; }
        } else if (dist >= 0.16) {
          const spdMul = isBadWeather ? 1.32 : (isNightNow ? 1.18 : 0.94);
          // 进室内避雨时允许穿过门洞并平滑进入室内地板
          if (isBadWeather && !needDoorFirst) {
            const step = Math.min(dist, dt * 0.88 * pace * spdMul);
            st.x += (dx / dist) * step; st.z += (dz / dist) * step;
            agent.x = st.x; agent.z = st.z;
            st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(dx, dz, 'x'), 10, dt);
          } else {
            agent.x = st.x; agent.z = st.z;
            const res = steerAndResolveMove(agent, tgtX, tgtZ, dt * 0.84 * pace * spdMul, dt);
            st.x = res.x; st.z = res.z;
            st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(Math.sin(res.yaw), Math.cos(res.yaw), 'x'), 10, dt);
            if (!isBadWeather && res.blocked) {
              if (st.perchMode === 'approach') { st.perchMode = 'ground'; st.perchObj = null; st.perchCd = 6.0; }
              const nxt = pickRoamPoint(agent, terr);
              if (nxt) { st.tx = nxt.x; st.tz = nxt.z; st.repickCd = 1.1; }
            }
          }
        }
        const ph = ct * 6.8 * pace;
        const s = Math.sin(ph), c = Math.cos(ph);
        bY = Math.abs(c) * 0.010;
        sp1 = Math.sin(ph) * 0.05; sp2 = -Math.sin(ph) * 0.04;
        fuL = s * 0.36; flL = Math.max(0, -c) * -0.45;
        fuR = -s * 0.36; flR = Math.max(0, c) * -0.45;
        buR = s * 0.34; blR = Math.max(0, -c) * 0.42;
        buL = -s * 0.34; blL = Math.max(0, c) * 0.42;
        facial = { mouth: 'idle', tail: 'walk' };
      } else if (act === 'cat_sit_watch') {
        // 真·四爪稳稳落地端坐：后腿深蹲折叠降低臀高(bu=1.05, bl=-1.38)，脊柱柔和昂首(sp0=0.16, sp1=0.16)，前腿顺势垂直稳踩地面，前爪与后爪严丝合缝同处地面！
        bY = 0; sp0 = 0.16; sp1 = 0.16; sp2 = -0.08; sp3 = -0.22;
        const chestAng = sp0 + sp1 + sp2;
        fuL = -chestAng - 0.05; flL = -0.02; fuR = -chestAng - 0.05; flR = -0.02;
        buL = 1.05; blL = -1.38; buR = 1.05; blR = -1.38;
        hRy = Math.sin(ct * 1.15) * 0.42; hRx = Math.sin(ct * 0.7) * 0.06;
        facial = { mouth: 'idle', tail: 'idle' };
      } else if (act === 'cat_groom_paw') {
        // 真·坐姿舔爪洗脸：挺胸端坐稳重，左前爪笔直撑地，右前爪轻抬至嘴前
        const cyc = ct % 3.2;
        bY = 0; sp0 = 0.36; sp1 = 0.18; sp2 = -0.08; sp3 = -0.42;
        const chestAng = sp0 + sp1 + sp2;
        fuL = -chestAng - 0.04; flL = 0.02;
        buL = 0.88; blL = -1.18; buR = 0.88; blR = -1.18;
        if (cyc < 1.9) {
          const lick = Math.sin(cyc * 9.0);
          fuR = 0.65 + lick * 0.10; flR = 0.55 + lick * 0.14; fuRx = -0.22;
          hRz = -0.24 + lick * 0.06; hRy = 0.20;
          facial = { mouth: 'lick', eye: 'happy', tail: 'idle' };
        } else {
          const rub = Math.sin((cyc - 1.9) * 7.2);
          fuR = 0.78 + rub * 0.12; flR = 0.68 + rub * 0.14; fuRx = -0.28;
          hRz = -0.18 + rub * 0.08; hRy = 0.26; hRx = 0.10;
          facial = { mouth: 'idle', eye: 'happy', tail: 'idle' };
        }
      } else if (act === 'cat_stretch_bow') {
        const u = Math.min(1, (ct % 3.4) / 3.4);
        const env = u < 0.24 ? (u / 0.24) : u < 0.74 ? 1.0 : (1.0 - (u - 0.74) / 0.26);
        bY = 0;
        sp0 = -0.10 * env; sp1 = -0.18 * env; sp2 = 0.16 * env; sp3 = 0.24 * env;
        fuL = 1.24 * env; flL = 0.10 * env; fuR = 1.24 * env; flR = 0.10 * env;
        buL = -sp0; blL = 0.0; buR = -sp0; blR = 0.0;
        facial = { mouth: env > 0.45 ? 'happy' : 'idle', eye: env > 0.45 ? 'squint' : 'open', tail: 'stretch' };
      } else if (act === 'cat_loaf_nap') {
        // 真·安静趴卧打盹：肚皮沉稳贴地（bY=-0.048），前臂向前温和伸出半曲、后腿顺向平卧贴地，彻底告别扭曲膝盖！
        bY = -0.046 + Math.sin(ct * 1.6) * 0.002;
        sp0 = 0.0; sp1 = 0.02; sp2 = -0.02; sp3 = -0.10;
        fuL = 0.88; flL = -0.45; fuR = 0.88; flR = -0.45;
        buL = 0.65; blL = -0.72; buR = 0.65; blR = -0.72;
        hRz = -0.16; hRy = 0.16;
        facial = { mouth: 'sleep', eye: 'sleep', tail: 'curl' };
      } else if (act === 'cat_pet_purr') {
        const rub = Math.sin(ct * 6.0);
        bY = 0; sp0 = -0.08; sp1 = 0.20 + rub * 0.05; sp2 = -0.16; sp3 = 0.12;
        hRz = 0.18 + rub * 0.14; hRx = Math.sin(ct * 4.0) * 0.20;
        facial = { mouth: 'happy', eye: 'happy', tail: 'happy' };
      } else if (act === 'cat_startle_arch') {
        if (ct < 0.36) {
          const jp = Math.sin((ct / 0.36) * Math.PI);
          bY = jp * 0.14; sp1 = 0.28 * jp; sp2 = -0.24 * jp;
          fuL = 0.38 * jp; flL = -0.35 * jp; fuR = 0.38 * jp; flR = -0.35 * jp;
          buL = -0.38 * jp; blL = 0.35 * jp; buR = -0.38 * jp; blR = 0.35 * jp;
        } else {
          const shiver = Math.sin(ct * 32.0) * 0.012;
          bY = Math.abs(shiver) * 0.3; bRx = shiver;
          sp0 = -0.20; sp1 = 0.52; sp2 = -0.42; sp3 = -0.12;
          fuL = 0.16; flL = -0.08; fuR = 0.16; flR = -0.08;
          buL = 0.20; blL = -0.08; buR = 0.20; blR = -0.08;
          hRy = Math.sin(ct * 10.0) * 0.12;
        }
        facial = { mouth: 'hiss', eye: 'startle', tail: 'bristle' };
      } else if (act === 'cat_belly_roll') {
        const roll = Math.min(1, ct / 0.45);
        const knead = Math.sin(ct * 7.2);
        bY = 0.102 * roll; bRx = 1.35 * roll;
        fuL = 0.45 + knead * 0.25; flL = 0.65 + knead * 0.25;
        fuR = 0.45 - knead * 0.25; flR = 0.65 - knead * 0.25;
        buL = -0.35 - knead * 0.20; blL = -0.55;
        buR = -0.35 + knead * 0.20; blR = -0.55;
        hRy = 0.22 * roll; hRx = -0.32 * roll;
        facial = { mouth: 'lick', eye: 'happy', tail: 'happy' };
      }

      if (auto && st.interactT <= 0) {
        if (st.perchMode === 'perched') {
          st.perchT -= dt;
          if (st.perchT <= 0) {
            st.perchMode = 'jump_down'; st.jumpT = 0;
            st.jumpFrom = [st.x, st.perchObj.y, st.z];
            st.jumpTo   = [st.perchObj.launch[0], groundYAt(st.perchObj.launch[0], st.perchObj.launch[1]), st.perchObj.launch[1]];
          }
        } else if (st.perchMode === 'ground') {
          st.timer -= dt;
          if (st.timer <= 0) {
            if (!isBadWeather && st.perchCd <= 0 && Math.random() < 0.42) {
              st.perchObj = PERCHES[Math.floor(Math.random() * PERCHES.length)];
              st.perchMode = 'approach';
              st.action = 'cat_prowl_walk';
              st.timer = 6.5;
            } else if (catDesync.claim(catIdx, t)) {
              const list = isBadWeather
                ? ['cat_loaf_nap', 'cat_groom_paw', 'cat_sit_watch']
                : isNightNow
                  ? ['cat_prowl_walk', 'cat_prowl_walk', 'cat_sit_watch', 'cat_stretch_bow']
                  : ['cat_prowl_walk', 'cat_prowl_walk', 'cat_sit_watch', 'cat_groom_paw', 'cat_stretch_bow', 'cat_loaf_nap'];
              st.action = catDesync.pick(catIdx, list);
              st.timer = isNightNow ? (2.6 + Math.random() * 2.0) : (4.2 + Math.random() * 3.0);
              catDesync.commit(catIdx, t, st.action, [3.4, 7.2]);
              if (st.action === 'cat_prowl_walk') {
                const nxt = pickRoamPoint(agent, terr);
                if (nxt) { st.tx = nxt.x; st.tz = nxt.z; st.repickCd = 0; }
              }
            } else st.timer = 0.15;
          }
        }
      }

      const al = Math.min(1, dt * 8.5), p = st.pose;
      p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al);
      p.sp0 = mix(p.sp0, sp0, al); p.sp1 = mix(p.sp1, sp1, al); p.sp2 = mix(p.sp2, sp2, al); p.sp3 = mix(p.sp3, sp3, al);
      p.hRx = mix(p.hRx, hRx, al); p.hRy = mix(p.hRy, hRy, al); p.hRz = mix(p.hRz, hRz, al);
      p.fuL = mix(p.fuL, fuL, al); p.flL = mix(p.flL, flL, al); p.fuR = mix(p.fuR, fuR, al); p.flR = mix(p.flR, flR, al);
      p.fuRx = mix(p.fuRx, fuRx, al);
      p.buL = mix(p.buL, buL, al); p.blL = mix(p.blL, blL, al); p.buR = mix(p.buR, buR, al); p.blR = mix(p.blR, blR, al);

      const yPrev = bodyG.position.y;   // 本帧起始高度：贴地求解与「空中/翻肚直接给高度」交接时限速用
      bodyG.rotation.x = p.bRx;
      spHip.rotation.z = p.sp0; spWaist.rotation.z = p.sp1; spChest.rotation.z = p.sp2; spNeck.rotation.z = p.sp3;
      head.rotation.set(p.hRx, p.hRy, p.hRz);
      legs[0].upper.rotation.set(0, 0, p.fuL); legs[0].lower.rotation.z = p.flL;
      legs[1].upper.rotation.set(p.fuRx, 0, p.fuR); legs[1].lower.rotation.z = p.flR;
      legs[2].upper.rotation.z = p.buL; legs[2].lower.rotation.z = p.blL;
      legs[3].upper.rotation.z = p.buR; legs[3].lower.rotation.z = p.blR;

      st.effectiveAct = effectiveAct;
      updateSecondary(t, dt, effectiveAct, facial);
      // 脚下地面高度（低矮石阶可踩上去）：一阶跟随，4cm 台阶不会让整只猫跳一下。
      // ⚠ 只能用「把贴地求解器的目标抬高」这一种方式：如果把 root.y 抬起来，下面的求解器
      //   仍把最低点压回世界 0.002 —— 两下一抵消，猫的脚还是插在石阶里（等于没改）。
      const wantGY = isJumping ? st.jumpY
                   : (st.perchMode === 'perched' && st.perchObj) ? st.perchObj.y
                   : st.inIndoorShelter ? shelterFloorY
                   : groundYAt(st.x, st.z);
      st.gy = isJumping ? wantGY : (st.gy === undefined ? wantGY : mix(st.gy, wantGY, Math.min(1, dt * 12)));
      root.position.set(st.x, 0, st.z); root.rotation.y = st.yaw;
      // 实时贴地约束求解器：自动检测四爪尖、膝/肘与腹部最低点，杜绝任何动作穿地或悬空！
      if (act !== 'cat_belly_roll' && !(act === 'cat_startle_arch' && ct < 0.36)) {
        bodyG.position.y = 0;
        root.updateMatrixWorld(true);
        const tmpV = (_tmpV_cat || (_tmpV_cat = new T.Vector3()));   // 每帧 new 会进 GC，复用同一个
        let minY = 999;
        for (const lg of legs) {
          lg.tip.getWorldPosition(tmpV); if (tmpV.y - 0.012 < minY) minY = tmpV.y - 0.012;
          lg.knee.getWorldPosition(tmpV); if (tmpV.y - 0.020 < minY) minY = tmpV.y - 0.020;
        }
        spWaist.getWorldPosition(tmpV); if (tmpV.y - 0.095 * chub < minY) minY = tmpV.y - 0.095 * chub;
        spChest.getWorldPosition(tmpV); if (tmpV.y - 0.092 * chub < minY) minY = tmpV.y - 0.092 * chub;
        spHip.getWorldPosition(tmpV); if (tmpV.y - 0.092 * chub < minY) minY = tmpV.y - 0.092 * chub;
        head.getWorldPosition(tmpV); if (tmpV.y - 0.084 < minY) minY = tmpV.y - 0.084;
        // 贴地求解给的是「本帧应有的绝对高度」。它和「翻肚/起跳时直接给 p.bY」两种口径
        // 交接那一帧会差 0.066m（实测 13.1m/s 单帧位移）。统一按 2.5m/s 过渡，脚不会一顿。
        const yWant = p.bY - minY + 0.002 + st.gy;   // 目标地面 = 道具顶面（石阶可踩）
        bodyG.position.y = yPrev + clamp(yWant - yPrev, -2.5 * dt, 2.5 * dt);
      } else {
        const yAir = p.bY + st.gy;   // 空中/翻肚分支同样叠加地形高程，杜绝高台/山坡沉地
        bodyG.position.y = yPrev + clamp(yAir - yPrev, -2.5 * dt, 2.5 * dt);
      }
    });
    return {
      ...cfg, root, camOffset: V(1.1, 0.78, 1.25),
      nudge: (dx, dz) => { st.x += dx; st.z += dz; return { x: st.x, z: st.z }; },
      getInfo: () => ({ state: st.interactT > 0 ? st.interactAct : (st.effectiveAct || st.action), pos: [st.x, 0, st.z] }),
      // 位移停滞看门狗回调：走得动才走。被同伴/屋檐柱顶住时不再原地踩猫步，
      // 先坐下张望 2.8s（真猫被挡住也是这个反应），并暂时放弃「雨中赶往屋檐」的强制行走。
      onStall: (state) => {
        if (state !== 'cat_prowl_walk') return;
        st.shelterAbort = 10.0;
        st.action = 'cat_sit_watch'; st.timer = 2.8;
        const nxt = pickRoamPoint(agent, terr);
        if (nxt) { st.tx = nxt.x; st.tz = nxt.z; st.repickCd = 1.1; }
      },
      interact: () => {
        st.clickCount++;
        const pick = cfg.interactActions[(st.clickCount - 1) % cfg.interactActions.length];
        st.interactAct = pick;
        st.interactT = pick === 'cat_startle_arch' ? 2.4 : 3.0;
        const shortName = cfg.name.split('(')[0];
        if (pick === 'cat_startle_arch') { showToast(`${shortName}吓了一跳，弹起落地炸毛弓背发出「哈——」的一声！`); }
        else if (pick === 'cat_belly_roll') { StudioVFX.spawnHearts(root.position.x, root.position.y + 0.32, root.position.z, 5); showToast(`${shortName}舒服地翻出软乎乎的肚皮求挠！`); }
        else { StudioVFX.spawnHearts(root.position.x, root.position.y + 0.35, root.position.z, 5); showToast(cfg.toast); }
      }
    };
  }

  // C. 真·单网格一体成型神社小赤狐（SDF 隐式融球素体 + Taubin平滑 + 3D空间三渲二顶点色 + 全身17骨单皮蒙皮）

  return { createCat };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.groundYAt, HKAnimalCtx.data.globalNightK);
Object.assign(globalThis, __cat_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__cat_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/cat.js ========== */
/* ========== src/animals/fox.js ========== */
/* ============================================================================
 * shared/animals/fox.js —— 狐狸工厂（SDF 头模 + 轻快步/高扑/嗅闻/坐卧/受惊）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L8759–L9329（571 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
    // 复用临时向量：动画器每帧调用，不能在里面 new（GC 抖动会体现为偶发掉帧）
    let _tmpV_fox = null;
  HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast","groundYAt"], 'fox.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __fox_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, groundYAt) {
  function createFox() {
    const foxM = {
      dark: toon(0x26201b), cream: toon(0xfbf4e6),
      redCord: toon(0xd13328), gold: toon(0xf0c248), paper: toon(0xfaf8f2)
    };
    // 站位说明：旧站位 (-2.5,-2.1) 落在避雨亭四根柱子的**排斥场内部**（柱 r=0.16，狐 r=0.30，
    // 而避障安全半径是 r_ob+r_agent+0.42=0.88），于是巡逻路点永远到不了 —— 每帧被推回去，
    // 狐狸就在原地踩小跑动画。现在挪到亭子东南侧的空草地，路点全部避开亭柱与兔笼的排斥场。
    // 出生点/巡游路点来自场景清单的地盘表：场地一挪，狐狸跟着走（以前写死 -1.55/-1.30）
    const FOXG = ctx.sceneMap.ground.fox;
    const foxG = group(ctx.animalRoot, FOXG.home[0], 0, FOXG.home[1], 'fox_shrine');

    // 1. 定义整只小狐狸的统一 3D 隐式距离场（躯干+胸廓+脖颈+头骨+蓬松颊毛+圆润吻部+四条腿+飞节+雕塑三趾脚掌+蓬松纺锤大尾 = 1 整块零接缝素体！）
    function foxSDF(x, y, z) {
      const ax = Math.abs(x);
      // 躯干脊柱 + 蓬松前胸 + 修长脖颈
      let d = sdCapsule(x, y, z, 0, 0.275, -0.20, 0, 0.285, 0.14, 0.098, 0.114);
      d = smin(d, sdEllipsoid(x, y, z, 0, 0.280, 0.165, 0.106, 0.112, 0.104), 0.042);
      d = smin(d, sdCapsule(x, y, z, 0, 0.305, 0.165, 0, 0.420, 0.252, 0.064, 0.052), 0.036);

      // 头部 + 标志性向外舒展的蓬松白颊毛 + 圆润柔和的狐狸吻部（全部平滑融成一体！）
      let dHead = sdEllipsoid(x, y, z, 0, 0.434, 0.264, 0.095, 0.085, 0.098);
      dHead = smin(dHead, sdEllipsoid(ax, y, z, 0.064, 0.412, 0.282, 0.056, 0.038, 0.050), 0.032);
      dHead = smin(dHead, sdCapsule(x, y, z, 0, 0.422, 0.315, 0, 0.410, 0.418, 0.045, 0.020), 0.028);
      d = smin(d, dHead, 0.026);

      // 前肢（肩窝平滑融入胸廓 -> 纤细前臂 -> 柔和脚踝 -> 一体雕塑三趾软爪！）
      let dFL = sdCapsule(ax, y, z, 0.062, 0.248, 0.135, 0.062, 0.132, 0.126, 0.031, 0.021);
      dFL = smin(dFL, sdCapsule(ax, y, z, 0.062, 0.132, 0.126, 0.062, 0.022, 0.136, 0.020, 0.016), 0.014);
      let dFPaw = sdEllipsoid(ax, y, z, 0.062, 0.016, 0.156, 0.022, 0.014, 0.027);
      dFPaw = smin(dFPaw, sdEllipsoid(ax, y, z, 0.062, 0.014, 0.180, 0.009, 0.010, 0.011), 0.008);
      dFPaw = smin(dFPaw, sdEllipsoid(ax, y, z, 0.050, 0.014, 0.174, 0.008, 0.009, 0.010), 0.007);
      dFPaw = smin(dFPaw, sdEllipsoid(ax, y, z, 0.074, 0.014, 0.174, 0.008, 0.009, 0.010), 0.007);
      dFL = smin(dFL, dFPaw, 0.012);
      d = smin(d, dFL, 0.024);

      // 后肢（饱满弧形大腿平滑融入臀部 -> 微曲飞节 -> 纤细小腿 -> 一体雕塑三趾软爪！）
      let dRL = sdCapsule(ax, y, z, 0.068, 0.252, -0.145, 0.068, 0.134, -0.178, 0.042, 0.022);
      dRL = smin(dRL, sdCapsule(ax, y, z, 0.068, 0.134, -0.178, 0.068, 0.022, -0.144, 0.021, 0.016), 0.014);
      let dRPaw = sdEllipsoid(ax, y, z, 0.068, 0.016, -0.124, 0.022, 0.014, 0.027);
      dRPaw = smin(dRPaw, sdEllipsoid(ax, y, z, 0.068, 0.014, -0.100, 0.009, 0.010, 0.011), 0.008);
      dRPaw = smin(dRPaw, sdEllipsoid(ax, y, z, 0.056, 0.014, -0.106, 0.008, 0.009, 0.010), 0.007);
      dRPaw = smin(dRPaw, sdEllipsoid(ax, y, z, 0.080, 0.014, -0.106, 0.008, 0.009, 0.010), 0.007);
      dRL = smin(dRL, dRPaw, 0.012);
      d = smin(d, dRL, 0.030);

      // 修长优雅水滴形蓬松狐尾（细腰尾根 -> 柔和丰盈中段 -> 流畅渐细水滴尖端，绝不臃肿成圆球！）
      let dTail = sdCapsule(x, y, z, 0, 0.274, -0.215, 0, 0.292, -0.345, 0.028, 0.058);
      dTail = smin(dTail, sdCapsule(x, y, z, 0, 0.292, -0.345, 0, 0.312, -0.490, 0.058, 0.072), 0.030);
      dTail = smin(dTail, sdCapsule(x, y, z, 0, 0.312, -0.490, 0, 0.318, -0.625, 0.070, 0.038), 0.028);
      dTail = smin(dTail, sdCapsule(x, y, z, 0, 0.318, -0.625, 0, 0.304, -0.730, 0.036, 0.010), 0.022);
      d = smin(d, dTail, 0.026);

      return d;
    }

    // 2. 提取单张无缝流形网格 + 3 轮 Taubin 保体积平滑（零棱角、零拼接缝！）
    const foxUnifiedGeo = buildSurfaceNetGeo(foxSDF, [-0.16, -0.02, -0.77], [0.16, 0.56, 0.46], 0.0125, 3);

    // 3. 3D 空间直接三渲二顶点着色（无 UV 极点扭曲、绝不上下颠倒！）
    const posAttr = foxUnifiedGeo.attributes.position;
    const vCount = posAttr.count;
    const colArr = new Float32Array(vCount * 3);
    const cOrange = new T.Color(0xd96228), cBack = new T.Color(0xc24f1d);
    const cCream  = new T.Color(0xfbf4e6), cBlack = new T.Color(0x26201b);
    const tmpCol  = new T.Color();

    for (let i = 0; i < vCount; i++) {
      const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
      const ax = Math.abs(x);
      tmpCol.copy(cOrange);

      // 脊背微深赤红层次
      if (y > 0.33 && z > -0.22 && z < 0.22 && ax < 0.065) {
        tmpCol.lerp(cBack, clamp((y - 0.33) / 0.06, 0, 0.65));
      }
      // 奶油白腹胸围脖与下颌颊毛（光滑椭球边界，绝不渗到肩背上！）
      const isBelly = (z > -0.19 && z < 0.22 && y < 0.218 + 0.03 * Math.max(0, z) && ax < 0.072);
      const isChest = (sdEllipsoid(x, y, z, 0, 0.268, 0.225, 0.088, 0.102, 0.082) < 0.006);
      const isCheek = (z > 0.22 && y > 0.355 && y < 0.416 - 0.010 * Math.cos(x * 28.0));
      if (isBelly || isChest || isCheek) {
        tmpCol.copy(cCream);
      }
      // 焦黑纤细长袜与一体三趾黑软爪
      if (y < 0.150 && z > -0.22 && z < 0.22 && ax > 0.028) {
        const sockK = clamp((0.140 - y) / 0.034, 0, 1);
        tmpCol.lerp(cBlack, sockK);
      }
      // 流畅水滴形大尾锯齿奶油白尖（干净占尾端 1/3）
      if (z < -0.53) {
        const ang = Math.atan2(y - 0.312, x);
        const sawEdge = -0.575 + 0.022 * Math.sin(ang * 5.0);
        if (z < sawEdge) tmpCol.copy(cCream);
      }
      colArr[i * 3] = tmpCol.r; colArr[i * 3 + 1] = tmpCol.g; colArr[i * 3 + 2] = tmpCol.b;
    }
    foxUnifiedGeo.setAttribute('color', new T.Float32BufferAttribute(colArr, 3));

    // 4. 构建统一 17 骨骨架树（0..3 脊椎，4..11 四条2段腿，12..16 五节蓬松大尾）
    const bones = [];
    const mkBone = (parent, x, y, z) => {
      const b = new T.Bone(); b.position.set(x, y, z);
      if (parent) parent.add(b);
      bones.push(b); return b;
    };
    const fHip   = mkBone(null,   0, 0.275, -0.17); // 0
    const fWaist = mkBone(fHip,   0, 0.002,  0.12); // 1 (world 0, 0.277, -0.05)
    const fChest = mkBone(fWaist, 0, 0.010,  0.17); // 2 (world 0, 0.287,  0.12)
    const fNeck  = mkBone(fChest, 0, 0.115,  0.13); // 3 (world 0, 0.402,  0.25)

    // 4 条 3 段关节腿（肩/髋 -> 肘/膝 -> 独立脚踝骨，让脚掌在卧睡/端坐时能平贴地面不翘鞋尖！）
    const flU = mkBone(fChest, -0.062, -0.039,  0.015); // 4
    const flL = mkBone(flU,     0,     -0.116, -0.009); // 5
    const flA = mkBone(flL,     0,     -0.110,  0.010); // 6  (world -0.062, 0.022, 0.136)
    const frU = mkBone(fChest,  0.062, -0.039,  0.015); // 7
    const frL = mkBone(frU,     0,     -0.116, -0.009); // 8
    const frA = mkBone(frL,     0,     -0.110,  0.010); // 9
    const rlU = mkBone(fHip,   -0.068, -0.023,  0.025); // 10
    const rlL = mkBone(rlU,     0,     -0.118, -0.033); // 11
    const rlA = mkBone(rlL,     0,     -0.112,  0.034); // 12 (world -0.068, 0.022, -0.144)
    const rrU = mkBone(fHip,    0.068, -0.023,  0.025); // 13
    const rrL = mkBone(rrU,     0,     -0.118, -0.033); // 14
    const rrA = mkBone(rrL,     0,     -0.112,  0.034); // 15

    // 5 节柔性大尾骨链（与修长水滴尾精准对齐）
    const t0 = mkBone(fHip, 0,  0.000, -0.050); // 16
    const t1 = mkBone(t0,   0,  0.018, -0.125); // 17
    const t2 = mkBone(t1,   0,  0.020, -0.145); // 18
    const t3 = mkBone(t2,   0,  0.006, -0.135); // 19
    const t4 = mkBone(t3,   0, -0.014, -0.105); // 20

    const mkTip = (parent, y, z) => { const o = new T.Object3D(); o.position.set(0, y, z); parent.add(o); return o; };
    const foxLegs = [
      { upper: flU, lower: flL, ankle: flA, knee: flL, tip: mkTip(flA, -0.008, 0.024) },
      { upper: frU, lower: frL, ankle: frA, knee: frL, tip: mkTip(frA, -0.008, 0.024) },
      { upper: rlU, lower: rlL, ankle: rlA, knee: rlL, tip: mkTip(rlA, -0.008, 0.024) },
      { upper: rrU, lower: rrL, ankle: rrA, knee: rrL, tip: mkTip(rrA, -0.008, 0.024) }
    ];

    // 5. 自动计算单张连续素体到 21 根骨架胶囊的平滑蒙皮权重
    const segsDef = [
      [0,  0, 0.275, -0.21,  0, 0.277, -0.05, 'spine'],
      [1,  0, 0.277, -0.05,  0, 0.285,  0.09, 'spine'],
      [2,  0, 0.285,  0.09,  0, 0.340,  0.19, 'spine'],
      [3,  0, 0.355,  0.21,  0, 0.435,  0.42, 'head'],
      [4, -0.062, 0.248,  0.135, -0.062, 0.132,  0.126, 'legFL'],
      [5, -0.062, 0.132,  0.126, -0.062, 0.024,  0.136, 'legFL'],
      [6, -0.062, 0.020,  0.138, -0.062, 0.014,  0.184, 'legFL'],
      [7,  0.062, 0.248,  0.135,  0.062, 0.132,  0.126, 'legFR'],
      [8,  0.062, 0.132,  0.126,  0.062, 0.024,  0.136, 'legFR'],
      [9,  0.062, 0.020,  0.138,  0.062, 0.014,  0.184, 'legFR'],
      [10, -0.068, 0.252, -0.145, -0.068, 0.134, -0.178, 'legRL'],
      [11, -0.068, 0.134, -0.178, -0.068, 0.024, -0.144, 'legRL'],
      [12, -0.068, 0.020, -0.142, -0.068, 0.014, -0.098, 'legRL'],
      [13,  0.068, 0.252, -0.145,  0.068, 0.134, -0.178, 'legRR'],
      [14,  0.068, 0.134, -0.178,  0.068, 0.024, -0.144, 'legRR'],
      [15,  0.068, 0.020, -0.142,  0.068, 0.014, -0.098, 'legRR'],
      [16, 0, 0.275, -0.220, 0, 0.293, -0.345, 'tail'],
      [17, 0, 0.293, -0.345, 0, 0.313, -0.490, 'tail'],
      [18, 0, 0.313, -0.490, 0, 0.319, -0.625, 'tail'],
      [19, 0, 0.319, -0.625, 0, 0.305, -0.730, 'tail'],
      [20, 0, 0.305, -0.730, 0, 0.300, -0.760, 'tail']
    ];
    const distPtSeg = (px, py, pz, s) => {
      const bax = s[4] - s[1], bay = s[5] - s[2], baz = s[6] - s[3];
      const h = clamp(((px - s[1]) * bax + (py - s[2]) * bay + (pz - s[3]) * baz) / (bax * bax + bay * bay + baz * baz + 1e-8), 0, 1);
      return Math.hypot(px - (s[1] + bax * h), py - (s[2] + bay * h), pz - (s[3] + baz * h));
    };
    const skinIndices = new Uint16Array(vCount * 4);
    const skinWeights = new Float32Array(vCount * 4);
    for (let i = 0; i < vCount; i++) {
      const x = posAttr.getX(i), y = posAttr.getY(i), z = posAttr.getZ(i);
      // 头部顶点直接 100% 绑定颈骨 fNeck，防止转头歪头时脸部变形！
      if (y > 0.365 && z > 0.20) {
        skinIndices[i * 4] = 3; skinWeights[i * 4] = 1.0; continue;
      }
      // 尾巴主体仅受臀骨+5节尾骨影响，防止后腿扯动尾巴
      const isTailZone = (z < -0.225);
      const isLowerLeg = (y < 0.205 && z > -0.225 && z < 0.22);
      const cand = [];
      for (let s = 0; s < segsDef.length; s++) {
        const seg = segsDef[s], tag = seg[7];
        if (isTailZone && tag !== 'tail' && seg[0] !== 0) continue;
        if (!isTailZone && tag === 'tail' && z > -0.18) continue;
        if (isLowerLeg) {
          if (z > 0 && x < 0 && tag !== 'legFL' && seg[0] !== 2) continue;
          if (z > 0 && x >= 0 && tag !== 'legFR' && seg[0] !== 2) continue;
          if (z <= 0 && x < 0 && tag !== 'legRL' && seg[0] !== 0) continue;
          if (z <= 0 && x >= 0 && tag !== 'legRR' && seg[0] !== 0) continue;
        }
        const d = distPtSeg(x, y, z, seg);
        const w = Math.exp(-(d * d) / (0.048 * 0.048));
        cand.push([seg[0], w]);
      }
      cand.sort((a, b) => b[1] - a[1]);
      let sum = 0;
      const take = Math.min(4, cand.length);
      for (let k = 0; k < take; k++) sum += cand[k][1];
      if (sum < 1e-8) { skinIndices[i * 4] = 1; skinWeights[i * 4] = 1.0; }
      else {
        for (let k = 0; k < take; k++) {
          skinIndices[i * 4 + k] = cand[k][0];
          skinWeights[i * 4 + k] = cand[k][1] / sum;
        }
      }
    }
    foxUnifiedGeo.setAttribute('skinIndex', new T.Uint16BufferAttribute(skinIndices, 4));
    foxUnifiedGeo.setAttribute('skinWeight', new T.Float32BufferAttribute(skinWeights, 4));

    const unifiedMat = toon(0xffffff, { vertexColors: true });
    const foxSkinnedMesh = new T.SkinnedMesh(foxUnifiedGeo, unifiedMat);
    foxSkinnedMesh.castShadow = true; foxSkinnedMesh.receiveShadow = true; foxSkinnedMesh.frustumCulled = false;
    foxSkinnedMesh.add(fHip);
    foxG.add(foxSkinnedMesh);
    foxSkinnedMesh.updateMatrixWorld(true);
    foxSkinnedMesh.bind(new T.Skeleton(bones));

    // 6. 表层配饰与可动五官（全部挂在 fNeck 颈骨上随头颈无缝联动）
    const cordG = group(fNeck, 0, 0.354 - 0.402, 0.214 - 0.25);
    cordG.rotation.x = 0.54;
    const cordTorus = torus(cordG, foxM.redCord, 0, 0, 0, 0.072, 0.011, 20);
    cordTorus.rotation.x = Math.PI / 2;
    ellipsoid(cordG, foxM.redCord, 0, -0.008, 0.074, 0.016, 0.013, 0.013, highResSphere);
    ellipsoid(cordG, foxM.gold,    0, -0.008, 0.082, 0.009, 0.009, 0.007, highResSphere);
    const shidePivot = group(fNeck, 0, 0.312 - 0.402, 0.282 - 0.25);
    for (const sx of [-1, 1]) {
      const tassel = ellipsoid(shidePivot, foxM.redCord, sx * 0.018, -0.020, -0.004, 0.006, 0.018, 0.006, highResSphere);
      tassel.rotation.z = sx * 0.22;
    }
    box(shidePivot, foxM.paper,  0.000, -0.014, 0.000, 0.020, 0.023, 0.0018).rotation.z =  0.06;
    box(shidePivot, foxM.paper, -0.006, -0.034, 0.003, 0.020, 0.022, 0.0018).rotation.z = -0.08;
    box(shidePivot, foxM.paper,  0.005, -0.052, 0.005, 0.018, 0.021, 0.0018).rotation.z =  0.08;

    // 独立五官锚点（定位在一体素体头中心 (0, 0.434, 0.264)）
    const foxFace = group(fNeck, 0, 0.434 - 0.402, 0.264 - 0.25);
    const foxNose = ellipsoid(foxFace, foxM.dark, 0, -0.024, 0.168, 0.014, 0.011, 0.013, highResSphere);
    ellipsoid(foxNose, foxM.cream, 0.004, 0.004, 0.009, 0.004, 0.003, 0.003, highResSphere);
    const foxMouth = buildAnimatedMouth(foxFace, 'z', 0.056);
    foxMouth.mesh.position.set(0, -0.038, 0.156);
    foxMouth.mesh.rotation.x = 0.24;

    // 闭合圆润双面狐耳（独立微动耳根嵌入一体头骨）
    const foxEarTex = makeCanvasTex(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#d96228'; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = '#26201b';
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.34);
      for (let i = 8; i >= 0; i--) ctx.lineTo((i / 8) * w, h * (i % 2 === 0 ? 0.30 : 0.38));
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#f4bcc0';
      ctx.beginPath(); ctx.ellipse(w * 0.25, h * 0.64, w * 0.15, h * 0.30, 0, 0, TAU); ctx.fill();
      const g = ctx.createLinearGradient(0, h * 0.66, 0, h);
      g.addColorStop(0, 'rgba(251,244,230,0)'); g.addColorStop(1, '#fbf4e6');
      ctx.fillStyle = g; ctx.fillRect(w * 0.04, h * 0.66, w * 0.42, h * 0.34);
    });
    const earMat = foxEarTex ? toon(0xffffff, { map: foxEarTex }) : toon(0xd96228);
    const foxEarGeo = createCuppedEarGeo(0.072, 0.110, 0.022, 0.014, 16, 20);
    const foxWhiskerMat = toon(0x3a2e27, { transparent: true, opacity: 0.78 });
    const foxEarsRig = [], foxWhiskersRig = [], foxEyesRig = [];
    for (const sx of [-1, 1]) {
      const eye = buildAnimeEye(foxFace, 0xe49d28, 0.0115, 0.0145, 0.0155, true);
      eye.group.position.set(sx * 0.049, 0.018, 0.084);
      eye.group.rotation.y = -Math.PI * 0.5 + sx * 0.36;
      foxEyesRig.push(eye);

      const ep = group(foxFace, sx * 0.052, 0.050, -0.012);
      const baseRx = 0.08, baseRy = sx * 0.22, baseRz = -sx * 0.18;
      ep.rotation.set(baseRx, baseRy, baseRz);
      mesh(foxEarGeo, earMat, ep, true, true);
      foxEarsRig.push({ pivot: ep, side: sx, baseRx, baseRy, baseRz });

      const strands = [];
      const fwSpecs = [
        { y: -0.024, x: 0.032, z: 0.120, len: 0.064, pitch:  0.14, yaw:  sx * 0.16 },
        { y: -0.031, x: 0.035, z: 0.116, len: 0.074, pitch:  0.00, yaw:  sx * 0.22 },
        { y: -0.038, x: 0.032, z: 0.110, len: 0.060, pitch: -0.16, yaw:  sx * 0.28 }
      ];
      for (const ws of fwSpecs) {
        const sp = group(foxFace, sx * ws.x, ws.y, ws.z);
        const wGeo = createTaperedWhiskerGeo([
          [0, 0, 0], [sx * ws.len * 0.48, 0.002, -0.006], [sx * ws.len, -0.006, -0.020]
        ], 0.0015, 8, 5);
        mesh(wGeo, foxWhiskerMat, sp, false, false);
        strands.push({ pivot: sp, basePitch: ws.pitch, baseYaw: ws.yaw });
      }
      foxWhiskersRig.push({ side: sx, forwardAxis: 'z', strands });
    }

    const updateSecondary = createSecondaryMotionRig({
      tailBones: [t0, t1, t2, t3, t4], tailPitchAxis: 'x',
      ears: foxEarsRig, whiskers: foxWhiskersRig, eyes: foxEyesRig,
      nose: foxNose, noseBaseY: -0.024, mouth: foxMouth,
      seed: 29.7
    });

    const agent = registerDynamicCollider('fox_shrine', FOXG.home[0], FOXG.home[1], 0.30);
    const foxLoopActions = ['fox_trot_patrol','fox_sit_listen','fox_groom_tail','fox_snow_pounce','fox_tail_sleep'];
    // 巡林动作权重（整数份数）：小跑是主角，扑猎是稀有彩蛋。
    // 旧版从 5 个动作里**等概率**抽 → 实测 48s 内扑 3 次、占 26% 时间，而 fox_trot_patrol 一次都没抽到。
    const FOX_ACT_W = { fox_trot_patrol: 8, fox_sit_listen: 2, fox_groom_tail: 1, fox_tail_sleep: 1, fox_snow_pounce: 1 };
    const FOX_POUNCE_CD = 14.0;
    const foxInteractActions = ['fox_shrine_bow','fox_happy_spin','fox_startle_leap'];
    const st = {
      action: 'fox_trot_patrol', lastAct: '', lastSeq: -1, clipT: 0, timer: 3.6,
      interactAct: null, interactT: 0, clickCount: 0, lastPick: '', pounceCd: 0, pounceCount: 0,
      x: FOXG.home[0], z: FOXG.home[1], yaw: FOXG.yaw, tx: FOXG.wps[1][0], tz: FOXG.wps[1][1], wpIdx: 0,
      pose: {
        bY: 0, bRz: 0, sp0: 0, sp1: 0, sp2: 0, sp3: 0, sp1y: 0, sp2y: 0, sp3y: 0, sp3z: 0,
        fuL: 0, flL: 0, fuR: 0, flR: 0, buL: 0, blL: 0, buR: 0, blR: 0,
        fuLz: 0, fuRz: 0, shideRx: -0.14, shideRz: 0
      }
    };
    // 巡游地盘：整块场地（含北侧电线杆带、西侧亭子外圈、南侧长椅带），不再是 4 个点的小圈。
    // wps 只作为「出生锚点」保留，实际目标点由 pickRoamPoint 在地盘内随机取。
    const FOX_TERR = ROAM.fox_shrine;
    const wps = FOXG.wps;
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === 'fox_shrine' && EnvState.lockedAction);
      const act = st.interactT > 0 ? st.interactAct : (isManual ? EnvState.lockedAction : st.action);
      if (st.interactT > 0) st.interactT = Math.max(0, st.interactT - dt);

      if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
        st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
      }
      st.clipT += dt;
      const ct = st.clipT;

      let bY = 0, bRz = 0, sp0 = 0, sp1 = 0, sp2 = 0, sp3 = 0, sp1y = 0, sp2y = 0, sp3y = 0, sp3z = 0;
      let fuL = 0, flL = 0, fuR = 0, flR = 0, buL = 0, blL = 0, buR = 0, blR = 0;
      let fuLz = 0, fuRz = 0, shideRx = -0.14, shideRz = Math.sin(t * 2.2) * 0.04;
      let facial = {};

      // [v71] 下雨/下雪时神社赤狐自动前往拜殿屋檐廊下避雨
      const foxBadWeather = (EnvState.weather === 'rain' || EnvState.weather === 'storm' || EnvState.weather === 'snow' || EnvState.weather === 'sunshower' || (typeof WorldState !== 'undefined' && WorldState.rainLevel > 0.15));
      const foxShelter = [-15.15, -0.78];
      const foxAtShelter = Math.hypot(st.x - foxShelter[0], st.z - foxShelter[1]) < 0.42;
      const foxAct = (auto && st.interactT <= 0 && foxBadWeather)
        ? (foxAtShelter ? 'fox_tail_sleep' : 'fox_trot_patrol')
        : act;
      if (foxAct === 'fox_trot_patrol') {
        const fTgtX = foxBadWeather ? foxShelter[0] : st.tx;
        const fTgtZ = foxBadWeather ? foxShelter[1] : st.tz;
        const dx = fTgtX - st.x, dz = fTgtZ - st.z, dist = Math.hypot(dx, dz);
        // 重挑路点必须限频：旧版「目标被占」每帧都重挑，挑完这一帧又不走，
        // 一旦几个路点都被同伴/柱子判为「占用」，就变成每帧空转 —— 位移恒为 0 的小跑。
        st.repickCd = Math.max(0, (st.repickCd || 0) - dt);
        if (dist < 0.24) {
          const nxt = pickRoamPoint(agent, FOX_TERR);
          if (nxt) { st.tx = nxt.x; st.tz = nxt.z; }
          // 兜底保证「小跑的目标永远在 0.30m 之外」：万一所有采样点都被占/全在脚下，
          // 就沿当前朝向的右前方临时走一段。宁可绕个弯，也绝不允许「播放小跑但一步不动」。
          if (Math.hypot(st.tx - st.x, st.tz - st.z) < 0.30) {
            const side = (Math.random() < 0.5 ? 1 : -1) * 0.95;
            st.tx = clamp(st.x + Math.sin(st.yaw + Math.PI * 0.5) * side + Math.sin(st.yaw) * 0.75, FOX_TERR.x0, FOX_TERR.x1);
            st.tz = clamp(st.z + Math.cos(st.yaw + Math.PI * 0.5) * side + Math.cos(st.yaw) * 0.75, FOX_TERR.z0, FOX_TERR.z1);
          }
        } else if (st.repickCd <= 0 && isPointOccupied(st.tx, st.tz, agent, 0.30)) {
          const nxt = pickRoamPoint(agent, FOX_TERR);
          if (nxt) { st.tx = nxt.x; st.tz = nxt.z; }
          st.repickCd = 1.4;
        } else {
          agent.x = st.x; agent.z = st.z;
          const res = steerAndResolveMove(agent, fTgtX, fTgtZ, dt * (foxBadWeather ? 1.18 : 0.96), dt);
          st.x = res.x; st.z = res.z;
          // 朝向限速：res.yaw 在换目标点时整段反跳（实测单帧 2.97 rad ≈ 170°），直接赋值就是瞬间转身
          st.yaw = HK.Face.turnYaw(st.yaw, res.yaw, 10, dt);
          if (res.blocked) {
            const nxt = pickRoamPoint(agent, FOX_TERR);
            if (nxt) { st.tx = nxt.x; st.tz = nxt.z; }
          }
        }
        const ph = ct * 8.6;
        const s = Math.sin(ph), c = Math.cos(ph);
        bY = Math.abs(c) * 0.014;
        fuL = s * 0.38; flL = Math.max(0, c) * 0.42;
        fuR = -s * 0.38; flR = Math.max(0, -c) * 0.42;
        buR = s * 0.36; blR = Math.max(0, c) * -0.38;
        buL = -s * 0.36; blL = Math.max(0, -c) * -0.38;
        shideRx = -0.26 + Math.sin(ph) * 0.14; shideRz = Math.cos(ph) * 0.10;
        facial = { mouth: 'idle', tail: 'walk' };
      } else if (act === 'fox_sit_listen') {
        bY = 0; sp0 = -0.44; sp1 = -0.04; sp2 = 0.02; sp3 = 0.42;
        const fChestAng = sp0 + sp1 + sp2;
        fuL = -fChestAng + 0.02; flL = -0.02; fuR = -fChestAng + 0.02; flR = -0.02;
        buL = -0.66; blL = 0.24; buR = -0.66; blR = 0.24;
        sp3z = Math.sin(ct * 1.1) > 0 ? 0.30 : -0.26; sp3y = Math.sin(ct * 0.85) * 0.22;
        shideRx = -0.06;
        facial = { mouth: 'idle', tail: 'sit_wrap' };
      } else if (act === 'fox_groom_tail') {
        bY = 0; sp0 = -0.32; sp1 = -0.04; sp2 = 0.04; sp3 = 0.56 + Math.sin(ct * 7.2) * 0.10;
        sp1y = -0.34; sp2y = -0.32; sp3y = -0.82 + Math.sin(ct * 7.2) * 0.08; sp3z = -0.16;
        const fChestAng = sp0 + sp1 + sp2;
        fuL = -fChestAng + 0.02; flL = -0.02; fuR = -fChestAng + 0.02; flR = -0.02;
        buL = -0.78; blL = 0.26; buR = -0.78; blR = 0.26;
        shideRz = -0.22;
        facial = { mouth: 'lick', eye: 'happy', tail: 'groom_curl' };
      } else if (act === 'fox_snow_pounce') {
        // 丝滑连续抛物线高跃扑猎（连续正弦/余弦空中弧线，零中段僵硬跳变！）
        const cyc = ct % 2.6;
        if (cyc < 0.72) {
          const p = Math.sin((cyc / 0.72) * Math.PI * 0.5);
          bY = 0; sp0 = 0.14 * p; sp1 = 0.06 * p; sp2 = -0.08 * p; sp3 = -0.14 * p;
          bRz = Math.sin(cyc * 22.0) * 0.045 * p;
          fuL = -0.78 * p; flL = 0.26 * p; fuR = -0.78 * p; flR = 0.26 * p;
          buL = 0.36 * p; blL = -0.48 * p; buR = 0.36 * p; blR = -0.48 * p;
          shideRx = -0.26 * p;
          facial = { mouth: 'idle', eye: 'alert', tail: 'alert' };
        } else if (cyc < 1.50) {
          const u = (cyc - 0.72) / 0.78;
          const air = Math.sin(u * Math.PI);
          const arcPitch = -Math.cos(u * Math.PI); // 连续平滑：-1(起跳仰身) -> 0(最高点舒展) -> +1(落地俯冲)
          const fx = st.x + Math.sin(st.yaw) * 0.9, fz = st.z + Math.cos(st.yaw) * 0.9;
          const res = steerAndResolveMove(agent, fx, fz, dt * 1.05 * (0.5 + 0.7 * air), dt);
          st.x = res.x; st.z = res.z;
          // 扑击途中朝向也必须跟着 agent 走（原来只给 trot 同步，被挡时还硬 +=1.4 乱甩，
          // 结果整段扑击是斜着/横着飘出去的）。被挡的绕行由 steerAndResolveMove 自己处理。
          st.yaw = HK.Face.turnYaw(st.yaw, res.yaw, 10, dt);
          bY = air * 0.34;
          sp0 = arcPitch * 0.42 * air;
          sp1 = arcPitch * 0.14 * air;
          sp2 = -0.10 * air;
          sp3 = -arcPitch * 0.18 * air;
          // 前爪自然前伸探向落点，后腿顺势蹬伸后摆，零突兀反转！
          fuL = -0.82 * air + 0.18 * arcPitch * air; flL = 0.12 * air; fuR = fuL; flR = flL;
          buL = 0.78 * air - 0.25 * arcPitch * air; blL = -0.16 * air; buR = buL; blR = blL;
          shideRx = -0.52 * air;
          facial = { mouth: 'happy', eye: 'alert', tail: 'alert' };
        } else {
          const u = (cyc - 1.50) / 1.10;
          const impact = Math.exp(-u * 5.2);
          const sniff = Math.sin((cyc - 1.50) * 10.5);
          bY = 0; sp0 = 0.10 * impact; sp1 = 0.06 * impact; sp2 = 0.06; sp3 = 0.20 + sniff * 0.08;
          fuL = -0.42 * impact - 0.08; flL = 0.48 * impact; fuR = fuL; flR = flL;
          buL = 0.24 * impact; blL = -0.28 * impact; buR = buL; blR = blL;
          shideRx = -0.12 + sniff * 0.12;
          facial = { mouth: 'idle', tail: 'happy' };
        }
      } else if (foxAct === 'fox_tail_sleep') {
        // 经典睡狐伏卧姿：肚皮稳贴草地、前腿向前平伸+脚踝自然放平（彻底无翘鞋尖无螳螂臂！）、后腿平贴身侧、修长大尾平绕身侧草面！
        bY = Math.sin(ct * 1.6) * 0.002;
        sp0 = 0; sp1 = 0; sp2 = 0.04; sp3 = 0.18; sp1y = -0.18; sp2y = -0.14; sp3y = -0.32;
        fuL = -1.12; flL = -0.18; fuR = -1.12; flR = -0.18;
        buL = -1.14; blL = -0.16; buR = -1.14; blR = -0.16;
        facial = { mouth: 'sleep', eye: 'sleep', tail: 'pillow_curl' };
      } else if (act === 'fox_shrine_bow') {
        const bow = (ct < 2.4) ? Math.max(0, Math.sin(ct * Math.PI * 1.12)) : 0;
        bY = 0; sp0 = -0.42 + 0.16 * bow; sp1 = -0.04 + 0.12 * bow; sp2 = 0.04 + 0.14 * bow; sp3 = 0.38 + 0.30 * bow;
        const fChestAng = sp0 + sp1 + sp2;
        fuL = -fChestAng - 0.14 * bow; flL = -0.08 * bow; fuR = -fChestAng - 0.14 * bow; flR = -0.08 * bow;
        fuLz = 0.12; fuRz = -0.12;
        buL = -0.68; blL = 0.24; buR = -0.68; blR = 0.24;
        shideRx = -0.14 - 0.48 * bow;
        facial = { mouth: 'happy', eye: 'happy', tail: 'sit_wrap' };
      } else if (act === 'fox_happy_spin') {
        st.yaw += dt * 3.6;
        const step = Math.sin(ct * 13.0);
        bY = Math.abs(Math.cos(ct * 13.0)) * 0.020;
        sp1y = 0.18; sp2y = 0.16; sp3y = 0.30; sp3z = Math.sin(ct * 6.5) * 0.14;
        fuL = step * 0.36; buR = step * 0.36; fuR = -step * 0.36; buL = -step * 0.36;
        shideRz = 0.30 + Math.sin(ct * 13.0) * 0.14;
        facial = { mouth: 'lick', eye: 'happy', tail: 'chase_curl' };
      } else if (act === 'fox_startle_leap') {
        if (ct < 0.40) {
          const jp = Math.sin((ct / 0.40) * Math.PI);
          bY = jp * 0.16; sp0 = -0.16 * jp;
          fuL = 0.36 * jp; flL = -0.25 * jp; fuR = 0.36 * jp; flR = -0.25 * jp;
          buL = -0.36 * jp; blL = 0.25 * jp; buR = -0.36 * jp; blR = 0.25 * jp;
          shideRx = -0.45 * jp;
        } else {
          bY = 0; sp0 = 0.08; sp1 = -0.06; sp2 = 0.06; sp3 = -0.14;
          fuL = -0.45; flL = 0.35; fuR = -0.45; flR = 0.35;
          buL = 0.26; blL = -0.24; buR = 0.26; blR = -0.24;
          sp3z = Math.sin(ct * 14.0) * 0.08;
          shideRz = Math.sin(ct * 26.0) * 0.12;
        }
        facial = { mouth: 'hiss', eye: 'startle', tail: 'bristle' };
      }

      // —— 巡林式动作调度：小跑主导 + 扑猎稀有 + 绝不连续触发 ——
      if (auto && st.interactT <= 0) {
        st.timer -= dt;
        if (st.pounceCd > 0) st.pounceCd = Math.max(0, st.pounceCd - dt);
        if (st.timer <= 0) {
          const cand = [];
          for (const a of foxLoopActions) {
            // 「不连续」只约束非小跑动作：小跑可以连着播（这才是巡林），
            // 端坐/理尾/睡/扑猎都不许自己接自己 —— 尤其扑猎，不能扑完立刻再扑。
            if (a !== 'fox_trot_patrol' && a === st.lastPick) continue;
            if (a === 'fox_snow_pounce' && st.pounceCd > 0) continue;
            const w = FOX_ACT_W[a] || 1;
            for (let n = 0; n < w; n++) cand.push(a);
          }
          const pick = cand.length ? cand[Math.floor(Math.random() * cand.length)] : 'fox_trot_patrol';
          st.action = pick; st.lastPick = pick;
          if (pick === 'fox_snow_pounce') {
            st.timer = 2.45;                    // 只播一圈（2.6s 循环），不再扑两遍
            st.pounceCd = FOX_POUNCE_CD;
            st.pounceCount++;
          } else if (pick === 'fox_trot_patrol') st.timer = 4.4 + Math.random() * 3.2;
          else st.timer = 2.5 + Math.random() * 1.6;
        }
      }

      const al = Math.min(1, dt * 8.5), p = st.pose;
      p.bY = mix(p.bY, bY, al); p.bRz = mix(p.bRz, bRz, al);
      p.sp0 = mix(p.sp0, sp0, al); p.sp1 = mix(p.sp1, sp1, al); p.sp2 = mix(p.sp2, sp2, al); p.sp3 = mix(p.sp3, sp3, al);
      p.sp1y = mix(p.sp1y, sp1y, al); p.sp2y = mix(p.sp2y, sp2y, al); p.sp3y = mix(p.sp3y, sp3y, al); p.sp3z = mix(p.sp3z, sp3z, al);
      p.fuL = mix(p.fuL, fuL, al); p.flL = mix(p.flL, flL, al); p.fuR = mix(p.fuR, fuR, al); p.flR = mix(p.flR, flR, al);
      p.buL = mix(p.buL, buL, al); p.blL = mix(p.blL, blL, al); p.buR = mix(p.buR, buR, al); p.blR = mix(p.blR, blR, al);
      p.fuLz = mix(p.fuLz, fuLz, al); p.fuRz = mix(p.fuRz, fuRz, al);
      p.shideRx = mix(p.shideRx, shideRx, al); p.shideRz = mix(p.shideRz, shideRz, al);

      const _fGy = groundYAt(st.x, st.z);
      st.gy = (st.gy === undefined) ? _fGy : mix(st.gy, _fGy, Math.min(1, dt * 12));
      foxG.position.set(st.x, p.bY + (st.footOff || 0) + st.gy, st.z); foxG.rotation.set(0, st.yaw, p.bRz);
      fHip.rotation.set(p.sp0, 0, 0);
      fWaist.rotation.set(p.sp1, p.sp1y, 0);
      fChest.rotation.set(p.sp2, p.sp2y, 0);
      fNeck.rotation.set(p.sp3, p.sp3y, p.sp3z);
      shidePivot.rotation.set(p.shideRx, 0, p.shideRz);
      foxLegs[0].upper.rotation.set(p.fuL, 0, p.fuLz); foxLegs[0].lower.rotation.x = p.flL;
      foxLegs[1].upper.rotation.set(p.fuR, 0, p.fuRz); foxLegs[1].lower.rotation.x = p.flR;
      foxLegs[2].upper.rotation.x = p.buL; foxLegs[2].lower.rotation.x = p.blL;
      foxLegs[3].upper.rotation.x = p.buR; foxLegs[3].lower.rotation.x = p.blR;

      // 独立脚踝骨自动放平（卧睡/端坐/站立时抵消前臂与后小腿倾角，脚掌100%平贴草地，彻底杜绝翘鞋尖！）
      const fChestTot = p.sp0 + p.sp1 + p.sp2;
      const isFoxAirNow = (act === 'fox_snow_pounce' && (ct % 2.6) >= 0.72 && (ct % 2.6) < 1.50) || (act === 'fox_startle_leap' && ct < 0.40);
      // 空中/着地两套踝补偿系数（0.15 / 0.92）以前是硬切：切换那一帧踝骨直接转 0.15rad
      // （实测 30.7rad/s，审计里就是 fox_shrine / (无名) / rot.x）。按 7.5rad/s 过渡。
      st.ankleK = (st.ankleK === undefined)
        ? (isFoxAirNow ? 0.15 : 0.92)
        : st.ankleK + clamp((isFoxAirNow ? 0.15 : 0.92) - st.ankleK, -7.5 * dt, 7.5 * dt);
      const ankleComp = st.ankleK;
      foxLegs[0].ankle.rotation.x = -(fChestTot + p.fuL + p.flL) * ankleComp;
      foxLegs[1].ankle.rotation.x = -(fChestTot + p.fuR + p.flR) * ankleComp;
      foxLegs[2].ankle.rotation.x = -(p.sp0 + p.buL + p.blL) * ankleComp;
      foxLegs[3].ankle.rotation.x = -(p.sp0 + p.buR + p.blR) * ankleComp;

      updateSecondary(t, dt, act, facial);

      // 尾根自动补偿臀骨倾角：坐下时 sp0=-0.44，必须反向抬升 t0.rotation.x 抵消，确保尾巴永远轻浮平铺在草面上、绝对不穿地！
      const minT0Rx = -p.sp0 + (act === 'fox_tail_sleep' ? -0.14 : (act === 'fox_sit_listen' || act === 'fox_shrine_bow' || act === 'fox_groom_tail') ? 0.06 : -0.18);
      // 这是「防尾巴插地」的下限保护，但换动作时那段偏置会在 -0.18 / +0.06 / -0.14 之间硬切 ——
      // 夹一帧就是 0.24rad（实测 42.8rad/s，fox_shrine / (无名) / rot.x）。下限本身也限速过渡。
      st.t0MinRx = (st.t0MinRx === undefined) ? minT0Rx : st.t0MinRx + clamp(minT0Rx - st.t0MinRx, -7.5 * dt, 7.5 * dt);
      if (t0.rotation.x < st.t0MinRx) t0.rotation.x = st.t0MinRx;

      const isFoxAir = (act === 'fox_snow_pounce' && (ct % 2.6) >= 0.72 && (ct % 2.6) < 1.50) || (act === 'fox_startle_leap' && ct < 0.40);
      if (!isFoxAir) {
        foxG.position.y = 0;
        foxG.updateMatrixWorld(true);
        const tmpV = (_tmpV_fox || (_tmpV_fox = new T.Vector3()));   // 每帧 new 会进 GC，复用同一个
        let minY = 999;
        for (const lg of foxLegs) {
          lg.tip.getWorldPosition(tmpV); if (tmpV.y - 0.014 < minY) minY = tmpV.y - 0.014;
          lg.knee.getWorldPosition(tmpV); if (tmpV.y - 0.022 < minY) minY = tmpV.y - 0.022;
        }
        fWaist.getWorldPosition(tmpV); if (tmpV.y - 0.095 < minY) minY = tmpV.y - 0.095;
        fChest.getWorldPosition(tmpV); if (tmpV.y - 0.112 < minY) minY = tmpV.y - 0.112;
        fHip.getWorldPosition(tmpV); if (tmpV.y - 0.102 < minY) minY = tmpV.y - 0.102;
        st.footOff = -minY + 0.002;
        foxG.position.y = p.bY + st.footOff + st.gy;   // 同猫：目标地面 = 道具顶面
      }
    });
    return {
      id: 'fox_shrine', name: '神社小狐狸(SDF单网格一体素体)',
      loopActions: foxLoopActions, interactActions: foxInteractActions,
      actions: [...foxLoopActions, ...foxInteractActions],
      root: foxG, camOffset: V(1.25, 0.88, 1.45),
      nudge: (dx, dz) => { st.x += dx; st.z += dz; return { x: st.x, z: st.z }; },
      getInfo: () => ({ state: st.interactT > 0 ? st.interactAct : st.action, pos: [st.x, 0, st.z] }),
      // 验收探针：扑猎调度是否真的降频 / 不连续
      probe: () => ({ act: st.action, lastPick: st.lastPick, pounceCount: st.pounceCount, pounceCd: +st.pounceCd.toFixed(2), timer: +st.timer.toFixed(2), x: +st.x.toFixed(3), z: +st.z.toFixed(3) }),
      // 位移停滞看门狗：巡林/扑猎时如果一步都挪不动，就地坐下听风并换一个路点，
      // 不再保持「小跑动画 + 零位移」那种原地踩踏步（用户报的就是这个）。
      onStall: (state) => {
        if (state !== 'fox_trot_patrol' && state !== 'fox_snow_pounce') return;
        st.action = 'fox_sit_listen'; st.timer = 2.8;
        const nxt = pickRoamPoint(agent, FOX_TERR);
        if (nxt) { st.tx = nxt.x; st.tz = nxt.z; }
      },
      interact: () => {
        st.clickCount++;
        const pick = foxInteractActions[(st.clickCount - 1) % foxInteractActions.length];
        st.interactAct = pick; st.interactT = 2.8;
        if (pick === 'fox_shrine_bow') { StudioVFX.spawnGoldSparkles(foxG.position.x, foxG.position.y + 0.35, foxG.position.z, 10); showToast('神社小狐狸端坐合爪行了稻荷二礼祈福，金色微光轻浮而起！'); }
        else if (pick === 'fox_happy_spin') { StudioVFX.spawnHearts(foxG.position.x, foxG.position.y + 0.45, foxG.position.z, 6); showToast('神社小狐狸开心得转圈追起了自己的蓬松白尾尖！'); }
        else { showToast('神社小狐狸警觉后跳落地，蓬松大尾巴瞬间炸竖！'); }
      }
    };
  }

  // D. 丝滑放样绿头鸭（40×28高密连续放样 + 高清手绘白颈环羽纹 + 一体3骨翼型蓝翅镜 + 精准嵌合灵动眼）

  return { createFox };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.groundYAt);
Object.assign(globalThis, __fox_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__fox_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/fox.js ========== */
/* ========== src/animals/duck.js ========== */
/* ============================================================================
 * shared/animals/duck.js —— 鸭子工厂（公鸭+母鸭：错相游水/扎猛子/鸭步/趴窝/水面扑翅甩水）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L9330–L9860（531 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["scene","EnvState","animators","StudioVFX","showToast","water","groupToken"], 'duck.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
// （水域几何与群令牌改由地图侧提供，契约见 _ctx.js：本模块不保存任何水位/水域坐标）
var __duck_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, water, groupToken) {
  function createDuck(opts) {
    const henCount = Math.max(0, (opts && opts.hens !== undefined ? opts.hens : 1) | 0);
    const spawn0 = water.spawn(0);
    const g = group(ctx.animalRoot, spawn0[0], water.floatY(spawn0[0], spawn0[1]), spawn0[1], 'duck_mallard_flock');
// 鸭群以前完全没注册碰撞体（人能和鸭身重叠 0.51m）。这里补 0.40m 圆柱；
// mirror=true 让 runtime 每帧把 ag 镜像到 g 的真实位置，不靠物种自己回报坐标。
const duckAgent = { id: 'duck_mallard_flock', x: spawn0[0], z: spawn0[1], r: 0.40, ring: null, aquatic: true };
if (ctx.dynamicAgents) ctx.dynamicAgents.push(duckAgent);

    // 参数化鸭子变体工厂：支持公绿头鸭 / 母斑纹绿头鸭 / 奶黄小鸭雏三种差异化外观与比例！
    const createDuckMember = (parentGroup, cfg) => {
      const mRoot = group(parentGroup, 0, 0, 0);
      mRoot.scale.setScalar(cfg.scale || 1.0);
      const bodyRoot = group(mRoot, 0, 0, 0);

      // 1. 256×256 纯净手绘羽毛贴图（按变体配色，零突兀色块）
      const bodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = cfg.flankHex; ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = cfg.stripeRgba; ctx.lineWidth = 2;
        for (let y = h * 0.44; y < h * 0.90; y += 8) {
          ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
        }
        // 背部柔羽区
        const b1 = ctx.createLinearGradient(0, 0, w * 0.28, 0);
        b1.addColorStop(0, cfg.backHex); b1.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = b1; ctx.fillRect(0, h * 0.28, w * 0.28, h * 0.58);
        const b2 = ctx.createLinearGradient(w, 0, w * 0.72, 0);
        b2.addColorStop(0, cfg.backHex); b2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = b2; ctx.fillRect(w * 0.72, h * 0.28, w * 0.28, h * 0.58);
        // 尾端渐深
        if (cfg.tailHex) {
          const tg = ctx.createLinearGradient(0, h * 0.85, 0, h * 0.94);
          tg.addColorStop(0, 'rgba(0,0,0,0)'); tg.addColorStop(1, cfg.tailHex);
          ctx.fillStyle = tg; ctx.fillRect(0, h * 0.85, w, h * 0.15);
        }
        // 胸脯羽区
        const cg = ctx.createLinearGradient(0, h * 0.45, 0, h * 0.55);
        cg.addColorStop(0, cfg.chestHex); cg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = cg; ctx.fillRect(0, h * 0.45, w, h * 0.12);
        ctx.fillStyle = cfg.chestHex; ctx.fillRect(0, h * 0.315, w, h * 0.155);
        // 可选纯白颈环（公绿头鸭专属）
        if (cfg.hasNeckRing) {
          ctx.fillStyle = '#faf8f2'; ctx.fillRect(0, h * 0.27, w, h * 0.046);
        }
        // 头部渐变
        const hg = ctx.createLinearGradient(0, 0, 0, h * 0.275);
        hg.addColorStop(0, cfg.headDark); hg.addColorStop(0.55, cfg.headMid); hg.addColorStop(1, cfg.headBase);
        ctx.fillStyle = hg; ctx.fillRect(0, 0, w, h * 0.275);
        // 母鸭柔美浅米眉纹
        if (cfg.hasEyebrow) {
          ctx.fillStyle = 'rgba(246,236,216,0.65)';
          ctx.fillRect(w * 0.18, h * 0.08, w * 0.18, h * 0.045);
          ctx.fillRect(w * 0.64, h * 0.08, w * 0.18, h * 0.045);
        }
      });
      const bodyMat = bodyTex ? toon(0xffffff, { map: bodyTex }) : toon(cfg.flankInt);

      // 2. 44×28 丝滑平行传输游禽放样躯干
      const loft = createSkinnedLoftBody(bodyRoot, bodyMat, [
        { p: [0, 0.132, -0.235], rw: 0.016, rh: 0.015, flat: 0.0 },
        { p: [0, 0.105, -0.185], rw: 0.072, rh: 0.056, flat: 0.12 },
        { p: [0, 0.088, -0.065], rw: 0.124, rh: 0.094, flat: 0.26 },
        { p: [0, 0.095,  0.070], rw: 0.112, rh: 0.092, flat: 0.18 },
        { p: [0, 0.126,  0.132], rw: 0.064, rh: 0.060, flat: 0.06 }, // 饱满顺滑胸肩过渡
        { p: [0, 0.176,  0.154], rw: 0.038, rh: 0.038, flat: 0.0 },  // 优雅匀称中颈（绝不突兀细折！）
        { p: [0, 0.222,  0.166], rw: 0.036, rh: 0.036, flat: 0.0 },  // 白颈环上方修长颈柱
        { p: [0, 0.262,  0.180], rw: 0.050, rh: 0.048, flat: 0.0 },  // 圆润饱满鸭头
        { p: [0, 0.278,  0.204], rw: 0.044, rh: 0.042, flat: 0.0 },
        { p: [0, 0.272,  0.234], rw: 0.020, rh: 0.019, flat: 0.0 }
      ], 44, 28, 5, V(0, 1, 0), 0.72);
      const [dTailB, dBody, dNeck0, dNeck1, dNeck2] = loft.bones;
      const [dbTail, dbBody, dbN0, dbN1, dbN2] = loft.bonePos;

      // 2b. 立体翘尾羽（公鸭带标志性卷曲尾羽）
      const tailAnchor = group(dTailB, 0, 0.128 - dbTail.y, -0.215 - dbTail.z);
      const tMain = toon(cfg.tailMainInt), tSide = toon(cfg.tailSideInt);
      for (const [tx, ty, tz, rx, ry, sx, sz] of [
        [ 0.000,  0.008, -0.024,  0.26,  0.00, 0.036, 0.066],
        [-0.024,  0.002, -0.018,  0.20, -0.22, 0.026, 0.054],
        [ 0.024,  0.002, -0.018,  0.20,  0.22, 0.026, 0.054]
      ]) {
        const f = ellipsoid(tailAnchor, tx === 0 ? tMain : tSide, tx, ty, tz, sx, 0.011, sz, highResSphere);
        f.rotation.set(rx, ry, 0);
      }
      if (cfg.hasTailCurl) {
        const curlGeo = createTaperedWhiskerGeo([[0, 0.012, -0.018], [0, 0.036, -0.055], [0, 0.058, -0.038], [0, 0.048, -0.016]], 0.007, 12, 6);
        mesh(curlGeo, tMain, tailAnchor, true, false);
      }

      // 3. 精准深嵌脸颊侧壁的双层灵动鸭眼（中心落于 y=-0.002, x=±0.041 严密贴合绝不飘在额顶！）+ 深嵌无缝鸭嘴
      const headAnchor = group(dNeck2, 0, 0.270 - dbN2.y, 0.186 - dbN2.z);
      const beak = createArticulatedBeak(headAnchor, { style: 'duck', len: 0.082, w: 0.040, h: 0.019, mat: toon(cfg.beakInt), tipMat: toon(cfg.beakTipInt) });
      beak.group.position.set(0, -0.007, 0.024);
      const eyes = [];
      const eyeWorldY = 0.270 + 0.001, eyeWorldZ = 0.186 + 0.013;
      const duckSurfX = loft.sampleSurfaceX(eyeWorldY, eyeWorldZ);
      for (const sx of [-1, 1]) {
        const eye = buildAnimeEye(headAnchor, 0x2d1f14, 0.0075, 0.0088, 0.0085);
        // 由真实放样网格采样表面 X 并向内深嵌 3.5mm，配合头部 100% 刚性蒙皮，任意角度与转头均 100% 严丝合缝！
        eye.group.position.set(sx * Math.max(0.018, duckSurfX - 0.0035), 0.001, 0.013);
        eye.group.rotation.y = sx > 0 ? -0.22 : (Math.PI + 0.22);
        eyes.push(eye);
      }

      // 4. 纯净自然羽色双态羽翼（彻底移除突兀蓝色块！中段外留安全余量彻底消除与躯干穿模！）
      const wingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        const baseG = ctx.createLinearGradient(0, 0, w, 0);
        baseG.addColorStop(0, cfg.wingLight); baseG.addColorStop(0.55, cfg.wingMid); baseG.addColorStop(1, cfg.wingDark);
        ctx.fillStyle = baseG; ctx.fillRect(0, 0, w, h);
        for (let row = 0; row < 4; row++) {
          const y0 = h * (0.14 + row * 0.16);
          ctx.strokeStyle = row % 2 === 0 ? 'rgba(245,238,226,0.28)' : 'rgba(54,44,36,0.22)';
          ctx.lineWidth = 3;
          for (let x = 14; x < w * 0.86; x += 24) {
            ctx.beginPath(); ctx.arc(x, y0, 14, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
          }
        }
        ctx.strokeStyle = 'rgba(42,34,26,0.26)'; ctx.lineWidth = 2.2;
        for (let x = 20; x < w; x += 18) {
          ctx.beginPath(); ctx.moveTo(x, h * 0.12); ctx.quadraticCurveTo(x - 10, h * 0.56, x - 20, h * 0.98); ctx.stroke();
        }
      });
      const wingMat = wingTex ? toon(0xffffff, { map: wingTex }) : toon(cfg.wingMidInt);
      const tipMat = toon(cfg.wingTipInt);
      // 主翼合拢态的 4 片初级飞羽尖必须「向内收」：鸭子躯干向尾部收得很急（rw 0.124 → 0.016），
      // 不收的话翼尖会从尾根两侧支棱出去，正/侧视都像一对悬在空中的褐色薄片（用户报的「翅膀悬空」）。
      // tuckTipsInward 让翼尖缩短到 65% 并朝内偏转，贴着躯干锥度走。
      const wingL = createFeatheredWing(dBody, -1, {
        span: 0.30, chord: 0.14, thick: 0.017, sweepBack: 0.06, mat: wingMat, tipMat,
        foldLen: 0.22, foldH: 0.096, foldThick: 0.016, foldDropY: 0.010, tuckTipsInward: true,
        sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.112, 0.110, 0.030]
      });
      wingL.root.position.set(-0.112, 0.110 - dbBody.y, 0.030 - dbBody.z);
      const wingR = createFeatheredWing(dBody,  1, {
        span: 0.30, chord: 0.14, thick: 0.017, sweepBack: 0.06, mat: wingMat, tipMat,
        foldLen: 0.22, foldH: 0.096, foldThick: 0.016, foldDropY: 0.010, tuckTipsInward: true,
        sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.112, 0.110, 0.030]
      });
      wingR.root.position.set( 0.112, 0.110 - dbBody.y, 0.030 - dbBody.z);

      // 5. 羽绒腿根套 + 深嵌腹部的 2 段橙黄腿与蹼爪（彻底消除平顶圆柱裸露断层！）
      const legMat = toon(cfg.legInt), cuffMat = toon(cfg.flankInt);
      const legs = [];
      for (const sx of [-1, 1]) {
        const hip = group(dBody, sx * 0.054, 0.044 - dbBody.y, -0.024 - dbBody.z);
        // 柔和羽绒大腿套：包裹腿根出口，与腹部顺滑融合
        ellipsoid(hip, cuffMat, 0, 0.006, 0, 0.017, 0.020, 0.018, highResSphere);
        // 腿骨向上深插躯干 +0.032，彻底告别圆柱平顶裸露！
        cylinder(hip, legMat, [0, 0.032, 0], [0, -0.072, -0.012], 0.0115, 8);
        const ankle = group(hip, 0, -0.072, -0.012);
        const webGeo = shapeGeometry([[0, 0], [-0.038, 0.072], [0, 0.082], [0.038, 0.072]]);
        mesh(webGeo, legMat, ankle, true, true).position.y = -0.002;
        for (const tx of [-0.032, 0, 0.032]) cylinder(ankle, legMat, [0, 0, 0], [tx, -0.002, 0.072 + (tx === 0 ? 0.008 : 0)], 0.0052, 6);
        const tip = new T.Object3D(); tip.position.set(0, -0.006, 0.04); ankle.add(tip);
        legs.push({ hip, ankle, tip });
      }
      const updateAvian = createAvianSecondaryRig({ eyes, beak, seed: cfg.seed });
      // cfg 挂回成员对象：下游 stepDuckIndividual 需要 isMale / scale 等变体差异，
      // 之前直接闭包引用外层不存在的 cfg，导致每帧 ReferenceError（工坊整体动画链中断）。
      return { mRoot, cfg, bodyRoot, dNeck0, dNeck1, dNeck2, wingL, wingR, legs, updateAvian };
    };

    // 成员变体表：0 号是公绿头鸭，1..N 号是母斑纹绿头鸭（N = opts.hens）。
    // 每只拥有完全独立的轨迹、计时器与状态机（绝不同步）。
    const DRAKE_CFG = {
      isMale: true,
      scale: 1.0, seed: 41.2, hasNeckRing: true, hasTailCurl: true, hasEyebrow: false,
      flankHex: '#d6cfc4', flankInt: 0xd6cfc4, stripeRgba: 'rgba(130,120,108,0.16)',
      backHex: '#78624c', tailHex: '#24211f', chestHex: '#7d3b27',
      headDark: '#145a3a', headMid: '#1e764e', headBase: '#196643',
      tailMainInt: 0x282422, tailSideInt: 0xebe6dc,
      beakInt: 0xe8b532, beakTipInt: 0x3a3228,
      wingLight: '#9c8a76', wingMid: '#7c6854', wingDark: '#44382d', wingMidInt: 0x7c6854, wingTipInt: 0x3f342b,
      legInt: 0xe87d28
    };
    const HEN_CFG = {
      isMale: false,
      scale: 0.90, seed: 57.8, hasNeckRing: false, hasTailCurl: false, hasEyebrow: true,
      flankHex: '#c8b296', flankInt: 0xc8b296, stripeRgba: 'rgba(92,68,46,0.24)',
      backHex: '#7c5d40', tailHex: '#5a432e', chestHex: '#b4926c',
      headDark: '#7a5c3f', headMid: '#9c7a58', headBase: '#b59472',
      tailMainInt: 0x6b5038, tailSideInt: 0xdccab2,
      beakInt: 0xd88c3a, beakTipInt: 0x4a3828,
      wingLight: '#b89a78', wingMid: '#8a6b4c', wingDark: '#57402c', wingMidInt: 0x8a6b4c, wingTipInt: 0x523c28,
      legInt: 0xdc782c
    };
    const roster = [];
    for (let i = 0; i <= henCount; i++) {
      const isMale = i === 0;
      const cfg = isMale ? DRAKE_CFG : Object.assign({}, HEN_CFG, { seed: 57.8 + (i - 1) * 11.3 });
      let root = g;
      if (!isMale) {
        const sp = water.spawn(i);
        root = group(ctx.animalRoot, sp[0], water.floatY(sp[0], sp[1]), sp[1],
          i === 1 ? 'duck_mallard_hen' : 'duck_mallard_hen_' + i);
      }
      const model = createDuckMember(root, cfg);
      const entId = isMale ? 'duck_mallard_flock' : (i === 1 ? 'duck_mallard_hen' : 'duck_mallard_hen_' + i);
      roster.push({ idx: i, isMale, cfg, root, model, entId, st: null });
    }

    const duckLoopActions = ['swim_glide', 'dabble_dive', 'waddle_walk', 'shore_sleep'];
    const duckInteractActions = ['wing_flap_shake'];

    // 4 拍物理节律辅助曲线：非对称发力（快下压 35% + 慢回升 65%）、平滑阶跃
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const asymWave = (phase01, downFrac = 0.35) => {
      const f = ((phase01 % 1) + 1) % 1;
      if (f < downFrac) return -Math.cos((f / downFrac) * Math.PI); // -1(最高) -> +1(最猛下压)
      return Math.cos(((f - downFrac) / (1 - downFrac)) * Math.PI);  // +1 -> -1(缓慢抬升)
    };

    // 每只鸭子完全独立的水域巡游与 4 拍动画状态机（彼此排斥防撞、独立随机目标点、绝不同步！）
    const makeDuckState = (initX, initZ, initYaw, initAct, initTimer, seed) => ({
      action: initAct, lastAct: '', lastSeq: -1, clipT: 0, timer: initTimer, boost: 0, seed,
      x: initX, z: initZ, yaw: initYaw, tx: initX + 0.6, tz: initZ + 0.4, speed: 0.22,
      padPh: seed * 1.7, preenSide: seed > 50 ? -1 : 1,
      diveSplashed: false, flapSplashIdx: -1,
      pose: { bRx: 0, bRz: 0, bY: 0, bYawOff: 0, n0x: 0, n1x: 0, n2x: 0, n0y: 0, n1y: 0, n2y: 0, n2z: 0, wFold: 1, wFlap: 0, wWhip: 0, lL: 0, lR: 0, aL: 0, aR: 0 }
    });
    // 每只的独立状态：出生点 / 初始朝向 / 计时器全部来自地图给出的 spawn 点
    for (const mem of roster) {
      const sp = water.spawn(mem.idx);
      const timer = mem.isMale ? 5.0 : 4.2 + (mem.idx - 1) * 0.7;
      mem.st = makeDuckState(sp[0], sp[1], mem.isMale ? -1.2 : 0.8, 'swim_glide', timer, mem.cfg.seed);
      mem.st.idx = mem.idx;
      if (!mem.isMale && ctx.dynamicAgents && !ctx.dynamicAgents.some((a) => a.id === mem.entId)) {
        ctx.dynamicAgents.push({ id: mem.entId, x: sp[0], z: sp[1], r: 0.34, ring: null, aquatic: true });
      }
    }
    const states = roster.map((m) => m.st);

    // v51: 鸭群协同活动（公鸭在母鸭+小鸭附近 1.2~2.8m 范围内自由跟随伴游，绝不独自在浅滩打转！）
    const pickPondTarget = (st, others, wantLand = false) => {
      const clearOf = (nx, nz) => {
        if (Math.hypot(nx - st.x, nz - st.z) <= 0.45) return false;
        for (const o of others) {
          if (o !== st && Math.hypot(nx - o.x, nz - o.z) <= 0.55) return false;
        }
        return true;
      };
      // 公鸭(idx===0)优先在母鸭(idx===1)附近 1.1~2.6m 范围内选点，保持一家人一起活动
      const mate = (st.idx === 0 && others.length > 1) ? others[1] : null;
      if (mate && !wantLand) {
        for (let tries = 0; tries < 12; tries++) {
          const ang = Math.random() * TAU;
          const rad = 1.15 + Math.random() * 1.45;
          let cx = mate.x + Math.cos(ang) * rad, cz = mate.z + Math.sin(ang) * rad;
          if (typeof water.clampRiverArea === 'function') {
            const cl = water.clampRiverArea(cx, cz); cx = cl[0]; cz = cl[1];
          }
          if (water.isWater(cx, cz) && clearOf(cx, cz)) { st.tx = cx; st.tz = cz; return; }
        }
      }
      const picker = (wantLand && typeof water.pickLandTarget === 'function')
        ? () => water.pickLandTarget(Math.random)
        : () => water.pickTarget(Math.random);
      for (let tries = 0; tries < 10; tries++) {
        const p = picker();
        if (clearOf(p[0], p[1])) { st.tx = p[0]; st.tz = p[1]; return; }
      }
      const fb = picker();
      st.tx = fb[0]; st.tz = fb[1];
    };

    const stepDuckIndividual = (rootGrp, m, st, others, t, dt, allowManual, entId) => {
      const auto = (EnvState.mode === 'auto');
      const myEntId = entId || 'duck_mallard_flock';
      const isManual = (allowManual && !auto && EnvState.activeId === myEntId && EnvState.lockedAction);
      const act = st.boost > 0 ? 'wing_flap_shake' : (isManual ? EnvState.lockedAction : st.action);
      if (st.boost > 0) st.boost = Math.max(0, st.boost - dt);
      if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
        st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
        st.diveSplashed = false; st.flapSplashIdx = -1;
        st.preenSide = Math.random() > 0.5 ? 1 : -1;
        if (act === 'swim_glide') pickPondTarget(st, others, false);
        else if (act === 'waddle_walk') pickPondTarget(st, others, true);
      }
      st.clipT += dt;
      const ct = st.clipT;

      let bRx = 0, bRz = 0, bY = 0, bYawOff = 0;
      let n0x = 0, n1x = 0, n2x = 0, n0y = 0, n1y = 0, n2y = 0, n2z = 0;
      let wFold = 1, wFlap = 0, wWhip = 0, lL = 0, lR = 0, aL = 0, aR = 0;
      let avMode = {};

      // 独立水域/浅滩转向推进（N 体柔和排斥，绝不穿模叠在一起！）
      // 根节点高度统一走这里限速：水面浮高与岸上站高差约 0.17m，换动作（游→走）那一帧
      // 直接 set 就是 0.17m/帧（实测 33.7m/s 的单帧位移）。1.8m/s 过渡 ≈ 0.1s 踩上去。
      const setRootY = (wantY) => {
        st.rootY = (st.rootY === undefined) ? wantY : st.rootY + clamp(wantY - st.rootY, -1.8 * dt, 1.8 * dt);
        rootGrp.position.y = st.rootY;
      };
      const moveSteer = (targetSpd, turnRate, wantLandTarget) => {
        // 公鸭若离母鸭超过 3.4m 且处于白天活动状态，主动把目标拉回母鸭身侧，保持鸭群聚拢同行
        if (st.idx === 0 && others.length > 1 && EnvState.time !== 'night' && !wantLandTarget) {
          const mate = others[1];
          const dm = Math.hypot(mate.x - st.x, mate.z - st.z);
          if (dm > 3.4 && Math.hypot(st.tx - mate.x, st.tz - mate.z) > 2.6) {
            pickPondTarget(st, others, false);
          }
        }
        const dx = st.tx - st.x, dz = st.tz - st.z, dist = Math.hypot(dx, dz);
        if (dist < 0.26) pickPondTarget(st, others, wantLandTarget);
        let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);
        // 成员彼此及与沙洲白鹭柔和排斥，保持自然间距、不叠穿
        for (const o of others) {
          if (o === st) continue;
          const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
          if (od < 0.62 && od > 0.001) {
            const rep = (0.62 - od) * 2.4;
            dirX += (odx / od) * rep; dirZ += (odz / od) * rep;
          }
        }
        if (ctx.dynamicAgents) {
          for (const da of ctx.dynamicAgents) {
            if (!da || da.id === myEntId || (da.isPlayer && !da.active)) continue;
            if (typeof da.y === 'number' && Math.abs(da.y - rootGrp.position.y) > 0.95) continue;
            const odx = st.x - da.x, odz = st.z - da.z, od = Math.hypot(odx, odz);
            const avD = 0.36 + (da.r || 0.30) + 0.24;
            if (od < avD && od > 0.001) {
              const rep = (avD - od) * 2.8;
              dirX += (odx / od) * rep; dirZ += (odz / od) * rep;
            }
          }
        }
        if (Array.isArray(window.__surfaceFishPool)) {
          for (let fi = 0; fi < window.__surfaceFishPool.length; fi++) {
            const f = window.__surfaceFishPool[fi];
            if (!f || Math.abs(f.y - rootGrp.position.y) > 0.55) continue;
            const odx = st.x - f.x, odz = st.z - f.z, od = Math.hypot(odx, odz);
            const avD = 0.34 + (f.r || 0.16) + 0.14;
            if (od < avD && od > 0.001) {
              const rep = (avD - od) * 1.4;
              dirX += (odx / od) * rep; dirZ += (odz / od) * rep;
            }
          }
        }
        // 第一层带迟滞锁定的主动避障：命中障碍后持续绕行 0.55s，彻底消除逐帧左右切换颤抖！
        const _curY = rootGrp.position.y;
        st._avoidT = Math.max(0, (st._avoidT || 0) - dt);
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const _fHit = HK.Collide.penetration({ x: st.x + Math.sin(st.yaw) * 0.52, z: st.z + Math.cos(st.yaw) * 0.52, y: _curY, r: 0.28, h: 0.44 });
          if (_fHit && st._avoidT <= 0.05) {
            const _lAng = st.yaw + 0.90, _rAng = st.yaw - 0.90;
            const _lHit = HK.Collide.penetration({ x: st.x + Math.sin(_lAng) * 0.56, z: st.z + Math.cos(_lAng) * 0.56, y: _curY, r: 0.28, h: 0.44 });
            const _rHit = HK.Collide.penetration({ x: st.x + Math.sin(_rAng) * 0.56, z: st.z + Math.cos(_rAng) * 0.56, y: _curY, r: 0.28, h: 0.44 });
            st._avoidSide = (!_lHit && _rHit) ? 1 : ((_lHit && !_rHit) ? -1 : (st.idx % 2 === 0 ? 1 : -1));
            st._avoidT = 0.55;
          }
        }
        if (st._avoidT > 0) {
          const _aYaw = st.yaw + (st._avoidSide || 1) * 0.85;
          dirX = Math.sin(_aYaw); dirZ = Math.cos(_aYaw);
        }
        const wantYaw = Math.atan2(dirX, dirZ);
        // 平滑限制转向角速度，绝不发生单帧剧烈甩头颤抖
        st.yaw = rotateYawSmooth(st.yaw, wantYaw, Math.min(turnRate, 3.8), dt);
        st.speed = mix(st.speed, targetSpd, Math.min(1, dt * 5.0));
        const _prevX = st.x, _prevZ = st.z;
        st.x += Math.sin(st.yaw) * st.speed * dt;
        st.z += Math.cos(st.yaw) * st.speed * dt;
        // 统一连续河道+沙洲外包络（绝不瞬移！）
        if (typeof water.clampRiverArea === 'function') {
          const cl = water.clampRiverArea(st.x, st.z);
          st.x = cl[0]; st.z = cl[1];
        }
        // 第二层硬防穿模：命中障碍后温和推离并立即向开阔方向改选目标，杜绝顶牛震颤
        let _hitObs = false;
        if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
          const _res = HK.Collide.resolveCircle({ x: st.x, z: st.z, y: _curY, r: 0.26, h: 0.44 });
          if (_res.hit) {
            st.x = _res.x; st.z = _res.z;
            _hitObs = true;
            st._hitStreak = (st._hitStreak || 0) + 1;
            if (st._hitStreak >= 3) {
              pickPondTarget(st, others, false);
              st._avoidT = 0.65;
              st._hitStreak = 0;
            }
          } else {
            st._hitStreak = 0;
          }
        }
        // 停滞自救看门狗：若应移动但 0.9s 内净位移不足 0.08m，立即重选开阔水域目标
        st._stallT = (st._stallT || 0) + dt;
        st._stallDist = (st._stallDist || 0) + Math.hypot(st.x - _prevX, st.z - _prevZ);
        if (_hitObs && dist < 1.10) {
          pickPondTarget(st, others, false);
        } else if (st._stallT > 0.9) {
          if (targetSpd > 0.12 && st._stallDist < 0.08) {
            pickPondTarget(st, others, false);
          }
          st._stallT = 0; st._stallDist = 0;
        }
        // 实时水深自适应：以脚下真实水深 depth < 0.14m 决定浮水或贴沙高度，平滑过渡永不跳变！
        const _localWater = water.isWater(st.x, st.z);
        rootGrp.position.x = st.x; rootGrp.position.z = st.z;
        if (!_localWater) {
          setRootY(water.landY(st.x, st.z));
        } else {
          const baseY = water.floatY(st.x, st.z) + Math.sin(t * 2.4 + st.seed) * 0.007;
          setRootY(baseY);
        }
        rootGrp.rotation.y = st.yaw;
        // 鸭子与其他动态实体（白鹭、玩家、其他动物）硬分离 + 同步 x/y/z 到动态碰撞池
        if (ctx.dynamicAgents) {
          for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
            const o = ctx.dynamicAgents[ai];
            if (!o || o.id === myEntId || (o.isPlayer && !o.active)) continue;
            if (o.id && o.id.startsWith('duckling_')) continue;
            if (typeof o.y === 'number' && Math.abs(o.y - rootGrp.position.y) > 0.90) continue;
            const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
            const minD = 0.34 + (o.r || 0.28);
            if (od < minD && od > 1e-4) {
              const push = (minD - od) * 0.55;
              st.x += (odx / od) * push; st.z += (odz / od) * push;
              rootGrp.position.x = st.x; rootGrp.position.z = st.z;
            }
          }
          const da = ctx.dynamicAgents.find((a) => a.id === myEntId);
          if (da) { da.x = st.x; da.y = rootGrp.position.y; da.z = st.z; }
        }
      };

      const _footInWater = water.isWater(st.x, st.z);
      // 仅在干滩上想扎水时转为摇摆走回水边，切回 swim_glide 时允许正常走入水中（绝不再锁死在岸上！）
      let _effAct = act;
      if (!_footInWater && act === 'dabble_dive') _effAct = 'swim_glide';
      if (_effAct === 'shore_sleep') {
        const sleepSpot = water.sleep(st.idx);
        const dSleep = Math.hypot(st.x - sleepSpot[0], st.z - sleepSpot[1]);
        if (dSleep > 0.26 || _footInWater) {
          // 若仍在石阶码头东侧浅水区，先绕过石阶外端 (z=-24.6) 再游向红圈1缓坡草岸，杜绝卡在石阶旁
          if (st.x > -12.6 && st.z > -24.2) {
            st.tx = -14.2; st.tz = -24.8;
          } else {
            st.tx = sleepSpot[0]; st.tz = sleepSpot[1];
          }
          moveSteer(_footInWater ? 0.56 : 0.48, 3.6, true);
          if (_footInWater) {
            st.padPh += dt / 1.4;
            const pL = st.padPh % 1, pR = (st.padPh + 0.5) % 1;
            lL = Math.sin(pL * TAU) * 0.50; lR = Math.sin(pR * TAU) * 0.50;
          } else {
            const stepPh = (ct / 0.65) * TAU, s = Math.sin(stepPh), c = Math.cos(stepPh);
            bRz = s * 0.14; bY = 0.036 + Math.abs(c) * 0.008;
            lL = s * 0.42; lR = -s * 0.42;
          }
        } else {
          rootGrp.position.x = st.x; rootGrp.position.z = st.z;
          setRootY(water.landY(st.x, st.z));
          bY = -0.052 + Math.sin(t * 1.5 + st.seed) * 0.002;
          lL = -0.95; lR = -0.95; aL = 0.90; aR = 0.90;
          n0x = 0.18; n1x = 0.22; n2y = m.cfg.isMale ? 0.36 : -0.36; n2x = 0.16;
          avMode = { eye: 'sleep', suppressSaccade: true };
        }
      } else if (_effAct === 'waddle_walk' || (!_footInWater && _effAct === 'swim_glide')) {
        // 如果是在水里但动作是 waddle_walk（正在游向沙洲上岸），则平滑游过去直到脚触浅滩再切鸭步！
        if (_footInWater && _effAct === 'waddle_walk') {
          st.padPh += dt / 1.5;
          const pL = st.padPh % 1, pR = (st.padPh + 0.5) % 1;
          moveSteer(0.50, 3.2, true);
          lL = Math.sin(pL * TAU) * 0.52; lR = Math.sin(pR * TAU) * 0.52;
          bRz = (lL - lR) * 0.03;
        } else {
        // === 4. 摇摆鸭步（0.65s 一跨步：真实重心左右横移 + 脚踝平贴地面 + 头部反相稳像）===
        moveSteer(0.52, 3.4, true);
        const stepPh = (ct / 0.65) * TAU;
        const s = Math.sin(stepPh), c = Math.cos(stepPh);
        bRz = s * 0.15; // 支撑腿侧倾
        bY = 0.036 + Math.abs(c) * 0.009 - 0.004;
        lL = s * 0.46; lR = -s * 0.46;
        // 迈步抬脚时脚踝微收防擦地，落地时反向抵消躯干倾角平贴地面
        aL = s > 0 ? -(bRx + lL) * 0.92 : (0.35 - lL * 0.5);
        aR = s < 0 ? -(bRx + lR) * 0.92 : (0.35 - lR * 0.5);
        // 头部反相横滚保持水平稳定，微幅前后点头
        n0x = 0.06 + Math.sin(stepPh - 0.35) * 0.05;
        n1x = -Math.sin(stepPh - 0.55) * 0.04;
        n2z = -bRz * 0.65;
        }
      } else if (_effAct === 'dabble_dive') {
        // === 2. 75° 倒立扎猛子滤食（3.8s 完整 4 拍）===
        moveSteer(0.03, 1.5, false);
        const cyc = ct % 3.8;
        if (cyc < 0.45) {
          // Phase 1: 预备势（减速微抬颈盯水面 -> 低头准备扎水）
          const u = cyc / 0.45;
          const look = smooth01(u);
          n0x = mix(-0.14, 0.22, look); n1x = mix(-0.10, 0.26, look); n2x = mix(0.05, 0.38, look);
          lL = -0.45 * look; lR = -0.45 * look; aL = 0.5 * look; aR = 0.5 * look;
          avMode = { suppressSaccade: true };
        } else if (cyc < 0.95) {
          // Phase 2: 双蹼猛蹬扎水倒立至 76°
          const u = smooth01((cyc - 0.45) / 0.50);
          if (!st.diveSplashed && u > 0.25) { st.diveSplashed = true; StudioVFX.spawnSplash(st.x, water.surfaceY(st.x, st.z), st.z, 7); }
          bRx = 1.32 * u; bY = -0.056 * u;
          n0x = 0.22 + 0.14 * u; n1x = 0.26; n2x = 0.38 * (1 - u * 0.5);
          lL = mix(-0.45, 0.82, u); lR = mix(-0.45, 0.82, u);
          aL = -0.15; aR = -0.15;
          avMode = { suppressSaccade: true };
        } else if (cyc < 2.65) {
          // Phase 3: 水底乱蹬保持倒立平衡
          const f = cyc - 0.95;
          bRx = 1.28 + Math.sin(f * 6.8) * 0.06;
          bRz = Math.sin(f * 5.2) * 0.05;
          bY = -0.054 + Math.cos(f * 6.8) * 0.008;
          n0x = 0.34; n1x = 0.24;
          const kick = Math.sin(f * 14.5);
          lL = kick * 0.58; lR = -kick * 0.58;
          aL = kick > 0 ? -0.18 : 0.72; aR = kick < 0 ? -0.18 : 0.72;
          avMode = { suppressSaccade: true };
        } else {
          // Phase 4: 弹性浮出（带 15% 过冲）+ 0.45s 高频甩头抖水珠 + 轻吞咽
          const u = (cyc - 2.65) / 1.15;
          st.diveSplashed = false;
          const rise = smooth01(clamp(u / 0.48, 0, 1));
          const overshoot = Math.sin(clamp(u / 0.65, 0, 1) * Math.PI) * 0.018;
          bRx = 1.28 * (1 - rise) - 0.08 * Math.sin(rise * Math.PI);
          bY = -0.054 * (1 - rise) + overshoot;
          if (u > 0.42 && u < 0.85) {
            const su = (u - 0.42) / 0.43;
            const shake = Math.sin(su * Math.PI * 6.0) * (1 - su);
            n1y = shake * 0.24; n2y = shake * 0.52; n2z = shake * 0.28;
          }
          const gulp = u > 0.78 ? Math.abs(Math.sin((u - 0.78) * 28.0)) * 0.16 : 0;
          avMode = { beakOpen: gulp, eye: u > 0.75 ? 'happy' : undefined, suppressSaccade: u < 0.82 };
        }
      } else if (_effAct === 'wing_flap_shake') {
        // === 5. ⚡交互触发：踏水昂胸 + 4 拍非对称强拍翅 + 坐水摇尾（2.4s）===
        moveSteer(0.10, 2.0, false);
        const cyc = ct % 2.4;
        if (cyc < 0.35) {
          // Phase 1: 蹬水挺胸昂起，双翼迅速展开
          const u = smooth01(cyc / 0.35);
          bRx = -0.42 * u; bY = 0.056 * u;
          n0x = 0.24 * u; n1x = 0.12 * u;
          wFold = mix(1.0, 0.0, u);
          wFlap = -0.45 * u;
          lL = 0.55 * u; lR = -0.35 * u;
          avMode = { beakOpen: 0.22 * u, suppressSaccade: true };
        } else if (cyc < 1.65) {
          // Phase 2: 4 拍强力非对称拍翅（快下压 35% + 慢上抬 65% + 翼尖鞭梢滞后 + 水花）
          const u = (cyc - 0.35) / 1.30;
          const beatF = u * 4.0;
          const beatIdx = Math.floor(beatF);
          const beatPhase = beatF - beatIdx;
          const wv = asymWave(beatPhase, 0.35);
          const whipWv = asymWave(beatPhase - 0.16, 0.35);
          bRx = -0.42 + wv * 0.07;
          bY = 0.055 - wv * 0.014;
          n0x = 0.24; n1x = 0.10;
          wFold = 0.0;
          wFlap = -wv * 0.78 + 0.12;
          wWhip = -whipWv * 0.46;
          if (beatPhase > 0.28 && beatPhase < 0.45 && st.flapSplashIdx !== beatIdx) {
            st.flapSplashIdx = beatIdx;
            StudioVFX.spawnSplash(st.x, water.surfaceY(st.x, st.z), st.z, 8);
          }
          lL = Math.sin(u * Math.PI * 8.0) * 0.62; lR = -lL;
          const quack = (beatIdx === 0 || beatIdx === 2) ? (0.14 + Math.max(0, wv) * 0.24) : 0.06;
          avMode = { beakOpen: quack, suppressSaccade: true };
        } else {
          // Phase 3: 坐回水面合翼 + 弹性回弹 + 摇尾收势
          const u = (cyc - 1.65) / 0.75;
          const down = smooth01(clamp(u / 0.52, 0, 1));
          bRx = -0.42 * (1 - down) + 0.05 * Math.sin(down * Math.PI);
          bY = 0.055 * (1 - down) - 0.012 * Math.sin(down * Math.PI);
          n0x = 0.24 * (1 - down); n1x = 0.10 * (1 - down);
          wFold = down;
          if (u > 0.52) {
            const wu = (u - 0.52) / 0.48;
            const wag = Math.sin(wu * Math.PI * 8.0) * (1 - wu);
            bRz = wag * 0.13; bYawOff = wag * 0.15;
          }
          avMode = { eye: u > 0.55 ? 'happy' : undefined, suppressSaccade: u < 0.55 };
        }
      } else {
        st.padPh += dt / 1.6;
        const pL = st.padPh % 1, pR = (st.padPh + 0.5) % 1;
        const powerL = pL < 0.32 ? Math.sin((pL / 0.32) * Math.PI) : 0;
        const powerR = pR < 0.32 ? Math.sin((pR / 0.32) * Math.PI) : 0;
        const thrust = Math.max(powerL, powerR);
        // 蹬水瞬时加速至 0.92 m/s，随后靠水阻自然减速滑行至 0.34 m/s
        moveSteer(0.34 + thrust * 0.58, 2.9, false);
        // 游动持续搅起水面涟漪（宿主在 water 上提供 spawnSwimRipple 才生效）
        st.ripCD = (st.ripCD || 0) - dt;
        if (st.ripCD <= 0 && typeof water.spawnSwimRipple === 'function') {
          st.ripCD = thrust > 0.5 ? 0.42 : 0.95;
          water.spawnSwimRipple(st.x, st.z, thrust > 0.5 ? 0.56 : 0.28);
        }
        const legCurve = (ph) => {
          if (ph < 0.32) return mix(-0.52, 0.72, smooth01(ph / 0.32)); // 32% 快蹬
          return mix(0.72, -0.52, smooth01((ph - 0.32) / 0.68));       // 68% 慢收
        };
        lL = legCurve(pL); lR = legCurve(pR);
        aL = pL < 0.32 ? -0.16 : 0.82; // 蹬水张蹼，收腿折蹼减阻
        aR = pR < 0.32 ? -0.16 : 0.82;
        bRx = -thrust * 0.045;
        bRz = (powerL - powerR) * 0.032;
        bY = thrust * 0.007;
        // 三节颈骨反相微滞后点头稳像
        n0x = Math.sin(st.padPh * TAU - 0.3) * 0.045;
        n1x = -Math.sin(st.padPh * TAU - 0.6) * 0.038;
        n2x = Math.sin(st.padPh * TAU - 0.9) * 0.028;
      }

      if ((auto || !allowManual) && st.boost <= 0) {
        st.timer -= dt;
        if (st.timer <= 0) {
          // 群体脱同步：同一时刻只允许一只换动作（索引就是成员序号，N 只同样成立）。
          // 枯水由地图回答（water.isLowWater：按水深推导，工坊面板的手动开关只作为调试叠加）。
          // 入夜上岸睡：**必须先确认这片水旁边有能站脚的干岸**（water.hasDryShore）。
          // 没有干岸还切 shore_sleep，鸭子就会"躺在水面上睡觉"——看起来像浮尸，不像休息。
          const duckIdx = st.idx;
          const canSleepOnLand = water.hasDryShore !== false;
          if (groupToken.claim(duckIdx, t)) {
            const _mate = (st.idx === 0 && others.length > 1) ? others[1] : null;
            const _mateDist = _mate ? Math.hypot(_mate.x - st.x, _mate.z - st.z) : 0;
            const pool = (EnvState.time === 'night' && canSleepOnLand) ? ['shore_sleep']
              : (_mate && _mateDist > 3.2 && water.isWater(_mate.x, _mate.z)) ? ['swim_glide']
              : (water.isLowWater(st.x, st.z) ? ['swim_glide', 'swim_glide', 'waddle_walk'] : ['swim_glide', 'swim_glide', 'dabble_dive', 'waddle_walk']);
            st.action = groupToken.pick(duckIdx, pool);
            st.timer = st.action === 'dabble_dive' ? 3.8 : (3.6 + Math.random() * 2.8);
            groupToken.commit(duckIdx, t, st.action, [3.2, 6.4]);
          } else st.timer = 0.15;
        }
      }

      const av = m.updateAvian(t, dt, avMode);
      const al = Math.min(1, dt * 11.0), p = st.pose;
      p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al); p.bY = mix(p.bY, bY, al); p.bYawOff = mix(p.bYawOff, bYawOff, al);
      p.n0x = mix(p.n0x, n0x, al); p.n1x = mix(p.n1x, n1x, al); p.n2x = mix(p.n2x, n2x, al);
      p.n0y = mix(p.n0y, n0y, al); p.n1y = mix(p.n1y, n1y, al); p.n2y = mix(p.n2y, n2y, al); p.n2z = mix(p.n2z, n2z, al);
      p.wFold = mix(p.wFold, wFold, al); p.wFlap = mix(p.wFlap, wFlap, al); p.wWhip = mix(p.wWhip, wWhip, al);
      p.lL = mix(p.lL, lL, al); p.lR = mix(p.lR, lR, al); p.aL = mix(p.aL, aL, al); p.aR = mix(p.aR, aR, al);

      m.bodyRoot.position.y = p.bY;
      m.bodyRoot.rotation.set(p.bRx, p.bYawOff, p.bRz);
      m.dNeck0.rotation.set(p.n0x, p.n0y, 0);
      m.dNeck1.rotation.set(p.n1x, p.n1y, 0);
      m.dNeck2.rotation.set(p.n2x, p.n2y + av.headYaw, p.n2z + av.headRoll);
      m.wingL.setWingPose(p.wFold,  p.wFlap,  p.wWhip);
      m.wingR.setWingPose(p.wFold, -p.wFlap, -p.wWhip);
      m.legs[0].hip.rotation.x = p.lL; m.legs[1].hip.rotation.x = p.lR;
      m.legs[0].ankle.rotation.x = p.aL; m.legs[1].ankle.rotation.x = p.aR;
    };

    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      // 每只错开 1.37s 相位，避免同一帧算完全同构；成员数由 opts.hens 决定
      for (const mem of roster) {
        stepDuckIndividual(mem.root, mem.model, mem.st, states, t + mem.idx * 1.37, dt, true, mem.entId);
      }
    });

    // 每一只都是一个独立实体：点得到、选得中、各自有一套动作与交互。
    // （旧版只有 flock 一个实体、母鸭完全没绑定交互 —— 已修；现在支持 N 只母鸭。）
    return roster.map((mem) => {
      const st = mem.st;
      return {
        id: mem.entId,
        name: mem.isMale ? '绿头鸭·公(独立变体)' : '绿头鸭·母斑纹(独立变体)',
        loopActions: duckLoopActions, interactActions: duckInteractActions,
        actions: [...duckLoopActions, ...duckInteractActions],
        root: mem.root,
        camOffset: mem.isMale ? V(1.25, 0.78, 1.45) : V(0.95, 0.62, 1.05),
        targetOffsetY: mem.isMale ? 0.16 : 0.14,
        getInfo: () => ({
          state: st.boost > 0 ? 'wing_flap_shake'
            : (EnvState.mode !== 'auto' && EnvState.activeId === mem.entId && EnvState.lockedAction
              ? EnvState.lockedAction : st.action),
          pos: [mem.root.position.x, mem.root.position.y, mem.root.position.z],
        }),
        probe: () => ({
          act: st.boost > 0 ? 'wing_flap_shake' : st.action,
          x: +st.x.toFixed(3), z: +st.z.toFixed(3), boost: +st.boost.toFixed(2),
        }),
        // 翅膀几何诊断：贴体壳到底有没有离开躯干（验收 / 排障用，纯读数）
        wingDebug: () => {
          const w = mem.model.wingR, rootPos = new (mem.root.position.constructor)();
          w.root.getWorldPosition(rootPos);
          return {
            wFold: +st.pose.wFold.toFixed(3), wFlap: +st.pose.wFlap.toFixed(3), wWhip: +st.pose.wWhip.toFixed(3),
            foldVisible: w.foldPivot.visible, foldScale: +w.foldPivot.scale.x.toFixed(3),
            foldRot: [w.foldPivot.rotation.x, w.foldPivot.rotation.y, w.foldPivot.rotation.z].map((v) => +v.toFixed(4)),
            openVisible: w.mesh.visible, openScaleX: +w.mesh.parent.scale.x.toFixed(3),
            mountWorld: [+rootPos.x.toFixed(3), +rootPos.y.toFixed(3), +rootPos.z.toFixed(3)],
          };
        },
        interact: () => {
          st.boost = mem.isMale ? 2.4 : 2.2;
          StudioVFX.spawnSplash(mem.root.position.x, water.surfaceY(st.x, st.z), mem.root.position.z, mem.isMale ? 12 : 10);
          showToast(mem.isMale
            ? '公绿头鸭昂胸踏水拍翅「嘎嘎」甩起水花！'
            : '母斑纹绿头鸭侧身抖翅「嘎」了一声，贴着水面横移两步又转回来！');
        },
        // 位移停滞看门狗：游水/鸭步被岸线或同伴卡住时改为「扎水觅食」，先停掉位移动作
        // （原来的「扭头理背羽 preen_back」已按需求删除）
        onStall: (state) => {
          if (state !== 'swim_glide' && state !== 'waddle_walk') return;
          st.action = 'dabble_dive'; st.timer = 2.6; st.boost = 0;
        },
      };
    });
  }

  // E. 丝滑放样湿地白鹭（52×28平行传输无拧转S颈 + 双态紧贴雪白羽翼 + 精准贴表金环鹭眼 + 3段反关节长腿）

  return { createDuck };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.water, HKAnimalCtx.data.groupToken);
Object.assign(globalThis, __duck_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__duck_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/duck.js ========== */
/* ========== src/animals/duckling.js ========== */
(function () {
  'use strict';
  HKAnimalCtx.require(["scene","EnvState","animators","StudioVFX","showToast","water"], 'duckling.js');

  function createDucklings() {
    const ctx = HKAnimalCtx.data;
    const { scene, EnvState, animators, StudioVFX, showToast, water } = ctx;
    const ducklingLoopActions = ['duckling_follow', 'duckling_peep', 'duckling_bob_dive', 'duckling_huddle'];
    const ducklingInteractActions = ['duckling_chirp_hop'];

    const variants = [
      {
        id: 'duckling_0', scale: 0.56, ph: 0.0, seed: 71.3,
        flankHex: '#ffea70', flankInt: 0xffea70, bellyHex: '#fff7c4', backHex: '#f5ce48',
        headTop: '#ffe45e', headMid: '#ffed7a', headBase: '#fff196',
        wingLight: '#fff08c', wingMid: '#f7d556', wingDark: '#e5b838', wingTipInt: 0xdfb030,
        beakInt: 0xff9a36, beakTipInt: 0xe87b1e, legInt: 0xf48428
      },
      {
        id: 'duckling_1', scale: 0.52, ph: 1.9, seed: 83.7,
        flankHex: '#fff082', flankInt: 0xfff082, bellyHex: '#fffbd4', backHex: '#f7d85e',
        headTop: '#ffea6e', headMid: '#fff28c', headBase: '#fff6aa',
        wingLight: '#fff5a0', wingMid: '#f9de68', wingDark: '#e8c244', wingTipInt: 0xe2b93a,
        beakInt: 0xffa244, beakTipInt: 0xeb8426, legInt: 0xf68c32
      },
      {
        id: 'duckling_2', scale: 0.48, ph: 3.7, seed: 95.1,
        flankHex: '#ffe15a', flankInt: 0xffe15a, bellyHex: '#fff3ae', backHex: '#f0c03a',
        headTop: '#ffd94a', headMid: '#ffe468', headBase: '#ffec84',
        wingLight: '#ffe878', wingMid: '#f2c846', wingDark: '#dfa92c', wingTipInt: 0xd8a024,
        beakInt: 0xfc8e2a, beakTipInt: 0xe26f16, legInt: 0xee7c22
      }
    ];

    const buildDucklingMesh = (parent, cfg) => {
      const mRoot = group(parent, 0, 0, 0);
      mRoot.scale.setScalar(cfg.scale);
      const bodyRoot = group(mRoot, 0, 0, 0);

      // 1. 256×256 明亮纯净三渲二绒毛贴图（嫩黄主色 + 奶油浅黄肚皮 + 柔和暖金背晕，绝不发脏发暗）
      const bodyTex = makeCanvasTex(256, 256, (c2d, w, h) => {
        c2d.fillStyle = cfg.flankHex; c2d.fillRect(0, 0, w, h);
        // 胸腹奶油浅黄柔晕
        const cg = c2d.createLinearGradient(0, h * 0.30, 0, h * 0.72);
        cg.addColorStop(0, cfg.bellyHex); cg.addColorStop(1, 'rgba(255,255,255,0)');
        c2d.fillStyle = cg; c2d.fillRect(w * 0.22, h * 0.30, w * 0.56, h * 0.42);
        // 背部柔和暖金绒毛渐变（左右边缘对应放样背部）
        const b1 = c2d.createLinearGradient(0, 0, w * 0.26, 0);
        b1.addColorStop(0, cfg.backHex); b1.addColorStop(1, 'rgba(255,255,255,0)');
        c2d.fillStyle = b1; c2d.fillRect(0, h * 0.32, w * 0.26, h * 0.56);
        const b2 = c2d.createLinearGradient(w, 0, w * 0.74, 0);
        b2.addColorStop(0, cfg.backHex); b2.addColorStop(1, 'rgba(255,255,255,0)');
        c2d.fillStyle = b2; c2d.fillRect(w * 0.74, h * 0.32, w * 0.26, h * 0.56);
        // 头部纯净嫩黄渐变
        const hg = c2d.createLinearGradient(0, 0, 0, h * 0.30);
        hg.addColorStop(0, cfg.headTop); hg.addColorStop(0.55, cfg.headMid); hg.addColorStop(1, cfg.headBase);
        c2d.fillStyle = hg; c2d.fillRect(0, 0, w, h * 0.30);
      });
      const bodyMat = toon(0xffffff, { map: bodyTex });

      // 2. 44×28 丝滑高精平行传输放样（大圆头 + 饱满顺滑短绒颈 + 圆润小舟腹 + 自然微翘绒尾，零折痕零棱角！）
      const loft = createSkinnedLoftBody(bodyRoot, bodyMat, [
        { p: [0, 0.136, -0.185], rw: 0.015, rh: 0.014, flat: 0.0 },
        { p: [0, 0.108, -0.142], rw: 0.072, rh: 0.058, flat: 0.10 },
        { p: [0, 0.088, -0.045], rw: 0.122, rh: 0.098, flat: 0.24 },
        { p: [0, 0.098,  0.052], rw: 0.114, rh: 0.096, flat: 0.16 },
        { p: [0, 0.136,  0.102], rw: 0.076, rh: 0.072, flat: 0.04 },
        { p: [0, 0.186,  0.118], rw: 0.064, rh: 0.062, flat: 0.0 },
        { p: [0, 0.232,  0.130], rw: 0.074, rh: 0.072, flat: 0.0 },
        { p: [0, 0.252,  0.158], rw: 0.064, rh: 0.061, flat: 0.0 },
        { p: [0, 0.244,  0.194], rw: 0.030, rh: 0.027, flat: 0.0 }
      ], 44, 28, 5, V(0, 1, 0), 0.66);
      const [dTailB, dBody, dNeck0, dNeck1, dNeck2] = loft.bones;
      const [dbTail, dbBody, dbN0, dbN1, dbN2] = loft.bonePos;

      // 2b. 一体顺滑绒毛小翘尾（贴合尾根轮廓，非突兀圆球）
      const tailAnchor = group(dTailB, 0, 0.132 - dbTail.y, -0.172 - dbTail.z);
      const tailMat = toon(cfg.flankInt);
      for (const [tx, ty, tz, rx, ry, sx, sz] of [
        [ 0.000,  0.006, -0.016,  0.30,  0.00, 0.026, 0.042],
        [-0.016,  0.001, -0.012,  0.22, -0.22, 0.018, 0.034],
        [ 0.016,  0.001, -0.012,  0.22,  0.22, 0.018, 0.034]
      ]) {
        const f = ellipsoid(tailAnchor, tailMat, tx, ty, tz, sx, 0.009, sz, highResSphere);
        f.rotation.set(rx, ry, 0);
      }

      // 3. 刚性头部五官：高精可动小鸭嘴(createArticulatedBeak) + 采样曲面深嵌大眼睛(buildAnimeEye)
      const headAnchor = group(dNeck2, 0, 0.240 - dbN2.y, 0.146 - dbN2.z);
      const beak = createArticulatedBeak(headAnchor, {
        style: 'duck', len: 0.062, w: 0.038, h: 0.018,
        mat: toon(cfg.beakInt), tipMat: toon(cfg.beakTipInt)
      });
      beak.group.position.set(0, -0.007, 0.040);

      const eyes = [];
      const eyeWorldY = 0.240 + 0.007, eyeWorldZ = 0.146 + 0.024;
      const surfX = loft.sampleSurfaceX(eyeWorldY, eyeWorldZ);
      for (const sx of [-1, 1]) {
        const eye = buildAnimeEye(headAnchor, 0x26180e, 0.0112, 0.0128, 0.0118);
        eye.group.position.set(sx * Math.max(0.024, surfX - 0.0042), 0.007, 0.024);
        eye.group.rotation.y = sx > 0 ? -0.26 : (Math.PI + 0.26);
        eyes.push(eye);
      }

      // 4. 共形贴体小绒翅（复用工坊高精 createFeatheredWing，收拢严密贴体、展开扑扇灵动，绝不悬空外凸！）
      const wingTex = makeCanvasTex(256, 256, (c2d, w, h) => {
        const g = c2d.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, cfg.wingLight); g.addColorStop(0.55, cfg.wingMid); g.addColorStop(1, cfg.wingDark);
        c2d.fillStyle = g; c2d.fillRect(0, 0, w, h);
        c2d.strokeStyle = 'rgba(255,255,255,0.28)'; c2d.lineWidth = 3;
        for (let row = 0; row < 3; row++) {
          const y0 = h * (0.20 + row * 0.22);
          for (let x = 16; x < w * 0.84; x += 26) {
            c2d.beginPath(); c2d.arc(x, y0, 14, 0.15 * Math.PI, 0.85 * Math.PI); c2d.stroke();
          }
        }
      });
      const wingMat = toon(0xffffff, { map: wingTex });
      const tipMat = toon(cfg.wingTipInt);
      const wingL = createFeatheredWing(dBody, -1, {
        span: 0.19, chord: 0.098, thick: 0.015, sweepBack: 0.04, mat: wingMat, tipMat,
        foldLen: 0.145, foldH: 0.068, foldThick: 0.014, foldDropY: 0.006, tuckTipsInward: true,
        sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.106, 0.106, 0.018]
      });
      wingL.root.position.set(-0.106, 0.106 - dbBody.y, 0.018 - dbBody.z);
      const wingR = createFeatheredWing(dBody, 1, {
        span: 0.19, chord: 0.098, thick: 0.015, sweepBack: 0.04, mat: wingMat, tipMat,
        foldLen: 0.145, foldH: 0.068, foldThick: 0.014, foldDropY: 0.006, tuckTipsInward: true,
        sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.106, 0.106, 0.018]
      });
      wingR.root.position.set(0.106, 0.106 - dbBody.y, 0.018 - dbBody.z);

      // 5. 嫩黄羽绒腿根套 + 3趾橙色小脚蹼（与成年绿头鸭同级工艺，水中划水、岸上稳稳贴地）
      const legMat = toon(cfg.legInt), cuffMat = toon(cfg.flankInt);
      const legs = [];
      for (const sx of [-1, 1]) {
        const hip = group(dBody, sx * 0.050, 0.044 - dbBody.y, -0.016 - dbBody.z);
        ellipsoid(hip, cuffMat, 0, 0.008, 0, 0.018, 0.020, 0.018, highResSphere);
        cylinder(hip, legMat, [0, 0.030, 0], [0, -0.066, -0.010], 0.011, 8);
        const ankle = group(hip, 0, -0.066, -0.010);
        const webGeo = shapeGeometry([[0, 0], [-0.036, 0.068], [0, 0.078], [0.036, 0.068]]);
        mesh(webGeo, legMat, ankle, true, true).position.y = -0.002;
        for (const tx of [-0.030, 0, 0.030]) cylinder(ankle, legMat, [0, 0, 0], [tx, -0.002, 0.068 + (tx === 0 ? 0.008 : 0)], 0.005, 6);
        legs.push({ hip, ankle });
      }

      const updateAvian = createAvianSecondaryRig({ eyes, beak, seed: cfg.seed });
      return { mRoot, bodyRoot, dTailB, dBody, dNeck0, dNeck1, dNeck2, tailAnchor, wingL, wingR, legs, updateAvian };
    };

    const spawnBase = water.spawn(1);
    const rootGrp = group(ctx.animalRoot, spawnBase[0] - 0.45, water.floatY(spawnBase[0], spawnBase[1]), spawnBase[1] - 0.35, 'duckling_yellow');

    const members = variants.map((cfg, idx) => {
      const holder = group(
        ctx.animalRoot,
        spawnBase[0] - 0.45 - idx * 0.32,
        water.floatY(spawnBase[0], spawnBase[1]),
        spawnBase[1] - 0.35 - idx * 0.20,
        idx === 0 ? 'duckling_lead' : `duckling_${idx}`
      );
      const model = buildDucklingMesh(holder, cfg);
      const st = {
        x: spawnBase[0] - 0.45 - idx * 0.32,
        z: spawnBase[1] - 0.35 - idx * 0.20,
        y: water.floatY(spawnBase[0], spawnBase[1]),
        yaw: 0.4,
        speed: 0.0,
        action: 'duckling_follow',
        timer: 3.5 + idx * 1.4,
        clipT: 0,
        lastAct: '',
        lastSeq: -1,
        chirpT: 0,
        isLand: false,
        pose: { bY: 0, bRx: 0, bRz: 0, n0x: 0, n1x: 0, n2x: 0, n2y: 0, wFold: 1, wFlap: 0, wWhip: 0, lL: 0, lR: 0, aL: 0, aR: 0 }
      };
      return { cfg, holder, model, st, idx };
    });

    const triggerChirpHop = (pickedIdx = -1) => {
      for (const m of members) m.st.chirpT = 2.6;
      const focusM = (pickedIdx >= 0 && members[pickedIdx]) ? members[pickedIdx] : members[0];
      const fx = focusM.st.x, fz = focusM.st.z;
      if (water.isWater(fx, fz)) StudioVFX.spawnSplash(fx, water.surfaceY(fx, fz), fz, 7, 0.65);
      StudioVFX.spawnHearts(fx, focusM.st.y + 0.16, fz, 4);
      showToast('🐤 幼年小黄鸭排成一排「呷呷呷～」扑扇小绒翅追向大鸭子！');
    };

    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === 'duckling_yellow');
      const lock = isManual ? EnvState.lockedAction : null;

      // 动态寻找大鸭子（优先母绿头鸭，其次公绿头鸭）作为领队目标
      const ents = HKAnimalCtx.data.entities || [];
      const mom = ents.find((e) => e.id === 'duck_mallard_hen') || ents.find((e) => e.id === 'duck_mallard_flock');
      const momPos = mom && mom.root ? mom.root.position : null;
      const momYaw = mom && mom.root ? mom.root.rotation.y : 0;
      const momState = mom && mom.getInfo ? mom.getInfo().state : 'swim_glide';
      const momSleeping = (momState === 'shore_sleep') || (EnvState.time === 'night' && water.hasDryShore !== false);

      if (lock === 'duckling_chirp_hop' && members[0].st.chirpT <= 0) {
        triggerChirpHop(0);
      }

      for (let i = 0; i < members.length; i++) {
        const { cfg, holder, model, st } = members[i];
        if (st.chirpT > 0) st.chirpT = Math.max(0, st.chirpT - dt);

        let act = st.action;
        if (st.chirpT > 0) {
          act = 'duckling_chirp_hop';
        } else if (lock && lock !== 'duckling_chirp_hop') {
          act = lock;
        } else if (momSleeping) {
          act = 'duckling_huddle';
        } else if (auto) {
          st.timer -= dt;
          if (st.timer <= 0) {
            const pool = ['duckling_follow', 'duckling_follow', 'duckling_follow', 'duckling_peep', 'duckling_bob_dive'];
            st.action = pool[Math.floor(Math.random() * pool.length)];
            st.timer = st.action === 'duckling_follow' ? (4.2 + Math.random() * 2.5) : (2.2 + Math.random() * 1.2);
          }
          act = st.action;
        }

        if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
          st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
        }
        st.clipT += dt;
        const ct = st.clipT;

        // [v63] 夜晚/母鸭岸栖时 3 只小鸭游至西岸缓坡草岸（图2 红圈1）并在独立槽位安静趴卧，彻底根治绕圈打转！
        let tgtX = st.x, tgtZ = st.z;
        if (act === 'duckling_huddle') {
          const drySlots = [[-14.95, -21.28], [-14.58, -21.24], [-14.20, -21.30]];
          const slot = drySlots[i % drySlots.length];
          if (st.x > -12.6 && st.z > -24.2) { tgtX = -14.2; tgtZ = -24.8; }
          else { tgtX = slot[0]; tgtZ = slot[1]; }
        } else {
          st.huddleSettled = false;
          if (i === 0 && momPos) {
            tgtX = momPos.x - Math.sin(momYaw) * 0.48;
            tgtZ = momPos.z - Math.cos(momYaw) * 0.48;
          } else if (i > 0) {
            const prev = members[i - 1].st;
            const fan = (i === 1 ? -0.07 : 0.07);
            tgtX = prev.x - Math.sin(prev.yaw) * 0.32 + Math.cos(prev.yaw) * fan;
            tgtZ = prev.z - Math.cos(prev.yaw) * 0.32 - Math.sin(prev.yaw) * fan;
          }
        }

        const dx = tgtX - st.x, dz = tgtZ - st.z;
        const dist = Math.hypot(dx, dz);
        const _curInWater = water.isWater(st.x, st.z);
        // 落位滞回锁：到达西岸休息槽位 0.26m 内且离开水面即锁死入睡，绝不再受排斥/避障驱动而打转！
        if (act === 'duckling_huddle') {
          if (!st.huddleSettled && dist < 0.26 && !_curInWater) st.huddleSettled = true;
          else if (st.huddleSettled && dist > 0.95) st.huddleSettled = false;
        }
        const catchupBoost = dist > 1.25 ? Math.min(0.65, (dist - 1.25) * 0.28) : 0;
        const maxSpd = (act === 'duckling_chirp_hop' ? 1.15 : (act === 'duckling_huddle' ? 0.72 : 0.82)) + catchupBoost;
        const stopR = act === 'duckling_huddle' ? 0.16 : 0.14;
        const wantSpd = st.huddleSettled ? 0 : (dist > stopR ? Math.min(maxSpd, (dist - stopR) * 2.2 + 0.14) : 0);
        st.speed = st.huddleSettled ? 0 : mix(st.speed, wantSpd, Math.min(1, dt * 6.5));

        if (!st.huddleSettled && dist > 0.04 && st.speed > 0.02) {
          let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);
          // 接近休息槽位 0.85m 内大幅衰减排斥与障碍侧偏，确保直线稳稳落位不绕圈
          const nearGoalK = (act === 'duckling_huddle') ? clamp((dist - 0.22) / 0.70, 0, 1) : 1.0;
          if (nearGoalK > 0.05) {
            for (let j = 0; j < members.length; j++) {
              if (j === i) continue;
              const o = members[j].st;
              const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
              if (od < 0.22 && od > 0.001) {
                const rep = (0.22 - od) * 2.4 * nearGoalK;
                dirX += (odx / od) * rep; dirZ += (odz / od) * rep;
              }
            }
          }
          if (nearGoalK > 0.15 && typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
            const _fHit = HK.Collide.penetration({ x: st.x + Math.sin(st.yaw) * 0.34, z: st.z + Math.cos(st.yaw) * 0.34, y: st.y, r: 0.15, h: 0.26 });
            if (_fHit) {
              const _lA = st.yaw + 0.85, _rA = st.yaw - 0.85;
              const _lH = HK.Collide.penetration({ x: st.x + Math.sin(_lA) * 0.38, z: st.z + Math.cos(_lA) * 0.38, y: st.y, r: 0.15, h: 0.26 });
              const _turn = !_lH ? _lA : _rA;
              dirX += Math.sin(_turn) * 2.6 * nearGoalK; dirZ += Math.cos(_turn) * 2.6 * nearGoalK;
            }
          }
          const moveYaw = Math.atan2(dirX, dirZ);
          st.yaw = rotateYawSmooth(st.yaw, moveYaw, 8.0, dt);
          const step = Math.min(dist + 0.05, st.speed * dt);
          st.x += Math.sin(st.yaw) * step;
          st.z += Math.cos(st.yaw) * step;
          if (typeof water.clampRiverArea === 'function') {
            const cl = water.clampRiverArea(st.x, st.z);
            st.x = cl[0]; st.z = cl[1];
          }
          if (ctx.dynamicAgents) {
            for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
              const da = ctx.dynamicAgents[ai];
              const _myDlId = holder.name || ('duckling_' + i); if (!da || da.id === _myDlId || (da.isPlayer && !da.active)) continue;
              if (da.id === 'duck_mallard_hen') continue;
              if (typeof da.y === 'number' && Math.abs(da.y - st.y) > 0.85) continue;
              const adx = st.x - da.x, adz = st.z - da.z, ad = Math.hypot(adx, adz);
              const minD = 0.16 + (da.r || 0.28);
              if (ad < minD && ad > 1e-4) {
                const push = (minD - ad) * 0.65;
                st.x += (adx / ad) * push; st.z += (adz / ad) * push;
              }
            }
          }
          if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
            const _res = HK.Collide.resolveCircle({ x: st.x, z: st.z, y: st.y, r: 0.15, h: 0.26 });
            if (_res.hit) { st.x = _res.x; st.z = _res.z; }
          }
        } else if (momPos && act === 'duckling_huddle') {
          st.yaw = rotateYawSmooth(st.yaw, Math.atan2(momPos.x - st.x, momPos.z - st.z), 4.0, dt);
        }

        // 同步每只小鸭到全局 dynamicAgents，确保鱼群、白鹭与玩家都与小鸭真实碰撞
        if (ctx.dynamicAgents) {
          const _myDlId2 = holder.name || ('duckling_' + i);
          let _dlAg = ctx.dynamicAgents.find((a) => a && a.id === _myDlId2);
          if (!_dlAg) {
            _dlAg = { id: _myDlId2, x: st.x, y: st.y, z: st.z, r: 0.16, aquatic: true };
            ctx.dynamicAgents.push(_dlAg);
          }
          _dlAg.x = st.x; _dlAg.y = st.y; _dlAg.z = st.z;
        }
        // 水陆高度自适应：水中肚皮自然吃水浮于水面，上岸后脚蹼稳稳贴合 PondBank 真实坡面
        const inWater = water.isWater(st.x, st.z);
        st.isLand = !inWater;
        const targetY = inWater
          ? (water.floatY(st.x, st.z) + 0.012 + Math.sin(t * 3.2 + cfg.ph) * 0.004)
          : (water.landY(st.x, st.z) + 0.014 * cfg.scale);
        st.y = mix(st.y, targetY, Math.min(1, dt * 10.0));

        holder.position.set(st.x, st.y, st.z);
        holder.rotation.y = st.yaw;

        if (i === 0) {
          rootGrp.position.copy(holder.position);
          rootGrp.rotation.copy(holder.rotation);
        }

        const moveK = clamp(st.speed / 0.65, 0, 1);
        const stepPh = t * (inWater ? 8.0 : 10.5) + cfg.ph;
        let bY = 0, bRx = 0, bRz = 0, n0x = 0, n1x = 0, n2x = 0, n2y = 0;
        let wFold = 1.0, wFlap = 0, wWhip = 0, lL = 0, lR = 0, aL = 0, aR = 0;
        let avMode = {};

        if (act === 'duckling_chirp_hop') {
          const hop = Math.abs(Math.sin(t * 13.0 + cfg.ph));
          bY = hop * 0.032; bRx = -0.18 - hop * 0.08;
          n0x = -0.14; n1x = -0.12; n2x = -0.10;
          wFold = 0.08;
          const bf = t * 24.0 + cfg.ph;
          wFlap = -Math.sin(bf) * 0.62 + 0.12;
          wWhip = -Math.sin(bf - 0.85) * 0.26;
          lL = Math.sin(t * 16.0 + cfg.ph) * 0.52; lR = -lL;
          avMode = { eye: 'happy', beakOpen: 0.14 + Math.abs(Math.sin(t * 16.0 + cfg.ph)) * 0.34, suppressSaccade: true };
        } else if (act === 'duckling_huddle' && !inWater && dist <= 0.22) {
          bY = -0.028 + Math.sin(t * 1.8 + cfg.ph) * 0.002;
          bRx = 0.06; n0x = 0.16; n1x = 0.18; n2x = 0.14; n2y = (i % 2 === 0 ? 0.32 : -0.32);
          lL = -0.90; lR = -0.90; aL = 0.85; aR = 0.85;
          avMode = { eye: 'sleep', suppressSaccade: true };
        } else if (act === 'duckling_peep') {
          const peep = Math.max(0, Math.sin(ct * Math.PI * 3.0));
          bRx = -0.10 * peep; n0x = -0.12 * peep; n1x = -0.14 * peep; n2x = -0.12 * peep;
          n2y = Math.sin(ct * 2.4 + cfg.ph) * 0.22;
          wFold = 1.0 - peep * 0.28; wFlap = peep * 0.18;
          lL = Math.sin(stepPh) * 0.35 * moveK; lR = -lL;
          avMode = { eye: peep > 0.35 ? 'happy' : 'open', beakOpen: peep * 0.32, suppressSaccade: true };
        } else if (act === 'duckling_bob_dive' && inWater) {
          const dip = Math.max(0, Math.sin(ct * Math.PI * 1.4));
          bRx = dip * 0.44; bY = -dip * 0.022;
          n0x = dip * 0.22; n1x = dip * 0.20; n2x = dip * 0.14;
          lL = Math.sin(stepPh) * 0.48; lR = -lL;
          avMode = { suppressSaccade: true };
        } else {
          bRz = Math.sin(stepPh) * (inWater ? 0.045 : 0.13) * moveK;
          bY = inWater ? 0 : (Math.abs(Math.cos(stepPh)) * 0.010 * moveK);
          n2y = Math.sin(t * 2.2 + cfg.ph) * 0.14;
          lL = Math.sin(stepPh) * (inWater ? 0.48 : 0.42) * (0.25 + 0.75 * moveK);
          lR = -lL;
          if (!inWater) { aL = -lL * 0.65; aR = -lR * 0.65; }
        }

        const av = model.updateAvian(t + cfg.ph, dt, avMode);
        const al = Math.min(1, dt * 12.0), p = st.pose;
        p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al);
        p.n0x = mix(p.n0x, n0x, al); p.n1x = mix(p.n1x, n1x, al); p.n2x = mix(p.n2x, n2x, al); p.n2y = mix(p.n2y, n2y, al);
        p.wFold = mix(p.wFold, wFold, al); p.wFlap = mix(p.wFlap, wFlap, al); p.wWhip = mix(p.wWhip, wWhip, al);
        p.lL = mix(p.lL, lL, al); p.lR = mix(p.lR, lR, al); p.aL = mix(p.aL, aL, al); p.aR = mix(p.aR, aR, al);

        model.bodyRoot.position.y = p.bY;
        model.bodyRoot.rotation.set(p.bRx, 0, p.bRz);
        model.dNeck0.rotation.x = p.n0x;
        model.dNeck1.rotation.x = p.n1x;
        model.dNeck2.rotation.set(p.n2x, p.n2y + av.headYaw * 0.55, av.headRoll * 0.45);
        model.tailAnchor.rotation.y = Math.sin(t * 10.0 + cfg.ph) * (0.08 + 0.14 * moveK);
        model.wingL.setWingPose(p.wFold,  p.wFlap,  p.wWhip);
        model.wingR.setWingPose(p.wFold, -p.wFlap, -p.wWhip);
        model.legs[0].hip.rotation.x = p.lL; model.legs[1].hip.rotation.x = p.lR;
        model.legs[0].ankle.rotation.x = p.aL; model.legs[1].ankle.rotation.x = p.aR;
      }
    });

    return {
      id: 'duckling_yellow',
      name: '幼年小黄鸭(3只跟班群)',
      loopActions: ducklingLoopActions,
      interactActions: ducklingInteractActions,
      actions: [...ducklingLoopActions, ...ducklingInteractActions],
      root: rootGrp,
      camOffset: V(0.82, 0.50, 0.92),
      targetOffsetY: 0.12,
      hitMembers: members.map((m, idx) => ({
        obj: addHitSphere(m.holder, 0.22, 0, 0.08, 0),
        onHit: () => triggerChirpHop(idx)
      })),
      getInfo: () => ({
        state: members[0].st.chirpT > 0
          ? 'duckling_chirp_hop'
          : (EnvState.mode !== 'auto' && EnvState.activeId === 'duckling_yellow' && EnvState.lockedAction
            ? EnvState.lockedAction : members[0].st.action),
        pos: [members[0].st.x, members[0].st.y, members[0].st.z]
      }),
      interact: () => triggerChirpHop(0)
    };
  }

  Object.assign(globalThis, { createDucklings });
  HKAnimalCtx.reg({ createDucklings });
})();
/* ========== /src/animals/duckling.js ========== */
/* ========== src/animals/egret.js ========== */
/* ============================================================================
 * shared/animals/egret.js —— 白鹭工厂（头稳身进潜行/单腿休眠/闪电刺水/起飞环绕降落）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L9861–L10282（422 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
    // 复用临时向量：动画器每帧调用，不能在里面 new（GC 抖动会体现为偶发掉帧）
    let _tmpV_egret = null;
  HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast"], 'egret.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __egret_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast) {
  function createEgret() {
    // 站滩点：白鹭是水鸟，池塘挪了它必须还在水边（以前写死 -0.15/-0.35，池塘东移后它就站在草地上了）
    const BANK = ctx.anchor('pond.egretBank', 'egret.js');
    const egret = group(ctx.animalRoot, BANK.x, BANK.y, BANK.z, 'egret_river');
    const bodyRoot = group(egret, 0, 0, 0);

    // 1. 256×256 暖雪白柔羽贴图
    const egretBodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#faf8f2'; ctx.fillRect(0, 0, w, h);
      const bellyG = ctx.createLinearGradient(w * 0.25, 0, w * 0.5, 0);
      bellyG.addColorStop(0, 'rgba(232,227,217,0)'); bellyG.addColorStop(1, '#e8e3d9');
      ctx.fillStyle = bellyG; ctx.fillRect(w * 0.25, h * 0.45, w * 0.25, h * 0.55);
      const bellyG2 = ctx.createLinearGradient(w * 0.5, 0, w * 0.75, 0);
      bellyG2.addColorStop(0, '#e8e3d9'); bellyG2.addColorStop(1, 'rgba(232,227,217,0)');
      ctx.fillStyle = bellyG2; ctx.fillRect(w * 0.5, h * 0.45, w * 0.25, h * 0.55);
    });
    const egretMat = egretBodyTex ? toon(0xffffff, { map: egretBodyTex }) : toon(0xfaf8f2);

    // 2. 52×28 平行传输水墨 S 颈放样躯干+脖颈+修长鹭头（绝对零竹节断层、零180°翻转！）
    const egretLoft = createSkinnedLoftBody(bodyRoot, egretMat, [
      { p: [0, 0.398, -0.245], rw: 0.012, rh: 0.010, flat: 0.0 },
      { p: [0, 0.418, -0.165], rw: 0.056, rh: 0.050, flat: 0.08 },
      { p: [0, 0.442, -0.025], rw: 0.086, rh: 0.088, flat: 0.14 },
      { p: [0, 0.468,  0.095], rw: 0.064, rh: 0.068, flat: 0.06 },
      { p: [0, 0.528,  0.148], rw: 0.032, rh: 0.033, flat: 0.0 },
      { p: [0, 0.608,  0.155], rw: 0.024, rh: 0.025, flat: 0.0 },
      { p: [0, 0.695,  0.146], rw: 0.022, rh: 0.023, flat: 0.0 },
      { p: [0, 0.772,  0.164], rw: 0.026, rh: 0.026, flat: 0.0 },
      { p: [0, 0.802,  0.188], rw: 0.035, rh: 0.033, flat: 0.0 },
      { p: [0, 0.796,  0.232], rw: 0.013, rh: 0.013, flat: 0.0 }
    ], 52, 28, 6, V(0, 1, 0), 0.85);
    const [eTailB, eBody, eN0, eN1, eN2, eN3] = egretLoft.bones;
    const [ebTail, ebBody, ebN0, ebN1, ebN2, ebN3] = egretLoft.bonePos;

    // 2b. 白鹭柔和尾羽
    const eTailAnchor = group(eTailB, 0, 0.402 - ebTail.y, -0.225 - ebTail.z);
    for (const [tx, ty, rx, ry, sx, sz] of [
      [ 0.000,  0.002, -0.14,  0.00, 0.034, 0.088],
      [-0.022,  0.000, -0.12, -0.18, 0.024, 0.072],
      [ 0.022,  0.000, -0.12,  0.18, 0.024, 0.072]
    ]) {
      const tf = ellipsoid(eTailAnchor, toon(0xfaf8f2), tx, ty, -0.035, sx, 0.009, sz, highResSphere);
      tf.rotation.set(rx, ry, 0);
    }

    // 3. 精准贴表嵌入的清晰金环鹭眼（移除外凸黄眼先球，零下巴穿模！）+ 深嵌修长尖喙 + 飘逸冠羽
    const headAnchor = group(eN3, 0, 0.800 - ebN3.y, 0.190 - ebN3.z);
    const egretBeak = createArticulatedBeak(headAnchor, { style: 'egret', len: 0.145, w: 0.021, h: 0.018, mat: toon(0xf0bd3a), tipMat: toon(0x2d2824) });
    // 深嵌到鹭头前部内部（z=0.022），正面与侧面完全严丝合缝！
    egretBeak.group.position.set(0, -0.004, 0.022);
    const egretEyes = [];
    const eSurfX = egretLoft.sampleSurfaceX(0.800 + 0.004, 0.190 + 0.012);
    for (const sx of [-1, 1]) {
      const eye = buildAnimeEye(headAnchor, 0xecc034, 0.0072, 0.0082, 0.0078);
      eye.group.position.set(sx * Math.max(0.015, eSurfX - 0.0032), 0.004, 0.012);
      eye.group.rotation.y = sx > 0 ? -0.22 : (Math.PI + 0.22);
      egretEyes.push(eye);
    }
    const plumes = [];
    for (let pi = 0; pi < 2; pi++) {
      const pg = group(headAnchor, (pi === 0 ? -0.006 : 0.006), 0.024, -0.020);
      const baseRx = -0.16 - pi * 0.12;
      pg.rotation.x = baseRx; pg.userData.baseRx = baseRx;
      const pGeo = createTaperedWhiskerGeo([[0, 0, 0], [0, 0.015, -0.058], [0, -0.006, -0.130]], 0.005, 10, 6);
      mesh(pGeo, toon(0xfaf8f2), pg, true, false);
      plumes.push(pg);
    }

    // 4. 双态无缝雪白羽翼：收拢态紧贴躯干的水滴合翼壳（绝不垂直插地！）+ 盘旋态 1.05m 3骨大羽翼
    const egretWingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#faf8f2'; ctx.fillRect(0, 0, w, h);
      const tipG = ctx.createLinearGradient(0, h * 0.55, 0, h);
      tipG.addColorStop(0, 'rgba(228,223,214,0)'); tipG.addColorStop(1, '#e0dbd0');
      ctx.fillStyle = tipG; ctx.fillRect(0, h * 0.55, w, h * 0.45);
      ctx.strokeStyle = 'rgba(176,170,160,0.44)'; ctx.lineWidth = 3;
      for (let x = 22; x < w; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, h * 0.18); ctx.quadraticCurveTo(x - 10, h * 0.60, x - 20, h * 0.98); ctx.stroke();
      }
    });
    const egretWingMat = egretWingTex ? toon(0xffffff, { map: egretWingTex }) : toon(0xfaf8f2);
    const egretTipMat = toon(0xeeeadf);
    const eWingL = createFeatheredWing(eBody, -1, {
      span: 0.48, chord: 0.165, thick: 0.018, sweepBack: 0.10, mat: egretWingMat, tipMat: egretTipMat,
      foldLen: 0.28, foldH: 0.100, foldThick: 0.014, foldDropY: 0.015,
      sampleSurfaceX: egretLoft.sampleSurfaceX, mountBodyPos: [0.076, 0.452, 0.036]
    });
    eWingL.root.position.set(-0.076, 0.452 - ebBody.y, 0.036 - ebBody.z);
    const eWingR = createFeatheredWing(eBody,  1, {
      span: 0.48, chord: 0.165, thick: 0.018, sweepBack: 0.10, mat: egretWingMat, tipMat: egretTipMat,
      foldLen: 0.28, foldH: 0.100, foldThick: 0.014, foldDropY: 0.015,
      sampleSurfaceX: egretLoft.sampleSurfaceX, mountBodyPos: [0.076, 0.452, 0.036]
    });
    eWingR.root.position.set( 0.076, 0.452 - ebBody.y, 0.036 - ebBody.z);

    // 5. 3 段修长反关节黑腿（大腿 -> 长胫 -> 独立脚踝 + 金黄三前趾一后趾细爪）
    const legDark = toon(0x282522), toeGold = toon(0xd9ab36);
    const eLegs = [];
    for (const sx of [-1, 1]) {
      const upper = group(eBody, sx * 0.036, 0.386 - ebBody.y, -0.012 - ebBody.z);
      ellipsoid(upper, toon(0xfaf8f2), 0, -0.006, 0, 0.019, 0.030, 0.021, highResSphere);
      cylinder(upper, legDark, [0, 0.035, 0], [0, -0.181, -0.025], 0.0095, 8);
      const lower = group(upper, 0, -0.175, -0.025);
      cylinder(lower, legDark, [0, 0, 0], [0, -0.195,  0.025], 0.0072, 8);
      const ankle = group(lower, 0, -0.195, 0.025);
      for (const [tx, tz] of [[-0.024, 0.044], [0, 0.056], [0.024, 0.044], [0, -0.032]]) {
        cylinder(ankle, toeGold, [0, 0, 0], [tx, -0.004, tz], 0.0042, 6);
      }
      const tip = new T.Object3D(); tip.position.set(0, -0.008, 0.01); ankle.add(tip);
      eLegs.push({ upper, lower, ankle, tip });
    }

    const updateAvian = createAvianSecondaryRig({ eyes: egretEyes, beak: egretBeak, plumes, seed: 73.5 });
    const agent = registerDynamicCollider('egret_river', BANK.x, BANK.z, 0.26);
    const egretLoopActions = ['stalk_walk', 'one_leg_rest', 'strike_peck'];
    const egretInteractActions = ['soar_circle'];
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const asymWing = (phase01, downFrac = 0.38) => {
      const f = ((phase01 % 1) + 1) % 1;
      if (f < downFrac) return -Math.cos((f / downFrac) * Math.PI);
      return Math.cos(((f - downFrac) / (1 - downFrac)) * Math.PI);
    };

    // —— 盘旋基架：在「起飞瞬间朝向」的坐标系里绕一整圈，落回原点 ——
    // 旧版把轨迹写死在世界上（位移永远先朝 +X），而起跳那一帧又把朝向硬写成轨迹切线，
    // 于是「不管朝哪站，起飞都会瞬间转身、每次都绕同一条固定轨道」。
    // 轨迹算法已下沉到公共内核 HK.Motion.createOrbit（有单测证明「任意朝向零甩头 + 落回原点」）。
    // 圈的大小/爬升高度来自场景清单：工坊绕 2m；主场景把 air.scale 调到 5~8 就是绕整张地图。
    const AIR = ctx.sceneMap.air;
    const AEG = AIR.egret;
    const airScale = () => AIR.scale || 1;
    let egretOrbit = HK.Motion.createOrbit({ radius: AEG.radius * airScale(), ease: 0.02 });
    /**
     * 盘旋需要的压坡度：按真实转弯几何算 —— bank = atan(v² / (r·g))。
     * 为什么不能写死 0.28 rad：圈一大，同样的 5.2s 就要飞得快得多，
     * 半径 4 倍时线速度也 4 倍，需要的坡度从 17° 变成 49°；写死就会出现「高速大圈却几乎不倾侧」的侧滑感。
     */
    const bankAngle = () => {
      const r = AEG.radius * airScale();
      const v = (Math.PI * 2 * r) / 5.2;         // 绕一圈 5.2s 的平均线速度
      return clamp(Math.atan((v * v) / (r * 9.8)), 0.10, 0.95);
    };
    const _orbitP = { x: 0, z: 0, theta: 0 };

    // ==========================================================================
    // 飞行姿态：**一张关键帧表**，而不是每段 if 各写一遍常数
    // --------------------------------------------------------------------------
    // 旧版把腿/颈/机身的姿态分散在 5 个阶段里各赋一次值，阶段边界两边没对齐，
    // 实测跳变：lower 0.686、n1 0.540、ankle 0.500、upper 0.383 rad —— 就是「腿一顿一顿」。
    // 现在所有姿态通道只此一份，关键帧全落在阶段边界上（0.058 / 0.105 / 0.36 / 0.70 / 0.946），
    // 段间用 smoothstep 插值，边界天然连续。加新动作只改这张表。
    // ==========================================================================
    const track = (u, pts) => {
      const n = pts.length;
      if (u <= pts[0][0]) return pts[0][1];
      if (u >= pts[n - 1][0]) return pts[n - 1][1];
      for (let i = 1; i < n; i++) {
        if (u <= pts[i][0]) {
          const a = pts[i - 1], b = pts[i];
          const k = smooth01((u - a[0]) / Math.max(1e-6, b[0] - a[0]));
          return a[1] + (b[1] - a[1]) * k;
        }
      }
      return pts[n - 1][1];
    };
    const POSE = {
      //          站立   蹲伏蓄力   蹬地伸腿   空中收腿   滑翔      伸腿待落   触地
      upper: [[0, 0], [0.058, 0.52], [0.105, -0.10], [0.30, 1.32], [0.70, 1.34], [0.946, -0.38], [1, 0]],
      lower: [[0, 0], [0.058, -0.95], [0.105, 0.06], [0.70, 0.05], [0.946, 0.22], [1, 0]],
      ankle: [[0, 0], [0.058, 0.10], [0.105, 0.38], [0.946, 0.15], [1, 0]],
      n0: [[0, 0], [0.058, -0.18], [0.105, -0.28], [0.36, -0.30], [0.946, 0.12], [1, 0]],
      n1: [[0, 0], [0.058, 0.25], [0.105, 0.54], [0.36, 0.56], [0.946, -0.10], [1, 0]],
      n2: [[0, 0], [0.105, -0.34], [0.36, -0.36], [0.946, 0.05], [1, 0]],
      n3: [[0, 0], [0.105, 0.10], [0.36, 0.12], [0.946, 0.0], [1, 0]],
      rx: [[0, 0], [0.058, 0.34], [0.105, -0.16], [0.16, 0.14], [0.70, 0.08], [0.946, -0.36], [1, 0]],
    };
    /** 起飞淡入的百分比长度：前 5% 的 u（约 0.26s）从当前站姿过渡到飞行第一帧 */
    const FADE_IN = 0.05;
    /** 压坡度包络：起飞阶段张开、触地前就摆平（落地时翅膀不能还侧着） */
    const bankEnv = (u) => smooth01(u / 0.18) * (1 - smooth01((u - 0.86) / 0.10));

    const st = {
      action: 'stalk_walk', lastAct: '', lastSeq: -1, clipT: 0,
      // 站滩点来自场景清单：白鹭本来是一只水鸟，池塘挪了它必须还在水边
      x: BANK.x, z: BANK.z, yaw: (Number.isFinite(BANK.yaw) ? BANK.yaw : -2.4), tx: BANK.x + 0.30, tz: BANK.z - 0.45,
      wpIdx: 0, timer: 4.5, flyT: -1, orbitSign: 1,
      strikeSplashed: false,
      // 「站着的机身高度」基准：脚掌刚好贴地时 bodyRoot 的局部 y。
      // 每帧在原地姿态分支里实测得到；起飞/落地全程都用它当零点，
      // 机身高度 = baseY + 蓄力/跃起偏移 + 空中高度，绝不会在起飞第一帧掉回 0。
      baseY: 0.31,
      pose: {
        bX: 0, bY: 0, bRx: 0, bRz: 0, n0x: 0, n1x: 0, n2x: 0, n3x: 0, n0y: 0, n1y: 0, n2y: 0,
        wFoldL: 1, wFoldR: 1, wFlapL: 0, wFlapR: 0, wWhipL: 0, wWhipR: 0,
        luL: 0, llL: 0, luR: 0, llR: 0
      }
    };
    // 巡逻路点：沿沙洲东缘与南缘实测无障碍浅滩/干滩点（永不踏入深水或穿大石）
    const wps = [
      [BANK.x, BANK.z],
      [0.85, -28.60],
      [-0.85, -28.35],
      [-1.40, -28.25]
    ];
    /**
     * 验收探针：把「这一帧真正写进骨骼的数值」记下来。
     * 用途：腿/颈/机身的连贯性是可测量的 —— 相邻两帧同一个通道的差值一大就是跳变。
     * 只读已写入的 rotation，不参与动画本身。
     */
    const snapPose = (wing) => {
      st.dbg = {
        upper: +eLegs[0].upper.rotation.x.toFixed(4),
        lower: +eLegs[0].lower.rotation.x.toFixed(4),
        ankle: +eLegs[0].ankle.rotation.x.toFixed(4),
        n0: +eN0.rotation.x.toFixed(4), n1: +eN1.rotation.x.toFixed(4),
        n2: +eN2.rotation.x.toFixed(4), n3: +eN3.rotation.x.toFixed(4),
        bodyRx: +bodyRoot.rotation.x.toFixed(4),
        bodyRz: +bodyRoot.rotation.z.toFixed(4),
        bodyY: +bodyRoot.position.y.toFixed(4),
      };
      // 翅膀是程序化扇动（不是关键帧），单独记一下，量「收放/扇动」有没有在阶段边界跳
      if (wing) { st.dbg.wFold = +Number(wing.wFold).toFixed(4); st.dbg.fl = +Number(wing.fl).toFixed(4); st.dbg.wh = +Number(wing.wh).toFixed(4); }
    };
    let lastT = 0;
    animators.push((t) => {
  // 地面上不允许残留起飞原点（残留时每帧把 st.x 拉回原地，外部推进全被抵消）
  // 只在**没有飞行在途**时清理起飞原点。
  // 旧判据看 st.action !== 'soar_circle' —— 但手动锁动作时 st.action 仍是自动模式遗留的那个，
  // 于是每帧都清掉 st.oX，飞行分支 mix(st.x, undefined) 直接写出 NaN，整只鹤从画面上消失。
  if (st.flyT < 0 && st.oX !== undefined) { st.oX = undefined; st.oZ = undefined; }
  // ═══════════════════════════════════════════════════════════════════════
  // 位置真相只有一份：碰撞代理 agent（runtime 每帧由 root 推导；玩家推挤走 nudge，
  // 也是真改这一个坐标）。旧版 st.x/st.z 与 agent 各写各的、谁最后写谁赢：常规行走从被钉死
  // 的 agent 出发，每帧算出同一个点 → 原地踏步；直写通道能把它带到水边，一回落常规通道
  // 又被拉回原点 → 瞬移。现在进帧先对齐，目的地只改目标点，任何分支都不许直接挪坐标。
  // ═══════════════════════════════════════════════════════════════════════
  // 代理被别处写脏（NaN/Infinity）时退到上一个有限位置，绝不让脏坐标进物种状态
  if (Number.isFinite(agent.x) && Number.isFinite(agent.z)) { st.x = agent.x; st.z = agent.z; }
  else if (!Number.isFinite(st.x) || !Number.isFinite(st.z)) { st.x = BANK.x; st.z = BANK.z; }
  if (!st._dbgInit) {
    st._dbgInit = true;
    window.__egretPeckNow = () => {
      const shorePts = [[-0.85, -28.35], [0.85, -28.60], [-1.40, -28.25], [0.75, -29.15]];
      let bx = shorePts[0][0], bz = shorePts[0][1], bl = 1e9;
      for (const [px, pz] of shorePts) {
        const dd = Math.hypot(px - st.x, pz - st.z);
        if (dd < bl) { bl = dd; bx = px; bz = pz; }
      }
      st.bankTrip = true; st.btx = bx; st.btz = bz; st.timer = 30; st._peckCd = 0;
      return { tx: +bx.toFixed(2), tz: +bz.toFixed(2), dist: +bl.toFixed(2) };
    };
    window.__egretDbg = () => ({ x: +st.x.toFixed(2), z: +st.z.toFixed(2), agx: +agent.x.toFixed(2), agz: +agent.z.toFixed(2), act: st.action, rr: st._rr, facing: st._facing, bank: !!st.bankTrip, bankTarget: !!st._bankTarget, dist: +(st._dist || 0).toFixed(2), gait: st._gait, block: st._block || null, timer: +(st.timer || 0).toFixed(1) });
  }
  st._gx = st.x; st._gz = st.z;
  st._avoid = false; st._bankTarget = false;
  {
    const _PA = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.pond) || null;
    const _ps = (typeof window.__fpState === 'function') ? window.__fpState() : null;
    if (_ps && _ps.active && !st.bankTrip) {
      const ax = st.x - _ps.x, az = st.z - _ps.z, ad = Math.hypot(ax, az);
      // 迟滞：进 2.4m 开始躲，退到 2.9m 才停 —— 否则会在 2.4m 的环上反复进出，看着像原地抽搐
      const _lim = st._avoiding ? 2.9 : 2.4;
      st._avoiding = ad < _lim;
      if (st._avoiding) {                   // 主动避让：全项目只有白鹤有
        const k = _lim / Math.max(1e-3, ad);
        st.tx = st.x + ax * k; st.tz = st.z + az * k;
        st._avoid = true;
        st.timer = Math.max(st.timer, 1.0);
        st.action = 'stalk_walk'; st.peckWant = false;   // 避让优先：低头啄水先掐掉，先走开
      }
    }
    if (st.bankTrip) {
      if (!_PA) st.bankTrip = false;
      else {
        // 真实水深梯度岸线判定：脚下为浅水/干岸(depth <= 0.24)且正前方 0.55m 有水(frontDepth > 0.08)即可刺水捕鱼
        const _egSurf = (ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY;
        const _egDepth = (typeof pondDepthAt === 'function') ? (_egSurf - pondDepthAt(st.x, st.z)) : 0;
        const _egFrontDepth = (typeof pondDepthAt === 'function')
          ? (_egSurf - pondDepthAt(st.x + Math.sin(st.yaw) * 0.55, st.z + Math.cos(st.yaw) * 0.55)) : 0.2;
        const rr = Math.hypot((st.x - _PA.cx) / _PA.swim.rx, (st.z - _PA.cz) / _PA.swim.rz);
        const dxp = _PA.cx - st.x, dzp = _PA.cz - st.z, dlp = Math.hypot(dxp, dzp) || 1;
        const facing = (Math.sin(st.yaw) * dxp + Math.cos(st.yaw) * dzp) / dlp;
        st._rr = rr; st._facing = facing;
        const _atRealShore = (_egDepth <= 0.24 && _egFrontDepth > 0.08) || (rr >= 0.98 && rr <= 1.30 && facing > 0.50);
        if ((st._peckCd || 0) <= 0 && _atRealShore) {
          st.bankTrip = false; st.peckWant = false;
          st.action = 'strike_peck'; st.timer = 3.4; st._pecked = (st._pecked || 0) + 1; st._peckCd = 9;
        } else if ((st._peckCd || 0) > 0) {
          st.bankTrip = false;                      // 啄水冷却中：别在岸边站桩，回去巡逻
        } else if (st.btx !== undefined) {
          st.tx = st.btx; st.tz = st.btz; st._bankTarget = true;
          if (st.action !== 'strike_peck') st.action = 'stalk_walk';
        }
      }
    }
  }
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === 'egret_river' && EnvState.lockedAction);
      // [v63] 白鹭夜晚强制进入单脚缩颈闭目栖息，杜绝夜晚四处走动捕鱼
      const isEgretNightRest = auto && EnvState.time === 'night' && st.flyT < 0;
      if (isEgretNightRest) {
        st.action = 'one_leg_rest';
        st.timer = 2.5;
        st.bankTrip = false;
        st.peckWant = false;
      }
      const act = isManual ? EnvState.lockedAction : st.action;
      if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
        st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
        st.strikeSplashed = false;
        if (act === 'soar_circle' && st.flyT < 0) st.flyT = 0;   // 已经在飞就别重开（重开会把圆心改到半空中 → 瞬移）
        if (act === 'strike_peck') st._peckCd = 9;               // 任何途径开啄都进冷却，否则它会在岸边一直低头
      }
      st.clipT += dt;
      const ct = st.clipT;

      // === 5. ⚡交互触发：下蹲起跳 -> 强振爬升 -> 缩颈展翼滑翔 -> 逆风刹翼轻落（5.2s）===
      if (st.flyT >= 0) {
        // 兜底：任何原因导致原点缺失/非有限值，都用当前站立点重建，绝不让 NaN 进坐标
        if (!Number.isFinite(st.oX) || !Number.isFinite(st.oZ)) { st.oX = Number.isFinite(st.x) ? st.x : BANK.x; st.oZ = Number.isFinite(st.z) ? st.z : BANK.z; }
        // 每次起飞交替左/右盘旋（只要切线在 θ=0 处等于当前朝向，两个方向都合法）
        if (st.flyT === 0) {
          st.orbitSign = -(st.orbitSign || 1);
          // 起跳要**斜着离开地面**：沿当前朝向先冲出去 launchFwd，盘旋的圆心也放在这个点上，
          // 于是「站在 A → 斜冲出去 → 绕一圈 → 落回 A' 」，落地不再弹回原坐标。
          const fwd = AEG.launchFwd * airScale();
          let candOX = st.x + Math.sin(st.yaw) * fwd;
          let candOZ = st.z + Math.cos(st.yaw) * fwd;
          // 落点安全校验：确保不落进深水(>0.30m)或大石/枯木内
          const _egSurf0 = (ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY;
          const _candBed0 = (typeof pondDepthAt === 'function') ? pondDepthAt(candOX, candOZ) : 0;
          const _candHit0 = (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built)
            ? HK.Collide.penetration({ x: candOX, z: candOZ, y: _candBed0 + 0.08, r: 0.30, h: 0.85 }) : false;
          if ((_egSurf0 - _candBed0) > 0.30 || _candHit0) {
            candOX = st.x; candOZ = st.z;
          }
          st.oX = candOX;
          st.oZ = candOZ;
          // 起飞第一帧的「站在那儿」的姿态：前 0.26s 从这里淡入飞行姿态，腿不会被第一帧拽走
          st.pre = {
            upper: eLegs[0].upper.rotation.x, lower: eLegs[0].lower.rotation.x, ankle: eLegs[0].ankle.rotation.x,
            n0: eN0.rotation.x, n1: eN1.rotation.x, n2: eN2.rotation.x, n3: eN3.rotation.x,
            bodyRx: bodyRoot.rotation.x,
          };
          // 圈大小可能被面板/URL 改过，起飞时按当前值重建轨迹表
          egretOrbit = HK.Motion.createOrbit({ radius: AEG.radius * airScale(), ease: 0.02 });
        }
        st.flyT += dt / 5.2;
        if (st.flyT >= 1) {
          // 收势：只清标志，不再把 bodyRoot 硬写成 (0,0,0)。
          // 旧代码在起飞的**第一帧**和收势帧都把 bodyRoot.position.y 清 0，
          // 而站立时 bodyRoot.y ≈ 0.31（腿长），于是机身瞬间往下掉 31cm 再起飞 —— 这就是「起飞瞬移」。
          st.flyT = -1;
          // 落点即新站立点：起飞时前冲了 launchFwd，落回来就在那儿，不能再弹回旧坐标
          if (st.oX !== undefined) { st.x = st.oX; st.z = st.oZ; }
          st.blendT = 0;   // 落地姿态过渡：0.30s 从飞行末帧淡到站姿（不然腿会跳 0.69 rad）
          // 朝向也要接住：飞行末帧朝向是「圆切线」，比 st.yaw 差最后那零点几弧度；
          // 站姿分支直接写 rotation.y = st.yaw，不接住就是落地那帧一甩（实测 0.28 rad）。
          st.yaw = egret.rotation.y;
          if (EnvState.lockedAction === 'soar_circle') EnvState.lockedAction = null;
        } else {
          const u = st.flyT;
          let bY = 0, bRx = 0, bRz = 0, n0x = 0, n1x = 0, n2x = 0, n3x = 0;
          let wFold = 0, fl = 0, wh = 0, lu = 0, ll = 0, ank = 0, beakO = 0;
          // 离地高度。要点：蹬地跃起那一下**必须**和滑翔段连续 ——
          // 原来跃起段把 0.22m 记在 bY 上、滑翔段 bY 归零改由 fy(env²) 接管，
          // 而 fy 在 fu=0 时是 0，于是 u=0.105 那一帧机身整整掉了 0.22m（用户看到的「起飞瞬移」）。
          // 现在跃起高度进 liftY，滑翔段 = fy + 0.22 的平滑衰减，接缝处两边都等于 0.22。
          let liftY = 0;
          const JUMP_H = AEG.launchUp * airScale();
          const osg = st.orbitSign || 1;

          if (u < 0.105) {
            // Phase 1 (0~0.55s): 明显屈膝下蹲蓄力 -> 展开 1.05m 大双翼 -> 蹬地跃起
            const pu = u / 0.105;
            if (pu < 0.55) {
              const c = smooth01(pu / 0.55);
              bY = -0.10 * c; bRx = 0.34 * c;
              wFold = mix(1.0, 0.0, c);
              fl = -0.58 * c; wh = -0.25 * c;
            } else {
              // 二次加速蹬离：到 u=0.105 时水平与垂直速度都处于峰值，绝不在半空刹停顿挫
              const tJ = clamp((pu - 0.55) / 0.45, 0, 1);
              const j = tJ * tJ;
              bY = -0.10 * (1 - tJ);
              liftY = JUMP_H * j;
              wFold = 0.0; fl = mix(-0.58, 0.52, tJ); wh = mix(-0.25, 0.30, tJ);
              beakO = Math.sin(tJ * Math.PI) * 0.28;
            }
            const jf = JUMP_H > 1e-6 ? liftY / JUMP_H : 0;
            egret.position.set(mix(st.x, st.oX, jf), 0, mix(st.z, st.oZ, jf));
            egret.rotation.y = st.yaw;
          } else {
            const fu = clamp((u - 0.105) / (0.946 - 0.105), 0, 1);
            const env = Math.sin(fu * Math.PI);
            const op = egretOrbit.point(fu, st.oX, st.oZ, st.yaw, osg, _orbitP);
            egret.position.set(op.x, 0, op.z);
            // fu=0 时斜率 +PI*rise - 2*JUMP_H > 0，与起跳峰值无缝衔接，全程顺滑爬升与缓降
            const decay = (1 - fu) * (1 - fu);
            liftY = env * AEG.rise * airScale() + JUMP_H * decay;
            // 朝向 = 圆轨迹切线；θ=0 与 θ=2π 处都恰好等于 st.yaw，
            // 所以起飞第一帧、落地最后一帧的朝向都和站立时完全一致（零甩头，任意朝向都成立）。
            egret.rotation.y = egretOrbit.tangentYaw(fu, st.yaw, osg);
            wFold = 0.0;
            wFold = 0.0;

            if (u < 0.36) {
              // Phase 2 (0.55~1.85s): 2.2Hz 沉稳强振爬升，双黑腿向后优雅拖直，经典“飞鹭缩颈”
              const bf = (ct - 0.55) * 2.2;
              fl = -asymWing(bf, 0.38) * 0.74 + 0.08;
              wh = -asymWing(bf - 0.15, 0.38) * 0.44;
            } else if (u < 0.70) {
              // Phase 3 (1.85~3.65s): 高空展翼滑翔（微上反角 +0.12 rad，机身自然内倾压坡度）
              const gu = (u - 0.36) / 0.34;
              fl = 0.12 + Math.sin(t * 2.2) * 0.04;
              wh = -0.05 + Math.cos(t * 2.2) * 0.03;
            } else {
              // Phase 4 (3.65~5.20s): 逆风上仰刹翼 2 拍 + 提前伸腿准备触地 + 屈膝缓冲合翼
              const luPhase = (u - 0.70) / 0.30;
              if (luPhase < 0.82) {
                const bf = luPhase * 2.4;
                fl = -asymWing(bf, 0.35) * 0.80 + 0.12;
                wh = -asymWing(bf - 0.15, 0.35) * 0.45;
              } else {
                // 触地瞬间轻微屈膝缓冲 + 优雅合翼
                const absU = (luPhase - 0.82) / 0.18;
                const kneeAbsorb = Math.sin(absU * Math.PI);
                egret.position.set(st.oX, 0, st.oZ);
                bY = -0.055 * kneeAbsorb;
                wFold = smooth01(absU);
                fl = 0.15 * (1 - absU); wh = 0;
              }
            }
          }

          // ===== 姿态统一从关键帧表取（唯一来源，边界连续）=====
          lu = track(u, POSE.upper); ll = track(u, POSE.lower); ank = track(u, POSE.ankle);
          n0x = track(u, POSE.n0); n1x = track(u, POSE.n1);
          n2x = track(u, POSE.n2); n3x = track(u, POSE.n3);
          bRx = track(u, POSE.rx);
          bRz = -bankAngle() * osg * bankEnv(u);
          // 起飞淡入：前 0.26s 从「起飞前的站姿」过渡到飞行姿态
          if (u < FADE_IN && st.pre) {
            const kIn = smooth01(u / FADE_IN);
            lu = mix(st.pre.upper, lu, kIn); ll = mix(st.pre.lower, ll, kIn);
            ank = mix(st.pre.ankle, ank, kIn); bRx = mix(st.pre.bodyRx, bRx, kIn);
            n0x = mix(st.pre.n0, n0x, kIn); n1x = mix(st.pre.n1, n1x, kIn);
            n2x = mix(st.pre.n2, n2x, kIn); n3x = mix(st.pre.n3, n3x, kIn);
          }

          // ===== 翅膀：阶段切换时 0.10s 交叉淡入 =====
          // fl/wh 是程序化扇动（不能做成关键帧），但四个阶段的公式各不相同：
          // 滑翔段 fl≈0.12，刹翼段 bf=0 时 asymWing 会给出极值 —— 实测边界单帧跳 0.762 rad（44°）。
          // 通则：**阶段号一变，就用上一帧真正画出去的值做 0.10s 交叉淡入**，不等价于「每段自己对齐」。
          const phaseNow = u < 0.105 ? 1 : u < 0.36 ? 2 : u < 0.70 ? 3 : u < 0.946 ? 4 : 5;
          if (phaseNow !== st.wPhase) {
            st.wPhase = phaseNow;
            st.wFrom = { fl: st.dbg && st.dbg.fl !== undefined ? st.dbg.fl : fl,
                         wh: st.dbg && st.dbg.wh !== undefined ? st.dbg.wh : wh };
            st.wBlend = 0;
          }
          if (st.wBlend === undefined || st.wBlend < 1) {
            st.wBlend = Math.min(1, (st.wBlend || 0) + dt / 0.22);
            const kw = smooth01(st.wBlend);
            fl = mix(st.wFrom.fl, fl, kw); wh = mix(st.wFrom.wh, wh, kw);
          }

          // 机身三轴：水平跟随身体姿态（st.pose.bX，注意此分支里 p 还没解构出来，不能写 p.*），
          // 竖直 = 站立基准 + 蓄力/跃起偏移 + 空中高度
          bodyRoot.position.set(st.pose.bX, st.baseY + bY + liftY, 0);
          bodyRoot.rotation.set(bRx, 0, bRz);
          eN0.rotation.set(n0x, 0, 0); eN1.rotation.set(n1x, 0, 0); eN2.rotation.set(n2x, 0, 0); eN3.rotation.set(n3x, 0, 0);
          eWingL.setWingPose(wFold,  fl,  wh);
          eWingR.setWingPose(wFold, -fl, -wh);
          eLegs[0].upper.rotation.x = lu; eLegs[0].lower.rotation.x = ll; eLegs[0].ankle.rotation.x = ank;
          eLegs[1].upper.rotation.x = lu; eLegs[1].lower.rotation.x = ll; eLegs[1].ankle.rotation.x = ank;
          // 降落/触地段实时脚尖贴地约束：严格对齐当前坐标的真实地形高（含池岸斜坡）
          if (u > 0.84) {
            const _landGnd = (typeof pondDepthAt === 'function') ? Math.max(ctx.poolY - 0.34, pondDepthAt(egret.position.x, egret.position.z)) : 0;
            egret.updateMatrixWorld(true);
            const _tv = (_tmpV_egret || (_tmpV_egret = new T.Vector3()));
            eLegs[0].tip.getWorldPosition(_tv); let minTipY = _tv.y;
            eLegs[1].tip.getWorldPosition(_tv); if (_tv.y < minTipY) minTipY = _tv.y;
            if (minTipY < _landGnd + 0.002) bodyRoot.position.y += (_landGnd + 0.002 - minTipY);
          }
          updateAvian(t, dt, { beakOpen: beakO, suppressSaccade: true });
          // 飞行期间必须同步「碰撞代理」：agent.x/z 是**第二份位置真相**（避障用的是它）。
          // 不同步的话落地第一帧 steerAndResolveMove 从起飞点算起，整只鸟会弹回起飞点 —— 实测 33.8cm。
          agent.x = egret.position.x; agent.z = egret.position.z;
          agent.ring.position.set(agent.x, 0.015, agent.z);
          snapPose({ wFold: wFold, fl: fl, wh: wh });
        }
        return;
      }

      let bX = 0, bY = 0, bRx = 0, bRz = 0, n0x = 0, n1x = 0, n2x = 0, n3x = 0, n0y = 0, n1y = 0, n2y = 0;
      let wFoldL = 1, wFoldR = 1, wFlapL = 0, wFlapR = 0, wWhipL = 0, wWhipR = 0;
      let luL = 0, llL = 0, luR = 0, llR = 0;
      let avMode = {};

      if (act === 'stalk_walk') {
        // === 1. 涉禽「头稳身进」高抬腿慢潜行 —— 走位**只有这一条**通道 ===
        const _spd = st._bankTarget ? 0.46 : (st._avoid ? 0.62 : 0.36);
        const dx = st.tx - st.x, dz = st.tz - st.z, dist = Math.hypot(dx, dz);
        st._dist = dist; st._dt = dt;
        if (dist < 0.22 && !st._avoid && !st._bankTarget) {
          const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
          st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
        }
        const _wx = st.tx - st.x, _wz = st.tz - st.z;
        const _moving = Math.hypot(_wx, _wz) > 0.04;
        st._gait = _moving ? 1 : 0;
        st._blocked = false;
        if (_moving) {
          let _tUseX = st.tx, _tUseZ = st.tz;
          st._avoidObsT = Math.max(0, (st._avoidObsT || 0) - dt);
          if (typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
            const _egY = (typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : 0;
            const _egHit = HK.Collide.penetration({ x: st.x + Math.sin(st.yaw) * 0.48, z: st.z + Math.cos(st.yaw) * 0.48, y: _egY, r: 0.24, h: 0.85 });
            if (_egHit && st._avoidObsT <= 0.05) {
              const _la = st.yaw + 0.85, _ra = st.yaw - 0.85;
              const _lh = HK.Collide.penetration({ x: st.x + Math.sin(_la) * 0.55, z: st.z + Math.cos(_la) * 0.55, y: _egY, r: 0.24, h: 0.85 });
              st._avoidObsSide = !_lh ? 1 : -1;
              st._avoidObsT = 0.60;
            }
          }
          if (st._avoidObsT > 0) {
            const _turn = st.yaw + (st._avoidObsSide || 1) * 0.85;
            _tUseX = st.x + Math.sin(_turn) * 1.1; _tUseZ = st.z + Math.cos(_turn) * 1.1;
          }
          const res = steerAndResolveMove(agent, _tUseX, _tUseZ, dt * _spd, dt, true);   // 涉禽：不受池塘禁区限制
          // 涉禽水深约束：若下一步踏入深度 > 0.36m 的深水区，原地平滑改换沙洲浅滩路点，绝不来回拉扯颤抖
          const _wSurf = (ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY;
          const _nxtBed = (typeof pondDepthAt === 'function') ? pondDepthAt(res.x, res.z) : _wSurf;
          if ((_wSurf - _nxtBed) > 0.36) {
            const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
            st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
            st._avoid = false; st._avoiding = false;
            res.x = st.x; res.z = st.z;
          }
          st.x = res.x; st.z = res.z;
          agent.x = res.x; agent.z = res.z;          // 代理即真相：本帧立刻写回，下一帧从它接着走
          if (agent.ring) agent.ring.position.set(res.x, 0.015, res.z);
          st.yaw = HK.Face.turnYaw(st.yaw, Math.atan2(_tUseX - st.x, _tUseZ - st.z), 3.6, dt);
          st._blocked = !!res.blocked;
          if (res.blocked && !st._bankTarget && !st._avoid) {
            const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
            st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
          }
        }
        const cycle = (ct / 1.35) % 1;
        const stepLeg = (ph) => {
          // 0~0.50: 优雅高抬膝前迈；0.50~1.0: 支撑蹬后
          if (ph < 0.50) {
            const u = ph / 0.50;
            const lift = Math.sin(u * Math.PI);
            return { u: mix(-0.28, 0.42, smooth01(u)), l: -0.82 * Math.pow(lift, 0.85) };
          }
          const u = (ph - 0.50) / 0.50;
          return { u: mix(0.42, -0.28, smooth01(u)), l: -0.06 * Math.sin(u * Math.PI) };
        };
        const legL = st._gait ? stepLeg(cycle) : { u: 0, l: -0.06 }, legR = st._gait ? stepLeg((cycle + 0.5) % 1) : { u: 0, l: -0.06 };
        luL = legL.u; llL = legL.l; luR = legR.u; llR = legR.l;
        // 核心“头稳身进”：每半步（0~0.65 颈部缓缓后缩抵消身体前移保头稳；0.65~1.0 落爪瞬间头前推锁定）
        const half = (cycle * 2) % 1;
        const holdThrust = half < 0.65 ? mix(0.16, -0.14, half / 0.65) : mix(-0.14, 0.16, smooth01((half - 0.65) / 0.35));
        n0x = 0.08 + holdThrust * 0.65;
        n1x = -0.10 - holdThrust * 0.95;
        n2x = 0.06 + holdThrust * 0.45;
        n3x = -holdThrust * 0.15;
        bRz = Math.sin(cycle * TAU) * 0.032;
        if (!st._gait) { n0x = 0; n1x = 0; n2x = 0; n3x = 0; bRz = 0; }
      } else if (act === 'one_leg_rest') {
        // === 2. 重心横移 -> 缓提单腿 -> 缩颈闭目休眠（6.0s）===
        const p1 = smooth01(clamp(ct / 0.65, 0, 1));           // Phase 1: 重心先移到左脚上方
        const p2 = smooth01(clamp((ct - 0.55) / 0.85, 0, 1));  // Phase 2: 右腿优雅折收腹下 + 深缩 S 颈
        const breathe = Math.sin(t * 2.2) * 0.008;
        bX = -0.032 * p1;
        bRz = -0.042 * p1;
        luL = 0; llL = 0;
        luR = 0.66 * p2; llR = -2.08 * p2;
        n0x = (-0.26 + breathe) * p2; n1x = (0.50 - breathe) * p2; n2x = -0.36 * p2; n3x = 0.14 * p2;
        avMode = { eye: p2 > 0.75 ? 'sleep' : 'open', suppressSaccade: p2 > 0.5 };
      } else if (act === 'strike_peck') {
        // === 3. 压低重心蓄力 -> 0.13s 闪电刺水 -> 仰头两次吞咽抖颈（3.4s）===
        const cyc = ct % 3.4;
        if (cyc < 1.25) {
          // Phase 1: 双腿微屈下蹲，S 颈像弹簧拉满蓄力，死盯目标零眨眼
          const p = smooth01(cyc / 1.15);
          bRx = 0.26 * p;
          luL = 0.24 * p; llL = -0.46 * p; luR = 0.24 * p; llR = -0.46 * p;
          n0x = -0.32 * p; n1x = 0.62 * p; n2x = -0.42 * p; n3x = 0.22 * p;
          avMode = { eye: 'open', suppressSaccade: true };
        } else if (cyc < 1.38) {
          // Phase 2: 0.13s 闪电爆发！4 节颈骨瞬间拉直向前下猛刺 + 水花
          const u = (cyc - 1.25) / 0.13;
          const jab = Math.sin(u * Math.PI * 0.5);
          if (!st.strikeSplashed && u > 0.55) {
            st.strikeSplashed = true;
            StudioVFX.spawnSplash(st.x + Math.sin(st.yaw) * 0.42, ctx.poolY, st.z + Math.cos(st.yaw) * 0.42, 6);
          }
          bRx = mix(0.26, 0.58, jab);
          luL = 0.26; llL = -0.50; luR = 0.26; llR = -0.50;
          n0x = mix(-0.32, 0.48, jab); n1x = mix(0.62, -0.06, jab); n2x = mix(-0.42, 0.10, jab); n3x = mix(0.22, 0.16, jab);
          avMode = { beakOpen: 0.28 * Math.sin(u * Math.PI), suppressSaccade: true };
        } else {
          // Phase 3: 迅速抽回昂首 + 2 次明显仰头吞咽抖动 + 站直恢复
          st.strikeSplashed = false;
          const u = (cyc - 1.38) / 2.02;
          const rec = smooth01(clamp(u / 0.22, 0, 1));
          const stand = smooth01(clamp((u - 0.55) / 0.45, 0, 1));
          const gulp = u > 0.20 && u < 0.72 ? Math.sin(((u - 0.20) / 0.52) * Math.PI * 4.0) : 0;
          bRx = mix(0.58, 0.0, rec);
          luL = 0.26 * (1 - stand); llL = -0.50 * (1 - stand); luR = 0.26 * (1 - stand); llR = -0.50 * (1 - stand);
          n0x = mix(0.48, -0.14, rec) * (1 - stand);
          n1x = mix(-0.06, 0.18, rec) * (1 - stand) + gulp * 0.06;
          n2x = mix(0.10, -0.10, rec) * (1 - stand);
          n3x = (-0.28 + gulp * 0.14) * (1 - stand);
          avMode = { eye: u > 0.25 && u < 0.80 ? 'happy' : 'open', beakOpen: Math.max(0, gulp) * 0.14, suppressSaccade: u < 0.70 };
        }

      }
      // 每帧校验（放在动作分支之外，act=strike_peck 时才会执行到）
if (st.action === 'strike_peck') {
  const _PD3 = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.pond) || null;
  let _ok3 = false;
  if (_PD3) {
    const _r3 = Math.hypot((st.x - _PD3.cx) / _PD3.swim.rx, (st.z - _PD3.cz) / _PD3.swim.rz);
    const _x3 = _PD3.cx - st.x, _z3 = _PD3.cz - st.z, _l3 = Math.hypot(_x3, _z3) || 1;
    const _d3 = (Math.sin(st.yaw) * _x3 + Math.cos(st.yaw) * _z3) / _l3;
    _ok3 = _r3 >= 0.96 && _r3 <= 1.34 && _d3 > 0.45;
  }
  if (!_ok3) { st.action = 'stalk_walk'; st.timer = 1.2; st.peckWant = false; if (st.btx !== undefined) st.bankTrip = true; }
}
if (auto) {
        st.timer -= dt;
        st._peckCd = Math.max(0, (st._peckCd || 0) - dt);
        if (st.timer <= 0) {
          // 「S 颈闪电刺水」只有在**站在河滩、且朝水面**时才许触发。
        // 以前纯随机：它可能背对池塘对着草地啄，看起来像在啃地面。
        const _PD = (typeof HKSceneMap !== 'undefined' && HKSceneMap.MAP && HKSceneMap.MAP.pond) || null;
        const canPeck = (function () {
          if (!_PD) return false;
          const r = Math.hypot((st.x - _PD.cx) / _PD.swim.rx, (st.z - _PD.cz) / _PD.swim.rz);
          if (r < 0.96 || r > 1.34) return false;                       // 必须站在河滩一圈内（岸线附近）
          const dx = _PD.cx - st.x, dz = _PD.cz - st.z, dl = Math.hypot(dx, dz) || 1;
          const fx = Math.sin(st.yaw), fz = Math.cos(st.yaw);           // 朝向 → 世界方向
          return (fx * dx + fz * dz) / dl > 0.55;                       // 面朝水面 ±57°
        })();
        const _pick = egretLoopActions[Math.floor(Math.random() * egretLoopActions.length)];
        if (_pick === 'strike_peck' && (!canPeck || (st._peckCd || 0) > 0)) {
          // 不满足条件时**不是**静默丢弃，而是把「最近的水边点」设成目的地走过去，
          // 到了岸带自动开啄 —— 白鹭本来就该站在河滩上。
          let bx = st.x, bz = st.z, bl = 1e9;
          for (let _i = 0; _i < 24; _i++) {
            const _a = (_i / 24) * Math.PI * 2;
            const _px = _PD.cx + Math.cos(_a) * _PD.swim.rx * 1.12;
            const _pz = _PD.cz + Math.sin(_a) * _PD.swim.rz * 1.12;
            const _dd = Math.hypot(_px - st.x, _pz - st.z);
            if (_dd < bl) { bl = _dd; bx = _px; bz = _pz; }
          }
          st.bankTrip = true; st.btx = bx; st.btz = bz; st.timer = 30;
          st.action = 'stalk_walk';
        } else { st.action = _pick; st.peckWant = false; }
          st.timer = st.action === 'one_leg_rest' ? 6.0 : st.action === 'strike_peck' ? 3.4 : (4.2 + Math.random() * 2.5);
        }
      }

      const av = updateAvian(t, dt, avMode);
      const al = Math.min(1, dt * 11.0), p = st.pose;
      p.bX = mix(p.bX, bX, al); p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al);
      p.n0x = mix(p.n0x, n0x, al); p.n1x = mix(p.n1x, n1x, al); p.n2x = mix(p.n2x, n2x, al); p.n3x = mix(p.n3x, n3x, al);
      p.n0y = mix(p.n0y, n0y, al); p.n1y = mix(p.n1y, n1y, al); p.n2y = mix(p.n2y, n2y, al);
      p.wFoldL = mix(p.wFoldL, wFoldL, al); p.wFoldR = mix(p.wFoldR, wFoldR, al);
      p.wFlapL = mix(p.wFlapL, wFlapL, al); p.wFlapR = mix(p.wFlapR, wFlapR, al);
      p.wWhipL = mix(p.wWhipL, wWhipL, al); p.wWhipR = mix(p.wWhipR, wWhipR, al);
      p.luL = mix(p.luL, luL, al); p.llL = mix(p.llL, llL, al);
      p.luR = mix(p.luR, luR, al); p.llR = mix(p.llR, llR, al);

      // 位移已在行走分支收口（st / agent / ring 同一帧写同一份坐标），这里不再二次覆盖。
      egret.position.set(st.x, 0, st.z); egret.rotation.y = st.yaw;
      bodyRoot.position.x = p.bX;
      bodyRoot.rotation.set(p.bRx, 0, p.bRz);
      // 落地姿态过渡：从「飞行最后一帧的姿态」0.30s 淡到站姿。
      // 不淡的话，落地那一帧腿会从 0 直接跳到站姿的 -0.686 rad（实测值），看上去就是腿抽一下。
      if (st.blendT !== undefined && st.blendT < 1) {
        st.blendT = Math.min(1, st.blendT + dt / 0.30);
        const kb = smooth01(st.blendT), q = st.dbg || {};
        p.luL = mix(q.upper || 0, p.luL, kb); p.luR = mix(q.upper || 0, p.luR, kb);
        p.llL = mix(q.lower || 0, p.llL, kb); p.llR = mix(q.lower || 0, p.llR, kb);
        p.bRx = mix(q.bodyRx || 0, p.bRx, kb);
        p.n0x = mix(q.n0 || 0, p.n0x, kb); p.n1x = mix(q.n1 || 0, p.n1x, kb);
        p.n2x = mix(q.n2 || 0, p.n2x, kb); p.n3x = mix(q.n3 || 0, p.n3x, kb);
      }
      eN0.rotation.set(p.n0x, p.n0y, 0);
      eN1.rotation.set(p.n1x, p.n1y, 0);
      eN2.rotation.set(p.n2x, p.n2y, 0);
      eN3.rotation.set(p.n3x, av.headYaw, av.headRoll);
      eWingL.setWingPose(p.wFoldL,  p.wFlapL,  p.wWhipL);
      eWingR.setWingPose(p.wFoldR, -p.wFlapR, -p.wWhipR);
      eLegs[0].upper.rotation.x = p.luL; eLegs[0].lower.rotation.x = p.llL;
      eLegs[1].upper.rotation.x = p.luR; eLegs[1].lower.rotation.x = p.llR;
      eLegs[0].ankle.rotation.x = -(p.bRx + p.luL + p.llL) * 0.95;
      eLegs[1].ankle.rotation.x = act === 'one_leg_rest' ? 0.55 : -(p.bRx + p.luR + p.llR) * 0.95;

      bodyRoot.position.y = 0;
      egret.updateMatrixWorld(true);
      const tmpV = (_tmpV_egret || (_tmpV_egret = new T.Vector3()));   // 每帧 new 会进 GC，复用同一个
      eLegs[0].tip.getWorldPosition(tmpV); let minY = tmpV.y;
      if (act !== 'one_leg_rest') { eLegs[1].tip.getWorldPosition(tmpV); if (tmpV.y < minY) minY = tmpV.y; }
      const _egGnd = (typeof pondDepthAt === 'function') ? Math.max(ctx.poolY - 0.34, pondDepthAt(st.x, st.z)) : 0;
      st.gndY = mix(st.gndY === undefined ? _egGnd : st.gndY, _egGnd, Math.min(1, dt * 14));
      bodyRoot.position.y = p.bY - minY + st.gndY + 0.002;
      // 记下「站立基准高度」（含当前岸坡高程），起飞/降落都从这儿衔接
      st.baseY = bodyRoot.position.y;
      snapPose();
    });
    return {
      id: 'egret_river', name: '湿地白鹭(流线翼型精模)',
      // 玩家推挤（runtime 的 nudge 契约）：真改坐标并做碰撞解析，绝不做「偏移叠在 root 上」
      // —— 那种偏移物种下一帧就把 root 重写回去，看上去就是推不动 / 一松手弹回去。
      nudge: (dx, dz) => {
        const rb = { x: st.x + dx, z: st.z + dz, hit: false, hits: [] };
        const ny = (typeof pondDepthAt === 'function') ? pondDepthAt(rb.x, rb.z) + 0.05 : 0.02;
        if (typeof HK !== 'undefined' && HK.Collide) HK.Collide.resolveCircle({ x: rb.x, z: rb.z, y: ny, r: agent.r, h: 1.0 }, rb);
        st.x = rb.x; st.z = rb.z; agent.x = rb.x; agent.z = rb.z;
        if (agent.ring) agent.ring.position.set(rb.x, 0.015, rb.z);
        return { x: rb.x, z: rb.z };
      },
      hitMembers: [{ obj: addHitSphere(bodyRoot, 0.42, 0, 0.14, 0), onHit: () => { if (st.flyT >= 0) return; st.flyT = 0; showToast('白鹭下蹲蓄力蹬地腾空，缩颈滑翔后逆风刹翼轻落！'); } }],
      loopActions: egretLoopActions, interactActions: egretInteractActions,
      actions: [...egretLoopActions, ...egretInteractActions],
      root: egret, camOffset: V(1.65, 1.32, 1.85),
      // 位移停滞看门狗：潜行途中被挡住就不再高抬腿走原地，改成单脚独立歇着并换点
      onStall: (state) => {
        if (state !== 'stalk_walk') return;
        st.action = 'one_leg_rest'; st.timer = 3.0;
        const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
        st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
      },
      getInfo: () => ({ state: st.flyT >= 0 ? 'soar_circle' : (EnvState.mode !== 'auto' && EnvState.activeId === 'egret_river' && EnvState.lockedAction ? EnvState.lockedAction : st.action), pos: [egret.position.x, egret.position.y, egret.position.z] }),
      // 验收探针：盘旋的起飞朝向/朝向连续性/是否落回原点
      probe: () => ({ flyT: +st.flyT.toFixed(4), yaw: +st.yaw.toFixed(4), rootYaw: +egret.rotation.y.toFixed(4),
        x: +egret.position.x.toFixed(4), z: +egret.position.z.toFixed(4), homeX: +st.x.toFixed(4), homeZ: +st.z.toFixed(4),
        dbg: st.dbg }),
      interact: () => { if (st.flyT >= 0) return; st.flyT = 0; showToast('白鹭下蹲蓄力蹬地腾空，缩颈滑翔后逆风刹翼轻落！'); }
    };
  }

  // === 共享高精麻雀工厂（40×26 平行传输放样 + 头部刚性权重 + 表面采样嵌眼 + 表面共形双态羽翼 + 紧凑腿根套）===

  return { createEgret };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __egret_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__egret_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/egret.js ========== */
/* ========== src/animals/sparrow-model.js ========== */
/* ============================================================================
 * shared/animals/sparrow-model.js —— 麻雀模型工厂（40×26 放样 + 表面采样嵌眼 + 双态羽翼 + 可收腿）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L10283–L10434（152 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require([], 'sparrow-model.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __sparrow_model_exports = (function (ctx) {
  function createSparrowModel(parent, cfg = {}) {
    const scale = cfg.scale || 1.0;
    const mRoot = group(parent, 0, 0, 0);
    mRoot.scale.setScalar(scale);
    // 坐姿抬高 1.8cm：躯干离电线更远，跗跖（小腿）才有可见长度。
    // 旧版躯干腹底只比电线顶面高 1.2cm，3.6cm 的腿上半截埋进肚子、下半截连脚趾一起埋进电线管，
    // 真正露在外面的不到 3mm —— 画面上就是「麻雀没有腿」。这里用一个独立父级承担基准高度，
    // 下面的 bodyRoot.position.y 仍然只负责呼吸/缩脖，两者不打架。
    const bodyLiftG = group(mRoot, 0, 0.018, 0);
    const bodyRoot = group(bodyLiftG, 0, 0, 0);

    // 1. 256×256 手绘日本树麻雀精细羽色贴图（栗褐头顶 + 奶白双颊黑腮斑 + 黑喉围兜 + 暖棕纵纹背羽 + 蓬松米白腹）
    const spBodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      // 蓬松暖米白胸腹基底
      ctx.fillStyle = cfg.bellyHex || '#eee3cc'; ctx.fillRect(0, 0, w, h);
      // 暖棕背部羽区（u 靠近 0 与 1）+ 柔和深褐纵纹
      const drawBack = (x0, x1, c0, c1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, c0); g.addColorStop(1, c1);
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), h * 0.25, Math.abs(x1 - x0), h * 0.72);
      };
      drawBack(0, w * 0.34, cfg.backHex || '#8d6a48', 'rgba(141,106,72,0)');
      drawBack(w, w * 0.66, cfg.backHex || '#8d6a48', 'rgba(141,106,72,0)');
      // 背部细腻深褐羽纹
      ctx.strokeStyle = 'rgba(66,46,30,0.42)'; ctx.lineWidth = 4;
      for (const sx of [0.06, 0.13, 0.20, 0.80, 0.87, 0.94]) {
        ctx.beginPath(); ctx.moveTo(w * sx, h * 0.32); ctx.lineTo(w * sx, h * 0.84); ctx.stroke();
      }
      // 头部区域（v > 0.64 -> 画布顶部 cy = 0..h*0.36）
      // 奶白双颊基底
      ctx.fillStyle = '#f6f0e4'; ctx.fillRect(0, h * 0.14, w, h * 0.20);
      // 栗褐头顶帽（覆盖背侧 u 靠近 0 与 1 及头顶前端）
      ctx.fillStyle = cfg.crownHex || '#7d4a2d';
      ctx.fillRect(0, 0, w * 0.30, h * 0.28);
      ctx.fillRect(w * 0.70, 0, w * 0.30, h * 0.28);
      ctx.fillRect(0, 0, w, h * 0.14);
      // 标志性黑色喉斑（围兜，位于腹面中线 u ≈ 0.50, cy ≈ 0.25..0.36）
      ctx.fillStyle = '#26201c';
      ctx.beginPath(); ctx.ellipse(w * 0.50, h * 0.30, w * 0.12, h * 0.055, 0, 0, Math.PI * 2); ctx.fill();
      // 标志性树麻雀椭圆黑腮斑（位于左右白颊中心 u ≈ 0.28 与 0.72）
      ctx.fillStyle = '#241e1a';
      ctx.beginPath(); ctx.ellipse(w * 0.29, h * 0.23, w * 0.055, h * 0.036, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.71, h * 0.23, w * 0.055, h * 0.036, 0, 0, Math.PI * 2); ctx.fill();
    });
    const bodyMat = spBodyTex ? toon(0xffffff, { map: spBodyTex }) : toon(0x8d6a48);

    // 2. 40×26 平行传输圆滚滚“日系肥啾”样条放样（4 骨 + rigidHeadFromU=0.62 头部 100% 刚性绑定！）
    const loft = createSkinnedLoftBody(bodyRoot, bodyMat, [
      { p: [0, 0.088, -0.105], rw: 0.010, rh: 0.009, flat: 0.0 },
      { p: [0, 0.082, -0.072], rw: 0.036, rh: 0.034, flat: 0.08 },
      { p: [0, 0.082, -0.010], rw: 0.064, rh: 0.062, flat: 0.14 },
      { p: [0, 0.096,  0.044], rw: 0.061, rh: 0.060, flat: 0.08 },
      { p: [0, 0.126,  0.064], rw: 0.053, rh: 0.052, flat: 0.0 },
      { p: [0, 0.152,  0.076], rw: 0.051, rh: 0.049, flat: 0.0 },
      { p: [0, 0.158,  0.094], rw: 0.038, rh: 0.036, flat: 0.0 },
      { p: [0, 0.154,  0.108], rw: 0.014, rh: 0.014, flat: 0.0 }
    ], 40, 26, 4, V(0, 1, 0), 0.62);
    const [bTail, bBody, bNeck, bHead] = loft.bones;
    const [pTail, pBody, pNeck, pHead] = loft.bonePos;

    // 2b. 立体三羽微叉雀尾（自然微翘，彻底告别生硬折纸片！）
    const tailAnchor = group(bTail, 0, 0.084 - pTail.y, -0.078 - pTail.z);
    const tailMat = toon(0x524234);
    for (const [tx, ry, sz] of [[-0.013, -0.14, 0.068], [0, 0, 0.062], [0.013, 0.14, 0.068]]) {
      const tf = ellipsoid(tailAnchor, tailMat, tx, 0.004, -0.048, 0.013, 0.0045, sz, highResSphere);
      tf.rotation.set(0.24, ry, 0);
    }

    // 3. 精准表面采样深嵌双层雀眼 + 深嵌短圆锥雀喙 + 可选主角蓬松呆毛
    const headAnchor = group(bHead, 0, 0.154 - pHead.y, 0.080 - pHead.z);
    const beak = createArticulatedBeak(headAnchor, { style: 'sparrow', len: 0.042, w: 0.024, h: 0.022, mat: toon(0x4a4038), tipMat: toon(0x28221e) });
    beak.group.position.set(0, -0.003, 0.024);
    const surfX = loft.sampleSurfaceX(0.154 + 0.006, 0.080 + 0.012);
    const eyes = [];
    for (const sx of [-1, 1]) {
      const eye = buildAnimeEye(headAnchor, 0x241a12, 0.0072, 0.0080, 0.0076);
      eye.group.position.set(sx * Math.max(0.024, surfX - 0.0028), 0.006, 0.012);
      eye.group.rotation.y = sx > 0 ? -0.24 : (Math.PI + 0.24);
      eyes.push(eye);
    }
    const plumes = [];
    if (cfg.hasAhoge) {
      for (let i = 0; i < 2; i++) {
        // 根部深埋栗色头骨内部（y=0.028），彻底杜绝呆毛悬空飘在头顶！
        const pg = group(headAnchor, (i === 0 ? -0.004 : 0.004), 0.028, -0.004);
        const baseRx = -0.14 - i * 0.16; pg.rotation.x = baseRx; pg.userData.baseRx = baseRx;
        const pGeo = createTaperedWhiskerGeo([[0, 0, 0], [0, 0.018, -0.006], [0, 0.032, -0.018], [0, 0.036, -0.036]], 0.0055, 10, 6);
        mesh(pGeo, toon(cfg.crownHex || 0x7d4a2d), pg, true, false);
        plumes.push(pg);
      }
    }

    // 4. 表面共形双态麻雀羽翼（收拢 360° 零缝贴体 + 4 片错落飞羽尖 + 展开 3 骨轻盈飞翼！）
    const spWingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#a27a52'); g.addColorStop(0.55, '#7c5a3c'); g.addColorStop(1, '#3e3024');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      // 树麻雀标志性柔美浅米白窄翼斑（带羽缘弧度，非生硬方块）
      ctx.strokeStyle = 'rgba(246,238,220,0.78)'; ctx.lineWidth = 10;
      ctx.beginPath(); ctx.moveTo(w * 0.22, h * 0.14); ctx.quadraticCurveTo(w * 0.28, h * 0.50, w * 0.20, h * 0.86); ctx.stroke();
      ctx.strokeStyle = 'rgba(46,34,24,0.38)'; ctx.lineWidth = 3;
      for (let x = 22; x < w; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, h * 0.12); ctx.quadraticCurveTo(x - 10, h * 0.58, x - 18, h * 0.96); ctx.stroke();
      }
    });
    const wingMat = spWingTex ? toon(0xffffff, { map: spWingTex }) : toon(0x7c5a3c);
    const tipMat = toon(0x3e3024);
    const wingL = createFeatheredWing(bBody, -1, {
      span: 0.175, chord: 0.088, thick: 0.011, sweepBack: 0.036, mat: wingMat, tipMat,
      foldLen: 0.128, foldH: 0.068, foldThick: 0.011, foldDropY: 0.010,
      tuckTipsInward: true, sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.056, 0.092, 0.022]
    });
    wingL.root.position.set(-0.056, 0.092 - pBody.y, 0.022 - pBody.z);
    const wingR = createFeatheredWing(bBody,  1, {
      span: 0.175, chord: 0.088, thick: 0.011, sweepBack: 0.036, mat: wingMat, tipMat,
      foldLen: 0.128, foldH: 0.068, foldThick: 0.011, foldDropY: 0.010,
      tuckTipsInward: true, sampleSurfaceX: loft.sampleSurfaceX, mountBodyPos: [0.056, 0.092, 0.022]
    });
    wingR.root.position.set( 0.056, 0.092 - pBody.y, 0.022 - pBody.z);

    // 5. 紧凑米白羽绒腿根套 + 细跗跖 + 抓线三前趾一后趾细爪
    //    跗跖从 3.6cm 加到 4.5cm、半径 4.2mm -> 5.0mm：配合上面的 1.8cm 坐姿抬高，
    //    肚子到电线之间露出约 3cm 的腿，4 根脚趾落在电线顶面上（原来是扎进管子里）。
    const legMat = toon(0xb88664), cuffMat = toon(cfg.bellyHex || 0xeee3cc);
    const feetGroup = group(bBody, 0, 0.038 - pBody.y, 0.005 - pBody.z);
    const legRigs = [];
    for (const sx of [-1, 1]) {
      const hip = group(feetGroup, sx * 0.024, 0, 0);
      ellipsoid(hip, cuffMat, 0, 0.006, 0, 0.013, 0.016, 0.013, highResSphere);
      cylinder(hip, legMat, [0, 0.022, 0], [0, -0.045, 0.004], 0.0050, 6);
      const ank = group(hip, 0, -0.045, 0.004);
      // 抓握姿态：三根前趾张开扣住电线，一根后趾反向收紧 —— 趾端都在电线顶面上方 2mm 内
      for (const [tx, ty, tz] of [[-0.013, -0.004, 0.021], [0, -0.005, 0.026], [0.013, -0.004, 0.021], [0, -0.004, -0.018]]) {
        cylinder(ank, legMat, [0, 0, 0], [tx, ty, tz], 0.0028, 5);
      }
      legRigs.push({ hip, ank });
    }
    // 收腿：不是「瞬间隐藏」，而是像真鸟一样把腿向后上折到腹下（k=0 展开抓线，k=1 完全收拢）
    const setLegTuck = (k) => {
      const t = clamp(k, 0, 1);
      for (const lg of legRigs) {
        lg.hip.rotation.x = 1.45 * t;     // 整条腿向后上翻
        lg.ank.rotation.x = -1.05 * t;    // 跗跖反折，贴住腹部
        lg.hip.rotation.z = 0;
      }
    };

    const updateAvian = createAvianSecondaryRig({ eyes, beak, plumes, seed: cfg.seed || 21.5 });
    return { mRoot, bodyRoot, bTail, bBody, bNeck, bHead, tailAnchor, wingL, wingR, feetGroup, legRigs, setLegTuck, plumes, updateAvian };
  }

  // F. v2.6 高精木桩翠鸟（40×26 平行传输放样 + 翡翠青蓝星斑羽贴图 + 表面共形双态羽翼 + 深嵌长剑喙）

  return { createSparrowModel };
})(HKAnimalCtx.data);
Object.assign(globalThis, __sparrow_model_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__sparrow_model_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/sparrow-model.js ========== */
/* ========== src/animals/kingfisher.js ========== */
/* ============================================================================
 * shared/animals/kingfisher.js —— 翠鸟工厂（扎水潜捕/悬停观察/惊飞落线）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L10435–L10880（446 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","poolY","scene","EnvState","animators","StudioVFX","showToast","createDeparture","isHarshWeather"], 'kingfisher.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
// 可变标量按次读取：poolY（装载期快照会读到旧值）
var __kingfisher_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, createDeparture, isHarshWeather) {
  function createKingfisher() {
    // 栖木位置来自场景清单（ctx.anchor）：池塘一挪，木桩和鸟一起走
  const PERCH = ctx.anchor('pond.perch', 'kingfisher.js');
  const SPLASH_AT = ctx.anchor('pond.splash', 'kingfisher.js');
  // 水下掉头半径：0.12m ≈ 半个体长。破水时体轴已经朝木桩，不需要任何「一帧翻 180°」。
  const KF_TURN_R = 0.14;
  const _kfDx = SPLASH_AT.x - PERCH.x, _kfDz = SPLASH_AT.z - PERCH.z;
  const _kfLen = Math.hypot(_kfDx, _kfDz) || 1;
  const _kfFwdX = _kfDx / _kfLen, _kfFwdZ = _kfDz / _kfLen;
  const _kfPerpX = -_kfFwdZ, _kfPerpZ = _kfFwdX;
  const EXIT_X = SPLASH_AT.x + _kfPerpX * KF_TURN_R * 2, EXIT_Z = SPLASH_AT.z + _kfPerpZ * KF_TURN_R * 2;
  const root = group(ctx.animalRoot, PERCH.x, PERCH.y, PERCH.z, 'kingfisher_post');
  root.rotation.order = 'YXZ';
    const bodyRoot = group(root, 0, 0, 0);

    // 1. 256×256 手绘翡翠翠鸟羽毛贴图（高饱和青蓝头背带浅青星斑 + 暖栗橙胸腹颊斑 + 纯白喉月牙）
    const kfBodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      // 暖栗橙胸腹基底
      const bellyG = ctx.createLinearGradient(0, h * 0.30, 0, h * 0.90);
      bellyG.addColorStop(0, '#e68436'); bellyG.addColorStop(1, '#cf6a24');
      ctx.fillStyle = bellyG; ctx.fillRect(0, 0, w, h);
      // 翡翠青蓝背脊与侧肩（u 靠近 0 与 1）
      const drawBack = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#127a92'); g.addColorStop(0.75, '#1ea0b6'); g.addColorStop(1, 'rgba(30,160,182,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), h * 0.24, Math.abs(x1 - x0), h * 0.74);
      };
      drawBack(0, w * 0.36); drawBack(w, w * 0.64);
      // 翠鸟头顶翡翠青蓝 + 细碎浅青星斑
      ctx.fillStyle = '#147f98'; ctx.fillRect(0, 0, w, h * 0.26);
      ctx.fillStyle = 'rgba(104,228,242,0.55)';
      for (let x = 10; x < w; x += 18) {
        for (let y = 10; y < h * 0.23; y += 14) {
          ctx.fillRect(x + (y % 7), y, 5, 3);
        }
      }
      // 标志性暖橙耳羽颊斑 + 纯白喉月牙斑
      ctx.fillStyle = '#f8f5ee';
      ctx.beginPath(); ctx.ellipse(w * 0.50, h * 0.26, w * 0.16, h * 0.06, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e07a30';
      ctx.beginPath(); ctx.ellipse(w * 0.30, h * 0.22, w * 0.08, h * 0.045, 0, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(w * 0.70, h * 0.22, w * 0.08, h * 0.045, 0, 0, Math.PI * 2); ctx.fill();
    });
    const kfMat = kfBodyTex ? toon(0xffffff, { map: kfBodyTex }) : toon(0x1688a2);

    // 2. 40×26 平行传输大头短身翠鸟放样（rigidHeadFromU=0.64 头部 100% 刚性绑定！）
    const kfLoft = createSkinnedLoftBody(bodyRoot, kfMat, [
      { p: [0, 0.072, -0.095], rw: 0.010, rh: 0.009, flat: 0.0 },
      { p: [0, 0.074, -0.062], rw: 0.040, rh: 0.038, flat: 0.08 },
      { p: [0, 0.082, -0.006], rw: 0.064, rh: 0.064, flat: 0.14 },
      { p: [0, 0.098,  0.046], rw: 0.060, rh: 0.059, flat: 0.06 },
      { p: [0, 0.130,  0.068], rw: 0.054, rh: 0.053, flat: 0.0 },
      { p: [0, 0.156,  0.078], rw: 0.052, rh: 0.050, flat: 0.0 },
      { p: [0, 0.160,  0.098], rw: 0.039, rh: 0.037, flat: 0.0 },
      { p: [0, 0.156,  0.114], rw: 0.015, rh: 0.015, flat: 0.0 }
    ], 40, 26, 4, V(0, 1, 0), 0.64);
    const [kTail, kBody, kNeck, kHead] = kfLoft.bones;
    const [kpTail, kpBody, kpNeck, kpHead] = kfLoft.bonePos;

    // 2b. 短小翠蓝扇尾
    const tailAnchor = group(kTail, 0, 0.074 - kpTail.y, -0.074 - kpTail.z);
    for (const [tx, ry] of [[-0.010, -0.12], [0, 0], [0.010, 0.12]]) {
      const tf = ellipsoid(tailAnchor, toon(0x136e86), tx, 0.002, -0.032, 0.012, 0.005, 0.042, highResSphere);
      tf.rotation.set(0.14, ry, 0);
    }

    // 3. 深嵌长剑喙 + 表面采样贴表双层翠鸟眼
    const headAnchor = group(kHead, 0, 0.158 - kpHead.y, 0.082 - kpHead.z);
    const kfBeak = createArticulatedBeak(headAnchor, { style: 'egret', len: 0.108, w: 0.022, h: 0.020, mat: toon(0x282422), tipMat: toon(0x181514) });
    kfBeak.group.position.set(0, -0.002, 0.024);
    // 捕猎战利品挂点（尖喙前端：70% 概率叼起挣扎银白小鱼或鲜活橙红小虾！）
    const preyHolder = group(kfBeak.group, 0, -0.002, 0.090);
    preyHolder.visible = false;
    const fishPrey = group(preyHolder, 0, 0, 0);
    ellipsoid(fishPrey, toon(0xdbe6ee), 0, 0, 0, 0.036, 0.011, 0.008, highResSphere);
    ellipsoid(fishPrey, toon(0x52768e), 0, 0.005, 0, 0.032, 0.006, 0.006, highResSphere);
    const fishPreyTail = group(fishPrey, -0.032, 0, 0);
    ellipsoid(fishPreyTail, toon(0xc2d4e0), -0.010, 0, 0, 0.014, 0.012, 0.003, highResSphere);
    const shrimpPrey = group(preyHolder, 0, 0, 0);
    const shGeo = createTaperedWhiskerGeo([[0, 0.006, 0], [0.016, 0.002, 0.004], [0.026, -0.012, 0.002], [0.018, -0.024, 0]], 0.007, 10, 6);
    mesh(shGeo, toon(0xf06e42), shrimpPrey, true, false);
    shrimpPrey.visible = false;
    const kfSurfX = kfLoft.sampleSurfaceX(0.158 + 0.006, 0.082 + 0.014);
    const kfEyes = [];
    for (const sx of [-1, 1]) {
      const eye = buildAnimeEye(headAnchor, 0x221810, 0.0074, 0.0082, 0.0078);
      eye.group.position.set(sx * Math.max(0.024, kfSurfX - 0.0028), 0.006, 0.014);
      eye.group.rotation.y = sx > 0 ? -0.24 : (Math.PI + 0.24);
      kfEyes.push(eye);
    }

    // 4. 表面共形翡翠青蓝双态羽翼（收拢 360° 贴体零缝 + 4 片深青飞羽尖 + 展开 3 骨悬停快翼！）
    const kfWingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#1da2b8'); g.addColorStop(0.55, '#13778e'); g.addColorStop(1, '#0c485a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(116,234,248,0.48)';
      for (let x = 22; x < w * 0.65; x += 22) {
        for (let y = 26; y < h * 0.78; y += 26) {
          ctx.beginPath(); ctx.arc(x, y, 4.2, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.strokeStyle = 'rgba(10,48,60,0.40)'; ctx.lineWidth = 3;
      for (let x = 22; x < w; x += 20) {
        ctx.beginPath(); ctx.moveTo(x, h * 0.14); ctx.quadraticCurveTo(x - 10, h * 0.56, x - 18, h * 0.96); ctx.stroke();
      }
    });
    const kfWingMat = kfWingTex ? toon(0xffffff, { map: kfWingTex }) : toon(0x13778e);
    const kfWingL = createFeatheredWing(kBody, -1, {
      span: 0.185, chord: 0.090, thick: 0.012, sweepBack: 0.04, mat: kfWingMat, tipMat: toon(0x0d4c5e),
      foldLen: 0.126, foldH: 0.068, foldThick: 0.012, foldDropY: 0.009,
      tuckTipsInward: true, sampleSurfaceX: kfLoft.sampleSurfaceX, mountBodyPos: [0.056, 0.090, 0.022]
    });
    kfWingL.root.position.set(-0.056, 0.090 - kpBody.y, 0.022 - kpBody.z);
    const kfWingR = createFeatheredWing(kBody,  1, {
      span: 0.185, chord: 0.090, thick: 0.012, sweepBack: 0.04, mat: kfWingMat, tipMat: toon(0x0d4c5e),
      foldLen: 0.126, foldH: 0.068, foldThick: 0.012, foldDropY: 0.009,
      tuckTipsInward: true, sampleSurfaceX: kfLoft.sampleSurfaceX, mountBodyPos: [0.056, 0.090, 0.022]
    });
    kfWingR.root.position.set( 0.056, 0.090 - kpBody.y, 0.022 - kpBody.z);

    // 5. 紧凑暖橙羽绒腿根套 + 珊瑚红小爪紧扣木桩
    const kfLegMat = toon(0xe0583c), kfCuffMat = toon(0xd8722a);
    for (const sx of [-1, 1]) {
      const hip = group(kBody, sx * 0.024, 0.036 - kpBody.y, 0.004 - kpBody.z);
      ellipsoid(hip, kfCuffMat, 0, 0.008, 0, 0.012, 0.014, 0.012, highResSphere);
      cylinder(hip, kfLegMat, [0, 0.022, 0], [0, -0.036, 0.004], 0.0044, 6);
      const ank = group(hip, 0, -0.036, 0.004);
      for (const [tx, tz] of [[-0.011, 0.018], [0, 0.022], [0.011, 0.018], [0, -0.015]]) {
        cylinder(ank, kfLegMat, [0, 0, 0], [tx, -0.003, tz], 0.0025, 5);
      }
    }

    const updateAvian = createAvianSecondaryRig({ eyes: kfEyes, beak: kfBeak, seed: 19.4 });
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const asymWing = (ph, downFrac = 0.35) => {
      const f = ((ph % 1) + 1) % 1;
      return f < downFrac ? -Math.cos((f / downFrac) * Math.PI) : Math.cos(((f - downFrac) / (1 - downFrac)) * Math.PI);
    };
    const st = {
      action: 'perch_bob', lastAct: '', lastSeq: -1, clipT: 0, timer: 3.6, diveT: -1, diveSplashed: false, subSplashed: false,
      preyType: 'none', preyRolled: false,
      bobCd: 2.0, bobT: -1,
      pose: { bY: 0, bRx: 0, bRz: 0, hRx: 0, hRy: 0, hRz: 0, tRx: 0, wFold: 1, wFlap: 0, wWhip: 0 }
    };
    const homePos = V(PERCH.x, PERCH.y, PERCH.z);
    const HOME_YAW = HK.Face.yawForDir(_kfFwdX, _kfFwdZ, 'z');   // 停在木桩上时严格面朝前方捕鱼河面
    // —— 姿态朝向状态：以前这里是 root.rotation.set(-0.22, 2.2, 0) 写死一个角度，
    //    离开木桩时朝 2.2，等它飞回来/去悬停/扎水时朝向还停在 2.2，而实际位移是 +Z，
    //    于是整段飞行都是**倒着飞**。现在改为每帧按真实位移派生 yaw/pitch/roll。
    let kfYaw = HOME_YAW, kfPitch = 0, kfRoll = 0;
    const kfAway = createDeparture({ dx: 3.8, dy: 2.2, dz: -2.8, outRate: 1.8, inRate: 1.8 });
    const KF_AWAY_YAW = HK.Face.yawForDir(3.8, -2.8, 'z');   // 离桩方向
    const KF_BACK_YAW = HK.Face.yawForDir(-3.8, 2.8, 'z');   // 回桩方向
    let kfPrevX = homePos.x, kfPrevY = homePos.y, kfPrevZ = homePos.z;
    /**
     * 转向 + 返回「对齐度」。
     * 对齐度 = cos(目标朝向 - 当前朝向)，夹到 0..1；调用方用它当**位移闸门**：
     * 没转过来（>90°）就一步都不往前挪，所以「前向 × 真实位移」的点积恒 ≥ 0，
     * 从构造上就不可能再出现倒着飞。
     */
    const kfSteer = (dt, targetYaw, rate) => {
      const before = kfYaw;
      kfYaw = HK.Face.turnYaw(kfYaw, targetYaw, (rate || 9.0), dt);
      const turnRate = HK.Face.wrapAngle(kfYaw - before) / Math.max(dt, 1e-4);
      kfRoll = mix(kfRoll, clamp(-turnRate * 0.20, -0.42, 0.42), Math.min(1, dt * 7));
      return Math.max(0, Math.cos(HK.Face.wrapAngle(targetYaw - kfYaw)));
    };
    const kfPose = (dt, settled) => {
      const vy = root.position.y - kfPrevY;
      const vx = root.position.x - kfPrevX, vz = root.position.z - kfPrevZ;
      kfPrevX = root.position.x; kfPrevY = root.position.y; kfPrevZ = root.position.z;
      const hspd = Math.hypot(vx, vz) / Math.max(dt, 1e-4);
      const inDivePitch = (st.diveT >= 0 && st.diveT < 1.58);
      if (settled || hspd <= 0.06 || inDivePitch) kfPitch = mix(kfPitch, 0, Math.min(1, dt * 7));
      else kfPitch = mix(kfPitch, clamp(-Math.atan2(vy, Math.max(hspd, 0.06)) * 0.45, -0.42, 0.42), Math.min(1, dt * 7));
      root.rotation.set(kfPitch, kfYaw, kfRoll, 'YXZ');
    };
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === 'kingfisher_post' && EnvState.lockedAction);
      const kfGoodWeather = !isHarshWeather() && EnvState.time !== 'night';
      const wantAway = (auto && !kfGoodWeather && st.diveT < 0);
      // 离场/回场：先把身子转向出口方向（闸门），转过来才加速飞出去 / 飞回来
      const depActive = wantAway || kfAway.k > 0.02;
      const gate = depActive ? kfSteer(dt, wantAway ? KF_AWAY_YAW : KF_BACK_YAW, 9.0) : 1;
      const awayK = kfAway.update(dt, wantAway, gate);
      root.visible = kfAway.visible();
      if (awayK > 0.04 && !isManual) {
        const [ox, oy, oz] = kfAway.offset(awayK);
        root.position.set(homePos.x + ox, homePos.y + oy, homePos.z + oz);
        kfPose(dt, false);
        const fl = asymWing(t * 9.5, 0.36);
        kfWingL.setWingPose(0,  fl * 0.85,  fl * 0.24);
        kfWingR.setWingPose(0, -fl * 0.85, -fl * 0.24);
        return;
      }
      const act = st.diveT >= 0 ? 'arrow_dive' : (isManual ? EnvState.lockedAction : st.action);
      if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
        st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
        st.clipFrom = root.position.clone();   // 记住「上一段结束在哪」，本段开头从这儿过渡过去
        st.diveSplashed = false; st.subSplashed = false; st.preyRolled = false; st.preyType = 'none';
        preyHolder.visible = false;
        if (act === 'arrow_dive' && st.diveT < 0) st.diveT = 0;
      }
      st.clipT += dt;
      const ct = st.clipT;

      let bY = 0, bRx = 0, bRz = 0, hRx = 0, hRy = 0, hRz = 0, tRx = 0, wFold = 1, wFlap = 0, wWhip = 0;
      let avMode = {};

      if (act === 'arrow_dive') {
        // === 4. ⚡箭影扎水潜捕（4.80s：瞄准 -> 箭影入水 -> 潜游0.65s -> 70%概率叼起3D鱼虾破水返桩 -> 摔打吞食！）===
        st.diveT = ct;
        if (ct >= 4.80) {
          st.diveT = -1; root.position.copy(homePos); preyHolder.visible = false;
          if (EnvState.lockedAction === 'arrow_dive') EnvState.lockedAction = null;
          if (auto) st.action = 'perch_bob';
        } else if (ct < 0.45) {
          const u = smooth01(ct / 0.45);
          root.position.copy(homePos); preyHolder.visible = false;
          bY = -0.022 * u; bRx = 0.44 * u; hRx = -0.20 * u; tRx = 0.22 * u;
          avMode = { eye: 'open', suppressSaccade: true };
        } else if (ct < 0.90) {
          const u = (ct - 0.45) / 0.45;
          root.position.set(mix(homePos.x, SPLASH_AT.x, u), mix(homePos.y, ctx.poolY - 0.14, u * u), mix(homePos.z, SPLASH_AT.z, u));
          wFold = u < 0.22 ? 0.0 : 0.80;
          if (u < 0.22) wFlap = -0.75 * Math.sin((u / 0.22) * Math.PI);
          bRx = mix(0.44, 1.12, smooth01(u));
          if (!st.diveSplashed && u > 0.78) { st.diveSplashed = true; StudioVFX.spawnSplash(SPLASH_AT.x, ctx.poolY, SPLASH_AT.z, 16); }
          avMode = { suppressSaccade: true };
        } else if (ct < 1.55) {
          // 水下潜捕追击 0.65s（可见水面持续溅起细碎水花，绝不碰到水面就弹回！）
          // **在水下画一个半圆把朝向掉过来**：破水时体轴已经是「朝木桩」，
          // 于是不需要一帧硬翻 180°（旧版靠 `>2.6rad 直接赋值` 藏在水花里 —— 那正是看到的甩头）。
          // 半径 0.12m ≈ 半个体长，真实翠鸟出水就是这么拧过来的。
          // 基准高度用 poolY-0.14（与上一段终点一致），否则 0.90 处会一帧下沉 2cm。
          const u = (ct - 0.90) / 0.65;
          const ang = u * Math.PI;
          root.position.set(
            SPLASH_AT.x + _kfPerpX * KF_TURN_R * (1 - Math.cos(ang)) + _kfFwdX * KF_TURN_R * Math.sin(ang),
            ctx.poolY - 0.14 + Math.sin(ang) * 0.04,
            SPLASH_AT.z + _kfPerpZ * KF_TURN_R * (1 - Math.cos(ang)) + _kfFwdZ * KF_TURN_R * Math.sin(ang)
          );
          bRx = mix(0.85, -0.45, smooth01(u));
          wFold = 0.75;
          if (!st.subSplashed && u > 0.45) { st.subSplashed = true; StudioVFX.spawnSplash(SPLASH_AT.x + 0.07, ctx.poolY, SPLASH_AT.z + 0.10, 8); }
          avMode = { suppressSaccade: true };
        } else if (ct < 2.65) {
          // 破水而出：70% 概率成功叼起 3D 银白小鱼或橙红小虾返桩！
          if (!st.preyRolled) {
            st.preyRolled = true;
            StudioVFX.spawnSplash(SPLASH_AT.x + 0.03, ctx.poolY, SPLASH_AT.z + 0.14, 12);
            const r = Math.random();
            if (r < 0.45) {
              st.preyType = 'fish'; preyHolder.visible = true; fishPrey.visible = true; shrimpPrey.visible = false;
              preyHolder.scale.setScalar(1.0);
              showToast('🐟 捕猎成功！翠鸟破水而出，尖喙稳稳叼着一条挣扎的银白小鱼飞回木桩！');
            } else if (r < 0.78) {
              st.preyType = 'shrimp'; preyHolder.visible = true; fishPrey.visible = false; shrimpPrey.visible = true;
              preyHolder.scale.setScalar(1.0);
              showToast('🦐 捕猎成功！翠鸟破水而出，叼起一只鲜活的橙红小虾返回木桩！');
            } else {
              st.preyType = 'none'; preyHolder.visible = false;
              showToast('💦 小鱼溜得太快！翠鸟这次扑了个空，甩甩水珠飞回木桩。');
            }
          }
          const u = (ct - 1.55) / 1.10;
          const arc = Math.sin(u * Math.PI);
          // 破水起始高度必须接上半圆终点（poolY-0.14）：旧值是 poolY-0.08，
          // 1.55 那一帧整只鸟直接拔高 0.085m（实测 8.5m/s 的单帧位移）。
          root.position.set(mix(EXIT_X, homePos.x, smooth01(u)), mix(ctx.poolY - 0.14, homePos.y, smooth01(u)) + arc * 0.42, mix(EXIT_Z, homePos.z, smooth01(u)));
          const bf = ct * 24.0;
          wFold = 0.0; wFlap = -asymWing(bf / TAU, 0.35) * 0.84 + 0.06; wWhip = -asymWing(bf / TAU - 0.16, 0.35) * 0.42;
          bRx = u > 0.74 ? mix(-0.10, -0.34, smooth01((u - 0.74) / 0.26)) : -0.28 * (1 - u);
          if (preyHolder.visible) { fishPreyTail.rotation.y = Math.sin(t * 28.0) * 0.55; preyHolder.rotation.z = Math.sin(t * 20.0) * 0.15; }
          avMode = { beakOpen: preyHolder.visible ? 0.12 : 0, suppressSaccade: true };
        } else {
          // 落桩缓冲 -> 甩水 -> 若捕到鱼虾则左右敲晕并仰头吞食！
          root.position.copy(homePos);
          const u = (ct - 2.65) / 2.15;
          if (u < 0.16) {
            const cu = u / 0.16;
            bY = -0.018 * Math.sin(cu * Math.PI); bRx = -0.22 * (1 - cu); wFold = smooth01(cu);
            avMode = { beakOpen: preyHolder.visible ? 0.12 : 0, suppressSaccade: true };
          } else if (st.preyType !== 'none') {
            if (u < 0.56) {
              // 左右轻摔敲晕小鱼/小虾（鱼尾高频挣扎）
              const wu = (u - 0.16) / 0.40;
              const whack = Math.sin(wu * Math.PI * 4.0);
              hRy = whack * 0.52; hRz = whack * 0.30; hRx = 0.18 + Math.abs(whack) * 0.14;
              fishPreyTail.rotation.y = Math.sin(t * 32.0) * 0.65;
              avMode = { beakOpen: 0.14, suppressSaccade: true };
            } else if (u < 0.84) {
              // 仰头张喙把鱼虾整条吞下！
              const gu = (u - 0.56) / 0.28;
              hRx = -0.36 * Math.sin(gu * Math.PI);
              preyHolder.scale.setScalar(Math.max(0.01, 1.0 - smooth01(gu * 1.15)));
              if (gu > 0.82) preyHolder.visible = false;
              avMode = { eye: 'happy', beakOpen: 0.28 * Math.sin(gu * Math.PI), suppressSaccade: true };
            } else {
              preyHolder.visible = false;
              const su = (u - 0.84) / 0.16;
              tRx = Math.sin(su * Math.PI * 3.0) * 0.28 * (1 - su);
              avMode = { eye: 'happy' };
            }
          } else {
            // 空爪而归：高频甩水 + 轻叹摇头
            const su = (u - 0.16) / 0.84;
            if (su < 0.55) {
              const sh = Math.sin((su / 0.55) * Math.PI * 6.0) * (1 - su / 0.55);
              hRy = sh * 0.48; hRz = sh * 0.28; bRz = sh * 0.08;
            }
            avMode = { suppressSaccade: su < 0.6 };
          }
        }
      } else if (act === 'hover_scan') {
        // === 3. 多点巡航悬停观察（5.80s：离桩 -> 3 点位慢移 + 歪头细看 + 凑近俯视 + 气流微澜 -> 刹翼返桩！）===
        const cyc = ct % 5.80;
        const pA = V(PERCH.x + _kfFwdX * 0.95 + _kfPerpX * 0.25, PERCH.y + 0.24, PERCH.z + _kfFwdZ * 0.95 + _kfPerpZ * 0.25),
      pB = V(PERCH.x + _kfFwdX * 1.45 - _kfPerpX * 0.18, PERCH.y + 0.18, PERCH.z + _kfFwdZ * 1.45 - _kfPerpZ * 0.18),
      pC = V(PERCH.x + _kfFwdX * 1.05 - _kfPerpX * 0.45, PERCH.y + 0.28, PERCH.z + _kfFwdZ * 1.05 - _kfPerpZ * 0.45);
        if (cyc < 0.75) {
          if (cyc < 0.20) {
            const u = smooth01(cyc / 0.20);
            root.position.copy(homePos); bY = -0.018 * u; bRx = 0.24 * u; wFold = mix(1.0, 0.0, u);
          } else {
            const u = smooth01((cyc - 0.20) / 0.55);
            root.position.lerpVectors(homePos, pA, u);
            root.position.y += Math.sin(u * Math.PI) * 0.12;
            wFold = 0.0; const bf = cyc * 22.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.78 + 0.06; wWhip = -asymWing(bf / TAU - 0.16, 0.35) * 0.36;
            bRx = mix(0.24, 0.32, u);
          }
          avMode = { suppressSaccade: true };
        } else if (cyc < 4.65) {
          // 3.90s 灵动三点巡视悬停：定点歪头细看 -> 侧移微降凑近盯鱼 -> 右移扫描！
          const hu = (cyc - 0.75) / 3.90;
          let curP = pA.clone();
          if (hu < 0.28) {
            curP.copy(pA);
            hRy = -0.34 * Math.sin((hu / 0.28) * Math.PI);
            hRz = 0.28 * Math.sin((hu / 0.28) * Math.PI); // 标志性歪头好奇观察
          } else if (hu < 0.45) {
            curP.lerpVectors(pA, pB, smooth01((hu - 0.28) / 0.17));
            bRz = -0.14 * Math.sin(((hu - 0.28) / 0.17) * Math.PI);
          } else if (hu < 0.70) {
            // 降高凑近水面死盯猎物
            const du = (hu - 0.45) / 0.25;
            curP.copy(pB); curP.y -= Math.sin(du * Math.PI) * 0.07;
            hRx = 0.22 * Math.sin(du * Math.PI); // 俯头凑近细看
            hRz = -0.22 * Math.sin(du * Math.PI);
          } else if (hu < 0.84) {
            curP.lerpVectors(pB, pC, smooth01((hu - 0.70) / 0.14));
            bRz = -0.12 * Math.sin(((hu - 0.70) / 0.14) * Math.PI);
          } else {
            const lu = (hu - 0.84) / 0.16;
            curP.copy(pC);
            hRy = 0.38 * Math.sin(lu * Math.PI);
            hRz = -0.24 * Math.sin(lu * Math.PI);
          }
          root.position.set(curP.x, curP.y + Math.sin(cyc * 5.6) * 0.016, curP.z);
          bRx = 0.32 + Math.sin(cyc * 4.2) * 0.04;
          tRx = -0.30 + Math.cos(cyc * 4.2) * 0.06;
          hRx += -bRx * 0.72;
          wFold = 0.0;
          const bf = cyc * 25.0;
          wFlap = -asymWing(bf / TAU, 0.35) * 0.78 + 0.08; wWhip = -asymWing(bf / TAU - 0.16, 0.35) * 0.36;
          avMode = { eye: 'open', suppressSaccade: true };
        } else {
          const ru = (cyc - 4.65) / 1.15;
          if (ru < 0.74) {
            const fu = smooth01(ru / 0.74);
            root.position.lerpVectors(pC, homePos, fu);
            root.position.y += (Math.sin(fu * Math.PI) ** 2) * 0.12;
            wFold = 0.0; const bf = cyc * 22.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.80 + 0.08; wWhip = -asymWing(bf / TAU - 0.16, 0.35) * 0.34;
            bRx = fu > 0.58 ? mix(0.14, -0.30, smooth01((fu - 0.58) / 0.42)) : mix(0.32, 0.14, fu);
          } else {
            const cu = (ru - 0.74) / 0.26;
            root.position.copy(homePos);
            bY = -0.016 * Math.sin(cu * Math.PI); bRx = -0.22 * (1 - cu); wFold = smooth01(cu);
          }
          avMode = { suppressSaccade: true };
        }
      } else if (act === 'tail_flick') {
        root.position.copy(homePos);
        const cyc = ct % 2.20;
        if (cyc < 0.22) {
          const u = smooth01(cyc / 0.22); bY = -0.006 * u; tRx = -0.08 * u;
        } else if (cyc < 1.35) {
          const beat = ((cyc - 0.22) / 0.565) % 1;
          tRx = beat < 0.25 ? mix(-0.04, 0.44, smooth01(beat / 0.25)) : mix(0.44, 0.0, smooth01((beat - 0.25) / 0.75));
          if (cyc < 0.75) avMode = { beakOpen: beat < 0.35 ? Math.sin((beat / 0.35) * Math.PI) * 0.16 : 0 };
        } else if (cyc < 1.85) {
          const su = (cyc - 1.35) / 0.50;
          const sh = Math.sin(su * Math.PI * 6.0) * (1 - su);
          wFold = 0.88 + Math.abs(sh) * 0.04; wFlap = sh * 0.14; bRz = sh * 0.08;
        }
      } else {
        root.position.copy(homePos);
        st.bobCd -= dt;
        if (st.bobCd <= 0 && st.bobT < 0) { st.bobT = 0; st.bobCd = 2.2 + Math.random() * 1.4; }
        if (st.bobT >= 0) {
          st.bobT += dt;
          if (st.bobT < 0.25) {
            const u = smooth01(st.bobT / 0.25);
            bY = -0.014 * u; bRx = 0.16 * u; hRx = -0.14 * u; tRx = 0.14 * u;
            avMode = { suppressSaccade: true };
          } else if (st.bobT < 0.45) {
            bY = -0.014; bRx = 0.16; hRx = -0.14; tRx = 0.14;
            avMode = { suppressSaccade: true };
          } else if (st.bobT < 0.85) {
            const u = 1 - smooth01((st.bobT - 0.45) / 0.40);
            bY = -0.014 * u; bRx = 0.16 * u; hRx = -0.14 * u; tRx = 0.14 * u;
          } else { st.bobT = -1; }
        } else {
          bY = Math.sin(t * 2.8) * 0.0025;
          tRx = Math.sin(t * 2.8) * 0.04;
        }
      }

      if (auto && st.diveT < 0) {
        st.timer -= dt;
        if (st.timer <= 0) {
          const pool = ['perch_bob', 'perch_bob', 'tail_flick', 'hover_scan'];
          st.action = pool[Math.floor(Math.random() * pool.length)];
          st.timer = st.action === 'hover_scan' ? 5.8 : st.action === 'tail_flick' ? 2.2 : (3.2 + Math.random() * 2.4);
        }
      }

      // 动作刚切进来的 0.30s：位置从「上一段结束的位置」过渡到本段应有的位置。
      // 没有这一层，任何以 copy(homePos) 开头的片段（扎水/悬停/停桩）都会把鸟瞬移回木桩 ——
      // 手动点动作条时真的会瞬移，不只是测试脚本才会碰到。
      if (ct < 0.30 && st.clipFrom) {
        root.position.lerpVectors(st.clipFrom, root.position, smooth01(ct / 0.30));
      }

      // 巡飞/扎水：朝「真实位移方向」转；停桩时慢慢转回面朝水面
      {
        const mvx = root.position.x - kfPrevX, mvz = root.position.z - kfPrevZ;
        const settled = !(st.diveT >= 0 || act === 'hover_scan');
        const hspd = Math.hypot(mvx, mvz) / Math.max(dt, 1e-4);
        // 返桩刹车进近段（st.diveT ∈ [2.20, 2.65]）：边刹翼边自然转回面朝水面，避免落桩后僵硬原地转盘
        const approachBlend = (st.diveT >= 2.15 && st.diveT <= 2.68) ? smooth01((st.diveT - 2.15) / 0.50) : 0;
        if (hspd > 0.06) {
          const flightYaw = HK.Face.yawForDir(mvx, mvz, 'z');
          const want = approachBlend > 0 ? HK.Face.alignYaw(flightYaw, HOME_YAW, approachBlend) : flightYaw;
          kfSteer(dt, want, approachBlend > 0 ? 7.5 : 9.0);
        } else {
          const targetYaw = (settled || st.diveT > 2.65) ? HOME_YAW : kfYaw;
          const beforeY = kfYaw;
          kfYaw = rotateYawSmooth(kfYaw, targetYaw, 5.2, dt);
          const turnR = HK.Face.wrapAngle(kfYaw - beforeY) / Math.max(dt, 1e-4);
          kfRoll = mix(kfRoll, clamp(-turnR * 0.06, -0.10, 0.10), Math.min(1, dt * 8));
        }
        kfPose(dt, settled);
      }
      const av = updateAvian(t, dt, avMode);
      const al = Math.min(1, dt * 13.0), p = st.pose;
      p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al);
      p.hRx = mix(p.hRx, hRx, al); p.hRy = mix(p.hRy, hRy, al); p.hRz = mix(p.hRz, hRz, al);
      p.tRx = mix(p.tRx, tRx, al); p.wFold = mix(p.wFold, wFold, al); p.wFlap = mix(p.wFlap, wFlap, al); p.wWhip = mix(p.wWhip, wWhip, al);

      bodyRoot.position.y = p.bY;
      bodyRoot.rotation.set(p.bRx, 0, p.bRz);
      tailAnchor.rotation.x = p.tRx;
      kHead.rotation.set(p.hRx, p.hRy + av.headYaw * 0.9, p.hRz + av.headRoll * 0.7);
      kfWingL.setWingPose(p.wFold,  p.wFlap,  p.wWhip);
      kfWingR.setWingPose(p.wFold, -p.wFlap, -p.wWhip);
    });
    return {
      id: 'kingfisher_post', name: '木桩翠鸟(共形精模)',
      loopActions: ['perch_bob', 'tail_flick', 'hover_scan'], interactActions: ['arrow_dive'],
      actions: ['perch_bob', 'tail_flick', 'hover_scan', 'arrow_dive'], root, camOffset: V(0.85, 0.55, 1.05),
      getInfo: () => ({ state: st.diveT >= 0 ? 'arrow_dive' : (EnvState.mode !== 'auto' && EnvState.activeId === 'kingfisher_post' && EnvState.lockedAction ? EnvState.lockedAction : st.action), pos: [root.position.x, root.position.y, root.position.z] }),
      interact: () => { st.diveT = 0; st.clipT = 0; st.diveSplashed = false; st.subSplashed = false; st.preyRolled = false; preyHolder.visible = false; }
    };
  }

  // G. v2.6 高精电线麻雀群（3 只完全独立个体 + 电线安全间距防叠模 + 蓬毛抖球 + 4 拍物理起降与触电晕眩）

  return { createKingfisher };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather);
Object.assign(globalThis, __kingfisher_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__kingfisher_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/kingfisher.js ========== */
/* ========== src/animals/sparrow-flock.js ========== */
/* ============================================================================
 * shared/animals/sparrow-flock.js —— 麻雀群：停线 3 态/并跳/抖毛/歪头/理羽 + 群体脱同步 + 惊飞 + 恶劣天气离场
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L10881–L11363（483 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast","createDeparture","isHarshWeather","wireCurve","createSparrowModel"], 'sparrow-flock.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __sparrow_flock_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, createDeparture, isHarshWeather, wireCurve, createSparrowModel) {
  function createSparrowFlock() {
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const asymWing = (ph, downFrac = 0.35) => {
      const f = ((ph % 1) + 1) % 1;
      return f < downFrac ? -Math.cos((f / downFrac) * Math.PI) : Math.cos(((f - downFrac) / (1 - downFrac)) * Math.PI);
    };
    const cfgs = [
      { u0: 0.46, scale: 1.00, seed: 31.1, crownHex: '#7d4a2d', backHex: '#8d6a48', bellyHex: '#eee3cc', initYaw:  0.18, flyR: 1.25, flyH: 1.55, delay: 0.00 },
      { u0: 0.30, scale: 0.94, seed: 47.7, crownHex: '#6f4228', backHex: '#826142', bellyHex: '#e9dec6', initYaw: -0.35, flyR: 1.50, flyH: 1.80, delay: 0.14 },
      { u0: 0.60, scale: 1.05, seed: 63.3, crownHex: '#875132', backHex: '#96724f', bellyHex: '#f2e8d2', initYaw:  0.42, flyR: 1.72, flyH: 1.98, delay: 0.28 }
    ];
    const members = cfgs.map((c, idx) => {
      // 站线点来自场景清单（电线中点靠东 0.6m）
    const WROOST = ctx.anchor('wire.roostA', 'sparrow-flock.js');
    const sg = group(ctx.animalRoot, WROOST.x, WROOST.y, WROOST.z, idx === 0 ? 'sparrow_wire_flock' : `sparrow_wire_${idx}`);
      const sp = createSparrowModel(sg, c);
      const dizzyRing = group(sg, 0, 0.22, 0); dizzyRing.visible = false;
      const starMat = new T.MeshBasicMaterial({ color: 0xffe866 });
      for (let k = 0; k < 3; k++) { const a = k * (TAU / 3); ellipsoid(dizzyRing, starMat, Math.cos(a) * 0.095, 0, Math.sin(a) * 0.095, 0.018, 0.018, 0.018, highResSphere); }
      return {
        sg, sp, dizzyRing, cfg: c, idx,
        st: {
          u: c.u0, hopStartU: c.u0, hopEndU: c.u0, bodyYaw: c.initYaw,
          action: idx === 1 ? 'fluff_shake' : 'perch_bob', lastAct: '', lastSeq: -1, clipT: 0,
          sub: 'perched', timer: 2.2 + idx * 1.1, vy: 0, bounced: false, flyT: 0, waitDelay: 0,
          fallStart: V(),
          leaveT: 0, goneEp: false, leaveDelays: null, returnHold: 0, flapPh: idx * 2.13,
          // 恶劣天气 / 入夜离场：三只朝各自略微不同的方向**飞出舞台**（8~10m 外、抬升 4m）。
          // 旧版只飞 3.4m、升 1.7m，k>0.94 隐藏时人还在画面里 → 看着像「半路凭空消失」。
          away: createDeparture({ dx: 7.6 + idx * 1.3, dy: 4.2, dz: -4.6 - idx * 1.5, outRate: 0.55, inRate: 0.45 }),
          pose: { bY: 0, bRx: 0, bRz: 0, sx: 1, sy: 1, sz: 1, nRx: 0, hRx: 0, hRy: 0, hRz: 0, tRx: 0, wFold: 1, wFlap: 0, wWhip: 0 }
        }
      };
    });
    const lead = members[0];

    // === 群体脱同步（三只麻雀不许「同时起飞 / 同时落线 / 同时抖毛」）===
    //   phase / freqK → 呼吸与拍翅的相位、频率各不相同；
    //   claim / commit → 换动作的**群令牌**，一次只放行一只，且两次之间至少隔 gap；
    //   stagger       → 离场/回场先后顺序（每场重新抽、且与编号无关）。
    const spDesync = HK.Motion.createGroupDesync({ count: members.length, seed: 31.7, gap: 0.55 });
    const SP_PERCH_POOL = ['perch_bob', 'perch_bob', 'head_tilt', 'wire_hop', 'fluff_shake'];
    const SP_ACT_DUR = { perch_bob: 2.8, head_tilt: 2.6, wire_hop: 1.85, fluff_shake: 2.4 };
    // 群体离场「这一场」的盐：每翻转一次天气/入夜就 +1，于是每场的先后顺序都不同。
    let spGonePrev = false, spWaveSalt = 0;

    const pickSafeWireU = (me) => {
      for (let tries = 0; tries < 10; tries++) {
        const delta = (Math.random() > 0.5 ? 1 : -1) * (0.07 + Math.random() * 0.07);
        const cand = clamp(me.st.u + delta, 0.16, 0.66);
        let ok = true;
        for (const o of members) { if (o !== me && Math.abs(o.st.u - cand) < 0.12) { ok = false; break; } }
        if (ok) return cand;
      }
      return me.st.u;
    };

    function triggerZapOne(targetIdx = 0) {
      const m = members[clamp(targetIdx, 0, members.length - 1)];
      if (!m || m.st.sub !== 'perched') return;
      const p = m.sg.position; StudioVFX.spawnElectricSparks(p.x, p.y, p.z, 14);
      m.st.action = 'zapped_fall'; m.st.sub = 'zapping'; m.st.clipT = 0; m.st.vy = 0.85 + Math.random() * 0.2; m.st.bounced = false;
      showToast(`⚡ 电弧击中电线！第 ${targetIdx + 1} 号小麻雀炸翅坠地冒金星，同伴在旁淡定围观！`);
    }
    function triggerScatterOne(targetIdx = 0) {
      const m = members[clamp(targetIdx, 0, members.length - 1)];
      if (!m || m.st.sub !== 'perched') return;
      m.st.sub = 'flying'; m.st.flyT = 0; m.st.clipT = 0;
      m.st.flyYaw = m.sg.rotation.y;   // 起飞那帧从**当前**朝向接上，别从 initYaw 硬跳过去
      showToast(`第 ${targetIdx + 1} 号小麻雀受惊独自扑翅绕飞，另外两只留在电线上张望！`);
    }
    function triggerZapClosest(hitPt) {
      let bestIdx = 0, bestD = 999;
      for (let i = 0; i < members.length; i++) {
        if (members[i].st.sub !== 'perched') continue;
        const d = hitPt ? members[i].sg.position.distanceTo(hitPt) : i;
        if (d < bestD) { bestD = d; bestIdx = i; }
      }
      triggerZapOne(bestIdx);
    }
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'sparrow_wire_flock') ? EnvState.lockedAction : null;
      if (lock === 'zapped_fall' && lead.st.sub === 'perched') triggerZapOne(0);
      if (lock === 'scatter_fly' && lead.st.sub === 'perched') triggerScatterOne(0);
      // 群体翻转检测：天气/入夜一变，整群换一场「出发顺序」（盐 +1 → 顺序与间隔全换）
      const spGoneNow = auto && (isHarshWeather() || EnvState.time === 'night');
      if (spGoneNow !== spGonePrev) { spGonePrev = spGoneNow; spWaveSalt++; }

      for (let i = 0; i < members.length; i++) {
        const m = members[i], st = m.st, sg = m.sg, sp = m.sp, c = m.cfg;
        const myLock = i === 0 ? lock : null;
        const home = wireCurve.getPointAt(clamp(st.u, 0.14, 0.84)).add(V(0, 0.01, 0));

        let bY = 0, bRx = 0, bRz = 0, sx = 1, sy = 1, sz = 1, nRx = 0, hRx = 0, hRy = 0, hRz = 0, tRx = 0, wFold = 1, wFlap = 0, wWhip = 0;
        let avMode = {};
        let leavingThisFrame = false;

        // === 恶劣天气离场（雨/太阳雨/雷暴/雪）+ 入夜：三只麻雀**先后**起飞，不是一起消失 ===
        // 每只按 idx 错开 0.55s 出发，各自方向略分散；k>0.94 隐藏，天晴/天亮后按原路飞回再落线。
        // 触电/坠地/眩晕期间不推进离场（先把那套动画演完），所以 k 不会在半空里突变。
        const spGone = auto && !myLock && (isHarshWeather() || EnvState.time === 'night');
        const canLeaveNow = (st.sub === 'perched' || st.sub === 'flying' || st.sub === 'leaving');
        // 每次「天气/入夜」翻转都重新抽一次出发顺序与延迟。
        // 旧版写死 `i * 0.55`：间隔永远是 0.55 / 1.10 秒，而且每场都一样 ——
        // 画面上就是「同一段离场动画原样复制三份、各晚半秒」，人眼一眼看出是排好的队。
        if (spGone !== st.goneEp) {
          st.goneEp = spGone;
          if (spGone) {
            st.leaveDelays = spDesync.stagger(3.4, 0.55, spWaveSalt);   // 0~3.4s 内随机先后（乱序，不按编号）
            st.leaveT = 0;
          } else if (st.away.k > 0.05) {
            st.returnHold = spDesync.stagger(2.6, 0.45, spWaveSalt)[i];  // 回场也错峰，别三只一起落线
          }
        }
        st.leaveT = (spGone && canLeaveNow) ? st.leaveT + dt : 0;
        if (st.returnHold > 0) st.returnHold = Math.max(0, st.returnHold - dt);
        const leaveGate = st.leaveDelays ? st.leaveDelays[i] : i * 0.55;
        // 回场错峰用「继续藏着」实现：远在画面外多等 0~2.6s，再各自飞回来 —— 看不出是等待。
        const wantLeave = (spGone && canLeaveNow && st.leaveT >= leaveGate)
          || (!spGone && canLeaveNow && st.returnHold > 0 && st.away.k > 0.02);
        // 第三参是速度闸门：每只的速率再抖 0.79~1.16 倍，同向飞行也不会像编队。
        if (canLeaveNow) st.away.update(dt, wantLeave, 0.82 + spDesync.freqK(i) * 0.30);
        const awayK = st.away.k;
        if (canLeaveNow && (wantLeave || awayK > 0.02)) {
          if (st.sub !== 'leaving') { st.sub = 'leaving'; st.clipT = 0; }
          // 以**真实渲染朝向**为基准算闸门：惊吓绕飞分支只写 sg.rotation、不写 st.bodyYaw，
          // 不同步的话第一帧会误以为「已经朝着目标」，带着错朝向位移（审计里就是一帧倒飞）。
          st.bodyYaw = sg.rotation.y;
          const [ox, oy, oz] = st.away.offset(awayK);
          const px = home.x + ox, py = home.y + oy, pz = home.z + oz;
          // 离场/回场的水平位移**沿当前朝向**走（不是直接朝目标插值）：
          // 这样「前向 × 位移」恒等于 +cos，构造上就不可能倒飞；没转过来的部分由 cos 闸门吃掉，
          // 表现为原地扇翅转身。竖直方向单独平滑，不参与朝向判定。
          const dxT = px - sg.position.x, dzT = pz - sg.position.z;
          const distT = Math.hypot(dxT, dzT);
          let spGate = 1;
          if (distT > 0.002) {
            const wantYaw = HK.Face.yawForDir(dxT, dzT, 'z');
            spGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - st.bodyYaw)));
            st.bodyYaw = HK.Face.turnYaw(st.bodyYaw, wantYaw, 8.0, dt);
          }
          const stepLen = Math.min(distT, 4.2 * dt) * spGate;
          sg.position.x += Math.sin(st.bodyYaw) * stepLen;
          sg.position.z += Math.cos(st.bodyYaw) * stepLen;
          sg.position.y = mix(sg.position.y, py, Math.min(1, dt * (wantLeave ? 14 : 3.2)));
          const climb = clamp(-0.30 * awayK + 0.10 * Math.sin(t * (2.1 + spDesync.freqK(i) * 0.6) + st.flapPh), -0.45, 0.25);
          sg.rotation.set(climb, st.bodyYaw, -0.16 * awayK);
          st.bodyYaw = sg.rotation.y;
          wFold = 0.0;
          // 拍翅相位/频率按成员错开：三只同频同相 = 一眼看出的「复制粘贴」
          const bf = t * (23.0 + spDesync.freqK(i) * 5.0) + st.flapPh;
          wFlap = -asymWing(bf / TAU, 0.35) * 0.80 + 0.06; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.34;
          avMode = { suppressSaccade: true };
          sg.visible = st.away.visible();
          st._dbg = { k: +awayK.toFixed(3), px: +px.toFixed(3), pz: +pz.toFixed(3), py: +py.toFixed(3),
            sx: +sg.position.x.toFixed(3), sz: +sg.position.z.toFixed(3), sy: +sg.position.y.toFixed(3),
            distT: +distT.toFixed(3), gate: +spGate.toFixed(3), step: +stepLen.toFixed(4),
            yaw: +st.bodyYaw.toFixed(3), want: wantLeave };
          if (!wantLeave && awayK <= 0.02 &&
              Math.hypot(sg.position.x - home.x, sg.position.y - home.y, sg.position.z - home.z) < 0.012) {
            st.sub = 'perched'; st.action = 'perch_bob'; st.clipT = 0;
            // 最后一帧要把位置吸附到电线点（最多 1.2cm）。吸附本身是一段位移，
            // 如果这一帧就把朝向切回 initYaw，朝向审计会拿「新朝向」去判「吸附方向」，
            // 吸附方向反过来就是 2 帧假倒飞（实测偶发 backward=2）。
            // 所以这一帧让朝向跟着吸附方向走，下一帧（静止、零位移）再转回 initYaw。
            const sdx = home.x - sg.position.x, sdz = home.z - sg.position.z;
            if (Math.hypot(sdx, sdz) > 0.002) { const sy = Math.atan2(sdx, sdz); st.bodyYaw = sy; sg.rotation.set(0, sy, 0); }
            sg.visible = true; sg.position.copy(home);
          }
          m.dizzyRing.visible = false;
          // 离场分支已给出完整姿态，跳过下面的日常生活状态机（脚爪由尾部统一按 sub 隐藏）
          leavingThisFrame = true;
        }

        // 关键：离场分支一旦接管，下面**整条**状态机（包括末尾那个「停线日常」else）都必须跳过。
        // 旧代码只有第一个 if 带了 !leavingThisFrame，else-if 链会一路落到「停线日常」分支，
        // 每帧把 sg.position 钉回电线坐标、还继续跑 wire_hop 改 st.u ——
        // 于是麻雀只在原地拍翅（k 照涨，到 0.94 后被隐藏），看起来就是「原地飞行动画然后突然消失」。
        if (leavingThisFrame) {
          // 离场/回场分支已经给出完整姿态与位移，这里不覆盖
        } else if (st.sub === 'zapping') {
          st.clipT += dt;
          sg.position.copy(home); sg.rotation.set(0, st.bodyYaw, Math.sin(t * 55 + i) * 0.32);
          wFold = 0.0; wFlap = 0.55; wWhip = 0.15;
          avMode = { eye: 'squint', beakOpen: 0.32, suppressSaccade: true };
          if (st.clipT >= 0.55) { st.sub = 'falling'; st.clipT = 0; }
        } else if (st.sub === 'falling') {
          st.clipT += dt;
          m.dizzyRing.visible = false;
          st.vy -= 11.5 * dt; sg.position.y += st.vy * dt; sg.rotation.z += 9.5 * dt;
          wFold = 0.0; wFlap = 0.45;
          avMode = { eye: 'squint', suppressSaccade: true };
          if (sg.position.y <= 0.06) {
            sg.position.y = 0.06;
            if (!st.bounced) { st.bounced = true; st.vy = 1.45; }
            else {
              // 落地时 z 是连续累加出来的（可能已转过好几圈），这里不写字：
              // 由下面的 dizzy 段按 7.5rad/s 收到「侧躺」的 π/2（mod 2π 里离当前最近的那个）。
              // 旧版直接写 π/2，实测回跳 1.206rad（241rad/s）。
              st.sub = 'dizzy'; st.clipT = 0; m.dizzyRing.visible = true;
            }
          }
        } else if (st.sub === 'dizzy') {
          st.clipT += dt;
          m.dizzyRing.rotation.y += 5.5 * dt;
          // 落地后的 z 是坠落时连续累加出来的任意角：按 7.5rad/s 收到离当前最近的 π/2，
          // 既保留「侧躺」造型，又不会在醒来那一段回跳。0.21s 内一定收完，早于 3.15s 的醒转。
          const dizzyZ = Math.PI * 0.50 + TAU * Math.round((sg.rotation.z - Math.PI * 0.50) / TAU);
          sg.rotation.z += clamp(dizzyZ - sg.rotation.z, -7.5 * dt, 7.5 * dt);
          wFold = 0.85;
          avMode = { eye: 'squint', suppressSaccade: true };
          if (st.clipT >= 3.15) { m.dizzyRing.visible = false; st.sub = 'waking'; st.clipT = 0; st.fallStart.copy(sg.position); }
        } else if (st.sub === 'waking') {
          st.clipT += dt;
          if (st.clipT < 0.50) {
            const u = st.clipT / 0.50;
            sg.rotation.z = mix(Math.PI * 0.50, 0, smooth01(u));
            hRy = Math.sin(u * Math.PI * 6.0) * 0.50 * (1 - u);
            avMode = { suppressSaccade: true };
          } else {
            const u = clamp((st.clipT - 0.50) / 1.25, 0, 1);
            const su = smooth01(u);
            sg.position.lerpVectors(st.fallStart, home, su);
            sg.position.y += (Math.sin(su * Math.PI) ** 2) * 0.45;
            sg.rotation.set(0, HK.Face.turnYaw(sg.rotation.y, c.initYaw, 8.0, dt), 0);
            const bf = t * 24.0;
            wFold = u > 0.88 ? smooth01((u - 0.88) / 0.12) : 0.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.80; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.36;
            bRx = u > 0.72 ? mix(0.05, -0.28, smooth01((u - 0.72) / 0.28)) : 0.05;
            if (u >= 1) { st.sub = 'perched'; st.action = 'perch_bob'; st.clipT = 0; st.bodyYaw = sg.rotation.y; if (myLock === 'zapped_fall') EnvState.lockedAction = null; }
          }
          avMode = { suppressSaccade: true };
        } else if (st.sub === 'flying') {
          // === 4. ⚡交互触发：错相惊飞 -> 波浪盘旋 -> 刹翼落线（3.40s）===
          st.flyT += dt;
          if (st.flyT < 0) {
            sg.position.copy(home); sg.rotation.set(0, c.initYaw, 0);
          } else {
            const u = st.flyT / 3.40;
            if (u >= 1) {
              st.sub = 'perched'; st.action = 'perch_bob'; st.clipT = 0;
              // 回停线：朝向用**本段限速收敛到的真实值**，并把 bodyYaw 同步成它。
              // 旧版这里硬写 initYaw、bodyYaw 留在起飞前的旧值 → 下一帧停线分支
              // 把旧 bodyYaw 写回 root，一帧回跳 0.17~0.41rad（审计 sparrow_wire_flock / rot.y）。
              const endYaw = (st.flyYaw === undefined) ? c.initYaw : st.flyYaw;
              sg.position.copy(home); sg.rotation.set(0, endYaw, 0); st.bodyYaw = endYaw;
              if (myLock === 'scatter_fly') EnvState.lockedAction = null;
            } else if (u < 0.07) {
              // 起飞前电线屈膝蓄力（此时双腿仍稳稳踩在线上，绝不提前收腿消失）
              const c0 = smooth01(u / 0.07);
              sg.position.copy(home);
              if (st.flyYaw === undefined) st.flyYaw = st.bodyYaw !== undefined ? st.bodyYaw : c.initYaw;
              st.flyYaw = rotateYawSmooth(st.flyYaw, Math.PI * 0.5, 6.0, dt);
              sg.rotation.set(0, st.flyYaw, 0);
              bY = -0.016 * c0; bRx = 0.22 * c0; wFold = mix(1.0, 0.30, c0);
              wFlap = mix(0.0, 0.36, c0);
              avMode = { beakOpen: 0.16 * c0, suppressSaccade: true };
            } else if (u < 0.90) {
              // 统一 C1 连续闭合环线：首尾 12% 二次缓入/缓出，无接缝、无折返、无半空刹停
              const fu = (u - 0.07) / 0.83;
              const eEdge = 0.12;
              const wRaw = fu < eEdge
                ? (0.5 * fu * fu / eEdge)
                : (fu > 1 - eEdge ? (1 - eEdge - 0.5 * (1 - fu) * (1 - fu) / eEdge) : (fu - 0.5 * eEdge));
              const w = clamp(wRaw / (1 - eEdge), 0, 1);
              const env = Math.sin(w * Math.PI);
              const ang = w * TAU;
              const nx = home.x + Math.sin(ang) * c.flyR;
              const nz = home.z + (1 - Math.cos(ang)) * (c.flyR * 0.72);
              const ny = home.y + env * c.flyH + Math.sin(w * TAU * 3.0) * 0.04 * env;
              sg.position.set(nx, ny, nz);
              const flyYaw = Math.atan2(Math.cos(ang) * c.flyR, Math.sin(ang) * c.flyR * 0.72);
              const landBlend = fu > 0.80 ? smooth01((fu - 0.80) / 0.20) : 0;
              if (st.flyYaw === undefined) st.flyYaw = c.initYaw;
              st.flyYaw = rotateYawSmooth(st.flyYaw, HK.Face.alignYaw(flyYaw, c.initYaw, landBlend), 7.5, dt);
              sg.rotation.set(0, st.flyYaw, -0.20 * env * (1 - landBlend));
              wFold = 0.0;
              const flapRamp = smooth01(clamp(fu / 0.08, 0, 1));
              const bf = t * 24.0;
              wFlap = (-asymWing(bf / TAU, 0.35) * 0.74 + 0.05) * flapRamp + 0.36 * (1 - flapRamp);
              wWhip = (-asymWing(bf / TAU - 0.15, 0.35) * 0.34) * flapRamp;
              bY = -0.016 * (1 - flapRamp);
              bRx = fu > 0.78 ? mix(0.06, -0.30, smooth01((fu - 0.78) / 0.22)) : mix(0.22, 0.06, flapRamp);
              avMode = { suppressSaccade: true };
            } else {
              // 落线屈膝缓冲 + 顺滑吸附回 home（绝不单帧瞬移）
              const cu = (u - 0.90) / 0.10;
              st.flyYaw = rotateYawSmooth(st.flyYaw === undefined ? c.initYaw : st.flyYaw, c.initYaw, 8.0, dt);
              sg.position.lerp(home, Math.min(1, dt * 22 + cu * 0.4));
              sg.rotation.set(0, st.flyYaw, 0);
              bY = -0.015 * Math.sin(cu * Math.PI); bRx = -0.22 * (1 - cu);
              wFold = smooth01(cu);
              avMode = { suppressSaccade: true };
            }
          }
        } else {
          // === 停线日常 3 态：perch_bob / wire_hop / fluff_shake ===
          m.dizzyRing.visible = false;
          const act = (myLock && myLock !== 'scatter_fly' && myLock !== 'zapped_fall') ? myLock : st.action;
          if (act !== st.lastAct || (myLock && EnvState.actionSeq !== st.lastSeq)) {
            st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
            if (act === 'wire_hop') { st.hopStartU = st.u; st.hopEndU = pickSafeWireU(m); st.hopCycIdx = 0; }
          }
          st.clipT += dt;
          const ct = st.clipT;

          if (act === 'wire_hop') {
            // === 2. 电线双脚并跳横移（1.85s：2 次连贯小蹦跳 + 落线弹性缓冲）===
            const cycIdx = Math.floor(ct / 1.85);
            if (cycIdx !== st.hopCycIdx) {
              st.hopCycIdx = cycIdx;
              st.hopStartU = st.u;
              st.hopEndU = pickSafeWireU(m);
            }
            const cyc = ct - cycIdx * 1.85;
            if (cyc < 1.36) {
              const hopIdx = cyc < 0.68 ? 0 : 1;
              const hu = (cyc - hopIdx * 0.68) / 0.68;
              const uFrom = hopIdx === 0 ? st.hopStartU : mix(st.hopStartU, st.hopEndU, 0.5);
              const uTo   = hopIdx === 0 ? mix(st.hopStartU, st.hopEndU, 0.5) : st.hopEndU;
              if (hu < 0.22) {
                const p = smooth01(hu / 0.22); bY = -0.014 * p; bRx = 0.22 * p; tRx = -0.10 * p;
              } else if (hu < 0.72) {
                const p = (hu - 0.22) / 0.50;
                st.u = mix(st.u, mix(uFrom, uTo, smooth01(p)), Math.min(1, dt * 18));
                bY = Math.sin(p * Math.PI) * 0.055;
                wFold = 1.0 - Math.sin(p * Math.PI) * 0.18;
                tRx = 0.24 * Math.sin(p * Math.PI);
              } else {
                const p = (hu - 0.72) / 0.28;
                st.u = mix(st.u, uTo, Math.min(1, dt * 16));
                bY = -0.010 * Math.sin(p * Math.PI);
              }
              avMode = { suppressSaccade: true };
            } else {
              // 停在落点等下一次并跳。
              // 旧版先 `st.u = st.hopEndU` 再 `st.hopEndU = pickSafeWireU()` —— 下一帧
              // `st.u` 就被赋成**下一跳的终点**，麻雀瞬移过去停 4 帧，周期回绕后又弹回起点，
              // 看上去就是横跳中间抽一下（实测单帧 78cm）。
              // 现在先把落点存成 holdU 再挑新目标，本周期内 st.u 一直停在 holdU。
              st.u = st.hopEndU;
            }
          } else if (act === 'fluff_shake') {
            // === 3. 肥啾蓬毛抖球（2.40s：缩脖成球 -> 高频抖球3连松翅 -> 舒展啾鸣）===
            const cyc = ct % 2.40;
            if (cyc < 0.55) {
              const u = smooth01(cyc / 0.55);
              nRx = 0.18 * u; hRx = -0.16 * u; bY = -0.012 * u;
              sx = mix(1, 1.18, u); sy = mix(1, 1.12, u); sz = mix(1, 1.06, u); wFold = mix(1.0, 0.80, u);
              avMode = { eye: 'happy', suppressSaccade: true };
            } else if (cyc < 1.25) {
              const u = (cyc - 0.55) / 0.70;
              const sh = Math.sin(u * Math.PI * 10.0) * (1 - u * 0.3);
              nRx = 0.18; hRx = -0.16; bY = -0.012;
              sx = 1.18; sy = 1.12; sz = 1.06;
              bRz = sh * 0.16; wFold = 0.78 + Math.sin(u * Math.PI * 6.0) * 0.08; wFlap = sh * 0.18;
              avMode = { eye: 'sleep', suppressSaccade: true };
            } else {
              const u = smooth01((cyc - 1.25) / 0.65);
              nRx = 0.18 * (1 - u); hRx = -0.16 * (1 - u); bY = -0.012 * (1 - u);
              sx = mix(1.18, 1, u); sy = mix(1.12, 1, u); sz = mix(1.06, 1, u); wFold = mix(0.80, 1.0, u);
              const chirp = cyc > 1.95 ? Math.abs(Math.sin((cyc - 1.95) * 20.0)) * 0.16 : 0;
              avMode = { eye: u < 0.4 ? 'happy' : 'open', beakOpen: chirp };
            }
          } else if (act === 'head_tilt') {
            // === 4. 歪头打量（2.60s：歪头 -> 盯住两拍 -> 回正顺带抖尾）===
            const cyc = ct % 2.60;
            if (cyc < 0.45) {
              const u = smooth01(cyc / 0.45);
              hRz = 0.44 * u; hRy = 0.20 * u; wFold = mix(1.0, 0.96, u);
              avMode = { suppressSaccade: true };
            } else if (cyc < 1.80) {
              const u = (cyc - 0.45) / 1.35;
              hRz = 0.44 + Math.sin(u * Math.PI * 2.0) * 0.035;
              hRy = 0.20 + Math.sin(u * Math.PI) * 0.10;
              tRx = 0.10; bY = Math.sin(u * Math.PI * 3.0) * 0.0015;
              avMode = { suppressSaccade: true };
            } else {
              const u = smooth01((cyc - 1.80) / 0.80);
              hRz = 0.44 * (1 - u); hRy = 0.20 * (1 - u);
              tRx = 0.10 * (1 - u) + Math.sin(u * Math.PI * 3.0) * 0.16 * (1 - u);
              avMode = { suppressSaccade: true };
            }

          } else {
            // 蹲线轻晃：频率与相位都走群体脱同步（三只不会同拍呼吸）
            bY = Math.sin(t * 3.2 * spDesync.freqK(i) + c.seed + spDesync.wseed(i)) * 0.003;
            tRx = Math.sin(t * 2.2 * spDesync.freqK(i) + c.seed) * 0.06;
          }

          // 兜底限速：电线参数每帧变化不许超过 0.90/s（正常并跳约 0.10/s，余量 9 倍）。
          // 任何状态切换残留的跨帧跳变都会在这里被抹平 —— 宁可慢一帧，绝不瞬移。
          if (st._uPrev === undefined) st._uPrev = st.u;
          const _du = st.u - st._uPrev, _maxDu = 0.90 * dt;
          if (Math.abs(_du) > _maxDu) st.u = st._uPrev + Math.sign(_du) * _maxDu;
          st._uPrev = st.u;

          const pt = wireCurve.getPointAt(clamp(st.u, 0.14, 0.84));
          sg.position.set(pt.x, pt.y + 0.01, pt.z);
          // 贴线横跳时身子要朝跳跃方向：电线是沿 X 走的，鸟若死盯 initYaw（朝镜头）
          // 就会横着甚至倒着滑过去。跳的时候转向线缆切线，跳完再慢慢转回
          // initYaw（作者原本的「望向观众」构图）。
          if (act === 'wire_hop') {
            const hopSign = (st.hopEndU - st.hopStartU) >= 0 ? 1 : -1;
            const tan = wireCurve.getTangentAt(clamp((st.hopStartU + st.hopEndU) * 0.5, 0.14, 0.84));
            const hopYaw = HK.Face.yawForDir(tan.x * hopSign, tan.z * hopSign, 'z');
            // 限速跟随。旧版在「蹲伏蓄力窗」里差值 > 1.2 rad 时**直接甩到跳跃方向**，
            // 但那一帧是旋转 105°（实测 1.83~2.08 rad），画面上就是麻雀瞬间掉头。
            // 注释里说「这瞬间不可见」是错的：位移确实还没有，可**旋转本身就看得见**。
            // 之后改成蹲伏窗 34 / 跳跃窗 22 rad/s —— 仍然太快：60fps 下每帧 0.37~0.57rad，
            // 连续速度门禁（3×med+8）照样判跳变（实测 34rad/s 一帧 0.17rad）。
            // 现在统一 7.5rad/s（每帧 ≤0.125rad）；无论帧率多少，单帧速度都低于 8rad/s。
            const _gap = Math.abs(HK.Face.wrapAngle(hopYaw - st.bodyYaw));
            const _step = Math.min(_gap, 7.5 * dt);
            st.bodyYaw = HK.Face.alignYaw(st.bodyYaw, hopYaw, _gap > 1e-6 ? _step / _gap : 1);
          } else {
            st.bodyYaw = HK.Face.turnYaw(st.bodyYaw, c.initYaw, 3.2, dt);
          }
          sg.rotation.set(0, st.bodyYaw, 0);

          if (auto || i > 0) {
            st.timer -= dt;
            if (st.timer <= 0) {
              // 换动作走群体脱同步令牌：三只就算计时器同时到点，也只会一只一只换，
              // 而且新动作尽量不与「群里上一次用过的」重复。
              // 旧版各抽各的随机数 —— 随机的**时刻**相同，画面上就是三只一起从头做同一个动作。
              if (spDesync.claim(i, t)) {
                const nextAct = spDesync.pick(i, SP_PERCH_POOL);
                st.action = nextAct;
                st.timer = SP_ACT_DUR[nextAct] + Math.random() * 0.9;
                spDesync.commit(i, t, nextAct, [2.0, 4.4]);
              } else {
                st.timer = 0.12;   // 没抢到令牌：过一会儿再试，当前动作继续做，不打断
              }
            }
          }
        }

        const av = sp.updateAvian(t + i * 0.9, dt, avMode);
        const al = Math.min(1, dt * 13.0), p = st.pose;
        p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al);
        p.sx = mix(p.sx, sx, al); p.sy = mix(p.sy, sy, al); p.sz = mix(p.sz, sz, al);
        p.nRx = mix(p.nRx, nRx, al); p.hRx = mix(p.hRx, hRx, al); p.hRy = mix(p.hRy, hRy, al); p.hRz = mix(p.hRz, hRz, al);
        p.tRx = mix(p.tRx, tRx, al); p.wFold = mix(p.wFold, wFold, al); p.wFlap = mix(p.wFlap, wFlap, al); p.wWhip = mix(p.wWhip, wWhip, al);

        sp.bodyRoot.position.y = p.bY;
        sp.bodyRoot.rotation.set(p.bRx, 0, p.bRz);
        // 仅蓬松躯干羽球（bBody），并对头颈与细腿执行严格反向缩放抵消，确保头、眼、喙、细腿绝不跟着放大！
        sp.bBody.scale.set(p.sx, p.sy, p.sz);
        sp.bNeck.scale.set(1 / p.sx, 1 / p.sy, 1 / p.sz);
        sp.feetGroup.scale.set(1 / p.sx, 1 / p.sy, 1 / p.sz);
        sp.bNeck.rotation.x = p.nRx;
        sp.bHead.rotation.set(p.hRx, p.hRy + av.headYaw * 1.1, p.hRz + av.headRoll * 1.15);
        sp.tailAnchor.rotation.x = p.tRx;
        sp.wingL.setWingPose(p.wFold,  p.wFlap,  p.wWhip);
        sp.wingR.setWingPose(p.wFold, -p.wFlap, -p.wWhip);
        // 离地 → **把腿连续折到腹下**（不是瞬间隐藏）；落地 → 反着展开。
        // 旧版是 sub 一变就 `visible = false`，脚爪直接凭空消失 —— 现在收腿有 0.15s 的过程，
        // 并在「刚离线」「刚落线」两个瞬间各放一撮羽毛 + 细尘，把这段过渡藏进特效里。
        const isAirborneFly = (st.sub === 'flying') && st.flyT >= 0 && (st.flyT / 3.40) > 0.085 && (st.flyT / 3.40) < 0.885;
        const wantTuck = isAirborneFly || (st.sub === 'leaving' && awayK > 0.06);
        st.legTuck = mix(st.legTuck === undefined ? 0 : st.legTuck, wantTuck ? 1 : 0, Math.min(1, dt * 18));
        sp.setLegTuck(st.legTuck);
        sp.feetGroup.visible = st.legTuck < 0.985;
        if (wantTuck && !st.lifted) {
          st.lifted = true;
        } else if (!wantTuck && st.lifted) {
          st.lifted = false;
        }
      }
    });
    // 电击目标：优先「离打点最近的、正停在线上」的那只；没有打点就随机挑一只停着的。
    // 旧版 interact 永远打 1 号，而「⚡ 电击」按钮的打点又固定在电线正中（离主角 0.08m），
    // 结果三只小麻雀的触电坠落动画一次都轮不到 —— 用户看到的就是「电击掉落效果没了」。
    const isPerched = (m) => !!m && (m.st.sub === 'perched');
    function zapNearest(hitPt) {
      const cand = [];
      for (let k = 0; k < members.length; k++) if (isPerched(members[k])) cand.push(k);
      if (!cand.length) return -1;
      let pickIdx = cand[Math.floor(Math.random() * cand.length)];
      if (hitPt) {
        let best = -1, bestD = Infinity;
        for (const k of cand) {
          const q = members[k].sg.position, d = Math.hypot(q.x - hitPt.x, q.y - hitPt.y, q.z - hitPt.z);
          if (d < bestD) { bestD = d; best = k; }
        }
        if (best >= 0) pickIdx = best;
      }
      triggerZapOne(pickIdx);
      return pickIdx;
    }
    return {
      id: 'sparrow_wire_flock', name: '电线小麻雀群(3只共形精模)',
      loopActions: ['perch_bob', 'head_tilt', 'wire_hop', 'fluff_shake'],
      interactActions: ['scatter_fly', 'zapped_fall'],
      actions: ['perch_bob', 'head_tilt', 'wire_hop', 'fluff_shake', 'scatter_fly', 'zapped_fall'],
      root: lead.sg, camOffset: V(0.75, 0.42, 0.95),
      getInfo: () => ({ state: lead.st.sub !== 'perched' ? lead.st.sub : (EnvState.mode !== 'auto' && EnvState.activeId === 'sparrow_wire_flock' && EnvState.lockedAction ? EnvState.lockedAction : lead.st.action), pos: [lead.sg.position.x, lead.sg.position.y, lead.sg.position.z] }),
      hitMembers: members.map((m, idx) => ({ obj: addHitSphere(m.sg, 0.20, 0, 0.07, 0), onHit: () => triggerScatterOne(idx) })),
      // 位移停滞看门狗：贴线横跳被夹住（两侧同伴太近、hopEndU 取回原点）时立刻收势站桩，
      // 别再播「蹲-跳-落」的循环却一动不动。
      onStall: (state, mi) => {
        if (state !== 'wire_hop') return;
        const m = members[clamp(mi < 0 ? 0 : mi, 0, members.length - 1)];
        if (!m || m.st.sub !== 'perched') return;
        m.st.action = 'perch_bob'; m.st.timer = 2.6;
        m.st.hopStartU = m.st.u; m.st.hopEndU = m.st.u;
      },
      triggerZapClosest, zapNearest,
      // 验收/停滞审计用：每只成员的当前动作（实体级 getInfo 只反映 1 号，群体里会张冠李戴）
      probe: () => members.map((m) => ({ act: m.st.sub !== 'perched' ? m.st.sub : m.st.action, vis: m.sg.visible !== false, u: +m.st.u.toFixed(3), legs: !!(m.sp.feetGroup && m.sp.feetGroup.visible), dbg: m.st._dbg || null })),
      interact: () => zapNearest()
    };
  }

  // === 共享高精鱼类工厂（v2.7 路线 B：严格统一 +Z 朝前防倒游 + 5 骨行波游动脊柱 + 表面采样嵌眼 + 半透流线纱鳍）===

  return { createSparrowFlock };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather, HKAnimalCtx.data.wireCurve, HKAnimalCtx.data.createSparrowModel);
Object.assign(globalThis, __sparrow_flock_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__sparrow_flock_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/sparrow-flock.js ========== */
/* ========== src/animals/fish.js ========== */
/* ============================================================================
 * shaeed/animals/fish.js —— 鱼工厂 + 鱼群控制器 + 河鱼（行波脊柱/半透纱鳍）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L11364–L11677（314 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","poolY","scene","EnvState","WorldState","animators","StudioVFX","showToast"], 'fish.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
// 可变标量按次读取：poolY（装载期快照会读到旧值）
var __fish_exports = (function (ctx, scene, EnvState, WorldState, animators, StudioVFX, showToast) {
  function createFish(parent, cfg) {
    const sc = cfg.scale || 1.0;
    const fRoot = group(parent, 0, 0, 0);
    fRoot.scale.setScalar(sc);
    const bodyRoot = group(fRoot, 0, 0, 0);

    // 1. 256×256 手绘鱼鳞与花纹贴图（v=0 尾柄 -> v=1 吻尖，u=0/1 背脊，u=0.5 鱼腹）
    const fishTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = cfg.bellyHex || '#f4efe6'; ctx.fillRect(0, 0, w, h);
      const drawBack = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, cfg.backHex || '#4e786e'); g.addColorStop(0.75, cfg.midHex || '#7ea494'); g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
      };
      drawBack(0, w * 0.36); drawBack(w, w * 0.64);
      // 柔和半圆鱼鳞暗纹
      ctx.strokeStyle = cfg.scaleRgba || 'rgba(40,60,55,0.14)'; ctx.lineWidth = 2;
      for (let y = 26; y < h - 22; y += 16) {
        const off = (Math.floor(y / 16) % 2) * 10;
        for (let x = off; x < w; x += 20) {
          ctx.beginPath(); ctx.arc(x, y, 8, 0.1 * Math.PI, 0.9 * Math.PI); ctx.stroke();
        }
      }
      // 锦鲤专属朱红/墨黑斑块（Kohaku / Sanke）
      if (cfg.patches) {
        for (const [cx, cy, rx, ry, col] of cfg.patches) {
          ctx.fillStyle = col;
          ctx.beginPath(); ctx.ellipse(w * cx, h * cy, w * rx, h * ry, 0, 0, Math.PI * 2); ctx.fill();
        }
      }
      // 发光盲鱼专属荧光脊线
      if (cfg.isGlow) {
        const gl = ctx.createLinearGradient(0, 0, w * 0.18, 0);
        gl.addColorStop(0, '#e6fffb'); gl.addColorStop(1, 'rgba(140,255,240,0)');
        ctx.fillStyle = gl; ctx.fillRect(0, 0, w * 0.18, h);
        const gl2 = ctx.createLinearGradient(w, 0, w * 0.82, 0);
        gl2.addColorStop(0, '#e6fffb'); gl2.addColorStop(1, 'rgba(140,255,240,0)');
        ctx.fillStyle = gl2; ctx.fillRect(w * 0.82, 0, w * 0.18, h);
      }
    });
    const bodyMat = cfg.isGlow
      ? new T.MeshBasicMaterial({ map: fishTex, color: 0xd8fff8 })
      : (fishTex ? toon(0xffffff, { map: fishTex }) : toon(cfg.backInt || 0xeb7838));

    // 2. 34×22 流线梭形 5 骨行波放样（严格从 -Z 尾柄 -> +Z 吻尖，彻底杜绝倒游！）
    const plump = cfg.plump || 1.0;
    const loft = createSkinnedLoftBody(bodyRoot, bodyMat, [
      { p: [0, 0.000, -0.145], rw: 0.005,          rh: 0.014,          flat: 0.0 },
      { p: [0, 0.000, -0.095], rw: 0.015 * plump,  rh: 0.028 * plump,  flat: 0.0 },
      { p: [0, 0.002, -0.020], rw: 0.036 * plump,  rh: 0.048 * plump,  flat: 0.06 },
      { p: [0, 0.004,  0.052], rw: 0.041 * plump,  rh: 0.050 * plump,  flat: 0.08 },
      { p: [0, 0.002,  0.108], rw: 0.028 * plump,  rh: 0.034 * plump,  flat: 0.04 },
      { p: [0, -0.002, 0.142], rw: 0.010 * plump,  rh: 0.013 * plump,  flat: 0.0 }
    ], 34, 22, 5, V(0, 1, 0), 0.78);
    const [bTail, bPed, bMid, bFront, bHead] = loft.bones;
    const [pTail, pPed, pMid, pFront, pHead] = loft.bonePos;

    // 3. 半透流线纱鳍（分叉尾鳍 + 柔美背鳍 + 左右可划水胸鳍）
    const finMat = cfg.isGlow
      ? new T.MeshBasicMaterial({ color: 0xaefcf0, transparent: true, opacity: 0.68, side: T.DoubleSide, depthWrite: false })
      : toon(cfg.finInt || 0xf8f1e4, { transparent: true, opacity: 0.84, side: T.DoubleSide });

    // 三类鱼彻底差异化尾鳍（koi_fan 宽圆蝶扇尾 / minnow_fork 锐利深叉燕尾 / glow_veil 飘逸长纱丝尾）
    const tailFinAnchor = group(bTail, 0, -pTail.y, -0.136 - pTail.z);
    const tl = cfg.tailLen || 1.0;
    const tStyle = cfg.tailStyle || (cfg.isGlow ? 'glow_veil' : (cfg.hasBarbels ? 'koi_fan' : 'minnow_fork'));
    const tailShape = new T.Shape();
    if (tStyle === 'koi_fan') {
      // 锦鲤专属：比例克制自然的柔弧锦鲤尾（尾端微圆浅凹，绝不鼓成大爱心！）
      tailShape.moveTo(0, 0.007);
      tailShape.quadraticCurveTo(-0.030 * tl, 0.024 * tl, -0.062 * tl, 0.034 * tl);
      tailShape.quadraticCurveTo(-0.054 * tl, 0.010 * tl, -0.040 * tl, 0);
      tailShape.quadraticCurveTo(-0.054 * tl, -0.010 * tl, -0.062 * tl, -0.034 * tl);
      tailShape.quadraticCurveTo(-0.030 * tl, -0.024 * tl, 0, -0.007);
    } else if (tStyle === 'glow_veil') {
      // 地下荧光盲鱼专属：优雅修长的轻盈双叶纱尾（比白条略长略飘逸，比例协调不夸张）
      tailShape.moveTo(0, 0.006);
      tailShape.quadraticCurveTo(-0.040 * tl, 0.026 * tl, -0.082 * tl, 0.034 * tl);
      tailShape.quadraticCurveTo(-0.056 * tl, 0.006 * tl, -0.044 * tl, 0);
      tailShape.quadraticCurveTo(-0.056 * tl, -0.006 * tl, -0.082 * tl, -0.034 * tl);
      tailShape.quadraticCurveTo(-0.040 * tl, -0.026 * tl, 0, -0.006);
    } else {
      // 溪流白条小鱼专属：小巧锐利的深 V 疾泳叉尾
      tailShape.moveTo(0, 0.006);
      tailShape.lineTo(-0.064 * tl, 0.036 * tl);
      tailShape.lineTo(-0.024 * tl, 0);
      tailShape.lineTo(-0.064 * tl, -0.036 * tl);
      tailShape.lineTo(0, -0.006);
    }
    tailShape.closePath();
    const tGeo = new T.ShapeGeometry(tailShape, 12);
    tGeo.rotateY(-Math.PI * 0.5); // 右手系：rotateY(-PI/2) 才把 -X 映射到 -Z（向后飘展！+PI/2 会反插进身体！）
    mesh(tGeo, finMat, tailFinAnchor, false, false);

    // 差异化背鳍（挂在中躯 bMid）
    const dorsalShape = new T.Shape();
    const fh = cfg.finH || 1.0;
    if (tStyle === 'glow_veil') {
      dorsalShape.moveTo(0.048, 0);
      dorsalShape.bezierCurveTo(0.015, 0.058 * fh, -0.045, 0.064 * fh, -0.105, 0.028 * fh);
      dorsalShape.quadraticCurveTo(-0.068, 0.012, -0.058, 0);
    } else if (tStyle === 'koi_fan') {
      dorsalShape.moveTo(0.056, 0);
      dorsalShape.bezierCurveTo(0.022, 0.052 * fh, -0.036, 0.048 * fh, -0.068, 0.026 * fh);
      dorsalShape.quadraticCurveTo(-0.058, 0.010, -0.064, 0);
    } else {
      dorsalShape.moveTo(0.032, 0);
      dorsalShape.lineTo(-0.010, 0.044 * fh);
      dorsalShape.quadraticCurveTo(-0.028, 0.016, -0.038, 0);
    }
    dorsalShape.closePath();
    const dGeo = new T.ShapeGeometry(dorsalShape, 10);
    dGeo.rotateY(-Math.PI * 0.5);
    const dFin = mesh(dGeo, finMat, bMid, false, false);
    dFin.position.set(0, 0.042 * plump - pMid.y, 0.005 - pMid.z);

    // 左右胸鳍（挂在前躯 bFront，悬停轻扇、冲刺贴身）
    const pecShape = new T.Shape();
    pecShape.moveTo(0, 0);
    pecShape.quadraticCurveTo(0.032, 0.018, 0.068 * (cfg.pecLen || 1.0), -0.012);
    pecShape.quadraticCurveTo(0.035, -0.028, 0, -0.010);
    pecShape.closePath();
    const pecL = group(bFront, -0.034 * plump, -0.016 * plump - pFront.y, 0.048 - pFront.z);
    const pecR = group(bFront,  0.034 * plump, -0.016 * plump - pFront.y, 0.048 - pFront.z);
    const pGeoR = new T.ShapeGeometry(pecShape, 8); pGeoR.rotateX(Math.PI * 0.36);
    const pGeoL = pGeoR.clone(); pGeoL.scale(-1, 1, 1);
    mesh(pGeoL, finMat, pecL, false, false);
    mesh(pGeoR, finMat, pecR, false, false);

    // 4. 表面采样贴表鱼眼（盲鱼不挂大黑眼，仅留浅淡柔光眼点）+ 锦鲤专属胡须
    const headAnc = group(bHead, 0, 0.002 - pHead.y, 0.095 - pHead.z);
    const eSurfX = loft.sampleSurfaceX(0.010, 0.106);
    if (!cfg.isGlow) {
      for (const sx of [-1, 1]) {
        const eye = buildAnimeEye(headAnc, cfg.eyeHex || 0x262018, 0.0058, 0.0062, 0.0062);
        eye.group.position.set(sx * Math.max(0.014, eSurfX - 0.0018), 0.008, 0.011);
        eye.group.rotation.y = sx > 0 ? -0.28 : (Math.PI + 0.28);
      }
    }
    if (cfg.hasBarbels) {
      const barbelMat = toon(cfg.barbelInt || 0xf2c8a0);
      for (const sx of [-1, 1]) {
        const bGeo = createTaperedWhiskerGeo([[sx * 0.009, -0.006, 0.040], [sx * 0.022, -0.014, 0.030], [sx * 0.030, -0.018, 0.014]], 0.0025, 8, 5);
        mesh(bGeo, barbelMat, headAnc, false, false);
      }
    }

    // 5. 5 骨行波游动驱动器（从前到后相位递延 + 振幅递增，绝不僵硬！）
    const updateSwimWave = (phase, amp, isHover) => {
      bFront.rotation.y = Math.sin(phase) * 0.04 * amp;
      bMid.rotation.y   = Math.sin(phase - 0.65) * 0.14 * amp;
      bPed.rotation.y   = Math.sin(phase - 1.30) * 0.26 * amp;
      bTail.rotation.y  = Math.sin(phase - 1.95) * 0.42 * amp;
      tailFinAnchor.rotation.y = Math.sin(phase - 2.45) * 0.34 * amp;
      const pecWave = isHover ? Math.sin(phase * 0.8) * 0.42 : Math.sin(phase) * 0.18;
      pecL.rotation.y =  0.22 + pecWave;
      pecR.rotation.y = -0.22 - pecWave;
    };
    return { fRoot, bodyRoot, updateSwimWave };
  }

  // 共享池塘多鱼独立巡游引擎（严格用真实位移向量 atan2(dx, dz) 设定朝向，数学保证 100% 永不倒游！）
  function createFishSchool(entityId, name, centerX, centerZ, rx, rz, baseY, fishCfgs, opts = {}) {
    const members = fishCfgs.map((cfg, idx) => {
      const holder = group(ctx.animalRoot, centerX, baseY, centerZ, idx === 0 ? entityId : `${entityId}_${idx}`);
      const fish = createFish(holder, cfg);
      const initAng = (idx / fishCfgs.length) * TAU + (opts.phaseOff || 0);
      const radK = 0.52 + (idx % 3) * 0.18;
      const ix = centerX + Math.cos(initAng) * rx * radK;
      const iz = centerZ + Math.sin(initAng) * rz * radK;
      holder.position.set(ix, baseY + (cfg.yOff || 0), iz);
      let poolNode = null;
      if (!opts.isUnderground) {
        poolNode = { x: ix, z: iz, y: baseY + (cfg.yOff || 0), r: 0.16 * (cfg.scale || 1.0) };
        (window.__surfaceFishPool = window.__surfaceFishPool || []).push(poolNode);
      }
      return {
        holder, fish, cfg, idx, poolNode,
        st: {
          x: ix, z: iz, yaw: initAng + Math.PI * 0.5,
          tx: ix + 0.5, tz: iz + 0.5,
          y: baseY + (cfg.yOff || 0),
          action: 'cruise_swim', lastAct: '', lastSeq: -1, clipT: 0, timer: 2.4 + idx * 1.1,
          speed: 0.32, swimPh: idx * 2.1, jumpT: -1, jumpH: 0.28, pitch: 0, roll: 0,
          breachCd: 5.5 + idx * 3.1 + Math.random() * 5.0, sepCd: 0,
          flopSide: (idx % 2 === 0 ? 1 : -1), flopCd: 0.35 + idx * 0.42, flopT: -1, flopDir: Math.random() * TAU, flopSplash: false
        }
      };
    });
    const lead = members[0];
    // 每个鱼群一份脱同步器（种子由池心坐标派生 → 两群不同步；同一群内三只也不会同拍换向）
    const fishDs = HK.Motion.createGroupDesync({ count: members.length, seed: 7.1 + centerX * 3.7 + centerZ * 9.3, gap: 0.60 });
    const pickTarget = (me) => {
      for (let k = 0; k < 8; k++) {
        const a = Math.random() * TAU, r = 0.25 + Math.random() * 0.70;
        const nx = centerX + Math.cos(a) * rx * r, nz = centerZ + Math.sin(a) * rz * r;
        if (Math.hypot(nx - me.st.x, nz - me.st.z) > 0.48) { me.st.tx = nx; me.st.tz = nz; return; }
      }
      me.st.tx = centerX; me.st.tz = centerZ;
    };
    members.forEach(pickTarget);

    const loopActs = opts.loopActions || ['cruise_swim', 'hover_pause'];
    const baseInteract = opts.interactActions || ['burst_dart', 'surface_breach'];
    const interactActs = baseInteract.includes('stranded_flop') ? baseInteract : [...baseInteract, 'stranded_flop'];
    const triggerScatter = () => {
      for (const m of members) {
        m.st.action = interactActs[0]; m.st.timer = 1.6 + Math.random() * 0.6;
        if (interactActs.includes('surface_breach') && m.idx === 0) m.st.jumpT = 0;
        pickTarget(m);
      }
      if (!opts.isUnderground) StudioVFX.spawnSplash(lead.holder.position.x, ctx.poolY, lead.holder.position.z, 10);
      showToast(opts.toast || '鱼群受惊甩尾齐散，在清澈水面荡起一圈圈涟漪！');
    };

    let lastT = 0;
    animators.push((t) => {
  // 鱼群的实心障碍查询缓冲（和陆地动物同一个 HK.Collide 世界）
  const _fishBody = { x: 0, z: 0, y: 0, r: 0.20, h: 0.18, aquatic: true };
  const _fishOut = { x: 0, z: 0, hit: false, hits: [] };
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === entityId) ? EnvState.lockedAction : null;

      for (const m of members) {
        const st = m.st;
        const myLock = (m.idx === 0) ? lock : null;
        const act = myLock || st.action;
        if (act !== st.lastAct || (myLock && EnvState.actionSeq !== st.lastSeq)) {
          st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
          if (act === 'surface_breach' && st.jumpT < 0) st.jumpT = 0;
        }
        st.clipT += dt;

        const isUG = !!opts.isUnderground;
        const surfY = isUG ? (baseY + 0.40) : ((ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ((typeof ctx.poolY === 'number') ? ctx.poolY : -2.15));
        const POND_BED_Y = isUG ? (baseY - 0.30) : ((ctx.water && typeof ctx.water.bedY === 'function') ? ctx.water.bedY() : -3.65);
        const bedY = isUG ? POND_BED_Y : ((typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y);
        const localDepth = surfY - bedY;
        // [v3.5 精准搁浅规则] 仅当鱼身处于无水干岸(localDepth <= 0.03)或工坊手动锁定 stranded_flop 时搁浅；
        // 只要处于有水区域(localDepth > 0.04)，即使最低水位也能自由游荡！
        const isStranded = (!isUG) && ((act === 'stranded_flop') || (localDepth <= 0.03));
        const isRetreating = (!isUG) && (!isStranded) && (localDepth < 0.14);
        const isFrozen = (!isStranded) && (WorldState.iceThickness > 0.35);
        if ((isFrozen || isStranded || isRetreating) && st.jumpT >= 0) st.jumpT = -1;

        let waveFreq = 8.2, waveAmp = 0.85, isHover = false;
        let jy = 0, wantPitch = 0, wantRoll = 0;

        if (isStranded) {
          // 岸上搁浅：贴合岸坡侧躺，随机方向拍打弹跳移动，一旦拍打进入水中下一帧立即恢复自由游动！
          st.speed = mix(st.speed, 0, Math.min(1, dt * 10.0));
          if (st.flopT < 0) {
            st.flopCd -= dt;
            if (st.flopCd <= 0) {
              st.flopT = 0; st.flopSplash = false;
              st.flopCd = 0.55 + Math.random() * 0.65;
              st.flopDir = Math.random() * TAU;
              st.flopSide = Math.random() < 0.5 ? 1 : -1;
            }
          }
          let flopHop = 0, flopBurst = 0;
          if (st.flopT >= 0) {
            st.flopT += dt / 0.46;
            if (st.flopT >= 1) {
              st.flopT = -1;
            } else {
              const fu = st.flopT;
              flopBurst = Math.sin(fu * Math.PI);
              flopHop = Math.pow(flopBurst, 1.12) * (0.060 + (m.idx % 2) * 0.020);
              const flopMoveSpd = 0.56 * flopBurst;
              st.x = clamp(st.x + Math.sin(st.flopDir) * flopMoveSpd * dt, -11.5, 13.8);
              st.z = clamp(st.z + Math.cos(st.flopDir) * flopMoveSpd * dt, -33.2, -17.2);
              st.yaw = st.flopDir + st.flopSide * Math.sin(fu * TAU) * 0.48;
              if (fu > 0.70 && !st.flopSplash) {
                st.flopSplash = true;
                StudioVFX.spawnSplash(st.x, Math.max(bedY + 0.02, surfY), st.z, 4, 0.48);
              }
            }
          }
          const curBedY = (typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y;
          st.y = mix(st.y, curBedY + 0.036, Math.min(1, dt * 12.0));
          jy = flopHop;
          wantRoll = st.flopSide * (1.36 - flopBurst * 0.42) + Math.sin(t * 28 + m.idx) * 0.24 * flopBurst;
          wantPitch = Math.sin(t * 22 + m.idx * 1.7) * 0.28 * flopBurst;
          st.pitch = mix(st.pitch, wantPitch, Math.min(1, dt * 16.0));
          st.roll = mix(st.roll, wantRoll, Math.min(1, dt * 12.0));
          m.holder.position.set(st.x, st.y + jy, st.z);
          m.holder.rotation.set(st.pitch, st.yaw, st.roll);
          waveFreq = flopBurst > 0.05 ? 26.0 : 5.5;
          waveAmp = flopBurst > 0.05 ? 1.68 : 0.42;
        } else {
          st.flopT = -1;
          const isBurst = (!isFrozen) && (act === 'burst_dart' || act === 'panic_dart' || isRetreating);
          isHover = (act === 'hover_pause' && !isRetreating) || isFrozen;
          const targetSpd = isFrozen ? 0.07 : (isHover ? 0.03 : isBurst ? (isRetreating ? 0.62 : 0.88) : (0.30 + (m.idx % 2) * 0.06));
          st.speed = mix(st.speed, targetSpd, Math.min(1, dt * 6.0));

          const depthRatio = isUG ? 1.0 : clamp((surfY - (POND_BED_Y + 0.20)) / ((-2.15) - (POND_BED_Y + 0.20)), 0.30, 1.0);
          const effRx = rx * depthRatio, effRz = rz * depthRatio;

          if (st.sepCd > 0) st.sepCd = Math.max(0, st.sepCd - dt);
          // 仅在浅水(<0.14m)时平滑引导回深水区，鱼绝不主动游向岸上搁浅！
          if (!isUG && localDepth < 0.14) {
            st.tx = centerX + (Math.random() - 0.5) * effRx * 0.65;
            st.tz = centerZ + (Math.random() - 0.5) * effRz * 0.65;
          }
          const dx = st.tx - st.x, dz = st.tz - st.z, dist = Math.hypot(dx, dz);
          if (dist < 0.35 || (!isUG && typeof pondDepthAt === 'function' && (surfY - pondDepthAt(st.tx, st.tz)) < 0.16)) {
            for (let tries = 0; tries < 10; tries++) {
              const a = Math.random() * TAU, r = 0.20 + Math.random() * 0.78;
              const candX = centerX + Math.cos(a) * effRx * r, candZ = centerZ + Math.sin(a) * effRz * r;
              const okD = isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(candX, candZ)) >= 0.18;
              const okO = isUG || !(typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && HK.Collide.penetration({ x: candX, z: candZ, y: surfY - 0.25, r: 0.28, h: 0.25, aquatic: true }));
              if (okD && okO) { st.tx = candX; st.tz = candZ; break; }
            }
          }
          let dirX = dx / Math.max(0.001, dist), dirZ = dz / Math.max(0.001, dist);
          // 全局鱼间切向+径向柔和避让（跨锦鲤/溪鱼/河鱼/东河鱼所有个体，顺滑错身零颤抖！）
          if (!isUG && window.__surfaceFishPool) {
            const _fp = window.__surfaceFishPool;
            for (let pi = 0; pi < _fp.length; pi++) {
              const o = _fp[pi];
              if (o === m.poolNode) continue;
              const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
              const avoidR = (m.poolNode ? m.poolNode.r : 0.18) + o.r + 0.42;
              if (od < avoidR && od > 0.001) {
                const w = (avoidR - od) / avoidR;
                const nx = odx / od, nz = odz / od;
                dirX += (nx * 2.4 - nz * 1.4) * w;
                dirZ += (nz * 2.4 + nx * 1.4) * w;
              }
            }
          } else {
            for (const o of members) {
              if (o === m) continue;
              const odx = st.x - o.st.x, odz = st.z - o.st.z, od = Math.hypot(odx, odz);
              if (od < 0.42 && od > 0.001) {
                const w = (0.42 - od) / 0.42;
                const nx = odx / od, nz = odz / od;
                dirX += (nx * 2.2 - nz * 1.2) * w;
                dirZ += (nz * 2.2 + nx * 1.2) * w;
              }
            }
          }
          // 前方浅滩/岸坡预判转向：提前 0.70m 探测浅水(< 0.14m)并转向最深水域（绝不自寻搁浅）
          if (!isUG && typeof pondDepthAt === 'function') {
            const _fx = st.x + Math.sin(st.yaw) * 0.70, _fz = st.z + Math.cos(st.yaw) * 0.70;
            if ((surfY - pondDepthAt(_fx, _fz)) < 0.14) {
              let bestA = st.yaw + Math.PI, bestD = -9;
              for (let k = 0; k < 6; k++) {
                const ta = st.yaw + (k / 6) * TAU;
                const td = surfY - pondDepthAt(st.x + Math.sin(ta) * 0.9, st.z + Math.cos(ta) * 0.9);
                if (td > bestD) { bestD = td; bestA = ta; }
              }
              dirX += Math.sin(bestA) * 3.8; dirZ += Math.cos(bestA) * 3.8;
            }
          }
          if (!isUG && typeof HK !== 'undefined' && HK.Collide && HK.Collide.built) {
            const _fProbe = HK.Collide.penetration({ x: st.x + Math.sin(st.yaw) * 0.58, z: st.z + Math.cos(st.yaw) * 0.58, y: st.y, r: 0.24, h: 0.24, aquatic: true });
            if (_fProbe) {
              const _la = st.yaw + 0.90, _ra = st.yaw - 0.90;
              const _lh = HK.Collide.penetration({ x: st.x + Math.sin(_la) * 0.62, z: st.z + Math.cos(_la) * 0.62, y: st.y, r: 0.24, h: 0.24, aquatic: true });
              const _rh = HK.Collide.penetration({ x: st.x + Math.sin(_ra) * 0.62, z: st.z + Math.cos(_ra) * 0.62, y: st.y, r: 0.24, h: 0.24, aquatic: true });
              const _turn = !_lh ? _la : (!_rh ? _ra : st.yaw + Math.PI * 0.75);
              dirX += Math.sin(_turn) * 4.5; dirZ += Math.cos(_turn) * 4.5;
            }
          }
          const wantYaw = Math.atan2(dirX, dirZ);
          st.yaw = rotateYawSmooth(st.yaw, wantYaw, (isBurst ? 7.5 : 4.2), dt);

          // 避让鸭子、小鸭、白鹭与涉水玩家
          if (!isUG && ctx.dynamicAgents) {
            for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
              const da = ctx.dynamicAgents[ai];
              if (!da || (da.isPlayer && !da.active)) continue;
              const daY = (typeof da.y === 'number') ? da.y : surfY;
              if (Math.abs(daY - st.y) > 0.72) continue;
              const adx = st.x - da.x, adz = st.z - da.z, ad = Math.hypot(adx, adz);
              const avR = (m.poolNode ? m.poolNode.r : 0.18) + (da.r || 0.30) + 0.45;
              if (ad < avR && ad > 1e-4) {
                const k = (avR - ad) / avR;
                const rxN = adx / ad, rzN = adz / ad;
                dirX += (rxN * 1.7 + (-rzN) * 1.35) * k;
                dirZ += (rzN * 1.7 + ( rxN) * 1.35) * k;
              }
            }
            st.yaw = rotateYawSmooth(st.yaw, Math.atan2(dirX, dirZ), 5.0, dt);
          }

          const prevX = st.x, prevZ = st.z;
          const effStepSpd = Math.max((!isUG && localDepth < 0.14) ? 0.42 : 0.0, st.speed);
          const nextX = st.x + Math.sin(st.yaw) * effStepSpd * dt;
          const nextZ = st.z + Math.cos(st.yaw) * effStepSpd * dt;
          const nextDepth = (!isUG && typeof pondDepthAt === 'function') ? (surfY - pondDepthAt(nextX, nextZ)) : 1.0;
          // 允许浅水刚脱困的鱼朝更深水域游出，严禁向浅滩/干岸移动，绝不原地卡死！
          if (isUG || nextDepth >= 0.09 || (localDepth < 0.14 && nextDepth >= localDepth - 0.004)) {
            st.x = nextX; st.z = nextZ;
          } else {
            let bestA = st.yaw + 2.2 * dt, bestD = localDepth;
            if (typeof pondDepthAt === 'function') {
              for (let k = 0; k < 8; k++) {
                const ta = (k / 8) * TAU;
                const td = surfY - pondDepthAt(st.x + Math.sin(ta) * 0.65, st.z + Math.cos(ta) * 0.65);
                if (td > bestD) { bestD = td; bestA = ta; }
              }
            }
            st.yaw = rotateYawSmooth(st.yaw, bestA, 6.5, dt);
            if (bestD > localDepth + 0.01) {
              st.x += Math.sin(bestA) * effStepSpd * 0.72 * dt;
              st.z += Math.cos(bestA) * effStepSpd * 0.72 * dt;
              st.tx = st.x + Math.sin(bestA) * 1.6;
              st.tz = st.z + Math.cos(bestA) * 1.6;
            }
          }
          const ex = (st.x - centerX) / effRx, ez = (st.z - centerZ) / effRz, er = Math.hypot(ex, ez);
          if (er > 1.0) {
            const pull = Math.min(1, dt * 4.5);
            const px = mix(st.x, centerX + (ex / er) * effRx * 0.94, pull);
            const pz = mix(st.z, centerZ + (ez / er) * effRz * 0.94, pull);
            if (isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.08) {
              st.x = px; st.z = pz;
            }
          }

          let jumpRoll = 0, jumpTailMul = 1.0;
          if (st.jumpT >= 0) {
            st.jumpT += dt / 1.05;
            if (st.jumpT >= 1) {
              st.jumpT = -1; st._tookOff = false; st._splashedDown = false;
              if (myLock === 'surface_breach') EnvState.lockedAction = null;
              if (auto) st.action = 'cruise_swim';
            } else if (window.__computeFishBreach) {
              const br = window.__computeFishBreach(st.jumpT, surfY - st.y, st.jumpH || 0.48, st.jumpDir || 1);
              jy = br.y; wantPitch = br.pitch; jumpRoll = br.roll; jumpTailMul = br.tailMul;
              if (br.phase === 'air' && !st._tookOff) {
                st._tookOff = true;
                if (!isUG) StudioVFX.spawnSplash(st.x, surfY, st.z, 6, 0.72);
              }
              if (br.phase === 'plunge' && !st._splashedDown) {
                st._splashedDown = true;
                if (!isUG) StudioVFX.spawnSplash(st.x, surfY, st.z, 10, 0.95);
              }
              if (br.spdMul > 1.1) {
                const jnx = st.x + Math.sin(st.yaw) * 0.56 * br.spdMul * dt;
                const jnz = st.z + Math.cos(st.yaw) * 0.56 * br.spdMul * dt;
                if (isUG || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(jnx, jnz)) >= 0.10) { st.x = jnx; st.z = jnz; }
              }
            }
          } else if (!isUG && !isFrozen && auto) {
            st.breachCd -= dt;
            if (st.breachCd <= 0) {
              st.breachCd = 7.5 + Math.random() * 9.5;
              const noObs = !(typeof HK !== 'undefined' && HK.Collide && HK.Collide.built && HK.Collide.penetration({ x: st.x, z: st.z, y: st.y, r: 0.35, h: 0.30, aquatic: true }));
              if (localDepth >= 0.28 && noObs) {
                st.jumpT = 0; st._tookOff = false; st._splashedDown = false;
                st.jumpH = 0.44 + Math.random() * 0.20;
                st.jumpDir = Math.random() > 0.5 ? 1 : -1;
              }
            }
          }

          // 动态深度夹紧：永远保持在水面之下且河床之上，随水位顺滑下潜/回升
          const curBedY = isUG ? POND_BED_Y : ((typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y);
          const minSafeY = curBedY + 0.045;
          const maxSafeY = Math.max(minSafeY, surfY - 0.055);
          const wantSwimY = isUG ? (baseY + (m.cfg.yOff || 0)) : clamp(surfY - 0.28 + (m.cfg.yOff || 0), minSafeY, maxSafeY);
          const dyClimb = wantSwimY - st.y;
          st.y = mix(st.y, wantSwimY, Math.min(1, dt * 5.0));
          if (st.jumpT < 0) wantPitch = clamp(-dyClimb * 1.4, -0.32, 0.32);

          st.pitch = mix(st.pitch, wantPitch, Math.min(1, dt * 14.0));
          st.roll = mix(st.roll, st.jumpT >= 0 ? jumpRoll : 0, Math.min(1, dt * 12.0));

          const mvX = st.x - prevX, mvZ = st.z - prevZ;
          if (Math.hypot(mvX, mvZ) > 1e-5) {
            const fd = HK.Face.forwardDot(st.yaw, mvX, mvZ, 'z');
            if (fd < 0.55) st.yaw = rotateYawSmooth(st.yaw, Math.atan2(mvX, mvZ), 10.0, dt);
          }
          m.holder.position.set(st.x, st.y + Math.sin(t * 2.1 + m.idx) * 0.010 + jy, st.z);
          m.holder.rotation.set(st.pitch, st.yaw, st.roll);

          waveFreq = (isHover ? 3.2 : isBurst ? 19.0 : 8.2) * (st.jumpT >= 0 ? jumpTailMul : 1.0);
          waveAmp  = isHover ? 0.35 : isBurst ? 1.35 : 0.85;
        }
        // 振幅必须**渐变**：动作一切换就从 0.85 跳到 1.35，摆尾幅度当帧变大 → 尾鳍单帧跳 0.4rad。
        // 频率可以随便切（相位是积分的，不会跳），振幅不行。
        // 全局鱼间硬分离碰撞（顺势改向不颤抖 + 不推上干岸 + 分离后再执行实心障碍硬解算）
        if (!isUG && m.poolNode && window.__surfaceFishPool) {
          const _fp = window.__surfaceFishPool;
          for (let pi = 0; pi < _fp.length; pi++) {
            const o = _fp[pi];
            if (o === m.poolNode) continue;
            const odx = st.x - o.x, odz = st.z - o.z, od = Math.hypot(odx, odz);
            const minD = m.poolNode.r + o.r;
            if (od < minD && od > 1e-4) {
              const push = (minD - od) * 0.52;
              const px = st.x + (odx / od) * push, pz = st.z + (odz / od) * push;
              if (isStranded || typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.08) {
                st.x = px; st.z = pz;
              }
              if (!isStranded && st.sepCd <= 0) {
                const awayA = Math.atan2(odx, odz) + 0.35;
                st.tx = st.x + Math.sin(awayA) * 1.4;
                st.tz = st.z + Math.cos(awayA) * 1.4;
                st.sepCd = 0.55;
              }
            }
          }
        }
        if (!isUG && !isStranded && ctx.dynamicAgents) {
          const myR = m.poolNode ? m.poolNode.r : 0.18;
          for (let ai = 0; ai < ctx.dynamicAgents.length; ai++) {
            const da = ctx.dynamicAgents[ai];
            if (!da || (da.isPlayer && !da.active)) continue;
            const daY = (typeof da.y === 'number') ? da.y : surfY;
            if (Math.abs(daY - st.y) > 0.72) continue;
            const adx = st.x - da.x, adz = st.z - da.z, ad = Math.hypot(adx, adz);
            const minD = myR + (da.r || 0.30) + 0.04;
            if (ad < minD && ad > 1e-4) {
              const push = Math.min(0.075, (minD - ad) * 0.85);
              const px = st.x + (adx / ad) * push, pz = st.z + (adz / ad) * push;
              if (typeof pondDepthAt !== 'function' || (surfY - pondDepthAt(px, pz)) >= 0.06) { st.x = px; st.z = pz; }
              if (st.sepCd <= 0) {
                const awayA = Math.atan2(adx, adz) + 0.35;
                st.tx = st.x + Math.sin(awayA) * 1.6;
                st.tz = st.z + Math.cos(awayA) * 1.6;
                st.sepCd = 0.55;
              }
            }
          }
        }
        if (HK.Collide && HK.Collide.built) {
          _fishBody.x = st.x; _fishBody.z = st.z;
          _fishBody.y = st.y;
          HK.Collide.resolveCircle(_fishBody, _fishOut);
          if (_fishOut.hit) {
            st.x = _fishOut.x; st.z = _fishOut.z;
            if (!isStranded) {
              st.tx = centerX + (Math.random() - 0.5) * rx * 0.8;
              st.tz = centerZ + (Math.random() - 0.5) * rz * 0.8;
            }
          }
        }
        m.holder.position.x = st.x; m.holder.position.z = st.z;
        if (!isUG && m.poolNode) {
          const postBedY = (typeof pondDepthAt === 'function') ? pondDepthAt(st.x, st.z) : POND_BED_Y;
          m.poolNode.x = st.x; m.poolNode.z = st.z; m.poolNode.y = m.holder.position.y;
          m.poolNode.stranded = (act === 'stranded_flop') || ((surfY - postBedY) <= 0.03);
        }
        st.ampSm = mix(st.ampSm === undefined ? waveAmp : st.ampSm, waveAmp, Math.min(1, dt * 9.0));
        st.swimPh += dt * waveFreq;
        m.fish.updateSwimWave(st.swimPh, st.ampSm, isHover);

        if ((auto || m.idx > 0) && st.jumpT < 0) {
          st.timer -= dt;
          if (st.timer <= 0) {
            // 同一群鱼共用一个脱同步令牌：不会三条同时急停/同时加速
            if (fishDs.claim(m.idx, t)) {
              st.action = fishDs.pick(m.idx, loopActs);
              st.timer = st.action === 'hover_pause' ? (1.8 + Math.random() * 1.4) : (3.0 + Math.random() * 2.6);
              fishDs.commit(m.idx, t, st.action, [2.4, 5.0]);
            } else st.timer = 0.15;
          }
        }
      }
    });
    return {
      id: entityId, name, loopActions: loopActs, interactActions: interactActs,
      actions: [...loopActs, ...interactActs], root: lead.holder, camOffset: V(0.85, 0.65, 1.05),
      getInfo: () => ({ state: lead.st.jumpT >= 0 ? 'surface_breach' : (EnvState.mode !== 'auto' && EnvState.activeId === entityId && EnvState.lockedAction ? EnvState.lockedAction : lead.st.action), pos: [lead.holder.position.x, lead.holder.position.y, lead.holder.position.z] }),
      hitMembers: members.map((m) => ({ obj: addHitSphere(m.holder, 0.24, 0, 0, 0), onHit: triggerScatter })),
      interact: triggerScatter
    };
  }

  // H. v2.7 高精清溪河鱼群（3 条独立流线银青溪鱼 + 5 骨行波 + 100% 正向游动）
  function createRiverFish() {
    // 鱼群中心来自场景清单：以前写死旧池心 2.35/0.05，池塘东移 4.25m 之后整群鱼在草地上「游」
    const _P = HKSceneMap.MAP.pond;
    return createFishSchool('fish_surface_schools', '清溪河鱼群(3条行波精模)', -0.60, -23.40, 3.10, 1.95, (_P.levelY - 0.10), [
      { scale: 1.00, plump: 0.90, backHex: '#4a7a6e', midHex: '#7da698', bellyHex: '#eef2ec', finInt: 0xd8e6dc, tailLen: 1.00, pecLen: 0.95, yOff:  0.00 },
      { scale: 0.88, plump: 0.88, backHex: '#568074', midHex: '#88afa2', bellyHex: '#f0f4ee', finInt: 0xdceae0, tailLen: 0.96, pecLen: 0.90, yOff: -0.03 },
      { scale: 0.94, plump: 0.92, backHex: '#426e64', midHex: '#729a8c', bellyHex: '#eaece6', finInt: 0xd2e2d8, tailLen: 1.02, pecLen: 0.95, yOff:  0.02 }
    ], {
      phaseOff: 0.4,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['burst_dart', 'surface_breach'],
      toast: '清溪河鱼群受惊甩尾急游，领头溪鱼跃出水面荡起一圈涟漪！'
    });
  }

  // I. 原版蝾螈与凤蝶

  return { createFish, createFishSchool, createRiverFish };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.WorldState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __fish_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__fish_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/fish.js ========== */
/* ========== src/animals/salamander.js ========== */
/* ============================================================================
 * salamander.js —— 溶洞蓝斑水蝾螈（6 骨行波躯尾 + 6 束珊瑚羽状外鳃）
 * ----------------------------------------------------------------------------
 * 由 butterfly-cave.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L14–L336 + entity L601–L608
 * ========================================================================== */
'use strict';
  let _salaWp = null;
  HKAnimalCtx.require(["sceneMap","scene","EnvState","WorldState","animators","StudioVFX","showToast","globalNightK"], 'salamander.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __salamander_exports = (function (ctx, scene, EnvState, WorldState, animators, StudioVFX, showToast, globalNightK) {
  function createSalamander() {
    // === v3.0 高精三渲二日系萌系溶洞蓝斑水蝾螈（6 骨行波躯尾 + 256px 湿润荧光斑皮纹 + 6 束珊瑚羽状外鳃 + 4 蹼足对角步态 + 吐荧光水泡/钻池潜匿）===
    // 直接栖息在清澈池塘内的水下浅石上（彻底移除草地上的黑圆盘！）
    // 上岸点与跳水点都来自场景清单（以前写死 4.38/0.42 与 3.15/0.56，池塘东移后蝾螈就爬在草地上了）
const SALA = ctx.anchor('pond.salamander', 'salamander.js');
const salaLand = { x: SALA.x, y: SALA.y, z: SALA.z }; const salaHome = salaLand;
// 跳水落点与池心参照：都相对上岸点、按池塘放大倍数换算（旧值是把池塘当没放大时写死的）
const SPLASH = { x: SALA.x - 1.85, z: SALA.z + 0.21 };
const SALA_POOL = { x: ctx.sceneMap.pond.cx + 0.95, z: ctx.sceneMap.pond.cz + 0.15 };
// 潜水深度也来自清单：池底往上 0.11m / 0.20m（以前写死 -0.24 / -0.26，池塘改深就穿底）
const POND = ctx.sceneMap.pond;
const SALA_DEEP = POND.bedY + 0.11;
const SALA_DEEP2 = POND.bedY + 0.09;
const SALA_SHALLOW = POND.bedY + 0.20;
    const sala = group(ctx.animalRoot, salaHome.x, salaHome.y, salaHome.z, 'cave_salamander_bats');
    const salaRoot = group(sala, 0, 0, 0);
    const salaTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#a8cad4'; ctx.fillRect(0, 0, w, h);
      const drawBack = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#2a4d64'); g.addColorStop(0.75, '#3b6a84'); g.addColorStop(1, 'rgba(59,106,132,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), h);
      };
      drawBack(0, w * 0.38); drawBack(w, w * 0.62);
      ctx.fillStyle = '#2d536c'; ctx.fillRect(0, h * 0.78, w, h * 0.22);
      const spots = [[0.06,0.22,9],[0.92,0.30,10],[0.12,0.44,11],[0.86,0.52,10],[0.08,0.62,12],[0.90,0.68,11],[0.18,0.74,9],[0.82,0.82,8],[0.05,0.86,7]];
      for (const [sx, sy, sr] of spots) {
        const rg = ctx.createRadialGradient(w*sx, h*sy, 2, w*sx, h*sy, sr * 1.45);
        rg.addColorStop(0, '#c8fff8'); rg.addColorStop(0.55, '#5cf2de'); rg.addColorStop(1, 'rgba(92,242,222,0)');
        ctx.fillStyle = rg; ctx.beginPath(); ctx.arc(w*sx, h*sy, sr * 1.45, 0, Math.PI * 2); ctx.fill();
      }
    });
    const salaSkinMat = new T.MeshPhongMaterial({ map: salaTex, shininess: 68, specular: 0x8ad8e0, emissive: new T.Color(0x14585c), emissiveIntensity: 0.1 });
    const salaLoft = createSkinnedLoftBody(salaRoot, salaSkinMat, [
      { p: [0, 0.016, -0.220], rw: 0.005, rh: 0.014, flat: 0.0 },
      { p: [0, 0.018, -0.155], rw: 0.011, rh: 0.018, flat: 0.0 },
      { p: [0, 0.022, -0.095], rw: 0.020, rh: 0.020, flat: 0.06 },
      { p: [0, 0.028, -0.040], rw: 0.036, rh: 0.028, flat: 0.18 },
      { p: [0, 0.030,  0.028], rw: 0.038, rh: 0.030, flat: 0.20 },
      { p: [0, 0.030,  0.082], rw: 0.030, rh: 0.025, flat: 0.10 },
      { p: [0, 0.034,  0.125], rw: 0.044, rh: 0.030, flat: 0.14 },
      { p: [0, 0.029,  0.165], rw: 0.036, rh: 0.022, flat: 0.12 },
      { p: [0, 0.025,  0.180], rw: 0.019, rh: 0.013, flat: 0.04 }
    ], 42, 24, 6, V(0, 1, 0), 0.76);
    const [sbTailTip, sbTailMid, sbPelvis, sbTorso, sbChest, sbHead] = salaLoft.bones;
    const [spTailTip, spTailMid, spPelvis, spTorso, spChest, spHead] = salaLoft.bonePos;

    const finSalaMat = new T.MeshPhongMaterial({ color: 0x62d8ce, transparent: true, opacity: 0.56, side: T.DoubleSide, depthWrite: false, shininess: 90 });
    const tailCrestShape = new T.Shape();
    tailCrestShape.moveTo(0.08, 0.014);
    tailCrestShape.quadraticCurveTo(-0.02, 0.046, -0.115, 0.036);
    tailCrestShape.quadraticCurveTo(-0.155, 0.016, -0.138, -0.014);
    tailCrestShape.quadraticCurveTo(-0.075, -0.020, 0.02, -0.008);
    tailCrestShape.closePath();
    const tcGeo = new T.ShapeGeometry(tailCrestShape, 12);
    tcGeo.rotateY(-Math.PI * 0.5);
    const tailCrest = mesh(tcGeo, finSalaMat, sbTailMid, false, false);
    tailCrest.position.set(0, 0.020 - spTailMid.y, -0.115 - spTailMid.z);

    const sHeadAnc = group(sbHead, 0, 0.030 - spHead.y, 0.132 - spHead.z);
    for (const sx of [-1, 1]) {
      const eg = group(sHeadAnc, sx * 0.025, 0.010, 0.024);
      ellipsoid(eg, toon(0x14181e), 0, 0, 0, 0.0072, 0.0074, 0.0072, highResSphere);
      ellipsoid(eg, toon(0xffffff), sx * 0.0024, 0.0030, 0.0046, 0.0026, 0.0026, 0.0024, highResSphere);
    }
    const salaMouth = ellipsoid(sHeadAnc, toon(0xd86c7a), 0, -0.004, 0.046, 0.012, 0.002, 0.006, highResSphere);
    salaMouth.scale.set(0.011, 0.0022, 0.006);

    const gillStemMat = toon(0xd8566a), gillFluffMat = toon(0xf28898);
    const salaGills = [];
    for (const sx of [-1, 1]) {
      for (let g = 0; g < 3; g++) {
        const gp = group(sHeadAnc, sx * 0.034, 0.004 + g * 0.006, -0.018 - g * 0.009);
        const angY = sx * (0.28 + g * 0.26);
        const angZ = sx * (0.35 - g * 0.28);
        gp.rotation.set(0, angY, angZ);
        cylinder(gp, gillStemMat, [0, 0, 0], [sx * 0.046, 0.012, -0.006], 0.0038, 6);
        for (let k = 1; k <= 3; k++) {
          const fk = k / 3.4;
          ellipsoid(gp, gillFluffMat, sx * 0.046 * fk, 0.012 * fk + 0.005, -0.006 * fk, 0.0042, 0.0075, 0.0038, highResSphere);
          ellipsoid(gp, gillFluffMat, sx * 0.046 * fk, 0.012 * fk - 0.004, -0.006 * fk - 0.003, 0.0038, 0.0065, 0.0035, highResSphere);
        }
        salaGills.push({ gp, sx, g, baseY: angY, baseZ: angZ });
      }
    }

    const legMat = toon(0x366078), toeMat = toon(0x4a7b94);
    const makeSalaLeg = (parentBone, pRef, sx, lz, isFront) => {
      const hip = group(parentBone, sx * 0.030, 0.018 - pRef.y, lz - pRef.z);
      ellipsoid(hip, legMat, sx * 0.016, -0.006, 0.002, 0.020, 0.010, 0.011, highResSphere);
      const foot = group(hip, sx * 0.032, -0.014, 0.006);
      ellipsoid(foot, toeMat, 0, 0, 0, 0.011, 0.006, 0.012, highResSphere);
      const toes = isFront ? [-0.007, -0.002, 0.003, 0.008] : [-0.008, -0.003, 0.002, 0.007];
      for (const tx of toes) ellipsoid(foot, toeMat, tx, -0.001, 0.012, 0.0032, 0.0028, 0.0068, highResSphere);
      return { hip, sx, isFront };
    };
    const salaLegs = [
      makeSalaLeg(sbChest,  spChest,  -1,  0.048, true),
      makeSalaLeg(sbChest,  spChest,   1,  0.048, true),
      makeSalaLeg(sbPelvis, spPelvis, -1, -0.048, false),
      makeSalaLeg(sbPelvis, spPelvis,  1, -0.048, false)
    ];

    const salaBubbles = [];
    const bubbleMat = new T.MeshPhongMaterial({ color: 0xb8fff8, transparent: true, opacity: 0.72, shininess: 140, specular: 0xffffff });
    for (let i = 0; i < 4; i++) {
      const bm = new T.Mesh(highResSphere, bubbleMat);
      bm.scale.setScalar(0.012 + i * 0.003); bm.visible = false; scene.add(bm);
      salaBubbles.push({ m: bm, t: -1, vx: 0, vz: 0, sx: 0, sy: 0, sz: 0 });
    }
    const spawnSalaBubbles = () => {
      const wp = (_salaWp || (_salaWp = new T.Vector3())); sHeadAnc.getWorldPosition(wp);
      salaBubbles.forEach((b, idx) => {
        b.t = -idx * 0.16; b.sx = wp.x; b.sy = wp.y + 0.02; b.sz = wp.z;
        b.vx = (Math.random() - 0.5) * 0.08; b.vz = (Math.random() - 0.5) * 0.08;
      });
    };

    addHitSphere(sala, 0.24, 0, 0.04, 0);
    if (ctx.dynamicAgents && !ctx.dynamicAgents.some((a) => a.id === 'cave_salamander_bats')) ctx.dynamicAgents.push({ id: 'cave_salamander_bats', x: salaLand.x, z: salaLand.z, r: 0.22, ring: null, aquatic: true });
    const salaSt = {
      action: 'gill_flutter', timer: 3.8, lastSeq: -1,
      px: salaLand.x, py: salaLand.y, pz: salaLand.z, yaw: (Number.isFinite(SALA.yaw) ? SALA.yaw : 0.5),
      crawlPh: 0, bubbleT: -1, diveT: -1, swimT: -1, clicks: 0, clickDecay: 0,
      walkPh: 0, legGate: 0,
      boneSmooth: { hX: 0, hY: 0, cY: 0, tY: 0, pY: 0, tmY: 0, ttY: 0 }
    };
    /**
     * 蝾螈专用：朝目标点转身，返回「对齐闸门」(0..1)。
     * 闸门 = cos(目标朝向 - 当前朝向) 夹到 0..1：没转过来就一步不挪，
     * 于是贴地爬/入水游都不可能横挪或倒爬。
     */
    const salaFaceToward = (tx, tz, dt, rate) => {
      const ix = tx - salaSt.px, iz = tz - salaSt.pz;
      if (Math.hypot(ix, iz) < 1e-5) return 1;
      const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
      const gate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - salaSt.yaw)));
      salaSt.yaw = HK.Face.turnYaw(salaSt.yaw, wantYaw, Math.min(rate, 9.0), dt);
      return gate;
    };
    const triggerSalaInteract = () => {
      if (salaSt.diveT >= 0) return;
      salaSt.clicks++; salaSt.clickDecay = 4.5;
      if (salaSt.clicks >= 2) {
        salaSt.clicks = 0; salaSt.diveT = 0; salaSt.swimT = -1;
        StudioVFX.spawnSplash(mix(salaLand.x, SALA_POOL.x, 0.55), ctx.poolY, mix(salaLand.z, SALA_POOL.z, 0.55), 10);
        showToast('岸上蓝斑小蝾螈受惊，轻盈跃入池塘水底藏匿！');
      } else {
        salaSt.bubbleT = 0; spawnSalaBubbles();
        showToast('岸边蓝斑小蝾螈抬头吐出一串发光小水泡（再点一次会爬下水塘藏匿）！');
      }
    };
    let salaLastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - salaLastT)); salaLastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'cave_salamander_bats') ? EnvState.lockedAction : null;
      if (salaSt.clickDecay > 0) { salaSt.clickDecay -= dt; if (salaSt.clickDecay <= 0) salaSt.clicks = 0; }

      if (lock && salaSt.lastSeq !== EnvState.actionSeq) {
        salaSt.lastSeq = EnvState.actionSeq;
        if (lock === 'bubble_yawn') { salaSt.bubbleT = 0; spawnSalaBubbles(); }
        if (lock === 'dive_hide') { salaSt.diveT = 0; StudioVFX.spawnSplash(SALA.x - 1.23, ctx.poolY, SALA.z + 0.14, 10); }
        if (lock === 'water_swim') { salaSt.swimT = 0; }
      }

      for (const b of salaBubbles) {
        if (b.t >= -0.8) {
          b.t += dt;
          if (b.t >= 0 && b.t < 1.35) {
            b.m.visible = true;
            const u = b.t / 1.35;
            b.m.position.set(b.sx + b.vx * b.t + Math.sin(t * 6 + u * 5) * 0.010, b.sy + u * 0.30, b.sz + b.vz * b.t);
            b.m.scale.setScalar((0.010 + u * 0.007) * (1 - u * 0.35));
          } else if (b.t >= 1.35) { b.m.visible = false; b.t = -1; }
        }
      }

            salaSkinMat.emissiveIntensity = mix(0.08, 0.55, globalNightK.value);
      const salaWinter = (auto && !lock && (EnvState.weather === 'snow' || EnvState.weather === 'snowAfter' || WorldState.iceThickness > 0.35));
      const salaRainy  = (EnvState.weather === 'rain' || EnvState.weather === 'sunshower');
      const act = salaWinter ? 'winter_hibernate' : (salaSt.diveT >= 0 ? 'dive_hide' : (salaSt.bubbleT >= 0 ? 'bubble_yawn' : (lock || salaSt.action)));
      // 每段动作的第一帧都假定「我已经在段首位置」—— 实际上上一段可能把虫留在塘里/石头上。
      // 记下进入本段时的位置，前 0.28s 从那里过渡过去，否则 dive_hide 开头那一帧直接跨 0.74m。
      if (act !== salaSt.actPrev) {
        salaSt.actPrev = act;
        salaSt.actT = 0;
        salaSt.clipFrom = { x: salaSt.px, y: salaSt.py, z: salaSt.pz };
      }
      salaSt.actT = (salaSt.actT || 0) + dt;
      const prevX = salaSt.px, prevZ = salaSt.pz;
      // 真实两栖水蝾螈微幅自然姿态：躯干稳重仅微弯（0.02~0.04 rad），仅尾端柔和轻摆（0.08~0.16 rad），绝不像鱼一样猛扭！
      let waveFreq = 1.2, bodyAmp = 0.015, tailAmp = 0.06, legsTucked = false, crawlAmp = 0, mouthOpen = 0.25, headLift = 0, bodyPitch = 0, bodyRoll = 0;

      if (act === 'winter_hibernate') {
        salaSt.px = mix(salaSt.px, SALA_POOL.x, dt * 1.8); salaSt.pz = mix(salaSt.pz, SALA_POOL.z, dt * 1.8);
        salaSt.py = mix(salaSt.py, SALA_DEEP2, dt * 2.2);
        waveFreq = 1.0; bodyAmp = 0.01; tailAmp = 0.04; legsTucked = true;
      } else if (act === 'dive_hide') {
        salaSt.diveT += dt;
        const total = 4.6, u = clamp(salaSt.diveT / total, 0, 1);
        if (u < 0.28) {
          const k = u / 0.28, s = k * k * (3 - 2 * k);
          salaSt.px = mix(salaLand.x, SALA_POOL.x, s);
          salaSt.pz = mix(salaLand.z, SALA_POOL.z, s);
          const _sgD = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
          salaSt.py = k < 0.40 ? (_sgD + 0.002) : mix(_sgD + 0.002, SALA_DEEP, (k - 0.40) / 0.60);
          bodyPitch = Math.sin(k * Math.PI) * 0.18;
          waveFreq = 4.2; bodyAmp = 0.045; tailAmp = 0.15; legsTucked = (k > 0.38); crawlAmp = (k <= 0.38 ? 0.45 : 0);
        } else if (u < 0.72) {
          const k = (u - 0.28) / 0.44;
          salaSt.px = SALA_POOL.x + Math.sin(k * Math.PI) * 0.04;
          salaSt.pz = SALA_POOL.z - Math.sin(k * Math.PI) * 0.03;
          const _sDBed = (typeof pondDepthAt === 'function') ? pondDepthAt(salaSt.px, salaSt.pz) : SALA_DEEP;
          salaSt.py = Math.max(_sDBed + 0.008, Math.min(SALA_DEEP, ctx.poolY - 0.04));
          waveFreq = 1.5; bodyAmp = 0.015; tailAmp = 0.06; legsTucked = true;
        } else {
          const k = (u - 0.72) / 0.28, s = k * k * (3 - 2 * k);
          salaSt.px = mix(SALA_POOL.x, salaLand.x, s);
          salaSt.pz = mix(SALA_POOL.z, salaLand.z, s);
          const _sgR = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
          salaSt.py = k > 0.60 ? (_sgR + 0.002) : mix(SALA_DEEP, _sgR + 0.002, k / 0.60);
          bodyPitch = -Math.sin(k * Math.PI) * 0.16;
          waveFreq = 3.6; bodyAmp = 0.035; tailAmp = 0.12; legsTucked = (k < 0.62); crawlAmp = (k >= 0.62 ? 0.45 : 0);
        }
        if (u >= 1) { salaSt.diveT = -1; if (lock === 'dive_hide') EnvState.lockedAction = null; }
      } else if (act === 'water_swim') {
        if (salaSt.swimT < 0) salaSt.swimT = 0;
        salaSt.swimT += dt;
        const total = 5.8, u = clamp(salaSt.swimT / total, 0, 1);
        const env = Math.sin(u * Math.PI);
        const ang = u * TAU;
        const tx = mix(salaLand.x, SALA_POOL.x + 0.075 + Math.cos(ang - 0.4) * 0.42, env);
        const tz = mix(salaLand.z, SALA_POOL.z + Math.sin(ang - 0.4) * 0.34, env);
        const sGate = salaFaceToward(tx, tz, dt, 10.0);
        salaSt.px = mix(salaSt.px, tx, Math.min(1, dt * 5) * sGate);
        salaSt.pz = mix(salaSt.pz, tz, Math.min(1, dt * 5) * sGate);
        // 入水 S 波潜游：四足改成「划水」（旧版把腿整段收拢冻住，游动时腿是静止的）
        const _sBed = (typeof pondDepthAt === 'function') ? pondDepthAt(salaSt.px, salaSt.pz) : SALA_DEEP;
        const _sCap = Math.max(_sBed + 0.008, Math.min(SALA_SHALLOW, ctx.poolY - 0.04));
        const _sTargetY = ctx.lowWaterMode ? (_sBed + 0.004) : mix(_sBed + 0.004, _sCap, env);
        salaSt.py = mix(salaSt.py, _sTargetY, Math.min(1, dt * 8.0));
        waveFreq = 4.0; bodyAmp = 0.04; tailAmp = 0.14; legsTucked = false; crawlAmp = 1.0;
        if (u >= 1) { salaSt.swimT = -1; if (auto) salaSt.action = 'gill_flutter'; }
      } else if (act === 'laze_crawl') {
        salaSt.crawlPh += dt * 0.80;
        const tx = salaLand.x + Math.sin(salaSt.crawlPh) * 0.15;
        const tz = salaLand.z + Math.cos(salaSt.crawlPh * 0.75) * 0.11;
        // 贴地扭爬的路径是个来回摆的李萨如曲线，掉头处的切线会反 180°。
        // 先朝目标转身、转过来才挪 —— 蝾螈真实也是「扭一下头再挪一步」，不会倒着蹭。
        const cGate = salaFaceToward(tx, tz, dt, 10.0);
        salaSt.px = mix(salaSt.px, tx, dt * 3.0 * cGate);
        salaSt.pz = mix(salaSt.pz, tz, dt * 3.0 * cGate);
        const _sgCrawl = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
        salaSt.py = mix(salaSt.py, _sgCrawl + 0.002, Math.min(1, dt * 10));
        waveFreq = 2.6; bodyAmp = 0.03; tailAmp = 0.09; crawlAmp = 1.0;
        bodyRoll = Math.sin(t * 2.6) * 0.025;
      } else if (act === 'bubble_yawn') {
        if (salaSt.bubbleT < 0) { salaSt.bubbleT = 0; spawnSalaBubbles(); }
        salaSt.bubbleT += dt;
        const u = clamp(salaSt.bubbleT / 1.5, 0, 1);
        const k = Math.sin(u * Math.PI);
        headLift = -0.22 * k; mouthOpen = 0.25 + k * 2.0;
        waveFreq = 2.6; bodyAmp = 0.04; tailAmp = 0.15;
        if (u >= 1) { salaSt.bubbleT = -1; if (lock === 'bubble_yawn') EnvState.lockedAction = null; }
      } else {
        // 静趴摇鳃时也会慢慢蹭回湿石原位；这一段同样要走「先转身再挪」的闸门，
        // 否则回位那半秒里身体朝向还没转过来就平移 —— 审计里就是 gill_flutter 倒着挪。
        const gGate = salaFaceToward(salaLand.x, salaLand.z, dt, 8.0);
        salaSt.px = mix(salaSt.px, salaLand.x, dt * 3.0 * gGate);
        salaSt.pz = mix(salaSt.pz, salaLand.z, dt * 3.0 * gGate);
        const _sgIdle = (typeof pondDepthAt === 'function') ? Math.max(SALA_DEEP, pondDepthAt(salaSt.px, salaSt.pz)) : salaLand.y;
        salaSt.py = mix(salaSt.py, _sgIdle + 0.002, Math.min(1, dt * 8.0));
        waveFreq = 1.4; bodyAmp = 0.025; tailAmp = 0.12;
      }

      // 段首过渡：从「上一段结束时所在的位置」混到本段应有的位置（0.28s，smoothstep）。
      // 没有这一层，dive_hide / winter_hibernate 开头会把虫瞬移回段首坐标。
      if (salaSt.clipFrom && salaSt.actT < 0.28) {
        const sx = clamp(salaSt.actT / 0.28, 0, 1), sf = sx * sx * (3 - 2 * sx);
        salaSt.px = mix(salaSt.clipFrom.x, salaSt.px, sf);
        salaSt.py = mix(salaSt.clipFrom.y, salaSt.py, sf);
        salaSt.pz = mix(salaSt.clipFrom.z, salaSt.pz, sf);
      }

      const dx = salaSt.px - prevX, dz = salaSt.pz - prevZ;
      if (act !== 'laze_crawl') {
        // （laze_crawl / water_swim 的朝向已经在各自分支里按目标方向转过并带闸门了）
        if (Math.hypot(dx, dz) > 0.0004) {
          salaSt.yaw = rotateYawSmooth(salaSt.yaw, Math.atan2(dx, dz), 10.0, dt);
        } else if (act === 'gill_flutter') {
          salaSt.yaw = rotateYawSmooth(salaSt.yaw, SALA.yaw + Math.sin(t * 0.4) * 0.12, 2.5, dt);
        }
      }

      sala.position.set(salaSt.px, salaSt.py, salaSt.pz);
      sala.rotation.set(bodyPitch, salaSt.yaw, bodyRoll);

      // 平滑过渡到目标骨骼角度（杜绝动作切换抽搐，整体协调柔顺！）
      const ph = t * waveFreq;
      const bs = salaSt.boneSmooth, sm = Math.min(1, dt * 10.0);
      bs.hX  = mix(bs.hX,  headLift, sm);
      bs.hY  = mix(bs.hY,  Math.sin(ph) * bodyAmp * 0.45, sm);
      bs.cY  = mix(bs.cY,  Math.sin(ph - 0.5) * bodyAmp * 0.85, sm);
      bs.tY  = mix(bs.tY,  Math.sin(ph - 1.0) * bodyAmp * 1.15, sm);
      bs.pY  = mix(bs.pY,  Math.sin(ph - 1.5) * tailAmp * 0.55, sm);
      bs.tmY = mix(bs.tmY, Math.sin(ph - 2.1) * tailAmp * 0.85, sm);
      bs.ttY = mix(bs.ttY, Math.sin(ph - 2.7) * tailAmp * 1.10, sm);

      sbHead.rotation.set(bs.hX, bs.hY, 0);
      sbChest.rotation.y = bs.cY;
      sbTorso.rotation.y = bs.tY;
      sbPelvis.rotation.y = bs.pY;
      sbTailMid.rotation.y = bs.tmY;
      sbTailTip.rotation.y = bs.ttY;
      salaMouth.scale.set(0.011, 0.0020 + (mouthOpen - 0.25) * 0.0032, 0.006);

      const gillFreq = (act === 'bubble_yawn') ? 9.5 : 3.2;
      for (const gl of salaGills) {
        const gw = Math.sin(t * gillFreq - gl.g * 0.65) * 0.18;
        gl.gp.rotation.y = gl.baseY + gl.sx * gw;
        gl.gp.rotation.z = gl.baseZ + gl.sx * gw * 0.45;
      }
      // —— 四足：步频由「真实位移」驱动 ——
      // 旧版两个毛病叠在一起，远看就是「移动时腿完全不动」：
      //   ① 入水/下潜把 legsTucked 置真，整段游动腿被冻在收拢姿（水蝾螈游动其实四足在划水）；
      //   ② 岸上爬用时间算相位、幅度只有 0.46×0.5≈0.23 rad，脚掌前后只挪 1.7cm，比身体摆动还小。
      // 现在：相位 = 走过的距离（不挪就不迈腿，顺带杜绝原地踏步）；岸上走 / 水里划两套幅度
      // 都给到脚掌前后 ~4cm、抬脚 ~1.7cm；静止时幅度平滑收 0，腿回中立位而不是冻在半步上。
      const salSpd = Math.hypot(dx, dz) / Math.max(dt, 1e-4);
      const legGateT = legsTucked ? 0 : Math.min(1, salSpd / 0.030);
      salaSt.legGate = mix(salaSt.legGate, legGateT, Math.min(1, dt * 9));
      salaSt.walkPh += Math.hypot(dx, dz) / 0.072 * TAU;   // 身体前进 7.2cm = 一个完整步态周期
      const legGate = salaSt.legGate * (crawlAmp > 0.2 ? 1.0 : 0.55);
      const paddle = (act === 'water_swim' && !legsTucked);
      for (const lg of salaLegs) {
        if (legsTucked) {
          lg.hip.rotation.y = mix(lg.hip.rotation.y, -lg.sx * 1.02, dt * 9);
          lg.hip.rotation.z = mix(lg.hip.rotation.z, 0, dt * 9);
        } else {
          const diagPh = salaSt.walkPh + ((lg.isFront === (lg.sx < 0)) ? 0 : Math.PI);
          // 前后摆（绕 Y，贴着地面跨步）；抬脚（绕 Z，往外抬离石面）
          const swing = paddle ? Math.sin(diagPh) * 0.95 : Math.sin(diagPh) * 0.78;
          const lift = paddle ? Math.max(0, Math.sin(diagPh + Math.PI * 0.5)) * 0.62
                              : Math.max(0, Math.sin(diagPh + Math.PI * 0.5)) * 0.52;
          lg.hip.rotation.y = mix(lg.hip.rotation.y, swing * legGate, Math.min(1, dt * 14));
          lg.hip.rotation.z = mix(lg.hip.rotation.z, lift * legGate * lg.sx, Math.min(1, dt * 14));
        }
      }

      if (auto && salaSt.diveT < 0 && salaSt.bubbleT < 0 && salaSt.swimT < 0) {
        salaSt.timer -= dt;
        if (salaSt.timer <= 0) {
          const pool = salaRainy ? ['laze_crawl', 'water_swim', 'bubble_yawn'] : ['gill_flutter', 'laze_crawl', 'water_swim'];
          salaSt.action = pool[Math.floor(Math.random() * pool.length)];
          salaSt.timer = 4.0 + Math.random() * 2.6;
        }
      }
    });

    return [
      { id: 'cave_salamander_bats', name: '溶洞蓝斑水蝾螈(6骨精模)', loopActions: ['gill_flutter','laze_crawl','water_swim'], interactActions: ['bubble_yawn','dive_hide'], actions: ['gill_flutter','laze_crawl','water_swim','bubble_yawn','dive_hide'], root: sala, targetOffsetY: 0.04, camOffset: V(0.45, 0.34, 0.56), getInfo: () => ({ state: salaSt.diveT >= 0 ? 'dive_hide' : (salaSt.bubbleT >= 0 ? 'bubble_yawn' : salaSt.action), pos: [sala.position.x, sala.position.y, sala.position.z] }),
        // 位移停滞看门狗：贴地爬/入水游一步没挪动就回湿石趴着摇鳃，别原地划腿
        onStall: (state) => {
          if (state !== 'laze_crawl' && state !== 'water_swim') return;
          salaSt.action = 'gill_flutter'; salaSt.timer = 3.0;
          salaSt.swimT = -1; salaSt.crawlPh = 0;
        },
        interact: triggerSalaInteract },
    ];
  }

  return { createSalamander };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.WorldState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.globalNightK);
Object.assign(globalThis, __salamander_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__salamander_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/salamander.js ========== */
/* ========== src/animals/butterfly.js ========== */
/* ============================================================================
 * butterfly.js —— 彩蝶群（4 变体：金羽凤蝶 / 琉璃青凤蝶 / 樱粉蝶 / 奶油小黄蝶）
 * ----------------------------------------------------------------------------
 * 由 butterfly-cave.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L337–L599 + entity L609–L611
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","showToast","createDeparture","isHarshWeather"], 'butterfly.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __butterfly_exports = (function (ctx, scene, EnvState, animators, showToast, createDeparture, isHarshWeather) {
  function createButterflies() {
    // === v2.8 纯正三渲二日系动画彩蝶（4 种高颜值平涂变体：金羽凤蝶 / 琉璃青凤蝶 / 樱粉蝶 / 奶油小黄蝶）===
    const createAnimeButterfly = (parentGrp, cfg) => {
      const bRoot = group(parentGrp, 0, 0, 0);
      bRoot.scale.setScalar(cfg.scale || 1.0);
      const bodyMat = toon(cfg.bodyInt || 0x2c2426);
      // 极简优雅三渲二细躯干 + 两根弯弧小触角
      ellipsoid(bRoot, bodyMat, 0, 0, -0.012, 0.0055, 0.0055, 0.032, highResSphere);
      ellipsoid(bRoot, bodyMat, 0, 0.002, 0.022, 0.0070, 0.0070, 0.0075, highResSphere);
      for (const sx of [-1, 1]) {
        const antGeo = createTaperedWhiskerGeo([[sx * 0.003, 0.005, 0.026], [sx * 0.012, 0.016, 0.044], [sx * 0.019, 0.021, 0.056]], 0.0014, 6, 4);
        mesh(antGeo, bodyMat, bRoot, false, false);
      }

      // 4 款截然不同的三渲二日系动漫蝶翼花纹（swallowtail / morpho / sakura / asagi）
      const wingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        if (cfg.kind === 'swallowtail') {
          // 1. 金羽凤蝶：黑框+亮金底+径向黑色翅筋+边缘奶油星点+尾端赤红眼斑
          ctx.fillStyle = '#251e1e'; ctx.fillRect(0, 0, w, h);
          const g = ctx.createRadialGradient(w * 0.20, h * 0.50, 8, w * 0.36, h * 0.50, w * 0.66);
          g.addColorStop(0, '#fff098'); g.addColorStop(0.70, '#f4bc38'); g.addColorStop(1, '#d88c1e');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(w * 0.38, h * 0.50, w * 0.42, h * 0.38, 0, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = '#251e1e'; ctx.lineWidth = 7;
          for (const ang of [-0.55, -0.25, 0.05, 0.35, 0.62]) {
            ctx.beginPath(); ctx.moveTo(0, h * 0.50); ctx.lineTo(w * 0.88, h * (0.50 + Math.sin(ang) * 0.55)); ctx.stroke();
          }
          ctx.fillStyle = '#fff8dc';
          for (const [sx, sy] of [[0.84,0.22],[0.88,0.38],[0.88,0.56],[0.82,0.74]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 9, 0, Math.PI*2); ctx.fill(); }
          ctx.fillStyle = '#e84c38'; ctx.beginPath(); ctx.arc(w * 0.68, h * 0.84, 14, 0, Math.PI * 2); ctx.fill();
        } else if (cfg.kind === 'morpho') {
          // 2. 琉璃大蓝闪蝶：深靛黑丝绒宽边 + 璀璨电光蓝金属渐变 + 冰青高光新月带
          ctx.fillStyle = '#1b2238'; ctx.fillRect(0, 0, w, h);
          const g = ctx.createLinearGradient(0, 0, w * 0.85, h);
          g.addColorStop(0, '#8ef8ff'); g.addColorStop(0.45, '#26a8f2'); g.addColorStop(0.85, '#1e5cd4'); g.addColorStop(1, '#1b2238');
          ctx.fillStyle = g;
          ctx.beginPath(); ctx.ellipse(w * 0.34, h * 0.50, w * 0.46, h * 0.41, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(220,252,255,0.65)';
          ctx.beginPath(); ctx.ellipse(w * 0.42, h * 0.34, w * 0.22, h * 0.10, -0.35, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#d4f6ff';
          for (const [sx, sy] of [[0.86,0.30],[0.90,0.48],[0.86,0.66]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 6.5, 0, Math.PI*2); ctx.fill(); }
        } else if (cfg.kind === 'sakura') {
          // 3. 樱粉纹白蝶：奶白粉嫩花瓣底 + 翼尖俏皮炭灰小角 + 软萌双圆樱桃斑
          const g = ctx.createRadialGradient(w * 0.22, h * 0.50, 8, w * 0.45, h * 0.50, w * 0.72);
          g.addColorStop(0, '#fff9fb'); g.addColorStop(0.65, '#ffd4e2'); g.addColorStop(1, '#f29eb8');
          ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#4a3d46';
          ctx.beginPath(); ctx.moveTo(w * 0.65, 0); ctx.lineTo(w, 0); ctx.lineTo(w, h * 0.36); ctx.quadraticCurveTo(w * 0.76, h * 0.24, w * 0.65, 0); ctx.fill();
          ctx.fillStyle = '#e86a92';
          ctx.beginPath(); ctx.arc(w * 0.56, h * 0.46, 16, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.75)';
          ctx.beginPath(); ctx.arc(w * 0.53, h * 0.43, 6, 0, Math.PI * 2); ctx.fill();
        } else {
          // 4. 浅葱斑蝶 (Asagi Madara 日系名蝶)：焦糖栗红宽边 + 冰透浅葱玉色花窗格 + 珍珠白星点！
          ctx.fillStyle = '#6b3226'; ctx.fillRect(0, 0, w, h);
          ctx.fillStyle = '#b4f4ea';
          for (const [cx, cy, rx, ry, rot] of [[0.26,0.38,0.20,0.10,-0.25],[0.30,0.62,0.22,0.11,0.22],[0.56,0.34,0.14,0.08,-0.18],[0.58,0.58,0.15,0.08,0.15]]) {
            ctx.save(); ctx.translate(w*cx, h*cy); ctx.rotate(rot);
            ctx.beginPath(); ctx.ellipse(0, 0, w*rx, h*ry, 0, 0, Math.PI*2); ctx.fill(); ctx.restore();
          }
          ctx.fillStyle = '#eefcf9';
          for (const [sx, sy] of [[0.82,0.22],[0.88,0.40],[0.86,0.60],[0.78,0.78],[0.66,0.86]]) { ctx.beginPath(); ctx.arc(w*sx, h*sy, 8, 0, Math.PI*2); ctx.fill(); }
        }
      });
      const wMat = toon(0xffffff, { map: wingTex, side: T.DoubleSide });

      // 4 款截然不同的蝶翼几何剪影！
      const foreShape = new T.Shape();
      const hindShape = new T.Shape();
      if (cfg.kind === 'swallowtail') {
        // 锐利上扬凤蝶前翅 + 优雅燕尾突后翅
        foreShape.moveTo(0, 0.008);
        foreShape.bezierCurveTo(0.056, 0.095, 0.165, 0.148, 0.188, 0.092);
        foreShape.bezierCurveTo(0.184, 0.036, 0.125, -0.016, 0.020, -0.012);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.082, 0.008, 0.132, -0.032, 0.112, -0.088);
        hindShape.bezierCurveTo(0.102, -0.122, 0.112, -0.158, 0.094, -0.164);
        hindShape.bezierCurveTo(0.080, -0.156, 0.076, -0.118, 0.064, -0.100);
        hindShape.bezierCurveTo(0.034, -0.112, 0.008, -0.076, 0, -0.010);
        hindShape.closePath();
      } else if (cfg.kind === 'morpho') {
        // 宽大华丽的扇形圆翼（大蓝闪蝶）
        foreShape.moveTo(0, 0.010);
        foreShape.bezierCurveTo(0.050, 0.115, 0.155, 0.145, 0.178, 0.068);
        foreShape.bezierCurveTo(0.192, 0.012, 0.140, -0.028, 0.018, -0.014);
        foreShape.closePath();
        hindShape.moveTo(0, 0.006);
        hindShape.bezierCurveTo(0.095, 0.012, 0.150, -0.034, 0.126, -0.106);
        hindShape.bezierCurveTo(0.092, -0.146, 0.028, -0.124, 0, -0.014);
        hindShape.closePath();
      } else if (cfg.kind === 'sakura') {
        // 小巧圆润花瓣翼（樱粉纹白蝶）
        foreShape.moveTo(0, 0.006);
        foreShape.bezierCurveTo(0.045, 0.082, 0.118, 0.106, 0.136, 0.056);
        foreShape.bezierCurveTo(0.144, 0.012, 0.098, -0.018, 0.014, -0.010);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.066, 0.006, 0.106, -0.028, 0.086, -0.084);
        hindShape.bezierCurveTo(0.056, -0.112, 0.016, -0.092, 0, -0.010);
        hindShape.closePath();
      } else {
        // 狭长优雅的斑蝶长翅（浅葱斑蝶）
        foreShape.moveTo(0, 0.008);
        foreShape.bezierCurveTo(0.068, 0.072, 0.175, 0.105, 0.198, 0.054);
        foreShape.bezierCurveTo(0.196, 0.016, 0.132, -0.016, 0.018, -0.010);
        foreShape.closePath();
        hindShape.moveTo(0, 0.004);
        hindShape.bezierCurveTo(0.084, 0.006, 0.138, -0.024, 0.118, -0.078);
        hindShape.bezierCurveTo(0.084, -0.108, 0.022, -0.088, 0, -0.010);
        hindShape.closePath();
      }

      const normUV = (geo, maxX, minY, maxY) => {
        const p = geo.attributes.position, uv = [];
        for (let i = 0; i < p.count; i++) uv.push(clamp(Math.abs(p.getX(i)) / maxX, 0, 1), clamp((p.getY(i) - minY) / (maxY - minY), 0, 1));
        geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      };
      // 蝶翼平面：Shape 的 +Y 是**前缘**（外缘长弧 + 翅尖），+X 是翼展方向。
      // 绕 X 转 -90° 会把 +Y 映射到 -Z —— 前缘朝后、翅尖拖在屁股后面，
      // 于是整只蝶看着在倒着飞（模型本体的头/触角明明在 +Z）。改成 +90°：
      // 前缘 → +Z（前），后翅的燕尾/眼斑 → -Z（后），与本体的头同向。
      const fGeoR = new T.ShapeGeometry(foreShape, 10); normUV(fGeoR, 0.198, -0.028, 0.148); fGeoR.rotateX(Math.PI * 0.5);
      const hGeoR = new T.ShapeGeometry(hindShape, 10); normUV(hGeoR, 0.150, -0.165, 0.014); hGeoR.rotateX(Math.PI * 0.5);
      const fGeoL = fGeoR.clone(); fGeoL.scale(-1, 1, 1);
      const hGeoL = hGeoR.clone(); hGeoL.scale(-1, 1, 1);

      const wings = [];
      for (const sx of [-1, 1]) {
        const wg = group(bRoot, sx * 0.005, 0.005, 0.006);
        mesh(sx > 0 ? fGeoR : fGeoL, wMat, wg, true, false);
        const hm = mesh(sx > 0 ? hGeoR : hGeoL, wMat, wg, true, false);
        hm.position.y = -0.002;
        wings.push(wg);
      }
      // 翅面在机身坐标系里的 z 范围 + 「前缘顶点」的 z（验收用：前缘顶点必须落在 +Z）
      fGeoR.computeBoundingBox(); hGeoR.computeBoundingBox();
      const leadEdgeZ = (geo) => {
        const p = geo.attributes.position; let idx = 0, best = -1e9;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > best) { best = y; idx = i; } }
        return +p.getZ(idx).toFixed(3);   // 形状空间里 y 最大的点 = 前缘（外缘长弧），转过 90° 后应落在 +Z
      };
      const wingSpanZ = {
        fore: [+fGeoR.boundingBox.min.z.toFixed(3), +fGeoR.boundingBox.max.z.toFixed(3)],
        hind: [+hGeoR.boundingBox.min.z.toFixed(3), +hGeoR.boundingBox.max.z.toFixed(3)],
        foreLeadZ: leadEdgeZ(fGeoR), hindLeadZ: leadEdgeZ(hGeoR),
      };
      return { bRoot, wings, wingSpanZ };
    };

    // 花丛中心来自场景清单：池塘一挪，蝴蝶跟着花丛走
const BF = ctx.anchor('pond.butterfly', 'butterfly.js');
const bf = group(ctx.animalRoot, BF.x, 0.65, BF.z, 'insects_and_dusk_flock');
    const bfCfgs = [
      { holder: bf,                            scale: 1.00, kind: 'swallowtail', bodyInt: 0x262020, cx: BF.x + 0.00, cz: BF.z + 0.00, rx: 0.48, rz: 0.40, by: 0.66, ph: 0.0 },
      { holder: group(ctx.animalRoot, BF.x + 0.52, 0.78, BF.z - 0.30), scale: 0.96, kind: 'morpho',      bodyInt: 0x1c2234, cx: BF.x + 0.48, cz: BF.z - 0.31, rx: 0.44, rz: 0.36, by: 0.76, ph: 1.7 },
      { holder: group(ctx.animalRoot, BF.x - 0.50, 0.70, BF.z - 0.20), scale: 0.92, kind: 'sakura',      bodyInt: 0x463a42, cx: BF.x - 0.46, cz: BF.z - 0.21, rx: 0.40, rz: 0.34, by: 0.68, ph: 3.3 },
      { holder: group(ctx.animalRoot, BF.x + 0.18, 0.84, BF.z - 0.47), scale: 0.96, kind: 'asagi',       bodyInt: 0x44241e, cx: BF.x + 0.20, cz: BF.z - 0.47, rx: 0.44, rz: 0.38, by: 0.82, ph: 4.9 }
    ];
    // [v72] 在西南公园草坪蝴蝶停落点生成 4 株微弯自然野花丛（贴合真实草地高度 BF.y）
    const _bfFlowerCols = [0xf2b5c4, 0xf6de8c, 0xc9bdf0, 0xf7cbb0];
    const _bfStemMat = toon(0x467642), _bfLeafMat = toon(0x5b914f), _bfCenterMat = toon(0xeab846);
    const bfList = bfCfgs.map((c, idx) => {
      const lx = c.cx + (idx % 2 === 0 ? 0.14 : -0.14);
      const lz = c.cz + (idx < 2 ? 0.12 : -0.10);
      const gY = (typeof BF.y === 'number' && BF.y > 0.02) ? BF.y - 0.02 : ((typeof pondDepthAt === 'function') ? Math.max(0, pondDepthAt(lx, lz)) : 0);
      const stemH = 0.28 + (idx % 2) * 0.06;
      const leanX = (idx % 2 === 0 ? 0.032 : -0.028), leanZ = (idx < 2 ? 0.024 : -0.022);
      const fGrp = group(ctx.animalRoot, lx, gY, lz, `ButterflyFlower_${idx}`);
      curve(fGrp, _bfStemMat, [[0, -0.02, 0], [leanX * 0.55, stemH * 0.52, leanZ * 0.55], [leanX, stemH, leanZ]], 0.0085, 8, 6);
      for (let li = 0; li < 3; li++) {
        const la = idx * 1.1 + li * (TAU / 3);
        const lh = stemH * (0.28 + li * 0.16);
        const lf = ellipsoid(fGrp, _bfLeafMat, leanX * 0.35 + Math.cos(la) * 0.034, lh, leanZ * 0.35 + Math.sin(la) * 0.034, 0.040, 0.008, 0.017);
        lf.rotation.set(Math.sin(la) * 0.32, -la, -Math.cos(la) * 0.38);
      }
      const headG = group(fGrp, leanX, stemH, leanZ);
      headG.rotation.set(leanZ * 1.4, idx * 0.8, -leanX * 1.4);
      const pMat = toon(_bfFlowerCols[idx % _bfFlowerCols.length]);
      for (let pi = 0; pi < 6; pi++) {
        const pa = (pi / 6) * TAU;
        const pt = ellipsoid(headG, pMat, Math.cos(pa) * 0.030, 0, Math.sin(pa) * 0.030, 0.024, 0.008, 0.015);
        pt.rotation.y = -pa;
      }
      ellipsoid(headG, _bfCenterMat, 0, 0.006, 0, 0.015, 0.010, 0.015);
      return {
        ...c, m: createAnimeButterfly(c.holder, c), action: 'flutter_loop', timer: 3.4 + idx * 1.4,
        px: c.cx, py: c.by, pz: c.cz, yaw: 0, pitch: 0, landBlend: 0, flightPh: c.ph, wingPh: c.ph,
        scatterT: 0, landX: lx + leanX, landZ: lz + leanZ, landY: gY + stemH + 0.020,
        away: createDeparture({ dx: (idx % 2 === 0 ? 1.7 : -1.7), dy: 2.6, dz: 2.4, outRate: 1.35, inRate: 1.25 })
      };
    });
    const triggerBfScatterOne = (idx = 0) => {
      const b = bfList[clamp(idx, 0, bfList.length - 1)];
      if (!b) return;
      b.scatterT = 2.6; b.action = 'flutter_loop';
      showToast(`第 ${idx + 1} 号彩蝶受惊急振双翅螺旋拉高飞起！`);
    };
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      for (let i = 0; i < bfList.length; i++) {
        const b = bfList[i];
        const manualAct = (i === 0 && !auto && EnvState.activeId === 'insects_and_dusk_flock' && EnvState.lockedAction) ? EnvState.lockedAction : null;
        if (manualAct === 'scatter_flutter') b.scatterT = 0.8;
        b.scatterT = Math.max(0, b.scatterT - dt);
        const act = b.scatterT > 0.05 ? 'scatter_flutter' : (manualAct || b.action);

        // 恶劣天气（雨/太阳雨/雷暴/雪）与入夜都飞走；晴、强风、雪后初霁留在花间
        const bfGone = (auto && !manualAct && (isHarshWeather() || EnvState.time === 'night'));
        const awayK = b.away.update(dt, bfGone);
        const wantLand = (!bfGone && act === 'land_rest') ? 1.0 : 0.0;
        const step = dt / 1.35;
        b.landBlend = wantLand > b.landBlend ? Math.min(1, b.landBlend + step) : Math.max(0, b.landBlend - step);
        const lb = b.landBlend * b.landBlend * (3 - 2 * b.landBlend);

        const isDance = (act === 'spiral_dance');
        const isScatter = (act === 'scatter_flutter');
        const spdK = isScatter ? 2.4 : isDance ? 1.65 : 0.88;
        b.flightPh += dt * spdK * (1 - lb * 0.88);

        let flyX, flyZ, flyY;
        if (isDance) {
          // 双蝶螺旋共舞：环绕**花丛中心**上下交错盘旋
          // （这里原先是写死的 (0.05, 1.22) —— 旧花丛位置。池塘/花丛一挪，
          //  每次切进 spiral_dance 都冲向旧地点再冲回来，看上去就是瞬移）
          const drad = 0.28 + Math.sin(b.flightPh * 0.7) * 0.08;
          flyX = BF.x + Math.cos(b.flightPh + i * Math.PI * 0.5) * drad;
          flyZ = BF.z + Math.sin(b.flightPh + i * Math.PI * 0.5) * drad;
          flyY = b.by + 0.08 + Math.sin(b.flightPh * 1.4 + i) * 0.22;
        } else if (isScatter) {
          // 受惊四散急振翅螺旋拉高
          const ang = b.ph + b.flightPh * 0.7;
          flyX = b.cx + Math.cos(ang) * (b.rx + 0.55);
          flyZ = b.cz + Math.sin(ang) * (b.rz + 0.55);
          flyY = b.by + 0.52 + Math.sin(b.flightPh * 2.2) * 0.14;
        } else {
          // 优雅 8 字形花间游弋
          flyX = b.cx + Math.sin(b.flightPh) * b.rx;
          flyZ = b.cz + Math.sin(b.flightPh * 2.0) * 0.5 * b.rz;
          flyY = b.by + Math.cos(b.flightPh * 1.8) * 0.12;
        }

        const spiralR = (1 - lb) * 0.24 * Math.sin(lb * Math.PI);
        const tx = mix(flyX, b.landX, lb) + Math.cos(b.flightPh * 2.2) * spiralR;
        const tz = mix(flyZ, b.landZ, lb) + Math.sin(b.flightPh * 2.2) * spiralR;
        const ty = mix(flyY, b.landY, lb) + Math.sin(lb * Math.PI) * 0.06;

        // 期望位置 = 花间路径点 + 离场偏移（离场不再是「叠加位移」而是路径终点的一部分，
        // 这样朝向、位移、速度三者天然一致，不存在两套向量打架）
        const [aox, aoy, aoz] = b.away.offset(awayK);
        const wantX = tx + aox, wantY = ty + aoy, wantZ = tz + aoz;
        const ix = wantX - b.px, iz = wantZ - b.pz;
        let bfGate = 1;
        if (Math.hypot(ix, iz) > 1e-4) {
          const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
          // 转身没到位（>90°）就先悬停不动，蝶类本来也是原地扇翅掉头
          bfGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - b.yaw)));
          b.yaw = HK.Face.turnYaw(b.yaw, wantYaw, 12.0, dt);
        }
        const followK = (1 - Math.exp(-dt * (isScatter ? 8.5 : 6.0))) * bfGate;
        b.px = mix(b.px, wantX, followK); b.py = mix(b.py, wantY, followK); b.pz = mix(b.pz, wantZ, followK);
        b.holder.position.set(b.px, b.py, b.pz);
        b.holder.visible = b.away.visible();

        const targetPitch = awayK > 0.05 ? -0.22 * awayK : (-0.26 * lb + Math.sin(b.flightPh * 2.0) * 0.08 * (1 - lb));
        b.pitch = mix(b.pitch, targetPitch, Math.min(1, dt * 6.0));
        b.holder.rotation.set(b.pitch, b.yaw, 0);

        // 离场时振翅更急（蝶类起飞就是这样又急又碎）
        const flapFreq = (isScatter || awayK > 0.3) ? 22.0 : isDance ? 16.5 : 14.2;
        b.wingPh += dt * mix(flapFreq, 1.9, lb);
        const w = mix(0.32 + Math.sin(b.wingPh) * 0.72, 0.56 + Math.sin(b.wingPh) * 0.36, lb);
        b.m.wings[0].rotation.z = -w; b.m.wings[1].rotation.z = w;
        b.m.bRoot.position.y = Math.sin(b.wingPh - 0.8) * 0.012 * (1 - lb);

        if (auto || i > 0) {
          b.timer -= dt;
          if (b.timer <= 0) {
            // 四只蝶共用一个脱同步令牌（同一时刻只放行一只换动作 + 不重复上一只的动作）
            if (bfDesync.claim(i, t)) {
              const pool = ['flutter_loop', 'flutter_loop', 'spiral_dance', 'land_rest'];
              b.action = bfDesync.pick(i, pool);
              b.timer = b.action === 'land_rest' ? (3.8 + Math.random() * 2.2) : (4.2 + Math.random() * 2.6);
              bfDesync.commit(i, t, b.action, [3.6, 6.8]);
            } else b.timer = 0.15;
          }
        }
      }
    });
    const bfSt = bfList[0];
    return [
      { id: 'insects_and_dusk_flock', name: '三渲二彩蝶群(4变体)', loopActions: ['flutter_loop','spiral_dance','land_rest'], interactActions: ['scatter_flutter'], actions: ['flutter_loop','spiral_dance','land_rest','scatter_flutter'], root: bf, targetOffsetY: 0.0, camOffset: V(0.05, 0.63, 1.30), getInfo: () => ({ state: bfSt.scatterT > 0.05 ? 'scatter_flutter' : bfSt.action, pos: [bf.position.x, bf.position.y, bf.position.z] }), hitMembers: bfList.map((b, idx) => ({ obj: addHitSphere(b.holder, 0.22, 0, 0, 0), onHit: () => triggerBfScatterOne(idx) })), interact: () => triggerBfScatterOne(0),
        // 验收探针：蝶翼前后缘在机身系里的 z 范围 + 每只蝶当前动作/朝向
        probe: () => bfList.map((b) => ({ yaw: +b.yaw.toFixed(3), k: +b.away.k.toFixed(2), vis: b.holder.visible !== false, act: b.scatterT > 0.05 ? 'scatter_flutter' : b.action, foreZ: b.m.wingSpanZ.fore, hindZ: b.m.wingSpanZ.hind, foreLeadZ: b.m.wingSpanZ.foreLeadZ, hindLeadZ: b.m.wingSpanZ.hindLeadZ })) }
    ];
  }

  return { createButterflies };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather);
Object.assign(globalThis, __butterfly_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__butterfly_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/butterfly.js ========== */
/* ========== src/animals/hero-bird.js ========== */
/* ============================================================================
 * shared/animals/hero-bird.js —— 主角麻雀 + 专属动作（昂胸鸣唱/队长巡视/受惊）
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L12281–L12523（243 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast","createDeparture","isHarshWeather","wireCurve","createSparrowModel"], 'hero-bird.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __hero_bird_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, createDeparture, isHarshWeather, wireCurve, createSparrowModel) {
  function createSparrowHero() {
    const smooth01 = (x) => { const c = clamp(x, 0, 1); return c * c * (3 - 2 * c); };
    const asymWing = (ph, downFrac = 0.35) => {
      const f = ((ph % 1) + 1) % 1;
      return f < downFrac ? -Math.cos((f / downFrac) * Math.PI) : Math.cos(((f - downFrac) / (1 - downFrac)) * Math.PI);
    };
    // 站线点来自场景清单（电线中点 + 0.08 站在线上方）
  const WROOST = ctx.anchor('wire.roost', 'hero-bird.js');
  const bird = group(ctx.animalRoot, WROOST.x, WROOST.y + 0.08, WROOST.z, 'sparrow_hero');
    const sp = createSparrowModel(bird, { scale: 1.22, seed: 88.2, hasAhoge: true, crownHex: '#844b2b', backHex: '#946e4a', bellyHex: '#f4ead4' });
    const st = {
      action: 'hero_lookout', lastAct: '', lastSeq: -1, clipT: 0, timer: 4.0,
      scareT: -1, scareType: 'scatter_fly', sparked: false, bodyYaw: 0.35, leaveT: 0,
      goneEp: false, leaveDelay: 1.65, returnHold: 0, flapK: 1.0,
      // 恶劣天气 / 入夜也和三只同伴一样离场；比同伴（0/0.55/1.1s）再晚 1.65s 最后走。
      // 位移放大到 7m 外、抬升 3.9m：k>0.94 隐藏时已经飞出舞台，不会「半路消失」。
      away: createDeparture({ dx: -7.0, dy: 3.9, dz: -5.2, outRate: 0.52, inRate: 0.45 }),
      pose: { bY: 0, bRx: 0, bRz: 0, sx: 1, sy: 1, sz: 1, nRx: 0, hRx: 0, hRy: 0, hRz: 0, tRx: 0, wFold: 1, wFlap: 0, wWhip: 0 }
    };
    function triggerHeroScare(isZap = false) {
      st.scareT = 0; st.scareType = isZap ? 'electric_dodge' : 'scatter_fly'; st.sparked = false;
      st.flyYaw = bird.rotation.y;   // 起手从**当前**真实朝向接上，别从写死的 0.35 硬跳过去
      showToast(isZap ? '⚡ 主角大麻雀呆毛一竖预判电流，垂直急升灵巧躲过电击！' : '主角大麻雀振翅掠过街角，刹翼轻落回电线！');
    }
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const isManual = (!auto && EnvState.activeId === 'sparrow_hero' && EnvState.lockedAction);
      const lock = isManual ? EnvState.lockedAction : null;
      if ((lock === 'scatter_fly' || lock === 'electric_dodge') && st.scareT < 0) triggerHeroScare(lock === 'electric_dodge');

      const pt = wireCurve.getPointAt(0.72).add(V(0, 0.01, 0));
      let bY = 0, bRx = 0, bRz = 0, sx = 1, sy = 1, sz = 1, nRx = 0, hRx = 0, hRy = 0, hRz = 0, tRx = 0, wFold = 1, wFlap = 0, wWhip = 0;
      let avMode = {};

      // 恶劣天气 + 入夜：主角大麻雀最后离场，天亮/天晴再飞回落线。
      // 延迟与拍翅频率**每场重抽**：旧版写死 1.65s，永远比同伴固定晚 1.1 秒，像排好的队。
      const heroCanLeave = (st.scareT < 0);
      const heroGone = auto && !isManual && (isHarshWeather() || EnvState.time === 'night');
      if (heroGone !== st.goneEp) {
        st.goneEp = heroGone;
        if (heroGone) { st.leaveDelay = 1.2 + Math.random() * 2.2; st.flapK = 0.86 + Math.random() * 0.28; }
        else if (st.away.k > 0.05) { st.returnHold = Math.random() * 2.2; }
      }
      st.leaveT = (heroGone && heroCanLeave) ? st.leaveT + dt : 0;
      if (st.returnHold > 0) st.returnHold = Math.max(0, st.returnHold - dt);
      const heroWantLeave = (heroGone && heroCanLeave && st.leaveT >= st.leaveDelay)
        || (!heroGone && heroCanLeave && st.returnHold > 0 && st.away.k > 0.02);
      if (heroCanLeave) st.away.update(dt, heroWantLeave, st.flapK);
      const heroAwayK = st.away.k;
      const heroLeaving = heroCanLeave && (heroWantLeave || heroAwayK > 0.02);

      if (heroLeaving) {
        // 同群体离场：惊吓分支只写 bird.rotation，这里先同步真实朝向再算闸门
        st.bodyYaw = bird.rotation.y;
        const [ox, oy, oz] = st.away.offset(heroAwayK);
        const px = pt.x + ox, py = pt.y + oy, pz = pt.z + oz;
        const dxT = px - bird.position.x, dzT = pz - bird.position.z;
        const distT = Math.hypot(dxT, dzT);
        let hGate = 1;
        if (distT > 0.002) {
          const wantYaw = HK.Face.yawForDir(dxT, dzT, 'z');
          hGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - st.bodyYaw)));
          st.bodyYaw = HK.Face.turnYaw(st.bodyYaw, wantYaw, 8.0, dt);
        }
        // 同群体离场：水平位移沿当前朝向（构造上不倒飞），竖直单独平滑收尾
        const hStep = Math.min(distT, 4.2 * dt) * hGate;
        bird.position.x += Math.sin(st.bodyYaw) * hStep;
        bird.position.z += Math.cos(st.bodyYaw) * hStep;
        bird.position.y = mix(bird.position.y, py, Math.min(1, dt * (heroWantLeave ? 14 : 3.2)));
        bird.rotation.set(clamp(-0.30 * heroAwayK, -0.45, 0.25), st.bodyYaw, -0.16 * heroAwayK);
        wFold = 0.0;
        const bf = t * 26.0 * st.flapK;
        wFlap = -asymWing(bf / TAU, 0.35) * 0.80 + 0.06; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.34;
        avMode = { suppressSaccade: true };
        bird.visible = st.away.visible();
        if (!heroWantLeave && heroAwayK <= 0.02 && bird.position.distanceTo(pt) < 0.012) {
          // 同群体：吸附那一帧的朝向跟着吸附方向，下一帧再转回 0.35（否则会假报倒飞）
          const hdx = pt.x - bird.position.x, hdz = pt.z - bird.position.z;
          if (Math.hypot(hdx, hdz) > 0.002) { const hy = Math.atan2(hdx, hdz); st.bodyYaw = hy; bird.rotation.set(0.02, hy, 0); }
          bird.visible = true; bird.position.copy(pt);
          st.leaveT = 0;
        }
      } else if (st.scareT >= 0) {
        const dur = st.scareType === 'electric_dodge' ? 3.40 : 3.20;
        st.scareT += dt;
        const ct = st.scareT;
        if (ct >= dur) {
          st.scareT = -1;
          // 收势朝向：电击动作是 bodyYaw（环绕后限速收回），闪避是 flyYaw（落线段限速收敛）。
          // 旧版无条件写 0.35 —— 电击那套环绕结束时朝向约 -2.67rad，一帧 3.0rad（实测 567rad/s）。
          const endYaw = (st.scareType === 'electric_dodge')
            ? (st.bodyYaw === undefined ? 0.35 : st.bodyYaw)
            : (st.flyYaw === undefined ? 0.35 : st.flyYaw);
          st.bodyYaw = endYaw;
          bird.position.copy(pt); bird.rotation.set(0.02, endYaw, 0);
          if (lock === 'scatter_fly' || lock === 'electric_dodge') EnvState.lockedAction = null;
        } else if (st.scareType === 'electric_dodge') {
          // 大麻雀不会被电晕：电线通电瞬间立刻蹬离直飞（电击火花仅由电线处触发，鸟身不喷粒子）
          if (ct < 0.08) {
            const u = smooth01(ct / 0.08);
            bird.position.copy(pt); bird.rotation.set(0, st.bodyYaw !== undefined ? st.bodyYaw : 0.35, 0);
            bY = -0.014 * u; bRx = 0.22 * u; wFold = mix(1.0, 0.15, u);
            avMode = { eye: 'open', suppressSaccade: true };
          } else if (ct < 0.72) {
            const u = smooth01((ct - 0.08) / 0.64);
            bird.position.set(pt.x, pt.y + u * 1.25, pt.z);
            // 仰角：进这一段前一帧 root.rotation.x 还是 0，直接赋 -0.22 就是一帧 0.22rad（实测 44rad/s）。
            // 头 12% 的归一化窗里渐入，出段又自然回 0。
            const edPitch = -0.22 * (1 - u) * Math.min(1, u / 0.12);
            bird.rotation.set(edPitch, 0.35, 0);
            wFold = 0.0; const bf = t * 28.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.85; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.42;
            avMode = { beakOpen: 0.26 * (1 - u), suppressSaccade: true };
          } else if (ct < 2.65) {
            const u = (ct - 0.72) / 1.93;
            const ang = u * Math.PI * 1.6, env = Math.sin(u * Math.PI);
            // 高度按公式算一次，存下来给下一段做起点（否则 2.65 处会一帧掉 0.21~0.25m，实测 48.9m/s）
            // 下沉偏置必须在头 10% 里渐入：u=0 时偏置为 0，才能接上上一段结尾的 pt.y+1.25。
            const orbitY = pt.y + 1.25 - (1 - Math.sin(u * Math.PI * 0.7 + 0.3)) * 0.35 * Math.min(1, u / 0.10);
            bird.position.set(pt.x + Math.sin(ang) * 0.85 * env, orbitY, pt.z + (1 - Math.cos(ang)) * 0.65 * env);
            const orbitYaw = 0.35 - ang * 0.6;
            // 俯角 0.10 也两头渐入（上一段结束是 0、下一段开始也是 0），别在段首硬给
            const orbitPitch = 0.10 * Math.min(1, Math.min(u, 1 - u) / 0.09);
            bird.rotation.set(orbitPitch, orbitYaw, -0.18 * env);
            st.bodyYaw = orbitYaw;   // 记下环绕末端的真实朝向，下一段限速收回 0.35
            st.edY = orbitY;         // 记下环绕末端的高度，下一段从这里接着往上飞
            hRx = 0.28; wFold = 0.0; const bf = t * 22.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.72 + 0.08; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.32;
            avMode = { suppressSaccade: true };
          } else {
            const u = (ct - 2.65) / 0.75;
            // 环绕段结束时朝向约 -2.67rad，直接写 0.35 就是一帧 3.0rad（实测 567rad/s）的甩头。
            // 这一段按 8rad/s 限速收回来（0.75s 够转 3rad）。
            st.bodyYaw = HK.Face.turnYaw(st.bodyYaw === undefined ? 0.35 : st.bodyYaw, 0.35, 8.0, dt);
            const y0 = (st.edY === undefined) ? pt.y + 0.90 : st.edY;
            if (u < 0.72) {
              const fu = smooth01(u / 0.72);
              bird.position.set(pt.x, mix(y0, pt.y, fu), pt.z);
              bird.rotation.set(0, st.bodyYaw, 0); bRx = mix(0.05, -0.34, fu);
              wFold = 0.0; const bf = t * 24.0;
              wFlap = -asymWing(bf / TAU, 0.35) * 0.78 + 0.06; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.30;
              avMode = { suppressSaccade: true };
            } else {
              const cu = (u - 0.72) / 0.28;
              bird.position.copy(pt); bird.rotation.set(0.02, st.bodyYaw, 0);
              bY = -0.016 * Math.sin(cu * Math.PI); bRx = -0.22 * (1 - cu); wFold = smooth01(cu);
              avMode = { eye: 'happy', suppressSaccade: true };
            }
          }
        } else {
          const u = ct / dur;
          if (u < 0.88) {
            const fu = u / 0.88, env = Math.sin(fu * Math.PI), ang = fu * TAU;
            bird.position.set(pt.x + Math.sin(ang) * 1.15 * env, pt.y + (env * env) * 1.48, pt.z + (1 - Math.cos(ang)) * 0.92 * env);
            const flyYaw = Math.atan2(Math.cos(ang) * 1.15, Math.sin(ang) * 0.92);
            const lb = fu > 0.80 ? smooth01((fu - 0.80) / 0.20) : 0;
            // 与麻雀群同一问题：航线朝向（≈π/2）和停姿朝向（0.35）差 1.2rad，直接赋值 = 一帧拧头。
            if (st.flyYaw === undefined) st.flyYaw = 0.35;
            st.flyYaw = HK.Face.turnYaw(st.flyYaw, HK.Face.alignYaw(flyYaw, 0.35, lb), 8.0, dt);
            bird.rotation.set(0, st.flyYaw, -0.24 * env * (1 - lb));
            wFold = 0.0; const bf = t * 24.0;
            wFlap = -asymWing(bf / TAU, 0.35) * 0.78 + 0.06; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.34;
            bRx = fu > 0.78 ? mix(0.05, -0.32, smooth01((fu - 0.78) / 0.22)) : 0.05;
          } else {
            const cu = (u - 0.88) / 0.12;
            // 主环绕段用 8rad/s 追 0.35，0.88 附近常常还差 0.3rad 没转完；
            // 直接写 0.35 就是一帧甩头（实测 0.298rad = 53.3rad/s）。继续限速收尾。
            st.flyYaw = HK.Face.turnYaw(st.flyYaw === undefined ? 0.35 : st.flyYaw, 0.35, 8.0, dt);
            bird.position.copy(pt); bird.rotation.set(0.02, st.flyYaw, 0);
            bY = -0.016 * Math.sin(cu * Math.PI); bRx = -0.22 * (1 - cu); wFold = smooth01(cu);
          }
          avMode = { suppressSaccade: true };
        }
      } else {
        const act = (lock && lock !== 'scatter_fly' && lock !== 'electric_dodge') ? lock : st.action;
        if (act !== st.lastAct || (isManual && EnvState.actionSeq !== st.lastSeq)) {
          st.lastAct = act; st.lastSeq = EnvState.actionSeq; st.clipT = 0;
        }
        st.clipT += dt;
        const ct = st.clipT;
        bird.position.copy(pt);
        // 停线朝向：从当前真实朝向（惊吓/离场接回来的值）按 8rad/s 收回「望观众」的 0.35
        st.bodyYaw = HK.Face.turnYaw(st.bodyYaw === undefined ? 0.35 : st.bodyYaw, 0.35, 8.0, dt);
        bird.rotation.set(0.02, st.bodyYaw, Math.sin(t * 0.94) * 0.02);

        if (act === 'hero_chest_sing') {
          // === 主角独有动作 1：昂胸放声鸣唱（3.20s：挺胸吸气 -> 三拍欢快“啾-啾-啾～”颤喉高歌 + 翼轻拍打拍子 -> 得意收势）===
          const cyc = ct % 3.20;
          if (cyc < 0.45) {
            const u = smooth01(cyc / 0.45);
            bRx = -0.20 * u; hRx = -0.24 * u; sx = mix(1, 1.08, u); sy = mix(1, 1.06, u);
            tRx = -0.14 * u;
            avMode = { eye: 'happy', suppressSaccade: true };
          } else if (cyc < 2.55) {
            const su = (cyc - 0.45) / 2.10;
            const note = Math.max(0, Math.sin(su * Math.PI * 6.0)); // 三连音脉冲
            bRx = -0.20 - note * 0.08;
            hRx = -0.28 - note * 0.16;
            hRy = Math.sin(su * Math.PI * 2.0) * 0.24;
            sx = 1.08 + note * 0.06; sy = 1.06 + note * 0.05; // 胸脯随歌声鼓动（头腿不放大！）
            wFold = 0.88 - note * 0.08; wFlap = note * 0.14;
            tRx = -0.14 - note * 0.16;
            avMode = { eye: 'happy', beakOpen: 0.08 + note * 0.28, suppressSaccade: true };
          } else {
            const u = 1 - smooth01((cyc - 2.55) / 0.65);
            bRx = -0.20 * u; hRx = -0.24 * u; sx = mix(1, 1.08, u); sy = mix(1, 1.06, u); tRx = -0.14 * u;
            avMode = { eye: u > 0.4 ? 'happy' : 'open' };
          }
        } else {
          // === 主角独有动作 2：队长威风左右巡视守望（hero_lookout：微前倾左右大幅巡视街角与池塘 + 尾羽示警轻点）===
          const cyc = ct % 4.20;
          bRx = 0.08 + Math.sin(t * 1.8) * 0.025;
          if (cyc < 1.3) {
            hRy = -0.26 * smooth01(cyc / 0.42); hRz = 0.085 * smooth01(cyc / 0.42);
          } else if (cyc < 2.8) {
            hRy = mix(-0.26, 0.28, smooth01((cyc - 1.3) / 0.45));
            hRz = mix(0.085, -0.095, smooth01((cyc - 1.3) / 0.45));
            if (cyc > 1.8 && cyc < 2.2) tRx = 0.22 * Math.sin(((cyc - 1.8) / 0.4) * Math.PI);
          } else {
            hRy = 0.28 * (1 - smooth01((cyc - 2.8) / 0.45));
            hRz = -0.095 * (1 - smooth01((cyc - 2.8) / 0.45));
            hRx = 0.14 * Math.sin(((cyc - 2.8) / 1.4) * Math.PI); // 柔和俯瞰下方小麻雀
          }
          avMode = { suppressSaccade: true };
        }
        if (auto) {
          st.timer -= dt;
          if (st.timer <= 0) {
            st.action = st.action === 'hero_lookout' ? 'hero_chest_sing' : 'hero_lookout';
            st.timer = st.action === 'hero_chest_sing' ? 3.2 : 4.2;
          }
        }
      }

      const av = sp.updateAvian(t, dt, avMode);
      const al = Math.min(1, dt * 13.0), p = st.pose;
      p.bY = mix(p.bY, bY, al); p.bRx = mix(p.bRx, bRx, al); p.bRz = mix(p.bRz, bRz, al);
      p.sx = mix(p.sx, sx, al); p.sy = mix(p.sy, sy, al); p.sz = mix(p.sz, sz, al);
      p.nRx = mix(p.nRx, nRx, al); p.hRx = mix(p.hRx, hRx, al); p.hRy = mix(p.hRy, hRy, al); p.hRz = mix(p.hRz, hRz, al);
      p.tRx = mix(p.tRx, tRx, al); p.wFold = mix(p.wFold, wFold, al); p.wFlap = mix(p.wFlap, wFlap, al); p.wWhip = mix(p.wWhip, wWhip, al);

      sp.bodyRoot.position.y = p.bY;
      sp.bodyRoot.rotation.set(p.bRx, 0, p.bRz);
      sp.bBody.scale.set(p.sx, p.sy, p.sz);
      sp.bNeck.scale.set(1 / p.sx, 1 / p.sy, 1 / p.sz);
      sp.feetGroup.scale.set(1 / p.sx, 1 / p.sy, 1 / p.sz);
      const _totYaw = p.hRy + av.headYaw * 0.35;
      const _totRoll = p.hRz + av.headRoll * 0.35;
      sp.bNeck.rotation.set(p.nRx + p.hRx * 0.35, _totYaw * 0.42, _totRoll * 0.42);
      sp.bHead.rotation.set(p.hRx * 0.65, _totYaw * 0.58, _totRoll * 0.58);
      sp.tailAnchor.rotation.x = p.tRx;
      sp.wingL.setWingPose(p.wFold,  p.wFlap,  p.wWhip);
      sp.wingR.setWingPose(p.wFold, -p.wFlap, -p.wWhip);
      // 同群体：收腿走连续动画（折到腹下），离/落线各来一撮羽毛+细尘，脚爪不再凭空消失
      const heroAirborne = st.scareT >= 0 && (
        st.scareType === 'electric_dodge'
          ? (st.scareT > 0.10 && st.scareT < 3.12)
          : (st.scareT / 3.20 > 0.04 && st.scareT / 3.20 < 0.87)
      );
      const heroTuckWant = heroLeaving || heroAirborne;
      st.legTuck = mix(st.legTuck === undefined ? 0 : st.legTuck, heroTuckWant ? 1 : 0, Math.min(1, dt * 18));
      sp.setLegTuck(st.legTuck);
      sp.feetGroup.visible = st.legTuck < 0.985;
      if (heroTuckWant && !st.lifted) {
        st.lifted = true;
      } else if (!heroTuckWant && st.lifted) {
        st.lifted = false;
      }
    });
    return {
      id: 'sparrow_hero', name: '主角大麻雀(共形精模+呆毛)',
      loopActions: ['hero_lookout', 'hero_chest_sing'], interactActions: ['scatter_fly', 'electric_dodge'],
      actions: ['hero_lookout', 'hero_chest_sing', 'scatter_fly', 'electric_dodge'], root: bird, camOffset: V(0.72, 0.42, 0.90),
      getInfo: () => ({ state: st.scareT >= 0 ? st.scareType : (EnvState.mode !== 'auto' && EnvState.activeId === 'sparrow_hero' && EnvState.lockedAction ? EnvState.lockedAction : st.action), pos: [bird.position.x, bird.position.y, bird.position.z] }),
      interact: () => triggerHeroScare(false),
      onWireZap: () => triggerHeroScare(true)
    };
  }

  // K. v2.7 高精弹坑锦鲤群（3 种独立锦鲤变体：红白/大正三色/黄金 + 锦鲤须 + 飘逸纱尾 + 100% 正向行波游动）

  return { createSparrowHero };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather, HKAnimalCtx.data.wireCurve, HKAnimalCtx.data.createSparrowModel);
Object.assign(globalThis, __hero_bird_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__hero_bird_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/hero-bird.js ========== */
/* ========== src/animals/koi.js ========== */
/* ============================================================================
 * shaeed/animals/koi.js —— 锦鲤
 * ----------------------------------------------------------------------------
 * 由 _tools/split-workshop.mjs 从「动物工坊.html」按字符偏移原样切出，未改写任何一行。
 * 源区间：动物工坊.html L12524–L12551（28 行）
 * 要改就改这里；HTML 只是装载清单，改 HTML 会在下次切分时被覆盖。
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["createFishSchool","sceneMap"], 'koi.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __koi_exports = (function (ctx, createFishSchool) {
  function createKoi() {
    // 鱼群中心来自场景清单：以前写死旧池心 2.30/-0.05，池塘东移后锦鲤全在草地上「游」
    const FS = ctx.anchor('pond.fishSchool', 'koi.js');
    return createFishSchool('fish_pond_koi', '弹坑锦鲤群(3变体行波精模)', FS.x, FS.z, 2.65, 1.75, FS.y, [
      // 1. 红白锦鲤 (Kohaku)
      {
        scale: 1.12, plump: 1.14, backHex: '#faf6ee', midHex: '#faf6ee', bellyHex: '#ffffff',
        finInt: 0xfbf6ec, tailLen: 1.06, finH: 1.15, pecLen: 1.15, hasBarbels: true, barbelInt: 0xf4c49c, yOff: 0.00,
        patches: [[0.0, 0.22, 0.22, 0.14, '#e04228'], [1.0, 0.22, 0.22, 0.14, '#e04228'], [0.0, 0.62, 0.26, 0.18, '#e04228'], [1.0, 0.62, 0.26, 0.18, '#e04228']]
      },
      // 2. 大正三色锦鲤 (Sanke)
      {
        scale: 1.04, plump: 1.12, backHex: '#f8f4ec', midHex: '#f8f4ec', bellyHex: '#ffffff',
        finInt: 0xf8f2e6, tailLen: 1.02, finH: 1.10, pecLen: 1.10, hasBarbels: true, barbelInt: 0xebb892, yOff: -0.03,
        patches: [[0.0, 0.34, 0.24, 0.16, '#dd482c'], [1.0, 0.34, 0.24, 0.16, '#dd482c'], [0.10, 0.56, 0.09, 0.07, '#242226'], [0.88, 0.72, 0.10, 0.08, '#242226']]
      },
      // 3. 黄金锦鲤 (Yamabuki Ogon)
      {
        scale: 1.08, plump: 1.15, backHex: '#eab242', midHex: '#f4c85c', bellyHex: '#fdf0b8',
        finInt: 0xfbe298, tailLen: 1.22, finH: 1.12, pecLen: 1.12, hasBarbels: true, barbelInt: 0xf0be54, yOff: 0.02
      }
    ], {
      phaseOff: 2.1,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['burst_dart', 'surface_breach'],
      toast: '红白、三色与黄金锦鲤甩动飘逸纱尾悠然散开，跃出水面荡起水花！'
    });
  }

  // L. 原版蜻蜓（dragon @ 7404）+ 溶洞倒挂蝙蝠（caveBats @ 9223）+ 发光盲鱼 + 黄昏归鸟

  return { createKoi };
})(HKAnimalCtx.data, HKAnimalCtx.data.createFishSchool);
Object.assign(globalThis, __koi_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__koi_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/koi.js ========== */
/* ========== src/animals/dragonfly.js ========== */
/* ============================================================================
 * dragonfly.js —— 蜻蜓群（3 变体：翡翠银蜓 / 赤茜红蜻蜓 / 琉璃星蓝蜓）
 * ----------------------------------------------------------------------------
 * 由 misc-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L14–L264 + entity L779–L780
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","StudioVFX","showToast","createDeparture","isHarshWeather"], 'dragonfly.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __dragonfly_exports = (function (ctx, scene, EnvState, animators, StudioVFX, showToast, createDeparture, isHarshWeather, REED_PERCHES) { /* = 场景清单的芦苇停枝 */
  function createDragonfly() {
    // === v2.9 精致三渲二日系动漫蜻蜓（3 种高细节变体：翡翠银蜓 / 赤茜红蜻蜓 / 琉璃星蓝蜓 + 悬停急掠/点水起涟漪/受惊急闪）===
    const createAnimeDragonfly = (parentGrp, cfg) => {
      const dRoot = group(parentGrp, 0, 0, 0);
      dRoot.scale.setScalar(cfg.scale || 1.0);
      // 256×256 精致日系动画躯干贴图：胸甲斜向双色饰条 + 腹部清晰节环与背脊细亮线！
      const dfTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, cfg.tailTipHex); g.addColorStop(0.55, cfg.tailHex); g.addColorStop(0.78, cfg.bodyHex); g.addColorStop(1, cfg.headHex);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 腹部 7 道清晰精致的节间深色环 + 浅色高光细环（v=0 尾尖 -> v=0.68 腹根）
        for (let i = 1; i <= 7; i++) {
          const y = h * (0.06 + i * 0.082);
          ctx.fillStyle = cfg.ringDark; ctx.fillRect(0, y, w, h * 0.018);
          ctx.fillStyle = cfg.ringLight; ctx.fillRect(0, y + h * 0.018, w, h * 0.012);
        }
        // 背脊贯穿细亮线（u=0 & u=1 为背脊）
        ctx.fillStyle = cfg.spineLight;
        ctx.fillRect(0, 0, w * 0.05, h * 0.72);
        ctx.fillRect(w * 0.95, 0, w * 0.05, h * 0.72);
        // 胸部经典动漫双斜装饰条纹（v=0.72~0.94）
        ctx.strokeStyle = cfg.thoraxStripe; ctx.lineWidth = 8;
        for (const sx of [0.22, 0.34, 0.66, 0.78]) {
          ctx.beginPath(); ctx.moveTo(w * sx, h * 0.72); ctx.lineTo(w * (sx + (sx < 0.5 ? 0.10 : -0.10)), h * 0.94); ctx.stroke();
        }
      });
      createSkinnedLoftBody(dRoot, toon(0xffffff, { map: dfTex }), [
        { p: [0, 0.000, -0.190], rw: 0.0026, rh: 0.0026, flat: 0.0 },
        { p: [0, 0.000, -0.130], rw: 0.0044, rh: 0.0044, flat: 0.0 },
        { p: [0, 0.001, -0.058], rw: 0.0048, rh: 0.0048, flat: 0.0 },
        { p: [0, 0.003, -0.004], rw: 0.0066, rh: 0.0070, flat: 0.0 },
        { p: [0, 0.007,  0.025], rw: 0.0122, rh: 0.0136, flat: 0.0 },
        { p: [0, 0.007,  0.047], rw: 0.0086, rh: 0.0090, flat: 0.0 },
        { p: [0, 0.006,  0.057], rw: 0.0045, rh: 0.0045, flat: 0.0 }
      ], 34, 18, 4);
      // 精致双色尾须
      for (const sx of [-1, 1]) {
        cylinder(dRoot, toon(cfg.accentInt), [sx * 0.0012, 0, -0.188], [sx * 0.0045, 0.0012, -0.206], 0.0013, 4);
      }
      // 胸背小巧高光翼基盾片
      ellipsoid(dRoot, toon(cfg.accentInt), 0, 0.018, 0.022, 0.0065, 0.0032, 0.014, highResSphere);
      // 3 对精致优雅向前下收拢的日系动漫小短足（紧贴胸下不张牙舞爪）
      const dfLegMat = toon(cfg.eyeInt);
      for (const sx of [-1, 1]) {
        for (const [lz, lenF, dropY] of [[0.038, 0.015, -0.013], [0.026, 0.018, -0.016], [0.014, 0.020, -0.018]]) {
          cylinder(dRoot, dfLegMat, [sx * 0.006, 0.001, lz], [sx * 0.011, dropY * 0.55, lz + lenF * 0.5], 0.0011, 4);
          cylinder(dRoot, dfLegMat, [sx * 0.011, dropY * 0.55, lz + lenF * 0.5], [sx * 0.007, dropY, lz + lenF], 0.0009, 4);
        }
      }

      // 精致宝石复眼头（渐变双层眼 + 额头亮纹 + 动漫星光高光点）
      const headG = group(dRoot, 0, 0.007, 0.057);
      ellipsoid(headG, toon(cfg.headInt), 0, 0, 0, 0.0088, 0.0086, 0.0086, highResSphere);
      ellipsoid(headG, toon(cfg.accentInt), 0, 0.004, 0.006, 0.0048, 0.0032, 0.0036, highResSphere); // 精致额头亮斑
      for (const sx of [-1, 1]) {
        ellipsoid(headG, toon(cfg.eyeInt), sx * 0.0074, 0.0018, 0.0022, 0.0072, 0.0078, 0.0072, highResSphere);
        ellipsoid(headG, toon(cfg.eyeGlowInt), sx * 0.0095, 0.0036, 0.0052, 0.0042, 0.0042, 0.0036, highResSphere);
        ellipsoid(headG, toon(0xffffff), sx * 0.0114, 0.0058, 0.0066, 0.0024, 0.0024, 0.0024, highResSphere);
      }

      // 精致日系水彩琉璃翼（亮金/象牙前缘细骨 + 柔和珠光虹彩 + 清晰深色翅痣 + 轻盈柔弧脉纹）
      const dwTex = makeCanvasTex(256, 128, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, 0);
        g.addColorStop(0, cfg.wingInner); g.addColorStop(0.65, cfg.wingOuter); g.addColorStop(1, cfg.wingTip);
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 柔和虹彩高光斜带
        const sg = ctx.createLinearGradient(0, 0, w * 0.7, h);
        sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = sg; ctx.fillRect(0, 0, w, h);
        // 精致前缘亮脉 + 2 条极淡主翼骨（清新不脏乱）
        ctx.fillStyle = cfg.costaHex; ctx.fillRect(0, 4, w * 0.94, 7);
        ctx.strokeStyle = cfg.veinSoft; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.moveTo(0, 14); ctx.quadraticCurveTo(w * 0.45, 22, w * 0.92, 34); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(0, 26); ctx.quadraticCurveTo(w * 0.42, 46, w * 0.80, 68); ctx.stroke();
        // 标志性翼尖小翅痣（pterostigma）
        ctx.fillStyle = cfg.stigmaHex; ctx.fillRect(w * 0.73, 4, w * 0.14, 15);
      });
      const dwMat = new T.MeshPhongMaterial({ map: dwTex, transparent: true, opacity: 0.72, shininess: 130, specular: 0xffffff, side: T.DoubleSide, depthWrite: false });

      const makeWing = (len, width) => {
        const s = new T.Shape();
        s.moveTo(0, 0);
        s.quadraticCurveTo(len * 0.56, width * 0.34, len, width * 0.06);
        s.quadraticCurveTo(len * 0.96, -width * 0.36, len * 0.48, -width * 0.50);
        s.quadraticCurveTo(len * 0.16, -width * 0.34, 0, -width * 0.08);
        s.closePath();
        const g = new T.ShapeGeometry(s, 10);
        const p = g.attributes.position, uv = [];
        for (let i = 0; i < p.count; i++) uv.push(clamp(p.getX(i) / len, 0, 1), clamp(0.5 - p.getY(i) / (width * 1.1), 0, 1));
        g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
        // 同样的问题：Shape 的 +Y 是前缘（画的是亮金前缘骨 + 翅痣），-90° 会把前缘压到 -Z，
        // 蜻蜓就成了「前缘朝后」。+90° 让前缘朝 +Z，与头（z=+0.057）同向。
        g.rotateX(Math.PI * 0.5);
        return g;
      };
      const fGeoR = makeWing(0.175, 0.024), hGeoR = makeWing(0.165, 0.028);
      const fGeoL = fGeoR.clone(); fGeoL.scale(-1, 1, 1);
      const hGeoL = hGeoR.clone(); hGeoL.scale(-1, 1, 1);

      const foreWings = [], hindWings = [];
      for (const sx of [-1, 1]) {
        const fg = group(dRoot, sx * 0.0085, 0.014, 0.029);
        fg.rotation.y = -sx * 0.06;
        mesh(sx > 0 ? fGeoR : fGeoL, dwMat, fg, false, false);
        foreWings.push(fg);
        const hg = group(dRoot, sx * 0.0085, 0.013, 0.015);
        hg.rotation.y = sx * 0.09;
        mesh(sx > 0 ? hGeoR : hGeoL, dwMat, hg, false, false);
        hindWings.push(hg);
      }
      fGeoR.computeBoundingBox(); hGeoR.computeBoundingBox();
      const dfLeadZ = (geo) => {
        const p = geo.attributes.position; let idx = 0, best = -1e9;
        for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y > best) { best = y; idx = i; } }
        return +p.getZ(idx).toFixed(3);   // 形状空间 y 最大 = 前缘（画了亮金前缘骨那侧），转过 90° 后应在 +Z
      };
      const dfWingSpanZ = {
        fore: [+fGeoR.boundingBox.min.z.toFixed(3), +fGeoR.boundingBox.max.z.toFixed(3)],
        hind: [+hGeoR.boundingBox.min.z.toFixed(3), +hGeoR.boundingBox.max.z.toFixed(3)],
        foreLeadZ: dfLeadZ(fGeoR), hindLeadZ: dfLeadZ(hGeoR),
      };
      return { dRoot, foreWings, hindWings, wingSpanZ: dfWingSpanZ };
    };

    // 悬停中心来自场景清单：池塘一挪，蜻蜓跟着水面走（以前写死旧池心 2.30/0.0，池塘东移后全悬在草地上）
    const HOVER = ctx.anchor('pond.dragonfly', 'dragonfly.js');
    const dragon = group(ctx.animalRoot, HOVER.x - 0.10, HOVER.y, HOVER.z + 0.20, 'dragonfly_pond');
    const dfCfgs = [
      // 1. 翡翠银蜓（翠绿胸+亮黄斜条+青玉黑环细尾）
      { holder: dragon, scale: 1.04, headHex: '#3ec49a', bodyHex: '#2ca482', tailHex: '#50d8b6', tailTipHex: '#235c50', ringDark: 'rgba(20,56,48,0.68)', ringLight: 'rgba(218,255,240,0.75)', spineLight: 'rgba(235,255,244,0.65)', thoraxStripe: '#f6e878', headInt: 0x3ac298, accentInt: 0xf4e472, eyeInt: 0x164a42, eyeGlowInt: 0x4ae0c8, wingInner: 'rgba(220,255,248,0.88)', wingOuter: 'rgba(178,242,236,0.58)', wingTip: 'rgba(235,255,252,0.82)', costaHex: '#d4f6e8', veinSoft: 'rgba(120,200,190,0.45)', stigmaHex: '#247468', ph: 0.4, rx: 1.85, rz: 1.35, by: HOVER.y },
      // 2. 赤茜红蜻蜓（秋日朱红渐变尾+暖金胸斜纹+琥珀微红翼尖）
      { holder: group(ctx.animalRoot, HOVER.x - 0.45, 0.54, HOVER.z - 0.25), scale: 0.96, headHex: '#f06244', bodyHex: '#d94832', tailHex: '#f45e3c', tailTipHex: '#8a1e18', ringDark: 'rgba(92,22,16,0.62)', ringLight: 'rgba(255,222,188,0.72)', spineLight: 'rgba(255,232,202,0.62)', thoraxStripe: '#ffd478', headInt: 0xea583c, accentInt: 0xffcc6e, eyeInt: 0x621c14, eyeGlowInt: 0xff8a5c, wingInner: 'rgba(255,242,222,0.88)', wingOuter: 'rgba(255,216,184,0.56)', wingTip: 'rgba(255,190,152,0.82)', costaHex: '#ffe2b8', veinSoft: 'rgba(218,136,96,0.42)', stigmaHex: '#b83222', ph: 2.5, rx: 1.65, rz: 1.20, by: HOVER.y + 0.08 },
      // 3. 琉璃星蓝蜓（钴蓝胸+银白斜条+冰蓝黑环尾）
      { holder: group(ctx.animalRoot, HOVER.x + 0.35, 0.58, HOVER.z + 0.32), scale: 0.94, headHex: '#4298e8', bodyHex: '#2e78cc', tailHex: '#68c4ff', tailTipHex: '#1c3e6e', ringDark: 'rgba(18,40,78,0.68)', ringLight: 'rgba(232,248,255,0.78)', spineLight: 'rgba(240,252,255,0.68)', thoraxStripe: '#d8f4ff', headInt: 0x3e92e4, accentInt: 0xd4f2ff, eyeInt: 0x163868, eyeGlowInt: 0x64d2ff, wingInner: 'rgba(228,248,255,0.88)', wingOuter: 'rgba(186,230,255,0.58)', wingTip: 'rgba(240,252,255,0.82)', costaHex: '#dff4ff', veinSoft: 'rgba(116,176,226,0.45)', stigmaHex: '#22589c', ph: 4.6, rx: 1.75, rz: 1.28, by: HOVER.y + 0.12 }
    ];
    const dfList = dfCfgs.map((c, idx) => ({
      ...c, m: createAnimeDragonfly(c.holder, c), action: 'hover_patrol', timer: 3.0 + idx * 1.2,
      px: HOVER.x + Math.cos(c.ph) * c.rx, py: c.by, pz: HOVER.z + Math.sin(c.ph) * c.rz,
      tx: HOVER.x, ty: c.by, tz: HOVER.z, yaw: 0, pitch: 0, hoverWait: 0.8 + idx * 0.5, skimT: -1, evadeT: 0, splashed: false,
      // 雨天/雪天/入夜统一按一条曲线飞走，天好了再飞回来
      away: createDeparture({ dx: (idx % 2 === 0 ? 1.5 : -1.2) + 0.6, dy: 2.4, dz: -2.6, outRate: 1.5, inRate: 1.25 })
    }));
    const triggerDfEvadeOne = (idx = 0) => {
      const d = dfList[clamp(idx, 0, dfList.length - 1)];
      if (!d) return;
      d.evadeT = 1.8;
      const a = Math.random() * TAU;
      d.tx = HOVER.x + Math.cos(a) * (d.rx + 0.35); d.tz = HOVER.z + Math.sin(a) * (d.rz + 0.35); d.ty = d.by + 0.42;
      showToast(`第 ${idx + 1} 号蜻蜓受惊折线急闪拉高，悬停观望！`);
    };
    let dfLastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - dfLastT)); dfLastT = t;
      const auto = (EnvState.mode === 'auto');
      for (let i = 0; i < dfList.length; i++) {
        const d = dfList[i];
        const manualAct = (i === 0 && !auto && EnvState.activeId === 'dragonfly_pond' && EnvState.lockedAction) ? EnvState.lockedAction : null;
        if (manualAct === 'dart_evade' && d.evadeT <= 0.1) {
          d.evadeT = 1.4; const a = Math.random() * TAU;
          d.tx = HOVER.x + Math.cos(a) * d.rx; d.tz = HOVER.z + Math.sin(a) * d.rz; d.ty = d.by + 0.36;
        }
        d.evadeT = Math.max(0, d.evadeT - dt);
        // 恶劣天气（雨/太阳雨/雷暴/雪）与入夜都飞走；晴、强风、雪后初霁留在塘边
        const dfGone = (auto && !manualAct && (isHarshWeather() || EnvState.time === 'night'));
        const awayK = d.away.update(dt, dfGone);
        const act = d.evadeT > 0.05 ? 'dart_evade' : (manualAct || d.action);

        const _dfSurf = (ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY;
        const _dfBed = (typeof pondDepthAt === 'function') ? pondDepthAt(d.px, d.pz) : _dfSurf - 0.4;
        const _dynBy = Math.max(_dfSurf, _dfBed) + 0.38 + (i % 3) * 0.06;
        if (act === 'skim_water') {
          if (d.skimT < 0) { d.skimT = 0; d.splashed = false; }
          d.skimT += dt;
          const u = clamp(d.skimT / 2.2, 0, 1);
          const ang = d.ph + u * 2.2;
          d.tx = HOVER.x + Math.cos(ang) * (d.rx * 0.65);
          d.tz = HOVER.z + Math.sin(ang) * (d.rz * 0.65);
          // 俯冲至实时动态水面尾尖轻点，激起真实涟漪后迅速拉起！
          const dip = Math.sin(u * Math.PI);
          d.ty = mix(_dynBy, _dfSurf + 0.055, dip * dip);
          if (u > 0.46 && !d.splashed) {
            d.splashed = true;
            StudioVFX.spawnSplash(d.px, _dfSurf, d.pz, 6);
          }
          if (u >= 1) { d.skimT = -1; if (auto || i > 0) d.action = 'hover_patrol'; }
        } else if (act === 'reed_rest' && REED_PERCHES.length) {
          const perch = REED_PERCHES[i % REED_PERCHES.length];
          // 若停落点未被水淹没，脚爪直接贴合枯木/大石真实表面；若涨水被淹则保持低空悬停不折翅
          const flooded = (_dfSurf > perch.y - 0.03);
          d.tx = perch.x; d.ty = flooded ? (_dfSurf + 0.24) : perch.y; d.tz = perch.z;
        } else if (act === 'hover_patrol') {
          d.skimT = -1;
          d.hoverWait -= dt;
          if (d.hoverWait <= 0) {
            const a = Math.random() * TAU, r = 0.35 + Math.random() * 0.65;
            d.tx = HOVER.x + Math.cos(a) * d.rx * r;
            d.tz = HOVER.z + Math.sin(a) * d.rz * r;
            d.ty = _dynBy + (Math.random() - 0.5) * 0.16;
            d.hoverWait = 1.4 + Math.random() * 1.1;
          } else {
            // 水位变动时平滑抬升/回落当前目标高度，永不入水或悬空过高
            d.ty = mix(d.ty, _dynBy, Math.min(1, dt * 3.0));
          }
        }

        const speedK = (act === 'dart_evade') ? 9.5 : (act === 'skim_water' ? 6.5 : 5.2);
        // 期望位置 = 巡塘锚点 + 离场偏移；朝向按「到期望点的方向」转，未对齐（>90°）就不挪，
        // 于是「悬停掉头 → 疾掠过去」，这正是真实蜻蜓的节拍，也不可能倒着飞。
        const [aox, aoy, aoz] = d.away.offset(awayK);
        const wantX = d.tx + aox, wantY = d.ty + aoy, wantZ = d.tz + aoz;
        const ix = wantX - d.px, iz = wantZ - d.pz;
        let dfGate = 1;
        if (Math.hypot(ix, iz) > 1e-4) {
          const wantYaw = HK.Face.yawForDir(ix, iz, 'z');
          dfGate = Math.max(0, Math.cos(HK.Face.wrapAngle(wantYaw - d.yaw)));
          d.yaw = HK.Face.turnYaw(d.yaw, wantYaw, 13.0, dt);
        }
        const fk = (1 - Math.exp(-dt * speedK)) * dfGate;
        const prevPX = d.px, prevPZ = d.pz;
        // 位置也要限速：fk 是指数逼近，目标点一跳（换动作/离场）就会「一步跨过半张塘」——
        // 实测单帧 0.31m，肉眼就是瞬移。水平 3.2 m/s、垂直 2.0 m/s 封顶。
        let mvx = (wantX - d.px) * fk, mvy = (wantY - d.py) * fk, mvz = (wantZ - d.pz) * fk;
        const hs = Math.hypot(mvx, mvz), capH = (act === 'dart_evade' ? 4.6 : 3.2) * dt;
        if (hs > capH) { const k = capH / hs; mvx *= k; mvz *= k; }
        d.px += mvx;
        d.py += clamp(mvy, -2.0 * dt, 2.0 * dt);
        d.pz += mvz;
        d.holder.position.set(d.px, d.py, d.pz);
        d.holder.visible = d.away.visible();

        const spd = Math.hypot(d.px - prevPX, d.pz - prevPZ) / dt;
        const targetPitch = (act === 'skim_water' && d.skimT > 0.7 && d.skimT < 1.3) ? -0.32 : clamp(spd * 0.14, 0, 0.22);
        d.pitch = mix(d.pitch, targetPitch, Math.min(1, dt * 8.0));
        d.holder.rotation.set(d.pitch, d.yaw, 0);

        // 翅根交叉淡入：静息手势（±0.78/±0.72 定格）与振翅振荡是两套姿态，
        // 到达芦苇那一帧直接切会在 1/60 秒里跳 0.86 rad —— 这就是「翅膀一顿」。用 0.22s 混过去。
        const resting = (act === 'reed_rest' && Math.hypot(d.px - d.tx, d.pz - d.tz) < 0.06 && Math.abs(d.py - d.ty) < 0.04 && (_dfSurf <= d.ty - 0.03));
        const restFrom = (d.restK === undefined ? 0 : d.restK);
        d.restK = mix(restFrom, resting ? 1 : 0, Math.min(1, dt / 0.22));
        const wf = (act === 'dart_evade' || spd > 0.5) ? 46.0 : 34.0;
        // 相位必须**累积**：以前写的是 sin(t*wf)，而 wf 会随速度在 34/46 之间切，
        // 一切换 t*wf 就整体跳一次（实测翅膀单帧窜 0.5rad、角速度 136rad/s）——
        // 那正是「蜻蜓翅膀一顿」的真凶，跟交叉淡入无关。
        d.flapPh = (d.flapPh === undefined ? 0 : d.flapPh) + dt * wf;
        const wF = 0.14 + Math.sin(d.flapPh + d.ph) * 0.34;
        const wH = 0.14 + Math.sin(d.flapPh + d.ph - 1.5) * 0.32;
        d.m.foreWings[0].rotation.z = mix(-wF, -0.78, d.restK);
        d.m.foreWings[1].rotation.z = mix(wF, 0.78, d.restK);
        d.m.hindWings[0].rotation.z = mix(-wH, -0.72, d.restK);
        d.m.hindWings[1].rotation.z = mix(wH, 0.72, d.restK);

        if (auto || i > 0) {
          d.timer -= dt;
          if (d.timer <= 0) {
            // 常规循环 = 悬停急掠 / 点水 / 飞去芦苇旁歇一下（芦苇停落不再是「夜间专属」，
            // 而是白天也会出现的正常行为之一；夜里蜻蜓整体飞走）。
            // 换动作走群体脱同步令牌：三只不会同时俯冲点水、同时落苇。
            if (dfDesync.claim(i, t)) {
              const r = Math.random();
              d.action = r < 0.30 ? 'skim_water' : (r < 0.62 ? 'reed_rest' : 'hover_patrol');
              if (d.action === dfDesync.lastAct() && d.action !== 'hover_patrol') d.action = 'hover_patrol';
              d.timer = d.action === 'reed_rest' ? (5.4 + Math.random() * 2.2)
                : d.action === 'skim_water' ? (3.0 + Math.random() * 1.6)
                  : (3.2 + Math.random() * 2.5);
              dfDesync.commit(i, t, d.action, [3.0, 5.6]);
            } else d.timer = 0.15;
          }
        }
      }
    });

    return [
      { id: 'dragonfly_pond', name: '三渲二蜻蜓群(3变体)', loopActions: ['hover_patrol','skim_water','reed_rest'], interactActions: ['dart_evade'], actions: ['hover_patrol','skim_water','reed_rest','dart_evade'], root: dragon, targetOffsetY: 0.0, camOffset: V(0.0, 0.79, 1.70), getInfo: () => ({ state: dfList[0].evadeT > 0.05 ? 'dart_evade' : dfList[0].action, pos: [dragon.position.x, dragon.position.y, dragon.position.z] }), hitMembers: dfList.map((d, idx) => ({ obj: addHitSphere(d.holder, 0.26, 0, 0, 0), onHit: () => triggerDfEvadeOne(idx) })), interact: () => triggerDfEvadeOne(0),
        probe: () => dfList.map((d) => ({ yaw: +d.yaw.toFixed(3), k: +d.away.k.toFixed(2), vis: d.holder.visible !== false, act: d.evadeT > 0.05 ? 'dart_evade' : d.action, foreZ: d.m.wingSpanZ.fore, hindZ: d.m.wingSpanZ.hind, foreLeadZ: d.m.wingSpanZ.foreLeadZ, hindLeadZ: d.m.wingSpanZ.hindLeadZ })) },
    ];
  }

  return { createDragonfly };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.StudioVFX, HKAnimalCtx.data.showToast, HKAnimalCtx.data.createDeparture, HKAnimalCtx.data.isHarshWeather, HKAnimalCtx.data.sceneMap.pond.reedPerches);
Object.assign(globalThis, __dragonfly_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__dragonfly_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/dragonfly.js ========== */
/* ========== src/animals/bat.js ========== */
/* ============================================================================
 * bat.js —— 溶洞蝙蝠群（3 只独立精模：4 指骨波浪膜翼）
 * ----------------------------------------------------------------------------
 * 由 misc-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L265–L589 + entity L781
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","showToast"], 'bat.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __bat_exports = (function (ctx, scene, EnvState, animators, showToast) {
  function createBat() {
    // === v2.8 彻底推倒重构：溶洞蝙蝠群（3 只独立高精小蝙蝠：34×22 放样毛躯 + 雕塑大尖耳 + 琥珀红眼 + 真 4 指骨支撑波浪膜翼）===
    const createBatModel = (parentGrp, cfg) => {
      const bRoot = group(parentGrp, 0, 0, 0);
      bRoot.scale.setScalar(cfg.scale || 1.0);
      const hangPivot = group(bRoot, 0, 0, 0);
      // 倒挂坐标系：默认倒挂向下，脚爪在 y=0 扣住洞顶，头部在下方 y=-0.16
      const bodyGrp = group(hangPivot, 0, -0.095, 0);
      bodyGrp.rotation.set(Math.PI, Math.PI, 0); // 倒挂且面向 +Z 观察者！

      const batFurTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        ctx.fillStyle = cfg.furHex || '#362d34'; ctx.fillRect(0, 0, w, h);
        // 腹侧柔和暖灰棕绒毛
        const bg = ctx.createLinearGradient(w * 0.28, 0, w * 0.50, 0);
        bg.addColorStop(0, 'rgba(0,0,0,0)'); bg.addColorStop(1, cfg.bellyHex || '#5a4c52');
        ctx.fillStyle = bg; ctx.fillRect(w * 0.28, h * 0.25, w * 0.22, h * 0.65);
        const bg2 = ctx.createLinearGradient(w * 0.50, 0, w * 0.72, 0);
        bg2.addColorStop(0, cfg.bellyHex || '#5a4c52'); bg2.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = bg2; ctx.fillRect(w * 0.50, h * 0.25, w * 0.22, h * 0.65);
      });
      const furMat = toon(0xffffff, { map: batFurTex });

      // 34×22 平行传输放样躯干+圆润蝠头（rigidHeadFromU=0.68 头部 100% 刚性绑定！）
      const loft = createSkinnedLoftBody(bodyGrp, furMat, [
        { p: [0, -0.072, 0.000], rw: 0.008, rh: 0.008, flat: 0.0 },
        { p: [0, -0.048, 0.002], rw: 0.026, rh: 0.024, flat: 0.0 },
        { p: [0, -0.006, 0.004], rw: 0.036, rh: 0.033, flat: 0.0 },
        { p: [0,  0.032, 0.004], rw: 0.030, rh: 0.028, flat: 0.0 },
        { p: [0,  0.058, 0.008], rw: 0.031, rh: 0.029, flat: 0.0 },
        { p: [0,  0.078, 0.016], rw: 0.022, rh: 0.020, flat: 0.0 },
        { p: [0,  0.086, 0.026], rw: 0.008, rh: 0.008, flat: 0.0 }
      ], 34, 22, 4, V(0, 1, 0), 0.68);
      const [, bChest, , bHead] = loft.bones;
      const [, pChest, , pHead] = loft.bonePos;

      // 头部五官（100% 物理深嵌头骨零悬空：一体双色耳 + 同心贴合眼睑壳 + 嵌入鼻尖/上唇小牙）
      const headAnc = group(bHead, 0, 0.060 - pHead.y, 0.008 - pHead.z);
      // 1) 一体顶点色蝙蝠大尖耳（粉红内耳直接烤在凹面顶点色上，彻底杜绝独立内耳片悬空分层！）
      const batEarMat = toon(0xffffff, { vertexColors: true });
      const ears = [];
      for (const sx of [-1, 1]) {
        const eg = group(headAnc, sx * 0.011, 0.009, -0.003);
        eg.rotation.set(-0.06, sx * 0.14, -sx * 0.22);
        const eGeo = createCuppedEarGeo(0.019, 0.036, 0.012);
        const ep = eGeo.attributes.position, en = eGeo.attributes.normal, ec = [];
        const cOut = new T.Color(0x2d252b), cIn = new T.Color(0x885462);
        for (let k = 0; k < ep.count; k++) {
          const nz = en.getZ(k), py = ep.getY(k), px = Math.abs(ep.getX(k));
          const isInner = (nz > 0.25 && py > 0.006 && py < 0.030 && px < 0.0075);
          const col = isInner ? cIn : cOut;
          ec.push(col.r, col.g, col.b);
        }
        eGeo.setAttribute('color', new T.Float32BufferAttribute(ec, 3));
        mesh(eGeo, batEarMat, eg, true, true);
        ears.push(eg);
      }
      // 2) 深嵌头骨的琥珀红眼 + 同心半球眼睑壳（不用平面外飘贴图，任何侧面 0 悬空！）
      const eyes = [];
      const batLidMat = toon(0x2d242a);
      const batIrisMat = toon(0xe65634);
      const batPupilMat = toon(0x161014);
      const batSpecMat = toon(0xffffff);
      for (const sx of [-1, 1]) {
        const eg = group(headAnc, sx * 0.0135, 0.0055, 0.0092);
        // 眼球深埋头骨一半，只露圆润外凸眼珠
        const ball = ellipsoid(eg, batIrisMat, 0, 0, 0, 0.0052, 0.0054, 0.0052, highResSphere);
        ellipsoid(eg, batPupilMat, sx * 0.0014, 0, 0.0036, 0.0028, 0.0032, 0.0024, highResSphere);
        ellipsoid(eg, batSpecMat, sx * 0.0022, 0.0018, 0.0044, 0.0012, 0.0012, 0.0012, highResSphere);
        // 同心紧贴眼睑壳（sleep 时旋转包住眼球，open 时藏入头骨后上方，0 悬空！）
        const lidGeo = new T.SphereGeometry(0.0058, 12, 10, 0, TAU, 0, Math.PI * 0.62);
        const lid = mesh(lidGeo, batLidMat, eg, false, false);
        const setMode = (mode) => {
          lid.visible = (mode === 'sleep');
          lid.rotation.set(Math.PI * 0.52, 0, 0);
        };
        setMode('sleep');
        eyes.push({ group: eg, setMode });
      }
      // 3) 紧嵌吻端的圆润小鼻尖 + 微凹小嘴 + 贴唇迷你犬齿（侧面绝不外凸悬空！）
      ellipsoid(headAnc, toon(0x523942), 0, 0.0022, 0.0155, 0.0046, 0.0038, 0.0042, highResSphere);
      ellipsoid(headAnc, toon(0x1c1418), 0, -0.0028, 0.0148, 0.0062, 0.0020, 0.0026, highResSphere);
      for (const sx of [-1, 1]) {
        const fGeo = new T.ConeGeometry(0.0011, 0.0028, 5); fGeo.rotateX(Math.PI);
        const fm = mesh(fGeo, toon(0xfaf6ee), headAnc, false, false);
        fm.position.set(sx * 0.0036, -0.0032, 0.0152);
      }

      // === 核心：真·双态翼手目膜翼（收拢裹身披风 + 展开 4 指骨支撑三连月牙波浪翼膜！）===
      const memTex = makeCanvasTex(256, 256, (ctx, w, h) => {
        const g = ctx.createLinearGradient(0, 0, w, h);
        g.addColorStop(0, '#3e2d38'); g.addColorStop(0.6, '#4c3542'); g.addColorStop(1, '#2a1f28');
        ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
        // 半透翼膜血管细脉纹
        ctx.strokeStyle = 'rgba(118,74,88,0.42)'; ctx.lineWidth = 2.2;
        for (let i = 0; i < 6; i++) {
          ctx.beginPath(); ctx.moveTo(w * 0.35, 0); ctx.quadraticCurveTo(w * (0.2 + i * 0.14), h * 0.55, w * (0.1 + i * 0.17), h); ctx.stroke();
        }
      });
      const memMat = toon(0xffffff, { map: memTex, transparent: true, opacity: 0.90, side: T.DoubleSide });
      const boneMat = toon(0x241d22);

      const createBatWing = (side) => {
        const wRoot = group(bChest, side * 0.030, 0.015 - pChest.y, 0.002 - pChest.z);

        // A. 收拢倒挂态：表面共形裹身披风膜翼（贴合躯干成经典倒挂茧形）
        const cloakPivot = group(wRoot, 0, 0, 0);
        const cGeo = new T.SphereGeometry(0.044, 16, 14, side > 0 ? -0.3 : Math.PI - 1.5, 1.8, 0.25, Math.PI * 0.72);
        cGeo.scale(0.95, 1.55, 1.05);
        const cloakMesh = mesh(cGeo, memMat, cloakPivot, true, true);
        cloakMesh.position.set(-side * 0.022, -0.025, 0.004);

        // B. 展开飞翔态：3 节臂骨 + 4 根放射状翼指骨 + 三连月牙缺口扇形翼膜！
        const openPivot = group(wRoot, 0, 0, 0);
        const memShape = new T.Shape();
        memShape.moveTo(0, 0.022);
        memShape.quadraticCurveTo(0.085, 0.068, 0.185, 0.056); // 前缘臂骨到翼尖
        // 经典三连月牙波浪后缘！
        memShape.quadraticCurveTo(0.142, 0.008, 0.132, -0.052);
        memShape.quadraticCurveTo(0.095, -0.016, 0.072, -0.062);
        memShape.quadraticCurveTo(0.036, -0.024, 0.000, -0.068);
        memShape.closePath();
        const mGeo = new T.ShapeGeometry(memShape, 12);
        const mp = mGeo.attributes.position, muv = [];
        for (let i = 0; i < mp.count; i++) muv.push(clamp(mp.getX(i) / 0.19, 0, 1), clamp(0.5 - mp.getY(i) / 0.14, 0, 1));
        mGeo.setAttribute('uv', new T.Float32BufferAttribute(muv, 2));
        if (side < 0) mGeo.scale(-1, 1, 1);
        mesh(mGeo, memMat, openPivot, true, true);
        // 4 根清晰立体翼指骨 + 拇指小爪
        const s = side;
        cylinder(openPivot, boneMat, [0, 0.020, 0], [s * 0.088, 0.056, 0.002], 0.0036, 6);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.185, 0.056, 0], 0.0026, 6);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.132, -0.052, 0], 0.0022, 5);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.072, -0.062, 0], 0.0020, 5);
        cylinder(openPivot, boneMat, [s * 0.088, 0.056, 0.002], [s * 0.086, 0.068, 0.006], 0.0018, 4); // 翼缘小拇指钩

        // mode: 'hang'(倒挂原地拍翼) | 'fly'(平飞状态：bodyGrp 绕 X 转 90° 平放，上下拍翼必须绕局部 Y 轴 + 上抬收折减阻！)
        const setPose = (openK, flapVal, isFlying = false, upTuck = 0) => {
          const ok = clamp(openK, 0, 1);
          cloakPivot.visible = ok < 0.45;
          openPivot.visible = ok >= 0.25;
          if (cloakPivot.visible) cloakPivot.scale.setScalar(clamp(1 - ok * 1.8, 0.01, 1));
          if (openPivot.visible) {
            const baseSc = clamp((ok - 0.25) / 0.75, 0.08, 1);
            if (isFlying) {
              // 平飞空气动力学：绕局部 Y 轴上下猛力扑翼 + 下拍前推微倾 + 上抬时收折翼展减阻！
              openPivot.scale.set(baseSc * (1 - upTuck * 0.20), 1, 1);
              openPivot.rotation.set(0.12 - flapVal * 0.22, side * flapVal, side * (0.14 - flapVal * 0.18));
            } else {
              // 倒挂原地威慑拍翼：向前方扇动
              openPivot.scale.set(baseSc, 1, 1);
              openPivot.rotation.set(0.16, -side * (0.18 + flapVal * 0.55), side * flapVal * 0.28);
            }
          }
        };
        setPose(0, 0);
        return { setPose };
      };
      const wL = createBatWing(-1), wR = createBatWing(1);

      // 倒挂钩爪（大腿根深嵌于臀部 y=-0.044 内侧，配绒毛大腿过渡，顺延至岩顶 y=-0.098 紧抓，零悬空断开！）
      for (const sx of [-1, 1]) {
        ellipsoid(bodyGrp, furMat, sx * 0.012, -0.052, 0.001, 0.008, 0.012, 0.008, highResSphere);
        cylinder(bodyGrp, boneMat, [sx * 0.011, -0.046, 0.001], [sx * 0.013, -0.097, 0], 0.0032, 6);
        for (const tz of [-0.006, 0.0, 0.006]) cylinder(bodyGrp, boneMat, [sx * 0.013, -0.096, 0], [sx * 0.013, -0.102, tz], 0.0017, 4);
      }

      return { bRoot, hangPivot, bodyGrp, ears, eyes, wL, wR };
    };

    // 独立溶洞钟乳石岩顶拱棚（z=-3.35 远离电线不重叠，3 只蝙蝠脚爪 100% 紧抓在岩顶底面绝不悬空！）
    // 倒挂点来自场景清单：洞口跟着场景走（以前写死 -0.35/1.65/-3.35）
    const BAT = ctx.anchor('cave.batRoost', 'bat.js');
    const bat = group(ctx.animalRoot, BAT.x, BAT.y, BAT.z, 'cave_bat');
    // 出洞盘旋的圈大小/爬升/下坠来自场景清单（主场景把 air.scale 调大就是绕地图一圈）
    const BATF = ctx.sceneMap.air.bat;
    const batAir = () => (ctx.sceneMap.air.scale || 1);
    const caveRockMat = toon(0x5a565e);
    const caveDarkMat = toon(0x444048);
    // 顶部岩棚横梁 + 左侧/右侧天然溶洞石柱支脚
    ellipsoid(bat, caveRockMat,  0.00, 0.14, 0.00, 0.82, 0.16, 0.34, highResSphere);
    ellipsoid(bat, caveDarkMat, -0.42, 0.11, 0.06, 0.36, 0.15, 0.24, highResSphere);
    ellipsoid(bat, caveDarkMat,  0.42, 0.13,-0.04, 0.36, 0.14, 0.24, highResSphere);
    cylinder(bat, caveRockMat, [-0.74, -1.65, -0.10], [-0.66, 0.12, -0.04], 0.12, 8);
    cylinder(bat, caveRockMat, [ 0.74, -1.65, -0.10], [ 0.66, 0.12, -0.04], 0.12, 8);
    // 3 根自然钟乳石小岩突，精准承接 3 只蝙蝠的倒挂钩爪（零悬空！）
    const batMembers = [
      { ox:  0.00, oy:  0.00, oz:  0.00, sc: 1.04, ph: 0.0, furHex: '#342b32', bellyHex: '#5a4c52' },
      { ox: -0.42, oy: -0.04, oz:  0.06, sc: 0.94, ph: 1.8, furHex: '#2e262e', bellyHex: '#4e4248' },
      { ox:  0.42, oy:  0.02, oz: -0.04, sc: 0.98, ph: 3.4, furHex: '#3c3238', bellyHex: '#625258' }
    ].map((c, idx) => {
      cylinder(bat, caveDarkMat, [c.ox, 0.14, c.oz], [c.ox, c.oy + 0.002, c.oz], 0.036, 7);
      const h = group(bat, c.ox, c.oy, c.oz);
      return { ...c, holder: h, m: createBatModel(h, c), panic: 0 };
    });
    const batSt = batMembers[0];
    let batLastT = 0;
    batMembers.forEach((b, idx) => { b.action = 'hang_sway'; b.timer = 2.8 + idx * 1.4; b.flyT = -1; b.lastSeq = -1; b.clicks = 0; b.clickDecay = 0; b.yawSm = 0; });
    const triggerBatOne = (idx = 0) => {
      const b = batMembers[clamp(idx, 0, batMembers.length - 1)];
      if (!b || b.flyT >= 0) return;
      b.clicks++;
      b.clickDecay = 5.0;
      if (b.clicks >= 3) {
        b.clicks = 0; b.flyT = 0; b.panic = 0;
        showToast(`第 ${idx + 1} 号蝙蝠被连点 3 次！松爪坠落半拍后展翼盘旋飞走，同伴继续安睡！`);
      } else {
        b.panic = 1.0;
        showToast(`第 ${idx + 1} 号蝙蝠受惊睁眼拍翼抗议（第 ${b.clicks}/3 次，再点 ${3 - b.clicks} 次这只就会飞走！）`);
      }
    };
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - batLastT)); batLastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'cave_bat') ? EnvState.lockedAction : null;

      for (let i = 0; i < batMembers.length; i++) {
        const b = batMembers[i];
        if (b.clickDecay > 0) { b.clickDecay -= dt; if (b.clickDecay <= 0) b.clicks = 0; }
        // 手动预览按钮仅触发第 0 只领头蝙蝠，绝不 3 只齐飞！
        if (i === 0 && lock === 'bat_fly_away' && b.lastSeq !== EnvState.actionSeq && b.flyT < 0) {
          b.lastSeq = EnvState.actionSeq; b.flyT = 0;
        }
        if (i === 0 && lock === 'panic_flap') b.panic = 1.0;
        b.panic = Math.max(0, b.panic - dt * 0.55);

        // 1) 单只真实蝙蝠飞行状态：松爪落体半拍(0~0.12) -> 水平展翼上下扑翼大弧线倾侧盘旋(0.12~0.84) -> 减速抬头后空翻 180° 精准勾回钟乳石(0.84~1.0)
        if (b.flyT >= 0) {
          b.flyT += dt;
          const totalFly = 5.6;
          const u = clamp(b.flyT / totalFly, 0, 1);
          const dirSign = (i === 1) ? -1 : 1;
          const prevP = b.holder.position.clone();
          let fx, fy, fz;
          if (u < 0.12) {
            // 阶段1：松爪自由落体坠落 0.24m + 展翼拉起
            const k = u / 0.12;
            fx = b.ox; fy = b.oy - Math.sin(k * Math.PI * 0.5) * BATF.drop * batAir(); fz = b.oz + k * BATF.push * batAir();
          } else if (u < 0.86) {
            // 阶段2：流畅大椭圆盘旋飞行 + 每次下拍自然升沉起伏（bobbing）
            const k = (u - 0.12) / 0.74;
            const ang = k * TAU;
            fx = b.ox + dirSign * Math.sin(ang) * BATF.rx * batAir();
            fz = b.oz + BATF.push * batAir() + (1 - Math.cos(ang)) * BATF.rz * batAir();
            fy = b.oy - BATF.drop * batAir() + Math.sin(k * Math.PI) * BATF.rise * batAir() + Math.sin(t * 16.0 + b.ph) * 0.025;
          } else {
            // 阶段3：减速拉升至钟乳石下方，抬头后空翻 180° 用后爪精准挂回！
            const k = (u - 0.86) / 0.14;
            const s = k * k * (3 - 2 * k);
            fx = mix(b.ox, b.ox, s);
            fz = mix(b.oz + BATF.push * batAir(), b.oz, s);
            fy = mix(b.oy - BATF.drop * batAir(), b.oy, s) - Math.sin(k * Math.PI) * 0.06;
          }
          b.holder.position.set(fx, fy, fz);
          const dv = b.holder.position.clone().sub(prevP);
          const hSpd = Math.hypot(dv.x, dv.z);
          if (hSpd > 0.001 && u > 0.08 && u < 0.88) {
            // 朝真实位移方向限速跟随（旧版是 dy*dt*10 的比例插值：起飞快、转角大时一帧 0.86rad）
            b.yawSm = HK.Face.turnYaw(b.yawSm, Math.atan2(dv.x, dv.z), 10.0, dt);
          } else {
            // 归位/挂回：朝向也限速回到倒挂的 0°，不再直接赋值
            b.yawSm = HK.Face.turnYaw(b.yawSm, 0, 8.0, dt);
          }
          b.holder.rotation.y = b.yawSm;
          // 身体姿态：倒挂(PI) -> 平飞(PI*0.52 略带爬升/俯冲角) -> 归巢后空翻回倒挂(PI)
          // pitchVel 由逐帧位移派生：盘旋换向那一帧会从 +0.22 直接翻到 −0.22
          // （实测一帧 0.35rad = 34.8rad/s）。先按 7.5rad/s 限速再进姿态。
          const pitchWant = clamp(-dv.y / Math.max(0.01, hSpd) * 0.35, -0.22, 0.22);
          b.pitchSm = (b.pitchSm === undefined) ? pitchWant : b.pitchSm + clamp(pitchWant - b.pitchSm, -7.5 * dt, 7.5 * dt);
          const pitchVel = b.pitchSm;
          const flipK = clamp(Math.min(u / 0.14, (1 - u) / 0.14), 0, 1);
          const smoothFlip = flipK * flipK * (3 - 2 * flipK);
          // 三条姿态通道统一限速 ≤7.5rad/s：起飞/归巢与「受惊拍翼」交接时，上一帧 bodyGrp
          // 可能还停在 π±0.34、挂点 z 0.11~0.22，直接按公式赋值就是一帧硬翻。
          const bg = b.m.bodyGrp.rotation;
          const bgX = mix(Math.PI, Math.PI * 0.42 + pitchVel, smoothFlip);
          const bgY = mix(Math.PI, 0, smoothFlip);
          bg.x += clamp(bgX - bg.x, -7.5 * dt, 7.5 * dt);
          bg.y += clamp(bgY - bg.y, -7.5 * dt, 7.5 * dt);
          bg.z += clamp(-bg.z, -7.5 * dt, 7.5 * dt);
          // 转弯自然倾侧（banking into turn）
          const batPivZ = -dirSign * 0.28 * smoothFlip;
          b.m.hangPivot.rotation.z += clamp(batPivZ - b.m.hangPivot.rotation.z, -7.5 * dt, 7.5 * dt);
          // 真实非对称蝙蝠扑翼：有力下拍(40%) + 略微收折上抬(60%)！
          const cyc = ((t * 2.9 + b.ph) % 1 + 1) % 1;
          const flapWave = cyc < 0.40 ? Math.cos((cyc / 0.40) * Math.PI) : -Math.cos(((cyc - 0.40) / 0.60) * Math.PI);
          const upTuck = cyc >= 0.40 ? Math.sin(((cyc - 0.40) / 0.60) * Math.PI) : 0;
          b.m.wL.setPose(1.0, flapWave * 0.72, true, upTuck);
          b.m.wR.setPose(1.0, flapWave * 0.72, true, upTuck);
          for (const e of b.m.eyes) e.setMode('open');
          if (u >= 1) {
            // 不硬写回倒挂姿态：这一刻 bodyGrp/挂点已由上面的限速收敛到 (π, π, 0)/(z→0)，
            // 硬写反而会在限速还没走完时二次跳一下。交给下一帧的倒挂分支各自限速收回。
            b.flyT = -1; b.holder.position.set(b.ox, b.oy, b.oz); b.yawSm = 0;
          }
          continue;
        }

        // 2) 倒挂原地态（受惊拍翼 / 抖耳张望 / 展膜伸懒腰 / 浅眠微晃）
        b.holder.position.set(b.ox, b.oy, b.oz);
        // 归巢最后一帧 yawSm 可能还有残差：直接清零就是一帧转身 → 限速收回
        b.holder.rotation.set(0, HK.Face.turnYaw(b.holder.rotation.y, 0, 7.5, dt), 0);
        // 本帧起始姿态：限速的统一起点，必须在任何人写姿态之前抓
        const prevBodyY = b.m.bodyGrp.rotation.y, prevPivZ = b.m.hangPivot.rotation.z;
        // 受惊拍翼时 bodyGrp 会左右摆头 π±0.34；这里**限速**收回 π，
        // 直接赋值就是切动作那一刻跳 0.34rad（实测就是蝙蝠「甩头」）。
        b.m.bodyGrp.rotation.set(Math.PI, HK.Face.turnYaw(prevBodyY, Math.PI, 8.0, dt), 0);
        // 同理：受惊拍翼会左右甩 pivot，直接清零就是 0.2rad 的跳
        b.m.hangPivot.rotation.z = mix(prevPivZ, 0, Math.min(1, dt * 9.0));
        const curAct = b.panic > 0.08 ? 'panic_flap' : ((i === 0 && lock && lock !== 'bat_fly_away') ? lock : b.action);

        if (curAct === 'panic_flap') {
          // 摆头幅度要**渐入**：受惊那一帧直接从 0 跳到 sin(...)*0.22 就是一次 0.13rad 的甩头。
          b.panicK = Math.min(1, (b.panicK || 0) + dt / 0.18);
          b.m.hangPivot.rotation.z = Math.sin(t * 11.0 + b.ph) * 0.22 * b.panicK;
          const fl = Math.sin(t * 17.0 + b.ph) * 0.78;
          b.m.wL.setPose(1.0, fl, false, 0);
          b.m.wR.setPose(1.0, fl, false, 0);
          for (const e of b.m.eyes) e.setMode('open');
        } else if (curAct === 'ear_twitch_peek') {
          b.m.hangPivot.rotation.z = Math.sin(t * 1.4 + b.ph) * 0.06;
          b.m.bodyGrp.rotation.y = Math.PI + Math.sin(t * 2.6 + b.ph) * 0.34;
          const tw = Math.sin(t * 24.0 + b.ph) * 0.14;
          if (b.m.ears && b.m.ears.length === 2) { b.m.ears[0].rotation.z = 0.22 + tw; b.m.ears[1].rotation.z = -0.22 - tw * 0.4; }
          b.m.wL.setPose(0.0, 0, false, 0); b.m.wR.setPose(0.0, 0, false, 0);
          for (const e of b.m.eyes) e.setMode('open');
        } else if (curAct === 'wing_stretch') {
          const stK = 0.5 + 0.5 * Math.sin(t * 2.2 + b.ph);
          b.m.hangPivot.rotation.z = Math.sin(t * 1.2 + b.ph) * 0.07;
          b.m.wL.setPose(stK * 0.85, 0.24 * stK, false, 0);
          b.m.wR.setPose(stK * 0.85, 0.24 * stK, false, 0);
          for (const e of b.m.eyes) e.setMode(stK > 0.5 ? 'open' : 'sleep');
        } else {
          b.m.hangPivot.rotation.z = Math.sin(t * 1.6 + b.ph) * 0.07;
          b.m.wL.setPose(0.0, 0, false, 0); b.m.wR.setPose(0.0, 0, false, 0);
          for (const e of b.m.eyes) e.setMode('sleep');
        }

        // 三套摆头手势（受惊/抖耳/展膜/浅眠）各写各的目标值，切动作那一帧必然跳一下。
        // 统一在末尾按 8rad/s 限速：不管前面赋的是多少，一帧最多动 8·dt。
        b.m.bodyGrp.rotation.y = HK.Face.turnYaw(prevBodyY, b.m.bodyGrp.rotation.y, 8.0, dt);
        b.m.hangPivot.rotation.z = prevPivZ + clamp(b.m.hangPivot.rotation.z - prevPivZ, -8.0 * dt, 8.0 * dt);

        if (auto || i > 0) {
          b.timer -= dt;
          if (b.timer <= 0) {
            // 三只蝙蝠共用脱同步令牌：不会三只同时抖耳/同时展膜
            if (batDesync.claim(i, t)) {
              const pool = ['hang_sway', 'hang_sway', 'ear_twitch_peek', 'wing_stretch'];
              b.action = batDesync.pick(i, pool);
              b.timer = 2.8 + Math.random() * 2.8;
              batDesync.commit(i, t, b.action, [2.6, 5.2]);
            } else b.timer = 0.15;
          }
        }
      }
    });

    return [
      { id: 'cave_bat', name: '溶洞蝙蝠群(3只真膜翼精模)', loopActions: ['hang_sway','ear_twitch_peek','wing_stretch'], interactActions: ['panic_flap','bat_fly_away'], actions: ['hang_sway','ear_twitch_peek','wing_stretch','panic_flap','bat_fly_away'], root: bat, targetOffsetY: -0.10, camOffset: V(0.42, -0.04, 0.72), getInfo: () => ({ state: batSt.flyT >= 0 ? 'bat_fly_away' : (batSt.panic > 0.08 ? 'panic_flap' : batSt.action), pos: [bat.position.x, bat.position.y, bat.position.z] }), hitMembers: batMembers.map((b, idx) => ({ obj: addHitSphere(b.holder, 0.20, 0, -0.10, 0), onHit: () => triggerBatOne(idx) })), interact: () => triggerBatOne(0) },
    ];
  }

  return { createBat };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __bat_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__bat_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/bat.js ========== */
/* ========== src/animals/underground-fish.js ========== */
/* ============================================================================
 * underground-fish.js —— 地下发光盲鱼群（3 条荧光精模，复用 fish 的鱼群控制器）
 * ----------------------------------------------------------------------------
 * 由 miso-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L590–L599 + entity L782
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(['createFishSchool','sceneMap'], 'underground-fish.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __underground_fish_exports = (function (ctx, createFishSchool) {
  function createUndergroundFish() {
    // 地下水潭跟着池塘走（以前写死旧池心 2.25/0.10）
    const FS = ctx.anchor('cave.fish', 'underground-fish.js');
    const glowCtrl = createFishSchool('fish_underground_glow', '地下发光盲鱼群(3条荧光精模)', FS.x, FS.z, 0.72, 0.58, FS.y, [
      { scale: 0.96, plump: 0.84, backHex: '#84f6e4', midHex: '#b8fff4', bellyHex: '#dcfff9', isGlow: true, tailLen: 1.08, finH: 1.15, pecLen: 1.10, yOff:  0.00 },
      { scale: 0.86, plump: 0.82, backHex: '#76ecd8', midHex: '#aefcf0', bellyHex: '#d4fff7', isGlow: true, tailLen: 1.04, finH: 1.10, pecLen: 1.05, yOff: -0.02 },
      { scale: 0.90, plump: 0.85, backHex: '#92faf0', midHex: '#c6fff6', bellyHex: '#e4fffb', isGlow: true, tailLen: 1.06, finH: 1.12, pecLen: 1.08, yOff:  0.02 }
    ], {
      phaseOff: 4.0, isUnderground: true,
      loopActions: ['cruise_swim', 'hover_pause'],
      interactActions: ['panic_dart'],
      toast: '幽青色发光盲鱼群受惊甩动半透荧光纱尾，在水底划出三道青光！'
    });
    return glowCtrl;
  }

  return { createUndergroundFish };
})(HKAnimalCtx.data, HKAnimalCtx.data.createFishSchool);
Object.assign(globalThis, __underground_fish_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__underground_fish_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/underground-fish.js ========== */
/* ========== src/animals/swallow.js ========== */
/* ============================================================================
 * swallow.js —— 黄昏归巢家燕群（5 只精模 + 掠飞交互）
 * ----------------------------------------------------------------------------
 * 由 misc-animals.js 按函数边界切出（2026-11-27 结构整理：一物种一文件）。
 * 正文逐字节保持不变，只把 entity 字面量从原来的 return 数组里挪进本文件。
 * 原区间：L601–L777 + entity L783
 * ========================================================================== */
'use strict';
HKAnimalCtx.require(["sceneMap","scene","EnvState","animators","showToast"], 'swallow.js');
// CTX BODY BEGIN —— 正文来自源文件；仅下方列出的可变标量以 ctx.* 读取，其余逐字节不变
var __swallow_exports = (function (ctx, scene, EnvState, animators, showToast) {
  function createSwallowFlock() {
    // 5 只全真实建模高空归巢家燕群（32×20 样条流线躯干 + 手绘靛蓝/栗喉/奶白家燕羽纹 + 分叉长燕尾 + 3 骨弧面飞翼，绝非纸片剪影！）
    // 燕群中心来自场景清单（以前写死 -1.2/2.65/-1.0）
    const SKY = ctx.anchor('sky.swallow', 'swallow.js');
    const SKY2 = ctx.anchor('sky.swallowB', 'swallow.js');
    const dusk = group(ctx.animalRoot, SKY.x, SKY.y, SKY.z, 'dusk_bird_silhouette');
    const swBodyTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#f2ece0'; ctx.fillRect(0, 0, w, h); // 奶白腹羽
      const drawB = (x0, x1) => {
        const g = ctx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#22334f'); g.addColorStop(0.8, '#2d4468'); g.addColorStop(1, 'rgba(45,68,104,0)');
        ctx.fillStyle = g; ctx.fillRect(Math.min(x0, x1), h * 0.16, Math.abs(x1 - x0), h * 0.82);
      };
      drawB(0, w * 0.38); drawB(w, w * 0.62);
      ctx.fillStyle = '#20304a'; ctx.fillRect(0, 0, w, h * 0.22); // 靛蓝头顶
      ctx.fillStyle = '#b85432'; // 标志性家燕栗红额喉斑
      ctx.beginPath(); ctx.ellipse(w * 0.50, h * 0.24, w * 0.18, h * 0.075, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#22334f'; ctx.fillRect(w * 0.30, h * 0.30, w * 0.40, h * 0.045); // 深蓝胸带
    });
    const swBodyMat = swBodyTex ? toon(0xffffff, { map: swBodyTex }) : toon(0x263856);
    const swWingTex = makeCanvasTex(256, 256, (ctx, w, h) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      g.addColorStop(0, '#2c4264'); g.addColorStop(0.6, '#20304a'); g.addColorStop(1, '#141e30');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(130,156,192,0.28)'; ctx.lineWidth = 3;
      for (let x = 22; x < w; x += 22) {
        ctx.beginPath(); ctx.moveTo(x, h * 0.12); ctx.quadraticCurveTo(x - 12, h * 0.56, x - 22, h * 0.96); ctx.stroke();
      }
    });
    const swWingMat = swWingTex ? toon(0xffffff, { map: swWingTex, side: T.DoubleSide }) : toon(0x20304a, { side: T.DoubleSide });
    const swTailMat = toon(0x1b2940);

    const buildRealSwallow = (parentGrp, sc) => {
      const sRoot = group(parentGrp, 0, 0, 0); sRoot.scale.setScalar(sc);
      const loft = createSkinnedLoftBody(sRoot, swBodyMat, [
        { p: [0, 0.000, -0.115], rw: 0.006, rh: 0.005, flat: 0.0 },
        { p: [0, 0.002, -0.065], rw: 0.024, rh: 0.021, flat: 0.06 },
        { p: [0, 0.004,  0.005], rw: 0.036, rh: 0.031, flat: 0.10 },
        { p: [0, 0.010,  0.068], rw: 0.030, rh: 0.027, flat: 0.04 },
        { p: [0, 0.016,  0.108], rw: 0.026, rh: 0.024, flat: 0.0 },
        { p: [0, 0.012,  0.136], rw: 0.009, rh: 0.008, flat: 0.0 }
      ], 32, 20, 4, V(0, 1, 0), 0.72);
      const [sTail, sBody, , sHead] = loft.bones;
      const [spTail, spBody, , spHead] = loft.bonePos;
      // 经典修长分叉燕尾（2 根优雅外侧长尾羽 + 中央尾扇）
      const tAnc = group(sTail, 0, -spTail.y, -0.105 - spTail.z);
      for (const sx of [-1, 1]) {
        const fGeo = createTaperedWhiskerGeo([[sx * 0.006, 0, 0], [sx * 0.026, -0.002, -0.065], [sx * 0.056, -0.004, -0.138]], 0.008, 10, 6);
        mesh(fGeo, swTailMat, tAnc, true, false);
      }
      ellipsoid(tAnc, swTailMat, 0, 0, -0.035, 0.018, 0.004, 0.042, highResSphere);
      // 深嵌小喙 + 表面贴合眼
      const hAnc = group(sHead, 0, 0.014 - spHead.y, 0.108 - spHead.z);
      const bk = createArticulatedBeak(hAnc, { style: 'egret', len: 0.028, w: 0.014, h: 0.011, mat: toon(0x222024) });
      bk.group.position.set(0, -0.003, 0.016);
      const sxE = loft.sampleSurfaceX(0.018, 0.118);
      for (const sx of [-1, 1]) {
        const eye = buildAnimeEye(hAnc, 0x1a1512, 0.0052, 0.0058, 0.0055);
        eye.group.position.set(sx * Math.max(0.014, sxE - 0.002), 0.004, 0.010);
        eye.group.rotation.y = sx > 0 ? -0.24 : (Math.PI + 0.24);
      }
      // 家燕专属：高展弦比、前探锐角后掠的真正“镰刀弯月窄尖燕翼”（2 节可动肩+肘关节！）
      const createSwallowSickleWing = (parentBone, side) => {
        const wRoot = group(parentBone, side * 0.024, 0.010 - spBody.y, 0.026 - spBody.z);
        const shoulder = group(wRoot, 0, 0, 0);
        // 一体无缝三渲二家燕长弧镰刀翼（16 格可弯曲弧面，零肘部缺口！手腕自然微前探、翼尖优雅顺滑后掠，滑翔时呈真实舒展扁平浅拱滑翔翼，绝不折成奇形怪状大钳子！）
        const wingShape = new T.Shape();
        wingShape.moveTo(0, -0.036); // 前缘肩根 (+Z 朝前)
        wingShape.bezierCurveTo(0.055, -0.056, 0.125, -0.048, 0.210, -0.008); // 腕部微前探后平滑向后收窄
        wingShape.bezierCurveTo(0.265,  0.018, 0.305,  0.052, 0.325,  0.088); // 翼尖顺滑后掠收尖（绝不折成 90° 弯钩！）
        wingShape.bezierCurveTo(0.245,  0.072, 0.145,  0.044, 0.000,  0.058); // 饱满平滑后缘飞羽
        wingShape.closePath();
        const wGeo = new T.ShapeGeometry(wingShape, 18);
        const wp = wGeo.attributes.position, wuv = [];
        for (let k = 0; k < wp.count; k++) wuv.push(clamp(wp.getX(k) / 0.33, 0, 1), clamp((wp.getY(k) + 0.06) / 0.15, 0, 1));
        wGeo.setAttribute('uv', new T.Float32BufferAttribute(wuv, 2));
        wGeo.rotateX(-Math.PI * 0.5);
        // 赋予翼展方向自然微弧拱度（翼中微拱、翼尖轻垂/上反柔美翼型）
        const wp2 = wGeo.attributes.position;
        for (let k = 0; k < wp2.count; k++) {
          const spanU = clamp(wp2.getX(k) / 0.33, 0, 1);
          const arch = Math.sin(spanU * Math.PI) * 0.016 - spanU * spanU * 0.006;
          wp2.setY(k, wp2.getY(k) + arch);
        }
        wGeo.computeVertexNormals();
        if (side < 0) wGeo.scale(-1, 1, 1);
        mesh(wGeo, swWingMat, shoulder, true, false);

        // 真实鸟类滑翔与拍翼姿态：
        // - 滑翔 (glideK=1)：双翼几乎水平舒展（轻微上反角 +4°），肩部仅微后掠 ~9°（sweepY = side*0.16），像风筝/海鸥般稳稳托住气流！
        // - 拍翼 (glideK=0)：上下有力扑动 + 下拍前倾 + 上抬微微后收减阻！
        const setWingPose = (glideK, flapAng, tuckK = 0) => {
          const shoulderZ = side * (flapAng * (1 - glideK) + glideK * 0.06);
          // 滑翔态：整只完整燕翼明显向后折叠/掠斜约 38°（+side * 0.66 rad -> 翼尖指向燕尾方向，成高速俯冲滑翔三角箭矢剪影！）
          const sweepY = side * (0.04 + glideK * 0.62 + tuckK * 0.14);
          const pitchX = 0.04 - flapAng * (1 - glideK) * 0.16 - glideK * 0.05;
          shoulder.rotation.set(pitchX, sweepY, shoulderZ);
          shoulder.scale.set(1 - tuckK * 0.12 * (1 - glideK), 1, 1);
        };
        return { root: wRoot, setWingPose };
      };
      const wL = createSwallowSickleWing(sBody, -1);
      const wR = createSwallowSickleWing(sBody,  1);
      wL.setWingPose(0.0, 0, 0); wR.setWingPose(0.0, 0, 0);
      return { sRoot, wL, wR };
    };

    // 5 只错落有致的独立飞越家燕群（非僵硬固定队形，每只有自然横向/高度漂移与连贯“振翅→滑翔”过渡，按固定周期斜掠飞过地图！）
    const duskFlock = [
      { ox:  0.00, oy:  0.05, oz:  0.00, sc: 1.02, freq: 6.2, ph: 0.0, driftA: 0.32, driftF: 0.55 },
      { ox: -1.35, oy:  0.34, oz: -0.95, sc: 0.96, freq: 6.8, ph: 1.4, driftA: 0.40, driftF: 0.48 },
      { ox:  1.15, oy: -0.18, oz: -1.35, sc: 0.98, freq: 5.9, ph: 2.7, driftA: 0.36, driftF: 0.62 },
      { ox: -0.55, oy:  0.52, oz: -2.25, sc: 0.93, freq: 7.1, ph: 4.1, driftA: 0.44, driftF: 0.51 },
      { ox:  1.95, oy:  0.22, oz: -2.65, sc: 0.95, freq: 6.5, ph: 5.3, driftA: 0.38, driftF: 0.44 }
    ].map((f) => {
      const holder = group(ctx.animalRoot, SKY2.x, SKY2.y + f.oy, SKY2.z);
      return { ...f, holder, sw: buildRealSwallow(holder, f.sc), glideSm: 1.0 };
    });
    // 闭合椭圆航线来自场景清单（主场景把 rx/rz 放大就是「绕整张地图飞一圈」）
    const ORB = (ctx.sceneMap && ctx.sceneMap.air && ctx.sceneMap.air.swallow)
      || { cx: 0.0, cz: -0.55, rx: 5.0, rz: 3.15, lap: 13.0 };
    const duskSt = { passT: 2.8, lastSeq: -1 };
    let duskLastT = 0;
    const duskAsym = (ph) => { const f = ((ph % 1) + 1) % 1; return f < 0.35 ? -Math.cos((f / 0.35) * Math.PI) : Math.cos(((f - 0.35) / 0.65) * Math.PI); };
    // 点「掠过」时**不许**把整圈进度清零：清零等于把鸟瞬移到航线起点（实测 16m、朝向同时翻 180°）。
    // 改成给一个 2.6s 的加速段 —— 画面上是「忽然掠得快了一圈」，位置和朝向全程连续。
    const triggerDuskFlyover = () => { duskSt.boostT = 2.6; showToast('5 只归巢家燕错落有致地自西北天际振翅滑翔掠过！'); };
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - duskLastT)); duskLastT = t;
      if (EnvState.mode !== 'auto' && EnvState.activeId === 'dusk_bird_silhouette' && EnvState.lockedAction === 'dusk_flyover' && EnvState.actionSeq !== duskSt.lastSeq) {
        duskSt.lastSeq = EnvState.actionSeq;
        duskSt.boostT = 2.6;        // 加速一圈，进度**不清零**（清零 = 瞬移）
      }
      if (duskSt.boostT > 0) duskSt.boostT = Math.max(0, duskSt.boostT - dt);
      const lapK = 1 + 1.6 * (duskSt.boostT > 0 ? Math.sin(Math.PI * (1 - duskSt.boostT / 2.6)) : 0);
      duskSt.passT = (duskSt.passT + dt * lapK) % ORB.lap;
      const th = (duskSt.passT / ORB.lap) * Math.PI * 2;
      // 闭合椭圆航线：位置由 θ 解析给出（C∞），切线也由 θ 解析给出，
      // 于是「yaw = atan2(位移)」永远连续 —— 回绕那次瞬移从根上不存在了。
      // 以前这里是直线 leadX=-7.6→7.6 再 %12 回绕：一帧跨 15.2m，同时 yaw 翻 180°。
      const leadX = ORB.cx + Math.cos(th) * ORB.rx;
      const leadZ = ORB.cz + Math.sin(th) * ORB.rz;
      const tanX = -Math.sin(th) * ORB.rx, tanZ = Math.cos(th) * ORB.rz;
      const spdLen = Math.hypot(tanX, tanZ) || 1;
      const fwdX = tanX / spdLen, fwdZ = tanZ / spdLen;
      const rightX = -fwdZ, rightZ = fwdX;
      const baseYaw = Math.atan2(fwdX, fwdZ);
      const edgeFade = 1.0;

      for (let i = 0; i < duskFlock.length; i++) {
        const f = duskFlock[i];
        // 真实家燕“3~4 拍利落深振翅爬升(1.3s) ↔ 2.1s 舒展微上反长距离静翼滑翔”（绝非一直上下乱扇！）
        const cycB = ((t + f.ph * 0.7) % 3.4 + 3.4) % 3.4;
        const isGlide = cycB > 1.30;
        f.glideSm = mix(f.glideSm, isGlide ? 1.0 : 0.0, Math.min(1, dt * 7.5));
        // 上下起伏必须**周期连续**：振翅段与滑翔段在 1.30 处相接，
        // 旧版滑翔段用 (cycB-1.35)/1.45，跑到周期末只走到 1.414π，回不到振翅段的起点 −0.09，
        // 于是每 3.4s 循环的那一帧整只鸟掉 6.5cm（实测）。现在两端都正好落在 ±0.09 且斜率为 0。
        const boundY = isGlide
          ? Math.cos(((cycB - 1.30) / 2.10) * Math.PI) * 0.09
          : -Math.cos((cycB / 1.30) * Math.PI) * 0.09;

        const latDrift = Math.sin(t * f.driftF * 1.25 + f.ph) * (f.driftA * 1.25);
        const latVel = Math.cos(t * f.driftF * 1.25 + f.ph) * f.driftF * 1.25 * (f.driftA * 1.25);
        const altDrift = Math.cos(t * f.driftF * 0.9 + f.ph) * 0.18 + boundY;
        const prevP = f.holder.position.clone();
        const cx = leadX + rightX * (f.ox + latDrift) + fwdX * f.oz;
        const cz = leadZ + rightZ * (f.ox + latDrift) + fwdZ * f.oz;
        const cy = SKY2.y + f.oy + altDrift + Math.sin(th) * 0.16;
        f.holder.position.set(cx, cy, cz);
        const isDuskWin = (EnvState.hour >= 16.0 && EnvState.hour <= 19.3) && (EnvState.weather === 'clear' || EnvState.weather === 'windy');
        const manualSw = (EnvState.mode === 'manual' && EnvState.activeId === 'dusk_bird_silhouette');
        f.holder.scale.setScalar(1.0);
        const _swS = HKSceneMap.MAP.stage; f.holder.visible = (isDuskWin || manualSw) && (Math.abs(cx - _swS.cx) <= _swS.w * 0.5 + 0.6 && Math.abs(cz - _swS.cz) <= _swS.d * 0.5 + 0.6);

        // 依据真实速度向量驱动偏航、俯仰与优雅 S 形倾侧滚转（banking）
        const dv = f.holder.position.clone().sub(prevP);
        const hSpd = Math.hypot(dv.x, dv.z);
        const realYaw = hSpd > 0.002 ? Math.atan2(dv.x, dv.z) : baseYaw;
        // 俯仰不要再按「hSpd 是否超过阈值」开关：阈值附近一开一关就是 0.28rad 的跳变（实测 0.44）。
        // 给 hSpd 取个下限再算角度，再一阶跟随一下，楔形抖动就没了。
        const hRef = Math.max(hSpd, 0.004);
        const rawPitch = hSpd > 0.0005 ? clamp(-Math.atan2(dv.y, hRef) * 0.8, -0.28, 0.28) : 0;
        f.pitchSm = mix(f.pitchSm === undefined ? 0 : f.pitchSm, rawPitch, Math.min(1, dt * 10));
        const realPitch = f.pitchSm;
        const bank = clamp(-latVel * 0.95, -0.48, 0.48);
        f.holder.rotation.set(realPitch, realYaw, bank);

        // 非对称高频燕翼扑动：下拍(36%)全力伸直扫压，上抬(64%)迅捷屈肘折翅减阻！
        const beatPh = ((t * (f.freq * 0.45) + f.ph) % 1 + 1) % 1;
        const flapAng = beatPh < 0.36
          ? Math.cos((beatPh / 0.36) * Math.PI) * 0.64        // +0.64 -> -0.64 强力下拍
          : -Math.cos(((beatPh - 0.36) / 0.64) * Math.PI) * 0.64; // -0.64 -> +0.64 利落上抬
        const tuckK = beatPh >= 0.36 ? Math.sin(((beatPh - 0.36) / 0.64) * Math.PI) * (1 - f.glideSm) : 0;
        f.sw.wL.setWingPose(f.glideSm, flapAng, tuckK);
        f.sw.wR.setWingPose(f.glideSm, flapAng, tuckK);
        if (i === 0) { dusk.position.copy(f.holder.position); dusk.rotation.copy(f.holder.rotation); }
      }
    });

    return [
      { id: 'dusk_bird_silhouette', name: '黄昏归鸟群(5只家燕精模)', loopActions: ['flutter_loop'], interactActions: ['dusk_flyover'], actions: ['flutter_loop', 'dusk_flyover'], root: dusk, camOffset: V(0.85, 0.55, 1.05), getInfo: () => ({ state: 'dusk_flyover', pos: [dusk.position.x, dusk.position.y, dusk.position.z] }), hitMembers: duskFlock.map((f) => ({ obj: addHitSphere(f.holder, 0.20, 0, 0, 0), onHit: triggerDuskFlyover })), interact: triggerDuskFlyover }
    ];
  }

  return { createSwallowFlock };
})(HKAnimalCtx.data, HKAnimalCtx.data.scene, HKAnimalCtx.data.EnvState, HKAnimalCtx.data.animators, HKAnimalCtx.data.showToast);
Object.assign(globalThis, __swallow_exports);   // 让老代码照旧按名字调用
HKAnimalCtx.reg(__swallow_exports);             // 让后续模块能通过 ctx 拿到（如 createSparrowModel）

/* ========== /src/animals/swallow.js ========== */

  // 4) 实例化全部 18 组工坊精模动物并注册到主场景
  const entities = [];
  const SG = mainMap.ground;
  const safeBuild = (label, fn) => {
    if (window.HIKARI_ACTIVE_WILDLIFE && !window.HIKARI_ACTIVE_WILDLIFE.has(label)) return;
    try {
      const res = fn();
      if (Array.isArray(res)) entities.push(...res);
      else if (res) entities.push(res);
    } catch (err) {
      console.error('[WildlifeV3] Build failed for ' + label + ':', err);
    }
  };

  safeBuild('rabbit_daifuku', () => createRabbit({ id: 'rabbit_daifuku', name: '大福(白·立耳兔)', furColor: 0xf6f0e4, bellyColor: 0xffffff, earStyle: 'upright', scale: 1.04, home: SG.rabbitA.home, slotZ: -1, hutDelay: 0, exitSpot: SG.rabbitA.exit, wps: SG.rabbitA.wps, actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'], toast: '奶油白立耳小兔「大福」立起身子打量了一下你！' }));
  safeBuild('rabbit_kuri',    () => createRabbit({ id: 'rabbit_kuri',    name: '栗子(棕·垂耳兔)', furColor: 0xc89a6e, bellyColor: 0xf2e4d0, earStyle: 'lop',     scale: 1.00, home: SG.rabbitB.home, slotZ:  0, hutDelay: 1.7, exitSpot: SG.rabbitB.exit, wps: SG.rabbitB.wps, actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'], toast: '浅棕垂耳小兔「栗子」用小前爪抹了抹软萌长垂耳！' }));
  safeBuild('rabbit_goma',    () => createRabbit({ id: 'rabbit_goma',    name: '芝麻(斑·立耳兔)', furColor: 0xf0ece4, bellyColor: 0xfaf7f2, spotColor: 0x6c6a66, earStyle: 'upright', scale: 0.96, home: SG.rabbitC.home, slotZ: 1, hutDelay: 3.4, exitSpot: SG.rabbitC.exit, wps: SG.rabbitC.wps, actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'], toast: '灰白花斑小兔「芝麻」机警地后腿直立张望了一圈！' }));
  safeBuild('cat_calico',     () => createCat({ id: 'cat_calico', name: '三花猫(全身骨骼精模)', style: 'calico', home: SG.catCalico.home, loopActions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap'], interactActions: ['cat_pet_purr','cat_startle_arch','cat_belly_roll'], actions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap','cat_pet_purr','cat_startle_arch','cat_belly_roll'], toast: '三花猫开心垫脚顶头，「喵～」地一声蹭了蹭你的手！' }));
  safeBuild('cat_ginger',     () => createCat({ id: 'cat_ginger', name: '书店橘猫(全身骨骼精模)', style: 'ginger', home: SG.catGinger.home, loopActions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap'], interactActions: ['cat_pet_purr','cat_startle_arch','cat_belly_roll'], actions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap','cat_pet_purr','cat_startle_arch','cat_belly_roll'], toast: '大橘猫眯起弯月眼，喉咙里发出咕噜咕噜的呼噜声～' }));
  safeBuild('fox',            () => createFox());
  safeBuild('duck',           () => createDuck());
  safeBuild('duckling',       () => createDucklings());
  safeBuild('egret',          () => createEgret());
  safeBuild('kingfisher',     () => createKingfisher());
  safeBuild('sparrow_flock',  () => createSparrowFlock());
  safeBuild('river_fish',     () => createRiverFish());
  safeBuild('sparrow_hero',   () => createSparrowHero());
  safeBuild('koi',            () => createKoi());
  safeBuild('salamander',     () => createSalamander());
  safeBuild('butterflies',    () => createButterflies());
  safeBuild('dragonfly',      () => createDragonfly());
  safeBuild('bat',            () => createBat());
  safeBuild('underground_fish', () => createUndergroundFish());
  safeBuild('swallow',        () => createSwallowFlock());

  HKAnimalCtx.reg({ entities });

  // 隐藏蝙蝠工坊自带的临时小岩棚（主场景地下溶洞已有真实岩顶！）
  const batEnt = entities.find(e => e.id === 'cave_bat');
  if (batEnt && batEnt.root) {
    for (let ci = 0; ci < Math.min(5, batEnt.root.children.length); ci++) {
      const ch = batEnt.root.children[ci];
      if (ch && ch.isMesh) ch.visible = false;
    }
  }

  // 5) 挂载非蒙皮隐形点击球 + 单个体精准点击交互（兼容 OrbitControls 与第一人称）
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
    const rect = renderer.domElement.getBoundingClientRect();
    wPtr.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    wPtr.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    const activeCam = (typeof FPController !== 'undefined' && FPController.active && typeof fpCamera !== 'undefined') ? fpCamera : camera;
    wRay.setFromCamera(wPtr, activeCam);
    const hits = wRay.intersectObjects(hitMeshes, false);
    if (hits.length) {
      const target = hitTargets.find(h => h.obj === hits[0].object);
      if (target && typeof target.onHit === 'function') target.onHit();
    }
  });

  // 桥接主场景电线电击事件 -> 新版工坊小麻雀群触电坠落 + 大麻雀直接飞走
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

  // 6) 接入主场景帧循环（每帧先同步天气/时间/水位，再推进全部动物状态机）
  _MAIN_ANIMATORS.push((t) => {
    syncEnvState();
    for (let i = 0; i < animators.length; i++) {
      animators[i](t);
    }
  });

  // [Class 73 / 3A] 全图小动物按物种性格统一 [E] 互动与 [Q] 轻推/惊扰协议
  const _wlTmpPos = new T.Vector3();
  function getWildlifePersonality(ent) {
    const id = String((ent && ent.id) || '').toLowerCase();
    if (id.includes('cat') || id.includes('fox') || id.includes('rabbit')) return 'friendly';
    return 'shy';
  }
  function getWildlifeDisplayName(ent) {
    const id = String((ent && ent.id) || '').toLowerCase();
    if (id.includes('calico')) return '三花猫';
    if (id.includes('ginger')) return '大橘猫';
    if (id.includes('fox')) return '神社小狐狸';
    if (id.includes('egret')) return '河畔白鹭';
    if (id.includes('kingfisher')) return '翡翠翠鸟';
    if (id.includes('duckling')) return '小鸭子';
    if (id.includes('duck')) return '河岸鸭群';
    if (id.includes('sparrow')) return '小麻雀';
    if (ent && ent.name) return String(ent.name).replace(/\([^)]*\)/g, '').trim() || '小动物';
    return '小动物';
  }
  function getWildlifeWorldPos(ent, out) {
    if (!ent) return null;
    if (ent.root && typeof ent.root.getWorldPosition === 'function') {
      ent.root.getWorldPosition(out);
      if (Number.isFinite(out.x) && Number.isFinite(out.y) && Number.isFinite(out.z)) return out;
    }
    if (typeof ent.getInfo === 'function') {
      const info = ent.getInfo();
      if (info && Array.isArray(info.pos) && info.pos.length >= 3) {
        out.set(info.pos[0], info.pos[1], info.pos[2]);
        return out;
      }
    }
    return null;
  }
  function _wlIsDescendantOf(obj, root) {
    let cur = obj;
    while (cur) {
      if (cur === root) return true;
      cur = cur.parent;
    }
    return false;
  }
  function _wlBuildInteractResult(ent, dist) {
    const personality = getWildlifePersonality(ent);
    const name = getWildlifeDisplayName(ent);
    const label = personality === 'friendly'
      ? `[E] 轻抚互动 · ${name}`
      : `[E] 轻唤观望 · ${name}`;
    return { ent, dist, personality, name, label };
  }
  // [Class 85 严格准星指向交互] 必须由准星首发射线命中动物本体（或无任何近距实心遮挡且准星射线贴中动物躯体），绝不允许近身背对/瞄准手水舍等道具时被附近狐狸抢占 [E]！
  function findNearestWildlifeInteractable(fp, maxDist = 2.85, firstHit = null) {
    if (!fp || !Array.isArray(entities)) return null;
    const isInteractableEnt = (ent) => {
      if (!ent || !ent.root || !ent.root.visible) return false;
      const id = String(ent.id || '').toLowerCase();
      if (id.includes('fish') || id.includes('koi') || id.includes('butterfly') || id.includes('dragonfly') || id.includes('bat') || id.includes('salamander')) return false;
      return true;
    };
    // 1) 首选：准星射线首发直接命中动物实体网格或交互球
    if (firstHit && firstHit.object && firstHit.distance <= maxDist) {
      for (let i = 0; i < entities.length; i++) {
        const ent = entities[i];
        if (!isInteractableEnt(ent)) continue;
        if (_wlIsDescendantOf(firstHit.object, ent.root) || (ent.hitMesh && _wlIsDescendantOf(firstHit.object, ent.hitMesh))) {
          return _wlBuildInteractResult(ent, firstHit.distance);
        }
      }
    }
    // 2) 严格窄锥无遮挡补漏（仅当准星指在动物轮廓边缘且没有任何更近实心物体遮挡时生效）
    const eyeY = fp.y + (fp.crouch ? 0.90 : 1.52);
    const fx = -Math.sin(fp.yaw || 0) * Math.cos(fp.pitch || 0);
    const fy = Math.sin(fp.pitch || 0);
    const fz = -Math.cos(fp.yaw || 0) * Math.cos(fp.pitch || 0);
    const occDist = (firstHit && Number.isFinite(firstHit.distance)) ? firstHit.distance : Infinity;
    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < entities.length; i++) {
      const ent = entities[i];
      if (!isInteractableEnt(ent)) continue;
      const wp = getWildlifeWorldPos(ent, _wlTmpPos);
      if (!wp) continue;
      const dx = wp.x - fp.x, dy = (wp.y + 0.25) - eyeY, dz = wp.z - fp.z;
      const dist = Math.hypot(dx, dy, dz);
      if (dist > maxDist || dist < 0.08) continue;
      if (dist > occDist - 0.05) continue; // 准星已命中更近的实心道具（如手水舍/地面/石块），严禁穿透抢占
      const dot = (dx * fx + dy * fy + dz * fz) / dist;
      if (dot < 0.955) continue; // 严格 <= ~17° 窄准星指向，杜绝近身盲触发
      const perp = Math.sqrt(Math.max(0, 1 - dot * dot)) * dist;
      if (perp > 0.34) continue;
      const score = perp * 2.0 + dist * 0.25;
      if (score < bestScore) {
        bestScore = score;
        best = _wlBuildInteractResult(ent, dist);
      }
    }
    return best;
  }
  function _wlToast(msg) {
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem && typeof InteractionSystem.showToast === 'function') {
      InteractionSystem.showToast(msg, 2400);
    } else if (window.Hikarizaka && window.Hikarizaka.InteractionSystem && typeof window.Hikarizaka.InteractionSystem.showToast === 'function') {
      window.Hikarizaka.InteractionSystem.showToast(msg, 2400);
    } else if (typeof showToast === 'function') {
      showToast(msg);
    }
  }
  function interactWildlifeByKey(ent, mode, fpPos) {
    if (!ent) return false;
    const personality = getWildlifePersonality(ent);
    const name = getWildlifeDisplayName(ent);
    const id = String(ent.id || '').toLowerCase();
    const wp = getWildlifeWorldPos(ent, _wlTmpPos) || _wlTmpPos.set(0, 0, 0);
    let awayX = 0, awayZ = 1;
    if (fpPos) {
      const dx = wp.x - fpPos.x, dz = wp.z - fpPos.z;
      const dl = Math.hypot(dx, dz);
      if (dl > 1e-3) { awayX = dx / dl; awayZ = dz / dl; }
    }
    // [Class 75] 动物仅保留 [E] 温和互动，彻底移除 [Q] 轻推/惊扰
    if (mode && mode !== 'E') return false;
    // mode === 'E'
    if (personality === 'friendly') {
      if (typeof ent.interact === 'function') { try { ent.interact(); } catch (_) {} }
      if (typeof StudioVFX !== 'undefined' && StudioVFX.spawnHearts) StudioVFX.spawnHearts(wp.x, wp.y + 0.48, wp.z, 6);
      if (id.includes('fox')) {
        if (typeof StudioVFX !== 'undefined' && StudioVFX.spawnFireflySpark) StudioVFX.spawnFireflySpark(wp.x, wp.y + 0.52, wp.z, 8);
        _wlToast('神社小狐狸灵巧地向你行了个拜礼，摇着蓬松大尾巴转起了圈！');
      } else if (id.includes('calico')) {
        _wlToast('三花猫开心垫脚顶头，呼噜呼噜蹭了蹭你的手～');
      } else if (id.includes('ginger')) {
        _wlToast('大橘猫眯起弯月眼，喉咙里发出咕噜咕噜的呼噜声～');
      }
    } else {
      // Shy species [E]: gentle call / head-tilt / pause without panic flee
      if (typeof StudioVFX !== 'undefined' && StudioVFX.spawnHearts) StudioVFX.spawnHearts(wp.x, wp.y + 0.42, wp.z, 2);
      _wlToast(`你轻声呼唤，${name}歪着头停下来好奇地打量着你。`);
    }
    return true;
  }

  window.__HIKARI_WILDLIFE_V3__ = {
    entities, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, HK, STATIC_OBSTACLES, HKAnimalCtx,
    getPersonality: getWildlifePersonality,
    interactEntity: interactWildlifeByKey,
    findNearestInteractable: findNearestWildlifeInteractable,
  };
  if (window.HikarizakaZoneAPI) window.HikarizakaZoneAPI._notifyWildlifeReady(window.__HIKARI_WILDLIFE_V3__);
})(T, scene, animators);

// ===== 全局碰撞盒可视化调试开关（快捷键 B / 顶部「🔲 碰撞盒(B)」按钮） =====
(function initColliderVisualizer() {
  const btn = document.getElementById('colliderVisBtn');
  const legend = document.getElementById('colliderLegend');
  const closeBtn = document.getElementById('colliderCloseBtn');
  const chkHK = document.getElementById('clChkHK');
  const chkRock = document.getElementById('clChkRock');
  const chkFP = document.getElementById('clChkFP');
  const chkDyn = document.getElementById('clChkDyn');
  const chkHit = document.getElementById('clChkHit');
  if (!btn || !legend) return;

  const visRoot = new T.Group();
  visRoot.name = 'GlobalColliderVisualizer';
  visRoot.visible = false;
  scene.add(visRoot);

  const grpHK = new T.Group(); grpHK.name = 'VisHKCollide'; visRoot.add(grpHK);
  const grpRock = new T.Group(); grpRock.name = 'VisWalkableRocks'; visRoot.add(grpRock);
  const grpFP = new T.Group(); grpFP.name = 'VisPhysics3D'; visRoot.add(grpFP);
  const grpProps = new T.Group(); grpProps.name = 'VisHKPropsV32'; visRoot.add(grpProps);
  const grpDyn = new T.Group(); grpDyn.name = 'VisDynamicAgents'; visRoot.add(grpDyn);
  const grpHit = new T.Group(); grpHit.name = 'VisHitSpheres'; visRoot.add(grpHit);

  const noRaycast = () => {};
  let built = false;
  const dynMeshes = [];
  const hitWirePairs = [];
  const propDebugPairs = [];
  const seenPropRoots = new Set();
  const seenPhysBodies = new Set();

  function _hasAuthoredHKColliders(obj) {
    if (!obj) return false;
    if (obj.userData && Array.isArray(obj.userData.colliders) && obj.userData.colliders.length > 0) return true;
    let found = false;
    if (typeof obj.traverse === 'function') {
      obj.traverse((child) => {
        if (found || !child || child === obj || !child.userData) return;
        if (Array.isArray(child.userData.colliders) && child.userData.colliders.length > 0) found = true;
      });
    }
    return found;
  }

  function calcPropColSig(pr) {
    if (!pr) return '';
    const ud = pr.userData || {};
    const heldSlot = window.__hkWorldRuntime && window.__hkWorldRuntime.heldSlot;
    if (!pr.parent || !pr.visible || ud.__hkHeld || ud.__hkSkipCollide || (heldSlot && pr.parent === heldSlot)) return 'HELD';
    pr.updateMatrixWorld(true);
    const pe = pr.matrixWorld.elements;
    const cols = Array.isArray(ud.colliders) ? ud.colliders : [];
    let sig = String(cols.length)
      + '@' + Math.round(pe[0]*500) + ',' + Math.round(pe[1]*500) + ',' + Math.round(pe[4]*500)
      + ',' + Math.round(pe[5]*500) + ',' + Math.round(pe[8]*500) + ',' + Math.round(pe[10]*500)
      + ',' + Math.round(pe[12]*500) + ',' + Math.round(pe[13]*500) + ',' + Math.round(pe[14]*500);
    const _isAttached = (node, root) => {
      let cur = node;
      while (cur) {
        if (cur === root) return true;
        cur = cur.parent;
      }
      return false;
    };
    for (let i = 0; i < cols.length; i++) {
      const nd = cols[i] && (cols[i].node || cols[i].bindTo);
      if (nd) {
        const skip = !nd.parent || !_isAttached(nd, pr) || !!(nd.userData && (nd.userData.__hkSkipCollide || nd.userData.__hkHeld));
        if (skip) { sig += '|SKIP'; continue; }
        if (nd.matrixWorld) {
          const e = nd.matrixWorld.elements;
          sig += '|' + Math.round(e[0]*500) + ',' + Math.round(e[5]*500) + ',' + Math.round(e[10]*500)
            + ',' + Math.round(e[12]*500) + ',' + Math.round(e[13]*500) + ',' + Math.round(e[14]*500);
        }
      }
    }
    return sig;
  }

  function makePropDebugEntry(pr) {
    const dbg = window.HKProps.buildColliderDebugGroup(pr);
    dbg.traverse((o) => { o.raycast = noRaycast; if (o.renderOrder < 900) o.renderOrder = 903; });
    grpProps.add(dbg);
    const ud = (pr && pr.userData) || {};
    const cols = Array.isArray(ud.colliders) ? ud.colliders : [];
    const hasDyn = cols.some((c) => c && (c.node || c.linkedInteractable))
      || !!ud.hkPortable || !!ud.__hkDynamicBody || !!ud.__hkPhysBody || !!ud.__hkPickup
      || (Array.isArray(ud.detachables) && ud.detachables.length > 0);
    return { pr, dbg, sig: hasDyn ? calcPropColSig(pr) : '', hasDyn, wasHeld: false };
  }

  // 把一组 AABB 合并为 1 个 LineSegments + 1 个半透明 Mesh（零性能开销）
  function buildMergedBoxes(boxes, edgeColor, fillColor, fillOpacity, targetGroup) {
    if (!boxes || !boxes.length) return 0;
    const linePos = [];
    const triPos = [];
    const pushEdge = (ax, ay, az, bx, by, bz) => { linePos.push(ax, ay, az, bx, by, bz); };
    const pushQuad = (a, b, c, d) => {
      triPos.push(a[0],a[1],a[2], b[0],b[1],b[2], c[0],c[1],c[2]);
      triPos.push(a[0],a[1],a[2], c[0],c[1],c[2], d[0],d[1],d[2]);
    };
    let count = 0;
    for (let i = 0; i < boxes.length; i++) {
      const b = boxes[i];
      if (!b || b._suppressed || !Number.isFinite(b.x0) || !Number.isFinite(b.x1)) continue;
      const y0 = Math.min(b.y0, b.y1), y1 = Math.max(b.y0, b.y1);
      if ((y1 - y0) < 1e-4) continue;
      let p000, p100, p101, p001, p010, p110, p111, p011;
      const obb = b._obb2d;
      if (obb && Number.isFinite(obb.cx) && Number.isFinite(obb.cz) && Number.isFinite(obb.hx) && Number.isFinite(obb.hz)) {
        const c = (obb.cosY !== undefined) ? obb.cosY : Math.cos(obb.yaw || 0);
        const s = (obb.sinY !== undefined) ? obb.sinY : Math.sin(obb.yaw || 0);
        const ux = c * obb.hx, uz = -s * obb.hx;
        const vx = s * obb.hz, vz =  c * obb.hz;
        const cx = obb.cx, cz = obb.cz;
        p000 = [cx - ux - vx, y0, cz - uz - vz];
        p100 = [cx + ux - vx, y0, cz + uz - vz];
        p101 = [cx + ux + vx, y0, cz + uz + vz];
        p001 = [cx - ux + vx, y0, cz - uz + vz];
        p010 = [p000[0], y1, p000[2]];
        p110 = [p100[0], y1, p100[2]];
        p111 = [p101[0], y1, p101[2]];
        p011 = [p001[0], y1, p001[2]];
      } else {
        const x0 = Math.min(b.x0, b.x1), x1 = Math.max(b.x0, b.x1);
        const z0 = Math.min(b.z0, b.z1), z1 = Math.max(b.z0, b.z1);
        if ((x1 - x0) < 1e-4 || (z1 - z0) < 1e-4) continue;
        p000=[x0,y0,z0]; p100=[x1,y0,z0]; p101=[x1,y0,z1]; p001=[x0,y0,z1];
        p010=[x0,y1,z0]; p110=[x1,y1,z0]; p111=[x1,y1,z1]; p011=[x0,y1,z1];
      }
      count++;
      // 12 edges
      pushEdge(...p000, ...p100); pushEdge(...p100, ...p101);
      pushEdge(...p101, ...p001); pushEdge(...p001, ...p000);
      pushEdge(...p010, ...p110); pushEdge(...p110, ...p111);
      pushEdge(...p111, ...p011); pushEdge(...p011, ...p010);
      pushEdge(...p000, ...p010); pushEdge(...p100, ...p110);
      pushEdge(...p101, ...p111); pushEdge(...p001, ...p011);
      // 6 faces
      pushQuad(p010,p110,p111,p011); // top
      pushQuad(p000,p001,p101,p100); // bottom
      pushQuad(p001,p011,p111,p101); // +z
      pushQuad(p000,p100,p110,p010); // -z
      pushQuad(p100,p101,p111,p110); // +x
      pushQuad(p000,p010,p011,p001); // -x
    }
    if (!count) return 0;
    const lg = new T.BufferGeometry();
    lg.setAttribute('position', new T.Float32BufferAttribute(linePos, 3));
    const lm = new T.LineBasicMaterial({ color: edgeColor, transparent: true, opacity: 0.92, depthTest: true });
    const ls = new T.LineSegments(lg, lm);
    ls.raycast = noRaycast; ls.renderOrder = 900;
    targetGroup.add(ls);

    const tg = new T.BufferGeometry();
    tg.setAttribute('position', new T.Float32BufferAttribute(triPos, 3));
    tg.computeVertexNormals();
    const tm = new T.MeshBasicMaterial({ color: fillColor, transparent: true, opacity: fillOpacity, side: T.DoubleSide, depthWrite: false });
    const tmMesh = new T.Mesh(tg, tm);
    tmMesh.raycast = noRaycast; tmMesh.renderOrder = 899;
    targetGroup.add(tmMesh);
    return count;
  }

  function buildAll() {
    if (built) return;
    built = true;
    // 1. HK.Collide 动物障碍盒（区分水面/陆地实心障碍与水下可通行河石）
    const hkBoxes = (typeof HK !== 'undefined' && HK.Collide && Array.isArray(HK.Collide.boxes)) ? HK.Collide.boxes : [];
    const hkSolid = hkBoxes.filter(b => !b.aquaticPass);
    const hkAqua  = hkBoxes.filter(b =>  b.aquaticPass);
    const c1 = buildMergedBoxes(hkSolid, 0x22ff88, 0x16a34a, 0.16, grpHK);
    const c1b = buildMergedBoxes(hkAqua, 0x2dd4bf, 0x0d9488, 0.08, grpHK);
    const elHK = document.getElementById('clCntHK'); if (elHK) elHK.textContent = String(c1 + c1b);

    // 1.5 可踩踏高度场（紫色半透明球冠线框：全部河石/岸石 + 漂流木可踩踏木脊，角色与动物共享）
    const wRocks = Array.isArray(window.__walkableRiverRocks) ? window.__walkableRiverRocks : [];
    const wLogs  = Array.isArray(window.__walkableDriftwood)  ? window.__walkableDriftwood  : [];
    const rockWireMat = new T.MeshBasicMaterial({ color: 0xc084fc, wireframe: true, transparent: true, opacity: 0.72 });
    const domeBaseGeo = new T.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.5);
    for (const rk of wRocks) {
      const dm = new T.Mesh(domeBaseGeo, rockWireMat);
      dm.position.set(rk.cx, rk.baseY, rk.cz);
      dm.scale.set(rk.rx, Math.max(0.05, rk.topY - rk.baseY), rk.rz);
      dm.raycast = noRaycast; dm.renderOrder = 901;
      grpRock.add(dm);
    }
    for (const lg of wLogs) {
      const dm = new T.Mesh(domeBaseGeo, rockWireMat);
      dm.position.set(lg.cx, lg.baseY, lg.cz);
      dm.scale.set(lg.rx, Math.max(0.05, lg.topY - lg.baseY), lg.rz);
      dm.raycast = noRaycast; dm.renderOrder = 901;
      grpRock.add(dm);
    }
    const elRock = document.getElementById('clCntRock'); if (elRock) elRock.textContent = String(wRocks.length + wLogs.length);

    // 1b. [v65] 校园可推动课桌椅动态碰撞线框（随推动实时跟随移动！）
    if (Array.isArray(window.__schoolPushables)) {
      const pushWireMat = new T.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.88 });
      for (const p of window.__schoolPushables) {
        const bg = new T.BoxGeometry(p.hw * 2, p.h, p.hd * 2);
        const ls = new T.LineSegments(new T.EdgesGeometry(bg), pushWireMat);
        ls.position.set(p.x, p.y + p.h * 0.5, p.z);
        ls.rotation.y = p.yaw;
        ls.raycast = noRaycast; ls.renderOrder = 906;
        p.wireBox = ls;
        grpDyn.add(ls);
      }
    }
    // 1c. [v66] 校门双扇旋转铁门动态碰撞线框 + 独立课桌书本动态线框
    if (Array.isArray(window.__schoolGates)) {
      const gateWireMat = new T.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 });
      for (const gt of window.__schoolGates) {
        const bg = new T.BoxGeometry(gt.len, 1.32, 0.14);
        const ls = new T.LineSegments(new T.EdgesGeometry(bg), gateWireMat);
        const ux = gt.dir * Math.cos(gt.ang), uz = -gt.dir * Math.sin(gt.ang);
        ls.position.set(gt.px + ux * gt.len * 0.5, gt.py + 0.62, gt.pz + uz * gt.len * 0.5);
        ls.rotation.y = gt.ang;
        ls.raycast = noRaycast; ls.renderOrder = 906;
        gt.wireBox = ls;
        grpDyn.add(ls);
      }
    }
    if (Array.isArray(window.__schoolBooks)) {
      const bookWireMat = new T.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.90 });
      for (const b of window.__schoolBooks) {
        const bg = new T.BoxGeometry(b.hw * 2, b.h, b.hd * 2);
        const ls = new T.LineSegments(new T.EdgesGeometry(bg), bookWireMat);
        ls.position.set(b.x, b.y + b.h * 0.5, b.z);
        ls.rotation.y = b.yaw;
        ls.raycast = noRaycast; ls.renderOrder = 907;
        b.wireBox = ls;
        grpDyn.add(ls);
      }
    }
    if (window.__schoolSlideDoorState) {
      const sd = window.__schoolSlideDoorState;
      const ls = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.14, 2.02, 0.70)), new T.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 }));
      ls.position.set(25.27, 1.38, sd.z);
      ls.raycast = noRaycast; ls.renderOrder = 906;
      sd.wireBox = ls;
      grpDyn.add(ls);
    }
    if (window.__schoolBucket) {
      const bk = window.__schoolBucket;
      const ls = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.32, 0.28, 0.32)), new T.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.90 }));
      ls.position.set(bk.x, bk.y, bk.z);
      ls.raycast = noRaycast; ls.renderOrder = 907;
      bk.wireBox = ls;
      grpDyn.add(ls);
    }
    if (Array.isArray(window.__kickBuckets)) {
      const kbWireMat = new T.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.90 });
      for (const kb of window.__kickBuckets) {
        const ls = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.32, 0.28, 0.32)), kbWireMat);
        ls.position.set(kb.x, kb.y, kb.z);
        ls.raycast = noRaycast; ls.renderOrder = 907;
        kb.wireBox = ls;
        grpDyn.add(ls);
      }
    }
    if (Array.isArray(window.__pierPushables)) {
      const pierOrangeMat = new T.LineBasicMaterial({ color: 0xf97316, transparent: true, opacity: 0.92 });
      const pierAmberMat  = new T.LineBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.90 });
      for (const b of window.__pierPushables) {
        const bg = new T.BoxGeometry(b.hw * 2, b.h, b.hd * 2);
        const mat = (b.kind === 'cart' || b.kind === 'bike' || b.kind === 'bin') ? pierOrangeMat : pierAmberMat;
        const ls = new T.LineSegments(new T.EdgesGeometry(bg), mat);
        ls.position.set(b.x, b.y + b.h * 0.5, b.z);
        ls.rotation.y = b.yaw;
        ls.raycast = noRaycast; ls.renderOrder = 906;
        b.wireBox = ls;
        grpDyn.add(ls);
      }
    }
    if (Array.isArray(window.__pierThrowables)) {
      const glassWireMat = new T.LineBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.92 });
      for (const b of window.__pierThrowables) {
        const bg = new T.BoxGeometry(0.11, b.kind === 'bottle' ? 0.28 : 0.13, 0.11);
        const ls = new T.LineSegments(new T.EdgesGeometry(bg), glassWireMat);
        ls.position.set(b.x, b.y + 0.10, b.z);
        ls.raycast = noRaycast; ls.renderOrder = 907;
        b.wireBox = ls;
        grpDyn.add(ls);
      }
    }

    // 2. 统一碰撞快照静态建筑/地形盒（不含 _suppressed 与多原语 HKProp 静态盒，后者由 grpProps 绘制，KCC 1:1 零幽灵盒）
    let fpBoxes = [];
    if (window.HKRuntime && window.HKRuntime.physicsBridge && typeof window.HKRuntime.physicsBridge.getCollisionSnapshot === 'function') {
      const snap = window.HKRuntime.physicsBridge.getCollisionSnapshot();
      const snapBoxes = (snap && Array.isArray(snap.staticBoxes)) ? snap.staticBoxes : [];
      fpBoxes = snapBoxes.filter(b => b && !b._isStaticHKProp && !b._suppressed);
    } else {
      const rawFpBoxes = (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.staticBoxes)) ? Physics3D.staticBoxes : [];
      fpBoxes = rawFpBoxes.filter(b => b && !b._isStaticHKProp && !b._suppressed);
    }
    const c2 = buildMergedBoxes(fpBoxes, 0x38bdf8, 0x0284c7, 0.10, grpFP);
    let cProps = 0;
    if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS) && window.HKProps && typeof window.HKProps.buildColliderDebugGroup === 'function') {
      for (const pr of window.__HIKARI_PROP_COLLIDER_ROOTS) {
        if (!pr || !pr.parent || !pr.visible || seenPropRoots.has(pr)) continue;
        seenPropRoots.add(pr);
        const entry = makePropDebugEntry(pr);
        propDebugPairs.push(entry);
        cProps += (entry.dbg.userData && entry.dbg.userData.colliderCount) || 0;
      }
    }
    const elFP = document.getElementById('clCntFP'); if (elFP) elFP.textContent = String(c2) + (cProps ? ` + ${cProps}资产` : '');

    // 3. 动态角色碰撞圈（实时跟随每个动物）
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    const agents = (wv3 && Array.isArray(wv3.dynamicAgents)) ? wv3.dynamicAgents : [];
    const cylMat = new T.MeshBasicMaterial({ color: 0xff9500, wireframe: true, transparent: true, opacity: 0.85 });
    for (const ag of agents) {
      if (!ag || ag.isPlayer) continue;
      const r = ag.r || 0.28;
      const geo = new T.CylinderGeometry(r, r, 0.50, 14, 1, true);
      const m = new T.Mesh(geo, cylMat);
      m.raycast = noRaycast; m.renderOrder = 905;
      grpDyn.add(m);
      dynMeshes.push({ ag, mesh: m });
    }
    // [v69/Class 81] 同步为全场景 Physics3D.bodies 动态刚体生成线框：自带多原语 userData.colliders 的 HKProps（如中空水桶/碎石等）一律复用真实多原语线框，严禁退化为粗方块！
    const physWirePairs = [];
    if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.bodies)) {
      const physWireMat = new T.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.88 });
      for (const b of Physics3D.bodies) {
        if (!b || !b.obj) continue;
        seenPhysBodies.add(b);
        if (_hasAuthoredHKColliders(b.obj) && window.HKProps && typeof window.HKProps.buildColliderDebugGroup === 'function') {
          if (!seenPropRoots.has(b.obj)) {
            seenPropRoots.add(b.obj);
            propDebugPairs.push(makePropDebugEntry(b.obj));
          }
          continue;
        }
        const isCylLegacy = (b.shape === 'cylinder') || (b.matType === 'can' && Math.abs((b.hx || 0.05) - (b.hz || 0.05)) < 0.02);
        const bg = isCylLegacy
          ? new T.CylinderGeometry(Math.max(0.03, b.hx), Math.max(0.03, b.hx), Math.max(0.06, b.hy * 2), 14)
          : new T.BoxGeometry(Math.max(0.08, b.hx * 2), Math.max(0.08, b.hy * 2), Math.max(0.08, b.hz * 2));
        const wire = new T.LineSegments(new T.EdgesGeometry(bg), physWireMat);
        wire.raycast = noRaycast; wire.renderOrder = 906;
        grpDyn.add(wire);
        physWirePairs.push({ body: b, wire });
      }
    }
    window.__physWirePairs = physWirePairs;
    const elDyn = document.getElementById('clCntDyn'); if (elDyn) elDyn.textContent = String(dynMeshes.length + physWirePairs.length);

    // 4. 动物点击交互球（黄色线框球）
    const hms = (wv3 && Array.isArray(wv3.hitMeshes)) ? wv3.hitMeshes : [];
    const hitMat = new T.MeshBasicMaterial({ color: 0xfacc15, wireframe: true, transparent: true, opacity: 0.55 });
    for (const hm of hms) {
      if (!hm || !hm.geometry) continue;
      const rad = (hm.geometry.parameters && hm.geometry.parameters.radius) ? hm.geometry.parameters.radius : 0.25;
      const wm = new T.Mesh(new T.SphereGeometry(rad, 10, 8), hitMat);
      wm.raycast = noRaycast; wm.renderOrder = 904;
      grpHit.add(wm);
      hitWirePairs.push({ src: hm, wire: wm });
    }
    const elHit = document.getElementById('clCntHit'); if (elHit) elHit.textContent = String(hitWirePairs.length);
  }

  const _tmpWPos = new T.Vector3();
  const _tmpWQuat = new T.Quaternion();
  const _tmpCyOff = new T.Vector3();
  function syncLayers() {
    grpHK.visible    = !!(visRoot.visible && chkHK   && chkHK.checked);
    grpRock.visible  = !!(visRoot.visible && chkRock && chkRock.checked);
    grpFP.visible    = !!(visRoot.visible && chkFP   && chkFP.checked);
    grpProps.visible = !!(visRoot.visible && chkFP   && chkFP.checked);
    grpDyn.visible   = !!(visRoot.visible && chkDyn  && chkDyn.checked);
    grpHit.visible   = !!(visRoot.visible && chkHit  && chkHit.checked);
  }

  function setVisible(on) {
    if (on && !built) buildAll();
    visRoot.visible = !!on;
    btn.classList.toggle('active', !!on);
    legend.style.display = on ? 'block' : 'none';
    syncLayers();
  }

  btn.addEventListener('click', (e) => { e.stopPropagation(); setVisible(!visRoot.visible); });
  if (closeBtn) closeBtn.addEventListener('click', (e) => { e.stopPropagation(); setVisible(false); });
  for (const el of [chkHK, chkRock, chkFP, chkDyn, chkHit]) {
    if (el) el.addEventListener('change', syncLayers);
  }
  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
    if (e.key === 'b' || e.key === 'B') setVisible(!visRoot.visible);
  });

  // 仅在开启可视化时每帧同步动态角色圈、可推课桌椅线框与点击球位置
  animators.push(() => {
    if (!visRoot.visible) return;
    if (Array.isArray(window.__schoolPushables)) {
      for (const p of window.__schoolPushables) {
        if (p.wireBox) {
          p.wireBox.position.set(p.x, p.y + p.h * 0.5, p.z);
          p.wireBox.rotation.y = p.yaw;
        }
      }
    }
    if (grpDyn.visible) {
      for (let i = 0; i < dynMeshes.length; i++) {
        const item = dynMeshes[i];
        const { ag, mesh: m } = item;
        if (item.rootObj === undefined) {
          item.rootObj = (ag.id && typeof scene !== 'undefined') ? (scene.getObjectByName(ag.id) || null) : null;
        }
        let baseY;
        if (item.rootObj && !ag.aquatic) {
          item.rootObj.getWorldPosition(_tmpWPos);
          baseY = _tmpWPos.y;
        } else {
          const gy = (typeof pondDepthAt === 'function') ? pondDepthAt(ag.x, ag.z) : 0;
          const wy = (window.__HIKARI_WILDLIFE_V3__ && window.__HIKARI_WILDLIFE_V3__.water) ? window.__HIKARI_WILDLIFE_V3__.water.surfaceY() : -2.15;
          baseY = ag.aquatic ? Math.max(gy, wy - 0.05) : gy;
        }
        m.position.set(ag.x, baseY + 0.25, ag.z);
      }
      const _heldSlotVis = window.__hkWorldRuntime && window.__hkWorldRuntime.heldSlot;
      if (Array.isArray(window.__physWirePairs)) {
        // [Class 81] 动态新增刚体：自带多原语 userData.colliders 的 HKProps 交由 propDebugPairs 渲染真实多原语，绝不覆盖粗方块线框！
        if (typeof Physics3D !== 'undefined' && Array.isArray(Physics3D.bodies) && Physics3D.bodies.length > seenPhysBodies.size) {
          const dynWireMat = new T.LineBasicMaterial({ color: 0x34d399, transparent: true, opacity: 0.88 });
          for (const b of Physics3D.bodies) {
            if (!b || !b.obj || seenPhysBodies.has(b)) continue;
            seenPhysBodies.add(b);
            if (_hasAuthoredHKColliders(b.obj) && window.HKProps && typeof window.HKProps.buildColliderDebugGroup === 'function') {
              if (!seenPropRoots.has(b.obj)) {
                seenPropRoots.add(b.obj);
                propDebugPairs.push(makePropDebugEntry(b.obj));
              }
              continue;
            }
            const isCylDyn = (b.shape === 'cylinder') || (b.matType === 'can' && Math.abs((b.hx || 0.05) - (b.hz || 0.05)) < 0.02);
            const bg = isCylDyn
              ? new T.CylinderGeometry(Math.max(0.03, b.hx), Math.max(0.03, b.hx), Math.max(0.06, b.hy * 2), 14)
              : new T.BoxGeometry(Math.max(0.08, b.hx * 2), Math.max(0.08, b.hy * 2), Math.max(0.08, b.hz * 2));
            const wire = new T.LineSegments(new T.EdgesGeometry(bg), dynWireMat);
            wire.raycast = noRaycast; wire.renderOrder = 906;
            grpDyn.add(wire);
            window.__physWirePairs.push({ body: b, wire });
          }
        }
        for (let i = 0; i < window.__physWirePairs.length; i++) {
          const { body, wire } = window.__physWirePairs[i];
          const bHeld = !!(body.held || (body.obj && body.obj.userData && body.obj.userData.__hkHeld) || (_heldSlotVis && body.obj && body.obj.parent === _heldSlotVis));
          if (!body.obj || !body.obj.visible || !body.obj.parent || bHeld) { wire.visible = false; continue; }
          wire.visible = true;
          body.obj.getWorldPosition(_tmpWPos);
          body.obj.getWorldQuaternion(_tmpWQuat);
          _tmpCyOff.set(0, body.cy || 0, 0).applyQuaternion(_tmpWQuat);
          wire.position.copy(_tmpWPos).add(_tmpCyOff);
          wire.quaternion.copy(_tmpWQuat);
        }
      }
    }
    if (grpProps.visible && propDebugPairs.length && window.HKProps && typeof window.HKProps.buildColliderDebugGroup === 'function') {
      const _heldSlotProp = window.__hkWorldRuntime && window.__hkWorldRuntime.heldSlot;
      for (let i = 0; i < propDebugPairs.length; i++) {
        const item = propDebugPairs[i];
        const pr = item.pr;
        const ud = pr && pr.userData;
        const isHeld = !!(ud && (ud.__hkHeld || ud.__hkSkipCollide || (ud.__hkPhysBody && ud.__hkPhysBody.held))) || !!(_heldSlotProp && pr && pr.parent === _heldSlotProp);
        if (!pr || !pr.parent || !pr.visible || isHeld) {
          item.dbg.visible = false;
          if (isHeld) item.wasHeld = true;
          continue;
        }
        const trackDyn = item.hasDyn || item.wasHeld || !!(ud && (ud.hkPortable || ud.__hkDynamicBody || ud.__hkPhysBody || ud.__hkPickup || (Array.isArray(ud.detachables) && ud.detachables.length > 0)));
        if (!trackDyn) {
          item.dbg.visible = true;
          continue; // 纯静态建筑/植被永不每帧重算矩阵，彻底保持 B 键流畅！
        }
        item.dbg.visible = true;
        const nSig = calcPropColSig(pr);
        if (nSig !== item.sig || item.wasHeld) {
          grpProps.remove(item.dbg);
          item.dbg.traverse((o) => { if (o.geometry && o.geometry.dispose) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); });
          const nextDbg = window.HKProps.buildColliderDebugGroup(pr);
          nextDbg.traverse((o) => { o.raycast = noRaycast; if (o.renderOrder < 900) o.renderOrder = 903; });
          grpProps.add(nextDbg);
          item.dbg = nextDbg;
          item.sig = nSig;
          item.wasHeld = false;
        }
      }
    }
    if (grpHit.visible) {
      for (let i = 0; i < hitWirePairs.length; i++) {
        const { src, wire } = hitWirePairs[i];
        src.getWorldPosition(_tmpWPos);
        wire.position.copy(_tmpWPos);
      }
    }
  });

  window.__COLLIDER_VIS__ = { setVisible, isVisible: () => visRoot.visible, syncLayers };
})();

requestAnimationFrame(frame);

