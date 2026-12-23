// [SOURCE_SLICE L8963..L9302]
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // [Step 3] Zone-03 Architectural Shell Static Boxes — 100% owned by this zone.
  // Migrated verbatim out of core/overview/collider_registry.js (core keeps ZERO
  // hardcoded Zone-03 boxes). HKProps assets carry their own precise colliders.
  // ---------------------------------------------------------------------------
  const ZONE03_SHELL_BOXES = [
    { id: 'zone03_fallen_bridge',        x0: 15.20, x1: 18.60, y0:   0.0, y1:   1.8, z0:  4.65, z1:  8.65 },
    { id: 'zone03_subway_east_backwall', x0: 14.80, x1: 19.50, y0:  -4.4, y1:  -0.8, z0:  7.42, z1:  7.85 },
    { id: 'zone03_ticket_rail_east',     x0: 14.80, x1: 19.40, y0: -3.32, y1: -2.40, z0: 11.39, z1: 11.51 },
    { id: 'zone03_platform_column_east', x0: 17.65, x1: 18.15, y0:  -3.4, y1:  -0.8, z0: 12.30, z1: 12.80 },
  ];

  function zone03RegisterShellBox(boxDef) {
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
  for (let bi = 0; bi < ZONE03_SHELL_BOXES.length; bi++) zone03RegisterShellBox(ZONE03_SHELL_BOXES[bi]);

  const ZONE03_EARTH_Y = 0.020;
  const ZONE03_ASPHALT_Y = 0.055;
  function zone03SurfaceY(x, z) {
    if (z >= 1.80 && z <= 7.25 && x >= 14.80 && x <= 19.50) return ZONE03_ASPHALT_Y;
    return ZONE03_EARTH_Y;
  }

  function zone03Adopt(parent, built, adoptOpts) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone03/${root.name || 'prop'}`;
    if (adoptOpts && typeof adoptOpts.seatY === 'number' && window.HKProps && typeof window.HKProps.seatOnSurface === 'function') {
      window.HKProps.seatOnSurface(root, adoptOpts.seatY);
    }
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
// 3A. 高架铁路本区地台、桥下路面、南人行道东段与东/北/南缘切面 (x: 14.80..19.50, z: -7.25..18.00)
// ----------------------------------------------------------------------------
(function buildViaductGround() {
  const railGround = group(extRoot, 0, 0, 0, '高架铁路地台与切面');
  surface(railGround, M.earth, [[14.80, -7.25], [19.50, -7.25], [19.50, 18.00], [14.80, 18.00]], 0.020);
  surface(railGround, M.asphalt, [[14.80, 1.80], [19.50, 1.80], [19.50, 7.25], [14.80, 7.25]], 0.055);
  for (const [x, z, w, l, rot] of [
    [14.8, 5.18, 0.065, 1.40, Math.PI / 2], [17.8, 5.18, 0.065, 1.30, Math.PI / 2],
  ]) strip(railGround, M.yellow, x, z, w, l, rot);
  // [HKProps SSOT] 路边破损护栏双脚平放贴沥青 y=0.055（禁用 rx/rz 单脚悬空倾角，由 brokenMid 表现破损态）
  const bg = group(railGround, 0, 0, 0, '桥下倾倒锈护栏');
  const z3Guardrail = HKProps.buildGuardrail(bg, {
    variant: 'standard', damageMode: 'brokenMid',
    x: 14.92, y: 0.0, z: 4.95, rx: 0, ry: 1.45, rz: 0,
    seed: 303, weathering: 0.86, name: '高架桥下倾倒锈护栏',
  });
  zone03Adopt(bg, z3Guardrail);
  if (window.HKProps && typeof window.HKProps.seatOnSurface === 'function') {
    window.HKProps.seatOnSurface(z3Guardrail, 0.055);
  }
  // 南侧沿街人行道高架段 (x: 14.80..19.50, z: 7.25..9.05)
  for (let i = 40; i < 48; i++) {
    const x = -7.0 + i * 0.55;
    if (x < 14.80) continue;
    const cb = rounded(railGround, pick(tileColors), x, 0.125, 7.36, 0.51, range(0.17, 0.22), 0.24, 0.022);
    cb.rotation.y = range(-0.035, 0.035);
  }
  for (let ix = 40; ix < 50; ix++) {
    const x = -7.0 + ix * 0.535;
    if (x < 14.80) continue;
    for (let iz = 0; iz < 3; iz++) {
      const z = 7.72 + iz * 0.48;
      if (random() < 0.08) continue;
      box(railGround, pick(tileColors), x, 0.095, z, 0.50, range(0.095, 0.14), 0.45);
    }
  }
  buildCutWall(19.50, -7.25, 14.80, -7.25, 0.04, -4.75, 8, railGround);
  buildCutWall(19.50, 7.60, 19.50, -7.25, 0.04, -4.75, 18, railGround);
  buildCutWall(19.50, 18.00, 19.50, 7.60, 0.04, -0.92, 12, railGround);
  buildCutWall(14.80, 18.00, 19.50, 18.00, 0.04, -0.92, 6, railGround);
  box(railGround, M.base, 17.15, -4.58, 5.375, 4.70, 0.35, 25.25);

  // #3 深层实心岩土与东/北地质切面嵌岩（顶面 y=-0.005 低于地表 M.earth y=+0.020 达 25mm，底面齐平 M.base y=-4.405，彻底消除共面 Z-fighting）
  box(railGround, M.soil, 17.100, -2.205,  4.30, 4.60, 4.40, 6.48);
  box(railGround, M.soil, 17.095, -2.205, -3.05, 4.59, 4.40, 8.20);
  // 封实地铁顶板 (y=-0.70) 与地表 M.earth (y=+0.020) 之间的 0.70m 土层，消除西侧透空与剖面嵌岩浮空
  box(railGround, M.soil, 17.150, -0.355, 12.78, 4.66, 0.69, 10.42);
  for (const [bx, by, bz, rx, ry, rz] of [
    [15.2, -2.4, -7.26, 0.52, 0.26, 0.16], [17.6, -3.5, -7.26, 0.58, 0.30, 0.18],
    [19.52, -2.3, -4.2, 0.16, 0.28, 0.52], [19.52, -3.4, 0.8, 0.18, 0.30, 0.58], [19.52, -2.6, 4.8, 0.16, 0.25, 0.48],
  ]) {
    ellipsoid(railGround, pick([M.base, M.cold, M.concrete]), bx, by, bz, rx, ry, rz, pebbleShape);
  }

  // #3 地下地铁站东延段 (x: 14.80..19.50, z: 7.55..18.00，与 #4 站台严丝合缝衔接)
  const railSubwayG = group(railGround, 0, 0, 0, '高架下方地铁东延剖面');
  box(railSubwayG, EM.subwayDark, 17.15, -0.81, 12.80, 4.70, 0.22, 10.40, true);
  const railTileTex = subwayTileWallTexture();
  railTileTex.wrapS = T.RepeatWrapping;
  railTileTex.repeat.set(4.70 / 26.70 * 5, 1);
  const railBackWallMat = new T.MeshToonMaterial({ map: railTileTex, gradientMap: toonRamp });
  mesh(new T.PlaneGeometry(4.70, 2.45), railBackWallMat, railSubwayG, false, true).position.set(17.15, -2.14, 7.76);
  box(railSubwayG, M.cold, 17.15, -2.14, 7.62, 4.70, 2.46, 0.24);
  box(railSubwayG, M.slab, 17.15, -3.88, 11.18, 4.70, 1.06, 6.85, true);
  box(railSubwayG, EM.safetyYellow, 17.15, -3.33, 14.46, 4.70, 0.03, 0.26);
  box(railSubwayG, M.steel, 17.10, -2.86, 11.45, 4.60, 0.92, 0.12, true);
  // 东端立柱 (x = 17.9) 与站台长椅 (x = 15.95)
  rounded(railSubwayG, EM.subwayTile, 17.9, -2.14, 12.55, 0.44, 2.42, 0.44, 0.03);
  box(railSubwayG, EM.subwayTeal, 17.9, -1.35, 12.55, 0.46, 0.18, 0.46);
  box(railSubwayG, EM.subwayDark, 17.9, -0.98, 12.80, 0.36, 0.20, 10.25);
  zone03Adopt(railSubwayG, HKProps.buildGroundFlora(railSubwayG, {
    variant: 'moss', x: 17.9, y: -3.35, z: 12.75, ry: 0.4, scale: 0.34, seed: 331, weathering: 0.72, name: '东延站台柱脚苔藓',
  }));
  zone03Adopt(railSubwayG, HKProps.buildParkBench(railSubwayG, {
    variant: 'classicIron', damageMode: 'looseSlats', x: 15.95, y: -3.35, z: 13.25, ry: 0,
    seed: 333, weathering: 0.66, name: '地铁东站台旧木钢长椅',
  }));
  // 东段轨道槽、枕木、钢轨与浅积水 (x: 14.80..19.50)
  const railTrackZ = 16.30;
  box(railSubwayG, M.dust, 17.15, -4.35, railTrackZ, 4.70, 0.16, 3.35);
  for (let tx = 15.0; tx <= 19.2; tx += 0.50) {
    box(railSubwayG, M.rootDark, tx, -4.24, railTrackZ, 0.16, 0.08, 1.82);
  }
  box(railSubwayG, M.rust,  17.15, -4.16, railTrackZ - 0.58, 4.70, 0.10, 0.09, true);
  box(railSubwayG, M.rust,  17.15, -4.16, railTrackZ + 0.58, 4.70, 0.10, 0.09, true);
  box(railSubwayG, M.steel, 17.15, -4.12, railTrackZ - 0.98, 4.70, 0.08, 0.07);
  waterSurface([[14.80, 14.62], [19.45, 14.62], [19.45, 17.95], [14.80, 17.95]], -4.10, 'interior');
})();

// ----------------------------------------------------------------------------
// 3A-2. [HKProps v3.2] 桥墩下可撞翻镀锌垃圾桶（在 systems_core 之前构建，自动接入 spillableContainer 撞翻倾倒系统）
// ----------------------------------------------------------------------------
(function buildPierEarlyTrashBin() {
  const pierEarlyProps = group(extRoot, 0, 0, 0, '高架桥墩早期街具');
  zone03Adopt(pierEarlyProps, HKProps.buildUtilityBins(pierEarlyProps, {
    variant: 'trashBin', x: 18.85, y: 0.0, z: -2.35, ry: 0.24,
    seed: 330, weathering: 0.80, name: '桥墩下镀锌铁皮垃圾桶',
  }), { seatY: ZONE03_EARTH_Y });
})();

// ----------------------------------------------------------------------------
// 3. 最东侧：单线高架双断桥 + 悬空昭和奶油绿电车（北/南/坠落三段完整单线双钢轨！）
// ----------------------------------------------------------------------------
const railGroup = group(extRoot, 0, 0, 0, '单线高架双断桥与悬空电车');
const railX = 16.90;

function buildViaductPier(pz) {
  rounded(railGroup, M.cold, railX, 4.28, pz, 2.95, 0.52, 0.90, 0.04);
  for (const ox of [-0.95, 0.95]) {
    rounded(railGroup, M.concrete, railX + ox, 2.08, pz, 0.66, 4.05, 0.74, 0.04);
    rounded(railGroup, M.broken, railX + ox, 0.22, pz, 0.98, 0.36, 1.04, 0.04);
    // 移除机械重复的扁绿苔藓豆，改在桥下统一用多样自然草簇点缀
  }
}

function buildCatenaryMast(pz) {
  // 抬高至 y = 10.75 的标准日式铁路接触网钢门架（高于车顶及受电弓！）
  for (const ox of [-1.48, 1.48]) {
    cylinder(railGroup, M.rust, [railX + ox, 5.52, pz], [railX + ox, 10.75, pz], 0.072, 8);
    // 门架斜撑加强筋
    cylinder(railGroup, M.steel, [railX + ox, 9.15, pz], [railX + ox * 0.58, 9.95, pz], 0.032, 6);
  }
  // 顶部桁架双横梁
  box(railGroup, M.steel, railX, 10.32, pz, 3.32, 0.11, 0.12, true);
  box(railGroup, M.steel, railX, 9.92, pz, 3.22, 0.09, 0.10, true);
  for (let i = -2; i <= 2; i++) {
    cylinder(railGroup, M.rust, [railX + i * 0.62, 9.92, pz], [railX + i * 0.62, 10.32, pz], 0.022, 5);
  }
  // 悬吊绝缘瓷瓶与接触线定位臂（承力索 y=9.75，接触线 y=9.15）
  for (const ox of [-0.45, 0, 0.45]) {
    cylinder(railGroup, M.cream, [railX + ox, 9.52, pz], [railX + ox, 9.90, pz], 0.048, 8);
  }
  cylinder(railGroup, M.rust, [railX, 9.15, pz], [railX, 9.54, pz], 0.022, 6);
  box(railGroup, M.steel, railX, 9.15, pz, 0.42, 0.035, 0.035);
}
function buildCatenarySpan(zA, zB) {
  // 承力索（上）+ 接触线（下）+ 竖直吊弦
  const zMid = (zA + zB) * 0.5;
  curve(railGroup, M.dark, [[railX, 9.75, zA], [railX, 9.58, zMid], [railX, 9.75, zB]], 0.014, 16, 5);
  curve(railGroup, M.steel, [[railX, 9.15, zA], [railX, 9.13, zMid], [railX, 9.15, zB]], 0.016, 16, 5);
  const steps = Math.max(2, Math.floor(Math.abs(zB - zA) / 1.15));
  for (let i = 1; i < steps; i++) {
    const f = i / steps;
    const pz = mix(zA, zB, f);
    const sag = 4 * f * (1 - f);
    const yTop = 9.75 - sag * 0.17;
    cylinder(railGroup, M.dark, [railX, 9.14, pz], [railX, yTop, pz], 0.008, 4);
  }
}

// 3A. 北段单线高架桥（z: -7.25 -> +1.95，顶面 y = 5.30）
const northDeckPoly = [
  [railX - 1.62, -7.25], [railX + 1.62, -7.25], [railX + 1.62, 1.75],
  [railX + 0.85, 2.15], [railX + 0.15, 1.85], [railX - 0.65, 2.30], [railX - 1.62, 1.90]
];
slab(railGroup, northDeckPoly, 5.30, 0.76, M.concrete, M.broken);
box(railGroup, M.slab, railX - 1.50, 5.56, -2.65, 0.22, 0.54, 9.10, true);
box(railGroup, M.slab, railX + 1.50, 5.56, -2.65, 0.22, 0.54, 9.10, true);
box(railGroup, M.dust, railX, 5.32, -2.75, 2.55, 0.08, 8.80); // 道砟碎石床
for (let tz = -7.0; tz <= 1.70; tz += 0.50) {
  box(railGroup, M.rootDark, railX, 5.36, tz, 1.74, 0.07, 0.16);
}
for (const ox of [-0.52, 0.52]) {
  box(railGroup, M.rust, railX + ox, 5.42, -2.55, 0.08, 0.11, 9.20, true);
  curve(railGroup, M.rust, [[railX + ox, 5.42, 1.95], [railX + ox, 5.14, 2.85], [railX + ox - 0.08, 4.25, 3.45]], 0.046, 12, 6);
}
chipRebar(railGroup, [[railX - 1.3, 1.95], [railX - 0.5, 2.25], [railX + 0.3, 1.90], [railX + 1.2, 1.80]], 5.20, 14, true);
buildViaductPier(-5.2);
buildViaductPier(-0.6);
buildCatenaryMast(-6.4);
buildCatenaryMast(-1.2);
buildCatenarySpan(-7.25, -6.4);
buildCatenarySpan(-6.4, -1.2);
// 从北断口门架（z=-1.2）拉断并垂落至悬空车顶与断桥空隙中的接触网断线！
// 【图 5 纠偏】从 z=-1.2 门架绝缘子垂向断桥方向的断缆完全绕开 1 号车顶两台空调箱外侧（零穿箱！）
curve(railGroup, M.dark,  [[railX, 9.75, -1.2], [railX + 0.88, 9.05, 0.2], [railX + 1.24, 8.15, 2.1], [railX + 1.32, 6.25, 4.1], [railX + 1.18, 4.35, 5.1]], 0.014, 18, 5);
curve(railGroup, M.steel, [[railX, 9.15, -1.2], [railX - 0.86, 8.65, 0.5], [railX - 1.22, 7.70, 2.5], [railX - 1.38, 5.35, 4.4], [railX - 1.25, 3.45, 5.3]], 0.016, 18, 5);

// 3B. 悬空倾斜的昭和奶油绿旧电车（居中骑在单线轨道 railX = 16.90 上！）
const trainG = group(railGroup, railX, 6.46, 1.45, '昭和悬空旧电车');
trainG.rotation.set(0.22, -0.07, -0.04);
// 跨区只读桥接：06_north_river_east_wetland 构造 2 号车时复用本区 1 号车真实世界矩阵
window.trainG = trainG;

// 车厢底部转向架与车轮
for (const bz of [-1.85, 1.85]) {
  rounded(trainG, M.dark, 0, -1.12, bz, 1.38, 0.28, 1.48, 0.03);
  for (const wz of [-0.52, 0.52]) {
    for (const wx of [-0.54, 0.54]) {
      const wh = cylinder(trainG, M.rust, [wx - 0.07, -1.24, bz + wz], [wx + 0.07, -1.24, bz + wz], 0.22, 14);
      wh.rotation.z = Math.PI / 2;
    }
  }
}
// 车厢地板与顶棚
rounded(trainG, M.dark, 0, -0.94, 0, 1.88, 0.14, 6.38, 0.03);
// 车底制动气缸、电池箱与管线细节（彻底消除悬空白底！）
rounded(trainG, M.steel, -0.46, -1.10, 0.15, 0.52, 0.24, 1.25, 0.03);
rounded(trainG, M.dark, 0.44, -1.12, -0.35, 0.48, 0.22, 0.96, 0.03);
cylinder(trainG, M.rust, [0.46, -1.10, 0.35], [0.46, -1.10, 1.05], 0.11, 10);
cylinder(trainG, M.dark, [-0.15, -1.06, -1.2], [-0.15, -1.06, 1.2], 0.025, 6);
rounded(trainG, M.cold, 0, 1.08, 0, 1.76, 0.22, 6.26, 0.08);
// 车顶空调箱与精细菱形受电弓（向高架接触网伸展）
rounded(trainG, M.steel, 0, 1.28, -0.85, 1.02, 0.22, 1.65, 0.04);
rounded(trainG, M.steel, 0, 1.28, 1.35, 1.02, 0.22, 1.35, 0.04);
const panto = group(trainG, 0, 1.20, -2.25);
box(panto, M.dark, 0, 0.04, 0, 0.72, 0.06, 0.64);
for (const ox of [-0.28, 0.28]) {
  cylinder(panto, M.rust, [ox, 0.06, -0.22], [ox * 0.9, 0.56, -0.58], 0.022, 6);
  cylinder(panto, M.rust, [ox, 0.06, 0.22], [ox * 0.9, 0.56, 0.58], 0.022, 6);
  cylinder(panto, M.steel, [ox * 0.9, 0.56, -0.58], [ox * 0.8, 1.06, -0.05], 0.020, 6);
  cylinder(panto, M.steel, [ox * 0.9, 0.56, 0.58], [ox * 0.8, 1.06, 0.05], 0.020, 6);
}
box(panto, M.steel, 0, 1.08, 0, 0.96, 0.045, 0.18, true);

// 车身外壳（严丝合缝分区：下绿墙 y:-0.87..+0.03，窗柱 y:+0.03..+0.72，上米白檐 y:+0.72..+1.00，零穿模零闪烁！）
box(trainG, EM.trainGreen, 0.92, -0.42, 0, 0.09, 0.90, 6.32, true); // 东侧整墙
box(trainG, EM.trainGreen, -0.92, -0.42, -1.95, 0.09, 0.90, 2.42, true); // 西侧北段
box(trainG, EM.trainGreen, -0.92, -0.42, 1.95, 0.09, 0.90, 2.42, true);  // 西侧南段（中间敞开车门）
for (const sx of [-0.92, 0.92]) {
  box(trainG, EM.trainCream, sx, 0.86, 0, 0.09, 0.28, 6.32, true); // 上檐带 y: 0.72..1.00
  for (const pz of [-3.04, -2.02, -0.82, 0.82, 2.02, 3.04]) {
    box(trainG, EM.trainCream, sx, 0.375, pz, 0.09, 0.69, 0.22, true); // 窗柱严格止于 0.03..0.72
  }
}
// 敞开卡住的移门门扇（偏移至 x = -1.00 杜绝重叠）
box(trainG, EM.trainGreen, -1.00, -0.42, -1.10, 0.045, 0.88, 0.70, true);
box(trainG, EM.trainCream, -1.00, 0.38, -1.10, 0.045, 0.70, 0.70, true);
// 车窗随机碎玻璃（精准收束于窗框内侧 ±0.905，绝不探出外墙！）
for (const wz of [-2.53, -1.42, 1.42, 2.53]) {
  const wg = group(trainG, -0.905, 0.375, wz);
  wg.rotation.y = -Math.PI / 2;
  shards(wg, 0, 0, 0, 0.82, 0.62);
}
for (const wz of [-2.53, -1.42, 0, 1.42, 2.53]) {
  const wge = group(trainG, 0.905, 0.375, wz);
  wge.rotation.y = Math.PI / 2;
  shards(wge, 0, 0, 0, wz === 0 ? 1.34 : 0.82, 0.62);
}
// 车头前脸：真正镂空双前风挡窗洞（左柱 + 中柱 + 右柱 + 上眉梁），透过碎裂玻璃一眼看进昭和驾驶室！
box(trainG, EM.trainGreen, 0, -0.42, 3.14, 1.92, 0.90, 0.11, true);
box(trainG, EM.trainCream, -0.87, 0.36, 3.14, 0.18, 0.66, 0.11, true); // 左前角柱
box(trainG, EM.trainCream,  0.00, 0.36, 3.14, 0.24, 0.66, 0.11, true); // 中央风挡隔柱
box(trainG, EM.trainCream,  0.87, 0.36, 3.14, 0.18, 0.66, 0.11, true); // 右前角柱
box(trainG, EM.trainCream,  0.00, 0.84, 3.14, 1.92, 0.32, 0.11, true); // 顶部方向幕眉梁
// 【第1批精修 #5/#8】1号车尾端墙与侧墙严格咬合（总宽1.88严密嵌入侧墙内侧零缝隙）+ 立体金属门框包边！
box(trainG, EM.trainGreen, -0.66, -0.42, -3.14, 0.56, 0.90, 0.11, true);
box(trainG, EM.trainGreen,  0.66, -0.42, -3.14, 0.56, 0.90, 0.11, true);
box(trainG, EM.trainCream, -0.66, 0.515, -3.14, 0.56, 0.97, 0.11, true);
box(trainG, EM.trainCream,  0.66, 0.515, -3.14, 0.56, 0.97, 0.11, true);
box(trainG, EM.trainCream,  0,    0.88,  -3.14, 0.82, 0.24, 0.11, true);
// 立体深灰金属贯通门框包边
box(trainG, M.dark, -0.41, -0.05, -3.16, 0.07, 1.66, 0.14, true);
box(trainG, M.dark,  0.41, -0.05, -3.16, 0.07, 1.66, 0.14, true);
box(trainG, M.dark,  0.00,  0.77, -3.16, 0.89, 0.07, 0.14, true);
// 车头双窗、方向幕「ひかり坂」、双圆大灯与排障器
for (const fx of [-0.45, 0.45]) {
  // 真实中空深色橡胶风挡窗框（四边细框绝不遮挡视线！）+ 窗洞内清晰碎玻璃！
  box(trainG, M.dark, fx, 0.68, 3.16, 0.66, 0.04, 0.09);
  box(trainG, M.dark, fx, 0.04, 3.16, 0.66, 0.04, 0.09);
  box(trainG, M.dark, fx - 0.32, 0.36, 3.16, 0.04, 0.64, 0.09);
  box(trainG, M.dark, fx + 0.32, 0.36, 3.16, 0.04, 0.64, 0.09);
  shards(trainG, fx, 0.36, 3.17, 0.60, 0.58);
  cylinder(trainG, M.steel, [fx * 1.15, -0.36, 3.19], [fx * 1.15, -0.36, 3.28], 0.13, 14);
  cylinder(trainG, EM.lampWarm, [fx * 1.15, -0.36, 3.28], [fx * 1.15, -0.36, 3.31], 0.095, 14);
}
plaque(trainG, 0.68, 0.22, 0, 0.84, 3.23, vintagePrint('ひかり坂', '', '#2c3d37', '#f0dfa8', true, 240, 80));
rounded(trainG, M.dark, 0, -0.94, 3.28, 1.65, 0.16, 0.24, 0.03);
// 车厢精细内部：木条地板 + 驾驶室隔墙与操纵台 + 绿绒长椅与竖直握り棒 + 網棚行李架 + 中吊广告 + 荧光灯 + 遗留旧物！
// 1) 木质拼接地板条纹与中央防滑走道
for (let i = -3; i <= 3; i++) {
  box(trainG, i % 2 ? M.oak : EM.darkWood, i * 0.22, -0.865, 0, 0.20, 0.015, 6.18);
}
box(trainG, M.dust, 0, -0.855, -0.25, 0.56, 0.012, 5.20);
// 2) 南端驾驶室隔墙、司机台、主控手柄、仪表盘与司机圆凳（z: +2.25..+3.08）
box(trainG, EM.trainCream, -0.55, 0.08, 2.26, 0.68, 1.88, 0.06, true);
box(trainG, EM.trainCream, 0.55, 0.08, 2.26, 0.68, 1.88, 0.06, true);
box(trainG, EM.trainCream, 0, 0.82, 2.26, 0.48, 0.36, 0.06);
box(trainG, M.glass, -0.55, 0.34, 2.26, 0.44, 0.56, 0.02);
box(trainG, M.glass, 0.55, 0.34, 2.26, 0.44, 0.56, 0.02);
// 司机操作台（左舵）
rounded(trainG, M.steel, -0.36, -0.34, 2.86, 0.92, 0.58, 0.42, 0.03);
box(trainG, M.dark, -0.36, -0.02, 2.88, 0.84, 0.10, 0.34);
cylinder(trainG, M.rust, [-0.62, 0.02, 2.82], [-0.62, 0.22, 2.74], 0.018, 6); // 主控手柄
cylinder(trainG, M.yellow, [-0.14, 0.02, 2.82], [-0.10, 0.20, 2.72], 0.016, 6); // 制动阀柄
for (const dx of [-0.48, -0.32]) cylinder(trainG, M.cream, [dx, 0.04, 2.94], [dx, 0.07, 2.94], 0.055, 10); // 速度计表盘
cylinder(trainG, M.dark, [-0.36, -0.85, 2.48], [-0.36, -0.45, 2.48], 0.035, 6); // 司机凳脚
cylinder(trainG, EM.velvetRed, [-0.36, -0.46, 2.48], [-0.36, -0.38, 2.48], 0.17, 12); // 司机圆凳面
// 3) 客室青苔绿绒长椅、金属扶手挡板与竖直不锈钢立柱（握り棒）
box(trainG, EM.trainSeat, 0.62, -0.60, -0.42, 0.44, 0.24, 5.15, true);
box(trainG, EM.trainSeat, 0.80, -0.26, -0.42, 0.12, 0.48, 5.15);
box(trainG, EM.trainSeat, -0.62, -0.60, 1.48, 0.44, 0.24, 1.42, true);
box(trainG, EM.trainSeat, -0.80, -0.26, 1.48, 0.12, 0.48, 1.42);
box(trainG, EM.trainSeat, -0.62, -0.60, -1.85, 0.44, 0.24, 2.25, true);
box(trainG, EM.trainSeat, -0.80, -0.26, -1.85, 0.12, 0.48, 2.25);
// 座椅两端弧形钢管隔板 + 竖直握り棒
for (const [px, pz] of [[-0.42, -0.74], [-0.42, 0.74], [0.42, -1.45], [0.42, 0.65]]) {
  cylinder(trainG, M.steel, [px, -0.86, pz], [px, 0.96, pz], 0.018, 6);
}
for (const [sx, pz] of [[-0.62, -0.74], [-0.62, 0.74], [0.62, 2.15], [0.62, -2.96]]) {
  box(trainG, M.steel, sx, -0.42, pz, 0.44, 0.56, 0.03);
}
// 4) 两侧车窗上方金属网棚行李架（網棚）+ 遗留旧皮箱与纸包
for (const sx of [-0.70, 0.70]) {
  box(trainG, M.steel, sx, 0.66, -0.45, 0.34, 0.025, 5.10);
  for (let z = -2.85; z <= 1.95; z += 0.80) {
    cylinder(trainG, M.rust, [sx * 1.22, 0.58, z], [sx * 0.78, 0.66, z], 0.012, 5);
  }
}
const suitcase = rounded(trainG, EM.darkWood, 0.68, 0.78, -1.35, 0.28, 0.20, 0.48, 0.025);
suitcase.rotation.y = 0.14;
box(trainG, M.yellow, 0.68, 0.78, -1.35, 0.30, 0.03, 0.49);
rounded(trainG, M.cream, -0.68, 0.75, -1.95, 0.24, 0.15, 0.34, 0.02);
// 5) 车顶嵌入式长条荧光灯具（中段一盏松脱斜吊！）
for (const [lz, tilt] of [[-1.85, 0], [-0.10, 0.26], [1.45, 0]]) {
  const lamp = group(trainG, 0, 0.96 - (tilt ? 0.12 : 0), lz);
  lamp.rotation.set(tilt, 0, tilt * 0.6);
  box(lamp, M.steel, 0, 0, 0, 0.22, 0.04, 1.05);
  box(lamp, EM.lampWarm, 0, -0.028, 0, 0.14, 0.022, 0.96);
}
// 6) 车厢顶双扶手杆 + 微风轻晃白色吊环（つり革）+ 3 张昭和中吊广告牌（中吊り広告）
cylinder(trainG, M.steel, [0.42, 0.78, -2.85], [0.42, 0.78, 2.15], 0.018, 6);
cylinder(trainG, M.steel, [-0.42, 0.78, -2.85], [-0.42, 0.78, 2.15], 0.018, 6);
const trainStraps = moving(trainG, 0, 0.78, 0);
for (const sx of [-0.42, 0.42]) {
  for (let i = -3; i <= 2; i++) {
    cylinder(trainStraps, M.cream, [sx, 0, i * 0.76], [sx, -0.18, i * 0.76], 0.008, 4);
    torus(trainStraps, M.cream, sx, -0.23, i * 0.76, 0.055, 0.012, 10);
  }
}
const adSpecs = [
  [-1.65, 'ひかり坂温泉', '日帰り入浴', '#e8d8a8', '#8a4838'],
  [-0.25, '純喫茶 ひかり', '自家焙煎珈琲', '#d5e4d8', '#33594d'],
  [1.05,  '海へ行く電車', '夏期臨時便', '#e4e8f0', '#3a5878'],
];
for (const [az, t1, t2, bg, fg] of adSpecs) {
  const adTex = vintagePrint(t1, t2, bg, fg, false, 200, 120);
  plaque(trainStraps, 0.52, 0.30, 0, -0.16, az, adTex);
  plaque(trainStraps, 0.52, 0.30, 0, -0.16, az - 0.006, adTex).rotation.y = Math.PI;
}
// 7) 地板散落的旧报纸、课本与斜靠雨伞
for (let i = 0; i < 6; i++) sheet(trainG, range(-0.32, 0.32), -0.845, range(-2.2, 1.8), range(0, TAU), range(0.14, 0.22));
book(trainG, -0.18, -0.83, 0.35, 0.55);
cylinder(trainG, M.yellow, [0.22, -0.84, -0.65], [0.46, -0.28, -0.35], 0.018, 6);
animators.push((t) => { trainStraps.rotation.z = Math.sin(t * 1.4) * 0.10; });
// 车厢内微弱暖光（黄昏/夏夜点亮）
const trainGlow = HKProps.createManagedPointLight(0xffd796, 0.0, 5.5, 1.5);
trainGlow.position.set(railX, 6.3, 1.8);
scene.add(trainGlow);
// 车顶青苔与藤蔓
// 【第1批精修】用精细空调散热百叶、车顶高压母线瓷瓶与细腻叶片苔藤替代扁平绿圆饼！
for (const [az, al] of [[-0.85, 1.42], [1.35, 1.14]]) {
  box(trainG, M.dark, 0, 1.395, az, 0.78, 0.02, al);
  for (let lz = -al * 0.42; lz <= al * 0.42; lz += 0.14) box(trainG, M.steel, 0, 1.41, az + lz, 0.76, 0.015, 0.035);
}
// 车顶高压电缆管 + 白色绝缘瓷瓶支座
cylinder(trainG, M.rust, [0.44, 1.22, -2.25], [0.44, 1.22, 1.20], 0.018, 6);
for (const iz of [-1.80, -0.20, 0.70]) cylinder(trainG, M.cream, [0.44, 1.18, iz], [0.44, 1.23, iz], 0.032, 8);
// 空调缝隙间自然萌发的青苔与车侧垂藤（HKProps 标准资产，零低模叶片）
for (const [idx, m] of [
  { x: 0.66, z: 0.22, scale: 0.30 }, { x: -0.66, z: 2.28, scale: 0.28 }, { x: 0.68, z: -2.05, scale: 0.26 },
].entries()) {
  zone03Adopt(trainG, HKProps.buildGroundFlora(trainG, {
    variant: 'moss', x: m.x, y: 1.205, z: m.z, ry: idx * 1.15,
    scale: m.scale, seed: 421 + idx, weathering: 0.76, name: '车顶空调缝隙青苔',
  }));
}
zone03Adopt(trainG, HKProps.buildWallVinesAndIvy(trainG, {
  variant: 'hangingCurtain', x: -0.92, y: 0.02, z: 0.35, ry: -Math.PI / 2,
  scale: 0.56, seed: 424, weathering: 0.80, name: '悬空电车侧壁垂藤',
}));

// 3C. 中间坠落砸在马路上的单线破损桥体残段（锯齿断裂混凝土 + 崩裂护栏 + 弯折钢筋 + 扭曲钢轨！）
const fallenDeck = group(railGroup, railX, 0.96, 6.65, '坠落高架残段');
fallenDeck.rotation.set(0.14, 0.08, -0.10);
const fallenPoly = [
  [-1.58, -1.85], [-0.75, -2.18], [-0.05, -1.72], [0.78, -2.08], [1.56, -1.65],
  [1.60, 1.55], [0.85, 2.02], [0.12, 1.68], [-0.62, 2.12], [-1.52, 1.72]
];
slab(fallenDeck, fallenPoly, 0.36, 0.72, M.concrete, M.broken);
// 崩裂缺口的混凝土护栏（分碎段并带倾角）
box(fallenDeck, M.slab, -1.45, 0.54, -0.92, 0.22, 0.40, 1.55, true);
const pBroke1 = box(fallenDeck, M.broken, -1.42, 0.48, 0.95, 0.22, 0.30, 1.15, true);
pBroke1.rotation.z = 0.18;
box(fallenDeck, M.slab, 1.45, 0.54, 0.52, 0.22, 0.40, 1.85, true);
const pBroke2 = box(fallenDeck, M.broken, 1.40, 0.46, -1.05, 0.20, 0.28, 0.95, true);
pBroke2.rotation.z = -0.22;
// 碎石道砟层
box(fallenDeck, M.dust, 0, 0.38, 0, 2.35, 0.06, 3.10);
// 错位倾歪的枕木
for (let i = 0; i < 7; i++) {
  const tz = -1.55 + i * 0.52;
  const sl = box(fallenDeck, M.rootDark, range(-0.08, 0.08), 0.42, tz, 1.72, 0.07, 0.16);
  sl.rotation.y = range(-0.09, 0.09);
  if (i === 0 || i === 6) sl.rotation.z = range(-0.14, 0.14);
}
// 弯折断裂的单线双钢轨
for (const ox of [-0.52, 0.52]) {
  box(fallenDeck, M.rust, ox, 0.48, 0, 0.08, 0.10, 3.15, true);
  curve(fallenDeck, M.rust, [[ox, 0.48, 1.55], [ox + 0.05, 0.44, 2.05], [ox + 0.16, 0.12, 2.48]], 0.044, 10, 6);
  curve(fallenDeck, M.rust, [[ox, 0.48, -1.55], [ox - 0.06, 0.55, -2.02], [ox - 0.18, 0.28, -2.42]], 0.044, 10, 6);
}
// 两端断口露出的弯折锈蚀钢筋（严控下垂不穿破地面）
chipRebar(fallenDeck, [[-1.2, 1.82], [-0.45, 2.08], [0.25, 1.74], [1.05, 1.94]], 0.26, 12, true);
chipRebar(fallenDeck, [[-1.15, -1.92], [-0.35, -2.02], [0.42, -1.88], [1.15, -1.82]], 0.26, 12, true);
// 坠落冲击区封补底角碎石垫层 + 散落多面体水泥碎块（避开西侧护栏足迹 x < 15.50, z < 6.10）
for (let i = 0; i < 32; i++) {
  const cx = railX + range(-2.3, 2.2);
  const cz = range(4.2, 9.4);
  const cr = range(0.12, 0.40);
  if (cx < 15.50 && cz < 6.10) continue;
  cobble(railGroup, cx, 0.08, cz, cr, pick([M.broken, M.concrete, M.slab]), 0.52);
}
// 沿断桥砸地底角补实碎混凝土堆与泥土垫坡，严密封堵断桥底角黑洞缝隙！
for (const [fx, fz, fr] of [[railX - 1.35, 8.25, 0.56], [railX - 0.55, 8.65, 0.62], [railX + 0.65, 8.55, 0.58], [railX + 1.45, 7.95, 0.52], [railX - 1.55, 6.85, 0.50]]) {
  cobble(railGroup, fx, 0.14, fz, fr, M.broken, 0.45);
}

// 3D. 东南角：单线高架铁路南半段（z: +10.40 -> +18.00，与北段同宽 3.25、单线双钢轨！）
const southDeckPoly = [
  [railX - 1.62, 10.35], [railX - 0.55, 10.05], [railX + 0.35, 10.45],
  [railX + 1.62, 10.20], [railX + 1.62, 18.00], [railX - 1.62, 18.00]
];
slab(railGroup, southDeckPoly, 5.30, 0.76, M.concrete, M.broken);
box(railGroup, M.slab, railX - 1.50, 5.56, 14.20, 0.22, 0.54, 7.50, true);
box(railGroup, M.slab, railX + 1.50, 5.56, 14.20, 0.22, 0.54, 7.50, true);
box(railGroup, M.dust, railX, 5.32, 14.25, 2.55, 0.08, 7.20);
for (let tz = 10.85; tz <= 17.75; tz += 0.50) {
  box(railGroup, M.rootDark, railX, 5.36, tz, 1.74, 0.07, 0.16);
}
for (const ox of [-0.52, 0.52]) {
  box(railGroup, M.rust, railX + ox, 5.42, 14.35, 0.08, 0.11, 7.25, true);
  curve(railGroup, M.rust, [[railX + ox, 5.42, 10.75], [railX + ox, 5.14, 9.85], [railX + ox + 0.07, 4.18, 9.18]], 0.046, 12, 6);
}
chipRebar(railGroup, [[railX - 1.2, 10.30], [railX - 0.3, 10.12], [railX + 0.6, 10.38], [railX + 1.3, 10.25]], 5.20, 12, true);
buildViaductPier(12.2);
buildViaductPier(16.4);
buildCatenaryMast(11.4);
buildCatenaryMast(16.8);
buildCatenarySpan(11.4, 16.8);
buildCatenarySpan(16.8, 18.0);
// 从南断口门架（z=11.4）断裂垂落向坠落残桥的接触网断线 + HKProps 原版垂落藤蔓！
curve(railGroup, M.dark, [[railX, 9.75, 11.4], [railX - 0.16, 8.70, 10.1], [railX - 0.34, 6.85, 9.1], [railX - 0.28, 4.95, 8.6]], 0.015, 20, 5);
curve(railGroup, M.steel, [[railX, 9.15, 11.4], [railX + 0.18, 8.05, 10.0], [railX + 0.38, 6.10, 8.8], [railX + 0.52, 4.20, 8.2]], 0.017, 20, 5);
// hangingCurtain 局部横蔓沿 X、正面朝 +Z；旋转 ry=-Math.PI/2 使其贴南段西护栏外立面 (x=railX-1.61) 朝西垂落，
// 顶部横蔓贴齐护栏外上沿 (y=5.83 -> 5.83 - 2.18*1.35 = 2.89)，彻底避开接触网立柱、护栏与钢轨
zone03Adopt(railGroup, HKProps.buildWallVinesAndIvy(railGroup, {
  variant: 'hangingCurtain', x: railX - 1.63, y: 2.89, z: 11.55, ry: -Math.PI / 2,
  scale: 1.35, seed: 332, weathering: 0.78, soilBase: 'none', name: '南断口门架垂落藤蔓',
}));

// ----------------------------------------------------------------------------
// 3B. [从 06 区归位] 高架桥墩底废墟道具、工务角落与生态细节 (x: 14.80..19.50)
//     Pure static overview child: 100% HKProps assets + zoneAssembly adoption,
//     ZERO dynamic rigid bodies / FP hooks / legacy global exports.
// ----------------------------------------------------------------------------
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('03_viaduct_rail', () => {
    const railPierRoot = group(world, 0, 0, 0, '高架桥墩废墟_静态');
    staticRoots.push(railPierRoot);
    const adoptGround = (obj) => {
      const rootObj = (obj && obj.root) ? obj.root : obj;
      const px = rootObj && rootObj.position ? rootObj.position.x : 16.5;
      const pz = rootObj && rootObj.position ? rootObj.position.z : 10.0;
      return zone03Adopt(railPierRoot, obj, {
        seatY: zone03SurfaceY(px, pz),
      });
    };

    // 1) 钟口水泥涵管堆 + 垫石 + 被雨淋湿的旧报纸（全部 HKProps 标准资产，统一贴合地表基准）
    adoptGround(HKProps.buildConcretePipes(railPierRoot, {
      variant: 'pyramid3', x: 14.97, y: 0, z: 14.08, ry: Math.PI * 0.5 + 0.04,
      scale: 0.84, seed: 305, weathering: 0.78, name: '钟口水泥涵管堆',
    }));
    for (const r of [
      { variant: 'mossBoulder', x: 14.48, z: 13.14, ry: 0.2, scale: 0.30, seed: 354 },
      { variant: 'mossBoulder', x: 15.48, z: 15.00, ry: 0.6, scale: 0.34, seed: 355 },
      { variant: 'mossBoulder', x: 14.52, z: 14.98, ry: 1.1, scale: 0.28, seed: 356 },
      { variant: 'rubbleStone', x: 15.54, z: 13.22, ry: 0.9, scale: 0.82, seed: 357 },
      { variant: 'rubbleStone', x: 15.65, z: 15.55, ry: 0.4, scale: 0.95, seed: 358 },
      { variant: 'mossBoulder', x: 18.42, z: 15.35, ry: 0.5, scale: 0.46, seed: 359 },
      { variant: 'mossBoulder', x: 17.85, z: 9.55,  ry: 0.8, scale: 0.42, seed: 360 },
      { variant: 'rubbleStone', x: 16.25, z: 1.25,  ry: 0.2, scale: 0.98, seed: 361 },
      { variant: 'mossBoulder', x: 18.25, z: -1.85, ry: 0.6, scale: 0.44, seed: 362 },
    ]) {
      adoptGround(HKProps.buildLandscapeRocks(railPierRoot, {
        variant: r.variant, x: r.x, y: 0, z: r.z, ry: r.ry, scale: r.scale,
        seed: r.seed, weathering: 0.84, name: '桥墩下天然棱角石',
      }));
    }
    for (const p of [
      { x: 15.48, z: 14.55, ry:  0.18, seed: 341 },
      { x: 15.85, z: 14.92, ry:  1.40, seed: 342 },
      { x: 16.25, z: 12.95, ry: -0.50, seed: 343 },
      { x: 17.32, z: 11.68, ry:  0.80, seed: 344 },
    ]) {
      adoptGround(HKProps.buildCleaningAndPaper(railPierRoot, {
        variant: 'newspaper', x: p.x, y: 0, z: p.z, ry: p.ry,
        scale: 0.58, seed: p.seed, weathering: 0.82, name: '桥墩下被雨淋湿的旧报纸',
      }));
    }

    // 2) 桥下废弃昭和旧自行车（rotOrder='YXZ' + rx=1.42 侧卧贴地，脚撑自动收折，车体倒向南侧净空区且轮胎/脚踏/车把多点稳固着地）
    const z3Bike = HKProps.buildBicycle(railPierRoot, {
      variant: 'mamachari', x: 17.10, y: 0, z: 10.05, rx: 1.42, ry: 0.25, rotOrder: 'YXZ',
      seed: 308, weathering: 0.86, name: '桥下废弃旧自行车',
    });
    adoptGround(z3Bike);

    // 3) 废弃落叶超市手推车（HKProps.buildShoppingCart）
    adoptGround(HKProps.buildShoppingCart(railPierRoot, {
      variant: 'cartStandard', x: 17.05, y: 0, z: 14.15, ry: -2.35,
      seed: 312, weathering: 0.72, name: '废弃落叶超市手推车',
    }));

    // 4) 统一水体规范 DioramaWaterSpec — 降雨动态累积浅泥洼 (严格收束于 #3 边界 x >= 14.82，贴合 M.earth 基准)
    const pierPuddlePoly = [
      [14.82, 10.55], [14.88, 10.24], [15.32, 10.16], [15.86, 10.34],
      [16.06, 10.72], [15.92, 11.16], [15.45, 11.36], [14.92, 11.24], [14.84, 10.94]
    ];
    surface(railPierRoot, M.earth, pierPuddlePoly, ZONE03_EARTH_Y + 0.006);
    for (const [idx, [px, pz]] of [[15.14, 10.56], [15.48, 10.94], [15.06, 11.16]].entries()) {
      adoptGround(HKProps.buildLandscapeRocks(railPierRoot, {
        variant: idx === 1 ? 'rubbleStone' : 'mossBoulder', x: px, y: 0, z: pz,
        ry: idx * 0.8, scale: idx === 1 ? 0.42 : 0.16, seed: 363 + idx,
        weathering: 0.86, name: '泥洼边碎石',
      }));
    }
    if (window.DioramaWaterSpec && typeof window.DioramaWaterSpec.createStandardPool === 'function') {
      window.DioramaWaterSpec.createStandardPool(pierPuddlePoly, ZONE03_EARTH_Y + 0.016, 'pond', { rainAccum: true });
    }

    // 5) 破损方地砖（建筑地面碎片保留）+ 啤酒筐 + 玻璃瓶/罐 + 纸箱/木箱 + 靠墩铁管
    for (const [tx, tz, ry, rz] of [[16.45, 15.18, 0.08, 0.03], [17.02, 15.24, -0.05, -0.02], [16.52, 15.72, 0.12, -0.04], [17.10, 15.78, -0.08, 0.03]]) {
      const pv = rounded(railPierRoot, tx > 16.8 ? M.slab : M.concrete, tx, ZONE03_EARTH_Y + 0.022, tz, 0.50, 0.045, 0.48, 0.015);
      pv.rotation.set(0.02, ry, rz);
    }
    adoptGround(HKProps.buildCratesAndBoxes(railPierRoot, {
      variant: 'beerCrate', x: 17.12, y: 0, z: 12.68, ry: 0.38,
      seed: 321, weathering: 0.78, fillRate: 0, name: '桥下塑料啤酒筐',
    }));
    adoptGround(HKProps.buildCratesAndBoxes(railPierRoot, {
      variant: 'beerCrate', x: 15.42, y: 0, z: 9.72, ry: -0.82, rz: Math.PI * 0.5, rotOrder: 'YXZ',
      seed: 322, weathering: 0.82, fillRate: 0, name: '侧翻红色啤酒筐',
    }));
    for (const b of [
      { variant: 'sakeBottle',   x: 15.82, z:  9.90, ry:  1.22, seed: 349, name: '侧翻筐旁绿玻璃啤酒瓶' },
      { variant: 'ramuneBottle', x: 16.22, z: 13.86, ry:  0.50, seed: 350, name: '涵管旁蓝玻璃弹珠汽水瓶' },
      { variant: 'sakeBottle',   x: 16.68, z: 12.35, ry: -0.40, seed: 351, name: '啤酒筐旁绿玻璃瓶' },
      { variant: 'sodaCan',      x: 17.50, z: 12.50, ry:  0.20, seed: 352, name: '桥下复古果汁汽水罐' },
      { variant: 'coffeeCan',    x: 18.18, z: 11.08, ry: -0.36, seed: 353, name: '桥下深焙珈琲铁罐' },
    ]) {
      adoptGround(HKProps.buildBottlesAndCans(railPierRoot, {
        variant: b.variant, x: b.x, y: 0, z: b.z, ry: b.ry,
        seed: b.seed, weathering: 0.76, name: b.name,
      }));
    }
    adoptGround(HKProps.buildCratesAndBoxes(railPierRoot, {
      variant: 'cardboardBox', x: 18.58, y: 0, z: 10.58, ry: 0.52,
      seed: 323, weathering: 0.82, openAmount: 0.16, name: '旧瓦楞纸箱',
    }));
    adoptGround(HKProps.buildCratesAndBoxes(railPierRoot, {
      variant: 'woodCrate', x: 18.80, y: 0, z: 11.70, ry: 0.28,
      seed: 340, weathering: 0.80, fillRate: 0.35, name: '桥墩旁旧木货箱',
    }));
    adoptGround(HKProps.buildGroundFlora(railPierRoot, {
      variant: 'moss', x: 18.70, y: 0, z: 13.20, ry: 0.60,
      scale: 0.46, seed: 334, weathering: 0.72, name: '桥墩东侧砖缝青苔',
    }));
    // 生锈旧铁管严格斜靠在南段东北桥墩 (17.85, 12.20) 东侧面（建筑残件，底端贴地）
    cylinder(railPierRoot, M.rust, [18.58, ZONE03_EARTH_Y, 12.46], [18.19, 1.38, 12.26], 0.024, 8);

    // 6) 桥墩贴面攀藤（HKProps.buildWallVinesAndIvy，取代低模手写藤蔓叶片）
    for (const v of [
      { variant: 'wallClimber',    x: 15.60, y: ZONE03_EARTH_Y, z: 12.20, ry: -Math.PI / 2, scale: 1.05, seed: 416, name: '南段西桥墩西面攀藤', ground: true },
      { variant: 'wallClimber',    x: 15.95, y: ZONE03_EARTH_Y, z: 12.58, ry: 0,              scale: 0.92, seed: 417, name: '南段西桥墩南面攀藤', ground: true },
      { variant: 'wallClimber',    x: 17.85, y: ZONE03_EARTH_Y, z: 11.82, ry: Math.PI,        scale: 0.86, seed: 418, name: '南段东桥墩北面攀藤', ground: true },
      { variant: 'hangingCurtain', x: 15.60, y: 2.80,           z: 16.40, ry: -Math.PI / 2, scale: 1.00, seed: 419, name: '南段西桥墩垂藤',     ground: false },
    ]) {
      const vineObj = HKProps.buildWallVinesAndIvy(railPierRoot, {
        variant: v.variant, x: v.x, y: v.y, z: v.z, ry: v.ry, scale: v.scale,
        seed: v.seed, weathering: 0.74, name: v.name,
      });
      if (v.ground) adoptGround(vineObj);
      else zone03Adopt(railPierRoot, vineObj);
    }

    // 7) 北段高架桥墩下「废弃铁路工务角落」
    adoptGround(HKProps.buildRailAndWorkYard(railPierRoot, {
      variant: 'woodSleeper', x: 16.38, y: 0, z: -3.18, ry: 0.05,
      seed: 324, weathering: 0.82, name: '井字交错旧木枕木垛',
    }));
    adoptGround(HKProps.buildRailAndWorkYard(railPierRoot, {
      variant: 'toolBox', x: 17.28, y: 0, z: -2.55, ry: -0.42,
      seed: 325, weathering: 0.74, name: '工务金属工具箱',
    }));
    // 斜靠北段西北桥墩的短旧钢轨 + 鱼尾板（铁路结构残件，底端贴地）
    cylinder(railPierRoot, M.rust, [16.58, ZONE03_EARTH_Y, -5.02], [16.29, 1.24, -5.16], 0.040, 8);
    for (const [fx, fz, ry] of [[16.15, -4.55, 0.7], [16.52, -4.35, -0.4]]) {
      const fpG = group(railPierRoot, fx, ZONE03_EARTH_Y, fz); fpG.rotation.y = ry;
      box(fpG, M.rust, 0, 0.012, 0, 0.42, 0.022, 0.095, true);
      box(fpG, M.dark, 0, 0.024, 0, 0.40, 0.006, 0.036);
      for (const hx of [-0.14, -0.05, 0.05, 0.14]) cylinder(fpG, M.dark, [hx, 0.022, 0], [hx, 0.030, 0], 0.011, 6);
    }
    adoptGround(HKProps.buildRailAndWorkYard(railPierRoot, {
      variant: 'cableReel', x: 18.88, y: 0, z: -4.05, ry: 0.22,
      seed: 338, weathering: 0.84, name: '旧电缆木线盘',
    }));
    adoptGround(HKProps.buildSeating(railPierRoot, {
      variant: 'foldingChair', x: 17.15, y: 0, z: -1.65, ry: -1.15,
      seed: 331, weathering: 0.80, name: '昭和蓝折叠椅',
    }));
    adoptGround(HKProps.buildHandTruck(railPierRoot, {
      variant: 'flatCart', x: 15.16, y: 0, z: -1.95, ry: Math.PI * 0.5,
      seed: 332, weathering: 0.84, name: '北段工务平板手推车',
    }));
    adoptGround(HKProps.buildRailAndWorkYard(railPierRoot, {
      variant: 'workBarrier', x: 18.96, y: 0, z: 1.78, ry: Math.PI * 0.5,
      seed: 339, weathering: 0.86, name: '黄黑虎斑施工围挡',
    }));
    adoptGround(HKProps.buildUtilityBins(railPierRoot, {
      variant: 'oilDrum', x: 15.14, y: 0, z: -3.98, ry: 0.30,
      seed: 329, weathering: 0.88, name: '200L 旧工业油桶',
    }));
    adoptGround(HKProps.buildUtilityBins(railPierRoot, {
      variant: 'hollowBucket', x: 18.62, y: 0, z: -1.55, ry: -0.40,
      seed: 328, weathering: 0.80, name: '旧蓝色塑料水桶',
    }));
    adoptGround(HKProps.buildUtilityBins(railPierRoot, {
      variant: 'trafficCone', x: 15.28, y: 0, z: -6.30, ry: 0.40,
      seed: 327, weathering: 0.78, name: '施工安全锥',
    }));
    for (const p of [
      { x: 17.12, z: -1.22, ry:  0.40, seed: 345 },
      { x: 16.82, z: -1.95, ry: -0.80, seed: 346 },
      { x: 15.55, z: -4.25, ry:  1.20, seed: 347 },
    ]) {
      adoptGround(HKProps.buildCleaningAndPaper(railPierRoot, {
        variant: 'newspaper', x: p.x, y: 0, z: p.z, ry: p.ry,
        scale: 0.56, seed: p.seed, weathering: 0.84, name: '工务角落旧报纸',
      }));
    }
    // 桥墩废墟裂隙菌菇：荧光菌菇群 + 孢木菌丛（HKProps.bioMushrooms）
    adoptGround(HKProps.buildBioMushrooms(railPierRoot, {
      variant: 'cluster', x: 15.20, y: 0, z: 8.95, ry: 1.10,
      seed: 335, weathering: 0.70, name: '桥墩裂隙荧光菌菇',
    }));
    adoptGround(HKProps.buildBioMushrooms(railPierRoot, {
      variant: 'sporeLog', x: 18.66, y: 0, z: -6.55, ry: 0.35,
      seed: 336, weathering: 0.76, name: '北侧裂隙孢木菌丛',
    }));

    // 8) 桥墩底自然生态植被（100% HKProps.buildGroundFlora，统一自动贴地）
    const floraPlan = [
      // 南段桥墩周围草丛
      { variant: 'grassTuft', x: 15.18, z: 15.42, scale: 0.62, ry: 0.4, seed: 371 },
      { variant: 'grassTuft', x: 16.28, z: 15.46, scale: 0.58, ry: 1.1, seed: 372 },
      { variant: 'grassTuft', x: 16.94, z: 15.70, scale: 0.66, ry: 2.0, seed: 373 },
      { variant: 'grassTuft', x: 18.58, z: 16.18, scale: 0.60, ry: 2.8, seed: 374 },
      { variant: 'grassTuft', x: 18.72, z: 12.76, scale: 0.64, ry: 0.7, seed: 375 },
      { variant: 'grassTuft', x: 16.56, z: 12.90, scale: 0.58, ry: 1.6, seed: 376 },
      { variant: 'grassTuft', x: 15.08, z: 9.00, scale: 0.60, ry: 2.4, seed: 377 },
      { variant: 'grassTuft', x: 16.60, z: 13.22, scale: 0.54, ry: 0.2, seed: 378 },
      { variant: 'grassTuft', x: 18.40, z: 14.78, scale: 0.62, ry: 3.1, seed: 379 },
      { variant: 'grassTuft', x: 17.74, z: 10.16, scale: 0.58, ry: 1.3, seed: 380 },
      { variant: 'grassTuft', x: 16.12, z: 15.52, scale: 0.56, ry: 0.9, seed: 381 },
      { variant: 'grassTuft', x: 17.20, z: 14.60, scale: 0.60, ry: 2.1, seed: 382 },
      // 北段工务角落草丛
      { variant: 'grassTuft', x: 15.30, z: -4.66, scale: 0.58, ry: 0.5, seed: 383 },
      { variant: 'grassTuft', x: 18.46, z: -3.15, scale: 0.62, ry: 1.7, seed: 384 },
      { variant: 'grassTuft', x: 16.14, z: -1.26, scale: 0.56, ry: 2.5, seed: 385 },
      { variant: 'grassTuft', x: 17.16, z: -5.56, scale: 0.60, ry: 0.3, seed: 386 },
      { variant: 'grassTuft', x: 18.42, z: 0.36, scale: 0.58, ry: 1.9, seed: 387 },
      // 蕨类
      { variant: 'fern', x: 15.32, z: -4.64, scale: 0.44, ry: 0.4, seed: 388 },
      { variant: 'fern', x: 18.45, z: -3.14, scale: 0.46, ry: 1.2, seed: 389 },
      { variant: 'fern', x: 16.16, z: -1.24, scale: 0.42, ry: 2.2, seed: 390 },
      { variant: 'fern', x: 18.35, z: 14.78, scale: 0.44, ry: 0.9, seed: 391 },
      { variant: 'fern', x: 17.75, z: 10.15, scale: 0.40, ry: 1.8, seed: 392 },
      // 多枝野灌木
      { variant: 'wildShrub', x: 18.36, z: 13.68, scale: 0.58, ry: 0.5, seed: 393 },
      { variant: 'wildShrub', x: 15.08, z: 11.82, scale: 0.52, ry: 1.4, seed: 394 },
      { variant: 'wildShrub', x: 18.86, z: 8.96, scale: 0.50, ry: 2.6, seed: 395 },
      { variant: 'wildShrub', x: 16.48, z: 3.06, scale: 0.48, ry: 0.8, seed: 396 },
      // 带茎蒲公英
      { variant: 'dandelion', x: 14.92, z: 10.92, scale: 0.52, ry: 0.3, seed: 397 },
      { variant: 'dandelion', x: 15.86, z: 15.22, scale: 0.50, ry: 1.5, seed: 398 },
      { variant: 'dandelion', x: 18.12, z: 13.25, scale: 0.54, ry: 2.4, seed: 399 },
      { variant: 'dandelion', x: 16.46, z: 11.42, scale: 0.50, ry: 0.9, seed: 400 },
      { variant: 'dandelion', x: 17.56, z: 14.94, scale: 0.52, ry: 1.8, seed: 401 },
      // 青苔小簇
      { variant: 'moss', x: 15.12, z: 10.72, scale: 0.44, ry: 0.7, seed: 402 },
      { variant: 'moss', x: 17.52, z: 13.62, scale: 0.40, ry: 1.1, seed: 403 },
      { variant: 'moss', x: 15.56, z: -2.42, scale: 0.40, ry: 2.0, seed: 404 },
      { variant: 'moss', x: 18.42, z: 0.38, scale: 0.42, ry: 2.7, seed: 405 },
    ];
    for (const fl of floraPlan) {
      adoptGround(HKProps.buildGroundFlora(railPierRoot, {
        variant: fl.variant, x: fl.x, y: 0, z: fl.z, ry: fl.ry,
        scale: fl.scale, seed: fl.seed, weathering: 0.72, name: '桥墩废墟植被',
      }));
    }
    // 桥下零星天然砾石（远离桥墩底座的散石，与植被自然交错）
    for (const r of [
      { variant: 'rubbleStone', x: 16.22, z: 11.42, ry: 0.4, scale: 0.52, seed: 406 },
      { variant: 'rubbleStone', x: 18.20, z: 15.80, ry: 1.2, scale: 0.50, seed: 407 },
      { variant: 'rubbleStone', x: 15.72, z: 9.42,  ry: 2.1, scale: 0.46, seed: 408 },
      { variant: 'rubbleStone', x: 18.56, z: 2.62,  ry: 0.8, scale: 0.50, seed: 409 },
      { variant: 'rubbleStone', x: 16.90, z: -4.82, ry: 1.7, scale: 0.48, seed: 410 },
      { variant: 'rubbleStone', x: 17.62, z: 0.42,  ry: 2.6, scale: 0.46, seed: 411 },
      { variant: 'rubbleStone', x: 15.66, z: 0.92,  ry: 0.2, scale: 0.48, seed: 412 },
      { variant: 'mossBoulder', x: 18.34, z: 9.62,  ry: 0.7, scale: 0.28, seed: 413 },
    ]) {
      adoptGround(HKProps.buildLandscapeRocks(railPierRoot, {
        variant: r.variant, x: r.x, y: 0, z: r.z, ry: r.ry, scale: r.scale,
        seed: r.seed, weathering: 0.86, name: '桥下散落砾石',
      }));
    }
  });
}
})();
