// [SOURCE_SLICE L9303..L10342]
// ----------------------------------------------------------------------------
// 4A. 南侧公园与地铁本区地台、沿街人行道、护栏与西/南缘切面 (x: -7.25..14.80, z: 7.25..18.00)
// ----------------------------------------------------------------------------
(() => {
  'use strict';
  // [Stage 5 / Class 45] 04 区统一净空索引与 Zone Assembly 落位/登记助手（严格 IIFE 内零顶层泄漏）
  const ZONE04_SOLID_FOOTPRINTS = [
    { name: 'park_wall_nw',     x0: -7.05, x1: -3.75, z0:  8.95, z1:  9.45 },
    { name: 'park_wall_ne',     x0: -0.35, x1:  3.05, z0:  8.95, z1:  9.45 },
    { name: 'park_wall_w',      x0: -7.10, x1: -6.70, z0:  9.05, z1: 14.15 },
    { name: 'collapsed_wall',   x0: -7.10, x1: -6.10, z0: 14.10, z1: 17.05 },
    { name: 'phone_booth',      x0: -6.75, x1: -5.45, z0:  7.65, z1:  8.90 },
    { name: 'slide',            x0: -5.65, x1: -3.55, z0: 11.45, z1: 13.85 },
    { name: 'swing',            x0: -0.65, x1:  1.95, z0: 13.35, z1: 15.65 },
    { name: 'pa_speaker',       x0: -2.90, x1: -2.00, z0:  9.10, z1: 10.00 },
    { name: 'sandbox',          x0: -3.60, x1: -0.80, z0: 10.00, z1: 12.80 },
    { name: 'bench_toppled',    x0: -4.10, x1: -2.20, z0: 15.10, z1: 16.60 },
    { name: 'bench_ok',         x0:  0.25, x1:  2.15, z0: 10.00, z1: 11.20 },
    { name: 'park_lamp',        x0: -6.45, x1: -5.20, z0: 13.80, z1: 15.05 },
    { name: 'dead_tree',        x0: -6.35, x1: -4.75, z0: 15.45, z1: 17.05 },
    { name: 'stone_path',       x0: -2.15, x1: -0.05, z0:  9.45, z1: 16.55 },
    { name: 'subway_stairwell', x0:  4.10, x1:  9.15, z0:  8.30, z1: 11.50 },
    { name: 'subway_vent',      x0:  4.95, x1:  8.65, z0: 13.75, z1: 15.85 },
    { name: 'subway_pylon',     x0:  2.85, x1:  3.65, z0:  7.75, z1:  8.55 },
    { name: 'east_bench',       x0: 11.45, x1: 13.45, z0: 10.45, z1: 11.85 },
    { name: 'east_bin',         x0: 13.05, x1: 14.05, z0: 10.20, z1: 11.25 },
    { name: 'east_cone',        x0: 12.95, x1: 13.85, z0: 13.25, z1: 14.15 },
    { name: 'east_rock_a',      x0: 11.45, x1: 12.65, z0: 13.25, z1: 14.45 },
    { name: 'east_rock_b',      x0: 13.85, x1: 14.80, z0: 11.25, z1: 12.25 },
  ];

  const zone04Clearance = window.HKRuntime.zoneAssembly.createClearanceIndex({ cellSize: 2.0 });
  for (let i = 0; i < ZONE04_SOLID_FOOTPRINTS.length; i++) {
    const fp = ZONE04_SOLID_FOOTPRINTS[i];
    zone04Clearance.insertBox({
      x0: fp.x0, x1: fp.x1, y0: -3.0, y1: 8.0, z0: fp.z0, z1: fp.z1,
    }, fp.name || 'zone04_footprint', 'footprint');
  }

  function isZone04Clear(x, z, pad = 0.22) {
    return !zone04Clearance.isOccupied({ x0: x, x1: x, y0: 0.0, y1: 1.6, z0: z, z1: z }, pad);
  }

  function zone04Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone04/${root.name || 'prop'}`;
    if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.placeProp === 'function') {
      window.HKRuntime.zoneAssembly.placeProp(parent, root, {
        x: root.position ? root.position.x : 0,
        y: root.position ? root.position.y : 0,
        z: root.position ? root.position.z : 0,
        yaw: root.rotation ? root.rotation.y : 0,
        propSource,
        groundMode: 'preserve',
        clearanceIndex: zone04Clearance,
        skipClearance: true,
      });
    } else if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.stampPropSourceDeep === 'function') {
      window.HKRuntime.zoneAssembly.stampPropSourceDeep(root, propSource);
    }
    if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
      const lc = window.HKRuntime.lifecycle;
      if (typeof lc.getRecord !== 'function' || !lc.getRecord(root)) {
        lc.registerProp(root, { propSource });
      }
    }
    return built;
  }

  function zone04StampComposite(root, propSource) {
    if (!root) return root;
    if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.stampPropSourceDeep === 'function') {
      window.HKRuntime.zoneAssembly.stampPropSourceDeep(root, propSource);
    }
    return root;
  }

  (function buildSouthParkGround() {
  const southGround = group(extRoot, 0, 0, 0, '南侧公园地铁地台与切面');
  const southFoot = [[-7.25, 7.25], [14.80, 7.25], [14.80, 18.00], [-7.25, 18.00]];
  const stairHole = [[4.40, 8.60], [8.80, 8.60], [8.80, 11.20], [4.40, 11.20]];
  surface(southGround, M.earth, southFoot, 0.020, [stairHole]);
  // 南侧沿街人行道（x: -7.25..14.80, z: 7.25..9.05）
  for (let i = 0; i < 48; i++) {
    const x = -7.0 + i * 0.55;
    if (x >= 14.80) continue;
    const cb = rounded(southGround, pick(tileColors), x, 0.125, 7.36, 0.51, range(0.17, 0.22), 0.24, 0.022);
    cb.rotation.y = range(-0.035, 0.035);
  }
  for (let ix = 0; ix < 50; ix++) {
    const x = -7.0 + ix * 0.535;
    if (x >= 14.80) continue;
    for (let iz = 0; iz < 3; iz++) {
      const z = 7.72 + iz * 0.48;
      if ((x > 4.25 && x < 8.95 && z > 8.45) || random() < 0.08) continue;
      box(southGround, pick(tileColors), x, 0.095, z, 0.50, range(0.095, 0.14), 0.45);
    }
  }
  // [HKProps v3.2] 南侧沿街市政管状护栏：8 段全部显式数值落位（人行道路缘 y=0.16），
  // 每段唯一 (variant, damageMode) + 唯一 seed（401..499），碰撞体由资产内部全量显式生成。
  // 注：不再使用外层 rx/rz 旋转整体护栏（会把根节点转离地平面导致 [GROUNDING DRIFT]），
  //     倾倒/折断全部由 damageMode 在资产内部完成并自动贴地。
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'dent',            x:  -5.20, y: 0.16, z: 7.48, ry:  0.02, seed: 430, weathering: 0.42 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'lean',            x:  -3.60, y: 0.16, z: 7.48, ry: -0.03, seed: 431, weathering: 0.50 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'brokenMid',       x:  -2.00, y: 0.16, z: 7.48, ry:  0.04, seed: 432, weathering: 0.66 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'uprooted',        x:   1.20, y: 0.16, z: 7.48, ry: -0.10, seed: 433, weathering: 0.90 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'shearedCollapse', x:   2.60, y: 0.16, z: 7.48, ry:  0.08, seed: 434, weathering: 0.87 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'waveBeam', damageMode: 'brokenMid',       x:  10.20, y: 0.16, z: 7.48, ry: -0.16, seed: 435, weathering: 0.83 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'standard', damageMode: 'cantilever',      x:  11.80, y: 0.16, z: 7.48, ry:  0.06, seed: 436, weathering: 0.74 }));
  zone04Adopt(southGround, HKProps.buildGuardrail(southGround, { variant: 'curvedEnd', damageMode: 'uprooted',       x:  13.40, y: 0.16, z: 7.48, ry:  0.15, seed: 437, weathering: 0.91 }));
  buildCutWall(-7.25, 7.25, -7.25, 18.00, 0.04, -0.92, 12, southGround);
  buildCutWall(-7.25, 18.00, 14.80, 18.00, 0.04, -0.92, 22, southGround);
  box(southGround, M.base, 3.775, -4.58, 12.625, 22.05, 0.35, 10.75);
})();

// ----------------------------------------------------------------------------
// 4. 南侧马路对岸：破败口袋公园 & 地铁南口楼梯亭
// ----------------------------------------------------------------------------
  const southPark = group(extRoot, 0, 0, 0, '西南破败口袋公园与地铁南口');

// 公园基底草地泥土与断墙露砖
surface(southPark, M.riverbed, [[-7.05, 9.05], [3.15, 9.05], [3.15, 17.85], [-7.05, 17.85]], 0.075);
// 破损矮围墙 + 露砖 + 倾倒段
box(southPark, M.concrete, -5.40, 0.38, 9.15, 3.00, 0.56, 0.22, true);
brickReveal(southPark, -4.45, 0.24, 9.27, 0.42, 0.34, 0);
  const tiltWall = box(southPark, M.broken, -2.65, 0.32, 9.24, 1.42, 0.48, 0.22, true);
tiltWall.rotation.set(0.22, 0.12, -0.18);
box(southPark, M.concrete, 1.35, 0.38, 9.15, 3.20, 0.56, 0.22, true);
box(southPark, M.concrete, -6.92, 0.38, 11.60, 0.22, 0.56, 4.90, true);
// [v73] 推翻重做：真实爆裂坍塌的昭和砖混残墙（锯齿断裂轮廓 + 实体错缝红砖芯 + 扭曲生锈钢筋 + 瓦砾青苔野草）
  const collapsedWall = group(southPark, -6.72, 0.08, 15.35, '倒塌砖混残墙');
  // 1) 尚残留直立但参差崩裂的北段残垣（承接西侧围墙断口）
  const stumpWall = group(collapsedWall, -0.18, 0, -1.05);
slab(stumpWall, [[-0.12, -0.42], [0.12, -0.42], [0.13, 0.12], [0.04, 0.28], [-0.08, 0.22], [-0.12, 0.05]], 0.44, 0.44, M.concrete, M.broken);
box(stumpWall, M.concrete, 0, 0.46, -0.22, 0.23, 0.16, 0.38, true).rotation.set(0.08, 0.04, -0.06);
// 2) 向公园内侧倾斜倒塌的主残墙板（不规则多边形断茬，绝非规整方盒）
  const fallenSlabA = group(collapsedWall, 0.08, 0.06, -0.12);
fallenSlabA.rotation.set(0.04, 0.14, -0.11);
slab(fallenSlabA, [
  [-0.24, -0.68], [0.18, -0.72], [0.27, -0.35], [0.22, 0.18],
  [0.29, 0.52], [0.06, 0.66], [-0.18, 0.56], [-0.26, 0.12]
], 0.19, 0.19, M.concrete, M.broken);
  const fallenSlabB = group(collapsedWall, 0.16, 0.04, 0.88);
fallenSlabB.rotation.set(-0.07, -0.22, 0.09);
slab(fallenSlabB, [
  [-0.20, -0.42], [0.16, -0.36], [0.24, 0.05], [0.14, 0.46],
  [-0.12, 0.42], [-0.25, 0.10]
], 0.16, 0.16, M.broken, M.concrete);
// 3) 剥落水泥皮下裸露的多层实体错缝红砖砌体
for (const [bx, by, bz, ry, rz] of [
  [-0.18, 0.16, -0.82, 0.05, 0.02], [-0.17, 0.24, -0.80, -0.04, 0.03], [-0.19, 0.32, -0.86, 0.08, -0.04],
  [-0.04, 0.23, -0.38, 0.18, -0.08], [ 0.08, 0.22, -0.24, 0.12, -0.10], [-0.08, 0.23, -0.10, 0.20, -0.06],
  [ 0.10, 0.21,  0.14, 0.15, -0.12], [-0.02, 0.22,  0.32, 0.22, -0.08], [ 0.06, 0.20,  0.48, -0.14, 0.06],
  [ 0.16, 0.17,  0.72, -0.24, 0.10], [ 0.04, 0.18,  0.86, -0.18, 0.08], [ 0.20, 0.16,  1.02, -0.28, 0.12],
]) {
  box(collapsedWall, (bx + bz) > 0.2 ? M.brick : M.rust, bx, by, bz, 0.11, 0.058, 0.20, true).rotation.set(0.05, ry, rz);
}
// 4) 断口伸出的 7 根长短不一、扭曲弯折的生锈钢筋
for (const pts of [
  [[-0.18, 0.34, -0.78], [-0.12, 0.30, -0.58], [-0.04, 0.20, -0.44]],
  [[-0.14, 0.20, -0.76], [-0.02, 0.18, -0.56], [ 0.08, 0.12, -0.42]],
  [[ 0.12, 0.16,  0.48], [ 0.18, 0.20,  0.66], [ 0.28, 0.11,  0.78]],
  [[-0.06, 0.14,  0.46], [-0.14, 0.19,  0.64], [-0.10, 0.10,  0.82]],
  [[ 0.20, 0.12,  1.22], [ 0.26, 0.16,  1.42], [ 0.38, 0.08,  1.54]],
  [[ 0.04, 0.11,  1.24], [-0.04, 0.14,  1.44], [-0.12, 0.07,  1.58]],
  [[ 0.26, 0.14, -0.06], [ 0.42, 0.17,  0.02], [ 0.52, 0.09,  0.14]],
]) {
  curve(collapsedWall, M.rust, pts, 0.0095, 8, 5);
}
// 5) 大小错落的碎混凝土块、半截红砖瓦砾堆 + 暗色青苔与钻缝野草
for (const [rx, rz, sx, sy, sz, ry, mat] of [
  [ 0.42, -0.88, 0.24, 0.10, 0.18, 0.5, M.concrete], [ 0.48, -0.42, 0.18, 0.08, 0.14, 1.4, M.broken],
  [ 0.52,  0.12, 0.22, 0.09, 0.15, 0.9, M.concrete], [ 0.38,  0.54, 0.14, 0.06, 0.20, 2.2, M.brick],
  [ 0.46,  0.98, 0.26, 0.11, 0.19, 0.3, M.broken],   [ 0.22,  1.46, 0.20, 0.09, 0.16, 1.8, M.concrete],
  [-0.22,  1.32, 0.15, 0.06, 0.18, 0.7, M.brick],    [ 0.56, -0.12, 0.13, 0.06, 0.11, 2.6, M.brick],
  [ 0.32, -1.16, 0.19, 0.08, 0.15, 1.1, M.broken],   [-0.12,  0.56, 0.14, 0.07, 0.13, 0.4, M.concrete],
]) {
  box(collapsedWall, mat, rx, sy * 0.45, rz, sx, sy, sz, true).rotation.set(range(-0.18, 0.18), ry, range(-0.16, 0.16));
}
for (const [idx, [mx, my, mz, ms]] of [
  [-0.14, 0.44, -0.95, 0.42], [0.04, 0.23, -0.32, 0.48], [0.16, 0.21, 0.24, 0.44],
  [0.14, 0.19, 0.88, 0.46],
].entries()) {
  const { root: wallMoss } = zone04Adopt(collapsedWall, HKProps.buildGroundFlora(collapsedWall, {
    variant: 'moss', x: mx, y: my, z: mz, ry: idx * 1.1, scale: ms, seed: 472 + idx, weathering: 0.72,
  }));
  if (wallMoss && wallMoss.userData) wallMoss.userData.hkGroundExempt = { reason: 'structural_surface', note: '倒塌残墙表面青苔' };
}
for (const [idx, [tx, tz, ts]] of [[0.58, -0.58, 0.48], [0.62, 0.42, 0.54], [0.54, 1.28, 0.50]].entries()) {
  zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
    variant: 'grassTuft', x: -6.72 + tx, y: 0.08, z: 15.35 + tz, ry: idx * 1.4, scale: ts, seed: 476 + idx, weathering: 0.68,
  }));
}

// 翘起裂开的公园石板小径（每块缝隙长草）
for (let i = 0; i < 7; i++) {
  const sx = -1.1 + Math.sin(i * 0.9) * 0.45, sz = 9.8 + i * 1.05;
  const tile = rounded(southPark, pick(tileColors), sx, 0.13, sz, 1.25, 0.09, 0.82, 0.02);
  tile.rotation.set((i % 3 - 1) * 0.07, (i % 2 - 0.5) * 0.13, ((i + 1) % 3 - 1) * 0.06);
  if (i % 2 === 0) {
    zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
      variant: 'grassTuft', x: sx + 0.68, y: 0.08, z: sz + 0.38, ry: i * 1.25, scale: 0.46, seed: 480 + i, weathering: 0.60,
    }));
  }
}

// [HKProps v3.0] 经典昭和绿白公用电话亭（置于人行道居中 z=8.26，门朝 +X 开阔人行道展开，0°~95°全行程绝不穿公园矮墙 z=9.04 与护栏 z=7.45！）
  const { root: booth } = zone04Adopt(southPark, HKProps.buildPhoneBooth(southPark, {
    x: -6.10, y: 0.14, z: 8.26, rx: 0, ry: Math.PI * 0.5, rz: 0.02, scale: 0.94,
    variant: 'greenGlass', seed: 401, weathering: 0.82, openAmount: 0.22,
    name: '旧公用电话亭',
  }));
window.__hkParkPhoneEntry = (window.HKRuntime && window.HKRuntime.lifecycle && window.HKRuntime.lifecycle.getRecord(booth)?.interactiveEntry) || null;

// [HKProps 统一资产库重构] 锈蚀破败昭和儿童滑梯改由 HKProps.buildParkSlide 构建（自带 10 个立柱/扶梯/平台/滑槽多图元碰撞体）
  const { root: slide } = zone04Adopt(southPark, HKProps.buildParkSlide(southPark, {
    variant: 'metalSlide', x: -4.60, y: 0.075, z: 12.60, rx: 0, ry: -0.18, rz: 0,
    seed: 411, weathering: 0.78, name: '锈蚀破败儿童滑梯',
  }));

// [HKProps 统一资产库重构] 倾斜双人秋千架改由 HKProps.buildParkSwing 构建（自带 A 字钢架 cylinder + 真实单摆物理 + 掉落座板拾取）
  const swingBuilt = zone04Adopt(southPark, HKProps.buildParkSwing(southPark, {
    variant: 'doubleSwing', x: 0.65, y: 0.12, z: 14.50, rx: -0.04, ry: 0.25, rz: 0.11,
    seed: 412, weathering: 0.72, name: '破损秋千架',
  }));
  const swing = swingBuilt.root;
  const swingSeat = swingBuilt.parts.leftSwing || swing;
  const _swPhysRef = (swing.userData && swing.userData.__swingPhysics) || null;
  const swingPhys = {
    get theta() { return (_swPhysRef && _swPhysRef.getState) ? _swPhysRef.getState().left.theta : 0; },
    set theta(_v) {},
    get omega() { return (_swPhysRef && _swPhysRef.getState) ? _swPhysRef.getState().left.omega : 0; },
    set omega(v) {
      if (_swPhysRef && typeof _swPhysRef.applyBumpImpulse === 'function') {
        const cur = _swPhysRef.getState().left.omega;
        const dv = v - cur;
        if (Math.abs(dv) > 1e-4) _swPhysRef.applyBumpImpulse('left', dv * 0.45);
      }
    },
  };

// [HKProps 统一资产库重构] 公园独立昭和防灾广播电线杆归位至 04_south_park_subway，改由 HKProps.buildPaHornSpeaker('parkPole') 构建
  const { root: paSpeaker } = zone04Adopt(southPark, HKProps.buildPaHornSpeaker(southPark, {
    variant: 'parkPole', x: -2.45, y: 0.12, z: 9.55, ry: 0.15,
    seed: 415, weathering: 0.62, name: '公园昭和防灾广播电线杆',
  }));
window.__hkPaSpeaker = paSpeaker;

// [HKProps v3.2] 侧翻公园木椅 & 完好水泥基座长椅：唯一 (variant, damageMode) + seed
  const { root: benchToppled } = zone04Adopt(southPark, HKProps.buildParkBench(southPark, {
    x: -3.15, y: 0.08, z: 15.85, ry: 0.32,
    variant: 'classicIron', damageMode: 'overturned', seed: 402, weathering: 0.86, name: '侧翻公园木椅',
  }));
  const { root: benchOk } = zone04Adopt(southPark, HKProps.buildParkBench(southPark, {
    x: 1.2, y: 0.08, z: 10.6,
    variant: 'concreteBase', damageMode: 'intact', seed: 403, weathering: 0.52, name: '公园长椅',
  }));
// 裂开的旧沙坑
torus(southPark, M.concrete, -2.2, 0.20, 11.4, 1.22, 0.16, 20).rotation.x = Math.PI / 2;
surface(southPark, M.dust, organicOutline(-2.2, 11.4, 1.15, 1.15, 18, 0.05), 0.18);
// [HKProps v3.2] 公园蔬果周转筐 & 街边红陶花盆直接落位于公园草地表面 y=0.075（无旧粗盒包装壳）
  const { root: parkBasketV32 } = zone04Adopt(southPark, HKProps.buildCratesAndBoxes(southPark, {
    x: -1.85, y: 0.075, z: 10.65, ry: 0.22,
    variant: 'produceCrate', seed: 425, weathering: 0.72, name: '公园蔬果筐',
  }));
  const { root: parkPotV32 } = zone04Adopt(southPark, HKProps.buildDebrisScatter(southPark, {
    x: -3.15, y: 0.075, z: 9.65, ry: -0.20,
    variant: 'pottedPlant', seed: 426, weathering: 0.68, name: '公园红陶花盆',
  }));
// [HKProps v3.2] 倾倒昭和公园路灯：snappedPole 为断杆死灯——资产内部严格零 SpotLight / 零 PointLight /
// 零 streetLampPower 交互；底座与整根倒地杆均带显式圆柱/胶囊碰撞，贴公园草地 y=0.08。
  const { root: parkLamp } = zone04Adopt(southPark, HKProps.buildStreetPost(southPark, {
    x: -5.95, y: 0.08, z: 14.35, ry: -0.15,
    variant: 'streetLamp', damageMode: 'snappedPole', seed: 440, weathering: 0.92, name: '倾倒公园路灯',
  }));
  // [HKProps 统一资产库重构] 公园枯死老树改由原版 HKProps.buildHeroTrees('deadTree') 构建（自带多段 capsule 树干/枯枝碰撞体）
  const { root: deadTree } = zone04Adopt(southPark, HKProps.buildHeroTrees(southPark, {
    variant: 'deadTree', x: -5.55, y: 0.09, z: 16.25, ry: 0.35, scale: 0.85,
    seed: 413, weathering: 0.72, name: '公园枯死老树',
  }));

// [HKProps 统一植被资产] 公园蕨类、青苔、野草与蒲公英全量迁移至 buildGroundFlora（受 ZONE04_SOLID_FOOTPRINTS 净空保护）
for (const [idx, [fx, fz, fs]] of [
  [-6.05, 10.25, 0.72], [-3.85, 14.35, 0.64], [-2.25, 16.85, 0.76],
  [ 2.35, 12.45, 0.68], [-0.15, 16.95, 0.64], [ 2.45, 16.15, 0.62],
].entries()) {
  if (!isZone04Clear(fx, fz, 0.16)) continue;
  zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
    variant: 'fern', x: fx, y: 0.08, z: fz, ry: idx * 1.15, scale: fs, seed: 488 + idx, weathering: 0.62,
  }));
  if (isZone04Clear(fx + 0.32, fz - 0.24, 0.12)) {
    zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
      variant: 'moss', x: fx + 0.32, y: 0.08, z: fz - 0.24, ry: idx * 0.9, scale: 0.56, seed: 494 + idx, weathering: 0.66,
    }));
  }
}
for (const [idx, [wx, wz, ws]] of [
  [-5.35, 10.55, 0.68], [-1.75, 16.90, 0.64], [2.20, 13.15, 0.62], [0.55, 16.85, 0.66],
].entries()) {
  if (!isZone04Clear(wx, wz, 0.16)) continue;
  zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
    variant: 'dandelion', x: wx, y: 0.08, z: wz, ry: idx * 1.35, scale: ws, seed: 500 + idx, weathering: 0.54,
  }));
}
for (let i = 0; i < 22; i++) {
  const gx = range(-6.45, 2.75), gz = range(9.55, 17.45);
  if (!isZone04Clear(gx, gz, 0.28)) continue;
  const vKind = i % 5 === 0 ? 'moss' : (i % 7 === 0 ? 'wildShrub' : 'grassTuft');
  zone04Adopt(southPark, HKProps.buildGroundFlora(southPark, {
    variant: vKind, x: gx, y: 0.08, z: gz,
    ry: range(0, TAU), scale: vKind === 'wildShrub' ? 0.52 : range(0.46, 0.72),
    seed: 510 + i, weathering: 0.60,
  }));
}

// 4B. 中南：「ひかり坂駅」地铁南口楼梯亭（明显倾斜破损玻璃雨棚 + 外移独立站牌 + 14 级下行阶梯）
  const subEntry = group(southPark, 0, 0, 0, '地铁南口楼梯亭');
// 站前广场铺砖（z: 11.25..17.8, x: 3.3..12.2）
for (let ix = 0; ix < 16; ix++) {
  for (let iz = 0; iz < 12; iz++) {
    const x = 3.55 + ix * 0.54, z = 11.45 + iz * 0.52;
    if (random() < 0.11) continue;
    box(subEntry, pick(tileColors), x, 0.095, z, 0.50, range(0.09, 0.135), 0.48);
  }
}
// 阶梯井四周实体贴砖围墙（向下延伸至 y=-1.06 严密咬合地下顶板，彻底封堵楼梯井中间的透明悬空缝隙！）
box(subEntry, M.concrete, 6.60, -0.04, 8.52, 4.72, 2.04, 0.24, true);
box(subEntry, M.concrete, 6.60, -0.04, 11.28, 4.72, 2.04, 0.24, true);
box(subEntry, M.concrete, 8.90, -0.04, 9.90, 0.24, 2.04, 2.98, true);
box(subEntry, M.slab, 6.60, 0.99, 8.52, 4.82, 0.08, 0.28);
box(subEntry, M.slab, 6.60, 0.99, 11.28, 4.82, 0.08, 0.28);
box(subEntry, M.slab, 8.90, 0.99, 9.90, 0.28, 0.08, 3.02);
// 大幅倾斜的钢架碎玻璃雨棚（立柱严密坐落于围墙实体顶帽上，零悬空！）
for (const [px, py, pz] of [[4.55, 2.48, 8.52], [8.78, 1.72, 8.52], [4.55, 2.48, 11.28], [8.78, 1.72, 11.28]]) {
  cylinder(subEntry, M.steel, [px, 0.98, pz], [px, py, pz], 0.065, 8);
}
  const canopyG = group(subEntry, 6.65, 2.16, 9.90);
canopyG.rotation.z = -0.175;
box(canopyG, M.steel, 0, 0, -1.42, 4.86, 0.12, 0.10, true);
box(canopyG, M.steel, 0, 0, 1.42, 4.86, 0.12, 0.10, true);
for (let i = 0; i < 6; i++) box(canopyG, i % 2 ? M.steel : M.rust, -2.35 + i * 0.94, 0, 0, 0.09, 0.10, 2.94);
// 5 跨雨棚玻璃：4 跨各具随机碎裂形态（第 4 跨完全震碎镂空！）
for (const [idx, gx] of [[-1.88], [-0.94], [0.0], [1.88]].entries()) {
  shardsHorizontal(canopyG, gx[0], 0.045, 0, 0.86, 2.74, 80 + idx * 17);
}
{
  const { root: canopyMoss } = zone04Adopt(canopyG, HKProps.buildGroundFlora(canopyG, {
    variant: 'moss', x: -1.4, y: 0.08, z: 0.6, ry: 0.4, scale: 0.50, seed: 535, weathering: 0.74,
  }));
  if (canopyMoss && canopyMoss.userData) canopyMoss.userData.hkGroundExempt = { reason: 'roof_mounted', note: '地铁雨棚表面青苔' };
}
// [HKProps 统一资产库重构] 地铁站口发光立牌改由 HKProps.buildRetroSignboard('subwayPylon') 构建（自带立柱 cylinder + 双面灯箱 obb）
for (const [rx, rz, rsz] of [[3.38, 8.05, 0.14], [3.12, 8.26, 0.12], [3.44, 8.22, 0.10]]) {
  cobble(subEntry, rx, 0.14, rz, rsz, M.broken, 0.55);
}
  const { root: subSignPole } = zone04Adopt(subEntry, HKProps.buildRetroSignboard(subEntry, {
    variant: 'subwayPylon', x: 3.25, y: 0.14, z: 8.15, rx: 0.20, ry: 0.12, rz: 0.28,
    seed: 414, weathering: 0.65, name: '地铁站口立牌',
  }));
// [HKProps 统一碰撞规范] 14 级地铁下行阶梯（逐级 climbable OBB 踏面）+ 两侧扶手（cylinder）
  const subEntryStairs = group(subEntry, 0, 0, 0, '地铁南口下行阶梯');
  subEntryStairs.userData.noMerge = true;
  const subStairCols = [];
for (let s = 0; s < 14; s++) {
  const sx = 4.55 + s * 0.31, sy = -0.08 - s * 0.242;
  box(subEntryStairs, s % 3 ? M.slab : M.cold, sx, sy, 9.90, 0.34, 0.24, 2.26);
  box(subEntryStairs, EM.safetyYellow, sx - 0.12, sy + 0.125, 9.90, 0.045, 0.015, 2.18);
  subStairCols.push({ id: `sub_step_${s}`, kind: 'climbable', shape: 'obb', center: [+sx.toFixed(4), +sy.toFixed(4), 9.90], size: [0.36, 0.24, 2.26] });
}
for (const hz of [8.86, 10.94]) {
  cylinder(subEntryStairs, M.rust, [4.55, 0.78, hz], [8.58, -2.38, hz], 0.028, 8);
  subStairCols.push({ id: `sub_rail_${hz > 9.9 ? 's' : 'n'}`, kind: 'solid', shape: 'cylinder', p0: [4.55, 0.78, hz], p1: [8.58, -2.38, hz], radius: 0.036 });
  for (const s of [0, 4, 9, 13]) {
    const sx = 4.55 + s * 0.31, syStep = -0.08 - s * 0.242 + 0.12;
    const syTop = mix(0.78, -2.38, s / 13);
    cylinder(subEntryStairs, M.steel, [sx, syStep, hz], [sx, syTop, hz], 0.022, 6);
  }
}
subEntryStairs.userData.colliders = subStairCols;
subEntryStairs.userData.hkGroundExempt = { reason: 'structural_stairs', note: '地铁南口14级下行阶梯跨越地面与地下站台' };
zone04StampComposite(subEntryStairs, 'zone04/subEntryStairs');
if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
  window.HKRuntime.lifecycle.registerProp(subEntryStairs, { propSource: 'zone04/subEntryStairs' });
}
// 站前广场百叶地铁通风井（带格栅与杂草）
  const ventBox = group(subEntry, 6.8, 0.14, 14.8, '地铁通风井');
rounded(ventBox, M.concrete, 0, 0.44, 0, 3.45, 0.86, 1.88, 0.04);
box(ventBox, M.dark, 0, 0.88, 0, 3.10, 0.04, 1.54);
for (let i = 0; i < 12; i++) box(ventBox, i % 4 ? M.steel : M.rust, -1.42 + i * 0.258, 0.90, 0, 0.08, 0.04, 1.54);
zone04Adopt(subEntry, HKProps.buildGroundFlora(subEntry, { variant: 'fern', x: 4.55, y: 0.08, z: 15.65, ry: 0.45, scale: 0.66, seed: 536, weathering: 0.64 }));
zone04Adopt(subEntry, HKProps.buildGroundFlora(subEntry, { variant: 'fern', x: 9.80, y: 0.08, z: 16.00, ry: -0.60, scale: 0.62, seed: 537, weathering: 0.62 }));
// [v68] 移除桥下重叠旧蕨类，由桥墩精雕生态群落统一布景

// ----------------------------------------------------------------------------
// 5. 抬升后的地下东西向地铁站主剖面（x: -7.25..14.80；洞穴已归位 #1，地下室已归位 #2，东延段已归位 #3）
// ----------------------------------------------------------------------------
  const subwayG = group(extRoot, 0, 0, 0, '地下东西向地铁站主剖面');

// #4 北缘地铁背墙后薄土层（x: -7.15..14.80, z: 7.25..7.54）
box(subwayG, M.soil, 3.825, -2.99, 7.395, 21.95, 2.82, 0.29);

// 地下顶板（顶面 y=-0.70, 底面 y=-0.92，楼梯井 x: 4.4..8.8, z: 8.6..11.2 留空；x 止于 14.80！）
box(subwayG, EM.subwayDark, -1.425, -0.81, 12.80, 11.65, 0.22, 10.40, true);
box(subwayG, EM.subwayDark, 11.800, -0.81, 12.80,  6.00, 0.22, 10.40, true);
box(subwayG, EM.subwayDark,  6.600, -0.81,  8.10,  4.40, 0.22,  1.00, true);
box(subwayG, EM.subwayDark,  6.600, -0.81, 14.60,  4.40, 0.22,  6.80, true);

// 隧道北侧白瓷砖背墙（x: -7.25..14.80, z = 7.72, y: -3.35..-0.92, 高 2.43m！）
  const tileWallTex = subwayTileWallTexture();
  tileWallTex.wrapS = T.RepeatWrapping;
  tileWallTex.repeat.set(22.05 / 26.70 * 5, 1);
  const backWallMat = new T.MeshToonMaterial({ map: tileWallTex, gradientMap: toonRamp });
mesh(new T.PlaneGeometry(22.05, 2.45), backWallMat, subwayG, false, true).position.set(3.775, -2.14, 7.76);
box(subwayG, M.cold, 3.775, -2.14, 7.62, 22.05, 2.46, 0.24);
// 背墙张贴的复古地铁线路图与旧海报
plaque(subwayG, 1.85, 0.92, 13.8, -1.95, 7.79, vintagePrint('ひかり坂線 路線図', 'みずき町 ─ ひかり坂 ─ 港南', '#e5e0c8', '#33594d', true, 420, 200));
plaque(subwayG, 0.72, 1.02, 2.2, -2.02, 7.79, interiorPlacard);

// 宽敞检票大厅 + 站台整体底板（x: -7.25..14.80, z: 7.75..14.60, 顶面 y = -3.35）
box(subwayG, M.slab, 3.775, -3.88, 11.18, 22.05, 1.06, 6.85, true);
// 站台临轨盲道防滑黄线（z = 14.45）
box(subwayG, EM.safetyYellow, 3.775, -3.33, 14.46, 22.05, 0.03, 0.26);

// 5A. 检票大厅与 4 通道自动检票闸机（改札口，位于 z = 11.45，彻底避开楼梯井 x <= 8.80！）
box(subwayG, M.steel,  0.70, -2.86, 11.45, 15.60, 0.92, 0.12, true);
box(subwayG, M.steel, 14.35, -2.86, 11.45,  0.90, 0.92, 0.12, true);
  const liveGateLedMat = new T.MeshPhongMaterial({ color: 0x495450, emissive: 0x2de890, emissiveIntensity: 0.0 });
  let liveGateFlapL = null, liveGateFlapR = null;
for (let g = 0; g < 5; g++) {
  const gx = 10.85 + g * 0.68;
  rounded(subwayG, EM.gateMetal, gx, -2.88, 11.45, 0.20, 0.92, 1.22, 0.025);
  box(subwayG, M.dark, gx, -2.41, 11.45, 0.18, 0.04, 1.10);
  box(subwayG, (g === 1 || g === 2) ? liveGateLedMat : EM.gateLed, gx, -2.40, 10.94, 0.10, 0.04, 0.10);
  if (g < 4) {
    if (g === 1) {
      // 第 2 通道闸门（尚存微弱残电，靠近时自动打开！）挂在动态层
      liveGateFlapL = moving(effects, gx + 0.10, -2.92, 11.45);
      box(liveGateFlapL, M.red, 0.12, 0, 0, 0.22, 0.42, 0.03);
      liveGateFlapR = moving(effects, gx + 0.58, -2.92, 11.45);
      box(liveGateFlapR, M.red, -0.12, 0, 0, 0.22, 0.42, 0.03);
    } else {
      box(subwayG, M.red, gx + 0.22, -2.92, 11.45, 0.24, 0.42, 0.03);
    }
  }
}
// 站务亭（駅務室，东移至 x = 9.65, z = 11.45，距楼梯井东墙留出充裕通行空间，绝不穿模！）
  const boothSub = group(subwayG, 9.65, -3.35, 11.45);
box(boothSub, M.cold, 0, 0.55, 0, 1.25, 1.10, 1.38, true);
box(boothSub, M.glass, 0, 1.45, 0, 1.18, 0.72, 1.30);
box(boothSub, M.steel, 0, 1.88, 0, 1.32, 0.14, 1.44, true);
plaque(boothSub, 0.85, 0.20, 0, 1.88, 0.74, vintagePrint('駅 務 室', '', '#36584d', '#efe4c0', false, 200, 60));
// 北墙 3 台自动售票机（切符うりば）
for (let m = 0; m < 3; m++) {
  const mx = 10.2 + m * 0.82;
  rounded(subwayG, EM.gateMetal, mx, -2.62, 8.05, 0.68, 1.44, 0.44, 0.03);
  box(subwayG, M.pane, mx, -2.40, 8.28, 0.48, 0.36, 0.03);
  box(subwayG, M.dark, mx, -2.92, 8.28, 0.46, 0.24, 0.03);
}

// 5B. 宽敞站台立柱（z = 12.55，高 2.43m）、跨中零穿模候车长椅、吊挂站牌与应急绿灯
  const pillarXs = [-5.5, -1.6, 2.3, 6.2, 10.1, 14.0];
for (const px of pillarXs) {
  rounded(subwayG, EM.subwayTile, px, -2.14, 12.55, 0.44, 2.42, 0.44, 0.03);
  box(subwayG, EM.subwayTeal, px, -1.35, 12.55, 0.46, 0.18, 0.46);
  box(subwayG, EM.subwayDark, px, -0.98, 12.80, 0.36, 0.20, 10.25);
  zone04Adopt(subwayG, HKProps.buildGroundFlora(subwayG, { variant: 'moss', x: px, y: -3.35, z: 12.82, ry: px * 0.7, scale: 0.42, seed: 540 + Math.round(px + 10), weathering: 0.76 }));
}
// [HKProps v3.2] 地下站台两张木钢长椅：variant / damageMode / seed 全部唯一；
// 8.15 座椅保持完整可坐（toggleSit('bench') 的定点就在 x=8.15, z=13.38）。
zone04Adopt(subwayG, HKProps.buildParkBench(subwayG, {
  x: 0.35, y: -3.35, z: 13.25, ry: 0,
  variant: 'concreteBase', damageMode: 'strippedRuin', seed: 420, weathering: 0.90, name: '站台废家长椅',
}));
zone04Adopt(subwayG, HKProps.buildParkBench(subwayG, {
  x: 8.15, y: -3.35, z: 13.25, ry: 0,
  variant: 'backless', damageMode: 'intact', seed: 421, weathering: 0.40, name: '站台候车长椅',
}));
// [HKProps v3.2] 地下站台工业基建：靠背墙落地配电箱 + 东端工业管阀
zone04Adopt(subwayG, HKProps.buildPipesAndValves(subwayG, {
  x: -3.90, y: -3.35, z: 8.02, ry: 0,
  variant: 'breakerBox', seed: 445, weathering: 0.82, name: '站台高压配电箱',
}));
zone04Adopt(subwayG, HKProps.buildPipesAndValves(subwayG, {
  x: 13.20, y: -3.35, z: 9.35, ry: Math.PI * 0.5,
  variant: 'valveAssembly', seed: 446, weathering: 0.88, name: '站台工业管阀',
}));
// [HKProps v3.2] 站台分类垃圾箱 / 铁皮垃圾桶（地面 y=-3.35 精确落地）
zone04Adopt(subwayG, HKProps.buildUtilityBins(subwayG, {
  x: -6.30, y: -3.35, z: 10.40, ry: 0.18,
  variant: 'streetBin', seed: 460, weathering: 0.78, name: '站台分类垃圾箱',
}));
zone04Adopt(subwayG, HKProps.buildUtilityBins(subwayG, {
  x: 2.00, y: -3.35, z: 10.40, ry: -0.35,
  variant: 'trashBin', seed: 461, weathering: 0.72, name: '站台铁皮垃圾桶',
}));
// [HKProps v3.2] 榕树根与车门旁的荧光菌菇群（粗粒度 trigger 植被碰撞，不挡路）
zone04Adopt(subwayG, HKProps.buildBioMushrooms(subwayG, {
  x: -4.85, y: -3.35, z: 12.10, ry: 0.40,
  variant: 'cluster', mode: 'bio', seed: 450, weathering: 0.70, name: '榕根荧光菌菇',
}));
zone04Adopt(subwayG, HKProps.buildBioMushrooms(subwayG, {
  x: 1.55, y: -3.35, z: 12.10, ry: -0.30,
  variant: 'bellLantern', mode: 'bio', seed: 451, weathering: 0.74, name: '车门旁荧光菌菇',
}));
// 吊挂式「ひかり坂」站名灯箱牌（高悬于 y = -1.38）
for (const sx of [4.25, 12.05]) {
  rounded(subwayG, M.dark, sx, -1.38, 13.85, 1.78, 0.44, 0.16, 0.03);
  plaque(subwayG, 1.66, 0.34, sx, -1.38, 13.94, stationSignTex('ひかり坂', 'HIKARIZAKA', '#367567'));
  cylinder(subwayG, M.steel, [sx - 0.62, -1.16, 13.85], [sx - 0.62, -0.92, 13.85], 0.025, 5);
  cylinder(subwayG, M.steel, [sx + 0.62, -1.16, 13.85], [sx + 0.62, -0.92, 13.85], 0.025, 5);
}
// 地下应急出口绿灯（夏夜微微闪烁）
box(subwayG, EM.emergencyGreen, 8.85, -1.18, 11.25, 0.56, 0.24, 0.10);
  const subLight1 = new T.PointLight(0x88f0c8, 0.45, 9.5, 1.5);
  subLight1.position.set(8.8, -1.65, 11.6);
  window.HKRuntime.zoneAssembly.registerZoneLight(subwayG, subLight1, { zoneId: '04_south_park_subway' });
  const subLight2 = new T.PointLight(0xffe1a6, 0.35, 9.5, 1.5);
  subLight2.position.set(-2.5, -1.75, 14.5);
  window.HKRuntime.zoneAssembly.registerZoneLight(subwayG, subLight2, { zoneId: '04_south_park_subway' });

// 5C. 东西向地铁轨道槽（x: -7.25..14.80, z: 14.60..18.00, 轨床 y = -4.35, trackZ = 16.30）
  const trackZ = 16.30;
box(subwayG, M.dust, 3.775, -4.35, trackZ, 22.05, 0.16, 3.35);
for (let tx = -7.0; tx <= 14.6; tx += 0.50) {
  box(subwayG, M.rootDark, tx, -4.24, trackZ, 0.16, 0.08, 1.82);
}
box(subwayG, M.rust, 3.775, -4.16, trackZ - 0.58, 22.05, 0.10, 0.09, true);
box(subwayG, M.rust, 3.775, -4.16, trackZ + 0.58, 22.05, 0.10, 0.09, true);
box(subwayG, M.steel, 3.775, -4.12, trackZ - 0.98, 22.05, 0.08, 0.07);
// 轨槽内流动浅积水
waterSurface([[-7.20, 14.62], [14.80, 14.62], [14.80, 17.95], [-7.20, 17.95]], -4.10, 'interior');

// 停靠在西段站台边的真中空复古银绿地下铁车厢（敞开双滑门 + 真镂空碎窗 + 全套车厢内饰！）
  const subCar = group(subwayG, -2.9, -2.74, trackZ, '地下东西向地铁车厢');
subCar.scale.set(1.22, 1.24, 1.24); // 第一人称等比放大至真实通勤电车尺度（高约 2.3m、宽约 2.26m，仍距顶板留出 0.5m 净空！）
// 1) 转向架车轮、底盘与防滑地板
for (const bx of [-1.95, 1.95]) {
  rounded(subCar, M.dark, bx, -1.04, 0, 1.42, 0.22, 1.46, 0.03);
  for (const wx of [-0.48, 0.48]) for (const wz of [-0.56, 0.56]) {
    cylinder(subCar, M.rust, [bx + wx, -1.14, wz - 0.06], [bx + wx, -1.14, wz + 0.06], 0.18, 12).rotation.x = Math.PI / 2;
  }
}
rounded(subCar, M.dark, 0, -0.92, 0, 6.36, 0.14, 1.82, 0.03);
box(subCar, M.slab, 0, -0.84, 0, 6.20, 0.03, 1.66); // 浅灰车厢内地板
// 2) 车顶弧形顶棚与通风百叶罩
rounded(subCar, M.cold, 0, 0.98, 0, 6.32, 0.16, 1.76, 0.06);
for (const vx of [-1.8, 0, 1.8]) rounded(subCar, M.steel, vx, 1.10, 0, 1.05, 0.11, 0.92, 0.03);
// 3) 南/北两侧真中空外墙（两处敞开双滑门 x=-1.55 与 x=+1.55，以及 3 处真镂空大车窗 x=-2.65, 0, +2.65！）
for (const sz of [-0.88, 0.88]) {
  // 上方完整银灰车檐（y: +0.68..+0.92）
  box(subCar, EM.subwaySilver, 0, 0.80, sz, 6.32, 0.24, 0.08, true);
  // 下墙三段（避开两个敞开车门洞口 x=-2.08..-1.02 与 x=+1.02..+2.08！）
  for (const [cx, cw] of [[-2.62, 1.08], [0, 2.04], [2.62, 1.08]]) {
    box(subCar, EM.subwaySilver, cx, -0.44, sz, cw, 0.86, 0.08, true);
    box(subCar, EM.subwayTeal, cx, -0.34, sz + Math.sign(sz) * 0.015, cw + 0.01, 0.24, 0.07);
    box(subCar, M.cream, cx, -0.18, sz + Math.sign(sz) * 0.015, cw + 0.01, 0.05, 0.07);
  }
  // 窗间立柱（严格止于 y: -0.01..+0.68，绝无 Z-fighting 闪烁！）
  for (const px of [-3.08, -2.14, -0.96, 0.96, 2.14, 3.08]) {
    box(subCar, EM.subwaySilver, px, 0.335, sz, 0.14, 0.69, 0.08, true);
  }
  // 3 扇真镂空车窗（随机碎裂玻璃，透出内部车厢！）
  for (const [wx, ww] of [[-2.61, 0.78], [0, 1.76], [2.61, 0.78]]) {
    shards(subCar, wx, 0.335, sz, ww, 0.66);
  }
  // 敞开卡在门袋外侧的滑门门扇（南侧车门大开方便地下视角直视车厢内部！）
  for (const dx of [-2.22, -0.88, 0.88, 2.22]) {
    box(subCar, EM.subwaySilver, dx, -0.06, sz + Math.sign(sz) * 0.06, 0.42, 1.54, 0.03, true);
    box(subCar, EM.subwayTeal, dx, -0.34, sz + Math.sign(sz) * 0.065, 0.43, 0.24, 0.03);
  }
}
// 4) 东端车头前脸（x=+3.16，真开前窗 + 方向幕 + 暖光头灯 + 车钩）与西端贯通门（x=-3.16）
box(subCar, EM.subwaySilver, 3.16, -0.44, 0, 0.10, 0.86, 1.84, true);
box(subCar, EM.subwayTeal, 3.17, -0.34, 0, 0.10, 0.24, 1.86);
box(subCar, EM.subwaySilver, 3.16, 0.80, 0, 0.10, 0.24, 1.84, true);
for (const pz of [-0.84, 0, 0.84]) box(subCar, EM.subwaySilver, 3.16, 0.335, pz, 0.10, 0.69, 0.16, true);
for (const cz of [-0.42, 0.42]) {
  const fw = group(subCar, 3.16, 0.335, cz);
  fw.rotation.y = Math.PI / 2;
  shards(fw, 0, 0, 0, 0.66, 0.64);
  cylinder(subCar, M.steel, [3.18, -0.35, cz * 1.15], [3.26, -0.35, cz * 1.15], 0.11, 12).rotation.z = Math.PI / 2;
  cylinder(subCar, EM.lampWarm, [3.24, -0.35, cz * 1.15], [3.28, -0.35, cz * 1.15], 0.085, 12).rotation.z = Math.PI / 2;
}
plaque(subCar, 0.62, 0.18, 3.22, 0.80, 0, vintagePrint('ひかり坂', '', '#263a35', '#f2e6c0', false, 200, 64)).rotation.y = Math.PI / 2;
rounded(subCar, M.dark, 3.28, -0.90, 0, 0.24, 0.16, 0.48, 0.03); // 车钩
// 西端真实镂空贯通门洞（留出宽 0.84m × 高 1.62m 通道直通第 2 节车厢！）
box(subCar, EM.subwaySilver, -3.16, 0.04, -0.66, 0.10, 1.82, 0.52, true);
box(subCar, EM.subwaySilver, -3.16, 0.04,  0.66, 0.10, 1.82, 0.52, true);
box(subCar, EM.subwaySilver, -3.16, 0.82,  0.00, 0.10, 0.26, 0.84, true);

// 5) 地下铁车厢全套精细内饰（从敞开车门与破窗清晰可见！）
// 复古昭和橘红长椅 + 西端蓝色优先席（優先席）+ 不锈钢挡板与竖直握り棒
  const seatOrange = toon(0xc46b42, { paint: 'tile' });
  const seatBlue = toon(0x4a7696, { paint: 'tile' });
for (const sz of [-0.64, 0.64]) {
  // 中段主长椅（x: -0.90..+0.90）
  box(subCar, seatOrange, 0, -0.60, sz, 1.78, 0.22, 0.42, true);
  box(subCar, seatOrange, 0, -0.28, sz + Math.sign(sz) * 0.16, 1.78, 0.44, 0.11);
  // 西段蓝色优先席（x: -3.02..-2.18）
  box(subCar, seatBlue, -2.60, -0.60, sz, 0.84, 0.22, 0.42, true);
  box(subCar, seatBlue, -2.60, -0.28, sz + Math.sign(sz) * 0.16, 0.84, 0.44, 0.11);
  // 座椅端头不锈钢隔板与直通车顶扶手立柱（握り棒）
  for (const px of [-2.16, -0.92, 0.92]) {
    box(subCar, M.steel, px, -0.44, sz, 0.03, 0.54, 0.42);
    cylinder(subCar, M.steel, [px, -0.82, sz * 0.68], [px, 0.88, sz * 0.68], 0.017, 6);
  }
  // 车窗上方金属行李架（網棚）与车门上方地铁线路图条（路線図）
  box(subCar, M.steel, 0, 0.65, sz * 1.06, 1.85, 0.024, 0.30);
  box(subCar, M.steel, -2.60, 0.65, sz * 1.06, 0.86, 0.024, 0.30);
}
// 东端驾驶室隔墙 + 高精昭和地铁驾驶台控制台 + 可互动推拉主控拉杆（x: +2.25..+3.10）
box(subCar, M.cold, 2.26, 0.04, -0.52, 0.06, 1.78, 0.68, true);
box(subCar, M.cold, 2.26, 0.04,  0.52, 0.06, 1.78, 0.68, true);
box(subCar, M.cold, 2.26, 0.74,  0.00, 0.06, 0.34, 0.42);
// 1) 阶梯式深青钢制操纵台主体 + 倾斜仪表罩 + 侧面检修板
  const cabDesk = group(subCar, 2.84, -0.82, -0.18, '昭和地铁驾驶台');
rounded(cabDesk, EM.subwayDark, 0.00, 0.36, 0, 0.48, 0.72, 1.02, 0.025);
  const dashTop = group(cabDesk, -0.02, 0.74, 0);
dashTop.rotation.z = 0.28; // 朝向司机的倾斜仪表台面
rounded(dashTop, M.dark, 0, 0, 0, 0.34, 0.07, 0.96, 0.015);
// 2) 高精双圆仪表盘（速度表 + 双针气压表 CanvasTexture）与发光指示灯珠
  const gaugeTex = imageTexture(256, 128, (g, w, h) => {
  g.fillStyle = '#202b28'; g.fillRect(0, 0, w, h);
  for (const [cx, label, ang] of [[68, 'km/h', -0.9], [188, 'kPa', 0.45]]) {
    g.fillStyle = '#e7e2cc'; g.beginPath(); g.arc(cx, 64, 46, 0, TAU); g.fill();
    g.strokeStyle = '#3a4a44'; g.lineWidth = 4; g.stroke();
    for (let k = 0; k < 9; k++) {
      const a = -2.3 + k * 0.58;
      g.beginPath(); g.moveTo(cx + Math.cos(a) * 33, 64 + Math.sin(a) * 33);
      g.lineTo(cx + Math.cos(a) * 41, 64 + Math.sin(a) * 41); g.stroke();
    }
    g.strokeStyle = '#c84232'; g.lineWidth = 3;
    g.beginPath(); g.moveTo(cx, 64); g.lineTo(cx + Math.cos(ang) * 34, 64 + Math.sin(ang) * 34); g.stroke();
    g.fillStyle = '#2c3c36'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center'; g.fillText(label, cx, 94);
  }
});
  const gaugePlane = mesh(new T.PlaneGeometry(0.46, 0.22), new T.MeshBasicMaterial({ map: gaugeTex }), dashTop, false, false);
gaugePlane.position.set(0.02, 0.042, -0.14); gaugePlane.rotation.set(-Math.PI / 2, 0, -Math.PI / 2);
  const cabLedMat = new T.MeshPhongMaterial({ color: 0x3b6e5c, emissive: 0x3df5a8, emissiveIntensity: 0.25 });
for (let li = 0; li < 4; li++) {
  box(dashTop, li === 0 ? M.red : (li === 1 ? M.yellow : cabLedMat), -0.08, 0.045, 0.18 + li * 0.075, 0.028, 0.018, 0.028);
}
// 3) 左侧带档位凹槽的复古黄铜主控牵引拉杆（可互动推拉旋转！）
rounded(cabDesk, M.steel, -0.06, 0.78, -0.34, 0.18, 0.09, 0.12, 0.012); // 扇形档位座
box(cabDesk, M.dark, -0.06, 0.825, -0.34, 0.14, 0.015, 0.028);          // 档位滑槽
  const subMasterLeverPivot = group(cabDesk, -0.06, 0.79, -0.34, '地铁主控拉杆');
cylinder(subMasterLeverPivot, M.steel, [0, 0, 0], [0, 0.22, 0], 0.015, 8);
cylinder(subMasterLeverPivot, M.yellow, [0, 0.22, -0.055], [0, 0.22, 0.055], 0.022, 10); // 黄铜T形横握把
ellipsoid(subMasterLeverPivot, M.dark, 0, 0.22, -0.06, 0.024, 0.024, 0.024, smoothStone);
ellipsoid(subMasterLeverPivot, M.dark, 0, 0.22,  0.06, 0.024, 0.024, 0.024, smoothStone);
// 4) 右侧独立常用制动手柄 + 红色紧急蘑菇按钮 + 司机圆凳
rounded(cabDesk, M.steel, -0.04, 0.78, 0.28, 0.14, 0.08, 0.14, 0.012);
cylinder(cabDesk, M.rust, [-0.04, 0.82, 0.28], [-0.14, 0.96, 0.28], 0.014, 8);
ellipsoid(cabDesk, M.dark, -0.15, 0.97, 0.28, 0.026, 0.026, 0.026, smoothStone);
cylinder(cabDesk, M.red, [-0.08, 0.74, 0.42], [-0.08, 0.78, 0.42], 0.028, 10); // 紧急制动红钮
cylinder(subCar, M.steel, [2.46, -0.82, -0.18], [2.46, -0.36, -0.18], 0.032, 8); // 司机圆凳柱
cylinder(subCar, EM.velvetRed, [2.46, -0.36, -0.18], [2.46, -0.28, -0.18], 0.18, 12); // 司机红垫圆凳
window.__subCabConsole = { lever: subMasterLeverPivot, ledMat: cabLedMat };
// 车门上方线路图（北壁内侧，正对观众！）
  const subRouteTex = vintagePrint('ひかり坂線', 'みずき町 ─ ひかり坂 ─ 港南', '#ece7d2', '#2f6558', false, 260, 68);
plaque(subCar, 0.96, 0.20, -1.55, 0.74, -0.82, subRouteTex);
plaque(subCar, 0.96, 0.20,  1.55, 0.74, -0.82, subRouteTex);
// 车厢顶双排拉手杆 + 微风轻晃吊环（つり革）+ 2 张中吊广告
for (const lz of [-0.40, 0.40]) cylinder(subCar, M.steel, [-2.95, 0.74, lz], [2.15, 0.74, lz], 0.016, 6);
  const subStraps = moving(subCar, 0, 0.74, 0);
for (const lz of [-0.40, 0.40]) {
  for (let i = -3; i <= 2; i++) {
    cylinder(subStraps, M.cream, [i * 0.78, 0, lz], [i * 0.78, -0.17, lz], 0.008, 4);
    torus(subStraps, M.cream, i * 0.78, -0.22, lz, 0.052, 0.011, 10).rotation.y = Math.PI / 2;
  }
}
for (const [ax, t1, t2, bg, fg] of [[-0.55, '古書 ひかり堂', '全集買取中', '#eee2be', '#5c3c2e'], [0.65, 'ひかり坂商店街', '歳末大売出', '#d8e8dc', '#2f5c4e']]) {
  const sAd = vintagePrint(t1, t2, bg, fg, false, 180, 110);
  plaque(subStraps, 0.46, 0.26, ax, -0.15, 0, sAd);
  plaque(subStraps, 0.46, 0.26, ax, -0.15, -0.006, sAd).rotation.y = Math.PI;
}
animators.push((t) => { subStraps.rotation.x = Math.sin(t * 1.15 + 1.2) * 0.07; });
// 车顶嵌入式荧光灯带 + 车厢柔和内部补光（让车厢内饰通透明晰！）
for (const lx of [-1.75, 0.0, 1.55]) {
  box(subCar, M.steel, lx, 0.88, 0, 0.96, 0.035, 0.20);
  box(subCar, EM.lampWarm, lx, 0.858, 0, 0.88, 0.02, 0.13);
}
// 地下铁车厢无供电：在敞开车门与站台榕树根旁生长荧光蘑菇与萤火虫，提供柔和自然微光！
  const subCarLight = new T.PointLight(0x88f6d4, 0.55, 7.2, 1.5);
  // 原场景灯光世界坐标 (-3.6, -2.55, trackZ - 0.5)；挂载至放大后的 subCar 下需换算回父局部坐标保持世界位置一致
  subCarLight.position.set(
    (-3.6 - subCar.position.x) / subCar.scale.x,
    (-2.55 - subCar.position.y) / subCar.scale.y,
    (trackZ - 0.5 - subCar.position.z) / subCar.scale.z
  );
  window.HKRuntime.zoneAssembly.registerZoneLight(subCar, subCarLight, { zoneId: '04_south_park_subway' });

  // [Stage 5 / 兼容层] systems_core.js 与 split_runtime_shim.js 依赖的 9 个跨脚本符号挂载到 window（保持 0 顶层声明）
  window.southPark = southPark;
  window.subLight1 = subLight1;
  window.subLight2 = subLight2;
  window.subCarLight = subCarLight;
  window.liveGateFlapL = liveGateFlapL;
  window.liveGateFlapR = liveGateFlapR;
  window.liveGateLedMat = liveGateLedMat;
  window.swing = swing;
  window.swingPhys = swingPhys;
  window.swingSeat = swingSeat;
for (const [mx, my, mz] of [[-5.1, -3.34, 12.6], [-1.5, -3.34, 12.7], [2.1, -3.34, 12.6], [-5.1, -3.82, 16.9], [-2.1, -3.82, 16.9]]) {
  for (let m = 0; m < 3; m++) {
    const ox = range(-0.16, 0.16), oz = range(-0.16, 0.16), h = range(0.08, 0.17), r = range(0.045, 0.085);
    cylinder(subwayG, glowStemMat, [mx + ox, my, mz + oz], [mx + ox, my + h, mz + oz], r * 0.22, 5);
    mesh(new T.SphereGeometry(r, 7, 5, 0, TAU, 0, Math.PI * 0.55), glowMushroomMat, subwayG).position.set(mx + ox, my + h - 0.01, mz + oz);
  }
}
// [HKProps 统一植被资产] 从敞开车门蔓入的青苔与散落旧纸页
for (const [idx, [mx, mz, sc]] of [[-1.55, 0.62, 0.42], [1.48, -0.58, 0.38]].entries()) {
  const { root: carMoss } = zone04Adopt(subCar, HKProps.buildGroundFlora(subCar, {
    variant: 'moss', x: mx, y: -0.82, z: mz, ry: idx * 1.5, scale: sc, seed: 560 + idx, weathering: 0.78,
  }));
  if (carMoss && carMoss.userData) carMoss.userData.hkGroundExempt = { reason: 'interior_floor', note: '地下铁车厢地板青苔' };
}
for (let i = 0; i < 4; i++) sheet(subCar, range(-2.4, 1.8), -0.82, range(-0.35, 0.35), range(0, TAU), range(0.14, 0.20));
// 西侧大榕树粗壮主根刺穿地下顶板盘绕在站台立柱上
for (const [rx, rz] of [[-5.3, 12.4], [-1.7, 12.4], [2.2, 12.4], [-3.2, 9.6], [-0.4, 8.8]]) {
  taper(subwayG, M.root, [
    [rx, -0.90, rz], [rx + 0.18, -1.65, rz + 0.15], [rx - 0.12, -2.55, rz - 0.10], [rx + 0.22, -3.35, rz + 0.28]
  ], [0.24, 0.16, 0.11, 0.06], { sides: 8, steps: 16 });
}
zone04Adopt(subwayG, HKProps.buildGroundFlora(subwayG, { variant: 'fern', x: -4.8, y: -3.35, z: 12.9, ry: 0.35, scale: 0.56, seed: 562, weathering: 0.72 }));
zone04Adopt(subwayG, HKProps.buildGroundFlora(subwayG, { variant: 'fern', x:  1.9, y: -3.35, z: 12.8, ry: -0.85, scale: 0.52, seed: 563, weathering: 0.70 }));
if (typeof lightShaft === 'function') {
  lightShaft({ top: [5.4, 2.4, 9.6], low: [7.6, -3.25, 10.2], r: [0.22, 0.75], power: 0.30 }, 7);
}

// ----------------------------------------------------------------------------
// [Slice 3] Zone-04 Walkable Heightfield: sandbox stone torus rim, 7 stepping stone slabs &
// collapsed-wall fallen rubble slabs (registered via HikarizakaZoneAPI.registerFloorHeight).
// ----------------------------------------------------------------------------
  // 实际渲染的旧沙坑石环 (-2.2, 11.4, R=1.22, tube=0.16) 纳入可行走高程场
  const sandboxTorus = {
    x: -2.2, z: 11.4, major: 1.22, tube: 0.16, ringY: 0.20, pitY: 0.18,
  };
  const steppingSlabs = [];
  for (let i = 0; i < 7; i++) {
    steppingSlabs.push({
      x: -1.1 + Math.sin(i * 0.9) * 0.45,
      z: 9.8 + i * 1.05,
      ry: (i % 2 - 0.5) * 0.13,
      hx: 0.625,
      hz: 0.41,
      topY: 0.175,
    });
  }
  const collapsedWallSlabs = [
    { x: -6.72, z: 15.35, ry: 0.0, hx: 0.55, hz: 0.62, topY: 0.19 },
    { x: -6.64, z: 15.23, ry: 0.14, hx: 0.52, hz: 0.64, topY: 0.19 },
    { x: -6.56, z: 16.23, ry: -0.22, hx: 0.43, hz: 0.60, topY: 0.185 },
  ];
  const ZONE04_FLOOR_BOUNDS = { x: [-7.25, 3.15], z: [9.05, 17.85] };
  function zone04FloorHeight(x, z, curY) {
    const refY = Number.isFinite(curY) ? curY : 0;
    if (refY > 1.05 || refY < -1.5) return null;
    let best = -Infinity;
    for (let i = 0; i < steppingSlabs.length; i++) {
      const s = steppingSlabs[i];
      const dx = x - s.x, dz = z - s.z;
      const c = Math.cos(s.ry), sn = Math.sin(s.ry);
      const lx = dx * c - dz * sn;
      const lz = dx * sn + dz * c;
      if (Math.abs(lx) <= s.hx && Math.abs(lz) <= s.hz && s.topY > best) best = s.topY;
    }
    for (let i = 0; i < collapsedWallSlabs.length; i++) {
      const s = collapsedWallSlabs[i];
      const dx = x - s.x, dz = z - s.z;
      const c = Math.cos(s.ry), sn = Math.sin(s.ry);
      const lx = dx * c - dz * sn;
      const lz = dx * sn + dz * c;
      if (Math.abs(lx) <= s.hx && Math.abs(lz) <= s.hz && s.topY > best) best = s.topY;
    }
    {
      const dx = x - sandboxTorus.x, dz = z - sandboxTorus.z;
      const dist = Math.hypot(dx, dz);
      const dr = Math.abs(dist - sandboxTorus.major);
      let y = null;
      if (dr <= sandboxTorus.tube + 0.02) {
        y = sandboxTorus.ringY + Math.sqrt(Math.max(0, sandboxTorus.tube * sandboxTorus.tube - dr * dr));
      } else if (dist < sandboxTorus.major - sandboxTorus.tube) {
        y = sandboxTorus.pitY;
      }
      if (y !== null && y > best) best = y;
    }
    return best > -Infinity ? best : null;
  }
  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerFloorHeight === 'function') {
      window.HikarizakaZoneAPI.registerFloorHeight(ZONE04_FLOOR_BOUNDS, zone04FloorHeight);
    } else if (typeof window.HikarizakaZoneAPI.registerFloorProvider === 'function') {
      window.HikarizakaZoneAPI.registerFloorProvider(ZONE04_FLOOR_BOUNDS, zone04FloorHeight);
    }
  }

// ----------------------------------------------------------------------------
// 4B. [从 06 区归位] 公园草坪自然过渡边 + 地铁口东侧过渡荒地长椅/垃圾桶/易拉罐/安全锥 (x: 3.1..14.4, z: 8.6..17.85)
// ----------------------------------------------------------------------------
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('04_south_park_subway', () => {
    // [Slice 1] 旧 hand-written parkBasket / parkPot 粗壳已移除，公园蔬果筐与红陶花盆由上方
    // HKProps 根节点直接在公园坐标 (x:-1.85,z:10.65 / x:-3.15,z:9.65, y=0.075) 精确落位。
    const EP = window.__EP;
    const WP = window.__WP2;
    if (!EP || !WP) return;
    const parkEdgeRoot = group(world, 0, 0, 0, '南侧公园过渡荒地_静态');
    staticRoots.push(parkEdgeRoot);
    zone04StampComposite(parkEdgeRoot, 'zone04/parkEdgeScenery');
    const pierPushables = (window.__pierPushables = window.__pierPushables || []);
    const pierThrowables = (window.__pierThrowables = window.__pierThrowables || []);
    const autumnLeafCols = [new T.Color(0xc97b3a), new T.Color(0xd99e42), new T.Color(0xb86432), new T.Color(0xe0bc4e)];
    const newsPrintMat = (() => {
      const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160;
      const g = cv.getContext('2d');
      g.fillStyle = '#ddd3b8'; g.fillRect(0, 0, 128, 160);
      g.fillStyle = 'rgba(130,115,86,0.22)';
      g.fillRect(0, 0, 128, 20); g.fillRect(82, 95, 46, 65);
      g.fillStyle = '#47433b'; g.fillRect(10, 14, 108, 10);
      g.fillStyle = '#686258';
      for (let r = 0; r < 14; r++) {
        const y = 32 + r * 8;
        g.fillRect(10, y, r % 4 === 0 ? 44 : 50, 3);
        g.fillRect(68, y, r % 3 === 0 ? 42 : 48, 3);
      }
      g.fillStyle = '#8b8272'; g.fillRect(68, 34, 48, 34);
      const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
      return new T.MeshToonMaterial({ map: tx, gradientMap: toonRamp, side: T.DoubleSide });
    })();
    let wgSeed = 97;
    const wgRand = () => { wgSeed = (wgSeed * 16807) % 2147483647; return (wgSeed - 1) / 2147483646; };
    function markPierDynamic(r) {
      r.userData.dynamic = true;
      r.traverse(c => { c.userData.dynamic = true; });
      return r;
    }
    // [HKProps 统一植被资产] 过渡边与荒地植被全量由 HKProps.buildGroundFlora 构建，零遗留私有植物函数
  // 【图 4 补景：公园绿草坪与泥土交界处 (x=3.15, z: 9.05..17.85) 三层自然生态过渡边】
  for (const [kz, kl, tiltX, tiltY, tiltZ] of [
    [9.85,  1.15, 0.02,  0.04, -0.05],
    [11.35, 1.05, -0.04, -0.06,  0.08],
    [13.65, 1.20, 0.03,  0.05, -0.04],
    [15.45, 0.95, -0.06, -0.08,  0.12],
    [17.15, 1.10, 0.02,  0.03, -0.03],
  ]) {
    const kb = rounded(parkEdgeRoot, kz % 2 < 1 ? M.slab : M.concrete, 3.16, 0.11, kz, 0.18, 0.12, kl, 0.02);
    kb.rotation.set(tiltX, tiltY, tiltZ);
  }
  for (let i = 0; i < 12; i++) {
    const gz = 9.35 + i * 0.72;
    const gx = 3.22 + Math.sin(i * 2.3) * 0.20;
    if (!isZone04Clear(gx, gz, 0.14)) continue;
    zone04Adopt(parkEdgeRoot, HKProps.buildGroundFlora(parkEdgeRoot, {
      variant: i % 3 === 1 ? 'dandelion' : 'grassTuft',
      x: gx, y: 0.08, z: gz, ry: i * 1.15, scale: i % 3 === 1 ? 0.56 : 0.52, seed: 570 + i, weathering: 0.60,
    }));
  }
  for (const [sx, sz, ry] of [[3.05, 12.42, 0.14], [3.68, 12.68, -0.08], [4.28, 12.95, 0.06]]) {
    const st = rounded(parkEdgeRoot, M.slab, sx, 0.082, sz, 0.56, 0.055, 0.42, 0.02);
    st.rotation.set(0.02, ry, -0.02);
  }

  // 【v68 地铁口砖广场与水泥管之间的过渡荒地 (x: 10.2..14.4, z: 8.6..16.2) 精雕与物理化】
  for (const [px, pz, ry, rz] of [
    [10.75, 10.65, 0.08, 0.03], [11.35, 11.20, -0.12, -0.04], [10.95, 12.35, 0.15, 0.02],
    [11.65, 13.15, -0.06, 0.05], [11.15, 14.45, 0.10, -0.03], [12.15, 15.15, -0.14, 0.04], [13.25, 15.45, 0.07, -0.02],
  ]) {
    const pv = rounded(parkEdgeRoot, (px + pz) % 2 < 1 ? M.slab : M.concrete, px, 0.080, pz, 0.52, 0.048, 0.50, 0.015);
    pv.rotation.set(0.02, ry, rz);
  }
  // 2) [HKProps v3.0] 腐朽断板昭和公园木长椅（接入 street_municipal/parkBench looseSlats 损毁态）
  const { root: pBench } = zone04Adopt(parkEdgeRoot, HKProps.buildParkBench(parkEdgeRoot, {
    x: 12.45, y: 0.075, z: 11.15, ry: -0.32,
    variant: 'classicIron', damageMode: 'looseSlats', seed: 410, weathering: 0.78, name: '腐朽断板公园长椅',
  }));

  // 3) [HKProps v3.0] 可踢滚动倾倒铁皮垃圾桶（合盖居中 y=-0.31 避免盖子外探穿地，保留滚动物理）
  const binG = markPierDynamic(group(parkEdgeRoot, 13.48, 0.35, 10.65, '倾倒铁皮垃圾桶'));
  const binInner = group(binG, 0, 0, 0);
  binInner.rotation.z = Math.PI * 0.5;
  zone04Adopt(binInner, HKProps.buildUtilityBins(binInner, {
    y: -0.31, variant: 'trashBin', seed: 412, weathering: 0.74, openAmount: 0, skipWorldInteract: true,
  }));
  markPierDynamic(binG);
  zone04StampComposite(binG, 'zone04/pierBin');
  binG.rotation.y = 0.62;
  pierPushables.push({
    kind: 'bin', name: '倾倒铁皮垃圾桶', g: binG, inner: binInner,
    x: 13.48, y: 0.35, z: 10.65, vx: 0, vz: 0, yaw: 0.62, vyaw: 0,
    hw: 0.24, hd: 0.18, h: 0.36, mass: 0.9, fric: 2.6, rollAngle: 0, zone: 'south'
  });

  // 2 只精雕独立可拾取/可踢空易拉罐（统一资产库 HKProps.buildBottlesAndCans，经 zoneAssembly 落位）
  const addPierCanEntry = (name, root, x, z, yaw) => {
    root.rotation.order = 'YXZ';
    root.rotation.set(Math.PI * 0.5, yaw, 0);
    if (window.HKProps && typeof window.HKProps.invalidateColliderCache === 'function') window.HKProps.invalidateColliderCache(root);
    markPierDynamic(root);
    let bodyMat = null;
    root.traverse(o => { if (!bodyMat && o.isMesh && o.material) bodyMat = o.material; });
    const entry = {
      kind: 'can', name, g: root, mat: bodyMat,
      x, y: 0.106, z, vx: 0, vy: 0, vz: 0,
      yaw, pitch: Math.PI * 0.5, roll: 0, vyaw: 0, vpitch: 0,
      r: 0.045, h: 0.128, lying: true, broken: false, held: false, thrown: false, carrier: null
    };
    pierThrowables.push(entry);
    return entry;
  };
  const { root: sodaCanRoot } = zone04Adopt(parkEdgeRoot, HKProps.buildBottlesAndCans(parkEdgeRoot, {
    variant: 'sodaCan', seed: 591, weathering: 0.72, x: 13.72, y: 0.106, z: 10.95, ry: 0.68, name: '红白旧汽水罐',
  }));
  addPierCanEntry('红白旧汽水罐', sodaCanRoot, 13.72, 10.95, 0.68);
  const { root: coffeeCanRoot } = zone04Adopt(parkEdgeRoot, HKProps.buildBottlesAndCans(parkEdgeRoot, {
    variant: 'coffeeCan', seed: 592, weathering: 0.76, x: 13.54, y: 0.106, z: 11.16, ry: -0.45, name: '蓝银旧咖啡罐',
  }));
  addPierCanEntry('蓝银旧咖啡罐', coffeeCanRoot, 13.54, 11.16, -0.45);

  // 多褶皱揉皱废纸团（取代低面小白块！）
  const crumpleGeo = new T.IcosahedronGeometry(0.048, 1);
  {
    const pa = crumpleGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const s = 0.74 + Math.abs(Math.sin(i * 4.7)) * 0.42;
      pa.setXYZ(i, pa.getX(i) * s, pa.getY(i) * s * 0.78, pa.getZ(i) * s);
    }
    crumpleGeo.computeVertexNormals();
  }
  const paperWad = mesh(crumpleGeo, newsPrintMat, parkEdgeRoot, true, true);
  paperWad.position.set(13.84, 0.102, 10.80);

  // 4) [HKProps v3.0] 可踢/可扶正中空安全锥（按 0.70m 真高缩放 0.78 居中 y=-0.27，保留原有扶正与推滑物理）
  const coneG = markPierDynamic(group(parkEdgeRoot, 13.35, 0.075, 13.65, '倒地安全锥'));
  const coneInner = group(coneG, 0, 0.145, 0);
  coneInner.rotation.x = 1.44;
  zone04Adopt(coneInner, HKProps.buildUtilityBins(coneInner, {
    y: -0.27, scale: 0.78, variant: 'trafficCone', seed: 415, weathering: 0.65, skipWorldInteract: true,
  }));
  markPierDynamic(coneG);
  zone04StampComposite(coneG, 'zone04/pierCone');
  coneG.rotation.y = -0.75;
  const coneEntry = {
    kind: 'cone', name: '倒地安全锥', g: coneG, inner: coneInner,
    x: 13.35, y: 0.075, z: 13.65, vx: 0, vz: 0, yaw: -0.75, vyaw: 0,
    hw: 0.22, hd: 0.22, h: 0.30, mass: 0.65, fric: 3.8,
    upright: false, tiltCur: 1.44, tiltTgt: 1.44, zone: 'south'
  };
  pierPushables.push(coneEntry);
  window.__pierCone = coneEntry;
  window.__togglePierCone = () => {
    coneEntry.upright = !coneEntry.upright;
    coneEntry.tiltTgt = coneEntry.upright ? 0.0 : 1.44;
    if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('wood', 0.35);
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
      InteractionSystem.showToast(coneEntry.upright ? '你把倒地的旧安全锥重新扶正立好了。' : '你把安全锥推倒在地。', 2200);
    }
  };

  // [HKProps 统一岩石资产] 2 处过渡荒地岩石全量升级为 buildLandscapeRocks 多球体精确碰撞
  zone04Adopt(parkEdgeRoot, HKProps.buildLandscapeRocks(parkEdgeRoot, {
    variant: 'mossBoulder', x: 12.05, y: 0.08, z: 13.85, ry: 0.45, scale: 0.58,
    seed: 585, weathering: 0.72, name: '过渡荒地青苔石A',
  }));
  zone04Adopt(parkEdgeRoot, HKProps.buildLandscapeRocks(parkEdgeRoot, {
    variant: 'rubbleStone', x: 14.32, y: 0.08, z: 11.75, ry: 1.15, scale: 0.52,
    seed: 586, weathering: 0.68, name: '过渡荒地碎岩B',
  }));
  // [HKProps 统一植被资产] 过渡荒地灌木、蒲公英与蕨类全量迁移至 buildGroundFlora
  zone04Adopt(parkEdgeRoot, HKProps.buildGroundFlora(parkEdgeRoot, { variant: 'wildShrub', x: 14.55, y: 0.08, z: 10.18, ry: 0.40, scale: 0.62, seed: 587, weathering: 0.66 }));
  zone04Adopt(parkEdgeRoot, HKProps.buildGroundFlora(parkEdgeRoot, { variant: 'wildShrub', x: 12.75, y: 0.08, z: 14.35, ry: 1.75, scale: 0.70, seed: 588, weathering: 0.64 }));
  zone04Adopt(parkEdgeRoot, HKProps.buildGroundFlora(parkEdgeRoot, { variant: 'dandelion', x: 14.72, y: 0.08, z: 10.58, ry: 0.90, scale: 0.56, seed: 589, weathering: 0.54 }));
  for (const [idx, [fx, fz, sc]] of [
    [11.85, 10.20, 0.52], [13.65, 12.65, 0.56], [12.15, 15.05, 0.52],
    [14.38, 13.02, 0.52], [14.62, 15.18, 0.58], [14.75,  9.25, 0.48],
  ].entries()) {
    if (!isZone04Clear(fx, fz, 0.14)) continue;
    zone04Adopt(parkEdgeRoot, HKProps.buildGroundFlora(parkEdgeRoot, {
      variant: 'fern', x: fx, y: 0.08, z: fz, ry: idx * 1.05, scale: sc, seed: 590 + idx, weathering: 0.64,
    }));
  }
  // 过渡荒地散落秋叶（InstancedMesh 单 DrawCall，零遗留 foliageBuffer）
  {
    const leafGeo = new T.PlaneGeometry(0.095, 0.056);
    leafGeo.rotateX(-Math.PI * 0.5);
    const leafMat = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp, side: T.DoubleSide });
    const leafInst = new T.InstancedMesh(leafGeo, leafMat, 28);
    const dummy = new T.Object3D();
    for (let k = 0; k < 28; k++) {
      dummy.position.set(10.8 + wgRand() * 3.8, 0.082 + (k % 3) * 0.002, 9.4 + wgRand() * 6.2);
      dummy.rotation.set(0, wgRand() * TAU, 0);
      dummy.scale.setScalar(0.85 + wgRand() * 0.45);
      dummy.updateMatrix();
      leafInst.setMatrixAt(k, dummy.matrix);
      leafInst.setColorAt(k, autumnLeafCols[k % 4]);
    }
    leafInst.instanceMatrix.needsUpdate = true;
    if (leafInst.instanceColor) leafInst.instanceColor.needsUpdate = true;
    leafInst.userData.noMerge = true;
    parkEdgeRoot.add(leafInst);
  }
  });
}
})();
