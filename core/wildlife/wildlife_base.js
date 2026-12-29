// ============================================================================
// core/wildlife/wildlife_base.js — 动物动作资产库核心底座（只读核心）
// ============================================================================
// 共享给主世界（world_adapter.js）、单区预览与 /studio 动物动作工坊：
//   - HK.math / HK.VFX / HK.Face / HK.Motion / HK.Collide
//   - HKAnimalCtx & HKSceneMap（含 Studio 洁净默认地形/水池/电线/洞穴复位）
//   - 通用骨骼/蒙皮/羽翼/喙/眼睛/次级运动零件库（_parts + scene-kit + geo-kit）
//   - 三类运动求解器（地面安全路点网 + 静态碰撞避让 + 卡死自救 / 水域游动 / 空中盘旋）
//   - HKWildlife 公共物种注册表、按需实例化与 Studio 舞台构建器
// ============================================================================
(function initHKWildlifeBase(global) {
  'use strict';
  const T = global.T || global.THREE;
  const THREE = T;
  if (!T) {
    console.error('[HKWildlife] THREE / T not loaded before wildlife_base.js');
    return;
  }
  const RoundedBoxGeometry = global.RoundedBoxGeometry || (global.DioramaThree && global.DioramaThree.RoundedBoxGeometry) || T.BoxGeometry;

  const TAU = Math.PI * 2;
  const UP = new T.Vector3(0, 1, 0);
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const V2 = (x, y) => new T.Vector2(x, y);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth01 = (t) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
  const rand = (a, b) => a + Math.random() * (b - a);
  const gradData = new Uint8Array([82, 82, 82, 255, 168, 168, 168, 255, 255, 255, 255, 255]);
  const gradMap = new T.DataTexture(gradData, 3, 1, T.RGBAFormat);
  gradMap.minFilter = T.NearestFilter; gradMap.magFilter = T.NearestFilter; gradMap.needsUpdate = true;

  // 运行时动态宿主上下文（主世界与 /studio 各自绑定，零闭包串台）
  const _rt = {
    hostMode: 'world',
    scene: null,
    wildlifeRoot: null,
    debugGroup: null,
    effects: null,
    dynamicAgents: [],
    STATIC_OBSTACLES: [],
    animators: [],
    EnvState: null,
    WorldState: { wetness: 0, snowDepth: 0 },
    StudioVFX: null,
    globalNightK: (global.HKWeatherUniforms && global.HKWeatherUniforms.uNightMix) ? global.HKWeatherUniforms.uNightMix : { value: 0 },
    groundYAt: () => 0,
    pondDepthAt: () => 0,
    getNorthWaterY: () => -99,
    water: null,
    wireCurve: null,
    reedPerches: [],
    showToast: () => {},
  };
  // World-host geometry LOD gate: /wildlife_studio MUST keep 100% original high-res meshes.
  function _isWorldHost() { return !!( _rt && _rt.hostMode === 'world'); }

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
  // [Phase 1 Cleanup] Legacy standalone sandbox HK.Time/Weather/World/Precip/Toast/Guard removed (owned by core/engine).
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
  // 实体级位移停滞看门狗（统一接入各物种已定义的 onStall 回调）
  //   - 只统计“本应移动”的动作：主动静止动作（rest / perch / sit / preen / huddle / ...）立即清零；
  //   - 实体世界位移连续 2.5s 不足 minSpeed*dt 时自动调用 entity.onStall(state, memberIndex)；
  //   - 触发后进入短暂冷却，避免每帧重复打断脱困动作。
  // ---------------------------------------------------------------------------
  function createEntityStallWatchdog(cfg) {
    cfg = cfg || {};
    var stallSeconds = Number.isFinite(Number(cfg.stallSeconds)) ? Number(cfg.stallSeconds) : 2.5;
    var cooldown = Number.isFinite(Number(cfg.cooldown)) ? Number(cfg.cooldown) : 1.0;
    var minSpeed = Number.isFinite(Number(cfg.minSpeed)) ? Number(cfg.minSpeed) : 0.035;
    var stationaryRe = cfg.stationaryPattern
      || /(rest|perch|preen|sit|sleep|nap|loaf|laze|huddle|fluff|tilt|bob|lookout|watch|yawn|shiver|groom|scratch|hover_pause|stand_alert|chirp)/i;
    var mem = new WeakMap();
    var fallbackMem = [];
    var lastT = null;
    var _tmp = null;
    var TT = (typeof T !== 'undefined' && T) || (root && (root.T || root.THREE)) || null;
    var stats = { ticks: 0, calls: 0, byState: {}, errors: [] };

    function readPos(ent) {
      var r = ent && ent.root;
      if (r) {
        if (typeof r.getWorldPosition === 'function' && TT && TT.Vector3) {
          if (!_tmp) _tmp = new TT.Vector3();
          r.getWorldPosition(_tmp);
          if (Number.isFinite(_tmp.x) && Number.isFinite(_tmp.z)) return { x: _tmp.x, z: _tmp.z };
        }
        if (r.position && Number.isFinite(Number(r.position.x)) && Number.isFinite(Number(r.position.z))) {
          return { x: Number(r.position.x), z: Number(r.position.z) };
        }
      }
      return null;
    }
    function readState(ent) {
      try {
        if (ent && typeof ent.getInfo === 'function') {
          var info = ent.getInfo();
          if (info && info.state !== undefined && info.state !== null) return String(info.state);
        }
      } catch (_e) {
        // getInfo() is a diagnostics hook; treat a throwing inspector as "state unknown".
        return '';
      }
      return '';
    }
    function getRec(ent) {
      if (mem.has(ent)) return mem.get(ent);
      var r = { x: 0, z: 0, stallT: 0, cd: 0, seen: false };
      try { mem.set(ent, r); } catch (_e) { fallbackMem.push({ ent: ent, rec: r }); }
      return r;
    }
    function tick(entities, t) {
      if (!Array.isArray(entities) || !entities.length) return 0;
      var now = Number(t);
      if (!Number.isFinite(now)) return 0;
      if (lastT === null) { lastT = now; return 0; }
      var dt = Math.min(0.35, Math.max(0, now - lastT));
      lastT = now;
      if (!(dt > 0)) return 0;
      stats.ticks++;
      var calls = 0;
      for (var i = 0; i < entities.length; i++) {
        var ent = entities[i];
        if (!ent || typeof ent.onStall !== 'function') continue;
        var pos = readPos(ent);
        if (!pos) continue;
        var rec = getRec(ent);
        rec.cd = Math.max(0, rec.cd - dt);
        if (!rec.seen) { rec.seen = true; rec.x = pos.x; rec.z = pos.z; rec.stallT = 0; continue; }
        var moved = Math.hypot(pos.x - rec.x, pos.z - rec.z);
        rec.x = pos.x; rec.z = pos.z;
        var state = readState(ent);
        if (stationaryRe.test(state)) { rec.stallT = 0; continue; }
        // 正常迈步/游动（含瞬移回正）重置停滞计时
        if (moved > Math.max(0.004, minSpeed * dt)) { rec.stallT = 0; continue; }
        rec.stallT += dt;
        if (rec.stallT >= stallSeconds && rec.cd <= 0) {
          rec.stallT = 0; rec.cd = cooldown;
          calls++; stats.calls++;
          stats.byState[state || ''] = (stats.byState[state || ''] || 0) + 1;
          try {
            ent.onStall(state, 0);
          } catch (err) {
            if (stats.errors.length < 8) stats.errors.push({ state: state, message: err && err.message });
          }
        }
      }
      return calls;
    }
    function reset() {
      mem = new WeakMap();
      fallbackMem.length = 0;
      lastT = null;
      stats.ticks = 0; stats.calls = 0; stats.byState = {}; stats.errors.length = 0;
    }
    return { tick: tick, reset: reset, stats: stats, stallSeconds: stallSeconds, cooldown: cooldown };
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
    createEntityStallWatchdog: createEntityStallWatchdog,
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

  const HK = global.HK;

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

  const HKAnimalCtx = global.HKAnimalCtx;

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

  const HKSceneMap = global.HKSceneMap;
  const _DEFAULT_STUDIO_MAP_SNAPSHOT = JSON.parse(JSON.stringify({
    stage: HKSceneMap.MAP.stage,
    pond: HKSceneMap.MAP.pond,
    air: HKSceneMap.MAP.air,
    ground: HKSceneMap.MAP.ground,
  }));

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

  // ---------------------------------------------------------------------------
  // [Batch 3] 2D spatial hash for __HIKARI_PROP_COLLIDER_ROOTS (cell 2.5m).
  // Wildlife AI used to scan every HKProps root for every collision/probe query
  // (hundreds of roots x dozens of agents/frame = 38.6ms CPU). The grid is rebuilt
  // only when the root array identity/count or the cache-invalidation version changes,
  // and all queries reuse scratch arrays and visit only the 3x3 neighborhood.
  // ---------------------------------------------------------------------------
  const PROP_CELL = 2.5;
  const _propGrid = {
    rootsRef: null,
    rootCount: -1,
    version: NaN,
    cells: new Map(),
    queryScratch: [],
    colliderScratch: [],
    spanScratch: [],
    seen: new Set(),
    probe: { x: 0, z: 0 },
  };

  function _propRootSpan(pr) {
    if (!pr) return null;
    let sp = pr.userData && pr.userData.__hkWorldColSpan;
    if (!sp && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const tmp = _propGrid.spanScratch;
      tmp.length = 0;
      window.HKProps.getWorldColliders(pr, tmp);
      let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
      for (let k = 0; k < tmp.length; k++) {
        const c = tmp[k];
        if (c.x0 < x0) x0 = c.x0; if (c.x1 > x1) x1 = c.x1;
        if (c.z0 < z0) z0 = c.z0; if (c.z1 > z1) z1 = c.z1;
      }
      sp = Number.isFinite(x0)
        ? { x0, x1, z0, z1 }
        : { x0: pr.position.x, x1: pr.position.x, z0: pr.position.z, z1: pr.position.z };
      if (pr.userData) pr.userData.__hkWorldColSpan = sp;
    }
    return sp;
  }

  function _rebuildPropGrid(roots) {
    _propGrid.rootsRef = roots;
    _propGrid.rootCount = roots.length;
    _propGrid.version = Number(window.__HK_PROP_COLLIDER_GRID_VER) || 0;
    _propGrid.cells.clear();
    for (let i = 0; i < roots.length; i++) {
      const pr = roots[i];
      if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
      const sp = _propRootSpan(pr);
      if (!sp) continue;
      const i0 = Math.floor(sp.x0 / PROP_CELL), i1 = Math.floor(sp.x1 / PROP_CELL);
      const j0 = Math.floor(sp.z0 / PROP_CELL), j1 = Math.floor(sp.z1 / PROP_CELL);
      // Guard against absurd spans (world-spanning collision boxes): clamp to a sane cell count.
      if (i1 - i0 > 400 || j1 - j0 > 400) continue;
      for (let ix = i0; ix <= i1; ix++) {
        for (let iz = j0; iz <= j1; iz++) {
          const key = ix + ',' + iz;
          let arr = _propGrid.cells.get(key);
          if (!arr) { arr = []; _propGrid.cells.set(key, arr); }
          arr.push(pr);
        }
      }
    }
  }

  world._queryNearbyPropRoots = function (x, z, r, out) {
    out = out || _propGrid.queryScratch;
    out.length = 0;
    const roots = (typeof window !== 'undefined' && window.__HIKARI_PROP_COLLIDER_ROOTS) || null;
    if (!Array.isArray(roots) || roots.length === 0) return out;
    const ver = (typeof window !== 'undefined' ? Number(window.__HK_PROP_COLLIDER_GRID_VER) || 0 : 0);
    if (_propGrid.rootsRef !== roots || _propGrid.rootCount !== roots.length || _propGrid.version !== ver) {
      _rebuildPropGrid(roots);
    }
    const ix = Math.floor(x / PROP_CELL), iz = Math.floor(z / PROP_CELL);
    const seen = _propGrid.seen;
    seen.clear();
    const qr = Number.isFinite(r) ? r : PROP_CELL;
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        const arr = _propGrid.cells.get((ix + dx) + ',' + (iz + dz));
        if (!arr) continue;
        for (let i = 0; i < arr.length; i++) {
          const pr = arr[i];
          if (seen.has(pr)) continue;
          seen.add(pr);
          if (!pr || !pr.parent || !pr.visible || (pr.userData && pr.userData.__hkDynamicBody)) continue;
          const sp = _propRootSpan(pr);
          if (sp && (x < sp.x0 - qr || x > sp.x1 + qr || z < sp.z0 - qr || z > sp.z1 + qr)) continue;
          out.push(pr);
        }
      }
    }
    return out;
  };
  world.invalidatePropGrid = function () {
    _propGrid.rootsRef = null;
    _propGrid.rootCount = -1;
    _propGrid.version = NaN;
    _propGrid.cells.clear();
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
    // [Batch 3] HKProps collision lookup through the 2D prop grid (3x3 cells + reused scratch).
    if (!body.aquatic && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pCols = _propGrid.colliderScratch;
      pCols.length = 0;
      const nearRoots = world._queryNearbyPropRoots(out.x, out.z, 4.2, _propGrid.queryScratch);
      for (let i = 0; i < nearRoots.length; i++) {
        window.HKProps.getWorldColliders(nearRoots[i], pCols);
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
    if (!body.aquatic && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pCols = _propGrid.colliderScratch;
      pCols.length = 0;
      const nearRoots = world._queryNearbyPropRoots(body.x, body.z, 4.2, _propGrid.queryScratch);
      for (let i = 0; i < nearRoots.length; i++) {
        window.HKProps.getWorldColliders(nearRoots[i], pCols);
      }
      if (pCols.length && typeof window.HKProps.resolveCircleAgainstColliders === 'function') {
        const probe = _propGrid.probe;
        probe.x = body.x; probe.z = body.z;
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
    if (window.HKProps && typeof window.HKProps.queryClimbableTopY === 'function') {
      const climbCols = _propGrid.colliderScratch;
      climbCols.length = 0;
      const nearRoots = world._queryNearbyPropRoots(x, z, 1.5, _propGrid.queryScratch);
      for (let i = 0; i < nearRoots.length; i++) {
        window.HKProps.getWorldColliders(nearRoots[i], climbCols);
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
  const _highResSphereWorld = new T.SphereGeometry(1, 9, 6);
  const _pickHighResSphere = () => _isWorldHost() ? _highResSphereWorld : highResSphere;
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
    const _worldLod = _isWorldHost();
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
    const fSegU = _worldLod ? 10 : 22, fSegV = _worldLod ? 8 : 18;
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
      const bU = _worldLod ? 5 : 10, bV = _worldLod ? 6 : 10;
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
    const uSegs = _worldLod ? 12 : 26, vSegs = _worldLod ? 8 : 16;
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
      const segZ = _isWorldHost() ? 5 : 10, segR = _isWorldHost() ? 6 : 12;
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
      const hrSphere = _pickHighResSphere();
      ellipsoid(bg, mat, 0, 0, 0.002, w * 0.56, h * 0.62, len * 0.26, hrSphere);
      ellipsoid(upper, mat, 0, h * 0.22, len * 0.36, w * 0.54, h * 0.46, len * 0.62, hrSphere);
      if (tipMat) ellipsoid(upper, tipMat, 0, h * 0.18, len * 0.92, w * 0.20, h * 0.22, 0.008, hrSphere);
      ellipsoid(lower, mat, 0, -h * 0.16, len * 0.32, w * 0.45, h * 0.32, len * 0.54, hrSphere);
      ellipsoid(lower, mouthDark, 0, -h * 0.05, len * 0.24, w * 0.34, h * 0.14, len * 0.36, hrSphere);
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
    if (_isWorldHost()) {
      segs = Math.max(6, Math.min(segs, Math.round(segs * 0.5)));
      radSegs = Math.max(6, Math.min(radSegs, Math.round(radSegs * 0.5)));
    }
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
    const geo = _isWorldHost() ? new T.SphereGeometry(1, 16, 12) : new T.SphereGeometry(1, 36, 26);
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
    if (_isWorldHost()) { vSeg = Math.min(vSeg, 8); radSeg = Math.min(radSeg, 10); }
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
    if (_isWorldHost()) { segs = 4; radSegs = 3; }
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
    if (_isWorldHost()) { segs = Math.min(segs, 8); radSegs = Math.min(radSegs, 8); }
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
    if (_isWorldHost()) { segs = Math.min(segs, 10); radSegs = Math.min(radSegs, 8); }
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
    const hrSphere = _pickHighResSphere();
    ellipsoid(openGroup, irisM, 0, 0, 0, rx, ry, rz, hrSphere);
    const pupilPivot = group(openGroup, rx * 0.28, 0, 0);
    const pupil = ellipsoid(pupilPivot, pupilM, 0, 0, 0, rx * 0.85, ry * 0.72, rz * 0.68, hrSphere);
    const pupilBaseScale = pupil.scale.clone();
    ellipsoid(pupilPivot, hiM, rx * 0.42, ry * 0.36, rz * 0.22, rx * 0.36, ry * 0.32, rz * 0.28, hrSphere);
    ellipsoid(pupilPivot, hiM, rx * 0.38, -ry * 0.30, -rz * 0.22, rx * 0.19, ry * 0.17, rz * 0.17, hrSphere);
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
  const _sphereWorld = new T.SphereGeometry(1, 7, 6);
  const smoothStone = new T.SphereGeometry(1, 20, 14);
  const _smoothStoneWorld = new T.SphereGeometry(1, 10, 7);
  const _pickSphere = () => _isWorldHost() ? _sphereWorld : sphere;
  const HIT_SPHERE_MAT = new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });
  const HIT_SPHERE_GEO = new T.SphereGeometry(1, 10, 8);
  const addHitSphere = (parent, radius = 0.16, ox = 0, oy = 0, oz = 0) => {
    const m = new T.Mesh(HIT_SPHERE_GEO, HIT_SPHERE_MAT);
    m.position.set(ox, oy, oz); m.scale.setScalar(radius);
    m.userData.isHitSphere = true;
    m.userData.allowTransparentRaycast = true;
    m.userData.__hkHitProxy = true;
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
  function mesh(geo, mat, p, cast = true, recv = true) {
    if (!p) p = _rt.scene || (typeof scene !== 'undefined' ? scene : null);
    const m = new T.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; p.add(m); return m;
  }
  function outline(m, mat = lineInk, threshold = 30) {
    if (!m || !m.geometry) return null;
    const e = new T.LineSegments(new T.EdgesGeometry(m.geometry, threshold), mat);
    e.castShadow = false;
    e.userData.__hkOutlineLine = true;
    m.add(e); return e;
  }
  function ellipsoid(p, mat, x, y, z, rx, ry, rz, geo = _pickSphere()) {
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
  // [Modular] effects root is bound dynamically per host (World or Studio) via HKWildlife.bindRuntime.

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
    if (_rt.debugGroup) _rt.debugGroup.add(ring);
    const ag = { id, x, z, r, ring, yaw: 0.4, stuckT: 0, lastCheckX: x, lastCheckZ: z };
    _rt.dynamicAgents.push(ag);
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
    if (typeof _rt.groundYAt === 'function') {
      const y = _rt.groundYAt(x, z);
      if (Number.isFinite(y)) return y;
    }
    if (typeof _rt.pondDepthAt === 'function') {
      const y = _rt.pondDepthAt(x, z);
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

  const _nearPropRootsScratch = [];

  // 检查目标点是否被其他同伴、静态障碍、HK.Collide 墙体或 HKProps 占据（使用真实地形高程！）
  function isPointOccupied(x, z, selfAgent, margin = 0.34) {
    const ar = (selfAgent && selfAgent.r) ? selfAgent.r : 0.25;
    for (const ob of _rt.STATIC_OBSTACLES) {
      if (Math.hypot(x - ob.x, z - ob.z) < ob.r + ar + 0.12) return true;
    }
    const gY = _sampleWildlifeGroundY(x, z);
    if (HK.Collide && HK.Collide.built) {
      if (HK.Collide.penetration({ x, z, y: gY + 0.08, r: ar + 0.14, h: 0.62 })) return true;
    }
    // [Batch 3] 2D prop grid query (3x3 cells, reused scratch) instead of a full O(N*M) root scan.
    if (HK.Collide && typeof HK.Collide._queryNearbyPropRoots === 'function' && window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const pad = ar + 0.22;
      const nearRoots = HK.Collide._queryNearbyPropRoots(x, z, pad + 0.6, _nearPropRootsScratch);
      for (let i = 0; i < nearRoots.length; i++) {
        const pr = nearRoots[i];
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
    for (const other of _rt.dynamicAgents) {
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
      for (const other of _rt.dynamicAgents) {
        if (other === selfAgent) continue;
        clear = Math.min(clear, Math.hypot(wx - other.x, wz - other.z) - (other.r + selfAgent.r));
      }
      for (const ob of _rt.STATIC_OBSTACLES) {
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
    if (z <= -15.35 && ((_rt.getNorthWaterY ? _rt.getNorthWaterY() : -99) - _sampleWildlifeGroundY(x, z)) > 0.04) return false;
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
    for (const ob of _rt.STATIC_OBSTACLES) {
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
    if (HK.Collide && typeof HK.Collide._queryNearbyPropRoots === 'function' &&
        window.HKProps && typeof window.HKProps.getWorldColliders === 'function') {
      const nearRoots = HK.Collide._queryNearbyPropRoots(prevX, prevZ, 1.4, _nearPropRootsScratch);
      for (let i = 0; i < nearRoots.length; i++) {
        const pr = nearRoots[i];
        const wcs = window.HKProps.getWorldColliders(pr);
        for (let k = 0; k < wcs.length; k++) {
          const c = wcs[k];
          if (c.kind === 'trigger') continue;
          if (c.kind === 'climbable' && c.y1 <= _agentGroundY + 0.42) continue;
          if (c.y1 < _agentGroundY + 0.14 || c.y0 > _agentGroundY + 1.15) continue;
          const clx = Math.max(c.x0, Math.min(prevX, c.x1));
          const clz = Math.max(c.z0, Math.min(prevZ, c.z1));
          const ox = prevX - clx, oz = prevZ - clz, od = Math.hypot(ox, oz);
          const safeD = agent.r + 0.48;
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
    for (const other of _rt.dynamicAgents) {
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
        for (const ob of _rt.STATIC_OBSTACLES) {
          if (ignoreStaticPool && ob.label && ob.label.includes('池塘')) continue;
          const px = nx - ob.x, pz = nz - ob.z, pd = Math.hypot(px, pz), minD = ob.r + agent.r;
          if (pd < minD && pd > 1e-4) { nx = ob.x + (px / pd) * minD; nz = ob.z + (pz / pd) * minD; hitWall = true; }
        }
      }
      for (const ob of _rt.STATIC_OBSTACLES) {
        if (!ob.isPond || ignoreStaticPool) continue;
        const px = nx - ob.x, pz = nz - ob.z, pd = Math.hypot(px, pz), minD = ob.r + agent.r;
        if (pd < minD && pd > 1e-4) { nx = ob.x + (px / pd) * minD; nz = ob.z + (pz / pd) * minD; hitWall = true; }
      }
      for (const other of _rt.dynamicAgents) {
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
    // 陆地动物（猫/狐狸/兔子等）严禁踏入河道水面/深水区；白鹭涉禽以 ignoreStaticPool=true 走涉水分支
    const _landEnteredRiver = (!ignoreStaticPool && nz <= -15.35 && ((_rt.getNorthWaterY ? _rt.getNorthWaterY() : -99) - nextGroundY) > 0.04);
    if (_landEnteredRiver || netDisp > maxSafeDisp || Math.abs(nextGroundY - _agentGroundY) > 0.48) {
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

  // ---------------------------------------------------------------------------
  // 公共气候与离场助手（主世界与 Studio 共享）
  // ---------------------------------------------------------------------------
  function isHarshWeather(key) {
    const k = key || (_rt.EnvState && _rt.EnvState.weather) || 'clear';
    return k === 'rain' || k === 'storm' || k === 'snow' || k === 'sunshower';
  }
  function isShelterEnv() {
    const es = _rt.EnvState;
    return !!(es && (es.needShelter || es.time === 'night'));
  }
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

  // ---------------------------------------------------------------------------
  // 统一吉卜力/新海诚风格 GLSL 光学水纹底层系统（主世界与 /studio 共享）
  // 彻底杜绝廉价纯白圆环！采用：
  //   ① 主世界/工坊 HKProps.Water GPU 原生折射波纹直连（修正坐标符号精确落位）
  //   ② 定制 GLSL 噪声断续双波峰毛细涟漪贴片（含柔边高光弧 + 水槽微暗折射对比，丝滑融入水面）
  // ---------------------------------------------------------------------------
  const RIPPLE_VERT = `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `;
  const RIPPLE_FRAG = `
    uniform float uProgress;
    uniform float uSeed;
    uniform float uStrength;
    varying vec2 vUv;
    float hash21(vec2 p) {
      p = fract(p * vec2(123.34, 456.21));
      p += dot(p, p + 45.32);
      return fract(p.x * p.y);
    }
    float vnoise(vec2 p) {
      vec2 i = floor(p), f = fract(p);
      f = f * f * (3.0 - 2.0 * f);
      return mix(
        mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
        mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
        f.y
      );
    }
    void main() {
      vec2 p = (vUv - 0.5) * 2.0;
      float r = length(p);
      if (r > 1.0) discard;
      float ang = atan(p.y, p.x);
      // 有机噪声扰动：打散机械几何正圆，形成自然手绘水波弧段
      float n1 = vnoise(vec2(cos(ang) * 2.4 + uSeed, sin(ang) * 2.4 - uSeed * 0.7));
      float n2 = vnoise(p * 4.5 + vec2(uSeed * 1.3, -uProgress * 2.2));
      float organicBreak = smoothstep(0.26, 0.72, n1 * 0.62 + n2 * 0.38);
      float rWarped = r + (n1 - 0.5) * 0.065;

      // 主波峰 + 跟随次波峰（极细柔边毛细波，绝非粗白圈！）
      float front = mix(0.10, 0.88, 1.0 - pow(1.0 - uProgress, 1.85));
      float crest1 = exp(-pow((rWarped - front) / 0.036, 2.0));
      float trough1 = exp(-pow((rWarped - (front - 0.048)) / 0.044, 2.0));
      float crest2 = exp(-pow((rWarped - max(0.04, front - 0.145)) / 0.030, 2.0)) * 0.52;

      float lifeFade = smoothstep(0.0, 0.14, uProgress) * pow(1.0 - uProgress, 1.75);
      float edgeFade = smoothstep(1.0, 0.78, r);
      float glint = (crest1 + crest2) * (0.42 + 0.58 * organicBreak);
      float shadow = trough1 * (0.35 + 0.45 * organicBreak);

      // 极轻柔和自然尾波（取消刺眼白色靶心圆环！）
      vec3 crestCol = vec3(0.54, 0.74, 0.78);
      vec3 troughCol = vec3(0.12, 0.32, 0.40);
      vec3 col = mix(troughCol, crestCol, clamp(glint / max(0.001, glint + shadow * 0.65), 0.0, 1.0));
      float alpha = (glint * 0.14 + shadow * 0.06) * lifeFade * edgeFade * uStrength;
      if (alpha < 0.008) discard;
      gl_FragColor = vec4(col, clamp(alpha, 0.0, 0.14));
    }
  `;

  function createWaterRipplePool(parent, getSurfaceY, getShaderInfo) {
    const MAX_RINGS = 20;
    const rings = [];
    let quadGeo = null;
    let fallbackBuilt = false;
    const poolGroup = new T.Group();
    poolGroup.name = 'HKWaterRipplePool';
    if (parent) parent.add(poolGroup);
    let cursor = 0;
    let lastT = 0;

    function getWaterSystem() {
      const host = (typeof window !== 'undefined') ? window : global;
      const ws = host && host.HKWaterSystem;
      return (ws && typeof ws.spawnRipple === 'function') ? ws : null;
    }

    // 兼容回退：仅当宿主未提供 HKWaterSystem.spawnRipple 时才懒构建 20 片 2D 圆环贴片。
    function buildFlatFallback() {
      if (fallbackBuilt) return;
      fallbackBuilt = true;
      quadGeo = new T.PlaneGeometry(2.0, 2.0, 1, 1);
      quadGeo.rotateX(-Math.PI * 0.5);
      for (let i = 0; i < MAX_RINGS; i++) {
        const mat = new T.ShaderMaterial({
          vertexShader: RIPPLE_VERT,
          fragmentShader: RIPPLE_FRAG,
          transparent: true,
          depthWrite: false,
          uniforms: {
            uProgress: { value: 1.0 },
            uSeed: { value: (i * 1.73 + 0.5) },
            uStrength: { value: 0.85 },
          },
        });
        const m = new T.Mesh(quadGeo, mat);
        m.visible = false;
        m.renderOrder = 5;
        poolGroup.add(m);
        rings.push({ mesh: m, mat, active: false, age: 0, life: 1.15, maxRad: 0.48, x: 0, z: 0 });
      }
    }

    function spawn(x, z, scale = 0.55) {
      if (!Number.isFinite(x) || !Number.isFinite(z)) return;
      const sc = clamp(Number(scale) || 0.5, 0.22, 1.6);

      // 1) 宿主提供 HKWaterSystem.spawnRipple 时直接转发真实深度驱动 GPU 波纹，绝不叠加 2D 平面贴片。
      const ws = getWaterSystem();
      if (ws) {
        const strength = clamp(0.42 + sc * 0.52, 0.35, 1.10);
        const radius = 0.26 + sc * 0.34;
        try { ws.spawnRipple(x, z, strength, radius); } catch (_e) {}
        return;
      }

      // 2) 兼容回退（Node 沙箱 / 无 HKWaterSystem 的旧宿主）：保留原有柔边 GLSL 毛细波纹贴片。
      buildFlatFallback();
      const wy = typeof getSurfaceY === 'function' ? getSurfaceY(x, z) : 0;
      let hasGpuWater = false;
      if (typeof getShaderInfo === 'function') {
        const info = getShaderInfo();
        if (info && info.mat && info.mat.userData && typeof info.mat.userData.spawnRipple === 'function') {
          const lx = x - (info.cx || 0);
          const lz = z - (info.cz || 0);
          info.mat.userData.spawnRipple(lx, lz, clamp(0.42 + sc * 0.52, 0.35, 1.10));
          hasGpuWater = true;
        }
      }

      const slot = rings[cursor];
      cursor = (cursor + 1) % MAX_RINGS;
      slot.active = true;
      slot.age = 0;
      slot.life = 0.95 + sc * 0.45;
      slot.maxRad = 0.26 + sc * 0.34;
      slot.x = x;
      slot.z = z;
      slot.mat.uniforms.uProgress.value = 0.0;
      slot.mat.uniforms.uSeed.value = (cursor * 3.17 + x * 2.3 + z * 1.9);
      slot.mat.uniforms.uStrength.value = hasGpuWater ? clamp(0.45 + sc * 0.28, 0.42, 0.78) : clamp(0.65 + sc * 0.35, 0.55, 1.0);
      slot.mesh.position.set(x, wy + 0.006, z);
      slot.mesh.scale.setScalar(slot.maxRad);
      slot.mesh.visible = true;
    }

    function update(t) {
      if (!fallbackBuilt || !rings.length) return;
      const dt = HK.math.frameDt(t, lastT || (t - 0.016));
      lastT = t;
      for (let i = 0; i < MAX_RINGS; i++) {
        const r = rings[i];
        if (!r.active) continue;
        r.age += dt;
        const u = r.age / r.life;
        if (u >= 1.0) {
          r.active = false;
          r.mesh.visible = false;
          continue;
        }
        const wy = typeof getSurfaceY === 'function' ? getSurfaceY(r.x, r.z) : r.mesh.position.y;
        r.mesh.visible = true;
        r.mesh.position.set(r.x, wy + 0.006, r.z);
        r.mat.uniforms.uProgress.value = u;
      }
    }

    return { poolGroup, spawn, update };
  }

  // ---------------------------------------------------------------------------
  // HKWildlife 公共动物动作资产库注册表（与 HKProps 对称）
  // ---------------------------------------------------------------------------
  const _packs = new Map();       // packId -> { id, initFn, initializedEpoch, exports }
  const _recipes = new Map();     // spawnKey -> { spawnKey, packId, id, label, movementMode, habitat, build }
  let _hostEpoch = 0;

  const _WORLD_ROAM_DEFAULTS = JSON.parse(JSON.stringify(ROAM));

  const kit = {
    T, THREE, RoundedBoxGeometry, TAU, UP, V, V2, clamp, mix, smooth01, rand, gradMap,
    HK, HKAnimalCtx, HKSceneMap,
    get sphere() { return _isWorldHost() ? _sphereWorld : sphere; },
    get smoothStone() { return _isWorldHost() ? _smoothStoneWorld : smoothStone; },
    get highResSphere() { return _isWorldHost() ? _highResSphereWorld : highResSphere; },
    lineInk, addHitSphere,
    toon, makeCanvasTex, smin, sdCapsule, sdEllipsoid, buildSurfaceNetGeo,
    createFeatheredWing, createArticulatedBeak, createAvianSecondaryRig,
    createSkinnedLoftBody, createSculptedHeadGeo, createCuppedEarGeo, createTaperedWhiskerGeo,
    createSkinnedLimb, createSkinnedTail, buildAnimeEye, buildAnimatedMouth, createSecondaryMotionRig,
    group, mesh, outline, ellipsoid, box, rounded, torus, cylinder, curve, line,
    shapeGeometry, surface, arbitraryGeometry, organicOutline,
    M, EM, EP, WB, catPinkMat, wireMatCache,
    rotateYawSmooth, axisOfEntity, registerDynamicCollider, isPointOccupied,
    pickFreeWaypoint, pickRoamPoint, ROAM,
    CAT_IDX, RABBIT_IDX, catDesync, rabbitDesync, duckDesync, bfDesync, dfDesync, batDesync,
    steerAndResolveMove, sampleHutchRampY,
    isHarshWeather, isShelterEnv, createDeparture, createWaterRipplePool,
    get rt() { return _rt; },
    get dynamicAgents() { return _rt.dynamicAgents; },
    get STATIC_OBSTACLES() { return _rt.STATIC_OBSTACLES; },
    get debugGroup() { return _rt.debugGroup; },
    get effects() { return _rt.effects; },
    get groundYAt() { return _rt.groundYAt; },
    get pondDepthAt() { return _rt.pondDepthAt; },
    get water() { return _rt.water; },
    get EnvState() { return _rt.EnvState; },
    get WorldState() { return _rt.WorldState; },
    get StudioVFX() { return _rt.StudioVFX; },
    get globalNightK() { return _rt.globalNightK; },
    get wireCurve() { return _rt.wireCurve; },
    get reedPerches() { return _rt.reedPerches; },
  };

  function bindRuntime(cfg) {
    _hostEpoch++;
    _rt.hostMode = cfg.hostMode || 'world';
    _rt.scene = cfg.scene || _rt.scene;
    _rt.wildlifeRoot = cfg.wildlifeRoot || _rt.wildlifeRoot;
    _rt.debugGroup = cfg.debugGroup || null;
    _rt.effects = cfg.effects || null;
    _rt.dynamicAgents = cfg.dynamicAgents || [];
    _rt.STATIC_OBSTACLES = cfg.STATIC_OBSTACLES || [];
    _rt.animators = cfg.animators || [];
    _rt.EnvState = cfg.EnvState || _rt.EnvState;
    _rt.WorldState = cfg.WorldState || { wetness: 0, snowDepth: 0 };
    _rt.StudioVFX = cfg.StudioVFX || null;
    _rt.globalNightK = cfg.globalNightK || _rt.globalNightK;
    _rt.groundYAt = cfg.groundYAt || (() => 0);
    _rt.pondDepthAt = cfg.pondDepthAt || _rt.groundYAt;
    _rt.getNorthWaterY = cfg.getNorthWaterY || (() => -99);
    _rt.water = cfg.water || null;
    _rt.wireCurve = cfg.wireCurve || null;
    _rt.reedPerches = cfg.reedPerches || [];
    _rt.showToast = cfg.showToast || (() => {});

    // Restore or apply ROAM territories
    const roamOverride = cfg.roam || _WORLD_ROAM_DEFAULTS;
    for (const k of Object.keys(roamOverride)) {
      ROAM[k] = Object.assign({}, roamOverride[k]);
    }

    // Reset desync trackers & stale fish separation pool cleanly on fresh host init
    if (Array.isArray(global.__surfaceFishPool)) global.__surfaceFishPool.length = 0;
    [catDesync, rabbitDesync, duckDesync, bfDesync, dfDesync, batDesync].forEach(d => {
      if (d && typeof d.reset === 'function') d.reset();
    });
    global.pondDepthAt = _rt.pondDepthAt;
  }

  function registerPack(packId, initFn) {
    if (!packId || typeof initFn !== 'function') return;
    _packs.set(packId, { id: packId, initFn, initializedEpoch: -1, exports: null });
  }

  function registerActorRecipe(spawnKey, recipe) {
    if (!spawnKey || !recipe) return;
    _recipes.set(spawnKey, Object.assign({ spawnKey }, recipe));
  }

  function initRegisteredPacks() {
    const ctx = HKAnimalCtx.data;
    for (const entry of _packs.values()) {
      if (entry.initializedEpoch === _hostEpoch) continue;
      entry.exports = entry.initFn(ctx, kit) || {};
      entry.initializedEpoch = _hostEpoch;
    }
  }

  function spawnActor(spawnKey, overrides) {
    initRegisteredPacks();
    const rec = _recipes.get(spawnKey);
    if (!rec || typeof rec.build !== 'function') {
      console.warn('[HKWildlife] Unknown or unloaded spawnKey:', spawnKey);
      return null;
    }
    return rec.build(HKAnimalCtx.data, overrides || {});
  }

  function listLoadedPacks() { return Array.from(_packs.keys()); }
  function listActorRecipes() { return Array.from(_recipes.values()); }
  function getActorRecipe(spawnKey) { return _recipes.get(spawnKey) || null; }

  /**
   * 为 /studio 动物动作工坊构建洁净单物种舞台上下文（与主世界共用同一套灯光/天气/时间/渲染循环）。
   */
  function createStudioHost(opts) {
    const sceneRef = opts.scene;
    const stageRoot = opts.stageRoot;
    const EnvState = opts.EnvState || {
      mode: 'auto', activeId: null, lockedAction: null, actionSeq: 0,
      weather: 'clear', time: 'day', hour: 13.5, needShelter: false, debugBounds: false
    };
    const animators = opts.animators || [];
    const dynamicAgents = [];
    const STATIC_OBSTACLES = [];
    const debugGroup = new T.Group();
    debugGroup.name = 'StudioWildlifeDebug';
    debugGroup.visible = false;
    stageRoot.add(debugGroup);

    const effects = new T.Group();
    effects.name = 'StudioWildlifeEffects';
    stageRoot.add(effects);

    const habitat = opts.habitat || 'ground';
    const spawnKey = opts.spawnKey || '';
    const isWaterHab = (habitat === 'water' || habitat === 'waterfowl' || habitat === 'amphibian');
    const isEgret = (spawnKey === 'egret');
    const bedY = isEgret ? -0.24 : -0.52;
    const readWaterLevel = () => {
      if (global.HKProps && global.HKProps.Water && typeof global.HKProps.Water.getWaterLevel === 'function') {
        return global.HKProps.Water.getWaterLevel();
      }
      if (global.WorldState && typeof global.WorldState.waterLevel === 'number') return global.WorldState.waterLevel;
      return 0.24;
    };
    const getStudioWaterY = () => {
      const wl = clamp(readWaterLevel(), 0.02, 0.42);
      const u = (wl - 0.02) / 0.40;
      if (isEgret) return -0.23 + u * 0.42; // 0.02->-0.23 (干滩) | 0.24->0.00 (浅水漫脚) | 0.42->+0.19 (深水涉足)
      return -0.51 + u * 0.66;              // 0.02->-0.51 (枯水露底触发搁浅/上岸) | 0.24->-0.147 (常水位) | 0.42->+0.15 (丰水)
    };
    const studioBedAt = (x, z) => {
      if (!isWaterHab) return 0.0;
      if (isEgret) return bedY;
      // 统一连续斜坡河床（视觉网格与物理高度 100% 共享本函数，误差 0mm！）：
      //   x >= -0.42: 深水主槽 (-0.52m)
      //   x ∈ [-1.42, -0.42]: 缓坡浅滩沙洲（水位下降时鱼在此搁浅并自动向右侧深水蹦跶！）
      //   x <= -1.42: 干鹅卵石岸台 (+0.04m，供鸭群上岸歇息 / 蝾螈湿石慢爬，零穿模)
      if (x < -0.42) {
        const k = clamp((-0.42 - x) / 1.00, 0, 1);
        return mix(bedY, 0.04, k * k * (3 - 2 * k));
      }
      return bedY;
    };

    // 洁净 Studio 锚点：所有动物默认在原点居中展示，彻底杜绝穿模/埋地/缺栖木
    const studioAnchors = {
      'pond.splash':      { x: 0.35, y: getStudioWaterY(), z: 0.35 },
      'pond.fishSchool':  { x: 0.38, y: -0.32, z: 0.0 },
      'pond.riverFish':   { x: 0.38, y: -0.32, z: 0.0 },
      'pond.dragonfly':   { x: 0.15, y: 0.36, z: 0.0 },
      'pond.perch':       { x: 0.0, y: 0.62, z: -0.45 },
      'pond.egretBank':   { x: 0.0, y: bedY, z: 0.0, yaw: 0.25 },
      'pond.salamander':  { x: -1.32, y: studioBedAt(-1.32, 0.0) + 0.004, z: 0.0, yaw: 0.35 },
      'pond.butterfly':   { x: 0.0, y: 0.55, z: 0.0 },
      'garden.foxPost':   { x: 0.0, y: 0.0, z: 0.0, yaw: 0.35 },
      'garden.catPatch':  { x: 0.0, y: 0.0, z: 0.0 },
      'garden.rabbitRun': { x: 0.0, y: 0.0, z: 0.0 },
      'cave.batRoost':    { x: 0.0, y: 1.45, z: 0.0, face: 'out' },
      'wire.roost':       { x: 0.0, y: 1.32, z: 0.0 },
      'wire.roostA':      { x: 0.25, y: 1.32, z: 0.0 },
      'wire.depart':      { x: 0.55, y: 1.55, z: 0.0 },
      'sky.swallow':      { x: 0.0, y: 1.45, z: 0.0 },
      'sky.swallowB':     { x: 0.0, y: 1.45, z: 0.0 },
      'hutch.home':       { x: -1.65, y: 0.0, z: -0.95 },
      'hutch.door':       { x: -1.10, y: 0.0, z: -0.95 },
      'shelter.eave':     { x: -1.45, y: 0.0, z: -1.15 },
      'shelter.pavilion': { x: -1.45, y: 0.0, z: -1.15 },
      'cave.fish':        { x: 0.38, y: -0.32, z: 0.0 },
      'koi.home':         { x: 0.38, y: -0.32, z: 0.0 },
    };

    const studioReedPerches = [
      { x: -0.68, y: 0.36, z: -0.35 },
      { x:  0.12, y: 0.42, z: -0.45 },
      { x:  0.72, y: 0.34, z: -0.25 },
    ];

    const studioMap = {
      stage: { cx: 0, cz: 0, w: 6.4, d: 6.4, hw: 3.2, hd: 3.2, topY: 0.0 },
      pond: {
        cx: 0, cz: 0, scale: 1.0, bedY,
        get levelY() { return getStudioWaterY(); },
        landY: 0.06,
        centroid: [0, 0],
        swim: { rx: 1.45, rz: 1.25 },
        poly: null,
        reeds: { perches: studioReedPerches.map(p => [p.x, p.y, p.z]) },
        reedPerches: studioReedPerches,
      },
      ground: {
        rabbitA: { home: [0.0, 0.0], exit: [0.45, 0.25], wps: [[0.0, 0.0], [0.85, 0.45], [-0.75, 0.55], [0.55, -0.65]] },
        rabbitB: { home: [0.0, 0.0], exit: [0.45, 0.25], wps: [[0.0, 0.0], [-0.80, 0.45], [0.70, 0.55], [-0.55, -0.65]] },
        rabbitC: { home: [0.0, 0.0], exit: [0.45, 0.25], wps: [[0.0, 0.0], [0.75, -0.55], [-0.70, -0.45], [0.45, 0.70]] },
        catCalico: { home: [0.0, 0.0] },
        catGinger: { home: [0.0, 0.0] },
        fox: { home: [0.0, 0.0], yaw: 0.35, wps: [[0.0, 0.0], [0.95, 0.55], [-0.85, 0.45], [0.35, -0.85]] },
        egret: { home: [0.0, 0.0] },
        salamander: { home: [-1.22, 0.0] },
      },
      air: {
        scale: 0.75,
        egret: { radius: 1.55, rise: 1.45, ease: 0.14, launchFwd: 0.26, launchUp: 0.18 },
        bat: { rx: 0.95, rz: 0.78, rise: 0.42, drop: 0.18, push: 0.18 },
        swallow: { cx: 0.0, cy: 1.45, cz: 0.0, rx: 1.85, rz: 1.35, lap: 8.5 },
        depart: { scale: 0.55 },
      },
      anchors: studioAnchors,
      anchor(key) {
        const a = studioAnchors[key];
        if (a) {
          const r = V(a.x, key === 'pond.splash' ? getStudioWaterY() : a.y, a.z);
          if (typeof a.yaw === 'number') r.yaw = a.yaw;
          return r;
        }
        return V(0, 0, 0);
      },
    };

    Object.assign(HKSceneMap.MAP.stage, studioMap.stage);
    Object.assign(HKSceneMap.MAP.pond, studioMap.pond);
    Object.assign(HKSceneMap.MAP.air, studioMap.air);
    HKAnimalCtx.anchor = studioMap.anchor;

    let _waterShaderInfo = null;
    const ripplePool = createWaterRipplePool(stageRoot, () => getStudioWaterY(), () => _waterShaderInfo);
    animators.push((t) => ripplePool.update(t));

    const studioWater = {
      surfaceY: () => getStudioWaterY(),
      bedY: () => bedY,
      normalDepth: () => isEgret ? 0.28 : 0.45,
      isLowWater: (x, z) => {
        if (!isWaterHab) return true;
        const b = (typeof x === 'number' && typeof z === 'number') ? studioBedAt(x, z) : bedY;
        return (getStudioWaterY() - b) <= 0.08;
      },
      depthAt: (x, z) => isWaterHab ? Math.max(0, getStudioWaterY() - studioBedAt(x, z)) : 0.0,
      hasDryShore: true,
      floatY: (x, z) => {
        const b = (typeof x === 'number' && typeof z === 'number') ? studioBedAt(x, z) : bedY;
        return Math.max(b + 0.015, getStudioWaterY() - 0.02);
      },
      landY: (x, z) => {
        const b = (typeof x === 'number' && typeof z === 'number') ? studioBedAt(x, z) : 0.04;
        return Math.max(getStudioWaterY() - 0.02, b + 0.004);
      },
      isWater: (x, z) => isWaterHab && ((getStudioWaterY() - studioBedAt(x, z)) >= 0.08) && (Math.hypot(x / 1.85, z / 1.85) <= 1.0),
      clampRiverArea: (x, z) => {
        const d = Math.hypot(x, z);
        if (d > 1.72) { const s = 1.72 / d; return [x * s, z * s]; }
        return [x, z];
      },
      clampWater: (x, z) => {
        let cx = clamp(x, -0.55, 1.55);
        let cz = clamp(z, -1.35, 1.35);
        const d = Math.hypot(cx, cz);
        if (d > 1.62) { const s = 1.62 / d; cx *= s; cz *= s; }
        return [cx, cz];
      },
      clampLand: (x, z) => {
        const d = Math.hypot(x, z);
        if (d > 1.74) { const s = 1.74 / d; return [x * s, z * s]; }
        return [x, z];
      },
      pickWaterTarget: (rng) => {
        const rfn = rng || Math.random;
        for (let k = 0; k < 10; k++) {
          const cx = mix(-0.35, 1.35, rfn());
          const cz = (rfn() - 0.5) * 2.1;
          if (Math.hypot(cx, cz) <= 1.55 && studioWater.isWater(cx, cz)) return [cx, cz];
        }
        return [0.35, 0.0];
      },
      pickLandTarget: (rng) => {
        const rfn = rng || Math.random;
        return [-1.35 - rfn() * 0.28, (rfn() - 0.5) * 1.15];
      },
      spawn: (i) => i === 0 ? [0.22, 0.25] : [0.68, -0.28],
      shore: (i) => i === 0 ? [-1.35, 0.22] : [-1.30, -0.28],
      home: V(0.35, 0, 0),
      pickTarget: (rng) => studioWater.pickWaterTarget(rng),
      spawnSwimRipple: (x, z, scale) => {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return;
        if (isWaterHab && (getStudioWaterY() - studioBedAt(x, z)) > 0.02) {
          if (ripplePool && typeof ripplePool.spawn === 'function') ripplePool.spawn(x, z, scale);
        }
      },
      sleep: (i) => i === 0 ? [-1.42, 0.22] : [-1.35, -0.28],
    };

    const studioWire = new T.CatmullRomCurve3([
      V(-1.75, 1.42, 0.0), V(0.0, 1.32, 0.0), V(1.75, 1.42, 0.0)
    ]);

    const StudioVFX = HK.VFX.build({ THREE: T, scene: stageRoot });
    animators.push((t) => {
      const dt = HK.math.frameDt(t, StudioVFX.__lastT || 0);
      StudioVFX.__lastT = t;
      StudioVFX.update(dt);
    });

    const studioGroundY = (x, z) => isWaterHab ? studioBedAt(x, z) : 0.0;
    const studioPondDepth = (x, z) => isWaterHab ? studioBedAt(x, z) : 0.0;
    const studioRoam = {
      fox_shrine: { x0: -1.8, x1: 1.8, z0: -1.8, z1: 1.8, minLeg: 0.45, maxLeg: 1.7 },
      cat_calico: { x0: -1.8, x1: 1.8, z0: -1.8, z1: 1.8, minLeg: 0.45, maxLeg: 1.7 },
      cat_ginger: { x0: -1.8, x1: 1.8, z0: -1.8, z1: 1.8, minLeg: 0.45, maxLeg: 1.7 },
      rabbit:     { x0: -1.8, x1: 1.8, z0: -1.8, z1: 1.8, minLeg: 0.45, maxLeg: 1.6 },
    };

    // Reset HK.Collide so studio stage starts with zero lingering world walls
    if (HK.Collide) {
      if (Array.isArray(HK.Collide.boxes)) HK.Collide.boxes.length = 0;
      if (Array.isArray(HK.Collide.zones)) HK.Collide.zones.length = 0;
      HK.Collide.built = false;
    }

    const showToastFn = opts.showToast || ((msg) => {
      if (typeof global.showToast === 'function') global.showToast(msg, 2200);
    });

    bindRuntime({
      hostMode: 'studio',
      scene: sceneRef,
      wildlifeRoot: stageRoot,
      debugGroup,
      effects,
      dynamicAgents,
      STATIC_OBSTACLES,
      animators,
      EnvState,
      WorldState: { wetness: 0, snowDepth: 0 },
      StudioVFX,
      globalNightK: (global.HKWeatherUniforms && global.HKWeatherUniforms.uNightMix) ? global.HKWeatherUniforms.uNightMix : { value: 0 },
      groundYAt: studioGroundY,
      pondDepthAt: studioPondDepth,
      getNorthWaterY: () => (isWaterHab ? getStudioWaterY() : -99),
      water: studioWater,
      wireCurve: studioWire,
      reedPerches: studioReedPerches.map(p => V(p.x, p.y, p.z)),
      showToast: showToastFn,
      roam: studioRoam,
    });

    HKAnimalCtx.reg({
      THREE: T,
      scene: sceneRef,
      stage: stageRoot,
      sceneMap: studioMap,
      EnvState,
      WorldState: _rt.WorldState,
      animators,
      StudioVFX,
      showToast: showToastFn,
      water: studioWater,
      wireCurve: studioWire,
      groundYAt: studioGroundY,
      pondDepthAt: studioPondDepth,
      isHarshWeather,
      isShelterEnv,
      createDeparture,
      reedPerches: _rt.reedPerches,
      REED_PERCHES: studioReedPerches,
      dynamicAgents,
      globalNightK: _rt.globalNightK,
      anchor: studioMap.anchor,
      groupToken: duckDesync,
    });
    // 动态水位与枯水访问器：拖动顶部「🌊 河道水位」滑块时鱼/锦鲤/鸭/蝾螈/白鹭实时响应！
    Object.defineProperty(HKAnimalCtx.data, 'poolY', {
      get: () => getStudioWaterY(),
      set: () => {},
      configurable: true,
      enumerable: true,
    });
    Object.defineProperty(HKAnimalCtx.data, 'lowWaterMode', {
      get: () => studioWater.isLowWater(),
      set: () => {},
      configurable: true,
      enumerable: true,
    });

    function registerStudioObstacles(items) {
      if (!Array.isArray(items) || !items.length) return;
      const boxes = [];
      for (const it of items) {
        if (!it) continue;
        const r = Number(it.r) || 0.18;
        const y0 = Number.isFinite(it.y0) ? it.y0 : (studioBedAt(it.x, it.z) - 0.10);
        const y1 = Number.isFinite(it.y1) ? it.y1 : (studioBedAt(it.x, it.z) + Math.max(0.28, r * 1.6));
        STATIC_OBSTACLES.push({ x: it.x, z: it.z, r, label: it.label || 'studio_rock' });
        boxes.push({ x0: it.x - r, x1: it.x + r, y0, y1, z0: it.z - r, z1: it.z + r, label: it.label || 'studio_rock' });
      }
      if (HK.Collide && typeof HK.Collide.registerBoxes === 'function') {
        HK.Collide.registerBoxes(boxes);
        HK.Collide.built = true;
      }
    }

    initRegisteredPacks();
    return {
      EnvState, animators, StudioVFX, studioMap, studioWire, studioWater, stageRoot,
      bedY, getStudioWaterY, studioBedAt, studioAnchors, studioReedPerches,
      ripplePool,
      bindWaterShaderMat: (mat, cx = 0, cz = 0) => { _waterShaderInfo = mat ? { mat, cx, cz } : null; },
      registerStudioObstacles,
    };
  }

  global.HKWildlife = {
    version: '1.0.0',
    kit,
    bindRuntime,
    registerPack,
    registerActorRecipe,
    initRegisteredPacks,
    spawnActor,
    listLoadedPacks,
    listActorRecipes,
    getActorRecipe,
    createStudioHost,
    createEntityStallWatchdog: HK.Motion.createEntityStallWatchdog,
    // 只读实体列表访问器（自动化验证/调试用；返回浅拷贝，外部改动不影响运行时实体表）
    getEntities: function () {
      var v3 = global.__HIKARI_WILDLIFE_V3__;
      return (v3 && Array.isArray(v3.entities)) ? v3.entities.slice() : [];
    },
    getDefaultWorldRoam: () => JSON.parse(JSON.stringify(_WORLD_ROAM_DEFAULTS)),
  };
})(typeof window !== 'undefined' ? window : globalThis);
