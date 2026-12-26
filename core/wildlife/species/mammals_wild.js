// ============================================================================
// core/wildlife/species/mammals_wild.js — 神社野兽包（西山神社小狐狸）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/mammals_wild.js');
    return;
  }

  W.registerPack('mammals_wild', function init_mammals_wild(ctx, kit) {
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
  });

  W.registerActorRecipe('fox', {
    packId: 'mammals_wild', id: 'fox_shrine', label: '神社小狐狸（稻荷红狐）',
    movementMode: 'ground_waypoints', habitat: 'ground',
    build() { return createFox(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
