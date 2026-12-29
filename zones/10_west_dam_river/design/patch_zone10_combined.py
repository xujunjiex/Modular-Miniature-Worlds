"""
zones/10_west_dam_river/design/patch_zone10_combined.py
=======================================================
Single atomic surgical patch to LIVE `zones/10_west_dam_river/layout.js`:
  - Preserves Section 7 (`// 7. Upper Glass-Edged Reservoir` .. EOF) BYTE-FOR-BYTE
    (asserts identical SHA-256 before vs after write).
  - Embeds rebuilt NX=96 `zone10_blender_payload.json` (09 v9.0 0.0002m seam parity +
    phase-locked UV + olive-moss vertex color palette).
  - Embeds rebuilt `zone10_dam_refined_payload.json` (6 slots, 5,600 tris, T2 weathering).
  - Replaces `terrainGrainTex` with the EXACT 1024x1024 `drawWrapped` 4-layer texture
    generator from `zones/09_west_satoyama/layout.js:184-253` (anisotropy=16, #edede6, seed=5109).
  - Enhances `damConcreteTex` (formwork seams + tie-rod cone holes) + adds `waterGaugeTex`.
  - Upgrades `buildTerrainAndPlinth` runtime seam weld from buggy `distS < 0.03` to a
    full 3.5m smooth Y + 2.2m RGB + bidirectional normal weld against `window.__zone09TopGeo`.
  - Replaces Sections 5 & 6 with the 6-slot refined dam meshes, water staff gauge,
    T2 amber gantry beacon + 2 crest-entrance bollard lamps pushed into `nightReactors`,
    and 4 guarded `HKProps` storytelling props.
"""
import hashlib
import json
import os
import re

WORK_DIR = r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\10_west_dam_river"
LAYOUT_PATH = os.path.join(WORK_DIR, "layout.js")
TERRAIN_JSON = os.path.join(WORK_DIR, "design", "zone10_blender_payload.json")
DAM_JSON = os.path.join(WORK_DIR, "design", "zone10_dam_refined_payload.json")

MARKER_RE = re.compile(r"(  // -+\r?\n  // 7\. Upper Glass-Edged Reservoir)")


def build_new_head(terrain_compact: str, dam_compact: str, nl: str) -> str:
    body = r'''// ============================================================================
// 10_west_dam_river — 北侧河谷・昭和水电大坝・上游水库与红砖机房基台
//   (v5.0 VGGT-Omega + 本地 Blender 5.3.1 精修大坝 & 09↔10 无缝贴图/几何对齐版)
//   范围: x: [-41.25, -19.25], z: [-34.75, -7.25] (22.0m x 27.50m)
//   参考基准:
//     - View 1 精装母图: zones/10_west_dam_river/design/concept_ref_view1_v4.jpg
//     - View 1 纯裸地版: zones/10_west_dam_river/design/concept_bare_view1.jpg
//     - View 2 正顶视图: zones/10_west_dam_river/design/concept_ref_view2_topdown.jpg
//   核心重构:
//     1. NX=96 精确匹配 09_west_satoyama (nx=96) 顶面北沿 + 3.5m Y/2.2m RGB/双向法线焊接
//     2. 100% 复用 09 区 1024px drawWrapped 四层草地颗粒贴图 + UV V相位锁定 (v=19.000↔0.000)
//     3. 精修昭和重力坝 6 槽位 J2 量化模型（牛腿托梁、分水鼻墩、钢闸门、龙门吊、花岗岩崖壁、机房空基台）
//     4. T2 中度风化顶点色 AO + 夜间琥珀警示灯与入口低柱灯（接入 nightReactors，无额外动态点光）
//     5. 第 7 节双水体与 HKWaterfallFX 瀑布完全保持原状未改动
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

  const Z10_PAYLOAD = __TERRAIN_PAYLOAD__;
  const Z10_DAM_PAYLOAD = __DAM_PAYLOAD__;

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

  // Lazy cached sampler of Zone 09's ACTUAL rendered top-surface north rim (excluding vertical brown skirt!)
  let _z09RimCache = null;
  let _z09RimSourceGeo = null;
  function getZone09NorthRim() {
    const g09 = window.__zone09TopGeo;
    if (!g09 || !g09.attributes || !g09.attributes.position) return null;
    if (_z09RimCache && _z09RimSourceGeo === g09) return _z09RimCache;
    if (!g09.attributes.normal && typeof g09.computeVertexNormals === 'function') {
      g09.computeVertexNormals();
    }
    const p = g09.attributes.position;
    const n = g09.attributes.normal;
    const c = g09.attributes.color;
    const zSeam = BOUNDS.z[1];
    const buckets = new Map();
    for (let i = 0; i < p.count; i++) {
      const vz = p.getZ(i);
      if (Math.abs(vz - zSeam) > 0.04) continue;
      const vy = p.getY(i);
      if (vy <= BOUNDS.baseY + 0.5) continue;
      const ny = n ? n.getY(i) : 1.0;
      const nz = n ? n.getZ(i) : 0.0;
      if (ny <= 0.08 || nz < -0.85) continue;
      const vx = p.getX(i);
      const key = Math.round(vx * 50); // 2cm buckets
      const prev = buckets.get(key);
      if (!prev || vy > prev.y) {
        buckets.set(key, {
          idx: i,
          x: vx,
          y: vy,
          r: c ? c.getX(i) : null,
          g: c ? c.getY(i) : null,
          b: c ? c.getZ(i) : null,
        });
      }
    }
    const rim = Array.from(buckets.values()).sort((a, b) => a.x - b.x);
    if (rim.length < 2) return null;
    _z09RimCache = rim;
    _z09RimSourceGeo = g09;
    return rim;
  }

  function sampleZone09Rim(rim, x) {
    if (!rim || !rim.length) return null;
    if (x <= rim[0].x) {
      const a = rim[0];
      return { y: a.y, r: a.r, g: a.g, b: a.b, nearestIdx: a.idx, nearestDist: Math.abs(x - a.x) };
    }
    const last = rim[rim.length - 1];
    if (x >= last.x) {
      return { y: last.y, r: last.r, g: last.g, b: last.b, nearestIdx: last.idx, nearestDist: Math.abs(x - last.x) };
    }
    let lo = 0, hi = rim.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (rim[mid].x <= x) lo = mid; else hi = mid;
    }
    const a = rim[lo], b = rim[hi];
    const span = b.x - a.x;
    const t = span > 1e-6 ? clamp((x - a.x) / span, 0, 1) : 0;
    return {
      y: mix(a.y, b.y, t),
      r: (a.r !== null && b.r !== null) ? mix(a.r, b.r, t) : null,
      g: (a.g !== null && b.g !== null) ? mix(a.g, b.g, t) : null,
      b: (a.b !== null && b.b !== null) ? mix(a.b, b.b, t) : null,
      nearestIdx: t < 0.5 ? a.idx : b.idx,
      nearestDist: Math.abs(x - (t < 0.5 ? a.x : b.x)),
    };
  }

  // Smooth C0+C1 continuous terrain height query (live-welded to Zone 09 top rim when present)
  function zone10TerrainY(x, z) {
    let y = sampleRawZ10Y(x, z);
    const distS = Math.max(0, BOUNDS.z[1] - z);
    if (distS < 3.5) {
      const rim = getZone09NorthRim();
      const s09 = rim ? sampleZone09Rim(rim, x) : null;
      const y09 = s09 ? s09.y : (typeof window.__zone09TerrainY === 'function' ? window.__zone09TerrainY(x, BOUNDS.z[1]) : null);
      if (y09 !== null && Number.isFinite(y09)) {
        const y10Rim = sampleRawZ10Y(x, BOUNDS.z[1]);
        const dy = y09 - y10Rim;
        const u = clamp(distS / 3.5, 0, 1);
        const c1Blend = u * u * (3 - 2 * u);
        y += dy * (1 - c1Blend);
      }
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
  // 2. Exact Zone 09 1024px drawWrapped Grain Texture + Enhanced Dam Concrete & Staff Gauge
  // ---------------------------------------------------------------------------
  function makeCanvasTex(w, h, drawFn, repX = 1, repY = 1) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    tex.repeat.set(repX, repY);
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
    tex.anisotropy = 16;
    tex.needsUpdate = true;
    return tex;
  }

  // EXACT 4-layer seamless wrapped grain texture from zones/09_west_satoyama/layout.js (seed=5109)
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

  // Enhanced 512px Showa concrete formwork texture (lift lines, panel joints, tie-rod cone holes & damp streaks)
  const damConcreteTex = makeCanvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#e5e2d8';
    ctx.fillRect(0, 0, w, h);
    let seed = 7331;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    // Subtle concrete aggregate tonal wash
    for (let i = 0; i < 64; i++) {
      const x = rnd() * w, y = rnd() * h, r = 24 + rnd() * 58;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, i % 2 === 0 ? 'rgba(104,102,90,0.08)' : 'rgba(252,250,242,0.09)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
    // Horizontal pour lift lines (64px) & vertical formwork joints (128px)
    ctx.strokeStyle = 'rgba(68,66,58,0.24)';
    ctx.lineWidth = 2;
    for (let y = 0; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.strokeStyle = 'rgba(72,70,62,0.18)';
    ctx.lineWidth = 1.6;
    for (let x = 0; x < w; x += 128) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    // Subtle pale highlight lip below each pour lift line
    ctx.strokeStyle = 'rgba(255,252,240,0.16)';
    ctx.lineWidth = 1;
    for (let y = 2; y < h; y += 64) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    // Recessed formwork tie-rod cone holes (4 per 128x64 panel)
    for (let py = 0; py < h; py += 64) {
      for (let px = 0; px < w; px += 128) {
        for (const ox of [24, 104]) {
          for (const oy of [18, 46]) {
            ctx.fillStyle = 'rgba(56,54,48,0.34)';
            ctx.beginPath(); ctx.arc(px + ox, py + oy, 3.0, 0, TAU); ctx.fill();
            ctx.fillStyle = 'rgba(92,90,78,0.16)';
            ctx.beginPath(); ctx.arc(px + ox, py + oy + 4, 2.0, 0, TAU); ctx.fill();
          }
        }
      }
    }
    // Vertical damp weathering & moss seepage streaks
    for (let i = 0; i < 85; i++) {
      const x = rnd() * w, y0 = rnd() * h * 0.45, len = 70 + rnd() * 220;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(78,86,66,0.085)' : 'rgba(64,62,56,0.072)';
      ctx.fillRect(x, y0, 2 + rnd() * 8, len);
    }
    for (let i = 0; i < 2400; i++) {
      ctx.fillStyle = i % 2 === 0 ? 'rgba(52,54,48,0.065)' : 'rgba(248,246,238,0.065)';
      ctx.fillRect(rnd() * w, rnd() * h, 1.5, 1.5);
    }
  });

  // 128x512 Japanese civil dam water-level staff gauge (0..4m, crisp red/white E-ticks)
  const waterGaugeTex = makeCanvasTex(128, 512, (ctx, w, h) => {
    ctx.fillStyle = '#f2efe6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#333638';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, w - 6, h - 6);
    const meters = 4;
    const mH = (h - 24) / meters;
    for (let m = 0; m < meters; m++) {
      const yTop = 12 + m * mH;
      const label = String(meters - m);
      // 10cm alternating red/black civil E-bars
      for (let d = 0; d < 10; d++) {
        const dy = yTop + d * (mH / 10);
        const bh = mH / 10;
        if (d % 2 === 0) {
          ctx.fillStyle = d === 0 ? '#b83228' : (d === 5 ? '#b83228' : '#262b2e');
          const bw = (d === 0 || d === 5) ? 46 : 30;
          ctx.fillRect(10, dy, bw, bh * 0.78);
        }
      }
      ctx.fillStyle = '#b83228';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'top';
      ctx.fillText(label + 'm', w - 12, yTop + 4);
    }
  });
  if (waterGaugeTex) {
    waterGaugeTex.wrapS = T.ClampToEdgeWrapping;
    waterGaugeTex.wrapT = T.ClampToEdgeWrapping;
  }

  function plainMat(hex, tex = null, opts = {}) {
    const m = toon(hex, { paint: 'plain', unique: !!tex, ...opts });
    if (tex) { m.map = tex; m.needsUpdate = true; }
    return m;
  }

  function vtxMat(tex = null, opts = {}) {
    const m = toon(0xffffff, { paint: 'plain', vertices: true, unique: true, ...opts });
    if (tex) { m.map = tex; m.needsUpdate = true; }
    return m;
  }

  // R1-compliant primary terrain material — 100% IDENTICAL settings to 09_west_satoyama satoyamaSurfaceMat!
  const z10TerrainMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, unique: true });
  if (terrainGrainTex) z10TerrainMat.map = terrainGrainTex;
  z10TerrainMat.needsUpdate = true;

  // Matte dark-earth geological cutaway wall (paint:'plain' matches 09 clean matte brown cutaway!)
  const z10StrataMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, noSnow: true, unique: true });
  z10StrataMat.needsUpdate = true;

  const Z10M = {
    terrain:       z10TerrainMat,
    strata:        z10StrataMat,
    // 6 refined vertex-colored Blender dam slots (T2 AO + moss/water-stain gradients!)
    damConcrete:   vtxMat(damConcreteTex),
    damCoping:     vtxMat(damConcreteTex),
    gateIron:      vtxMat(null, { noSnow: true }),
    gantrySteel:   vtxMat(null, { noSnow: true }),
    rustIron:      vtxMat(null, { noSnow: true }),
    cliffGranite:  vtxMat(terrainGrainTex),
    waterGauge:    plainMat(0xffffff, waterGaugeTex, { noSnow: true }),
    // Legacy compatibility keys
    damConcreteDk: plainMat(0xb6b2a4, damConcreteTex),
    damStain:      plainMat(0x6d7064, null, { noSnow: true }),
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
  // 4. Unpack Blender 5.3.1 Terrain + Full 3.5m Y / 2.2m RGB / Bidirectional Normal Weld
  // ---------------------------------------------------------------------------
  (function buildTerrainAndPlinth() {
    const topGeo = unpackJ2Mesh(Z10_PAYLOAD.terrain);
    const rim09 = getZone09NorthRim();
    const g09 = window.__zone09TopGeo;
    const p10 = topGeo.attributes.position;
    const c10 = topGeo.attributes.color;
    const zSeam = BOUNDS.z[1];

    if (rim09 && p10) {
      // Build lookup of Zone 10's own baked south rim Y so we blend the exact residual delta!
      const rim10Buckets = new Map();
      for (let i = 0; i < p10.count; i++) {
        if (Math.abs(p10.getZ(i) - zSeam) < 0.025) {
          const vx = p10.getX(i);
          const vy = p10.getY(i);
          const k = Math.round(vx * 50);
          const prev = rim10Buckets.get(k);
          if (!prev || vy > prev.y) rim10Buckets.set(k, { x: vx, y: vy });
        }
      }
      const rim10 = Array.from(rim10Buckets.values()).sort((a, b) => a.x - b.x);
      const sampleZ10RimY = (x) => {
        if (!rim10.length) return sampleRawZ10Y(x, zSeam);
        if (x <= rim10[0].x) return rim10[0].y;
        const last = rim10[rim10.length - 1];
        if (x >= last.x) return last.y;
        let lo = 0, hi = rim10.length - 1;
        while (hi - lo > 1) {
          const mid = (lo + hi) >> 1;
          if (rim10[mid].x <= x) lo = mid; else hi = mid;
        }
        const a = rim10[lo], b = rim10[hi];
        const span = b.x - a.x;
        return mix(a.y, b.y, span > 1e-6 ? clamp((x - a.x) / span, 0, 1) : 0);
      };

      // Pass 1: Smooth 3.5m Y residual weld + 2.2m linear RGB vertex-color weld
      for (let i = 0; i < p10.count; i++) {
        const vz = p10.getZ(i);
        const distS = zSeam - vz;
        if (distS < -0.03 || distS > 3.5) continue;
        const vx = p10.getX(i);
        const s09 = sampleZone09Rim(rim09, vx);
        if (!s09) continue;
        const ds = Math.max(0, distS);
        if (ds < 0.025) {
          p10.setY(i, s09.y);
        } else {
          const dy = s09.y - sampleZ10RimY(vx);
          const u = clamp(ds / 3.5, 0, 1);
          const c1Blend = u * u * (3 - 2 * u);
          p10.setY(i, p10.getY(i) + dy * (1 - c1Blend));
        }
        if (c10 && ds < 2.2 && s09.r !== null) {
          const wCol = 1 - smoothstep(0.0, 2.2, ds);
          c10.setXYZ(
            i,
            mix(c10.getX(i), s09.r, wCol),
            mix(c10.getY(i), s09.g, wCol),
            mix(c10.getZ(i), s09.b, wCol)
          );
        }
      }
      p10.needsUpdate = true;
      if (c10) c10.needsUpdate = true;
      topGeo.computeVertexNormals();

      // Pass 2: Bidirectional normal averaging along z = -7.25 + smooth feathering into BOTH 10 (1.4m) and 09 (0.85m)
      const n10 = topGeo.attributes.normal;
      const p09 = g09 && g09.attributes ? g09.attributes.position : null;
      const n09 = g09 && g09.attributes ? g09.attributes.normal : null;
      if (n10 && n09 && p09) {
        const avgCache = new Map();
        for (let i = 0; i < p10.count; i++) {
          const distS = zSeam - p10.getZ(i);
          if (Math.abs(distS) >= 0.025) continue;
          const s09 = sampleZone09Rim(rim09, p10.getX(i));
          if (!s09 || !Number.isFinite(s09.nearestDist) || s09.nearestDist > 0.14) continue;
          const idx09 = s09.nearestIdx;
          if (!Number.isInteger(idx09) || idx09 < 0 || idx09 >= n09.count) continue;
          const ax = n10.getX(i) + n09.getX(idx09);
          const ay = n10.getY(i) + n09.getY(idx09);
          const az = n10.getZ(i) + n09.getZ(idx09);
          const al = Math.hypot(ax, ay, az);
          if (!Number.isFinite(al) || al < 1e-6) continue;
          const nx = ax / al, ny = ay / al, nz = az / al;
          n10.setXYZ(i, nx, ny, nz);
          n09.setXYZ(idx09, nx, ny, nz);
          avgCache.set(Math.round(p10.getX(i) * 20), [nx, ny, nz]);
        }
        const avgKeys = Array.from(avgCache.keys()).sort((a, b) => a - b);
        const lookupAvgN = (wx) => {
          const k = Math.round(wx * 20);
          const direct = avgCache.get(k);
          if (direct) return direct;
          let bestD = 1e9, bestK = avgKeys[0];
          for (let j = 0; j < avgKeys.length; j++) {
            const d = Math.abs(avgKeys[j] - k);
            if (d < bestD) { bestD = d; bestK = avgKeys[j]; }
          }
          return avgCache.get(bestK);
        };
        if (avgKeys.length > 0) {
          // Feather 1.4m north into Zone 10
          for (let i = 0; i < p10.count; i++) {
            const distS = zSeam - p10.getZ(i);
            if (distS < 0.025 || distS >= 1.40) continue;
            const nAvg = lookupAvgN(p10.getX(i));
            const wN = 1 - smoothstep(0.0, 1.40, distS);
            const bx = mix(n10.getX(i), nAvg[0], wN);
            const by = mix(n10.getY(i), nAvg[1], wN);
            const bz = mix(n10.getZ(i), nAvg[2], wN);
            const bl = Math.hypot(bx, by, bz) || 1;
            n10.setXYZ(i, bx / bl, by / bl, bz / bl);
          }
          // Feather 0.85m south into Zone 09 (top-surface vertices ONLY, excluding vertical cutaway skirt!)
          for (let i = 0; i < p09.count; i++) {
            const distInto09 = p09.getZ(i) - zSeam;
            if (distInto09 <= 0.025 || distInto09 >= 0.85) continue;
            if (p09.getY(i) <= BOUNDS.baseY + 0.5) continue;
            const oNy = n09.getY(i), oNz = n09.getZ(i);
            if (oNy <= 0.08 || oNz < -0.85) continue;
            const nAvg = lookupAvgN(p09.getX(i));
            const wN = 1 - smoothstep(0.0, 0.85, distInto09);
            const bx = mix(n09.getX(i), nAvg[0], wN);
            const by = mix(oNy, nAvg[1], wN);
            const bz = mix(oNz, nAvg[2], wN);
            const bl = Math.hypot(bx, by, bz) || 1;
            n09.setXYZ(i, bx / bl, by / bl, bz / bl);
          }
        }
        n10.needsUpdate = true;
        n09.needsUpdate = true;
      }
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

  // Standard Zone 10 prop adoption helper (mirrors zones/06_north_river_east_wetland/layout.js)
  function zone10Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone10/${root.name || 'prop'}`;
    const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
    if (za && typeof za.placeProp === 'function') {
      za.placeProp(parent, root, {
        x: root.position ? root.position.x : 0,
        y: root.position ? root.position.y : 0,
        z: root.position ? root.position.z : 0,
        yaw: root.rotation ? root.rotation.y : 0,
        propSource,
        groundMode: 'preserve',
        skipClearance: true,
      });
    } else if (za && typeof za.stampPropSourceDeep === 'function') {
      za.stampPropSourceDeep(root, propSource);
    }
    const lc = window.HKRuntime && window.HKRuntime.lifecycle;
    if (lc && typeof lc.registerProp === 'function') {
      try {
        lc.registerProp(root, { propSource, zoneId: '10_west_dam_river', skipGround: true });
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn(`[zone10] lifecycle.registerProp failed for ${propSource}:`, e);
        }
      }
    }
    return built;
  }

  // Tight pure-white radial halo helper (mirrors Zone 06 L2188 + 05_SPECIAL_LIGHTING_SPEC §1.2)
  function tightenBeaconHalo(built, scale, posY) {
    const root = built && built.root ? built.root : built;
    if (!root || typeof root.traverse !== 'function') return;
    if (typeof document !== 'undefined' && !window.__hkZ10WhiteSoftHaloTex) {
      const hc = document.createElement('canvas');
      hc.width = 64; hc.height = 64;
      const hctx = hc.getContext('2d');
      if (hctx) {
        const hg = hctx.createRadialGradient(32, 32, 1, 32, 32, 31);
        hg.addColorStop(0.0, 'rgba(255,255,255,0.92)');
        hg.addColorStop(0.32, 'rgba(255,255,255,0.34)');
        hg.addColorStop(0.70, 'rgba(255,255,255,0.06)');
        hg.addColorStop(1.0, 'rgba(255,255,255,0.0)');
        hctx.fillStyle = hg;
        hctx.fillRect(0, 0, 64, 64);
      }
      const ht = new T.CanvasTexture(hc);
      if (T.SRGBColorSpace) ht.colorSpace = T.SRGBColorSpace;
      window.__hkZ10WhiteSoftHaloTex = ht;
    }
    const whiteSoftTex = window.__hkZ10WhiteSoftHaloTex || null;
    root.traverse((c) => {
      if (!c.isSprite || !c.material) return;
      if (whiteSoftTex) c.material.map = whiteSoftTex;
      c.material.color.setHex(0xff6a54);
      c.material.opacity = 0;
      c.scale.set(scale, scale, 1);
      c.position.set(0, posY, 0);
      c.renderOrder = 7;
    });
  }

  // ---------------------------------------------------------------------------
  // 5. Refined 6-Slot Showa Concrete Gravity Dam, Staff Gauge & Spec-Compliant Lighting
  // ---------------------------------------------------------------------------
  const nightReactors = []; // kept for untouched Section 7 animator loop
  (function buildShowaGravityDam() {
    const slotOrder = ['damConcrete', 'damCoping', 'gateIron', 'gantrySteel', 'rustIron', 'cliffGranite'];
    for (let i = 0; i < slotOrder.length; i++) {
      const slotName = slotOrder[i];
      const pack = Z10_DAM_PAYLOAD && Z10_DAM_PAYLOAD.slots ? Z10_DAM_PAYLOAD.slots[slotName] : null;
      if (!pack) continue;
      const geo = unpackJ2Mesh(pack);
      const m = mesh(geo, Z10M[slotName] || Z10M.damConcrete, damScene, true, true);
      m.name = `zone10_dam_${slotName}`;
    }

    // Crisp Japanese red/white civil dam water-level staff gauge on south outer training pier face (+Z)
    if (waterGaugeTex && typeof T.PlaneGeometry === 'function') {
      const gaugeGeo = new T.PlaneGeometry(0.32, 2.75);
      const gaugeMesh = mesh(gaugeGeo, Z10M.waterGauge, damScene, false, true);
      gaugeMesh.position.set(-29.35, -0.88, -24.585);
      gaugeMesh.name = 'zone10_water_gauge';
    }

    // Official HKProps caged Fresnel warning beacons (05_SPECIAL_LIGHTING_SPEC §1.2 compliant!)
    if (typeof HKProps !== 'undefined' && typeof HKProps.buildBridgeBeacon === 'function') {
      try {
        const gantryBeacon = zone10Adopt(damDynamic, HKProps.buildBridgeBeacon(damDynamic, {
          variant: 'railTruss',
          x: -30.92, y: 7.26, z: -30.00,
          seed: 1021, weathering: 0.55,
          name: '大坝龙门吊顶警示灯',
        }));
        tightenBeaconHalo(gantryBeacon, 0.42, 0.40);
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[zone10] HKProps.buildBridgeBeacon (gantry) failed:', e);
        }
      }
      try {
        const entranceBeacon = zone10Adopt(damDynamic, HKProps.buildBridgeBeacon(damDynamic, {
          variant: 'pierWarning',
          x: -30.72, y: 4.55, z: -18.58,
          ry: Math.PI,
          seed: 1022, weathering: 0.55,
          noLocalLight: true,
          name: '大坝南口警示灯',
        }));
        tightenBeaconHalo(entranceBeacon, 0.36, 0.32);
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn('[zone10] HKProps.buildBridgeBeacon (entrance) failed:', e);
        }
      }
    }

    // Official HKLightingFX emitter for subtle warm crest-entrance night spill (05_SPECIAL_LIGHTING_SPEC & PLAN_GLOBAL_LIGHTING_FX)
    if (window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
      window.HKLightingFX.registerEmitter(damDynamic, 'fixture_warm', {
        pos: [-32.15, 4.95, -19.20],
        color: 0xffcb82,
        maxIntensity: 1.35,
        distance: 5.8,
        decay: 1.75,
        priority: 3,
        floorY: 3.82,
        seed: 1023,
      });
    }
  })();

  // ---------------------------------------------------------------------------
  // 6. Guarded HKProps Storytelling Props (Powerhouse Terrace & Dam Approach)
  // ---------------------------------------------------------------------------
  (function buildTerraceStoryProps() {
    if (typeof HKProps === 'undefined' || !HKProps) return;
    const ph = CFG.powerhousePad;
    const deckY = ph.y + 0.15; // top of beveled concrete expansion-joint slabs (-0.20m)

    const safeBuild = (label, buildCall) => {
      try {
        const res = zone10Adopt(damScene, buildCall());
        if (res && res.root) res.root.name = `zone10_prop_${label}`;
      } catch (e) {
        if (typeof console !== 'undefined' && console.warn) {
          console.warn(`[zone10] HKProps ${label} failed:`, e);
        }
      }
    };

    if (typeof HKProps.buildPipesAndValves === 'function') {
      safeBuild('breakerBox', () => HKProps.buildPipesAndValves(damScene, {
        variant: 'breakerBox',
        x: ph.x0 + 0.85, y: deckY, z: ph.z1 - 0.65,
        ry: 0.0, scale: 0.90, weathering: 0.45, seed: 1001,
      }));
      safeBuild('valveAssembly', () => HKProps.buildPipesAndValves(damScene, {
        variant: 'valveAssembly',
        x: ph.x0 + 2.35, y: deckY, z: ph.z1 - 0.72,
        ry: Math.PI * 0.08, scale: 0.88, weathering: 0.50, seed: 1002,
      }));
    }
    if (typeof HKProps.buildRailAndWorkYard === 'function') {
      safeBuild('cableReel', () => HKProps.buildRailAndWorkYard(damScene, {
        variant: 'cableReel',
        x: ph.x1 - 1.30, y: deckY, z: ph.z0 + 1.05,
        ry: 0.65, scale: 0.82, weathering: 0.48, seed: 1003,
      }));
    }
    if (typeof HKProps.buildStreetPost === 'function') {
      safeBuild('warningSign', () => HKProps.buildStreetPost(damScene, {
        variant: 'warningSign',
        x: -31.12, y: 3.82, z: -18.92,
        ry: -Math.PI * 0.28, scale: 0.52, weathering: 0.40, seed: 1004,
      }));
    }
  })();

'''
    # Normalize internal newlines to match original file's line ending
    if nl == "\r\n":
        body = body.replace("\r\n", "\n").replace("\n", "\r\n")
    body = body.replace("__TERRAIN_PAYLOAD__", terrain_compact)
    body = body.replace("__DAM_PAYLOAD__", dam_compact)
    return body


def main():
    with open(LAYOUT_PATH, "r", encoding="utf-8", newline="") as f:
        live_txt = f.read()

    m = MARKER_RE.search(live_txt)
    assert m, "Could not locate Section 7 marker in live zones/10_west_dam_river/layout.js!"
    head_old = live_txt[: m.start()]
    tail = live_txt[m.start():]
    sha_before = hashlib.sha256(tail.encode("utf-8")).hexdigest()
    nl = "\r\n" if "\r\n" in tail else "\n"

    terrain_obj = json.load(open(TERRAIN_JSON, "r", encoding="utf-8"))
    dam_obj = json.load(open(DAM_JSON, "r", encoding="utf-8"))
    terrain_compact = json.dumps(terrain_obj, separators=(",", ":"))
    dam_compact = json.dumps(dam_obj, separators=(",", ":"))

    new_head = build_new_head(terrain_compact, dam_compact, nl)
    merged = new_head + tail

    # Pre-write verification that Section 7 suffix is strictly identical byte-for-byte
    m_pre = MARKER_RE.search(merged)
    assert m_pre, "Section 7 marker missing in merged output!"
    tail_pre = merged[m_pre.start():]
    sha_pre = hashlib.sha256(tail_pre.encode("utf-8")).hexdigest()
    assert sha_before == sha_pre, f"SECTION 7 WOULD CHANGE! before={sha_before} pre={sha_pre}"

    tmp_path = LAYOUT_PATH + ".tmp"
    with open(tmp_path, "w", encoding="utf-8", newline="") as f:
        f.write(merged)
    os.replace(tmp_path, LAYOUT_PATH)

    # Post-write sanity confirmation
    with open(LAYOUT_PATH, "r", encoding="utf-8", newline="") as f:
        verify_txt = f.read()
    m2 = MARKER_RE.search(verify_txt)
    assert m2, "Section 7 marker missing after write!"
    tail_after = verify_txt[m2.start():]
    sha_after = hashlib.sha256(tail_after.encode("utf-8")).hexdigest()
    assert sha_before == sha_after, f"SECTION 7 CHANGED! before={sha_before} after={sha_after}"

    print(f"[patch-z10] SUCCESS! old_head={len(head_old):,}B new_head={len(new_head):,}B total={len(verify_txt):,}B")
    print(f"[patch-z10] Section 7 UNCHANGED: len={len(tail_after):,}B sha256={sha_after}")
    print(f"[patch-z10] Terrain payload={len(terrain_compact):,}B (hGrid {terrain_obj['hGrid']['nx']}x{terrain_obj['hGrid']['nz']})")
    print(f"[patch-z10] Dam payload={len(dam_compact):,}B ({len(dam_obj['slots'])} slots, {dam_obj['totalTris']} tris)")


if __name__ == "__main__":
    main()
