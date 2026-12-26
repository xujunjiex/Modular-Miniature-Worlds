// ============================================================================
// core/wildlife/species/waterfowl.js — 河岸水禽包（绿头鸭群 / 幼年小黄鸭 / 河畔白鹭）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/waterfowl.js');
    return;
  }

  W.registerPack('waterfowl', function init_waterfowl(ctx, kit) {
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
        st.ripCD = (st.ripCD || 0) - dt;
        if (inWater && st.speed > 0.08 && st.ripCD <= 0 && typeof water.spawnSwimRipple === 'function') {
          water.spawnSwimRipple(st.x, st.z, 0.34);
          st.ripCD = 0.42;
        }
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
    // ── 白鹭真实河岸水深协议（彻底废弃池塘椭圆公式，杜绝 0.24..0.34 水深死区）──
    const EGRET_SHALLOW_DEPTH = 0.22;  // 选点：干滩/浅滩目标最大水深
    const EGRET_SHORE_DEPTH = 0.26;    // 啄水站位允许最大水深
    const EGRET_WADE_DEPTH = 0.30;     // 涉水行走守卫最大水深（>0.30 拒绝进入）
    const _egWaterSurf = () => ((ctx.water && typeof ctx.water.surfaceY === 'function') ? ctx.water.surfaceY() : ctx.poolY);
    const _egDepthAt = (x, z) => {
      const surf = _egWaterSurf();
      const bed = (typeof pondDepthAt === 'function') ? pondDepthAt(x, z) : surf;
      return surf - bed;
    };
    const _egClearAt = (x, z) => {
      if (typeof HK === 'undefined' || !HK.Collide || !HK.Collide.built) return true;
      const bed = (typeof pondDepthAt === 'function') ? pondDepthAt(x, z) : 0;
      return !HK.Collide.penetration({ x, z, y: bed + 0.08, r: 0.26, h: 0.85 });
    };
    const _egFindWaterYaw = (x, z) => {
      let bestYaw = null, bestDepth = 0.08;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * TAU;
        const d = _egDepthAt(x + Math.sin(a) * 0.55, z + Math.cos(a) * 0.55);
        if (d > bestDepth) { bestDepth = d; bestYaw = a; }
      }
      return bestYaw;
    };
    let _egPickSeq = 0;
    // 在沙洲/真实河岸附近扫描 depth <= 0.22 的安全干滩/浅滩点，并给出临水朝向
    const _egPickShallowTarget = (fromX, fromZ, minDist) => {
      const minD = (typeof minDist === 'number') ? minDist : 0.26;
      const bases = [[BANK.x, BANK.z], [fromX, fromZ]];
      for (let wi = 0; wi < wps.length; wi++) bases.push(wps[wi]);
      const salt = _egPickSeq++;
      let best = null;
      for (let bi = 0; bi < bases.length; bi++) {
        const base = bases[bi];
        for (let ri = 0; ri < 6; ri++) {
          const r = ri === 0 ? 0 : (0.34 + ri * 0.36);
          const steps = ri === 0 ? 1 : 16;
          for (let k = 0; k < steps; k++) {
            const a = ri === 0 ? 0 : (((k + salt) % steps) / steps) * TAU;
            const x = base[0] + Math.cos(a) * r;
            const z = base[1] + Math.sin(a) * r;
            const depth = _egDepthAt(x, z);
            if (depth > EGRET_SHALLOW_DEPTH || depth < -0.9) continue;
            const dist = Math.hypot(x - fromX, z - fromZ);
            if (dist < minD) continue;
            if (!_egClearAt(x, z)) continue;
            const yaw = _egFindWaterYaw(x, z);
            if (yaw == null) continue;
            const score = dist + Math.abs(depth - 0.08) * 0.5 + (((k + ri * 3 + salt) % 5) * 0.08);
            if (!best || score < best.score) best = { x, z, yaw, score, depth };
          }
        }
      }
      return best;
    };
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
      const tgt = _egPickShallowTarget(st.x, st.z, 0.2);
      if (!tgt) return { tx: +st.x.toFixed(2), tz: +st.z.toFixed(2), dist: 0 };
      st.bankTrip = true; st.btx = tgt.x; st.btz = tgt.z; st.byaw = tgt.yaw;
      st.tx = tgt.x; st.tz = tgt.z; st.timer = 30; st._peckCd = 0;
      return { tx: +tgt.x.toFixed(2), tz: +tgt.z.toFixed(2), dist: +Math.hypot(tgt.x - st.x, tgt.z - st.z).toFixed(2) };
    };
    window.__egretDbg = () => ({ x: +st.x.toFixed(2), z: +st.z.toFixed(2), agx: +agent.x.toFixed(2), agz: +agent.z.toFixed(2), act: st.action, rr: st._rr, facing: st._facing, bank: !!st.bankTrip, bankTarget: !!st._bankTarget, dist: +(st._dist || 0).toFixed(2), gait: st._gait, block: st._block || null, timer: +(st.timer || 0).toFixed(1) });
  }
  st._gx = st.x; st._gz = st.z;
  st._avoid = false; st._bankTarget = false;
  {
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
      // 真实河岸水深判定（废弃池塘椭圆公式）：脚下为浅水/干岸(<=0.26)且正前方 0.55m 有水(>0.08)即可刺水捕鱼
      const _egDepth = _egDepthAt(st.x, st.z);
      const _egFrontDepth = _egDepthAt(st.x + Math.sin(st.yaw) * 0.55, st.z + Math.cos(st.yaw) * 0.55);
      st._rr = _egDepth; st._facing = _egFrontDepth;
      const _atRealShore = (_egDepth <= EGRET_SHORE_DEPTH && _egFrontDepth > 0.08);
      if ((st._peckCd || 0) <= 0 && _atRealShore) {
        st.bankTrip = false; st.peckWant = false;
        st.action = 'strike_peck'; st.timer = 3.4; st._pecked = (st._pecked || 0) + 1; st._peckCd = 9;
      } else if ((st._peckCd || 0) > 0) {
        st.bankTrip = false;                      // 啄水冷却中：别在岸边站桩，回去巡逻
      } else if (st.btx !== undefined) {
        st.tx = st.btx; st.tz = st.btz; st._bankTarget = true;
        if (st.action !== 'strike_peck') st.action = 'stalk_walk';
        // 到达浅滩目标后若尚未面朝水面，平滑转向临水方向（否则站在浅滩也永远无法开啄）
        if (st.byaw !== undefined && Math.hypot(st.x - st.btx, st.z - st.btz) < 0.36) {
          st.yaw = HK.Face.turnYaw(st.yaw, st.byaw, 3.4, 0.03);
        }
      } else {
        const _bt = _egPickShallowTarget(st.x, st.z);
        if (_bt) {
          st.bankTrip = true; st.btx = _bt.x; st.btz = _bt.z; st.byaw = _bt.yaw;
          st.tx = _bt.x; st.tz = _bt.z; st._bankTarget = true;
          if (st.action !== 'strike_peck') st.action = 'stalk_walk';
        } else {
          st.bankTrip = false;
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
          // 涉禽水深约束：统一 EGRET_WADE_DEPTH (0.30m)。若下一步踏入更深水域，
          // 必须同步清除 bankTrip/_bankTarget，并重选真实河岸有效浅滩路点（消除 0.24..0.34 死区）
          const _wSurf = _egWaterSurf();
          const _nxtBed = (typeof pondDepthAt === 'function') ? pondDepthAt(res.x, res.z) : _wSurf;
          if ((_wSurf - _nxtBed) > EGRET_WADE_DEPTH) {
            st.bankTrip = false;
            st._bankTarget = false;
            const _alt = _egPickShallowTarget(st.x, st.z, 0.3);
            if (_alt) {
              st.tx = _alt.x; st.tz = _alt.z; st.byaw = _alt.yaw;
            } else {
              const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
              st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
            }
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
  // 真实河岸水深校验（彻底废弃池塘椭圆判定）：必须站在 <=0.26m 干滩/浅滩且正前方有水面
  const _dep3 = _egDepthAt(st.x, st.z);
  const _fDep3 = _egDepthAt(st.x + Math.sin(st.yaw) * 0.55, st.z + Math.cos(st.yaw) * 0.55);
  const _ok3 = (_dep3 <= EGRET_SHORE_DEPTH + 0.02) && (_fDep3 > 0.08);
  if (!_ok3) {
    st.action = 'stalk_walk'; st.timer = 1.2; st.peckWant = false;
    st.bankTrip = false; st._bankTarget = false;
    const _t3 = _egPickShallowTarget(st.x, st.z, 0.3);
    if (_t3) {
      st.bankTrip = true; st.btx = _t3.x; st.btz = _t3.z; st.byaw = _t3.yaw;
      st.tx = _t3.x; st.tz = _t3.z; st._bankTarget = true;
    }
  }
}
if (auto) {
        st.timer -= dt;
        st._peckCd = Math.max(0, (st._peckCd || 0) - dt);
        if (st.timer <= 0) {
          // 「S 颈闪电刺水」只有在**站在真实河岸浅滩、且朝水面**时才许触发（不再用池塘椭圆公式）。
        // 以前纯随机：它可能背对池塘对着草地啄，看起来像在啃地面。
        const canPeck = (function () {
          if (typeof pondDepthAt !== 'function') return false;
          const dep = _egDepthAt(st.x, st.z);
          const fdep = _egDepthAt(st.x + Math.sin(st.yaw) * 0.55, st.z + Math.cos(st.yaw) * 0.55);
          return dep <= EGRET_SHORE_DEPTH && fdep > 0.08;
        })();
        const _pick = egretLoopActions[Math.floor(Math.random() * egretLoopActions.length)];
        if (_pick === 'strike_peck' && (!canPeck || (st._peckCd || 0) > 0)) {
          // 扫描沙洲/真实河岸 depth <= 0.22 的安全干滩/浅滩点走过去，到达后自动转向临水并开啄
          const _pt = _egPickShallowTarget(st.x, st.z);
          if (_pt) {
            st.bankTrip = true; st.btx = _pt.x; st.btz = _pt.z; st.byaw = _pt.yaw;
            st.tx = _pt.x; st.tz = _pt.z; st.timer = 30;
          } else {
            st.timer = 1.5;
          }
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
      // 白鹭只允许在浅水河床涉水或站在岸上：脚底始终踩真实地形/水底高程，绝不用水面高度悬空托底
      const _egGnd = (typeof pondDepthAt === 'function')
        ? pondDepthAt(st.x, st.z)
        : (typeof groundYAt === 'function' ? groundYAt(st.x, st.z) : ctx.poolY);
      st.gndY = mix(st.gndY === undefined ? _egGnd : st.gndY, _egGnd, Math.min(1, dt * 14));
      bodyRoot.position.y = p.bY - minY + st.gndY + 0.002;
      // 白鹭浅水涉足与闪电啄鱼均激起同心水纹
      st.ripCD = (st.ripCD || 0) - dt;
      if (ctx.water && typeof ctx.water.spawnSwimRipple === 'function' && st.flyT < 0 && st.ripCD <= 0) {
        const wDepth = ctx.water.surfaceY() - _egGnd;
        if (wDepth > 0.03 && (act === 'stalk_walk' || act === 'strike_peck')) {
          ctx.water.spawnSwimRipple(st.x, st.z, act === 'strike_peck' ? 0.78 : 0.42);
          st.ripCD = act === 'strike_peck' ? 0.45 : 0.72;
        }
      }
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
      // 位移停滞看门狗：潜行途中被挡住就不再高抬腿走原地，清除岸滩目标并换向重选真实浅滩路点
      onStall: (state) => {
        if (state !== 'stalk_walk') return;
        st.bankTrip = false; st._bankTarget = false; st.peckWant = false;
        st.action = 'one_leg_rest'; st.timer = 3.0;
        const _alt = _egPickShallowTarget(st.x, st.z, 0.6);
        if (_alt) {
          st.tx = _alt.x; st.tz = _alt.z; st.byaw = _alt.yaw;
        } else {
          const nxt = pickFreeWaypoint(wps, agent, st.wpIdx);
          st.wpIdx = nxt.idx; st.tx = nxt.x; st.tz = nxt.z;
        }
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
  });

  W.registerActorRecipe('duck', {
    packId: 'waterfowl', id: 'duck_flock', label: '绿头鸭群（水陆两栖）',
    movementMode: 'water_zone', habitat: 'waterfowl',
    build() { return createDuck(); }
  });
  W.registerActorRecipe('duckling', {
    packId: 'waterfowl', id: 'duckling_yellow', label: '幼年小黄鸭群',
    movementMode: 'water_zone', habitat: 'waterfowl',
    build() { return createDucklings(); }
  });
  W.registerActorRecipe('egret', {
    packId: 'waterfowl', id: 'egret_bird', label: '河畔白鹭（涉水+盘旋起降）',
    movementMode: 'air_perch', habitat: 'waterfowl',
    build() { return createEgret(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
