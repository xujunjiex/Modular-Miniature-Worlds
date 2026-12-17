// [SOURCE_SLICE L8963..L9302]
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
  const bg = group(railGround, 14.75, 0.11, 4.95);
  bg.rotation.set(0.10, 1.45, -0.24);
  buildGuardrailUnit(bg, { rightRust: true, rightDrop: 0.08, brokenMid: false });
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

  // #3 深层实心岩土与东/北地质切面嵌岩 (x: 14.80..19.50, z: -7.25..7.54)
  box(railGround, M.soil, 17.100, -2.99,  4.30, 4.60, 2.82, 6.48);
  box(railGround, M.soil, 17.095, -2.99, -3.05, 4.59, 2.82, 8.20);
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
  moss(17.9, -3.32, 12.75, 0.20, railSubwayG);
  HKProps.buildParkBench(railSubwayG, {
    variant: 'classicIron', damageMode: 'looseSlats', x: 15.95, y: -3.35, z: 13.25, ry: 0,
    seed: 333, weathering: 0.66, name: '地铁东站台旧木钢长椅',
  });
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
  const pierEarlyProps = group(extRoot, 0, 0, 0, '高架桥墩早期可撞翻容器');
  HKProps.buildUtilityBins(pierEarlyProps, {
    variant: 'trashBin', x: 18.85, y: 0.075, z: -2.35, ry: 0.24,
    seed: 330, weathering: 0.80, name: '桥墩下镀锌铁皮垃圾桶',
  });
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
const trainGlow = new T.PointLight(0xffd796, 0.0, 5.5, 1.5);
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
// 空调缝隙间自然萌发的细腻微型叶片簇（非扁平圆饼！）
const c1RoofBuf = foliageBuffer();
const c1MossCols = [new T.Color(0x527a3e), new T.Color(0x6b9248), new T.Color(0x84a454)];
for (const [lx, lz, cnt] of [[0.66, 0.22, 6], [-0.66, 2.28, 6], [0.68, -2.05, 5]]) {
  for (let k = 0; k < cnt; k++) {
    const a = k * 1.1 + lx * 3;
    const orig = V(lx + Math.cos(a) * 0.08, 1.20, lz + Math.sin(a) * 0.08);
    const tip  = V(orig.x + Math.cos(a) * 0.16, 1.24 + (k % 3) * 0.03, orig.z + Math.sin(a) * 0.16);
    leaf(c1RoofBuf, orig, tip, 0.065, c1MossCols[k % 3], UP, 'ivy');
  }
}
flushLeaves(c1RoofBuf, leafM, trainG);
ivy(-0.85, 1.15, 0.35, [[0, 0, 0], [-0.12, -0.45, 0.1], [-0.22, -1.15, 0.22], [-0.15, -1.85, 0.15]], 0.14, 0.16, true, V(-1, 0.2, 0.3), trainG);

// 3C. 中间坠落砸在马路上的单线破损桥体残段（锯齿断裂混凝土 + 崩裂护栏 + 弯折钢筋 + 扭曲钢轨！）
const fallenDeck = group(railGroup, railX, 0.72, 6.65, '坠落高架残段');
fallenDeck.rotation.set(0.24, 0.08, -0.14);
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
// 两端断口露出的弯折锈蚀钢筋
chipRebar(fallenDeck, [[-1.2, 1.82], [-0.45, 2.08], [0.25, 1.74], [1.05, 1.94]], 0.26, 12, true);
chipRebar(fallenDeck, [[-1.15, -1.92], [-0.35, -2.02], [0.42, -1.88], [1.15, -1.82]], 0.26, 12, true);
// 坠落冲击区封补底角碎石垫层 + 散落多面体水泥碎块（彻底去除粗糙直角棕色小方块！）
for (let i = 0; i < 32; i++) {
  cobble(railGroup, railX + range(-2.3, 2.2), 0.11, range(4.2, 9.4), range(0.12, 0.40), pick([M.broken, M.concrete, M.slab]), 0.52);
}
// 沿断桥砸地底角补实碎混凝土堆与泥土垫坡，严密封堵断桥底角黑洞缝隙！
for (const [fx, fz, fr] of [[railX - 1.35, 8.25, 0.56], [railX - 0.55, 8.65, 0.62], [railX + 0.65, 8.55, 0.58], [railX + 1.45, 7.95, 0.52], [railX - 1.55, 6.85, 0.50]]) {
  cobble(railGroup, fx, 0.16, fz, fr, M.broken, 0.45);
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
// 从南断口门架（z=11.4）断裂垂落向坠落残桥的接触网断线！
curve(railGroup, M.dark, [[railX, 9.75, 11.4], [railX - 0.16, 8.70, 10.1], [railX - 0.34, 6.85, 9.1], [railX - 0.28, 4.95, 8.6]], 0.015, 20, 5);
curve(railGroup, M.steel, [[railX, 9.15, 11.4], [railX + 0.18, 8.05, 10.0], [railX + 0.38, 6.10, 8.8], [railX + 0.52, 4.20, 8.2]], 0.017, 20, 5);
ivy(railX - 1.52, 5.65, 11.4, [[0, 0, 0], [-0.10, -0.55, -0.15], [-0.15, -1.5, -0.10], [-0.08, -2.5, 0.05]], 0.16, 0.12, true, V(-1, 0.1, 0), railGroup);

// ----------------------------------------------------------------------------
// 3B. [从 06 区归位] 高架桥墩底废墟道具、互动自行车/手推车/玻璃瓶/工务工具箱 (x: 14.80..19.50)
// ----------------------------------------------------------------------------
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('03_viaduct_rail', () => {
    const EP = window.__EP;
    const WP = window.__WP2;
    const sculptedRock = window.__sculptedRock2;
    if (!EP || !WP || !sculptedRock) return;
    const railPierRoot = group(world, 0, 0, 0, '高架桥墩废墟_静态');
    staticRoots.push(railPierRoot);
  // 【v68 桥墩底全区精修与互动物理改造：零穿模对齐 + 可分离拾取打碎玻璃瓶 + 可推手推车/自行车/筐/椅/桶/锥 + 精细植被与中空资产】
  const pierRuinsBuf = foliageBuffer();
  const autumnLeafCols = [new T.Color(0xc97b3a), new T.Color(0xd99e42), new T.Color(0xb86432), new T.Color(0xe0bc4e)];
  const pierIvyCols = [new T.Color(0x467036), new T.Color(0x5e8a42), new T.Color(0x7aa04d)];
  const pierAutumnCols = [new T.Color(0x6b8b42), new T.Color(0x96a04a), new T.Color(0xb89646)];

  // 辅助：标记动态刚体，避免被 batchStatic 冻结
  function markPierDynamic(root) {
    root.userData.dynamic = true;
    root.userData.noMerge = true;
    root.traverse((ch) => {
      ch.userData.dynamic = true;
      ch.userData.noMerge = true;
    });
    return root;
  }

  // 辅助：柔和印刷旧报纸纹理（无纯色白块感）
  const newsPrintMat = (() => {
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 160;
    const g = cv.getContext('2d');
    g.fillStyle = '#ddd3b8'; g.fillRect(0, 0, 128, 160);
    g.fillStyle = 'rgba(130,115,86,0.22)';
    g.fillRect(0, 0, 128, 20); g.fillRect(82, 95, 46, 65);
    g.fillStyle = '#47433b';
    g.fillRect(10, 14, 108, 10);
    g.fillStyle = '#686258';
    for (let r = 0; r < 14; r++) {
      const y = 32 + r * 8;
      g.fillRect(10, y, r % 4 === 0 ? 44 : 50, 3);
      g.fillRect(68, y, r % 3 === 0 ? 42 : 48, 3);
    }
    g.fillStyle = '#8b8272';
    g.fillRect(68, 34, 48, 34);
    const tx = new T.CanvasTexture(cv); tx.colorSpace = T.SRGBColorSpace;
    return new T.MeshToonMaterial({ map: tx, gradientMap: toonRamp, side: T.DoubleSide });
  })();
  function addWeatheredNewspaper(parent, x, y, z, rotY, w = 0.24, d = 0.30, curl = 0.012) {
    const geo = new T.PlaneGeometry(w, d, 4, 4);
    geo.rotateX(-Math.PI / 2);
    const pa = geo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const px = pa.getX(i), pz = pa.getZ(i);
      const lift = Math.pow(Math.abs(px) / (w * 0.5), 1.8) * curl + Math.sin(pz * 14) * curl * 0.35;
      pa.setY(i, lift);
    }
    geo.computeVertexNormals();
    const m = mesh(geo, newsPrintMat, parent, false, true);
    m.position.set(x, y, z);
    m.rotation.y = rotY;
    return m;
  }

  // 1) [HKProps v3.0] 三管叠堆钟口水泥涵管（按桥下原碰撞框尺度校准 scale:0.84，避开桥墩与护栏）
  HKProps.buildConcretePipes(railPierRoot, {
    x: 14.97, y: 0.075, z: 14.08, ry: Math.PI * 0.5 + 0.04, scale: 0.84,
    variant: 'pyramid3', seed: 305, weathering: 0.78, name: '钟口水泥涵管堆',
  });
  // 南侧下管内贴合管底弧度的旧报纸（零悬空穿壁！）
  addWeatheredNewspaper(railPierRoot, 15.48, 0.114, 14.55, 0.18, 0.24, 0.20, 0.022);
  // 管底半埋泥土斜垫与 4 块防滚天然棱角垫石
  for (const [mx, mz, sx, sz] of [[14.95, 13.20, 1.78, 0.42], [15.00, 14.96, 1.78, 0.44]]) {
    sculptedRock(railPierRoot, mx, 0.095, mz, sx, 0.13, sz, mx * 5 + mz, M.soil, 0.04, false);
  }
  for (const [wx, wz, sc] of [[14.48, 13.14, 0.34], [15.48, 15.00, 0.38], [14.52, 14.98, 0.32], [15.54, 13.22, 0.30]]) {
    sculptedRock(railPierRoot, wx, 0.13, wz, sc * 1.15, sc * 0.48, sc * 0.92, wx * 7 + wz, WP.stoneMoss, wx, true);
  }

  // 2) 【v68 可推/可扶起动态旧自行车】（改用全局公共资产工厂 HKProps.buildBicycle，单区独立可用且归属 #3）
  const pierPushables = (window.__pierPushables = window.__pierPushables || []);
  {
    const pierBikeWrap = markPierDynamic(group(railPierRoot, 16.48, 0.072, 10.65, '桥下废弃旧自行车'));
    const { root: pierBike } = HKProps.buildBicycle(null, {
      variant: 'mamachari', x: 16.48, y: 0.072, z: 10.65,
      seed: 308, weathering: 0.86,
      name: '桥下废弃旧自行车_车体',
    });
    pierBike.traverse((ch) => {
      if (!ch.isMesh) return;
      ch.userData.dynamic = true; ch.userData.noMerge = true;
    });
    pierBike.rotation.order = 'YXZ';
    pierBike.position.set(0, 0, 0);
    pierBike.rotation.set(Math.PI * 0.50, 0.0, 0.0);
    pierBike.updateMatrixWorld(true);
    const bBoxLocal = new T.Box3().setFromObject(pierBike);
    const bikeLayOffY = -bBoxLocal.min.y;
    pierBike.position.y = bikeLayOffY;
    pierBikeWrap.add(pierBike);
    pierBikeWrap.rotation.y = 0.85;
    pierBikeWrap.updateMatrixWorld(true);
    const bikeEntry = {
      kind: 'bike', name: '废弃旧自行车', g: pierBikeWrap, inner: pierBike,
      x: 16.48, y: 0.072, z: 10.65, vx: 0, vz: 0, yaw: 0.85, vyaw: 0,
      hw: 0.72, hd: 0.36, h: 0.42, mass: 1.5, fric: 3.8,
      standing: false, rollCur: Math.PI * 0.50, rollTgt: Math.PI * 0.50,
      layOffY: bikeLayOffY, standOffY: 0.02,
      zone: 'south'
    };
    pierPushables.push(bikeEntry);
    window.__pierBike = bikeEntry;
    window.__togglePierBike = () => {
      bikeEntry.standing = !bikeEntry.standing;
      bikeEntry.rollTgt = bikeEntry.standing ? 0.0 : Math.PI * 0.50;
      if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('metal', 0.42);
      if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
        InteractionSystem.showToast(bikeEntry.standing ? '你扶起了锈迹斑斑的旧自行车，现在可以推着轮子滑行了！' : '你将旧自行车重新放倒在桥墩阴影里。', 2400);
      }
    };
    window.__bikeMinY = Number((new T.Box3().setFromObject(pierBikeWrap)).min.y.toFixed(3));
    window.__bikeMaxY = Number((new T.Box3().setFromObject(pierBikeWrap)).max.y.toFixed(3));
  }

  // 3) [HKProps v3.2] 可推动定向滚轮超市手推车（接入 vehicles_mobility/shoppingCart，保留原推滑物理、落叶与车篮内可拾取玻璃瓶）
  const shopCart = HKProps.buildShoppingCart(railPierRoot, {
    variant: 'cartStandard', x: 17.05, y: 0.070, z: 14.15, ry: -2.35,
    seed: 312, weathering: 0.72, skipWorldInteract: true, name: '废弃落叶超市手推车',
  }).root;
  const cBotY = 0.54;
  // 网篮内成堆秋叶 + 平铺折扁瓦楞纸板（位于前中段，绝不与后侧红儿童椅穿插！）
  const cartLeafBuf = foliageBuffer();
  for (let k = 0; k < 24; k++) {
    const lx = -0.22 + (k % 6) * 0.095 + Math.sin(k * 3) * 0.025;
    const lz = -0.14 + Math.floor(k / 6) * 0.085 + Math.cos(k * 2) * 0.02;
    const ly = cBotY + 0.045 + (k % 3) * 0.020;
    const a = k * 1.4;
    leaf(cartLeafBuf, V(lx, ly, lz), V(lx + Math.cos(a) * 0.095, ly + 0.025, lz + Math.sin(a) * 0.095), 0.062, autumnLeafCols[k % 4], UP, 'ivy');
  }
  flushLeaves(cartLeafBuf, leafM, shopCart, false);
  const flatBox = box(shopCart, M.oak, 0.12, cBotY + 0.075, -0.02, 0.36, 0.028, 0.26, true);
  flatBox.rotation.set(0.04, 0.18, -0.05);
  box(shopCart, M.paper, 0.12, cBotY + 0.092, -0.02, 0.34, 0.005, 0.042); // 封箱胶带
  markPierDynamic(shopCart);
  shopCart.rotation.set(0, -2.35, 0);
  shopCart.updateMatrixWorld(true);
  const cBox = new T.Box3().setFromObject(shopCart);
  shopCart.position.y += (0.070 - cBox.min.y);
  const cartBaseY = shopCart.position.y;
  const cartEntry = {
    kind: 'cart', name: '超市手推车', g: shopCart,
    x: 17.05, y: cartBaseY, z: 14.15, vx: 0, vz: 0, yaw: -2.35, vyaw: 0,
    hw: 0.52, hd: 0.31, h: 1.04, mass: 2.2, fric: 2.2, latFric: 7.5,
    zone: 'south'
  };
  pierPushables.push(cartEntry);
  window.__pierCart = cartEntry;
  window.__cartMinY = Number((new T.Box3().setFromObject(shopCart)).min.y.toFixed(3));

  // 4) 【统一水体规范 DioramaWaterSpec — 降雨动态累积浅泥洼】(严格收束于 #3 边界 x >= 14.82)
  const pierPuddlePoly = [
    [14.82, 10.55], [14.88, 10.24], [15.32, 10.16], [15.86, 10.34],
    [16.06, 10.72], [15.92, 11.16], [15.45, 11.36], [14.92, 11.24], [14.84, 10.94]
  ];
  surface(railPierRoot, M.earth, pierPuddlePoly, 0.064);
  for (const [px, pz, pr] of [
    [15.14, 10.65, 0.072], [15.42, 10.88, 0.066], [15.26, 10.96, 0.056],
    [15.52, 10.68, 0.060], [15.05, 10.82, 0.050], [14.94, 10.42, 0.082], [15.78, 11.05, 0.078],
  ]) {
    sculptedRock(railPierRoot, px, 0.068, pz, pr * 1.3, pr * 0.42, pr * 1.1, px * 11 + pz, WP.stone, px, false);
  }
  if (window.DioramaWaterSpec) {
    window.__pierRainPuddle = window.DioramaWaterSpec ? window.DioramaWaterSpec.createStandardPool(pierPuddlePoly, 0.076, 'pond', { rainAccum: true }) : null;
  }

  // 5) 破损方地砖 + 2 只独立可推塑料啤酒筐 + 5 只独立可拾取/投掷/打碎玻璃瓶 + 立体瓦楞纸箱 + 斜靠锈铁管
  for (const [tx, tz, ry, rz] of [[16.45, 15.18, 0.08, 0.03], [17.02, 15.24, -0.05, -0.02], [16.52, 15.72, 0.12, -0.04], [17.10, 15.78, -0.08, 0.03]]) {
    const pv = rounded(railPierRoot, tx > 16.8 ? M.slab : M.concrete, tx, 0.082, tz, 0.50, 0.045, 0.48, 0.015);
    pv.rotation.set(0.02, ry, rz);
  }
  // [HKProps v3.2] 两只独立可推啤酒筐：真中空 6 格隔板 + 独立瓶体圆柱碰撞，保留原筐内可分离玻璃瓶
  const yellowCrateRoot = HKProps.buildCratesAndBoxes(railPierRoot, {
    variant: 'beerCrate', x: 17.12, y: 0.074, z: 12.68, ry: 0.38,
    seed: 321, weathering: 0.78, fillRate: 0, name: '桥下塑料啤酒筐',
  }).root;
  markPierDynamic(yellowCrateRoot);
  const yellowCrate = {
    kind: 'crate', name: '桥下塑料啤酒筐', g: yellowCrateRoot,
    x: 17.12, y: 0.074, z: 12.68, vx: 0, vz: 0, yaw: 0.38, vyaw: 0,
    hw: 0.22, hd: 0.17, h: 0.30, mass: 0.85, fric: 4.5, tipped: false, zone: 'south'
  };
  pierPushables.push(yellowCrate);

  const redCrateRoot = HKProps.buildCratesAndBoxes(railPierRoot, {
    variant: 'beerCrate', x: 15.42, y: 0.074, z: 9.72, ry: -0.82,
    seed: 322, weathering: 0.82, fillRate: 0, name: '侧翻红色啤酒筐',
  }).root;
  redCrateRoot.rotation.z = Math.PI * 0.48;
  redCrateRoot.updateMatrixWorld(true);
  const redCrateRestY = 0.074 + (0.074 - new T.Box3().setFromObject(redCrateRoot).min.y);
  redCrateRoot.position.y = redCrateRestY;
  redCrateRoot.updateMatrixWorld(true);
  markPierDynamic(redCrateRoot);
  const redCrate = {
    kind: 'crate', name: '侧翻红色啤酒筐', g: redCrateRoot,
    x: 15.42, y: redCrateRestY, z: 9.72, vx: 0, vz: 0, yaw: -0.82, vyaw: 0,
    hw: 0.17, hd: 0.17, h: 0.40, mass: 0.85, fric: 4.5, tipped: true, zone: 'south'
  };
  pierPushables.push(redCrate);

  // --- 【v68 车削高精昭和玻璃瓶 + 易拉罐：独立刚体、可与筐分离、可拿起/投掷/真实碎裂成 3D 玻璃渣！】 ---
  const pierThrowables = (window.__pierThrowables = window.__pierThrowables || []);
  const pierShards = (window.__pierShards = window.__pierShards || []);

  const bottleProfile = [
    new T.Vector2(0.000, 0.008),
    new T.Vector2(0.028, 0.000),
    new T.Vector2(0.037, 0.004),
    new T.Vector2(0.038, 0.135),
    new T.Vector2(0.035, 0.168),
    new T.Vector2(0.022, 0.200),
    new T.Vector2(0.015, 0.228),
    new T.Vector2(0.014, 0.268),
    new T.Vector2(0.017, 0.276),
    new T.Vector2(0.013, 0.282),
    new T.Vector2(0.010, 0.278),
  ];
  const bottleGeo = new T.LatheGeometry(bottleProfile, 14);
  const bottleLabelGeo = new T.CylinderGeometry(0.0388, 0.0388, 0.068, 14, 1, true);
  const glassGreenMat = new T.MeshPhongMaterial({ color: 0x2f8a5b, emissive: 0x0b2618, shininess: 120, specular: 0xc8ffe0, transparent: true, opacity: 0.84, side: T.DoubleSide });
  const glassAmberMat = new T.MeshPhongMaterial({ color: 0x9b5523, emissive: 0x241005, shininess: 115, specular: 0xffe4b8, transparent: true, opacity: 0.86, side: T.DoubleSide });
  const bottleLabelMat = new T.MeshToonMaterial({ color: 0xe6dbc0, gradientMap: toonRamp, side: T.DoubleSide });
  const bottleCapMat = new T.MeshToonMaterial({ color: 0x9d9f9c, gradientMap: toonRamp });

  function spawnGlassBottle(opts) {
    const g = markPierDynamic(group(railPierRoot, opts.x, opts.y, opts.z, opts.name));
    const mat = opts.amber ? glassAmberMat : glassGreenMat;
    const bm = mesh(bottleGeo, mat, g, true, true);
    outline(bm, lineInk, 48);
    const lbl = mesh(bottleLabelGeo, bottleLabelMat, g, false, false);
    lbl.position.y = 0.090;
    if (opts.capped) {
      const cap = cylinder(g, bottleCapMat, [0, 0.278, 0], [0, 0.289, 0], 0.016, 10);
      cap.userData.dynamic = true;
    }
    markPierDynamic(g);
    const lying = !!opts.lying;
    if (lying) { g.rotation.order = 'YXZ'; g.rotation.set(Math.PI * 0.5, opts.yaw || 0, 0); }
    else { g.rotation.order = 'YXZ'; g.rotation.set(0, opts.yaw || 0, 0); }
    const b = {
      kind: 'bottle', name: opts.name, g, mat, amber: !!opts.amber,
      x: opts.x, y: opts.y, z: opts.z, vx: 0, vy: 0, vz: 0,
      yaw: opts.yaw || 0, pitch: lying ? Math.PI * 0.5 : 0, roll: 0,
      vyaw: 0, vpitch: 0, r: 0.055, h: 0.285,
      lying, broken: false, held: false, thrown: false,
      carrier: opts.carrier || null,
      localOx: opts.localOx || 0, localOz: opts.localOz || 0, localOy: opts.localOy || 0,
      inPipe: !!opts.inPipe
    };
    pierThrowables.push(b);
    return b;
  }
  // 5 只完全独立的可分离玻璃瓶（黄筐内2只随筐轻移但可独立拿出/撞倒滚出！）
  const crateWorldPt = (cr, lx, lz) => [cr.x + lx * Math.cos(cr.yaw) + lz * Math.sin(cr.yaw), cr.z - lx * Math.sin(cr.yaw) + lz * Math.cos(cr.yaw)];
  const [b0x, b0z] = crateWorldPt(yellowCrate, -0.142, -0.076);
  const [b1x, b1z] = crateWorldPt(yellowCrate,  0.142,  0.076);
  spawnGlassBottle({ name: '昭和绿玻璃啤酒瓶', x: b0x, y: 0.099, z: b0z, yaw: 0.4, amber: false, lying: false, carrier: yellowCrate, localOx: -0.142, localOz: -0.076, localOy: 0.025 });
  spawnGlassBottle({ name: '琥珀棕玻璃啤酒瓶', x: b1x, y: 0.099, z: b1z, yaw: -0.7, amber: true,  lying: false, carrier: yellowCrate, localOx:  0.142, localOz:  0.076, localOy: 0.025 });
  spawnGlassBottle({ name: '侧翻筐旁绿玻璃瓶', x: 15.82, y: 0.112, z: 9.90, yaw: 1.22, amber: false, lying: true });
  spawnGlassBottle({ name: '水泥管内绿汽水瓶', x: 15.58, y: 0.146, z: 13.60, yaw: 1.48, amber: false, lying: true, inPipe: true });
  const [b4x, b4z] = crateWorldPt(cartEntry, -0.04, 0.06);
  spawnGlassBottle({ name: '手推车内绿玻璃瓶', x: b4x, y: cartBaseY + cBotY + 0.11, z: b4z, yaw: 0.9, amber: false, lying: true, carrier: cartEntry, localOx: -0.04, localOz: 0.06, localOy: cBotY + 0.11 });

  // [HKProps v3.2] 旧瓦楞纸箱（真中空 5 面 + 4 片顺序翻盖）+ 桥墩旁旧木货箱 + 砖缝青苔
  HKProps.buildCratesAndBoxes(railPierRoot, {
    variant: 'cardboardBox', x: 17.68, y: 0.074, z: 10.95, ry: 0.52,
    seed: 323, weathering: 0.82, openAmount: 0.16, name: '旧瓦楞纸箱',
  });
  HKProps.buildCratesAndBoxes(railPierRoot, {
    variant: 'woodCrate', x: 18.80, y: 0.074, z: 11.70, ry: 0.28,
    seed: 340, weathering: 0.80, fillRate: 0.35, name: '桥墩旁旧木货箱',
  });
  HKProps.buildGroundFlora(railPierRoot, {
    variant: 'moss', x: 18.70, y: 0.075, z: 13.20, ry: 0.60,
    seed: 334, weathering: 0.72, name: '桥墩东侧砖缝青苔',
  });
  // 散落印刷旧报纸（带微卷弧度）
  for (const [px, pz, ry] of [[17.32, 11.68, 0.8], [16.25, 12.95, -0.5], [15.85, 14.92, 1.4]]) {
    addWeatheredNewspaper(railPierRoot, px, 0.076, pz, ry, 0.23, 0.29, 0.014);
  }
  // 生锈旧铁管严格斜靠在南段东北桥墩 (17.85, 12.20) 东侧面（底端贴地、顶端抵实柱面 x=18.18！）
  cylinder(railPierRoot, M.rust, [18.58, 0.075, 12.46], [18.19, 1.38, 12.26], 0.024, 8);

  // 6) 【v68 严格校准桥墩中心 (15.95 / 17.85)】三柱贴面自然分叉常春藤 + 移除生硬绿色大方块青苔座！
  function buildFaceVine(colX, colZ, face, hBot, hTop, swayAmp, seed, cols, withFlowers, droopBranches) {
    const nX = face === 'W' ? -1 : (face === 'E' ? 1 : 0);
    const nZ = face === 'N' ? -1 : (face === 'S' ? 1 : 0);
    const u0 = clamp(Math.sin(seed) * swayAmp, -0.22, 0.22);
    const plinthOff = (nX !== 0) ? 0.505 : 0.535;
    const colOff    = (nX !== 0) ? 0.345 : 0.385;
    const makePt = (off, y, u) => [
      colX + nX * off + (nZ !== 0 ? u : 0),
      y,
      colZ + nZ * off + (nX !== 0 ? u : 0),
    ];
    const pts = [
      makePt(plinthOff + 0.06, 0.06, u0),
      makePt(plinthOff,        0.24, u0 * 0.95),
      makePt(plinthOff,        0.41, u0 * 0.90),
      makePt(colOff,           0.43, u0 * 0.92),
    ];
    const rootP = pts[0];
    for (let r = 0; r < 10; r++) {
      const ra = r * 0.65 + seed;
      const o = V(rootP[0] + Math.cos(ra) * 0.07, 0.065, rootP[2] + Math.sin(ra) * 0.07);
      leaf(pierRuinsBuf, o, V(o.x + Math.cos(ra) * 0.14 + nX * 0.06, 0.16 + (r % 3) * 0.05, o.z + Math.sin(ra) * 0.14 + nZ * 0.06), 0.056, cols[r % 3], UP, 'ivy');
    }
    const steps = 10;
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const y = mix(0.45, hTop, f);
      const u = Math.sin(f * 5.2 + seed) * swayAmp + Math.cos(f * 10.5 + seed * 1.7) * (swayAmp * 0.28);
      pts.push(makePt(colOff, y, clamp(u, -0.24, 0.24)));
    }
    const nPts = pts.length;
    const cut1 = Math.floor(nPts * 0.45), cut2 = Math.floor(nPts * 0.78);
    curve(railPierRoot, WP.vine, pts.slice(0, cut1 + 1),  0.019, 10, 5);
    curve(railPierRoot, WP.vine, pts.slice(cut1, cut2 + 1), 0.012, 8, 5);
    curve(railPierRoot, WP.vine, pts.slice(cut2),           0.006, 8, 4);
    const tipP = pts[nPts - 1], prevP = pts[nPts - 2];
    const tenderCol = new T.Color(0x8eb852);
    for (const sgn of [-1, 1]) {
      const tx1 = tipP[0] + nX * 0.025 + (nZ !== 0 ? sgn * 0.10 : 0);
      const ty1 = tipP[1] + 0.11 + (sgn > 0 ? 0.05 : 0.0);
      const tz1 = tipP[2] + nZ * 0.025 + (nX !== 0 ? sgn * 0.10 : 0);
      const tx2 = tx1 + nX * 0.03 + (nZ !== 0 ? sgn * 0.08 : 0);
      const ty2 = ty1 + 0.09 - (sgn < 0 ? 0.03 : 0.0);
      const tz2 = tz1 + nZ * 0.03 + (nX !== 0 ? sgn * 0.08 : 0);
      curve(railPierRoot, WP.vine, [prevP, tipP, [tx1, ty1, tz1], [tx2, ty2, tz2]], 0.004, 7, 4);
      leaf(pierRuinsBuf, V(tx1, ty1, tz1), V(tx1 + nX * 0.07 + (nZ !== 0 ? sgn * 0.05 : 0), ty1 + 0.05, tz1 + nZ * 0.07 + (nX !== 0 ? sgn * 0.05 : 0)), 0.044, tenderCol, UP, 'ivy');
      leaf(pierRuinsBuf, V(tx2, ty2, tz2), V(tx2 + nX * 0.05, ty2 + 0.04, tz2 + nZ * 0.05), 0.032, tenderCol, UP, 'ivy');
    }
    const totalSeg = pts.length - 1;
    for (let k = 0; k < 34; k++) {
      const f = Math.pow(k / 33, 1.12);
      const idxF = f * totalSeg, i0 = Math.min(totalSeg - 1, Math.floor(idxF)), tf = idxF - i0;
      const px = mix(pts[i0][0], pts[i0 + 1][0], tf);
      const py = mix(pts[i0][1], pts[i0 + 1][1], tf);
      const pz = mix(pts[i0][2], pts[i0 + 1][2], tf);
      const spread = (1.0 - f * 0.55) * 0.14;
      const sideSign = (k % 2 === 0 ? 1 : -1);
      const ox = px + nX * 0.012 + (nZ !== 0 ? sideSign * spread * 0.6 : 0);
      const oz = pz + nZ * 0.012 + (nX !== 0 ? sideSign * spread * 0.6 : 0);
      const sz = (0.078 - f * 0.026) * (0.85 + (k % 3) * 0.15);
      leaf(pierRuinsBuf, V(ox, py, oz), V(ox + nX * 0.10 + (nZ !== 0 ? sideSign * 0.10 : 0), py + 0.05 - (k % 3) * 0.025, oz + nZ * 0.10 + (nX !== 0 ? sideSign * 0.10 : 0)), sz, cols[k % 3], UP, 'ivy');
      if (withFlowers && k > 4 && k < 22 && k % 8 === 3) {
        ellipsoid(railPierRoot, EP.flowerP, ox + nX * 0.04, py + 0.02, oz + nZ * 0.04, 0.028, 0.020, 0.028, smoothStone);
      }
    }
    for (const bf of droopBranches) {
      const bi = Math.min(steps - 1, Math.floor(bf * steps));
      const [bx, by, bz] = pts[bi];
      const bPts = [[bx, by, bz], [bx + nX * 0.14, by - 0.16, bz + nZ * 0.14], [bx + nX * 0.19, by - 0.48, bz + nZ * 0.19]];
      curve(railPierRoot, WP.vine, bPts, 0.010, 8, 4);
      for (let m = 0; m < 5; m++) {
        const mf = (m + 1) / 5;
        const lx = mix(bPts[0][0], bPts[2][0], mf), ly = mix(bPts[0][1], bPts[2][1], mf), lz = mix(bPts[0][2], bPts[2][2], mf);
        leaf(pierRuinsBuf, V(lx, ly, lz), V(lx + nX * 0.09, ly - 0.05, lz + nZ * 0.09), 0.052, cols[m % 3], UP, 'ivy');
      }
    }
  }
  // 真实桥墩中心 (15.95 / 17.85) 贴面攀藤（零悬空、零嵌柱！）
  buildFaceVine(15.95, 12.20, 'W', 0.36, 3.25, 0.20, 1.1, pierIvyCols,    true,  [0.45, 0.72]);
  buildFaceVine(15.95, 12.20, 'S', 0.36, 2.35, 0.16, 2.7, pierIvyCols,    false, [0.58]);
  buildFaceVine(17.85, 12.20, 'N', 0.36, 1.95, 0.18, 4.3, pierIvyCols,    false, [0.65]);
  buildFaceVine(15.95, 16.40, 'W', 0.36, 2.55, 0.22, 5.9, pierAutumnCols, false, [0.52]);

  // 桥下天然碎石块（全部严格避开 8 根桥墩墩座，且收束于 #3 边界 x >= 14.80！）
  for (const [rx, rz, sx, sy, sz, mat] of [
    [18.42, 15.35, 0.54, 0.24, 0.44, WP.rockDark],
    [15.65, 15.55, 0.44, 0.20, 0.38, WP.stoneMoss],[17.85,  9.55, 0.50, 0.24, 0.42, M.broken],
    [16.25,  1.25, 0.54, 0.24, 0.44, WP.stone],    [18.25, -1.85, 0.48, 0.22, 0.40, WP.rockDark],
  ]) {
    sculptedRock(railPierRoot, rx, 0.08 + sy * 0.26, rz, sx, sy, sz, rx * 5 + rz * 7, mat, rx * 0.8, true);
  }

  // 7) 【v68 自然化多层次生态植被】：细长弧弯草叶 + 木质分枝多层野灌木 + 带茎叶完整蒲公英（彻底移除粗糙宽菱形草片、塑料海星灌木、浮空黄蛋与矩形泥贴片！）
  const wildGrassCols = [new T.Color(0x55753d), new T.Color(0x6d8c46), new T.Color(0x83964d), new T.Color(0x9e9054), new T.Color(0x466334)];
  let wgSeed = 41;
  const wgRand = () => { wgSeed = (wgSeed * 16807) % 2147483647; return (wgSeed - 1) / 2147483646; };
  function addSlenderGrassTuft(cx, cz, bladeCount, maxH, spreadR) {
    for (let b = 0; b < bladeCount; b++) {
      const a = (b / bladeCount) * TAU + (wgRand() - 0.5) * 0.7;
      const h = (0.14 + wgRand() * maxH);
      const lean = 0.09 + wgRand() * 0.16;
      const ox = cx + (wgRand() - 0.5) * spreadR;
      const oz = cz + (wgRand() - 0.5) * spreadR;
      const col = wildGrassCols[Math.floor(wgRand() * wildGrassCols.length)];
      const mid = V(ox + Math.cos(a) * lean * 0.55, 0.068 + h * 0.68, oz + Math.sin(a) * lean * 0.55);
      const tip = V(ox + Math.cos(a) * lean * 1.15, 0.068 + h * 0.82 - lean * 0.18, oz + Math.sin(a) * lean * 1.15);
      const w = 0.017 + wgRand() * 0.013;
      leaf(pierRuinsBuf, V(ox, 0.065, oz), mid, w, col, UP, 'point');
      leaf(pierRuinsBuf, mid, tip, w * 0.68, col, UP, 'point');
    }
  }
  function isInsideAnyPierFooting(x, z, pad = 0.56) {
    for (const px of [15.95, 17.85]) {
      for (const pz of [-5.20, -0.60, 12.20, 16.40]) {
        if (Math.abs(x - px) < pad && Math.abs(z - pz) < pad + 0.04) return true;
      }
    }
    return false;
  }
  // 8 根桥墩墩座根部自然贴边细草丛（取代丑陋绿色大方块！）
  for (const px of [15.95, 17.85]) {
    for (const pz of [-5.20, -0.60, 12.20, 16.40]) {
      for (const [dx, dz] of [[-0.55, 0.35], [0.54, -0.32], [-0.28, -0.58], [0.30, 0.58]]) {
        addSlenderGrassTuft(px + dx, pz + dz, 7, 0.16, 0.14);
      }
    }
  }
  // 空地与砖缝 30 丛纤细弯曲野草（严格收束于 #3 x >= 14.85）
  for (let c = 0; c < 30; c++) {
    const cx = 14.85 + wgRand() * 4.25, cz = -5.8 + wgRand() * 22.8;
    if (Math.hypot(cx - 15.35, cz - 10.75) < 0.98) continue;
    if (Math.hypot(cx - 15.42, cz - 9.72) < 0.55) continue;
    if (cz > 4.2 && cz < 9.0) continue;
    if (isInsideAnyPierFooting(cx, cz, 0.68)) continue;
    addSlenderGrassTuft(cx, cz, 7 + Math.floor(wgRand() * 4), 0.22, 0.18);
  }
  // 真实木质分枝多层野灌木（x < 14.80 的灌木已归位至 #4）
  function addWoodyWildShrub(bx, bz, rad, withBlossoms) {
    const twigs = 6;
    for (let t = 0; t < twigs; t++) {
      const a = (t / twigs) * TAU + bx * 0.7;
      const len = rad * (0.65 + (t % 3) * 0.16);
      const h = 0.24 + (t % 3) * 0.11;
      const p0 = [bx, 0.065, bz];
      const p1 = [bx + Math.cos(a) * len * 0.52, 0.065 + h * 0.62, bz + Math.sin(a) * len * 0.52];
      const p2 = [bx + Math.cos(a + 0.15) * len, 0.065 + h, bz + Math.sin(a + 0.15) * len];
      curve(railPierRoot, M.rootDark, [p0, p1, p2], 0.011, 5, 4);
      for (let l = 0; l < 6; l++) {
        const f = 0.35 + (l / 5) * 0.65;
        const lx = mix(p0[0], p2[0], f) + (wgRand() - 0.5) * 0.10;
        const ly = mix(p0[1], p2[1], f) + (wgRand() - 0.5) * 0.06;
        const lz = mix(p0[2], p2[2], f) + (wgRand() - 0.5) * 0.10;
        const la = a + (l % 2 === 0 ? 0.6 : -0.6) + (wgRand() - 0.5) * 0.4;
        const sz = 0.044 + (1 - f) * 0.022;
        leaf(pierRuinsBuf, V(lx, ly, lz), V(lx + Math.cos(la) * 0.085, ly + 0.032, lz + Math.sin(la) * 0.085), sz, pierIvyCols[(t + l) % 3], UP, 'ivy');
      }
      if (withBlossoms && t % 2 === 0) {
        ellipsoid(railPierRoot, EP.flowerW, p2[0], p2[1] + 0.02, p2[2], 0.022, 0.016, 0.022, smoothStone);
      }
    }
    addSlenderGrassTuft(bx, bz, 8, 0.18, rad * 0.55);
  }
  addWoodyWildShrub(18.35, 13.68, 0.52, false);

  // 错落蕨类（仅保留 #3 境内 x >= 14.80 的蕨类，西侧已归位至 #4）
  for (const [fx, fz, sc] of [
    [18.35, 14.78, 0.38],
    [17.75, 10.15, 0.36], [16.12, 15.52, 0.38], [17.20, -0.15, 0.36],
  ]) {
    fern(fx, 0.072, fz, sc, pierRuinsBuf, railPierRoot);
  }
  // 带纤细花茎 + 贴地基叶 + 精致花朵的完整蒲公英
  function addStemmedDandelion(dx, dz, isPuff) {
    for (let b = 0; b < 5; b++) {
      const a = b * 1.25 + dx * 3.1;
      leaf(pierRuinsBuf, V(dx, 0.068, dz), V(dx + Math.cos(a) * 0.095, 0.092, dz + Math.sin(a) * 0.095), 0.024, wildGrassCols[0], UP, 'point');
    }
    const tiltX = Math.sin(dx * 7) * 0.035, tiltZ = Math.cos(dz * 7) * 0.035;
    const h = 0.14 + (Math.abs(Math.sin(dx + dz)) * 0.06);
    curve(railPierRoot, WP.vine, [[dx, 0.068, dz], [dx + tiltX * 0.5, 0.068 + h * 0.55, dz + tiltZ * 0.5], [dx + tiltX, 0.068 + h, dz + tiltZ]], 0.0045, 5, 4);
    ellipsoid(railPierRoot, isPuff ? EP.flowerW : EP.flowerY, dx + tiltX, 0.068 + h + 0.010, dz + tiltZ, 0.024, 0.014, 0.024, smoothStone);
  }
  for (let i = 0; i < 5; i++) {
    const [dx, dz] = [[14.90, 10.92], [15.85, 15.22], [18.12, 13.25], [16.45, 11.42], [17.55, 14.95]][i];
    addStemmedDandelion(dx, dz, i % 3 === 1);
  }
  // 散落小砾石与秋日落叶（严格收束于 #3 x >= 14.85）
  for (let k = 0; k < 42; k++) {
    const lx = 14.85 + wgRand() * 3.8, lz = 9.4 + wgRand() * 6.4;
    if (Math.hypot(lx - 15.35, lz - 10.75) < 0.78) continue;
    const la = wgRand() * TAU;
    leaf(pierRuinsBuf, V(lx, 0.074, lz), V(lx + Math.cos(la) * 0.095, 0.080, lz + Math.sin(la) * 0.095), 0.048, autumnLeafCols[k % 4], UP, 'ivy');
  }
  for (let p = 0; p < 16; p++) {
    const px = 14.85 + wgRand() * 3.8, pz = -5.2 + wgRand() * 21.0;
    if (Math.hypot(px - 15.35, pz - 10.75) < 0.90 || (pz > 4.2 && pz < 8.8) || isInsideAnyPierFooting(px, pz, 0.62)) continue;
    sculptedRock(railPierRoot, px, 0.074, pz, 0.07 + wgRand() * 0.06, 0.03 + wgRand() * 0.02, 0.06 + wgRand() * 0.05, p * 9.1, p % 2 ? WP.stone : M.broken, p, false);
  }

  // 【v68 北段高架桥墩下「废弃铁路工务角落」(x: 15.2..18.8, z: -6.2..+1.5) 零穿模精雕】
  // 1) [HKProps v3.2] 井字交错堆叠的风化旧木枕木垛（逐根 climbable OBB，可真实踩上）
  HKProps.buildRailAndWorkYard(railPierRoot, {
    variant: 'woodSleeper', x: 16.38, y: 0.075, z: -3.18, ry: 0.05,
    seed: 324, weathering: 0.82, name: '井字交错旧木枕木垛',
  });
  // 2) [HKProps v3.2] 真中空工务金属工具箱：通用铰链顶盖 + 3 件独立可拾取工具（扳手/羊角锤/螺丝刀）
  const pierToolbox = HKProps.buildRailAndWorkYard(railPierRoot, {
    variant: 'toolBox', x: 17.28, y: 0.075, z: -2.55, ry: -0.42,
    seed: 325, weathering: 0.74, skipWorldInteract: true, name: '工务金属工具箱',
  }).root;
  const tbLidInt = (pierToolbox.userData.interactables || []).find((it) => it.id === 'lid') || null;
  // 手动登记“仅可分离工具”世界条目：让 3 件工具沿用通用 detachables 拾取，
  // 同时避免通用 1c 根交互抢在 __togglePierToolbox 之前弹出重复的 [E] 入口。
  const pierPropInteractives = (window.__HIKARI_PROP_INTERACTIVES = window.__HIKARI_PROP_INTERACTIVES || []);
  pierPropInteractives.push({ root: pierToolbox, label: '工务金属工具箱', electronic: null, mechList: [], mechIndex: 0 });
  // 兼容 07_east_school 的 __pierToolboxState 驱动：pivot 置空避免旧弧度写入覆盖 HKProps 铰链；
  // ang/tgt 改为归一化 0..1，由本区 animator 同步到通用 lid.setValue，open 始终是唯一真相源。
  window.__pierToolboxState = { open: false, pivot: null, ang: 0, tgt: 0, value: 0, lid: tbLidInt };
  window.__togglePierToolbox = () => {
    const st = window.__pierToolboxState;
    st.open = !st.open;
    st.tgt = st.open ? 1 : 0;
    if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('metal', 0.45);
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
      InteractionSystem.showToast(st.open ? '掀开了生锈的铁路工务工具箱，翻盖下压着扳手、羊角锤与十字螺丝刀。' : '合上了铁路工务金属工具箱。', 2600);
    }
  };
  animators.push(() => {
    const st = window.__pierToolboxState;
    if (!st || !st.lid) return;
    st.ang += (st.tgt - st.ang) * 0.16;
    if (Math.abs(st.tgt - st.ang) < 0.002) st.ang = st.tgt;
    st.lid.setValue(st.ang);
    st.value = st.ang;
  });

  // 3) 真正斜靠在北段西北桥墩 (15.95, -5.20) 东侧面的短旧钢轨 + 精雕鱼尾板 + HKProps 工务电缆木线盘
  cylinder(railPierRoot, M.rust, [16.58, 0.075, -5.02], [16.29, 1.24, -5.16], 0.040, 8);
  for (const [fx, fz, ry] of [[16.15, -4.55, 0.7], [16.52, -4.35, -0.4]]) {
    const fpG = group(railPierRoot, fx, 0.078, fz); fpG.rotation.y = ry;
    box(fpG, M.rust, 0, 0.012, 0, 0.42, 0.022, 0.095, true);
    box(fpG, M.dark, 0, 0.024, 0, 0.40, 0.006, 0.036);
    for (const hx of [-0.14, -0.05, 0.05, 0.14]) cylinder(fpG, M.dark, [hx, 0.022, 0], [hx, 0.030, 0], 0.011, 6);
  }
  HKProps.buildRailAndWorkYard(railPierRoot, {
    variant: 'cableReel', x: 18.88, y: 0.075, z: -4.05, ry: 0.22,
    seed: 338, weathering: 0.84, name: '旧电缆木线盘',
  });

  // 4) 【HKProps v3.2】昭和蓝钢管折叠椅（外置 X 交叉管架 + 镂空座板，保留 __pierPushables 可推物理）
  const chG = HKProps.buildSeating(railPierRoot, {
    variant: 'foldingChair', x: 17.15, y: 0.075, z: -1.65, ry: -1.15,
    seed: 331, weathering: 0.80, name: '昭和蓝折叠椅',
  }).root;
  markPierDynamic(chG);
  pierPushables.push({
    kind: 'chair', name: '昭和蓝折叠椅', g: chG,
    x: 17.15, y: 0.075, z: -1.65, vx: 0, vz: 0, yaw: -1.15, vyaw: 0,
    hw: 0.23, hd: 0.22, h: 0.85, mass: 0.75, fric: 4.8, zone: 'north'
  });
  for (const [px, pz, ry] of [[16.95, -0.85, 0.4], [16.82, -1.95, -0.8], [15.55, -4.25, 1.2]]) {
    addWeatheredNewspaper(railPierRoot, px, 0.075, pz, ry, 0.22, 0.28, 0.012);
  }
  // 北段 3 丛蕨类与安全避开墩座的碎石
  for (const [fx, fz, sc] of [[15.32, -4.65, 0.36], [18.45, -3.15, 0.38], [16.15, -1.25, 0.34]]) {
    fern(fx, 0.072, fz, sc, pierRuinsBuf, railPierRoot);
  }
  for (const [rx, rz, sc] of [[17.15, -5.55, 0.40], [15.55, -2.45, 0.36], [18.42, 0.35, 0.34]]) {
    sculptedRock(railPierRoot, rx, 0.135, rz, sc * 1.15, sc * 0.48, sc * 0.92, rx * 7 + rz, WP.stone, rx, true);
  }

  // 5) [HKProps v3.2] 工务角落扩展：平板手推车 / A 字施工围挡 / 油桶 / 水桶 / 镀锌垃圾桶 / 安全锥
  HKProps.buildHandTruck(railPierRoot, {
    variant: 'flatCart', x: 15.16, y: 0.075, z: -1.95, ry: Math.PI * 0.5,
    seed: 332, weathering: 0.84, name: '北段工务平板手推车',
  });
  HKProps.buildRailAndWorkYard(railPierRoot, {
    variant: 'workBarrier', x: 18.96, y: 0.075, z: 1.78, ry: Math.PI * 0.5,
    seed: 339, weathering: 0.86, name: '黄黑虎斑施工围挡',
  });
  HKProps.buildUtilityBins(railPierRoot, {
    variant: 'oilDrum', x: 15.14, y: 0.075, z: -3.98, ry: 0.30,
    seed: 329, weathering: 0.88, name: '200L 旧工业油桶',
  });
  HKProps.buildUtilityBins(railPierRoot, {
    variant: 'hollowBucket', x: 18.62, y: 0.075, z: -1.55, ry: -0.40,
    seed: 328, weathering: 0.80, name: '旧蓝色塑料水桶',
  });
  const pierConeRoot = HKProps.buildUtilityBins(railPierRoot, {
    variant: 'trafficCone', x: 15.28, y: 0.075, z: -6.30, ry: 0.40,
    seed: 327, weathering: 0.78, name: '施工安全锥',
  }).root;
  const pierCone = {
    kind: 'cone', name: '施工安全锥', g: pierConeRoot,
    x: 15.28, y: 0.075, z: -6.30, yaw: 0.40, upright: true, tiltCur: 0, tiltTgt: 0,
    hw: 0.18, hd: 0.18, h: 0.48, mass: 0.42, fric: 4.4, zone: 'north'
  };
  window.__pierCone = pierCone;
  window.__togglePierCone = () => {
    pierCone.upright = !pierCone.upright;
    pierCone.tiltTgt = pierCone.upright ? 0 : 1.38;
    if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('can', 0.30);
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
      InteractionSystem.showToast(pierCone.upright ? '你把橙白相间的施工安全锥重新扶正。' : '你一脚把施工安全锥踢倒在桥墩废墟里。', 2200);
    }
  };
  animators.push(() => {
    const c = window.__pierCone;
    if (!c || !c.g || Math.abs(c.tiltCur - c.tiltTgt) < 0.0005) return;
    c.tiltCur += (c.tiltTgt - c.tiltCur) * 0.16;
    if (Math.abs(c.tiltTgt - c.tiltCur) < 0.002) c.tiltCur = c.tiltTgt;
    c.g.rotation.x = c.tiltCur;
    c.g.position.y = 0.075 + Math.sin(c.tiltCur) * 0.18;
  });

  // 6) [HKProps v3.2] 桥墩废墟裂隙菌菇：荧光菌菇群 + 孢木菌丛（粗粒度 trigger，穿过摇曳不挡路）
  HKProps.buildBioMushrooms(railPierRoot, {
    variant: 'cluster', x: 15.20, y: 0.075, z: 8.95, ry: 1.10,
    seed: 335, weathering: 0.70, name: '桥墩裂隙荧光菌菇',
  });
  HKProps.buildBioMushrooms(railPierRoot, {
    variant: 'sporeLog', x: 18.66, y: 0.075, z: -6.55, ry: 0.35,
    seed: 336, weathering: 0.76, name: '北侧裂隙孢木菌丛',
  });


  // --- 【v68 玻璃碎裂音效 + 3D 碎玻璃渣生成器 + 手持/投掷/轻放接口】 ---
  window.__playPierGlassSfx = (shatter) => {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!window.__pierAudioCtx) window.__pierAudioCtx = new AC();
      const ctx = window.__pierAudioCtx;
      if (ctx.state === 'suspended') ctx.resume();
      const now = ctx.currentTime;
      if (shatter) {
        // 多频清脆玻璃碎裂声 + 高频短噪声爆发
        const freqs = [2850, 3620, 4480, 5320, 6180, 2120];
        freqs.forEach((f, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(f * (0.94 + Math.random() * 0.12), now + idx * 0.012);
          osc.frequency.exponentialRampToValueAtTime(f * 0.65, now + 0.14 + idx * 0.02);
          gain.gain.setValueAtTime(0.085, now + idx * 0.012);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.22 + idx * 0.02);
          osc.connect(gain); gain.connect(ctx.destination);
          osc.start(now + idx * 0.012); osc.stop(now + 0.26 + idx * 0.02);
        });
        const bufLen = Math.floor(ctx.sampleRate * 0.18);
        const nb = ctx.createBuffer(1, bufLen, ctx.sampleRate);
        const ch = nb.getChannelData(0);
        for (let i = 0; i < bufLen; i++) ch[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufLen * 0.28));
        const ns = ctx.createBufferSource(); ns.buffer = nb;
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 3200;
        const ng = ctx.createGain(); ng.gain.setValueAtTime(0.22, now); ng.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
        ns.connect(hp); hp.connect(ng); ng.connect(ctx.destination);
        ns.start(now);
      } else {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(2400 + Math.random() * 600, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(now); osc.stop(now + 0.12);
      }
    } catch (_) {}
  };

  window.__shatterPierBottle = (b, ix, iy, iz) => {
    if (!b || b.broken) return;
    b.broken = true; b.held = false; b.thrown = false;
    b.g.visible = false;
    if (b.wireBox) b.wireBox.visible = false;
    window.__playPierGlassSfx(true);
    const shardShape = new T.Shape();
    shardShape.moveTo(0, 0); shardShape.lineTo(0.036, 0.012); shardShape.lineTo(0.018, 0.044); shardShape.lineTo(-0.020, 0.026); shardShape.closePath();
    const shardGeo = new T.ExtrudeGeometry(shardShape, { depth: 0.005, bevelEnabled: false });
    for (let k = 0; k < 7; k++) {
      const sm = new T.Mesh(shardGeo, b.mat);
      const a = (k / 7) * TAU + (Math.random() - 0.5) * 0.5;
      const spd = 1.2 + Math.random() * 2.2;
      const sc = 0.65 + Math.random() * 0.75;
      sm.scale.set(sc, sc, sc);
      sm.position.set(ix, Math.max(0.11, iy), iz);
      sm.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      sm.userData.dynamic = true; sm.userData.noMerge = true;
      railPierRoot.add(sm);
      pierShards.push({
        m: sm, x: ix, y: Math.max(0.11, iy), z: iz,
        vx: Math.cos(a) * spd, vy: 1.0 + Math.random() * 1.8, vz: Math.sin(a) * spd,
        settled: false
      });
    }
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
      InteractionSystem.showToast(`「哗啦——！」${b.name}撞击碎裂，一地闪烁的碎玻璃渣散落开来。`, 2800);
    }
  };

  window.__pierHeldProp = null;
  window.__pickupPierThrowable = (b) => {
    if (!b || b.broken) return;
    if (window.__pierHeldProp) window.__dropPierHeldProp(false);
    b.held = true; b.thrown = false; b.carrier = null; b.inPipe = false;
    b.vx = b.vy = b.vz = 0;
    window.__pierHeldProp = b;
    window.__playPierGlassSfx(false);
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) {
      const tip = b.kind === 'bottle'
        ? `已拿起 ${b.name} — 按 [G] 或左键丢出打碎，按 [Q] 轻放回地面。`
        : `已拿起 ${b.name} — 按 [G] 或左键丢出，按 [Q] 轻放回地面。`;
      InteractionSystem.showToast(tip, 3200);
    }
  };
  window.__dropPierHeldProp = (doThrow) => {
    const b = window.__pierHeldProp;
    if (!b || b.broken) { window.__pierHeldProp = null; return false; }
    window.__pierHeldProp = null;
    b.held = false;
    const cam = (typeof fpCamera !== 'undefined') ? fpCamera : null;
    const look = new T.Vector3(0, 0, -1);
    if (cam) look.applyQuaternion(cam.quaternion).normalize();
    if (doThrow) {
      b.thrown = true;
      b.vx = look.x * 9.2;
      b.vy = look.y * 9.2 + 2.1;
      b.vz = look.z * 9.2;
      b.vpitch = 9.5; b.vyaw = 6.0;
    } else {
      b.thrown = false;
      b.vx = look.x * 0.8; b.vy = 0.2; b.vz = look.z * 0.8;
      b.lying = false; b.pitch = 0;
    }
    return true;
  };

  flushLeaves(pierRuinsBuf, leafM, railPierRoot);
  });
}
