import json
import os

ROOT = r"D:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean"
PAYLOAD_PATH = os.path.join(ROOT, r"zones\09_west_satoyama\design\zone09_blender_payload.json")
OUT_LAYOUT = os.path.join(ROOT, r"zones\09_west_satoyama\layout.js")

with open(PAYLOAD_PATH, "r", encoding="utf-8") as f:
    P = json.load(f)

payload_js = json.dumps(P, separators=(",", ":"))

js_code = r'''// ============================================================================
// 09_west_satoyama — 纯地形与中空土木底壳 (v9.0 本地 Blender 5.3.1 真 3D 布尔重建版)
//   严格 0 植被 / 0 树木 / 0 竹林 / 0 鸟居 / 0 装饰道具 (待地形验收通过后再加植被)
//   范围: x: [-41.25, -19.25], z: [-7.25, 18.0] (22.0m x 25.25m)
//   核心升级:
//     1. 本地 Blender 5.3.1 真 3D 实体网格 + EXACT 布尔运算掏空隧道洞身 (零洞顶漏空)
//     2. 三平面 Box UV 投影 (0.68 tiles/m) 彻底消除峭壁与滑坡垂直贴图拉丝
//     3. 贴山深埋混凝土洞门、拱圈与斜翼墙 (底脚深埋 -4.75m、背面深入山体，零悬空)
//     4. 方案 A 滑坡收尾: 保留 05 区不动，东侧轨道自然埋入 Blender 塑形塌方缓坡与碎石堆
//     5. 东侧 x = -19.25 与 05_west_shrine 0.000m 双向接缝对齐 (c1Blend + window.__westTopGeo)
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
  // 0. 22.0m x 25.25m Bounds & Civil Coordinates
  // ---------------------------------------------------------------------------
  const BOUNDS = {
    x: [-41.25, -19.25],
    z: [-7.25, 18.0],
    baseY: -4.75,
    streetY: 0.055,
    waterY: -2.15,
  };

  const PORTAL_X = -35.00;
  const TRACK_Z = 16.30;
  const TRACK_BED_Y = -4.25;
  const PORTAL_FLOOR_Y = -4.25;
  const PORTAL_PEAK_Y = -0.65;
  const BARREL_LEN = 3.40;

  const satoyamaScene = group(world, 0, 0, 0, '西侧深山里山_Blender真3D纯地形与中空洞口');
  if (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots)) {
    staticRoots.push(satoyamaScene);
  }

  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerOpenPassage === 'function') {
      window.HikarizakaZoneAPI.registerOpenPassage({
        id: 'zone09_subway_portal_passage',
        x0: PORTAL_X - BARREL_LEN - 0.4,
        x1: -22.50,
        y0: -4.25,
        y1: -1.10,
        z0: TRACK_Z - 1.35,
        z1: TRACK_Z + 1.35,
      });
    }
    if (typeof window.HikarizakaZoneAPI.registerSnowShelter === 'function') {
      window.HikarizakaZoneAPI.registerSnowShelter({
        id: 'zone09_subway_tunnel_shelter',
        x0: PORTAL_X - BARREL_LEN - 0.4,
        x1: PORTAL_X + 0.85,
        z0: TRACK_Z - 1.90,
        z1: TRACK_Z + 1.90,
        yMin: PORTAL_FLOOR_Y - 0.4,
        yMax: PORTAL_PEAK_Y + 0.4,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 1. Embedded Blender 5.3.1 Quantized True-3D Mesh Payload
  // ---------------------------------------------------------------------------
  const BLENDER_PAYLOAD = __PAYLOAD_JSON__;

  const VGGT_NX = BLENDER_PAYLOAD.meta.nx;
  const VGGT_NZ = BLENDER_PAYLOAD.meta.nz;
  const VGGT_H_MIN = BLENDER_PAYLOAD.meta.hMin;
  const VGGT_H_MAX = BLENDER_PAYLOAD.meta.hMax;

  const _vggtHBytes = decodeBase64Bytes(BLENDER_PAYLOAD.heightB64);
  const _vggtHView = new DataView(_vggtHBytes.buffer, _vggtHBytes.byteOffset, _vggtHBytes.byteLength);
  const _vggtH = new Float32Array((VGGT_NX + 1) * (VGGT_NZ + 1));
  for (let i = 0; i < _vggtH.length; i++) {
    _vggtH[i] = VGGT_H_MIN + (_vggtHView.getUint16(i * 2, true) / 65535) * (VGGT_H_MAX - VGGT_H_MIN);
  }

  function sampleVggtRawY(x, z) {
    const fx = clamp((x - BOUNDS.x[0]) / (BOUNDS.x[1] - BOUNDS.x[0]), 0, 1) * VGGT_NX;
    const fz = clamp((z - BOUNDS.z[0]) / (BOUNDS.z[1] - BOUNDS.z[0]), 0, 1) * VGGT_NZ;
    const ix0 = Math.min(VGGT_NX - 1, Math.floor(fx));
    const iz0 = Math.min(VGGT_NZ - 1, Math.floor(fz));
    const tx = fx - ix0;
    const tz = fz - iz0;
    const stride = VGGT_NX + 1;
    const r0 = iz0 * stride + ix0;
    const r1 = (iz0 + 1) * stride + ix0;
    return mix(mix(_vggtH[r0], _vggtH[r0 + 1], tx), mix(_vggtH[r1], _vggtH[r1 + 1], tx), tz);
  }

  function decodeBlenderMesh(spec) {
    const vCount = spec.vCount;
    const pBytes = decodeBase64Bytes(spec.posB64);
    const pView = new DataView(pBytes.buffer, pBytes.byteOffset, pBytes.byteLength);
    const pos = new Float32Array(vCount * 3);
    const pMin = spec.pMin, pMax = spec.pMax;
    const sx = pMax[0] - pMin[0], sy = pMax[1] - pMin[1], sz = pMax[2] - pMin[2];
    for (let i = 0; i < vCount; i++) {
      pos[i * 3]     = pMin[0] + (pView.getUint16(i * 6, true) / 65535) * sx;
      pos[i * 3 + 1] = pMin[1] + (pView.getUint16(i * 6 + 2, true) / 65535) * sy;
      pos[i * 3 + 2] = pMin[2] + (pView.getUint16(i * 6 + 4, true) / 65535) * sz;
    }

    const uBytes = decodeBase64Bytes(spec.uvB64);
    const uView = new DataView(uBytes.buffer, uBytes.byteOffset, uBytes.byteLength);
    const uv = new Float32Array(vCount * 2);
    const uMin = spec.uMin, uMax = spec.uMax;
    const su = uMax[0] - uMin[0], sv = uMax[1] - uMin[1];
    for (let i = 0; i < vCount; i++) {
      uv[i * 2]     = uMin[0] + (uView.getUint16(i * 4, true) / 65535) * su;
      uv[i * 2 + 1] = uMin[1] + (uView.getUint16(i * 4 + 2, true) / 65535) * sv;
    }

    const idxBytes = decodeBase64Bytes(spec.idxB64);
    const idxView = new DataView(idxBytes.buffer, idxBytes.byteOffset, idxBytes.byteLength);
    const iCount = spec.tCount * 3;
    const idx = spec.idx32 ? new Uint32Array(iCount) : new Uint16Array(iCount);
    if (spec.idx32) {
      for (let i = 0; i < iCount; i++) idx[i] = idxView.getUint32(i * 4, true);
    } else {
      for (let i = 0; i < iCount; i++) idx[i] = idxView.getUint16(i * 2, true);
    }

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
    if (spec.colB64) {
      const cBytes = decodeBase64Bytes(spec.colB64);
      const col = new Float32Array(vCount * 3);
      for (let i = 0; i < vCount * 3; i++) col[i] = srgbByteToLinear(cBytes[i]);
      geo.setAttribute('color', new T.BufferAttribute(col, 3));
    }
    geo.setIndex(new T.BufferAttribute(idx, 1));
    geo.computeVertexNormals();
    return geo;
  }

  // ---------------------------------------------------------------------------
  // 2. 05_west_shrine 1:1 1024px Surface Grain + Weathered Concrete & Stone Textures
  // ---------------------------------------------------------------------------
  function makeCanvasTex(w, h, drawFn, repX = 1, repY = 1) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    if (!ctx) return null;
    drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(repX, repY);
    tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    return tex;
  }

  const terrainGrainTex = makeCanvasTex(1024, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#edede6';
    ctx.fillRect(0, 0, w, h);
    let seed = 5109;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const drawWrapped = (x, y, margin, fn) => {
      for (const ox of [-w, 0, w]) {
        if (x + ox < -margin || x + ox > w + margin) continue;
        for (const oy of [-h, 0, h]) {
          if (y + oy < -margin || y + oy > h + margin) continue;
          fn(x + ox, y + oy);
        }
      }
    };
    for (let i = 0; i < 96; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 34 + rnd() * 72;
      const dark = i % 2 === 0;
      const col0 = dark ? 'rgba(62,74,48,0.068)' : 'rgba(252,250,238,0.082)';
      drawWrapped(x, y, r + 2, (px, py) => {
        const g = ctx.createRadialGradient(px, py, 2, px, py, r);
        g.addColorStop(0, col0);
        g.addColorStop(1, dark ? 'rgba(62,74,48,0)' : 'rgba(252,250,238,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, TAU);
        ctx.fill();
      });
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 1650; i++) {
      const x = rnd() * w, y = rnd() * h;
      const len = 5 + rnd() * 11;
      const ang = -Math.PI * 0.5 + (rnd() - 0.5) * 1.15;
      const bend = (rnd() - 0.5) * 3.8;
      const lw = 0.75 + rnd() * 0.95;
      const col = i % 3 === 0 ? 'rgba(54,76,42,0.16)' : (i % 3 === 1 ? 'rgba(136,154,88,0.14)' : 'rgba(248,246,228,0.15)');
      drawWrapped(x, y, 16, (px, py) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + Math.cos(ang) * len * 0.5 + bend, py + Math.sin(ang) * len * 0.5, px + Math.cos(ang) * len, py + Math.sin(ang) * len);
        ctx.stroke();
      });
    }
    for (let i = 0; i < 3600; i++) {
      const x = rnd() * w, y = rnd() * h;
      const r = 0.65 + rnd() * 1.45;
      const tone = rnd();
      const col = tone < 0.48
        ? 'rgba(64,54,42,0.17)'
        : (tone < 0.78 ? 'rgba(118,108,88,0.14)' : 'rgba(252,248,236,0.17)');
      drawWrapped(x, y, r + 1.5, (px, py) => {
        ctx.fillStyle = col;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, TAU);
        ctx.fill();
      });
    }
  });

  const concreteTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#bcb9ab';
    ctx.fillRect(0, 0, w, h);
    let seed = 3197;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 42; i++) {
      const x = rnd() * w, y = rnd() * h, r = 28 + rnd() * 76;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const moss = i % 4 === 0;
      g.addColorStop(0, moss ? 'rgba(84, 102, 62, 0.14)' : 'rgba(78, 76, 68, 0.12)');
      g.addColorStop(1, 'rgba(78, 76, 68, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 28; i++) {
      const x = rnd() * w, sw = 5 + rnd() * 15, sh = 90 + rnd() * 260;
      const g = ctx.createLinearGradient(x, 0, x, sh);
      g.addColorStop(0, i % 3 === 0 ? 'rgba(74, 92, 54, 0.18)' : 'rgba(64, 62, 54, 0.14)');
      g.addColorStop(1, 'rgba(64, 62, 54, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, sw, sh);
    }
    for (let i = 0; i < 1800; i++) {
      ctx.fillStyle = (i % 2 === 0) ? 'rgba(54,56,48,0.06)' : 'rgba(244,242,232,0.06)';
      ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
    }
  }, 1.0, 1.0);

  const bedrockTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#7e7d73';
    ctx.fillRect(0, 0, w, h);
    let seed = 8841;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    for (let i = 0; i < 72; i++) {
      const x = rnd() * w, y = rnd() * h, r = 24 + rnd() * 68;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      const col = i % 3 === 0 ? 'rgba(64, 82, 48, 0.18)' : (i % 3 === 1 ? 'rgba(50, 52, 48, 0.20)' : 'rgba(176, 174, 160, 0.14)');
      g.addColorStop(0, col);
      g.addColorStop(1, 'rgba(56, 58, 54, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.fill();
    }
  }, 1.0, 1.0);

  function plainMat(hex, tex = null, opts = {}) {
    const m = toon(hex, { paint: 'plain', unique: !!tex, ...opts });
    if (tex) { m.map = tex; m.needsUpdate = true; }
    return m;
  }

  // R1-compliant primary terrain material (paint: 'plain' eliminates horizontal zebra striping!)
  const satoyamaSurfaceMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, unique: true });
  if (terrainGrainTex) satoyamaSurfaceMat.map = terrainGrainTex;
  satoyamaSurfaceMat.needsUpdate = true;

  const landslideRockMat = toon(0xffffff, { paint: 'plain', vertices: true, unique: true });
  landslideRockMat.needsUpdate = true;

  const Z9M = {
    surface:        satoyamaSurfaceMat,
    landslideRock:  landslideRockMat,
    stepStoneA:     plainMat(0x9a998e, bedrockTex),
    stepStoneB:     plainMat(0x8a897f, bedrockTex),
    stepStoneC:     plainMat(0xa5a499, bedrockTex),
    stepBase:       plainMat(0x525148, null, { noSnow: true }),
    concrete:       plainMat(0xc8c4b4, concreteTex),
    concreteCap:    plainMat(0xd6d2c2),
    tunnelLiner:    plainMat(0x14171c, null, { side: T.DoubleSide, noSnow: true }),
    rustMetal:      toon(0x6e4a3b, { paint: 'rust', noSnow: true }),
    woodSleeper:    toon(0x4d3a2c, { paint: 'wood', noSnow: true }),
    ballast:        plainMat(0x706658, null, { noSnow: true }),
  };

  // ---------------------------------------------------------------------------
  // 3. Static Geometry Batcher
  // ---------------------------------------------------------------------------
  const _batchBuckets = new Map();
  const _tmpMat4 = new T.Matrix4();
  const _tmpPos = new T.Vector3();
  const _tmpQuat = new T.Quaternion();
  const _tmpEuler = new T.Euler(0, 0, 0, 'YXZ');
  const _tmpScale = new T.Vector3(1, 1, 1);

  function normalizeGeoUV(geo, tilesPerMeter = 0.22) {
    const uAttr = geo.attributes && geo.attributes.uv;
    if (!uAttr || !uAttr.array) return;
    for (let i = 0; i < uAttr.array.length; i++) uAttr.array[i] *= tilesPerMeter;
    uAttr.needsUpdate = true;
  }

  function _pushBakedGeo(matKey, geo, x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    let bucket = _batchBuckets.get(matKey);
    if (!bucket) {
      bucket = { pos: [], norm: [], uv: [], idx: [], vOffset: 0 };
      _batchBuckets.set(matKey, bucket);
    }
    const pAttr = geo.attributes && geo.attributes.position;
    if (!pAttr || !pAttr.array) return;
    const nAttr = geo.attributes.normal;
    const uAttr = geo.attributes.uv;
    _tmpPos.set(x, y, z);
    _tmpEuler.set(rx, ry, rz, 'YXZ');
    _tmpQuat.setFromEuler(_tmpEuler);
    _tmpScale.set(sx, sy, sz);
    _tmpMat4.compose(_tmpPos, _tmpQuat, _tmpScale);
    const e = _tmpMat4.elements;

    const vCount = pAttr.array.length / 3;
    const vBase = bucket.vOffset;
    for (let i = 0; i < vCount; i++) {
      const px = pAttr.array[i * 3], py = pAttr.array[i * 3 + 1], pz = pAttr.array[i * 3 + 2];
      bucket.pos.push(
        e[0] * px + e[4] * py + e[8] * pz + e[12],
        e[1] * px + e[5] * py + e[9] * pz + e[13],
        e[2] * px + e[6] * py + e[10] * pz + e[14]
      );
      if (nAttr && nAttr.array) {
        const nx = nAttr.array[i * 3], ny = nAttr.array[i * 3 + 1], nz = nAttr.array[i * 3 + 2];
        const rxn = e[0] * nx + e[4] * ny + e[8] * nz;
        const ryn = e[1] * nx + e[5] * ny + e[9] * nz;
        const rzn = e[2] * nx + e[6] * ny + e[10] * nz;
        const nl = Math.hypot(rxn, ryn, rzn) || 1;
        bucket.norm.push(rxn / nl, ryn / nl, rzn / nl);
      } else {
        bucket.norm.push(0, 1, 0);
      }
      if (uAttr && uAttr.array) {
        bucket.uv.push(uAttr.array[i * 2], uAttr.array[i * 2 + 1]);
      } else {
        bucket.uv.push(0, 0);
      }
    }
    if (geo.index && geo.index.array) {
      const idxArr = geo.index.array;
      for (let i = 0; i < idxArr.length; i++) bucket.idx.push(vBase + idxArr[i]);
    } else {
      for (let i = 0; i < vCount; i++) bucket.idx.push(vBase + i);
    }
    bucket.vOffset += vCount;
  }

  const _unitBoxGeo = new T.BoxGeometry(1, 1, 1);
  function batchBox(matKey, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    _pushBakedGeo(matKey, _unitBoxGeo, x, y, z, rx, ry, rz, w, h, d);
  }

  function batchBeveledSlab(matKey, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const hw = w * 0.5, hh = h * 0.5;
    const sh = new T.Shape();
    sh.moveTo(-hw, -hh);
    sh.lineTo(hw, -hh);
    sh.lineTo(hw - 0.02, hh);
    sh.lineTo(-hw + 0.02, hh);
    sh.closePath();
    const bev = Math.min(0.022, w * 0.06, h * 0.12, d * 0.06);
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(0.04, d - bev * 2),
      bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: 1,
    });
    geo.translate(0, 0, -(d - bev * 2) * 0.5);
    normalizeGeoUV(geo, 0.35);
    _pushBakedGeo(matKey, geo, x, y, z, rx, ry, rz, 1, 1, 1);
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
      const m = mesh(geo, Z9M[matKey] || Z9M.stepStoneA, parent, true, true);
      m.name = `zone09_batched_${matKey}`;
    }
    _batchBuckets.clear();
  }

  // ---------------------------------------------------------------------------
  // 4. Exact 05_west_shrine East Seam Coupling (x = -19.25, c1Blend / hermite)
  // ---------------------------------------------------------------------------
  function exactEastSeamY(z) {
    return (typeof window.__westTerrainY === 'function')
      ? window.__westTerrainY(-19.25, z) : sampleVggtRawY(-19.25, z);
  }

  function exactEastSlopeDx(z) {
    const eps = 0.08;
    if (typeof window.__westTerrainY === 'function') {
      return clamp((window.__westTerrainY(-19.25 + eps, z) - window.__westTerrainY(-19.25 - eps, z)) / (2 * eps), -0.55, 0.55);
    }
    return 0.0;
  }

  function zone09TerrainY(x, z) {
    const rawY = sampleVggtRawY(x, z);
    const distW = Math.max(0, BOUNDS.x[1] - x);
    const weldLen = 1.2;
    if (distW < weldLen && typeof window.__westTerrainY === 'function') {
      const seamY = exactEastSeamY(z);
      const slopeDx = exactEastSlopeDx(z);
      const u = clamp(distW / weldLen, 0, 1);
      const c1Blend = u * u * (3 - 2 * u);
      const hermite = mix(seamY - slopeDx * distW * 0.25, rawY, c1Blend);
      return mix(seamY, hermite, smoothstep(0.0, 0.35, distW));
    }
    return rawY;
  }

  window.__zone09TerrainY = zone09TerrainY;

  // ---------------------------------------------------------------------------
  // 5. Blender 5.3.1 True-3D Terrain Mesh + Bidirectional 05 Seam Welding
  // ---------------------------------------------------------------------------
  (function buildBlenderSatoyamaTerrain() {
    const x0 = BOUNDS.x[0], x1 = BOUNDS.x[1];
    const z0 = BOUNDS.z[0], z1 = BOUNDS.z[1];

    const topGeo = decodeBlenderMesh(BLENDER_PAYLOAD.terrain);

    // Bidirectional 05_west_shrine <-> 09_west_satoyama east-seam welding at x = -19.25
    const wGeo = window.__westTopGeo;
    const wNX = window.__westTopNX || 48;
    if (wGeo && wGeo.attributes && wGeo.attributes.position && wGeo.attributes.normal) {
      const wPos = wGeo.attributes.position;
      const wNorm = wGeo.attributes.normal;
      const wCol = wGeo.attributes.color;
      const wNZ = Math.round(wPos.count / (wNX + 1)) - 1;

      const myPos = topGeo.attributes.position;
      const myNorm = topGeo.attributes.normal;
      const myCol = topGeo.attributes.color;

      const sampleW = (z) => {
        const tz = clamp((z - z0) / (z1 - z0), 0, 1) * wNZ;
        const i0 = Math.floor(tz), i1 = Math.min(wNZ, i0 + 1);
        const f = tz - i0;
        const v0 = i0 * (wNX + 1), v1 = i1 * (wNX + 1);
        return {
          y: mix(wPos.getY(v0), wPos.getY(v1), f),
          r: wCol ? mix(wCol.getX(v0), wCol.getX(v1), f) : null,
          g: wCol ? mix(wCol.getY(v0), wCol.getY(v1), f) : null,
          b: wCol ? mix(wCol.getZ(v0), wCol.getZ(v1), f) : null,
        };
      };

      const eps = 0.14;
      for (let i = 0; i < myPos.count; i++) {
        const vx = myPos.getX(i), vy = myPos.getY(i), vz = myPos.getZ(i);
        const ny = myNorm.getY(i), nz = myNorm.getZ(i);
        const distW = x1 - vx;
        // Include steep landslide slope vertices (ny > 0.02) while excluding vertical south cutaway skirt (nz > 0.92 at z~18.0)
        const isSouthSkirt = (vz > z1 - 0.04 && nz > 0.90);
        if (distW >= -0.025 && distW < 1.60 && vy > BOUNDS.baseY + 0.15 && ny > 0.02 && !isSouthSkirt) {
          const sw = sampleW(vz);
          const wColBlend = 1 - smoothstep(0.0, 1.60, Math.max(0, distW));
          if (sw.r !== null && myCol) {
            myCol.setXYZ(
              i,
              mix(myCol.getX(i), sw.r, wColBlend),
              mix(myCol.getY(i), sw.g, wColBlend),
              mix(myCol.getZ(i), sw.b, wColBlend)
            );
          }
          if (Math.abs(distW) < 0.025) {
            myPos.setY(i, sw.y);
          }
          if (distW < 0.95) {
            const yL = zone09TerrainY(x1 - eps, vz);
            const yR = (typeof window.__westTerrainY === 'function') ? window.__westTerrainY(x1 + eps, vz) : sw.y;
            const yD = exactEastSeamY(clamp(vz - eps, z0, z1));
            const yU = exactEastSeamY(clamp(vz + eps, z0, z1));
            const nVec = new T.Vector3(yL - yR, 2 * eps, yD - yU).normalize();
            const nBlend = 1 - smoothstep(0.0, 0.95, Math.max(0, distW));
            const bx = mix(myNorm.getX(i), nVec.x, nBlend);
            const by = mix(myNorm.getY(i), nVec.y, nBlend);
            const bz = mix(myNorm.getZ(i), nVec.z, nBlend);
            const bl = Math.hypot(bx, by, bz) || 1;
            myNorm.setXYZ(i, bx / bl, by / bl, bz / bl);
          }
        }
      }

      for (let iz05 = 0; iz05 <= wNZ; iz05++) {
        const z = z0 + (z1 - z0) * (iz05 / wNZ);
        const v05 = iz05 * (wNX + 1);
        const yL = zone09TerrainY(x1 - eps, z);
        const yR = (typeof window.__westTerrainY === 'function') ? window.__westTerrainY(x1 + eps, z) : wPos.getY(v05);
        const yD = exactEastSeamY(clamp(z - eps, z0, z1));
        const yU = exactEastSeamY(clamp(z + eps, z0, z1));
        const nVec = new T.Vector3(yL - yR, 2 * eps, yD - yU).normalize();
        wNorm.setXYZ(v05, nVec.x, nVec.y, nVec.z);
      }

      myPos.needsUpdate = true;
      if (myCol) myCol.needsUpdate = true;
      myNorm.needsUpdate = true;
      wNorm.needsUpdate = true;
    }

    window.__zone09TopGeo = topGeo;
    window.__zone09TopNX = VGGT_NX;

    const topMesh = mesh(topGeo, Z9M.surface, satoyamaScene, true, true);
    topMesh.name = 'zone09_satoyama_terrain';

    // Option A: Sculpted Blender 3D Landslide Boulders burying east track end
    const rockGeo = decodeBlenderMesh(BLENDER_PAYLOAD.landslideRocks);
    const rockMesh = mesh(rockGeo, Z9M.landslideRock, satoyamaScene, true, true);
    rockMesh.name = 'zone09_landslide_debris_rocks';

    // City-standard base plinth (R3: baseY = -4.75, plinth y = -4.575, height = 0.35)
    const plinth = box(satoyamaScene, M.base, (x0 + x1) * 0.5, -4.575, (z0 + z1) * 0.5, x1 - x0, 0.35, z1 - z0);
    plinth.name = 'zone09_base_plinth';
  })();

  // ---------------------------------------------------------------------------
  // 6. Pixel-Registered S-Curve Stepping Stones & Mountain Steps
  // ---------------------------------------------------------------------------
  (function buildReferenceStoneTrail() {
    const STAIRS_XZ = [
      [-19.25,  1.47],
      [-21.30,  2.20],
      [-23.60,  4.80],
      [-25.03,  7.87],
      [-27.60,  8.10],
      [-29.90,  6.20],
      [-31.45,  3.20],
      [-32.60,  0.30],
      [-34.60, -1.75],
      [-36.90, -2.40],
      [-38.91, -2.38],
    ];

    function catmullRom(p0, p1, p2, p3, t) {
      const t2 = t * t, t3 = t2 * t;
      return [
        0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
      ];
    }

    const dense = [];
    for (let i = 0; i < STAIRS_XZ.length - 1; i++) {
      const p0 = STAIRS_XZ[Math.max(0, i - 1)];
      const p1 = STAIRS_XZ[i];
      const p2 = STAIRS_XZ[i + 1];
      const p3 = STAIRS_XZ[Math.min(STAIRS_XZ.length - 1, i + 2)];
      for (let s = 0; s < 16; s++) dense.push(catmullRom(p0, p1, p2, p3, s / 16));
    }
    dense.push(STAIRS_XZ[STAIRS_XZ.length - 1]);

    const cumLen = [0];
    for (let i = 1; i < dense.length; i++) {
      cumLen.push(cumLen[i - 1] + Math.hypot(dense[i][0] - dense[i - 1][0], dense[i][1] - dense[i - 1][1]));
    }
    const totalLen = cumLen[cumLen.length - 1];

    function sampleAtDist(d) {
      const cd = clamp(d, 0, totalLen);
      for (let i = 1; i < cumLen.length; i++) {
        if (cumLen[i] >= cd) {
          const f = (cd - cumLen[i - 1]) / Math.max(1e-5, cumLen[i] - cumLen[i - 1]);
          const x = mix(dense[i - 1][0], dense[i][0], f);
          const z = mix(dense[i - 1][1], dense[i][1], f);
          const tx = dense[i][0] - dense[i - 1][0];
          const tz = dense[i][1] - dense[i - 1][1];
          return { x, z, yaw: Math.atan2(tx, tz) };
        }
      }
      const last = dense[dense.length - 1];
      return { x: last[0], z: last[1], yaw: 0 };
    }

    const stoneMats = ['stepStoneA', 'stepStoneB', 'stepStoneC'];
    let idx = 0;
    for (let d = 0.35; d < 14.2; d += 0.78) {
      const pt = sampleAtDist(d);
      const px = pt.x + (hash2(idx, 11) - 0.5) * 0.12;
      const pz = pt.z + (hash2(idx, 23) - 0.5) * 0.12;
      const gy = zone09TerrainY(px, pz);
      const w = 0.72 + hash2(idx, 37) * 0.24;
      const dep = 0.48 + hash2(idx, 53) * 0.16;
      batchBeveledSlab(stoneMats[idx % 3], px, gy - 0.02, pz, w, 0.20, dep, 0, pt.yaw + (hash2(idx, 71) - 0.5) * 0.16, 0);
      idx++;
    }

    for (let d = 14.6; d <= totalLen - 0.25; d += 0.54) {
      const pt = sampleAtDist(d);
      const gy = zone09TerrainY(pt.x, pt.z);
      const nx = Math.cos(pt.yaw), nz = -Math.sin(pt.yaw);
      const gL = zone09TerrainY(pt.x - nx * 0.52, pt.z - nz * 0.52);
      const gR = zone09TerrainY(pt.x + nx * 0.52, pt.z + nz * 0.52);
      const minG = Math.min(gy, gL, gR);
      const footY = minG - 0.45;
      const stepTopY = gy + 0.08;
      const baseH = Math.max(0.45, (stepTopY - 0.09) - footY);
      const w = 1.04 + hash2(idx, 89) * 0.14;
      batchBox('stepBase', pt.x, footY + baseH * 0.5, pt.z, w - 0.08, baseH, 0.46, 0, pt.yaw, 0);
      batchBeveledSlab(stoneMats[idx % 3], pt.x, stepTopY - 0.08, pt.z, w, 0.18, 0.54, 0, pt.yaw + (hash2(idx, 97) - 0.5) * 0.05, 0);
      idx++;
    }
  })();

  // ---------------------------------------------------------------------------
  // 7. Blender-Authored Hollow Tunnel Portal, Flush Wing Wall & Option A Track
  // ---------------------------------------------------------------------------
  (function buildBlenderSubwayPortal() {
    const tunnelGroup = group(satoyamaScene, 0, 0, 0, '南侧Blender真3D隧道洞门与方案A埋没轨道');

    // Blender-modeled deeply embedded headwall + flush-seated wing wall (zero floating!)
    const concreteGeo = decodeBlenderMesh(BLENDER_PAYLOAD.concrete);
    const concreteMesh = mesh(concreteGeo, Z9M.concrete, tunnelGroup, true, true);
    concreteMesh.name = 'zone09_blender_portal_concrete';
    outline(concreteMesh, lineInk, 32);

    const capGeo = decodeBlenderMesh(BLENDER_PAYLOAD.concreteCap);
    const capMesh = mesh(capGeo, Z9M.concreteCap, tunnelGroup, true, true);
    capMesh.name = 'zone09_blender_portal_cap';

    const linerGeo = decodeBlenderMesh(BLENDER_PAYLOAD.tunnelLiner);
    const linerMesh = mesh(linerGeo, Z9M.tunnelLiner, tunnelGroup, true, true);
    linerMesh.name = 'zone09_blender_tunnel_liner';

    // Option A track: runs cleanly out of tunnel (-38.40) and disappears naturally under landslide toe (-21.40)
    const trackX0 = PORTAL_X - BARREL_LEN;
    const trackX1 = -21.40;
    const trackLen = trackX1 - trackX0;
    const trackCX = (trackX0 + trackX1) * 0.5;

    batchBox('ballast', trackCX, TRACK_BED_Y - 0.08, TRACK_Z, trackLen, 0.18, 2.90);
    for (let sx = trackX0 + 0.25; sx <= trackX1 - 0.15; sx += 0.46) {
      batchBox('woodSleeper', sx, TRACK_BED_Y + 0.04, TRACK_Z, 0.15, 0.08, 1.80);
    }
    batchBox('rustMetal', trackCX, TRACK_BED_Y + 0.11, TRACK_Z - 0.56, trackLen, 0.09, 0.08);
    batchBox('rustMetal', trackCX, TRACK_BED_Y + 0.11, TRACK_Z + 0.56, trackLen, 0.09, 0.08);
  })();

  flushBatchedCivilMeshes(satoyamaScene);
})();
'''

final_js = js_code.replace("__PAYLOAD_JSON__", payload_js)
with open(OUT_LAYOUT, "w", encoding="utf-8") as f:
    f.write(final_js)

print(f"[Assembler] Wrote {OUT_LAYOUT} ({len(final_js):,} bytes)")
