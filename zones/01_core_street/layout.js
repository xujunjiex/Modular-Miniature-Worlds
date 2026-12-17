// [SOURCE_SLICE L5241..L7044]

// Square section of the city, from the cut aggregate up to the street.
const ground = group(world, 0, 0, 0, '街道与地层');
staticRoots.push(ground);
const edge = 7.25;
const footprint = [[-edge,-edge],[edge,-edge],[edge,edge],[-edge,edge]];
const pondOutline = [
  [3.33,2.71],[3.63,2.98],[3.76,3.28],[4.19,3.38],[4.69,3.58],[4.86,3.89],
  [5.29,4.14],[5.46,4.61],[5.37,4.99],[5.12,5.32],[5.33,5.78],[5.08,6.23],
  [4.62,6.42],[4.39,6.68],[3.78,6.72],[3.43,6.54],[3.04,6.61],[2.59,6.82],
  [2.13,6.60],[1.82,6.23],[1.71,5.84],[1.48,5.55],[1.42,5.32],[1.06,5.04],
  [1.04,4.71],[1.31,4.46],[1.51,4.25],[1.58,3.88],[1.95,3.66],[2.35,3.57],
  [2.76,3.38],[3.26,3.32],[3.30,2.99],
];
const street = [[-edge,3.16],[3.17,3.16],[3.17,-edge],[edge,-edge],[edge,edge],[-edge,edge]];
const shopFootprint = [[-6.17,-6.25],[1.56,-6.25],[1.56,1.28],[-6.17,1.28]];
const streamPath = [
  [1.47,1.04],[1.85,1.44],[2.22,1.56],[2.29,1.94],[2.75,1.92],[3.04,2.17],
  [3.06,2.44],[3.32,2.71],[3.69,2.91],[3.60,3.21],[3.32,3.34],[3.21,2.98],
  [2.94,2.80],[2.82,2.51],[2.62,2.36],[2.24,2.38],[2.02,1.98],[1.92,1.75],[1.63,1.63],[1.38,1.28],
];
const erodedTerrain=[...streamPath.slice(0,9),...pondOutline.slice(2,32),...streamPath.slice(11)];
const erodedRoad=[[3.19,2.57],[3.33,2.71],...pondOutline.slice(1,32),[3.19,3.09]];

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

surface(ground,M.earth,footprint,.020,[erodedTerrain]);
surface(ground,M.asphalt,street,.055,[erodedRoad]);
edgeWalls(ground,M.riverbed,pondOutline,pondOutline,.047,-.43,signedArea(pondOutline)>0);
surface(ground,M.riverbed,pondOutline,-.43);
const littleChannel=[...streamPath.slice(0,9),...streamPath.slice(11)];
edgeWalls(ground,M.broken,littleChannel,littleChannel,.11,-.25,signedArea(littleChannel)>0);
surface(ground,M.riverbed,littleChannel,-.25);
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
  vertexShader: `
    varying vec2 vUv;
    void main() { vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }
  `,
  fragmentShader: `
    varying vec2 vUv;
    void main() {
      vec2 p=(vUv-.5)*2.;
      vec2 q=max(abs(p-vec2(.039,-.035))-vec2(.432,.441),vec2(0.));
      float nearShadow=exp(-length(q)*24.)*.50;
      float falloff=exp(-dot(p+vec2(-.078,.034),p+vec2(-.078,.034))*5.7)*.17;
      gl_FragColor=vec4(.17,.26,.23,(nearShadow+falloff)*(1.-smoothstep(.77,1.,length(p))));
    }
  `,
}), world, false, false);
floorShadow.position.set(0.125, -4.77, -0.625);
floorShadow.scale.set(2.62, 2.68, 1);
floorShadow.rotation.x=-Math.PI/2;
floorShadow.renderOrder=-8;

function strip(parent, material, x, z, width, length, rotation, height = .060) {
  const points = [[-.5,-.50],[.34,-.49],[.40,-.37],[.50,-.34],[.49,.48],[.02,.50],[-.08,.45],[-.47,.50],[-.41,.21],[-.50,.15]]
    .map(([a,b]) => [x + a*width*Math.cos(rotation) - b*length*Math.sin(rotation),
                     z + a*width*Math.sin(rotation) + b*length*Math.cos(rotation)]);
  surface(parent,material,points,height);
}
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
  if (z<1.55) curb(3.125,z,.26,.536);
}
for (let ix=0;ix<19;ix++) {
  for (let iz=0;iz<4;iz++) {
    const x=-7.006+ix*.515, z=1.40+iz*.454;
    if ((x>1.3 && z<1.9) || inPolygon(x,z,streamPath) || random()<.075) continue;
    box(frontPavers,pick(tileColors),x,.095,z,.495,range(.095,.148),.429);
  }
}
for (let ix=0;ix<3;ix++) {
  for (let iz=0;iz<16;iz++) {
    const x=1.77+ix*.47, z=-6.95+iz*.488;
    if (!inPolygon(x,z,streamPath) && random()>.10) box(frontPavers,pick(tileColors),x,.104,z,.443,range(.10,.15),.456);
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

function planter(parent,x,z,w,d,angle=0) {
  const g=group(parent,x,.13,z);
  g.rotation.y=angle;
  box(g,M.earth,0,.23,0,w-.15,.29,d-.13);
  box(g,M.slab,0,.21,-d*.5,w,.43,.12,true);
  box(g,M.slab,0,.21,d*.5,w,.43,.12,true);
  box(g,M.slab,-w*.5,.22,0,.12,.44,d);
  box(g,M.slab,w*.5,.19,0,.12,.38,d);
}
planter(ground,-.39,2.69,1.63,.51,-.042);
planter(ground,2.75,-5.59,.59,1.25,.055);
planter(ground,-6.73,-2.08,.53,2.30,.03);

const stormDrain = group(ground,5.79,.066,2.45,'雨水口');
box(stormDrain,M.dark,0,.004,0,.34,.028,.66);
for (let i=0;i<9;i++) box(stormDrain,i%3 ? M.steel:M.rust,0,.025,-.28+i*.071,.304,.020,.027);
// [v3.2 公共资产还原] 主街被撬开的铸铁井盖（真中空井筒 + 井盖自动脱离平放；精确贴沥青路面 y=0.055）
HKProps.buildRoadSurfaceProps(ground, {
  variant: 'manholeRound', x: 4.64, y: 0.055, z: 2.65, ry: Math.PI,
  seed: 120, weathering: 0.68, openAmount: 0.88, name: '被顶开的井盖',
});

for (let i=0; i<pondOutline.length; i++) {
  const p=pondOutline[i], q=pondOutline[(i+1)%pondOutline.length];
  const stones= 1+Math.floor(V(p[0],0,p[1]).distanceTo(V(q[0],0,q[1]))*5);
  for (let j=0;j<stones;j++) {
    const f=j/stones, size=range(.061,.21);
    const x=mix(p[0],q[0],f)+range(-.076,.077), z=mix(p[1],q[1],f)+range(-.085,.085);
    cobble(ground,x,range(-.045,.055),z,size,pick(rockColors),range(.40,.79),size>.13);
  }
}
for (let i=0;i<153;i++) {
  const x=range(1.0,5.5), z=range(3.34,6.82);
  if (!inPolygon(x,z,pondOutline)) continue;
  cobble(ground,x,-.38+range(0,.045),z,range(.036,.171),pick(rockColors),.48,true);
}
for (const [x,z,r] of [[1.6,4.15,.34],[5.28,5.18,.26],[3.72,3.31,.36],[4.63,6.52,.23],[2.52,6.75,.22]]) {
  cobble(ground,x,.025,z,r,pick(rockColors),.74,true);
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

function chipRebar(parent, edgePoints, y, amount, loose = false) {
  for (let i=0; i<amount; i++) {
    const a=pick(edgePoints), b=pick(edgePoints);
    const p = a[0]===b[0] && a[1]===b[1] ? a : [mix(a[0],b[0],.13),mix(a[1],b[1],.13)];
    const reach=range(.16,.49)*(loose?1.65:1);
    const xyz=[p[0],y-range(.11,.21),p[1]];
    const tail=[xyz[0]+range(-.24,.32),xyz[1]-range(.12,.52),xyz[2]+reach];
    curve(parent,M.rust,[xyz,[xyz[0]+.02,xyz[1]-.015,xyz[2]+reach*.49],tail],range(.012,.022),10,5);
    if (random()<.29) cobble(parent,xyz[0],y-.17,xyz[2]+.02,range(.06,.15),M.broken,.72);
  }
}
chipRebar(building,livingFloor.slice(3,18),level1,29);
chipRebar(building,loftFloor.slice(3,21),level2,23);
chipRebar(building,ruinedRoof.slice(2),roof,23);

let _shardSeq = 1;
function shards(parent,x,y,z,w,h,seedOverride) {
  const s0 = (seedOverride !== undefined ? seedOverride : (_shardSeq++)) * 137.508 + x * 19.3 + y * 31.7 + z * 47.1;
  let st = Math.abs(Math.floor(s0 * 1000)) % 2147483647 || 1;
  const sr = () => { st = (st * 16807) % 2147483647; return (st - 1) / 2147483646; };
  const jr = (a, b) => a + (b - a) * sr();
  const mode = Math.floor(sr() * 6);
  const flipX = sr() < 0.5 ? -1 : 1;
  const flipY = sr() < 0.5 ? -1 : 1;
  const polys = [];
  if (mode === 0) {
    polys.push([[-.50,-.49],[-.50,.49],[-.18+jr(-.08,.08),.49],[-.32+jr(-.06,.06),.10+jr(-.08,.08)],[-.05+jr(-.06,.06),-.18+jr(-.06,.06)],[-.26+jr(-.05,.05),-.49]]);
    polys.push([[.50,-.49],[.50,.18+jr(-.08,.12)],[.28+jr(-.06,.06),.04+jr(-.06,.06)],[.36+jr(-.05,.05),-.22+jr(-.05,.05)],[.12+jr(-.06,.06),-.49]]);
  } else if (mode === 1) {
    polys.push([[-.50,-.49],[-.50,-.05+jr(-.10,.15)],[-.22+jr(-.06,.06),-.18+jr(-.06,.06)],[-.02+jr(-.06,.06),-.04+jr(-.08,.08)],[.18+jr(-.06,.06),-.24+jr(-.05,.05)],[.50,-.08+jr(-.08,.12)],[.50,-.49]]);
    polys.push([[-.50,.49],[-.12+jr(-.08,.08),.49],[-.34+jr(-.06,.06),.24+jr(-.06,.06)],[-.50,.18+jr(-.06,.06)]]);
  } else if (mode === 2) {
    polys.push([[-.50,.49],[.08+jr(-.10,.10),.49],[-.15+jr(-.06,.06),.26+jr(-.06,.06)],[-.30+jr(-.05,.05),.30+jr(-.05,.05)],[-.50,.05+jr(-.08,.08)]]);
    polys.push([[.50,.49],[.50,-.04+jr(-.10,.10)],[.30+jr(-.06,.06),.14+jr(-.06,.06)],[.20+jr(-.06,.06),.49]]);
    polys.push([[-.50,-.49],[-.50,-.18+jr(-.06,.06)],[-.25+jr(-.06,.06),-.32+jr(-.05,.05)],[-.08+jr(-.06,.06),-.49]]);
  } else if (mode === 3) {
    polys.push([[-.50,-.49],[-.50,.49],[.10+jr(-.10,.08),.49],[-.04+jr(-.06,.06),.16+jr(-.08,.08)],[.14+jr(-.06,.06),-.14+jr(-.06,.06)],[-.12+jr(-.06,.06),-.49]]);
    polys.push([[.50,.49],[.50,.15+jr(-.08,.08)],[.30+jr(-.05,.05),.30+jr(-.05,.05)],[.25+jr(-.06,.06),.49]]);
  } else if (mode === 4) {
    polys.push([[-.50,.49],[.50,.49],[.50,.14+jr(-.08,.08)],[.22+jr(-.06,.06),.28+jr(-.06,.06)],[.02+jr(-.06,.06),.08+jr(-.06,.06)],[-.24+jr(-.06,.06),.26+jr(-.06,.06)],[-.50,.06+jr(-.08,.08)]]);
    polys.push([[.50,-.49],[.50,-.16+jr(-.06,.06)],[.22+jr(-.06,.06),-.34+jr(-.05,.05)],[.04+jr(-.06,.06),-.49]]);
  } else {
    polys.push([[-.50,-.49],[-.50,.32+jr(-.08,.08)],[-.30+jr(-.05,.05),.18+jr(-.05,.05)],[-.36+jr(-.05,.05),-.12+jr(-.05,.05)],[-.14+jr(-.06,.06),-.34+jr(-.05,.05)],[-.02+jr(-.06,.06),-.49]]);
    polys.push([[.50,-.49],[.50,.49],[.16+jr(-.08,.08),.49],[.30+jr(-.06,.06),.12+jr(-.08,.08)],[.12+jr(-.06,.06),-.18+jr(-.06,.06)],[.28+jr(-.05,.05),-.49]]);
  }
  const geom = [];
  for (const poly of polys) {
    const vertices = poly.map(([u,v]) => [x + u * flipX * w, y + v * flipY * h, z]);
    if (flipX * flipY < 0) vertices.reverse();
    const corners = T.ShapeUtils.triangulateShape(vertices.map(([s,t]) => new T.Vector2(s,t)), []);
    for (const face of corners) for (const index of face) geom.push(...vertices[index]);
    line(parent, vertices, glassInk);
  }
  if (geom.length > 0) {
    const glass = mesh(arbitraryGeometry(geom), M.glass, parent, false, false);
    glass.renderOrder = 1;
  }
  // 随机龟裂纹路（2~3 条）
  const cracks = 2 + Math.floor(sr() * 2);
  for (let c = 0; c < cracks; c++) {
    const p = polys[c % polys.length];
    const base = p[Math.floor(sr() * p.length)];
    const x0 = x + base[0] * flipX * w * 0.92, y0 = y + base[1] * flipY * h * 0.92;
    const x1 = x0 + jr(-0.18, 0.18) * w, y1 = y0 + jr(-0.18, 0.18) * h;
    const x2 = x1 + jr(-0.14, 0.14) * w, y2 = y1 + jr(-0.14, 0.14) * h;
    line(parent, [[x0, y0, z + 0.003], [x1, y1, z + 0.003], [x2, y2, z + 0.003]], glassInk);
  }
}
function shardsHorizontal(parent, x, y, z, w, d, seedOverride) {
  const g = group(parent, x, y, z);
  g.rotation.x = -Math.PI / 2;
  shards(g, 0, 0, 0, w, d, seedOverride);
}

function completeWindow(parent,x,y,z,w,h, number) {
  const frame=M.steel;
  box(parent,M.slab,x,y-h*.53,z,w+.23,.12,.24);
  for (const s of [-1,1]) {
    box(parent,frame,x+s*w*.5,y,z,.062,h+.065,.075);
    box(parent,frame,x,y+s*h*.5,z,w,.060,.075);
  }
  if (number%3!==1) {
    const rail=box(parent,number%3 ? M.dark:frame,x+w*.02,y,z,.032,h,.067);
    rail.rotation.z=number%3 ? .027 : -.037;
  }
  if (number%4!==2) box(parent,frame,x,y-h*.061,z,w,.033,.062);
  shards(parent,x,y,z,w,h);
}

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

// [v62b] 真实凹陷水泥粉刷剥落露砖（贴合墙色的紧致撕裂厚唇边 + 温润浅灰旧砂浆底槽 + 凹陷风化红砖）
function brickReveal(parent, x, y, z, w, h, angle = 0) {
  const g = group(parent, x, y, z);
  g.rotation.y = angle;
  const rx = Math.max(0.24, w * 0.72), ry = Math.max(0.22, h * 0.62);
  const seed = Math.abs(Math.round(x * 37 + y * 53 + z * 19)) + 7;
  let s = seed >>> 0;
  const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const N = 18;
  const holePts = [], outerPts = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * TAU;
    const jag = 0.76 + rn() * 0.38;
    const hx = Math.cos(a) * rx * jag;
    const hy = Math.sin(a) * ry * jag;
    holePts.push(new T.Vector2(hx, hy));
    // 紧致撕裂唇边（仅比破口宽 7%~12%，且用同墙粉刷材质 M.wall，彻底告别大块灰色贴片感！）
    outerPts.push(new T.Vector2(hx * (1.07 + rn() * 0.05), hy * (1.07 + rn() * 0.05)));
  }

  // 1) 温润浅灰褐旧砂浆底槽（即使在背光北墙也呈现自然水泥砂浆质感，绝不发黑）
  const mortarMat = toon(0x888072, { paint: 'rough' });
  const shBack = new T.Shape(holePts);
  const geoBack = new T.ShapeGeometry(shBack);
  const mBack = mesh(geoBack, mortarMat, g, false, true);
  mBack.position.set(0, h * 0.46, 0.006);

  // 2) 严格收束在破口内部、低于粉刷撕裂唇边的风化旧红砖（深浅错落、自然咬合至边缘）
  const brickA = toon(0x94523e, { paint: 'rough' });
  const brickB = toon(0x7f4536, { paint: 'rough' });
  const brickC = toon(0xa4624b, { paint: 'rough' });
  const brickPoly = holePts.map(v => [v.x * 0.96, v.y * 0.96 + h * 0.46]);
  const rows = Math.max(3, Math.ceil((ry * 2.2) / 0.088));
  for (let r = 0; r < rows; r++) {
    const by = h * 0.46 + (r - (rows - 1) * 0.5) * 0.086;
    const xOff = (r % 2) * 0.082;
    for (let bx = -rx * 1.15; bx <= rx * 1.15; bx += 0.164) {
      const px = bx + xOff;
      if (!inPolygon(px, by, brickPoly)) continue;
      if (rn() < 0.10) continue; // 偶发碎落缺砖露砂浆
      const bm = rn() < 0.42 ? brickA : (rn() < 0.74 ? brickB : brickC);
      const bw = 0.142 + rn() * 0.014, bh = 0.068 + rn() * 0.008, bd = 0.010 + rn() * 0.005;
      const bk = box(g, bm, px, by, 0.008 + bd * 0.5, bw, bh, bd, false);
      bk.rotation.z = (rn() - 0.5) * 0.036;
    }
  }

  // 3) 紧致 2.4cm 厚锯齿状撕裂粉刷唇边（同墙粉刷色 M.wall，高于砖面形成真实凹陷断面！）
  const shLip = new T.Shape(outerPts);
  shLip.holes.push(new T.Path(holePts.slice().reverse()));
  const geoLip = new T.ExtrudeGeometry(shLip, { depth: 0.023, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 });
  const mLip = mesh(geoLip, M.concrete, g, true, true);
  mLip.position.set(0, h * 0.46, 0.002);

  // 4) 2 条从剥落口尖角向外延伸的细微墙体龟裂纹
  const crackM = toon(0x525552);
  for (let c = 0; c < 2; c++) {
    const p0 = holePts[(c * 8 + 2) % N];
    const ang = Math.atan2(p0.y, p0.x);
    const len = 0.18 + rn() * 0.22;
    const midX = p0.x + Math.cos(ang + 0.22) * len * 0.48, midY = p0.y + h * 0.46 + Math.sin(ang + 0.22) * len * 0.48;
    const endX = p0.x + Math.cos(ang - 0.12) * len, endY = p0.y + h * 0.46 + Math.sin(ang - 0.12) * len;
    curve(g, crackM, [[p0.x * 1.04, p0.y + h * 0.46, 0.010], [midX, midY, 0.009], [endX, endY, 0.008]], 0.005, 5, 4);
  }
}


// [v62] 零悬空攀墙/入窗藤蔓生成器：每片叶子基部 100% 焊死在主藤/侧枝精确曲线点上，绝无悬浮叶！
function buildGroundedWallVine(parent, points, opts = {}) {
  const g = group(parent, 0, 0, 0, '零悬空藤蔓');
  const face = opts.face || V(0, 0.15, -1);
  const baseW = opts.leafSize || 0.115;
  const flowerProb = opts.flowerProb || 0.05;
  const seed = opts.seed || 41;
  let s = seed >>> 0;
  const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };

  const addBranch = (pts, r0, r1, leafCount, sizeMul) => {
    const vecs = pts.map(p => V(p[0], p[1], p[2]));
    const path = new T.CatmullRomCurve3(vecs);
    const radii = pts.map((_, i) => mix(r0, r1, i / Math.max(1, pts.length - 1)));
    taper(g, stemM, pts, radii, { sides: 6 });

    const leafBuf = foliageBuffer();
    const flwBuf = foliageBuffer();
    for (let i = 1; i <= leafCount; i++) {
      const t = i / (leafCount + 1);
      const pt = path.getPoint(t);
      const tan = path.getTangent(t).normalize();
      const side = new T.Vector3().crossVectors(tan, face);
      if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
      side.normalize();
      const sign = (i % 2 === 0 ? 1 : -1);
      // 叶片大小随茎端自然递减（基部成熟大叶 -> 嫩梢小叶）
      const lScale = baseW * sizeMul * (1.12 - t * 0.48) * (0.82 + rn() * 0.36);
      // 叶柄方向从主茎精确点 pt 直接伸出（origin === pt，100% 物理相连零悬空！）
      const dir = side.clone().multiplyScalar(sign * (0.72 + rn() * 0.25))
        .addScaledVector(tan, 0.32 + rn() * 0.25)
        .addScaledVector(face, 0.26 + rn() * 0.16)
        .normalize();
      const tip = pt.clone().addScaledVector(dir, lScale * 1.18);
      const col = greens[clamp(Math.floor(1 + rn() * 5), 0, greens.length - 1)];
      leaf(leafBuf, pt, tip, lScale * 0.78, col, face, 'ivy');

      // 偶发贴茎对生副叶
      if (i % 3 === 0) {
        const dir2 = side.clone().multiplyScalar(-sign * 0.65)
          .addScaledVector(tan, 0.22)
          .addScaledVector(face, 0.30)
          .normalize();
        const tip2 = pt.clone().addScaledVector(dir2, lScale * 0.85);
        leaf(leafBuf, pt, tip2, lScale * 0.58, greens[clamp(Math.floor(2 + rn() * 4), 0, greens.length - 1)], face, 'ivy');
      }
      if (rn() < flowerProb && t > 0.25) {
        const fCol = roseColors[Math.floor(rn() * roseColors.length)];
        const fDir = face.clone().addScaledVector(side, sign * 0.35).normalize();
        leaf(flwBuf, pt, pt.clone().addScaledVector(fDir, lScale * 0.52), lScale * 0.44, fCol, face, 'round');
      }
    }
    flushLeaves(leafBuf, leafM, g);
    flushLeaves(flwBuf, leafM, g, false);
    return path;
  };

  const mainPath = addBranch(points, opts.r0 || 0.022, opts.r1 || 0.007, opts.leafCount || 26, 1.0);
  // 可选侧枝（直接从主藤曲线精确节点分叉）
  if (opts.subBranches) {
    for (const sb of opts.subBranches) {
      const p0 = mainPath.getPoint(sb.t);
      const subPts = [[p0.x, p0.y, p0.z], ...sb.offsets.map(o => [p0.x + o[0], p0.y + o[1], p0.z + o[2]])];
      addBranch(subPts, 0.011, 0.004, sb.leaves || 9, 0.76);
    }
  }
  return g;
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
plaque(storefront,2.31,.493,0,.01,.080,vintagePrint('みずき商店','飲料・日用品','#c8b286','#476253',true));

const interiorPlacard=vintagePrint('水辺の町','窓をあけよう','#ddd0ac','#785746',true,280,360);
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
const bookColors=[M.jade,M.red,M.oak,M.cream,M.cold,M.steel];
const tapestry=toon(0xb59970,{paint:'tile'});
const upholstery=toon(0xb19c62,{paint:'tile'});
const seatCloth=toon(0xc2a574,{paint:'tile'});
const bottleColors=[0xe6ae63,0x86bab2,0xc57a68,0x8ca77a,0xd2d5a7].map((c)=>toon(c,{paint:'rust'}));

function book(parent,x,y,z,angle=0) {
  const w=range(.09,.19), d=range(.12,.23), h=range(.027,.061);
  const g=group(parent,x,y,z);
  g.rotation.y=angle;
  box(g,M.paper,0,0,0,w-.011,h,d-.013);
  const bookColor=pick(bookColors);
  box(g,bookColor,0,-h*.51,0,w,.012,d);
  box(g,bookColor,0,h*.51,0,w,.013,d);
  box(g,bookColor,-w*.48,0,0,.016,h,d);
  return g;
}

function sheet(parent,x,y,z,angle,sc=.16) {
  const g=group(parent,x,y,z);
  g.rotation.y=angle;
  mesh(arbitraryGeometry([
    -sc*.42,.002,-sc*.63, sc*.50,.004,-sc*.58, -sc*.50,.005,sc*.65,
    sc*.50,.004,-sc*.58, sc*.43,.047,sc*.57, -sc*.50,.005,sc*.65,
  ]),M.paper,g,false,true);
  for (let i=0;i<4;i++) {
    const z=-sc*.36+i*sc*.19;
    line(g,[[-sc*.32,.012,z],[sc*(i===3?.14:.30),.016,z+.003]],lineInk);
  }
  return g;
}

function crate(parent,x,y,z,w=.56,angle=.14) {
  const g=group(parent,x,y,z);
  g.rotation.y=angle;
  box(g,M.rootDark,0,.06,0,w,.11,w*.81);
  for (let i=0; i<3; i++) {
    const h=.12+i*w*.182;
    for (const side of [-1,1]) {
      box(g,M.oak,0,h,side*w*.39,w,.086,.055);
      box(g,M.oak,side*w*.48,h,0,.052,.086,w*.78);
    }
  }
  for (const a of [-1,1]) for (const b of [-1,1]) box(g,M.wood,a*w*.43,.22,b*w*.35,.067,w*.78,.067);
  return g;
}
function rack(x,y,z,angles) {
  const g=group(furniture,x,y,z);
  g.rotation.set(...angles);
  for (const side of [-1,1]) for (const back of [-1,1]) {
    box(g,M.rust,side*.535,.84,back*.24,.046,1.68,.053);
    for (let i=0;i<6;i++) box(g,M.dark,side*.534,.24+i*.225,back*.266,.023,.036,.004);
  }
  for (let shelf=0; shelf<4; shelf++) {
    const board=box(g,shelf%2?M.cold:M.steel,0,.19+shelf*.39,0,1.124,.041,.53);
    if(shelf===2) board.rotation.z=.085;
    for (let i=0;i<3;i++) {
      if(random()<.29) continue;
      book(g,-.39+i*.31+range(-.09,.10),.244+shelf*.39,range(-.135,.135),range(-.6,.67));
      if(shelf<3 && random()<.45) {
        const x=-.38+i*.35,z=range(-.2,-.03),y=.227+shelf*.39;
        buildLatheBottle(g, pick(bottleColors), x, y, z, { r: 0.036, h: 0.165, capMat: M.cream, labelMat: M.paper });
      }
    }
  }
  return g;
}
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
  seed: 146, weathering: 0.45, name: '商店搪瓷吊灯',
});

// 1F 西墙饮料/零食货架：每次加载用 Math.random() 真实随机刷新可拾取瓶罐与空位
const shopDrinkShelf = group(furniture, -5.69, 0.35, -2.35, '商店西墙饮料货架');
box(shopDrinkShelf, M.rootDark, -0.175, 0.78, 0, 0.035, 1.56, 1.20);
for (const sz of [-0.585, 0.585]) {
  box(shopDrinkShelf, M.wood, 0, 0.78, sz, 0.42, 1.56, 0.035);
}
for (const sy of [0.06, 0.54, 1.02]) {
  box(shopDrinkShelf, M.oak, 0.02, sy, 0, 0.40, 0.040, 1.16);
}
box(shopDrinkShelf, M.wood, 0.02, 1.56, 0, 0.42, 0.040, 1.20);
window.__zoneShelfPickups = window.__zoneShelfPickups || [];
// effects 容器在本文件稍后（水面前）才创建，拾取物先收集、稍后统一挂入 effects
const shopShelfPickupItems = [];
(function populateRandomizedShopShelf() {
  const shelfTemplates = [
    {
      name: '昭和波子汽水瓶', story: '贴着夏日祭典标签的蓝玻璃弹珠汽水瓶，瓶口还封着银色锡纸。',
      matType: 'ceramic', h: 0.205, r: 0.032, lieFlat: true,
      build: (g, col) => buildLatheBottle(g, toon(col), 0, 0, 0, { r: 0.032, h: 0.205, capMat: M.cream, labelMat: M.paper }),
      colors: [0x3d8ea8, 0x4ca896, 0x5682b8],
    },
    {
      name: '绿灯抹茶瓶', story: '深绿色玻璃瓶里装着自家煎茶，瓶身的手写价签已经被雨水晕开。',
      matType: 'ceramic', h: 0.220, r: 0.036, lieFlat: true,
      build: (g, col) => buildLatheBottle(g, toon(col), 0, 0, 0, { r: 0.036, h: 0.220, capMat: M.red, labelMat: M.cream }),
      colors: [0x2d5e3a, 0x3b6e5c, 0x486a3c],
    },
    {
      name: '蜜柑果汁瓶', story: '宽肩玻璃瓶里剩下半瓶沉甸甸的蜜柑果汁，瓶底积着细细的果肉。',
      matType: 'ceramic', h: 0.190, r: 0.040, lieFlat: true,
      build: (g, col) => buildLatheBottle(g, toon(col), 0, 0, 0, { r: 0.040, h: 0.190, capMat: M.yellow, labelMat: M.paper }),
      colors: [0xd8742c, 0xe09b42, 0xc45a2a],
    },
    {
      name: '复古珈琲铁罐', story: '印着「みずき商店」的深红铁皮咖啡罐，罐盖边缘已经泛起一圈褐锈。',
      matType: 'can', h: 0.125, r: 0.034, lieFlat: true,
      build: (g, col) => {
        cylinder(g, toon(col), [0, 0.005, 0], [0, 0.118, 0], 0.034, 12);
        cylinder(g, M.steel, [0, 0.116, 0], [0, 0.125, 0], 0.032, 12);
        cylinder(g, M.cream, [0, 0.038, 0], [0, 0.088, 0], 0.035, 12);
      },
      colors: [0x8b3a2e, 0x3e4d63, 0xb06a32],
    },
    {
      name: '哈密瓜汽水罐', story: '昭和末期配色的甜瓜汽水铝罐，拉环还在，摇一摇已经空了。',
      matType: 'can', h: 0.115, r: 0.032, lieFlat: true,
      build: (g, col) => {
        cylinder(g, toon(col), [0, 0.004, 0], [0, 0.108, 0], 0.032, 12);
        cylinder(g, M.steel, [0, 0.106, 0], [0, 0.115, 0], 0.030, 12);
        cylinder(g, M.yellow, [0, 0.032, 0], [0, 0.078, 0], 0.033, 12);
      },
      colors: [0x4ca896, 0xd4b448, 0x6aa84f],
    },
    {
      name: '駄菓子纸袋', story: '印着粗点心铺贴纸的牛皮纸袋，里面还剩几块裹着糖霜的炸面果。',
      matType: 'paper', h: 0.065, r: 0.078, lieFlat: false,
      build: (g, col) => {
        rounded(g, toon(col), 0, 0.032, 0, 0.150, 0.062, 0.095, 0.012);
        rounded(g, M.cream, 0.012, 0.052, 0.050, 0.090, 0.022, 0.008, 0.003);
      },
      colors: [0xb69464, 0xc8a86c, 0x9a7a4c],
    },
  ];
  for (let row = 0; row < 3; row++) {
    const shelfY = 0.35 + 0.06 + row * 0.48 + 0.022;
    for (let slot = 0; slot < 5; slot++) {
      // 每次加载约 22% 空位 + 随机款式/随机颜色 + 轻微摆位抖动
      if (Math.random() < 0.22) continue;
      const tpl = shelfTemplates[Math.floor(Math.random() * shelfTemplates.length)];
      const col = tpl.colors[Math.floor(Math.random() * tpl.colors.length)];
      const bx = -5.66 + (Math.random() - 0.5) * 0.05;
      const bz = -2.35 - 0.46 + slot * 0.23 + (Math.random() - 0.5) * 0.035;
      const itemG = new T.Group();
      itemG.name = `商店货架_${tpl.name}_${row}_${slot}`;
      itemG.userData.noMerge = true;
      itemG.position.set(bx, shelfY, bz);
      itemG.rotation.y = (Math.random() - 0.5) * 0.7;
      tpl.build(itemG, col);
      itemG.traverse((ch) => { if (ch.isMesh) ch.userData.noMerge = true; });
      shopShelfPickupItems.push(itemG);
      window.__zoneShelfPickups.push({
        obj: itemG,
        name: tpl.name,
        story: tpl.story,
        physOpts: {
          hx: tpl.r, hy: tpl.h * 0.5, hz: tpl.r,
          cy: tpl.h * 0.5, r: Math.max(0.065, tpl.r * 1.45),
          mass: tpl.matType === 'can' ? 0.22 : (tpl.matType === 'paper' ? 0.12 : 0.34),
          matType: tpl.matType,
          buoyant: tpl.matType === 'can' || tpl.matType === 'paper',
          restEuler: tpl.lieFlat ? [Math.PI * 0.5, 0] : [0, 0],
          restHy: tpl.lieFlat ? tpl.r : 0.032,
        },
      });
    }
  }
})();

const freezer=group(furniture,-3.18,.365,.19,'锈蚀冰柜');
freezer.rotation.y=-.178;
rounded(freezer,M.cold,0,.35,0,1.22,.68,.66,.058);
box(freezer,M.steel,0,.43,.333,1.075,.115,.027,true);
box(freezer,M.jade,0,.274,.347,1.09,.095,.019);
for (let i=0;i<7;i++) box(freezer,M.dark,-.512,.105+i*.041,.35,.124,.017,.014);
box(freezer,M.dark,0,.708,0,1.14,.061,.592);
for (const side of [-1,1]) {
  box(freezer,M.cream,side*.588,.754,0,.069,.066,.687);
  box(freezer,M.steel,0,.754,side*.31,1.13,.054,.048);
}
const iceLid=group(freezer,.305,.764,-.091);
iceLid.rotation.x=-.58;
box(iceLid,M.steel,0,.0,-.24,.59,.043,.481);
box(iceLid,M.cream,0,.020,-.274,.54,.020,.36);
box(iceLid,M.dark,0,.045,-.415,.212,.030,.030);
plaque(freezer,.59,.147,.182,.463,.352,vintagePrint('冷菓','アイスクリーム','#a9c1a2','#476f63',false,256,128));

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

const piano=group(furniture,-3.53,2.687,-1.39,'旧钢琴');
piano.rotation.y=-.125;
rounded(piano,M.wood,0,.596,-.17,1.38,1.192,.49,.029);
rounded(piano,M.rootDark,0,1.191,-.166,1.45,.076,.544,.018);
box(piano,M.oak,0,.973,.082,1.19,.278,.039,true);
box(piano,M.wood,0,.598,.16,1.42,.146,.32);
for(let i=0;i<25;i++) {
  const x=-.554+i*.046;
  box(piano,M.cream,x,.68,.239,.043,.022,.223);
  if(i%7!==2 && i%7!==6 && i<24) box(piano,M.dark,x+.026,.701,.194,.024,.026,.142);
}
for(const x of [-.614,.615]) box(piano,M.wood,x,.31,.288,.084,.557,.067);
for(let i=0;i<3;i++) box(piano,M.rust,-.09+i*.085,.113,.155,.037,.024,.114);
const score=group(piano,-.045,.992,.116);
score.rotation.x=-.24;
box(score,M.paper,-.093,0,0,.181,.218,.017);
box(score,M.paper,.091,0,-.007,.184,.221,.016);
for(let i=0;i<8;i++) line(score,[[-.161,.081-i*.021,.012],[.155,.081-i*.021,.012]],lineInk);
const stool=group(furniture,-3.82,2.698,-.742);
stool.rotation.y=.32;
rounded(stool,M.red,0,.352,0,.451,.081,.33,.03);
for(const x of [-.18,.18]) for(const z of [-.125,.125]) box(stool,M.wood,x,.171,z,.048,.33,.049);

function clockFace(parent,x,y,z,r,tilt,angle=0) {
  const g=group(parent,x,y,z);
  g.rotation.y=angle; g.rotation.z=tilt;
  cylinder(g,M.cream,[0,0,-.03],[0,0,.021],r,30);
  torus(g,M.wood,0,0,.023,r,.025);
  for(let i=0;i<12;i++){
    const phase=i*TAU/12;
    const mark=box(g,M.dark,Math.sin(phase)*r*.82,Math.cos(phase)*r*.82,.028,.013,i%3? r*.09:r*.16,.009);
    mark.rotation.z=-phase;
  }
  line(g,[[0,0,.042],[.036,r*.68,.042]],crackInk);
  line(g,[[0,0,.042],[-r*.45,.025,.042]],crackInk);
  ellipsoid(g,M.rust,0,0,.038,.017,.017,.009);
}
clockFace(furniture,-5.885,4.54,-1.1,.225,-.21,Math.PI/2);
clockFace(furniture,-2.28,2.11,-5.897,.167,.19);

const hangingLight=group(furniture,-3.29,2.28,-2.03);
curve(hangingLight,M.dark,[[0,.10,0],[.005,-.09,-.018],[.071,-.29,.026],[.18,-.47,.045]],.012,13,5);
const lamp=group(hangingLight,.18,-.47,.045);
lamp.rotation.z=.28;
mesh(new T.CylinderGeometry(.113,.239,.157,12,1,true),toon(0xb8463e,{side:T.DoubleSide,noSnow:true}),lamp);
cylinder(lamp,M.dark,[0,.06,0],[0,.154,0],.067);
ellipsoid(lamp,M.cream,0,-.099,0,.068,.091,.068);
const droppedLamp=group(furniture,-.17,.389,-1.71);
droppedLamp.rotation.set(.99,.34,.28);
mesh(new T.CylinderGeometry(.124,.278,.17,10,1,true), toon(0xebe3cf,{side:T.DoubleSide,noSnow:true}),droppedLamp);
torus(droppedLamp,M.rust,0,-.080,0,.272,.015).rotation.x=Math.PI/2;
for(let i=0;i<3;i++) cylinder(droppedLamp,M.steel,[0,.09,0],[.245*Math.cos(i*TAU/3),-.07,.245*Math.sin(i*TAU/3)],.012);
// [v3.2 公共资产还原] 8 只真中空木箱/啤酒筐/蔬果筐/翻盖纸箱（保留 origCrates 引用与 { obj, w } 契约）
const origCrates = [
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'woodCrate', x: -4.55, y: 0.35, z: -2.30, ry: 0.22,
      seed: 150, weathering: 0.66, name: '1F 旧木货箱',
    }).root, w: 0.56 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'beerCrate', x: -3.85, y: 0.35, z: -2.95, ry: -0.15,
      seed: 151, weathering: 0.72, name: '1F 啤酒筐',
    }).root, w: 0.44 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'produceCrate', x: -5.05, y: 0.35, z: -4.85, ry: 0.30,
      seed: 152, weathering: 0.60, name: '1F 蔬果周转筐',
    }).root, w: 0.52 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'cardboardBox', x: -0.30, y: 0.35, z: -2.55, ry: -0.25,
      seed: 153, weathering: 0.78, name: '1F 瓦楞纸箱',
    }).root, w: 0.48 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'woodCrate', x: -5.45, y: 2.69, z: -5.45, ry: 0.14,
      seed: 154, weathering: 0.70, name: '2F 旧木货箱',
    }).root, w: 0.56 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'cardboardBox', x: -5.60, y: 5.02, z: -1.70, ry: -0.16,
      seed: 155, weathering: 0.80, name: '3F 瓦楞纸箱',
    }).root, w: 0.48 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'beerCrate', x: -3.95, y: 5.02, z: -3.20, ry: 0.33,
      seed: 156, weathering: 0.68, name: '3F 啤酒筐',
    }).root, w: 0.44 },
  { obj: HKProps.buildCratesAndBoxes(furniture, {
      variant: 'produceCrate', x: -5.20, y: 5.02, z: -5.45, ry: -0.17,
      seed: 157, weathering: 0.74, name: '3F 蔬果周转筐',
    }).root, w: 0.52 },
];
// [v3.2 公共资产还原] 3F 阁楼阅览课桌 + 成套学童椅（显式贴合 3F 楼板 y=5.02，接入可撞击刚体）
const { root: atticDesk } = HKProps.buildTablesAndDesks(furniture, {
  variant: 'schoolDesk', x: -4.97, y: 5.02, z: -3.40, ry: -0.43,
  seed: 142, weathering: 0.58, name: '阁楼的读书桌',
});
const { root: atticChair } = HKProps.buildSeating(furniture, {
  variant: 'schoolChair', x: -4.70, y: 5.02, z: -2.78, ry: -2.64,
  seed: 143, weathering: 0.62, name: '阁楼旧木椅',
});
// 课桌顶面高度 y = 5.02 + 0.733 = 5.753，书本纸张全部随桌体局部坐标移动不浮空
book(atticDesk, -0.20, 0.752, -0.05, 0.23);
book(atticDesk, -0.19, 0.792, -0.06, -0.35);
sheet(atticDesk, 0.16, 0.750, 0.06, 0.51, 0.177);
// [v3.2 公共资产还原] 3F 阅读室靠墙书架（本区唯一 hasKeyBook:true 机关书托）
HKProps.buildShelvingAndStorage(furniture, {
  variant: 'bookshelf', hasKeyBook: true, x: -5.72, y: 5.02, z: -4.20, ry: Math.PI / 2,
  seed: 163, weathering: 0.50, name: '阁楼旧书架',
});
picture(building,-5.888,6.38,-3.20,.41,.26,Math.PI/2,.22);
for(let i=0;i<42;i++){
  const top=i<23?.367: i<36?2.688:5.025;
  const polygon=i<23?lowerFloor:i<36?livingFloor:loftFloor;
  const x=range(-5.84,.95), z=range(-5.68,1.02);
  if(inPolygon(x,z,polygon)) {
    if(i%4) sheet(furniture,x,top+.003,z,range(0,TAU),range(.11,.22));
    else book(furniture,x,top+.024,z,range(0,TAU));
  }
}

// Objects left between the buildings and the road.
const streetObjects=group(world,0,0,0,'路边物件');
staticRoots.push(streetObjects);

// [HKProps v3.0] 破窗自动贩卖机（按真实尺寸避让后方水泥残柱 z<=1.19 且四脚稳落人行道台面）
const { root: vending } = HKProps.buildVendingMachine(streetObjects, {
  x: 1.56, y: 0.28, z: 1.54, rx: 0, ry: 0.08, rz: -0.015, scale: 0.84,
  variant: 'drinkTall', seed: 101, weathering: 0.85,
  skipWorldInteract: true, name: '破窗自动贩卖机',
});
// 贩卖机混凝土残台（顶面 y=0.28 真实承托，杜绝旧版悬空 26cm）
box(streetObjects, M.concrete, 1.56, 0.15, 1.54, 0.94, 0.26, 0.84);

// [v3.2 公共资产还原] 临街人行道可撞翻镀锌垃圾桶（精确贴地砖面 y=0.155，内置可倾倒垃圾与桶盖）
HKProps.buildUtilityBins(streetObjects, {
  variant: 'trashBin', x: -1.95, y: 0.155, z: 2.52, ry: 0.38,
  seed: 133, weathering: 0.78, name: '临街镀锌垃圾桶',
});
// [v3.2 公共资产还原] みずき商店东外立面：昭和落水管 / 壁挂电表箱 / 三角支架空调外机
// （背面严贴 x=1.47 外墙皮，全部在墙体上；不占用室内外通行净空）
HKProps.buildWallUtilities(streetObjects, {
  variant: 'drainPipeSet', x: 1.47, y: 0.33, z: -5.95, ry: Math.PI / 2,
  seed: 134, weathering: 0.80, name: '商店东墙落水管',
});
HKProps.buildPipesAndValves(streetObjects, {
  variant: 'wallMeterBox', x: 1.47, y: 1.62, z: -5.45, ry: Math.PI / 2,
  seed: 135, weathering: 0.76, name: '商店东墙电表箱',
});
HKProps.buildAcOutdoorUnit(streetObjects, {
  variant: 'wallBracket', x: 1.47, y: 2.35, z: -4.95, ry: Math.PI / 2,
  seed: 136, weathering: 0.82, name: '商店东墙空调外机',
});

const kiosk=group(streetObjects,-5.76,.17,2.33,'被藤蔓吞没的报刊亭');
kiosk.rotation.y=.115;
rounded(kiosk,M.wood,0,.64,0,1.44,1.27,.91,.042);
box(kiosk,M.jade,0,.335,.468,1.43,.65,.063,true);
box(kiosk,M.dark,0,.946,.461,1.25,.479,.035);
for (let i=0; i<12; i++) box(kiosk,i%4?M.steel:M.rust,-.613+i*.11,.999,.477,.049,.456,.028);
for (let column=0; column<5; column++) {
  const sq=box(kiosk,column%2?M.paper:M.cream,-.478+column*.235,.743,.496,.174,.284,.033);
  sq.rotation.z=range(-.15,.14);
  for(let i=0;i<5;i++) box(kiosk,column%2?M.jade:M.wood,-.478+column*.235,.805-i*.028,.515,.118,.009,.003);
}
box(kiosk,M.oak,0,.615,.598,1.50,.064,.25,true);
const roofRidge=box(kiosk,M.steel,0,1.355,0,1.65,.12,1.12,true);
roofRidge.rotation.x=.055;
for(let i=0;i<16;i++) {
  const rid=box(kiosk,i%5?M.jade:M.rust,-.81+i*.107,1.424,-.012,.056,.041,1.14);
  rid.rotation.x=.055;
}
const awning=group(kiosk,0,1.295,.46);
awning.rotation.x=.255;
for(let i=0;i<9;i++) {
  box(awning,i%2?M.cream:M.oak,-.716+i*.179,0,.240,.175,.033,.486);
  box(awning,i%2?M.cream:M.oak,-.716+i*.179,-.055,.486,.173,.096,.025);
}
plaque(kiosk,1.03,.181,0,1.182,.468,vintagePrint('新聞・雑誌','','#d4bd88','#586b56',true,400,104));

function tire(parent,x,y,z,r,flat=false) {
  const tg=group(parent,x,y,z);
  const wheel=torus(tg,M.rubber,0,0,0,r*.78,r*.24,28);
  if(flat) wheel.rotation.x=Math.PI/2;
  for(let i=0;i<22;i++) {
    const a=i*TAU/22;
    const detail=flat
      ? box(tg,M.dark,Math.cos(a)*r*.95,0,Math.sin(a)*r*.95,r*.133,r*.245,r*.145)
      : box(tg,M.dark,Math.cos(a)*r*.95,Math.sin(a)*r*.95,0,r*.126,r*.129,r*.252);
    if(flat) detail.rotation.y=-a;
    else detail.rotation.z=a;
  }
  return tg;
}
function loftCar(parent,widths,sections,material) {
  const vertices=[];
  for(let s=0;s<sections.length-1;s++) {
    const [x,bottom,shoulder,top]=sections[s], [xx,bb,ss,tt]=sections[s+1];
    const ring=(u,a,b,c,w)=>[[u,a,-w*.82],[u,b,-w],[u,c,-w*.78],[u,c,w*.78],[u,b,w],[u,a,w*.82]];
    const left=ring(x,bottom,shoulder,top,widths[s]), right=ring(xx,bb,ss,tt,widths[s+1]);
    for(let j=0;j<6;j++) {
      const k=(j+1)%6;
      vertices.push(...left[j],...left[k],...right[j],...right[j],...left[k],...right[k]);
    }
    if(s===0) for(let j=1;j<5;j++) vertices.push(...left[0],...left[j+1],...left[j]);
    if(s===sections.length-2) for(let j=1;j<5;j++) vertices.push(...right[0],...right[j],...right[j+1]);
  }
  const body=mesh(arbitraryGeometry(vertices),material,parent);
  outline(body,lineInk,33);
  return body;
}
const car=group(streetObjects,-4.42,.141,4.98,'半埋旧汽车');
car.rotation.set(.031,.226,-.112);
const bodyPaint=toon(0xb96e52,{paint:'rust'});
const roofPaint=toon(0xc3a375,{paint:'rust'});
loftCar(car,[.65,.73,.74,.74,.73,.66],[
  [-1.65,.049,.425,.503],[-1.45,-.02,.522,.597],[-.89,-.06,.559,.633],
  [.74,-.045,.548,.615],[1.43,-.047,.484,.555],[1.64,.055,.372,.465],
],bodyPaint);
loftCar(car,[.565,.572,.562,.55,.565],[
  [-1.12,.579,.615,.631],[-.75,.594,.793,1.044],[-.54,.614,.916,1.111],
  [.52,.612,.93,1.105],[1.06,.583,.619,.646],
],M.pane);
loftCar(car,[.456,.510,.510,.455],[
  [-.77,1.027,1.06,1.071],[-.58,1.072,1.126,1.138],[.47,1.067,1.123,1.136],[.59,1.024,1.038,1.054],
],roofPaint);
for(const side of [-1,1]){
  for (const x of [-1.05,1.03]) {
    tire(car,x,.075,side*.689,.348);
    cylinder(car,M.steel,[x,.075,side*.701],[x,.075,side*.753],.164,18);
    cylinder(car,M.rust,[x,.075,side*.754],[x,.075,side*.772],.088,14);
    for(let j=0;j<5;j++) {
      const a=j*TAU/5;
      cylinder(car,M.dark,[x+Math.sin(a)*.109,.075+Math.cos(a)*.109,side*.773],[x+Math.sin(a)*.109,.075+Math.cos(a)*.109,side*.788],.022,6);
    }
  }
  for(const [a,b,c,d] of [[-1.09,.613,-.68,1.061],[-.255,.615,-.249,1.10],[.945,.603,.50,1.067]]){
    cylinder(car,M.cream,[a,b,side*.551],[c,d,side*.435],.019,6);
  }
  const rocker=box(car,M.cream,-.04,.383,side*.723,2.93,.034,.025);
  rocker.rotation.z=-.023;
  for(const x of [-.62,.29]){
    box(car,M.rust,x,.272,side*.702,.014,.218,.015);
    box(car,M.steel,x-.16,.493,side*.737,.154,.031,.024);
  }
  ellipsoid(car,M.steel,.79,.630,side*.741,.118,.073,.056, smoothStone);
  cylinder(car,M.dark,[.72,.61,side*.583],[.79,.622,side*.744],.015,6);
  ellipsoid(car,M.coral,-1.627,.354,side*.484,.038,.083,.118,smoothStone);
}
for(const z of [-.433,.433]){
  cylinder(car,M.cream,[1.617,.342,z],[1.657,.342,z],.113,18);
  cylinder(car,M.pane,[1.655,.342,z],[1.676,.342,z],.081,18);
}
rounded(car,M.steel,1.638,.194,0,.088,.105,1.366,.041);
rounded(car,M.steel,-1.618,.183,0,.088,.098,1.35,.037);
box(car,M.rubber,1.676,.327,0,.029,.161,.608,true);
for(let j=0;j<5;j++) box(car,M.steel,1.697,.267+j*.037,0,.016,.009,.541);
box(car,M.cream,1.699,.156,0,.031,.106,.287,true);
line(car,[[-.59,1.024,.459],[-.654,.881,.492],[-.465,.724,.542],[-.538,.691,.551]],glassInk);
line(car,[[.579,1.038,.452],[.706,.918,.467],[.655,.843,.492],[.927,.705,.542]],glassInk);
for(let i=0;i<14;i++) {
  cobble(car,range(-.60,.49),range(1.103,1.135),range(-.28,.29),range(.12,.28),M.earth,.30,true);
}
tire(streetObjects,-6.30,.142,5.96,.316,true);
tire(streetObjects,-6.28,.285,5.94,.31,true);
tire(streetObjects,-6.34,.417,5.982,.294,true);
const looseTire=tire(streetObjects,-5.85,.246,6.25,.27);
looseTire.rotation.set(.46,.41,.26);

const { root: bicycle } = HKProps.buildBicycle(streetObjects, {
  x: 2.90, y: 0.055, z: -1.24, ry: 0.26, variant: 'mamachari', seed: 114, weathering: 0.62, name: '旧自行车',
});

// [HKProps v3.0] 公交站牌（damageMode: leaning，与 #6 站牌 headDamage 样式去重）
const { root: bus } = HKProps.buildStreetPost(streetObjects, {
  x: 7.36, y: 0.122, z: -0.88, rx: 0.012, ry: Math.PI * 0.5 + 0.12, rz: -0.04,
  variant: 'busStop', damageMode: 'leaning', seed: 108, weathering: 0.65, name: '公交站牌',
});

const lights=group(streetObjects,7.32,.07,1.55,'歪斜信号灯');
lights.rotation.z=.105;
cylinder(lights,M.rust,[0,0,0],[0,3.43,0],.083,10);
cylinder(lights,M.steel,[0,.18,0],[0,3.42,0],.067,10);
cylinder(lights,M.dark,[0,.03,0],[0,.244,0],.122,10);
curve(lights,M.steel,[[0,3.33,0],[-.30,3.53,-.015],[-1.03,3.58,-.03],[-1.59,3.53,-.012]],.058,22,9);
cylinder(lights,M.rust,[-1.42,3.54,-.018],[-1.43,3.275,-.018],.043);
const lightBox=group(lights,-1.48,3.30,.037);
lightBox.rotation.z=-.074;
rounded(lightBox,M.dark,0,0,0,1.28,.377,.207,.053);
rounded(lightBox,M.steel,0,.001,.103,1.199,.345,.046,.029);
const redLens=new T.MeshPhongMaterial({color:0x6e3c33,emissive:0x531910,emissiveIntensity:.03,shininess:54});
const amberLens=new T.MeshPhongMaterial({color:0x937846,shininess:58});
const tealLens=new T.MeshPhongMaterial({color:0x355f58,shininess:58});
for(const [i,material] of [tealLens,amberLens,redLens].entries()) {
  const x=-.375+i*.374;
  cylinder(lightBox,M.rubber,[x,0,.121],[x,0,.159],.147,20);
  cylinder(lightBox,i===1?M.dark:material,[x,0,.154],[x,0,.166],.112,20);
  const hood=mesh(new T.CylinderGeometry(.144,.146,.196,12,1,true,-Math.PI*.50,Math.PI*1.06),toon(0x282725,{side:T.DoubleSide,noSnow:true}),lightBox);
  hood.rotation.x=Math.PI/2;
  hood.rotation.y=Math.PI/2;
  hood.position.set(x,.028,.203);
  if(i===1) {
    mesh(arbitraryGeometry([x-.098,-.063,.172,x-.036,-.103,.170,x-.012,.063,.171,x+.071,-.098,.172,x+.11,-.001,.171,x+.028,-.043,.172]),M.glass,lightBox,false,false);
  }
}
box(lights,M.dark,.055,1.65,.09,.231,.383,.19,true);
box(lights,M.steel,.043,1.65,.192,.159,.305,.032);
cylinder(lights,redLens,[.045,1.721,.196],[.045,1.721,.224],.059,12);
cylinder(lights,tealLens,[.045,1.575,.197],[.045,1.575,.226],.059,12);
animators.push((t)=>{
  const flash=(t+18.6)%37;
  redLens.emissiveIntensity=.03+Math.max(0,1-flash/.19)*2.1;
});

// [HKProps v3.0] 倾斜街角路灯（damageMode: leaning T2 镇流器老化偶发眨眼；与 #6 路灯 headDamage / bentNeck 严格去重！）
const { root: streetLamp } = HKProps.buildStreetPost(streetObjects, {
  x: -6.53, y: 0.11, z: 3.12, ry: -0.32,
  variant: 'streetLamp', damageMode: 'leaning', seed: 112, weathering: 0.65, name: '倾倒路灯',
});

// [v73] 彻底移出路缘石与后方立柱夹缝，自然斜卧在斑马线边沿沥青路面之上，零穿模
const wreckedSign=group(streetObjects,-1.68,.118,3.96,'倒地的霓虹招牌');
wreckedSign.rotation.set(-1.53,.20,.03);
box(wreckedSign,M.rust,0,.104,0,1.64,.71,.093,true);
box(wreckedSign,M.jade,0,.104,.047,1.51,.602,.013);
plaque(wreckedSign,1.41,.528,0,.108,.061,vintagePrint('喫　茶','K I S S A','#677861','#ddbd8d',true,512,224));
curve(wreckedSign,M.cream,[[-.626,.146,.084],[-.648,.384,.085],[-.481,.394,.089],[-.461,.232,.084],[-.382,.213,.085]],.013,15,6);
curve(wreckedSign,M.red,[[.44,.339,.081],[.601,.334,.081],[.587,.263,.08],[.47,.251,.08],[.411,.169,.082]],.013,15,6);
// 顺地面方向折断扭曲的生锈铁支架残茬（不再向地底或路缘石乱插）
curve(wreckedSign,M.rust,[[0,-.24,-.01],[-.06,-.54,-.02],[-.14,-.82,-.01]],.042,8,7);
curve(wreckedSign,M.rust,[[.30,-.24,-.01],[.36,-.48,0],[.46,-.66,-.01]],.022,7,6);
// 招牌两角散落碎玻璃碴（避免在 mossM 初始化前调用 moss）
box(streetObjects, M.cold, -2.35, 0.055, 3.78, 0.14, 0.02, 0.10).rotation.y = 0.4;
box(streetObjects, M.cold, -1.05, 0.055, 4.22, 0.12, 0.02, 0.09).rotation.y = -0.5;

const fallenPoster=group(streetObjects,6.19,.125,-5.66,'折倒的立柱广告牌');
fallenPoster.rotation.set(-1.43,-.51,-.20);
rounded(fallenPoster,M.steel,0,.15,0,.61,.91,.113,.031);
box(fallenPoster,M.rust,0,.15,.061,.563,.855,.015,true);
const posterArt=imageTexture(256,400,(g,w,h)=>{
  g.fillStyle='#b7ba96';g.fillRect(0,0,w,h);
  g.fillStyle='#d9c37f';g.beginPath();g.arc(180,137,36,0,TAU);g.fill();
  g.fillStyle='#68948d';g.beginPath();
  g.moveTo(0,218);g.bezierCurveTo(50,173,102,232,151,201);g.bezierCurveTo(192,174,213,177,256,168);
  g.lineTo(256,400);g.lineTo(0,400);g.fill();
  g.strokeStyle='#d2dbc0';g.lineWidth=4;
  for(let i=0;i<6;i++){
    g.beginPath();g.moveTo(30+i*23,256+i*12);g.quadraticCurveTo(63+i*27,245+i*12,108+i*19,258+i*12);g.stroke();
  }
  g.font='700 49px "Yu Gothic", "Meiryo", sans-serif';g.textAlign='center';g.fillStyle='#505d4a';
  g.fillText('川まつり',w*.5,85);
  g.font='500 22px "Yu Gothic", "Meiryo", sans-serif';g.fillStyle='#dad4a6';g.fillText('ひかり坂商店街',w*.5,355);
  g.globalAlpha=.27;g.fillStyle='#b6ab80';
  for(let i=0;i<180;i++) g.fillRect(range(0,w),range(0,h),range(1,8),range(.5,3));
});
plaque(fallenPoster,.529,.824,0,.15,.075,posterArt);
curve(fallenPoster,M.rust,[[0,-.303,0],[.02,-.54,-.004],[.07,-.91,.053],[.15,-1.02,.014]],.036,12);
box(fallenPoster,M.dark,0,-.306,0,.51,.080,.13);

const barrier=group(streetObjects,6.47,.188,5.407,'翻倒路障');
barrier.rotation.set(1.10,-.18,.538);
for(const x of [-.41,.41]) {
  cylinder(barrier,M.rust,[x,0,-.195],[x,.64,0],.027,6);
  cylinder(barrier,M.rust,[x,0,.195],[x,.64,0],.027,6);
}
for(let i=0;i<7;i++) box(barrier,i%2?M.cream:M.red,-.45+i*.149,.419,0,.146,.168,.089);

for(const [x,z] of [[-1.62,2.98],[1.02,2.92],[6.79,-3.17],[3.10,-5.2]]) {
  const bollard=group(streetObjects,x,.10,z);
  bollard.rotation.z=range(-.19,.20);
  cylinder(bollard,M.rust,[0,0,0],[0,.54,0],.056,8);
  cylinder(bollard,M.yellow,[0,.368,0],[0,.442,0],.058,8);
  ellipsoid(bollard,M.steel,0,.55,0,.060,.039,.06,smoothStone);
}

// The banyan is built from swept branches and layered, individually shaded leaves.
const vegetation=group(world,0,0,0,'榕树与绿植');
staticRoots.push(vegetation);
const leafM=toon(0xffffff,{paint:'leaf',wind:.022,vertices:true,side:T.DoubleSide});
const crownM=toon(0xffffff,{paint:'leaf',wind:.057,vertices:true,side:T.DoubleSide});
const canopyM=toon(0xffffff,{paint:'canopy',wind:.057,vertices:true});
const stemM=toon(0x527541,{paint:'wood'});
const greens=[0x30654b,0x397e53,0x4a9454,0x569e5a,0x6fae61,0x89b866,0xb0ce81].map(c=>new T.Color(c));
const fernGreens=[0x397d4d,0x4f9c56,0x68ab55,0x87b858,0xb5cd70].map(c=>new T.Color(c));
const roseColors=[0xa34571,0xbb547d,0xce5e87,0xdd7f9a,0xef9baa,0xe8aeab].map(c=>new T.Color(c));
const creamPetal = new T.Color(0xf5e8ba);
const softYellow = new T.Color(0xf2c855);
const whitePetal = new T.Color(0xf6f1d2);
const berryPetal = new T.Color(0xbf678e);
const mossM=[0x56734b,0x67894a,0x7a9849,0x90a852].map(c=>toon(c,{paint:'soil'}));

function foliageBuffer() {
  return { positions: [], colors: [] };
}
function triangle(buffer,a,b,c,color,brightness=1) {
  buffer.positions.push(a.x,a.y,a.z,b.x,b.y,b.z,c.x,c.y,c.z);
  for(let i=0;i<3;i++) buffer.colors.push(color.r*brightness,color.g*brightness,color.b*brightness);
}
function flushLeaves(buffer,material,parent=vegetation,cast=true) {
  if (!buffer.positions.length) return;
  const object=mesh(arbitraryGeometry(buffer.positions,null,buffer.colors),material,parent,cast);
  object.name='叶片';
  return object;
}

function leaf(buffer, origin, tip, width, color, normal = UP, form = 'point') {
  const vector=tip.clone().sub(origin);
  const across=new T.Vector3().crossVectors(normal,vector).normalize();
  if(across.lengthSq()<.1) across.set(1,0,0);
  const bend=new T.Vector3().crossVectors(vector,across).normalize();
  const rounded=form==='round', heart=form==='ivy';
  const broadAt=rounded?.45:heart?.28:.42;
  const lower=origin.clone().addScaledVector(vector,broadAt)
    .addScaledVector(across,-width*.50).addScaledVector(bend,-width*.06);
  const upper=origin.clone().addScaledVector(vector,broadAt)
    .addScaledVector(across,width*.50).addScaledVector(bend,-width*.06);
  const shoulderA=origin.clone().addScaledVector(vector,rounded?.80:.73).addScaledVector(across,-width*.38);
  const shoulderB=origin.clone().addScaledVector(vector,rounded?.80:.73).addScaledVector(across,width*.38);
  const apex=origin.clone().addScaledVector(vector,.53).addScaledVector(bend,width*.155);
  if(heart) {
    const lobeA=origin.clone().addScaledVector(vector,.12).addScaledVector(across,-width*.37).addScaledVector(bend,width*.055);
    const lobeB=origin.clone().addScaledVector(vector,.12).addScaledVector(across,width*.37).addScaledVector(bend,width*.055);
    triangle(buffer,origin,lobeA,apex,color,.89); triangle(buffer,lobeA,lower,apex,color,.91);
    triangle(buffer,origin,apex,lobeB,color,.96); triangle(buffer,lobeB,apex,upper,color,1.02);
  } else {
    triangle(buffer,origin,lower,apex,color,.90);
    triangle(buffer,origin,apex,upper,color,.99);
  }
  triangle(buffer,lower,shoulderA,apex,color,.96);
  triangle(buffer,shoulderA,tip,apex,color,1.025);
  triangle(buffer,tip,shoulderB,apex,color,1.075);
  triangle(buffer,shoulderB,upper,apex,color,1.025);
}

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
const crownSource=new T.IcosahedronGeometry(1,3).attributes.position;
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
    for(let i=0;i<90;i++) {
      const vertical=range(-.95,1), a=range(0,TAU), outward=Math.sqrt(1-vertical**2);
      const radial=V(Math.cos(a)*outward,vertical,Math.sin(a)*outward);
      const bend=range(.90,1.27);
      const base=V(core.x+radial.x*dw*bend,core.y+radial.y*dh*bend,core.z+radial.z*dd*bend);
      const direction=V(Math.cos(a+range(-1.05,1.05)),range(-.42,.42),Math.sin(a+range(-1.05,1.05))).normalize();
      const face=radial.clone().lerp(UP,.45).add(V(range(-.17,.17),0,range(-.17,.17))).normalize();
      const size=range(.128,.32)*(i%8?.94:1.30);
      const tip=base.clone().addScaledVector(direction,size);
      const hue=clamp(shade + (vertical>.37?1:vertical<-.48?-2:0) + (i%7===0?1:0),0,6);
      leaf(crownBuffer,base,tip,size*range(.43,.71),greens[hue].clone().multiplyScalar(range(.88,1.11)),face,'round');
    }
  }
  for(let i=0;i<27;i++) {
    const a=range(0,TAU), base=V(x+Math.cos(a)*rx*.85,y-ry*.60+range(-.16,.09),z+Math.sin(a)*rz*.84);
    const tip=base.clone().add(V(Math.cos(a)*range(.18,.53),range(-.34,.01),Math.sin(a)*range(.20,.45)));
    leaf(crownBuffer,base,tip,range(.13,.23),greens[clamp(shade-1,0,5)],V(Math.cos(a),.4,Math.sin(a)),'round');
  }
}
flushLeaves(crownCore,canopyM);
flushLeaves(crownBuffer,crownM);

const floorLeaves=foliageBuffer(), blossoms=foliageBuffer();
function tuft(parent, x,y,z,size=.4,rich=false) {
  const output=parent||floorLeaves;
  const count=rich?15:10;
  const hue=range(0,1);
  for(let i=0;i<count;i++) {
    const axis=range(0,TAU), height=size*range(.31,1.11), outward=size*range(.18,.73);
    const start=V(x+range(-.045,.045)*size,y,z+range(-.045,.045)*size);
    const tip=start.clone().add(V(Math.cos(axis)*outward,height,Math.sin(axis)*outward));
    const color=greens[clamp(Math.floor(hue*3+i%4),1,6)];
    leaf(output,start,tip,size*range(.045,.119),color,V(Math.cos(axis),.50,Math.sin(axis)));
  }
}
function fern(x,y,z,size=.65, buffer=floorLeaves, parent=vegetation) {
  const offset=range(0,TAU);
  const fronds=Math.floor(range(5,8));
  for(let i=0;i<fronds;i++) {
    const a=i*TAU/fronds+offset+range(-.27,.27);
    const spread=size*range(.55,1.03), rise=size*range(.46,.85);
    const f=(p)=>V(x+Math.cos(a)*p*spread,y+Math.sin(p*1.83)*rise,z+Math.sin(a)*p*spread);
    const arm=V(-Math.sin(a),.03,Math.cos(a));
    const arch=[f(0),f(.3),f(.60),f(.82),f(1)].map(p=>p.toArray());
    curve(parent,stemM,arch,.010*size,8,4);
    const color=pick(fernGreens.slice(1));
    for(let j=0;j<10;j++) {
      const k=.11+j*.084;
      const origin=f(k);
      const w=(Math.sin(k*Math.PI)*.24+.025)*size*(1-.37*k);
      for(const side of [-1,1]){
        const tip=f(k+.1).addScaledVector(arm,w*side).add(V(0,-.035*size,0));
        leaf(buffer,origin,tip,w*.55,color,UP,'point');
      }
    }
    leaf(buffer,f(.88),f(1.09),size*.07,fernGreens[4]);
  }
}

function flowers(x,y,z,size=.45,style='daisy',buffer=blossoms,parent=vegetation) {
  const count=Math.ceil(range(4,10));
  for(let i=0;i<count;i++) {
    const a=range(0,TAU), radius=size*range(.12,.77);
    const top=V(x+Math.cos(a)*radius,y+size*range(.30,1),z+Math.sin(a)*radius);
    const start=V(x+range(-.11,.11)*size,y,z+range(-.11,.11)*size);
    cylinder(parent,stemM,start.toArray(),top.toArray(),.008*size/.4,4);
    leaf(parent===vegetation?floorLeaves:buffer,start.clone().lerp(top,.42),start.clone().lerp(top,.55).add(V(radius*.55,.01,-radius*.49)),radius*.32,pick(fernGreens),UP);
    const normal=V(range(-.37,.37),1,range(-.37,.37)).normalize();
    const bloom=size*range(.13,.21), rotation=range(0,TAU);
    const petals=style==='daisy'?7:5;
    const color=style==='daisy'?whitePetal:style==='gold'?softYellow:pick([berryPetal,roseColors[4],creamPetal]);
    for(let petal=0;petal<petals;petal++) {
      const angle=petal*TAU/petals+rotation;
      leaf(buffer,top,top.clone().add(V(Math.cos(angle)*bloom,range(-.02,.028),Math.sin(angle)*bloom)),bloom*.51,color,normal,'round');
    }
    const middle=new T.Color(style==='gold'?0xc98639:0xe8ae3d);
    for(let point=0;point<6;point++) {
      const angle=point*TAU/6;
      triangle(buffer,top.clone().add(V(0,.016,0)),top.clone().add(V(Math.cos(angle)*bloom*.27,.005,Math.sin(angle)*bloom*.27)),
        top.clone().add(V(Math.cos(angle+TAU/6)*bloom*.27,.005,Math.sin(angle+TAU/6)*bloom*.27)),middle);
    }
  }
}

function moss(x,y,z,s,parent=vegetation) {
  for (let i=0;i<3;i++) {
    const a=range(0,TAU);
    const v=range(0,s*.62);
    const size=range(s*.37,s*.74);
    const pad=ellipsoid(parent,pick(mossM),x+Math.cos(a)*v,y+range(-.02,.02),z+Math.sin(a)*v,size,range(.12,.29)*size,size*range(.68,1.1),smoothStone);
    if(size<.16) pad.castShadow=false;
  }
}

function ivy(x,y,z,points, width=.16, flowerDensity=0, hanging=false, face=V(.3,.16,1), parent=vegetation) {
  const g=hanging?moving(parent,x,y,z):group(parent,x,y,z);
  const path=new T.CatmullRomCurve3(points.map(p=>V(...p)));
  taper(g,stemM,points,points.map((p,i)=>mix(width*.146,width*.035,i/(points.length-1))),{sides:5,steps:points.length*5});
  const leaves=foliageBuffer(), flowersHere=foliageBuffer();
  const walk=path.getLength();
  const count=Math.ceil(walk/width*1.52);
  const sideways=new T.Vector3().crossVectors(face,UP).normalize();
  for(let i=0;i<count;i++) {
    const k=i/count, center=path.getPointAt(k);
    const sign=i%2?-1:1;
    const opening=width*range(.68,1.29)*mix(1,.55,k);
    const point=center.clone().addScaledVector(sideways,range(.21,.71)*opening*sign)
      .addScaledVector(face,opening*.20);
    const tip=point.clone().addScaledVector(sideways,opening*range(.29,.79)*sign)
      .add(V(range(-.036,.036),-opening*range(.29,1.06),range(-.04,.04)));
    leaf(leaves,point,tip,opening*range(.56,1.05),greens[clamp(Math.floor(range(1,6)),0,6)],face,'ivy');
    if(i%3===0){
      const other=center.clone().addScaledVector(sideways,opening*-.49*sign);
      leaf(leaves,center,other.add(V(0,-opening*.73,0)),opening*.62,pick(greens),face,'ivy');
    }
    if(random()<flowerDensity){
      const color=pick(roseColors);
      const magnitude=width*range(.42,.84);
      const spot=tip.clone().lerp(point,.48).addScaledVector(face,.055);
      const turn=range(0,TAU);
      for(let j=0;j<3;j++) {
        const a=j*TAU/3+turn+range(-.28,.28);
        const end=spot.clone().addScaledVector(sideways,Math.cos(a)*magnitude).add(V(0,Math.sin(a)*magnitude,0));
        end.addScaledVector(face,range(.03,.071));
        leaf(flowersHere,spot,end,magnitude*range(.73,1.01),color,face,'ivy');
      }
      leaf(flowersHere,spot,spot.clone().addScaledVector(face,.052).add(V(0,.035,0)),.023,creamPetal,face,'round');
    }
  }
  flushLeaves(leaves,leafM,g);
  flushLeaves(flowersHere,leafM,g,false);
  if(hanging){
    const phase=range(0,TAU), amplitude=range(.008,.022);
    animators.push(t=>{
      g.rotation.z=Math.sin(t*.93+phase)*amplitude;
      g.rotation.x=Math.sin(t*.73+phase)*amplitude*.51;
    });
  }
  return g;
}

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

const facadeVines=[
  [-6.03,7.16,1.27,[[0,0,0],[.48,-.48,.05],[.65,-.93,.09],[.53,-1.61,-.02],[.68,-2.15,.06],[.48,-3.44,.05],[.71,-4.45,.07],[.37,-5.58,.23],[.81,-6.8,.32]],.23,.27],
  [-5.0,5.27,1.22,[[0,0,0],[.33,-.22,.02],[.21,-.59,.06],[.52,-1.08,.02],[.42,-1.88,.05],[.67,-2.08,.09],[.58,-2.68,.09]],.198,.39,true],
  [-5.62,5.23,1.28,[[0,0,0],[.06,-.19,.03],[-.15,-.83,.07],[-.02,-1.53,.10],[-.16,-2.31,.13],[-.41,-3.32,.08]],.148,.23,true],
  [-4.13,2.58,1.30,[[0,0,0],[-.50,.20,.03],[-1.05,.14,.04],[-1.44,-.12,.06],[-1.68,-.63,.04],[-1.71,-1.39,.05]],.131,.21],
  [-2.13,2.57,-.28,[[0,0,0],[-.28,-.2,.13],[-.18,-.49,.17],[-.37,-.69,.05],[-.27,-1.21,.09],[-.4,-1.75,-.02]],.171,.06,true],
  [-1.27,2.51,-.95,[[0,0,0],[.27,-.16,.16],[.34,-.50,.03],[.21,-.89,.06],[.48,-1.34,-.02],[.43,-1.8,-.11]],.137,.04,true],
  [-4.89,4.97,.91,[[0,0,0],[.21,-.3,.05],[.13,-.73,.18],[.3,-1.03,.08],[.19,-1.32,.04]],.153,.16,true],
  [-4.9,7.33,-2.74,[[0,0,0],[.37,-.18,.25],[.49,-.44,.23],[.32,-1.03,.32],[.54,-1.49,.21],[.4,-1.79,.37]],.141,.03,true],
  [1.51,7.23,-5.41,[[0,0,0],[.08,-.22,.46],[.06,-.73,.63],[.08,-1.38,.30],[.04,-2.08,.45],[.11,-2.89,.26],[.01,-3.89,.32],[.19,-5.22,.74]],.21,.08,true,V(1,.13,.08)],
  [.65,7.36,-4.5,[[0,0,0],[.08,-.24,.21],[.22,-.61,.24],[.03,-1.24,.13],[.19,-1.94,.34]],.161,.02,true],
  [1.52,4.36,-4.18,[[0,0,0],[.47,.14,.08],[1.04,.12,-.01],[1.86,.10,-.02],[2.82,.18,-.07],[3.47,-.12,-.05],[3.83,-.51,-.04],[4.01,-1.04,-.12]],.152,.06],
  [3.98,4.38,-4.15,[[0,0,0],[.21,-.15,.02],[.18,-.51,.08],[.35,-.96,.12],[.47,-1.32,.18]],.141,.07,true],
  [-6.20,7.40,-4.0,[[0,0,0],[-.04,-.37,-.22],[-.08,-1.21,-.31],[-.09,-2.21,-.04],[-.05,-3.07,-.47],[-.07,-4.43,-.14],[-.12,-5.60,-.26]],.227,.13,false,V(-1,.09,.14)],
  [-6.20,4.91,-1.84,[[0,0,0],[-.05,-.26,.43],[-.06,-.73,.57],[-.06,-1.12,.43],[-.08,-1.81,.73],[-.12,-3.32,.91]],.192,.21,true,V(-1,.19,.16)],
  [-5.12,7.30,-6.2,[[0,0,0],[.64,-.2,-.03],[.79,-.51,-.05],[.71,-1.23,-.13],[1.31,-1.91,-.12],[1.59,-3.29,-.10],[2.35,-4.61,-.12]],.239,.16,false,V(.04,.17,-1)],
  // [v61] 锚定藤蔓根部至屋顶混凝土女儿墙裂口(y=7.46, z=-6.14)，彻底消除窗前悬空断根！
  [-.26,7.46,-6.14,[[0,0,0],[-.02,-.24,-.06],[-.05,-.86,-.09],[.22,-1.68,-.12],[.38,-2.65,-.13],[.62,-3.72,-.11],[.86,-5.18,-.15]],.191,.04,true,V(.10,.15,-1)],
];
for(const data of facadeVines) ivy(...data);
// [v61] 补齐屋顶女儿墙藤蔓根部的腐殖土垫、厚苔藓与抓壁气生根，确保根部自然咬合混凝土断口
{
  const rootAnchor = group(vegetation, -0.26, 7.44, -6.12);
  moss(0, 0.03, 0.02, 0.24, rootAnchor);
  moss(-0.14, 0.02, 0.05, 0.16, rootAnchor);
  moss(0.16, 0.01, -0.02, 0.15, rootAnchor);
  box(rootAnchor, M.soil, 0, -0.01, 0.03, 0.34, 0.07, 0.22, false).rotation.y = 0.25;
  for (const [rx, rz] of [[-0.14, -0.04], [0.02, -0.06], [0.15, -0.03]]) {
    curve(rootAnchor, stemM, [[0, 0.03, 0.02], [rx * 0.6, -0.06, rz], [rx, -0.22, rz - 0.02]], 0.016, 6, 5);
  }
}

for(const [x,y,z,offset] of [[-.85,3.07,-5.85,.20],[-5.82,2.62,-.24,-.2],[1.25,1.71,-4.1,.19],[-4.8,4.88,1.12,.26],[-5.8,1.72,-3.1,-.13]]) {
  ivy(x,y,z,[[0,0,0],[offset,.25,.14],[offset*.51,.66,.28],[offset*2,.88,.41],[offset*3,.98,.63]],.168,.05,false,V(.38,.67,1));
}
ivy(.53,1.42,.58,[[0,0,0],[.34,.02,-.05],[.61,-.13,.02],[.69,-.50,.10],[.6,-.82,.08]],.148,.12,true,V(.1,.22,1),kiosk);
ivy(-.70,1.45,.34,[[0,0,0],[.36,.08,.12],[.37,-.28,.22],[.09,-.59,.19],[.19,-.97,.15]],.147,.06,true,V(.1,.22,1),kiosk);
ivy(-.56,1.43,.40,[[0,0,0],[.39,-.1,.01],[.72,-.18,.14],[1.01,-.27,.09]],.152,.13,false,V(.2,.43,1),kiosk);
ivy(.47,1.45,-.36,[[0,0,0],[.22,.008,.14],[.34,.023,.53],[.39,-.27,.80],[.40,-.69,.78],[.42,-1.18,.75]],.192,.18,true,V(.78,.28,.39),kiosk);
ivy(-.45,1.46,-.32,[[0,0,0],[.02,.012,.24],[-.13,-.017,.56],[.04,-.12,.83],[.19,-.34,.96],[.36,-.67,.91]],.173,.15,false,V(.07,.58,.8),kiosk);
for(let i=0;i<12;i++) moss(range(-.65,.7),1.453,range(-.38,.34),range(.075,.20),kiosk);
const vehicleLeaves=foliageBuffer();
for (let i=0;i<12;i++) {
  const x=range(-.59,.47), z=range(-.34,.33);
  tuft(vehicleLeaves,x,1.129,z,range(.23,.54),true);
}
fern(-.202,1.17,-.04,.48,vehicleLeaves,car);
fern(.334,1.13,.04,.31,vehicleLeaves,car);
for(let i=0;i<65;i++) {
  const angle=range(0,TAU), reach=range(.06,.22), u=range(.06,.24);
  const axis=V(Math.cos(angle),range(.21,.65),Math.sin(angle)).normalize();
  const start=V(-.27+Math.cos(angle)*reach,1.175+u*(.99-reach),-.10+Math.sin(angle)*reach);
  leaf(vehicleLeaves,start,start.clone().addScaledVector(axis,range(.056,.136)),range(.036,.067),pick(fernGreens),UP,'round');
}
flushLeaves(vehicleLeaves,leafM,car);
const carFlowers=foliageBuffer();
flowers(-.39,1.14,.063,.36,'daisy',carFlowers,car);
flowers(.32,1.15,.093,.31,'pink',carFlowers,car);
flushLeaves(carFlowers,leafM,car,false);
// （已移除旧版破窗贩卖机硬编码前窗悬空草簇 vendingLeaves，避免在新版 v3.0 贩卖机正面悬空穿模）

for(const [x,y,z,size] of [
  [-3.94,.412,.40,.65],[-2.53,.421,.85,.43],[-2.22,.405,-.65,.58],[.96,.405,-.92,.42],[1.28,.40,-1.21,.52],
  [-1.18,.410,-2.02,.61],[-.47,.362,-3.63,.52],[.34,.389,-4.07,.81],[-4.85,.41,-1.27,.59],[-5.42,.42,-2.5,.64],
  [-5.49,2.70,-.40,.47],[-4.88,2.71,-.77,.39],[-2.70,2.68,-.42,.39],[-.64,2.69,-1.83,.46],
  [-3.77,5.02,-1.33,.50],[-5.45,5.03,-.97,.52],[.69,5.02,-5.41,.48],[-5.63,7.36,-3.82,.56],
  [1.3,7.35,-5.83,.42],[-.49,.39,2.67,.61],[-1.97,.22,2.05,.65],[-5.86,.20,3.14,.73],
  [2.74,.39,-5.54,.70],[1.97,.154,-2.02,.61],[2.59,.154,-.41,.55],[2.91,.11,1.82,.57],
  [3.81,.10,3.18,.68],[1.43,.11,4.38,.59],[5.32,.105,5.53,.64],[4.81,.055,6.53,.46],
  [-6.94,.09,5.18,.70],[-6.54,.07,-1.79,.74],[-6.81,.07,-3.19,.57],[-6.28,.10,-6.53,.65],
]) fern(x,y,z,size);

for(const [x,y,z,s,style] of [
  [-.31,.39,2.67,.48,'daisy'],[.06,.39,2.71,.34,'pink'],[-.89,.39,2.67,.42,'gold'],
  [-2.37,.391,.87,.29,'daisy'],[1.09,.401,-1.28,.35,'daisy'],[-2.54,2.70,-.58,.25,'gold'],
  [-4.38,2.71,-.39,.31,'pink'],[-5.73,5.03,-.19,.28,'daisy'],[-2.90,5.02,-2.75,.28,'gold'],
  [2.81,.392,-5.60,.46,'pink'],[3.78,.1,3.23,.38,'daisy'],[4.95,.103,3.85,.32,'gold'],
  [5.36,.098,5.76,.41,'pink'],[2.09,.08,6.54,.41,'daisy'],[1.48,.11,5.51,.27,'gold'],
  [-5.86,.10,5.56,.26,'pink'],[-6.67,.398,-2.45,.42,'pink'],[-6.55,.399,-1.7,.38,'daisy'],
]) flowers(x,y,z,s,style);

const rockyPatches=[
  [-6.78,2.70,.30,.76,.58],[-6.23,5.96,.13,.88,.74],[-4.42,5.58,.11,1.59,.67],
  [-2.8,6.65,.075,.60,.45],[-.49,3.03,.17,.78,.36],[.99,2.55,.14,.61,.68],
  [2.68,2.21,.16,.73,.64],[6.63,1.36,.081,.55,.76],[6.67,5.60,.074,.34,.56],
  [1.99,-3.02,.16,.65,2.49],[3.35,-4.94,.067,.53,.62],[6.33,-6.62,.07,.55,.46],
  [-6.74,-6.13,.04,.40,1.09],[-1.47,-6.68,.04,2.1,.31],[-6.71,-2.11,.10,.43,1.34],
  [-5.18,-.79,.37,.44,1.21],[-3.58,-1.70,.375,.67,.92],[1.20,-1.84,.378,.49,1.45],
  [-2.80,-1.03,2.687,.52,.46],[-5.44,-4.65,2.687,.63,.72],[-2.52,-3.52,5.022,.49,.75],
  [-.96,-5.89,7.37,.49,.22],[-5.2,-4.75,7.37,.72,.85],[3.64,-4.40,4.40,.66,.18],
  [6.67,-5.53,.064,.35,.76],[6.59,3.97,.068,.46,.72],
];
for(const [x,z,y,rx,rz] of rockyPatches) {
  const quantity=Math.floor(9+rx*rz*8);
  for(let i=0;i<quantity;i++) {
    const a=range(0,TAU), bias=Math.sqrt(random());
    const xx=x+Math.cos(a)*rx*bias, zz=z+Math.sin(a)*rz*bias;
    if(Math.abs(xx)>7.16 || Math.abs(zz)>7.16 || inPolygon(xx,zz,pondOutline)) continue;
    if(i%2===0) moss(xx,y,zz,range(.14,.40));
    if(i%3!==1) tuft(floorLeaves,xx,y,zz,range(.12,.34),i%4===0);
    if(i%11===2) cobble(vegetation,xx,y,zz,range(.11,.27),pick(rockColors),.47);
  }
}
for(let i=0;i<54;i++) {
  const p=pondOutline[i%pondOutline.length], q=pondOutline[(i+1)%pondOutline.length], f=range(.06,.93);
  const x=mix(p[0],q[0],f)+range(-.09,.12), z=mix(p[1],q[1],f)+range(-.075,.085);
  if(i%2) moss(x,.064,z,range(.091,.26));
  tuft(floorLeaves,x,.032,z,range(.13,.46),i%3===0);
}
for(let step=0;step<3;step++){
  const top=.21+step*.116;
  for (let i=0;i<8;i++) {
    const x=-3.27+(i%2?-1:1)*range(.73,1.18-step*.08);
    const z=2.12-step*.25+range(-.066,.09);
    moss(x,top,z,range(.054,.151));
    if(i%3===0) tuft(floorLeaves,x,top,z,range(.078,.166));
  }
}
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
for(let i=0;i<37;i++) {
  const x=range(-5.88,1.21), z=range(-5.94,.94);
  if(i%3!==0) moss(x,.367,z,range(.115,.265));
  if(i%3===0) tuft(floorLeaves,x,.365,z,range(.12,.25));
}
for (let i=0;i<57;i++){
  const x=range(-6.9,6.89), z=range(-6.89,6.89);
  if(inPolygon(x,z,shopFootprint) || inPolygon(x,z,pondOutline)) continue;
  const y=inPolygon(x,z,street) ? .068:.113;
  if(i%3===0) moss(x,y,z,range(.083,.22));
  tuft(floorLeaves,x,y,z,range(.097,.213));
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
  ivy(0,.038,-.18,[[0,0,0],[range(-.14,.14),-.05,.19],[sideways*.4,-.31,.26],[sideways*.62,-drop*.61,.24],[sideways*.89,-drop*.91,.2]],.115,.025,true,V(.12,.15,1),g);
  moss(x,.055,z,range(.238,.34));
}

for(const [x,z,size] of [[1.32,4.84,.117],[1.62,4.55,.22],[4.8,5.9,.19],[4.83,5.52,.23],[4.53,5.81,.15],[3.92,6.1,.115],[3.78,6.17,.19]]) {
  const angle=range(0,TAU);
  const r=organicOutline(x,z,size,size*.76,17,.056);
  r.splice(0,2);
  r.push([x+size*.07,z+size*.04]);
  for(let i=0;i<r.length;i++) {
    const f=r[i], b=r[(i+1)%r.length];
    if(i===r.length-1) break;
    triangle(floorLeaves,V(x,-.054,z),V(f[0],-.052+Math.sin(i+angle)*.012,f[1]),V(b[0],-.052+Math.sin(i+angle+1)*.012,b[1]),greens[2+i%3],1.02);
  }
  if (size>.205) flowers(x,-.19,z,.25,'pink');
}
for(const [x,z,size] of [[1.73,4.40,.34],[2.59,3.89,.22],[3.43,3.83,.34],[4.72,4.31,.47],[4.94,5.47,.29],[3.76,6.31,.36]]) {
  tuft(floorLeaves,x,-.38,z,size,true);
  tuft(floorLeaves,x+.07,-.37,z+.09,size*.84,true);
}
flushLeaves(floorLeaves,leafM);
flushLeaves(blossoms,leafM,vegetation,false);

// Thin runnels and the deeper pool share painted refraction and moving caustics.
const effects=group(world,0,0,0,'水、阳光和微风');
// 将 1F 饮料货架每次加载随机刷新的可拾取瓶罐统一挂入特效/刚体容器（避免在 effects 声明前触发 TDZ）
for (const pickupG of shopShelfPickupItems) effects.add(pickupG);
const rippleEvents=[
  { x:3.45,z:3.68,period:3.83,offset:.64 },
  { x:4.82,z:4.83,period:6.37,offset:2.13 },
  { x:2.34,z:5.78,period:6.89,offset:4.31 },
];
function waterSurface(points,height,kind) {
  const geometry=shapeGeometry(points);
  const attribute=geometry.attributes.position;
  if(kind==='stream') {
    for(let i=0;i<attribute.count;i++) {
      const z=attribute.getZ(i);
      const y=z<1.19?.362:z<2.15?mix(.305,.085,clamp((z-1.19)/.96,0,1)):mix(.085,-.105,clamp((z-2.15)/.83,0,1));
      attribute.setY(i,y);
    }
    geometry.computeVertexNormals();
  }
  const edgesA=points.map(([x,z])=>new T.Vector2(x,z));
  const edgesB=edgesA.map((p,i)=>edgesA[(i+1)%edgesA.length]);
  const material = new T.ShaderMaterial({
    transparent:true, depthWrite:false, side:T.DoubleSide,
    uniforms:{
      uTime:clockUniform, uFirst:{value:edgesA},uLast:{value:edgesB},
      uDeep:{value:kind==='pond'?1:0},uFlow:{value:kind==='stream'?1:0},uIndoor:{value:kind==='interior'?1:0},
      uSunDir:globalSunDir, uSunCol:globalSunCol, uSkyRefl:globalSkyRefl, uNightK:globalNightK, uSunsetK:globalSunsetK,
      uRipples:{value:rippleEvents.map(a=>new T.Vector4(a.x,a.z,a.period,a.offset))},
    },
    vertexShader:`
      varying vec3 vSite;
      void main() {
        vSite=(modelMatrix*vec4(position,1.)).xyz;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 vSite;
      uniform float uTime, uDeep, uFlow, uIndoor, uNightK, uSunsetK;
      uniform vec3 uSunDir, uSunCol, uSkyRefl;
      uniform vec2 uFirst[${points.length}], uLast[${points.length}];
      uniform vec4 uRipples[3];
      float wave(vec2 p,float t) {
        return sin(2.2*p.x+.7*p.y+t*.95)
            + .47*cos(4.4*p.y-1.7*p.x+t*.73)
            + .24*sin(6.1*p.x+2.2*p.y-t*1.07);
      }
      float coastline(vec2 p) {
        float distanceToEdge=24.;
        for(int i=0;i<${points.length};i++) {
          vec2 a=uFirst[i], b=uLast[i], ab=b-a;
          float s=clamp(dot(p-a,ab)/max(dot(ab,ab),.0001),0.,1.);
          distanceToEdge=min(distanceToEdge,length(p-a-s*ab));
        }
        return distanceToEdge;
      }
      float ripple(vec2 p,vec2 center,float age) {
        float r=length((p-center)*vec2(1.,.96));
        float traveling=abs(r-age*.33);
        float skew=atan(p.y-center.y,p.x-center.x);
        float visible=.24+.76*smoothstep(-.47,.56,cos(skew*2.0+age+.6));
        return (1.-smoothstep(.010,.032,traveling))*visible
             *smoothstep(0.,.21,age)*(1.-smoothstep(.22,1.63,age));
      }
      void main() {
        vec2 p=vSite.xz;
        float edge=coastline(p);
        float flow=uFlow*uTime*.7;
        float w=wave(p+vec2(flow*.12,-flow),uTime);
        float deep=smoothstep(.18,1.17,edge);
        vec3 shallows=vec3(.29,.60,.42);
        vec3 lagoon=vec3(.026,.40,.30);
        vec3 hue=mix(shallows,lagoon,deep*uDeep);
        hue=mix(hue,vec3(.085,.42,.37),uIndoor*.78);
        float cold=smoothstep(.23,.75,sin(p.x*.91+p.y*.87+w*.19)*.5+.5);
        hue=mix(hue,hue*vec3(.60,.98,1.12),cold*.74);
        float laceX=sin(p.x*5.3+cos(p.y*2.85+uTime*.69)*2.15);
        float laceZ=sin(p.y*6.1+sin(p.x*2.75-uTime*.59)*2.33);
        float lace=pow(max(0., (laceX+laceZ)*.5),12.);
        float glint=smoothstep(1.17,1.73,w);
        float slash=sin(p.x*4.5+p.y*14.9+uTime*.81+w*1.75);
        float sideClear=smoothstep(.015,.17,edge);
        float lightLine=smoothstep(.88,.996,slash)*glint*sideClear;
        float rings=0.;
        for(int i=0;i<3;i++) {
          vec4 event=uRipples[i];
          float age=mod(uTime+event.w,event.z);
          rings+=ripple(p,event.xy,age) + ripple(p,event.xy,max(0.,age-.21))*.58;
        }
        rings*=uDeep*sideClear;
        rings+=(1.-uDeep)*(1.-uFlow)*ripple(p,vec2(.43,-.54),mod(uTime+1.4,6.0))*.55;
        float shore=(1.-smoothstep(.012,.045,abs(edge-.065-w*.008))) *
          mix(.23,.74,smoothstep(-.3,.99,sin(p.x*9.+p.y*11.)));
        // 室外小水坑随真实太阳方位与日出/日落色温呈现 2D 阶梯天空/晚霞倒影；室内地铁/洞穴保持冷青微光质感！
        float outdoor = 1.0 - uIndoor;
        float sunBand = step(0.58, fract(dot(p, normalize(uSunDir.xz + vec2(0.001))) * 0.22 + w * 0.08));
        vec3 celSunRefl = mix(uSkyRefl, uSunCol, 0.55 + uSunsetK * 0.38);
        hue = mix(hue, hue * mix(vec3(1.0), vec3(0.45, 0.58, 0.78), uNightK), outdoor * 0.72);
        hue = mix(hue, celSunRefl, outdoor * (0.20 + uSunsetK * 0.28) * sideClear * (0.5 + 0.5 * sunBand));
        hue += mix(vec3(.40,.69,.49), uSunCol, outdoor * 0.45) * (lace * (.22 + uIndoor * .18) * (1. - deep * .46));
        hue += mix(vec3(.65,.77,.52), uSunCol, outdoor * 0.65) * (lightLine * .48 + glint * .17 + shore * .18);
        hue += vec3(.63,.78,.61) * rings * .72;
        float alpha = mix(.24,.41,sideClear) + uDeep*(.09+deep*.15) + uIndoor*.17
                    + lightLine*.24 + rings*.28 + shore*.08;
        gl_FragColor=vec4(hue,alpha*smoothstep(.002,.03,edge));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const object=mesh(geometry,material,effects,false,false);
  object.position.y=height;
  object.renderOrder=2;
  return object;
}

// [SOURCE_SLICE L7523..L8044]
waterSurface(pondOutline,-.106,'pond');
waterSurface(indoorWater,.371,'interior');
waterSurface(streamPath,0,'stream');

const runoff=group(ground,0,0,0,'裂隙中的水流');
for(const [x,y,z] of [[1.58,.327,1.15],[1.85,.198,1.49],[2.12,.154,1.81],[2.52,.15,2.13],[2.85,.108,2.43],[3.27,.063,2.69]]) {
  cobble(runoff,x-.104,y,z+.03,range(.062,.111),pick(rockColors),.54,true);
  cobble(runoff,x+.108,y,z-.07,range(.058,.10),pick(rockColors),.55,true);
}

const fishColors=[toon(0xeeb269),toon(0xe5d7a5),toon(0xcd7857),toon(0xdedb9f)];
function fish(i,cx,cz,rx,rz,pace) {
  const g=moving(effects,cx,-.209,cz);
  g.scale.setScalar(i===0?1.15:.86);
  ellipsoid(g,fishColors[i],0,0,0,.148,.048,.057);
  ellipsoid(g,M.cream,.008,-.018,.004,.110,.030,.051);
  ellipsoid(g,M.dark,.100,.014,.040,.012,.010,.007,smoothStone);
  ellipsoid(g,M.dark,.100,.014,-.040,.012,.010,.007,smoothStone);
  const fin=toon(i%2?0xb69f62:0xc08050,{side:T.DoubleSide});
  mesh(arbitraryGeometry([-.061,.033,0,.035,.034,0,-.042,.088,.004,.023,-.014,.039,-.098,-.024,.083,-.07,.011,.035,.023,-.014,-.039,-.098,-.024,-.083,-.07,.011,-.035]),fin,g,false,false);
  const tail=group(g,-.132,0,0);
  mesh(arbitraryGeometry([.018,0,0,-.098,.062,.007,-.071,.005,.014,.018,0,0,-.070,.005,.014,-.106,-.066,.006]),fin,tail,false);
  const pfState = { ang: i * 1.59, act: 'cruise_swim', timer: 1.5 + i * 0.7, spdMul: 1.0, jumpT: -1, lastT: 0 };
  animators.push(t=>{
    const dt = Math.min(0.05, Math.max(0.001, t - pfState.lastT));
    pfState.lastT = t;
    pfState.timer -= dt;
    if (pfState.timer <= 0) {
      const r = Math.random();
      if (r < 0.55) { pfState.act = 'cruise_swim'; pfState.timer = 2.4 + Math.random() * 2.5; }
      else if (r < 0.78) { pfState.act = 'hover_pause'; pfState.timer = 1.1 + Math.random() * 1.2; }
      else if (r < 0.94) { pfState.act = 'burst_dart'; pfState.timer = 0.85 + Math.random() * 0.6; }
      else { pfState.act = 'surface_breach'; pfState.timer = 0.85; pfState.jumpT = 0; }
    }
    const tgtMul = pfState.act === 'hover_pause' ? 0.08 : (pfState.act === 'burst_dart' ? 2.35 : 1.0);
    pfState.spdMul = mix(pfState.spdMul, tgtMul, Math.min(1, dt * 6));
    pfState.ang += dt * pace * pfState.spdMul;
    const a = pfState.ang;
    let jumpY = 0, jumpPitch = 0;
    if (pfState.jumpT >= 0) {
      pfState.jumpT += dt / 0.75;
      if (pfState.jumpT >= 1) pfState.jumpT = -1;
      else {
        jumpY = Math.sin(pfState.jumpT * Math.PI) * 0.14;
        jumpPitch = Math.cos(pfState.jumpT * Math.PI) * 0.45;
      }
    }
    g.position.set(cx+Math.cos(a)*rx+.052*Math.sin(a*2.5), -.224+.016*Math.sin(a*2.3)+jumpY, cz+Math.sin(a)*rz);
    g.rotation.y = Math.atan2(-Math.cos(a)*rz,-Math.sin(a)*rx);
    g.rotation.z = .08*Math.cos(a*3) + jumpPitch * Math.sign(pace);
    const tFreq = pfState.act === 'burst_dart' ? 15.0 : (pfState.act === 'hover_pause' ? 3.2 : 7.8);
    tail.rotation.y = (pfState.act === 'hover_pause' ? 0.22 : 0.44) * Math.sin(t * tFreq + i * 2.0);
  });
}
fish(0,3.51,4.68,1.13,.64,.43);
fish(1,3.37,5.20,1.0,.66,-.37);
fish(2,3.12,4.83,.93,.79,.50);
fish(3,3.59,5.32,.79,.62,-.47);

const dropsMaterial=new T.MeshPhongMaterial({color:0xb6e9d7,shininess:95, specular:0xfff1c9,transparent:true,opacity:.64});
for (const [x,top,z,floor,period,offset] of [
  [4.82,2.91,4.83,-.105,6.37,2.13],
  [2.34,2.11,5.78,-.105,6.89,4.31],
  [.43,2.36,-.54,.372,6.0,1.4],
  [5.49,4.104,-4.36,.063,8.2,3.8],
  [-5.04,4.795,1.05,2.68,6.7,5.2],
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

const lightVolumes=[
  { top:[-3.96,7.76,-.57], low:[-2.49,2.695,-2.16], r:[.13,.60], power:.40 },
  { top:[-2.86,7.61,1.13], low:[-1.11,.404,-1.51], r:[.12,.43], power:.32 },
  { top:[-1.92,7.69,1.06], low:[.37,.38,-1.03], r:[.185,.74], power:.42 },
  { top:[-.46,7.58,-.67], low:[1.02,.385,-2.90], r:[.12,.51], power:.25 },
  { top:[1.32,7.08,-.38], low:[3.06,.17,-2.54], r:[.14,.56], power:.23 },
];
const dynamicShafts = [];
const globalShaftFade = { value: 1.0 };
function lightShaft(data,index) {
  const a=V(...data.top), b=V(...data.low), span=a.clone().sub(b), baseLen=span.length();
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    blending:T.AdditiveBlending,
    uniforms:{
      uTime:clockUniform, uStrength:{value:data.power}, uPhase:{value:index*1.6},
      uNightK:globalNightK, uSunsetK:globalSunsetK, uSunCol:globalSunCol, uShaftFade:globalShaftFade,
    },
    vertexShader:`
      varying vec2 vUv;
      varying vec3 vNormal, vViewPosition;
      void main(){
        vUv=uv;
        vec4 mv=modelViewMatrix*vec4(position,1.);
        vNormal=normalize(normalMatrix*normal);
        vViewPosition=-mv.xyz;
        gl_Position=projectionMatrix*mv;
      }
    `,
    fragmentShader:`
      varying vec2 vUv;
      varying vec3 vNormal, vViewPosition;
      uniform float uTime,uStrength,uPhase,uNightK,uSunsetK,uShaftFade;
      uniform vec3 uSunCol;
      void main() {
        float crossSection=pow(abs(normalize(vNormal).z),2.1);
        float fades=smoothstep(0.,.145,vUv.y)*(1.-smoothstep(.57,1.,vUv.y));
        float pollen=.88+.12*sin(vUv.y*13.+uTime*.52+uPhase);
        float brightness=.79+.21*sin(uTime*.41+uPhase);
        // 区分日光（暖金/晨橙/暮橘）与月光（清冷银蓝、更克制柔和）
        vec3 dayCol = mix(vec3(0.99, 0.87, 0.56), vec3(1.0, 0.64, 0.36), uSunsetK * 0.72);
        vec3 moonCol = vec3(0.56, 0.78, 0.98);
        vec3 beamCol = mix(dayCol, moonCol, uNightK);
        float nightAtten = mix(1.0, 0.58, uNightK);
        float alpha = crossSection*fades*pollen*brightness*uStrength*0.52*nightAtten*uShaftFade;
        gl_FragColor=vec4(beamCol, alpha);
      }
    `,
  });
  const cone=mesh(new T.CylinderGeometry(data.r[0],data.r[1],baseLen,36,1,true),material,effects,false,false);
  cone.position.copy(a).lerp(b,.5);
  cone.quaternion.setFromUnitVectors(UP,span.clone().normalize());
  cone.renderOrder=5;
  dynamicShafts.push({ cone, anchorTop: a.clone(), baseLen, baseDir: span.clone().normalize() });
}
window.__addDynamicShaft = (data, idx) => lightShaft(data, idx);
lightVolumes.forEach(lightShaft);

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
  window.__horizonMat = hMat;
})();

const dustPositions=[], dustSeed=[];
for(let i=0;i<118;i++) {
  const shaft=lightVolumes[i%lightVolumes.length], top=V(...shaft.top), low=V(...shaft.low);
  const rise=range(.06,.96), direction=range(0,TAU), radius=mix(shaft.r[0],shaft.r[1],rise)*range(.10,.83);
  const point=top.lerp(low,rise).add(V(Math.cos(direction)*radius,0,Math.sin(direction)*radius));
  dustPositions.push(point.x,point.y,point.z);
  dustSeed.push(range(0,TAU), i%13===0?1:0,range(.6,1.4));
}
const dustGeometry=new T.BufferGeometry();
dustGeometry.setAttribute('position',new T.Float32BufferAttribute(dustPositions,3));
dustGeometry.setAttribute('aFleck',new T.Float32BufferAttribute(dustSeed,3));
const viewScale={value:3.2};
const dust=new T.Points(dustGeometry,new T.ShaderMaterial({
  uniforms:{uTime:clockUniform,uScale:viewScale},
  transparent:true, depthWrite:false, blending:T.AdditiveBlending,
  vertexShader:`
    attribute vec3 aFleck;
    uniform float uTime,uScale;
    varying vec3 vFleck;
    void main(){
      vFleck=aFleck;
      vec3 p=position;
      p.x+=.088*sin(uTime*.52+aFleck.x);
      p.z+=.082*cos(uTime*.49+aFleck.x*1.15);
      p.y+=.142*cos(uTime*.42+aFleck.x*.93)+.026*sin(uTime*1.50+aFleck.x);
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      gl_PointSize=clamp(uScale*aFleck.z*(1.0+aFleck.y*1.86),1.2,24.);
    }
  `,
  fragmentShader:`
    uniform float uTime;
    varying vec3 vFleck;
    void main(){
      vec2 p=gl_PointCoord-.5;
      float distanceToCenter=length(p);
      float ball=1.-smoothstep(.15,.48,distanceToCenter);
      float luster=.54+.46*sin(vFleck.x+uTime*.69);
      float a=atan(p.y,p.x);
      float filament=smoothstep(.87,.995,cos(a*9.))*smoothstep(.04,.19,distanceToCenter)*(1.-smoothstep(.24,.50,distanceToCenter));
      float stem=(1.-smoothstep(.012,.067,abs(p.x-p.y*.27)))*smoothstep(-.49,-.24,p.y)*(1.-smoothstep(-.11,.02,p.y));
      float fluff=ball*.33+filament*.63+stem*.76;
      gl_FragColor=vec4(.99,.92,.69,mix(ball,fluff,vFleck.y)*luster*.57);
    }
  `,
}));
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
// cables 保持动态层以便触碰晃动与电火花特效
const cablePoints=[[-5.93,5.43,1.21],[-3.10,4.26,1.85],[.34,3.39,2.07],[3.85,3.22,1.91],[6.97,3.60,1.55]];
curve(cables,M.dark,cablePoints,.017,50,6);
curve(cables,M.rust,cablePoints.map(([x,y,z],i)=>[x,y-.18*Math.sin(i*Math.PI/4)-.062,z+.065]),.0095,46,5);
curve(cables,M.dark,[[-5.97,5.52,1.17],[-6.27,4.09,1.78],[-6.84,3.29,3.093]],.013,20,5);
curve(cables,M.dark,[[1.42,6.12,-6.14],[3.42,4.92,-6.00],[5.95,4.18,-6.47],[6.58,4.36,-6.72]],.016,22,5);
cylinder(cables,M.rust,[6.58,.055,-6.72],[6.58,4.442,-6.72],.043,8);
cylinder(cables,M.steel,[6.33,4.20,-6.72],[6.78,4.20,-6.72],.028,7);
for(const [x,y,z] of [[-3.18,4.27,1.848],[-.7,3.61,2.007],[3.61,3.20,1.89],[5.42,3.51,1.55]]) {
  ivy(x,y,z,[[0,0,0],[.17,-.06,.045],[.30,-.17,.02],[.41,-.31,.019],[.30,-.53,.083],[.45,-.76,.04]],.111,.04,true,V(.15,.28,1),cables);
}
ivy(-2.51,4.081,1.916,[[0,0,0],[.31,-.083,.02],[.67,-.174,.043],[1.03,-.273,.078],[1.48,-.424,.072],
  [1.69,-.53,.075],[1.87,-.79,.094],[1.97,-.93,.106]],.134,.056,true,V(.05,.29,1),cables);

const curtainMaterials=[
  toon(0xd5c7a7,{paint:'tile',side:T.DoubleSide,vertices:true}),
  toon(0xa38d63,{paint:'tile',side:T.DoubleSide,vertices:true}),
];
function linen(x,y,z,w,h,rotation,phase,variant) {
  const g=moving(effects,x,y,z);
  g.rotation.y=rotation;
  const meshWidth=20, meshHeight=14;
  const vertices=[],colors=[],indices=[];
  for(let row=0;row<=meshHeight;row++) {
    for(let column=0;column<=meshWidth;column++) {
      vertices.push(0,0,0);
      const stripe=variant===0?column%7===0:.28+.7*(column%5!==0);
      const tint=stripe?1:.81;
      colors.push(tint,tint,tint);
      if(row===meshHeight || column===meshWidth) continue;
      const k=row*(meshWidth+1)+column;
      indices.push(k,k+1,k+meshWidth+1,k+1,k+meshWidth+2,k+meshWidth+1);
    }
  }
  const material=curtainMaterials[variant];
  const geometry=new T.BufferGeometry();
  const positions=new T.Float32BufferAttribute(vertices,3).setUsage(T.DynamicDrawUsage);
  geometry.setAttribute('position',positions);
  geometry.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  const cloth=mesh(geometry,material,g,false,true);
  cloth.frustumCulled=false;
  const anchor=range(.61,.94);
  function fold(t) {
    for(let row=0;row<=meshHeight;row++) {
      for(let column=0;column<=meshWidth;column++) {
        const u=column/meshWidth, v=row/meshHeight;
        const thread=1-.26*Math.pow(u,2)+.048*Math.cos(u*37)-.119*Math.max(0,Math.sin(u*14+phase))**4;
        const wave=Math.sin(t*1.66+u*10.3-v*3.1+phase);
        const wrinkle=.065*Math.sin(u*26.7+v*.9)+.030*Math.sin(u*44.7-phase);
        positions.setXYZ(row*(meshWidth+1)+column,
          (u-.5)*w*(anchor+.18*v)+w*.04*v*wave,
          -v*h*thread+w*.043*wave*v*v,
          wrinkle*(.64+.4*v)+v*v*(.052*wave+.043*Math.sin(t*2.42+u*18+phase))
        );
      }
    }
    positions.needsUpdate=true;
    geometry.computeVertexNormals();
  }
  fold(0);
  animators.push(fold);
}
linen(-5.40,4.55,1.021,.72,1.26,.10,.36,0);
linen(-5.83,4.67,-2.11,.59,1.14,Math.PI/2,1.6,0);
linen(4.60,4.91,-4.16,.48,.68,-.08,1.94,1);

// Insects, and a sparrow that rests on the sagging line between flights.
const insects = group(effects,0,0,0,'昆虫与小鸟');
const inkWing=toon(0x69513d,{side:T.DoubleSide});
const insectBody=toon(0x45463c);
const wingColors=[toon(0xea9c49,{side:T.DoubleSide}),toon(0xc393bd,{side:T.DoubleSide}),toon(0xf5d388,{side:T.DoubleSide})];
const wingSpots=[toon(0xffdf91,{side:T.DoubleSide}),toon(0xead1da,{side:T.DoubleSide}),toon(0xf5eed3,{side:T.DoubleSide})];
const butterflyOutline=[[.04,.016],[.12,.048],[.179,.121],[.171,.187],[.136,.216],[.072,.201],[.036,.169],[-.016,.204],[-.104,.184],[-.132,.135],[-.112,.088],[-.058,.054],[-.035,.008]];
function butterfly(index,center){
  const g=moving(insects,...center);
  const scale=index===0?1.11:.77;
  g.scale.setScalar(scale);
  ellipsoid(g,insectBody,0,0,0,.077,.015,.017,smoothStone);
  const wings=[];
  for(const side of [-1,1]) {
    const wing=group(g,0,0,0);
    surface(wing,inkWing,butterflyOutline.map(([x,z])=>[x,z*side]),0,[],false);
    surface(wing,wingColors[index],butterflyOutline.map(([x,z])=>[x*.84,z*side*.87]),.002,[],false);
    for(const [x,z,s] of [[.091,.157,.027],[.125,.123,.019],[-.076,.136,.023],[-.093,.109,.014]]) {
      surface(wing,wingSpots[index],organicOutline(x,side*z,s,s*.60,8,.06),.004);
    }
    wings.push(wing);
  }
  for(const side of [-1,1]) {
    curve(g,insectBody,[[.057,.006,side*.009],[.071,.016,side*.02],[.094,.023,side*.032]],.0023,7,4);
  }
  const phase=range(0,TAU);
  const bfState = { p: phase, resting: false, timer: 2.5 + index * 1.1, lastT: 0, wingMix: 1 };
  animators.push(t=>{
    const dt = Math.min(0.05, Math.max(0.001, t - bfState.lastT));
    bfState.lastT = t;
    bfState.timer -= dt;
    if (bfState.timer <= 0) {
      bfState.resting = !bfState.resting;
      bfState.timer = bfState.resting ? (2.2 + Math.random() * 1.8) : (4.5 + Math.random() * 4.0);
    }
    bfState.wingMix = mix(bfState.wingMix, bfState.resting ? 0 : 1, Math.min(1, dt * 6));
    if (!bfState.resting) bfState.p += dt * (.68 + index * .15);
    const p = bfState.p;
    const tgtY = center[1] + Math.cos(p*1.13)*.28 + Math.sin(p*2.16)*.104 - (bfState.resting ? 0.16 : 0);
    g.position.x = center[0]+Math.sin(p)*.69+Math.sin(p*1.48)*.21;
    g.position.y = mix(g.position.y, tgtY, Math.min(1, dt * 5));
    g.position.z = center[2]+Math.cos(p*.81)*.58+Math.cos(p*2)*.113;
    g.rotation.y = Math.atan2(.81*Math.sin(p*.81),.94*Math.cos(p));
    g.rotation.z = bfState.resting ? 0.04 : .18*Math.sin(p*1.59);
    const flyW = .47 + .66 * Math.sin(t * 16.4 + phase);
    const restW = .58 + .42 * Math.sin(t * 2.2 + phase); // 停落花草尖缓缓开合双翅！
    const wAng = mix(restW, flyW, bfState.wingMix);
    for(let i=0;i<2;i++) wings[i].rotation.x=(i?1:-1)*wAng;
  });
}
butterfly(0,[-1.23,1.21,2.80]);
butterfly(1,[5.18,.91,5.84]);
butterfly(2,[-4.50,2.04,4.77]);

const dragon=moving(insects,3.58,.48,4.44);
const dragonTint=toon(0x478b77);
ellipsoid(dragon,dragonTint,.023,0,0,.139,.017,.017);
ellipsoid(dragon,M.dark,.113,.013,0,.033,.023,.022,smoothStone);
const translucentWing = new T.MeshPhongMaterial({color:0xc4e8d9,shininess:96,specular:0xfff9cd,side:T.DoubleSide,transparent:true,opacity:.62,depthWrite:false});
const dragonWings=[];
for(const sign of [-1,1]) {
  const g=group(dragon,.033,.005,0);
  surface(g,translucentWing,[[0,0],[.035,sign*.072],[.074,sign*.175],[.047,sign*.231],[.016,sign*.202],[-.012,sign*.093]],.001);
  surface(g,translucentWing,[[-.027,0],[-.027,sign*.11],[-.047,sign*.205],[-.080,sign*.181],[-.076,sign*.091]],.002);
  line(g,[[.005,.003,0],[.039,.003,sign*.139],[.049,.003,sign*.218]],glassInk);
  dragonWings.push(g);
}
const drState = { a: 1.9, b: 0, hover: false, timer: 3.2, lastT: 0 };
animators.push(t=>{
  const dt = Math.min(0.05, Math.max(0.001, t - drState.lastT));
  drState.lastT = t;
  drState.timer -= dt;
  if (drState.timer <= 0) {
    drState.hover = !drState.hover;
    drState.timer = drState.hover ? (1.2 + Math.random() * 1.1) : (3.5 + Math.random() * 3.0);
  }
  const spd = drState.hover ? 0.06 : 1.0;
  drState.a += dt * .76 * spd;
  drState.b += dt * .95;
  const a = drState.a, b = drState.b;
  dragon.position.set(3.36+1.22*Math.cos(a)+.14*Math.sin(b*1.81), .62+.25*Math.cos(b)*(drState.hover?0.25:1), 4.98+1.04*Math.sin(a));
  dragon.rotation.y=Math.atan2(-Math.cos(a),-Math.sin(a));
  dragon.rotation.z=(drState.hover ? 0.03 : .17)*Math.cos(b*2);
  for(let i=0;i<2;i++) dragonWings[i].rotation.x=(i?1:-1)*(.23+.38*Math.sin(t*38));
});

const bird=moving(insects,0,0,0);
bird.scale.setScalar(1.08);
const feather=toon(0x887356,{side:T.DoubleSide}), stripeFeather=toon(0x574c41,{side:T.DoubleSide});
const birdBreast=toon(0xe7ce9d);
ellipsoid(bird,feather,0,0,0,.153,.086,.078);
ellipsoid(bird,birdBreast,.040,-.031,.001,.109,.069,.067);
const head=group(bird,.117,.057,0);
ellipsoid(head,feather,0,0,0,.074,.069,.063);
for(const sign of [-1,1]) {
  ellipsoid(head,birdBreast,.017,-.017,sign*.049,.041,.033,.012);
  ellipsoid(head,M.dark,.031,.017,sign*.054,.010,.010,.008,smoothStone);
}
const beak=mesh(new T.ConeGeometry(.022,.059,7),M.oak,head);
beak.position.set(.082,-.005,0);
beak.rotation.z=-Math.PI/2;
surface(bird,stripeFeather,[[-.09,-.045],[-.28,-.063],[-.247,-.011],[-.277,.053],[-.092,.039]],.009);
const birdWings=[];
for(const sign of [-1,1]) {
  const wing=group(bird,-.04,.017,sign*.042);
  surface(wing,feather,[[.096,0],[.049,sign*.145],[.004,sign*.282],[-.051,sign*.378],[-.087,sign*.404],[-.115,sign*.326],
    [-.139,sign*.324],[-.15,sign*.273],[-.153,sign*.22],[-.15,sign*.157],[-.164,sign*.097],[-.136,0]],.007);
  surface(wing,stripeFeather,[[-.033,sign*.266],[-.052,sign*.375],[-.087,sign*.404],[-.116,sign*.316],[-.142,sign*.318],[-.147,sign*.243]],.009);
  birdWings.push(wing);
}
const feet=group(bird,.030,-.035,0);
for(const z of [-.031,.032]){
  curve(feet,M.rust,[[.007,-.009,z],[.012,-.056,z],[-.009,-.074,z],[.034,-.070,z]],.0075,8,5);
}
const wirePath=new T.CatmullRomCurve3(cablePoints.map(p=>V(...p)));
const perch=wirePath.getPoint(.703).add(V(.016,.110,0));
const arrivals=new T.CatmullRomCurve3([V(-6.63,5.30,6.34),V(-4.69,4.96,5.89),V(-1.14,4.62,4.64),V(1.13,3.82,3.51),perch]);
const departures=new T.CatmullRomCurve3([perch,V(3.87,3.72,1.34),V(5.53,4.42,-.92),V(6.74,5.18,-4.74)]);
const heroBirdState = { scared: false, scareT: 0, startPos: perch.clone(), lastT: 0 };
window.__heroBird = {
  bird,
  perch,
  get isPerched() { return bird.visible && !heroBirdState.scared && bird.position.distanceTo(perch) < 0.45; },
  scare(reason = 'click') {
    if (!bird.visible || heroBirdState.scared) return false;
    heroBirdState.scared = true;
    heroBirdState.scareT = 0;
    heroBirdState.startPos.copy(bird.position);
    if (typeof AudioEngine !== 'undefined') { AudioEngine.birdChirp(bird.position); AudioEngine.birdFlap(bird.position); }
    if (typeof InteractionSystem !== 'undefined') {
      InteractionSystem.showToast(
        reason === 'zap'
          ? '⚡ 电流窜过电线！机警的大麻雀提前振翅高飞，灵巧躲过了电击！'
          : '停在电线上的大麻雀被惊动，「啾！」地一声展翅掠过街角飞向高空！',
        2800
      );
    }
    return true;
  }
};
animators.push(t=>{
  const dtB = Math.min(0.05, Math.max(0.001, t - heroBirdState.lastT));
  heroBirdState.lastT = t;
  if (heroBirdState.scared) {
    heroBirdState.scareT += dtB;
    const f = heroBirdState.scareT / 3.4;
    if (f >= 1) {
      heroBirdState.scared = false;
      bird.visible = false;
    } else {
      bird.visible = true;
      feet.visible = false;
      const u = clamp(f, 0, 1);
      const p = departures.getPointAt(u);
      const tangent = departures.getTangentAt(u);
      bird.position.copy(p).add(V(0, Math.sin(u * Math.PI) * 1.45, 0));
      bird.rotation.set(0, Math.atan2(-tangent.z, tangent.x), 0.24 + Math.asin(clamp(tangent.y, -0.9, 0.9)) * 0.58);
      head.rotation.y = 0;
      for(let i=0;i<2;i++){
        const wing=birdWings[i], side=i?1:-1;
        wing.rotation.x=side*(.42 + .82*Math.sin(t*24.0));
        wing.rotation.y=side*(.08 + Math.sin(t*24.0+.4)*.16);
        wing.scale.setScalar(1);
      }
    }
    return;
  }
  const age=(t+1.39)%34.7;
  bird.visible=age<15.9;
  if(!bird.visible) return;
  const perched=age>3.8 && age<12.3;
  feet.visible=perched || age>3.43 && age<3.8;
  if(perched) {
    bird.position.copy(perch);
    bird.rotation.set(.05,.62,.108+Math.sin(t*.94)*.036);
    head.rotation.y=.44*Math.sin(t*.93);
  } else {
    const path=age<=3.8?arrivals:departures;
    const u=age<=3.8?clamp(age/3.8,0,1):clamp((age-12.3)/3.6,0,1);
    const tangent=path.getTangentAt(u);
    bird.position.copy(path.getPointAt(u));
    bird.rotation.set(0,Math.atan2(-tangent.z,tangent.x),.19+Math.asin(tangent.y)*.58);
    head.rotation.y=0;
  }
  for(let i=0;i<2;i++){
    const wing=birdWings[i], side=i?1:-1;
    wing.rotation.x=side*(perched ? 1.33 : .42 + .76*Math.sin(t*17.8));
    wing.rotation.y=side*(perched ? .75 : .08+Math.sin(t*17.8+.4)*.16);
    wing.scale.setScalar(perched?.51:1);
  }
});


// [SOURCE_SLICE L8098..L8413]
// ============================================================================
// ひかり坂街区精细扩展（对标原场景三渲二工艺）
// 参照系：北=-Z(深处)，南=+Z(近屏)，西=-X(左)，东=+X(右)
// 尺寸：x ∈ [-7.25, +19.50], z ∈ [-7.25, +18.00], 地下至 y = -4.75
// 地下净高已向上抬升：顶板底 y = -0.92，站台面 y = -3.35（净高 2.43m），轨床 y = -4.35
// ============================================================================
const extRoot = group(world, 0, 0, 0, '街区精细扩展');
staticRoots.push(extRoot);

// 扩展专属三渲二材质（全部复用 toon() 手绘斑驳/树影/焦散管线）
const EM = {
  stucco: toon(0xe6dec6, { paint: 'cement' }),
  stuccoDark: toon(0xc8c0a8, { paint: 'cement' }),
  trimWood: toon(0x8a6445, { paint: 'wood' }),
  darkWood: toon(0x5d4131, { paint: 'wood' }),
  roofMetal: toon(0x5d7e70, { paint: 'rust' }),
  roofRust: toon(0x9a5940, { paint: 'rust' }),
  trainCream: toon(0xeee2bf, { paint: 'rust' }),
  trainGreen: toon(0x467963, { paint: 'rust' }),
  trainSeat: toon(0x5c896a, { paint: 'tile' }),
  subwaySilver: toon(0xb8c6c2, { paint: 'rust' }),
  subwayTeal: toon(0x3a7c73, { paint: 'rust' }),
  boothGreen: toon(0x3f7c61, { paint: 'rust' }),
  slideBlue: toon(0x688d97, { paint: 'rust' }),
  swingYellow: toon(0xdba954, { paint: 'rust' }),
  subwayTile: toon(0xd8ddd0, { paint: 'tile' }),
  subwayDark: toon(0x7c8a84, { paint: 'cement' }),
  gateMetal: toon(0x889e98, { paint: 'rust' }),
  velvetRed: toon(0xa94d4b, { paint: 'tile' }),
  safetyYellow: toon(0xe6be5a, { paint: 'road' }),
  catOrange: toon(0xd98448),
  catDark: toon(0x413c38),
  egretWhite: toon(0xf5f2e6),
  lampWarm: new T.MeshPhongMaterial({ color: 0xc2bcac, emissive: 0x000000, emissiveIntensity: 0.0, shininess: 18 }),
  lampCyan: new T.MeshPhongMaterial({ color: 0xdff5ec, emissive: 0x9de6cf, emissiveIntensity: 0.25, shininess: 45 }),
  emergencyGreen: new T.MeshPhongMaterial({ color: 0x456356, emissive: 0x000000, emissiveIntensity: 0.0, shininess: 18 }),
  gateLed: new T.MeshPhongMaterial({ color: 0x495450, emissive: 0x000000, emissiveIntensity: 0.0 }),
};

// 辅助：给平面面板贴复古瓷砖网格纹理
function subwayTileWallTexture() {
  return imageTexture(512, 256, (g, w, h) => {
    g.fillStyle = '#d3d9c8';
    g.fillRect(0, 0, w, h);
    g.strokeStyle = 'rgba(72, 88, 78, 0.26)';
    g.lineWidth = 2;
    for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    for (let y = 0; y <= h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    // 水渍与青苔斑块
    for (let i = 0; i < 48; i++) {
      const gx = range(0, w), gy = range(0, h), gr = range(10, 44);
      const grad = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
      grad.addColorStop(0, i % 3 ? 'rgba(92, 114, 86, 0.22)' : 'rgba(128, 102, 72, 0.16)');
      grad.addColorStop(1, 'rgba(92, 114, 86, 0)');
      g.fillStyle = grad;
      g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
    }
    // 顶部绿带线（地铁站台经典色带）
    g.fillStyle = 'rgba(64, 126, 110, 0.68)';
    g.fillRect(0, 26, w, 14);
    g.fillStyle = 'rgba(232, 206, 134, 0.55)';
    g.fillRect(0, 40, w, 4);
  });
}

function stationSignTex(title, sub, accent = '#3e7c6d') {
  return imageTexture(384, 112, (g, w, h) => {
    g.fillStyle = '#efe8d0';
    g.fillRect(0, 0, w, h);
    g.fillStyle = accent;
    g.fillRect(0, h - 22, w, 22);
    g.fillStyle = '#d8b45c';
    g.fillRect(w * 0.43, h - 22, w * 0.14, 22);
    g.strokeStyle = '#384b44';
    g.lineWidth = 4;
    g.strokeRect(4, 4, w - 8, h - 8);
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillStyle = '#2d4039';
    g.font = '700 40px "Yu Gothic", "Meiryo", sans-serif';
    g.fillText(title, w / 2, 42);
    g.fillStyle = '#4e635b';
    g.font = '600 17px "Yu Gothic", sans-serif';
    g.fillText(sub, w / 2, 75);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = 'rgba(110, 104, 82, 0.16)';
      g.fillRect(range(0, w), range(0, h), range(1, 7), range(1, 3));
    }
  });
}

const extLeaves = foliageBuffer();
const extBlossoms = foliageBuffer();

// ----------------------------------------------------------------------------
// 1. 扩展地层公共辅助函数与本区 (#1 核心老街 x: -7.25..7.25, z: -7.25..7.25) 地质切面
// （#2 东侧商铺 / #3 高架铁路 / #4 南侧公园地铁的地台、人行道、护栏与切面已按真实边界归位至各自区块）
// ----------------------------------------------------------------------------
const extGround = group(extRoot, 0, 0, 0, '核心老街扩展地层与切面');

const roadPuddlePoly = [
  [7.60, 3.70], [9.40, 3.35], [11.80, 3.45], [13.55, 4.10], [14.20, 5.10],
  [13.45, 6.20], [10.80, 6.55], [8.20, 6.30], [7.60, 5.35]
];

// [v71] 精工昭和日式市政管状人行道防护栏（已收口至全局公共资产库 HKProps.buildGuardrail）
function buildGuardrailUnit(parent, opts = {}) {
  const mapped = { ...opts };
  if (mapped.weathering == null) {
    if (opts.brokenMid) mapped.weathering = 0.85;
    else if (opts.rightRust || (opts.rightDrop && opts.rightDrop > 0.02)) mapped.weathering = 0.62;
    else mapped.weathering = 0.42;
  }
  if (!mapped.damageMode && opts.brokenMid) mapped.damageMode = 'brokenMid';
  return HKProps.buildGuardrail(parent, mapped);
}

// 外缘地质分层切面公共构造器（支持指定归属父容器 parent，确保各区切面归属本区）
function buildCutWall(x0, z0, x1, z1, yTop, yBot, steps = 16, parent = extGround) {
  const targetParent = parent || extGround;
  const pts = [];
  for (let i = 0; i <= steps; i++) pts.push([mix(x0, x1, i / steps), mix(z0, z1, i / steps)]);
  const rawBands = [
    [yTop, -0.24, M.tar],
    [-0.24, -0.62, M.mortar],
    [-0.62, -2.85, M.soil],
    [-2.85, yBot, M.base],
  ];
  for (const [ra, rb, mat] of rawBands) {
    const ya = Math.min(yTop, ra), yb = Math.max(yBot, rb);
    if (ya <= yb + 0.005) continue;
    const verts = [];
    for (let i = 0; i < pts.length - 1; i++) {
      const a = [pts[i][0], ya, pts[i][1]];
      const b = [pts[i + 1][0], ya, pts[i + 1][1]];
      const c = [pts[i + 1][0], yb, pts[i + 1][1]];
      const d = [pts[i][0], yb, pts[i][1]];
      verts.push(...a, ...d, ...b, ...b, ...d, ...c);
    }
    mesh(arbitraryGeometry(verts), mat, targetParent);
  }
  const len = Math.hypot(x1 - x0, z1 - z0);
  const hSpan = Math.max(0.2, yTop - yBot);
  const count = Math.floor(len * Math.min(4.2, hSpan * 1.4));
  for (let i = 0; i < count; i++) {
    const f = range(0.02, 0.98);
    const px = mix(x0, x1, f), pz = mix(z0, z1, f);
    const py = range(yBot + 0.14, yTop - 0.14);
    cobble(targetParent, px, py, pz, range(0.05, 0.14), py < -1.5 ? M.base : pick(rockColors), 0.55);
  }
}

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

// 2) 不规则有机地下渗水暗池（绕开周边岸岩）+ 水底鹅卵石河床
const cavePoolPoly = organicOutline(-3.75, -3.15, 2.95, 3.25, 18, 0.18);
waterSurface(cavePoolPoly, -4.14, 'pond');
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
  moss(bx, topY, bz, Math.min(rx, rz) * 0.65, caveG);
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

// 5) 嵌入式东岩壁旧红砖暗渠排水口 + 垂落水流与白色水波纹
const culvert = group(caveG, -0.52, -2.85, -4.35, '砖砌暗渠出水口');
box(culvert, M.brick, 0, 0, 0, 0.36, 0.92, 1.05, true);
box(culvert, M.dark, -0.14, -0.05, 0, 0.16, 0.58, 0.56);
cylinder(culvert, M.rust, [-0.10, -0.08, 0], [-0.45, -0.12, 0], 0.14, 10).rotation.z = Math.PI / 2;
cylinder(caveG, M.glass, [-0.95, -2.98, -4.35], [-1.06, -4.14, -4.35], 0.036, 8);
torus(caveG, M.cream, -1.06, -4.12, -4.35, 0.22, 0.014, 14).rotation.x = Math.PI / 2;
rounded(caveG, M.rust, -5.05, -4.12, -3.55, 0.38, 0.18, 0.28, 0.02).rotation.set(0.16, 0.45, -0.10);

// 6) 100% 落地锚固的发光荧光蘑菇群与本区私有蕨类缓冲
const glowMushroomMat = new T.MeshBasicMaterial({ color: 0x8af6e2 });
const glowStemMat = toon(0xd8efe6);
for (const [ax, ay, az, spread] of rockAnchors) {
  const count = 3 + Math.floor(random() * 3);
  for (let m = 0; m < count; m++) {
    const ox = range(-spread, spread), oz = range(-spread, spread);
    const h = range(0.11, 0.26), r = range(0.055, 0.125);
    const baseY = ay - 0.03;
    cylinder(caveG, glowStemMat, [ax + ox, baseY, az + oz], [ax + ox, baseY + h, az + oz], r * 0.22, 6);
    const cap = mesh(new T.SphereGeometry(r, 8, 6, 0, TAU, 0, Math.PI * 0.56), glowMushroomMat, caveG);
    cap.position.set(ax + ox, baseY + h - 0.015, az + oz);
  }
}
// [v3.2 公共资产还原] 2 簇洞底岩顶荧光菌菇（粗粒度 trigger 碰撞，穿过触发孢子；精确贴岩顶）
HKProps.buildBioMushrooms(caveG, {
  variant: 'cluster', x: -1.75, y: -4.018, z: -5.35, ry: 0.55,
  seed: 160, weathering: 0.58, name: '洞穴荧光菌菇群',
});
HKProps.buildBioMushrooms(caveG, {
  variant: 'bellLantern', x: -1.65, y: -4.036, z: -1.55, ry: 1.25,
  seed: 161, weathering: 0.62, name: '洞穴吊钟小菇群',
});
const caveLeaves = foliageBuffer();
for (const idx of [0, 1, 2, 3]) {
  const [ax, ay, az] = rockAnchors[idx];
  fern(ax + 0.18, ay - 0.02, az - 0.15, 0.46, caveLeaves, caveG);
}
flushLeaves(caveLeaves, leafM, caveG);

// 7) 洞穴活体生物：绕中央根盘游动的 3 条发光小鱼 + 趴在西北湿石顶的蓝斑蝾螈 + 洞顶 3 只小蝙蝠
const caveFishes = [];
const fishMat = new T.MeshBasicMaterial({ color: 0xc2fff4 });
for (let f = 0; f < 3; f++) {
  const fg = moving(effects, -3.8, -4.16, -4.2);
  ellipsoid(fg, fishMat, 0, 0, 0, 0.12, 0.042, 0.036, smoothStone);
  const tail = mesh(new T.ConeGeometry(0.042, 0.09, 4), fishMat, fg);
  tail.position.set(-0.14, 0, 0);
  tail.rotation.z = -Math.PI / 2;
  caveFishes.push({ g: fg, tail, cx: hubX, cz: hubZ, rx: 1.55 + f * 0.34, rz: 1.45 + f * 0.28, spd: 0.42 + f * 0.12, ph: f * 2.1 });
}
const [sx, sy, sz] = rockAnchors[1];
const salamander = moving(effects, sx, sy - 0.01, sz);
salamander.rotation.y = 0.72;
const salaMat = toon(0x3a647a);
ellipsoid(salamander, salaMat, 0, 0.04, 0, 0.15, 0.045, 0.055, smoothStone);
ellipsoid(salamander, salaMat, 0.15, 0.05, 0, 0.065, 0.038, 0.048, smoothStone);
for (const [bx, bz] of [[-0.04, 0.03], [0.05, -0.02], [0.01, 0.025]]) ellipsoid(salamander, glowMushroomMat, bx, 0.075, bz, 0.016, 0.012, 0.016, smoothStone);
const salaTail = group(salamander, -0.13, 0.035, 0);
curve(salaTail, salaMat, [[0, 0, 0], [-0.11, 0, 0.03], [-0.22, -0.01, -0.02]], 0.022, 8, 5);
const salaGillM = toon(0xa83e48);
for (const side of [-1, 1]) {
  for (let g = 0; g < 3; g++) {
    cylinder(salamander, salaGillM, [0.10 - g * 0.014, 0.052, side * 0.042], [0.08 - g * 0.02, 0.068 + g * 0.008, side * 0.085], 0.006, 4);
  }
  for (const lx of [0.065, -0.075]) {
    cylinder(salamander, salaMat, [lx, 0.032, side * 0.045], [lx + 0.015, 0.015, side * 0.095], 0.011, 5);
    cylinder(salamander, salaMat, [lx + 0.015, 0.015, side * 0.095], [lx + 0.032, 0.004, side * 0.118], 0.008, 5);
  }
}
salamander.userData.baseY = sy - 0.01;
salamander.userData.diveT = 0;
const caveBats = [];
for (const [bx, by, bz] of [[-5.6, -1.62, -4.6], [-2.3, -1.64, -5.7], [-4.4, -1.62, -1.9]]) {
  const bg = moving(effects, bx, by, bz);
  ellipsoid(bg, M.dark, 0, -0.12, 0, 0.055, 0.09, 0.048, smoothStone);
  box(bg, M.dark, -0.05, -0.10, 0, 0.07, 0.11, 0.02);
  box(bg, M.dark,  0.05, -0.10, 0, 0.07, 0.11, 0.02);
  caveBats.push({ g: bg, ph: bx * 1.7 });
}
const caveWildlife = { fishPanic: 0, batPanic: 0, lastT: 0 };
animators.push((t) => {
  const dt = Math.min(0.05, Math.max(0.001, t - caveWildlife.lastT));
  caveWildlife.lastT = t;
  caveWildlife.fishPanic = Math.max(0, caveWildlife.fishPanic - dt * 0.65);
  caveWildlife.batPanic  = Math.max(0, caveWildlife.batPanic  - dt * 0.75);
  const spdMul = 1.0 + caveWildlife.fishPanic * 2.8;
  for (const cf of caveFishes) {
    cf.ph += dt * cf.spd * spdMul;
    const a = cf.ph;
    const radMul = 1.0 + caveWildlife.fishPanic * 0.18;
    const x = cf.cx + Math.cos(a) * cf.rx * radMul, z = cf.cz + Math.sin(a) * cf.rz * radMul;
    const dx = -Math.sin(a) * cf.rx, dz = Math.cos(a) * cf.rz;
    cf.g.position.set(x, -4.16 + Math.sin(t * 2.2 + cf.rx) * 0.015, z);
    cf.g.rotation.y = Math.atan2(-dz, dx);
    cf.tail.rotation.y = Math.sin(t * (9.5 + caveWildlife.fishPanic * 14) + cf.rx) * 0.38;
  }
  salaTail.rotation.y = Math.sin(t * (1.8 + caveWildlife.fishPanic * 3.0)) * 0.28;
  salamander.rotation.y = 0.72 + Math.sin(t * 0.45) * 0.16;
  for (const cb of caveBats) {
    const stretch = Math.max(0, Math.sin(t * 0.55 + cb.ph * 2.1) - 0.72) * 1.4;
    cb.g.rotation.z = Math.sin(t * (1.3 + caveWildlife.batPanic * 9.0) + cb.ph) * (0.08 + caveWildlife.batPanic * 0.36);
    cb.g.scale.x = 1.0 + stretch * 0.28;
  }
});
const caveLight = new T.PointLight(0x64f0da, 2.2, 11.5, 1.5);
caveLight.position.set(-3.6, -2.75, -4.4);
scene.add(caveLight);


// [SOURCE_SLICE L10343..L10653]
// ----------------------------------------------------------------------------
// 6. 动态生灵（车顶晒太阳三花猫 & 水畔点水白鹭）+ 额外丁达尔光束 + 夏夜萤火虫
// ----------------------------------------------------------------------------
// 6A. 高精度昭和猫咪通用建模器（分节躯干+四爪+尖耳粉内耳+胡须+眼鼻+动态尾巴+抚摸拱背蹭头动画！）
const catPinkMat = toon(0xe89ca2, { noSnow: true });
function buildDetailedCat(x, y, z, yaw, style = 'calico') {
  const root = moving(effects, x, y, z);
  root.rotation.y = yaw;
  const baseM = style === 'calico' ? EM.egretWhite : EM.catOrange;
  const patch1 = style === 'calico' ? EM.catOrange : M.cream;
  const patch2 = style === 'calico' ? EM.catDark : M.oak;
  const bodyG = group(root, 0, 0, 0);
  // 雕塑感弓背躯干、胸毛与臀部
  ellipsoid(bodyG, baseM, 0.0, 0.12, 0, 0.19, 0.10, 0.115, smoothStone);
  ellipsoid(bodyG, baseM, 0.12, 0.145, 0, 0.10, 0.095, 0.095, smoothStone); // 胸脯
  ellipsoid(bodyG, baseM, -0.11, 0.115, 0, 0.11, 0.095, 0.105, smoothStone); // 后胯
  // 斑纹（三花斑 / 橘猫条纹）
  ellipsoid(bodyG, patch1, -0.04, 0.155, 0.055, 0.095, 0.065, 0.072, smoothStone);
  ellipsoid(bodyG, patch2,  0.05, 0.155, -0.048, 0.085, 0.062, 0.068, smoothStone);
  if (style === 'ginger') ellipsoid(bodyG, M.cream, 0.14, 0.11, 0, 0.075, 0.065, 0.07, smoothStone);
  // 四条收拢的小腿与圆润白爪
  for (const [lx, lz] of [[0.13, -0.055], [0.13, 0.055], [-0.12, -0.065], [-0.12, 0.065]]) {
    cylinder(bodyG, baseM, [lx, 0.03, lz], [lx, 0.10, lz], 0.026, 7);
    ellipsoid(bodyG, EM.egretWhite, lx + 0.025, 0.026, lz, 0.036, 0.022, 0.028, smoothStone);
  }
  // 精细猫头（圆脸、吻部、粉鼻、杏眼、双耳含粉耳廓、细胡须）
  const head = group(bodyG, 0.21, 0.21, 0);
  ellipsoid(head, baseM, 0, 0, 0, 0.088, 0.078, 0.084, smoothStone);
  ellipsoid(head, EM.egretWhite, 0.068, -0.018, 0, 0.038, 0.028, 0.042, smoothStone); // 嘴套
  ellipsoid(head, catPinkMat, 0.096, -0.008, 0, 0.014, 0.010, 0.014, smoothStone);   // 粉鼻头
  if (style === 'calico') ellipsoid(head, patch1, -0.01, 0.035, 0.038, 0.052, 0.042, 0.045, smoothStone);
  for (const ez of [-0.044, 0.044]) {
    ellipsoid(head, M.dark, 0.066, 0.016, ez * 0.78, 0.014, 0.018, 0.012, smoothStone); // 杏眼
    const ear = mesh(new T.ConeGeometry(0.030, 0.072, 5), ez > 0 ? patch1 : patch2, head);
    ear.position.set(-0.005, 0.078, ez); ear.rotation.x = ez * 3.2;
    const inEar = mesh(new T.ConeGeometry(0.017, 0.046, 4), catPinkMat, head);
    inEar.position.set(0.004, 0.072, ez * 0.96); inEar.rotation.x = ez * 3.2;
    // 胡须
    for (const wy of [-0.012, -0.024]) line(head, [[0.075, wy, ez * 0.6], [0.065, wy - 0.008, ez * 2.1]], lineInk);
  }
  // 优雅弯曲猫尾
  // 右前爪独立舔毛枢轴（用于 groom_paw 抬爪洗脸）
  const pawLiftG = group(bodyG, 0.14, 0.10, 0.06);
  ellipsoid(pawLiftG, EM.egretWhite, 0.02, 0, 0, 0.026, 0.022, 0.024, smoothStone);
  pawLiftG.visible = false;
  const tail = group(bodyG, -0.19, 0.12, 0);
  curve(tail, style === 'calico' ? EM.catDark : EM.catOrange, [[0, 0, 0], [-0.09, 0.05, 0.04], [-0.15, 0.14, 0.08], [-0.12, 0.21, 0.05]], 0.021, 10, 6);
  const ctrl = { root, bodyG, head, tail, petTimer: 0, voiceIdx: 0, act: 'sit_tail', actTimer: 3.0 + Math.abs(x), lastT: 0 };
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - ctrl.lastT));
    ctrl.lastT = t;
    let tSx = 1, tSy = 1, tSz = 1, tRz = 0, tY = 0;
    let tHeadRz = 0, tHeadRy = 0, tHeadRx = 0, tTailRz = 0, tTailRy = 0;
    if (ctrl.petTimer > 0) {
      ctrl.petTimer = Math.max(0, ctrl.petTimer - dt);
      pawLiftG.visible = false;
      const p = Math.sin(ctrl.petTimer * 9.0);
      tSx = 0.95; tSy = 1.14 + Math.abs(p) * 0.06;
      tHeadRz = 0.22 + p * 0.24; tHeadRy = Math.sin(ctrl.petTimer * 6.0) * 0.35;
      tTailRz = 0.32 + Math.sin(ctrl.petTimer * 14.0) * 0.28; tTailRy = Math.sin(ctrl.petTimer * 10.0) * 0.45;
    } else {
      ctrl.actTimer -= dt;
      if (ctrl.actTimer <= 0) {
        const r = Math.random();
        if (r < 0.35) { ctrl.act = 'sit_tail'; ctrl.actTimer = 3.2 + Math.random() * 2.5; }
        else if (r < 0.60) { ctrl.act = 'groom_paw'; ctrl.actTimer = 2.6 + Math.random() * 1.4; }
        else if (r < 0.85) { ctrl.act = 'curl_sleep'; ctrl.actTimer = 4.0 + Math.random() * 3.0; }
        else { ctrl.act = 'stretch_bow'; ctrl.actTimer = 2.0; }
      }
      if (ctrl.act === 'groom_paw') {
        pawLiftG.visible = true;
        const lk = Math.sin(t * 9.0 + x);
        pawLiftG.position.set(0.16, 0.22 + lk * 0.035, 0.03);
        tHeadRz = -0.32 + lk * 0.14; tHeadRy = 0.28;
        tTailRy = Math.sin(t * 1.2 + x) * 0.15;
      } else if (ctrl.act === 'stretch_bow') {
        pawLiftG.visible = false;
        tSx = 1.18; tSy = 0.86; tSz = 0.94; tRz = -0.22; tY = -0.02;
        tHeadRz = 0.26; tTailRz = 0.55; tTailRy = Math.sin(t * 2.5) * 0.12;
      } else if (ctrl.act === 'curl_sleep') {
        pawLiftG.visible = false;
        tSx = 1.06; tSy = 0.78 + Math.sin(t * 1.6 + x) * 0.025; tSz = 1.14; tY = -0.035;
        tHeadRz = -0.24; tHeadRy = 0.48; tTailRy = 0.75; tTailRz = -0.18;
      } else {
        pawLiftG.visible = false;
        tSy = 1 + Math.sin(t * 1.8 + x) * 0.03;
        tHeadRz = Math.sin(t * 0.7 + z) * 0.08;
        tHeadRy = Math.sin(t * 0.5 + x) * 0.16;
        tTailRy = Math.sin(t * 1.35 + x) * 0.34;
      }
    }
    const sm = Math.min(1, dt * 6.5);
    bodyG.scale.x = mix(bodyG.scale.x, tSx, sm);
    bodyG.scale.y = mix(bodyG.scale.y, tSy, sm);
    bodyG.scale.z = mix(bodyG.scale.z, tSz, sm);
    bodyG.rotation.z = mix(bodyG.rotation.z, tRz, sm);
    bodyG.position.y = mix(bodyG.position.y, tY, sm);
    head.rotation.z = mix(head.rotation.z, tHeadRz, sm);
    head.rotation.y = mix(head.rotation.y, tHeadRy, sm);
    head.rotation.x = mix(head.rotation.x, tHeadRx, sm);
    tail.rotation.z = mix(tail.rotation.z, tTailRz, sm);
    tail.rotation.y = mix(tail.rotation.y, tTailRy, sm);
  });
  return ctrl;
}
const calicoCtrl = buildDetailedCat(-4.40, 1.43, 5.02, 0.45, 'calico');
const calicoCat = calicoCtrl.root;

// 6B. [已归位至 02_east_shops] 东侧积水马路白鹭 (egret / egretAI)
// 6C. [已归位至 02_east_shops / 04_south_park_subway] 书店屋顶与地铁楼梯井丁达尔光束

// 6D. 夏夜大规模萤火虫与发光生物孢子粒子系统（165 只覆盖全街区、公园、电车、地铁与两大地下秘境！）
const fireflyCount = 165;
const ffPos = [], ffSeed = [], ffColorMix = [];
for (let i = 0; i < fireflyCount; i++) {
  const zone = i % 5;
  let x, y, z, colMix = 0.0; // 0 = 暖黄绿萤火虫, 1 = 冷青荧光孢子
  if (zone === 0) { // 大榕树冠、みずき商店与东侧纯喫茶残垣
    x = range(-6.0, 13.5); y = range(0.6, 7.2); z = range(-5.8, 3.2); colMix = 0.0;
  } else if (zone === 1) { // 东侧积水马路、断桥与悬空电车车厢内
    x = range(6.5, 18.2); y = range(0.4, 7.4); z = range(-1.0, 9.2); colMix = 0.08;
  } else if (zone === 2) { // 西南破败口袋公园与地铁南口楼梯亭
    x = range(-6.8, 9.2); y = range(0.35, 3.0); z = range(8.2, 17.4); colMix = 0.0;
  } else if (zone === 3) { // 地下东西向地铁站与敞开车门地铁车厢
    x = range(-6.4, 18.2); y = range(-3.8, -1.25); z = range(9.5, 17.6); colMix = (i % 2 === 0) ? 0.15 : 0.78;
  } else { // 北侧巨榕地下生态洞穴 & 书店被侵蚀地下室
    const inCave = (i % 10 < 6);
    x = inCave ? range(-6.6, -0.7) : range(8.2, 13.2);
    y = range(-4.0, -1.55);
    z = range(-6.6, 0.5);
    colMix = inCave ? 0.92 : 0.45;
  }
  ffPos.push(x, y, z);
  ffSeed.push(range(0, TAU), range(0.65, 1.45), range(0.65, 1.35));
  ffColorMix.push(colMix);
}
const ffGeo = new T.BufferGeometry();
ffGeo.setAttribute('position', new T.Float32BufferAttribute(ffPos, 3));
ffGeo.setAttribute('aSeed', new T.Float32BufferAttribute(ffSeed, 3));
ffGeo.setAttribute('aBio', new T.Float32BufferAttribute(ffColorMix, 1));
const fireflyOpacity = { value: 0.0 };
const fireflies = new T.Points(ffGeo, new T.ShaderMaterial({
  uniforms: { uTime: clockUniform, uOpacity: fireflyOpacity, uScale: viewScale },
  transparent: true, depthWrite: false, blending: T.AdditiveBlending,
  vertexShader: `
    attribute vec3 aSeed;
    attribute float aBio;
    uniform float uTime, uScale;
    varying float vPulse;
    varying float vBio;
    void main() {
      vec3 p = position;
      p.x += 0.36 * sin(uTime * 0.58 * aSeed.y + aSeed.x);
      p.y += 0.28 * cos(uTime * 0.82 * aSeed.y + aSeed.x * 1.4);
      p.z += 0.32 * sin(uTime * 0.52 * aSeed.y + aSeed.x * 2.1);
      vPulse = 0.32 + 0.68 * pow(0.5 + 0.5 * sin(uTime * 2.2 * aSeed.z + aSeed.x), 2.0);
      vBio = aBio;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      gl_PointSize = clamp(uScale * 2.8 * aSeed.z, 4.0, 26.0);
    }
  `,
  fragmentShader: `
    uniform float uOpacity;
    varying float vPulse;
    varying float vBio;
    void main() {
      float d = length(gl_PointCoord - 0.5);
      float glow = exp(-d * d * 15.0);
      vec3 ffCol = vec3(0.86, 1.0, 0.46);
      vec3 bioCol = vec3(0.42, 1.0, 0.86);
      vec3 col = mix(ffCol, bioCol, vBio);
      gl_FragColor = vec4(col, glow * vPulse * uOpacity);
    }
  `,
}));
fireflies.renderOrder = 8;
effects.add(fireflies);

// 纯自然生物微光光源群（仅在黄昏/夏夜随萤火虫群呼吸起伏，彻底关闭所有人类电灯！）
const bioLightTree = new T.PointLight(0xd2f77e, 0.0, 12.0, 1.5);
bioLightTree.position.set(-1.5, 2.8, -1.2);
const bioLightRoad = new T.PointLight(0xdcf88a, 0.0, 12.5, 1.5);
bioLightRoad.position.set(12.2, 2.2, 4.6);
const bioLightTrain = new T.PointLight(0xcff582, 0.0, 8.5, 1.5);
bioLightTrain.position.set(railX - 0.6, 6.8, 1.4);
const bioLightPark = new T.PointLight(0xc8f278, 0.0, 12.5, 1.5);
bioLightPark.position.set(-1.8, 1.6, 12.8);
const bioLightSubway = new T.PointLight(0x7af5d0, 0.0, 14.0, 1.5);
bioLightSubway.position.set(6.5, -2.2, 13.8);
scene.add(bioLightTree, bioLightRoad, bioLightTrain, bioLightPark, bioLightSubway);

// ----------------------------------------------------------------------------
// [v3.2 公共资产还原] 街角旧木箱 + 2 只施工路锥由 core/systems_core.js 顶层创建并接入 Physics3D，
// 不能在 layout.js 里重复 `const` 声明（会触发全局词法重复声明 SyntaxError）。
// 因此在 core 就绪后原地清空旧手写几何、校正落点，并替换为 HKProps v3.2 实例，保留原变量与刚体引用。
// ----------------------------------------------------------------------------
if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.onPostCoreReady === 'function') {
  window.HikarizakaZoneAPI.onPostCoreReady('01_core_street', () => {
    if (streetBasket && streetBasket.isObject3D) {
      while (streetBasket.children.length) streetBasket.remove(streetBasket.children[0]);
      streetBasket.position.set(7.65, 0.155, 1.45);
      streetBasket.rotation.set(0, -0.30, 0);
      HKProps.buildCratesAndBoxes(streetBasket, {
        variant: 'woodCrate', x: 0, y: 0, z: 0, ry: 0,
        seed: 130, weathering: 0.74, name: '街角旧木箱',
      });
    }
    if (roadCone1 && roadCone1.isObject3D) {
      while (roadCone1.children.length) roadCone1.remove(roadCone1.children[0]);
      roadCone1.position.set(5.30, 0.055, 1.95);
      roadCone1.rotation.set(0, 0, 0);
      HKProps.buildUtilityBins(roadCone1, {
        variant: 'trafficCone', x: 0, y: 0, z: 0, ry: 0,
        seed: 131, weathering: 0.72, name: '施工路障锥',
      });
    }
    if (roadCone2 && roadCone2.isObject3D) {
      while (roadCone2.children.length) roadCone2.remove(roadCone2.children[0]);
      roadCone2.position.set(6.85, 0.055, 6.35);
      roadCone2.rotation.set(0, 0, 0);
      HKProps.buildUtilityBins(roadCone2, {
        variant: 'trafficCone', x: 0, y: 0, z: 0, ry: 0,
        seed: 132, weathering: 0.78, name: '施工路障锥',
      });
    }
  });
}

