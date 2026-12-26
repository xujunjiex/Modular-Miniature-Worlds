// ============================================================================
// core/wildlife/species/sky_birds.js — 天空群鸟包（黄昏归巢家燕群）
// ============================================================================
(function (W) {
  'use strict';
  if (!W || typeof W.registerPack !== 'function') {
    console.error('[HKWildlife] wildlife_base.js must load before species/sky_birds.js');
    return;
  }

  W.registerPack('sky_birds', function init_sky_birds(ctx, kit) {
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
        const manualSw = (typeof window !== 'undefined' && !!window.HIKARI_PROP_STUDIO_MODE) || (EnvState.mode === 'manual' && EnvState.activeId === 'dusk_bird_silhouette');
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
  });

  W.registerActorRecipe('swallow', {
    packId: 'sky_birds', id: 'dusk_bird_silhouette', label: '黄昏归巢家燕群（5 只镰刀翼）',
    movementMode: 'air_perch', habitat: 'air',
    build() { return createSwallowFlock(); }
  });

})(typeof window !== 'undefined' ? window.HKWildlife : globalThis.HKWildlife);
