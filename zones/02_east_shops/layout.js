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
  // [Class A 修复] 主路大水坑 + 跨坑木板桥已彻底移除：东侧商铺前恢复连贯平整柏油马路（零破洞/零水洼/零木板桥）
  surface(eastShopsGround, M.earth, [[7.25, -7.25], [14.80, -7.25], [14.80, 7.25], [7.25, 7.25]], 0.020);
  surface(eastShopsGround, M.asphalt, [[7.25, 1.80], [14.80, 1.80], [14.80, 7.25], [7.25, 7.25]], 0.055);

  // 东侧商铺前道路中心黄色虚线（完整连贯绘于平整沥青路面）
  for (const [x, z, w, l, rot] of [
    [7.55, 5.18, 0.065, 0.34, Math.PI / 2], [9.15, 5.18, 0.065, 0.34, Math.PI / 2],
    [10.75, 5.18, 0.065, 0.34, Math.PI / 2], [12.35, 5.18, 0.065, 0.34, Math.PI / 2],
    [13.95, 5.18, 0.065, 0.34, Math.PI / 2], [14.55, 5.18, 0.065, 0.42, Math.PI / 2],
  ]) {
    strip(eastShopsGround, M.yellow, x, z, w, l, rot);
  }

  // 东侧建筑人行道地砖与路缘石（x: 7.25..14.60, z: -7.25..2.0；覆盖东角垃圾桶与送奶箱足底）
  for (let i = 0; i < 14; i++) {
    const cx = Math.min(14.52, 7.55 + i * 0.54);
    const cb = rounded(eastShopsGround, pick(tileColors), cx, 0.125, 1.92, 0.50, range(0.17, 0.22), 0.24, 0.022);
    cb.rotation.y = range(-0.04, 0.04);
  }
  for (let ix = 0; ix < 14; ix++) {
    for (let iz = 0; iz < 17; iz++) {
      const x = 7.55 + ix * 0.52, z = -6.85 + iz * 0.52;
      const underRubble = (Math.hypot(x - 7.66, z - 0.46) < 0.72) || (Math.hypot(x - 7.52, z + 0.08) < 0.72) || (Math.hypot(x - 8.12, z - 1.06) < 0.72);
      const underProp = underRubble || (Math.hypot(x - 14.08, z - 1.42) < 0.55) || (Math.hypot(x - 7.58, z + 1.12) < 0.55) || (Math.hypot(x - 13.76, z + 0.75) < 0.55) || (Math.hypot(x - 13.68, z + 2.30) < 0.55);
      if ((x > 7.8 && x < 13.7 && z > -6.2 && z < 1.2) || (!underProp && random() < 0.10)) continue;
      const th = underProp ? 0.12 : range(0.095, 0.145);
      const ty = underProp ? 0.08 : 0.095; // underProp/underRubble 顶面严格对齐 y = 0.140m，杜绝道具/碎石悬空或穿砖
      box(eastShopsGround, pick(tileColors), x, ty, z, 0.49, th, 0.49);
    }
  }
  // 东角垃圾桶底座齐平砖块（trashBinPad：顶面精确 y = 0.140m，确保 0.000m 贴地误差）
  box(eastShopsGround, tileColors[0], 14.08, 0.08, 1.42, 0.56, 0.12, 0.56);
  // [v3.2 公共资产还原] 2 段临街微损护栏（平行沥青路面、无跨路缘/无扭曲破断，精确贴沥青地面 y=0.055）
  zone02Adopt(eastShopsGround, HKProps.buildGuardrail(eastShopsGround, { variant: 'standard', damageMode: 'dent',     x:  8.65, y: 0.055, z: 2.46, ry:  0.02, seed: 201, weathering: 0.46 }));
  zone02Adopt(eastShopsGround, HKProps.buildGuardrail(eastShopsGround, { variant: 'standard', damageMode: 'lean',     x: 11.45, y: 0.055, z: 2.46, ry: -0.02, seed: 202, weathering: 0.50 }));
  // 临街人行道昭和细节：店门旁可掀盖送奶箱 + 东角可开盖铁皮垃圾桶（精确贴实心砖面 y=0.14）
  zone02Adopt(eastShopsGround, HKProps.buildCratesAndBoxes(eastShopsGround, { variant: 'milkBox',  x:  7.58, y: 0.14, z: -1.12, ry: -Math.PI / 2, seed: 203, weathering: 0.65 }));
  zone02Adopt(eastShopsGround, HKProps.buildUtilityBins(eastShopsGround,    { variant: 'trashBin', x: 14.08, y: 0.14, z:  1.42, ry: -0.25,       seed: 204, weathering: 0.76 }));
  // 北缘切面（为东侧书店地下室 x: 7.95..13.55 敞开剖面！）
  buildCutWall(14.80, -7.25, 13.55, -7.25, 0.04, -4.75, 4, eastShopsGround);
  buildCutWall(13.55, -7.25, 7.95, -7.25, 0.04, -0.88, 10, eastShopsGround);
  buildCutWall(7.95, -7.25, 7.25, -7.25, 0.04, -4.75, 4, eastShopsGround);
  box(eastShopsGround, M.base, 11.025, -4.58, 0.0, 7.55, 0.35, 14.50);
  // #2 深层实心岩土（Class R 修复：顶面升至 y=+0.02 与地表齐平，彻底消除 1.60m 浮空断层；同时保持北侧地下室敞开剖面）
  box(eastShopsGround, M.soil, 11.025, -2.19, 4.155, 7.55, 4.42, 6.19);
  box(eastShopsGround, M.soil,  7.580, -2.19, -3.05, 0.66, 4.42, 8.20);
  box(eastShopsGround, M.soil, 14.185, -2.19, -3.05, 1.23, 4.42, 8.20);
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
  // 连贯实体阶梯（零共面分离：踏步本体严禁与踏板顶面/斜梁内壁/邻级侧面共面，根除 Z-Fighting 闪烁）
  const treadH = 0.032;
  for (let i = 0; i < n; i++) {
    const yTop = yStart + (i + 1) * dy;
    const stepThick = Math.max(0.08, dy * 1.32 - treadH);
    const sz = zStart + (i + 0.5) * dz;
    const bodyW = w - 0.008 - (i % 2) * 0.003;
    // 踏步本体顶面严格落于 yTop - treadH，与上方浅色踏板零重叠零缝隙
    box(eastBldg, EM.darkWood, sx, yTop - treadH - stepThick * 0.5, sz, bodyW, stepThick, STAIR_SPEC.stepD + 0.016);
    // 浅色木质踏面防滑板（位于 [yTop - treadH, yTop]，宽度内收于斜梁之内）
    box(eastBldg, EM.trimWood, sx, yTop - treadH * 0.5, sz + 0.010, w - 0.002, treadH, STAIR_SPEC.stepD + 0.024);
  }
  // 两侧贯通木质斜梁（内壁位于 sx ± (w*0.5 + 0.002)，严格包在踏步外侧零切入）
  const runZ = Math.abs(zEnd - zStart), riseY = yEnd - yStart;
  const diagLen = Math.hypot(runZ, riseY);
  const slopeAng = Math.atan2(riseY, runZ);
  for (const side of [-1, 1]) {
    const str = box(eastBldg, EM.darkWood, sx + side * (w * 0.5 + 0.028), (yStart + yEnd) * 0.5 - 0.08, (zStart + zEnd) * 0.5, 0.052, 0.24, diagLen + 0.12, true);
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

// 地表 1F–3F 外墙（永久保留可见，绝不纳入 HKCutaway，避免隐藏隔板时误删地表墙体导致空调/电表/砖块浮空）
const eastOuterWallG = group(eastBldg, 0, 0, 0, '二区书店北东外墙');
// 北墙（背立面 z = -6.08）：1F 实墙，2F/3F 在 x=9.4 与 x=12.1 真开 4 扇透光窗洞！
box(eastOuterWallG, EM.stucco, 10.75, 1.40, -6.08, 5.88, 2.16, 0.24, true); // 1F 背墙 y: 0.32..2.48
for (const [yBot, yTop, winY, winH] of [[2.48, 4.38, 3.45, 1.22], [4.38, 6.10, 5.18, 1.22]]) {
  const wBot = winY - winH * 0.5, wTop = winY + winH * 0.5;
  // 窗台下墙与窗洞上过梁
  box(eastOuterWallG, EM.stucco, 10.75, (yBot + wBot) * 0.5, -6.08, 5.88, wBot - yBot, 0.24, true);
  box(eastOuterWallG, EM.stucco, 10.75, (wTop + yTop) * 0.5, -6.08, 5.88, yTop - wTop, 0.24, true);
  // 三个实体窗间墙垛（留出 x=8.725..10.075 和 x=11.425..12.775 两个真窗洞！）
  for (const [x0, x1] of [[7.81, 8.725], [10.075, 11.425], [12.775, 13.69]]) {
    box(eastOuterWallG, EM.stucco, (x0 + x1) * 0.5, winY, -6.08, x1 - x0, winH, 0.24, true);
  }
  for (const wx of [9.4, 12.1]) {
    completeWindow(eastOuterWallG, wx, winY, -6.06, 1.35, winH, Math.floor(wx * 3 + winY * 7));
  }
}
// 东墙（x = 13.56）
box(eastOuterWallG, EM.stucco, 13.56, 3.20, -2.55, 0.24, 5.80, 7.20, true);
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
  // 豁口下方散落的崩塌碎石堆（改用 HKProps.buildLandscapeRocks('rubbleStone') 贴地自然碎岩，彻底替代斜插地砖的裸 box 方块）
  for (const [rx, rz, sc, ry, sd] of [
    [7.66,  0.46, 0.44, 0.42, 241],
    [7.52, -0.08, 0.36, 1.85, 242],
    [8.12,  1.06, 0.40, 2.90, 243],
  ]) {
    zone02Adopt(eastBldg, HKProps.buildLandscapeRocks(eastBldg, {
      variant: 'rubbleStone', x: rx, y: 0.14, z: rz, ry,
      scale: sc, seed: sd, weathering: 0.84, name: '豁口崩塌碎岩',
    }));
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

// 木构焦糖色腰线横梁与招牌「古書 ほたる堂」（腰梁静态盒已在上方 zone02RegisterShellBox 登记）
box(eastBldg, EM.trimWood, 10.75, 2.48, 0.95, 5.80, 0.14, 0.16);
// [HKProps SSOT] 临街「古書 ほたる堂」木构横匾：启用废土损坏态 (weathering>=0.5) + 夜晚偶发接触不良微闪 + 坏灯端蓝白电火花
zone02Adopt(eastBldg, HKProps.buildRetroSignboard(eastBldg, {
  variant: 'cafeSign', x: 7.80, y: 2.17, z: -0.65, ry: -Math.PI / 2,
  seed: 298, weathering: 0.72, ambientFlicker: true, name: '古書ほたる堂招牌',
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

  // 6) 零悬空零穿墙攀墙藤蔓（根部落地 y=0.14 贴人行道，东北角外贴 x=13.68 杜绝插入混凝土实墙）
  zone02Adopt(nwG, HKProps.buildWallVinesAndIvy(nwG, {
    variant: 'wallClimber', x: 8.35, y: 0.14, z: -6.20, ry: Math.PI,
    scale: 0.78, seed: 73, weathering: 0.74, name: '北墙攀墙藤蔓',
  }));
  zone02Adopt(nwG, HKProps.buildWallVinesAndIvy(nwG, {
    variant: 'cornerWrap', x: 13.68, y: 0.14, z: -6.20, ry: Math.PI,
    scale: 0.66, seed: 89, weathering: 0.78, name: '东北墙角外贴攀藤',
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
// 1F 吧台上方双盏昭和搪瓷伞形吊灯（HKProps pendantLamp，贴顶板 y=2.36，全部切换为资产库损坏/废土熔断交互态）
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg, { variant: 'pendantLamp', noWallSwitch: true, x:  9.65, y: 2.36, z: -1.65, ry: 0, seed: 218, weathering: 0.80 }));
zone02Adopt(eastBldg, HKProps.buildRetroAppliances(eastBldg, { variant: 'pendantLamp', noWallSwitch: true, x: 11.35, y: 2.36, z: -1.65, ry: 0, seed: 219, weathering: 0.78 }));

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
  variant: 'wallClimber', x: 13.68, y: 0.14, z: -2.30, ry: Math.PI / 2,
  scale: 1.05, seed: 148, weathering: 0.76, name: '书店东墙落地攀藤',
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
// 地下室内部三面背墙（东/南/西，背靠 M.soil 岩土）与顶板永久保留作为剖面背景，绝不隐藏以免吊灯/壁钟/砖块/藤蔓悬空
const baseShellG = group(baseG, 0, 0, 0, '二区地下室内部背墙与顶板');
// 1) 顶板（留出楼梯后方活板门洞）、纵横深木顶梁与走线老管道
box(baseShellG, M.cold, 10.18, -0.84, -3.05, 4.48, 0.24, 8.40, true);
box(baseShellG, M.cold, 12.90, -0.84, -6.42, 1.30, 0.24, 1.68, true);
box(baseShellG, M.cold, 12.90, -0.84, -1.74, 1.30, 0.24, 5.76, true);
for (const bz of [-6.2, -4.0, -1.8, 0.4]) box(baseShellG, EM.darkWood, 10.75, -1.04, bz, 5.45, 0.20, 0.22, true);
for (const bx of [9.45, 11.95]) box(baseShellG, EM.darkWood, bx, -1.04, -3.05, 0.20, 0.18, 8.20);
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
// 地下室瓷砖真实顶面 y = -4.215 + 0.022 / 2 = -4.204m；两座防潮木栈板（北/南）真实顶面 y = -4.19 + 0.05 / 2 = -4.165m
const BASE_TILE_TOP_Y = -4.204;
const northPalletG = group(baseG, 0, 0, 0, '地下室北侧防潮木栈板');
const southPalletG = group(baseG, 0, 0, 0, '地下室南侧防潮木栈板');
for (let i = 0; i < 4; i++) {
  box(northPalletG, EM.trimWood, 12.15, -4.19, -5.05 - 0.36 + i * 0.24, 1.48, 0.05, 0.18);
  box(southPalletG, EM.trimWood, 12.15, -4.19, -3.35 - 0.36 + i * 0.24, 1.48, 0.05, 0.18);
}

// 3) 东/南/西三面内部背墙 + 半高核桃木护墙板（腰壁）永久保留，仅北侧涵管挡板纳入 HKCutaway 剖切
box(baseShellG, EM.stucco, 13.52, -2.58, -3.05, 0.22, 3.32, 8.40, true);
box(baseShellG, EM.stucco, 10.75, -2.58,  1.06, 5.65, 3.32, 0.22, true);
box(baseShellG, M.concrete, 8.02, -2.58, -3.05, 0.22, 3.32, 8.40, true);
box(baseShellG, EM.darkWood, 10.75, -3.62,  0.92, 5.38, 1.20, 0.06);
box(baseShellG, EM.trimWood, 10.75, -3.01,  0.90, 5.42, 0.07, 0.09);
box(baseShellG, EM.darkWood, 13.38, -3.62, -3.05, 0.06, 1.20, 8.15);
box(baseShellG, EM.trimWood, 13.36, -3.01, -3.05, 0.09, 0.07, 8.18);
box(baseShellG, EM.darkWood,  8.16, -3.62, -3.05, 0.06, 1.20, 8.15);
box(baseShellG, EM.trimWood,  8.18, -3.01, -3.05, 0.09, 0.07, 8.18);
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

// 5) 东侧储藏角：2 只昭和橡木酒桶（稳坐南侧防潮木栈板）+ 3 只珈琲豆麻袋（2 只平躺叠放北侧木栈板 + 1 只敞口直立在旁地面）+ 3 只货箱
const barrelEast = zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'standingBarrel', x: 12.50, y: BASE_TILE_TOP_Y, z: -3.35, ry:  0.08, seed: 235, weathering: 0.52, name: '昭和橡木酒桶' }));
const barrelWest = zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'standingBarrel', x: 11.78, y: BASE_TILE_TOP_Y, z: -3.35, ry: -0.12, seed: 236, weathering: 0.68, name: '昭和橡木酒桶' }));
if (typeof HKProps.seatOnSurface === 'function') {
  HKProps.seatOnSurface(barrelEast, southPalletG);
  HKProps.seatOnSurface(barrelWest, southPalletG);
}
// 显式指定麻袋姿态（杜绝 seed 奇偶暗中换型），并通过 stackProps / seatOnSurface 按真实 Box3 精确落位（0 悬空 0 穿木栈板）
const sackFlatBot = zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', pose: 'lyingFlat', x: 12.05, y: BASE_TILE_TOP_Y, z: -5.05, ry:  0.08, seed: 180, weathering: 0.60, name: '珈琲豆麻袋（木栈板底层）' }));
const sackFlatTop = zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', pose: 'lyingFlat', x: 12.08, y: BASE_TILE_TOP_Y, z: -5.03, ry: -0.14, seed: 182, weathering: 0.58, name: '堆叠珈琲豆麻袋（木栈板上层）' }));
const sackOpenSide = zone02Adopt(baseG, HKProps.buildCellarStorageItems(baseG, { variant: 'burlapSack', pose: 'standingOpen', x: 12.48, y: BASE_TILE_TOP_Y, z: -4.32, ry: -0.10, seed: 181, weathering: 0.66, name: '敞口珈琲豆麻袋（栈板旁地面）' }));
if (typeof HKProps.stackProps === 'function') {
  HKProps.stackProps([sackFlatBot, sackFlatTop], northPalletG, { sinkBias: 0.008 });
}
if (typeof HKProps.seatOnSurface === 'function') {
  HKProps.seatOnSurface(sackOpenSide, BASE_TILE_TOP_Y);
}
const z2WoodCrate = zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'woodCrate',  x: 12.55, y: BASE_TILE_TOP_Y, z: -1.55, ry:  0.12, seed: 237, weathering: 0.62 }));
const z2BeerCrate = zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'beerCrate',  x: 11.78, y: BASE_TILE_TOP_Y, z: -1.52, ry: -0.18, seed: 238, weathering: 0.56 }));
const z2CardBox   = zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, { variant: 'cardboardBox', x: 8.65, y: BASE_TILE_TOP_Y, z: -3.55, ry: 0.15, seed: 239, weathering: 0.72 }));
if (typeof HKProps.seatOnSurface === 'function') {
  HKProps.seatOnSurface(z2WoodCrate, BASE_TILE_TOP_Y);
  HKProps.seatOnSurface(z2BeerCrate, BASE_TILE_TOP_Y);
  HKProps.seatOnSurface(z2CardBox, BASE_TILE_TOP_Y);
}

// 6) 西侧古书修复书房（HKProps 书架 + 带台虎钳双抽屉工作台 + 银行家绿罩台灯 + 真空管收音机 + 靠背木椅！）
zone02Adopt(baseG, HKProps.buildShelvingAndStorage(baseG, { variant: 'bookshelf', x: 8.36, y: -4.22, z: -2.15, ry: Math.PI / 2, seed: 240, weathering: 0.60 }));
const workBench = zone02Adopt(baseG, HKProps.buildTablesAndDesks(baseG, { variant: 'workBench', x: 9.75, y: -4.22, z: -4.55, ry: 0, seed: 241, weathering: 0.55 })).root;
// 工作台实测桌面顶面：H(0.84) + slabT/2(0.026) = 0.866 -> 世界 y = -4.22 + 0.866 = -3.354（收音机避让左侧蓝色台虎钳，0 悬空！）
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'bankerLamp', x: 10.22, y: -3.354, z: -4.46, ry: -0.35, seed: 242, weathering: 0.82 }));
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'woodRadio',  x:  9.48, y: -3.354, z: -4.64, ry:  0.22, seed: 243, weathering: 0.35 }));
zone02Adopt(baseG, HKProps.buildSeating(baseG, { variant: 'woodChair', x: 9.75, y: -4.22, z: -3.72, ry: Math.PI + 0.22, seed: 244, weathering: 0.58 }));
// 工作台旁旧课本（2 本闭合课本逐层精确叠放 + 1 本摊开平放在旁边地面，零穿模零悬空）
const bookClosedBot = zone02Adopt(baseG, HKProps.buildCampusStationery(baseG, {
  variant: 'schoolTextbook', bookStyle: 0, colorIndex: 0,
  x: 10.82, y: BASE_TILE_TOP_Y, z: -4.35, ry: -0.18, seed: 183, weathering: 0.68, name: '古书修复闭合旧课本（底层）',
}));
const bookClosedTop = zone02Adopt(baseG, HKProps.buildCampusStationery(baseG, {
  variant: 'schoolTextbook', bookStyle: 0, colorIndex: 2,
  x: 10.84, y: BASE_TILE_TOP_Y, z: -4.34, ry:  0.14, seed: 185, weathering: 0.68, name: '古书修复闭合旧课本（上层）',
}));
const bookOpenFlat = zone02Adopt(baseG, HKProps.buildCampusStationery(baseG, {
  variant: 'schoolTextbook', bookStyle: 1, colorIndex: 1,
  x: 11.16, y: BASE_TILE_TOP_Y, z: -4.28, ry:  0.24, seed: 184, weathering: 0.68, name: '古书修复摊开旧课本',
}));
if (typeof HKProps.stackProps === 'function') {
  HKProps.stackProps([bookClosedBot, bookClosedTop], BASE_TILE_TOP_Y);
}
if (typeof HKProps.seatOnSurface === 'function') {
  HKProps.seatOnSurface(bookOpenFlat, BASE_TILE_TOP_Y);
}

// 7) 双盏搪瓷绿罩吊灯（HKProps pendantLamp，贴地下室顶板 y=-0.96，全部切换为资产库损坏/废土熔断交互态）+ 冷青生物微光主导照明
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'pendantLamp', noWallSwitch: true, x:  9.75, y: -0.96, z: -4.45, ry: 0, seed: 245, weathering: 0.82 }));
zone02Adopt(baseG, HKProps.buildRetroAppliances(baseG, { variant: 'pendantLamp', noWallSwitch: true, x: 11.95, y: -0.96, z: -3.65, ry: 0, seed: 246, weathering: 0.80 }));
const basementLight = HKProps.createManagedPointLight(0x62f0da, 1.45, 4.6, 2.0);
basementLight.position.set(9.85, -2.85, -4.45);
basementLight.userData = Object.assign(basementLight.userData || {}, { lightPriority: 3, lightProfile: 'bio_mushroom' });
window.HKRuntime.zoneAssembly.registerZoneLight(baseG, basementLight, { zoneId: '02_east_shops' });
// 北侧圆形涵管洞口内冷青水反光补光（半径收紧至 3.2m，只照亮洞口内石阶/酒桶，不穿透外墙）
const basementCulvertGlow = HKProps.createManagedPointLight(0x50d8c8, 0.68, 3.2, 2.0);
basementCulvertGlow.position.set(11.40, -2.45, -6.25);
basementCulvertGlow.userData = Object.assign(basementCulvertGlow.userData || {}, { lightPriority: 2, lightProfile: 'bio_mushroom' });
window.HKRuntime.zoneAssembly.registerZoneLight(baseG, basementCulvertGlow, { zoneId: '02_east_shops' });

// 7B) 地下室独立水位淹没体 + 3D 体积多水柱涵洞瀑布（完全归属 02_east_shops，三态水位驱动：干涸/倾泻/淹没）
(function buildZone02BasementFloodWater() {
  const culX = 11.40, culR = 0.625, culFloorY = -2.95, culCenterY = culFloorY + culR, culTopY = culFloorY + culR * 2;
  const _clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const _mix = (a, b, t) => a + (b - a) * t;
  const z2FloodU = {
    uTime: typeof clockUniform !== 'undefined' ? clockUniform : { value: 0 },
    uNightK: typeof globalNightK !== 'undefined' ? globalNightK : { value: 0 },
    uSunsetK: typeof globalSunsetK !== 'undefined' ? globalSunsetK : { value: 0 },
    uFlowStr: { value: 0.0 },
    uImpactXZ: { value: new T.Vector2(culX, -6.42) },
  };

  // 统一水色调色板：与 HKWaterSystem.PRESETS 同源（白天/黄昏/夜晚 + 透明度区间），消除裸 Shader 发白失调
  const _z2WSPresets = (typeof window !== 'undefined' && window.HKWaterSystem && window.HKWaterSystem.PRESETS) || {};
  const _z2Palette = (key, fallback) => {
    const p = _z2WSPresets[key] || {};
    return {
      shallowDay: p.shallowDay != null ? p.shallowDay : fallback.shallowDay,
      deepDay: p.deepDay != null ? p.deepDay : fallback.deepDay,
      shallowNight: p.shallowNight != null ? p.shallowNight : fallback.shallowNight,
      deepNight: p.deepNight != null ? p.deepNight : fallback.deepNight,
      alphaRange: Array.isArray(p.alphaRange) ? p.alphaRange : fallback.alphaRange,
    };
  };
  const _z2WaterPal = _z2Palette('pond', {
    shallowDay: 0x7dd6c8, deepDay: 0x196e7d, shallowNight: 0x265d75, deepNight: 0x07263f, alphaRange: [0.24, 0.56],
  });
  const _z2FallPal = _z2Palette('stream', {
    shallowDay: 0x8be0d4, deepDay: 0x2f8e98, shallowNight: 0x28627a, deepNight: 0x0d3048, alphaRange: [0.28, 0.48],
  });
  const _z2PalUniforms = (pal) => ({
    uShallowDay: { value: new T.Color(pal.shallowDay) },
    uDeepDay: { value: new T.Color(pal.deepDay) },
    uShallowNight: { value: new T.Color(pal.shallowNight) },
    uDeepNight: { value: new T.Color(pal.deepNight) },
    uAlphaRange: { value: new T.Vector2(pal.alphaRange[0], pal.alphaRange[1]) },
  });

  // 地下室积水面：统一昼夜透视水色 + 焦散 + 落水扰动（不再用大块发白高光，输出经 tonemapping/colorspace）
  const z2WaterMat = new T.ShaderMaterial({
    transparent: true, depthWrite: false, side: T.DoubleSide,
    uniforms: Object.assign({}, z2FloodU, _z2PalUniforms(_z2WaterPal)),
    vertexShader: `varying vec3 vW; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uNightK, uSunsetK, uFlowStr;
      uniform vec2 uImpactXZ, uAlphaRange;
      uniform vec3 uShallowDay, uDeepDay, uShallowNight, uDeepNight;
      varying vec3 vW;
      void main() {
        vec2 p = vW.xz;
        float d = length(p - uImpactXZ);
        float c1 = sin(p.x * 2.5 + uTime * 1.15) * cos(p.y * 2.2 - uTime * 0.95);
        float c2 = sin((p.x + p.y) * 3.1 - uTime * 1.45) * 0.5 + 0.5;
        float caustic = smoothstep(0.58, 0.88, (c1 * 0.5 + 0.5) * 0.65 + c2 * 0.35);
        float churn = exp(-d * 1.45) * (0.55 + 0.45 * sin(uTime * 6.5 - d * 5.0 + p.x * 4.0)) * uFlowStr;
        vec3 shallow = mix(uShallowDay, uShallowNight, uNightK);
        vec3 deep = mix(uDeepDay, uDeepNight, uNightK);
        vec3 warm = vec3(1.12, 0.95, 0.86);
        shallow = mix(shallow, shallow * warm, uSunsetK * 0.45);
        deep = mix(deep, deep * warm, uSunsetK * 0.45);
        // 浅水清透 -> 落水暗流/焦散区自然加深；不再叠加发白高光片
        float deepMix = clamp(caustic * 0.38 + churn * 0.32, 0.0, 0.72);
        vec3 col = mix(shallow, deep, 0.30 + 0.55 * deepMix);
        float alpha = clamp(mix(uAlphaRange.x, uAlphaRange.y, clamp(0.32 + deepMix * 0.62 + churn * 0.22, 0.0, 1.0)), 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const z2BasementWater = mesh(new T.PlaneGeometry(5.52, 8.20), z2WaterMat, baseG, false, false);
  z2BasementWater.name = 'zone02_basement_water';
  z2BasementWater.userData.noBatch = true;
  z2BasementWater.userData.noMerge = true;
  z2BasementWater.rotation.x = -Math.PI / 2;
  z2BasementWater.position.set(10.75, -4.21, -3.15);
  z2BasementWater.visible = false;
  window.__hkBasementWaterOwner = '02_east_shops';

  // [方案 A] 真实 3D 体积多水柱涵洞瀑布（5 股封闭椭圆截面 3D 弯曲水柱 + 三层 3D InstancedMesh 泡沫与飞溅）
  const wfGroup = group(baseG, 0, 0, 0, 'zone02_volumetric_waterfall');
  wfGroup.userData.noBatch = true;
  wfGroup.userData.noMerge = true;
  wfGroup.userData.isVolumetric3D = true;

  const z2VolWaterfallMat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.FrontSide,
    uniforms: Object.assign({}, z2FloodU, _z2PalUniforms(_z2FallPal)),
    vertexShader: `
      uniform float uTime;
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vUv = uv;
        float pulse = sin(uv.y * 14.0 - uTime * 9.5 + uv.x * 6.28318) * 0.011 * smoothstep(0.05, 0.35, uv.y);
        vec3 displaced = position + normal * pulse;
        vec4 wp = modelMatrix * vec4(displaced, 1.0);
        vW = wp.xyz;
        vN = normalize(mat3(modelMatrix) * normal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform float uTime, uNightK, uSunsetK;
      uniform vec2 uAlphaRange;
      uniform vec3 uShallowDay, uDeepDay, uShallowNight, uDeepNight;
      varying vec3 vN;
      varying vec3 vW;
      varying vec2 vUv;
      void main() {
        vec3 N = normalize(vN);
        vec3 V = normalize(cameraPosition - vW);
        vec3 L = normalize(vec3(0.38, 0.82, 0.42));
        float ndl = dot(N, L) * 0.5 + 0.5;
        float celBand = smoothstep(0.36, 0.62, ndl);
        float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.1);
        float flowT = vUv.y * 12.0 - uTime * 8.6;
        float streak1 = sin(vUv.x * 18.8495 + sin(flowT * 0.85) * 1.4) * 0.5 + 0.5;
        float streak2 = sin(flowT * 2.1 + vUv.x * 12.5663) * 0.5 + 0.5;
        float foamStreak = smoothstep(0.62, 0.90, streak1 * 0.55 + streak2 * 0.55);
        float baseAeration = smoothstep(0.66, 1.0, vUv.y);
        vec3 deepC = mix(uDeepDay, uDeepNight, uNightK);
        vec3 litC  = mix(uShallowDay, uShallowNight, uNightK);
        vec3 warm  = vec3(1.12, 0.95, 0.86);
        litC = mix(litC, litC * warm, uSunsetK * 0.45);
        // 白沫用同色系浅水提亮（绝不再叠加纯白高光片）
        vec3 foamC = mix(litC * 1.10 + vec3(0.015, 0.03, 0.03), deepC, 0.18);
        vec3 col = mix(deepC, litC, celBand);
        col = mix(col, foamC, clamp(fresnel * 0.40 + foamStreak * 0.30 + baseAeration * 0.36, 0.0, 0.78));
        float alpha = clamp(mix(uAlphaRange.x, uAlphaRange.y, clamp(0.50 + fresnel * 0.22 + baseAeration * 0.22, 0.0, 1.0)), 0.0, 0.92);
        gl_FragColor = vec4(col, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  // 5 股错落 3D 体积水柱配置（中心厚主水舌 + 4 股侧向错落分流，每根均为闭合椭圆截面管体）
  const wfSegLen = 18;
  const wfSegRad = 10;
  const streamDefs = [
    { name: 'wf_stream_main',    uOff:  0.00, rxBase: 0.23, ryBase: 0.125, spdMul: 1.00, spreadX:  0.00, phase: 0.0 },
    { name: 'wf_stream_left_in', uOff: -0.36, rxBase: 0.13, ryBase: 0.088, spdMul: 0.94, spreadX: -0.07, phase: 1.4 },
    { name: 'wf_stream_right_in',uOff:  0.36, rxBase: 0.13, ryBase: 0.088, spdMul: 0.96, spreadX:  0.07, phase: 2.8 },
    { name: 'wf_stream_left_out',uOff: -0.70, rxBase: 0.08, ryBase: 0.062, spdMul: 0.84, spreadX: -0.14, phase: 4.1 },
    { name: 'wf_stream_right_out',uOff: 0.70, rxBase: 0.08, ryBase: 0.062, spdMul: 0.86, spreadX:  0.14, phase: 5.5 },
  ];

  const streamMeshes = [];
  const streamTrajs = [];
  for (const sd of streamDefs) {
    const vertCount = (wfSegLen + 1) * (wfSegRad + 1);
    const posArr = new Float32Array(vertCount * 3);
    const normArr = new Float32Array(vertCount * 3);
    const uvArr = new Float32Array(vertCount * 2);
    const idx = [];
    for (let iv = 0; iv <= wfSegLen; iv++) {
      for (let ir = 0; ir <= wfSegRad; ir++) {
        const k = iv * (wfSegRad + 1) + ir;
        uvArr[k * 2] = ir / wfSegRad;
        uvArr[k * 2 + 1] = iv / wfSegLen;
      }
    }
    for (let iv = 0; iv < wfSegLen; iv++) {
      for (let ir = 0; ir < wfSegRad; ir++) {
        const a = iv * (wfSegRad + 1) + ir;
        const b = a + (wfSegRad + 1);
        idx.push(a, b, a + 1, a + 1, b, b + 1);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
    geo.setAttribute('normal', new T.BufferAttribute(normArr, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
    geo.setIndex(idx);
    const sm = mesh(geo, z2VolWaterfallMat, wfGroup, false, false);
    sm.name = sd.name;
    sm.userData.noBatch = true;
    sm.userData.noMerge = true;
    sm.userData.isVolumetric3D = true;
    sm.userData.streamDef = sd;
    sm.renderOrder = 3;
    streamMeshes.push({ mesh: sm, geo, posArr, normArr, def: sd });
    streamTrajs.push({ startX: culX, lipY: culFloorY + 0.15, throwDist: 0.65, dropH: 0.5, botY: -3.0 });
  }

  // 三层 3D InstancedMesh 体积泡沫与飞溅粒子（零平面贴图）
  const foamMat = new T.MeshStandardMaterial({
    color: 0xe6f9fb, roughness: 0.42, metalness: 0.0,
    emissive: 0x3b7a8c, emissiveIntensity: 0.22,
    transparent: true, opacity: 0.88,
  });
  const splashMat = new T.MeshStandardMaterial({
    color: 0xbef2f7, roughness: 0.24, metalness: 0.05,
    emissive: 0x2a697c, emissiveIntensity: 0.18,
    transparent: true, opacity: 0.82,
  });

  // 层 1：沿 3D 水柱表面滚落的 48 颗立体白色浪花团
  const SURF_COUNT = 48;
  const wfSurfaceFoamInst = new T.InstancedMesh(new T.IcosahedronGeometry(0.044, 1), foamMat, SURF_COUNT);
  wfSurfaceFoamInst.name = 'zone02_wf_surface_foam_3d';
  wfSurfaceFoamInst.userData.noBatch = true;
  wfSurfaceFoamInst.userData.noMerge = true;
  wfSurfaceFoamInst.renderOrder = 4;
  wfGroup.add(wfSurfaceFoamInst);
  const surfSeeds = [];
  for (let i = 0; i < SURF_COUNT; i++) {
    surfSeeds.push({
      streamIdx: i % streamDefs.length,
      ph: (i * 0.6180339) % 1.0,
      ang: (i * 2.39996) % (Math.PI * 2),
      spd: 0.92 + ((i * 17) % 10) * 0.045,
      radMul: 0.72 + ((i * 13) % 7) * 0.09,
    });
  }

  // 层 2：落水冲击处 32 团立体翻涌 3D 体积泡沫云（取代平面圆环贴图）
  const BILLOW_COUNT = 32;
  const wfImpactBillowsInst = new T.InstancedMesh(new T.IcosahedronGeometry(0.095, 1), foamMat, BILLOW_COUNT);
  wfImpactBillowsInst.name = 'zone02_wf_impact_billows_3d';
  wfImpactBillowsInst.userData.noBatch = true;
  wfImpactBillowsInst.userData.noMerge = true;
  wfImpactBillowsInst.renderOrder = 4;
  wfGroup.add(wfImpactBillowsInst);
  const billowSeeds = [];
  for (let i = 0; i < BILLOW_COUNT; i++) {
    const ringK = i < 12 ? 0.22 : (i < 24 ? 0.48 : 0.76);
    billowSeeds.push({
      ang: (i / BILLOW_COUNT) * Math.PI * 2 + (i % 3) * 0.35,
      dist: ringK * (0.78 + ((i * 11) % 5) * 0.12),
      ph: (i * 0.37) % 1.0,
      scaleBase: (i < 12 ? 1.15 : 0.78) + ((i * 7) % 5) * 0.11,
      rotSpd: (i % 2 === 0 ? 1 : -1) * (1.2 + (i % 5) * 0.4),
    });
  }

  // 层 3：36 颗 3D 抛物线弹跳飞溅水珠（淹没态自动转为涵洞口上涌 3D 气泡）
  const SPLASH_COUNT = 36;
  const wfSplashDropsInst = new T.InstancedMesh(new T.IcosahedronGeometry(0.028, 1), splashMat, SPLASH_COUNT);
  wfSplashDropsInst.name = 'zone02_wf_splash_drops_3d';
  wfSplashDropsInst.userData.noBatch = true;
  wfSplashDropsInst.userData.noMerge = true;
  wfSplashDropsInst.renderOrder = 4;
  wfGroup.add(wfSplashDropsInst);
  const splashSeeds = [];
  for (let i = 0; i < SPLASH_COUNT; i++) {
    const a = -Math.PI * 0.42 + ((i * 0.754877) % 1.0) * Math.PI * 0.84;
    const spd = 0.28 + ((i * 19) % 11) * 0.045;
    splashSeeds.push({
      ph: (i * 0.29) % 1.0,
      vx: Math.sin(a) * spd,
      vz: Math.cos(a) * spd * 0.85 + 0.14,
      hPeak: 0.18 + ((i * 13) % 9) * 0.035,
      sc: 0.68 + ((i * 7) % 6) * 0.14,
      subX: culX + Math.sin(i * 2.4) * 0.38,
      subZ: -7.12 + ((i * 17) % 10) * 0.065,
    });
  }

  const _dummy = new T.Object3D();
  const _ptC = new T.Vector3();
  const _ptN = new T.Vector3();
  const _ptP = new T.Vector3();
  const _tan = new T.Vector3();
  const _radX = new T.Vector3();
  const _radN = new T.Vector3();
  const _upRef = new T.Vector3(1, 0, 0);

  let _curZ2WaterY = -999;
  let _curRiverY = -2.15;
  let _curImpactZ = -6.42;
  let _curFlowK = 0.0;
  let _curDropH = 0.0;
  let _curState = 'dry'; // 'dry' | 'pouring' | 'submerged'
  let _lastGeoKey = '';

  function rebuildVolumetricStreams(topY, botY, flowK) {
    const dropH = Math.max(0.14, topY - botY);
    const dy = _clamp(topY - culCenterY, -culR + 0.04, culR - 0.04);
    const maxAng = Math.acos(_clamp(-dy / culR, -0.95, 0.95));
    const speedZ = 0.48 + _clamp((topY - culFloorY) * 0.46, 0.12, 0.72);
    const flowScale = _clamp(0.45 + flowK * 0.75, 0.42, 1.22);
    _curDropH = dropH;
    _curImpactZ = -7.24 + 0.34 + speedZ * Math.sqrt(dropH * 0.95);
    z2FloodU.uImpactXZ.value.set(culX, _curImpactZ);

    for (let si = 0; si < streamMeshes.length; si++) {
      const sm = streamMeshes[si];
      const sd = sm.def;
      const ang = sd.uOff * maxAng * 0.86;
      const startX = culX + Math.sin(ang) * (culR - 0.07);
      const arcFloorY = culCenterY - Math.cos(ang) * (culR - 0.05);
      const depthBias = sd.uOff === 0 ? 0.68 : (Math.abs(sd.uOff) < 0.5 ? 0.58 : 0.74);
      const lipY = Math.max(arcFloorY + 0.05, _mix(arcFloorY + 0.06, topY - 0.04, depthBias));
      const localDrop = Math.max(0.16, lipY - botY);
      const throwDist = (0.34 + speedZ * Math.sqrt(dropH * 0.95)) * sd.spdMul;
      streamTrajs[si].startX = startX;
      streamTrajs[si].lipY = lipY;
      streamTrajs[si].throwDist = throwDist;
      streamTrajs[si].dropH = localDrop;
      streamTrajs[si].botY = botY;

      const evalCenter = (fv, out) => {
        const cx = startX + sd.spreadX * fv * (0.6 + 0.4 * fv);
        const cy = Math.max(botY - 0.08, lipY - fv * fv * localDrop);
        const cz = -7.24 + fv * throwDist;
        out.set(cx, cy, cz);
      };

      const posArr = sm.posArr;
      const normArr = sm.normArr;
      for (let iv = 0; iv <= wfSegLen; iv++) {
        const fv = iv / wfSegLen;
        evalCenter(fv, _ptC);
        evalCenter(Math.max(0, fv - 0.025), _ptP);
        evalCenter(Math.min(1, fv + 0.025), _ptN);
        _tan.subVectors(_ptN, _ptP).normalize();
        // 构造垂直于切线的截面正交基 (_radX 横向宽度, _radN 厚度方向)
        _radN.crossVectors(_tan, _upRef);
        if (_radN.lengthSq() < 1e-5) _radN.set(0, 0, 1);
        _radN.normalize();
        _radX.crossVectors(_radN, _tan).normalize();

        const waveR = 1.0 + 0.08 * Math.sin(fv * 9.0 + sd.phase);
        const rx = sd.rxBase * flowScale * (1.0 - 0.12 * fv + 0.18 * fv * fv) * waveR;
        const ry = sd.ryBase * flowScale * (1.0 - 0.24 * fv) * waveR;

        for (let ir = 0; ir <= wfSegRad; ir++) {
          const a = (ir / wfSegRad) * Math.PI * 2;
          const ca = Math.cos(a), sa = Math.sin(a);
          const ox = _radX.x * ca * rx + _radN.x * sa * ry;
          const oy = _radX.y * ca * rx + _radN.y * sa * ry;
          const oz = _radX.z * ca * rx + _radN.z * sa * ry;
          const nx = _radX.x * (ca / Math.max(0.01, rx)) + _radN.x * (sa / Math.max(0.01, ry));
          const ny = _radX.y * (ca / Math.max(0.01, rx)) + _radN.y * (sa / Math.max(0.01, ry));
          const nz = _radX.z * (ca / Math.max(0.01, rx)) + _radN.z * (sa / Math.max(0.01, ry));
          const nLen = Math.hypot(nx, ny, nz) || 1;
          const k = (iv * (wfSegRad + 1) + ir) * 3;
          posArr[k]     = _ptC.x + ox;
          posArr[k + 1] = _ptC.y + oy;
          posArr[k + 2] = _ptC.z + oz;
          normArr[k]     = nx / nLen;
          normArr[k + 1] = ny / nLen;
          normArr[k + 2] = nz / nLen;
        }
      }
      sm.geo.attributes.position.needsUpdate = true;
      sm.geo.attributes.normal.needsUpdate = true;
      sm.geo.computeBoundingSphere();
      sm.geo.computeBoundingBox();
    }
  }

  function animateVolumetricParticles(t) {
    const nightK = z2FloodU.uNightK ? z2FloodU.uNightK.value : 0;
    foamMat.emissiveIntensity = _mix(0.24, 0.08, nightK);
    splashMat.emissiveIntensity = _mix(0.20, 0.06, nightK);

    if (_curState === 'dry') {
      wfGroup.visible = false;
      return;
    }
    wfGroup.visible = true;

    const isPouring = _curState === 'pouring';
    for (const sm of streamMeshes) sm.mesh.visible = isPouring;
    wfSurfaceFoamInst.visible = isPouring;
    wfImpactBillowsInst.visible = true;
    wfSplashDropsInst.visible = true;

    if (isPouring) {
      const flowScale = _clamp(0.45 + _curFlowK * 0.75, 0.42, 1.22);
      // 层 1：沿 3D 水柱表面高速滚落的浪花团
      for (let i = 0; i < SURF_COUNT; i++) {
        const s = surfSeeds[i];
        const tr = streamTrajs[s.streamIdx];
        const sd = streamDefs[s.streamIdx];
        const fv = (t * (1.25 * s.spd) + s.ph) % 1.0;
        const cx = tr.startX + sd.spreadX * fv * (0.6 + 0.4 * fv);
        const cy = Math.max(tr.botY - 0.02, tr.lipY - fv * fv * tr.dropH);
        const cz = -7.24 + fv * tr.throwDist;
        const rx = sd.rxBase * flowScale * (1.0 - 0.10 * fv);
        const ry = sd.ryBase * flowScale * (1.0 - 0.22 * fv);
        _dummy.position.set(
          cx + Math.cos(s.ang + t * 2.5) * rx * 0.88,
          cy + Math.sin(s.ang + t * 2.5) * ry * 0.82,
          cz + Math.abs(Math.sin(s.ang)) * 0.04
        );
        _dummy.rotation.set(t * 3.2 + i, t * 2.1 + s.ph * 6.0, 0);
        const sc = s.radMul * (0.55 + 0.55 * fv) * _clamp(_curFlowK + 0.25, 0.45, 1.15);
        _dummy.scale.set(sc * 0.9, sc * (1.1 + fv * 0.5), sc * 0.9);
        _dummy.updateMatrix();
        wfSurfaceFoamInst.setMatrixAt(i, _dummy.matrix);
      }
      wfSurfaceFoamInst.instanceMatrix.needsUpdate = true;

      // 层 2：落水点 3D 翻涌立体泡沫团
      const spreadR = 0.58 * _clamp(0.55 + _curFlowK * 0.65, 0.5, 1.25);
      for (let i = 0; i < BILLOW_COUNT; i++) {
        const b = billowSeeds[i];
        const cyc = (t * 1.45 + b.ph) % 1.0;
        const r = b.dist * spreadR * (0.65 + cyc * 0.55);
        const ang = b.ang + t * 0.35 * (i % 2 === 0 ? 1 : -1);
        const env = Math.sin(cyc * Math.PI);
        _dummy.position.set(
          culX + Math.cos(ang) * r * 1.25,
          _curZ2WaterY + 0.02 + env * 0.11 * _clamp(_curFlowK + 0.2, 0.4, 1.1),
          _curImpactZ + Math.sin(ang) * r * 0.78
        );
        _dummy.rotation.set(t * b.rotSpd, ang, t * 0.8);
        const sc = b.scaleBase * (0.42 + env * 0.82) * _clamp(0.5 + _curFlowK * 0.65, 0.45, 1.2);
        _dummy.scale.set(sc * 1.15, sc * 0.72, sc * 1.05);
        _dummy.updateMatrix();
        wfImpactBillowsInst.setMatrixAt(i, _dummy.matrix);
      }
      wfImpactBillowsInst.instanceMatrix.needsUpdate = true;

      // 层 3：落水点 3D 抛物线弹跳飞溅水珠
      for (let i = 0; i < SPLASH_COUNT; i++) {
        const sp = splashSeeds[i];
        const u = (t * 1.95 + sp.ph) % 1.0;
        const hopY = Math.sin(u * Math.PI) * sp.hPeak * _clamp(0.6 + _curFlowK * 0.7, 0.5, 1.35);
        _dummy.position.set(
          culX + sp.vx * u * 1.35,
          _curZ2WaterY + 0.03 + hopY,
          _curImpactZ + sp.vz * u * 1.45
        );
        _dummy.rotation.set(u * 4.0, i, 0);
        const sc = sp.sc * (1.0 - u * 0.52) * _clamp(0.55 + _curFlowK * 0.6, 0.5, 1.2);
        _dummy.scale.setScalar(sc);
        _dummy.updateMatrix();
        wfSplashDropsInst.setMatrixAt(i, _dummy.matrix);
      }
      wfSplashDropsInst.instanceMatrix.needsUpdate = true;
    } else {
      // 淹没态（submerged）：隐藏瀑布水柱，转为涵洞口水下涌流翻滚气泡（零水下悬浮瀑布！）
      for (let i = 0; i < BILLOW_COUNT; i++) {
        const b = billowSeeds[i];
        const cyc = (t * 0.75 + b.ph) % 1.0;
        const env = Math.sin(cyc * Math.PI);
        _dummy.position.set(
          culX + Math.cos(b.ang) * b.dist * 0.55,
          _curZ2WaterY + 0.01 + env * 0.035,
          -6.95 + Math.abs(Math.sin(b.ang)) * 0.55
        );
        _dummy.rotation.set(t * 0.8, b.ang, 0);
        const sc = b.scaleBase * env * 0.48;
        _dummy.scale.set(sc * 1.1, sc * 0.45, sc * 1.1);
        _dummy.updateMatrix();
        wfImpactBillowsInst.setMatrixAt(i, _dummy.matrix);
      }
      wfImpactBillowsInst.instanceMatrix.needsUpdate = true;

      for (let i = 0; i < SPLASH_COUNT; i++) {
        const sp = splashSeeds[i];
        const u = (t * 0.85 + sp.ph) % 1.0;
        _dummy.position.set(
          sp.subX + Math.sin(t * 2.2 + i) * 0.04,
          _curZ2WaterY - 0.24 + u * 0.26,
          sp.subZ + u * 0.22
        );
        _dummy.rotation.set(0, 0, 0);
        const sc = sp.sc * Math.sin(u * Math.PI) * 0.85;
        _dummy.scale.setScalar(Math.max(0.001, sc));
        _dummy.updateMatrix();
        wfSplashDropsInst.setMatrixAt(i, _dummy.matrix);
      }
      wfSplashDropsInst.instanceMatrix.needsUpdate = true;
    }
  }

  const syncZ2BasementWater = (tArg) => {
    let riverY = -2.15;
    if (window.WorldState && typeof window.WorldState.waterY === 'number' && Number.isFinite(window.WorldState.waterY)) {
      riverY = window.WorldState.waterY;
    } else if (typeof window.__hkRiverWaterY === 'number' && Number.isFinite(window.__hkRiverWaterY)) {
      riverY = window.__hkRiverWaterY;
    } else if (typeof document !== 'undefined') {
      const sl = document.getElementById('waterLevelSlider');
      if (sl && Number.isFinite(parseFloat(sl.value))) riverY = parseFloat(sl.value);
    }
    _curRiverY = riverY;
    const u = _clamp((riverY - culFloorY) / (-1.70 - culFloorY), 0, 1);
    const floodK = u * u * (3 - 2 * u);
    const baseWaterY = _mix(-4.21, Math.min(riverY, -1.80), floodK);
    z2BasementWater.position.y = baseWaterY;
    z2BasementWater.visible = floodK > 0.01;
    _curZ2WaterY = floodK > 0.01 ? baseWaterY : -999;
    window.__hkBasementWaterY = _curZ2WaterY;

    const overCulvert = riverY > culFloorY + 0.04;
    const topY = Math.min(riverY, culTopY - 0.08);
    const dropH = topY - baseWaterY;
    if (!overCulvert) {
      _curState = 'dry';
      _curFlowK = 0.0;
    } else if (dropH > 0.14) {
      _curState = 'pouring';
      _curFlowK = _clamp((riverY - culFloorY) * 1.15, 0.25, 1.0);
      const geoKey = `${topY.toFixed(3)}_${baseWaterY.toFixed(3)}`;
      if (geoKey !== _lastGeoKey) {
        _lastGeoKey = geoKey;
        rebuildVolumetricStreams(topY, baseWaterY, _curFlowK);
      }
    } else {
      _curState = 'submerged';
      _curFlowK = 0.22;
      _curImpactZ = -6.92;
      z2FloodU.uImpactXZ.value.set(culX, _curImpactZ);
    }
    z2FloodU.uFlowStr.value = _curFlowK;
    const tVal = typeof tArg === 'number' ? tArg : (z2FloodU.uTime ? z2FloodU.uTime.value : 0);
    animateVolumetricParticles(tVal);
  };

  window.__hkSyncZone02BasementWater = () => syncZ2BasementWater();
  window.__hkZone02WaterfallDebug = () => ({
    owner: window.__hkBasementWaterOwner,
    state: _curState,
    riverY: _curRiverY,
    baseWaterY: _curZ2WaterY,
    impactZ: _curImpactZ,
    flowK: _curFlowK,
    dropH: _curDropH,
    groupVisible: wfGroup.visible,
    streamCount: streamMeshes.length,
    streamsVisible: streamMeshes.filter((s) => s.mesh.visible).length,
    surfaceFoamVisible: wfSurfaceFoamInst.visible,
    billowsVisible: wfImpactBillowsInst.visible,
    splashVisible: wfSplashDropsInst.visible,
    basementWaterVisible: z2BasementWater.visible,
  });

  syncZ2BasementWater(0);
  const _z2WaterQuery = (wx, wz) => {
    if (wx < 7.95 || wx > 13.55 || wz < -7.25 || wz > 1.10) return null;
    const wy = (typeof window.__hkBasementWaterY === 'number') ? window.__hkBasementWaterY : _curZ2WaterY;
    if (!(wy > -4.20)) return null;
    return {
      waterY: wy,
      ceilingY: -1.08,
      bounds: { minX: 8.28, maxX: 13.22, minZ: -6.92, maxZ: 0.78 },
    };
  };
  if (window.HKRuntime && window.HKRuntime.waterField && typeof window.HKRuntime.waterField.registerZone === 'function') {
    window.HKRuntime.waterField.registerZone('zone02_basement', _z2WaterQuery);
  } else if (window.HKRuntime && window.HKRuntime.buoyancy && typeof window.HKRuntime.buoyancy.registerWaterVolume === 'function') {
    window.HKRuntime.buoyancy.registerWaterVolume('zone02_basement', _z2WaterQuery);
  }
  if (typeof animators !== 'undefined' && Array.isArray(animators)) {
    animators.push((t) => syncZ2BasementWater(t));
  }

  // [从 06 区归位] 书店地下室散落旧书堆与旧木箱（严格位于 02 区地下室空旷地面，避开工作台与咖啡豆麻袋零穿模）
  for (const [bkx, bkz, bsry, bsd] of [[10.85, -2.85, 0.45, 625], [10.62, -3.55, 1.05, 626], [9.45, -2.95, -0.35, 627]]) {
    zone02Adopt(baseG, HKProps.buildDebrisScatter(baseG, {
      variant: 'bookStack', x: bkx, y: -4.20, z: bkz, ry: bsry, seed: bsd, weathering: 0.86, name: '地下室散落旧书堆',
    }));
  }
  for (const [bcx, bcz, bcry, bcsd] of [[8.85, -2.35, 0.32, 628], [12.55, -2.45, -0.24, 629]]) {
    zone02Adopt(baseG, HKProps.buildCratesAndBoxes(baseG, {
      variant: 'woodCrate', x: bcx, y: -4.20, z: bcz, ry: bcry, seed: bcsd, weathering: 0.82, name: '地下室旧木箱',
    }));
  }
})();

// 7C) 涵管洞口地下室浮动按钮已按要求移除，改由模块化工具栏统一开关「🧱 隐藏隔板」(HKCutaway / 快捷键 H) 透看全部室内与地下室

// 2C. 已彻底移除旧 addVolumetricZone 体积丁达尔：咖啡店斜屋顶木椽条间不再生成锯齿光幕，
// 屋顶破口改为依赖晴朗清晨/黄昏的自然天光与室内实光，夜晚、雨天与暴雪完全关闭体积光。
/* [已淘汰·历史审计留档] 以下旧体积光参数不再创建任何网格（禁止恢复 addVolumetricZone）：
   id: 'zone02_bookstore_roof',
   bounds: { min: [8.05, 0.72, -5.85], max: [12.02, 6.82, -1.25] },
   roofClip: { ridgeZ: -3.60, ridgeY: 6.82, slope: 0.328 },
   flatRoofClip: { splitX: 12.00, maxY: 5.95 },
   shape: 'softbox', power: 0.90, dayScale: 0.62, nightScale: 0.0,
*/

// 2C-2. 咖啡店/书店 3F & 2F 真窗框穿窗柔光（废弃锯齿体积盒的干净替代）：
// 严格锚定在北墙 z=-6.08 真实窗洞内侧（3F 窗 y=4.57..5.79、2F 窗 y=2.84..4.06，均远低于屋顶椽条 y>=6.10），
// 斜落于 3F/2F 室内地板（y=4.38 / y=2.48），彻底杜绝锯齿三角块与屋顶穿出。
if (window.HKLightingFX && typeof window.HKLightingFX.addCanopyShafts === 'function') {
  window.HKLightingFX.addCanopyShafts({
    id: 'zone02_cafe_2f_window_shafts',
    parent: effects,
    dayScale: 1.05,
    nightScale: 0.58,
    maxSwingDeg: 8,
    angleWindow: { minElevDeg: 4, maxElevDeg: 78 },
    shafts: [
      { top: [9.15, 5.72, -5.92], low: [9.85, 4.38, -3.45], r: [0.22, 0.56], power: 0.42 },
      { top: [9.68, 5.68, -5.92], low: [10.42, 4.38, -3.20], r: [0.16, 0.44], power: 0.34 },
      { top: [12.05, 5.66, -5.92], low: [12.55, 4.38, -3.55], r: [0.18, 0.46], power: 0.34 },
      { top: [9.25, 3.98, -5.92], low: [10.05, 2.48, -3.35], r: [0.20, 0.52], power: 0.38 },
    ],
  });
}

// 2D. [从 06 区归位] 书店地下室精修北墙（涵管洞口）、掉落防水盖与3级潮湿石阶 (当 06 区共同加载时生效)
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('02_east_shops', () => {
    const WP = window.__WP2;
    if (!WP) return;
    const culX = 11.40, culR = 0.625, culFloorY = -2.95, culCenterY = culFloorY + culR;
    const bnG = group(baseG, 0, 0, 0, '地下室北墙与涵管入口细节');
    const bnWallCutawayG = group(bnG, 0, 0, 0, '二区地下室北侧涵管隔板');
    const wSh = new T.Shape();
    wSh.moveTo(7.95, -4.25); wSh.lineTo(13.55, -4.25);
    wSh.lineTo(13.55, -0.88); wSh.lineTo(7.95, -0.88); wSh.closePath();
    const hole = new T.Path(); hole.absarc(culX, culCenterY, culR, 0, TAU, true); wSh.holes.push(hole);
    const wGeo = new T.ExtrudeGeometry(wSh, { depth: 0.22, bevelEnabled: false, curveSegments: 24 });
    const wMesh = mesh(wGeo, M.concrete, bnWallCutawayG, true, true);
    wMesh.position.set(0, 0, -7.36);
    outline(wMesh, lineInk, 28);
    for (const px of [8.12, 10.05, 13.38]) box(bnWallCutawayG, M.slab, px, -2.56, -7.10, 0.26, 3.36, 0.16, true);
    box(bnWallCutawayG, M.slab, 10.75, -1.00, -7.08, 5.56, 0.22, 0.18, true);
    // 所有贴附北侧涵管挡板的苔藓裙板、横向管道、管阀、树根、铰链与入口石阶统一挂入 bnWallCutawayG，隐藏时 0 残留 0 浮空
    box(bnWallCutawayG, WP.stoneMoss, 9.10, -3.72, -7.12, 2.25, 1.05, 0.04);
    box(bnWallCutawayG, WP.stoneMoss, 12.82, -3.72, -7.12, 1.35, 1.05, 0.04);
    cylinder(bnWallCutawayG, WP.rustMetal, [8.15, -1.55, -7.05], [13.35, -1.55, -7.05], 0.048, 8);
    cylinder(bnWallCutawayG, WP.ironDark,  [8.15, -1.85, -7.06], [10.45, -1.85, -7.06], 0.036, 8);
    // 地下室北墙管阀（挂入 bnWallCutawayG，随北墙挡板同步隐显，不浮空挡视野）
    zone02Adopt(bnWallCutawayG, HKProps.buildPipesAndValves(bnWallCutawayG, { variant: 'valveAssembly', x: 9.25, y: -4.22, z: -6.88, ry: 0, seed: 249, weathering: 0.82 }));
    taper(bnWallCutawayG, M.rootDark, [[8.30, -1.10, -7.06], [8.55, -2.20, -6.98], [8.35, -3.55, -6.95], [8.65, -4.22, -6.80]], [0.09, 0.065, 0.045, 0.02], { sides: 6 });
    for (const hy of [culCenterY - 0.26, culCenterY + 0.26]) {
      box(bnWallCutawayG, WP.rustMetal, culX - culR - 0.06, hy, -7.08, 0.14, 0.10, 0.12, true).rotation.z = 0.22;
    }
    for (let st = 0; st < 3; st++) {
      const sy = -4.25 + (st + 1) * 0.42;
      box(bnWallCutawayG, WP.stoneMoss, culX, -4.25 + (sy + 4.25) * 0.5, -6.38 - st * 0.36, 1.38, sy + 4.25, 0.38, true);
    }
    // 必须在所有北墙附属件全部加入 bnWallCutawayG 之后再注册，确保递归打标 noBatch + hkCutawayId
    if (window.HKCutaway && typeof window.HKCutaway.register === 'function') {
      window.HKCutaway.register(bnWallCutawayG, { group: 'basement', zoneId: '02_east_shops', label: '二区地下室北侧涵管挡板' });
    }
    // 以下均为稳固落地的地面细节（荧光菌菇、掉落地面防水盖、涵管口碎岩），保留在 bnG 不随挡板消失
    for (const [idx, [mx, mz]] of [[8.42, -6.92], [8.66, -6.86], [10.22, -6.96]].entries()) {
      zone02Adopt(bnG, HKProps.buildBioMushrooms(bnG, {
        variant: 'cluster', x: mx, y: -4.22, z: mz,
        ry: idx * 0.9, seed: 286 + idx, weathering: 0.76, name: '北墙根荧光菌菇',
      }));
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
  });
}

// ----------------------------------------------------------------------------
// 2E. 二区克制版夜景生物荧光（0 PointLight：4 丛潮湿墙角幽蓝荧光菌菇 + 14 只慢飞萤火虫）
// ----------------------------------------------------------------------------
(function buildZone02NightBio() {
  // 1F 深腹阴湿暗角与地下室梦幻幽蓝青绿荧光菌菇（朝室内定向宽角 SpotLight，3.8–4.5m 照亮半间屋子，外墙背面 0 漏光）
  const z2InteriorBounds = { minX: 8.18, maxX: 13.32, minZ: -7.08, maxZ: 0.25 };
  const bioSpots = [
    { variant: 'cluster', x: 13.05, y:  0.34, z: -4.85, ry: -2.25, scale: 0.56, seed: 262, distance: 4.2, maxIntensity: 1.75, inwardDir: [-0.86, -0.34, 0.38], wallSafeBounds: z2InteriorBounds, name: '二区1F楼梯深腹阴湿墙角荧光菌菇' },
    { variant: 'cluster', x:  8.26, y:  0.34, z: -5.20, ry:  0.72, scale: 0.52, seed: 263, distance: 4.0, maxIntensity: 1.65, inwardDir: [ 0.86, -0.34, 0.38], wallSafeBounds: z2InteriorBounds, name: '二区1F西北后墙深暗角荧光菌菇' },
    { variant: 'cluster', x: 10.85, y: -4.22, z: -5.25, ry:  0.85, scale: 0.68, seed: 264, distance: 4.5, maxIntensity: 2.05, inwardDir: [ 0.00, -0.45, 0.89], wallSafeBounds: z2InteriorBounds, name: '二区地下室潮苔墙根荧光菌菇' },
  ];
  for (const s of bioSpots) {
    zone02Adopt(eastBldg, HKProps.buildBioMushrooms(eastBldg, {
      mode: 'bio', variant: s.variant,
      x: s.x, y: s.y, z: s.z, ry: s.ry, scale: s.scale,
      distance: s.distance, maxIntensity: s.maxIntensity, inwardDir: s.inwardDir,
      wallSafeBounds: s.wallSafeBounds,
      seed: s.seed, weathering: 0.64, name: s.name,
    }));
  }

  // 14 只慢飞夏夜萤火虫（Class U 统一资产库 HKProps.buildFireflySwarm：集中于 1F/2F/3F 背月深室内暗角，2F/3F 仅靠萤火虫柔和勾勒）
  const z2FfAnchors = [
    [8.85, 1.45, -4.45, 0.08], [10.45, 1.65, -4.20, 0.00], [12.35, 1.55, -3.65, 0.16],
    [9.40, 1.55, -2.55, 0.05], [11.50, 1.75, -2.80, 0.12],
    [8.85, 3.25, -4.65, 0.08], [10.35, 3.35, -4.10, 0.05], [11.65, 3.15, -3.20, 0.18],
    [9.25, 3.10, -2.45, 0.10], [12.55, 3.05, -2.85, 0.20],
    [8.95, 5.05, -4.40, 0.05], [10.55, 5.15, -4.25, 0.12], [11.45, 4.95, -3.15, 0.15],
    [9.65, 4.85, -2.65, 0.08],
  ];
  zone02Adopt(eastBldg, HKProps.buildFireflySwarm(eastBldg, {
    variant: 'ruinCorner',
    anchors: z2FfAnchors,
    lightOffsets: [
      [9.65, 3.25, -3.45, 1.00],
      [9.85, 5.05, -3.65, 0.95],
    ],
    lightPriority: 2,
    seed: 271,
    name: '二区书店深室内夏夜萤火虫群',
  }));
})();
})();
