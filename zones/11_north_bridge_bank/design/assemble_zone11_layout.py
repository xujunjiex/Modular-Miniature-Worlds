"""
zones/11_north_bridge_bank/design/assemble_zone11_layout.py
===========================================================
Generates `zones/11_north_bridge_bank/layout.js` embedding `zone11_blender_payload.json`
inside a strict IIFE with zero core edits and seamless `06_north_river_east_wetland`
river/slider coupling.
"""
import json
from pathlib import Path

WORK = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\design")
OUT_JS = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean\zones\11_north_bridge_bank\layout.js")

payload_str = (WORK / "zone11_blender_payload.json").read_text(encoding="utf-8").strip()

TEMPLATE = r"""// =============================================================================
// 11_north_bridge_bank/layout.js — 跨河大桥北岸 · DA2 标定 3D 地形预览 (Stage 4)
//   - Route A: DepthAnythingV2 16-bit + 80,733 Zone 06 GT pixel linear RANSAC
//              + Exact Orthographic Ray Backprojection + View 2 Nadir Albedo Fill
//   - Zero smoothstep fake hills, zero global min/max stretching
//   - Seamless HKWaterSystem continuation synced to #waterLevelSlider
// =============================================================================
(() => {
  'use strict';

  const _T = (typeof T !== 'undefined' && T) || window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const _world = (typeof world !== 'undefined' && world) || window.world || (typeof scene !== 'undefined' ? scene : null);
  if (!_T || !_world) return;

  const BOUNDS = { x: [-19.25, 35.50], z: [-58.75, -34.75], baseY: -4.75, streetY: 0.055, waterY: -2.15 };
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;

  function decodeBase64Bytes(b64) {
    if (typeof atob === 'function') {
      const bin = atob(b64);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
      return out;
    }
    return new Uint8Array(Buffer.from(b64, 'base64'));
  }

  function srgbByteToLinear(u) {
    const c = u / 255;
    return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  }

  const Z11_PAYLOAD = __Z11_PAYLOAD__;

  // Quantized height grid decoder for floor queries & bed-fitted water curtains
  const HG = Z11_PAYLOAD.hGrid;
  const _hBytes = decodeBase64Bytes(HG.b64);
  const _hView = new DataView(_hBytes.buffer, _hBytes.byteOffset, _hBytes.byteLength);
  const _hArr = new Float32Array((HG.nx + 1) * (HG.nz + 1));
  for (let i = 0; i < _hArr.length; i++) {
    _hArr[i] = HG.hMin + (_hView.getUint16(i * 2, true) / 65535) * (HG.hMax - HG.hMin);
  }

  function zone11TerrainY(x, z) {
    const fx = clamp((x - BOUNDS.x[0]) / (BOUNDS.x[1] - BOUNDS.x[0]), 0, 1) * HG.nx;
    const fz = clamp((z - BOUNDS.z[0]) / (BOUNDS.z[1] - BOUNDS.z[0]), 0, 1) * HG.nz;
    const ix0 = Math.min(HG.nx - 1, Math.floor(fx));
    const iz0 = Math.min(HG.nz - 1, Math.floor(fz));
    const tx = fx - ix0, tz = fz - iz0;
    const stride = HG.nx + 1;
    const r0 = iz0 * stride + ix0, r1 = (iz0 + 1) * stride + ix0;
    return mix(mix(_hArr[r0], _hArr[r0 + 1], tx), mix(_hArr[r1], _hArr[r1 + 1], tx), tz);
  }
  window.__zone11TerrainY = zone11TerrainY;

  const z11Scene = (typeof group === 'function')
    ? group(_world, 0, 0, 0, '11区跨河大桥北岸标定3D地形')
    : (() => { const g = new _T.Group(); g.name = '11区跨河大桥北岸标定3D地形'; _world.add(g); return g; })();
  if (typeof staticRoots !== 'undefined' && Array.isArray(staticRoots)) staticRoots.push(z11Scene);

  const z11Dynamic = (typeof group === 'function')
    ? group(_world, 0, 0, 0, '11区北延动态水体')
    : (() => { const g = new _T.Group(); g.name = '11区北延动态水体'; _world.add(g); return g; })();
  z11Dynamic.userData.dynamic = true;
  z11Dynamic.userData.noBatch = true;

  // Register bounds & floor height on HikarizakaZoneAPI
  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerWalkBounds === 'function') {
      window.HikarizakaZoneAPI.registerWalkBounds({ x: BOUNDS.x, z: BOUNDS.z });
    }
    if (typeof window.HikarizakaZoneAPI.registerFloorHeight === 'function') {
      window.HikarizakaZoneAPI.registerFloorHeight({ x: BOUNDS.x, z: BOUNDS.z }, zone11TerrainY);
    }
  }

  // Exact same seamless wrapped 1024x1024 grain texture as 09/06 for cohesive surface finish
  function makeCanvasTex(w, h, drawFn) {
    if (typeof document === 'undefined' || !document.createElement) return null;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    if (ctx) drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.wrapS = T.RepeatWrapping;
    tex.wrapT = T.RepeatWrapping;
    if (T.SRGBColorSpace) tex.colorSpace = T.SRGBColorSpace;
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
      const x = rnd() * w, y = rnd() * h, r = 34 + rnd() * 72;
      const dark = i % 2 === 0;
      const col0 = dark ? 'rgba(62,74,48,0.068)' : 'rgba(252,250,238,0.082)';
      drawWrapped(x, y, r + 2, (px, py) => {
        const g = ctx.createRadialGradient(px, py, 2, px, py, r);
        g.addColorStop(0, col0);
        g.addColorStop(1, dark ? 'rgba(62,74,48,0)' : 'rgba(252,250,238,0)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
      });
    }
    ctx.lineCap = 'round';
    for (let i = 0; i < 1650; i++) {
      const x = rnd() * w, y = rnd() * h, len = 5 + rnd() * 11;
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
      const x = rnd() * w, y = rnd() * h, r = 0.65 + rnd() * 1.45;
      const tone = rnd();
      const col = tone < 0.48 ? 'rgba(64,54,42,0.17)' : (tone < 0.78 ? 'rgba(118,108,88,0.14)' : 'rgba(252,248,236,0.17)');
      drawWrapped(x, y, r + 1.5, (px, py) => {
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(px, py, r, 0, TAU); ctx.fill();
      });
    }
  });

  // R1-compliant primary terrain material & matte geological cutaway wall
  const z11TerrainMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, unique: true });
  if (terrainGrainTex) z11TerrainMat.map = terrainGrainTex;
  z11TerrainMat.needsUpdate = true;

  const z11StrataMat = toon(0xffffff, { paint: 'plain', vertices: true, side: T.DoubleSide, noSnow: true, unique: true });
  z11StrataMat.needsUpdate = true;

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

  // Mount Terrain + Cutaway Walls + Standard Base Plinth
  const topGeo = unpackJ2Mesh(Z11_PAYLOAD.terrain);
  window.__zone11TopGeo = topGeo;
  const topMesh = mesh(topGeo, z11TerrainMat, z11Scene, true, true);
  topMesh.name = 'zone11_da2_terrain';

  const strataGeo = unpackJ2Mesh(Z11_PAYLOAD.strata);
  const strataMesh = mesh(strataGeo, z11StrataMat, z11Scene, true, true);
  strataMesh.name = 'zone11_strata_walls';

  const cx = (BOUNDS.x[0] + BOUNDS.x[1]) * 0.5;
  const cz = (BOUNDS.z[0] + BOUNDS.z[1]) * 0.5;
  const plinth = box(z11Scene, M.base, cx, -4.575, cz, BOUNDS.x[1] - BOUNDS.x[0], 0.35, BOUNDS.z[1] - BOUNDS.z[0]);
  plinth.name = 'zone11_base_plinth';

  // Seamless HKWaterSystem river continuation synced to Zone 06 & #waterLevelSlider
  (function buildSeamlessRiver() {
    const z6 = window.__hkZone06River || null;
    const rs = z6 && z6.riverShared ? z6.riverShared : null;
    const sliderEl = (typeof document !== 'undefined') ? document.getElementById('waterLevelSlider') : null;
    let curWY = (typeof window.__hkRiverWaterY === 'number' && Number.isFinite(window.__hkRiverWaterY))
      ? window.__hkRiverWaterY
      : ((window.WorldState && typeof window.WorldState.waterY === 'number') ? window.WorldState.waterY : BOUNDS.waterY);

    const riverTopMat = (rs && rs.riverTopMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterMaterial === 'function')
      ? window.HKWaterSystem.createWaterMaterial('river', { flowVec: [0.42, 0.0] })
      : new T.MeshBasicMaterial({ color: 0x3b8ea5, transparent: true, opacity: 0.76 }));

    const riverSideMat = (rs && rs.riverSideMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterSectionMaterial === 'function')
      ? window.HKWaterSystem.createWaterSectionMaterial('river', { topY: curWY, bottomY: -4.4 })
      : new T.MeshBasicMaterial({ color: 0x358299, transparent: true, opacity: 0.42, side: T.DoubleSide }));

    // Hide Zone 06's internal north glass divider wall so water flows cleanly across z = -34.75!
    const rootSc = window.scene || _world;
    if (rootSc && typeof rootSc.getObjectByName === 'function') {
      const wn = rootSc.getObjectByName('zone06_river_section_north');
      if (wn) wn.visible = false;
    }

    const wW = (BOUNDS.x[1] - BOUNDS.x[0]) - 0.04;
    const wD = (BOUNDS.z[1] - BOUNDS.z[0]) + 0.04;
    const wPlane = mesh(new T.PlaneGeometry(wW, wD, 16, 12), riverTopMat, z11Dynamic, false, true);
    wPlane.name = 'zone11_river_water';
    wPlane.rotation.x = -Math.PI * 0.5;
    wPlane.position.set(cx, curWY, cz + 0.01);
    wPlane.renderOrder = 2;
    wPlane.userData.__hkWater = true;
    if (window.HKWaterSystem && typeof window.HKWaterSystem.registerExternalWater === 'function') {
      window.HKWaterSystem.registerExternalWater(riverTopMat, wPlane);
    }

    // Bed-fitted outer north glass water curtain strictly where bed < waterY
    function buildNorthCurtain(topY) {
      const segs = 120;
      const pos = new Float32Array((segs + 1) * 2 * 3);
      const uv = new Float32Array((segs + 1) * 2 * 2);
      const idx = [];
      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        const wx = BOUNDS.x[0] + 0.02 + (BOUNDS.x[1] - BOUNDS.x[0] - 0.04) * u;
        const bed = zone11TerrainY(wx, BOUNDS.z[0] + 0.02);
        const yTop = Math.max(bed, topY);
        const yBot = Math.min(yTop, Math.max(-4.38, bed - 0.03));
        const p = i * 6;
        pos[p] = wx; pos[p + 1] = yTop; pos[p + 2] = BOUNDS.z[0] + 0.02;
        pos[p + 3] = wx; pos[p + 4] = yBot; pos[p + 5] = BOUNDS.z[0] + 0.02;
        const q = i * 4;
        uv[q] = u; uv[q + 1] = 1; uv[q + 2] = u; uv[q + 3] = 0;
        if (i < segs) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          idx.push(a, b, c, b, d, c);
        }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('uv', new T.BufferAttribute(uv, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      return g;
    }

    const nCurtain = mesh(buildNorthCurtain(curWY), riverSideMat, z11Dynamic, false, false);
    nCurtain.name = 'zone11_river_section_north';

    if (sliderEl && typeof sliderEl.addEventListener === 'function') {
      sliderEl.addEventListener('input', () => {
        const v = Number(sliderEl.value);
        if (!Number.isFinite(v)) return;
        curWY = v;
        wPlane.position.y = curWY;
        nCurtain.geometry.dispose();
        nCurtain.geometry = buildNorthCurtain(curWY);
        if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
      });
    }
  })();
})();
"""

OUT_JS.write_text(TEMPLATE.replace("__Z11_PAYLOAD__", payload_str), encoding="utf-8")
print(f"[assemble-z11] Wrote {OUT_JS} ({OUT_JS.stat().st_size:,} bytes)")
