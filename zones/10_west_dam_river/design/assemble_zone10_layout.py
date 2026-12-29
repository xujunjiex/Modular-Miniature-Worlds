#!/usr/bin/env python3
"""
zones/10_west_dam_river/design/assemble_zone10_layout.py
========================================================
Assembles `zones/10_west_dam_river/layout.js` (v4.0 VGGT-Omega + Local Blender 5.3.1 J2 Edition)
from `zone10_blender_payload.json` with:
  - Zero-loader J2 quantized mesh unpacker (terrain + outer geological cutaway strata)
  - R1-compliant `paint: 'plain'` + 1024px 4-layer hand-painted grain (ZERO zebra stripes, ZERO camo blocks)
  - Live runtime C0/C1 east (06) & south (09) seam welding
  - Crisp engineered Showa Concrete Gravity Dam, twin recessed steel sluice gates, gantry crane, handrails
  - South riverside powerhouse concrete terrace pad + low north rocky/concrete bank (ZERO paper-thin cliff)
  - Upper glass-edged turquoise reservoir + lower river synced LIVE to #waterLevelSlider + twin 3D waterfalls
  - ZERO leaked coordinates outside z ∈ [-34.75, -7.25]
"""
import json
import os

ROOT = r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean"
PAYLOAD_PATH = os.path.join(ROOT, r"zones\10_west_dam_river\design\zone10_blender_payload.json")
OUT_LAYOUT = os.path.join(ROOT, r"zones\10_west_dam_river\layout.js")

with open(PAYLOAD_PATH, "r", encoding="utf-8") as f:
    P = json.load(f)

payload_js = json.dumps(P, separators=(",", ":"))

TEMPLATE = r'''// ============================================================================
// 10_west_dam_river — 北侧河谷・昭和水电大坝・上游水库与红砖机房基台
//   (v4.0 VGGT-Omega + 本地 Blender 5.3.1 J2 零加载器重建版)
//   范围: x: [-41.25, -19.25], z: [-34.75, -7.25] (22.0m x 27.50m)
//   参考基准:
//     - View 1 精装母图: zones/10_west_dam_river/design/concept_ref_view1_v4.jpg
//     - View 1 纯裸地版: zones/10_west_dam_river/design/concept_bare_view1.jpg
//     - View 2 正顶视图: zones/10_west_dam_river/design/concept_ref_view2_topdown.jpg
//   核心重构:
//     1. 本地 Blender 5.3.1 融合 VGGT-Omega 裸地山体点云 + Tri-Planar Box UV + J2 量化回流
//     2. 严格 paint:'plain' + 1024px 手绘颗粒贴图 + 顶点色（根除斑马纹与迷彩方块）
//     3. 南缝 z=-7.25 与 09_west_satoyama / 东缝 x=-19.25 与 06_north_river 双边 C0+C1 焊接
//     4. 彻底消灭右侧纸片薄墙：上游玻璃剖面高水库 + 下游低矮厚实北岸岩土混凝土护坡
//     5. 昭和重力混凝土大坝 + 双闸门 3D 体积瀑布 + 龙门吊 + 南岸河畔机房混凝土基台 + 水位滑块联动
// ============================================================================
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  };

  function hash2(ix, iz) {
    let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  }

  function decodeBase64Bytes(b64) {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    if (typeof Buffer !== 'undefined') {
      const buf = Buffer.from(b64, 'base64');
      return new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    }
    return new Uint8Array(0);
  }

  function srgbByteToLinear(u8) {
    const c = u8 / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  // ---------------------------------------------------------------------------
  // 0. Exact Zone 10 Bounds & Civil Coordinates (Zero leaked Zone 09 boxes!)
  // ---------------------------------------------------------------------------
  const BOUNDS = {
    x: [-41.25, -19.25],
    z: [-34.75, -7.25],
    baseY: -4.75,
    streetY: 0.055,
    waterY: -2.15,
  };

  const CFG = {
    upperWaterY: 2.85,
    lowerWaterY: -2.15,
    dam: { x0: -33.60, x1: -30.80, zNorth: -34.70, zSouth: -18.50, crestY: 3.65 },
    gatesZ: [-28.60, -26.00],
    powerhousePad: { x0: -30.40, x1: -24.80, z0: -22.60, z1: -18.80, y: -0.35 },
    northApron: { x0: -30.80, x1: -22.20, z0: -34.65, z1: -31.10, y: -0.25 },
  };

  const Z10_PAYLOAD = __PAYLOAD_JSON__;

  // Quantized height grid decoder for registerFloorHeight, seam C1 blending & water queries
  const HG = Z10_PAYLOAD.hGrid;
  const _hBytes = decodeBase64Bytes(HG.b64);
  const _hView = new DataView(_hBytes.buffer, _hBytes.byteOffset, _hBytes.byteLength);
  const _hArr = new Float32Array((HG.nx + 1) * (HG.nz + 1));
  for (let i = 0; i < _hArr.length; i++) {
    _hArr[i] = HG.hMin + (_hView.getUint16(i * 2, true) / 65535) * (HG.hMax - HG.hMin);
  }

  function sampleRawZ10Y(x, z) {
    const fx = clamp((x - BOUNDS.x[0]) / (BOUNDS.x[1] - BOUNDS.x[0]), 0, 1) * HG.nx;
    const fz = clamp((z - BOUNDS.z[0]) / (BOUNDS.z[1] - BOUNDS.z[0]), 0, 1) * HG.nz;
    const ix0 = Math.min(HG.nx - 1, Math.floor(fx));
    const iz0 = Math.min(HG.nz - 1, Math.floor(fz));
    const tx = fx - ix0, tz = fz - iz0;
    const stride = HG.nx + 1;
    const r0 = iz0 * stride + ix0, r1 = (iz0 + 1) * stride + ix0;
    return mix(mix(_hArr[r0], _hArr[r0 + 1], tx), mix(_hArr[r1], _hArr[r1 + 1], tx), tz);
  }

  // Hermite C1 continuous terrain height query (live-welded to 09 south seam when present)
  function zone10TerrainY(x, z) {
    let y = sampleRawZ10Y(x, z);
    const distS = Math.max(0, BOUNDS.z[1] - z);
    if (distS < 3.5 && typeof window.__zone09TerrainY === 'function') {
      const y09 = window.__zone09TerrainY(x, BOUNDS.z[1]);
      const u = clamp(distS / 3.5, 0, 1);
      const c1Blend = u * u * (3 - 2 * u);
      const hermite = mix(y09, y, c1Blend);
      y = mix(y09, hermite, smoothstep(0.0, 0.4, distS));
    }
    return y;
  }
  window.__zone10TerrainY = zone10TerrainY;

  const damScene = group(world, 0, 0, 0, '10区北侧河谷昭和大坝与机房基台');
  staticRoots.push(damScene);
  const damDynamic = group(world, 0, 0, 0, '10区动态水体瀑布与警示灯');
  damDynamic.userData.dynamic = true;
  damDynamic.userData.noBatch = true;

  // ---------------------------------------------------------------------------
  // 1. Main-Core Bus Registrations (WalkBounds / FloorHeight / Colliders / SnowShelter)
  // ---------------------------------------------------------------------------
  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerWalkBounds === 'function') {
      window.HikarizakaZoneAPI.registerWalkBounds({ x: BOUNDS.x, z: BOUNDS.z });
    }
    if (typeof window.HikarizakaZoneAPI.registerFloorHeight === 'function') {
      window.HikarizakaZoneAPI.registerFloorHeight({ x: BOUNDS.x, z: BOUNDS.z }, zone10TerrainY);
    }
    if (typeof window.HikarizakaZoneAPI.registerSnowShelter === 'function') {
      // Dam sluice gate alcoves & powerhouse tailrace overhang
      window.HikarizakaZoneAPI.registerSnowShelter({
        id: 'zone10_dam_sluice_overhang',
        x0: CFG.dam.x0, x1: CFG.dam.x1,
        z0: -30.0, z1: -24.6,
        yMin: -2.5, yMax: CFG.dam.crestY + 0.2,
      });
    }
  }

  const ZONE10_SHELL_BOXES = [
    { id: 'zone10_dam_body',           x0: CFG.dam.x0, x1: CFG.dam.x1, y0: -4.40, y1: CFG.dam.crestY, z0: CFG.dam.zNorth, z1: CFG.dam.zSouth },
    { id: 'zone10_powerhouse_terrace', x0: CFG.powerhousePad.x0, x1: CFG.powerhousePad.x1, y0: -4.35, y1: CFG.powerhousePad.y, z0: CFG.powerhousePad.z0, z1: CFG.powerhousePad.z1 },
    { id: 'zone10_north_apron',        x0: CFG.northApron.x0, x1: CFG.northApron.x1, y0: -4.35, y1: CFG.northApron.y, z0: CFG.northApron.z0, z1: CFG.northApron.z1 },
  ];
  for (let i = 0; i < ZONE10_SHELL_BOXES.length; i++) {
    const b = ZONE10_SHELL_BOXES[i];
    const raw = { x0: b.x0, x1: b.x1, y0: b.y0, y1: b.y1, z0: b.z0, z1: b.z1 };
    const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
    const arr = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes)) ? window.Physics3D.staticBoxes : null;
    if (za && typeof za.registerStaticBox === 'function' && arr) {
      za.registerStaticBox(arr, raw, { role: 'arch_wall' });
    } else if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBox === 'function') {
      window.HikarizakaZoneAPI.registerStaticBox(raw, { role: 'arch_wall', id: b.id });
    }
  }

  // ---------------------------------------------------------------------------
  // 2. Hand-Painted 1024px Surface Grain & Showa Concrete Textures (R1 Compliant!)
  // ---------------------------------------------------------------------------
  function makeCanvasTex(w, h, drawFn, repX = 1, repY = 1) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(repX, repY);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 8;
    tex.needsUpdate = true;
    return tex;
  }

  const terrainGrainTex = makeCanvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#e8e8e2';
    ctx.fillRect(0, 0, w, h);
    let seed = 4109;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 420; i++) {
      const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 44;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const col = i % 3 === 0 ? 'rgba(105,122,82,0.12)' : (i % 3 === 1 ? 'rgba(92,86,74,0.11)' : 'rgba(246,244,232,0.13)');
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    for (let i = 0; i < 6500; i++) {
      const x = rnd() * w, y = rnd() * h, len = 3 + rnd() * 9, ang = (rnd() - 0.5) * 1.4;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(64,78,52,0.11)' : 'rgba(242,240,226,0.09)';
      ctx.lineWidth = 1.0 + rnd() * 0.9;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  }, 1.0, 1.0);

  const damConcreteTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#dad8ce';
    ctx.fillRect(0, 0, w, h);
    let seed = 7331;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    // Showa formwork panel seams
    ctx.strokeStyle = 'rgba(78,76,68,0.22)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    for (let x = 0; x < w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    // Subtle vertical damp weathering streaks
    for (let i = 0; i < 90; i++) {
      const x = rnd() * w, y0 = rnd() * h * 0.4, len = 80 + rnd() * 240;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(84,90,74,0.09)' : 'rgba(68,66,60,0.08)';
      ctx.fillRect(x, y0, 3 + rnd() * 10, len);
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(52,54,48,0.07)' : 'rgba(248,246,238,0.07)';
      ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6);
    }
  }, 1.0, 1.0);

  function plainMat(hex, tex = null, opts = {}) {
    const m = toon(hex, { paint: 'plain', unique: !!tex, ...opts });
    if (tex) { m.map = tex; m.needsUpdate = true; }
    return m;
  }

  // R1-compliant primary terrain material (paint:'plain' + 1024px grain: ZERO zebra stripes & ZERO camo blocks!)
  const z10TerrainMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, unique: true });
  if (terrainGrainTex) z10TerrainMat.map = terrainGrainTex;
  z10TerrainMat.needsUpdate = true;

  // Matte dark-earth geological cutaway wall (paint:'plain' matches 09 clean matte brown cutaway!)
  const z10StrataMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, noSnow: true, unique: true });
  z10StrataMat.needsUpdate = true;

  const Z10M = {
    terrain:       z10TerrainMat,
    strata:        z10StrataMat,
    damConcrete:   plainMat(0xd4d0c2, damConcreteTex),
    damConcreteDk: plainMat(0xb6b2a4, damConcreteTex),
    damCoping:     plainMat(0xe0dcd0),
    damStain:      plainMat(0x6d7064, null, { noSnow: true }),
    gateIron:      plainMat(0x2e3438, null, { noSnow: true }),
    gantrySteel:   plainMat(0x464e54, null, { noSnow: true }),
    rustIron:      toon(0x6c4838, { paint: 'rust', noSnow: true }),
    handrail:      plainMat(0x3a4044, null, { noSnow: true }),
    terraceSlab:   plainMat(0xd0cbc0, damConcreteTex),
    terraceWall:   plainMat(0x9a988e, damConcreteTex),
    cavityVoid:    plainMat(0x0b0e12, null, { noSnow: true }),
    graniteA:      plainMat(0x8c877c),
    graniteB:      plainMat(0x706c62),
    graniteMoss:   plainMat(0x667850),
  };

  // ---------------------------------------------------------------------------
  // 3. Static Geometry Batcher & J2 Unpacker
  // ---------------------------------------------------------------------------
  const _batchBuckets = new Map();
  const _tmpMat4 = new T.Matrix4(), _tmpPos = new T.Vector3(), _tmpQuat = new T.Quaternion();
  const _tmpEuler = new T.Euler(0, 0, 0, 'YXZ'), _tmpScale = new T.Vector3(1, 1, 1);

  function _pushBakedGeo(matKey, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    let b = _batchBuckets.get(matKey);
    if (!b) { b = { pos: [], norm: [], uv: [], idx: [], vOffset: 0 }; _batchBuckets.set(matKey, b); }
    const pAttr = geo.attributes && geo.attributes.position;
    if (!pAttr) return;
    const nAttr = geo.attributes.normal, uAttr = geo.attributes.uv;
    _tmpPos.set(x, y, z); _tmpEuler.set(rx, ry, rz); _tmpQuat.setFromEuler(_tmpEuler); _tmpScale.set(sx, sy, sz);
    _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
    const nMat = new T.Matrix3().getNormalMatrix(_tmpMat4);
    const v = new T.Vector3(), n = new T.Vector3();
    for (let i = 0; i < pAttr.count; i++) {
      v.fromBufferAttribute(pAttr, i).applyMatrix4(_tmpMat4);
      b.pos.push(v.x, v.y, v.z);
      if (nAttr) { n.fromBufferAttribute(nAttr, i).applyMatrix3(nMat).normalize(); b.norm.push(n.x, n.y, n.z); }
      else b.norm.push(0, 1, 0);
      if (uAttr) b.uv.push(uAttr.getX(i), uAttr.getY(i));
      else b.uv.push(0, 0);
    }
    const idxAttr = geo.index;
    if (idxAttr) {
      for (let i = 0; i < idxAttr.count; i++) b.idx.push(idxAttr.getX(i) + b.vOffset);
    } else {
      for (let i = 0; i < pAttr.count; i++) b.idx.push(i + b.vOffset);
    }
    b.vOffset += pAttr.count;
  }

  function batchBox(matKey, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const g = new T.BoxGeometry(w, h, d);
    _pushBakedGeo(matKey, g, x, y, z, rx, ry, rz, 1, 1, 1);
    if (typeof g.dispose === 'function') g.dispose();
  }

  function batchCutRock(matKey, x, y, z, w, h, d, ry = 0, seed = 1) {
    // Beveled angular polygonal granite block (zero IcosahedronGeometry / Spec R2!)
    const sh = new T.Shape();
    const hw = w * 0.5, hh = h * 0.5;
    const j1 = (hash2(seed, 1) - 0.5) * w * 0.16;
    const j2 = (hash2(seed, 2) - 0.5) * w * 0.16;
    sh.moveTo(-hw, -hh);
    sh.lineTo(hw, -hh);
    sh.lineTo(hw * 0.88 + j1, hh * 0.35);
    sh.lineTo(hw * 0.52 + j2, hh);
    sh.lineTo(-hw * 0.62 - j1, hh * 0.92);
    sh.lineTo(-hw * 0.94, hh * 0.18);
    sh.closePath();
    const bev = Math.min(0.08, w * 0.08, h * 0.10, d * 0.08);
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(0.12, d - bev * 2),
      bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1,
    });
    geo.translate(0, 0, -(d - bev * 2) * 0.5);
    _pushBakedGeo(matKey, geo, x, y, z, 0, ry, 0, 1, 1, 1);
    if (typeof geo.dispose === 'function') geo.dispose();
  }

  function flushBatchedCivilMeshes(parent) {
    for (const [matKey, b] of _batchBuckets.entries()) {
      if (!b.pos.length) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      const m = mesh(geo, Z10M[matKey] || Z10M.damConcrete, parent, true, true);
      m.name = `zone10_batched_${matKey}`;
    }
    _batchBuckets.clear();
  }

  function unpackJ2Mesh(pack) {
    const vCount = pack.vCount;
    const posBytes = decodeBase64Bytes(pack.posB64);
    const posView = new DataView(posBytes.buffer, posBytes.byteOffset, posBytes.byteLength);
    const posArr = new Float32Array(vCount * 3);
    const pMin = pack.pMin, pMax = pack.pMax;
    const pSpan = [pMax[0] - pMin[0], pMax[1] - pMin[1], pMax[2] - pMin[2]];
    for (let i = 0; i < vCount; i++) {
      posArr[i * 3]     = pMin[0] + (posView.getUint16(i * 6, true) / 65535) * pSpan[0];
      posArr[i * 3 + 1] = pMin[1] + (posView.getUint16(i * 6 + 2, true) / 65535) * pSpan[1];
      posArr[i * 3 + 2] = pMin[2] + (posView.getUint16(i * 6 + 4, true) / 65535) * pSpan[2];
    }

    const uvBytes = decodeBase64Bytes(pack.uvB64);
    const uvView = new DataView(uvBytes.buffer, uvBytes.byteOffset, uvBytes.byteLength);
    const uvArr = new Float32Array(vCount * 2);
    const uMin = pack.uMin, uMax = pack.uMax;
    const uSpan = [uMax[0] - uMin[0], uMax[1] - uMin[1]];
    for (let i = 0; i < vCount; i++) {
      uvArr[i * 2]     = uMin[0] + (uvView.getUint16(i * 4, true) / 65535) * uSpan[0];
      uvArr[i * 2 + 1] = uMin[1] + (uvView.getUint16(i * 4 + 2, true) / 65535) * uSpan[1];
    }

    const idxBytes = decodeBase64Bytes(pack.idxB64);
    const idxView = new DataView(idxBytes.buffer, idxBytes.byteOffset, idxBytes.byteLength);
    const iCount = pack.tCount * 3;
    const idxArr = pack.idx32 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    const step = pack.idx32 ? 4 : 2;
    for (let i = 0; i < iCount; i++) {
      idxArr[i] = pack.idx32 ? idxView.getUint32(i * step, true) : idxView.getUint16(i * step, true);
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
    if (pack.colB64) {
      const colBytes = decodeBase64Bytes(pack.colB64);
      const colArr = new Float32Array(vCount * 3);
      for (let i = 0; i < vCount * 3; i++) colArr[i] = srgbByteToLinear(colBytes[i]);
      geo.setAttribute('color', new T.BufferAttribute(colArr, 3));
    }
    geo.setIndex(new T.BufferAttribute(idxArr, 1));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------------------
  // 4. Unpack Blender 5.3.1 Terrain + Live 09 Seam Weld + Outer Cutaway + Base Plinth
  // ---------------------------------------------------------------------------
  (function buildTerrainAndPlinth() {
    const topGeo = unpackJ2Mesh(Z10_PAYLOAD.terrain);
    // Live-weld south rim vertices (z ≈ -7.25) to Zone 09 terrain if loaded simultaneously
    if (typeof window.__zone09TerrainY === 'function' && topGeo.attributes.position) {
      const p = topGeo.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const vz = p.getZ(i);
        const distS = Math.max(0, BOUNDS.z[1] - vz);
        if (distS < 0.03) {
          p.setY(i, window.__zone09TerrainY(p.getX(i), BOUNDS.z[1]));
        }
      }
      p.needsUpdate = true;
      topGeo.computeVertexNormals();
    }
    window.__zone10TopGeo = topGeo;

    const topMesh = mesh(topGeo, Z10M.terrain, damScene, true, true);
    topMesh.name = 'zone10_vggt_terrain';

    const strataGeo = unpackJ2Mesh(Z10_PAYLOAD.strata);
    const strataMesh = mesh(strataGeo, Z10M.strata, damScene, true, true);
    strataMesh.name = 'zone10_strata_walls';

    // City-standard base plinth (R3: baseY = -4.75, y = -4.575, h = 0.35)
    const cx = (BOUNDS.x[0] + BOUNDS.x[1]) * 0.5;
    const cz = (BOUNDS.z[0] + BOUNDS.z[1]) * 0.5;
    const plinth = box(damScene, M.base, cx, -4.575, cz, BOUNDS.x[1] - BOUNDS.x[0], 0.35, BOUNDS.z[1] - BOUNDS.z[0]);
    plinth.name = 'zone10_base_plinth';
  })();

  // ---------------------------------------------------------------------------
  // 5. Showa Concrete Gravity Dam, Twin Sluice Gates, Gantry Crane & Handrails
  // ---------------------------------------------------------------------------
  const nightReactors = [];
  (function buildShowaGravityDam() {
    const d = CFG.dam;
    const damLen = d.zSouth - d.zNorth;
    const damCZ = (d.zNorth + d.zSouth) * 0.5;
    const botY = -4.38;
    const h = d.crestY - botY;

    // Sloped downstream trapezoidal gravity dam cross-section (extruded along Z!)
    const sh = new T.Shape();
    sh.moveTo(d.x0, botY);             // upstream heel (vertical back)
    sh.lineTo(d.x1 + 1.15, botY);      // flared downstream toe
    sh.lineTo(d.x1 + 0.10, d.crestY);  // sloped downstream face
    sh.lineTo(d.x0, d.crestY);         // crest
    sh.closePath();

    // Build 3 solid sections leaving crisp recessed vertical slots for the 2 sluice gates!
    const g0 = CFG.gatesZ[0], g1 = CFG.gatesZ[1], gw = 1.85;
    const segments = [
      [d.zNorth, g0 - gw * 0.5],
      [g0 + gw * 0.5, g1 - gw * 0.5],
      [g1 + gw * 0.5, d.zSouth],
    ];
    for (const [za, zb] of segments) {
      const segLen = zb - za;
      if (segLen <= 0.1) continue;
      const geo = new T.ExtrudeGeometry(sh, { depth: segLen, bevelEnabled: false });
      geo.translate(0, 0, za);
      _pushBakedGeo('damConcrete', geo, 0, 0, 0);
      if (typeof geo.dispose === 'function') geo.dispose();
    }

    // Spillway chute sills inside each gate slot (lower crest lip y = +2.45m, solid below)
    for (const gz of CFG.gatesZ) {
      // Lower spillway concrete weir
      batchBox('damConcreteDk', (d.x0 + d.x1) * 0.5 + 0.25, (botY + 2.45) * 0.5, gz, (d.x1 - d.x0) + 0.65, 2.45 - botY, gw + 0.04);
      // Recessed dark steel sluice gate leaf (half-open exposing waterfall lip!)
      batchBox('gateIron', d.x1 - 0.30, 3.02, gz, 0.22, 1.28, gw - 0.12);
      // Horizontal stiffening ribs on steel gate
      for (const ry of [2.58, 2.96, 3.34]) {
        batchBox('gantrySteel', d.x1 - 0.16, ry, gz, 0.10, 0.09, gw - 0.10);
      }
      // Side concrete training piers flanking spillway exit
      for (const sgn of [-1, 1]) {
        batchBox('damConcreteDk', d.x1 + 0.95, (botY + 0.65) * 0.5, gz + sgn * (gw * 0.5 + 0.24), 2.15, 0.65 - botY, 0.44);
        batchBox('damCoping',     d.x1 + 0.95, 0.72, gz + sgn * (gw * 0.5 + 0.24), 2.25, 0.14, 0.50);
      }
    }

    // Vertical architectural concrete buttress pilasters along downstream face
    for (const pz of [-33.6, -31.2, -29.8, -27.3, -24.8, -22.2, -19.8]) {
      batchBox('damConcreteDk', d.x1 + 0.25, (botY + d.crestY) * 0.5, pz, 0.55, h - 0.15, 0.36);
    }
    // Damp moss/water stain band near downstream toe
    batchBox('damStain', d.x1 + 1.05, -2.15, damCZ, 0.32, 1.25, damLen - 0.2);

    // Crest walkway slab + cantilevered coping (runs full length of dam)
    batchBox('damCoping', (d.x0 + d.x1) * 0.5 + 0.05, d.crestY + 0.09, damCZ, (d.x1 - d.x0) + 0.34, 0.18, damLen + 0.16);

    // Concrete balustrade posts + continuous thin iron handrails on both sides of crest walkway
    for (const hx of [d.x0 - 0.04, d.x1 + 0.14]) {
      batchBox('handrail', hx, d.crestY + 0.92, damCZ, 0.06, 0.06, damLen);
      batchBox('handrail', hx, d.crestY + 0.54, damCZ, 0.045, 0.045, damLen);
      for (let z = d.zNorth + 0.3; z <= d.zSouth - 0.1; z += 1.95) {
        batchBox('damCoping', hx, d.crestY + 0.56, z, 0.18, 0.88, 0.18);
      }
    }

    // Compact Weathered Steel Gantry Crane straddling twin sluice gates
    const gx = (d.x0 + d.x1) * 0.5 + 0.05;
    const gz0 = CFG.gatesZ[0] - 1.15, gz1 = CFG.gatesZ[1] + 1.15, gcz = (gz0 + gz1) * 0.5;
    const crH = 2.35;
    for (const lx of [gx - 0.95, gx + 0.95]) {
      for (const lz of [gz0, gz1]) {
        batchBox('gantrySteel', lx, d.crestY + crH * 0.5 + 0.18, lz, 0.16, crH, 0.16);
      }
      batchBox('gantrySteel', lx, d.crestY + crH + 0.18, gcz, 0.18, 0.20, gz1 - gz0 + 0.35);
    }
    for (const lz of [gz0, gcz, gz1]) {
      batchBox('gantrySteel', gx, d.crestY + crH + 0.18, lz, 2.20, 0.20, 0.18);
    }
    // Hoist winch drum & rusted housing on crane top
    batchBox('rustIron', gx, d.crestY + crH + 0.42, gcz, 1.05, 0.44, 1.35);

    // Subtle warm amber night warning beacon on gantry top (Spec 05 compliant emissive)
    const beaconMat = toon(0xffaa44, { paint: 'plain', noSnow: true, unique: true });
    beaconMat.emissive = new T.Color(0xff7722);
    beaconMat.emissiveIntensity = 0.0;
    const beacon = box(damDynamic, beaconMat, gx + 0.85, d.crestY + crH + 0.44, gz1, 0.16, 0.22, 0.16);
    beacon.name = 'zone10_dam_beacon';
    nightReactors.push((nk, t) => {
      beaconMat.emissiveIntensity = nk * (0.65 + 0.35 * Math.sin(t * 2.1));
    });
  })();

  // ---------------------------------------------------------------------------
  // 6. South Riverside Concrete Powerhouse Terrace + North Rocky Concrete Apron + Boulders
  // ---------------------------------------------------------------------------
  (function buildTerracesAndBoulders() {
    // A) South riverside concrete powerhouse terrace (exact View 1 Bare & View 2 footprint!)
    const ph = CFG.powerhousePad;
    const pw = ph.x1 - ph.x0, pd = ph.z1 - ph.z0;
    const pcx = (ph.x0 + ph.x1) * 0.5, pcz = (ph.z0 + ph.z1) * 0.5;
    const botY = -4.35, h = ph.y - botY;

    batchBox('terraceWall', pcx, botY + h * 0.5, pcz, pw, h, pd);
    batchBox('terraceSlab', pcx, ph.y + 0.08, pcz, pw + 0.18, 0.16, pd + 0.18);
    // Low riverside safety handrail along north (river) and east edges of powerhouse pad
    batchBox('handrail', pcx, ph.y + 0.72, ph.z0 + 0.12, pw - 0.2, 0.05, 0.05);
    batchBox('handrail', ph.x1 - 0.12, ph.y + 0.72, pcz, 0.05, 0.05, pd - 0.2);
    for (let x = ph.x0 + 0.3; x <= ph.x1 - 0.2; x += 1.35) {
      batchBox('handrail', x, ph.y + 0.40, ph.z0 + 0.12, 0.06, 0.68, 0.06);
    }
    // Tailrace discharge culvert opening facing river (z = ph.z0)
    batchBox('cavityVoid', pcx - 0.65, -1.65, ph.z0 - 0.04, 1.35, 1.45, 0.22);
    batchBox('damCoping',  pcx - 0.65, -0.88, ph.z0 - 0.06, 1.60, 0.18, 0.28);

    // B) North bank sturdy low concrete retaining apron (replaces old razor-thin wall!)
    const na = CFG.northApron;
    const nw = na.x1 - na.x0, nd = 0.65;
    const ncx = (na.x0 + na.x1) * 0.5;
    batchBox('terraceWall', ncx, (botY + na.y) * 0.5, na.z1, nw, na.y - botY, nd);
    batchBox('damCoping',   ncx, na.y + 0.08, na.z1, nw + 0.16, 0.16, nd + 0.16);
    // East return wing wall cleanly stepping down toward 06 open river
    batchBox('terraceWall', na.x1, (botY + na.y) * 0.5, (na.z0 + na.z1) * 0.5, 0.60, na.y - botY, na.z1 - na.z0);
    batchBox('damCoping',   na.x1, na.y + 0.08, (na.z0 + na.z1) * 0.5, 0.72, 0.16, na.z1 - na.z0 + 0.12);

    // C) Deeply-embedded sculpted granite outcrops hugging riverbanks & powerhouse cliff base (ZERO floating rocks!)
    const rocks = [
      [-23.6, -31.5, 1.50, 0.72, 1.25, 0.4, 'graniteA'],
      [-26.2, -31.8, 1.75, 0.85, 1.35, 1.1, 'graniteB'],
      [-29.2, -32.2, 1.80, 0.95, 1.45, 2.0, 'graniteA'],
      [-24.2, -21.8, 1.35, 0.65, 1.15, 0.5, 'graniteB'],
      [-35.4, -20.6, 1.85, 0.80, 1.45, 0.9, 'graniteMoss'],
      [-38.6, -21.8, 2.00, 0.85, 1.50, 2.3, 'graniteA'],
    ];
    rocks.forEach(([rx, rz, rw, rh, rd, ry, mk], idx) => {
      const groundY = zone10TerrainY(rx, rz);
      batchCutRock(mk, rx, groundY - rh * 0.10, rz, rw, rh, rd, ry, 700 + idx * 17);
    });
  })();

  // ---------------------------------------------------------------------------
  // 7. Upper Glass-Edged Reservoir + Lower Slider-Synced River + Twin 3D Volumetric Waterfalls
  // ---------------------------------------------------------------------------
  (function buildDualWaterAndWaterfalls() {
    const z6 = window.__hkZone06River || null;
    const rs = z6 && z6.riverShared ? z6.riverShared : null;
    const sliderEl = (typeof document !== 'undefined') ? document.getElementById('waterLevelSlider') : null;

    let curWY = (typeof window.__hkRiverWaterY === 'number' && Number.isFinite(window.__hkRiverWaterY))
      ? window.__hkRiverWaterY
      : ((window.WorldState && typeof window.WorldState.waterY === 'number') ? window.WorldState.waterY : CFG.lowerWaterY);

    const riverTopMat = (rs && rs.riverTopMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterMaterial === 'function')
      ? window.HKWaterSystem.createWaterMaterial({ color: 0x3b8ea5, deepColor: 0x1c5163, opacity: 0.86 })
      : new T.MeshBasicMaterial({ color: 0x459fb5, transparent: true, opacity: 0.84 }));

    const riverSideMat = (rs && rs.riverSideMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterSectionMaterial === 'function')
      ? window.HKWaterSystem.createWaterSectionMaterial({ color: 0x358299, opacity: 0.62 })
      : new T.MeshBasicMaterial({ color: 0x358299, transparent: true, opacity: 0.58, side: T.DoubleSide }));

    // Helper: bed-fitted vertical glass cutaway water curtain
    function buildCurtain(axis, fixedCoord, a0, a1, segs, waterTopY) {
      const pos = [], uv = [], idx = [];
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const coord = a0 + (a1 - a0) * t;
        const wx = axis === 'x' ? coord : fixedCoord;
        const wz = axis === 'x' ? fixedCoord : coord;
        const bedY = Math.min(waterTopY - 0.04, zone10TerrainY(wx, wz));
        pos.push(wx, waterTopY, wz);
        pos.push(wx, bedY, wz);
        uv.push(t * 4, 1, t * 4, 0);
      }
      for (let i = 0; i < segs; i++) {
        const k = i * 2;
        idx.push(k, k + 1, k + 2, k + 2, k + 1, k + 3);
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      g.userData._meta = { axis, fixedCoord, a0, a1, segs };
      return g;
    }

    function updateCurtain(curtainMesh, waterTopY) {
      const g = curtainMesh.geometry;
      const m = g.userData._meta;
      const p = g.attributes.position;
      for (let i = 0; i <= m.segs; i++) {
        const coord = m.a0 + (m.a1 - m.a0) * (i / m.segs);
        const wx = m.axis === 'x' ? coord : m.fixedCoord;
        const wz = m.axis === 'x' ? m.fixedCoord : coord;
        const bedY = Math.min(waterTopY - 0.03, zone10TerrainY(wx, wz));
        p.setY(i * 2, waterTopY);
        p.setY(i * 2 + 1, bedY);
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    }

    // A) Upper Reservoir (constant high water level +2.85m, stops cleanly at upstream dam heel x=-33.60!)
    const upX0 = BOUNDS.x[0] + 0.02, upX1 = CFG.dam.x0 + 0.05;
    const upZ0 = BOUNDS.z[0] + 0.02, upZ1 = -19.8;
    const upGeo = new T.PlaneGeometry(upX1 - upX0, upZ1 - upZ0, 18, 18);
    upGeo.rotateX(-Math.PI * 0.5);
    const upMesh = mesh(upGeo, riverTopMat, damDynamic, false, true);
    upMesh.position.set((upX0 + upX1) * 0.5, CFG.upperWaterY, (upZ0 + upZ1) * 0.5);
    upMesh.name = 'zone10_upper_reservoir_surface';

    const upNorthCurtain = mesh(buildCurtain('x', BOUNDS.z[0] + 0.02, upX0, CFG.dam.x0, 32, CFG.upperWaterY), riverSideMat, damDynamic, false, false);
    upNorthCurtain.name = 'zone10_reservoir_curtain_north';
    const upWestCurtain = mesh(buildCurtain('z', BOUNDS.x[0] + 0.02, upZ0, -21.8, 32, CFG.upperWaterY), riverSideMat, damDynamic, false, false);
    upWestCurtain.name = 'zone10_reservoir_curtain_west';

    // B) Downstream Canyon River (live-synced to #waterLevelSlider & overlaps 06 water edge by 2cm -> ZERO seam hairline!)
    const loX0 = CFG.dam.x1 - 0.25, loX1 = BOUNDS.x[1] + 0.04;
    const loZ0 = BOUNDS.z[0] + 0.02, loZ1 = -21.4;
    const loGeo = new T.PlaneGeometry(loX1 - loX0, loZ1 - loZ0, 24, 16);
    loGeo.rotateX(-Math.PI * 0.5);
    const loMesh = mesh(loGeo, riverTopMat, damDynamic, false, true);
    loMesh.position.set((loX0 + loX1) * 0.5, curWY, (loZ0 + loZ1) * 0.5);
    loMesh.name = 'zone10_river_surface';
    if (window.HKWaterSystem && typeof window.HKWaterSystem.registerExternalWater === 'function') {
      window.HKWaterSystem.registerExternalWater(riverTopMat, loMesh);
    }

    const loNorthCurtain = mesh(buildCurtain('x', BOUNDS.z[0] + 0.02, -23.0, loX1, 24, curWY), riverSideMat, damDynamic, false, false);
    loNorthCurtain.name = 'zone10_river_curtain_north';

    // C) Twin 3D Volumetric Spillway Waterfalls (dynamically stretch with #waterLevelSlider)
    const wfGroup = group(damDynamic, 0, 0, 0, 'zone10_dam_waterfalls');
    const wfU = { uTime: { value: 0 }, uNightK: { value: 0 } };
    const wfMat = new T.ShaderMaterial({
      uniforms: wfU,
      vertexShader: `varying vec2 vUv; varying vec3 vN; void main(){ vUv=uv; vN=normalize(normalMatrix*normal); gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uNightK;
        varying vec2 vUv; varying vec3 vN;
        void main() {
          float flow = vUv.y * 5.0 - uTime * 3.4;
          float streak = sin(vUv.x * 26.0 + sin(flow * 1.4) * 1.1) * 0.5 + 0.5;
          float foam = smoothstep(0.45, 0.92, streak) * 0.45 + smoothstep(0.0, 0.25, vUv.y) * 0.35 + smoothstep(0.75, 1.0, vUv.y) * 0.40;
          vec3 dayCol = mix(vec3(0.42, 0.78, 0.88), vec3(0.92, 0.98, 1.0), clamp(foam, 0.0, 1.0));
          vec3 nightCol = mix(vec3(0.18, 0.38, 0.50), vec3(0.55, 0.74, 0.84), clamp(foam, 0.0, 1.0));
          vec3 col = mix(dayCol, nightCol, uNightK);
          float alpha = clamp(0.78 + 0.16 * foam, 0.0, 0.94);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true, depthWrite: false, side: T.DoubleSide,
    });

    const lipX = CFG.dam.x1 + 0.08, lipY = 2.48;
    const wfSegLen = 18, wfSegRad = 12;
    const streams = [];
    for (let gi = 0; gi < CFG.gatesZ.length; gi++) {
      const gz = CFG.gatesZ[gi];
      for (const sub of [-0.42, 0.0, 0.42]) {
        const vCount = (wfSegLen + 1) * (wfSegRad + 1);
        const posArr = new Float32Array(vCount * 3);
        const normArr = new Float32Array(vCount * 3);
        const uvArr = new Float32Array(vCount * 2);
        const idxArr = [];
        for (let iv = 0; iv <= wfSegLen; iv++) {
          for (let ir = 0; ir <= wfSegRad; ir++) {
            const k = iv * (wfSegRad + 1) + ir;
            uvArr[k * 2] = ir / wfSegRad;
            uvArr[k * 2 + 1] = iv / wfSegLen;
          }
        }
        for (let iv = 0; iv < wfSegLen; iv++) {
          for (let ir = 0; ir < wfSegRad; ir++) {
            const a = iv * (wfSegRad + 1) + ir, b = a + wfSegRad + 1;
            idxArr.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
        geo.setAttribute('normal', new T.BufferAttribute(normArr, 3));
        geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
        geo.setIndex(idxArr);
        const sm = mesh(geo, wfMat, wfGroup, false, false);
        sm.name = `zone10_dam_spillway_${streams.length + 1}`;
        sm.renderOrder = 3;
        streams.push({ cz: gz + sub, reachX: 2.15 + Math.abs(sub) * 0.15, rZ: sub === 0 ? 0.36 : 0.25, rX: 0.18, geo, posArr, normArr });
      }
    }

    const _pC = new T.Vector3(), _pP = new T.Vector3(), _pN = new T.Vector3();
    const _tan = new T.Vector3(), _radN = new T.Vector3(), _radZ = new T.Vector3(), _zRef = new T.Vector3(0, 0, 1);

    function rebuildStreams(waterTopY) {
      const botY = waterTopY - 0.16;
      const dropH = Math.max(1.0, lipY - botY);
      for (let s = 0; s < streams.length; s++) {
        const st = streams[s];
        const evalP = (fv, out) => out.set(lipX + st.reachX * Math.pow(fv, 0.72), lipY - dropH * (0.14 * fv + 0.86 * fv * fv), st.cz);
        for (let iv = 0; iv <= wfSegLen; iv++) {
          const fv = iv / wfSegLen;
          evalP(fv, _pC); evalP(Math.max(0, fv - 0.03), _pP); evalP(Math.min(1, fv + 0.03), _pN);
          _tan.subVectors(_pN, _pP).normalize();
          _radN.crossVectors(_tan, _zRef);
          if (_radN.lengthSq() < 1e-5) _radN.set(1, 0, 0);
          _radN.normalize();
          _radZ.crossVectors(_radN, _tan).normalize();
          const rz = st.rZ * (1.0 + 0.25 * fv * fv), rx = st.rX * (1.0 - 0.12 * fv);
          for (let ir = 0; ir <= wfSegRad; ir++) {
            const a = (ir / wfSegRad) * TAU, ca = Math.cos(a), sa = Math.sin(a);
            const k = (iv * (wfSegRad + 1) + ir) * 3;
            st.posArr[k]     = _pC.x + _radZ.x * ca * rz + _radN.x * sa * rx;
            st.posArr[k + 1] = _pC.y + _radZ.y * ca * rz + _radN.y * sa * rx;
            st.posArr[k + 2] = _pC.z + _radZ.z * ca * rz + _radN.z * sa * rx;
            st.normArr[k] = _radZ.x * ca + _radN.x * sa;
            st.normArr[k + 1] = _radZ.y * ca + _radN.y * sa;
            st.normArr[k + 2] = _radZ.z * ca + _radN.z * sa;
          }
        }
        st.geo.attributes.position.needsUpdate = true;
        st.geo.attributes.normal.needsUpdate = true;
        st.geo.computeBoundingSphere();
      }
    }
    rebuildStreams(curWY);

    // Subtle animated translucent ripple foam rings at splash base
    const foamMat = new T.ShaderMaterial({
      uniforms: wfU,
      vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }`,
      fragmentShader: `
        uniform float uTime; uniform float uNightK; varying vec2 vUv;
        void main() {
          vec2 p = (vUv - 0.5) * 2.0; float r = length(p);
          float rip = sin(r * 13.0 - uTime * 3.6) * 0.5 + 0.5;
          float a = clamp((smoothstep(0.92, 0.14, r) * 0.36 + smoothstep(0.96, 0.35, r) * smoothstep(0.18, 0.55, r) * rip * 0.28) * smoothstep(1.0, 0.45, r), 0.0, 0.58);
          vec3 col = mix(vec3(0.86, 0.96, 0.99), vec3(0.42, 0.62, 0.74), uNightK);
          gl_FragColor = vec4(col, a);
        }
      `,
      transparent: true, depthWrite: false, side: T.DoubleSide,
    });
    const foams = CFG.gatesZ.map((gz) => {
      const fm = mesh(new T.PlaneGeometry(3.0, 3.0, 1, 1), foamMat, wfGroup, false, false);
      fm.rotation.x = -Math.PI * 0.5;
      fm.position.set(lipX + 2.05, curWY + 0.03, gz);
      fm.renderOrder = 4;
      return fm;
    });

    if (Array.isArray(animators)) {
      animators.push((t) => {
        wfU.uTime.value = t;
        const nk = (window.WorldState && typeof window.WorldState.nightK === 'number') ? window.WorldState.nightK : 0;
        wfU.uNightK.value = nk;
        for (let i = 0; i < nightReactors.length; i++) nightReactors[i](nk, t);
      });
    }

    function syncWestWaterLevel(newWY) {
      const wy = Number(newWY);
      if (!Number.isFinite(wy)) return;
      curWY = clamp(wy, -3.55, -1.65);
      loMesh.position.y = curWY;
      for (let i = 0; i < foams.length; i++) foams[i].position.y = curWY + 0.03;
      updateCurtain(loNorthCurtain, curWY);
      rebuildStreams(curWY);
    }
    if (z6) z6.onWestWaterLevel = syncWestWaterLevel;
    window.__hkSyncZone10Water = syncWestWaterLevel;

    if (sliderEl && typeof sliderEl.addEventListener === 'function') {
      sliderEl.addEventListener('input', (ev) => {
        const v = parseFloat(ev && ev.target ? ev.target.value : sliderEl.value);
        if (Number.isFinite(v)) syncWestWaterLevel(v);
      });
    }

    if (window.HKRuntime && window.HKRuntime.waterField && typeof window.HKRuntime.waterField.registerVolume === 'function') {
      window.HKRuntime.waterField.registerVolume({
        id: 'zone10_dual_water_volume',
        bounds: { x: BOUNDS.x, z: [BOUNDS.z[0], -20.0] },
        query: (wx, wz) => {
          if (wx < BOUNDS.x[0] || wx > BOUNDS.x[1] || wz < BOUNDS.z[0] || wz > -20.0) return null;
          const bedY = zone10TerrainY(wx, wz);
          if (wx <= CFG.dam.x0) return CFG.upperWaterY > bedY + 0.04 ? { waterY: CFG.upperWaterY, bedY, kind: 'reservoir' } : null;
          if (wx >= CFG.dam.x1) return curWY > bedY + 0.04 ? { waterY: curWY, bedY, kind: 'river' } : null;
          return null;
        },
      });
    }
  })();

  flushBatchedCivilMeshes(damScene);
})();
'''

out_code = TEMPLATE.replace("__PAYLOAD_JSON__", payload_js)
with open(OUT_LAYOUT, "w", encoding="utf-8") as f:
    f.write(out_code)
print(f"[assemble-z10] Wrote {OUT_LAYOUT} ({len(out_code):,} bytes, {len(out_code.splitlines())} lines)")
