// [SOURCE_SLICE L5241..L7044]
// ============================================================================
// 01_core_street — clean static overview module (Batch 3 Grand Finale)
//   - strict IIFE, zero top-level global pollution (only explicit minimal window.*
//     bridges consumed by wildlife_engine.js / render_loop.js / zone 06)
//   - ALL 20 remaining Zone-01 static boxes + Zone-01 open passages are owned here
//     (core/overview/collider_registry.js keeps ZERO hardcoded zone coordinates)
//   - shared helpers reused from core/engine/scene_helpers.js (no local duplicates)
//   - every non-architecture legacy prop replaced by HKProps assets via zone01Adopt
//   - ZERO dynamic rigid bodies / FP hooks / legacy pickups / throwables
// ============================================================================
(() => {
  'use strict';

  // Shared helper / material aliases extracted to core/engine/scene_helpers.js
  const {
    strip, chipRebar, shards, shardsHorizontal, completeWindow, brickReveal,
    interiorPlacard, effects, waterSurface, lightShaft, wirePath, extRoot, extGround,
    EM, buildCutWall, glowMushroomMat, glowStemMat, vegetation,
    leafM, crownM, canopyM, stemM, greens, fernGreens, roseColors,
    creamPetal, softYellow, whitePetal, berryPetal,
    foliageBuffer, triangle, flushLeaves, leaf, linen,
  } = window;

  // ---------------------------------------------------------------------------
  // Zone-01 Architectural Shell Static Boxes — migrated verbatim out of
  // core/overview/collider_registry.js (core keeps ZERO hardcoded zone boxes).
  // ---------------------------------------------------------------------------
  const ZONE01_SHELL_BOXES = [
    { id: 'zone01_shop_rear_wall',         x0: -6.22, x1:  1.58, y0:  0.0, y1: 7.6, z0: -6.25, z1: -5.88 },
    { id: 'zone01_shop_west_wall',         x0: -6.22, x1: -5.85, y0:  0.0, y1: 7.6, z0: -6.25, z1:  1.32 },
    { id: 'zone01_shop_east_wall_lower',   x0:  1.22, x1:  1.55, y0:  0.0, y1: 4.35, z0: -6.20, z1: -3.90 },
    { id: 'zone01_shop_east_wall_upper',   x0:  1.22, x1:  1.55, y0: 4.35, y1: 7.4, z0: -6.20, z1: -5.42 },
    { id: 'zone01_shop_core_pier',         x0: -3.65, x1: -2.20, y0:  0.0, y1: 7.6, z0: -3.85, z1: -2.35 },
    { id: 'zone01_old_red_car',            x0: -5.58, x1: -3.22, y0:  0.0, y1: 1.5, z0:  4.22, z1:  5.72 },
    { id: 'zone01_cave_east_wall',         x0: -0.52, x1:  0.10, y0: -4.4, y1: -1.2, z0: -7.25, z1:  1.55 },
    { id: 'zone01_cave_south_wall',        x0: -7.25, x1:  0.10, y0: -4.4, y1: -1.2, z0:  1.18, z1:  1.60 },
    { id: 'zone01_cave_pool_island',       x0: -3.72, x1: -2.58, y0: -4.4, y1: -1.2, z0: -3.68, z1: -2.52 },
    { id: 'zone01_freezer_footprint',      x0: -3.85, x1: -2.52, y0:  0.2, y1: 1.25, z0: -0.22, z1:  0.60 },
    { id: 'zone01_old_piano',              x0: -4.25, x1: -2.82, y0:  2.5, y1: 3.95, z0: -1.80, z1: -0.96 },
    { id: 'zone01_shop_entry_crates',      x0: -5.95, x1: -4.20, y0:  0.2, y1: 1.20, z0:  1.15, z1:  2.25 },
    { id: 'zone01_stair_1f2f_low',         x0:  0.40, x1:  1.34, y0: 0.34, y1: 1.05, z0: -4.15, z1: -3.20 },
    { id: 'zone01_stair_1f2f_mid',         x0:  0.40, x1:  1.34, y0: 0.95, y1: 1.75, z0: -5.10, z1: -4.15 },
    { id: 'zone01_stair_1f2f_high',        x0:  0.40, x1:  1.34, y0: 1.65, y1: 2.55, z0: -6.05, z1: -5.10 },
    { id: 'zone01_stair_2f3f_low',         x0: -1.10, x1: -0.15, y0: 2.65, y1: 3.40, z0: -5.86, z1: -4.96 },
    { id: 'zone01_stair_2f3f_mid',         x0: -2.05, x1: -1.10, y0: 3.25, y1: 4.10, z0: -5.86, z1: -4.96 },
    { id: 'zone01_stair_2f3f_high',        x0: -3.05, x1: -2.05, y0: 3.95, y1: 4.88, z0: -5.86, z1: -4.96 },
    { id: 'zone01_bus_stop_post',          x0:  7.18, x1:  7.60, y0:  0.0, y1: 2.40, z0: -1.10, z1: -0.66 },
  ];

  function zone01RegisterShellBox(boxDef) {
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
  for (let bi = 0; bi < ZONE01_SHELL_BOXES.length; bi++) zone01RegisterShellBox(ZONE01_SHELL_BOXES[bi]);

  // Zone-01 open passages (registry-driven in collider_registry.js)
  if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerOpenPassage === 'function') {
    [
      { x0:  0.18, x1:  1.48, y0:  0.10, y1: 4.45, z0: -6.15, z1: -2.80 }, // 原建筑 1F->2F 全程净空
      { x0: -3.18, x1:  0.15, y0:  2.40, y1: 6.85, z0: -5.98, z1: -4.85 }, // 原建筑 2F->3F 靠北墙净空
      { x0:  0.75, x1:  8.20, y0:  4.20, y1: 6.60, z0: -5.50, z1: -3.90 }, // 步行天桥及门洞净空
    ].forEach((b) => window.HikarizakaZoneAPI.registerOpenPassage(b));
  }

  function zone01Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone01/${root.name || 'prop'}`;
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

  function zone01ClickTarget(id, spec) {
    const hi = window.HKOverviewInteract;
    if (hi && typeof hi.registerClickTarget === 'function') hi.registerClickTarget(id, spec);
  }

// Square section of the city, from the cut aggregate up to the street.
const ground = group(world, 0, 0, 0, '街道与地层');
staticRoots.push(ground);
const edge = 7.25;
const footprint = [[-edge,-edge],[edge,-edge],[edge,edge],[-edge,edge]];
const street = [[-edge,3.16],[3.17,3.16],[3.17,-edge],[edge,-edge],[edge,edge],[-edge,edge]];
const shopFootprint = [[-6.17,-6.25],[1.56,-6.25],[1.56,1.28],[-6.17,1.28]];
// 东南主路下陷水坑（pondOutline）；已按验收意见移除贩卖机旁延伸裂隙水流（streamPath）
const pondOutline = [
  [3.33,2.71],[3.63,2.98],[3.76,3.28],[4.19,3.38],[4.69,3.58],[4.86,3.89],
  [5.29,4.14],[5.46,4.61],[5.37,4.99],[5.12,5.32],[5.33,5.78],[5.08,6.23],
  [4.62,6.42],[4.39,6.68],[3.78,6.72],[3.43,6.54],[3.04,6.61],[2.59,6.82],
  [2.13,6.60],[1.82,6.23],[1.71,5.84],[1.48,5.55],[1.42,5.32],[1.06,5.04],
  [1.04,4.71],[1.31,4.46],[1.51,4.25],[1.58,3.88],[1.95,3.66],[2.35,3.57],
  [2.76,3.38],[3.26,3.32],[3.30,2.99],
];
const erodedTerrain = [...pondOutline];
const erodedRoad = [...pondOutline];

const contour = [];
for (let side=0; side<4; side++) {
  for (let i=0; i<22; i++) {
    const f = i/22;
    const a=footprint[side], b=footprint[(side+1)%4];
    contour.push([mix(a[0],b[0],f),mix(a[1],b[1],f)]);
  }
}
function contourAt(inset, chipped) {
  return contour.map(([x,z],i) => {
    const k = inset + (i%22 ? range(0,chipped) : 0);
    return [x*(edge-k)/edge,z*(edge-k)/edge];
  });
}
const asphaltCut = contourAt(0,0);
const fractureCut = contourAt(.026,.13);
const aggregateCut = contourAt(.033,.21);
const earthCut = contourAt(.066,.12);
const bottomCut = contourAt(.17,0);
const fractureHeight = contour.map(() => range(-.28,-.135));
const aggregateHeight = contour.map(() => range(-.57,-.31));
const earthHeight = contour.map(() => range(-1.29,-1.17));
edgeWalls(ground,M.tar,asphaltCut,fractureCut,.042,fractureHeight);
edgeWalls(ground,M.mortar,fractureCut,aggregateCut,fractureHeight,aggregateHeight);
edgeWalls(ground,M.soil,aggregateCut,earthCut,aggregateHeight,earthHeight);
edgeWalls(ground,M.base,earthCut,contourAt(.058,.055),earthHeight,-1.46);
edgeWalls(ground,M.base,contourAt(.058,0),bottomCut,-1.46,-1.58);
underside(ground,M.base,bottomCut,-1.58);

// 在主街井盖 [4.64, 2.65] 处对沥青与底层土板真实开圆孔，露出井下检查井筒与地下下水管道
const manholeHole = Array.from({ length: 24 }, (_, k) => {
  const a = (k / 24) * TAU;
  return [4.64 + Math.cos(a) * 0.305, 2.65 + Math.sin(a) * 0.305];
});
surface(ground,M.earth,footprint,.020,[erodedTerrain, manholeHole]);
surface(ground,M.asphalt,street,.055,[erodedRoad, manholeHole]);
edgeWalls(ground,M.riverbed,pondOutline,pondOutline,.047,-.43,signedArea(pondOutline)>0);
surface(ground,M.riverbed,pondOutline,-.43);
for (let i=0; i<440; i++) {
  const side = i%4, a=footprint[side], b=footprint[(side+1)%4];
  const f=range(.012,.988);
  const x=mix(a[0],b[0],f), z=mix(a[1],b[1],f);
  const y=range(-1.22,-.11);
  const scale = range(.027,.13);
  const pebble = cobble(ground,x*.993,y,z*.994,scale,y<-.5 ? pick(rockColors) : pick([M.mortar, M.slab, M.broken]),.47);
  pebble.scale.x *= range(1.0,1.5);
}
for (const [x,y,z,angle] of [
  [-4.3,-.24,7.14,0],[-4.57,-.265,7.12,0],[-.2,-.36,7.15,0],[.13,-.37,7.12,0],
  [7.15,-.25,2.1,Math.PI/2],[7.15,-.22,1.92,Math.PI/2],[7.14,-.36,-4.3,Math.PI/2],
  [-7.14,-.34,-.5,-Math.PI/2],[2.68,-.29,-7.14,Math.PI],
]) {
  const g=group(ground,x,y,z);
  g.rotation.y=angle;
  curve(g,M.rust,[[0,0,-.12],[0,.05,.03],[.041,-.02,.14],[.071,-.19,.19]],.023,10,6);
  for (let band=0; band<4; band++) {
    box(g,M.dark,.038+band*.007,-.018-band*.023,.13+band*.008,.05,.018,.025);
  }
}

const floorShadow = mesh(new T.PlaneGeometry(27,27), new T.ShaderMaterial({
  transparent: true, depthWrite: false,
  uniforms: {
    uNightMix: globalWeatherUniforms.uNightMix,
  },
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
  `,
  fragmentShader: `
    varying vec2 vUv;
    uniform float uNightMix;
    void main() {
      vec2 p=(vUv-.5)*2.;
      vec2 q=max(abs(p-vec2(.02,-.02))-vec2(.48,.48),vec2(0.));
      float nearShadow=exp(-length(q)*14.)*.34;
      float falloff=exp(-dot(p,p)*4.2)*.14;
      float alpha=(nearShadow+falloff)*(1.-smoothstep(.72,.98,length(p)))*(1.-uNightMix*.72);
      gl_FragColor=vec4(.022,.036,.054,alpha);
    }
  `,
}), world, false, false);
floorShadow.position.set(0.125, -4.77, -0.625);
floorShadow.scale.set(0.92, 0.94, 1);
floorShadow.rotation.x=-Math.PI/2;
floorShadow.renderOrder=-8;

for (let i=0; i<7; i++) {
  strip(ground,M.stripe,range(5.02,5.18),-3.23+i*.335,range(.185,.227),range(3.02,3.37),Math.PI/2);
  strip(ground,M.stripe,-1.48+i*.295,range(5.07,5.24),range(.16,.20),range(3.16,3.6),0);
}
for (const [x,z,w,l,rot] of [
  [-6.12,5.21,.064,1.24,Math.PI/2],[-4.65,5.21,.065,.81,Math.PI/2],
  [5.45,-5.87,.070,1.42,0],[5.45,-.52,.065,1.40,0],
  [5.53,1.26,.07,1.08,.06],[5.60,2.39,.06,.68,.13],[5.66,3.28,.066,.83,.29],
  [5.75,4.45,.062,.88,.52],[6.0,5.31,.064,.67,.81],
]) strip(ground,M.yellow,x,z,w,l,rot);

function pavementCrack(x, z, length, angle, forks = true) {
  const points=[[x,.065,z]];
  let direction=angle;
  for (let i=0; i<6; i++) {
    direction+=range(-.53,.53);
    x+=Math.cos(direction)*length/6*range(.57,1.42);
    z+=Math.sin(direction)*length/6*range(.57,1.42);
    if (Math.abs(x)>7.23 || Math.abs(z)>7.23 || inPolygon(x,z,pondOutline)) break;
    points.push([x,.066,z]);
    if (i===2 && forks) pavementCrack(x,z,length*.41,direction + range(.65,1.52),false);
  }
  if (points.length>1) line(ground,points);
}
for (const [x,z,l,r] of [
  [-7.16,4.86,2.0,.14],[-6.49,6.97,1.37,-.85],[-3.03,7.19,2.53,-1.42],
  [-.2,5.98,1.75,2.65],[1.43,5.5,1.95,2.98],[2.56,3.58,1.38,3.26],
  [5.24,5.31,2.45,-.14],[4.30,3.37,1.43,-1.23],[7.2,2.0,2.22,3.8],
  [7.03,-2.2,2.1,3.45],[6.96,-5.12,2.27,2.67],[3.66,-6.96,1.11,1.2],
]) pavementCrack(x,z,l,r);
// [v69] 已移除 96 块中央路面矩形纯色贴片 strip（保留实体 3D 路面裂纹、坑洼与真实标线）

const frontPavers = group(ground,0,0,0,'沿街石阶');
function curb(x,z,w,d) {
  const curbBlock = rounded(frontPavers,pick(tileColors),x,.126,z,w,range(.17,.24),d,.024);
  curbBlock.rotation.y = range(-.045,.045);
  curbBlock.rotation.z = range(-.033,.033);
}
for (let i=0;i<19;i++) {
  const x=-7+i*.534;
  if (x<1.37 || x>2.9) curb(x,3.105,.50,.26);
}
for (let i=0;i<18;i++) {
  const z=-6.98+i*.562;
  if (z<2.65) curb(3.125,z,.26,.536);
}
for (let ix=0;ix<19;ix++) {
  for (let iz=0;iz<4;iz++) {
    const x=-7.006+ix*.515, z=1.40+iz*.454;
    if (random()<.075) continue;
    box(frontPavers,pick(tileColors),x,.095,z,.495,range(.095,.148),.429);
  }
}
for (let ix=0;ix<3;ix++) {
  for (let iz=0;iz<16;iz++) {
    const x=1.77+ix*.47, z=-6.95+iz*.488;
    if (random()>.10) box(frontPavers,pick(tileColors),x,.104,z,.443,range(.10,.15),.456);
  }
}
for (let j=0;j<3;j++) {
  rounded(frontPavers,M.slab,-3.27,.135+j*.091,1.98-j*.255,2.45-j*.21,.15+j*.048,.49,.039);
  box(frontPavers,M.cold,-3.27,.205+j*.12,2.19-j*.255,2.31-j*.21,.027,.021);
}
for (let j=0;j<7;j++) {
  box(frontPavers,M.yellow,-1.64+j*.215,.177,2.79,.194,.047,.25);
  for (let i=0;i<3;i++) box(frontPavers,M.cream,-1.70+j*.215+i*.053,.204,2.79,.019,.014,.18);
}

// [1区高精合并] 3 处街边混凝土花坛统一复用 HKProps.buildStreetLandmarks('streetPlanter')（真中空压顶 + 内嵌高精蕨类野花）
zone01Adopt(ground, HKProps.buildStreetLandmarks(ground, {
  variant: 'streetPlanter', width: 1.63, depth: 0.51, height: 0.44,
  x: -0.39, y: 0.13, z: 2.69, ry: -0.042,
  seed: 170, weathering: 0.52, name: '商店门前混凝土花坛',
}));
zone01Adopt(ground, HKProps.buildStreetLandmarks(ground, {
  variant: 'streetPlanter', width: 0.59, depth: 1.25, height: 0.44,
  x: 2.75, y: 0.13, z: -5.59, ry: 0.055,
  seed: 171, weathering: 0.56, name: '商店东侧混凝土花坛',
}));
zone01Adopt(ground, HKProps.buildStreetLandmarks(ground, {
  variant: 'streetPlanter', width: 0.53, depth: 2.30, height: 0.44,
  x: -6.73, y: 0.13, z: -2.08, ry: 0.03,
  seed: 172, weathering: 0.55, name: '商店西侧混凝土花坛',
}));
zone01Adopt(ground, HKProps.buildRoadSurfaceProps(ground, {
  variant: 'drainGrate', x: 6.42, y: 0.055, z: 2.32, ry: 0,
  seed: 109, weathering: 0.66, name: '街角钢格栅雨水篦子',
}));
// [v3.3 公共资产还原] 主街铸铁井盖（默认闭合，点击撬起移开露出深井检查井筒与 X 轴贯通下水主干管）
const Z01_MANHOLE_RY = Math.PI * 0.62;
zone01Adopt(ground, HKProps.buildRoadSurfaceProps(ground, {
  variant: 'manholeRound', x: 4.64, y: 0.055, z: 2.65, ry: Z01_MANHOLE_RY,
  seed: 120, weathering: 0.68, openAmount: 0.0, openShaft: true, name: '主街铸铁井盖',
}));
{
  // 严格与井盖同旋转角 Z01_MANHOLE_RY 对齐，确保内置爬梯与深井延伸爬梯 0° 无缝衔接
  const sewerG = group(ground, 4.64, 0.055, 2.65, 'z01_sewer_shaft_and_pipe');
  sewerG.rotation.y = Z01_MANHOLE_RY;
  const shaftWallMat = new T.MeshStandardMaterial({ color: 0x2a2e33, roughness: 0.92, metalness: 0.08, side: T.BackSide });
  const shaftWall = mesh(new T.CylinderGeometry(0.296, 0.296, 1.00, 28, 1, true), shaftWallMat, sewerG, false, true);
  shaftWall.position.y = -0.68;
  const sewerBottomMat = new T.MeshStandardMaterial({ color: 0x10161b, roughness: 0.90, metalness: 0.10 });
  const sewerBottom = mesh(new T.CircleGeometry(0.30, 28), sewerBottomMat, sewerG, false, true);
  sewerBottom.rotation.x = -Math.PI * 0.5;
  sewerBottom.position.y = -1.18;
  // 井底两侧混凝土导流台（Benching），形成中间 U 型暗渠沟槽
  const benchMat = new T.MeshStandardMaterial({ color: 0x3b4046, roughness: 0.88, metalness: 0.08 });
  for (const bz of [-0.19, 0.19]) {
    const bench = mesh(new T.BoxGeometry(0.52, 0.18, 0.14), benchMat, sewerG, false, true);
    bench.position.set(0, -1.09, bz);
  }
  // 沿局部 X 轴贯通的水平下水主管道（与北侧爬梯正交零遮挡；DoubleSide 内壁 + 左右深暗管口圆环清晰可见）
  const pipeWallMat = new T.MeshStandardMaterial({ color: 0x525a62, roughness: 0.78, metalness: 0.22, side: T.DoubleSide });
  const pipeBoreMat = new T.MeshStandardMaterial({ color: 0x070b0f, roughness: 0.95, metalness: 0.05, side: T.DoubleSide });
  const mainPipe = mesh(new T.CylinderGeometry(0.18, 0.18, 1.36, 20, 1, true), pipeWallMat, sewerG, false, true);
  mainPipe.rotation.z = Math.PI * 0.5;
  mainPipe.position.set(0, -0.96, 0);
  // 左右井壁管口暗孔与混凝土管口护圈（俯视井口可见清晰管口洞壁，零横插穿帮）
  for (const sx of [-0.285, 0.285]) {
    const mouthRing = torus(sewerG, pipeWallMat, sx, -0.96, 0, 0.165, 0.022, 18);
    mouthRing.rotation.y = Math.PI * 0.5;
    const mouthDark = mesh(new T.CircleGeometry(0.155, 18), pipeBoreMat, sewerG, false, true);
    mouthDark.rotation.y = sx < 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    mouthDark.position.set(sx + (sx < 0 ? -0.01 : 0.01), -0.96, 0);
  }
  // 井底暗渠积水带
  const pipeWaterMat = new T.MeshStandardMaterial({ color: 0x1b3c46, roughness: 0.22, metalness: 0.18 });
  const sewerWater = mesh(new T.BoxGeometry(0.56, 0.03, 0.22), pipeWaterMat, sewerG, false, true);
  sewerWater.position.set(0, -1.11, 0);
  // 与井盖内置爬梯严格同轴（z=-0.250）无缝向下延伸至井底的镀锌钢爬梯
  const ladderMat = new T.MeshStandardMaterial({ color: 0x6e7680, roughness: 0.55, metalness: 0.45 });
  for (const sx of [-0.11, 0.11]) {
    cylinder(sewerG, ladderMat, [sx, -1.12, -0.250], [sx, -0.16, -0.250], 0.0075, 8);
  }
  for (const ry of [-0.24, -0.44, -0.64, -0.84, -1.04]) {
    cylinder(sewerG, ladderMat, [-0.11, ry, -0.245], [0.11, ry, -0.245], 0.009, 8);
  }
}

// 恢复主路大水坑岸缘碎石、153 颗水底鹅卵石与 5 块岸边大卵石
for (let i = 0; i < pondOutline.length; i++) {
  const p = pondOutline[i], q = pondOutline[(i + 1) % pondOutline.length];
  const stones = 1 + Math.floor(V(p[0], 0, p[1]).distanceTo(V(q[0], 0, q[1])) * 5);
  for (let j = 0; j < stones; j++) {
    const f = j / stones, size = range(0.061, 0.21);
    const x = mix(p[0], q[0], f) + range(-0.076, 0.077), z = mix(p[1], q[1], f) + range(-0.085, 0.085);
    cobble(ground, x, range(-0.045, 0.055), z, size, pick(rockColors), range(0.40, 0.79), size > 0.13);
  }
}
for (let i = 0; i < 153; i++) {
  const x = range(1.0, 5.5), z = range(3.34, 6.82);
  if (!inPolygon(x, z, pondOutline)) continue;
  cobble(ground, x, -0.38 + range(0, 0.045), z, range(0.036, 0.171), pick(rockColors), 0.48, true);
}
for (const [x, z, r] of [[1.6, 4.15, 0.34], [5.28, 5.18, 0.26], [3.72, 3.31, 0.36], [4.63, 6.52, 0.23], [2.52, 6.75, 0.22]]) {
  cobble(ground, x, 0.025, z, r, pick(rockColors), 0.74, true);
}


// A three-storey concrete shop-house photographed through its collapsed corner.
const building = group(world,0,0,0,'みずき商店・建築剖面');
staticRoots.push(building);
const lowerFloor = [[-6.18,-6.22],[1.57,-6.22],[1.57,.44],[1.30,.73],[1.42,1.03],[.83,1.17],[.28,1.09],[.01,1.29],[-6.18,1.29]];
const livingFloor = [
  [-6.16,-6.21],[1.50,-6.21],[1.50,-4.03],[1.14,-3.54],[.62,-3.41],[.75,-3.02],
  [.06,-2.78],[-.22,-2.30],[-.12,-1.95],[-.74,-1.62],[-.57,-1.19],[-1.30,-1.02],
  [-1.47,-.49],[-1.98,-.59],[-2.52,-.20],[-2.54,.52],[-3.18,.52],[-3.58,1.27],[-6.16,1.27],
];
const loftFloor = [
  [-6.16,-6.21],[1.50,-6.21],[1.46,-4.68],[.98,-4.19],[.38,-4.37],[.09,-3.81],
  [-.45,-3.84],[-.60,-3.26],[-1.66,-3.49],[-1.99,-2.57],[-2.52,-2.77],
  [-2.84,-2.33],[-3.27,-2.57],[-3.57,-1.72],[-3.16,-1.52],[-3.71,-1.11],
  [-3.82,-.39],[-4.56,-.47],[-4.72,.85],[-5.3,1.25],[-6.16,1.25],
];
const ruinedRoof = [
  [-6.18,-6.23],[-.51,-6.23],[-.61,-5.66],[-1.25,-5.85],[-1.66,-5.14],[-2.38,-5.21],
  [-2.73,-4.61],[-3.32,-4.89],[-3.82,-4.39],[-4.52,-4.42],[-4.40,-3.72],
  [-4.79,-3.37],[-4.64,-2.62],[-5.2,-2.75],[-5.38,-1.92],[-6.18,-1.54],
];
const indoorWater = [
  [-2.30,-1.08],[-1.88,-1.55],[-1.31,-1.65],[-.89,-1.93],[-.45,-1.86],[-.25,-1.61],
  [.33,-1.58],[.72,-1.20],[.73,-.91],[1.02,-.65],[.83,-.27],[.97,.07],[.53,.30],
  [.31,.63],[-.17,.57],[-.60,.79],[-.86,.51],[-1.31,.63],[-1.84,.43],[-1.91,.06],[-2.22,-.29],
];
const level1=2.65, level2=4.99, roof=7.34;
const trunkFootprint = (x,z,rx,rz) => organicOutline(x,z,rx,rz,13,.24);
slab(building,lowerFloor,.327,.25,M.mortar,M.broken);
// 将 1F->2F 宽敞楼梯井直接切入 livingFloor 东缘轮廓（避免孔洞越界导致三角化闭合封死！）
const livingFloorCut = [
  [-6.16,-6.21],[0.32,-6.21],[0.32,-3.35],[0.62,-3.41],[.75,-3.02],
  [.06,-2.78],[-.22,-2.30],[-.12,-1.95],[-.74,-1.62],[-.57,-1.19],[-1.30,-1.02],
  [-1.47,-.49],[-1.98,-.59],[-2.52,-.20],[-2.54,.52],[-3.18,.52],[-3.58,1.27],[-6.16,1.27],
];
const origStairHole1 = [[0.30,-6.22],[1.52,-6.22],[1.52,-3.20],[0.30,-3.20]];
const origStairHole2 = [[-3.12,-5.92],[0.02,-5.92],[0.02,-4.90],[-3.12,-4.90]];
slab(building,livingFloorCut,level1,.28,M.slab,M.broken,[trunkFootprint(-2.91,-3.11,1.03,1.05)]);
slab(building,loftFloor,level2,.27,M.slab,M.broken,[origStairHole2]);
slab(building,ruinedRoof,roof,.27,M.cold,M.broken);
slab(building,[[.63,-6.22],[1.56,-6.22],[1.56,-4.22],[1.02,-4.54],[.72,-4.33],[.49,-4.96],[.11,-5.36]],7.34,.26,M.slab);
slab(building,[[-6.16,-.65],[-5.41,-.72],[-5.15,-.37],[-5.36,.05],[-4.90,.40],[-5.30,.85],[-6.17,.97]],7.32,.19,M.slab);

function tileFloor(poly, top, step, drops, hole, hole2) {
  for (let x=-6.01; x<1.46; x+=step) {
    for (let z=-6.01; z<1.19; z+=step) {
      if (!inPolygon(x,z,poly) || (hole && inPolygon(x,z,hole)) || (hole2 && inPolygon(x,z,hole2)) || random()<drops) continue;
      if (![[x-step*.48,z-step*.48],[x+step*.48,z+step*.48],[x-step*.48,z+step*.48],[x+step*.48,z-step*.48]]
        .every(([a,b])=>inPolygon(a,b,poly))) continue;
      const tile=box(building,pick(tileColors),x,top+.013,z,step*.942,range(.024,.042),step*.944);
      if (random()<.07) {
        tile.rotation.x=range(-.072,.072);
        tile.rotation.z=range(-.072,.072);
      }
    }
  }
}
tileFloor(lowerFloor,.327,.387,.12);
tileFloor(livingFloor,level1,.499,.13,trunkFootprint(-2.91,-3.11,1.0,1.01),origStairHole1);
tileFloor(loftFloor,level2,.522,.2,origStairHole2);

chipRebar(building,livingFloor.slice(3,18),level1,29);
chipRebar(building,loftFloor.slice(3,21),level2,23);
chipRebar(building,ruinedRoof.slice(2),roof,23);

function rearStory(parent, y, width, h, door = false) {
  const left=-width/2, right=width/2, opening=door ? 1.61 : 1.63;
  const centerA=left+1.49, centerB=right-1.64;
  const bottom=door ? .46:.68, top=h-.39;
  const gap=top-bottom;
  box(parent,M.concrete,0,y+(h+top)*.5,0,width,h-top,.235);
  box(parent,door ? M.cold:M.concrete,0,y+bottom*.5,0,width,bottom,.235);
  let from=left;
  for (const [i,x] of [centerA,centerB].entries()) {
    const to=x-opening*.5;
    box(parent,M.concrete,(from+to)*.5,y+(top+bottom)*.5,0,to-from,gap,.245,true);
    completeWindow(parent,x,y+(top+bottom)*.5,.136,opening,gap,i+(door?2:0));
    from=x+opening*.5;
  }
  box(parent,M.concrete,(from+right)*.5,y+(top+bottom)*.5,0,right-from,gap,.24,true);
}

const rear=group(building,-2.28,.26,-6.045,'后立面');
const west=group(building,-6.024,.26,-2.37,'西立面');
west.rotation.y=Math.PI/2;
for (let i=0; i<3; i++) {
  const y=[0,2.37,4.71][i], h=i===0?2.40:2.34;
  rearStory(rear,y,7.70,h,i===0);
  rearStory(west,y,7.50,h,i===0);
  box(rear,M.slab,0,y+h-.006,-.05,7.81,.16,.41,true);
  box(west,M.slab,0,y+h-.006,-.045,7.67,.16,.43,true);
  for (const x of [-3.63,3.65]) {
    box(rear,M.cold,x,y+h*.49,-.175,.24,h,.22);
    box(west,M.cold,x,y+h*.49,-.169,.24,h,.22);
  }
}
panel(rear,[[-3.87,7.00],[1.08,7.00],[.84,7.51],[.32,7.42],[.16,7.57],[-.35,7.62],[-.54,7.49],[-1.27,7.72],[-1.7,7.54],[-3.87,7.68]],.111,.31,M.concrete,M.broken);
panel(west,[[-.96,7],[-.65,7.47],[-.24,7.46],[.03,7.58],[.80,7.47],[2.50,7.63],[2.79,7.55],[3.75,7.66],[3.76,7]],.116,.31,M.concrete,M.broken);
for (const z of [-5.76,-3.93]) {
  curve(building,M.rust,[[-6.18,.31,z],[-6.22,2.10,z],[-6.19,4.56,z],[-6.22,5.84,z],[-6.24,7.28,z]],.035,24,7);
  for (let i=0;i<5;i++) box(building,M.steel,-6.20,1.05+i*1.37,z,.11,.048,.10);
}

// Partial walls and balcony frames on the opened sides.
panel(building,[[-6.16,.30],[-5.75,.30],[-5.75,2.38],[-5.14,2.38],[-5.13,2.69],[-5.6,2.74],
  [-5.60,4.67],[-5.35,4.69],[-5.49,5.16],[-5.75,5.31],[-5.69,6.94],[-5.33,7.04],
  [-5.28,7.47],[-6.16,7.47]],1.19,.24,M.concrete,M.broken);
panel(building,[[-4.01,.32],[-3.64,.32],[-3.68,2.12],[-3.52,2.29],[-3.56,2.70],[-3.69,2.81],
  [-3.67,3.45],[-3.82,3.61],[-3.79,4.27],[-4.0,4.03]],.91,.25,M.concrete,M.broken);
panel(building,[[-2.04,.32],[-1.73,.32],[-1.76,1.65],[-1.67,1.87],[-1.86,2.11],[-1.89,2.36],[-2.04,2.49]],1.14,.24,M.concrete,M.broken);
panel(building,[[1.18,.32],[1.48,.32],[1.50,1.47],[1.38,1.66],[1.41,1.93],[1.23,2.25],[1.16,1.94]],.88,.31,M.concrete,M.broken);
panel(building,[[-5.90,4.76],[-3.20,4.76],[-3.28,5.07],[-3.60,5.07],[-3.93,5.32],[-4.62,5.19],[-4.89,5.38],[-5.9,5.35]],1.05,.23,M.concrete,M.broken);
panel(building,[[-5.90,2.40],[-3.51,2.40],[-3.59,2.65],[-3.28,2.79],[-3.59,2.93],[-4.26,2.80],[-4.64,3.04],[-5.9,3.04]],1.14,.24,M.concrete,M.broken);

const east=group(building,1.35,0,-6.16,'东立面断口');
east.rotation.y=Math.PI/2;
// 下半东墙（止于天桥桥面 y=4.38）
panel(east,[[-2.23,.30],[.03,.30],[.03,4.38],[-1.68,4.38],[-1.68,4.20],
  [-1.26,3.91],[-1.17,3.38],[-1.78,2.63],[-2.02,2.71],[-1.91,2.13],[-2.31,1.95]],.12,.28,M.concrete,M.broken);
// 北侧门垛（localX: -0.72..+0.03，对应世界 z=-6.16..-5.44）
panel(east,[[-0.72,4.38],[.03,4.38],[.03,7.37],[-0.72,7.37]],.12,.28,M.concrete,M.broken);
// 天桥门洞上方过梁（y=6.28..7.37，下方 localX: -2.06..-0.72, y: 4.38..6.28 为畅通门洞！）
panel(east,[[-1.35,6.28],[-0.72,6.28],[-0.72,7.37],[-1.25,7.37],[-1.37,7.02],[-1.12,6.58]],.12,.28,M.concrete,M.broken);
// 天桥门框与衔接3楼地面（y=4.38 -> y=4.99）的三级过渡台阶！
box(building,M.steel,1.42,5.33,-5.42,.18,1.90,.08);
box(building,M.steel,1.42,6.26,-4.76,.18,.08,1.40);
for (let s = 0; s < 3; s++) {
  box(building, s % 2 ? M.slab : M.cold, 1.38 - s * 0.24, 4.48 + s * 0.20, -4.75, 0.26, 0.20, 1.24);
}
completeWindow(building,-4.90,1.31,1.175,1.67,1.86,2);
completeWindow(building,-4.75,3.79,1.07,1.79,1.71,1);
for (const y of [level1,level2]) {
  box(building,M.cold,-5.08,y+.36,1.31,1.90,.071,.051);
  for (let i=0; i<8; i++) {
    const baluster=box(building,i%3 ? M.steel : M.rust,-6+i*.25,y+.17,1.31,.031,.47,.037);
    baluster.rotation.z=range(-.092,.092);
  }
  curve(building,M.steel,[[-6.05,y+.53,1.33],[-5.48,y+.52,1.32],[-4.85,y+.52,1.34],[-4.12,y+.47,1.30]],.026,16);
}

brickReveal(building,-5.69,5.0,1.19,.28,.48);
brickReveal(building,-5.86,1.66,1.204,.24,.49);
brickReveal(building,-3.88,.58,1.035,.19,.44);
brickReveal(building,1.51,1.31,-4.70,.44,.72,Math.PI/2);
brickReveal(building,1.51,5.04,-5.78,.28,.48,Math.PI/2);
brickReveal(building,-6.159,3.28,-3.11,.52,.43,-Math.PI/2);
brickReveal(building,-2.37,2.96,-6.18,.49,.54,Math.PI);

for (const [x,y,z] of [[-.43,2.68,-2.8],[-5.68,5.23,1.08],[-4.65,7.28,-3.77],[-1.0,4.39,-6.13]]) {
  const basis=x<-5?0:.1;
  line(building,[[x,y,z],[x+.23+basis,y+.17,z+.004],[x+.28,y+.42,z+.006],[x+.43,y+.50,z+.006],[x+.56,y+.63,z+.006]]);
}
const storefront=group(building,-4.88,2.58,1.286,'商店旧招牌');
storefront.rotation.z=-.062;
rounded(storefront,M.wood,0,0,0,2.41,.57,.15,.032);
const _shopSignTex = vintagePrint('みずき商店','飲料・日用品','#c8b286','#476253',true);
const _shopSignMesh = plaque(storefront,2.31,.493,0,.01,.080,_shopSignTex);
// A3: 保留 1 处接触不良的微弱暖光残灯作为街角视觉锚点（白天完全熄灭，夜晚微弱暖黄并偶发轻微接触不良闪烁）
if (_shopSignMesh && _shopSignMesh.material) {
  _shopSignMesh.material.emissive = new T.Color(0xffb86c);
  _shopSignMesh.material.emissiveMap = _shopSignTex;
  _shopSignMesh.material.emissiveIntensity = 0.0;
  if (typeof animators !== 'undefined' && Array.isArray(animators)) {
    animators.push((t) => {
      const nk = (typeof globalNightK !== 'undefined' && globalNightK) ? (globalNightK.value || 0) : 0;
      if (nk < 0.05) { _shopSignMesh.material.emissiveIntensity = 0.0; return; }
      const dip = (Math.sin(t * 2.3) > -0.88 && Math.sin(t * 17.0 + 1.1) > -0.92) ? 1.0 : 0.38;
      _shopSignMesh.material.emissiveIntensity = nk * 0.52 * dip;
    });
  }
}

const frameView=imageTexture(272,190,(g,w,h)=>{
  g.fillStyle='#d3bd8d'; g.fillRect(0,0,w,h);
  g.fillStyle='#b8c5a6'; g.fillRect(13,13,w-26,h-26);
  g.fillStyle='#87a794'; g.beginPath(); g.moveTo(13,135);g.lineTo(104,59);g.lineTo(179,108);g.lineTo(240,71);g.lineTo(259,149);g.lineTo(259,177);g.lineTo(13,177);g.fill();
  g.fillStyle='#ded6a0';g.beginPath();g.arc(197,54,19,0,TAU);g.fill();
  g.fillStyle='#6b8d7a';g.fillRect(13,154,w-26,23);
});
function picture(parent,x,y,z,w,h,turn,tilt=0) {
  const g=group(parent,x,y,z);
  g.rotation.y=turn;
  g.rotation.z=tilt;
  rounded(g,M.wood,0,0,0,w+.064,h+.062,.046,.015);
  plaque(g,w,h,0,0,.026,frameView);
}
picture(building,-4.97,4.15,-5.897,.44,.32,0,-.15);
picture(building,-5.88,3.89,-1.34,.52,.42,Math.PI/2,.21);
picture(building,-5.877,3.81,-.58,.29,.35,Math.PI/2,-.14);
plaque(building,.48,.69,-1.30,1.29,-5.89,interiorPlacard).rotation.z=.075;

const mural=imageTexture(560,254,(g,w,h)=>{
  g.textAlign='center';
  g.textBaseline='middle';
  g.translate(w*.5,h*.50);
  g.rotate(-.045);
  g.strokeStyle='#397265b0';g.lineWidth=8;
  g.font='800 122px "Yu Gothic", "Meiryo", sans-serif';
  g.strokeText('川と暮らす',0,-22);
  g.fillStyle='#527e6e85';g.fillText('川と暮らす',0,-22);
  g.font='600 31px "Yu Gothic", "Meiryo", sans-serif';
  g.fillStyle='#95674fa3';g.fillText('きれいな町  ひかり坂',0,69);
  g.globalCompositeOperation='destination-out';
  for(let i=0;i<1800;i++) g.fillRect(range(-w*.5,w*.5),range(-h*.5,h*.5),range(1,6),range(.5,4));
});
const paintedWall=plaque(building,2.31,1.04,-2.24,1.33,-6.172,mural,true);
paintedWall.rotation.y=Math.PI;
const innerMural=plaque(building,1.59,.72,-5.887,1.65,-4.6,mural,true);
innerMural.rotation.y=Math.PI/2;

function stair(parent,x,y,z, steps, orientation) {
  const g=group(parent,x,y,z);
  g.rotation.y=orientation;
  for (let i=0;i<steps;i++) {
    const s=box(g,i%3?M.slab:M.cold,0,.118+i*.195,-i*.271,.905,.205,.285);
    if (i===steps-1 && steps<8) s.rotation.z=-.075;
  }
  cylinder(g,M.steel,[.45,.02,.02],[.45,.81,.02],.024);
  cylinder(g,M.rust,[.45,(steps-1)*.195,-(steps-1)*.27],[.45,(steps-1)*.195+.74,-(steps-1)*.27],.024);
  curve(g,M.steel,[[.45,.79,.02],[.45,.79+(steps-1)*.095,-(steps-1)*.13],[.45,.74+(steps-1)*.195,-(steps-1)*.27]],.025,12);
}
stair(building,.87,.35,-3.16,12,0);
stair(building,-0.15,2.68,-5.42,11,Math.PI/2);

// The overpass ends in torn bars above the crosswalk.
const bridge=group(world,0,0,0,'断桥残段');
staticRoots.push(bridge);
const bridgeOutline=[[1.13,-5.45],[5.79,-5.45],[5.61,-5.17],[5.88,-4.95],[5.58,-4.71],[5.63,-4.42],[5.32,-4.28],[5.43,-4.06],[1.10,-4.05]];
slab(bridge,bridgeOutline,4.38,.30,M.cold,M.broken);
box(bridge,M.slab,3.51,4.43,-5.36,4.61,.11,.126);
box(bridge,M.slab,3.27,4.43,-4.11,4.16,.11,.129);
const pier=rounded(bridge,M.concrete,3.68,2.11,-4.77,.52,4.10,.62,.04);
pier.rotation.z=-.023;
rounded(bridge,M.broken,3.74,.192,-4.77,.89,.25,.86,.041);
box(bridge,M.cold,3.68,4.00,-4.77,1.43,.19,1.23);
for (const z of [-5.34,-4.18]) {
  for (let i=0;i<11;i++) {
    const rail=box(bridge,i%3?M.steel:M.rust,1.49+i*.36,4.69,z,.032,.58,.042);
    rail.rotation.x=range(-.15,.11);
    rail.rotation.z=range(-.15,.09);
  }
  curve(bridge,M.steel,[[1.21,4.99,z],[2.84,4.96,z],[4.28,4.97,z],[5.53,4.86,z-.06],[5.70,4.63,z-.14]],.026,24);
  curve(bridge,M.rust,[[1.27,4.68,z],[2.88,4.67,z],[4.39,4.68,z],[5.43,4.59,z-.038]],.017,22);
}
for (let i=0;i<12;i++) {
  const z=range(-5.40,-4.13), x=5.40+range(-.05,.25), y=range(4.14,4.30);
  curve(bridge,M.rust,[[x-.22,y,z],[x,y-.012,z+.034],[x+range(.28,.67),y-range(.15,.54),z+range(-.11,.13)]],range(.014,.019),11,5);
}


// The shop and the rooms above it.
const furniture=group(world,0,0,0,'室内陈设');
staticRoots.push(furniture);
const tapestry=toon(0xb59970,{paint:'tile'});
// [v3.2 公共资产还原] 1F 商店西墙冲孔角钢货架 + 阶梯杂货架 + 双推拉门矮柜（显式贴合 1F 地砖 y=0.35）
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'steelRack', x: -5.66, y: 0.35, z: -1.05, ry: Math.PI / 2,
  seed: 149, weathering: 0.66, name: '商店西墙金属货架',
});
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'displayShelf', x: -2.60, y: 0.35, z: -5.68, ry: 0,
  seed: 148, weathering: 0.70, name: '商店阶梯杂货架',
});
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'cabinet', x: -5.66, y: 0.35, z: -3.62, ry: Math.PI / 2,
  seed: 147, weathering: 0.62, name: '商店双推拉门矮柜',
});
// 矮柜顶面精确高度 y = 0.35 + 0.878 = 1.228，真空管收音机平稳落座
HKProps.buildRetroAppliances(furniture, {
  variant: 'woodRadio', x: -5.66, y: 1.228, z: -3.62, ry: Math.PI / 2,
  seed: 145, weathering: 0.44, name: '柜顶旧收音机',
});
// [v3.2 公共资产还原] 1F 商店搪瓷吊灯（noWallSwitch，吸顶 maxY 精确贴 2F 楼板底面 y=2.37）
HKProps.buildRetroAppliances(furniture, {
  variant: 'pendantLamp', noWallSwitch: true, x: -0.45, y: 2.37, z: -3.35, ry: 0,
  seed: 146, weathering: 0.78, name: '商店搪瓷吊灯',
});

// [Batch 3] 1F 西墙饮料货架：改为 HKProps 标准角钢货架 + 静态瓶罐陈列（彻底移除旧随机 FP 可拾取物生成器）
zone01Adopt(furniture, HKProps.buildShelvingAndStorage(furniture, {
  variant: 'steelRack', x: -5.66, y: 0.35, z: -2.35, ry: Math.PI / 2,
  seed: 164, weathering: 0.68, name: '商店西墙饮料货架',
}));
// 货架层板上摆放标准瓶罐（板面高度 0.35 + 0.12/0.64/1.16 + 半板厚）
for (const [bi, bdef] of [
  { variant: 'ramuneBottle', row: 0, off: -0.34, ry:  0.22, seed: 174, weathering: 0.62, name: '货架·蓝玻璃弹珠汽水瓶' },
  { variant: 'sodaCan',      row: 0, off:  0.08, ry: -0.28, seed: 175, weathering: 0.66, name: '货架·甜瓜汽水罐' },
  { variant: 'coffeeCan',    row: 0, off:  0.36, ry:  0.12, seed: 176, weathering: 0.64, name: '货架·复古珈琲铁罐' },
  { variant: 'sakeBottle',   row: 1, off: -0.24, ry: -0.18, seed: 177, weathering: 0.66, name: '货架·昭和清酒瓶' },
  { variant: 'milkBottle',   row: 1, off:  0.26, ry:  0.30, seed: 178, weathering: 0.60, name: '货架·旧牛奶瓶' },
  { variant: 'sodaCan',      row: 2, off:  0.00, ry:  0.42, seed: 179, weathering: 0.68, name: '货架·橘子汽水罐' },
].entries()) {
  zone01Adopt(furniture, HKProps.buildBottlesAndCans(furniture, {
    variant: bdef.variant,
    x: -5.62, y: 0.35 + 0.136 + bdef.row * 0.52, z: -2.35 + bdef.off,
    ry: bdef.ry, seed: bdef.seed, weathering: bdef.weathering, name: bdef.name,
  }));
}

// [Batch 3] 冷菓冰柜升级为 HKProps 标准冰柜资产（自带双推拉玻璃盖/真中空内胆/精确碰撞体）
zone01Adopt(furniture, HKProps.buildChestFreezer(furniture, {
  variant: 'shopFreezer', x: -3.18, y: 0.35, z: 0.19, ry: -0.178,
  seed: 137, weathering: 0.72, name: '锈蚀冷菓冰柜',
}));

// [v3.2 公共资产还原] 1F 喫茶方桌 + 靠背木椅（显式贴合 1F 地砖 y=0.35，全部接入可撞击刚体）
const { root: table } = HKProps.buildTablesAndDesks(furniture, {
  variant: 'cafeTable', x: -0.35, y: 0.35, z: -3.55, ry: 0.12,
  seed: 140, weathering: 0.56, name: '商店喫茶方桌',
});
const { root: chair } = HKProps.buildSeating(furniture, {
  variant: 'woodChair', x: -0.95, y: 0.35, z: -3.75, ry: 1.25,
  seed: 141, weathering: 0.62, name: '商店旧木椅',
});

// [v3.2 公共资产还原] 2F 昭和酒红皮革双人卡座沙发（显式贴合 2F 楼板 y=2.69）
const { root: sofa } = HKProps.buildSeating(furniture, {
  variant: 'retroSofa', x: -5.05, y: 2.69, z: -1.50, ry: 0.14,
  seed: 144, weathering: 0.55, name: '二楼旧沙发',
});
surface(furniture,tapestry,[[-5.58,-2.02],[-4.27,-2.12],[-3.77,-1.19],[-5.31,-.97]],2.688);
// [v3.2 公共资产还原] 2F 西墙双推拉门矮柜 + 柜顶铁网台扇 + 贴 3F 楼板底面 y=4.72 的搪瓷吊灯
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'cabinet', x: -5.66, y: 2.69, z: -2.90, ry: Math.PI / 2,
  seed: 162, weathering: 0.55, name: '二楼西墙矮柜',
});
HKProps.buildRetroAppliances(furniture, {
  variant: 'deskFan', x: -5.62, y: 3.568, z: -2.90, ry: Math.PI / 2 + 0.2,
  seed: 159, weathering: 0.42, name: '柜顶铁网台扇',
});
HKProps.buildRetroAppliances(furniture, {
  variant: 'pendantLamp', noWallSwitch: true, x: -5.00, y: 4.72, z: -1.50, ry: 0,
  seed: 158, weathering: 0.50, name: '二楼搪瓷吊灯',
});
for(let i=0;i<5;i++) surface(furniture,i%2?M.red:M.oak,[[-5.41+i*.24,-1.94],[-5.35+i*.24,-1.95],[-5.05+i*.24,-1.18],[-5.11+i*.24,-1.17]],2.689);

// [1区资产入库替换] 二楼旧钢琴统一切换为 HKProps.buildOldPiano（自带红木纹、铸铁弦板、乐谱与丝绒琴凳）
const pianoBuilt = zone01Adopt(furniture, HKProps.buildOldPiano(furniture, {
  variant: 'upright', x: -3.53, y: 2.69, z: -1.39, ry: -0.125,
  seed: 167, weathering: 0.54, name: '旧钢琴',
}));
const piano = pianoBuilt && pianoBuilt.root ? pianoBuilt.root : pianoBuilt;

// [Batch 3] 挂钟与吊灯统一升级为 HKProps 标准资产（零手写低模灯具/钟表）
zone01Adopt(furniture, HKProps.buildRetroAppliances(furniture, {
  variant: 'wallClock', x: -5.90, y: 4.62, z: -1.10, ry: Math.PI / 2,
  seed: 138, weathering: 0.56, name: '二楼西墙大摆钟',
}));
zone01Adopt(furniture, HKProps.buildRetroAppliances(furniture, {
  variant: 'wallClock', x: -2.28, y: 2.19, z: -5.93, ry: 0,
  seed: 139, weathering: 0.62, name: '一楼后墙大摆钟',
}));
zone01Adopt(furniture, HKProps.buildRetroAppliances(furniture, {
  variant: 'pendantLamp', noWallSwitch: true, x: -3.11, y: 2.37, z: -1.98, ry: 0,
  seed: 165, weathering: 0.62, name: '商店旧红罩搪瓷吊灯',
}));
// [Batch 3] 8 只真中空木箱/啤酒筐/蔬果筐/翻盖纸箱（全部经 zone01Adopt 静态落位，移除旧 origCrates 动态包裹契约）
for (const cdef of [
  { variant: 'woodCrate',    x: -4.55, y: 0.35, z: -2.30, ry:  0.22, seed: 150, weathering: 0.66, name: '1F 旧木货箱' },
  { variant: 'beerCrate',    x: -3.85, y: 0.35, z: -2.95, ry: -0.15, seed: 151, weathering: 0.72, name: '1F 啤酒筐' },
  { variant: 'produceCrate', x: -5.05, y: 0.35, z: -4.85, ry:  0.30, seed: 152, weathering: 0.60, name: '1F 蔬果周转筐' },
  { variant: 'cardboardBox', x: -0.30, y: 0.35, z: -2.55, ry: -0.25, seed: 153, weathering: 0.78, name: '1F 瓦楞纸箱' },
  { variant: 'woodCrate',    x: -5.45, y: 2.69, z: -5.45, ry:  0.14, seed: 154, weathering: 0.70, name: '2F 旧木货箱' },
  { variant: 'cardboardBox', x: -5.60, y: 5.02, z: -1.70, ry: -0.16, seed: 155, weathering: 0.80, name: '3F 瓦楞纸箱' },
  { variant: 'beerCrate',    x: -3.95, y: 5.02, z: -3.20, ry:  0.33, seed: 156, weathering: 0.68, name: '3F 啤酒筐' },
  { variant: 'produceCrate', x: -5.20, y: 5.02, z: -5.45, ry: -0.17, seed: 157, weathering: 0.74, name: '3F 蔬果周转筐' },
]) {
  zone01Adopt(furniture, HKProps.buildCratesAndBoxes(furniture, cdef));
}
// [v3.2 公共资产还原] 3F 阁楼阅览课桌 + 成套学童椅（显式贴合 3F 楼板 y=5.02，接入可撞击刚体）
const { root: atticDesk } = HKProps.buildTablesAndDesks(furniture, {
  variant: 'schoolDesk', x: -4.97, y: 5.02, z: -3.40, ry: -0.43,
  seed: 142, weathering: 0.58, name: '阁楼的读书桌',
});
const { root: atticChair } = HKProps.buildSeating(furniture, {
  variant: 'schoolChair', x: -4.70, y: 5.02, z: -2.78, ry: -2.64,
  seed: 143, weathering: 0.62, name: '阁楼旧木椅',
});
// [v3.2 公共资产还原] 3F 阅读室靠墙书架（本区唯一 hasKeyBook:true 机关书托）
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'bookshelf', hasKeyBook: true, x: -5.72, y: 5.02, z: -4.20, ry: Math.PI / 2,
  seed: 163, weathering: 0.50, name: '阁楼旧书架',
});
picture(building,-5.888,6.38,-3.20,.41,.26,Math.PI/2,.22);
// [Batch 3] 旧手写散落书页替换为 HKProps 标准旧书堆 / 废报纸 / 纸箱捆与空罐散件
for (const ldef of [
  { fn: 'paper', variant: 'newspaper',    x:  0.42, y: 0.36, z: -1.25, ry:  0.35, seed: 180, weathering: 0.72, name: '1F 散落旧报纸' },
  { fn: 'paper', variant: 'paperWad',     x: -1.65, y: 0.36, z: -4.62, ry: -0.20, seed: 181, weathering: 0.74, name: '1F 揉皱废纸团' },
  { fn: 'debris', variant: 'bookStack',   x: -4.65, y: 2.69, z: -3.85, ry:  0.28, seed: 182, weathering: 0.70, name: '2F 散落旧书堆' },
  { fn: 'paper', variant: 'newspaper',    x: -4.20, y: 2.69, z: -1.65, ry: -0.55, seed: 183, weathering: 0.72, name: '2F 旧报纸' },
  { fn: 'paper', variant: 'cardboardPile',x: -4.25, y: 5.02, z: -4.10, ry:  0.18, seed: 184, weathering: 0.76, name: '3F 麻绳纸板捆' },
  { fn: 'debris', variant: 'bookStack',   x: -5.15, y: 5.02, z: -5.62, ry: -0.32, seed: 185, weathering: 0.72, name: '3F 阁楼旧书堆' },
]) {
  if (ldef.fn === 'paper') {
    zone01Adopt(furniture, HKProps.buildCleaningAndPaper(furniture, ldef));
  } else {
    zone01Adopt(furniture, HKProps.buildDebrisScatter(furniture, ldef));
  }
}

// Objects left between the buildings and the road.
const streetObjects=group(world,0,0,0,'路边物件');
staticRoots.push(streetObjects);

// [1区全量还原] 珊瑚橘红昭和自动贩卖机（retroBox 贴合墙角，加破窗/顶棚绿植簇）
const { root: vending } = HKProps.buildVendingMachine(streetObjects, {
  x: 1.51, y: 0.16, z: 1.32, rx: 0, ry: 0.06, rz: -0.02, scale: 0.90,
  variant: 'retroBox', seed: 101, weathering: 0.52,
  skipWorldInteract: true, name: '破窗自动贩卖机',
});
box(streetObjects, M.slab, 1.51, 0.10, 1.32, 0.90, 0.12, 0.62);
zone01Adopt(streetObjects, HKProps.buildGroundFlora(streetObjects, {
  variant: 'fern', soilMode: 'none', x: 1.24, y: 1.62, z: 1.36, scale: 0.46, seed: 196, weathering: 0.22, name: '贩卖机顶钻出蕨叶',
}));

// [v3.3 公共资产还原] 临街路缘镀锌垃圾桶（平放南侧平整沥青，ry=Math.PI 向西开盖，闭合与开盖终态均与路缘石/路桩/旧车保持安全净空）
HKProps.buildUtilityBins(streetObjects, {
  variant: 'trashBin', x: -2.05, y: 0.055, z: 3.66, ry: Math.PI,
  seed: 133, weathering: 0.72, name: '临街镀锌垃圾桶',
});
// [v3.2 公共资产还原] みずき商店东外立面：昭和落水管 / 壁挂电表箱 / 三角支架空调外机
HKProps.buildWallUtilities(streetObjects, {
  variant: 'drainPipeSet', x: 1.47, y: 0.33, z: -5.95, ry: Math.PI / 2,
  seed: 134, weathering: 0.75, name: '商店东墙落水管',
});
HKProps.buildPipesAndValves(streetObjects, {
  variant: 'wallMeterBox', x: 1.47, y: 1.62, z: -5.45, ry: Math.PI / 2,
  seed: 135, weathering: 0.72, name: '商店东墙电表箱',
});
HKProps.buildAcOutdoorUnit(streetObjects, {
  variant: 'wallBracket', x: 1.47, y: 2.35, z: -4.95, ry: Math.PI / 2,
  seed: 136, weathering: 0.78, name: '商店东墙空调外机',
});

// [1区高精重构] 被藤蔓吞没的昭和街角报刊亭（真中空橱窗 + 印刷报刊 + 顶棚青苔与高精粉花垂藤）
zone01Adopt(streetObjects, HKProps.buildNewsKiosk(streetObjects, {
  variant: 'standard', overgrown: true, x: -5.68, y: 0.155, z: 2.08, ry: 0.115,
  seed: 111, weathering: 0.62, name: '被藤蔓吞没的报刊亭',
}));

// [1区高精重构] 半埋昭和废土废弃旧车（悬架塌陷、爆胎外八、缺胎垫砖及大灯/引擎盖交互均由资产库原生拥有并自动同步）
zone01Adopt(streetObjects, HKProps.buildVintageCar(streetObjects, {
  variant: 'sedanWasteland',
  x: -4.42, y: 0.055, z: 4.98, rx: 0, ry: 0.226, rz: 0,
  seed: 104, weathering: 0.88, name: '半埋旧汽车',
}));
// [Batch 3] 旧散落轮胎：显式 YXZ 欧拉顺序 + Box3 世界中心精确对齐（抵消非零局部原点偏移，上下胎仅保留 4cm 自然错位无悬空）
const tireA = zone01Adopt(streetObjects, HKProps.buildDebrisScatter(streetObjects, {
  variant: 'tire', x: -6.58, y: 0.055, z: 6.08,
  seed: 158, weathering: 0.76, name: '街角旧轮胎 A',
}));
const tireB = zone01Adopt(streetObjects, HKProps.buildDebrisScatter(streetObjects, {
  variant: 'tire', x: -6.58, y: 0.055, z: 6.08,
  seed: 159, weathering: 0.78, name: '街角旧轮胎 B',
}));
{
  const rootA = tireA && tireA.root ? tireA.root : tireA;
  const rootB = tireB && tireB.root ? tireB.root : tireB;
  const STREET_Y = 0.055;
  if (rootA) {
    rootA.rotation.order = 'YXZ';
    rootA.rotation.set(Math.PI * 0.5, 0.28, 0);
    rootA.updateMatrixWorld(true);
    const boxA = new T.Box3().setFromObject(rootA);
    if (Number.isFinite(boxA.min.y)) rootA.position.y += (STREET_Y - boxA.min.y);
    rootA.updateMatrixWorld(true);
  }
  if (rootA && rootB) {
    const boxA = new T.Box3().setFromObject(rootA);
    const cA = new T.Vector3(); boxA.getCenter(cA);
    rootB.rotation.order = 'YXZ';
    rootB.rotation.set(Math.PI * 0.5, 1.08, 0);
    rootB.updateMatrixWorld(true);
    const boxB = new T.Box3().setFromObject(rootB);
    const cB = new T.Vector3(); boxB.getCenter(cB);
    if (Number.isFinite(cA.x) && Number.isFinite(cB.x)) {
      rootB.position.x += (cA.x - cB.x) + 0.04;
      rootB.position.z += (cA.z - cB.z) - 0.03;
    }
    if (Number.isFinite(boxB.min.y) && Number.isFinite(boxA.max.y)) {
      rootB.position.y += (boxA.max.y - boxB.min.y);
    }
    rootB.updateMatrixWorld(true);
  }
}

// [1区全量还原] 暖红色复古旧自行车移回人行道边缘
zone01Adopt(streetObjects, HKProps.buildBicycle(streetObjects, {
  x: 2.90, y: 0.14, z: -1.24, ry: 0.16, variant: 'roadClassic', seed: 114, weathering: 0.50, name: '旧自行车',
}));

// [HKProps v3.0] 公交站牌（damageMode: leaning，与 #6 站牌 headDamage 样式去重）
zone01Adopt(streetObjects, HKProps.buildStreetPost(streetObjects, {
  x: 7.36, y: 0.122, z: -0.88, rx: 0.012, ry: Math.PI * 0.5 + 0.12, rz: -0.04,
  variant: 'busStop', damageMode: 'leaning', seed: 108, weathering: 0.65, name: '公交站牌',
}));

// [Batch 3] 歪斜街角交通信号灯（电子状态机与点击交互由 HKProps.buildTrafficSignal 原生拥有；暴露 wireAnchors 供主街电线锚点接驳）
const z01TrafficSignal = zone01Adopt(streetObjects, HKProps.buildTrafficSignal(streetObjects, {
  x: 7.32, y: 0.07, z: 1.55, ry: 0, variant: 'standard',
  seed: 113, weathering: 0.72, name: '街角歪斜交通信号灯',
}));

// [HKProps v3.0] 倾斜街角路灯（damageMode: leaning T2 镇流器老化偶发眨眼；与 #6 路灯 headDamage / bentNeck 严格去重！）
zone01Adopt(streetObjects, HKProps.buildStreetPost(streetObjects, {
  x: -6.53, y: 0.11, z: 3.12, ry: -0.32,
  variant: 'streetLamp', damageMode: 'leaning', seed: 112, weathering: 0.65, name: '倾倒路灯',
}));

// [约束求解零穿模贴地] 倒地道具采用 YXZ 欧拉序平躺 + 世界 Box3 底面贴合路面 y=0.055（误差 <= 0.5cm）
function zone01LayFlatOnRoad(built, pitch, yaw, roadY = 0.055) {
  const r = built && built.root ? built.root : built;
  if (!r) return built;
  r.rotation.order = 'YXZ';
  r.rotation.set(pitch, yaw, 0);
  r.updateMatrixWorld(true);
  const b = new T.Box3().setFromObject(r);
  if (Number.isFinite(b.min.y)) {
    r.position.y += (roadY - b.min.y);
    r.updateMatrixWorld(true);
  }
  return built;
}
// 站立昭和纯喫茶霓虹招牌（归属东侧咖啡馆侧人行道/路缘，彻底移出机动车道，损坏态点击闪烁后熄灭）
zone01Adopt(streetObjects, HKProps.buildRetroSignboard(streetObjects, {
  variant: 'kissaNeon', x: 7.35, y: 0.055, z: 0.25, ry: -Math.PI * 0.5, rz: 0.015, scale: 0.92,
  seed: 121, weathering: 0.78, name: '纯喫茶霓虹招牌',
}));
// 报废倒地川祭海报掲示板（与纯喫茶招牌形成一立一倒构图，pitch=-1.515 四象限贴地误差 <= 1.5cm，东移避让断桥柱墩）
zone01LayFlatOnRoad(zone01Adopt(streetObjects, HKProps.buildRetroSignboard(streetObjects, {
  variant: 'kawamatsuriPoster', x: 5.05, y: 0.15, z: -4.55,
  seed: 122, weathering: 0.78, name: '折倒的立柱广告牌',
})), -1.515, -0.18, 0.055);
// 施工警示路障（四脚黑胶垫 0.0cm 实贴沥青路面 y=0.055，彻底消除侧倒 A 字架横板悬空阴影断层）
zone01Adopt(streetObjects, HKProps.buildRailAndWorkYard(streetObjects, {
  variant: 'workBarrier', x: 6.52, y: 0.055, z: 4.44, ry: -0.22,
  seed: 123, weathering: 0.68, name: '施工路障',
}));

// [1区高精合并] 4 根路边警示防撞柱（1~3 号平落沥青 y=0.055，4 号移至东侧花坛南侧人行道砖面 y=0.173，与花坛净距 >0.40m 零穿模零悬空）
for (const [bi, [x, y, z]] of [[-1.58, 0.055, 3.35], [1.02, 0.055, 3.35], [6.79, 0.055, -3.52], [2.78, 0.173, -4.55]].entries()) {
  zone01Adopt(streetObjects, HKProps.buildStreetLandmarks(streetObjects, {
    variant: 'roadBollard', x, y, z,
    seed: 190 + bi, weathering: 0.62, name: `路边警示柱 ${bi + 1}`,
  }));
}

// The banyan is built from swept branches and layered, individually shaded leaves.
// (Shared vegetation container / leaf materials / foliageBuffer helpers come from core/engine/scene_helpers.js)
const trunk=[
  [-2.97,.31,-3.17],[-2.64,1.45,-3.48],[-2.89,2.91,-3.12],[-2.62,4.15,-2.96],
  [-2.79,5.46,-3.04],[-2.68,6.36,-2.74],[-2.67,7.44,-2.82],[-2.35,8.55,-2.82],[-2.73,9.77,-3.17],
];
const trunkR=[1.02,.78,.67,.60,.56,.57,.57,.45,.15];
taper(vegetation,M.root,trunk,trunkR,{steps:66,sides:25,rugged:.148});
const trunkPath=new T.CatmullRomCurve3(trunk.map(p=>V(...p)));
for(let i=0;i<18;i++) {
  const start=range(0,.13), finish=range(.69,1), phase=i*TAU/18+range(-.07,.07);
  const ridge=[], widths=[];
  for(let j=0;j<17;j++) {
    const u=mix(start,finish,j/16), idx=Math.min(trunkR.length-2,Math.floor(u*(trunkR.length-1)));
    const r=mix(trunkR[idx],trunkR[idx+1],u*(trunkR.length-1)-idx);
    const center=trunkPath.getPoint(u);
    const angle=phase+u*.5+Math.sin(u*7+phase)*.13;
    const detail=r*(.938+.067*Math.sin(phase*3+u*8)+range(-.017,.026));
    ridge.push([center.x+Math.cos(angle)*detail,center.y,center.z+Math.sin(angle)*detail]);
    widths.push((.021+Math.sin(Math.PI*j/16)*range(.014,.062))*(1-.38*u));
  }
  taper(vegetation,i%4===2?M.rootDark:M.barkLight,ridge,widths,{steps:34,sides:6,rugged:.08});
}
const branches=[
  {p:[[-1.86,.28,-2.31],[-1.64,1.46,-2.72],[-1.46,2.45,-2.88],[-1.79,3.92,-2.54],[-2.45,5.22,-2.93]],r:[.35,.28,.30,.26,.12]},
  {p:[[-3.67,.31,-3.97],[-3.50,2.69,-3.46],[-3.29,4.08,-3.51],[-2.80,5.69,-3.13]],r:[.35,.32,.24,.109]},
  {p:[[-2.65,6.71,-2.81],[-3.28,7.86,-2.27],[-3.97,8.57,-1.66],[-4.92,9.12,-.62],[-5.91,9.49,-.73]],r:[.51,.43,.332,.219,.044]},
  {p:[[-2.41,7.61,-2.96],[-1.62,8.50,-2.8],[-.51,8.93,-2.29],[.89,9.08,-1.34],[1.67,9.22,-.58]],r:[.44,.383,.267,.177,.035]},
  {p:[[-2.60,8.11,-2.98],[-2.15,8.99,-3.86],[-1.44,9.71,-4.58],[-.35,10.11,-5.08],[.52,10.54,-5.22]],r:[.41,.319,.23,.143,.034]},
  {p:[[-2.65,8.09,-3.04],[-3.71,8.75,-3.83],[-4.95,9.18,-4.66],[-6.33,9.22,-5.01]],r:[.416,.337,.207,.05]},
  {p:[[-2.39,8.67,-2.85],[-2.91,9.73,-2.36],[-2.71,10.39,-1.87],[-1.97,10.93,-1.74]],r:[.312,.236,.179,.041]},
  {p:[[-2.6,8.90,-3.13],[-3.21,9.88,-3.73],[-3.55,10.35,-4.70],[-4.03,10.79,-5.18]],r:[.32,.227,.15,.04]},
  {p:[[-4.01,8.57,-1.66],[-3.91,9.19,-.74],[-3.43,9.63,.13],[-2.87,9.66,1.07]],r:[.25,.209,.145,.032]},
  {p:[[-.49,8.92,-2.30],[-.21,9.75,-2.63],[.61,10.33,-2.91],[1.44,10.29,-3.15]],r:[.234,.192,.125,.03]},
  {p:[[-1.17,8.75,-2.66],[-.74,8.87,-3.88],[-.17,9.37,-4.04],[1.23,9.38,-4.23]],r:[.207,.189,.108,.028]},
  {p:[[-3.71,8.75,-3.83],[-4.35,9.28,-3.22],[-5.41,9.67,-2.93],[-6.28,9.85,-2.35]],r:[.25,.194,.119,.029]},
  {p:[[-.48,8.99,-2.28],[.30,8.99,-.61],[.14,9.17,.41],[-.38,9.61,.95]],r:[.208,.161,.112,.029]},
];
for(const limb of branches) taper(vegetation,M.root,limb.p,limb.r,{sides:13,rugged:.125});

const roots = [
  [[-2.94,.82,-2.76],[-3.75,.40,-1.89],[-4.06,.32,-.91],[-4.92,.28,-.48],[-5.75,.25,-.5]],
  [[-2.42,.73,-2.83],[-1.25,.46,-1.91],[-.66,.33,-1.53],[.52,.34,-1.55],[1.63,.19,-1.37],[2.57,.15,-1.47]],
  [[-2.52,.82,-3.65],[-1.46,.45,-4.48],[-.54,.33,-4.94],[.64,.32,-6.01],[1.29,.21,-6.79]],
  [[-3.43,.69,-3.26],[-4.43,.35,-3.66],[-5.16,.31,-4.57],[-6.16,.23,-4.66],[-7.14,.004,-4.02],[-7.27,-.77,-3.84]],
  [[-1.97,.53,-2.41],[-1.37,.42,-1.57],[-1.17,.38,-.84],[-.11,.355,-.46],[.81,.34,.18],[1.53,.21,1.29]],
  [[-3.48,.49,-2.49],[-4.08,.35,-1.42],[-4.83,.37,-.64],[-5.09,.32,.7],[-5.85,.18,1.91]],
];
for(const points of roots) {
  const radii = points.map((point,i)=>mix(.35,.014,i/(points.length-1))*(i%4?.68:1));
  taper(vegetation,M.root,points,radii,{sides:11});
}

const crownBuffer=foliageBuffer();
const crownCore=foliageBuffer();
const crownPositions=[
  [-5.63,9.44,-4.79,1.42,.78,1.13,1],[-4.88,9.91,-3.92,1.36,.88,1.09,2],
  [-6.06,9.71,-2.96,1.19,.74,1.05,2],[-5.82,9.54,-.99,1.39,.72,1.07,3],
  [-4.55,9.80,-.69,1.33,.69,1.12,4],[-3.39,9.87,.48,1.30,.67,1.15,4],
  [-1.91,10.30,.07,1.28,.82,1.13,3],[-.51,9.52,.50,1.16,.67,1.22,4],
  [.86,9.36,-.61,1.27,.79,1.23,3],[1.65,9.64,-1.99,.99,.66,1.14,4],
  [1.09,10.51,-3.35,1.20,.73,1.02,3],[-.18,10.57,-2.43,1.16,.85,1.14,4],
  [-2.01,10.99,-1.90,1.51,.94,1.24,3],[-3.49,10.71,-2.49,1.51,.90,1.31,3],
  [-4.19,10.67,-4.58,1.42,.70,1.10,4],[-3.33,10.53,-5.62,1.42,.75,1.11,3],
  [-1.74,10.79,-5.37,1.26,.81,1.30,4],[-.26,10.60,-5.22,1.28,.67,1.14,3],
  [.62,9.63,-5.44,1.25,.68,1.18,2],[-4.88,8.84,-2.33,1.33,.58,1.03,1],
  [-2.66,9.23,-4.82,1.26,.64,1.03,1],[-1.06,9.23,-3.22,1.23,.62,.96,2],
];
const crownSource=new T.IcosahedronGeometry(1,1).attributes.position;
for (const [x,y,z,rx,ry,rz,shade] of crownPositions) {
  const center=V(x,y,z);
  const phase=range(0,TAU);
  for(let lobe=0;lobe<7;lobe++) {
    const angle=lobe*TAU/6+phase, extent=lobe===6?.09:range(.36,.77);
    const core=V(x+Math.cos(angle)*rx*extent,y+range(-.21,.18),z+Math.sin(angle)*rz*extent);
    const dw=rx*range(.35,.59), dh=ry*range(.51,.80), dd=rz*range(.36,.59);
    const tilt=range(0,TAU);
    for(let i=0;i<crownSource.count;i+=3) {
      const points=[];
      let normalHeight=0;
      for(let j=0;j<3;j++) {
        const unit=V(crownSource.getX(i+j),crownSource.getY(i+j),crownSource.getZ(i+j));
        normalHeight+=unit.y/3;
        const deformation=1+.095*Math.sin(unit.x*7+unit.z*4+tilt)*Math.cos(unit.y*5+tilt);
        points.push(V(core.x+dw*unit.x*deformation,core.y+dh*unit.y*deformation,core.z+dd*unit.z*deformation));
      }
      const color=greens[clamp(shade+(normalHeight>.29?1:normalHeight<-.42?-2:-1),0,6)];
      triangle(crownCore,...points,color,range(.94,1.02));
    }
    // 内核球簇由 IcosahedronGeometry(1,3) 降为 (1,1)，单瓣面数大幅减少。
    // 按当前 Three.js 的细分数消耗差（旧 320 三角 → 新 80 三角）补齐 240 次随机消耗，
    // 确保后续全局程序化落位与旧版完全一致（零连带偏移）。
    for(let k=0;k<240;k++) random();
    const makeCrownLeaf=(i)=>{
      const vertical=range(-.95,1), a=range(0,TAU), outward=Math.sqrt(1-vertical**2);
      const radial=V(Math.cos(a)*outward,vertical,Math.sin(a)*outward);
      const bend=range(.90,1.27);
      const base=V(core.x+radial.x*dw*bend,core.y+radial.y*dh*bend,core.z+radial.z*dd*bend);
      const direction=V(Math.cos(a+range(-1.05,1.05)),range(-.42,.42),Math.sin(a+range(-1.05,1.05))).normalize();
      const face=radial.clone().lerp(UP,.45).add(V(range(-.17,.17),0,range(-.17,.17))).normalize();
      const size=range(.128,.32)*1.14*(i%8?.94:1.30);
      const tip=base.clone().addScaledVector(direction,size);
      const hue=clamp(shade + (vertical>.37?1:vertical<-.48?-2:0) + (i%7===0?1:0),0,6);
      return {base,tip,width:size*range(.43,.71),color:greens[hue].clone().multiplyScalar(range(.88,1.11)),face};
    };
    for(let i=0;i<58;i++) {
      const l=makeCrownLeaf(i);
      leaf(crownBuffer,l.base,l.tip,l.width,l.color,l.face,'round');
    }
    // 保留被裁掉的 32 片外叶的随机消耗（每叶 11 次，同样零连带偏移，且不生成多余几何）。
    for(let k=0;k<352;k++) random();
  }
  for(let i=0;i<27;i++) {
    const a=range(0,TAU), base=V(x+Math.cos(a)*rx*.85,y-ry*.60+range(-.16,.09),z+Math.sin(a)*rz*.84);
    const tip=base.clone().add(V(Math.cos(a)*range(.18,.53),range(-.34,.01),Math.sin(a)*range(.20,.45)));
    leaf(crownBuffer,base,tip,range(.13,.23),greens[clamp(shade-1,0,5)],V(Math.cos(a),.4,Math.sin(a)),'round');
  }
}
// 内核球簇不投射密闭死影，由 8,932 片独立外层叶片 (crownBuffer) + 枝干 + 气根投射真实树叶斑驳缝隙阴影（木漏れ日）
flushLeaves(crownCore,canopyM,vegetation,false);
flushLeaves(crownBuffer,crownM);

const aerialData=[
  [-.30,9.01,-1.95,[-.17,-8.66,.44],.134],
  [.96,9.02,-1.13,[.21,-6.37,.29],.095],
  [-.77,9.10,-.39,[-.09,-6.52,.17],.084],
  [-.94,9.09,-.14,[.27,-8.77,.68],.145],
  [-3.49,9.30,-.74,[.74,-6.68,1.09],.109],
  [-4.99,9.11,-.81,[.18,-8.73,1.82],.156],
  [-5.67,9.31,-1.05,[-.16,-6.63,1.95],.090],
  [-5.36,9.00,-4.41,[-.29,-8.68,-.11],.128],
  [-4.77,9.23,-5.1,[-.94,-6.46,-1.01],.079],
  [-1.03,9.68,-4.47,[-.37,-6.91,-.21],.104],
  [.51,8.99,-1.38,[.63,-7.81,.34],.067],
];
for(const [x,y,z,offset,width] of aerialData) {
  const [ex,ey,ez]=offset;
  const points=[[x,y+.22,z],[x+ex*.12,y+ey*.25,z+ez*.19],[x+ex*.43+.20,y+ey*.53,z+ez*.49],[x+ex*.73-.20,y+ey*.79,z+ez*.75],[x+ex,y+ey,z+ez]];
  taper(vegetation,M.root,points,[width*.69,width,width*.85,width*.63,width*.38],{sides:9,steps:35});
  const companion=points.slice(0,-1).map(([a,b,c])=>[a+.12,b+.08,c-.093]);
  taper(vegetation,M.barkLight,companion,[width*.35,width*.40,width*.26,.014],{sides:6});
  if(width>.103) {
    const stemPath=new T.CatmullRomCurve3(points.map(p=>V(...p)));
    const thread=[];
    for(let j=0;j<30;j++){
      const t=.16+j*.82/29;
      const p=stemPath.getPoint(t);
      const phase=t*TAU*2.2+x;
      const spread=mix(width*.83,width*.61,t);
      thread.push([p.x+Math.cos(phase)*spread,p.y,p.z+Math.sin(phase)*spread]);
    }
    taper(vegetation,M.rootDark,thread,thread.map((p,j)=>mix(width*.38,.012,j/29)),{steps:54,sides:6});
  }
}
for(let i=0;i<25;i++) {
  const [x,y,z]=pick(aerialData);
  const a=x+range(-.38,.42), c=z+range(-.26,.28), drop=range(.44,3.1);
  const g=moving(vegetation,a,y+.27,c);
  taper(g,pick([M.barkLight,M.root]),[[0,0,0],[range(-.10,.11),-drop*.35,.037],[range(-.18,.18),-drop*.70,range(-.115,.11)],[range(-.20,.20),-drop,.04]],[.028,.023,.014,.004],{sides:5,steps:14});
  const phase=range(0,TAU);
  animators.push(t=>{g.rotation.z=.016*Math.sin(t*.77+phase); g.rotation.x=.011*Math.sin(t*.92+phase);});
}

// [1区全量还原 + 射线贴面攀爬] 传入建筑与断桥实体网格，构建期自动贴墙绕窗、翻越立柱/排水管，高空自动去泥土基座
const wallSurfaceTargets = [building, bridge];
for (const v of [
  { variant: 'wallClimber',     x: -5.72, y: 0.34, z: -6.18, ry: Math.PI,        scale: 0.86, seed: 750, weathering: 0.42, soilBase: 'auto', name: '商店北墙攀墙常春藤' },
  { variant: 'wallClimber',     x: -3.45, y: 0.34, z: -6.18, ry: Math.PI,        scale: 1.24, seed: 751, weathering: 0.44, soilBase: 'auto', name: '商店北墙二层常春藤' },
  { variant: 'hangingCurtain',  x: -1.95, y: 4.99, z: -6.18, ry: Math.PI,        scale: 0.92, spanWidth: 1.40, seed: 752, weathering: 0.40, soilBase: 'none', name: '商店屋檐垂挂藤帘' },
  { variant: 'wallClimber',     x: -5.68, y: 0.34, z:  1.30, ry: 0,              scale: 0.92, seed: 753, weathering: 0.36, soilBase: 'auto', name: '商店南墙攀墙藤' },
  { variant: 'hangingCurtain',  x: -4.35, y: 2.99, z:  1.30, ry: 0,              scale: 0.90, seed: 754, weathering: 0.32, soilBase: 'none', name: '商店南墙二层垂藤' },
  { variant: 'wallClimber',     x: -2.72, y: 0.34, z:  1.24, ry: 0,              scale: 0.72, seed: 755, weathering: 0.32, soilBase: 'none', name: '商店门口攀墙藤' },
  { variant: 'wallClimber',     x:  1.55, y: 0.34, z: -5.15, ry: Math.PI / 2,    scale: 0.90, seed: 756, weathering: 0.34, soilBase: 'auto', name: '商店东墙攀墙藤' },
  { variant: 'hangingCurtain',  x:  1.55, y: 4.99, z: -5.60, ry: Math.PI / 2,    scale: 0.92, seed: 757, weathering: 0.34, soilBase: 'none', name: '商店东墙垂挂藤帘' },
  { variant: 'wallClimber',     x: -6.16, y: 0.34, z: -3.15, ry: -Math.PI / 2,   scale: 0.88, seed: 758, weathering: 0.32, soilBase: 'auto', name: '商店西墙攀墙藤' },
  { variant: 'hangingCurtain',  x: -6.16, y: 4.99, z: -1.75, ry: -Math.PI / 2,   scale: 0.88, spanWidth: 1.35, seed: 759, weathering: 0.34, soilBase: 'none', name: '商店西墙垂挂藤帘' },
]) {
  const built = zone01Adopt(vegetation, HKProps.buildWallVinesAndIvy(vegetation, { ...v, surfaceTargets: wallSurfaceTargets }));
  const r = built && built.root ? built.root : built;
  if (r && r.userData) r.userData.hkGroundExempt = { reason: 'wall_mounted', note: '墙面藤蔓资产' };
}

// [1区高精合并] 商店招牌/破窗粉花攀墙藤与断桥垂藤，统一复用 HKProps.buildWallVinesAndIvy('blossomCascade')（全部从一楼墙脚连续攀爬生根）
for (const bv of [
  { variant: 'blossomCascade', x: -5.72, y: 0.36, z: 1.32, points: [[0,0,0],[0.15,0.85,0.03],[-0.08,1.72,0.04],[0.26,2.45,0.03],[0.08,3.45,0.04],[-0.12,4.65,0.04]], width: 0.17, flowerDensity: 0.68, face: [0.12, 0.18, 1], seed: 801, weathering: 0.20, surfaceTargets: wallSurfaceTargets, name: '商店西南角粉花攀墙藤' },
  { variant: 'blossomCascade', x: -5.18, y: 0.36, z: 1.34, points: [[0,0,0],[0.08,0.92,0.03],[0.02,1.98,0.03],[0.48,2.24,0.04],[1.15,2.52,0.04],[1.58,3.20,0.02],[1.24,4.02,0.04]], width: 0.16, flowerDensity: 0.72, face: [0.1, 0.22, 1], seed: 802, weathering: 0.20, surfaceTargets: wallSurfaceTargets, name: '招牌与二楼窗框粉花藤' },
  { variant: 'blossomCascade', x: -3.72, y: 0.36, z: 1.30, points: [[0,0,0],[0.08,0.68,0.02],[-0.04,1.42,0.03],[0.10,2.24,0.02],[0.02,3.12,0.03]], width: 0.15, flowerDensity: 0.64, face: [0.12, 0.20, 1], seed: 803, weathering: 0.22, surfaceTargets: wallSurfaceTargets, name: '商店正门立柱粉花藤' },
  { variant: 'blossomCascade', x: -6.18, y: 0.36, z: 0.92, points: [[0,0,0],[-0.02,0.95,-0.08],[-0.03,2.05,-0.22],[-0.05,3.18,-0.12],[-0.04,4.32,-0.34],[-0.06,5.42,-0.18]], width: 0.17, flowerDensity: 0.48, face: [-1, 0.18, 0.12], seed: 804, weathering: 0.26, surfaceTargets: wallSurfaceTargets, name: '西立面破窗粉花攀藤' },
  { variant: 'blossomCascade', x:  3.62, y: 4.38, z: -4.12, points: [[0,0,0],[0.24,-0.32,0.08],[0.14,-0.88,0.12],[0.34,-1.48,0.09],[0.22,-2.05,0.12]], width: 0.16, flowerDensity: 0.42, face: [0.12, 0.20, 1], seed: 805, weathering: 0.28, name: '断桥南侧悬垂粉花藤' },
  { variant: 'blossomCascade', x:  5.25, y: 4.38, z: -4.22, points: [[0,0,0],[0.18,-0.25,0.06],[0.32,-0.75,0.10],[0.24,-1.35,0.08]], width: 0.15, flowerDensity: 0.40, face: [0.65, 0.22, 0.65], seed: 806, weathering: 0.28, name: '断桥断口垂藤' },
]) {
  zone01Adopt(vegetation, HKProps.buildWallVinesAndIvy(vegetation, bv));
}

// 屋顶女儿墙藤蔓根部腐殖土垫
const rootAnchor = group(vegetation, -0.26, 7.44, -6.12);
cobble(rootAnchor, 0, 0, 0, 0.28, M.earth, 0.35, true);
cobble(rootAnchor, 0.16, 0.02, -0.04, 0.18, M.earth, 0.38, true);

for (const f of [
  // moss（硬质铺装/岸石统一 soilMode: 'none'，消除黑泥饼）
  { variant: 'moss', soilMode: 'none', x: -0.48, y: 0.055, z: 2.72, ry: 0.40, scale: 0.62, seed: 710, weathering: 0.32, name: '街边青苔 A' },
  { variant: 'moss', soilMode: 'none', x:  1.34, y: 0.055, z: 4.36, ry: 1.20, scale: 0.60, seed: 711, weathering: 0.30, name: '水坑西缘青苔' },
  { variant: 'moss', soilMode: 'none', x:  5.36, y: 0.055, z: 4.85, ry: 2.10, scale: 0.60, seed: 712, weathering: 0.32, name: '水坑东缘青苔' },
  { variant: 'moss', soilMode: 'none', x:  3.60, y: 0.055, z: 6.68, ry: 0.85, scale: 0.58, seed: 735, weathering: 0.30, name: '水坑南缘青苔' },
  { variant: 'moss', soilMode: 'none', x: -2.80, y: 2.690, z: -1.03, ry: 0.30, scale: 0.54, seed: 713, weathering: 0.34, name: '二楼墙根青苔' },
  { variant: 'moss', soilMode: 'none', x: -2.52, y: 5.020, z: -3.52, ry: 1.50, scale: 0.56, seed: 714, weathering: 0.34, name: '阁楼墙根青苔' },
  { variant: 'moss', soilMode: 'none', x: -2.20, y: 7.370, z: -5.60, ry: 0.70, scale: 0.50, seed: 715, weathering: 0.36, name: '屋顶女儿墙青苔' },
  { variant: 'moss', soilMode: 'none', x:  3.20, y: 4.440, z: -4.70, ry: 0.40, scale: 0.58, seed: 736, weathering: 0.32, name: '断桥桥面青苔' },
  // fern
  { variant: 'fern', soilMode: 'none', x: -5.55, y: 2.690, z: -5.50, ry: 0.60, scale: 0.64, seed: 716, weathering: 0.30, name: '二楼角落蕨类' },
  { variant: 'fern', soilMode: 'none', x: -4.88, y: 0.350, z: -1.25, ry: 1.70, scale: 0.60, seed: 717, weathering: 0.30, name: '一楼西墙蕨类' },
  { variant: 'fern', soilMode: 'none', x:  0.86, y: 0.350, z: -4.72, ry: 2.40, scale: 0.56, seed: 718, weathering: 0.32, name: '一楼东角蕨类' },
  { variant: 'fern', soilMode: 'none', x: -5.35, y: 5.020, z: -3.65, ry: 0.90, scale: 0.60, seed: 719, weathering: 0.32, name: '阁楼蕨类' },
  { variant: 'fern', soilMode: 'none', x: -6.45, y: 0.055, z: -1.55, ry: 2.00, scale: 0.66, seed: 720, weathering: 0.32, name: '西侧街角蕨类' },
  { variant: 'fern', soilMode: 'none', x:  2.95, y: 0.020, z: -5.95, ry: 0.50, scale: 0.62, seed: 721, weathering: 0.32, name: '商店东侧蕨类' },
  { variant: 'fern', soilMode: 'none', x: -5.10, y: 5.020, z: -5.52, ry: 1.30, scale: 0.52, seed: 722, weathering: 0.34, name: '阁楼书架旁蕨类' },
  // grassTuft
  { variant: 'grassTuft', soilMode: 'none', x: -6.75, y: 0.055, z:  5.72, ry: 0.40, scale: 0.62, seed: 723, weathering: 0.32, name: '路缘野草丛 A' },
  { variant: 'grassTuft', soilMode: 'none', x:  5.64, y: 0.055, z:  6.44, ry: 1.80, scale: 0.58, seed: 724, weathering: 0.32, name: '路缘野草丛 B' },
  { variant: 'grassTuft', soilMode: 'none', x:  1.34, y: 0.055, z:  4.34, ry: 2.60, scale: 0.56, seed: 725, weathering: 0.30, name: '水坑边野草丛' },
  { variant: 'grassTuft', soilMode: 'none', x: -6.55, y: 0.020, z: -6.42, ry: 0.90, scale: 0.60, seed: 726, weathering: 0.34, name: '西北角野草丛' },
  { variant: 'grassTuft', soilMode: 'none', x:  6.48, y: 0.055, z: -1.86, ry: 1.10, scale: 0.58, seed: 727, weathering: 0.32, name: '东侧路缘野草丛' },
  { variant: 'grassTuft', soilMode: 'none', x: -3.85, y: 5.020, z: -5.42, ry: 2.20, scale: 0.54, seed: 728, weathering: 0.32, name: '阁楼窗边野草丛' },
  { variant: 'grassTuft', soilMode: 'none', x:  4.35, y: 4.440, z: -4.22, ry: 0.75, scale: 0.50, seed: 737, weathering: 0.30, name: '断桥桥面野草' },
  // dandelion
  { variant: 'dandelion', soilMode: 'none', x: -6.82, y: 0.055, z:  5.96, ry: 0.60, scale: 0.54, seed: 729, weathering: 0.30, name: '街角蒲公英 A' },
  { variant: 'dandelion', soilMode: 'none', x:  5.18, y: 0.055, z:  3.96, ry: 1.40, scale: 0.52, seed: 730, weathering: 0.30, name: '水坑边蒲公英' },
  { variant: 'dandelion', soilMode: 'none', x: -4.65, y: 5.020, z: -1.35, ry: 2.50, scale: 0.48, seed: 731, weathering: 0.30, name: '阁楼蒲公英' },
  // wildShrub
  { variant: 'wildShrub', soilMode: 'moss', x: -6.48, y: 0.020, z: -6.36, ry: 0.30, scale: 0.58, seed: 732, weathering: 0.34, name: '西北角野灌木' },
  { variant: 'wildShrub', soilMode: 'moss', x:  5.65, y: 0.055, z: -6.68, ry: 1.70, scale: 0.52, seed: 733, weathering: 0.36, name: '东北角野灌木' },
  { variant: 'wildShrub', soilMode: 'moss', x: -6.62, y: 0.055, z:  5.36, ry: 2.30, scale: 0.56, seed: 734, weathering: 0.36, name: '西南角野灌木' },
]) {
  zone01Adopt(vegetation, HKProps.buildGroundFlora(vegetation, f));
}

// [1区高精合并] 昭和野花草丛与饱满蕨簇（硬质地面 soilMode: 'none'，全面避让防撞柱与路障）
for (const wf of [
  { variant: 'fern', soilMode: 'none', x: -2.28, y: 0.16, z: 2.86, scale: 0.62, seed: 820, weathering: 0.22, name: '台阶东侧饱满蕨簇' },
  { variant: 'fern', soilMode: 'none', x: -4.45, y: 0.16, z: 2.75, scale: 0.62, seed: 821, weathering: 0.22, name: '台阶西侧饱满蕨簇' },
  { variant: 'fern', soilMode: 'none', x:  0.62, y: 0.15, z: 2.12, scale: 0.56, seed: 822, weathering: 0.24, name: '贩卖机前蕨簇' },
  { variant: 'fern', soilMode: 'none', x:  2.72, y: 0.12, z: 2.25, scale: 0.64, seed: 823, weathering: 0.22, name: '裂隙水沟边蕨簇' },
  { variant: 'fern', soilMode: 'none', x:  1.15, y: 0.06, z: 5.15, scale: 0.62, seed: 824, weathering: 0.22, name: '水坑西岸蕨簇' },
  { variant: 'fern', soilMode: 'none', x:  5.45, y: 0.06, z: 5.78, scale: 0.58, seed: 825, weathering: 0.24, name: '水坑东岸蕨簇' },
  { variant: 'fern', soilMode: 'none', x:  2.65, y: 0.12, z: -2.60, scale: 0.60, seed: 826, weathering: 0.24, name: '东侧人行道蕨簇' },
  { variant: 'fern', soilMode: 'none', x: -3.20, y: 2.69, z: 0.85, scale: 0.54, seed: 827, weathering: 0.26, name: '二楼断板蕨簇' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'daisy', x: -2.72, y: 0.15, z: 3.16, size: 0.42, seed: 830, weathering: 0.20, name: '街角白雏菊 A' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'daisy', x:  1.72, y: 0.06, z: 3.68, size: 0.42, seed: 831, weathering: 0.20, name: '水坑北岸白雏菊' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'daisy', x:  5.08, y: 0.06, z: 6.18, size: 0.40, seed: 832, weathering: 0.22, name: '水坑东南白雏菊' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'pink',  x: -0.78, y: 0.16, z: 3.14, size: 0.40, seed: 833, weathering: 0.20, name: '花坛前粉野花' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'pink',  x:  2.35, y: 0.06, z: 6.72, size: 0.42, seed: 834, weathering: 0.20, name: '水坑南岸粉野花' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'pink',  x:  2.95, y: 0.14, z: -0.45, size: 0.38, seed: 835, weathering: 0.22, name: '自行车旁粉野花' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'gold',  x: -5.35, y: 0.14, z: 3.15, size: 0.40, seed: 836, weathering: 0.22, name: '报刊亭前金黄野花' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'gold',  x:  3.95, y: 0.06, z: 3.30, size: 0.40, seed: 837, weathering: 0.22, name: '水坑东北金黄野花' },
  { variant: 'wildflowerMeadow', soilMode: 'none', palette: 'gold',  x:  4.52, y: 4.44, z: -4.95, size: 0.36, seed: 838, weathering: 0.24, name: '断桥桥面金黄野花' },
]) {
  zone01Adopt(vegetation, HKProps.buildGroundFlora(vegetation, wf));
}

// [1区高精合并] 东南主路水坑 3D 杯状睡莲叶簇与贴岸浅水芦苇丛（水坑中央留白给锦鲤与睡莲）
for (const aq of [
  { variant: 'lilyPadCluster', x: 1.52, y: -0.102, z: 4.66, padRadius: 0.21, count: 4, seed: 850, weathering: 0.20, name: '水坑西侧睡莲簇' },
  { variant: 'lilyPadCluster', x: 4.78, y: -0.102, z: 5.68, padRadius: 0.22, count: 4, seed: 851, weathering: 0.20, name: '水坑东侧睡莲簇' },
  { variant: 'lilyPadCluster', x: 3.84, y: -0.102, z: 6.14, padRadius: 0.18, count: 3, seed: 852, weathering: 0.22, name: '水坑南侧睡莲簇' },
  { variant: 'reedClump',      x: 1.48, y: -0.14,  z: 4.35, scale: 0.30, seed: 855, weathering: 0.24, name: '水坑浅水芦苇 A' },
  { variant: 'reedClump',      x: 2.38, y: -0.14,  z: 3.55, scale: 0.28, seed: 856, weathering: 0.24, name: '水坑浅水芦苇 B' },
  { variant: 'reedClump',      x: 4.82, y: -0.14,  z: 4.18, scale: 0.32, seed: 857, weathering: 0.26, name: '水坑浅水芦苇 C' },
  { variant: 'reedClump',      x: 5.10, y: -0.14,  z: 5.36, scale: 0.28, seed: 858, weathering: 0.24, name: '水坑浅水芦苇 D' },
  { variant: 'reedClump',      x: 3.68, y: -0.14,  z: 6.46, scale: 0.30, seed: 859, weathering: 0.26, name: '水坑浅水芦苇 E' },
]) {
  zone01Adopt(vegetation, HKProps.buildRiverbankProps(vegetation, aq));
}
for (const r of [
  { variant: 'mossBoulder', x: -6.78, y: 0.055, z:  2.70, ry: 0.35, scale: 0.46, seed: 770, weathering: 0.78, name: '街角苔石 A' },
  { variant: 'mossBoulder', x:  6.55, y: 0.055, z:  0.42, ry: 1.25, scale: 0.42, seed: 771, weathering: 0.78, name: '街角苔石 B' },
  { variant: 'rubbleStone', x:  3.35, y: 0.020, z: -4.94, ry: 0.80, scale: 0.42, seed: 772, weathering: 0.82, name: '商店东侧碎落石' },
  { variant: 'rubbleStone', x: -1.47, y: 0.020, z: -6.68, ry: 2.10, scale: 0.38, seed: 773, weathering: 0.82, name: '北墙根碎落石' },
  { variant: 'rubbleStone', x: -5.18, y: 0.350, z: -0.79, ry: 1.50, scale: 0.32, seed: 774, weathering: 0.82, name: '一楼室内碎落石' },
  { variant: 'rubbleStone', x:  1.20, y: 0.350, z: -1.84, ry: 0.40, scale: 0.30, seed: 775, weathering: 0.82, name: '一楼楼梯下碎落石' },
  { variant: 'landslideRock', x: 6.68, y: 0.055, z: -4.85, ry: 0.60, scale: 0.38, seed: 776, weathering: 0.84, name: '东北角落石' },
  { variant: 'mossBoulder', x: 6.62, y: 0.055, z:  3.68, ry: 2.40, scale: 0.40, seed: 777, weathering: 0.78, name: '东侧路缘苔石' },
]) {
  zone01Adopt(vegetation, HKProps.buildLandscapeRocks(vegetation, r));
}

// [v72] 仅保留真正位于外露地质切面的垂根，清除已接南侧人行道(z=7.2)与东侧马路(x=7.2)内部的旧垂根
for(const [x,z,angle] of [
  [7.19,-4.33,Math.PI/2],
  [-7.20,-2.23,-Math.PI/2],[-7.21,4.62,-Math.PI/2],[.24,-7.22,Math.PI],[4.43,-7.19,Math.PI],
]) {
  const g=group(vegetation,x,.054,z);
  g.rotation.y=angle;
  const sideways=range(-.81,.83), drop=range(.57,1.38);
  taper(g,M.root,[[sideways*.52,-.057,-.66],[0,.021,-.111],[sideways*.21,-.13,.031],[sideways*.53,-drop*.58,.065],[sideways,-drop,.056]],[.022,.096,.084,.052,.007],{sides:8});
  for(let i=0;i<2;i++) {
    const sign=i%2?-1:1;
    taper(g,i?M.barkLight:M.rootDark,[[.018,-.13,.035],[sign*.095,-.29,.069],[sign*.17,-drop*.75,.075],[sign*.31,-drop*.89,.108]],[.04,.031,.018,.005],{sides:6});
  }
}
// 地质剖面散落碎石（地形细节，保留）
for(const [x,y,z,scale] of [
  [-4.79,.38,-.35,.37],[-1.85,.37,.64,.42],[.91,.37,-.78,.37],[2.58,.16,-1.01,.35],
  [3.13,.10,1.57,.31],[-4.05,2.70,-.04,.32],[-2.85,2.70,-.54,.28],[-5.42,5.04,.15,.33],
  [-1.11,5.04,-3.85,.33],[4.94,4.42,-4.52,.33],[5.61,.06,-3.91,.23],[-3.21,.068,6.16,.32],
]) {
  for(let i=0;i<6;i++){
    const angle=range(0,TAU), scatter=range(.03,.44);
    const size=scale*range(.21,.66)*(i===0?1.45:1);
    const a=x+Math.cos(angle)*scatter, b=z+Math.sin(angle)*scatter;
    if(!inPolygon(a,b,pondOutline)) cobble(vegetation,a,y,b,size,pick([M.broken,M.slab,M.cold,M.brick]),range(.29,.81));
  }
}

// Thin runnels and the deeper pool share painted refraction and moving caustics.
// 共享 effects 容器与 waterSurface 着色器已抽取至 core/engine/scene_helpers.js（顶部别名复用）

// 主路水坑、室内树下积水与 4 条巡游锦鲤（已移除延伸裂隙水流）
waterSurface(pondOutline, -0.106, 'pond');
waterSurface(indoorWater, 0.371, 'interior');
const pondFishColors = [toon(0xeeb269), toon(0xe5d7a5), toon(0xcd7857), toon(0xdedb9f)];
function spawnPondKoi(i, cx, cz, rx, rz, pace) {
  const g = moving(effects, cx, -0.209, cz);
  ellipsoid(g, pondFishColors[i], 0, 0, 0, 0.148, 0.048, 0.057);
  const finMat = toon(i % 2 ? 0xb69f62 : 0xc08050, { side: T.DoubleSide });
  const tail = group(g, -0.132, 0, 0);
  box(tail, finMat, -0.045, 0, 0, 0.09, 0.075, 0.012);
  let ang = i * 1.59;
  let lastT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - lastT));
    lastT = t;
    ang += dt * pace;
    const nx = cx + Math.cos(ang) * rx;
    const nz = cz + Math.sin(ang) * rz;
    const tx = -Math.sin(ang) * rx * pace;
    const tz =  Math.cos(ang) * rz * pace;
    g.position.set(nx, -0.209 + Math.sin(t * 1.8 + i) * 0.018, nz);
    g.rotation.y = Math.atan2(-tz, tx);
    tail.rotation.y = Math.sin(t * 8.5 + i) * 0.32;
  });
}
spawnPondKoi(0, 3.51, 4.68, 1.13, 0.64,  0.43);
spawnPondKoi(1, 3.37, 5.20, 1.00, 0.66, -0.37);
spawnPondKoi(2, 3.12, 4.83, 0.93, 0.79,  0.50);
spawnPondKoi(3, 3.59, 5.32, 0.79, 0.62, -0.47);

const dropsMaterial=new T.MeshPhongMaterial({color:0xb6e9d7,shininess:95, specular:0xfff1c9,transparent:true,opacity:.64});
for (const [x,top,z,floor,period,offset] of [
  [.43,2.36,-.54,.372,6.0,1.4],
  [5.49,4.104,-4.36,.063,8.2,3.8],
  [-5.04,4.795,1.05,2.68,6.7,5.2],
  [2.92,3.34,1.94,-.106,5.4,2.1],
  [4.12,3.26,1.88,-.106,7.1,4.6],
]) {
  const drop=ellipsoid(effects,dropsMaterial,x,top,z,.024,.045,.024);
  drop.castShadow=false;
  const duration=Math.sqrt((top-floor)/4.8);
  animators.push(t=>{
    const elapsed=(t+offset+duration)%period;
    drop.visible=elapsed<duration;
    drop.position.y=drop.visible?top-elapsed*elapsed*4.8:top;
    drop.scale.y=.028+elapsed*.066;
  });
}

// 复刻原版 hikarizaka-modular 的 5 根丝绸圆台光锥美感（第 5 根收束至东墙 x<=1.28 内，杜绝高架上空悬空光束），
// 并由 HKLightingFX.addCanopyShafts 补齐 uSceneDepth 软深度遮挡、Alpha-Safe 纯加色混合与 ±15° 安全跟随摆动
// 上端抬入浓密树冠内部隐藏光源起点、下端收至近地面柔和消散（杜绝半空截断）。
const lightVolumes=[
  { top:[-3.96,9.15,-.57], low:[-2.49,.42,-2.16], r:[.13,.60], power:.40 },
  { top:[-2.86,9.35,1.13], low:[-1.11,.404,-1.51], r:[.12,.43], power:.32 },
  { top:[-1.92,9.55,1.06], low:[.37,.38,-1.03], r:[.185,.74], power:.42 },
  { top:[-.46,9.20,-.67], low:[1.02,.385,-2.90], r:[.12,.51], power:.25 },
  { top:[0.45,9.05,-.58], low:[1.18,.38,-2.35], r:[.13,.50], power:.26 },
];
if (window.HKLightingFX && typeof window.HKLightingFX.addCanopyShafts === 'function') {
  window.HKLightingFX.addCanopyShafts({
    id: 'zone01_banyan_shafts',
    parent: effects,
    shafts: lightVolumes,
    // 清晨/黄昏柔美可见，晴夜保留极淡月光穿透树冠的空灵层次；
    // 时段窗走 DEFAULT_TIME_WINDOWS（清晨 06:15–10:15 / 黄昏 15:45–18:45 / 晴夜 20:00–28:30），
    // 仅雨/雷暴/雪时由 weatherFade 平滑归零。
    dayScale: 0.92,
    nightScale: 0.45,
    maxSwingDeg: 15,
    maxX: 1.28,
    angleWindow: { minElevDeg: 4, maxElevDeg: 72 },
  });
}

// [地图外围三渲二远景天际环] 半径 92m 远山层叠 + 远方铁塔/街区剪影 + 低空云雾，彻底消除第一人称平视虚空出戏感！
(function buildAnimeHorizonRing() {
  const hTex = imageTexture(1024, 256, (g, w, h) => {
    const skyGrad = g.createLinearGradient(0, 0, 0, h);
    skyGrad.addColorStop(0.00, 'rgba(186, 214, 224, 0.0)');
    skyGrad.addColorStop(0.32, 'rgba(186, 214, 224, 0.45)');
    skyGrad.addColorStop(0.62, 'rgba(164, 198, 206, 0.85)');
    skyGrad.addColorStop(1.00, 'rgba(110, 140, 146, 0.96)');
    g.fillStyle = skyGrad; g.fillRect(0, 0, w, h);
    // 远层朦胧群山
    g.fillStyle = 'rgba(116, 146, 152, 0.72)';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 16) {
      const a = (x / w) * TAU;
      const my = h * 0.56 - Math.sin(a * 3 + 0.4) * 26 - Math.cos(a * 7) * 14 - Math.sin(a * 11) * 7;
      g.lineTo(x, my);
    }
    g.lineTo(w, h); g.closePath(); g.fill();
    // 中层青绿里山丘陵与隐约远方街区/电线塔剪影
    g.fillStyle = 'rgba(84, 114, 110, 0.84)';
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 12) {
      const a = (x / w) * TAU;
      const my = h * 0.67 - Math.sin(a * 5 + 1.8) * 18 - Math.cos(a * 9) * 9;
      g.lineTo(x, my);
    }
    g.lineTo(w, h); g.closePath(); g.fill();
    // 低矮远景街区建筑剪影（东/南向）
    g.fillStyle = 'rgba(70, 96, 98, 0.88)';
    for (let i = 0; i < 42; i++) {
      const bx = (i * 23 + 11) % w;
      const bh = 8 + (i % 5) * 5, bw = 8 + (i % 3) * 5;
      g.fillRect(bx, h * 0.74 - bh, bw, bh + 60);
    }
    // 底部柔和雾带衔接
    const mist = g.createLinearGradient(0, h * 0.64, 0, h);
    mist.addColorStop(0, 'rgba(218, 232, 230, 0.0)');
    mist.addColorStop(0.55, 'rgba(210, 224, 220, 0.35)');
    mist.addColorStop(1, 'rgba(130, 152, 152, 0.92)');
    g.fillStyle = mist; g.fillRect(0, h * 0.64, w, h * 0.36);
  });
  hTex.wrapS = T.RepeatWrapping; hTex.wrapT = T.ClampToEdgeWrapping;
  const hMat = new T.MeshBasicMaterial({ map: hTex, side: T.BackSide, transparent: true, opacity: 0.92, depthWrite: false, fog: false });
  const hRing = new T.Mesh(new T.CylinderGeometry(92, 92, 68, 48, 1, true), hMat);
  hRing.position.set(0, 10, -4);
  hRing.renderOrder = -2;
  scene.add(hRing);
  // [Phase 2] 24h smooth fade & tint for distant horizon cylinder: fades out cleanly into starry night sky
  // so low-angle night close-ups never hit an unlit pale grey wall.
  if (typeof animators !== 'undefined' && Array.isArray(animators)) {
    const _hDay = new T.Color(0xffffff);
    const _hDusk = new T.Color(0xf4c2a2);
    const _hNight = new T.Color(0x283e66);
    animators.push(() => {
      const nk = (typeof globalNightK !== 'undefined' && globalNightK) ? Math.max(0, Math.min(1, Number(globalNightK.value) || 0)) : 0;
      const sk = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? Math.max(0, Math.min(1, Number(globalSunsetK.value) || 0)) : 0;
      const u = Math.max(0, Math.min(1, (nk - 0.12) / 0.52));
      const nightFade = 1.0 - u * u * (3 - 2 * u);
      const op = 0.88 * nightFade;
      hMat.opacity = op;
      hMat.color.copy(_hDay).lerp(_hDusk, sk * 0.72).lerp(_hNight, nk * 0.85);
      hRing.visible = op > 0.015;
    });
  }
})();

const dustPositions=[], dustSeed=[], dustShaftMeta=[];
for(let i=0;i<118;i++) {
  const shaftIdx=i%lightVolumes.length;
  const shaft=lightVolumes[shaftIdx], top=V(...shaft.top), low=V(...shaft.low);
  const rise=range(.06,.96), direction=range(0,TAU), radius=mix(shaft.r[0],shaft.r[1],rise)*range(.10,.83);
  const ox=Math.cos(direction)*radius, oz=Math.sin(direction)*radius;
  const point=top.lerp(low,rise).add(V(ox,0,oz));
  dustPositions.push(point.x,point.y,point.z);
  dustSeed.push(range(0,TAU), i%13===0?1:0,range(.6,1.4));
  dustShaftMeta.push({ shaftIdx, rise, ox, oz });
}
const dustGeometry=new T.BufferGeometry();
dustGeometry.setAttribute('position',new T.Float32BufferAttribute(dustPositions,3));
dustGeometry.setAttribute('aFleck',new T.Float32BufferAttribute(dustSeed,3));
const viewScale={value:3.2};
const dustBaseUni = (T.UniformsUtils && T.UniformsLib && T.UniformsLib.lights)
  ? T.UniformsUtils.merge([T.UniformsLib.lights, { uTime: { value: 0 }, uScale: { value: 3.2 }, uShadowMatrix: { value: new T.Matrix4() }, uShadowStrength: { value: 1.0 } }])
  : { uTime: clockUniform, uScale: viewScale, uShadowMatrix: { value: new T.Matrix4() }, uShadowStrength: { value: 1.0 } };
dustBaseUni.uTime = clockUniform;
dustBaseUni.uScale = viewScale;
const dustMat = new T.ShaderMaterial({
  uniforms: dustBaseUni,
  lights: true,
  transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  vertexShader:`
    attribute vec3 aFleck;
    uniform float uTime,uScale;
    varying vec3 vFleck;
    varying vec3 vWorldP;
    void main(){
      vFleck=aFleck;
      vec3 p=position;
      p.x+=.088*sin(uTime*.52+aFleck.x);
      p.z+=.082*cos(uTime*.49+aFleck.x*1.15);
      p.y+=.142*cos(uTime*.42+aFleck.x*.93)+.026*sin(uTime*1.50+aFleck.x);
      vec4 wp = modelMatrix * vec4(p, 1.0);
      vWorldP = wp.xyz;
      gl_Position=projectionMatrix*viewMatrix*wp;
      gl_PointSize=clamp(uScale*aFleck.z*(1.0+aFleck.y*1.86),1.2,24.);
    }
  `,
  fragmentShader:`
    #include <common>
    #include <packing>
    #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
      #if defined( SHADOWMAP_TYPE_PCF )
        uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #else
        uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
      #endif
    #endif
    uniform float uTime;
    uniform mat4 uShadowMatrix;
    uniform float uShadowStrength;
    varying vec3 vFleck;
    varying vec3 vWorldP;
    void main(){
      float lit = 0.12;
      #if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
        vec4 sc = uShadowMatrix * vec4(vWorldP, 1.0);
        vec3 proj = sc.xyz / max(sc.w, 0.00001);
        if (proj.x >= 0.002 && proj.x <= 0.998 && proj.y >= 0.002 && proj.y <= 0.998 && proj.z >= 0.0 && proj.z <= 1.0) {
          #if defined( SHADOWMAP_TYPE_PCF )
            lit = mix(0.08, 1.0, texture( directionalShadowMap[ 0 ], vec3( proj.xy, proj.z - 0.0028 ) ));
          #else
            float sDepth = unpackRGBAToDepth( texture2D( directionalShadowMap[ 0 ], proj.xy ) );
            lit = (proj.z - 0.0028 <= sDepth) ? 1.0 : 0.08;
          #endif
        }
      #endif
      vec2 p=gl_PointCoord-.5;
      float distanceToCenter=length(p);
      float ball=1.-smoothstep(.15,.48,distanceToCenter);
      float luster=.54+.46*sin(vFleck.x+uTime*.69);
      float a=atan(p.y,p.x);
      float filament=smoothstep(.87,.995,cos(a*9.))*smoothstep(.04,.19,distanceToCenter)*(1.-smoothstep(.24,.50,distanceToCenter));
      float stem=(1.-smoothstep(.012,.067,abs(p.x-p.y*.27)))*smoothstep(-.49,-.24,p.y)*(1.-smoothstep(-.11,.02,p.y));
      float fluff=ball*.33+filament*.63+stem*.76;
      gl_FragColor=vec4(.99,.92,.69,mix(ball,fluff,vFleck.y)*luster*.54*lit*clamp(uShadowStrength,0.12,1.0));
    }
  `,
});
if (window.HKLightingFX && typeof window.HKLightingFX.bindShadowUniforms === 'function') {
  window.HKLightingFX.bindShadowUniforms(dustMat);
}
const dust=new T.Points(dustGeometry,dustMat);
dust.receiveShadow=true;
dust.renderOrder=6;
effects.add(dust);

const mistTexture=imageTexture(384,96,(g,w,h)=>{
  for(let i=0;i<34;i++) {
    const x=range(95,291), y=range(37,63), scale=range(18,80);
    g.save();g.translate(x,y);g.scale(2.52,.41);
    const gradient=g.createRadialGradient(0,0,0,0,0,scale);
    gradient.addColorStop(0,'rgba(226,245,221,.14)');
    gradient.addColorStop(.42,'rgba(226,245,221,.09)');
    gradient.addColorStop(1,'rgba(226,245,221,0)');
    g.fillStyle=gradient;g.fillRect(-scale,-scale,scale*2,scale*2);g.restore();
  }
  g.globalCompositeOperation='destination-in';
  const fade=g.createLinearGradient(0,0,w,0);
  fade.addColorStop(0,'transparent');fade.addColorStop(.25,'white');
  fade.addColorStop(.75,'white');fade.addColorStop(1,'transparent');
  g.fillStyle=fade;g.fillRect(0,0,w,h);
});
for(const [x,y,z,a,sc] of [[3.9,1.22,-6.55,.2,5.4],[-5.9,2.21,-4.15,.9,5.0],[1.18,.69,-4.75,0,4.41]]) {
  const material=new T.MeshBasicMaterial({map:mistTexture,opacity:.14,transparent:true,depthWrite:false,side:T.DoubleSide,toneMapped:false});
  const veil=mesh(new T.PlaneGeometry(sc,sc*.29),material,effects,false,false);
  veil.position.set(x,y,z);veil.rotation.y=a;veil.renderOrder=4;
  const phase=range(0,TAU);
  animators.push(t=>{
    veil.position.x=x+.32*Math.sin(t*.105+phase);
    veil.position.y=y+.074*Math.sin(t*.19+phase);
    material.opacity=.13+.028*Math.sin(t*.17+phase);
  });
}

const cables=group(world,0,0,0,'藤蔓与旧电线');
// 先创建东北角昭和木电线杆，再通过真实子节点锚点 getWorldPosition() 动态生成全部架空电线（误差 0.0cm）
const z01UtilityPoleNE = zone01Adopt(streetObjects, HKProps.buildUtilityPole(streetObjects, {
  variant: 'woodPole', x: 6.72, y: 0.055, z: -6.72, ry: -0.35,
  seed: 138, weathering: 0.72, name: '东北角日式旧电线杆',
}));
const z01TsRoot = z01TrafficSignal && z01TrafficSignal.root ? z01TrafficSignal.root : z01TrafficSignal;
const z01UpRoot = z01UtilityPoleNE && z01UtilityPoleNE.root ? z01UtilityPoleNE.root : z01UtilityPoleNE;
if (z01TsRoot) z01TsRoot.updateMatrixWorld(true);
if (z01UpRoot) z01UpRoot.updateMatrixWorld(true);
// 1) 主街主电线 + 伴生锈蚀细线：动态接驳至交通信号灯真实杆顶抱箍锚点（随灯杆倾角实时对齐）
const tsPoleTopAnchor = z01TsRoot && z01TsRoot.userData && z01TsRoot.userData.wireAnchorMap && z01TsRoot.userData.wireAnchorMap.poleTop;
const tsEndWorld = new T.Vector3(7.55, 3.65, 1.42);
if (tsPoleTopAnchor && typeof tsPoleTopAnchor.getWorldPosition === 'function') tsPoleTopAnchor.getWorldPosition(tsEndWorld);
if (wirePath && Array.isArray(wirePath.points) && wirePath.points.length >= 2) {
  // 越顶高弧线绕行：同时避开交通信号灯三色灯箱、遮光罩与顶部弯臂（沿线净空 >= 5cm）
  wirePath.points = [
    new T.Vector3(-5.93, 5.43, 1.21),
    new T.Vector3(-3.10, 4.32, 1.82),
    new T.Vector3( 0.34, 3.72, 1.96),
    new T.Vector3( 3.85, 4.05, 1.72),
    new T.Vector3( 6.15, 4.18, 1.52),
    new T.Vector3( 7.12, 4.04, 1.45),
    tsEndWorld.clone(),
  ];
  wirePath.updateArcLengths();
}
const cablePoints = wirePath.points.map((p) => [p.x, p.y, p.z]);
const mainWireMesh = curve(cables, M.dark, cablePoints, 0.017, 60, 6);
curve(cables, M.rust, cablePoints.map(([x, y, z], i) => {
  const u = i / (cablePoints.length - 1);
  const endFade = Math.sin(u * Math.PI);
  const lampZoneAtten = u > 0.55 ? 0.25 : 1.0;
  return [x, y - 0.14 * endFade * lampZoneAtten, z + 0.045 * endFade * lampZoneAtten];
}), 0.0095, 56, 5);
curve(cables, M.dark, [[-5.97, 5.52, 1.17], [-6.27, 4.09, 1.78], [-6.84, 3.29, 3.093]], 0.013, 20, 5);
// 2) 东北角架空电线：动态接驳至木电线杆横担顶部西侧陶瓷绝缘子锚点（wireAnchors[0]，彻底告别插木杆腰部）
const neInsulatorAnchor = z01UpRoot && z01UpRoot.userData && Array.isArray(z01UpRoot.userData.wireAnchors) && z01UpRoot.userData.wireAnchors[0];
const neEndWorld = new T.Vector3(6.055, 5.240, -6.824);
if (neInsulatorAnchor && typeof neInsulatorAnchor.getWorldPosition === 'function') neInsulatorAnchor.getWorldPosition(neEndWorld);
const neMid1 = new T.Vector3(1.42, 6.12, -6.14).lerp(neEndWorld, 0.36); neMid1.y -= 0.42;
const neMid2 = new T.Vector3(1.42, 6.12, -6.14).lerp(neEndWorld, 0.72); neMid2.y -= 0.28;
curve(cables, M.dark, [[1.42, 6.12, -6.14], neMid1.toArray(), neMid2.toArray(), neEndWorld.toArray()], 0.016, 26, 6);
// 伴生细线同步接驳至邻近第 2 颗陶瓷绝缘子（wireAnchors[1]）
const neInsulatorAnchor2 = z01UpRoot && z01UpRoot.userData && Array.isArray(z01UpRoot.userData.wireAnchors) && z01UpRoot.userData.wireAnchors[1];
if (neInsulatorAnchor2 && typeof neInsulatorAnchor2.getWorldPosition === 'function') {
  const neEnd2 = new T.Vector3();
  neInsulatorAnchor2.getWorldPosition(neEnd2);
  const m1 = new T.Vector3(1.42, 6.02, -6.06).lerp(neEnd2, 0.38); m1.y -= 0.50;
  const m2 = new T.Vector3(1.42, 6.02, -6.06).lerp(neEnd2, 0.74); m2.y -= 0.34;
  curve(cables, M.rust, [[1.42, 6.02, -6.06], m1.toArray(), m2.toArray(), neEnd2.toArray()], 0.009, 24, 5);
}
for (const [wi, u] of [0.22, 0.42, 0.72, 0.85].entries()) {
  const wp = wirePath.getPointAt(u);
  zone01Adopt(cables, HKProps.buildWallVinesAndIvy(cables, {
    variant: 'blossomCascade', x: wp.x, y: wp.y, z: wp.z,
    points: [[0, 0, 0], [0.14, -0.12, 0.04], [0.24, -0.34, 0.03], [0.28, -0.64, 0.05], [0.20, -0.94, 0.04]],
    face: [0.12, 0.20, 1], width: 0.115, flowerDensity: 0.32, weathering: 0.25,
    seed: 870 + wi, name: `电线悬垂花藤 ${wi + 1}`,
  }));
}
// 主电线点击触发高压蓝白电弧 + 电流音效 + 麻雀电晕坠落（夜晚/雨雪无鸟时照常迸发蓝白电弧，不凭空刷鸟）
{
  const wireHitMat = new T.MeshBasicMaterial({ transparent: true, opacity: 0.0, depthWrite: false });
  const wireHitTube = new T.Mesh(new T.TubeGeometry(wirePath, 36, 0.28, 8, false), wireHitMat);
  wireHitTube.name = 'street_wire_zap_hit';
  wireHitTube.userData.allowTransparentRaycast = true;
  cables.add(wireHitTube);
  // 预分配持久电弧对象池与常驻零强度点光源（避免首次点击增删 PointLight 触发全场景 WebGL 着色器重编译导致卡死）
  const _wireGlowTex = (() => {
    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      const cv = document.createElement('canvas'); cv.width = 64; cv.height = 64;
      const g = cv.getContext && cv.getContext('2d');
      if (g && typeof g.createRadialGradient === 'function') {
        const rd = g.createRadialGradient(32, 32, 1, 32, 32, 31);
        rd.addColorStop(0.0, 'rgba(255,255,255,1.0)');
        rd.addColorStop(0.22, 'rgba(180,242,255,0.88)');
        rd.addColorStop(0.55, 'rgba(64,190,255,0.34)');
        rd.addColorStop(1.0, 'rgba(30,130,255,0.0)');
        g.fillStyle = rd; g.fillRect(0, 0, 64, 64);
        return new T.CanvasTexture(cv);
      }
    }
    return null;
  })();
  const _arcCoreMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending });
  const _arcHaloMat = new T.MeshBasicMaterial({ color: 0x3ad4ff, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending });
  const _arcSparkMat = new T.MeshBasicMaterial({ color: 0xffe9a6, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending });
  const _arcFlareMat = new T.SpriteMaterial({ map: _wireGlowTex, color: 0xbef2ff, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending });
  const _arcTravMat = new T.SpriteMaterial({ map: _wireGlowTex, color: 0x7ae2ff, transparent: true, opacity: 0.0, depthWrite: false, blending: T.AdditiveBlending });
  const _arcPool = new T.Group();
  _arcPool.name = 'street_wire_arc_fx';
  _arcPool.visible = false;
  const _arcFlare = new T.Sprite(_arcFlareMat);
  const _arcTravL = new T.Sprite(_arcTravMat);
  const _arcTravR = new T.Sprite(_arcTravMat);
  _arcTravL.scale.set(0.52, 0.52, 1); _arcTravR.scale.set(0.52, 0.52, 1);
  _arcPool.add(_arcFlare, _arcTravL, _arcTravR);
  const _arcSparkGeo = new T.BoxGeometry(0.013, 0.082, 0.013);
  const _arcSparks = [];
  for (let i = 0; i < 18; i++) {
    const sm = new T.Mesh(_arcSparkGeo, _arcSparkMat);
    sm.visible = false;
    _arcPool.add(sm);
    _arcSparks.push(sm);
  }
  const _arcBoltsGroup = new T.Group();
  _arcPool.add(_arcBoltsGroup);
  cables.add(_arcPool);
  // 常驻点光源：从启动起即计入场景 NUM_POINT_LIGHTS，点击时仅改位置与 intensity，绝不触发着色器重编译
  const _wireZapLight = HKProps.createManagedPointLight(0x7be6ff, 0.0, 6.2, 2.0);
  _wireZapLight.name = 'street_wire_zap_light';
  _wireZapLight.position.set(0.34, 3.85, 1.96);
  cables.add(_wireZapLight);
  let _arcGen = 0;

  const closestWireU = (pt) => {
    let bestU = 0.5, bestD = Infinity;
    for (let i = 0; i <= 48; i++) {
      const u = i / 48;
      const d = wirePath.getPointAt(u).distanceToSquared(pt);
      if (d < bestD) { bestD = d; bestU = u; }
    }
    return bestU;
  };
  const _rebuildArcBolts = (uCenter, jitterScale) => {
    while (_arcBoltsGroup.children.length > 0) {
      const m = _arcBoltsGroup.children.pop();
      if (m.geometry && m.geometry.dispose) m.geometry.dispose();
    }
    const spans = [
      [Math.max(0.03, uCenter - 0.16), Math.min(0.97, uCenter + 0.16), 0.013, 0.038, 12],
      [Math.max(0.03, uCenter - 0.09), Math.min(0.97, uCenter + 0.11), 0.009, 0.026, 9],
    ];
    for (const [u0, u1, rCore, rHalo, segs] of spans) {
      const pts = [];
      for (let s = 0; s <= segs; s++) {
        const f = s / segs;
        const p = wirePath.getPointAt(u0 + (u1 - u0) * f);
        const env = Math.sin(f * Math.PI);
        const j = 0.17 * env * jitterScale;
        pts.push(new T.Vector3(
          p.x + (Math.random() - 0.5) * j,
          p.y + (Math.random() - 0.5) * j * 1.25,
          p.z + (Math.random() - 0.5) * j
        ));
      }
      const crv = new T.CatmullRomCurve3(pts);
      _arcBoltsGroup.add(new T.Mesh(new T.TubeGeometry(crv, segs * 2, rHalo, 5, false), _arcHaloMat));
      _arcBoltsGroup.add(new T.Mesh(new T.TubeGeometry(crv, segs * 2, rCore, 4, false), _arcCoreMat));
    }
  };
  const spawnWireElectricArc = (origin) => {
    const myGen = ++_arcGen;
    const uCenter = closestWireU(origin);
    _arcPool.visible = true;
    _arcFlare.position.copy(origin);
    _arcFlare.scale.set(0.95, 0.95, 1);
    _arcTravL.position.copy(origin);
    _arcTravR.position.copy(origin);
    _wireZapLight.position.copy(origin);
    _wireZapLight.intensity = 4.6;
    _rebuildArcBolts(uCenter, 1.0);
    for (let i = 0; i < _arcSparks.length; i++) {
      const sm = _arcSparks[i];
      sm.visible = true;
      sm.position.copy(origin);
      sm.scale.set(1, 1, 1);
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.2 + Math.random() * 2.4;
      sm.userData.vx = Math.cos(ang) * spd;
      sm.userData.vy = 0.7 + Math.random() * 2.2;
      sm.userData.vz = Math.sin(ang) * spd;
      sm.userData.life = 0.42 + Math.random() * 0.36;
    }
    const t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    let lastT = t0, lastSnap = t0;
    const stepArc = () => {
      if (myGen !== _arcGen) return;
      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = Math.min(0.05, Math.max(0.004, (now - lastT) / 1000));
      lastT = now;
      const age = (now - t0) / 1000;
      if (age >= 0.78) {
        _arcPool.visible = false;
        _arcCoreMat.opacity = 0; _arcHaloMat.opacity = 0; _arcFlareMat.opacity = 0; _arcTravMat.opacity = 0; _arcSparkMat.opacity = 0;
        _wireZapLight.intensity = 0;
        return;
      }
      if (age < 0.46) {
        const k = 1.0 - age / 0.46;
        const flick = (Math.sin(age * 95) > -0.20) ? 1.0 : 0.25;
        if (now - lastSnap >= 45) { lastSnap = now; _rebuildArcBolts(uCenter, 0.55 + 0.55 * k); }
        _arcCoreMat.opacity = 0.98 * k * flick;
        _arcHaloMat.opacity = 0.55 * k * flick;
        _arcFlareMat.opacity = 0.95 * k * flick;
        const sc = 0.85 + 0.65 * Math.sin(age / 0.46 * Math.PI);
        _arcFlare.scale.set(sc, sc, 1);
        const spread = (age / 0.46) * 0.20;
        _arcTravL.position.copy(wirePath.getPointAt(Math.max(0.02, uCenter - spread)));
        _arcTravR.position.copy(wirePath.getPointAt(Math.min(0.98, uCenter + spread)));
        _arcTravMat.opacity = 0.85 * k;
        _wireZapLight.intensity = 4.6 * k * flick;
      } else {
        _arcCoreMat.opacity = 0; _arcHaloMat.opacity = 0; _arcFlareMat.opacity = 0; _arcTravMat.opacity = 0;
        _wireZapLight.intensity = 0;
      }
      let anySpark = false;
      for (const sm of _arcSparks) {
        if (age < sm.userData.life) {
          anySpark = true;
          sm.userData.vy -= 9.8 * dt;
          sm.position.x += sm.userData.vx * dt;
          sm.position.y += sm.userData.vy * dt;
          sm.position.z += sm.userData.vz * dt;
          const sk = 1.0 - age / sm.userData.life;
          sm.scale.set(sk, Math.max(0.3, sk * 1.3), sk);
          sm.rotation.z = Math.atan2(sm.userData.vx, -sm.userData.vy);
        } else {
          sm.visible = false;
        }
      }
      _arcSparkMat.opacity = Math.max(0, 1.0 - age / 0.78);
      if (anySpark || age < 0.46) {
        if (typeof requestAnimationFrame === 'function') requestAnimationFrame(stepArc);
      }
    };
    if (typeof requestAnimationFrame === 'function') requestAnimationFrame(stepArc);
  };
  const onWireClick = (hit) => {
    const pt = (hit && hit.point) ? hit.point.clone() : wirePath.getPointAt(0.5);
    spawnWireElectricArc(pt);
    const ae = (window.Hikarizaka && window.Hikarizaka.AudioEngine) || window.AudioEngine;
    if (ae && ae.electricZap) { try { ae.electricZap(pt); } catch (_e) {} }
    const wl = (window.Hikarizaka && window.Hikarizaka.WildlifeSystem) || window.WildlifeSystem;
    const stunned = !!(wl && wl.stunSparrows && wl.stunSparrows(pt));
    if (stunned && ae && ae.birdZapped) { try { ae.birdZapped(pt); } catch (_e) {} }
    const msg = stunned ? '⚡ 老化电线迸出高压电火花，惊得麻雀群四散坠落！' : '⚡ 老化电线迸出一串蓝白高压电弧，噼啪作响！';
    if (window.HKOverviewInteract && window.HKOverviewInteract.showToast) window.HKOverviewInteract.showToast(msg, 2600);
  };
  if (window.HKOverviewInteract && typeof window.HKOverviewInteract.registerClickTarget === 'function') {
    window.HKOverviewInteract.registerClickTarget('street_overhead_wire', {
      meshes: mainWireMesh ? [wireHitTube, mainWireMesh] : [wireHitTube],
      label: '⚡ 点击老旧电线（触发高压电火花/惊飞麻雀）',
      onClick: onWireClick,
    });
  }
}

// 微风帘幕布料复用 core/engine/scene_helpers.js 的 linen（见顶部别名）
linen(-5.40,4.55,1.021,.72,1.26,.10,.36,0);
linen(-5.83,4.67,-2.11,.59,1.14,Math.PI/2,1.6,0);
linen(4.60,4.91,-4.16,.48,.68,-.08,1.94,1);

// [v3] 旧手写低模蝴蝶/蜻蜓/电线大麻雀已彻底移除（高精 v3 物种由 wildlife_engine.js 统一驱动）

// [SOURCE_SLICE L8098..L8413]
// ============================================================================
// ひかり坂街区精细扩展（对标原场景三渲二工艺）
// 参照系：北=-Z(深处)，南=+Z(近屏)，西=-X(左)，东=+X(右)
// 尺寸：x ∈ [-7.25, +19.50], z ∈ [-7.25, +18.00], 地下至 y = -4.75
// 地下净高已向上抬升：顶板底 y = -0.92，站台面 y = -3.35（净高 2.43m），轨床 y = -4.35
// ============================================================================
// extRoot / extGround / EM / subwayTileWallTexture / stationSignTex / roadPuddlePoly /
// buildGuardrailUnit / buildCutWall 全部复用 core/engine/scene_helpers.js（见顶部别名，零重复定义）

// 仅保留属于 #1 核心老街自身的深层切面与底部基座底板 (x: -7.25..7.25, z: -7.25..7.25)
buildCutWall(7.25, -7.25, -0.20, -7.25, -1.55, -4.75, 12, extGround); // 原街角东侧深层基岩（西侧巨榕洞穴敞开！）
buildCutWall(-7.25, 1.50, -7.25, 7.25, -1.55, -4.75, 10, extGround);  // 西缘南段深土层
box(extGround, M.base, 0.0, -4.58, 0.0, 14.50, 0.35, 14.50);          // #1 底部承托基座底板

// #1 深层实心基岩（南半街区 x: -7.15..7.25, z: 1.06..7.25 + 洞穴东侧隔土 x: -0.15..7.25, z: -7.15..1.05）
box(extGround, M.soil, 0.05, -2.99, 4.155, 14.40, 2.82, 6.19);
box(extGround, M.soil, 3.55, -2.99, -3.05,  7.40, 2.82, 8.20);

// 北侧中央地质切面（x: -0.20..+7.25, z = -7.25）表面树根穿行与嵌岩立体浮雕细节
const cutFaceRoots = [
  [[-0.25, -2.15, -7.22], [1.45, -2.38, -7.30], [3.65, -2.05, -7.26], [5.85, -2.42, -7.31], [7.25, -2.24, -7.22]],
  [[-0.25, -3.15, -7.24], [1.85, -2.95, -7.32], [4.15, -3.45, -7.28], [6.45, -3.05, -7.32], [7.25, -3.20, -7.24]],
  [[0.85, -1.65, -7.26], [1.45, -2.38, -7.30], [2.25, -3.35, -7.29], [2.95, -4.25, -7.26]],
  [[4.85, -1.70, -7.26], [5.85, -2.42, -7.31], [6.55, -3.55, -7.28], [7.15, -4.30, -7.25]],
];
for (const pts of cutFaceRoots) {
  taper(extGround, M.root, pts, [0.15, 0.12, 0.10, 0.075], { sides: 7, steps: 14 });
}
const faceBouldersCore = [
  [1.1, -2.6, -7.26, 0.42, 0.24, 0.16], [2.8, -3.6, -7.26, 0.55, 0.28, 0.18], [4.5, -2.4, -7.26, 0.48, 0.22, 0.16],
  [6.2, -3.8, -7.26, 0.52, 0.26, 0.18], [3.6, -4.1, -7.26, 0.46, 0.22, 0.15], [0.6, -3.8, -7.26, 0.38, 0.24, 0.16],
  [-7.26, -2.8, 3.6, 0.16, 0.26, 0.50], [-7.26, -3.7, 5.8, 0.18, 0.28, 0.54],
];
for (const [bx, by, bz, rx, ry, rz] of faceBouldersCore) {
  ellipsoid(extGround, pick([M.base, M.cold, M.concrete]), bx, by, bz, rx, ry, rz, pebbleShape);
}
// 北切面探出的一截锈蚀老铸铁管端头
cylinder(extGround, M.rust, [5.15, -2.95, -7.15], [5.15, -2.95, -7.42], 0.11, 10).rotation.x = Math.PI / 2;

// ============================================================================
// 5C. [归位至 #1] 北西地下秘境 1：巨榕树根与地下生态洞穴（x: -7.10..-0.15, z: -7.10..1.55）
// ============================================================================
const caveG = group(extRoot, 0, 0, 0, '巨榕地下生态洞穴');
// 溶洞顶板与东/南内壁
box(caveG, M.base, -3.72, -1.46, -2.88, 7.05, 0.24, 8.75);
box(caveG, M.soil, -0.32, -2.95, -2.88, 0.36, 2.88, 8.75);
box(caveG, M.soil, -3.72, -2.95, 1.38, 7.05, 2.88, 0.36);

// 1) 柔化方盒子感：沿东壁、南壁与洞顶转角堆叠阶梯状天然岩层与拱角石块
const caveWallRocks = [
  [-0.75, -2.05, -5.8, 0.78, 0.65], [-0.75, -3.20, -5.2, 0.85, 0.72], [-0.82, -2.35, -2.4, 0.82, 0.68],
  [-0.78, -3.45, -1.1, 0.90, 0.70], [-0.85, -2.10,  0.4, 0.88, 0.66],
  [-2.10, -2.25,  0.92, 0.95, 0.68], [-4.10, -2.15,  0.95, 1.05, 0.72], [-5.95, -2.40,  0.88, 0.92, 0.68],
  [-2.60, -3.55,  0.85, 0.88, 0.62], [-5.20, -3.50,  0.82, 0.95, 0.64],
  [-1.60, -1.65, -6.2, 0.72, 0.38], [-5.40, -1.65, -5.6, 0.78, 0.38], [-6.10, -1.68, -1.6, 0.72, 0.36],
];
for (const [rx, ry, rz, rs, rf] of caveWallRocks) {
  cobble(caveG, rx, ry, rz, rs, pick([M.base, M.soil, M.cold]), rf);
}
// 洞顶垂落自然钟乳石（严格锚固于洞顶 y=-1.56 处）
for (const [sx, sz, h] of [[-5.8, -5.2, 0.52], [-4.5, -6.1, 0.44], [-1.8, -5.4, 0.56], [-5.6, -1.8, 0.48], [-1.5, -1.9, 0.42], [-3.8, -0.4, 0.50]]) {
  const stal = mesh(new T.ConeGeometry(h * 0.14, h, 6), M.cold, caveG);
  stal.position.set(sx, -1.56 - h * 0.45, sz);
  stal.rotation.x = Math.PI;
}

// 2) 不规则有机地下渗水暗池（下凹湿石泥盆地严格兜住水体，杜绝任何悬空蓝片）+ 水底鹅卵石河床
const cavePoolPoly = organicOutline(-3.75, -3.15, 2.95, 3.25, 18, 0.18);
waterSurface(cavePoolPoly, -4.18, 'pond');
(function buildCavePoolBasinRim() {
  const cx = -3.75, cz = -3.15;
  const n = cavePoolPoly.length;
  const pos = [], idx = [];
  for (let i = 0; i <= n; i++) {
    const pt = cavePoolPoly[i % n];
    const dx = pt[0] - cx, dz = pt[1] - cz;
    const len = Math.hypot(dx, dz) || 1;
    const nx = dx / len, nz = dz / len;
    // Inner submerged slope -> rim crest (7cm above water -4.18) -> outer skirt flush with cave floor (-4.38)
    pos.push(pt[0] - nx * 0.36, -4.38, pt[1] - nz * 0.36);
    pos.push(pt[0] + nx * 0.12, -4.10, pt[1] + nz * 0.12);
    pos.push(pt[0] + nx * 0.56, -4.38, pt[1] + nz * 0.56);
  }
  for (let i = 0; i < n; i++) {
    const a = i * 3, b = (i + 1) * 3;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
    idx.push(a + 1, b + 1, a + 2, a + 2, b + 1, b + 2);
  }
  const basinGeo = new T.BufferGeometry();
  basinGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  basinGeo.setIndex(idx);
  basinGeo.computeVertexNormals();
  const basinMesh = mesh(basinGeo, M.cold, caveG, false, true);
  basinMesh.name = 'zone01_cave_pool_basin_rim';
})();
for (let i = 0; i < 28; i++) {
  const px = range(-6.4, -1.1), pz = range(-6.2, 0.2);
  if (inPolygon(px, pz, cavePoolPoly)) cobble(caveG, px, -4.34, pz, range(0.08, 0.22), pick([M.base, M.cold, M.concrete]), 0.42);
}

// 3) 洞底实体湿石岛与岸石（精确记录顶面 rockAnchors，所有蘑菇/蕨类/蝾螈 100% 落地绝不悬空！）
const rockAnchors = [];
const caveBoulders = [
  [-3.15, -3.10, 1.15, 0.42, 1.05], // 中央巨型树根盘隆起苔藓土岛！
  [-5.25, -5.15, 0.72, 0.34, 0.62], // 西北湿石（蝾螈栖息石）
  [-1.75, -5.35, 0.68, 0.32, 0.58], // 东北岸石
  [-5.75, -2.05, 0.74, 0.35, 0.64], // 西南湿石
  [-1.65, -1.55, 0.66, 0.30, 0.62], // 东南湿石
  [-4.15, -5.85, 0.54, 0.28, 0.48], // 北缘踏石
  [-2.35, -3.95, 0.48, 0.26, 0.44], // 池中露水小石
];
for (const [bx, bz, rx, ry, rz] of caveBoulders) {
  ellipsoid(caveG, pick([M.base, M.cold, M.concrete]), bx, -4.30, bz, rx, ry, rz, pebbleShape);
  const topY = -4.30 + ry * 0.88;
  rockAnchors.push([bx, topY, bz, Math.min(rx, rz) * 0.52]);
}

// 4) 中央巨型主根盘（正对地表大榕树主干 -3.15, -3.10）+ 14 条盘错交织的 S 型次级树根与气生横根！
const hubX = -3.15, hubZ = -3.10;
taper(caveG, M.rootDark, [[hubX, -1.35, hubZ], [hubX + 0.08, -2.25, hubZ - 0.06], [hubX - 0.06, -3.25, hubZ + 0.08], [hubX, -4.25, hubZ]], [0.56, 0.48, 0.52, 0.68], { sides: 10, steps: 14 });
for (let k = 0; k < 4; k++) {
  const a0 = k * (TAU / 4) + 0.35;
  const pts = [];
  for (let s = 0; s <= 4; s++) {
    const f = s / 4;
    const ang = a0 + f * 1.45;
    const rad = 0.42 + f * 0.24;
    pts.push([hubX + Math.cos(ang) * rad, mix(-1.35, -4.22, f), hubZ + Math.sin(ang) * rad]);
  }
  taper(caveG, k % 2 ? M.root : M.rootDark, pts, [0.22, 0.19, 0.17, 0.22], { sides: 7, steps: 14 });
}
const tangledRoots = [
  [[hubX - 0.35, -1.65, hubZ - 0.25], [-4.25, -2.10, -4.15], [-4.65, -3.25, -4.85], [-5.25, -4.10, -5.15]],
  [[hubX - 0.40, -2.25, hubZ - 0.10], [-4.55, -2.65, -3.45], [-5.10, -3.45, -2.65], [-5.75, -4.08, -2.05]],
  [[hubX + 0.35, -1.75, hubZ - 0.30], [-2.15, -2.20, -4.25], [-2.05, -3.30, -4.85], [-1.75, -4.10, -5.35]],
  [[hubX + 0.42, -2.45, hubZ + 0.15], [-2.10, -2.75, -2.35], [-1.95, -3.55, -1.95], [-1.65, -4.12, -1.55]],
  [[hubX - 0.10, -1.90, hubZ - 0.42], [-3.55, -2.45, -4.55], [-3.85, -3.45, -5.25], [-4.15, -4.12, -5.85]],
  [[hubX + 0.20, -2.85, hubZ - 0.35], [-2.55, -3.20, -3.65], [-2.45, -3.85, -3.95], [-2.35, -4.18, -3.95]],
  [[hubX - 0.35, -1.70, hubZ + 0.35], [-4.35, -1.85, -1.65], [-5.45, -2.40, -0.55], [-5.95, -3.75,  0.45]],
  [[hubX + 0.30, -1.65, hubZ + 0.35], [-2.15, -1.95, -1.15], [-1.45, -2.55,  0.15], [-1.20, -3.95,  0.85]],
  [[-4.25, -2.10, -4.15], [-3.35, -2.55, -4.95], [-2.35, -2.75, -4.65], [-1.75, -3.35, -4.95]],
  [[-4.55, -2.65, -3.45], [-3.85, -3.05, -2.25], [-2.75, -3.25, -2.05], [-1.95, -3.55, -1.95]],
];
for (const pts of tangledRoots) {
  taper(caveG, M.root, pts, [0.18, 0.14, 0.10, 0.06], { sides: 7, steps: 16 });
}
for (let i = 0; i < 16; i++) {
  const rx = hubX + range(-2.4, 2.2), rz = hubZ + range(-2.4, 2.2);
  const len = range(0.85, 2.15);
  curve(caveG, M.rootDark, [[rx, -1.52, rz], [rx + range(-0.12, 0.12), -1.52 - len * 0.5, rz + range(-0.12, 0.12)], [rx + range(-0.18, 0.18), -1.52 - len, rz + range(-0.18, 0.18)]], 0.016, 8, 4);
}

// 5) 嵌入式东岩壁旧红砖暗渠排水口 + HKWaterfallFX 3D 抛物线短弧落水
//    [Wave 2B] 旧垂直 glass 水柱与底部水平白色 torus 圆环已彻底移除；
//    真实管端世界坐标 = 砖组 (-0.52, -2.85, -4.35) + 管端局部 (-0.45, -0.12, 0) = (-0.97, -2.97, -4.35)，
//    向 -X 抛入洞穴水池（水面 y = -4.14）。严禁在本区贩卖机/主街水坑旁新增任何排水管或水流。
const culvert = group(caveG, -0.52, -2.85, -4.35, '砖砌暗渠出水口');
box(culvert, M.brick, 0, 0, 0, 0.36, 0.92, 1.05, true);
box(culvert, M.dark, -0.14, -0.05, 0, 0.16, 0.58, 0.56);
cylinder(culvert, M.rust, [-0.10, -0.08, 0], [-0.45, -0.12, 0], 0.14, 10).rotation.z = Math.PI / 2;
const ZONE01_CULVERT_ID = 'zone01_cave_brick_culvert';
const ZONE01_POOL_Y = -4.18;
const ZONE01_CULVERT_LIP = [-0.97, -2.97, -4.35];
const ZONE01_CULVERT_DIR = [-1, 0]; // 2 元素 xz => 3D (-1, 0, 0)：向洞穴内侧 (-X)
const ZONE01_CULVERT_EXIT = 0.9;
const ZONE01_CULVERT_FLOW = 0.9;
let zone01WaterfallRig = null;
if (window.HKWaterfallFX && typeof window.HKWaterfallFX.createRig === 'function') {
  zone01WaterfallRig = window.HKWaterfallFX.createRig({ zoneId: 'zone01', scene, parent: caveG });
  if (zone01WaterfallRig) {
    zone01WaterfallRig.addOutfall({
      id: ZONE01_CULVERT_ID,
      type: 'pipe',
      lip: ZONE01_CULVERT_LIP,
      dir: ZONE01_CULVERT_DIR,
      exitSpeed: ZONE01_CULVERT_EXIT,
      width: 0.34,
      thickness: 0.14,
      waterY: ZONE01_POOL_Y,
      flow: ZONE01_CULVERT_FLOW,
      state: 'pouring',
      seed: 0.37,
    });
    // 1 个小圆 SDF 贴合砖渠口下沿，阻挡落水与泡沫穿入砖口下缘。
    zone01WaterfallRig.addObstacle({
      id: 'zone01_culvert_lip', x: -0.80, z: -4.35,
      radius: 0.15, yMin: -3.14, yMax: -3.00, strength: 0.8, kind: 0,
    });
  }
}
function tickZone01CaveWaterfall(t) {
  if (zone01WaterfallRig && typeof zone01WaterfallRig.tick === 'function') {
    if (typeof zone01WaterfallRig.setWaterLevel === 'function') {
      zone01WaterfallRig.setWaterLevel(ZONE01_CULVERT_ID, ZONE01_POOL_Y, ZONE01_CULVERT_FLOW, 'pouring');
    }
    zone01WaterfallRig.tick(t);
    return;
  }
  // HKWaterfallFX 缺失时的安全兜底：仍将真实落水点与沸腾水花推入共享落水场。
  const ws = window.HKWaterSystem;
  if (ws && typeof ws.setFallField === 'function') {
    const v0 = ZONE01_CULVERT_EXIT * (0.55 + 0.45 * ZONE01_CULVERT_FLOW);
    const fallH = Math.max(0.02, ZONE01_CULVERT_LIP[1] - ZONE01_POOL_Y);
    const tEnd = Math.min(4, Math.max(0.06, Math.sqrt(2 * fallH / 9.81)));
    ws.setFallField('zone01', [{
      x: ZONE01_CULVERT_LIP[0] - v0 * tEnd,
      z: ZONE01_CULVERT_LIP[2],
      radius: 0.19,
      signedStrength: ZONE01_CULVERT_FLOW,
      dirX: -1, dirZ: 0,
      wakeLen: Math.max(0.35, v0 * tEnd * 1.5),
      foamAmount: 0.95,
      waterY: ZONE01_POOL_Y,
      foamStart: 0,
      seed: 0.37,
      kind: 1,
    }]);
  }
}
if (typeof animators !== 'undefined' && Array.isArray(animators)) {
  animators.push((t) => tickZone01CaveWaterfall(t));
}
window.__hkDisposeZone01Waterfall = () => {
  try { if (zone01WaterfallRig && typeof zone01WaterfallRig.dispose === 'function') zone01WaterfallRig.dispose(); } catch (_e) {}
  zone01WaterfallRig = null;
};
if (typeof window.addEventListener === 'function') window.addEventListener('pagehide', window.__hkDisposeZone01Waterfall);
rounded(caveG, M.rust, -5.05, -4.12, -3.55, 0.38, 0.18, 0.28, 0.02).rotation.set(0.16, 0.45, -0.10);

// 6) [Batch 3] 洞底岩顶荧光菌菇群与阴湿蕨类全部使用统一资产库 HKProps
// (buildBioMushrooms mode:'bio' + buildGroundFlora)，粗粒度 trigger 碰撞穿过触发孢子；精确贴岩顶。
for (let i = 0; i < rockAnchors.length; i++) {
  const [ax, ay, az] = rockAnchors[i];
  const variant = ['cluster', 'bellLantern'][i % 2];
  zone01Adopt(caveG, HKProps.buildBioMushrooms(caveG, {
    variant, mode: 'bio', x: ax, y: ay - 0.01, z: az, ry: 0.55 + i * 0.4,
    seed: 160 + i, weathering: 0.58 + (i % 3) * 0.02, name: `洞穴荧光菌菇群 ${i + 1}`,
  }));
  if (i < 4) {
    zone01Adopt(caveG, HKProps.buildGroundFlora(caveG, {
      variant: 'fern', x: ax + 0.18, y: ay - 0.02, z: az - 0.15, ry: 0.7 + i * 0.9,
      scale: 0.58, seed: 185 + i, weathering: 0.70, name: `洞穴阴湿蕨类 ${i + 1}`,
    }));
  }
}

// [v3] 洞穴手写低模鱼群/蝾螈/蝙蝠已彻底移除（高精 v3 物种由 wildlife_engine.js 统一驱动，仅保留蝾螈落点锚点）
const [sx, sy, sz] = rockAnchors[1];
window.__caveSalaAnchor = { x: sx, y: sy - 0.01, z: sz };
const caveLight = HKProps.createManagedPointLight(0x64f0da, 2.2, 11.5, 1.5);
caveLight.position.set(-3.6, -2.75, -4.4);
scene.add(caveLight);


// [SOURCE_SLICE L10343..L10653]
// ----------------------------------------------------------------------------
// 6. 动态生灵（车顶晒太阳三花猫 & 水畔点水白鹭）+ 额外丁达尔光束 + 夏夜萤火虫
// ----------------------------------------------------------------------------
// 6A/6B. 旧手写低模三花猫 / 白鹭已彻底移除（高精 v3 猫、白鹭由 wildlife_engine.js 统一驱动）
// 6D. 夏夜萤火虫与地下发光孢子群（Class U 统一资产库 HKProps.buildFireflySwarm：粒子 + firefly_swarm 实光原子绑定）
(function buildZone01Fireflies() {
  const streetAnchors = [];
  for (let i = 0; i < 42; i++) {
    streetAnchors.push([
      range(-5.8, 6.2),
      range(0.75, 6.4),
      range(-5.2, 3.8),
      i % 5 === 0 ? 0.18 : 0.0,
    ]);
  }
  zone01Adopt(effects, HKProps.buildFireflySwarm(effects, {
    variant: 'canopy',
    anchors: streetAnchors,
    lightOffsets: [
      [-1.5, 2.8, -1.2, 1.15],
      [2.6, 1.8, 1.6, 0.95],
    ],
    lightPriority: 2,
    seed: 171,
    name: '一区大榕树夏夜萤火虫群',
  }));

  const caveAnchors = [];
  for (let i = 0; i < 24; i++) {
    caveAnchors.push([
      range(-6.2, -1.0),
      range(-3.9, -1.75),
      range(-6.2, -1.6),
      0.85,
    ]);
  }
  zone01Adopt(caveG, HKProps.buildFireflySwarm(caveG, {
    variant: 'caveSpores',
    anchors: caveAnchors,
    lightOffsets: [[-3.4, -2.9, -4.1, 0.75]],
    lightPriority: 1,
    seed: 172,
    name: '一区地下洞穴荧光孢子群',
  }));
})();


// ----------------------------------------------------------------------------
// [Batch 3] 街角旧木箱 + 2 只施工路障锥：直接静态落位于 HKProps 标准资产（已彻底移除旧 core 动态刚体挂钩）
// ----------------------------------------------------------------------------
zone01Adopt(streetObjects, HKProps.buildCratesAndBoxes(streetObjects, {
  variant: 'woodCrate', x: 6.30, y: 0.055, z: 1.48, ry: -0.26,
  seed: 130, weathering: 0.74, name: '街角旧木箱',
}));
zone01Adopt(streetObjects, HKProps.buildUtilityBins(streetObjects, {
  variant: 'trafficCone', x: 5.52, y: 0.055, z: 2.86, ry: 0,
  seed: 131, weathering: 0.72, name: '施工路障锥 A',
}));
zone01Adopt(streetObjects, HKProps.buildUtilityBins(streetObjects, {
  variant: 'trafficCone', x: 6.85, y: 0.055, z: 6.35, ry: 0,
  seed: 132, weathering: 0.78, name: '施工路障锥 B',
}));

// ----------------------------------------------------------------------------
// [Perf · 100% 视觉无损] 1 区静态植被跨实例合批（Zone Vegetation Batcher）
// 将 groundFlora / wallVinesAndIvy 同材质同风场网格按世界矩阵合并，保留全部 aSway/aPivot/aDrop 属性与碰撞体，
// 把 ~260–300 个零散植被 Draw Call 与阴影提交压至 ~6–10 个，像素级零画质损失。
// ----------------------------------------------------------------------------
(function batchZone01Foliage() {
  const rootsToScan = [vegetation, streetObjects, ground].filter(Boolean);
  for (const r of rootsToScan) r.updateMatrixWorld(true);

  const isBatchableFlora = (obj) => {
    let cur = obj.parent;
    while (cur) {
      const pt = cur.userData && cur.userData.propType;
      if (pt === 'foliage_erosion/groundFlora' || pt === 'foliage_erosion/wallVinesAndIvy') return true;
      if (pt) return false;
      cur = cur.parent;
    }
    return false;
  };

  const groupsByKey = new Map();
  const toDetach = [];
  for (const rootObj of rootsToScan) {
    rootObj.traverse((obj) => {
      if (!obj.isMesh || !obj.visible || !obj.geometry || !obj.material || Array.isArray(obj.material)) return;
      if (!isBatchableFlora(obj)) return;
      const g = obj.geometry;
      if (!g.attributes || !g.attributes.position) return;
      const attrSig = [
        g.attributes.normal ? 'n' : '',
        g.attributes.uv ? 'u' : '',
        g.attributes.color ? 'c' : '',
        g.attributes.aSway ? 's' : '',
        g.attributes.aPivot ? 'p' : '',
        g.attributes.aDrop ? 'd' : '',
      ].join('');
      const key = `${obj.material.uuid}|${obj.castShadow ? 1 : 0}|${obj.customDepthMaterial ? obj.customDepthMaterial.uuid : '0'}|${attrSig}`;
      if (!groupsByKey.has(key)) {
        groupsByKey.set(key, {
          mat: obj.material,
          castShadow: obj.castShadow,
          depthMat: obj.customDepthMaterial || null,
          items: [],
        });
      }
      groupsByKey.get(key).items.push(obj);
    });
  }

  const batchContainer = group(vegetation, 0, 0, 0, 'z01_batched_foliage');
  const vTmp = new T.Vector3();
  const nTmp = new T.Vector3();
  const nMat = new T.Matrix3();

  for (const grp of groupsByKey.values()) {
    if (grp.items.length < 2) continue;
    const sample = grp.items[0].geometry;
    const hasNorm = !!sample.attributes.normal;
    const hasUv = !!sample.attributes.uv;
    const hasCol = !!sample.attributes.color;
    const hasSway = !!sample.attributes.aSway;
    const hasPivot = !!sample.attributes.aPivot;
    const hasDrop = !!sample.attributes.aDrop;

    const posArr = [], normArr = [], uvArr = [], colArr = [], swayArr = [], pivotArr = [], dropArr = [], idxArr = [];
    let vOffset = 0;

    for (const m of grp.items) {
      const g = m.geometry;
      const p = g.attributes.position;
      const n = hasNorm ? g.attributes.normal : null;
      const uv = hasUv ? g.attributes.uv : null;
      const col = hasCol ? g.attributes.color : null;
      const sw = hasSway ? g.attributes.aSway : null;
      const pv = hasPivot ? g.attributes.aPivot : null;
      const dr = hasDrop ? g.attributes.aDrop : null;
      nMat.getNormalMatrix(m.matrixWorld);

      for (let i = 0; i < p.count; i++) {
        vTmp.fromBufferAttribute(p, i).applyMatrix4(m.matrixWorld);
        posArr.push(vTmp.x, vTmp.y, vTmp.z);
        if (n) { nTmp.fromBufferAttribute(n, i).applyMatrix3(nMat).normalize(); normArr.push(nTmp.x, nTmp.y, nTmp.z); }
        if (uv) uvArr.push(uv.getX(i), uv.getY(i));
        if (col) colArr.push(col.getX(i), col.getY(i), col.getZ(i));
        if (sw) swayArr.push(sw.getX(i), sw.getY(i), sw.getZ(i));
        if (pv) { vTmp.fromBufferAttribute(pv, i).applyMatrix4(m.matrixWorld); pivotArr.push(vTmp.x, vTmp.y, vTmp.z); }
        if (dr) dropArr.push(dr.getX(i), dr.getY(i), dr.getZ(i));
      }
      if (g.index) {
        for (let i = 0; i < g.index.count; i++) idxArr.push(vOffset + g.index.getX(i));
      } else {
        for (let i = 0; i < p.count; i++) idxArr.push(vOffset + i);
      }
      vOffset += p.count;
      toDetach.push(m);
    }

    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.Float32BufferAttribute(posArr, 3));
    if (hasNorm) mg.setAttribute('normal', new T.Float32BufferAttribute(normArr, 3));
    if (hasUv) mg.setAttribute('uv', new T.Float32BufferAttribute(uvArr, 2));
    if (hasCol) mg.setAttribute('color', new T.Float32BufferAttribute(colArr, 3));
    if (hasSway) mg.setAttribute('aSway', new T.Float32BufferAttribute(swayArr, 3));
    if (hasPivot) mg.setAttribute('aPivot', new T.Float32BufferAttribute(pivotArr, 3));
    if (hasDrop) mg.setAttribute('aDrop', new T.Float32BufferAttribute(dropArr, 3));
    mg.setIndex(idxArr);

    const bm = new T.Mesh(mg, grp.mat);
    bm.castShadow = grp.castShadow;
    bm.receiveShadow = true;
    if (grp.depthMat) bm.customDepthMaterial = grp.depthMat;
    batchContainer.add(bm);
  }

  for (const m of toDetach) {
    if (m.parent) m.parent.remove(m);
    if (m.geometry) m.geometry.dispose();
  }
})();

// ----------------------------------------------------------------------------
// Explicit minimal window.* bridges consumed by wildlife_engine.js / render_loop.js / zone 06
// (legacy animal meshes removed; cave salamander anchor exported above as window.__caveSalaAnchor)
// ----------------------------------------------------------------------------
})();

