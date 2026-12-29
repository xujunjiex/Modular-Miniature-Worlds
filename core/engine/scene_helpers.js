// ============================================================================
// core/engine/scene_helpers.js — Shared scene construction helpers (Scene Helpers)
// Extracted from zones/01_core_street/layout.js so Zones 02-08 have ZERO dependency on Zone 01.
// All helpers are exported as window properties (guarded, no top-level lexical redeclaration)
// so Zone 01 may still define its own copies until Phase 4 cleanup.
// ============================================================================
(function installHKSceneHelpers() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  if (!T) return;
  const rootWorld = (typeof world !== 'undefined') ? world : window.world;
  if (!rootWorld) return;

  // --- shared containers ---
  const vegetation = group(rootWorld, 0, 0, 0, '共享植被容器');
  if (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots)) staticRoots.push(vegetation);
  window.vegetation = window.vegetation || vegetation;
  const effects = group(rootWorld, 0, 0, 0, '共享水、阳光和微风');
  window.effects = window.effects || effects;
  window.viewScale = window.viewScale || { value: 3.2 };

  // --- strip / pavement helpers ---
function strip(parent, material, x, z, width, length, rotation, height = .060) {
  const points = [[-.5,-.50],[.34,-.49],[.40,-.37],[.50,-.34],[.49,.48],[.02,.50],[-.08,.45],[-.47,.50],[-.41,.21],[-.50,.15]]
    .map(([a,b]) => [x + a*width*Math.cos(rotation) - b*length*Math.sin(rotation),
                     z + a*width*Math.sin(rotation) + b*length*Math.cos(rotation)]);
  surface(parent,material,points,height);
}

  // --- chipRebar ---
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

  // --- glass shards ---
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

  // --- completeWindow ---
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

  // --- brickReveal ---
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

  // --- foliage materials & primitives ---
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

  // --- buildGroundedWallVine ---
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

  // --- interiorPlacard ---
const interiorPlacard=vintagePrint('水辺の町','窓をあけよう','#ddd0ac','#785746',true,280,360);

  // --- book / sheet / crate ---
const bookColors=[M.jade,M.red,M.oak,M.cream,M.cold,M.steel];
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

  // --- cable wirePath ---
const cablePoints=[[-5.93,5.43,1.21],[-3.10,4.26,1.85],[.34,3.39,2.07],[3.85,3.22,1.91],[7.32,3.58,1.55]];
  const wirePath = new T.CatmullRomCurve3(cablePoints.map(p => V(...p)));

  // --- curtains / linen ---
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

  // --- waterSurface ---
const rippleEvents=[
  { x:3.45,z:3.68,period:3.83,offset:.64 },
  { x:4.82,z:4.83,period:6.37,offset:2.13 },
  { x:2.34,z:5.78,period:6.89,offset:4.31 },
];
function waterSurface(points,height,kind,opts) {
  if (typeof window !== 'undefined' && window.HKWaterSystem && typeof window.HKWaterSystem.createPolygonWater === 'function') {
    const o = Object.assign({
      ripples: rippleEvents.map(a => new T.Vector4(a.x, a.z, a.period, a.offset)),
      parent: effects,
    }, opts || {});
    const built = window.HKWaterSystem.createPolygonWater(points, height, kind, o);
    if (built) {
      // Wire optional per-call ripple events into the unified water ripple pool (safe no-op if absent).
      if (Array.isArray(o.rippleEvents) && typeof window.HKWaterSystem.spawnRipple === 'function') {
        for (let i = 0; i < o.rippleEvents.length; i++) {
          const ev = o.rippleEvents[i];
          if (!ev) continue;
          const ex = Array.isArray(ev) ? Number(ev[0]) : Number(ev.x);
          const ez = Array.isArray(ev) ? Number(ev[1]) : Number(ev.z);
          const es = Array.isArray(ev) ? Number(ev[2]) : Number(ev.strength != null ? ev.strength : ev.amount);
          const er = Array.isArray(ev) ? Number(ev[3]) : Number(ev.radius);
          try {
            window.HKWaterSystem.spawnRipple(
              Number.isFinite(ex) ? ex : 0,
              Number.isFinite(ez) ? ez : 0,
              Number.isFinite(es) ? es : 0.7,
              Number.isFinite(er) ? er : 0.6
            );
          } catch (_e) {}
        }
      }
      return built;
    }
  }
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
        // 物理一致的昼夜水体能量模型（室外水坑 + uIndoor 室内水潭统一受 uNightK 线性衰减，杜绝夜间荧光泳池）：
        // 白昼清澈浅滩 / 黄昏晚霞倒影 / 深夜写实深蓝月光水面 + 极克制街角暖灯局部倒影
        float outdoor = 1.0 - uIndoor;
        float dayK = 1.0 - uNightK;
        float sunBand = step(0.58, fract(dot(p, normalize(uSunDir.xz + vec2(0.001))) * 0.22 + w * 0.08));
        vec3 celSunRefl = mix(uSkyRefl, uSunCol, 0.55 + uSunsetK * 0.38);
        // 1. 线性空间全局夜间压暗 + v3 清透碧蓝月光夜水基底（室外与室内统一受 uNightK 衰减，同时杜绝透底灰泥坑）
        float nightDim = mix(1.0, 0.20, uNightK);
        vec3 nightWaterBase = mix(vec3(0.042, 0.175, 0.255), vec3(0.018, 0.098, 0.185), deep * uDeep);
        hue = mix(hue * nightDim, nightWaterBase, uNightK * 0.80);
        // 2. 白昼/黄昏天空晚霞倒影（随 uNightK 收敛）+ 深夜清澈月光碧波倒影（Phase 0: 移除 01 区硬编码假灯坐标，待 Phase 3 接入动态实光）
        hue = mix(hue, celSunRefl, outdoor * dayK * (0.20 + uSunsetK * 0.28) * sideClear * (0.5 + 0.5 * sunBand));
        vec3 moonRefl = vec3(0.095, 0.265, 0.395) * (0.45 + 0.55 * sunBand);
        hue += moonRefl * outdoor * uNightK * sideClear * 0.48;
        // 3. 焦散 / 波峰高光 / 岸线 / 涟漪随 uNightK 过渡为清透月光银蓝波光
        float laceAtten = mix(1.0, 0.22, uNightK);
        float specAtten = mix(1.0, 0.40, uNightK);
        float ringAtten = mix(1.0, 0.44, uNightK);
        vec3 specCol = mix(mix(vec3(.65,.77,.52), uSunCol, outdoor * 0.65), vec3(0.42, 0.76, 0.92), uNightK);
        hue += mix(vec3(.40,.69,.49), mix(uSunCol, vec3(0.24, 0.68, 0.78), uNightK), 0.55) * (lace * (.22 + uIndoor * .18) * (1. - deep * .46)) * laceAtten;
        hue += specCol * (lightLine * .48 + glint * .17 + shore * .18) * specAtten;
        hue += mix(vec3(.63,.78,.61), vec3(0.36, 0.72, 0.88), uNightK) * rings * .72 * ringAtten;
        float alpha = mix(.24,.41,sideClear) + uDeep*(.09+deep*.15) + uIndoor*.17
                    + (lightLine*.24 + rings*.28 + shore*.08) * specAtten;
        alpha = mix(alpha, min(0.86, alpha + 0.34), uNightK * sideClear);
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

  // --- lightShaft (Class W L0 SSOT: 挂至 HKRuntime.dynamicShafts 与 window.dynamicShafts，禁止困在 IIFE 闭包内) ---
const _hkRtShafts = (window.HKRuntime = window.HKRuntime || {});
const dynamicShafts = Array.isArray(_hkRtShafts.dynamicShafts)
  ? _hkRtShafts.dynamicShafts
  : (Array.isArray(window.dynamicShafts) ? window.dynamicShafts : []);
_hkRtShafts.dynamicShafts = dynamicShafts;
window.dynamicShafts = dynamicShafts;
const globalShaftFade = { value: 1.0 };
function lightShaft(data,index) {
  if (typeof window !== 'undefined' && window.HKLightingFX && typeof window.HKLightingFX.addVolumetricZone === 'function' && data && !data.forceLegacyCylinder) {
    const b = data.bounds || {};
    const top = Array.isArray(data.top) ? data.top : [0, 6, 0];
    const low = Array.isArray(data.low) ? data.low : [0, 0, 0];
    const pad = Array.isArray(data.r) ? Math.max(0.6, data.r[1] || 0.6) : 0.8;
    return window.HKLightingFX.addVolumetricZone({
      id: data.id || `legacy_shaft_${index || 0}`,
      bounds: {
        min: [b.minX != null ? b.minX : Math.min(top[0], low[0]) - pad, b.minY != null ? b.minY : Math.min(top[1], low[1]), b.minZ != null ? b.minZ : Math.min(top[2], low[2]) - pad],
        max: [b.maxX != null ? b.maxX : Math.max(top[0], low[0]) + pad, b.maxY != null ? b.maxY : Math.max(top[1], low[1]), b.maxZ != null ? b.maxZ : Math.max(top[2], low[2]) + pad],
      },
      power: data.power,
    });
  }
  const a=V(...data.top), b=V(...data.low), span=a.clone().sub(b), baseLen=Math.max(0.5, span.length());
  const uApertureFade={value:1.0};
  const material=new T.ShaderMaterial({
    side:T.DoubleSide, transparent:true, depthWrite:false, forceSinglePass:true,
    blending:T.AdditiveBlending,
    uniforms:{
      uTime:clockUniform, uStrength:{value:data.power}, uPhase:{value:index*1.67},
      uNightK:globalNightK, uSunsetK:globalSunsetK, uSunCol:globalSunCol,
      uShaftFade:globalShaftFade, uApertureFade,
    },
    vertexShader:`
      varying vec2 vUv;
      varying vec3 vNormalW, vViewDirW, vAxisW;
      void main(){
        vUv=uv;
        vec4 wp=modelMatrix*vec4(position,1.);
        vNormalW=normalize(mat3(modelMatrix)*normal);
        vViewDirW=normalize(cameraPosition-wp.xyz);
        vAxisW=normalize(mat3(modelMatrix)*vec3(0.,1.,0.));
        gl_Position=projectionMatrix*viewMatrix*wp;
      }
    `,
    fragmentShader:`
      varying vec2 vUv;
      varying vec3 vNormalW, vViewDirW, vAxisW;
      uniform float uTime,uStrength,uPhase,uNightK,uSunsetK,uShaftFade,uApertureFade;
      uniform vec3 uSunCol;
      void main() {
        // 视角-光轴夹角抑制（axialFade）：俯视或正对光轴时自然消散，消除难看亮环
        float axisDot = abs(dot(normalize(vViewDirW), normalize(vAxisW)));
        float axialFade = 1.0 - smoothstep(0.62, 0.94, axisDot);
        // 柔边圆柱菲涅耳轮廓（避免硬边塑料管感）
        float ndv = abs(dot(normalize(vNormalW), normalize(vViewDirW)));
        float edgeFade = pow(smoothstep(0.08, 0.92, ndv), 1.65);
        // 修正纵向衰减：vUv.y=1 为顶部破口（最清亮集中），向下柔和发散并在落地端 vUv.y=0 淡出
        float topFeather = 1.0 - smoothstep(0.92, 1.0, vUv.y);
        float bottomFade = smoothstep(0.0, 0.28, vUv.y);
        float distFalloff = mix(0.26, 1.0, pow(vUv.y, 0.72));
        float vertFade = topFeather * bottomFade * distFalloff;
        // 新海诚式清透锐利多缕光丝（4-6 缕纤细斜射光线 + 微慢流动）
        float ang = vUv.x * 6.2831853 + uPhase;
        float drift = uTime * 0.14;
        float s1 = pow(0.5 + 0.5 * sin(ang * 5.0 + drift + vUv.y * 0.8), 3.4);
        float s2 = pow(0.5 + 0.5 * sin(ang * 3.0 - drift * 0.7 + 1.9), 2.2);
        float s3 = pow(0.5 + 0.5 * sin(ang * 9.0 + drift * 1.15 - vUv.y * 1.4), 5.0);
        float rays = 0.16 + s1 * 0.62 + s2 * 0.28 + s3 * 0.34;
        // 空气微尘呼吸闪烁（极克制）
        float shimmer = 0.88 + 0.12 * sin(vUv.y * 9.0 - uTime * 0.45 + uPhase);
        // 色温：晨/暮暖琥珀橘 -> 正午清透微金白 -> 晴夜清冷银蓝月光
        vec3 noonCol = vec3(1.00, 0.95, 0.82);
        vec3 duskCol = vec3(1.00, 0.64, 0.34);
        vec3 dayCol = mix(noonCol, duskCol, uSunsetK * 0.80);
        vec3 moonCol = vec3(0.56, 0.78, 1.00);
        vec3 beamCol = mix(dayCol, moonCol, uNightK);
        float nightAtten = mix(1.0, 0.68, uNightK);
        float alpha = edgeFade * axialFade * vertFade * rays * shimmer * uStrength * 0.44 * nightAtten * uShaftFade * uApertureFade;
        gl_FragColor = vec4(beamCol, clamp(alpha, 0.0, 0.52));
      }
    `,
  });
  const cone=mesh(new T.CylinderGeometry(data.r[0],data.r[1],baseLen,40,1,true),material,effects,false,false);
  const lastDir = _hkRtShafts.envDirector && _hkRtShafts.envDirector._lastShaftDir;
  const initDir = lastDir ? lastDir.clone() : span.clone().normalize();
  const initLow = a.clone().addScaledVector(initDir, -baseLen);
  cone.position.copy(a).lerp(initLow, .5);
  cone.quaternion.setFromUnitVectors(UP, initDir);
  cone.renderOrder=5;
  const floorY = Number.isFinite(data.floorY) ? data.floorY : b.y;
  const bounds = data.bounds ? Object.assign({}, data.bounds) : null;
  const apertureNormal = Array.isArray(data.apertureNormal) ? data.apertureNormal.slice(0, 3) : null;
  const coneCos = Number.isFinite(data.coneCos) ? data.coneCos : 0.22;
  dynamicShafts.push({
    cone, anchorTop: a.clone(), baseLen, curLen: baseLen,
    baseDir: span.clone().normalize(), curDir: initDir.clone(),
    floorY, bounds, apertureNormal, coneCos, uApertureFade,
  });
}
  window.__addDynamicShaft = (data, idx) => lightShaft(data, idx);

  // --- extRoot / EM / textures / extGround / buildCutWall ---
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

  // --- glowing mushrooms ---
const glowMushroomMat = new T.MeshBasicMaterial({ color: 0x8af6e2 });
const glowStemMat = toon(0xd8efe6);

  // --- export all shared helpers as guarded window properties ---
  if (typeof strip !== 'undefined') window.strip = window.strip === undefined ? strip : window.strip;
  if (typeof chipRebar !== 'undefined') window.chipRebar = window.chipRebar === undefined ? chipRebar : window.chipRebar;
  if (typeof shards !== 'undefined') window.shards = window.shards === undefined ? shards : window.shards;
  if (typeof shardsHorizontal !== 'undefined') window.shardsHorizontal = window.shardsHorizontal === undefined ? shardsHorizontal : window.shardsHorizontal;
  if (typeof completeWindow !== 'undefined') window.completeWindow = window.completeWindow === undefined ? completeWindow : window.completeWindow;
  if (typeof brickReveal !== 'undefined') window.brickReveal = window.brickReveal === undefined ? brickReveal : window.brickReveal;
  if (typeof buildGroundedWallVine !== 'undefined') window.buildGroundedWallVine = window.buildGroundedWallVine === undefined ? buildGroundedWallVine : window.buildGroundedWallVine;
  if (typeof interiorPlacard !== 'undefined') window.interiorPlacard = window.interiorPlacard === undefined ? interiorPlacard : window.interiorPlacard;
  if (typeof book !== 'undefined') window.book = window.book === undefined ? book : window.book;
  if (typeof sheet !== 'undefined') window.sheet = window.sheet === undefined ? sheet : window.sheet;
  if (typeof crate !== 'undefined') window.crate = window.crate === undefined ? crate : window.crate;
  if (typeof leafM !== 'undefined') window.leafM = window.leafM === undefined ? leafM : window.leafM;
  if (typeof crownM !== 'undefined') window.crownM = window.crownM === undefined ? crownM : window.crownM;
  if (typeof canopyM !== 'undefined') window.canopyM = window.canopyM === undefined ? canopyM : window.canopyM;
  if (typeof stemM !== 'undefined') window.stemM = window.stemM === undefined ? stemM : window.stemM;
  if (typeof greens !== 'undefined') window.greens = window.greens === undefined ? greens : window.greens;
  if (typeof fernGreens !== 'undefined') window.fernGreens = window.fernGreens === undefined ? fernGreens : window.fernGreens;
  if (typeof roseColors !== 'undefined') window.roseColors = window.roseColors === undefined ? roseColors : window.roseColors;
  if (typeof creamPetal !== 'undefined') window.creamPetal = window.creamPetal === undefined ? creamPetal : window.creamPetal;
  if (typeof softYellow !== 'undefined') window.softYellow = window.softYellow === undefined ? softYellow : window.softYellow;
  if (typeof whitePetal !== 'undefined') window.whitePetal = window.whitePetal === undefined ? whitePetal : window.whitePetal;
  if (typeof berryPetal !== 'undefined') window.berryPetal = window.berryPetal === undefined ? berryPetal : window.berryPetal;
  if (typeof mossM !== 'undefined') window.mossM = window.mossM === undefined ? mossM : window.mossM;
  if (typeof foliageBuffer !== 'undefined') window.foliageBuffer = window.foliageBuffer === undefined ? foliageBuffer : window.foliageBuffer;
  if (typeof triangle !== 'undefined') window.triangle = window.triangle === undefined ? triangle : window.triangle;
  if (typeof flushLeaves !== 'undefined') window.flushLeaves = window.flushLeaves === undefined ? flushLeaves : window.flushLeaves;
  if (typeof leaf !== 'undefined') window.leaf = window.leaf === undefined ? leaf : window.leaf;
  if (typeof floorLeaves !== 'undefined') window.floorLeaves = window.floorLeaves === undefined ? floorLeaves : window.floorLeaves;
  if (typeof blossoms !== 'undefined') window.blossoms = window.blossoms === undefined ? blossoms : window.blossoms;
  if (typeof tuft !== 'undefined') window.tuft = window.tuft === undefined ? tuft : window.tuft;
  if (typeof fern !== 'undefined') window.fern = window.fern === undefined ? fern : window.fern;
  if (typeof flowers !== 'undefined') window.flowers = window.flowers === undefined ? flowers : window.flowers;
  if (typeof moss !== 'undefined') window.moss = window.moss === undefined ? moss : window.moss;
  if (typeof ivy !== 'undefined') window.ivy = window.ivy === undefined ? ivy : window.ivy;
  if (typeof curtainMaterials !== 'undefined') window.curtainMaterials = window.curtainMaterials === undefined ? curtainMaterials : window.curtainMaterials;
  if (typeof linen !== 'undefined') window.linen = window.linen === undefined ? linen : window.linen;
  if (typeof wirePath !== 'undefined') window.wirePath = window.wirePath === undefined ? wirePath : window.wirePath;
  if (typeof effects !== 'undefined') window.effects = window.effects === undefined ? effects : window.effects;
  if (typeof waterSurface !== 'undefined') window.waterSurface = window.waterSurface === undefined ? waterSurface : window.waterSurface;
  if (typeof lightShaft !== 'undefined') window.lightShaft = window.lightShaft === undefined ? lightShaft : window.lightShaft;
  if (typeof extRoot !== 'undefined') window.extRoot = window.extRoot === undefined ? extRoot : window.extRoot;
  if (typeof EM !== 'undefined') window.EM = window.EM === undefined ? EM : window.EM;
  if (typeof subwayTileWallTexture !== 'undefined') window.subwayTileWallTexture = window.subwayTileWallTexture === undefined ? subwayTileWallTexture : window.subwayTileWallTexture;
  if (typeof stationSignTex !== 'undefined') window.stationSignTex = window.stationSignTex === undefined ? stationSignTex : window.stationSignTex;
  if (typeof extLeaves !== 'undefined') window.extLeaves = window.extLeaves === undefined ? extLeaves : window.extLeaves;
  if (typeof extBlossoms !== 'undefined') window.extBlossoms = window.extBlossoms === undefined ? extBlossoms : window.extBlossoms;
  if (typeof extGround !== 'undefined') window.extGround = window.extGround === undefined ? extGround : window.extGround;
  if (typeof buildGuardrailUnit !== 'undefined') window.buildGuardrailUnit = window.buildGuardrailUnit === undefined ? buildGuardrailUnit : window.buildGuardrailUnit;
  if (typeof buildCutWall !== 'undefined') window.buildCutWall = window.buildCutWall === undefined ? buildCutWall : window.buildCutWall;
  if (typeof glowMushroomMat !== 'undefined') window.glowMushroomMat = window.glowMushroomMat === undefined ? glowMushroomMat : window.glowMushroomMat;
  if (typeof glowStemMat !== 'undefined') window.glowStemMat = window.glowStemMat === undefined ? glowStemMat : window.glowStemMat;
  if (typeof globalShaftFade !== 'undefined') window.globalShaftFade = window.globalShaftFade === undefined ? globalShaftFade : window.globalShaftFade;
  if (typeof dynamicShafts !== 'undefined') {
    window.dynamicShafts = dynamicShafts;
    (window.HKRuntime = window.HKRuntime || {}).dynamicShafts = dynamicShafts;
  }
  if (typeof vegetation !== 'undefined') window.vegetation = window.vegetation === undefined ? vegetation : window.vegetation;
})();
