// [SOURCE_SLICE L8414..L8962]
(() => {
  'use strict';

  // [Batch 3] Open-passage volumes migrated out of core/overview/collider_registry.js
  if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerOpenPassage === 'function') {
    [
      { x0: 0.75, x1: 8.20, y0: 4.20, y1: 6.60, z0: -5.50, z1: -3.90 },   // 步行天桥及门洞全程净空
      { x0: 12.24, x1: 13.52, y0: 0.10, y1: 4.25, z0: -5.70, z1: -0.85 }, // 东侧 1F->2F 净空
      { x0: 11.20, x1: 12.36, y0: 2.35, y1: 6.20, z0: -4.90, z1: -1.60 }, // 东侧 2F->3F 净空
      { x0: 10.45, x1: 12.35, y0: -4.30, y1: -1.40, z0: -17.60, z1: -6.80 }, // 河岸排水暗渠与地下通道
    ].forEach((b) => window.HikarizakaZoneAPI.registerOpenPassage(b));
  }

  // ---------------------------------------------------------------------------
  // [Step 3] Zone-02 Architectural Shell Static Boxes — 100% owned by this zone.
  // Migrated verbatim out of core/overview/collider_registry.js (core keeps ZERO
  // hardcoded Zone-02 boxes). All HKProps assets carry their own multi-primitive
  // colliders; no coarse duplicate boxes are registered for them.
  // ---------------------------------------------------------------------------
  const ZONE02_SHELL_BOXES = [
    // East shop building walls (純喫茶ひかり & 古書ひかり堂)
    { id: 'zone02_eastb_north_wall',     x0:  7.78, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1: -5.92 },
    { id: 'zone02_eastb_east_wall',      x0: 13.42, x1: 13.72, y0: 0.0, y1: 6.3, z0: -6.24, z1:  1.20 },
    { id: 'zone02_eastb_west_wall_1f2f', x0:  7.78, x1:  8.08, y0: 0.0, y1: 4.35, z0: -6.24, z1:  1.15 },
    { id: 'zone02_eastb_west_wall_3f_n', x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -6.24, z1: -5.36 },
    { id: 'zone02_eastb_west_wall_3f_s', x0:  7.78, x1:  8.08, y0: 4.35, y1: 6.3, z0: -3.92, z1:  0.05 },
    // Basement shell walls (x: 7.95..13.55, z: -7.25..1.10)
    { id: 'zone02_basement_west_wall',   x0:  7.88, x1:  8.22, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { id: 'zone02_basement_east_wall',   x0: 13.38, x1: 13.70, y0: -4.4, y1: -0.8, z0: -7.25, z1:  1.20 },
    { id: 'zone02_basement_south_wall',  x0:  7.88, x1: 13.70, y0: -4.4, y1: -0.8, z0:  0.88, z1:  1.22 },
    // 1F cafe L-shaped bar counter shell & back-wall coffee cabinet body
    { id: 'zone02_cafe_bar_horizontal',  x0:  9.08, x1: 12.28, y0: 0.15, y1: 1.45, z0: -2.06, z1: -1.24 },
    { id: 'zone02_cafe_bar_vertical',    x0: 11.58, x1: 12.28, y0: 0.15, y1: 1.45, z0: -3.28, z1: -1.85 },
    { id: 'zone02_cafe_back_cabinet',    x0:  8.12, x1: 10.68, y0: 0.15, y1: 2.05, z0: -5.95, z1: -5.54 },
    // 2F street-facing timber sign beam (previously lost on broken legacy call signature)
    { id: 'zone02_eastb_sign_beam',      x0:  7.85, x1: 13.65, y0: 2.41, y1: 2.55, z0:  0.87, z1:  1.03 },
    // East building 1F->2F and 2F->3F stair slabs
    { id: 'zone02_stair_1f2f_low',       x0: 12.42, x1: 13.38, y0: 0.32, y1: 1.05, z0: -2.05, z1: -1.10 },
    { id: 'zone02_stair_1f2f_mid',       x0: 12.42, x1: 13.38, y0: 0.92, y1: 1.68, z0: -3.05, z1: -2.05 },
    { id: 'zone02_stair_1f2f_high',      x0: 12.42, x1: 13.38, y0: 1.58, y1: 2.38, z0: -4.18, z1: -3.05 },
    { id: 'zone02_stair_2f3f_low',       x0: 11.34, x1: 12.26, y0: 2.48, y1: 3.18, z0: -2.70, z1: -1.80 },
    { id: 'zone02_stair_2f3f_mid',       x0: 11.34, x1: 12.26, y0: 3.08, y1: 3.74, z0: -3.65, z1: -2.70 },
    { id: 'zone02_stair_2f3f_high',      x0: 11.34, x1: 12.26, y0: 3.68, y1: 4.35, z0: -4.60, z1: -3.65 },
    // Bookstore 2F/3F stairwell railings
    { id: 'zone02_rail_2f_west',         x0: 12.24, x1: 12.44, y0: 2.48, y1: 3.40, z0: -4.18, z1: -1.04 },
    { id: 'zone02_rail_2f_south',        x0: 12.24, x1: 13.52, y0: 2.48, y1: 3.40, z0: -1.18, z1: -0.98 },
    { id: 'zone02_rail_3f_west',         x0: 11.16, x1: 11.36, y0: 4.38, y1: 5.25, z0: -4.60, z1: -1.72 },
    { id: 'zone02_rail_3f_east',         x0: 12.24, x1: 12.44, y0: 4.38, y1: 5.25, z0: -4.60, z1: -1.70 },
  ];

  function zone02RegisterShellBox(boxDef) {
    const raw = { x0: boxDef.x0, x1: boxDef.x1, y0: boxDef.y0, y1: boxDef.y1, z0: boxDef.z0, z1: boxDef.z1 };
    const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
    const arr = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes))
      ? window.Physics3D.staticBoxes
      : ((window.Hikarizaka && window.Hikarizaka.Physics3D && Array.isArray(window.Hikarizaka.Physics3D.staticBoxes))
        ? window.Hikarizaka.Physics3D.staticBoxes : null);
    if (za && typeof za.registerStaticBox === 'function' && arr) {
      const res = za.registerStaticBox(arr, raw, { role: 'arch_wall' });
      if (res && res.ok) return res;
    }
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBox === 'function') {
      return window.HikarizakaZoneAPI.registerStaticBox(raw, { role: 'arch_wall', id: boxDef.id });
    }
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBoxes === 'function') {
      window.HikarizakaZoneAPI.registerStaticBoxes([raw]);
    }
    return { ok: true };
  }
  for (let bi = 0; bi < ZONE02_SHELL_BOXES.length; bi++) zone02RegisterShellBox(ZONE02_SHELL_BOXES[bi]);

  function zone02Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone02/${root.name || 'prop'}`;
    if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.placeProp === 'function') {
      window.HKRuntime.zoneAssembly.placeProp(parent, root, {
        x: root.position ? root.position.x : 0,
        y: root.position ? root.position.y : 0,
        z: root.position ? root.position.z : 0,
        yaw: root.rotation ? root.rotation.y : 0,
        propSource,
        groundMode: 'preserve',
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

// ----------------------------------------------------------------------------
// 2A. 东侧商铺本区地台、街道、东延积水池、人行道、护栏与北缘地质切面 (x: 7.25..14.80, z: -7.25..7.25)
// ----------------------------------------------------------------------------
(function buildEastShopsGround() {
  const eastShopsGround = group(extRoot, 0, 0, 0, '东侧商铺地台与街道');
  const puddlePoly = (typeof roadPuddlePoly !== 'undefined' && roadPuddlePoly.length) ? roadPuddlePoly : [
    [7.60, 3.70], [9.40, 3.35], [11.80, 3.45], [13.55, 4.10], [14.20, 5.10],
    [13.45, 6.20], [10.80, 6.55], [8.20, 6.30], [7.60, 5.35]
  ];
  surface(eastShopsGround, M.earth, [[7.25, -7.25], [14.80, -7.25], [14.80, 7.25], [7.25, 7.25]], 0.020, [puddlePoly]);
  surface(eastShopsGround, M.asphalt, [[7.25, 1.80], [14.80, 1.80], [14.80, 7.25], [7.25, 7.25]], 0.055, [puddlePoly]);
  edgeWalls(eastShopsGround, M.riverbed, puddlePoly, puddlePoly, 0.050, -0.14, signedArea(puddlePoly) > 0);
  surface(eastShopsGround, M.riverbed, puddlePoly, -0.14);
  for (let i = 0; i < puddlePoly.length; i++) {
    const a = puddlePoly[i], b = puddlePoly[(i + 1) % puddlePoly.length];
    const n = 2 + Math.floor(V(a[0], 0, a[1]).distanceTo(V(b[0], 0, b[1])) * 3.5);
    for (let j = 0; j < n; j++) {
      const f = j / n;
      cobble(eastShopsGround, mix(a[0], b[0], f) + range(-0.07, 0.07), range(-0.02, 0.04), mix(a[1], b[1], f) + range(-0.07, 0.07), range(0.06, 0.16), pick(rockColors), range(0.40, 0.65), true);
    }
  }
  for (let i = 0; i < 36; i++) {
    const x = range(7.65, 14.1), z = range(3.4, 6.5);
    if (inPolygon(x, z, puddlePoly)) cobble(eastShopsGround, x, -0.12, z, range(0.04, 0.13), pick(rockColors), 0.45, true);
  }
  waterSurface(puddlePoly, -0.025, 'pond');

  // 临时旧木门板独木桥（稳稳搭在东侧水洼西岸与浅水间）
  const plankBridge = group(eastShopsGround, 7.75, 0.085, 4.75, '旧木板小桥');
  plankBridge.rotation.set(0.02, 0.24, -0.03);
  for (let i = 0; i < 4; i++) {
    rounded(plankBridge, i % 2 ? M.oak : M.wood, 0, 0, -0.27 + i * 0.18, 2.52, 0.055, 0.165, 0.012);
  }
  box(plankBridge, EM.darkWood, -0.92, -0.035, 0, 0.12, 0.05, 0.72);
  box(plankBridge, EM.darkWood, 0.92, -0.035, 0, 0.12, 0.05, 0.72);
  // 桥头草岸苔藓改用统一资产库 buildGroundFlora
  zone02Adopt(eastShopsGround, HKProps.buildGroundFlora(eastShopsGround, { variant: 'moss', x: 7.06, y: 0.055, z: 4.78, ry: 0.3, scale: 0.40, seed: 150, weathering: 0.64, name: '桥头石缝苔藓' }));
  zone02Adopt(eastShopsGround, HKProps.buildGroundFlora(eastShopsGround, { variant: 'moss', x: 8.42, y: 0.055, z: 5.62, ry: 1.1, scale: 0.34, seed: 151, weathering: 0.66, name: '水洼岸边苔藓' }));

  // 东侧商铺前道路中心虚线（仅绘制在干沥青路面上，绝不浮在水洼上空！）
  for (const [x, z, w, l, rot] of [
    [7.40, 5.18, 0.065, 0.30, Math.PI / 2], [14.55, 5.18, 0.065, 0.42, Math.PI / 2],
  ]) {
    if (!inPolygon(x, z, puddlePoly)) strip(eastShopsGround, M.yellow, x, z, w, l, rot);
  }

  // 东侧建筑人行道地砖与路缘石（x: 7.25..14.4, z: -7.25..2.0）
  for (let i = 0; i < 13; i++) {
    const cb = rounded(eastShopsGround, pick(tileColors), 7.55 + i * 0.54, 0.125, 1.92, 0.50, range(0.17, 0.22), 0.24, 0.022);
    cb.rotation.y = range(-0.04, 0.04);
  }
  for (let ix = 0; ix < 13; ix++) {
    for (let iz = 0; iz < 17; iz++) {
      const x = 7.55 + ix * 0.52, z = -6.85 + iz * 0.52;
      if ((x > 7.8 && x < 13.7 && z > -6.2 && z < 1.2) || random() < 0.10) continue;
      box(eastShopsGround, pick(tileColors), x, 0.095, z, 0.49, range(0.095, 0.145), 0.49);
    }
  }
  // [v3.2 公共资产还原] 2 段临街歪斜护栏（分配不同 damageMode: dent / brokenMid 与不同 seed，精确贴沥青地面 y=0.055）
  zone02Adopt(eastShopsGround, HKProps.buildGuardrail(eastShopsGround, { variant: 'standard', damageMode: 'dent',      x:  8.65, y: 0.055, z: 2.42, ry:  0.14, seed: 201, weathering: 0.72 }));
  zone02Adopt(eastShopsGround, HKProps.buildGuardrail(eastShopsGround, { variant: 'waveBeam', damageMode: 'brokenMid', x: 11.45, y: 0.055, z: 2.52, ry: -0.18, seed: 202, weathering: 0.86 }));
  // 临街人行道昭和细节：店门旁可掀盖送奶箱 + 东角可开盖铁皮垃圾桶（精确贴人行道砖面 y=0.14）
  zone02Adopt(eastShopsGround, HKProps.buildCratesAndBoxes(eastShopsGround, { variant: 'milkBox',  x:  7.58, y: 0.14, z: -1.12, ry: -Math.PI / 2, seed: 203, weathering: 0.65 }));
  zone02Adopt(eastShopsGround, HKProps.buildUtilityBins(eastShopsGround,    { variant: 'trashBin', x: 14.08, y: 0.14, z:  1.42, ry: -0.25,       seed: 204, weathering: 0.76 }));
  // 北缘切面（为东侧书店地下室 x: 7.95..13.55 敞开剖面！）
  buildCutWall(14.80, -7.25, 13.55, -7.25, 0.04, -4.75, 4, eastShopsGround);
  buildCutWall(13.55, -7.25, 7.95, -7.25, 0.04, -0.88, 10, eastShopsGround);
  buildCutWall(7.95, -7.25, 7.25, -7.25, 0.04, -4.75, 4, eastShopsGround);
  box(eastShopsGround, M.base, 11.025, -4.58, 0.0, 7.55, 0.35, 14.50);
  // #2 深层实心岩土（南半街区 x: 7.25..14.80, z: 1.06..7.25 + 地下室西/东两侧隔土）
  box(eastShopsGround, M.soil, 11.025, -2.99, 4.155, 7.55, 2.82, 6.19);
  box(eastShopsGround, M.soil,  7.580, -2.99, -3.05, 0.66, 2.82, 8.20);
  box(eastShopsGround, M.soil, 14.185, -2.99, -3.05, 1.23, 2.82, 8.20);
})();

// ----------------------------------------------------------------------------
// 2. 东侧建筑：純喫茶「ひかり」& 古書「ひかり堂」三层剖面（零穿模屋顶 + 完整内饰）
// ----------------------------------------------------------------------------
const eastBldg = group(extRoot, 0, 0, 0, '純喫茶ひかり与旧书店');

// 三层剖面楼板（带破损断口与露出钢筋）
const eFloor1 = [[7.82, -6.18], [13.68, -6.18], [13.68, 1.18], [7.82, 1.18]];
const eFloor2 = [
  [7.84, -6.15], [13.65, -6.15], [13.65, -0.35], [12.85, -0.10], [11.90, -0.45],
  [10.80, -0.15], [9.65, -0.58], [8.70, -0.25], [7.84, -0.40]
];
const eFloor3 = [
  [7.84, -6.15], [13.65, -6.15], [13.65, -1.45], [12.40, -1.25], [11.45, -1.75],
  [10.20, -1.35], [9.10, -1.85], [7.84, -1.55]
];
// 固定第一人称上楼台阶规范（后续第一人称漫游可直接读取该标准参数）
const STAIR_SPEC = { stepH: 0.20, stepD: 0.28, width: 0.90, railH: 0.85 };
const eBasementHatch = [[12.42, -5.58], [13.38, -5.58], [13.38, -4.62], [12.42, -4.62]]; // 1F 楼梯后方通往地下室的活板门洞！
const eStairHole2 = [[12.36, -4.16], [13.45, -4.16], [13.45, -1.10], [12.36, -1.10]]; // 北缘严丝合缝贴齐 1F->2F 顶阶 zEnd=-4.18，消除踏步空隙！
// 2F->3F 楼梯平行错位至 x = 11.80（x: 11.30..12.30），北缘贴齐顶阶 zEnd=-4.60！
const eStairHole3 = [[11.28, -4.58], [12.32, -4.58], [12.32, -1.72], [11.28, -1.72]];
slab(eastBldg, eFloor1, 0.32, 0.24, M.mortar, M.broken, [eBasementHatch]);
slab(eastBldg, eFloor2, 2.48, 0.24, M.slab, M.broken, [eStairHole2]);
slab(eastBldg, eFloor3, 4.38, 0.24, M.slab, M.broken, [eStairHole3]);
chipRebar(eastBldg, eFloor2.slice(3), 2.48, 14);
chipRebar(eastBldg, eFloor3.slice(3), 4.38, 14);

// 逐块地板砖（避开所有楼梯井与地下室活板门洞！）
for (const [poly, yTop, step, hole] of [[eFloor1, 0.32, 0.42, eBasementHatch], [eFloor2, 2.48, 0.48, eStairHole2], [eFloor3, 4.38, 0.50, eStairHole3]]) {
  for (let x = 8.05; x < 13.5; x += step) {
    for (let z = -5.95; z < 1.0; z += step) {
      if (!inPolygon(x, z, poly) || (hole && inPolygon(x, z, hole)) || random() < 0.14) continue;
      box(eastBldg, pick(tileColors), x, yTop + 0.014, z, step * 0.93, range(0.022, 0.036), step * 0.93);
    }
  }
}

// 符合 STAIR_SPEC 规范的连贯实体木楼梯（无踏步缝隙 + 两侧斜梁 + 零穿模落步栏杆！）
function buildEastStair(yStart, yEnd, zStart, sx = 12.90) {
  const w = STAIR_SPEC.width;
  const n = Math.round((yEnd - yStart) / STAIR_SPEC.stepH);
  const dy = (yEnd - yStart) / n;
  const dz = -STAIR_SPEC.stepD;
  const zEnd = zStart + n * dz;
  // 连贯实体阶梯（每级向下咬合至前一级底面，杜绝任何缝隙！）
  for (let i = 0; i < n; i++) {
    const yTop = yStart + (i + 1) * dy;
    const stepThick = dy * 1.42;
    const sz = zStart + (i + 0.5) * dz;
    box(eastBldg, EM.darkWood, sx, yTop - stepThick * 0.5, sz, w, stepThick, STAIR_SPEC.stepD + 0.02);
    // 浅色木质踏面防滑板（略突出 1.5cm）
    box(eastBldg, EM.trimWood, sx, yTop - 0.018, sz + 0.01, w + 0.01, 0.036, STAIR_SPEC.stepD + 0.035);
  }
  // 两侧贯通木质斜梁（Stringer，彻底封闭阶梯侧面与底部）
  const runZ = Math.abs(zEnd - zStart), riseY = yEnd - yStart;
  const diagLen = Math.hypot(runZ, riseY);
  const slopeAng = Math.atan2(riseY, runZ);
  for (const side of [-1, 1]) {
    const str = box(eastBldg, EM.darkWood, sx + side * (w * 0.5 + 0.025), (yStart + yEnd) * 0.5 - 0.08, (zStart + zEnd) * 0.5, 0.055, 0.24, diagLen + 0.12, true);
    str.rotation.x = slopeAng;
  }
  // 左侧纤细木扶手与落于踏面上的细立柱（绝不刺穿楼板！）
  const rx = sx - w * 0.5 - 0.025;
  const z0 = zStart + 0.5 * dz, y0 = yStart + dy;
  const z1 = zStart + (n - 0.5) * dz, y1 = yEnd;
  cylinder(eastBldg, EM.trimWood, [rx, y0 + STAIR_SPEC.railH, z0], [rx, y1 + STAIR_SPEC.railH, z1], 0.022, 6);
  // 首末起步柱 + 中段 2 根细立柱，均严丝合缝立在踏步顶面上！
  for (const idx of [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1]) {
    const pz = zStart + (idx + 0.5) * dz;
    const pyStep = yStart + (idx + 1) * dy;
    const f = idx / (n - 1);
    const pyTop = mix(y0 + STAIR_SPEC.railH, y1 + STAIR_SPEC.railH, f);
    const isEnd = (idx === 0 || idx === n - 1);
    cylinder(eastBldg, isEnd ? EM.trimWood : M.steel, [rx, pyStep, pz], [rx, pyTop, pz], isEnd ? 0.022 : 0.013, 6);
  }
}
buildEastStair(0.32, 2.48, -1.10, 12.90); // 1F->2F 靠东墙上行，止于 2F 北平台 z = -4.18
buildEastStair(2.48, 4.38, -1.80, 11.80); // 2F->3F 平行错位在西侧一跨上行，绝不挡住 1F 上楼通道！

// [书店 2F & 3F 楼梯井安全围栏 + 断口处折断破损效果！]
(function buildEastStairwellRailings() {
  function railSeg(x0, z0, x1, z1, yBase, brokenEnd = false) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const nPost = Math.max(2, Math.round(len / 0.65) + 1);
    for (let i = 0; i < nPost; i++) {
      const f = i / (nPost - 1);
      const px = mix(x0, x1, f), pz = mix(z0, z1, f);
      const isLastBroken = brokenEnd && i === nPost - 1;
      const h = isLastBroken ? 0.56 : 0.84;
      const tiltX = isLastBroken ? 0.24 : 0, tiltZ = isLastBroken ? 0.22 : 0;
      cylinder(eastBldg, EM.trimWood, [px, yBase, pz], [px + tiltX * 0.4, yBase + h, pz + tiltZ * 0.4], 0.024, 6);
    }
    const endYTop = brokenEnd ? yBase + 0.56 : yBase + 0.84;
    const endYMid = brokenEnd ? yBase + 0.30 : yBase + 0.44;
    cylinder(eastBldg, EM.trimWood, [x0, yBase + 0.84, z0], [x1 + (brokenEnd ? 0.08 : 0), endYTop, z1 + (brokenEnd ? 0.08 : 0)], 0.028, 6);
    cylinder(eastBldg, M.steel,     [x0, yBase + 0.44, z0], [x1 + (brokenEnd ? 0.06 : 0), endYMid, z1 + (brokenEnd ? 0.06 : 0)], 0.015, 6);
  }
  // 2F 楼梯井(eStairHole2: x 12.36..13.45, z -4.16..-1.10)：西侧护栏 + 南端沿楼板边缘护栏（南东端临近断口折损）
  railSeg(12.34, -4.16, 12.34, -1.10, 2.48, false);
  railSeg(12.34, -1.08, 13.46, -1.08, 2.48, true);
  // 3F 楼梯井(eStairHole3: x 11.28..12.32, z -4.58..-1.72)：西侧与东侧护栏，均在 z=-1.72 处随 3F 锯齿断口直接断开折损！
  railSeg(11.26, -4.58, 11.26, -1.78, 4.38, true);
  railSeg(12.34, -4.58, 12.34, -1.74, 4.38, true);
  // 3F 楼梯井断口折断悬垂的半截木扶手与外露铁件
  cylinder(eastBldg, EM.trimWood, [11.34, 4.94, -1.70], [11.78, 4.62, -1.32], 0.026, 6);
  cylinder(eastBldg, M.rust,      [12.40, 4.92, -1.66], [12.74, 4.55, -1.24], 0.018, 5);
})();

// 1F 楼梯正后方掀开的地下室木活板门与直通地下室的锈蚀铁爬梯！
const hatchFrame = group(eastBldg, 12.90, 0.34, -5.10, '地下室活板门');
box(hatchFrame, EM.darkWood, 0, 0, -0.50, 1.04, 0.07, 0.07);
box(hatchFrame, EM.darkWood, 0, 0,  0.50, 1.04, 0.07, 0.07);
box(hatchFrame, EM.darkWood, -0.50, 0, 0, 0.07, 0.07, 1.04);
box(hatchFrame, EM.darkWood,  0.50, 0, 0, 0.07, 0.07, 1.04);
const hatchLid = group(hatchFrame, -0.48, 0.04, 0);
hatchLid.rotation.z = 1.18; // 半掀开的木活板门盖
box(hatchLid, EM.trimWood, 0.46, 0, 0, 0.92, 0.055, 0.92, true);
torus(hatchLid, M.rust, 0.78, 0.05, 0, 0.055, 0.012, 8); // 锈蚀铁拉环
// 竖直铁爬梯（从 1F y=+0.72 扶手直通地下室地面 y=-4.25！）
for (const lz of [-5.32, -4.88]) {
  cylinder(eastBldg, M.rust, [13.34, -4.25, lz], [13.34, 0.72, lz], 0.024, 6);
}
for (let ly = -4.02; ly <= 0.45; ly += 0.32) {
  cylinder(eastBldg, M.steel, [13.34, ly, -5.32], [13.34, ly, -4.88], 0.015, 6);
}

// 外墙（严格止于檐口 y = 6.10，所有窗户均为真开洞镂空！）
// 北墙（背立面 z = -6.08）：1F 实墙，2F/3F 在 x=9.4 与 x=12.1 真开 4 扇透光窗洞！
box(eastBldg, EM.stucco, 10.75, 1.40, -6.08, 5.88, 2.16, 0.24, true); // 1F 背墙 y: 0.32..2.48
for (const [yBot, yTop, winY, winH] of [[2.48, 4.38, 3.45, 1.22], [4.38, 6.10, 5.18, 1.22]]) {
  const wBot = winY - winH * 0.5, wTop = winY + winH * 0.5;
  // 窗台下墙与窗洞上过梁
  box(eastBldg, EM.stucco, 10.75, (yBot + wBot) * 0.5, -6.08, 5.88, wBot - yBot, 0.24, true);
  box(eastBldg, EM.stucco, 10.75, (wTop + yTop) * 0.5, -6.08, 5.88, yTop - wTop, 0.24, true);
  // 三个实体窗间墙垛（留出 x=8.725..10.075 和 x=11.425..12.775 两个真窗洞！）
  for (const [x0, x1] of [[7.81, 8.725], [10.075, 11.425], [12.775, 13.69]]) {
    box(eastBldg, EM.stucco, (x0 + x1) * 0.5, winY, -6.08, x1 - x0, winH, 0.24, true);
  }
  for (const wx of [9.4, 12.1]) {
    completeWindow(eastBldg, wx, winY, -6.06, 1.35, winH, Math.floor(wx * 3 + winY * 7));
  }
}
// 东墙（x = 13.56）
box(eastBldg, EM.stucco, 13.56, 3.20, -2.55, 0.24, 5.80, 7.20, true);
// 已按要求移除书店外墙红砖贴图，保留纯混凝土碎裂质感
// 西墙（临街 x = 7.92）：1F 在 z=-3.72..-1.88 真开大橱窗，南端靠近弹坑直接锯齿状碎裂豁口+密集外露钢筋（与老楼断墙工艺一致！）
box(eastBldg, EM.stucco, 7.92, 0.58, -3.52, 0.24, 0.54, 5.26, true);  // 1F 橱窗下矮墙（南端至 z=-0.89 处被炸碎！）
box(eastBldg, EM.stucco, 7.92, 1.54, -4.94, 0.24, 1.38, 2.44, true);  // 1F 橱窗北段实墙 z: -6.16..-3.72
// 1F～2F 靠近弹坑的锯齿碎裂破损西墙（ExtrudeGeometry 真实爆破豁口，去掉生硬红砖补丁！）
(function buildShatteredWestWall() {
  const sh = new T.Shape();
  // 局部坐标 u = -z（北向为正），v = y
  sh.moveTo(1.88, 0.85);   // z = -1.88, y = 0.85 (橱窗南缘)
  sh.lineTo(1.88, 4.38);   // 2F 顶部 z = -1.88
  sh.lineTo(-0.22, 4.38);  // 2F 南缘至 z = +0.22 开始向内碎裂崩塌！
  sh.lineTo(-0.48, 3.72);
  sh.lineTo(-0.08, 3.18);
  sh.lineTo(-0.36, 2.52);
  sh.lineTo(0.28,  2.14);  // 1F 近坑处大豁口向内凹进至 z = -0.28
  sh.lineTo(0.62,  1.65);
  sh.lineTo(0.32,  1.12);
  sh.lineTo(0.88,  0.32);  // 墙脚碎裂至 z = -0.88
  sh.lineTo(1.88,  0.32);
  sh.closePath();
  const geo = new T.ExtrudeGeometry(sh, { depth: 0.24, bevelEnabled: false });
  const m = mesh(geo, [EM.stucco, M.broken], eastBldg, true, true);
  m.rotation.y = Math.PI / 2;
  m.position.set(7.80, 0, 0);
  outline(m, lineInk, 26);
  // 沿着真实锯齿碎裂断面密集伸出弯折锈蚀钢筋！
  const jaggedPts = [
    [7.92, 4.12, 0.34], [7.92, 3.72, 0.48], [7.92, 3.40, 0.22], [7.92, 3.05, 0.14],
    [7.92, 2.65, 0.32], [7.92, 2.26, -0.10], [7.92, 1.92, -0.45], [7.92, 1.56, -0.58],
    [7.92, 1.18, -0.34], [7.92, 0.76, -0.62], [7.92, 0.44, -0.82],
  ];
  for (let i = 0; i < jaggedPts.length; i++) {
    const [rx, ry, rz] = jaggedPts[i];
    const dz = 0.28 + (i % 3) * 0.14;
    const dy = (i % 2 ? -0.12 : 0.09) + Math.sin(i * 2.1) * 0.06;
    const dx = (i % 3 - 1) * 0.08;
    curve(eastBldg, M.rust, [[rx, ry, rz], [rx + dx * 0.5, ry + dy * 0.4, rz + dz * 0.55], [rx + dx, ry + dy, rz + dz]], 0.015, 6, 4);
  }
  // 豁口下方散落的崩塌混凝土碎块与折断墙垛
  for (const [rx, rz, sx, sy, sz, mat] of [
    [7.62, 0.55, 0.42, 0.22, 0.36, M.broken],   [7.32, 0.92, 0.34, 0.16, 0.28, M.concrete],
    [7.86, -0.15, 0.38, 0.20, 0.32, M.broken],  [7.48, 0.12, 0.28, 0.14, 0.24, M.slab],
    [8.22, 0.72, 0.44, 0.24, 0.34, M.broken],   [8.58, 1.08, 0.32, 0.15, 0.26, M.concrete],
    [7.95, 1.24, 0.36, 0.18, 0.28, M.broken],   [7.18, 0.42, 0.24, 0.12, 0.22, M.slab],
  ]) {
    const rb = box(eastBldg, mat, rx, 0.09 + sy * 0.42, rz, sx, sy, sz, true);
    rb.rotation.set(rx * 0.7, rz * 1.9, (rx + rz) * 0.5);
  }
})();
box(eastBldg, EM.stucco, 7.92, 3.30, -4.02, 0.24, 2.16, 4.28, true);  // 2F 北段完好墙 z: -6.16..-1.88
box(eastBldg, EM.stucco, 7.92, 5.24, -5.75, 0.24, 1.72, 0.75, true);  // 3F 天桥北垛
box(eastBldg, EM.stucco, 7.92, 5.24, -2.58, 0.24, 1.72, 2.64, true);  // 3F 天桥南墙（南端自然止于断口 z=-1.26）
// 1F 临街橱窗与木柱框架（真镂空！）
for (const wz of [-5.8, -3.76, -1.84]) box(eastBldg, EM.trimWood, 7.88, 1.52, wz, 0.14, 1.44, 0.14);
const wWin = group(eastBldg, 7.92, 1.54, -2.80);
wWin.rotation.y = -Math.PI / 2;
completeWindow(wWin, 0, 0, 0, 1.82, 1.36, 1);

// 木构焦糖色腰线横梁与招牌「純喫茶 ひかり」（腰梁静态盒已在上方 zone02RegisterShellBox 登记）
box(eastBldg, EM.trimWood, 10.75, 2.48, 0.95, 5.80, 0.14, 0.16);
// [HKProps SSOT] 临街「純喫茶 ひかり」木构横匾与双鹅颈灯改由 buildRetroSignboard('cafeSign') 原版壁挂资产构建
zone02Adopt(eastBldg, HKProps.buildRetroSignboard(eastBldg, {
  variant: 'cafeSign', x: 7.80, y: 2.17, z: -0.65, ry: -Math.PI / 2,
  seed: 298, weathering: 0.42, name: '純喫茶ひかり招牌',
}));

// 步行天桥东端断口衔接（与原步行天桥 x=5.88, z=-5.45..-4.05, y=4.38 精准对齐！）
const bridgeEast = [[6.92, -5.45], [7.90, -5.45], [7.90, -4.05], [7.08, -4.05], [6.84, -4.55], [7.12, -4.95]];
slab(eastBldg, bridgeEast, 4.38, 0.28, M.cold, M.broken);
chipRebar(eastBldg, [[6.92, -5.3], [6.88, -4.7], [7.05, -4.2]], 4.38, 9, true);
for (const bz of [-5.36, -4.16]) {
  for (let i = 0; i < 3; i++) {
    const post = box(eastBldg, i % 2 ? M.steel : M.rust, 7.12 + i * 0.32, 4.68, bz, 0.032, 0.56, 0.038);
    post.rotation.z = range(-0.14, 0.12);
  }
  curve(eastBldg, M.steel, [[7.88, 4.98, bz], [7.42, 4.95, bz], [6.96, 4.82, bz + 0.05]], 0.025, 10);
}
// 横跨天桥断口的垂落电线与藤蔓（藤蔓改由 HKProps.buildWallVinesAndIvy 原版垂帘资产）
curve(eastBldg, M.dark, [[5.65, 4.88, -4.18], [6.32, 4.18, -4.16], [7.02, 4.84, -4.14]], 0.015, 16, 5);
zone02Adopt(eastBldg, HKProps.buildWallVinesAndIvy(eastBldg, {
  variant: 'hangingCurtain', x: 7.80, y: 2.30, z: -4.12, ry: -Math.PI / 2,
  scale: 0.82, seed: 149, weathering: 0.72, name: '天桥断口垂落藤蔓',
}));

// 零穿模人字双坡波形瓦屋顶（覆盖西段 x: 7.7..12.1，屋脊 z = -3.60, y = 7.02，瓦片顺坡向外倾斜！）
box(eastBldg, EM.trimWood, 9.90, 7.04, -3.60, 4.58, 0.16, 0.22, true);
const northRoofG = group(eastBldg, 9.90, 6.60, -4.92);
northRoofG.rotation.x = -0.315; // 北坡：南高（接屋脊）北低（向外檐排水）
box(northRoofG, EM.roofMetal, 0, 0, 0, 4.48, 0.09, 2.78, true);
for (let i = 0; i < 18; i++) {
  box(northRoofG, i % 5 === 0 ? EM.roofRust : EM.roofMetal, -2.14 + i * 0.252, 0.065, 0, 0.11, 0.045, 2.82);
}
const southRoofG = group(eastBldg, 10.92, 6.64, -2.47);
southRoofG.rotation.x = 0.315; // 南坡：北高（接屋脊）南低（向外檐排水）
box(southRoofG, EM.roofMetal, 0, 0, 0, 2.40, 0.09, 2.36, true);
for (let i = 0; i < 10; i++) {
  box(southRoofG, i % 4 === 0 ? EM.roofRust : EM.roofMetal, -1.08 + i * 0.24, 0.065, 0, 0.11, 0.045, 2.40);
}
// 严丝合缝对齐东西两侧三角山墙（panel 的 front=+0.12, depth=0.24 严格居中于 x=7.92 与 x=12.06！）
const westGable = group(eastBldg, 7.92, 0, 0);
westGable.rotation.y = Math.PI / 2;
panel(westGable, [[1.32, 6.08], [6.18, 6.08], [3.60, 7.04]], 0.12, 0.24, EM.stucco, M.broken);
// 西山墙昭和木百叶阁楼通风圆窗
cylinder(eastBldg, EM.trimWood, [7.78, 6.52, -3.60], [7.84, 6.52, -3.60], 0.22, 14).rotation.z = Math.PI / 2;
cylinder(eastBldg, M.dark, [7.77, 6.52, -3.60], [7.82, 6.52, -3.60], 0.16, 12).rotation.z = Math.PI / 2;
for (let i = -2; i <= 2; i++) box(eastBldg, EM.trimWood, 7.77, 6.52 + i * 0.055, -3.60, 0.03, 0.018, 0.28);
const eastGable = group(eastBldg, 12.06, 0, 0);
eastGable.rotation.y = Math.PI / 2;
panel(eastGable, [[1.32, 6.08], [6.18, 6.08], [3.60, 7.04]], 0.12, 0.24, EM.stucco, M.broken);

// 随机边缘破损墙体装饰生成器（类似随机碎玻璃，自动生成参差混凝土残口、露砖与弯折钢筋！）
function buildBrokenWallEdge(parent, xPos, zEdge, yBot, yTop, seed) {
  let st = Math.abs(Math.floor(seed * 9973)) % 2147483647 || 1;
  const sr = () => { st = (st * 16807) % 2147483647; return (st - 1) / 2147483646; };
  const jr = (a, b) => a + (b - a) * sr();
  const g = group(parent, xPos, 0, 0);
  g.rotation.y = Math.PI / 2;
  const pts = [[-zEdge, yBot]];
  const segs = 12;
  for (let i = 0; i <= segs; i++) {
    const y = mix(yBot, yTop, i / segs);
    const zJit = zEdge + jr(0.05, 0.34) * (0.4 + 0.6 * Math.sin((i / segs) * Math.PI));
    pts.push([-zJit, y]);
    if (i > 1 && i < segs - 1 && sr() < 0.45) {
      curve(parent, M.rust, [[xPos, y, zJit - 0.08], [xPos + jr(-0.04, 0.04), y - jr(0.02, 0.12), zJit + jr(0.18, 0.42)]], 0.014, 6, 4);
    }
  }
  pts.push([-zEdge, yTop]);
  panel(g, pts, 0.12, 0.24, EM.stucco, M.broken);
  // 已移除红砖贴图，保留纯混凝土断口与钢筋质感
}
// 已彻底删除图1标号①处多余的西墙1F-2F残片薄墙 (z=1.04)，由真实碎裂西墙直接收口！
buildBrokenWallEdge(eastBldg, 7.92, -1.26, 4.38, 6.08, 73);
buildBrokenWallEdge(eastBldg, 13.56, 1.04, 0.35, 6.08, 109);

// 屋顶内部暴露木椽子（西侧坍塌处可见，与南坡同向顺坡倾斜）
for (let i = 0; i < 4; i++) {
  const rafter = box(eastBldg, EM.trimWood, 8.10 + i * 0.52, 6.64, -2.49, 0.08, 0.10, 2.30);
  rafter.rotation.x = 0.315;
}

// 东端平屋顶混凝土设备台（x: 12.10..13.70, y = 6.16）+ 锈蚀水塔 + 爬梯 + 电视天线
box(eastBldg, M.cold, 12.90, 6.08, -4.20, 1.65, 0.22, 4.05, true);
box(eastBldg, M.concrete, 12.90, 6.32, -6.12, 1.65, 0.28, 0.16, true);

// [v62] 路边建筑(純喫茶ひかり)北侧空白外墙精修：真凹陷水泥剥落红砖 + 零悬空攀墙入窗藤蔓 + 精修昭和电表箱 + 废弃空调锈支架
(function addEastBldgNorthWallDecay() {
  const nwG = group(eastBldg, 0, 0, 0, '东建筑北墙破败细节');
  const stainMat  = toon(0x525751, { paint: 'rough' });
  const rustStain = toon(0x6e4f3a, { paint: 'rough' });

  // 1) 两处真凹陷锯齿水泥剥落红砖（复用升级版 brickReveal，与主建筑统一高质量断面！）
  brickReveal(nwG,  9.38, 1.08, -6.205, 0.86, 0.62, Math.PI);
  brickReveal(nwG, 12.22, 0.92, -6.205, 0.74, 0.52, Math.PI);
  // 剥落口正下方墙根散落的几块脱落水泥皮碎渣
  for (const [cx, cz, s] of [[9.18, -6.28, 0.09], [9.52, -6.32, 0.07], [12.08, -6.29, 0.08], [12.36, -6.27, 0.06]]) {
    const ch = box(nwG, M.concrete, cx, 0.34, cz, s * 1.2, 0.025, s, true);
    ch.rotation.set(0.12, cx * 3.1, -0.08);
  }

  // 2) 窗台与屋檐下方的微弱风化雨渍条纹
  for (const [wx, wy, ww, wh, isRust] of [
    [ 8.95, 2.15, 0.26, 1.20, false],
    [11.45, 2.10, 0.30, 1.30, false],
    [12.85, 2.35, 0.20, 1.10, true],
    [ 8.22, 5.50, 0.30, 0.85, false],
  ]) {
    box(nwG, isRust ? rustStain : stainMat, wx, wy, -6.188, ww, wh, 0.008, false);
  }

  // 3) 左侧转角铁皮落水管 + 4) 北墙可开门昭和电表箱 + 5) 壁挂空调外机与三角铁支架（全部升级为 HKProps v3.2 显式贴墙资产！）
  zone02Adopt(nwG, HKProps.buildWallUtilities(nwG,  { variant: 'drainPipeSet', x:  8.06, y: 0.14, z: -6.20, ry: Math.PI, seed: 205, weathering: 0.82 }));
  zone02Adopt(nwG, HKProps.buildPipesAndValves(nwG, { variant: 'wallMeterBox', x: 10.78, y: 1.62, z: -6.20, ry: Math.PI, seed: 206, weathering: 0.78 }));
  zone02Adopt(nwG, HKProps.buildAcOutdoorUnit(nwG,  { variant: 'wallBracket',  x: 13.02, y: 1.72, z: -6.20, ry: Math.PI, seed: 207, weathering: 0.85 }));

  // 6) 零悬空攀墙藤蔓（改用统一资产库 buildWallVinesAndIvy 原版攀墙/转角藤蔓）
  zone02Adopt(nwG, HKProps.buildWallVinesAndIvy(nwG, {
    variant: 'wallClimber', x: 8.35, y: 0.32, z: -6.20, ry: Math.PI,
    scale: 0.78, seed: 73, weathering: 0.74, name: '北墙攀墙藤蔓',
  }));
  zone02Adopt(nwG, HKProps.buildWallVinesAndIvy(nwG, {
    variant: 'cornerWrap', x: 13.28, y: 0.32, z: -6.20, ry: Math.PI,
    scale: 0.62, seed: 89, weathering: 0.78, name: '空调支架转角攀藤',
  }));
})();
box(eastBldg, M.concrete, 13.64, 6.32, -4.20, 0.16, 0.28, 4.00, true);
const tankG = group(eastBldg, 12.90, 6.19, -4.85, '天台水塔');
for (const [lx, lz] of [[-0.32, -0.32], [0.32, -0.32], [-0.32, 0.32], [0.32, 0.32]]) {
  cylinder(tankG, M.rust, [lx, 0, lz], [lx * 0.85, 0.50, lz * 0.85], 0.045, 6);
}
cylinder(tankG, M.steel, [0, 0.48, 0], [0, 1.62, 0], 0.54, 16);
torus(tankG, M.rust, 0, 0.78, 0, 0.55, 0.025, 20).rotation.x = Math.PI / 2;
torus(tankG, M.rust, 0, 1.28, 0, 0.55, 0.025, 20).rotation.x = Math.PI / 2;
cylinder(tankG, M.cold, [0, 1.62, 0], [0, 1.78, 0], 0.58, 16);
// 歪斜电视天线
const tvAnt = group(eastBldg, 12.55, 6.19, -2.75);
tvAnt.rotation.z = 0.14;
cylinder(tvAnt, M.steel, [0, 0, 0], [0, 1.55, 0], 0.022, 6);
cylinder(tvAnt, M.steel, [-0.45, 1.35, 0], [0.45, 1.35, 0], 0.014, 5);
for (let i = 0; i < 4; i++) cylinder(tvAnt, M.rust, [-0.32 + i * 0.22, 1.35, -0.26], [-0.32 + i * 0.22, 1.35, 0.26], 0.01, 4);

// 1F 内饰：昭和純喫茶「ひかり」（移除不自然的悬空积水，保留干燥复古瓷砖与边角苔藓！）
zone02Adopt(eastBldg, HKProps.buildGroundFlora(eastBldg, { variant: 'moss', x: 8.35, y: 0.32, z: 0.72, ry: 0.5, scale: 0.32, seed: 152, weathering: 0.68, name: '吧台墙角苔藓' }));
zone02Adopt(eastBldg, HKProps.buildGroundFlora(eastBldg, { variant: 'moss', x: 12.25, y: 0.32, z: 0.85, ry: 1.3, scale: 0.28, seed: 153, weathering: 0.70, name: '柜台角苔藓' }));
// L型深木吧台
rounded(eastBldg, EM.darkWood, 10.65, 0.78, -1.65, 2.95, 0.86, 0.62, 0.03);
rounded(eastBldg, EM.trimWood, 10.65, 1.22, -1.65, 3.05, 0.07, 0.72, 0.02);
rounded(eastBldg, EM.darkWood, 11.95, 0.78, -2.55, 0.58, 0.86, 1.35, 0.03);
// 吧台上老式保温壶与昭和玻璃甜品展示柜（全部改用 HKProps 原版资产：cafeDessertSet + cafeShowcase）
zone02Adopt(eastBldg, HKProps.buildCafeDessertSet(eastBldg, {
  variant: 'thermos', x: 9.75, y: 1.255, z: -1.62, ry: 0.25,
  seed: 252, weathering: 0.44, name: '吧台昭和保温咖啡壶',
}));
zone02Adopt(eastBldg, HKProps.buildCafeShowcase(eastBldg, {
  variant: 'cafe', x: 11.25, y: 1.255, z: -1.65, ry: 0,
  seed: 250, weathering: 0.44, name: '純喫茶甜品玻璃展示柜',
}));
// 4把红绒高脚凳（HKProps cafeStool，全部平稳落于 1F 地板 y=0.34）
for (let i = 0; i < 4; i++) {
  zone02Adopt(eastBldg, HKProps.buildSeating(eastBldg, {
    variant: 'cafeStool', x: 9.55 + i * 0.64, y: 0.34, z: -0.92,
    ry: i * 0.55, seed: 210 + i, weathering: 0.42 + i * 0.09,
  }));
}
// 1F 吧台昭和拨盘座机 + 临西橱窗复古卡座角（双人沙发 + 喫茶方桌）
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg, { variant: 'rotaryPhone', x: 10.28, y: 1.255, z: -1.65, ry: 0.16, seed: 217, weathering: 0.68 }));
zone02Adopt(eastBldg, HKProps.buildSeating(eastBldg,         { variant: 'retroSofa',   x:  8.48, y: 0.34,  z: -3.55, ry: Math.PI / 2, seed: 215, weathering: 0.55 }));
zone02Adopt(eastBldg, HKProps.buildTablesAndDesks(eastBldg,  { variant: 'cafeTable',  x:  9.38, y: 0.34,  z: -3.55, ry: 0.04, seed: 216, weathering: 0.52 }));
// 后墙咖啡柜三层开放货架（建筑木壳保留；货架商品全部改由 HKProps.buildBottlesAndCans 静态资产刷新）
box(eastBldg, EM.darkWood, 9.4, 1.15, -5.65, 2.4, 1.65, 0.42, true);
for (let row = 0; row < 3; row++) {
  box(eastBldg, EM.trimWood, 9.4, 0.66 + row * 0.42, -5.36, 2.36, 0.04, 0.18, true);
}
(function populateCafeShelfAssets() {
  const shelfPlan = [
    // row 0 (y = 0.68)
    { variant: 'sakeBottle',   row: 0, col: 0, ry:  0.18, seed: 260, weathering: 0.58, name: '货架·昭和清酒瓶' },
    { variant: 'coffeeCan',    row: 0, col: 2, ry: -0.32, seed: 261, weathering: 0.62, name: '货架·深焙珈琲豆铁罐' },
    { variant: 'ramuneBottle', row: 0, col: 3, ry:  0.44, seed: 262, weathering: 0.54, name: '货架·蓝玻璃弹珠汽水瓶' },
    { variant: 'sodaCan',      row: 0, col: 5, ry: -0.12, seed: 263, weathering: 0.66, name: '货架·复古果汁汽水罐' },
    // row 1 (y = 1.10)
    { variant: 'ramuneBottle', row: 1, col: 1, ry: -0.36, seed: 264, weathering: 0.60, name: '货架·蓝玻璃弹珠汽水瓶' },
    { variant: 'sakeBottle',   row: 1, col: 2, ry:  0.28, seed: 265, weathering: 0.66, name: '货架·昭和清酒瓶' },
    { variant: 'coffeeCan',    row: 1, col: 4, ry:  0.12, seed: 266, weathering: 0.58, name: '货架·深焙珈琲豆铁罐' },
    { variant: 'sodaCan',      row: 1, col: 5, ry: -0.24, seed: 267, weathering: 0.62, name: '货架·复古果汁汽水罐' },
    // row 2 (y = 1.52)
    { variant: 'sodaCan',      row: 2, col: 0, ry:  0.40, seed: 268, weathering: 0.64, name: '货架·复古果汁汽水罐' },
    { variant: 'sakeBottle',   row: 2, col: 2, ry: -0.16, seed: 269, weathering: 0.70, name: '货架·昭和清酒瓶' },
    { variant: 'ramuneBottle', row: 2, col: 4, ry:  0.22, seed: 282, weathering: 0.56, name: '货架·蓝玻璃弹珠汽水瓶' },
    { variant: 'coffeeCan',    row: 2, col: 5, ry: -0.30, seed: 283, weathering: 0.60, name: '货架·深焙珈琲豆铁罐' },
  ];
  for (const sp of shelfPlan) {
    zone02Adopt(eastBldg, HKProps.buildBottlesAndCans(eastBldg, {
      variant: sp.variant,
      x: 8.46 + sp.col * 0.385,
      y: 0.68 + sp.row * 0.42,
      z: -5.36,
      ry: sp.ry, seed: sp.seed, weathering: sp.weathering, name: sp.name,
    }));
  }
})();
const menuBoard = group(eastBldg, 11.85, 1.55, -5.92);
rounded(menuBoard, EM.trimWood, 0, 0, 0, 1.25, 0.86, 0.05, 0.02);
plaque(menuBoard, 1.14, 0.76, 0, 0, 0.03, vintagePrint('純喫茶 ひかり', '珈琲 ¥380  プリン ¥300', '#31443c', '#eee4c4', true, 320, 210));
// 1F 吧台上方双盏昭和搪瓷伞形吊灯（HKProps pendantLamp，贴顶板 y=2.36，一完好一废土）
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg, { variant: 'pendantLamp', noWallSwitch: true, x:  9.65, y: 2.36, z: -1.65, ry: 0, seed: 218, weathering: 0.32 }));
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg, { variant: 'pendantLamp', noWallSwitch: true, x: 11.35, y: 2.36, z: -1.65, ry: 0, seed: 219, weathering: 0.78 }));
const cafeLight = new T.PointLight(0xffcf88, 0.0, 6.8, 1.5);
cafeLight.position.set(10.5, 1.75, -1.4);
window.HKRuntime.zoneAssembly.registerZoneLight(eastBldg, cafeLight, { zoneId: '02_east_shops' });

// 2F & 3F 内饰：古書「ひかり堂」（每区块严格最多 1 座书架开启 hasKeyBook: true；全部 HKProps 标准资产）
zone02Adopt(eastBldg, HKProps.buildShelvingAndStorage(eastBldg, { variant: 'bookshelf', hasKeyBook: true, x: 10.75, y: 2.50, z: -5.79, ry: 0,           seed: 221, weathering: 0.42 }));
zone02Adopt(eastBldg, HKProps.buildShelvingAndStorage(eastBldg, { variant: 'bookshelf',                   x:  8.21, y: 2.50, z: -4.25, ry: Math.PI / 2, seed: 222, weathering: 0.62 }));
zone02Adopt(eastBldg, HKProps.buildShelvingAndStorage(eastBldg, { variant: 'cabinet',                     x:  8.27, y: 2.50, z: -2.45, ry: Math.PI / 2, seed: 223, weathering: 0.50 }));
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg,    { variant: 'deskFan',                     x:  8.27, y: 3.36, z: -2.45, ry: Math.PI / 2 - 0.25, seed: 224, weathering: 0.38 }));
// 2F 北窗下方低矮昭和和室矮桌（HKProps kotatsuLow；桌面旧书改用 HKProps.buildCampusStationery）
const eastKotatsuLow = zone02Adopt(eastBldg, HKProps.buildTablesAndDesks(eastBldg, { variant: 'kotatsuLow', x: 9.40, y: 2.50, z: -5.30, ry: 0.03, seed: 229, weathering: 0.54 })).root;
for (let i = 0; i < 3; i++) {
  zone02Adopt(eastKotatsuLow, HKProps.buildCampusStationery(eastKotatsuLow, {
    variant: 'schoolTextbook', bookStyle: i % 4, colorIndex: i,
    x: -0.22 + i * 0.20, y: 0.353, z: (i % 2 ? 0.04 : -0.04), ry: 0.1 - i * 0.18,
    seed: 270 + i, weathering: 0.58, name: '和室矮桌上的旧书',
  }));
}
zone02Adopt(eastBldg, HKProps.buildShelvingAndStorage(eastBldg, { variant: 'bookshelf', x: 10.75, y: 4.40, z: -5.79, ry: 0,           seed: 225, weathering: 0.58 }));
zone02Adopt(eastBldg, HKProps.buildShelvingAndStorage(eastBldg, { variant: 'bookshelf', x:  8.21, y: 4.40, z: -2.85, ry: Math.PI / 2, seed: 226, weathering: 0.74 }));
// 书店三楼静态柜架内随机刷新「ひかり坂地铁 IC 通行卡」（点击交互迁移至 HKOverviewInteract.registerClickTarget，零 window 全局污染）
const subwayCardSpots = [
  { pos: V(10.52, 5.075, -5.75), name: '北侧书柜中层' },
  { pos: V(10.95, 5.395, -5.75), name: '北侧书柜上层' },
  { pos: V( 8.26, 5.075, -2.65), name: '西侧书柜格内' },
  { pos: V( 8.26, 5.395, -3.05), name: '西侧书柜上层' },
];
const chosenCardSpot = subwayCardSpots[Math.floor(Math.random() * subwayCardSpots.length)];
const subwayCardG = group(effects, chosenCardSpot.pos.x, chosenCardSpot.pos.y, chosenCardSpot.pos.z, 'ひかり坂地铁通行卡');
const cardBodyMat = new T.MeshPhongMaterial({ color: 0x38a38d, emissive: 0x1c6b5a, emissiveIntensity: 0.45, shininess: 80 });
box(subwayCardG, cardBodyMat, 0, 0.015, 0, 0.16, 0.016, 0.10, true);
box(subwayCardG, M.yellow,   -0.042, 0.025, 0, 0.036, 0.004, 0.032); // 金色IC芯片
box(subwayCardG, M.cream,     0.028, 0.025, 0.012, 0.068, 0.004, 0.018);
let subwayCardCollected = false;
if (window.HKOverviewInteract && typeof window.HKOverviewInteract.registerClickTarget === 'function') {
  window.HKOverviewInteract.registerClickTarget('zone02_subwayCard', {
    label: 'ひかり坂地铁 IC 通行卡',
    object: subwayCardG,
    onClick: () => {
      if (subwayCardCollected) return false;
      subwayCardCollected = true;
      subwayCardG.visible = false;
      if (typeof AudioEngine !== 'undefined' && AudioEngine.gateBeep) AudioEngine.gateBeep();
      if (window.InteractionSystem && window.InteractionSystem.showToast) {
        window.InteractionSystem.showToast(`在书店三楼（${chosenCardSpot.name}）拾取了「ひかり坂地铁 IC 通行卡」！现在可以去地下车站刷卡通过 2 号闸机了。`, 4200);
      }
      let badge = document.getElementById('subwayCardBadge');
      if (!badge) {
        badge = document.createElement('div');
        badge.id = 'subwayCardBadge';
        badge.style.cssText = 'position:fixed;right:18px;bottom:64px;z-index:25;padding:7px 13px;border-radius:10px;background:rgba(38,94,82,0.92);color:#f7f2dc;font:600 13px/1.3 sans-serif;box-shadow:0 4px 14px rgba(0,0,0,0.28);border:1px solid rgba(152,235,212,0.45);pointer-events:none;';
        document.body.appendChild(badge);
      }
      badge.textContent = '🎫 已手持：ひかり坂地铁通行卡';
      return true;
    },
  });
}

// 3F 阅览课桌与成套学生椅（HKProps schoolDesk + schoolChair）
const readDesk = zone02Adopt(eastBldg, HKProps.buildTablesAndDesks(eastBldg, { variant: 'schoolDesk', x: 9.85, y: 4.40, z: -3.35, ry: 0.18, seed: 227, weathering: 0.55 })).root;
const eastSchoolChair = zone02Adopt(eastBldg, HKProps.buildSeating(eastBldg, { variant: 'schoolChair', x: 9.76, y: 4.40, z: -2.84, ry: Math.PI + 0.18, seed: 228, weathering: 0.60 })).root;
zone02Adopt(readDesk, HKProps.buildCampusStationery(readDesk, {
  variant: 'schoolTextbook', bookStyle: 1, colorIndex: 2,
  x: -0.16, y: 0.734, z: -0.05, ry: 0.3,
  seed: 273, weathering: 0.60, name: '阅览课桌上的翻开课本',
}));
zone02Adopt(readDesk, HKProps.buildCleaningAndPaper(readDesk, {
  variant: 'newspaper', x: 0.16, y: 0.735, z: 0.04, ry: 0.45,
  scale: 0.56, seed: 274, weathering: 0.66, name: '阅览课桌上的旧报纸',
}));
// 2F/3F 散落旧课本与泛黄报纸（全部 HKProps 静态资产，零低模纸片）
const eastFloorLitter = [
  { kind: 'book',      x:  8.75, y: 2.48, z: -4.35, ry:  0.40, seed: 276 },
  { kind: 'book',      x: 12.65, y: 2.48, z: -3.65, ry:  1.20, seed: 277 },
  { kind: 'newspaper', x: 11.35, y: 2.48, z: -4.95, ry:  0.70, seed: 278 },
  { kind: 'book',      x:  9.35, y: 4.38, z: -4.75, ry: -0.30, seed: 279 },
  { kind: 'newspaper', x: 12.25, y: 4.38, z: -4.35, ry:  1.50, seed: 280 },
  { kind: 'book',      x: 12.75, y: 4.38, z: -2.25, ry:  0.75, seed: 281 },
];
for (const lit of eastFloorLitter) {
  if (lit.kind === 'book') {
    zone02Adopt(eastBldg, HKProps.buildCampusStationery(eastBldg, {
      variant: 'schoolTextbook', bookStyle: lit.seed % 4, colorIndex: lit.seed % 5,
      x: lit.x, y: lit.y, z: lit.z, ry: lit.ry, seed: lit.seed, weathering: 0.64, name: '散落的旧课本',
    }));
  } else {
    zone02Adopt(eastBldg, HKProps.buildCleaningAndPaper(eastBldg, {
      variant: 'newspaper', x: lit.x, y: lit.y, z: lit.z, ry: lit.ry,
      scale: 0.58, seed: lit.seed, weathering: 0.68, name: '泛黄的旧报纸',
    }));
  }
}
// 3F 窗帘与攀附藤蔓（藤蔓改由 HKProps.buildWallVinesAndIvy 原版资产）
linen(8.12, 5.95, -4.65, 0.64, 1.32, Math.PI / 2, 2.4, 0);
zone02Adopt(eastBldg, HKProps.buildWallVinesAndIvy(eastBldg, {
  variant: 'hangingCurtain', x: 7.80, y: 2.65, z: -1.60, ry: -Math.PI / 2,
  scale: 0.92, seed: 147, weathering: 0.70, name: '书店西墙垂藤',
}));
zone02Adopt(eastBldg, HKProps.buildWallVinesAndIvy(eastBldg, {
  variant: 'wallClimber', x: 13.68, y: 2.50, z: -2.30, ry: Math.PI / 2,
  scale: 0.86, seed: 148, weathering: 0.76, name: '书店东墙攀藤',
}));
// 店内外低模蕨类迁移为 HKProps.buildGroundFlora 标准蕨类/苔藓
for (const [idx, [fx, fy, fz, fs, fv]] of [
  [8.40, 0.32, -0.80, 0.48, 'fern'], [12.90, 4.38, -1.90, 0.52, 'fern'],
  [8.30, 0.32,  0.85, 0.42, 'fern'], [12.55, 2.48, -3.40, 0.46, 'moss'],
].entries()) {
  zone02Adopt(eastBldg, HKProps.buildGroundFlora(eastBldg, {
    variant: fv, x: fx, y: fy, z: fz, ry: idx * 1.1, scale: fs,
    seed: 157 + idx, weathering: 0.66, name: fv === 'fern' ? '室内角落蕨类' : '楼板墙角苔藓',
  }));
}

// ============================================================================
// 2B. [归位至 #2] 北东地下秘境 2：純喫茶&旧书店秘密地下室 (x: 7.95..13.55, z: -7.25..1.10)
// ============================================================================
const baseG = group(extRoot, 0, 0, 0, '书店与纯喫茶秘密地下室');
// 1) 顶板（留出楼梯后方活板门洞）、纵横深木顶梁与走线老管道
box(baseG, M.cold, 10.18, -0.84, -3.05, 4.48, 0.24, 8.40, true);
box(baseG, M.cold, 12.90, -0.84, -6.42, 1.30, 0.24, 1.68, true);
box(baseG, M.cold, 12.90, -0.84, -1.74, 1.30, 0.24, 5.76, true);
for (const bz of [-6.2, -4.0, -1.8, 0.4]) box(baseG, EM.darkWood, 10.75, -1.04, bz, 5.45, 0.20, 0.22, true);
for (const bx of [9.45, 11.95]) box(baseG, EM.darkWood, bx, -1.04, -3.05, 0.20, 0.18, 8.20);
cylinder(baseG, M.rust, [8.20, -1.20, -6.8], [8.20, -1.20, 0.9], 0.042, 6);
cylinder(baseG, M.steel, [8.40, -1.20, -6.8], [8.40, -1.20, 0.9], 0.028, 6);

// 2) 石砖地面 + 有机不规则渗水浅洼 + 防潮木栈板
box(baseG, M.mortar, 10.75, -4.34, -3.05, 5.65, 0.22, 8.40, true);
for (let ix = 0; ix < 9; ix++) for (let iz = 0; iz < 12; iz++) {
  if (random() < 0.22) continue;
  box(baseG, pick(tileColors), 8.45 + ix * 0.58, -4.215, -6.5 + iz * 0.62, 0.52, 0.022, 0.56);
}
const basePuddle = organicOutline(8.95, -5.45, 0.85, 1.05, 12, 0.22);
waterSurface(basePuddle, -4.195, 'interior');
for (const [px, pz] of [[12.15, -5.05], [12.15, -3.35]]) {
  for (let i = 0; i < 4; i++) box(baseG, EM.trimWood, px, -4.19, pz - 0.36 + i * 0.24, 1.48, 0.05, 0.18);
}

// 3) 东/南/西三面围墙 + 半高核桃木护墙板（腰壁）+ 破砖/入侵树根/常春藤/蕨类与荧光小蘑菇
box(baseG, EM.stucco, 13.52, -2.58, -3.05, 0.22, 3.32, 8.40, true);
box(baseG, EM.stucco, 10.75, -2.58,  1.06, 5.65, 3.32, 0.22, true);
box(baseG, M.concrete, 8.02, -2.58, -3.05, 0.22, 3.32, 8.40, true);
box(baseG, EM.darkWood, 10.75, -3.62,  0.92, 5.38, 1.20, 0.06);
box(baseG, EM.trimWood, 10.75, -3.01,  0.90, 5.42, 0.07, 0.09);
box(baseG, EM.darkWood, 13.38, -3.62, -3.05, 0.06, 1.20, 8.15);
box(baseG, EM.trimWood, 13.36, -3.01, -3.05, 0.09, 0.07, 8.18);
box(baseG, EM.darkWood,  8.16, -3.62, -3.05, 0.06, 1.20, 8.15);
box(baseG, EM.trimWood,  8.18, -3.01, -3.05, 0.09, 0.07, 8.18);
brickReveal(baseG, 8.16, -2.25, -5.55, 0.68, 0.92, Math.PI / 2);
brickReveal(baseG, 8.16, -3.45, -4.15, 0.52, 0.65, Math.PI / 2);
brickReveal(baseG, 10.25, -1.65, 0.92, 0.62, 0.48, Math.PI);
brickReveal(baseG, 13.36, -2.85, -2.15, 0.48, 0.64, -Math.PI / 2);
taper(baseG, M.root,     [[8.10, -2.15, -5.55], [8.28, -2.85, -5.72], [8.38, -3.65, -5.65], [8.75, -4.18, -5.45]], [0.11, 0.085, 0.06, 0.03], { sides: 7, steps: 12 });
taper(baseG, M.rootDark, [[8.10, -2.35, -5.45], [8.24, -3.15, -5.10], [8.45, -3.95, -4.65], [8.92, -4.19, -4.85]], [0.075, 0.055, 0.038, 0.02], { sides: 6, steps: 10 });
taper(baseG, M.root,     [[8.10, -1.45, -4.25], [8.85, -1.12, -4.10], [9.85, -1.10, -4.35], [10.65, -1.18, -4.12]], [0.095, 0.075, 0.055, 0.03], { sides: 6, steps: 12 });
taper(baseG, M.rootDark, [[8.10, -3.45, -4.15], [8.45, -3.68, -3.85], [8.68, -4.12, -3.55], [9.15, -4.19, -3.25]], [0.08, 0.06, 0.04, 0.02], { sides: 6, steps: 10 });
taper(baseG, M.root,     [[8.10, -2.05, -2.35], [8.48, -2.25, -2.20], [8.56, -3.15, -1.95], [8.65, -4.18, -1.65]], [0.07, 0.055, 0.04, 0.02], { sides: 6, steps: 10 });
zone02Adopt(baseG, HKProps.buildWallVinesAndIvy(baseG, { variant: 'wallClimber',  x:  8.16, y: -4.22, z: -4.95, ry:  Math.PI / 2, scale: 0.82, seed: 161, weathering: 0.72, name: '地下室西墙攀藤' }));
zone02Adopt(baseG, HKProps.buildWallVinesAndIvy(baseG, { variant: 'wallClimber',  x:  9.75, y: -4.22, z:  0.94, ry:  Math.PI,     scale: 0.74, seed: 162, weathering: 0.76, name: '地下室南墙攀藤' }));
zone02Adopt(baseG, HKProps.buildWallVinesAndIvy(baseG, { variant: 'cornerWrap',   x: 13.36, y: -4.22, z: -4.55, ry: -Math.PI / 2, scale: 0.78, seed: 163, weathering: 0.74, name: '地下室东墙转角藤' }));
zone02Adopt(baseG, HKProps.buildWallVinesAndIvy(baseG, { variant: 'wallClimber',  x: 11.45, y: -4.22, z:  0.94, ry:  Math.PI,     scale: 0.66, seed: 164, weathering: 0.78, name: '地下室南墙西藤' }));
for (const [idx, [mx, mz, ms]] of [
  [8.65, -5.45, 0.44], [9.15, -4.95, 0.38], [8.55, -3.75, 0.36],
  [12.35, -4.55, 0.34], [11.45, -2.55, 0.32], [10.65, -0.15, 0.38],
].entries()) {
  zone02Adopt(baseG, HKProps.buildGroundFlora(baseG, {
    variant: 'moss', x: mx, y: -4.22, z: mz, ry: idx * 0.9, scale: ms,
    seed: 165 + idx, weathering: 0.70, name: '地下室潮苔',
  }));
}
for (const [idx, [fx, fz, fs]] of [
  [8.52, -5.65, 0.46], [9.18, -5.85, 0.38], [8.48, -3.35, 0.42],
  [12.75, -5.25, 0.44], [11.15, -0.35, 0.40],
].entries()) {
  zone02Adopt(baseG, HKProps.buildGroundFlora(baseG, {
    variant: 'fern', x: fx, y: -4.22, z: fz, ry: idx * 1.05, scale: fs,
    seed: 171 + idx, weathering: 0.68, name: '地下室耐阴蕨类',
  }));
}
// 地下室荧光蘑菇群（HKProps bioMushrooms，自带 trigger 穿过摇曳交互！）
zone02Adopt(baseG, HKProps.buildBioMushrooms(baseG, { variant: 'cluster', x: 8.48, y: -4.22, z: -5.38, ry: 0.5, seed: 247, weathering: 0.70 }));
zone02Adopt(baseG, HKProps.buildBioMushrooms(baseG, { variant: 'cluster', x: 8.78, y: -4.22, z: -4.85, ry: 1.2, seed: 258, weathering: 0.75 }));
line(baseG, [[8.15, -1.85, -4.85], [8.15, -2.35, -4.55], [8.15, -2.75, -4.70], [8.15, -3.20, -4.35]]);
line(baseG, [[10.85, -1.45, 0.91], [11.15, -1.85, 0.91], [10.95, -2.35, 0.91]]);
// 散落废纸堆改由 HKProps.buildCleaningAndPaper('newspaper') 原版旧报纸铺地
for (const [idx, [nx, nz, nry]] of [
  [8.95, -4.85, 0.35], [10.20, -5.35, 1.15], [11.35, -3.10, -0.42], [12.25, -4.45, 0.78],
].entries()) {
  zone02Adopt(baseG, HKProps.buildCleaningAndPaper(baseG, {
    variant: 'newspaper', x: nx, y: -4.22, z: nz, ry: nry,
    scale: 0.56, seed: 176 + idx, weathering: 0.72, name: '地下室受潮旧报纸',
  }));
}

// 4) 后墙（南墙 z=+0.72）双联昭和书架 + 斜靠木梯 + 东墙可开合工业配电箱 + 南墙昭和大摆钟（HKProps v3.2）
zone02Adopt(baseG, HKProps.buildShelvingAndStorage(baseG, { variant: 'bookshelf', x:  9.55, y: -4.22, z: 0.72, ry: Math.PI, seed: 231, weathering: 0.48 }));
zone02Adopt(baseG, HKProps.buildShelvingAndStorage(baseG, { variant: 'bookshelf', x: 11.75, y: -4.22, z: 0.72, ry: Math.PI, seed: 232, weathering: 0.70 }));
const libLadder = group(baseG, 10.65, -4.22, 0.15);
libLadder.rotation.x = 0.24;
for (const lx of [-0.22, 0.22]) box(libLadder, EM.trimWood, lx, 1.15, 0, 0.045, 2.30, 0.055);
for (let r = 0; r < 7; r++) box(libLadder, EM.darkWood, 0, 0.28 + r * 0.30, 0, 0.44, 0.035, 0.05);
zone02Adopt(baseG, HKProps.buildPipesAndValves(baseG, { variant: 'breakerBox', x: 13.18, y: -4.22, z: -5.85, ry: -Math.PI / 2, seed: 233, weathering: 0.78 }));
plaque(baseG, 0.72, 0.98, 13.36, -2.25, -3.85, vintagePrint('珈琲工房', 'ひかり自家焙煎', '#e8d8b2', '#4c3224', true, 220, 300)).rotation.y = -Math.PI / 2;
plaque(baseG, 0.72, 0.98,  8.18, -2.25, -3.65, vintagePrint('古書 ひかり堂', '稀覯本・文学全集', '#dfd8c0', '#2f5348', true, 220, 300)).rotation.y = Math.PI / 2;
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'wallClock', x: 10.65, y: -1.68, z: 0.89, ry: Math.PI, seed: 234, weathering: 0.42 }));

// 5) 东侧储藏角：2 只昭和橡木酒桶 + 3 只真中空货箱 + 珈琲豆麻袋堆（全部 HKProps 标准资产）
zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'standingBarrel', x: 12.35, y: -4.22, z: -2.85, ry:  0.08, seed: 235, weathering: 0.52, name: '昭和橡木酒桶' }));
zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'standingBarrel', x: 11.45, y: -4.22, z: -2.65, ry: -0.12, seed: 236, weathering: 0.68, name: '昭和橡木酒桶' }));
zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', x: 12.42, y: -4.22, z: -4.35, ry:  0.08, seed: 180, weathering: 0.60, name: '珈琲豆麻袋' }));
zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', x: 11.78, y: -4.22, z: -4.42, ry: -0.10, seed: 181, weathering: 0.66, name: '珈琲豆麻袋' }));
zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', x: 12.10, y: -3.82, z: -4.38, ry:  0.04, seed: 182, weathering: 0.58, name: '堆叠珈琲豆麻袋' }));
zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'woodCrate',  x: 12.55, y: -4.22, z: -1.55, ry:  0.12, seed: 237, weathering: 0.62 }));
zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'beerCrate',  x: 11.78, y: -4.22, z: -1.52, ry: -0.18, seed: 238, weathering: 0.56 }));
zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'cardboardBox', x: 8.65, y: -4.22, z: -3.55, ry: 0.15, seed: 239, weathering: 0.72 }));

// 6) 西侧古书修复书房（HKProps 书架 + 带台虎钳双抽屉工作台 + 银行家绿罩台灯 + 真空管收音机 + 靠背木椅！）
zone02Adopt(baseG, HKProps.buildShelvingAndStorage(baseG, { variant: 'bookshelf', x: 8.36, y: -4.22, z: -2.15, ry: Math.PI / 2, seed: 240, weathering: 0.60 }));
const workBench = zone02Adopt(baseG, HKProps.buildTablesAndDesks(baseG, { variant: 'workBench', x: 9.75, y: -4.22, z: -4.55, ry: 0, seed: 241, weathering: 0.55 })).root;
// 工作台桌面顶高度 y = -4.22 + 0.95 = -3.27，精准放置台灯与复古收音机（0 悬空！）
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'bankerLamp', x: 10.22, y: -3.27, z: -4.42, ry: -0.35, seed: 242, weathering: 0.25 }));
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'woodRadio',  x:  9.28, y: -3.27, z: -4.72, ry:  0.22, seed: 243, weathering: 0.35 }));
zone02Adopt(baseG, HKProps.buildSeating(baseG, { variant: 'woodChair', x: 9.75, y: -4.22, z: -3.72, ry: Math.PI + 0.22, seed: 244, weathering: 0.58 }));
// 工作台旁散落旧课本堆（HKProps.buildCampusStationery 原版书本，逐层叠放）
for (let i = 0; i < 3; i++) {
  zone02Adopt(baseG, HKProps.buildCampusStationery(baseG, {
    variant: 'schoolTextbook', bookStyle: i % 4, colorIndex: i,
    x: 10.85 + (i % 2 ? 0.025 : -0.02), y: -4.22 + i * 0.03, z: -4.35,
    ry: -0.18 + i * 0.2, seed: 183 + i, weathering: 0.68, name: '古书修复散落旧课本',
  }));
}

// 7) 双盏搪瓷绿罩吊灯（HKProps pendantLamp，贴地下室顶板 y=-0.96）+ 生物微光补光
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'pendantLamp', noWallSwitch: true, x:  9.75, y: -0.96, z: -4.45, ry: 0, seed: 245, weathering: 0.30 }));
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'pendantLamp', noWallSwitch: true, x: 11.95, y: -0.96, z: -3.65, ry: 0, seed: 246, weathering: 0.80 }));
const basementLight = new T.PointLight(0x7ef5d8, 0.8, 10.5, 1.5);
basementLight.position.set(9.1, -3.15, -4.85);
window.HKRuntime.zoneAssembly.registerZoneLight(baseG, basementLight, { zoneId: '02_east_shops' });

// 2C. [归位至 #2] 东侧积水马路白鹭（在 x: 9.0..13.6, z: 2.5..6.3 自主漫步/啄水/理羽）+ 书店破屋顶光束
const egret = moving(effects, 11.4, 0.04, 4.90);
egret.rotation.y = -0.75;
function buildEgretLeg(zOff) {
  const leg = group(egret, 0, 0.36, zOff);
  cylinder(leg, M.dark, [0, 0, 0], [-0.03, -0.17, 0], 0.012, 6);
  cylinder(leg, M.dark, [-0.03, -0.17, 0], [0.01, -0.35, 0], 0.009, 6);
  for (const ang of [-0.45, 0, 0.45]) {
    cylinder(leg, M.dark, [0.01, -0.35, 0], [0.01 + Math.cos(ang) * 0.065, -0.355, Math.sin(ang) * 0.065], 0.005, 4);
  }
  cylinder(leg, M.dark, [0.01, -0.35, 0], [-0.035, -0.355, 0], 0.005, 4);
  return leg;
}
const egretLegL = buildEgretLeg(-0.042);
const egretLegR = buildEgretLeg(0.042);
const egretBody = group(egret, 0, 0.38, 0);
ellipsoid(egretBody, EM.egretWhite, 0.0, 0.07, 0, 0.19, 0.10, 0.092, smoothStone);
ellipsoid(egretBody, M.cream, -0.17, 0.045, 0, 0.10, 0.032, 0.055, smoothStone);
const egretWingL = group(egretBody, 0.02, 0.11, -0.075);
ellipsoid(egretWingL, EM.egretWhite, -0.04, -0.02, -0.01, 0.175, 0.072, 0.028, smoothStone);
ellipsoid(egretWingL, M.cream, -0.11, -0.035, -0.015, 0.10, 0.045, 0.020, smoothStone);
const egretWingR = group(egretBody, 0.02, 0.11, 0.075);
ellipsoid(egretWingR, EM.egretWhite, -0.04, -0.02, 0.01, 0.175, 0.072, 0.028, smoothStone);
ellipsoid(egretWingR, M.cream, -0.11, -0.035, 0.015, 0.10, 0.045, 0.020, smoothStone);
const egretNeck = group(egretBody, 0.12, 0.10, 0);
curve(egretNeck, EM.egretWhite, [[0, 0, 0], [0.08, 0.12, 0], [0.03, 0.24, 0], [0.07, 0.33, 0]], 0.026, 10, 7);
ellipsoid(egretNeck, EM.egretWhite, 0.08, 0.34, 0, 0.062, 0.044, 0.044, smoothStone);
curve(egretNeck, M.cream, [[0.03, 0.36, 0], [-0.04, 0.38, 0], [-0.11, 0.35, 0]], 0.008, 6, 4);
for (const ez of [-0.036, 0.036]) ellipsoid(egretNeck, M.dark, 0.115, 0.352, ez, 0.010, 0.010, 0.008, smoothStone);
const egretBeak = mesh(new T.ConeGeometry(0.015, 0.145, 6), M.yellow, egretNeck);
egretBeak.position.set(0.195, 0.335, 0);
egretBeak.rotation.z = -Math.PI / 2 - 0.08;

const egretAI = {
  x: 11.4, z: 4.9, yaw: -0.75,
  tx: 10.2, tz: 4.3,
  state: 'walk', timer: 0, dur: 4.0,
  lastT: 0, walkPhase: 0,
  rng: 1337
};
function egretRand() {
  egretAI.rng = (egretAI.rng * 16807) % 2147483647;
  return (egretAI.rng - 1) / 2147483646;
}
animators.push((t) => {
  const dt = Math.min(0.05, Math.max(0.001, t - egretAI.lastT));
  egretAI.lastT = t;
  egretAI.timer += dt;
  if (egretAI.state === 'walk') {
    const dx = egretAI.tx - egretAI.x, dz = egretAI.tz - egretAI.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.16) {
      egretAI.state = egretRand() < 0.62 ? 'peck' : 'idle';
      egretAI.timer = 0;
      egretAI.dur = egretAI.state === 'peck' ? 1.8 + egretRand() * 1.2 : 1.5 + egretRand() * 2.0;
    } else {
      const targetYaw = Math.atan2(-dz, dx);
      let diff = targetYaw - egretAI.yaw;
      while (diff > Math.PI) diff -= TAU;
      while (diff < -Math.PI) diff += TAU;
      egretAI.yaw += diff * Math.min(1, dt * 3.8);
      const speed = 0.52;
      egretAI.x += Math.cos(egretAI.yaw) * speed * dt;
      egretAI.z -= Math.sin(egretAI.yaw) * speed * dt;
      egretAI.walkPhase += dt * 5.8;
    }
    const stride = Math.sin(egretAI.walkPhase);
    egretLegL.rotation.z = stride * 0.42;
    egretLegR.rotation.z = -stride * 0.42;
    egretBody.position.y = 0.38 + Math.abs(Math.cos(egretAI.walkPhase)) * 0.018;
    egretBody.rotation.z = -0.05;
    egretNeck.rotation.z = Math.sin(egretAI.walkPhase) * 0.08;
    egretWingL.rotation.x = 0.04;
    egretWingR.rotation.x = -0.04;
  } else if (egretAI.state === 'peck') {
    const p = Math.min(1, egretAI.timer / egretAI.dur);
    const dip = Math.sin(p * Math.PI);
    egretLegL.rotation.z *= 0.88;
    egretLegR.rotation.z *= 0.88;
    egretBody.rotation.z = -dip * 0.65;
    egretNeck.rotation.z = -dip * 0.32;
    const flutter = p > 0.72 ? Math.sin((p - 0.72) * 38) * 0.24 : 0;
    egretWingL.rotation.x = 0.08 + flutter;
    egretWingR.rotation.x = -0.08 - flutter;
    if (egretAI.timer >= egretAI.dur) {
      egretAI.state = 'walk';
      egretAI.timer = 0;
      egretAI.tx = 9.1 + egretRand() * 4.4;
      egretAI.tz = 2.6 + egretRand() * 3.6;
    }
  } else {
    const restOneLeg = (egretAI.dur > 2.4);
    const wingPreen  = (!restOneLeg && egretAI.dur > 1.85);
    egretLegL.rotation.z = mix(egretLegL.rotation.z, restOneLeg ? 1.12 : 0, Math.min(1, dt * 5));
    egretLegR.rotation.z = mix(egretLegR.rotation.z, 0, Math.min(1, dt * 5));
    egretBody.rotation.z = mix(egretBody.rotation.z, 0, Math.min(1, dt * 5));
    egretNeck.rotation.y = wingPreen ? (0.85 + Math.sin(t * 5.0) * 0.14) : Math.sin(egretAI.timer * 1.8) * 0.34;
    egretNeck.rotation.z = wingPreen ? -0.22 : (restOneLeg ? 0.18 : 0);
    egretWingL.rotation.x = mix(egretWingL.rotation.x, wingPreen ? 0.42 + Math.sin(t * 6.0) * 0.08 : 0.04, Math.min(1, dt * 5));
    egretWingR.rotation.x = mix(egretWingR.rotation.x, wingPreen ? -0.18 : -0.04, Math.min(1, dt * 5));
    if (egretAI.timer >= egretAI.dur) {
      egretNeck.rotation.y = 0;
      egretAI.state = 'walk';
      egretAI.timer = 0;
      egretAI.tx = 9.1 + egretRand() * 4.4;
      egretAI.tz = 2.6 + egretRand() * 3.6;
    }
  }
  egret.position.set(egretAI.x, inPolygon(egretAI.x, egretAI.z, roadPuddlePoly) ? -0.02 : 0.05, egretAI.z);
  egret.rotation.y = egretAI.yaw;
});
if (typeof lightShaft === 'function') {
  lightShaft({ top: [9.0, 7.6, -2.5], low: [10.8, 2.55, -2.0], r: [0.16, 0.62], power: 0.34 }, 6);
}

// 2D. [从 06 区归位] 书店地下室精修北墙（涵管洞口）、掉落防水盖与3级潮湿石阶 (当 06 区共同加载时生效)
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('02_east_shops', () => {
    const WP = window.__WP2;
    if (!WP) return;
    const culX = 11.40, culR = 0.625, culFloorY = -2.95, culCenterY = culFloorY + culR;
    const bnG = group(baseG, 0, 0, 0, '地下室北墙与涵管入口细节');
    const wSh = new T.Shape();
    wSh.moveTo(7.95, -4.25); wSh.lineTo(13.55, -4.25);
    wSh.lineTo(13.55, -0.88); wSh.lineTo(7.95, -0.88); wSh.closePath();
    const hole = new T.Path(); hole.absarc(culX, culCenterY, culR, 0, TAU, true); wSh.holes.push(hole);
    const wGeo = new T.ExtrudeGeometry(wSh, { depth: 0.22, bevelEnabled: false, curveSegments: 24 });
    const wMesh = mesh(wGeo, M.concrete, bnG, true, true);
    wMesh.position.set(0, 0, -7.36);
    outline(wMesh, lineInk, 28);
    for (const px of [8.12, 10.05, 13.38]) box(bnG, M.slab, px, -2.56, -7.10, 0.26, 3.36, 0.16, true);
    box(bnG, M.slab, 10.75, -1.00, -7.08, 5.56, 0.22, 0.18, true);
    box(bnG, WP.stoneMoss, 9.10, -3.72, -7.12, 2.25, 1.05, 0.04);
    box(bnG, WP.stoneMoss, 12.82, -3.72, -7.12, 1.35, 1.05, 0.04);
    cylinder(bnG, WP.rustMetal, [8.15, -1.55, -7.05], [13.35, -1.55, -7.05], 0.048, 8);
    cylinder(bnG, WP.ironDark,  [8.15, -1.85, -7.06], [10.45, -1.85, -7.06], 0.036, 8);
    // 地下室北墙管阀（升级为 HKProps v3.2 valveAssembly，手轮可交互旋转！）
    zone02Adopt(bnG, HKProps.buildPipesAndValves(bnG, { variant: 'valveAssembly', x: 9.25, y: -4.22, z: -6.88, ry: 0, seed: 249, weathering: 0.82 }));
    taper(bnG, M.rootDark, [[8.30, -1.10, -7.06], [8.55, -2.20, -6.98], [8.35, -3.55, -6.95], [8.65, -4.22, -6.80]], [0.09, 0.065, 0.045, 0.02], { sides: 6 });
    // 北墙根荧光菌菇群（HKProps.bioMushrooms 原版）
    for (const [idx, [mx, mz]] of [[8.42, -6.92], [8.66, -6.86], [10.22, -6.96]].entries()) {
      zone02Adopt(bnG, HKProps.buildBioMushrooms(bnG, {
        variant: 'cluster', x: mx, y: -4.22, z: mz,
        ry: idx * 0.9, seed: 286 + idx, weathering: 0.76, name: '北墙根荧光菌菇',
      }));
    }
    for (const hy of [culCenterY - 0.26, culCenterY + 0.26]) {
      box(bnG, WP.rustMetal, culX - culR - 0.06, hy, -7.08, 0.14, 0.10, 0.12, true).rotation.z = 0.22;
    }
    const fallenHatchG = group(bnG, 9.75, -4.17, -6.05, '掉落地下室地面的破损圆形防水盖');
    fallenHatchG.rotation.set(0.08, 0.52, -0.11);
    cylinder(fallenHatchG, WP.ironDark,  [0, 0, 0], [0, 0.11, 0], culR + 0.03, 22);
    torus(fallenHatchG, WP.rustMetal, 0, 0.11, 0, culR + 0.01, 0.035, 22).rotation.x = Math.PI / 2;
    torus(fallenHatchG, WP.rustMetal, 0.06, 0.18, 0, 0.21, 0.026, 14).rotation.x = Math.PI / 2;
    for (let sp = 0; sp < 4; sp++) {
      const sa = sp * Math.PI * 0.5;
      cylinder(fallenHatchG, WP.rustMetal, [0.06, 0.18, 0], [0.06 + Math.cos(sa) * 0.21, 0.18, Math.sin(sa) * 0.21], 0.015, 5);
    }
    zone02Adopt(bnG, HKProps.buildLandscapeRocks(bnG, {
      variant: 'rubbleStone', x: 10.22, y: -4.22, z: -6.38, ry: 0.6,
      scale: 0.82, seed: 171, weathering: 0.88, name: '涵管口碎岩',
    }));
    for (let st = 0; st < 3; st++) {
      const sy = -4.25 + (st + 1) * 0.42;
      box(bnG, WP.stoneMoss, culX, -4.25 + (sy + 4.25) * 0.5, -6.38 - st * 0.36, 1.38, sy + 4.25, 0.38, true);
    }
  });
}
})();
