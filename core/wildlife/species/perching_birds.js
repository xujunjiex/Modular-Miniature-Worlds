// ============================================================================
// core/wildlife/species/perching_birds.js — 栖枝飞鸟包（电线小麻雀群 / 主角大麻雀 / 翡翠翠鸟）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/perching_birds.js');
    return;
  }

  W.registerPack('perching_birds', function init_perching_birds(ctx, kit) {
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
          if (!st.diveSplashed && u > 0.78) {
            st.diveSplashed = true;
            StudioVFX.spawnSplash(SPLASH_AT.x, ctx.poolY, SPLASH_AT.z, 16);
            if (ctx.water && typeof ctx.water.spawnSwimRipple === 'function') ctx.water.spawnSwimRipple(SPLASH_AT.x, SPLASH_AT.z, 1.35);
          }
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
    // 触电坠落顶点：记录本次触电目标，确保「锁定态」不会因目标不是 1 号而滞留/反复重击
    let zapLockTarget = -1;
    const clampGroundY = (x, z) => {
      const gy = (ctx && typeof ctx.groundYAt === 'function') ? Number(ctx.groundYAt(x, z)) : 0;
      return Number.isFinite(gy) ? Math.max(0.02, gy + 0.06) : 0.06;
    };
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
          zapX: 0, zapY: 0, zapZ: 0, zapSparkTick: 0,
          leaveT: 0, goneEp: false, leaveDelays: null, returnHold: 0, flapPh: idx * 2.13,
          // 恶劣天气 / 入夜离场：三只朝各自略微不同的方向飞出默认正交视锥（约 10.5~13m 外、抬升 4.6m），
          // 并以 outRate 0.78 / inRate 0.98 快速离场返航，天晴/天亮后利落飞回落线。
          away: createDeparture({ dx: 11.2 + idx * 1.4, dy: 4.6, dz: -6.5 - idx * 1.3, outRate: 0.78, inRate: 0.98 }),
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

    // 命中电线时的真实驻线坐标（与动画循环内的 home 完全同源）
    const sparrowHomePoint = (m) => {
      const h = wireCurve.getPointAt(clamp(m.st.u, 0.14, 0.84));
      return V(h.x, h.y + 0.01, h.z);
    };
    // 电击资格：停线、离场/返航途中仍贴近电线（<2.2m）、或惊飞刚离地（flyT<0.45s）的
    // 麻雀都可被电线电击击落 —— 不再死卡 sub==='perched' 导致点击电线静默哑火。
    function isZapEligible(m) {
      if (!m || !m.st) return false;
      const sub = m.st.sub;
      if (sub === 'perched') return true;
      if (sub === 'leaving') {
        const home = sparrowHomePoint(m);
        return m.sg.position.distanceTo(home) < 2.2;
      }
      if (sub === 'flying') return m.st.flyT < 0.45;
      return false;
    }
    function triggerZapOne(targetIdx = 0, force = false) {
      const idx = clamp(targetIdx, 0, members.length - 1);
      const m = members[idx];
      if (!m || (!force && !isZapEligible(m))) return false;
      // 以命中瞬间的真实位置作为触电锚点：离场/惊飞中的麻雀原地炸翅坠落，不瞬移回电线。
      m.st.zapX = m.sg.position.x; m.st.zapY = m.sg.position.y; m.st.zapZ = m.sg.position.z;
      m.st.zapSparkTick = 0;
      // 先清离场状态再落状态机：任何 VFX 异常都不能阻断触电坠落（这是旧版「电击却不掉落」的根因之一）
      m.st.away.k = 0; m.st.returnHold = 0;
      m.st.action = 'zapped_fall'; m.st.sub = 'zapping'; m.st.clipT = 0;
      m.st.vy = 0.95 + Math.random() * 0.20; m.st.bounced = false;
      m.sg.visible = true;
      m.dizzyRing.visible = false;
      zapLockTarget = idx;
      try { const p = m.sg.position; StudioVFX.spawnElectricSparks(p.x, p.y, p.z, 18); } catch (_e) {}
      showToast(`⚡ 电弧击中电线！第 ${idx + 1} 号小麻雀炸翅坠地冒金星，其余同伴受惊四散飞起！`);
      return true;
    }
    function triggerScatterOne(targetIdx = 0, delaySec = 0, silent = false) {
      const m = members[clamp(targetIdx, 0, members.length - 1)];
      if (!m || m.st.sub !== 'perched') return;
      m.st.sub = 'flying'; m.st.flyT = -Math.max(0, Number(delaySec) || 0); m.st.clipT = 0;
      m.st.flyYaw = m.sg.rotation.y;   // 起飞那帧从**当前**朝向接上，别从 initYaw 硬跳过去
      if (!silent) showToast(`第 ${targetIdx + 1} 号小麻雀受惊扑翅绕飞！`);
    }
    // 选择电击目标：优先可电击个体（停线/近线返航/刚起跳惊飞），按命中点取最近；
    // 若整群刚好都在离场/返航（无 perched），抓离电线最近且 away.k<0.55 的那只强制击落，绝不吞交互。
    function pickZapTarget(hitPt, allowLeavingFallback) {
      const cand = [];
      for (let k = 0; k < members.length; k++) if (isZapEligible(members[k])) cand.push(k);
      if (cand.length) {
        let pickIdx = cand[Math.floor(Math.random() * cand.length)];
        if (hitPt) {
          let best = -1, bestD = Infinity;
          for (const k of cand) {
            const q = members[k].sg.position;
            const d = Math.hypot(q.x - hitPt.x, q.y - hitPt.y, q.z - hitPt.z);
            if (d < bestD) { bestD = d; best = k; }
          }
          if (best >= 0) pickIdx = best;
        }
        return { idx: pickIdx, force: false };
      }
      if (allowLeavingFallback) {
        let best = -1, bestD = Infinity;
        for (let k = 0; k < members.length; k++) {
          const m = members[k];
          if (!m || m.st.sub !== 'leaving' || !(m.st.away.k < 0.55)) continue;
          const h = sparrowHomePoint(m), q = m.sg.position;
          const d = Math.hypot(q.x - h.x, q.y - h.y, q.z - h.z);
          if (d < bestD) { bestD = d; best = k; }
        }
        if (best >= 0) return { idx: best, force: true };
      }
      return { idx: -1, force: false };
    }
    function triggerZapClosest(hitPt) {
      const pick = pickZapTarget(hitPt, true);
      if (pick.idx < 0) return false;
      return triggerZapOne(pick.idx, pick.force);
    }
    let lastT = 0;
    animators.push((t) => {
      const dt = Math.min(0.05, Math.max(0.001, t - lastT)); lastT = t;
      const auto = (EnvState.mode === 'auto');
      const lock = (!auto && EnvState.activeId === 'sparrow_wire_flock') ? EnvState.lockedAction : null;
      if (lock === 'zapped_fall' && zapLockTarget < 0 && lead.st.sub === 'perched') triggerZapOne(0);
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
            st.returnHold = spDesync.stagger(0.90, 0.20, spWaveSalt)[i];  // 回场错峰 0~0.9s，既有先后又不磨蹭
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
        const farFromHome = sg.position.distanceTo(home) > 0.015;
        if (canLeaveNow && (wantLeave || awayK > 0.02 || (st.sub === 'leaving' && farFromHome))) {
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
          const stepLen = Math.min(distT, 8.6 * dt) * spGate;
          sg.position.x += Math.sin(st.bodyYaw) * stepLen;
          sg.position.z += Math.cos(st.bodyYaw) * stepLen;
          if (wantLeave) {
            sg.position.y = mix(sg.position.y, py, Math.min(1, dt * 14));
          } else {
            // 回场降落：定速下限 4.6m/s + 按剩余高度平滑收束（高差 >0.66m 时按 7/s 追赶），
            // 彻底告别旧版 dt*3.2 慢指数悬停导致最后几十厘米磨蹭 6~8 秒。
            const dy = py - sg.position.y;
            const stepY = Math.sign(dy) * Math.min(Math.abs(dy), Math.max(4.6 * dt, Math.abs(dy) * dt * 7.0));
            sg.position.y += stepY;
          }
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
              Math.hypot(sg.position.x - home.x, sg.position.y - home.y, sg.position.z - home.z) < 0.042) {
            st.sub = 'perched'; st.action = 'perch_bob'; st.clipT = 0;
            // 最后一帧要把位置吸附到电线点（最多 4.2cm）。吸附本身是一段位移，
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
          // 触电瞬间立刻在命中位置剧烈抽搐上弹 + 蓬毛炸翅（0.28s 后直接翻滚坠地，不再钉死原地）
          sg.visible = true;
          m.dizzyRing.visible = false;
          const joltY = 0.065 + Math.abs(Math.sin(t * 52 + i * 1.7)) * 0.065;
          const joltX = Math.sin(t * 68 + i * 2.3) * 0.028;
          const joltZ = Math.cos(t * 61 + i * 1.1) * 0.024;
          const zamX = Number.isFinite(st.zapX) ? st.zapX : home.x;
          const zamY = Number.isFinite(st.zapY) ? st.zapY : home.y;
          const zamZ = Number.isFinite(st.zapZ) ? st.zapZ : home.z;
          sg.position.set(zamX + joltX, zamY + joltY, zamZ + joltZ);
          sg.rotation.set(-0.28 + Math.sin(t * 58) * 0.18, st.bodyYaw + Math.sin(t * 44) * 0.24, Math.sin(t * 64 + i) * 0.48);
          sx = 1.24; sy = 1.22; sz = 1.24;
          bRx = -0.32; hRz = Math.sin(t * 72) * 0.52; tRx = -0.42;
          wFold = 0.0; wFlap = 0.72 + Math.sin(t * 62) * 0.24; wWhip = 0.28;
          avMode = { eye: 'squint', beakOpen: 0.38, suppressSaccade: true };
          // 0.28s 电击窗口内每 ~0.07s 补发一簇电弧火花，直到翻滚坠落
          const zapSparkStage = Math.floor(st.clipT / 0.07);
          if (zapSparkStage !== st.zapSparkTick) {
            st.zapSparkTick = zapSparkStage;
            try { StudioVFX.spawnElectricSparks(zamX + joltX, zamY + joltY, zamZ + joltZ, 6); } catch (_e) {}
          }
          if (st.clipT >= 0.28) { st.sub = 'falling'; st.clipT = 0; }
        } else if (st.sub === 'falling') {
          st.clipT += dt;
          m.dizzyRing.visible = false;
          sg.visible = true;
          st.vy -= 11.5 * dt; sg.position.y += st.vy * dt; sg.rotation.z += 9.5 * dt;
          wFold = 0.0; wFlap = 0.45;
          avMode = { eye: 'squint', suppressSaccade: true };
          const fallFloorY = clampGroundY(sg.position.x, sg.position.z);
          if (sg.position.y <= fallFloorY) {
            sg.position.y = fallFloorY;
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
          m.dizzyRing.rotation.y += 9.0 * dt;
          // 落地后的 z 是坠落时连续累加出来的任意角：按 7.5rad/s 收到离当前最近的 π/2，
          // 既保留「侧躺」造型，又不会在醒来那一段回跳。0.21s 内一定收完，早于 2.80s 的醒转。
          const dizzyZ = Math.PI * 0.50 + TAU * Math.round((sg.rotation.z - Math.PI * 0.50) / TAU);
          sg.rotation.z += clamp(dizzyZ - sg.rotation.z, -7.5 * dt, 7.5 * dt);
          wFold = 0.85;
          avMode = { eye: 'squint', suppressSaccade: true };
          if (st.clipT >= 2.80) { m.dizzyRing.visible = false; st.sub = 'waking'; st.clipT = 0; st.fallStart.copy(sg.position); }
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
            if (u >= 1) {
              st.sub = 'perched'; st.action = 'perch_bob'; st.clipT = 0; st.bodyYaw = sg.rotation.y;
              if (myLock === 'zapped_fall' || zapLockTarget === i) {
                if (zapLockTarget === i) zapLockTarget = -1;
                if (EnvState.lockedAction === 'zapped_fall') EnvState.lockedAction = null;
              }
            }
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
    // 电击目标：优先「离打点最近的可电击个体」（停线 / 近线离返场 / 刚起跳惊飞）；
    // 若整群刚好都在离场返航（无 perched），则强制击落离电线最近且 away.k<0.55 的那只，绝不吞交互。
    function zapNearest(hitPt) {
      const pick = pickZapTarget(hitPt, true);
      if (pick.idx < 0) return -1;
      if (!triggerZapOne(pick.idx, pick.force)) return -1;
      const pickIdx = pick.idx;
      // 同一根通电架空线上的其余停线小麻雀错峰 0.05~0.14s 惊飞四散，杜绝留在火花里毫无反应
      let scatterOrd = 0;
      for (let k = 0; k < members.length; k++) {
        if (k === pickIdx) continue;
        if (members[k].st.sub === 'perched') {
          triggerScatterOne(k, 0.05 + scatterOrd * 0.07, true);
          scatterOrd++;
        }
      }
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
      away: createDeparture({ dx: -13.5, dy: 6.2, dz: -9.2, outRate: 0.46, inRate: 0.42 }),
      pose: { bY: 0, bRx: 0, bRz: 0, sx: 1, sy: 1, sz: 1, nRx: 0, hRx: 0, hRy: 0, hRz: 0, tRx: 0, wFold: 1, wFlap: 0, wWhip: 0 }
    };
    function triggerHeroScare(isZap = false) {
      // 正在执行躲电动作时不因连点或冒泡点击被重置回电线
      if (st.scareT >= 0 && st.scareType === 'electric_dodge') return;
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
      const heroFarFromPt = bird.position.distanceTo(pt) > 0.015;
      if (heroWantLeave || heroAwayK > 0.02) st.isLeaving = true;
      const heroLeaving = heroCanLeave && (heroWantLeave || heroAwayK > 0.02 || (st.isLeaving && heroFarFromPt));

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
        const hStep = Math.min(distT, 5.6 * dt) * hGate;
        bird.position.x += Math.sin(st.bodyYaw) * hStep;
        bird.position.z += Math.cos(st.bodyYaw) * hStep;
        bird.position.y = mix(bird.position.y, py, Math.min(1, dt * (heroWantLeave ? 14 : 3.2)));
        bird.rotation.set(clamp(-0.30 * heroAwayK, -0.45, 0.25), st.bodyYaw, -0.16 * heroAwayK);
        wFold = 0.0;
        const bf = t * 26.0 * st.flapK;
        wFlap = -asymWing(bf / TAU, 0.35) * 0.80 + 0.06; wWhip = -asymWing(bf / TAU - 0.15, 0.35) * 0.34;
        avMode = { suppressSaccade: true };
        bird.visible = st.away.visible();
        if (!heroWantLeave && heroAwayK <= 0.02 && bird.position.distanceTo(pt) < 0.015) {
          // 同群体：吸附那一帧的朝向跟着吸附方向，下一帧再转回 0.35（否则会假报倒飞）
          const hdx = pt.x - bird.position.x, hdz = pt.z - bird.position.z;
          if (Math.hypot(hdx, hdz) > 0.002) { const hy = Math.atan2(hdx, hdz); st.bodyYaw = hy; bird.rotation.set(0.02, hy, 0); }
          bird.visible = true; bird.position.copy(pt);
          st.isLeaving = false;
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
  });

  W.registerActorRecipe('kingfisher', {
    packId: 'perching_birds', id: 'kingfisher_bird', label: '翡翠翠鸟（栖木+箭冲扎水）',
    movementMode: 'air_perch', habitat: 'water',
    build() { return createKingfisher(); }
  });
  W.registerActorRecipe('sparrow_flock', {
    packId: 'perching_birds', id: 'sparrow_wire_flock', label: '电线小麻雀群',
    movementMode: 'air_perch', habitat: 'wire',
    build() { return createSparrowFlock(); }
  });
  W.registerActorRecipe('sparrow_hero', {
    packId: 'perching_birds', id: 'sparrow_hero', label: '主角大麻雀（放声歌唱）',
    movementMode: 'air_perch', habitat: 'wire',
    build() { return createSparrowHero(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
