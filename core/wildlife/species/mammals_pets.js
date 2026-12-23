// ============================================================================
// core/wildlife/species/mammals_pets.js — 宠物猫兔包（三花猫 / 书店大橘猫 / 校园三小兔）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/mammals_pets.js');
    return;
  }

  W.registerPack('mammals_pets', function init_mammals_pets(ctx, kit) {
  const {
    T, THREE, RoundedBoxGeometry, TAU, UP, V, V2, clamp, mix, smooth01, rand, gradMap,
    HK, HKAnimalCtx, HKSceneMap,
    sphere, smoothStone, highResSphere, lineInk, addHitSphere,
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
    isHarshWeather, isShelterEnv, createDeparture
  } = kit;
    const scene = ctx.scene;
    const EnvState = ctx.EnvState;
    const WorldState = ctx.WorldState;
    const animators = ctx.animators;
    const StudioVFX = ctx.StudioVFX;
    const showToast = ctx.showToast;
    const water = ctx.water;
    const wireCurve = ctx.wireCurve;
    const groundYAt = ctx.groundYAt;
    const pondDepthAt = ctx.pondDepthAt;
    const reedPerches = ctx.reedPerches;
    const dynamicAgents = ctx.dynamicAgents;
    const globalNightK = ctx.globalNightK;

    // [Batch 3] Rabbit herd-desync epoch was referenced as a free variable at night
    // (ReferenceError: rabbitEpochT is not defined). Keep it in the pack closure.
    let rabbitEpoch = 0;
    let rabbitEpochT = -1;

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
    // 出生位碰撞安全脱困兜底：确保任何分区道具微调都不会让小兔开局嵌入实心体
    if (HK && HK.Collide && HK.Collide.built && typeof HK.Collide.resolveCircle === 'function') {
      const _spawnGY = (typeof groundYAt === 'function') ? groundYAt(agent.x, agent.z) : 0.088;
      const _spRes = HK.Collide.resolveCircle({ x: agent.x, z: agent.z, y: _spawnGY + 0.06, r: agent.r, h: 0.45 });
      if (_spRes && _spRes.hit) {
        agent.x = _spRes.x; agent.z = _spRes.z;
        root.position.x = _spRes.x; root.position.z = _spRes.z;
      }
    }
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
      x: agent.x, y: 0, z: agent.z, tx: agent.x, tz: agent.z,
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
        { name: '旧红车车顶',   launch: [-3.85,  6.35], land: [-4.38,  4.98], y: 1.38 },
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
        // 避雨/避雪两段式进屋：仅在未触发 shelterAbort 时生效，避免遇阻后无限原地打转
        const seekShelter = isBadWeather && !atShelter && st.shelterAbort <= 0;
        const needDoorFirst = seekShelter && st.z > 0.85 && Math.hypot(st.x - shelterDoor[0], st.z - shelterDoor[1]) > 0.55;
        const tgtX = seekShelter ? (needDoorFirst ? shelterDoor[0] : shelterSpot[0])
                   : (st.perchMode === 'approach' && st.perchObj ? st.perchObj.launch[0] : st.tx);
        const tgtZ = seekShelter ? (needDoorFirst ? shelterDoor[1] : shelterSpot[1])
                   : (st.perchMode === 'approach' && st.perchObj ? st.perchObj.launch[1] : st.tz);
        const dx = tgtX - st.x, dz = tgtZ - st.z, dist = Math.hypot(dx, dz);
        st.repickCd = Math.max(0, (st.repickCd || 0) - dt);
        if (st._progX === undefined) { st._progX = st.x; st._progZ = st.z; st._progT = 0; st._yawAccum = 0; st._blockedT = 0; }
        if (st.perchMode === 'approach' && st.perchObj && dist < 0.32) {
          // 抵达起跳点 -> 抛物线起跳上车顶/滑梯/长椅/木箱！
          st.perchMode = 'jump_up'; st.jumpT = 0;
          st.jumpFrom = [st.x, st.gy || groundYAt(st.x, st.z), st.z];
          st.jumpTo   = [st.perchObj.land[0], st.perchObj.y, st.perchObj.land[1]];
          st._progT = 0; st._yawAccum = 0; st._blockedT = 0;
        } else if (!seekShelter && st.perchMode === 'ground' && (dist < 0.22 || (st.repickCd <= 0 && isPointOccupied(st.tx, st.tz, agent, 0.30)))) {
          const nxt = pickRoamPoint(agent, terr);
          if (nxt) { st.tx = nxt.x; st.tz = nxt.z; st.repickCd = 1.1; }
          st._progX = st.x; st._progZ = st.z; st._progT = 0; st._yawAccum = 0; st._blockedT = 0;
        } else if (dist >= 0.16) {
          const spdMul = seekShelter ? 1.32 : (isNightNow ? 1.18 : 0.94);
          const prevYaw = st.yaw;
          // 进室内避雨时允许穿过门洞并平滑进入室内地板
          if (seekShelter && !needDoorFirst) {
            const step = Math.min(dist, dt * 0.88 * pace * spdMul);
            st.x += (dx / dist) * step; st.z += (dz / dist) * step;
            agent.x = st.x; agent.z = st.z;
            st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(dx, dz, 'x'), 10, dt);
            st._blockedT = 0;
          } else {
            agent.x = st.x; agent.z = st.z;
            const res = steerAndResolveMove(agent, tgtX, tgtZ, dt * 0.84 * pace * spdMul, dt);
            st.x = res.x; st.z = res.z;
            st.yaw = HK.Face.turnYaw(st.yaw, HK.Face.yawForDir(Math.sin(res.yaw), Math.cos(res.yaw), 'x'), 10, dt);
            const dYaw = Math.abs(Math.atan2(Math.sin(st.yaw - prevYaw), Math.cos(st.yaw - prevYaw)));
            st._yawAccum += dYaw;
            st._progT += dt;
            if (res.blocked) st._blockedT += dt;
            else st._blockedT = Math.max(0, st._blockedT - dt * 0.5);

            // 原地打转/卡死看门狗：净位移过小且持续受阻或高频原地摆头时立刻脱困
            const netMoved = Math.hypot(st.x - st._progX, st.z - st._progZ);
            const isSpinning = (st._progT >= 1.6 && netMoved < 0.24 && st._yawAccum > 2.2)
                            || (st._blockedT >= 0.85)
                            || (st._progT >= 2.6 && netMoved < 0.20);
            if (isSpinning) {
              if (seekShelter) {
                // 避雨/避雪路线被车头或垃圾桶堵死：放弃直线硬冲，暂缓避雨并选空旷点坐下或绕行
                st.shelterAbort = 16.0;
              }
              if (st.perchMode === 'approach') { st.perchMode = 'ground'; st.perchObj = null; st.perchCd = 6.0; }
              let picked = null;
              for (let tries = 0; tries < 6; tries++) {
                const cand = pickRoamPoint(agent, terr);
                if (cand && Math.hypot(cand.x - st.x, cand.z - st.z) > 1.1) { picked = cand; break; }
              }
              if (picked) { st.tx = picked.x; st.tz = picked.z; }
              else { st.action = 'cat_sit_watch'; st.timer = 4.5; }
              st.repickCd = 1.2;
              st._progX = st.x; st._progZ = st.z; st._progT = 0; st._yawAccum = 0; st._blockedT = 0;
            } else if (st._progT >= 2.2) {
              st._progX = st.x; st._progZ = st.z; st._progT = 0; st._yawAccum = 0;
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
  });

  W.registerActorRecipe('rabbit_daifuku', {
    packId: 'mammals_pets', id: 'rabbit_daifuku', label: '大福（奶油白·立耳兔）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build(ctx, ov) {
      const SG = ctx.sceneMap.ground;
      return createRabbit(Object.assign({
        id: 'rabbit_daifuku', name: '大福(白·立耳兔)', furColor: 0xf6f0e4, bellyColor: 0xffffff,
        earStyle: 'upright', scale: 1.04, home: SG.rabbitA.home, slotZ: -1, hutDelay: 0,
        exitSpot: SG.rabbitA.exit, wps: SG.rabbitA.wps,
        actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'],
        toast: '奶油白立耳小兔「大福」立起身子打量了一下你！'
      }, ov));
    }
  });
  W.registerActorRecipe('rabbit_kuri', {
    packId: 'mammals_pets', id: 'rabbit_kuri', label: '栗子（浅棕·垂耳兔）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build(ctx, ov) {
      const SG = ctx.sceneMap.ground;
      return createRabbit(Object.assign({
        id: 'rabbit_kuri', name: '栗子(棕·垂耳兔)', furColor: 0xc89a6e, bellyColor: 0xf2e4d0,
        earStyle: 'lop', scale: 1.00, home: SG.rabbitB.home, slotZ: 0, hutDelay: 1.7,
        exitSpot: SG.rabbitB.exit, wps: SG.rabbitB.wps,
        actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'],
        toast: '浅棕垂耳小兔「栗子」用小前爪抹了抹软萌长垂耳！'
      }, ov));
    }
  });
  W.registerActorRecipe('rabbit_goma', {
    packId: 'mammals_pets', id: 'rabbit_goma', label: '芝麻（灰白花斑·立耳兔）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build(ctx, ov) {
      const SG = ctx.sceneMap.ground;
      return createRabbit(Object.assign({
        id: 'rabbit_goma', name: '芝麻(斑·立耳兔)', furColor: 0xf0ece4, bellyColor: 0xfaf7f2,
        spotColor: 0x6c6a66, earStyle: 'upright', scale: 0.96, home: SG.rabbitC.home, slotZ: 1, hutDelay: 3.4,
        exitSpot: SG.rabbitC.exit, wps: SG.rabbitC.wps,
        actions: ['crouch_hop','stand_alert','groom_face','forage_nibble','loaf_nap','flee_dash'],
        toast: '灰白花斑小兔「芝麻」机警地后腿直立张望了一圈！'
      }, ov));
    }
  });
  W.registerActorRecipe('cat_calico', {
    packId: 'mammals_pets', id: 'cat_calico', label: '三花猫（全身骨骼精模）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build(ctx, ov) {
      const SG = ctx.sceneMap.ground;
      return createCat(Object.assign({
        id: 'cat_calico', name: '三花猫(全身骨骼精模)', style: 'calico', home: SG.catCalico.home,
        loopActions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap'],
        interactActions: ['cat_pet_purr','cat_startle_arch','cat_belly_roll'],
        actions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap','cat_pet_purr','cat_startle_arch','cat_belly_roll'],
        toast: '三花猫开心垫脚顶头，「喵～」地一声蹭了蹭你的手！'
      }, ov));
    }
  });
  W.registerActorRecipe('cat_ginger', {
    packId: 'mammals_pets', id: 'cat_ginger', label: '书店大橘猫（全身骨骼精模）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build(ctx, ov) {
      const SG = ctx.sceneMap.ground;
      return createCat(Object.assign({
        id: 'cat_ginger', name: '书店橘猫(全身骨骼精模)', style: 'ginger', home: SG.catGinger.home,
        loopActions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap'],
        interactActions: ['cat_pet_purr','cat_startle_arch','cat_belly_roll'],
        actions: ['cat_prowl_walk','cat_sit_watch','cat_groom_paw','cat_stretch_bow','cat_loaf_nap','cat_pet_purr','cat_startle_arch','cat_belly_roll'],
        toast: '大橘猫眯起弯月眼，喉咙里发出咕噜咕噜的呼噜声～'
      }, ov));
    }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
