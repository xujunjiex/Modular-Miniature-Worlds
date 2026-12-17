// ============================================================================
// core/props/vehicles_mobility.js — 【公共资产包】载具与移动器械包 (v2.0)
// 包含：bicycle（4款）/ shoppingCart（3款）/ handTruck（3款）
// 规范：L2 四级材质做旧 · 0 随机值 · 0 PointLight · 镂空防糊雪 · 精确贴地
// ============================================================================
(function registerVehiclesMobilityPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;

  // 共享：高精辐条车轮（橡胶胎 + 金属圈 + 12 根辐条标 noSnow: true）
  function buildSpokedWheel(target, tireMat, rimMat, R, tubeR, spokeCount) {
    const wg = group(target, 0, 0, 0);
    torus(wg, tireMat, 0, 0, 0, R, tubeR, 24);
    torus(wg, rimMat, 0, 0, 0, R - tubeR * 0.72, tubeR * 0.38, 22);
    const hub = cylinder(wg, rimMat, [0, 0, -0.028], [0, 0, 0.028], tubeR * 0.65, 10);
    hub.rotation.x = Math.PI * 0.5;
    for (let i = 0; i < spokeCount; i++) {
      const a = (i / spokeCount) * TAU;
      cylinder(wg, rimMat, [0, 0, 0], [Math.cos(a) * (R - tubeR), Math.sin(a) * (R - tubeR), 0], 0.004, 4);
    }
    return wg;
  }

  // ==================== 1. 昭和通勤自行车（bicycle · 4款 · L2 四级 · 0 随机） ====================
  function buildBicycle(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'mamachari'; // mamachari | roadClassic | deliveryBike | kidsBike

    const root = HKP.createPropRoot(parent, opts, `prop_bike_${variant}`);
    const rollG = group(root, 0, 0, 0, 'bk_roll');
    const rearWG = group(rollG, 0, 0, 0, 'bk_rearWheel');
    const frontWG = group(rollG, 0, 0, 0, 'bk_frontWheel');
    const frameG = group(rollG, 0, 0, 0, 'bk_frame');
    const handleG = group(rollG, 0, 0, 0, 'bk_handlebar');
    const saddleG = group(rollG, 0, 0, 0, 'bk_saddle');
    const driveG = group(rollG, 0, 0, 0, 'bk_drivetrain');
    const basketG = group(rollG, 0, 0, 0, 'bk_basket');
    const rackG = group(rollG, 0, 0, 0, 'bk_rack');
    const trainWheels = [];

    const isMama = variant === 'mamachari';
    const isDeliv = variant === 'deliveryBike';
    const isKids = variant === 'kidsBike';
    const sc = isKids ? 0.72 : 1.0;

    const frameHex = isMama ? 0x3a6e64 : (isDeliv ? 0x2a3c4e : (isKids ? 0xd89e2e : 0xb83c2e));
    const frameMat = HKP.makeWeatheredMat(frameHex, { seed: 701, weathering, style: 'paint' });
    const chromeMat = HKP.makeWeatheredMat(0xb8c0c6, { seed: 702, weathering, style: 'metal', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x26282c, { seed: 703, weathering, style: 'rubber' });
    const leatherMat = HKP.makeWeatheredMat(0x5a3a26, { seed: 704, weathering, style: 'fabric' });
    const basketMat = HKP.makeWeatheredMat(0x7c848c, { seed: 705, weathering, style: 'metal', noSnow: true });

    const R = 0.31 * sc;
    const wb = 1.04 * sc; // 轴距
    const rx = -wb * 0.5, fx = wb * 0.5, wy = R + 0.025 * sc;
    const bbX = -0.06 * sc, bbY = wy - 0.04 * sc; // 五通
    const stX = -0.18 * sc, stY = wy + 0.44 * sc; // 座管顶
    const htX = fx - 0.14 * sc, htTopY = wy + 0.48 * sc, htBotY = wy + 0.33 * sc;

    // 1) 前后车轮 + 挡泥板
    const rw = buildSpokedWheel(rearWG, tireMat, chromeMat, R, 0.025 * sc, 12);
    rw.position.set(rx, wy, 0);
    const fw = buildSpokedWheel(frontWG, tireMat, chromeMat, R, 0.025 * sc, 12);
    fw.position.set(fx, wy, 0);

    // 挡泥板（前后半圆弧）
    const rFend = mesh(new T.TorusGeometry(R + 0.032 * sc, 0.016 * sc, 6, 16, Math.PI * 1.05), frameMat, rearWG, true, true);
    rFend.position.set(rx, wy, 0); rFend.rotation.z = Math.PI * 0.12;
    const fFend = mesh(new T.TorusGeometry(R + 0.032 * sc, 0.016 * sc, 6, 16, Math.PI * 0.82), frameMat, frontWG, true, true);
    fFend.position.set(fx, wy, 0); fFend.rotation.z = Math.PI * 0.25;

    // 2) 车架几何（按款区分低跨弯梁 vs 经典菱形 vs 加重双梁）
    const tubeR = (isDeliv ? 0.019 : 0.015) * sc;
    cylinder(frameG, frameMat, [bbX, bbY, 0], [stX, stY, 0], tubeR, 8); // 立管
    cylinder(frameG, frameMat, [htX, htBotY, 0], [htX, htTopY, 0], tubeR * 1.15, 8); // 头管
    // 后叉（上下叉双侧）
    for (const sz of [-0.045 * sc, 0.045 * sc]) {
      cylinder(frameG, frameMat, [bbX, bbY, sz * 0.4], [rx, wy, sz], tubeR * 0.72, 6);
      cylinder(frameG, frameMat, [stX, stY - 0.04 * sc, sz * 0.4], [rx, wy, sz], tubeR * 0.68, 6);
      // 前叉
      cylinder(frameG, frameMat, [htX, htBotY, sz * 0.4], [fx, wy, sz], tubeR * 0.75, 6);
    }
    if (isMama || isKids) {
      // 昭和买菜车/儿童车低跨弯梁
      curve(frameG, frameMat, [[htX, htBotY + 0.06 * sc, 0], [0.10 * sc, wy + 0.14 * sc, 0], [bbX, bbY + 0.04 * sc, 0]], tubeR * 1.05, 10, 8);
      if (isMama) {
        curve(frameG, frameMat, [[htX, htTopY - 0.04 * sc, 0], [0.12 * sc, wy + 0.24 * sc, 0], [stX + 0.04 * sc, wy + 0.16 * sc, 0]], tubeR * 0.78, 10, 6);
      }
    } else {
      // 菱形直梁 / 邮递加重双梁
      cylinder(frameG, frameMat, [stX, stY - 0.02 * sc, 0], [htX, htTopY - 0.02 * sc, 0], tubeR, 8);
      cylinder(frameG, frameMat, [bbX, bbY, 0], [htX, htBotY + 0.02 * sc, 0], tubeR * 1.08, 8);
      if (isDeliv) {
        cylinder(frameG, frameMat, [stX + 0.02 * sc, stY - 0.11 * sc, 0], [htX, htTopY - 0.10 * sc, 0], tubeR * 0.85, 8);
      }
    }
    // 侧撑脚架（落地稳固支撑）
    cylinder(frameG, chromeMat, [rx + 0.08 * sc, wy - 0.02 * sc, 0.04 * sc], [rx + 0.02 * sc, 0.01, 0.17 * sc], 0.009 * sc, 6);

    // 儿童车双侧辅助小轮
    if (isKids) {
      for (const tz of [-0.15, 0.15]) {
        cylinder(frameG, chromeMat, [rx, wy, tz * 0.3], [rx - 0.04, 0.085, tz], 0.008, 6);
        const tw = buildSpokedWheel(rearWG, tireMat, chromeMat, 0.075, 0.014, 6);
        tw.position.set(rx - 0.04, 0.085, tz);
        trainWheels.push(tw);
      }
    }

    // 3) 车把 + 握把 + 车铃
    const stemTopY = htTopY + 0.16 * sc;
    cylinder(handleG, chromeMat, [htX, htTopY, 0], [htX - 0.02 * sc, stemTopY, 0], 0.012 * sc, 8);
    if (isMama || isDeliv) {
      // 昭和后掠舒适弯把
      curve(handleG, chromeMat, [[htX - 0.10 * sc, stemTopY + 0.04 * sc, -0.24 * sc], [htX - 0.02 * sc, stemTopY + 0.02 * sc, -0.10 * sc], [htX - 0.02 * sc, stemTopY, 0], [htX - 0.02 * sc, stemTopY + 0.02 * sc, 0.10 * sc], [htX - 0.10 * sc, stemTopY + 0.04 * sc, 0.24 * sc]], 0.011 * sc, 12, 6);
      cylinder(handleG, tireMat, [htX - 0.07 * sc, stemTopY + 0.03 * sc, -0.18 * sc], [htX - 0.11 * sc, stemTopY + 0.042 * sc, -0.25 * sc], 0.016 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.07 * sc, stemTopY + 0.03 * sc, 0.18 * sc], [htX - 0.11 * sc, stemTopY + 0.042 * sc, 0.25 * sc], 0.016 * sc, 8);
    } else {
      cylinder(handleG, chromeMat, [htX - 0.02 * sc, stemTopY, -0.22 * sc], [htX - 0.02 * sc, stemTopY, 0.22 * sc], 0.011 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.02 * sc, stemTopY, -0.22 * sc], [htX - 0.02 * sc, stemTopY, -0.15 * sc], 0.015 * sc, 8);
      cylinder(handleG, tireMat, [htX - 0.02 * sc, stemTopY, 0.15 * sc], [htX - 0.02 * sc, stemTopY, 0.22 * sc], 0.015 * sc, 8);
    }
    ellipsoid(handleG, chromeMat, htX - 0.02 * sc, stemTopY + 0.028 * sc, 0.09 * sc, 0.022 * sc, 0.018 * sc, 0.022 * sc);

    // 4) 车座（配底部双镀铬减震弹簧 + 车头断电前车灯）
    cylinder(saddleG, chromeMat, [stX, stY, 0], [stX - 0.02 * sc, stY + 0.12 * sc, 0], 0.011 * sc, 8);
    rounded(saddleG, leatherMat, stX - 0.03 * sc, stY + 0.140 * sc, 0, 0.22 * sc, 0.046 * sc, 0.125 * sc, 0.018 * sc);
    for (const sz of [-0.036 * sc, 0.036 * sc]) {
      cylinder(saddleG, chromeMat, [stX - 0.07 * sc, stY + 0.095 * sc, sz], [stX - 0.07 * sc, stY + 0.125 * sc, sz], 0.011 * sc, 8);
    }
    // 断电老式镀铬前车灯（0 PointLight）+ 后挡泥板红色反光片
    const lampMat = HKP.makeWeatheredMat(0x9eaeb4, { seed: 706, weathering, style: 'glass', noSnow: true });
    const redReflMat = HKP.makeWeatheredMat(0xc42c24, { seed: 707, weathering: weathering * 0.5, style: 'plastic', noSnow: true });
    if (isMama || isDeliv) {
      const fLamp = cylinder(handleG, chromeMat, [htX + 0.04 * sc, htBotY - 0.02 * sc, 0], [htX + 0.10 * sc, htBotY - 0.02 * sc, 0], 0.026 * sc, 10);
      fLamp.rotation.z = Math.PI * 0.5;
      const fLens = mesh(new T.CircleGeometry(0.022 * sc, 10), lampMat, handleG, false, true);
      fLens.rotation.y = Math.PI * 0.5; fLens.position.set(htX + 0.102 * sc, htBotY - 0.02 * sc, 0);
    }
    box(rearWG, redReflMat, rx - (R + 0.042 * sc), wy + 0.06 * sc, 0, 0.014 * sc, 0.032 * sc, 0.022 * sc, false);

    // 5) 完整双侧牙盘曲柄 + 五通中轴 + 左右 180° 对称脚踏板 + 链罩（曲柄绕五通中轴随车轮真实联动旋转！）
    const bbAxle = cylinder(driveG, chromeMat, [bbX, bbY, -0.064 * sc], [bbX, bbY, 0.064 * sc], 0.011 * sc, 8);
    bbAxle.rotation.x = Math.PI * 0.5;
    if (isMama || isDeliv) {
      rounded(driveG, frameMat, (bbX + rx) * 0.5, wy - 0.015 * sc, 0.046 * sc, Math.abs(bbX - rx) + 0.10 * sc, 0.11 * sc, 0.022 * sc, 0.011 * sc);
    } else {
      cylinder(driveG, tireMat, [bbX, bbY + 0.068 * sc, 0.038 * sc], [rx, wy + 0.028 * sc, 0.038 * sc], 0.005 * sc, 6);
      cylinder(driveG, tireMat, [bbX, bbY - 0.068 * sc, 0.038 * sc], [rx, wy - 0.028 * sc, 0.038 * sc], 0.005 * sc, 6);
    }
    const crankG = group(driveG, bbX, bbY, 0, 'bk_crankPivot');
    const chainRing = cylinder(crankG, chromeMat, [0, 0, 0.032 * sc], [0, 0, 0.048 * sc], 0.078 * sc, 16);
    chainRing.rotation.x = Math.PI * 0.5;
    const rdx = 0.088 * sc, rdy = -0.112 * sc;
    cylinder(crankG, chromeMat, [0, 0, 0.062 * sc], [rdx, rdy, 0.062 * sc], 0.009 * sc, 8);
    const rSpindle = cylinder(crankG, chromeMat, [rdx, rdy, 0.056 * sc], [rdx, rdy, 0.125 * sc], 0.006 * sc, 6);
    rSpindle.rotation.x = Math.PI * 0.5;
    const rPedal = rounded(crankG, tireMat, rdx, rdy, 0.102 * sc, 0.082 * sc, 0.022 * sc, 0.066 * sc, 0.005 * sc);
    cylinder(crankG, chromeMat, [0, 0, -0.062 * sc], [-rdx, -rdy, -0.062 * sc], 0.009 * sc, 8);
    const lSpindle = cylinder(crankG, chromeMat, [-rdx, -rdy, -0.125 * sc], [-rdx, -rdy, -0.056 * sc], 0.006 * sc, 6);
    lSpindle.rotation.x = Math.PI * 0.5;
    const lPedal = rounded(crankG, tireMat, -rdx, -rdy, -0.102 * sc, 0.082 * sc, 0.022 * sc, 0.066 * sc, 0.005 * sc);

    // 6) 前铁丝车筐（mamachari & deliveryBike）
    if (isMama || isDeliv) {
      const bx = fx + 0.02 * sc, by = htTopY - 0.03 * sc;
      const bw = 0.24 * sc, bh = 0.22 * sc, bd = 0.30 * sc;
      // 铁丝网筐骨架（noSnow: true）
      for (const yOff of [-bh * 0.5, 0, bh * 0.5]) {
        box(basketG, basketMat, bx, by + yOff, -bd * 0.5, bw, 0.008, 0.008, false);
        box(basketG, basketMat, bx, by + yOff, bd * 0.5, bw, 0.008, 0.008, false);
        box(basketG, basketMat, bx - bw * 0.5, by + yOff, 0, 0.008, 0.008, bd, false);
        box(basketG, basketMat, bx + bw * 0.5, by + yOff, 0, 0.008, 0.008, bd, false);
      }
      for (let i = -3; i <= 3; i++) {
        box(basketG, basketMat, bx + bw * 0.5, by, i * (bd / 7), 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx - bw * 0.5, by, i * (bd / 7), 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx, by - bh * 0.5, i * (bd / 7), bw, 0.006, 0.006, false);
      }
      for (let i = -2; i <= 2; i++) {
        box(basketG, basketMat, bx + i * (bw / 5), by, bd * 0.5, 0.006, bh, 0.006, false);
        box(basketG, basketMat, bx + i * (bw / 5), by, -bd * 0.5, 0.006, bh, 0.006, false);
      }
      cylinder(basketG, chromeMat, [fx, wy, 0.03 * sc], [bx, by - bh * 0.5, 0.05 * sc], 0.007 * sc, 6);
      cylinder(basketG, chromeMat, [fx, wy, -0.03 * sc], [bx, by - bh * 0.5, -0.05 * sc], 0.007 * sc, 6);
    }

    // 7) 后货架（mamachari & deliveryBike）
    if (isMama || isDeliv) {
      const rW = isDeliv ? 0.24 : 0.16, rL = isDeliv ? 0.44 : 0.36;
      const ry = wy + R + 0.07 * sc;
      for (const rz of [-rW * 0.5, 0, rW * 0.5]) {
        cylinder(rackG, chromeMat, [rx - rL * 0.5, ry, rz], [rx + rL * 0.5, ry, rz], 0.008, 6);
      }
      for (const rxOff of [-rL * 0.5, 0, rL * 0.5]) {
        cylinder(rackG, chromeMat, [rx + rxOff, ry, -rW * 0.5], [rx + rxOff, ry, rW * 0.5], 0.008, 6);
      }
      for (const rz of [-rW * 0.45, rW * 0.45]) {
        cylinder(rackG, chromeMat, [rx, wy, rz * 0.5], [rx - rL * 0.35, ry, rz], 0.008, 6);
      }
    }

    // 真实推动与前后车轮 + 牙盘曲柄 + 辅助轮同步物理滚动（angle = -dist / R）
    const wheelOuterR = R + 0.025 * sc;
    const setBikeRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.25;
      rollG.position.x = dist;
      const wAng = -dist / wheelOuterR;
      rw.rotation.z = wAng;
      fw.rotation.z = wAng;
      const cAng = wAng * 0.48;
      crankG.rotation.z = cAng;
      rPedal.rotation.z = -cAng; // 脚踏板保持水平
      lPedal.rotation.z = -cAng;
      for (const tw of trainWheels) tw.rotation.z = -dist / 0.089;
    };
    const itRoll = { id: 'roll', label: '推动/车轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setBikeRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    // 显式精雕碰撞（v3.2 载具标杆：真实圆柱车轮 + 车架/车把/叉管胶囊 + 前车筐 5 面真中空薄壁，全部挂 rollG 同步滑动！）
    const bkCols = [
      // 前后车轮（轴向 3D 圆柱）
      HKP.colliderCylinder('wheel_rear',  [rx, wy, -0.036 * sc], [rx, wy, 0.036 * sc], R + 0.028 * sc, { node: rollG }),
      HKP.colliderCylinder('wheel_front', [fx, wy, -0.036 * sc], [fx, wy, 0.036 * sc], R + 0.028 * sc, { node: rollG }),
      // 车架主三角 / 前后叉 / 脚撑（3D 胶囊）
      HKP.colliderCapsule('seat_tube',   [bbX, bbY, 0], [stX - 0.02 * sc, stY + 0.12 * sc, 0], 0.022 * sc, { node: rollG }),
      HKP.colliderCapsule('head_stem',   [htX, htBotY, 0], [htX - 0.02 * sc, stemTopY, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('front_fork',  [htX, htBotY, 0], [fx, wy, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('chain_stay',  [bbX, bbY, 0], [rx, wy, 0], 0.026 * sc, { node: rollG }),
      HKP.colliderCapsule('seat_stay',   [stX, stY - 0.04 * sc, 0], [rx, wy, 0], 0.024 * sc, { node: rollG }),
      HKP.colliderCapsule('kickstand',   [rx + 0.08 * sc, wy - 0.02 * sc, 0.04 * sc], [rx + 0.02 * sc, 0.01, 0.17 * sc], 0.014 * sc, { node: rollG }),
      // 五通牙盘与脚踏圆柱
      HKP.colliderCylinder('drivetrain', [bbX, bbY, -0.115 * sc], [bbX, bbY, 0.115 * sc], 0.095 * sc, { node: rollG }),
      // 鞍座紧凑 OBB
      { id: 'saddle', kind: 'solid', shape: 'obb', node: rollG, box: [stX - 0.14 * sc, stX + 0.08 * sc, stY + 0.105 * sc, stY + 0.17 * sc, -0.068 * sc, 0.068 * sc] },
    ];
    if (isMama || isKids) {
      bkCols.push(HKP.colliderCapsule('down_tube_0', [htX, htBotY + 0.06 * sc, 0], [0.10 * sc, wy + 0.14 * sc, 0], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('down_tube_1', [0.10 * sc, wy + 0.14 * sc, 0], [bbX, bbY + 0.04 * sc, 0], 0.022 * sc, { node: rollG }));
      if (isMama) {
        bkCols.push(HKP.colliderCapsule('mid_tube_0', [htX, htTopY - 0.04 * sc, 0], [0.12 * sc, wy + 0.24 * sc, 0], 0.018 * sc, { node: rollG }));
        bkCols.push(HKP.colliderCapsule('mid_tube_1', [0.12 * sc, wy + 0.24 * sc, 0], [stX + 0.04 * sc, wy + 0.16 * sc, 0], 0.018 * sc, { node: rollG }));
      }
    } else {
      bkCols.push(HKP.colliderCapsule('top_tube',  [stX, stY - 0.02 * sc, 0], [htX, htTopY - 0.02 * sc, 0], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('down_tube', [bbX, bbY, 0], [htX, htBotY + 0.02 * sc, 0], 0.024 * sc, { node: rollG }));
    }
    if (isMama || isDeliv) {
      // 后掠弯把左右两段胶囊
      bkCols.push(HKP.colliderCapsule('handle_l', [htX - 0.02 * sc, stemTopY, 0], [htX - 0.11 * sc, stemTopY + 0.042 * sc, -0.25 * sc], 0.022 * sc, { node: rollG }));
      bkCols.push(HKP.colliderCapsule('handle_r', [htX - 0.02 * sc, stemTopY, 0], [htX - 0.11 * sc, stemTopY + 0.042 * sc,  0.25 * sc], 0.022 * sc, { node: rollG }));
      // 前铁丝车筐：真中空 5 面薄壁（底 + 四壁 hollow_wall，顶敞开！）
      const bx = fx + 0.02 * sc, by = htTopY - 0.03 * sc;
      const bw = 0.24 * sc, bh = 0.22 * sc, bd = 0.30 * sc;
      bkCols.push(...HKP.colliderHollowBox('front_basket', bx - bw * 0.5, bx + bw * 0.5, by - bh * 0.5, by + bh * 0.5, -bd * 0.5, bd * 0.5, { wallT: 0.018 * sc, node: rollG }));
      // 后货架薄板
      const rW = isDeliv ? 0.24 : 0.16, rL = isDeliv ? 0.44 : 0.36;
      const ry = wy + R + 0.07 * sc;
      bkCols.push({ id: 'rear_rack', kind: 'climbable', shape: 'obb', node: rollG, box: [rx - rL * 0.5, rx + rL * 0.5, ry - 0.015, ry + 0.015, -rW * 0.5, rW * 0.5] });
    } else {
      bkCols.push(HKP.colliderCapsule('handlebar', [htX - 0.02 * sc, stemTopY, -0.23 * sc], [htX - 0.02 * sc, stemTopY, 0.23 * sc], 0.020 * sc, { node: rollG }));
    }
    if (isKids) {
      for (const tz of [-0.15, 0.15]) {
        bkCols.push(HKP.colliderCylinder(tz < 0 ? 'train_wheel_l' : 'train_wheel_r', [rx - 0.04, 0.085, tz - 0.018], [rx - 0.04, 0.085, tz + 0.018], 0.090, { node: rollG }));
      }
    }
    root.userData.colliders = bkCols;
    HKP.snapToGround(root, 0);

    // [Class 94] 自行车通用物理内核（主世界/单区预览开箱即用：步行推动滚轮 + [Q] 侧踢翻倒 + [E] 扶正）
    const _bikeLabels = {
      mamachari: '昭和买菜车',
      roadClassic: '复古公路车',
      deliveryBike: '重型送货车',
      kidsBike: '儿童自行车',
    };
    const _bikeLabel = opts.name || _bikeLabels[variant] || '自行车';
    if (!opts.name) root.name = _bikeLabel;
    const _baseBikeY = root.position.y;
    const _bikePhys = {
      label: _bikeLabel,
      rollNode: rollG,
      halfW: 0.28 * sc,
      halfL: 0.85 * sc,
      mass: isDeliv ? 24 : (isKids ? 9.5 : 18.5),
      wheelR: R,
      canGrabHandle: false,
      canTip: true,
      vx: 0, vz: 0, vyaw: 0,
      tilt: 0, tiltVel: 0,
      tipped: false,
      grabbed: false,
      rightingAnim: null,
      get yaw() { return root.rotation.y || 0; },
      set yaw(v) { root.rotation.y = v; },
      applyImpulse(dirX, dirZ, strength = 1.6, hitWorldPt = null, isKickQ = false) {
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len, nz = dirZ / len;
        const yw = root.rotation.y || 0;
        const fx = Math.cos(yw), fz = -Math.sin(yw);
        const rx = -fz, rz = fx;
        const fwdDot = nx * fx + nz * fz;
        const latDot = nx * rx + nz * rz;
        if (this.tipped) {
          this.vx += nx * strength * 0.95;
          this.vz += nz * strength * 0.95;
          this.vyaw += latDot * strength * 0.65;
          return;
        }
        if (isKickQ) {
          // [Q] 侧推或重踢：沿车轮方向滚动，同时带侧向倾倒力矩
          this.vx += fx * fwdDot * strength * 0.85 + nx * strength * 0.35;
          this.vz += fz * fwdDot * strength * 0.85 + nz * strength * 0.35;
          const tipSign = Math.abs(latDot) > 0.15 ? Math.sign(latDot) : 1;
          this.tiltVel += tipSign * (2.6 + Math.abs(latDot) * 1.8);
          this.rightingAnim = null;
        } else {
          // 步行碰撞推动：各向异性轮轴滚动（顺轮轻滑，横推带阻尼）
          this.vx += fx * fwdDot * strength * 0.92 + rx * latDot * strength * 0.28;
          this.vz += fz * fwdDot * strength * 0.92 + rz * latDot * strength * 0.28;
          this.vyaw += latDot * fwdDot * strength * 0.45;
          if (Math.abs(latDot) * strength > 1.35) {
            this.tiltVel += Math.sign(latDot) * 1.6;
          }
        }
      },
      kick(dirX, dirZ, strength = 2.0) {
        this.applyImpulse(dirX, dirZ, strength, null, true);
      },
      rightUp() {
        if (!this.tipped && Math.abs(this.tilt) < 0.12) return;
        this.rightingAnim = { t: 0, dur: 0.42, startTilt: this.tilt };
        this.tiltVel = 0;
        this.tipped = false;
      },
      right() { this.rightUp(); },
      update(dt) {
        const stepDt = Math.min(0.05, Math.max(0.004, dt || 0.016));
        if (this.rightingAnim) {
          this.rightingAnim.t += stepDt;
          const u = Math.min(1, this.rightingAnim.t / this.rightingAnim.dur);
          const ease = 1 - Math.pow(1 - u, 3);
          this.tilt = this.rightingAnim.startTilt * (1 - ease);
          if (u >= 1) { this.tilt = 0; this.rightingAnim = null; }
        } else if (this.tipped || Math.abs(this.tilt) > 1e-3 || Math.abs(this.tiltVel) > 1e-3) {
          const maxTilt = 1.36;
          if (Math.abs(this.tilt) > 0.32 || Math.abs(this.tiltVel) > 1.1) {
            const sgn = Math.sign(this.tilt !== 0 ? this.tilt : this.tiltVel) || 1;
            this.tiltVel += sgn * 7.8 * stepDt;
            this.tilt += this.tiltVel * stepDt;
            if (Math.abs(this.tilt) >= maxTilt) {
              this.tilt = sgn * maxTilt;
              this.tiltVel = 0;
              this.tipped = true;
            }
          } else {
            this.tiltVel += (-this.tilt * 14.0 - this.tiltVel * 6.5) * stepDt;
            this.tilt += this.tiltVel * stepDt;
            if (Math.abs(this.tilt) < 0.004 && Math.abs(this.tiltVel) < 0.02) {
              this.tilt = 0; this.tiltVel = 0;
            }
          }
        }
        rollG.rotation.x = this.tilt;
        rollG.position.y = Math.sin(Math.abs(this.tilt)) * (0.14 * sc);

        const spdSq = this.vx * this.vx + this.vz * this.vz;
        if (spdSq > 1e-6 || Math.abs(this.vyaw) > 1e-5) {
          const yw = root.rotation.y || 0;
          const fx = Math.cos(yw), fz = -Math.sin(yw);
          const rx = -fz, rz = fx;
          let vFwd = this.vx * fx + this.vz * fz;
          let vLat = this.vx * rx + this.vz * rz;
          const prevX = root.position.x, prevZ = root.position.z;
          root.position.x += this.vx * stepDt;
          root.position.z += this.vz * stepDt;
          root.rotation.y = yw + this.vyaw * stepDt;
          // 静态场景边界防穿模（花坛/校门/墙体）
          const wr = window.__hkWorldRuntime || window.HikarizakaWorld;
          const phys3d = wr && wr.Physics3D;
          if (phys3d && typeof phys3d.resolveStaticCircle === 'function') {
            const ent = { x: root.position.x, z: root.position.z, y: root.position.y };
            const hitS = phys3d.resolveStaticCircle(ent, 0.52 * sc, root.position.y, 1.05 * sc);
            root.position.x = ent.x;
            root.position.z = ent.z;
            if (hitS && hitS.hit) {
              const vn = this.vx * hitS.nx + this.vz * hitS.nz;
              if (vn < 0) {
                this.vx -= hitS.nx * vn * 1.3;
                this.vz -= hitS.nz * vn * 1.3;
              }
            }
          }
          if (phys3d && typeof phys3d.getFloorHeight === 'function') {
            const gy = phys3d.getFloorHeight(root.position.x, root.position.z, root.position.y + 0.25, true);
            if (Number.isFinite(gy) && Math.abs(gy - root.position.y) < 0.65) {
              root.position.y = gy;
            }
          } else {
            root.position.y = _baseBikeY;
          }
          const movedFwd = (root.position.x - prevX) * fx + (root.position.z - prevZ) * fz;
          if (!this.tipped && Math.abs(movedFwd) > 1e-5 && R > 0.05) {
            const dAng = -movedFwd / R;
            rearWG.rotation.z += dAng;
            frontWG.rotation.z += dAng;
          }
          if (this.tipped) {
            const dAll = Math.exp(-5.5 * stepDt);
            this.vx *= dAll; this.vz *= dAll;
          } else {
            vFwd *= Math.exp(-2.4 * stepDt);
            vLat *= Math.exp(-11.0 * stepDt);
            this.vx = fx * vFwd + rx * vLat;
            this.vz = fz * vFwd + rz * vLat;
          }
          this.vyaw *= Math.exp(-6.5 * stepDt);
          if (Math.hypot(this.vx, this.vz) < 0.008) { this.vx = 0; this.vz = 0; }
          if (Math.abs(this.vyaw) < 0.008) this.vyaw = 0;
        }
      },
    };
    root.userData.__vehiclePhysics = _bikePhys;
    root.userData.__hkDynamicBody = true;

    return HKP.finalizeProp(root, { rearWheel: rearWG, frontWheel: frontWG, frame: frameG, handlebar: handleG, saddle: saddleG, drivetrain: driveG, basket: basketG, rack: rackG }, 'vehicles_mobility/bicycle', seed, weathering);
  }


  // ==================== 3. 超市手推车与提篮（shoppingCart · 重构标准悬臂梯形车架 + 下层置物架 + 真实脚轮叉架） ====================
  function buildShoppingCart(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'cartStandard'; // cartStandard | handBasket | basketStack

    const root = HKP.createPropRoot(parent, opts, `prop_cart_${variant}`);
    const rollG = group(root, 0, 0, 0, 'sc_roll');
    const frameG = group(rollG, 0, 0, 0, 'sc_frame');
    const wheelsG = group(rollG, 0, 0, 0, 'sc_wheels');
    const basketG = group(rollG, 0, 0, 0, 'sc_basket');
    const childG = group(rollG, 0, 0, 0, 'sc_childSeat');
    const handleG = group(rollG, 0, 0, 0, 'sc_handle');

    const chromeMat = HKP.makeWeatheredMat(0xc0c8ce, { seed: 721, weathering, style: 'metal', noSnow: true });
    const redPlasMat = HKP.makeWeatheredMat(0xc43c2c, { seed: 722, weathering, style: 'plastic' });
    const greenPlasMat = HKP.makeWeatheredMat(0x2e6e54, { seed: 723, weathering, style: 'plastic', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x26282c, { seed: 724, weathering, style: 'rubber' });

    const buildOneBasket = (target, hTarget, ty) => {
      const bg = group(target, 0, ty, 0);
      const W = 0.44, D = 0.30, H = 0.22;
      rounded(bg, greenPlasMat, 0, 0.012, 0, W - 0.04, 0.018, D - 0.04, 0.005);
      box(bg, greenPlasMat, 0, H, -D * 0.5, W, 0.022, 0.018, true);
      box(bg, greenPlasMat, 0, H, D * 0.5, W, 0.022, 0.018, true);
      box(bg, greenPlasMat, -W * 0.5, H, 0, 0.018, 0.022, D, true);
      box(bg, greenPlasMat, W * 0.5, H, 0, 0.018, 0.022, D, true);
      box(bg, greenPlasMat, 0, H * 0.5, -D * 0.48, W - 0.02, 0.012, 0.010, false);
      box(bg, greenPlasMat, 0, H * 0.5, D * 0.48, W - 0.02, 0.012, 0.010, false);
      for (let i = -4; i <= 4; i++) {
        box(bg, greenPlasMat, i * 0.048, H * 0.5, -D * 0.48, 0.010, H - 0.02, 0.010, false);
        box(bg, greenPlasMat, i * 0.048, H * 0.5, D * 0.48, 0.010, H - 0.02, 0.010, false);
      }
      for (let i = -2; i <= 2; i++) {
        box(bg, greenPlasMat, -W * 0.48, H * 0.5, i * 0.056, 0.010, H - 0.02, 0.010, false);
        box(bg, greenPlasMat, W * 0.48, H * 0.5, i * 0.056, 0.010, H - 0.02, 0.010, false);
      }
      const hMat = HKP.makeWeatheredMat(0xd4d2c8, { seed: 725, weathering, style: 'plastic', noSnow: true });
      for (const sgn of [-1, 1]) {
        curve(hTarget, hMat, [[-0.14, ty + H, sgn * D * 0.48], [-0.12, ty + H + 0.02, sgn * (D * 0.48 - 0.05)], [0.12, ty + H + 0.02, sgn * (D * 0.48 - 0.05)], [0.14, ty + H, sgn * D * 0.48]], 0.008, 8, 5);
      }
    };

    if (variant === 'handBasket') {
      buildOneBasket(basketG, handleG, 0);
      // 显式精雕碰撞（v3.2 开口容器标杆）：5 面真中空薄壁（底板 + 四壁 hollow_wall），顶部完全敞开！
      root.userData.colliders = [
        ...HKP.colliderHollowBox('hand_basket', -0.225, 0.225, 0.0, 0.232, -0.155, 0.155, { wallT: 0.020, bottomT: 0.022, node: rollG }),
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { basket: basketG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
    } else if (variant === 'basketStack') {
      for (let i = 0; i < 5; i++) buildOneBasket(basketG, handleG, i * 0.058);
      // 显式精雕碰撞（v3.2）：底层 4 只叠压实心基底 + 顶层第 5 只篮保留真中空开口！
      root.userData.colliders = [
        { id: 'stack_base', kind: 'solid', shape: 'obb', node: rollG, box: [-0.225, 0.225, 0.0, 0.245, -0.155, 0.155] },
        ...HKP.colliderHollowBox('stack_top', -0.225, 0.225, 0.235, 0.464, -0.155, 0.155, { wallT: 0.020, hasBottom: false, node: rollG }),
      ];
      HKP.snapToGround(root, 0);
      return HKP.finalizeProp(root, { basket: basketG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
    }

    // cartStandard（重构真实超市手推车结构：前窄后宽梯形悬臂底盘 + 真实脚轮叉架 + 下层重物网架 + 前斜缩梯形金属网篮 + 完整儿童座椅）
    const baseY = 0.135;
    const xRear = -0.42, xFront = 0.40;
    const wRear = 0.255, wFront = 0.210; // 前窄后宽可嵌套真实比例

    // 1) 4 个真实万向脚轮总成（顶安装板 + 双侧叉脚 + 轮轴 + 橡胶轮 + 银轮心）
    const casters = [
      [xRear + 0.02, -wRear], [xRear + 0.02, wRear],
      [xFront - 0.02, -wFront], [xFront - 0.02, wFront]
    ];
    const scWheelPivots = [];
    for (const [wx, wz] of casters) {
      box(wheelsG, chromeMat, wx, baseY - 0.012, wz, 0.044, 0.008, 0.044, false); // 安装板
      for (const fz of [-0.016, 0.016]) {
        cylinder(wheelsG, chromeMat, [wx, baseY - 0.016, wz + fz], [wx - 0.015, 0.052, wz + fz], 0.005, 6);
      }
      const ax = cylinder(wheelsG, chromeMat, [wx - 0.015, 0.052, wz - 0.020], [wx - 0.015, 0.052, wz + 0.020], 0.006, 6);
      ax.rotation.x = Math.PI * 0.5;
      const wPiv = group(wheelsG, wx - 0.015, 0.052, wz);
      const wh = cylinder(wPiv, tireMat, [0, 0, -0.012], [0, 0, 0.012], 0.052, 14);
      wh.rotation.x = Math.PI * 0.5;
      const hub = cylinder(wPiv, chromeMat, [0, 0, -0.014], [0, 0, 0.014], 0.022, 10);
      hub.rotation.x = Math.PI * 0.5;
      // 轮辐标记条，转动时视觉清晰可辨
      box(wPiv, chromeMat, 0, 0, 0, 0.072, 0.007, 0.026, false);
      scWheelPivots.push(wPiv);
    }

    // 2) 真实超市车 A 型/悬臂弯管车架 + 下层大宗商品置物网架
    for (const sgn of [-1, 1]) {
      const zr = sgn * wRear, zf = sgn * wFront;
      // 底层水平底盘主纵管（前窄后宽）
      cylinder(frameG, chromeMat, [xRear, baseY, zr], [xFront, baseY, zf], 0.013, 8);
      // 经典后斜主立管（从后轮底盘斜向上延伸至推手，形成真车优雅后倾角）
      cylinder(frameG, chromeMat, [xRear, baseY, zr], [xRear - 0.07, 0.96, zr], 0.014, 8);
      // 经典斜撑承重管（从底盘中前部斜向上稳固托住车篮中前底梁！形成稳定三角结构）
      cylinder(frameG, chromeMat, [xRear + 0.14, baseY, zr * 0.95], [xFront - 0.14, 0.52, zf * 1.04], 0.013, 8);
      // 车篮底部托梁（连接后斜立管与前斜撑顶，完全托实车篮底部）
      cylinder(frameG, chromeMat, [xRear - 0.035, 0.50, zr], [xFront + 0.02, 0.54, zf], 0.012, 8);
    }
    // 底盘前横管 + 后横管 + 下层置物钢丝网架
    cylinder(frameG, chromeMat, [xFront, baseY, -wFront], [xFront, baseY, wFront], 0.013, 8);
    cylinder(frameG, chromeMat, [xRear + 0.04, baseY, -wRear], [xRear + 0.04, baseY, wRear], 0.011, 8);
    for (let i = -3; i <= 3; i++) {
      const t = i / 3;
      cylinder(frameG, chromeMat, [xRear + 0.06, baseY + 0.010, t * (wRear - 0.03)], [xFront - 0.02, baseY + 0.010, t * (wFront - 0.03)], 0.004, 5);
    }
    for (let i = 0; i <= 5; i++) {
      const f = i / 5;
      const gx = xRear + 0.08 + f * (xFront - xRear - 0.12);
      const gw = wRear + f * (wFront - wRear) - 0.02;
      cylinder(frameG, chromeMat, [gx, baseY + 0.010, -gw], [gx, baseY + 0.010, gw], 0.004, 5);
    }

    // 3) 经典向后弯曲镀铬扶手支臂 + 齐平圆润红色人体工学握把（彻底告别生硬黑方块！）
    const hX = xRear - 0.145, hY = 0.985;
    for (const sgn of [-1, 1]) {
      const zr = sgn * wRear;
      // 从后斜立管顶端平滑向后上方弯折延伸到推手两端
      curve(handleG, chromeMat, [
        [xRear - 0.068, 0.92, zr],
        [xRear - 0.095, 0.975, zr],
        [hX, hY, zr]
      ], 0.014, 8, 8);
      // 齐平小巧的圆柱端头护帽
      const cap = cylinder(handleG, tireMat, [hX, hY, zr - sgn * 0.006], [hX, hY, zr + sgn * 0.018], 0.019, 12);
      cap.rotation.x = Math.PI * 0.5;
    }
    cylinder(handleG, redPlasMat, [hX, hY, -wRear + 0.006], [hX, hY, wRear - 0.006], 0.019, 14);

    // 4) 前窄后宽、前矮后高的真实梯形金属丝车篮（焊接在托梁之上，严丝合缝）
    const bx0 = xRear - 0.035, bx1 = xFront + 0.04;
    const byBot0 = 0.50, byBot1 = 0.54;
    const byTop0 = 0.90, byTop1 = 0.84;
    const bwBot0 = wRear, bwBot1 = wFront;
    const bwTop0 = wRear + 0.02, bwTop1 = wFront + 0.015;

    const ptOnWall = (u, v, sgn) => {
      const x = bx0 + u * (bx1 - bx0);
      const yBot = byBot0 + u * (byBot1 - byBot0);
      const yTop = byTop0 + u * (byTop1 - byTop0);
      const y = yBot + v * (yTop - yBot);
      const wBot = bwBot0 + u * (bwBot1 - bwBot0);
      const wTop = bwTop0 + u * (bwTop1 - bwTop0);
      const z = sgn * (wBot + v * (wTop - wBot));
      return [x, y, z];
    };
    // 左右侧网水平丝（4 根）+ 前后封口水平丝
    for (const v of [0, 0.33, 0.66, 1.0]) {
      const rad = v === 1.0 ? 0.007 : 0.004;
      for (const sgn of [-1, 1]) {
        cylinder(basketG, chromeMat, ptOnWall(0, v, sgn), ptOnWall(1, v, sgn), rad, 6);
      }
      cylinder(basketG, chromeMat, ptOnWall(1, v, -1), ptOnWall(1, v, 1), rad, 6); // 前壁横丝
      cylinder(basketG, chromeMat, ptOnWall(0, v, -1), ptOnWall(0, v, 1), rad, 6); // 后壁横丝
    }
    // 左右侧网竖向丝（10 根）+ 篮底横向丝
    for (let i = 0; i <= 9; i++) {
      const u = i / 9;
      for (const sgn of [-1, 1]) {
        cylinder(basketG, chromeMat, ptOnWall(u, 0, sgn), ptOnWall(u, 1, sgn), 0.0038, 5);
      }
      cylinder(basketG, chromeMat, ptOnWall(u, 0, -1), ptOnWall(u, 0, 1), 0.004, 5);
    }
    // 前壁竖丝 + 篮底纵向丝
    for (let i = -3; i <= 3; i++) {
      const f = i / 3;
      const pFrontB = [bx1, byBot1, f * bwBot1], pFrontT = [bx1, byTop1, f * bwTop1];
      const pBackB = [bx0, byBot0, f * bwBot0];
      cylinder(basketG, chromeMat, pFrontB, pFrontT, 0.0038, 5);
      cylinder(basketG, chromeMat, pBackB, pFrontB, 0.004, 5);
    }
    // 前上两角红色防撞护角
    for (const sgn of [-1, 1]) {
      const p = ptOnWall(1, 1, sgn);
      rounded(basketG, redPlasMat, p[0], p[1], p[2], 0.040, 0.036, 0.036, 0.008);
    }

    // 5) 完整折叠式红色儿童座椅：贯通两侧篮壁的镀铬铰链横轴 + 侧边承重支撑条 + 坐垫板 + 靠背板（彻底 0 悬空！）
    const seatW = wRear * 2.02;
    // 坐垫下方贯通篮壁的左右承重钢丝横杆（牢牢焊在左右篮壁上！）
    cylinder(childG, chromeMat, [bx0 + 0.02, 0.68, -wRear - 0.006], [bx0 + 0.02, 0.68, wRear + 0.006], 0.006, 8);
    cylinder(childG, chromeMat, [bx0 + 0.19, 0.68, -wRear - 0.006], [bx0 + 0.19, 0.68, wRear + 0.006], 0.006, 8);
    // 靠背顶部贯通篮壁的铰链转轴横杆
    cylinder(childG, chromeMat, [bx0 + 0.165, 0.88, -wRear - 0.014], [bx0 + 0.165, 0.88, wRear + 0.014], 0.006, 8);
    // 左右侧折叠连杆（连接靠背与坐垫两端）
    for (const sgn of [-1, 1]) {
      cylinder(childG, chromeMat, [bx0 + 0.19, 0.68, sgn * (wRear - 0.012)], [bx0 + 0.165, 0.88, sgn * (wRear - 0.005)], 0.005, 6);
    }
    rounded(childG, redPlasMat, bx0 + 0.105, 0.692, 0, 0.19, 0.018, seatW - 0.02, 0.005);
    const backFlap = rounded(childG, redPlasMat, bx0 + 0.178, 0.788, 0, 0.018, 0.20, seatW - 0.02, 0.005);
    backFlap.rotation.z = 0.12;

    // 真实推动与 4 脚轮同步物理滚动（angle = -dist / 0.052）
    const setCartRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.15;
      rollG.position.x = dist;
      const wAng = -dist / 0.052;
      for (const wp of scWheelPivots) wp.rotation.z = wAng;
    };
    const itRoll = { id: 'roll', label: '推动/脚轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setCartRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    // 显式精雕碰撞（v3.2 超市手推车标杆）：4 独立脚轮圆柱 + 底层置物板 + 斜撑/后立柱/推把胶囊 + 梯形 5 面真中空金属车篮！
    const scCols = [
      // 下层置物钢丝网架薄板（不把脚轮间空档封成厚砖！）
      { id: 'lower_tray', kind: 'climbable', shape: 'obb', node: rollG, box: [xRear, xFront + 0.01, baseY - 0.015, baseY + 0.022, -wRear, wRear] },
      // 顶部红色推把横杆
      HKP.colliderCapsule('push_handle', [hX, hY, -wRear - 0.015], [hX, hY, wRear + 0.015], 0.022, { node: rollG }),
      // 折叠儿童座椅坐垫与靠背薄板
      { id: 'child_seat', kind: 'solid', shape: 'obb', node: rollG, box: [bx0 + 0.01, bx0 + 0.20, 0.678, 0.706, -wRear, wRear] },
      { id: 'child_back', kind: 'solid', shape: 'obb', node: rollG, center: [bx0 + 0.178, 0.788, 0], size: [0.024, 0.20, seatW - 0.02], rot: [0, 0, 0.12] },
    ];
    // 4 个独立万向脚轮圆柱
    casters.forEach(([wx, wz], idx) => {
      scCols.push(HKP.colliderCylinder(`caster_${idx}`, [wx - 0.015, 0.052, wz - 0.022], [wx - 0.015, 0.052, wz + 0.022], 0.056, { node: rollG }));
    });
    // 左右后斜立管 + 承重斜撑管 + 弯折扶手支臂（全部 3D 胶囊，零漏包！）
    for (const sgn of [-1, 1]) {
      const tag = sgn < 0 ? 'l' : 'r';
      const zr = sgn * wRear, zf = sgn * wFront;
      scCols.push(HKP.colliderCapsule(`rear_post_${tag}`,  [xRear, baseY, zr], [xRear - 0.07, 0.96, zr], 0.018, { node: rollG }));
      scCols.push(HKP.colliderCapsule(`diag_strut_${tag}`, [xRear + 0.14, baseY, zr * 0.95], [xFront - 0.14, 0.52, zf * 1.04], 0.017, { node: rollG }));
      scCols.push(HKP.colliderCapsule(`handle_arm_${tag}`, [xRear - 0.068, 0.92, zr], [hX, hY, zr], 0.018, { node: rollG }));
    }
    // 梯形金属网篮：底板 + 前/后/左/右 4 面真中空斜壁 OBB（完全敞开，可放物品！）
    const bQuad = (id, a, b, c, d, kind = 'hollow_wall') => {
      const q = HKP.colliderQuadObb(id, a, b, c, d, 0.022, { kind, node: rollG });
      if (q) scCols.push(q);
    };
    bQuad('basket_bottom', ptOnWall(0, 0, -1), ptOnWall(1, 0, -1), ptOnWall(0, 0, 1), ptOnWall(1, 0, 1), 'solid');
    bQuad('basket_wall_l', ptOnWall(0, 0, -1), ptOnWall(1, 0, -1), ptOnWall(0, 1, -1), ptOnWall(1, 1, -1));
    bQuad('basket_wall_r', ptOnWall(0, 0,  1), ptOnWall(1, 0,  1), ptOnWall(0, 1,  1), ptOnWall(1, 1,  1));
    bQuad('basket_wall_f', ptOnWall(1, 0, -1), ptOnWall(1, 0,  1), ptOnWall(1, 1, -1), ptOnWall(1, 1,  1));
    bQuad('basket_wall_b', ptOnWall(0, 0, -1), ptOnWall(0, 0,  1), ptOnWall(0, 1, -1), ptOnWall(0, 1,  1));
    root.userData.colliders = scCols;

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { frame: frameG, wheels: wheelsG, basket: basketG, childSeat: childG, handle: handleG }, 'vehicles_mobility/shoppingCart', seed, weathering);
  }

  // ==================== 4. 杂货/工地手推车（handTruck · 3 款全面推翻重构 · 0 悬空 · 真凹斗 · 真焊缝结构） ====================
  function buildHandTruck(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'flatCart'; // flatCart | sackTruck | wheelbarrow

    const root = HKP.createPropRoot(parent, opts, `prop_handtruck_${variant}`);
    const rollG = group(root, 0, 0, 0, 'ht_roll');
    const frameG = group(rollG, 0, 0, 0, 'ht_frame');
    const bedG = group(rollG, 0, 0, 0, 'ht_bed');
    const wheelsG = group(rollG, 0, 0, 0, 'ht_wheels');
    const handleG = group(rollG, 0, 0, 0, 'ht_handle');
    const htWheelPivots = [];
    let htWheelRadius = 0.054;

    const blueMat = HKP.makeWeatheredMat(0x2d6898, { seed: 731, weathering, style: 'plastic' });
    const blueDarkMat = HKP.makeWeatheredMat(0x214e74, { seed: 738, weathering, style: 'plastic' });
    const redMat = HKP.makeWeatheredMat(0xc03a2a, { seed: 732, weathering, style: 'paint' });
    const steelMat = HKP.makeWeatheredMat(0xa6aeb4, { seed: 733, weathering, style: 'metal', noSnow: true });
    const darkMetalMat = HKP.makeWeatheredMat(0x363a40, { seed: 737, weathering, style: 'metal', noSnow: true });
    const tireMat = HKP.makeWeatheredMat(0x222428, { seed: 734, weathering, style: 'rubber' });

    if (variant === 'flatCart') {
      // 1) 日式蓝色折把平板手推车（台車）：防滑纹面板 + 全包围橡胶防撞裙边 + 底盘纵梁 + 4 真实脚轮叉架 + 严密焊接折把
      const L = 0.86, W = 0.54, deckY = 0.145;
      // 主承重蓝色面板 + 黑色四边防撞橡胶护边（上下错开不共面！）
      rounded(bedG, blueMat, 0, deckY + 0.008, 0, L - 0.02, 0.036, W - 0.02, 0.010);
      rounded(frameG, tireMat, 0, deckY - 0.004, 0, L + 0.016, 0.024, W + 0.016, 0.012);
      // 面板顶部 6 条凸起防滑胶条
      for (let i = -2; i <= 2; i++) {
        box(bedG, blueDarkMat, i * 0.14, deckY + 0.028, 0, 0.035, 0.005, W - 0.10, false);
      }
      // 底部双钢纵梁 + 4 个真实脚轮叉架总成
      for (const wz of [-0.19, 0.19]) {
        box(frameG, darkMetalMat, 0, deckY - 0.024, wz, L - 0.16, 0.018, 0.044, false);
      }
      for (const wx of [-0.30, 0.30]) {
        for (const wz of [-0.19, 0.19]) {
          box(wheelsG, steelMat, wx, deckY - 0.036, wz, 0.064, 0.010, 0.056, false); // 安装底板
          for (const fz of [-0.020, 0.020]) {
            cylinder(wheelsG, steelMat, [wx, deckY - 0.040, wz + fz], [wx - 0.012, 0.054, wz + fz], 0.006, 6);
          }
          const ax = cylinder(wheelsG, steelMat, [wx - 0.012, 0.054, wz - 0.025], [wx - 0.012, 0.054, wz + 0.025], 0.007, 8);
          ax.rotation.x = Math.PI * 0.5;
          const wPiv = group(wheelsG, wx - 0.012, 0.054, wz);
          const wh = cylinder(wPiv, tireMat, [0, 0, -0.015], [0, 0, 0.015], 0.054, 16);
          wh.rotation.x = Math.PI * 0.5;
          const hub = cylinder(wPiv, steelMat, [0, 0, -0.017], [0, 0, 0.017], 0.022, 10);
          hub.rotation.x = Math.PI * 0.5;
          box(wPiv, steelMat, 0, 0, 0, 0.076, 0.008, 0.032, false);
          htWheelPivots.push(wPiv);
          htWheelRadius = 0.054;
        }
      }
      // 严密连接的可折叠镀铬推手（左右铰链座 + 直立主杆 + 顶部圆角弯把 + 2 根严密插入主杆的横撑，0 悬空缝隙！）
      const hx = -0.37, hz = 0.215;
      for (const sgn of [-1, 1]) {
        rounded(frameG, darkMetalMat, hx, deckY + 0.036, sgn * hz, 0.056, 0.044, 0.040, 0.006); // 折叠铰链底座
        cylinder(handleG, steelMat, [hx, deckY + 0.040, sgn * hz], [hx, 0.84, sgn * hz], 0.015, 10); // 竖直主立管
        // 顶部 90° 弯角过渡球
        const corner = mesh(new T.SphereGeometry(0.0155, 10, 8), steelMat, handleG, true, true);
        corner.position.set(hx, 0.84, sgn * hz);
      }
      // 顶部横握把 + 黑色防滑泡棉握套
      cylinder(handleG, steelMat, [hx, 0.84, -hz], [hx, 0.84, hz], 0.015, 10);
      cylinder(handleG, tireMat, [hx, 0.84, -hz + 0.045], [hx, 0.84, hz - 0.045], 0.019, 10);
      // 两根横向加强杆（端点严格深入左右主立管中心 ±hz，彻底消除图 3 悬空缝隙！）
      cylinder(handleG, steelMat, [hx, 0.60, -hz], [hx, 0.60, hz], 0.011, 8);
      cylinder(handleG, steelMat, [hx, 0.34, -hz], [hx, 0.34, hz], 0.011, 8);
      // 脚踩解锁横踏杆（紧贴铰链座之间）
      cylinder(handleG, darkMetalMat, [hx - 0.028, deckY + 0.046, -hz], [hx - 0.028, deckY + 0.046, hz], 0.009, 8);

    } else if (variant === 'sackTruck') {
      // 2) L 型立式搬运拉货车（二輪運搬車）：无缝焊接 L 车架 + 前三角焊板 + 后置护轮弧架（彻底不穿前耳板）+ 贯通中筋 + 双充气钢圈轮
      const halfW = 0.19;
      for (const sgn of [-1, 1]) {
        const sz = sgn * halfW;
        // 左右主立管（从铲板顶面直通顶部）
        cylinder(frameG, redMat, [0, 0.018, sz], [0, 1.10, sz], 0.016, 10);
        // 顶部向后优雅弯曲的 P 型手柄 + 黑色防滑握把
        curve(handleG, redMat, [[0, 1.08, sz], [-0.03, 1.16, sz], [-0.11, 1.18, sz], [-0.18, 1.14, sz]], 0.016, 10, 8);
        cylinder(handleG, tireMat, [-0.11, 1.18, sz], [-0.185, 1.138, sz], 0.020, 10);
        // 前侧铲板三角加强耳板（仅位于 x > 0 前侧，与铲板及立管紧密焊合）
        const gusShape = new T.Shape();
        gusShape.moveTo(0.008, 0.020);
        gusShape.lineTo(0.088, 0.020);
        gusShape.lineTo(0.008, 0.115);
        gusShape.closePath();
        const gusGeo = new T.ExtrudeGeometry(gusShape, { depth: 0.010, bevelEnabled: false });
        gusGeo.translate(0, 0, -0.005);
        const gusM = mesh(gusGeo, redMat, frameG, true, true);
        gusM.position.set(0, 0, sz);
        // 后侧轮轴焊接支架（仅位于 x < 0 后侧）
        box(frameG, redMat, -0.048, 0.115, sz, 0.092, 0.044, 0.014, false);
        // 后置弧形护轮管（从主立管后侧 x=-0.012 起弧，绕轮顶至轮轴后方，绝不穿入前侧耳板！）
        curve(frameG, redMat, [
          [-0.010, 0.255, sz],
          [-0.085, 0.250, sz],
          [-0.152, 0.205, sz],
          [-0.165, 0.135, sz],
          [-0.095, 0.115, sz],
        ], 0.011, 12, 8);
      }
      // 4 根横向承重肋条 + 底部焊缝横梁 + 贯通到底的中央竖向加强筋（彻底焊死到铲板，0 悬空！）
      for (const hy of [0.24, 0.48, 0.72, 0.96]) {
        cylinder(frameG, redMat, [0, hy, -halfW], [0, hy, halfW], 0.012, 8);
      }
      cylinder(frameG, redMat, [0, 0.028, -halfW], [0, 0.028, halfW], 0.013, 8);
      box(frameG, redMat, 0.008, 0.49, 0, 0.012, 0.94, 0.034, false);
      // 底部厚钢承重铲板（后缘精确包住主立管底部，0 悬空分离！）
      rounded(bedG, redMat, 0.135, 0.014, 0, 0.30, 0.016, 0.42, 0.004);
      // 实心钢轴 + 2 个带红钢圈与银轮毂的充气大轮
      const axle = cylinder(wheelsG, steelMat, [-0.085, 0.115, -0.275], [-0.085, 0.115, 0.275], 0.012, 10);
      axle.rotation.x = Math.PI * 0.5;
      htWheelRadius = 0.115;
      for (const sgn of [-1, 1]) {
        const wz = sgn * 0.24;
        const wPiv = group(wheelsG, -0.085, 0.115, wz);
        torus(wPiv, tireMat, 0, 0, 0, 0.082, 0.033, 18);
        const rim = cylinder(wPiv, redMat, [0, 0, -0.022], [0, 0, 0.022], 0.062, 14);
        rim.rotation.x = Math.PI * 0.5;
        const hub = cylinder(wPiv, steelMat, [0, 0, -0.028], [0, 0, 0.028], 0.022, 10);
        hub.rotation.x = Math.PI * 0.5;
        for (let b = 0; b < 4; b++) {
          const ba = (b / 4) * TAU;
          box(wPiv, steelMat, Math.cos(ba) * 0.042, Math.sin(ba) * 0.042, 0, 0.012, 0.012, 0.050, false);
        }
        htWheelPivots.push(wPiv);
      }

    } else {
      // 3) wheelbarrow（独轮铁斗工地推车 / 一輪車）：真凹陷空心梯形铁皮斗 + 卷边斗唇 + 连续钢管车架前环抱轮叉 + 后双撑脚！
      const tubMat = HKP.makeWeatheredMat(0x5a6870, { seed: 736, weathering, style: 'metal', side: T.DoubleSide });
      const tubRimMat = HKP.makeWeatheredMat(0x465258, { seed: 739, weathering, style: 'metal' });
      const tubY0 = 0.36, tubY1 = 0.62;
      // 单网格严密无缝双壁厚空心梯形铁皮斗（8 个精确顶点构建外腔 + 内腔 + 顶唇，彻底 0 缝隙、0 棱角伸出！）
      const buildWatertightTubGeo = (bX0, bX1, bZ, tX0, tX1, tZ, y0, y1, wallT) => {
        const pos = [];
        const addQuad = (a, b, c, d) => {
          pos.push(...a, ...b, ...c, ...a, ...c, ...d);
        };
        // 外壁 8 顶点（0-3 底面逆时针，4-7 顶面逆时针）
        const O = [
          [bX0, y0, -bZ], [bX1, y0, -bZ], [bX1, y0,  bZ], [bX0, y0,  bZ],
          [tX0, y1, -tZ], [tX1, y1, -tZ], [tX1, y1,  tZ], [tX0, y1,  tZ],
        ];
        // 内壁 8 顶点（向内缩进 wallT，底面抬高 wallT）
        const I = [
          [bX0 + wallT, y0 + wallT, -(bZ - wallT)], [bX1 - wallT, y0 + wallT, -(bZ - wallT)],
          [bX1 - wallT, y0 + wallT,  (bZ - wallT)], [bX0 + wallT, y0 + wallT,  (bZ - wallT)],
          [tX0 + wallT, y1, -(tZ - wallT)], [tX1 - wallT, y1, -(tZ - wallT)],
          [tX1 - wallT, y1,  (tZ - wallT)], [tX0 + wallT, y1,  (tZ - wallT)],
        ];
        // 外底面 + 4 外侧面
        addQuad(O[0], O[1], O[2], O[3]);
        addQuad(O[0], O[4], O[5], O[1]); // -Z 侧
        addQuad(O[1], O[5], O[6], O[2]); // +X 前斜嘴
        addQuad(O[2], O[6], O[7], O[3]); // +Z 侧
        addQuad(O[3], O[7], O[4], O[0]); // -X 后背
        // 内底面 + 4 内侧面（法线朝内腔）
        addQuad(I[0], I[3], I[2], I[1]);
        addQuad(I[0], I[1], I[5], I[4]);
        addQuad(I[1], I[2], I[6], I[5]);
        addQuad(I[2], I[3], I[7], I[6]);
        addQuad(I[3], I[0], I[4], I[7]);
        // 顶部 4 条封口厚度沿
        addQuad(O[4], I[4], I[5], O[5]);
        addQuad(O[5], I[5], I[6], O[6]);
        addQuad(O[6], I[6], I[7], O[7]);
        addQuad(O[7], I[7], I[4], O[4]);

        const g = new T.BufferGeometry();
        g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        g.computeVertexNormals();
        // 简单平面投影 UV，保证风化锈迹贴图自然分布
        const uvs = [];
        for (let i = 0; i < pos.length; i += 3) {
          uvs.push((pos[i] + 0.4) * 1.1, (pos[i + 1] + pos[i + 2] + 0.4) * 1.1);
        }
        g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        return g;
      };
      const tubSolidMat = HKP.makeWeatheredMat(0x5a6870, { seed: 736, weathering, style: 'metal' });
      mesh(buildWatertightTubGeo(-0.24, 0.26, 0.165, -0.34, 0.48, 0.23, tubY0, tubY1, 0.012), tubSolidMat, bedG, true, true);
      // 顶部一圈圆润卷边斗唇 + 4 角落过渡圆球（与 8 顶点严丝合缝重合！）
      const rimPts = [
        [-0.34, tubY1, -0.23], [0.48, tubY1, -0.23],
        [ 0.48, tubY1,  0.23], [-0.34, tubY1,  0.23], [-0.34, tubY1, -0.23]
      ];
      for (let i = 0; i < 4; i++) {
        cylinder(bedG, tubRimMat, rimPts[i], rimPts[i + 1], 0.013, 8);
        const cap = mesh(new T.SphereGeometry(0.0135, 8, 6), tubRimMat, bedG, true, true);
        cap.position.set(rimPts[i][0], rimPts[i][1], rimPts[i][2]);
      }

      // 连续弯管钢车架（后握把 → 斗底托梁 → 前轮双叉轴座 → 前部防撞倾倒弧环！）
      const wheelX = 0.56, wheelY = 0.195;
      for (const sgn of [-1, 1]) {
        // 车架连续主梁（从后握把贯穿斗底直抵前轮轴两侧！）
        curve(handleG, steelMat, [
          [-0.78, 0.52, sgn * 0.25],
          [-0.32, 0.37, sgn * 0.17],
          [ 0.22, 0.33, sgn * 0.14],
          [wheelX, wheelY, sgn * 0.085]
        ], 0.017, 14, 8);
        // 后握把黑色防滑套
        cylinder(handleG, tireMat, [-0.80, 0.528, sgn * 0.254], [-0.66, 0.485, sgn * 0.232], 0.022, 10);
        // 后 W 型钢撑脚（落地稳固支撑 y=0）+ 斗底斜撑
        curve(frameG, steelMat, [
          [-0.32, 0.37, sgn * 0.17],
          [-0.28, 0.02, sgn * 0.20],
          [-0.12, 0.02, sgn * 0.20],
          [-0.02, 0.34, sgn * 0.15]
        ], 0.014, 10, 8);
        // 前斗底斜撑杆（从前轮轴座托住前铁斗）
        cylinder(frameG, steelMat, [wheelX - 0.04, wheelY + 0.02, sgn * 0.09], [0.34, 0.44, sgn * 0.16], 0.011, 6);
      }
      // 后撑脚横连杆 + 前倾倒防撞圆弧护弓
      cylinder(frameG, steelMat, [-0.20, 0.12, -0.19], [-0.20, 0.12, 0.19], 0.011, 6);
      curve(frameG, steelMat, [
        [wheelX, wheelY, -0.085],
        [wheelX + 0.22, wheelY + 0.06, -0.085],
        [wheelX + 0.24, wheelY + 0.12, 0],
        [wheelX + 0.22, wheelY + 0.06, 0.085],
        [wheelX, wheelY, 0.085]
      ], 0.014, 12, 8);

      // 前单充气宽胎 + 轮轴严格穿接左右前叉（0 悬空！）
      const fAxle = cylinder(wheelsG, darkMetalMat, [wheelX, wheelY, -0.105], [wheelX, wheelY, 0.105], 0.011, 10);
      fAxle.rotation.x = Math.PI * 0.5;
      const fw = buildSpokedWheel(wheelsG, tireMat, redMat, 0.155, 0.040, 10);
      fw.position.set(wheelX, wheelY, 0);
      htWheelPivots.push(fw);
      htWheelRadius = 0.195;
    }

    // 显式精雕碰撞（v3.2 手推车标杆：独立脚轮/充气轮圆柱 + 管架/支腿/握把胶囊 + 斗车真中空 5 面斜壁！）
    if (variant === 'flatCart') {
      const fcCols = [
        { id: 'deck', kind: 'climbable', shape: 'obb', node: rollG, box: [-0.44, 0.44, 0.125, 0.178, -0.28, 0.28] },
        HKP.colliderCapsule('handle_post_l', [-0.37, 0.17, -0.215], [-0.37, 0.84, -0.215], 0.020, { node: rollG }),
        HKP.colliderCapsule('handle_post_r', [-0.37, 0.17,  0.215], [-0.37, 0.84,  0.215], 0.020, { node: rollG }),
        HKP.colliderCapsule('handle_top',    [-0.37, 0.84, -0.215], [-0.37, 0.84,  0.215], 0.022, { node: rollG }),
        HKP.colliderCapsule('handle_mid1',   [-0.37, 0.60, -0.215], [-0.37, 0.60,  0.215], 0.015, { node: rollG }),
        HKP.colliderCapsule('handle_mid2',   [-0.37, 0.34, -0.215], [-0.37, 0.34,  0.215], 0.015, { node: rollG }),
      ];
      let ci = 0;
      for (const wx of [-0.30, 0.30]) {
        for (const wz of [-0.19, 0.19]) {
          fcCols.push(HKP.colliderCylinder(`caster_${ci++}`, [wx - 0.012, 0.054, wz - 0.024], [wx - 0.012, 0.054, wz + 0.024], 0.056, { node: rollG }));
        }
      }
      root.userData.colliders = fcCols;
    } else if (variant === 'sackTruck') {
      const halfW = 0.19;
      const stCols = [
        { id: 'toe_plate', kind: 'climbable', shape: 'obb', node: rollG, box: [-0.018, 0.286, 0.0, 0.026, -0.215, 0.215] },
        // 左右充气大轮圆柱 + 实心钢轴
        HKP.colliderCylinder('wheel_l', [-0.085, 0.115, -0.276], [-0.085, 0.115, -0.204], 0.117, { node: rollG }),
        HKP.colliderCylinder('wheel_r', [-0.085, 0.115,  0.204], [-0.085, 0.115,  0.276], 0.117, { node: rollG }),
        HKP.colliderCapsule('axle', [-0.085, 0.115, -0.24], [-0.085, 0.115, 0.24], 0.016, { node: rollG }),
        // 中央竖向加强筋 + 4 根横肋
        HKP.colliderCapsule('center_spine', [0.008, 0.02, 0], [0.008, 0.96, 0], 0.018, { node: rollG }),
      ];
      for (const hy of [0.24, 0.48, 0.72, 0.96]) {
        stCols.push(HKP.colliderCapsule(`rung_${Math.round(hy * 100)}`, [0, hy, -halfW], [0, hy, halfW], 0.016, { node: rollG }));
      }
      for (const sgn of [-1, 1]) {
        const tag = sgn < 0 ? 'l' : 'r';
        const sz = sgn * halfW;
        stCols.push(HKP.colliderCapsule(`upright_${tag}`, [0, 0.02, sz], [0, 1.10, sz], 0.020, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`handle_arc_${tag}`, [0, 1.09, sz], [-0.10, 1.18, sz], 0.020, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`handle_grip_${tag}`, [-0.10, 1.18, sz], [-0.185, 1.138, sz], 0.023, { node: rollG }));
        stCols.push(HKP.colliderCapsule(`guard_${tag}`, [-0.01, 0.255, sz], [-0.155, 0.18, sz], 0.016, { node: rollG }));
      }
      root.userData.colliders = stCols;
    } else {
      // 独轮铁斗工地推车：前宽胎圆柱 + 全长双侧车架握把胶囊 + W 型支腿胶囊 + 真中空 5 面斜壁铁皮斗！
      const wheelX = 0.56, wheelY = 0.195, tubY0 = 0.36, tubY1 = 0.62;
      const wbCols = [
        HKP.colliderCylinder('front_wheel', [wheelX, wheelY, -0.052], [wheelX, wheelY, 0.052], 0.198, { node: rollG }),
        HKP.colliderCapsule('leg_crossbar', [-0.20, 0.12, -0.19], [-0.20, 0.12, 0.19], 0.015, { node: rollG }),
        HKP.colliderCapsule('front_bow_l', [wheelX, wheelY, -0.085], [wheelX + 0.23, wheelY + 0.10, 0], 0.018, { node: rollG }),
        HKP.colliderCapsule('front_bow_r', [wheelX, wheelY,  0.085], [wheelX + 0.23, wheelY + 0.10, 0], 0.018, { node: rollG }),
        // 铁皮斗底板
        { id: 'tub_bottom', kind: 'solid', shape: 'obb', node: rollG, box: [-0.24, 0.26, tubY0 - 0.005, tubY0 + 0.022, -0.168, 0.168] },
      ];
      // 铁皮斗 4 面真实斜倾薄壁 hollow_wall OBB（顶敞开、内腔真中空！）
      const O = [
        [-0.24, tubY0, -0.165], [0.26, tubY0, -0.165], [0.26, tubY0, 0.165], [-0.24, tubY0, 0.165],
        [-0.34, tubY1, -0.230], [0.48, tubY1, -0.230], [0.48, tubY1, 0.230], [-0.34, tubY1, 0.230],
      ];
      const pushWall = (id, a, b, c, d) => {
        const q = HKP.colliderQuadObb(id, a, b, c, d, 0.022, { kind: 'hollow_wall', node: rollG });
        if (q) wbCols.push(q);
      };
      pushWall('tub_wall_l',     O[0], O[1], O[4], O[5]);
      pushWall('tub_wall_front', O[1], O[2], O[5], O[6]);
      pushWall('tub_wall_r',     O[2], O[3], O[6], O[7]);
      pushWall('tub_wall_back',  O[3], O[0], O[7], O[4]);
      // 全长双侧车架主梁（从黑握把直通前轮叉）+ W 型支腿 3 段胶囊 + 前斜撑
      for (const sgn of [-1, 1]) {
        const tag = sgn < 0 ? 'l' : 'r';
        wbCols.push(HKP.colliderCapsule(`shaft_grip_${tag}`,  [-0.80, 0.528, sgn * 0.254], [-0.32, 0.37, sgn * 0.17], 0.024, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`shaft_mid_${tag}`,   [-0.32, 0.37,  sgn * 0.17],  [ 0.22, 0.33, sgn * 0.14], 0.020, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`shaft_fork_${tag}`,  [ 0.22, 0.33,  sgn * 0.14],  [wheelX, wheelY, sgn * 0.085], 0.020, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_rear_${tag}`,    [-0.32, 0.37,  sgn * 0.17],  [-0.28, 0.02, sgn * 0.20], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_foot_${tag}`,    [-0.28, 0.02,  sgn * 0.20],  [-0.12, 0.02, sgn * 0.20], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`leg_front_${tag}`,   [-0.12, 0.02,  sgn * 0.20],  [-0.02, 0.34, sgn * 0.15], 0.018, { node: rollG }));
        wbCols.push(HKP.colliderCapsule(`front_brace_${tag}`, [wheelX - 0.04, wheelY + 0.02, sgn * 0.09], [0.34, 0.44, sgn * 0.16], 0.015, { node: rollG }));
      }
      root.userData.colliders = wbCols;
    }

    // 真实推动与车轮同步物理滚动（angle = -dist / R）
    const setHtRoll = (t) => {
      const v = Math.max(0, Math.min(1, t));
      const dist = v * 1.15;
      rollG.position.x = dist;
      const wAng = -dist / htWheelRadius;
      for (const wp of htWheelPivots) wp.rotation.z = wAng;
    };
    const itRoll = { id: 'roll', label: '推动/车轮滚动', type: 'slide', node: rollG, value: 0, setValue(v) { this.value = v; setHtRoll(v); } };
    root.userData.interactables = [itRoll];
    root.userData.setOpen = (t = 0) => itRoll.setValue(t);
    itRoll.setValue(opts.openAmount ?? 0);

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { frame: frameG, bed: bedG, wheels: wheelsG, handle: handleG }, 'vehicles_mobility/handTruck', seed, weathering);
  }

  HKP.registerPack({
    id: 'vehicles_mobility',
    label: '载具与移动器械包',
    description: '昭和街角、商店街与工地高频载具：4 款通勤自行车、超市手推车/提篮、平板/独轮手推车',
    defaultEnabled: true,
    items: [
      {
        id: 'bicycle', fnName: 'buildBicycle', label: '昭和通勤旧自行车（4 款）',
        variants: ['mamachari', 'roadClassic', 'deliveryBike', 'kidsBike'], approxSize: [1.68, 1.05, 0.52],
        parts: ['rearWheel', 'frontWheel', 'frame', 'handlebar', 'saddle', 'drivetrain', 'basket', 'rack'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '含低跨弯梁买菜车（前网筐+后货架）、直梁车、邮递加重车、儿童辅助轮车 4 款，辐条与车筐防糊雪，L2 四级做旧。',
      },
      {
        id: 'shoppingCart', fnName: 'buildShoppingCart', label: '超市金属手推车 / 手提篮',
        variants: ['cartStandard', 'handBasket', 'basketStack'], approxSize: [0.88, 0.98, 0.54],
        parts: ['frame', 'wheels', 'basket', 'childSeat', 'handle'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { cartStandard: 'ground', handBasket: 'surface', basketStack: 'ground' },
        usageNote: '金属网格手推车、日式超市手提塑料篮及 5 层叠放组，网格均标防糊雪，L2 四级做旧。',
      },
      {
        id: 'handTruck', fnName: 'buildHandTruck', label: '杂货 / 工地手推车（3 款）',
        variants: ['flatCart', 'sackTruck', 'wheelbarrow'], approxSize: [1.28, 1.18, 0.56],
        parts: ['frame', 'bed', 'wheels', 'handle'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '蓝色折把平板车、L 型立式搬运拉货车、独轮铁斗工地推车，L2 四级做旧。',
      },
    ],
  }, { buildBicycle, buildShoppingCart, buildHandTruck });
})();
