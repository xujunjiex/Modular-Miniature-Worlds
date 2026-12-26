// [SOURCE_SLICE L14702..L16419]
// ============================================================================
// 西侧里山神社ひかり稲荷 — clean static overview module (Batch 2)
//   - strict IIFE, zero top-level global pollution (only explicit window.* bridges
//     consumed by wildlife_engine.js / render_loop.js / 06_north_river_east_wetland)
//   - Zone-05 architectural shell boxes 100% owned here (core collider_registry
//     keeps ZERO Zone-05 boxes)
//   - every HKProps asset adopted through HKRuntime.zoneAssembly.placeProp
//   - ZERO dynamic rigid bodies / FP hooks / legacy pickups
// ============================================================================
(() => {
  'use strict';

  // [Batch 3] Open-passage volumes migrated out of core/overview/collider_registry.js
  if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerOpenPassage === 'function') {
    [
      { x0: -7.75, x1: -6.55, y0: -3.95, y1: -1.55, z0: 15.72, z1: 16.88 },  // 地铁车厢门洞
      { x0: -13.98, x1: -12.64, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
      { x0: -10.20, x1: -8.86, y0: -3.95, y1: -1.55, z0: 14.85, z1: 17.65 },
    ].forEach((b) => window.HikarizakaZoneAPI.registerOpenPassage(b));
  }

  const westScene = group(world, 0, 0, 0, '西侧里山神社ひかり稲荷');
  staticRoots.push(westScene);
  const westDynamic = group(world, 0, 0, 0, '西侧动态与生态');
  westDynamic.userData.dynamic = true;
  westDynamic.userData.noBatch = true;
  const westAnim = { pinwheel: null, pinwheelBoost: 0, swayProps: [], bellGroup: null, bellSwing: 0, ginkgoLeaves: [], fireflies: [], subFish: [] };
  window.__westAnim = westAnim;

  // ---------------------------------------------------------------------------
  // Zone-05 Architectural Shell Static Boxes — migrated verbatim out of
  // core/overview/collider_registry.js (core keeps ZERO Zone-05 boxes).
  // All HKProps assets carry their own multi-primitive colliders; no coarse
  // duplicate boxes are registered for them.
  // ---------------------------------------------------------------------------
  const ZONE05_SHELL_BOXES = [
    // 防空洞混凝土墙 / 倒塌防爆门 / 掩埋地铁残壁 / 倾斜站台立柱
    { id: 'zone05_bunker_south_wall',        x0: -19.25, x1:  -7.25, y0: -4.30, y1: -1.30, z0:  1.05, z1:  1.45 },
    { id: 'zone05_bunker_north_partition',   x0:  -8.58, x1:  -8.12, y0: -4.30, y1: -1.40, z0: -7.25, z1: -5.10 },
    { id: 'zone05_bunker_south_partition',   x0:  -8.58, x1:  -8.12, y0: -4.30, y1: -1.40, z0: -2.35, z1:  1.25 },
    { id: 'zone05_bunker_fallen_blast_door', x0:  -9.45, x1:  -8.55, y0: -4.30, y1: -2.60, z0: -6.30, z1: -5.25 },
    { id: 'zone05_buried_subway_wall',       x0: -19.25, x1: -14.50, y0: -4.30, y1: -1.20, z0:  7.75, z1: 12.60 },
    { id: 'zone05_tilted_subway_column',     x0:  -9.75, x1:  -9.05, y0: -3.40, y1: -1.10, z0: 14.05, z1: 14.65 },
    // 南段嵌山石垣墙
    { id: 'zone05_south_retaining_wall',     x0: -10.48, x1:  -9.55, y0:  0.05, y1:  1.92, z0: 11.25, z1: 14.15 },
    // 西延第 2 节复古地铁车厢精准分段碰撞（留出南北 4 扇敞开车门洞口与东端贯通门洞）
    { id: 'zone05_subcar2_north_1',          x0: -15.30, x1: -13.98, y0: -4.10, y1: -1.48, z0: 15.10, z1: 15.32 },
    { id: 'zone05_subcar2_north_2',          x0: -12.64, x1: -10.20, y0: -4.10, y1: -1.48, z0: 15.10, z1: 15.32 },
    { id: 'zone05_subcar2_north_3',          x0:  -8.86, x1:  -7.55, y0: -4.10, y1: -1.48, z0: 15.10, z1: 15.32 },
    { id: 'zone05_subcar2_south_1',          x0: -15.30, x1: -13.98, y0: -4.10, y1: -1.48, z0: 17.28, z1: 17.50 },
    { id: 'zone05_subcar2_south_2',          x0: -12.64, x1: -10.20, y0: -4.10, y1: -1.48, z0: 17.28, z1: 17.50 },
    { id: 'zone05_subcar2_south_3',          x0:  -8.86, x1:  -7.55, y0: -4.10, y1: -1.48, z0: 17.28, z1: 17.50 },
    { id: 'zone05_subcar2_east_1',           x0:  -7.65, x1:  -7.45, y0: -4.10, y1: -1.48, z0: 15.10, z1: 15.72 },
    { id: 'zone05_subcar2_east_2',           x0:  -7.65, x1:  -7.45, y0: -4.10, y1: -1.48, z0: 16.88, z1: 17.50 },
    { id: 'zone05_subcar2_west_end',         x0: -15.35, x1: -14.90, y0: -4.10, y1: -1.48, z0: 15.10, z1: 17.50 },
    // 地下站台西端塌方泥石 / 隧道顶板支护 / 南剖面防坠实心腔体（zone 自管，避免 core 硬编码）
    // 西侧车头半埋塌方地下泥石实心腔体
    { id: 'zone05_bunker_collapse_soil',     x0: -16.20, x1: -10.15, y0: -3.90, y1: -1.15, z0:  7.85, z1: 14.65 },
    { id: 'zone05_platform_edge_rubble',     x0: -10.65, x1:  -9.85, y0: -3.55, y1: -2.75, z0:  8.85, z1: 14.45 },
    { id: 'zone05_landslide_buried_cavity',  x0: -19.25, x1: -14.85, y0: -4.40, y1: -1.15, z0: 14.40, z1: 18.05 },
    { id: 'zone05_east_lintel_base',         x0: -12.60, x1:  -9.60, y0: -1.65, y1: -0.20, z0: 13.65, z1: 15.12 },
    { id: 'zone05_east_broken_lintel',       x0: -10.30, x1:  -9.45, y0: -1.60, y1: -0.35, z0: 15.05, z1: 17.85 },
    // 地铁南侧剖面隐形安全防坠栏
    { id: 'zone05_south_cutaway_guard',      x0: -14.85, x1:  -9.80, y0: -4.40, y1: -1.10, z0: 17.42, z1: 18.15 },
  ];

  function zone05RegisterShellBox(boxDef) {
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
  for (let bi = 0; bi < ZONE05_SHELL_BOXES.length; bi++) zone05RegisterShellBox(ZONE05_SHELL_BOXES[bi]);

  function zone05Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone05/${root.name || 'prop'}`;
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

  function zone05RegisterColliderRoot(root, propSource) {
    if (!root) return root;
    if (window.HKProps && typeof window.HKProps.tagPropSource === 'function') window.HKProps.tagPropSource(root, propSource);
    if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
      window.HKRuntime.lifecycle.registerProp(root, { propSource, skipWorldInteract: true });
    }
    return root;
  }

  function zone05ClickTarget(id, spec) {
    const hi = window.HKOverviewInteract;
    if (hi && typeof hi.registerClickTarget === 'function') hi.registerClickTarget(id, spec);
  }

(function buildWestHighCraft() {

function toonTex(hex, tex, paint = 'plain', noSnow = false) {
  const m = toon(hex, { paint, noSnow });
  if (tex) { m.map = tex; m.needsUpdate = true; }
  return m;
}
function makeWeatheredWoodTex(baseHex, grainHex, stainHex) {
  return imageTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = baseHex; ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 16; i++) {
      ctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.05)';
      ctx.fillRect(i * 16, 0, 14, h);
      ctx.fillStyle = grainHex; ctx.fillRect(i * 16 + 14, 0, 2, h);
    }
    for (let i = 0; i < 42; i++) { ctx.fillStyle = stainHex; ctx.fillRect((i * 53) % w, (i * 37) % h, 2 + (i % 5), 24 + (i % 48)); }
  });
}
function makeBrickWallTex() {
  return imageTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4e3f38'; ctx.fillRect(0, 0, w, h);
    const cols = ['#8c4d3c', '#7c4335', '#965845', '#6e3d31', '#84503f'];
    for (let row = 0; row < 16; row++) {
      const y = row * 16, off = (row % 2) * 16;
      for (let col = -1; col < 9; col++) {
        ctx.fillStyle = cols[(row * 5 + col * 3 + 17) % cols.length];
        ctx.fillRect(col * 32 + off + 2, y + 2, 28, 12);
      }
    }
    ctx.fillStyle = 'rgba(42, 58, 46, 0.34)';
    for (let i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc((i * 71) % w, (i * 47) % h, 14 + (i % 18), 0, TAU); ctx.fill(); }
  });
}
function makeVermilionTex() {
  return imageTexture(128, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, '#c84b31'); g.addColorStop(0.65, '#b23d28'); g.addColorStop(1, '#684738');
    ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(165, 148, 125, 0.32)';
    for (let i = 0; i < 24; i++) ctx.fillRect((i * 29) % w, (i * 41) % h, 6 + (i % 12), 14 + (i % 26));
    ctx.fillStyle = 'rgba(65, 96, 52, 0.45)'; ctx.fillRect(0, h * 0.80, w, h * 0.20);
  });
}
function makeTileRoofTex() {
  return imageTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#475056'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 20) for (let x = 0; x < w; x += 24) {
      ctx.fillStyle = ((x + y) % 48 === 0) ? '#556066' : '#3d464b'; ctx.fillRect(x + 1, y + 1, 22, 17);
    }
    ctx.fillStyle = 'rgba(110, 138, 68, 0.38)';
    for (let i = 0; i < 28; i++) { ctx.beginPath(); ctx.arc((i * 61) % w, (i * 43) % h, 8 + (i % 14), 0, TAU); ctx.fill(); }
  });
}
function makeSubwayTileTex() {
  return imageTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#8b9088'; ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#456a5f'; ctx.fillRect(0, h * 0.42, w, h * 0.16);
    ctx.strokeStyle = 'rgba(40,44,42,0.22)'; ctx.lineWidth = 1;
    for (let x = 0; x < w; x += 16) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke(); }
    for (let y = 0; y < h; y += 16) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke(); }
    ctx.fillStyle = 'rgba(54, 48, 38, 0.34)';
    for (let i = 0; i < 16; i++) ctx.fillRect((i * 47) % w, 0, 8 + (i % 12), 45 + (i % 65));
  });
}

const woodAgedTex  = makeWeatheredWoodTex('#8c765c', '#5c4b3a', 'rgba(44,38,32,0.28)');
const woodLightTex = makeWeatheredWoodTex('#b29672', '#7d664c', 'rgba(60,50,38,0.22)');
const vermilionTex = makeVermilionTex();
const roofTileTex  = makeTileRoofTex();
const brickWallTex = makeBrickWallTex();
function makeTerrainGrainTex() {
  // [Class 82] 1024x1024 无缝手绘微颗粒地表纹理（anisotropy=16 + 0.68 tiles/m -> ~696 px/m，杜绝大椭圆糊斑与像素块）
  const tex = imageTexture(1024, 1024, (ctx, w, h) => {
    // Neutral light-warm base so vertexColors (grass green / mud ochre / wet clay / ginkgo gold) multiply cleanly
    ctx.fillStyle = '#edede6';
    ctx.fillRect(0, 0, w, h);
    let seed = 4219;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    const drawWrapped = (x, y, margin, fn) => {
      const oxs = [0];
      const oys = [0];
      if (x < margin) oxs.push(w); else if (x > w - margin) oxs.push(-w);
      if (y < margin) oys.push(h); else if (y > h - margin) oys.push(-h);
      for (let i = 0; i < oxs.length; i++) {
        for (let j = 0; j < oys.length; j++) {
          fn(x + oxs[i], y + oys[j]);
        }
      }
    };

    // Layer 1: Ultra-soft radial-gradient tonal wash (zero hard-edged oval blotches)
    for (let i = 0; i < 96; i++) {
      const x = rnd() * w, y = rnd() * h;
      const rad = 28 + rnd() * 58;
      const warm = (i % 3 === 0);
      drawWrapped(x, y, rad + 2, (px, py) => {
        const g = ctx.createRadialGradient(px, py, 0, px, py, rad);
        g.addColorStop(0, warm ? 'rgba(255,253,245,0.055)' : 'rgba(84,74,58,0.050)');
        g.addColorStop(1, 'rgba(237,237,230,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, TAU);
        ctx.fill();
      });
    }

    // Layer 2: Crisp anime grass-blade & moss-fiber micro-tufts (~7..21mm in world space)
    ctx.lineCap = 'round';
    for (let i = 0; i < 1650; i++) {
      const x = rnd() * w, y = rnd() * h;
      const blades = 2 + Math.floor(rnd() * 3);
      const baseAng = -Math.PI * 0.5 + (rnd() - 0.5) * 1.1;
      const bright = (i % 4 === 0);
      const col = bright ? 'rgba(255,253,242,0.16)' : (i % 3 === 0 ? 'rgba(66,76,48,0.16)' : 'rgba(86,76,56,0.13)');
      const lw = 0.75 + rnd() * 0.75;
      drawWrapped(x, y, 18, (px, py) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        for (let b = 0; b < blades; b++) {
          const ang = baseAng + (b - (blades - 1) * 0.5) * 0.42 + (rnd() - 0.5) * 0.22;
          const len = 5.5 + rnd() * 9.5;
          const tipX = px + Math.cos(ang) * len;
          const tipY = py + Math.sin(ang) * len;
          const ctrlX = px + Math.cos(ang - 0.18) * (len * 0.55);
          const ctrlY = py + Math.sin(ang - 0.18) * (len * 0.55);
          ctx.beginPath();
          ctx.moveTo(px + (b - 1) * 1.1, py);
          ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
          ctx.stroke();
        }
      });
    }

    // Layer 3: Subtle rainwater earth-fiber & directional soil hairlines
    for (let i = 0; i < 260; i++) {
      const x = rnd() * w, y = rnd() * h;
      const len = 12 + rnd() * 24;
      const drift = (rnd() - 0.5) * 6;
      const col = (i % 4 === 0) ? 'rgba(252,247,235,0.10)' : 'rgba(72,60,46,0.11)';
      const lw = 0.65 + rnd() * 0.60;
      drawWrapped(x, y, 36, (px, py) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.quadraticCurveTo(px + drift * 0.5, py + len * 0.5, px + drift, py + len);
        ctx.stroke();
      });
    }

    // Layer 4: Sub-centimeter rounded mineral grit, soil crumbs & tiny clover flecks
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
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  tex.anisotropy = 16;
  return tex;
}

const subTileTex      = makeSubwayTileTex();
const terrainGrainTex = makeTerrainGrainTex();

const WP = {
  terrain:    toon(0xffffff, { paint: 'soil', vertices: true, side: T.DoubleSide, unique: true }),
  strata:     toon(0xffffff, { paint: 'soil', vertices: true, noSnow: true }),
  stone:      toon(0x98968d, { paint: 'cement' }),
  stoneLight: toon(0xb2afa4, { paint: 'cement' }),
  stoneMoss:  toon(0x7c8a6b, { paint: 'soil' }),
  rockDark:   toon(0x6d6c66, { paint: 'cement' }),
  vermilion:  toonTex(0xf5ece6, vermilionTex, 'wood'),
  vermilDark: toon(0x963a2a, { paint: 'wood' }),
  woodAged:   toonTex(0xf2ece2, woodAgedTex, 'wood'),
  woodLight:  toonTex(0xf5efe4, woodLightTex, 'wood'),
  woodDark:   toon(0x524437, { paint: 'wood' }),
  roofTile:   toonTex(0xeef2f4, roofTileTex, 'tile'),
  roofRidge:  toon(0x3f474c, { paint: 'cement' }),
  barkGinkgo: toon(0x736150, { paint: 'wood' }),
  barkPine:   toon(0x7b553f, { paint: 'wood' }),
  redCloth:   toon(0xb8463a, { paint: 'plain' }),
  paperOld:   toon(0xe6dfc8, { paint: 'plain' }),
  ropeStraw:  toon(0xc8b27c, { paint: 'wood' }),
  goldBronze: toon(0xb8964e, { paint: 'rust' }),
  ceramic:    toon(0x9eb8b2, { paint: 'plain' }),
  bucketBlue: toon(0x4c7fa0, { paint: 'plain' }),
  rustMetal:  toon(0x884e35, { paint: 'rust' }),
  ironDark:   toon(0x35393d, { paint: 'rust' }),
  brickWall:  toonTex(0xf0e8e2, brickWallTex, 'cement', true),
  subTile:    toonTex(0xeef2ee, subTileTex, 'tile', true),
  concrete:   toon(0x7c807e, { paint: 'cement', noSnow: true }),
  tunnelDark: toon(0x505458, { paint: 'cement', noSnow: true }),
  sandbag:    toon(0xb4a482, { paint: 'soil', noSnow: true }),
  glassLens:  new T.MeshBasicMaterial({ color: 0x9bd2e0 }),
  vine:       toon(0x4b6e3f, { paint: 'soil' }),
  puddle:     new T.MeshBasicMaterial({ color: 0x6ba6a8, transparent: true, opacity: 0.56, side: T.DoubleSide }),
};
WP.terrain.map = terrainGrainTex;
WP.terrain.needsUpdate = true;

// ---------- 1. 地形高度场：把 x=-7.25..-9.0 留给无缝街道/人行道铺装带，山坡从锯齿边缘自然起坡 ----------
function smoothstep(e0, e1, v) {
  const t = clamp((v - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}
function westTerrainY(x, z) {
  // 东侧 x = -7.25 .. -8.9 保留带有机锯齿的平地过渡带，彻底消除一刀切的直绿线！
  const edgeWobble = Math.sin(z * 0.85) * 0.28 + Math.cos(z * 1.9) * 0.16;
  const xSlopeStart = -8.75 + edgeWobble;
  const t = clamp((xSlopeStart - x) / 10.5, 0, 1);
  const nwSoft = z < -1.0 ? smoothstep(0.06, 0.78, t) : smoothstep(0.02, 0.70, t);
  const northWeight = smoothstep(10.5, -2.5, z);
  const targetH = 2.85 + northWeight * 1.15;
  const undulate = (
    Math.sin(x * 0.42 + z * 0.27) * 0.24 +
    Math.cos(x * 0.73 - z * 0.51) * 0.13 +
    Math.sin(x * 1.15 + z * 0.92) * 0.06
  ) * smoothstep(0.04, 0.25, t);

  let y = 0.055 + nwSoft * targetH + undulate;

  const dShrine = Math.hypot((x + 15.15) / 3.35, (z + 3.35) / 3.20);
  y = mix(y, 3.85, (1 - smoothstep(0.76, 1.44, dShrine)) * 0.94);

  const stairCenterZ = 4.95 - smoothstep(-8.4, -14.5, x) * 1.55;
  const dStairZ = Math.abs(z - stairCenterZ);
  if (x <= -8.3 && x >= -15.2 && dStairZ < 2.2) {
    const kStair = (1 - smoothstep(0.85, 2.2, dStairZ)) * smoothstep(-8.3, -9.0, x);
    y = mix(y, 0.06 + smoothstep(-8.5, -14.6, x) * 3.79, kStair * 0.85);
  }

  const dTrail = Math.hypot((x + 18.2) / 2.8, (z - 1.4) / 2.6);
  y = mix(y, 3.88 + smoothstep(-16.2, -19.25, x) * 0.18, (1 - smoothstep(0.45, 1.25, dTrail)) * 0.72);

  const dOverlook = Math.hypot((x + 13.4) / 2.4, (z - 11.4) / 3.4);
  y = mix(y, 2.46, (1 - smoothstep(0.55, 1.35, dOverlook)) * 0.90);

  const dLink = Math.hypot((x + 12.2) / 1.4, (z - 7.8) / 2.5);
  y = mix(y, 2.28 + smoothstep(5.8, 10.0, z) * 0.18, (1 - smoothstep(0.50, 1.25, dLink)) * 0.78);

  if (z > 6.2 && z < 14.6) {
    const kSouth = smoothstep(6.2, 6.8, z) * (1 - smoothstep(13.4, 14.6, z));
    const slideWeight = smoothstep(7.6, 8.6, z) * (1 - smoothstep(10.6, 11.6, z));
    const steepWallY = 0.055 + smoothstep(-9.52, -10.55, x) * Math.max(2.18, y - 0.055);
    const slideSlope = smoothstep(-8.35, -11.25, x);
    const slideY = 0.055 + slideSlope * slideSlope * 2.28;
    const kFace = smoothstep(-11.45, -10.55, x);
    y = mix(y, mix(steepWallY, slideY, slideWeight), kSouth * kFace);
  }
  if (x > -8.95 && y < 0.12) return 0.055; // 东缘平地严格与原马路/公园齐平

  // 【新版方案】从东侧斜坡肩部平滑起塌（C1连续，彻底消除折痕③与孤立突起！）
  const rimZ = collapseRimZ(x);
  if (x < -9.35 && z > rimZ) {
    const distDown = z - rimZ;
    const xW = smoothstep(-9.35, -11.65, x);
    const zW = smoothstep(0.0, 0.85, distDown);
    const slopeDrop = distDown * 1.16 + smoothstep(0.0, 2.4, distDown) * 0.85;
    const crag = Math.sin(x * 1.15 + z * 0.95) * 0.22 + Math.cos(x * 1.95 - z * 1.45) * 0.12;
    const targetY = Math.max(-3.95, y - slopeDrop + crag);
    y = mix(y, targetY, xW * zW);
  }
  return y;
}
function collapseRimZ(x) {
  // 从西缘(x=-19.25, z≈12.35)斜向东侧斜坡肩部(x=-9.1, z≈14.95)的有机锯齿撕裂崖口
  const t = clamp((x + 19.25) / 10.15, 0, 1);
  return 12.35 + t * t * 2.65 + Math.sin(x * 1.12) * 0.30 + Math.cos(x * 2.35) * 0.15;
}
function westCollapseMask(x, z) {
  if (x >= -9.15) return 0;
  const d = z - collapseRimZ(x);
  return smoothstep(0.0, 1.35, d) * smoothstep(-9.15, -10.45, x);
}
window.__westTerrainY = westTerrainY;

(function buildColoredMountainMesh() {
  const x0 = -19.25, x1 = -7.25, z0 = -7.25, z1 = 18.00;
  const nx = 48, nz = 64;
  const cSunGrass = new T.Color(0x88ad5e), cShadeMoss = new T.Color(0x5c7f49);
  const cPathDirt = new T.Color(0xb89f78), cSlideMud  = new T.Color(0x9e7048);
  const cWetClay  = new T.Color(0x543f2d), cDrySilt   = new T.Color(0xb68b60);
  const cGravel   = new T.Color(0x746d63), cPeatDark  = new T.Color(0x45413c);
  const cAsphalt  = new T.Color(0x636664), cEarthApron = new T.Color(0x8c7b61);
  const cGoldLeaf = new T.Color(0xc8a349);
  const tmpC = new T.Color();

  const topPos = [], topCol = [], topUv = [], topIdx = [];
  for (let iz = 0; iz <= nz; iz++) {
    const z = z0 + (z1 - z0) * (iz / nz);
    for (let ix = 0; ix <= nx; ix++) {
      const x = x0 + (x1 - x0) * (ix / nx);
      const baseY = westTerrainY(x, z);
      const cCol = westCollapseMask(x, z);
      const dSlide = Math.hypot((x + 9.65) / 1.85, (z - 9.55) / 1.85);
      const slidePatchK = 1 - smoothstep(0.35, 1.05, dSlide);
      const mudMask = Math.max(cCol, slidePatchK * 0.85);
      // [Class 79] 塌方泥坡细粒度冲沟(rill)与土块微起伏(mudGrain)，边缘衰减至0保证跨区缝合水密
      const edgeFade = (ix === 0 || ix === nx || iz === 0 || iz === nz) ? 0 : 1;
      const rill = Math.sin(x * 5.6 + Math.sin(z * 1.85) * 1.35) * 0.052
                 + Math.cos(x * 10.9 - z * 3.4) * 0.026;
      const mudGrain = Math.sin(x * 8.4 + z * 9.2) * Math.cos(x * 12.7 - z * 7.6) * 0.040;
      let y = baseY;
      if (mudMask > 0.04 && edgeFade > 0) {
        y += (rill + mudGrain) * smoothstep(0.04, 0.34, mudMask);
      }
      topPos.push(x, y, z);
      // 世界尺度 UV，陡坡段叠加 y 缓解纵向拉伸
      topUv.push((x - x0) * 0.68, (z - z0) * 0.68 + (cCol > 0.02 ? -y * 0.34 : 0));

      const nPatch = 0.5 + 0.5 * Math.sin(x * 0.65 + z * 0.45) * Math.cos(x * 0.35 - z * 0.55);
      tmpC.copy(cSunGrass).lerp(cShadeMoss, nPatch * 0.55 + smoothstep(6.0, -5.0, z) * 0.25);

      const dShrine = Math.hypot((x + 15.1) / 2.6, (z + 2.5) / 3.0);
      tmpC.lerp(cPathDirt, (1 - smoothstep(0.55, 1.25, dShrine)) * 0.58);
      const dTrail = Math.hypot((x + 17.5) / 2.2, (z - 0.9) / 1.3);
      tmpC.lerp(cPathDirt, (1 - smoothstep(0.35, 1.05, dTrail)) * 0.65);
      const dGinkgo = Math.hypot((x + 10.15) / 2.4, (z + 5.25) / 2.4);
      tmpC.lerp(cGoldLeaf, (1 - smoothstep(0.35, 1.15, dGinkgo)) * 0.72);
      if (slidePatchK > 0.01) {
        tmpC.lerp(cSlideMud, slidePatchK * 0.88);
        if (rill < -0.01) tmpC.lerp(cWetClay, clamp(-rill * 9.5, 0, 0.55) * slidePatchK);
        if (mudGrain > 0.01) tmpC.lerp(cGravel, clamp(mudGrain * 11.0, 0, 0.48) * slidePatchK);
      }
      if (cCol > 0.01) {
        const colBlend = smoothstep(0.02, 0.26, cCol);
        tmpC.lerp(cSlideMud, colBlend * 0.92);
        // 冲沟暗湿黏土 + 凸脊干黄土 + 碎砾石斑块，彻底告别光滑塑料泥坡
        const gullyK = smoothstep(0.012, -0.055, rill);
        const ridgeK = smoothstep(0.008, 0.055, rill);
        const gravelK = smoothstep(0.006, 0.036, mudGrain);
        tmpC.lerp(cWetClay, gullyK * 0.68 * colBlend + smoothstep(0.30, 0.78, cCol) * 0.42);
        tmpC.lerp(cDrySilt, ridgeK * 0.46 * colBlend);
        tmpC.lerp(cGravel, gravelK * 0.52 * colBlend);
        if (y < -2.2) tmpC.lerp(cPeatDark, smoothstep(-2.2, -3.7, y) * 0.72);
      }

      // 东缘交界处按“北侧巷道泥地 / 中段柏油马路 / 南侧公园土基”精准匹配原场景颜色，杜绝绿线硬切！
      const edgeWobble = Math.sin(z * 1.1) * 0.32 + Math.cos(z * 2.3) * 0.15;
      const apronK = smoothstep(-9.05 + edgeWobble, -7.85 + edgeWobble, x);
      if (apronK > 0) {
        const edgeCol = (z >= 1.4 && z <= 7.45) ? cAsphalt : cEarthApron;
        tmpC.lerp(edgeCol, apronK * 0.94);
      }
      topCol.push(tmpC.r, tmpC.g, tmpC.b);
    }
  }
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      // 在第 2 节电车南侧面与贯通幌正前方(x:-14.7..-9.6, z>16.85)剔除低垂土面，避免棕色泥皮挡住车厢与轨道剖面(修复标记②)
      const cx = x0 + (x1 - x0) * ((ix + 0.5) / nx);
      const cz = z0 + (z1 - z0) * ((iz + 0.5) / nz);
      // 仅镂空第2节车厢露天暴露段(x:-14.65..-10.05, z>15.10)，北侧滑坡与东侧公园完整保留、绝不破洞！
      if (cx > -14.55 && cx < -10.25 && cz > 15.35) continue;
      const a = iz * (nx + 1) + ix;
      topIdx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  }
  const topGeo = new T.BufferGeometry();
  topGeo.setAttribute('position', new T.Float32BufferAttribute(topPos, 3));
  topGeo.setAttribute('color', new T.Float32BufferAttribute(topCol, 3));
  topGeo.setAttribute('uv', new T.Float32BufferAttribute(topUv, 2));
  topGeo.setIndex(topIdx);
  topGeo.computeVertexNormals();
  // [v53] 暴露西坡地形边界法线缝合钩子，供北岸 buildNWMountainFinished 共享 z=-7.25 跨边界法线，彻底消除草坡折痕缝线！
  window.__westTopGeo = topGeo;
  window.__westTopNX = nx;
  const topMesh = mesh(topGeo, WP.terrain, westScene, true, true);
  // 仅在未塌方的东段(x:-10.2..-7.25)与北段(z:7.65..12.4)保留地下顶板封盖，西南塌方区彻底贯通露天！
  box(westScene, M.soil,  -8.725, -0.94, 12.825, 2.95, 0.08, 10.35, false);
  box(westScene, M.soil, -14.725, -0.94, 10.050, 9.05, 0.08,  4.80, false);

  const cTopSoil = new T.Color(0x6b5c46), cClay = new T.Color(0x88674c), cBedrock = new T.Color(0x55524d);
  const wallPos = [], wallCol = [];
  function pushVert(x, y, z, topY) {
    wallPos.push(x, y, z);
    const depth = clamp(topY - y, 0, 5.0);
    const col = tmpC.copy(cTopSoil);
    if (depth > 0.35) col.lerp(cClay, smoothstep(0.35, 1.35, depth));
    if (depth > 1.55) col.lerp(cBedrock, smoothstep(1.55, 3.20, depth));
    wallCol.push(col.r, col.g, col.b);
  }
  function addSkirtStrip(pts) {
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay, az, abot] = pts[i], [bx, by, bz, bbot] = pts[i + 1];
      const am = mix(ay, abot, 0.45), bm = mix(by, bbot, 0.45);
      pushVert(ax, ay, az, ay); pushVert(ax, am, az, ay); pushVert(bx, by, bz, by);
      pushVert(bx, by, bz, by); pushVert(ax, am, az, ay); pushVert(bx, bm, bz, by);
      pushVert(ax, am, az, ay); pushVert(ax, abot, az, ay); pushVert(bx, bm, bz, by);
      pushVert(bx, bm, bz, by); pushVert(ax, abot, az, ay); pushVert(bx, bbot, bz, by);
    }
  }
  // 精准修复标记①与②：
  // ① 西侧剖面(x=-19.25)在南段 z>=7.45 全部严密实土落地至 -4.40，彻底封死左侧黑洞！
  // ② 南侧剖面(z=18.00)仅在车头西侧实土区(x<=-14.70)落地至 -4.40，在车厢东侧公园段(x>=-10.05)止于 -0.92，
  //    中间电车正前方(-14.70<x<-10.05)完全敞开不画棕色挡墙！
  function eastSkirtBot(z) { return z < 1.35 ? -1.55 : -0.92; }
  const westEdge = [], eastEdge = [], northEdge = [], southEdgeWest = [], southEdgeEast = [];
  for (let iz = 0; iz <= nz; iz++) {
    const z = z0 + (z1 - z0) * (iz / nz);
    const wy = westTerrainY(x0, z);
    const wBot = z < 1.35 ? -1.55 : (z >= 7.45 ? -4.40 : -0.92);
    westEdge.push([x0, wy, z, Math.min(wy - 0.08, wBot)]);
    eastEdge.push([x1, westTerrainY(x1, z), z, eastSkirtBot(z)]);
  }
  for (let ix = 0; ix <= nx; ix++) {
    const x = x0 + (x1 - x0) * (ix / nx);
    const sy = westTerrainY(x, z1);
    northEdge.push([x, westTerrainY(x, z0), z0, -1.55]);
    if (x <= -14.70) southEdgeWest.push([x, sy, z1, Math.min(sy - 0.08, -4.40)]);
    if (x >= -10.05) southEdgeEast.push([x, sy, z1, Math.min(sy - 0.08, -0.92)]);
  }
  const _isWestNeighborLoaded = !(window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds) && !window.WORLD_CONTEXT.activeZoneIds.includes('09_west_satoyama'));
  if (!_isWestNeighborLoaded) addSkirtStrip(westEdge);
  addSkirtStrip([...southEdgeWest].reverse());
  addSkirtStrip([...southEdgeEast].reverse());
  addSkirtStrip([...eastEdge].reverse());
  // [v59/v3.7] 全图模式下 z=-7.25 与 06_north_river_east_wetland 焊接；单区拆分模式自动封闭北剖面挡土裙板杜绝透视穿帮！
  const _isNorthNeighborLoaded = !(window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds) && !window.WORLD_CONTEXT.activeZoneIds.includes('06_north_river_east_wetland'));
  if (!_isNorthNeighborLoaded) addSkirtStrip(northEdge);

  const wallGeo = new T.BufferGeometry();
  wallGeo.setAttribute('position', new T.Float32BufferAttribute(wallPos, 3));
  wallGeo.setAttribute('color', new T.Float32BufferAttribute(wallCol, 3));
  wallGeo.computeVertexNormals();
  const wallMat = HKProps.cloneToonMaterial(WP.strata); wallMat.side = T.DoubleSide;
  const wallMesh = mesh(wallGeo, wallMat, westScene, true, true);
  outline(wallMesh, lineInk, 30);
})();

// ---------- 1B. x=-7.25 三段式无缝交界铺装（块砖人行道 + 柏油路延展 + 扇形石板广场 + 公园地砖衔接） ----------
// 北段（z: -7.25..1.40，「みずき商店」西侧人行道块砖 + 混凝土排水盖板）
for (let iz = 0; iz < 16; iz++) {
  for (let ix = 0; ix < 3; ix++) {
    const tx = -7.52 - ix * 0.52, tz = -6.90 + iz * 0.52;
    if (ix === 2 && (iz % 3 === 1)) continue; // 西缘残缺砖块让草皮自然啃噬
    box(westScene, pick(tileColors), tx, 0.068, tz, 0.49, 0.05, 0.49, true);
  }
}
// 中段（z: 1.50..7.25，马路西延裂纹柏油 + 雨水箅子 + 路缘石 + 参道入口扇形御影石铺装）
// [v69] 已移除 12 块西侧马路矩形纯色贴片 strip
box(westScene, WP.ironDark, -7.42, 0.062, 2.35, 0.36, 0.02, 0.56, true); // 路边雨水箅子
for (let i = 0; i < 4; i++) {
  box(westScene, pick(tileColors), -7.58 - i * 0.52, 0.09, 2.15, 0.49, 0.10, 0.24, true); // 北侧路缘石
  box(westScene, pick(tileColors), -7.58 - i * 0.52, 0.09, 6.85, 0.49, 0.10, 0.24, true); // 南侧路缘石
}
// 神社参道入口扇形石板广场（x: -8.55..-7.35, z: 3.3..6.2）
for (let row = 0; row < 3; row++) {
  for (let col = 0; col < 5; col++) {
    const px = -7.55 - row * 0.42, pz = 3.55 + col * 0.58 + (row % 2) * 0.14;
    const tile = rounded(westScene, col % 2 ? WP.stoneLight : WP.stone, px, 0.072, pz, 0.38, 0.06, 0.52, 0.02);
    tile.rotation.y = (col - 2) * 0.04;
  }
}
// 南段（z: 7.45..18.00，对齐口袋公园同色系 0.52m 交错地砖铺至挡土墙脚）
for (let iz = 0; iz < 20; iz++) {
  const z = 7.55 + iz * 0.52;
  for (let ix = 0; ix < 4; ix++) {
    const x = -7.52 - ix * 0.52;
    if (x < -9.35 || (z > 8.1 && z < 10.6 && x < -8.0 && (iz + ix) % 2 === 0)) continue; // 滑坡区泥沙盖过地砖
    box(westScene, pick(tileColors), x, 0.072, z, 0.49, 0.055, 0.49, true);
  }
}
// 沿全区地面、石阶缝与古道的 3D 碎石砾与裂纹线条（对齐原场景地面微细节！）
for (let i = 0; i < 36; i++) {
  const cx = -18.6 + ((i * 1.618) % 1) * 11.0, cz = -6.4 + ((i * 0.754) % 1) * 23.6;
  if (Math.abs(cx + 15.15) < 2.2 && Math.abs(cz + 3.35) < 2.1) continue;
  cobble(westScene, cx, westTerrainY(cx, cz) + 0.02, cz, 0.08 + (i % 4) * 0.035, i % 2 ? WP.stoneLight : WP.stone);
}
for (const pts of [
  [[-7.35, 0.065, 3.1], [-7.85, 0.065, 3.6], [-8.25, 0.065, 3.45]],
  [[-7.40, 0.065, 5.8], [-7.95, 0.065, 6.1], [-8.35, 0.065, 6.45]],
  [[-7.45, 0.10, 12.2], [-7.95, 0.10, 12.6], [-8.40, 0.10, 12.4]],
]) line(westScene, pts, crackInk);

for (const [rx, ry, rz, sx, sy, sz] of [
  [-19.04, 1.4, -3.8, 0.16, 0.32, 0.50], [-19.05, 0.4,  2.2, 0.15, 0.28, 0.46],
  [-19.04, 1.1, 10.6, 0.16, 0.30, 0.48], [-15.2,  1.2, -7.06, 0.50, 0.28, 0.15],
  [-11.8, -0.5, -7.06, 0.44, 0.24, 0.15],
]) ellipsoid(westScene, WP.rockDark, rx, ry, rz, sx, sy, sz, smoothStone);

for (const rootPts of [
  [[-19.08, 3.6, -4.8], [-19.10, 2.4, -4.5], [-19.10, 1.1, -4.9], [-19.08, -0.4, -4.6]],
  [[-17.6,  3.6, -7.08], [-17.3, 2.5, -7.10], [-16.9, 1.3, -7.10], [-16.6,  0.2, -7.08]],
]) taper(westScene, WP.barkGinkgo, rootPts, [0.10, 0.075, 0.05, 0.03], { sides: 6 });

const __rockMatCache = new WeakMap();
function __getVertexRockMat(baseMat) {
  if (!baseMat) return WP.stone;
  if (__rockMatCache.has(baseMat)) return __rockMatCache.get(baseMat);
  const cloned = baseMat.clone();
  cloned.vertexColors = true;
  if ('flatShading' in cloned) cloned.flatShading = false;
  cloned.needsUpdate = true;
  __rockMatCache.set(baseMat, cloned);
  return cloned;
}
function __computeSmoothWeldedNormals(geo) {
  geo.computeVertexNormals();
  const pos = geo.attributes.position, nrm = geo.attributes.normal;
  const map = new Map();
  for (let i = 0; i < pos.count; i++) {
    const k = Math.round(pos.getX(i) * 500) + ',' + Math.round(pos.getY(i) * 500) + ',' + Math.round(pos.getZ(i) * 500);
    let acc = map.get(k);
    if (!acc) { acc = [0, 0, 0, []]; map.set(k, acc); }
    acc[0] += nrm.getX(i); acc[1] += nrm.getY(i); acc[2] += nrm.getZ(i);
    acc[3].push(i);
  }
  for (const acc of map.values()) {
    const len = Math.hypot(acc[0], acc[1], acc[2]) || 1;
    const nx = acc[0] / len, ny = acc[1] / len, nz = acc[2] / len;
    for (const idx of acc[3]) nrm.setXYZ(idx, nx, ny, nz);
  }
  nrm.needsUpdate = true;
}
function sculptedRock(parent, x, y, z, sx, sy, sz, seed = 1, mat = WP.stone, ry = 0, chunky = false, slopeNormal = null) {
  const geo = new T.IcosahedronGeometry(0.5, 2), pos = geo.attributes.position;
  const cols = new Float32Array(pos.count * 3);
  const s1 = seed * 1.37 + 0.41, s2 = seed * 2.19 - 0.83, s3 = seed * 0.73 + 1.91;
  const isMossy = (mat === WP.stoneMoss);
  const isDark  = (mat === WP.rockDark);
  for (let i = 0; i < pos.count; i++) {
    let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const len = Math.hypot(vx, vy, vz) || 0.5;
    const dx = vx / len, dy = vy / len, dz = vz / len;
    // Multi-octave organic geological rock shaping (river-worn boulders + subtle stratified cleavage)
    const lobe  = Math.sin(dx * 2.6 + s1) * Math.cos(dz * 2.4 - s2) * (chunky ? 0.22 : 0.16);
    const plane = Math.sin((dx * 0.7 + dy * 1.15 - dz * 0.5) * 4.2 + s2) * (chunky ? 0.11 : 0.08);
    const chip  = Math.cos(dx * 6.3 - dz * 5.8 + dy * 4.1 + s3) * (chunky ? 0.065 : 0.045);
    const disp  = 1.0 + lobe + plane + chip;
    vx *= disp; vy *= disp; vz *= disp;
    // Natural weathered top flattening + broadened rooted bottom skirt
    if (!chunky && vy > 0.24) vy = 0.24 + (vy - 0.24) * 0.68;
    if (!chunky && vy < -0.14) {
      const k = (-0.14 - vy);
      vx *= 1.0 + k * 0.22;
      vz *= 1.0 + k * 0.22;
      vy = -0.14 - k * 0.34;
    }
    pos.setXYZ(i, vx * sx, vy * sy, vz * sz);
    // Painterly cel-shaded vertex tint: warm sunlit top / moss cap / damp dark base
    const topK = clamp((dy + 0.15) / 0.95, 0, 1);
    const mossMask = clamp((dy - 0.32 + Math.sin(dx * 5.1 + s1) * 0.16) * 2.1, 0, 1);
    const dampMask = clamp((-dy - 0.05) * 1.5, 0, 1);
    let r = 0.96 + topK * 0.09 + chip * 0.45;
    let g = 0.96 + topK * 0.08 + chip * 0.35;
    let b = 0.94 + topK * 0.05 + chip * 0.25;
    if (isMossy) {
      r = mix(r, 0.84, mossMask * 0.55);
      g = mix(g, 1.06, mossMask * 0.55);
      b = mix(b, 0.78, mossMask * 0.55);
    } else if (!isDark && !chunky) {
      r = mix(r, 0.90, mossMask * 0.26);
      g = mix(g, 1.02, mossMask * 0.26);
      b = mix(b, 0.86, mossMask * 0.26);
    }
    const baseDark = 1.0 - dampMask * 0.24;
    cols[i * 3]     = clamp(r * baseDark, 0.52, 1.12);
    cols[i * 3 + 1] = clamp(g * baseDark, 0.52, 1.12);
    cols[i * 3 + 2] = clamp(b * baseDark, 0.50, 1.10);
  }
  geo.setAttribute('color', new T.Float32BufferAttribute(cols, 3));
  __computeSmoothWeldedNormals(geo);
  const m = mesh(geo, __getVertexRockMat(mat), parent, true, true);
  m.position.set(x, y, z);
  if (slopeNormal) {
    const upN = new T.Vector3(0, 1, 0);
    const qSlope = new T.Quaternion().setFromUnitVectors(upN, slopeNormal);
    const qYaw = new T.Quaternion().setFromAxisAngle(upN, ry);
    const qJitter = new T.Quaternion().setFromEuler(new T.Euler(Math.sin(seed) * 0.06, 0, Math.cos(seed * 1.3) * 0.06));
    m.quaternion.copy(qSlope).multiply(qYaw).multiply(qJitter);
  } else {
    m.rotation.order = 'YXZ';
    m.rotation.set(Math.sin(seed) * (chunky ? 0.36 : 0.06), ry, Math.cos(seed * 1.3) * (chunky ? 0.32 : 0.06));
  }
  if (chunky) outline(m, lineInk, 48);
  if (Math.max(sx, sy, sz) >= 0.35) {
    geo.computeBoundingBox();
    const bb = geo.boundingBox;
    const bCx = (bb.min.x + bb.max.x) * 0.5;
    const bCy = (bb.min.y + bb.max.y) * 0.5;
    const bCz = (bb.min.z + bb.max.z) * 0.5;
    const bSx = bb.max.x - bb.min.x;
    const bSy = bb.max.y - bb.min.y;
    const bSz = bb.max.z - bb.min.z;
    // [Class 79] 严格贴合不规则岩体轮廓的 1+N 多球体碰撞簇（严禁敷衍方块/OBB！）
    const rCore = Math.max(0.11, Math.min(bSy * 0.48, Math.min(bSx, bSz) * 0.47));
    const cyCore = clamp(bCy, bb.min.y + rCore, bb.max.y - rCore);
    const colsArr = [{
      id: 'rock_core',
      shape: 'sphere',
      kind: 'climbable',
      center: [+bCx.toFixed(4), +cyCore.toFixed(4), +bCz.toFixed(4)],
      radius: +rCore.toFixed(4),
    }];
    if (bSx > rCore * 2.12) {
      const rFx = Math.max(0.10, Math.min(bSy * 0.44, bSz * 0.44, bSx * 0.34));
      const offX = Math.max(0.04, bSx * 0.48 - rFx);
      const cyFx = clamp(bCy, bb.min.y + rFx, bb.max.y - rFx);
      colsArr.push(
        { id: 'rock_flank_x0', shape: 'sphere', kind: 'climbable', center: [+(bCx - offX).toFixed(4), +cyFx.toFixed(4), +bCz.toFixed(4)], radius: +rFx.toFixed(4) },
        { id: 'rock_flank_x1', shape: 'sphere', kind: 'climbable', center: [+(bCx + offX).toFixed(4), +cyFx.toFixed(4), +bCz.toFixed(4)], radius: +rFx.toFixed(4) }
      );
    }
    if (bSz > rCore * 2.12) {
      const rFz = Math.max(0.10, Math.min(bSy * 0.44, bSx * 0.44, bSz * 0.34));
      const offZ = Math.max(0.04, bSz * 0.48 - rFz);
      const cyFz = clamp(bCy, bb.min.y + rFz, bb.max.y - rFz);
      colsArr.push(
        { id: 'rock_flank_z0', shape: 'sphere', kind: 'climbable', center: [+bCx.toFixed(4), +cyFz.toFixed(4), +(bCz - offZ).toFixed(4)], radius: +rFz.toFixed(4) },
        { id: 'rock_flank_z1', shape: 'sphere', kind: 'climbable', center: [+bCx.toFixed(4), +cyFz.toFixed(4), +(bCz + offZ).toFixed(4)], radius: +rFz.toFixed(4) }
      );
    }
    if (bSy > rCore * 2.18) {
      const rFy = Math.max(0.10, Math.min(bSx * 0.42, bSz * 0.42, bSy * 0.34));
      const offY = Math.max(0.04, bSy * 0.47 - rFy);
      colsArr.push(
        { id: 'rock_flank_y0', shape: 'sphere', kind: 'climbable', center: [+bCx.toFixed(4), +(bCy - offY).toFixed(4), +bCz.toFixed(4)], radius: +rFy.toFixed(4) },
        { id: 'rock_flank_y1', shape: 'sphere', kind: 'climbable', center: [+bCx.toFixed(4), +(bCy + offY).toFixed(4), +bCz.toFixed(4)], radius: +rFy.toFixed(4) }
      );
    }
    m.userData.noMerge = true;
    m.userData.propSource = 'zone05/sculptedRock';
    m.userData.colliders = colsArr;
    // [Factory Merge v2] Colliders are immutable multi-sphere primitives captured before batching.
    // Let batchStatic fold the decorative rock mesh into the static batch while the carrier node
    // stays logically visible for collider / wildlife / [B] queries.
    m.userData.__hkStaticColliderBaked = true;
    if (window.HKRuntime && window.HKRuntime.lifecycle) {
      window.HKRuntime.lifecycle.registerProp(m, { propSource: 'zone05/sculptedRock', skipWorldInteract: true });
    }
  }
  return m;
}

// ---------- 2. 水泥混凝土防空避难室 + 巨榕树根与植被大面积入侵融合 ----------
box(westScene, M.base, -13.25, -4.575, 5.375, 12.00, 0.35, 25.25, true);
box(westScene, M.soil, -13.20, -2.66,  4.50,  11.90, 3.48,  6.30, true);
// 完整水泥地坪收束至 x=-10.80，东段 x:-10.80..-7.25 改用 5 块碎裂塌陷水泥残板 + 洞穴浅青暗池直接漫流融合！
box(westScene, WP.concrete, -15.025, -4.32, -2.95, 8.45, 0.16, 8.60, true);
for (const [sx, sy, sz, sw, sd, rx, rz] of [
  [-10.25, -4.33, -5.6, 1.35, 1.85, 0.06, -0.10], [-9.95, -4.35, -3.1, 1.45, 2.10, -0.05, -0.12],
  [-10.15, -4.34, -0.5, 1.25, 1.75, 0.08, -0.09], [-8.65, -4.38, -4.5, 1.20, 1.55, -0.08, -0.14],
  [ -8.75, -4.37, -1.6, 1.15, 1.65, 0.07, -0.11],
]) box(westScene, WP.concrete, sx, sy, sz, sw, 0.14, sd, true).rotation.set(rx, 0.12, rz);
waterSurface([[-10.65, -6.95], [-7.26, -6.95], [-7.26, -0.35], [-10.65, -0.35]], -4.16, 'interior');
for (const [rx, rz, sc] of [[-7.88, -6.35, 0.76], [-8.25, -0.95, 0.78], [-9.45, -6.65, 0.72]]) {
  sculptedRock(westScene, rx, -4.38 + (sc * 0.7) * 0.28, rz, sc * 1.2, sc * 0.7, sc * 1.1, rx * 5 + rz, WP.stoneMoss, rx);
}
box(westScene, WP.concrete, -13.25, -1.46, -2.95, 12.00, 0.18, 8.60, true);
box(westScene, WP.concrete, -13.25, -2.90,  1.20, 12.00, 2.70, 0.26, true);
// 工业昭和风工字钢（H-Beam）门式承重架 + 45度斜撑牛腿（彻底替代细弯拱梁！）
box(westScene, WP.ironDark,  -13.75, -1.64, -7.02, 10.90, 0.18, 0.26, true);    // 沿北剖面贯通工字钢主纵梁
box(westScene, WP.rustMetal, -13.75, -1.74, -7.02, 10.90, 0.04, 0.32, true);    // 纵梁锈蚀下翼缘
for (let ax = -18.2; ax <= -11.8; ax += 3.2) {
  for (const pz of [-7.02, 0.96]) {
    box(westScene, WP.concrete,  ax, -4.08, pz, 0.44, 0.34, 0.40, true);        // 底部混凝土防潮柱墩
    box(westScene, WP.rustMetal, ax, -3.90, pz, 0.38, 0.04, 0.34, true);        // 螺栓钢底板
    box(westScene, WP.ironDark,  ax, -2.74, pz, 0.10, 2.30, 0.24, true);        // 工字钢立柱腹板
    box(westScene, WP.ironDark,  ax - 0.11, -2.74, pz, 0.05, 2.30, 0.28, true); // 左翼缘
    box(westScene, WP.ironDark,  ax + 0.11, -2.74, pz, 0.05, 2.30, 0.28, true); // 右翼缘
    box(westScene, WP.rustMetal, ax, -1.78, pz, 0.34, 0.18, 0.32, true);        // 顶部铆接节点板
  }
  box(westScene, WP.ironDark, ax, -1.64, -2.95, 0.22, 0.20, 8.15, true);        // 横向工字钢顶梁
  // 45度工业角撑斜梁（稳重硬朗的地下工程结构感）
  cylinder(westScene, WP.ironDark,  [ax - 0.10, -2.26, -7.02], [ax - 0.62, -1.72, -7.02], 0.055, 6);
  cylinder(westScene, WP.ironDark,  [ax + 0.10, -2.26, -7.02], [ax + 0.62, -1.72, -7.02], 0.055, 6);
  cylinder(westScene, WP.rustMetal, [ax, -2.26, -6.92], [ax, -1.72, -6.36], 0.048, 6);
  cylinder(westScene, WP.rustMetal, [ax, -2.26,  0.86], [ax, -1.72,  0.30], 0.048, 6);
  if (ax < -12.0) {
    const lx = ax + 1.6;
    cylinder(westScene, WP.ironDark,  [lx, -1.66, -3.2], [lx, -2.06, -3.2], 0.012, 5);
    cylinder(westScene, WP.rustMetal, [lx, -2.06, -3.2], [lx, -2.24, -3.2], 0.075, 8);
    cylinder(westScene, WP.ceramic,   [lx, -2.10, -3.2], [lx, -2.20, -3.2], 0.055, 8);
  }
}

// 东侧交界（x=-8.35）：高精度不规则锯齿破洞钢筋混凝土隔墙（ExtrudeGeometry 整体成型 + 剥落批荡 + 双层受力钢筋笼 + 三级碎石坡脚 + 倒塌防爆半门！）
{
  const wallShape = new T.Shape();
  wallShape.moveTo(-7.20, -4.26);
  wallShape.lineTo(-7.20, -1.46);
  wallShape.lineTo( 1.18, -1.46);
  wallShape.lineTo( 1.18, -4.26);
  // 南侧残墙底边向破口推进，勾勒上窄下宽、向西炸裂的不规则多边形破洞
  wallShape.lineTo(-2.12, -4.26);
  wallShape.lineTo(-2.34, -3.82);
  wallShape.lineTo(-2.14, -3.32);
  wallShape.lineTo(-2.46, -2.76);
  wallShape.lineTo(-2.72, -2.24);
  wallShape.lineTo(-3.14, -1.96);
  // 顶部龟裂下垂的残存过梁下缘
  wallShape.lineTo(-3.62, -1.84);
  wallShape.lineTo(-4.18, -1.98);
  wallShape.lineTo(-4.68, -2.14);
  // 北侧锯齿断口向下收束（中央 z:-4.9..-2.4 保持约 2.2m 宽第一人称顺畅通道）
  wallShape.lineTo(-4.98, -2.64);
  wallShape.lineTo(-5.28, -3.18);
  wallShape.lineTo(-5.02, -3.72);
  wallShape.lineTo(-5.24, -4.26);
  wallShape.closePath();

  const wallGeo = new T.ExtrudeGeometry(wallShape, {
    depth: 0.34, bevelEnabled: true, bevelThickness: 0.028, bevelSize: 0.022, bevelSegments: 1,
  });
  const wallM = mesh(wallGeo, WP.concrete, westScene, true, true);
  wallM.rotation.y = -Math.PI / 2; // local +x -> +z, local +z -> -x
  wallM.position.set(-8.18, 0, 0); // x spans -8.52 .. -8.18
  outline(wallM, lineInk, 24);
  zone05ClickTarget('zone05_breachWall', { object: wallM, label: '观察被巨榕撑裂的防空洞隔墙', onClick: checkBreachWall });

  // 西面（避难所侧）泛黄受潮批荡残片 + 东面（洞穴侧）深绿青苔泥斑
  box(westScene, WP.paperOld,  -8.54, -2.75, -6.32, 0.03, 2.05, 1.32);
  box(westScene, WP.paperOld,  -8.54, -2.82, -0.45, 0.03, 2.15, 2.55);
  box(westScene, WP.stoneMoss, -8.16, -3.25, -6.15, 0.04, 1.45, 1.48);
  box(westScene, WP.stoneMoss, -8.16, -3.10, -0.75, 0.04, 1.65, 2.15);

  // 断口内壁 8 块深灰粗骨料崩裂尖齿
  for (const [ty, tz, sy, sz, rx] of [
    [-2.42, -4.92, 0.42, 0.24,  0.32], [-3.48, -5.06, 0.46, 0.22, -0.28],
    [-2.48, -2.58, 0.44, 0.24, -0.35], [-3.54, -2.26, 0.48, 0.22,  0.26],
    [-1.92, -3.38, 0.22, 0.38,  0.18], [-2.02, -4.42, 0.24, 0.36, -0.22],
    [-4.02, -5.14, 0.34, 0.26,  0.24], [-4.05, -2.22, 0.36, 0.26, -0.22],
  ]) {
    box(westScene, WP.rockDark, -8.35, ty, tz, 0.30, sy, sz, true).rotation.set(rx, 0.08, -0.12);
  }

  // 双层受力锈蚀钢筋笼（24 根，顺着巨榕根向西顶穿方向放射状弯折炸开！）
  for (const rxOff of [-8.27, -8.43]) {
    for (const [ry, rz, dx, dy, dz] of [
      [-2.30, -4.92, -0.22, -0.14,  0.46], [-2.85, -5.16, -0.28,  0.06,  0.54], [-3.42, -5.02, -0.18, -0.10,  0.42],
      [-2.24, -2.62, -0.24, -0.12, -0.48], [-2.82, -2.38, -0.30,  0.08, -0.56], [-3.38, -2.22, -0.20, -0.09, -0.44],
      [-1.88, -4.38, -0.16, -0.42,  0.12], [-1.84, -3.86, -0.22, -0.48, -0.08], [-1.88, -3.32, -0.18, -0.40,  0.10], [-1.96, -2.92, -0.14, -0.34, -0.12],
    ]) {
      cylinder(westScene, WP.rustMetal, [rxOff, ry, rz], [rxOff + dx, ry + dy, rz + dz], 0.015, 5);
    }
    // 破口边缘纵横箍筋交叉条
    cylinder(westScene, WP.rustMetal, [rxOff, -2.18, -5.05], [rxOff, -3.65, -5.18], 0.012, 5);
    cylinder(westScene, WP.rustMetal, [rxOff, -2.15, -2.55], [rxOff, -3.68, -2.25], 0.012, 5);
  }
  // 挂在弯折钢筋末端未完全脱落的 3 块碎水泥疙瘩
  for (const [cx, cy, cz, cs] of [[-8.62, -2.79, -4.64, 0.16], [-8.68, -2.74, -2.92, 0.18], [-8.58, -2.28, -3.88, 0.15]]) {
    sculptedRock(westScene, cx, cy, cz, cs, cs * 0.85, cs * 0.9, cx * 7, WP.concrete, 0.5);
  }

  // 三级坍塌碎石坡脚（大残块带钢筋 -> 中碎石 -> 细灰渣，严格留出正中 z:-4.7..-2.8 通行道）
  for (const [rx, rz, sw, sh, sd, rry, hasBar] of [
    [-8.78, -5.18, 0.64, 0.28, 0.54,  0.38, true],  [-8.06, -4.92, 0.52, 0.24, 0.44, -0.52, true],
    [-8.86, -2.32, 0.68, 0.30, 0.56, -0.28, true],  [-8.04, -2.54, 0.50, 0.24, 0.46,  0.62, false],
  ]) {
    box(westScene, WP.concrete, rx, -4.22 + sh * 0.45, rz, sw, sh, sd, true).rotation.set(0.16, rry, -0.14);
    if (hasBar) cylinder(westScene, WP.rustMetal, [rx, -4.16 + sh * 0.5, rz], [rx - 0.32, -3.94, rz + 0.14], 0.014, 5);
  }
  for (const [rx, rz, sc, mat] of [
    [-9.22, -4.95, 0.32, WP.concrete], [-9.10, -5.45, 0.26, WP.stoneMoss], [-8.65, -4.72, 0.22, WP.rockDark],
    [-9.25, -2.65, 0.34, WP.concrete], [-9.18, -2.05, 0.28, WP.stoneMoss], [-8.62, -2.78, 0.24, WP.rockDark],
    [-7.85, -5.32, 0.28, WP.stoneMoss], [-7.78, -2.18, 0.30, WP.concrete], [-9.45, -4.55, 0.18, WP.concrete],
    [-9.42, -2.92, 0.20, WP.concrete], [-8.38, -4.82, 0.16, WP.rockDark], [-8.40, -2.66, 0.18, WP.rockDark],
  ]) {
    sculptedRock(westScene, rx, -4.32 + (sc * 0.65) * 0.24, rz, sc * 1.15, sc * 0.65, sc, rx * 9 + rz, mat, rx);
  }

  // 破墙北侧斜倒的锈蚀铁皮防爆半门（带斑驳「立入禁止」字样）+ 被碎石压瘪的旧铝水壶
  const bDoor = group(westScene, -8.98, -3.45, -5.78);
  bDoor.rotation.set(0.28, 0.42, 0.24);
  box(bDoor, WP.ironDark,  0, 0, 0, 0.08, 1.62, 0.92, true);
  box(bDoor, WP.rustMetal, 0, 0.62, 0, 0.10, 0.08, 0.94, true);
  box(bDoor, WP.rustMetal, 0, -0.62, 0, 0.10, 0.08, 0.94, true);
  box(bDoor, WP.rustMetal, 0.05, 0.06, 0.32, 0.06, 0.22, 0.06, true); // 门锁把手
  plaque(bDoor, 0.64, 0.26, -0.05, 0.22, 0, vintagePrint('立入禁止', '防空区画・保安扉', '#c9b38c', '#7a2c22', true, 220, 88)).rotation.y = -Math.PI / 2;
  // 旧铝水壶（稳立于完整混凝土地坪边缘 x=-10.95, y=-4.24，消除东侧塌陷板悬空与浸水）
  zone05Adopt(westScene, HKProps.buildCafeDessertSet(westScene, {
    variant: 'thermos', x: -10.95, y: -4.24, z: -5.12, ry: 1.15, scale: 0.88,
    seed: 567, weathering: 0.80, name: '防空洞旧铝水壶',
  }));
}
plaque(westScene, 1.45, 0.65, -13.4, -2.65, 1.05, vintagePrint('みずき町 防空避難室', '定員廿名・非常水井戸有', '#dfd3b6', '#4a3228', true, 320, 144));
box(westScene, WP.paperOld, -11.4, -2.85, 1.03, 0.44, 0.34, 0.12, true);
box(westScene, WP.redCloth, -11.4, -2.85, 0.96, 0.14, 0.04, 0.02);
box(westScene, WP.redCloth, -11.4, -2.85, 0.96, 0.04, 0.14, 0.02);

// [v65 液体规范] 防空洞积水改用官方 waterSurface() 真实物理水体着色器（带动态波纹与折射，彻底弃用平面圆片！）
const _mkPoly = (cx, cz, rx, rz, n = 14) => Array.from({ length: n }, (_, k) => {
  const a = (k / n) * TAU, r = 0.88 + 0.16 * Math.sin(k * 2.3 + cx);
  return [cx + Math.cos(a) * rx * r, cz + Math.sin(a) * rz * r];
});
westScene.add(waterSurface(_mkPoly(-12.4, -3.5, 1.32, 1.18, 14), -4.22, 'pond'));
westScene.add(waterSurface(_mkPoly(-16.6, -4.6, 0.94, 0.86, 12), -4.22, 'pond'));

// ==================== [HKProps v3.2 · 防空洞内部精雕还原] ====================
// 物资货架：两座冲孔角钢 4 层货架严格贴地 y = -4.24（防空洞混凝土地坪顶面），背贴南侧水泥墙内表面 z = 1.07
zone05Adopt(westScene, HKProps.buildShelvingAndStorage(westScene, { variant: 'steelRack', x: -17.38, y: -4.24, z: 0.82, ry: Math.PI, seed: 510, weathering: 0.74, name: '防空洞物资货架A' }));
zone05Adopt(westScene, HKProps.buildShelvingAndStorage(westScene, { variant: 'steelRack', x: -16.18, y: -4.24, z: 0.82, ry: Math.PI, seed: 511, weathering: 0.80, name: '防空洞物资货架B' }));
// 木箱堆 / 应急纸箱 / 18L 煤油桶 / 200L 备用油桶 / 铁皮水桶（全部显式贴地，v3.2 真中空/贴合碰撞）
zone05Adopt(westScene, HKProps.buildCratesAndBoxes(westScene, { variant: 'woodCrate', x: -14.85, y: -4.24, z: -0.35, ry: 0.16, seed: 512, weathering: 0.66, name: '防空洞木箱组A' }));
zone05Adopt(westScene, HKProps.buildCratesAndBoxes(westScene, { variant: 'woodCrate', x: -13.75, y: -4.24, z: -0.55, ry: -0.32, seed: 513, weathering: 0.74, name: '防空洞木箱组B' }));
zone05Adopt(westScene, HKProps.buildCratesAndBoxes(westScene, { variant: 'cardboardBox', x: -14.25, y: -4.24, z: 0.24, ry: 0.42, seed: 514, weathering: 0.78, name: '防空洞应急纸箱' }));
zone05Adopt(westScene, HKProps.buildCratesAndBoxes(westScene, { variant: 'jerryCan', x: -15.55, y: -4.24, z: -0.75, ry: -0.28, seed: 520, weathering: 0.71, name: '防空洞煤油桶' }));
zone05Adopt(westScene, HKProps.buildUtilityBins(westScene, { variant: 'oilDrum', x: -18.55, y: -4.24, z: 0.35, ry: 0.22, seed: 515, weathering: 0.83, name: '防空洞备用油桶' }));
zone05Adopt(westScene, HKProps.buildUtilityBins(westScene, { variant: 'hollowBucket', material: 'galvanized', x: -12.15, y: -4.24, z: 0.35, ry: 0.55, seed: 516, weathering: 0.76, name: '防空洞铁皮水桶' }));
// 配电箱与工业管阀（v3.2 真中空箱体 + 动态门/闸刀 + 手轮联动压力表）
zone05Adopt(westScene, HKProps.buildPipesAndValves(westScene, { variant: 'breakerBox', x: -11.65, y: -4.24, z: -6.55, ry: 0, seed: 517, weathering: 0.81, name: '防空洞配电箱' }));
zone05Adopt(westScene, HKProps.buildPipesAndValves(westScene, { variant: 'valveAssembly', x: -15.75, y: -4.24, z: -6.35, ry: 0.35, seed: 518, weathering: 0.78, name: '防空洞工业管阀' }));
// 货架第三层的昭和木壳收音机（surface，严格坐在层板顶面 y = -4.24 + 1.16 + 0.016 = -3.064）
zone05Adopt(westScene, HKProps.buildRetroAppliances(westScene, { variant: 'woodRadio', x: -17.55, y: -3.064, z: 0.84, ry: Math.PI + 0.18, seed: 519, weathering: 0.72, name: '防空洞旧收音机' }));
// 货架上方墙面的「非常食」木牌（贴南墙内表面 z = 1.07，DoubleSide 面向洞内）
plaque(westScene, 0.72, 0.24, -16.25, -2.30, 1.05, vintagePrint('みずき町 非常食', '防空備蓄・昭和', '#c9b489', '#4a3d2e', true, 256, 86));
// 货架应急瓶罐：统一改用 HKProps.buildBottlesAndCans 资产（稳立层板顶面 y=-3.584 / -2.544，自带圆柱碰撞体）
for (const [jv, jx, jy, jz, jry, jsd, jn] of [
  ['sakeBottle',   -17.68, -3.584, 0.80,  0.25, 571, '防空洞货架清酒瓶'],
  ['ramuneBottle', -17.38, -3.584, 0.80, -0.40, 572, '防空洞货架波子汽水瓶'],
  ['coffeeCan',    -17.08, -3.584, 0.80,  0.90, 573, '防空洞货架铁罐咖啡'],
  ['milkBottle',   -17.68, -2.544, 0.80,  0.50, 574, '防空洞货架牛乳瓶'],
  ['sodaCan',      -17.38, -2.544, 0.80, -0.20, 575, '防空洞货架汽水罐'],
  ['ramuneBottle', -17.08, -2.544, 0.80,  1.10, 576, '防空洞货架波子汽水瓶B'],
  ['sodaCan',      -16.48, -3.584, 0.80,  0.30, 577, '防空洞货架汽水罐B'],
  ['sakeBottle',   -16.18, -3.584, 0.80, -0.60, 578, '防空洞货架清酒瓶B'],
  ['coffeeCan',    -15.88, -2.544, 0.80,  0.80, 579, '防空洞货架铁罐咖啡B'],
  ['milkBottle',   -16.18, -2.544, 0.80, -0.20, 580, '防空洞货架牛乳瓶B'],
]) {
  zone05Adopt(westScene, HKProps.buildBottlesAndCans(westScene, {
    variant: jv, x: jx, y: jy, z: jz, ry: jry, seed: jsd, weathering: 0.72, name: jn,
  }));
}
// 防空洞荧光菌菇群：与地坪 y = -4.24 零悬空贴合，bio 荧光态 + trigger 触发孢子
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'cluster', mode: 'bio', x: -17.65, y: -4.24, z: -6.15, ry: 0.40, seed: 540, weathering: 0.72, name: '防空洞荧光菌菇A' }));
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'bellLantern', mode: 'bio', x: -13.85, y: -4.24, z: -6.35, ry: 1.10, seed: 541, weathering: 0.74, name: '防空洞荧光菌菇B' }));
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'sporeLog', mode: 'bio', x: -16.55, y: -4.24, z: -2.35, ry: -0.60, seed: 542, weathering: 0.68, name: '防空洞朽木菌床' }));
// 防空洞角落地面积存的粗麻口粮袋（间距 >= 0.78m，消除袋间与菌床穿模）
for (const [sx, sz, sry, sd] of [[-18.60, -1.98, 0.25, 523], [-18.55, -1.18, -0.35, 524], [-18.60, -0.38, 0.55, 525], [-17.75, -1.58, 1.05, 526], [-17.75, -0.78, -0.80, 527]]) {
  zone05Adopt(westScene, HKProps.buildCellarStorageItems(westScene, {
    variant: 'burlapSack', x: sx, y: -4.24, z: sz, ry: sry, seed: sd, weathering: 0.74, name: '防空洞粗麻口粮袋',
  }));
}
// 防空洞旧行军木床（HKProps.buildParkBench 无靠背木长椅原版资产取代手写床架）
zone05Adopt(westScene, HKProps.buildParkBench(westScene, {
  variant: 'backless', damageMode: 'intact', x: -10.55, y: -4.24, z: -0.65, ry: 0.14,
  seed: 528, weathering: 0.82, name: '防空洞旧行军木床',
}));
// [HKProps v3.4] 防空洞手压铸铁老水井（取代旧手写圆柱组，统一 IR 碰撞 + 压杆出水交互）
const pumpWellProp = zone05Adopt(westScene, HKProps.buildWaterPumpWell(westScene, {
  variant: 'castIronPump', x: -12.6, y: -4.24, z: -4.1, ry: 0,
  seed: 522, weathering: 0.68, name: '防空洞手摇压水井',
}));

// 巨榕树根与古银杏树根大面积入侵混凝土防空洞（从东侧洞穴跨界蔓延 + 穿破顶板/墙壁/地面！）
for (const [pts, radii] of [
  // 三级巨榕主根撑爆混凝土隔墙：
  // 1) 上方顶梁爆破主根：从洞顶扎破过梁并顺着北侧工字钢柱缠绕而下
  [[[-6.7, -1.58, -3.8], [-8.35, -1.94, -4.45], [-10.1, -2.55, -5.65], [-11.8, -3.15, -6.82], [-12.2, -4.20, -6.10]], [0.26, 0.21, 0.15, 0.11, 0.05]],
  // 2) 中腰绞杀主根：紧咬南侧锯齿破口，向西伸入防空洞地坪
  [[[-6.8, -2.35, -2.15], [-8.35, -2.86, -2.36], [-9.85, -3.85, -2.55], [-11.5, -4.22, -3.25]], [0.21, 0.17, 0.11, 0.05]],
  // 3) 贴地匍匐掀板根：从破洞底端掀翻水泥板伸入积水潭
  [[[-7.0, -3.95, -3.95], [-8.45, -4.14, -3.65], [-10.2, -4.18, -3.85], [-11.9, -4.22, -3.45]], [0.16, 0.12, 0.08, 0.04]],
  [[[-7.1, -1.58, -5.8], [-8.6, -1.72, -6.9], [-8.8, -2.95, -6.95], [-9.2, -4.18, -6.4]], [0.16, 0.12, 0.09, 0.04]],
  // 从地面顶破混凝土板、沿南侧水泥墙攀爬的粗壮古银杏树根！
  [[[-15.2, -1.48, -2.4], [-14.8, -2.45, -1.8], [-15.1, -3.55, -1.2], [-15.8, -4.20, -2.2]], [0.20, 0.15, 0.10, 0.04]],
  [[[-16.8, -1.52, -4.2], [-17.5, -2.65, -4.8], [-17.9, -4.15, -5.2], [-16.6, -4.22, -5.8]], [0.18, 0.13, 0.08, 0.04]],
  [[[-12.2, -1.55, -0.2], [-12.0, -2.45,  0.92], [-12.6, -3.65,  0.98], [-13.4, -4.20,  0.45]], [0.16, 0.12, 0.08, 0.04]],
  [[[-18.4, -1.55, -1.2], [-18.2, -2.75, -2.2], [-18.3, -4.15, -3.1]], [0.15, 0.10, 0.04]],
]) {
  const _isEastNeighborLoaded = !(window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds) && !window.WORLD_CONTEXT.activeZoneIds.includes('01_core_street'));
  const _clampedPts = _isEastNeighborLoaded ? pts : pts.map(([rx, ry, rz], idx) => {
    const rPad = (radii[idx] != null ? radii[idx] : 0.20) * 1.25 + 0.04;
    return [Math.min(rx, -7.25 - rPad), ry, rz];
  });
  taper(westScene, M.root, _clampedPts, radii, { steps: 18, sides: 8, rugged: 0.12 });
}
// 沿着入侵树根与混凝土墙角滋生的洞穴蕨类、青苔垫与垂落藤蔓！
// [HKProps 统一植被资产] 防空洞潮湿洞底蕨类与青苔改用 buildGroundFlora
for (let ci = 0; ci < 5; ci++) {
  const [fx, fz, sc] = [[-8.4, -4.8, 0.85], [-9.6, -2.6, 0.76], [-11.8, -5.6, 0.80], [-15.6, -2.4, 0.84], [-17.6, -4.8, 0.78]][ci];
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'fern', x: fx, y: -4.24, z: fz, ry: ci * 1.35, scale: sc, seed: 590 + ci, weathering: 0.65, name: '防空洞阴湿蕨类' + (ci + 1) }));
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'moss', x: fx + 0.18, y: -4.24, z: fz - 0.12, ry: ci * 2.1, scale: 0.72, seed: 595 + ci, weathering: 0.70, name: '防空洞青苔' + (ci + 1) }));
}
// 旧手写小球菌菇群已升级为上方 HKProps v3.2 bioMushrooms（含 trigger 碰撞、孢子飘浮与菌盖呼吸微光）
for (const [vx, vz, len] of [
  [-16.4, -3.2, 1.4], [-14.2, -4.8, 1.7], [-11.5, -2.5, 1.5], [-13.2, -1.6, 1.4],
  [-8.48, -4.75, 1.45], [-8.32, -4.35, 1.25], [-8.44, -3.92, 1.10], [-8.28, -3.45, 1.35],
  [-8.46, -2.98, 1.55], [-8.26, -2.62, 1.40], [-9.05, -4.45, 1.50], [-8.95, -2.75, 1.45],
]) {
  curve(westScene, WP.vine, [[vx, -1.72, vz], [vx + 0.10, -1.72 - len * 0.5, vz + 0.07], [vx - 0.05, -1.72 - len, vz - 0.04]], 0.020, 10, 5);
}

// 2B. 南段西行地铁隧道 + 补齐双节编组复古列车（贯通幌 + 第2节西行车头）+ 斜坡起塌泥石半埋车厢！
// 【东段残存站台与顶板 x: -10.2 .. -7.25】
box(westScene, WP.concrete,   -8.72, -3.875, 11.255, 2.96, 1.05, 6.73, true);   // 东段残存站台
box(westScene, WP.subTile,   -10.10, -2.67,   7.77,  5.70, 3.46, 0.24, true);   // 北侧地铁瓷砖墙
box(westScene, WP.tunnelDark, -8.72, -1.03,  12.825, 2.96, 0.18, 10.35, true);  // 东段完好顶板（于 x=-10.2 处断裂！）
box(westScene, EM.safetyYellow, -8.72, -3.34, 14.32, 2.90, 0.02, 0.18);
// 东段倾斜受损立柱（x=-9.1）+ 一端断链32°斜挂的熄灭「ひかり坂」站名灯箱
const tiltCol = group(westScene, -9.15, -3.35, 14.35); tiltCol.rotation.z = 0.16;
box(tiltCol, WP.concrete, 0, 1.12, 0, 0.36, 2.24, 0.36, true);
box(tiltCol, WP.rockDark, -0.14, 0.72, 0.12, 0.14, 0.56, 0.18, true);
cylinder(tiltCol, WP.rustMetal, [-0.15, 0.48, 0.15], [-0.20, 0.96, 0.16], 0.015, 5);
cylinder(tiltCol, WP.rustMetal, [-0.12, 0.52, 0.08], [-0.17, 0.98, 0.09], 0.015, 5);
box(westScene, WP.tunnelDark, -9.15, -1.24, 12.82, 0.36, 0.22, 10.00, true);
const hangSign = group(westScene, -9.45, -1.56, 12.15);
hangSign.rotation.z = -0.52;
cylinder(hangSign, WP.ironDark, [-0.55, 0.14, 0], [-0.62, 0.29, 0], 0.018, 5);
cylinder(hangSign, WP.ironDark, [ 0.55, 0.14, 0], [ 0.21, 0.75, 0], 0.016, 5);
box(hangSign, WP.concrete, 0, 0, 0, 1.35, 0.36, 0.12, true);
plaque(hangSign, 1.24, 0.28, 0, 0, 0.07, vintagePrint('ひかり坂', 'Hikarizaka', '#d4d0be', '#325248', false, 240, 64));
westAnim.swayProps.push({ obj: hangSign, axis: 'x', base: 0, amp: 0.035, spd: 1.15, phase: 0.8 });

// 【100% 统一原版「ひかり坂駅」轨道，贯穿至西端并被塌方泥石半埋！】
const wTrackZ = 16.30;
box(westScene, M.dust, -13.25, -4.35, wTrackZ, 11.96, 0.16, 3.35);
for (let sx = -19.0; sx <= -7.5; sx += 0.50) {
  box(westScene, M.rootDark, sx, -4.24, wTrackZ, 0.16, 0.08, 1.82);
}
box(westScene, M.rust,  -13.25, -4.16, wTrackZ - 0.58, 11.96, 0.10, 0.09, true);
box(westScene, M.rust,  -13.25, -4.16, wTrackZ + 0.58, 11.96, 0.10, 0.09, true);
box(westScene, M.steel, -13.25, -4.12, wTrackZ - 0.98, 11.96, 0.08, 0.07);

// 【补齐双节编组列车：黑色折叠橡胶贯通幌（仅在 01_core_street 同载时跨界衔接）+ 第 2 节银绿复古电车车头（x=-11.40，跨度 -15.28..-7.52）！】
// 1) 真中空可穿行车厢连接贯通幌（单区模式下避免捅出东侧 x=-7.25 剖面！）
const _isEastNeighborLoadedSub = !(window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds) && !window.WORLD_CONTEXT.activeZoneIds.includes('01_core_street'));
if (_isEastNeighborLoadedSub) {
  const gangway = group(westScene, -7.15, -2.74, wTrackZ);
  for (let rib = -3; rib <= 3; rib++) {
    const mat = rib % 2 === 0 ? M.dark : WP.ironDark;
    const rx = rib * 0.11;
    box(gangway, mat, rx, 0.06, -0.68, 0.09, 1.96, 0.16, true); // 北侧风挡壁
    box(gangway, mat, rx, 0.06,  0.68, 0.09, 1.96, 0.16, true); // 南侧风挡壁
    box(gangway, mat, rx, 0.98,  0.00, 0.09, 0.14, 1.52, true); // 顶部风挡篷
  }
  box(gangway, M.slab, 0, -1.03, 0, 0.88, 0.06, 1.24, true); // 中央金属渡板地板
  box(gangway, WP.rustMetal, 0, -1.12, 0, 0.92, 0.12, 0.42, true); // 底部车钩连结器
}

// 2) 第 2 节复古银绿地下铁车头（受塌方重压微微向南前倾，前部半埋入滑坡泥石中！）
const subCar2 = group(westScene, -11.42, -2.78, wTrackZ);
subCar2.scale.set(1.22, 1.24, 1.24);
subCar2.rotation.set(0.035, 0.015, 0.045);
// 转向架、车轮与防滑地板
for (const bx of [-1.95, 1.95]) {
  rounded(subCar2, M.dark, bx, -1.04, 0, 1.42, 0.22, 1.46, 0.03);
  for (const wx of [-0.48, 0.48]) for (const wz of [-0.56, 0.56]) {
    cylinder(subCar2, M.rust, [bx + wx, -1.14, wz - 0.06], [bx + wx, -1.14, wz + 0.06], 0.18, 12).rotation.x = Math.PI / 2;
  }
}
rounded(subCar2, M.dark, 0, -0.92, 0, 6.36, 0.14, 1.82, 0.03);
box(subCar2, M.slab, 0, -0.84, 0, 6.20, 0.03, 1.66);
// 车顶弧形顶棚（按图1标号①移至局部 x=-1.60, z=0 处真正物理挖通 0.74×0.68 逃生天窗洞！）
box(subCar2, M.cold, -2.565, 0.98, 0, 1.19, 0.16, 1.76, true);
box(subCar2, M.cold,  0.965, 0.98, 0, 4.39, 0.16, 1.76, true);
box(subCar2, M.cold, -1.600, 0.98, -0.61, 0.76, 0.16, 0.54, true);
box(subCar2, M.cold, -1.600, 0.98,  0.61, 0.76, 0.16, 0.54, true);
// 空调通风箱移至东段局部 x=+0.85，将标号①宽敞开阔处完全留给逃生天窗！
rounded(subCar2, M.steel, 0.85, 1.10, 0, 1.05, 0.11, 0.92, 0.03);
// 车厢内部天窗(局部 x=-1.60)正下方北壁加装壁挂式逃生铁爬梯
for (const lx of [-1.84, -1.36]) cylinder(subCar2, WP.rustMetal, [lx, -0.82, -0.78], [lx, 0.94, -0.78], 0.018, 6);
for (let ry = -0.58; ry <= 0.78; ry += 0.27) cylinder(subCar2, WP.rustMetal, [-1.84, ry, -0.78], [-1.36, ry, -0.78], 0.014, 6);
// 南/北两侧中空车身（双开门 + 车窗 + 经典银灰青绿条纹涂装）
for (const sz of [-0.88, 0.88]) {
  box(subCar2, EM.subwaySilver, 0, 0.80, sz, 6.32, 0.24, 0.08, true);
  for (const [cx, cw] of [[-2.62, 1.08], [0, 2.04], [2.62, 1.08]]) {
    box(subCar2, EM.subwaySilver, cx, -0.44, sz, cw, 0.86, 0.08, true);
    box(subCar2, EM.subwayTeal,   cx, -0.34, sz + Math.sign(sz) * 0.015, cw + 0.01, 0.24, 0.07);
    box(subCar2, M.cream,         cx, -0.18, sz + Math.sign(sz) * 0.015, cw + 0.01, 0.05, 0.07);
  }
  for (const px of [-3.12, -2.08, -1.02, 1.02, 2.08, 3.12]) box(subCar2, EM.subwaySilver, px, 0.34, sz, 0.09, 0.70, 0.08, true);
  // 车厢内侧长椅
  box(subCar2, EM.subwayTeal, 0, -0.52, sz * 0.68, 1.85, 0.28, 0.34, true);
}
// 东端隔断墙（带贯通门洞）+ 西端复古电车驾驶室车头正面（碎挡风玻璃 + 熄灭双头灯 + 行先方向幕）
box(subCar2, EM.subwaySilver, 3.14, 0.04, -0.62, 0.08, 1.82, 0.56, true);
box(subCar2, EM.subwaySilver, 3.14, 0.04,  0.62, 0.08, 1.82, 0.56, true);
box(subCar2, EM.subwaySilver, -3.14, -0.42, 0, 0.10, 0.90, 1.76, true);
box(subCar2, EM.subwayTeal,   -3.16, -0.34, 0, 0.08, 0.24, 1.78);
box(subCar2, EM.subwaySilver, -3.14,  0.78, 0, 0.10, 0.26, 1.76, true);
for (const fz of [-0.82, -0.26, 0.26, 0.82]) box(subCar2, EM.subwaySilver, -3.14, 0.32, fz, 0.10, 0.68, 0.10, true);
box(subCar2, WP.glassLens, -3.15, 0.32, -0.54, 0.04, 0.60, 0.46); // 左前挡风玻璃
box(subCar2, WP.glassLens, -3.15, 0.32,  0.54, 0.04, 0.60, 0.46); // 右前挡风玻璃
cylinder(subCar2, WP.ironDark, [-3.20, -0.52, -0.56], [-3.12, -0.52, -0.56], 0.08, 8); // 熄灭头灯左
cylinder(subCar2, WP.ironDark, [-3.20, -0.52,  0.56], [-3.12, -0.52,  0.56], 0.08, 8); // 熄灭头灯右
box(subCar2, M.dark, -3.18, 0.78, 0, 0.06, 0.16, 0.64); // 方向幕框

// 【真实自然的塌方土坡、崩落岩块与地道顶板断口（彻底替代标号③处悬空穿模黑块！）】
for (const [tx, ty, tz, sx, sy, sz, mat] of [
  [-11.2, -1.05, 13.55, 2.35, 1.15, 1.65, M.soil],
  [-13.4, -0.88, 13.75, 2.55, 1.28, 1.85, M.soil],
  [-9.65, -0.95, 13.85, 1.85, 0.95, 1.45, M.soil],
  [-10.4, -1.02, 14.35, 1.15, 0.72, 0.98, WP.stone],
  [-12.1, -0.96, 14.25, 1.25, 0.78, 1.05, WP.rockDark],
  [-14.1, -0.92, 14.45, 1.38, 0.88, 1.18, WP.stoneMoss],
  [-9.25, -1.05, 14.48, 0.95, 0.62, 0.85, WP.concrete],
]) {
  sculptedRock(westScene, tx, ty, tz, sx, sy, sz, tx * 7 + tz * 3, mat, tx * 0.4, true);
}
// 东侧公园断口(x=-10.05)厚实断裂混凝土隧道眉梁 + 顺坡自然覆土碎岩（彻底封遮下方黑缝，不再浮空几颗小石头！）
box(westScene, WP.tunnelDark, -9.98, -0.58, 16.35, 0.52, 0.72, 3.30, true);
box(westScene, M.soil,        -9.82, -0.18, 16.35, 0.78, 0.34, 3.35, true);
for (const bz of [15.2, 15.95, 16.75, 17.45]) {
  cylinder(westScene, WP.rustMetal, [-10.18, -0.72, bz], [-10.58, -0.88, bz + 0.05], 0.016, 5);
}
// 严密封堵地表山坡切口(z=15.35)与隧道眉梁/第2节车顶北缘(z=15.16, y=-1.48)之间的全部外视角斜缝，零透穿！
for (const [rx, ry, rz, sx, sy, sz, mat] of [
  [-10.18, -0.42, 15.05, 1.25, 0.95, 1.15, M.soil],
  [-10.55, -0.68, 15.12, 1.55, 1.25, 1.22, M.soil],
  [-11.15, -0.92, 15.08, 1.65, 1.38, 1.25, M.soil],
  [-11.85, -1.08, 15.02, 1.70, 1.35, 1.28, M.soil],
  [-12.55, -1.12, 14.95, 1.65, 1.30, 1.25, WP.rockDark],
  [-10.82, -1.28, 14.88, 1.48, 1.05, 1.12, WP.rockDark],
  [-11.55, -1.35, 14.85, 1.52, 1.08, 1.15, WP.stone],
  [-10.35, -1.18, 15.25, 1.05, 0.62, 0.85, WP.stoneMoss],
  [-10.18, -0.52, 17.15, 1.00, 0.72, 0.82, WP.stoneMoss],
]) {
  sculptedRock(westScene, rx, ry, rz, sx, sy, sz, rx * 5 + rz * 7, mat, rz * 0.3, true);
}
// 隐藏在山坡土岩内部深处的暗色混凝土隧道衬砌护背（仅在 z<=15.08 严密遮光，彻底杜绝岩缝透亮！）
box(westScene, WP.tunnelDark, -11.35, -1.25, 14.72, 2.75, 1.55, 0.68, false);
// 折断通风管 + 垂落电缆（车顶上方电缆严格保持在 y >= -1.44，绝不穿透银色车顶！）
cylinder(westScene, WP.rustMetal, [-7.30, -1.36, 9.20], [-10.25, -1.36, 9.20], 0.16, 8);
cylinder(westScene, WP.rustMetal, [-10.25, -1.36, 9.20], [-11.85, -3.05, 10.20], 0.15, 8);
for (const pts of [
  [[-10.25, -1.14, 11.4], [-10.05, -2.25, 11.9], [-10.22, -3.32, 11.6]],
  [[-10.22, -0.92, 15.45], [-10.58, -1.32, 15.65], [-10.95, -1.44, 15.85]],
  [[-10.22, -0.95, 16.55], [-10.62, -1.34, 16.68], [-11.08, -1.44, 16.60]],
]) {
  curve(westScene, M.dark, pts, 0.020, 12, 5);
}
// 地下站台西端自然向东倾泻的塌方泥石坡与碎裂瓷砖残壁（彻底替代生硬褐色方箱，严密封堵透穿且绝不露方角！）
for (const [mx, my, mz, sx, sy, sz, mat] of [
  // 后排深层交错土岩墙（彻底挡住后方视野，顶面严格低于地表西山斜坡）
  [-12.60, -2.65,  8.65, 3.20, 3.40, 2.75, M.soil],
  [-12.80, -2.60, 10.75, 3.30, 3.45, 2.85, M.soil],
  [-12.95, -2.68, 12.80, 3.25, 3.20, 2.65, M.soil],
  [-14.60, -2.75,  9.50, 3.60, 3.30, 3.40, WP.rockDark],
  [-14.70, -2.80, 12.40, 3.60, 3.15, 3.20, M.soil],
  [-11.85, -2.25, 14.15, 2.55, 2.15, 1.55, M.soil],
  [-13.55, -2.60, 14.10, 2.85, 2.25, 1.55, WP.rockDark],
  // 前排向东自然倾泻至站台边缘的塌方滑坡泥舌与棱角巨岩
  [-10.85, -3.05,  8.55, 2.05, 1.95, 1.95, M.soil],
  [-10.75, -2.85, 10.35, 2.15, 2.10, 2.10, M.soil],
  [-10.95, -2.95, 12.10, 2.10, 1.95, 2.05, M.soil],
  [-10.85, -3.15, 13.70, 1.95, 1.75, 1.75, WP.rockDark],
  [-11.35, -1.85,  9.20, 2.05, 1.65, 2.00, WP.rockDark],
  [-11.45, -1.85, 11.45, 2.10, 1.65, 2.15, M.soil],
  [-11.40, -1.95, 13.25, 1.95, 1.55, 1.75, WP.stone],
  // 滚落到站台西缘(x≈-10.1)的碎石与苔藓岩块
  [-10.20, -3.28,  9.45, 1.05, 0.72, 0.98, WP.stone],
  [-10.15, -3.22, 11.15, 1.15, 0.82, 1.08, WP.stoneMoss],
  [-10.35, -3.30, 12.85, 0.98, 0.68, 0.95, WP.concrete],
  [-10.28, -3.26, 14.05, 0.88, 0.62, 0.82, WP.stone],
]) {
  sculptedRock(westScene, mx, my, mz, sx, sy, sz, mx * 6 + mz * 8, mat, (mx + mz) * 0.45, true);
}
// 斜插在塌方泥堆中的折断地铁瓷砖残墙与崩落混凝土顶板碎块
const brokenTileWall = group(westScene, -10.52, -2.72, 10.85);
brokenTileWall.rotation.set(0.18, 0.24, -0.34);
box(brokenTileWall, WP.subTile, 0, 0, 0, 0.24, 1.48, 1.85, true);
box(brokenTileWall, WP.concrete, -0.10, -0.15, 0.12, 0.16, 1.25, 1.60, true);
for (const rz of [-0.55, 0.05, 0.58]) {
  cylinder(brokenTileWall, WP.rustMetal, [0.12, 0.45, rz], [0.42, 0.58, rz + 0.06], 0.015, 5);
}
const brokenPlatSlab = group(westScene, -10.65, -2.55, 13.05);
brokenPlatSlab.rotation.set(-0.22, -0.18, 0.46);
box(brokenPlatSlab, WP.tunnelDark, 0, 0, 0, 1.35, 0.22, 1.45, true);
for (const rz of [-0.4, 0.35]) {
  cylinder(brokenPlatSlab, WP.rustMetal, [0.65, 0, rz], [0.98, -0.12, rz + 0.04], 0.015, 5);
}
zone05ClickTarget('zone05_subwayCollapse', { objects: [brokenTileWall, brokenPlatSlab], label: '调查西行地铁隧道塌方处', onClick: checkSubwayCollapse });
// 地下站台西端塌方土坡、残墙碎块与隧道眉梁实体碰撞盒已统一在顶部 ZONE05_SHELL_BOXES 自注册
// 西侧车头被滑坡自然半埋的多层有机棱角泥土岩堆（彻底替代生硬方箱！）
// [Class 34] 塌方区倒伏赤松多图元碰撞组（21块sculptedRock泥石已由batchStatic noMerge保留自身紧贴球体碰撞体，此处补全倒伏赤松根球与枝干胶囊碰撞体）
const landslideColliderRoot = group(westScene, 0, 0, 0, '西坡塌方倒伏赤松碰撞组');
landslideColliderRoot.userData.noMerge = true;
const _lsCols = [];
for (const [mx, my, mz, sx, sy, sz, mat] of [
  [-17.05, -4.24 + 2.10 * 0.34, 15.75, 2.20, 2.10, 2.20, M.soil],
  [-16.45, -4.24 + 2.15 * 0.34, 15.85, 2.30, 2.15, 2.30, M.soil],
  [-16.90, westTerrainY(-16.90, 15.35) + 1.85 * 0.05, 15.35, 2.00, 1.85, 2.05, WP.rockDark],
  [-17.35, -4.24 + 1.65 * 0.34, 16.30, 1.80, 1.65, 1.65, WP.stone],
  [-15.95, -4.24 + 1.50 * 0.36, 16.75, 1.75, 1.50, 1.70, WP.stoneMoss],
  [-16.20, westTerrainY(-16.20, 16.70) + 1.25 * 0.05, 16.70, 1.55, 1.25, 1.60, WP.stone],
]) {
  sculptedRock(westScene, mx, my, mz, sx, sy, sz, mx * 5 + mz * 9, mat, mx * 0.6, true);
}

// 【自然半埋第 2 节车厢西端车头的塌方泥石与断裂顶板（严格避开中东段车厢内部与车顶逃生天窗，零穿模！）】
// 1) 斜搭在北侧滑坡面与车头西缘之间的折断混凝土顶板（让出东侧天窗区域）
// [Class 72 / 2A] 折断混凝土顶板贴合滑坡面抬升至坡表上方（杜绝棕色泥皮斜切穿透与底面露钢筋），并标记 kind: 'climbable' 供玩家顺坡下行探索地铁逃生口
const roofSlabY = westTerrainY(-14.25, 14.35) + 0.22;
const roofSlab = group(westScene, -14.25, roofSlabY, 14.35);
roofSlab.rotation.order = 'YXZ';
roofSlab.rotation.set(0.56, -0.14, 0.14);
box(roofSlab, toon(0x5a5e62, { paint: 'cement' }), 0, 0, 0, 2.65, 0.26, 2.45, true);
roofSlab.userData.noMerge = true;
roofSlab.userData.colliders = [{ id: 'collapsed_roof_slab', kind: 'climbable', shape: 'obb', center: [0, 0, 0], size: [2.65, 0.26, 2.45] }];
HKProps.tagPropSource(roofSlab, 'zone05/roofSlab');
zone05RegisterColliderRoot(roofSlab, 'zone05/roofSlab');
for (const sz of [-0.78, 0, 0.78]) cylinder(roofSlab, WP.rustMetal, [1.30, 0.0, sz], [1.68, 0.02, sz + 0.04], 0.018, 5);
// 2) 仅堆叠在车头西侧(x <= -14.4)与北坡侧缘的立体巨岩泥堆，绝不穿进车厢内部或压埋天窗！
for (const [mx, my, mz, sx, sy, sz, mat] of [
  [-15.30, westTerrainY(-15.30, 15.60) + 1.25 * 0.04, 15.60, 1.90, 1.25, 1.60, M.soil],       // 覆盖车头西缘的滑坡泥堆
  // [-15.8, -4.24, 16.3] 堵车头巨岩已升级为 HKProps.buildLandscapeRocks('landslideRock') 多球体碰撞体
  [-15.20, westTerrainY(-15.20, 16.55) + 1.32 * 0.04, 16.55, 1.50, 1.32, 1.45, WP.rockDark],  // 车头顶缘棱角巨岩
  [-15.60, -4.24 + 1.15 * 0.36, 17.05, 1.35, 1.15, 1.25, WP.stone],     // 车头前滚落进水的青灰巨石
  [-12.15, westTerrainY(-12.15, 14.35) + 0.04, 14.35, 0.96, 0.72, 0.92, WP.concrete],  // 北侧滑坡脚碎水泥块（避开 roofSlab 零穿模）
]) {
  sculptedRock(westScene, mx, my, mz, sx, sy, sz, mx * 7 + mz * 5, mat, mx * 0.5, true);
}
// 3) 紧贴整个 ~38° 滑坡面半埋分布的厚重立体山岩与泥土草皮块（严格不越出西/南剖面，零悬空！）
for (const [rx, rz, sx, sy, sz, mat] of [
  [-17.60, 14.30, 1.50, 1.28, 1.40, WP.stoneMoss], [-16.15, 13.55, 1.12, 0.96, 1.04, WP.concrete],
  [-18.15, 13.20, 1.32, 1.14, 1.24, WP.rockDark],  [-15.05, 13.45, 1.02, 0.86, 0.94, WP.stone],
  [-12.50, 14.50, 0.90, 0.78, 0.86, WP.concrete],  [-16.75, 16.65, 1.35, 1.15, 1.25, WP.stone],
]) {
  const gy = westTerrainY(rx, rz);
  const ryPos = (rz > 16.0 && gy < -2.4) ? (-4.24 + sy * 0.34) : (gy + sy * 0.06);
  sculptedRock(westScene, rx, ryPos, rz, sx, sy, sz, rx * 7 + rz * 3, mat, rx * 0.6, true);
}
// [HKProps 统一资产库重构] 3 处塌方区主巨岩改由 HKProps.buildLandscapeRocks('landslideRock') 构建（严格贴地零悬空、不越出剖面）
zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
  variant: 'landslideRock', climbable: false,
  x: -17.65, y: -4.24, z: 16.45, ry: 0.45,
  sx: 1.75, sy: 1.50, sz: 1.65, seed: 581, weathering: 0.78, name: '塌方区巨岩1',
}));
zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
  variant: 'landslideRock', climbable: false,
  x: -16.40, y: slopeGroundY(-16.40, 15.10, 0.60, 0.08), z: 15.10, ry: -0.32,
  sx: 1.50, sy: 1.28, sz: 1.40, seed: 582, weathering: 0.75, name: '塌方区巨岩2',
}));
zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
  variant: 'landslideRock', climbable: false,
  x: -15.85, y: -4.24, z: 16.35, ry: 0.22,
  sx: 2.05, sy: 1.85, sz: 2.00, seed: 583, weathering: 0.82, name: '堵死车头泥石巨岩',
}));
// [Class 79] 塌方裸露泥坡散落细碎泥块与砾石（<0.35m 纯表层凹凸细节，彻底打破光面塑料感）
for (const [cx, cz, cs, cMat] of [
  [-17.4, 13.6, 0.24, M.soil], [-16.6, 13.1, 0.20, WP.rockDark], [-15.9, 13.5, 0.26, M.soil],
  [-15.1, 13.0, 0.19, WP.stone], [-14.4, 13.8, 0.23, M.soil], [-13.5, 13.9, 0.22, WP.rockDark],
  [-12.8, 13.6, 0.25, M.soil], [-12.1, 14.2, 0.21, WP.stone], [-17.8, 14.3, 0.27, WP.rockDark],
  [-16.2, 14.1, 0.22, M.soil], [-14.8, 14.4, 0.24, WP.stone], [-13.1, 14.5, 0.20, M.soil],
  [-11.5, 14.4, 0.22, WP.rockDark], [-15.5, 12.7, 0.18, M.soil],
]) {
  const cy = westTerrainY(cx, cz);
  sculptedRock(westScene, cx, cy + cs * 0.18, cz, cs * 1.25, cs * 0.56, cs * 1.05, cx * 13 + cz * 7, cMat, cx * 1.4, false);
}
// [HKProps 统一植被资产] 塌方滑坡面蕨类与青苔改用 buildGroundFlora
for (let si = 0; si < 5; si++) {
  // 塌方坡青苔岩3 从 (-15.2, 14.2) 移至 (-16.05, 14.75)，彻底避开倒伏赤松主干零穿模
  const [tx, tz, sc] = [[-17.4, 14.5, 0.80], [-15.8, 13.8, 0.72], [-16.05, 14.75, 0.65], [-11.4, 14.1, 0.58], [-17.2, 16.2, 0.72]][si];
  const ty = Math.max(westTerrainY(tx, tz), (tx > -15.2 && tx < -11.2 && tz > 15.2) ? -1.22 : -99);
  zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
    variant: 'mossBoulder', climbable: true, x: tx, y: ty, z: tz, ry: tx * 1.3,
    sx: sc * 1.15, sy: sc * 0.62, sz: sc * 0.95, seed: 700 + si, weathering: 0.68,
    name: '塌方坡青苔岩' + (si + 1),
  }));
  const fpx = tx + 0.12, fpz = tz - 0.08, mpx = tx - 0.14, mpz = tz + 0.10;
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'fern', x: fpx, y: westTerrainY(fpx, fpz), z: fpz, ry: si * 1.3, scale: sc * 0.88, seed: 600 + si, weathering: 0.62, slopeNormal: westSlopeNormal(fpx, fpz), name: '塌方坡蕨类' + (si + 1) }));
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'moss', x: mpx, y: westTerrainY(mpx, mpz), z: mpz, ry: si * 1.7, scale: sc * 0.82, seed: 610 + si, weathering: 0.68, slopeNormal: westSlopeNormal(mpx, mpz), name: '塌方坡青苔' + (si + 1) }));
}
// 4) 崖口一棵连根拔起、自然搭架在折断混凝土顶板上表面的老赤松（严格沿 roofSlab 上平面抬升，零穿模零悬空）
// [Class 77] 主干碰撞体直接由与 taper() 相同的 CatmullRomCurve3 分 8 段等参采样，彻底杜绝直线弦偏移；根球碰撞由下方 sculptedRock(..., true) 唯一承载，删除重复悬空大球！
{
  roofSlab.updateMatrixWorld(true);
  const _slabUp = new T.Vector3(0, 1, 0).applyQuaternion(roofSlab.quaternion).normalize();
  const _slabTopCtr = roofSlab.position.clone().addScaledVector(_slabUp, 0.13);
  const _slabTopY = (x, z) => _slabTopCtr.y - (_slabUp.x * (x - _slabTopCtr.x) + _slabUp.z * (z - _slabTopCtr.z)) / Math.max(0.25, _slabUp.y);
  const p0 = [-16.40, westTerrainY(-16.40, 13.15) + 0.22, 13.15];
  const p1 = [-15.05, Math.max(westTerrainY(-15.05, 14.05) + 0.26, _slabTopY(-15.05, 14.05) + 0.20), 14.05];
  const p2 = [-13.55, Math.max(westTerrainY(-13.55, 14.55) + 0.28, _slabTopY(-13.55, 14.55) + 0.16), 14.55];
  const p3 = [-12.20, Math.max(westTerrainY(-12.20, 14.95) + 0.30, _slabTopY(-12.20, 14.95) + 0.12), 14.95];
  const pinePts = [p0, p1, p2, p3];
  const pineRadii = [0.21, 0.15, 0.10, 0.025];
  taper(westScene, WP.barkPine, pinePts, pineRadii, { steps: 16, sides: 7, rugged: 0.14 });
  // [Class 59] 所有分枝与根须严禁 2 点直线圆锥，必须 ≥3 点弯曲且高于顶板平面零穿模
  taper(westScene, WP.barkPine, [p1, [-15.35, p1[1] + 0.26, 14.40], [-15.65, p1[1] + 0.44, 14.78]], [0.095, 0.050, 0.012], { steps: 10, sides: 6 });
  taper(westScene, WP.barkPine, [p2, [-13.15, p2[1] + 0.24, 15.08], [-12.80, p2[1] + 0.42, 15.55]], [0.075, 0.042, 0.010], { steps: 8, sides: 6 });
  // 泥土根球团（sculptedRock(..., true) 自带精确贴合碰撞体）+ 4 条自然弯曲下扎入土的收尖根系
  sculptedRock(westScene, p0[0] - 0.14, p0[1] - 0.04, p0[2] - 0.10, 0.56, 0.42, 0.52, 591, M.soil, 0.8, true);
  for (let r = 0; r < 4; r++) {
    const a = -0.9 + r * 0.78;
    const rx1 = p0[0] - 0.18 + Math.cos(a) * 0.20, rz1 = p0[2] - 0.12 + Math.sin(a) * 0.20;
    const rx2 = p0[0] - 0.28 + Math.cos(a) * 0.38, rz2 = p0[2] - 0.20 + Math.sin(a) * 0.36;
    const gy2 = westTerrainY(rx2, rz2);
    taper(westScene, M.root, [
      p0,
      [rx1, Math.max(gy2 + 0.06, p0[1] - 0.05), rz1],
      [rx2, gy2 - 0.12, rz2],
    ], [0.075, 0.036, 0.005], { steps: 9, sides: 6, rugged: 0.08 });
  }
  // 倒伏赤松主干 8 段曲线精确采样胶囊碰撞体（与 taper() 视觉曲面同源零错位）
  const pineCurve = new T.CatmullRomCurve3(pinePts.map((pt) => V(...pt)));
  const pineSegN = 8;
  for (let k = 0; k < pineSegN; k++) {
    const u0 = k / pineSegN, u1 = (k + 1) / pineSegN, uMid = (u0 + u1) * 0.5;
    const c0 = pineCurve.getPoint(u0), c1 = pineCurve.getPoint(u1);
    const pr = uMid * (pineRadii.length - 1);
    const ri = Math.min(pineRadii.length - 2, Math.floor(pr));
    const rad = Math.max(0.035, pineRadii[ri] + (pineRadii[ri + 1] - pineRadii[ri]) * (pr - ri));
    _lsCols.push({
      id: `ls_pine_seg${k}`, shape: 'capsule', kind: 'solid',
      p0: [+c0.x.toFixed(4), +c0.y.toFixed(4), +c0.z.toFixed(4)],
      p1: [+c1.x.toFixed(4), +c1.y.toFixed(4), +c1.z.toFixed(4)],
      radius: +rad.toFixed(4),
    });
  }
}
landslideColliderRoot.userData.colliders = _lsCols;
HKProps.tagPropSource(landslideColliderRoot, 'zone05/landslideCluster');
zone05RegisterColliderRoot(landslideColliderRoot, 'zone05/landslideCluster');

// 【与银绿昭和地铁完全统一的高精逃生天窗 + 3 块稳固停放、可手动拿起丢弃的塌方落石！】
const subHatchCenter = V(-13.37, -1.52, wTrackZ);
const subHatchFrame = group(westScene, subHatchCenter.x, subHatchCenter.y, subHatchCenter.z, '地铁车顶逃生天窗');
// 银灰车顶同色金属围框 + 深灰橡胶防水密封条（严密贴合车顶镂空洞，风格与车身100%统一！）
box(subHatchFrame, EM.subwaySilver, 0, 0.03, -0.45, 0.98, 0.08, 0.09, true);
box(subHatchFrame, EM.subwaySilver, 0, 0.03,  0.45, 0.98, 0.08, 0.09, true);
box(subHatchFrame, EM.subwaySilver, -0.45, 0.03, 0, 0.09, 0.08, 0.90, true);
box(subHatchFrame, EM.subwaySilver,  0.45, 0.03, 0, 0.09, 0.08, 0.90, true);
box(subHatchFrame, M.dark, 0, 0.072, -0.42, 0.90, 0.014, 0.03);
box(subHatchFrame, M.dark, 0, 0.072,  0.42, 0.90, 0.014, 0.03);
// 铰接在西侧的银灰青绿双色昭和列车逃生天窗盖（带通风百叶格、青绿装饰线、不锈钢铰链与内嵌拉手！）
const hatchLidPivot = group(westDynamic, subHatchCenter.x - 0.44, subHatchCenter.y + 0.075, subHatchCenter.z, '地铁天窗盖转轴');
rounded(hatchLidPivot, EM.subwaySilver, 0.44, 0.025, 0, 0.90, 0.05, 0.86, 0.015);
box(hatchLidPivot, EM.subwayTeal, 0.44, 0.052, 0, 0.78, 0.012, 0.14);
for (const rz of [-0.26, -0.18, 0.18, 0.26]) box(hatchLidPivot, M.cold, 0.44, 0.054, rz, 0.68, 0.016, 0.035);
box(hatchLidPivot, M.steel, 0.02, 0.03, -0.26, 0.06, 0.04, 0.09, true);
box(hatchLidPivot, M.steel, 0.02, 0.03,  0.26, 0.06, 0.04, 0.09, true);
box(hatchLidPivot, M.steel, 0.76, 0.065, 0.00, 0.05, 0.045, 0.20, true); // 不锈钢拉手
let hatchOpenTarget = 0, hatchOpenCur = 0;
const hatchStones = [];
// 3 块稳压在银灰天窗盖上的 HKProps 塌方落石（静态多球碰撞体，概览模式点击即可逐块搬开）
const hatchStoneSpecs = [
  { p: V(-13.56, -1.39, 16.08), sx: 0.42, sy: 0.28, sz: 0.36, ry: 0.4, seed: 621 },
  { p: V(-13.15, -1.39, 16.48), sx: 0.39, sy: 0.26, sz: 0.35, ry: 1.7, seed: 622 },
  { p: V(-13.34, -1.39, 16.26), sx: 0.36, sy: 0.24, sz: 0.32, ry: 2.8, seed: 623 },
];
for (let i = 0; i < hatchStoneSpecs.length; i++) {
  const sp = hatchStoneSpecs[i];
  const rockRes = zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
    variant: 'rubbleStone', x: sp.p.x, y: sp.p.y, z: sp.p.z, ry: sp.ry,
    sx: sp.sx, sy: sp.sy, sz: sp.sz, seed: sp.seed, weathering: 0.72,
    name: '天窗落石' + (i + 1),
  }));
  hatchStones.push(rockRes.root);
}
function hatchRemaining() {
  let cnt = 0;
  for (const s of hatchStones) if (s && s.parent && s.visible) cnt++;
  return cnt;
}
function toggleHatchLid() {
  const remaining = hatchRemaining();
  if (remaining > 0) {
    if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) InteractionSystem.showToast(`天窗盖被 ${remaining} 块碎石死死压住了！点击搬开压在天窗上的落石即可掀开。`, 3200);
    if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('stone', 0.45, subHatchCenter);
    return false;
  }
  hatchOpenTarget = hatchOpenTarget > 0.5 ? 0 : 1;
  if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('metal', 0.65, subHatchCenter);
  if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) InteractionSystem.showToast(hatchOpenTarget > 0.5 ? '吱呀一声掀开了锈蚀的列车逃生天窗！露出下方中空的车厢内部，直接走进去即可落入地铁！' : '你把列车逃生天窗重新盖合上了。', 3200);
  return true;
}
for (let i = 0; i < hatchStones.length; i++) {
  const stone = hatchStones[i];
  zone05ClickTarget('zone05_hatchStone' + (i + 1), {
    object: stone, label: '搬开压住天窗的落石',
    onClick: () => {
      if (!stone.parent) return false;
      if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.disposeProp === 'function') window.HKRuntime.lifecycle.disposeProp(stone);
      else { stone.visible = false; if (stone.parent) stone.parent.remove(stone); }
      if (typeof AudioEngine !== 'undefined' && AudioEngine.impact) AudioEngine.impact('stone', 0.45, subHatchCenter);
      if (typeof InteractionSystem !== 'undefined' && InteractionSystem.showToast) InteractionSystem.showToast(`搬开了一块压在天窗上的落石，还剩 ${hatchRemaining()} 块。`, 2200);
      return true;
    },
  });
}
zone05ClickTarget('zone05_hatchLid', { object: hatchLidPivot, label: '掀开/盖合地铁逃生天窗', onClick: toggleHatchLid });
animators.push((t) => {
  hatchOpenCur = mix(hatchOpenCur, hatchOpenTarget, 0.10);
  hatchLidPivot.rotation.z = hatchOpenCur * 1.68;
});

// 【叙事道具 + 轨道浅青积水 + 水边幽蓝荧光蘑菇 + 2 条荧光游鱼】
// 半埋破损「港南方面」站牌（HKProps.buildStreetPost warningSign 资产取代手写板）
const mudSignProp = zone05Adopt(westScene, HKProps.buildStreetPost(westScene, {
  variant: 'warningSign', damageMode: 'bentNeck', x: -9.95, y: -3.35, z: 14.05, ry: 0.62,
  seed: 566, weathering: 0.82, name: '半埋的港南方面破损站牌',
}));
zone05ClickTarget('zone05_subwaySign', { object: mudSignProp.root, label: '查看半埋的「港南方面」碎站牌', onClick: checkSubwaySign });
// [HKProps v3.2] 地下站台绿垃圾桶：直立贴地站台面 y = -3.35（残存站台顶面），显式 xyz 供 audit 校验
const { root: trashBin } = zone05Adopt(westScene, HKProps.buildUtilityBins(westScene, {
  x: -8.75, y: -3.35, z: 11.45, ry: 0.65,
  variant: 'streetBin', seed: 505, weathering: 0.72, name: '地下站台旧绿垃圾桶',
}));
// 湿站台/左侧塌方岩坡的荧光菌菇群（Tier-1 解耦自发光+贴地柔光盘，同屏全部 100% 统一发光、彻底移出积水沟！）
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'cluster', mode: 'bio', x: -9.75, y: -3.35, z: 9.55, ry: 0.30, scale: 1.08, seed: 543, weathering: 0.25, name: '地下站台荧光菌菇A' }));
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'bellLantern', mode: 'bio', x: -8.45, y: -3.35, z: 13.35, ry: 1.40, scale: 1.12, seed: 544, weathering: 0.25, name: '地下站台荧光菌菇B' }));
zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, { variant: 'cluster', mode: 'bio', x: -10.40, y: -3.35, z: 13.80, ry: 2.10, scale: 1.08, seed: 554, weathering: 0.25, name: '地下站台荧光菌菇C' }));
// 左侧暗区塌方岩坡与干湿岩阶（全部高于水面 -4.10m，照亮左侧暗区、与下方水沟鱼群彻底分离生态位）
const leftSlopeBioCoords = [
  [-17.55, 14.85, 1.15, 'cluster', 550],
  [-16.45, 13.85, 1.12, 'bellLantern', 551],
  [-14.85, 13.65, 1.10, 'cluster', 552],
];
for (let mi = 0; mi < leftSlopeBioCoords.length; mi++) {
  const [mx, mz, msc, mvar, mseed] = leftSlopeBioCoords[mi];
  zone05Adopt(westScene, HKProps.buildBioMushrooms(westScene, {
    variant: mvar, mode: 'bio', x: mx, y: westTerrainY(mx, mz), z: mz,
    ry: mi * 1.15, scale: msc, seed: mseed, weathering: 0.25, name: '左侧岩坡荧光菌菇' + (mi + 1),
  }));
}
// 沉没车厢内部柔光（仅 1 盏车厢中心泛光，与各簇菌菇自带 3D 实光协同，总数严格 <= 16 槽零饥饿）
if (window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
  window.HKLightingFX.registerEmitter(westDynamic, 'cave_ambient_bio', {
    pos: [-12.8, -2.70, 16.3], color: 0x42f8e0, maxIntensity: 4.2, distance: 8.2, decay: 1.55, priority: 2, floorY: -4.20, seed: 557,
  });
}
// 扩展西南地下岩石角落清澈积水潭（水沟专留给资产库原生发光鱼群自由游动，零蘑菇混摆）
waterSurface([[-19.22, 12.65], [-7.26, 12.65], [-7.26, 17.95], [-19.22, 17.95]], -4.10, 'interior');
// [HKProps 统一资产库] 地下积水潭 5 条溶洞发光鱼（资产库原生绑定昼夜自发光鱼身、水下光晕与水面柔光盘，全群 100% 均匀发光）
for (let fi = 0; fi < 5; fi++) {
  const [cx, cz] = [
    [-14.35, 17.15],
    [-13.45, 17.40],
    [-12.55, 17.20],
    [-11.65, 17.42],
    [-13.05, 16.95],
  ][fi];
  zone05Adopt(westDynamic, HKProps.buildBioFish(westDynamic, {
    variant: 'caveGhost',
    x: cx, y: -4.13, z: cz,
    scale: 1.04 + (fi % 3) * 0.06,
    seed: 545 + fi,
    phase: fi * 1.4,
    swimPath: { cx, cy: -4.13, cz, rx: 0.58 + (fi % 3) * 0.14, rz: 0.20, speed: 0.72 + fi * 0.12, phase: fi * 1.4, figure8: true },
    name: '溶洞荧光鱼' + (fi + 1),
  }));
}
// 车厢南侧浅水带 2 条溶洞发光鱼同样走 HKProps.buildBioFish 统一资产
for (let fi = 0; fi < 2; fi++) {
  const bx = -10.2 + fi * 1.35;
  const bz = 17.42 + fi * 0.14;
  zone05Adopt(westDynamic, HKProps.buildBioFish(westDynamic, {
    variant: 'caveGhost',
    x: bx, y: -4.16, z: bz,
    scale: 0.96 + fi * 0.08,
    seed: 558 + fi,
    phase: fi * 2.5,
    swimPath: { cx: bx, cy: -4.16, cz: bz, rx: 0.95, rz: 0.22, speed: 0.58 + fi * 0.12, phase: fi * 2.5, figure8: false },
    name: '地下车厢荧光鱼' + (fi + 1),
  }));
}

// ---------- 3. 四层植被（金黄古银杏 + 苍绿山松 + 灌木芒草 + 蕨类野花爬藤） ----------
const westLeafMat = toon(0xffffff, { paint: 'leaf', wind: .052, vertices: true, side: T.DoubleSide });
const westCoreMat = toon(0xffffff, { paint: 'canopy', wind: .052, vertices: true });
const ginkgoGold  = [0xb88224, 0xd49d30, 0xe8ba40, 0xf5d25c, 0xfbe588].map((c) => new T.Color(c));
// 保留轻量调色板供下游分区 window.__westKit 引用（本区植被已 100% 迁移至 HKProps.buildGroundFlora / buildRiverbankProps）
const pineGreen   = [0x2c4b34, 0x396040, 0x4a774e, 0x5d8d5e, 0x74a470].map((c) => new T.Color(c));
const bushGreen   = [0x4c6e3b, 0x5e8447, 0x739c55, 0x89b264, 0x9fc474].map((c) => new T.Color(c));
const susukiPlumeCol = new T.Color(0xe6d9b8), susukiBladeCol = new T.Color(0x9ea862);
const flowerCols = [new T.Color(0xf6f3e8), new T.Color(0xd5b6e8), new T.Color(0xf2d96b)];
const unitIco = new T.IcosahedronGeometry(1, 2).attributes.position;
// [Class 52] 全面废除旧式低模手写植被/灌木球（addCohesiveCanopy / foliageBuffer / fern / tuft / moss），
// 100% 统一由 core/props/foliage_erosion.js 资产库 buildHeroTrees / buildGroundFlora / buildRiverbankProps 构建！
// 斜坡地形周向贴地高程采样：沿底座半径 8 方位取最低地形高程并微嵌土表，彻底消除斜坡树根/植被/岩石悬空
function slopeGroundY(cx, cz, radius = 0.55, extraSink = 0.05) {
  let minY = westTerrainY(cx, cz);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const sy = westTerrainY(cx + Math.cos(a) * radius, cz + Math.sin(a) * radius);
    if (sy < minY) minY = sy;
  }
  return minY - extraSink;
}
function westSlopeNormal(cx, cz, eps = 0.20) {
  const gx = (westTerrainY(cx + eps, cz) - westTerrainY(cx - eps, cz)) / (2 * eps);
  const gz = (westTerrainY(cx, cz + eps) - westTerrainY(cx, cz - eps)) / (2 * eps);
  const n = new T.Vector3(-gx, 1, -gz).normalize();
  return [n.x, n.y, n.z];
}

zone05Adopt(westScene, HKProps.buildHeroTrees(westScene, {
  variant: 'ginkgo', x: -18.05, y: slopeGroundY(-18.05, -5.75, 0.58, 0.06), z: -5.75,
  ry: 2.35, scale: 1.15, seed: 501, weathering: 0.42, name: '神社古银杏神木',
}));
zone05Adopt(westScene, HKProps.buildHeroTrees(westScene, {
  variant: 'deadTree', x: -18.55, y: slopeGroundY(-18.55, -2.85, 0.45, 0.06), z: -2.85,
  ry: 0.60, scale: 0.72, seed: 503, weathering: 0.48, name: '西坡雷击古枯树',
}));
zone05Adopt(westScene, HKProps.buildHeroTrees(westScene, {
  variant: 'pine', x: -9.55, y: slopeGroundY(-9.55, -2.15, 0.48, 0.06), z: -2.15,
  ry: -1.10, scale: 0.60, seed: 502, weathering: 0.45, name: '东侧山腰苍松',
}));
// 山头主景树组合：仅保留南坡苍翠赤松（按用户要求已移除西坡秋日红枫与拜殿东侧古樱，保持陡坡干净无底座悬边）
zone05Adopt(westScene, HKProps.buildHeroTrees(westScene, {
  variant: 'pine', x: -16.45, y: slopeGroundY(-16.45, 6.95, 0.50, 0.06), z: 6.95,
  ry: 2.05, scale: 0.72, seed: 506, weathering: 0.44, name: '南坡苍翠赤松',
}));

// [Class 77 · 空间净空唯一事实来源] 共享实体设施禁区表，供所有程序化植被循环自动避让，彻底杜绝花草穿透手水舍/长椅/公告栏/踏步石
const ZONE05_SOLID_FOOTPRINTS = [
  { name: '拜殿主体', x: -15.15, z: -3.35, rx: 2.55, rz: 2.40 },
  { name: '展望台木平台', x: -11.90, z: 11.90, rx: 1.55, rz: 2.05 },
  { name: '拜殿竹笕手水舍', x: -15.90, z: 1.90, r: 1.15 },
  { name: '拜殿祈愿绘马架', x: -17.95, z: 0.15, r: 1.05 },
  { name: '西侧蹲坐狛狐石像', x: -16.45, z: -0.05, r: 0.72 },
  { name: '东侧风化狛狐石像', x: -13.85, z: -0.05, r: 0.72 },
  { name: '展望台木长椅', x: -13.95, z: 11.85, r: 1.12 },
  { name: 'ひかり坂全景案内公告栏', x: -14.55, z: 10.10, r: 1.10 },
  { name: '展望台投币双筒望远镜', x: -11.08, z: 10.85, r: 0.65 },
  { name: '山腰莲座地藏小龛', x: -10.25, z: 1.45, r: 0.78 },
  { name: '参道入口石灯笼', x: -8.75, z: 1.55, r: 0.65 },
  { name: '参道山腰古石灯笼', x: -13.35, z: 2.05, r: 0.65 },
  { name: '山腰东北青苔巨石', x: -13.15, z: 0.75, r: 1.15 },
  // 踏步石（上段 + 下段），防止程序化野草/蒲公英穿出踏步石表面
  { name: '踏步石U1', x: -15.35, z: 0.55, r: 0.45 }, { name: '踏步石U2', x: -16.10, z: 0.90, r: 0.45 },
  { name: '踏步石U3', x: -16.85, z:  0.72, r: 0.45 }, { name: '踏步石U4', x: -17.60, z: 1.15, r: 0.45 },
  { name: '踏步石U5', x: -18.35, z:  1.45, r: 0.45 }, { name: '踏步石U6', x: -18.95, z: 1.65, r: 0.45 },
  { name: '踏步石L1', x: -12.15, z:  6.45, r: 0.45 }, { name: '踏步石L2', x: -12.55, z: 7.55, r: 0.45 },
  { name: '踏步石L3', x: -13.05, z:  8.65, r: 0.45 }, { name: '踏步石L4', x: -13.35, z: 9.65, r: 0.45 },
];
const isClearOfZone05Solids = (x, z, floraR = 0.28) => {
  for (const s of ZONE05_SOLID_FOOTPRINTS) {
    if (s.rx != null) {
      if (Math.abs(x - s.x) < s.rx + floraR && Math.abs(z - s.z) < s.rz + floraR) return false;
    } else if (Math.hypot(x - s.x, z - s.z) < s.r + floraR) {
      return false;
    }
  }
  return true;
};

// [Class 52 · 统一植被资产库] 100% 替换为 512 手绘透明叶片图集 + GPU 七天气风动资产（零低模三角灌木球）
// 1) 山坡灌木与野蔷薇丛（wildShrub ×4 + wildRoseBush ×2，严格避开手水舍/公告栏/塌方倒伏赤松零穿模）
for (let i = 0; i < 6; i++) {
  const [bx, bz, sc, kind] = [
    [-18.20,  4.60, 1.05, 'wildShrub'],
    [-17.40, 14.50, 1.10, 'wildShrub'],
    [-13.65,  8.25, 0.96, 'wildShrub'],
    [-17.45, 12.15, 0.92, 'wildShrub'],
    [-18.40,  8.80, 0.95, 'wildRoseBush'],
    [-17.85,  3.15, 0.88, 'wildRoseBush'],
  ][i];
  if (kind === 'wildRoseBush') {
    zone05Adopt(westScene, HKProps.buildRiverbankProps(westScene, {
      variant: 'wildRoseBush', x: bx, y: slopeGroundY(bx, bz, 0.36, 0.04), z: bz,
      ry: i * 1.15, scale: sc, seed: 630 + i, weathering: 0.45, name: '西山野蔷薇灌木' + (i + 1),
    }));
  } else {
    zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, {
      variant: 'wildShrub', x: bx, y: westTerrainY(bx, bz), z: bz,
      ry: i * 1.35, scale: sc, seed: 630 + i, weathering: 0.48, slopeNormal: westSlopeNormal(bx, bz), name: '西山野生灌木丛' + (i + 1),
    }));
  }
}

// 2) 山坡芒草丛（susukiClump ×6）
for (let i = 0; i < 6; i++) {
  const [sx, sz] = [[-16.2, 7.6], [-16.35, 10.25], [-11.4, 7.2], [-17.6, 11.4], [-17.4, 9.6], [-10.6, 8.6]][i];
  zone05Adopt(westScene, HKProps.buildRiverbankProps(westScene, {
    variant: 'susukiClump', x: sx, y: slopeGroundY(sx, sz, 0.28, 0.03), z: sz,
    ry: i * 1.05, scale: 0.86 + (i % 3) * 0.08, seed: 640 + i, weathering: 0.42, name: '西山芒草丛' + (i + 1),
  }));
}

// 3) 3D 曲率手绘蕨类（fern ×12）
for (let i = 0; i < 12; i++) {
  const [fx, fz, sc] = [
    [-8.15, 0.85, 0.92], [-11.55, 1.45, 0.85], [-12.60, 1.80, 0.96], [-12.40, -0.75, 0.88],
    [-17.95, -1.65, 0.95], [-15.65, 9.25, 0.82], [-10.40, 14.50, 0.88], [-9.10, 12.20, 0.80],
    [-15.20, 7.00, 0.98], [-16.90, 9.60, 0.90], [-8.40, 0.40, 0.78], [-8.20, 13.60, 0.76],
  ][i];
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, {
    variant: 'fern', x: fx, y: westTerrainY(fx, fz), z: fz,
    ry: i * 0.95, scale: sc, seed: 650 + i, weathering: 0.46, slopeNormal: westSlopeNormal(fx, fz), name: '西山林下蕨类' + (i + 1),
  }));
}

// 4) V脊手绘野草簇（grassTuft ×26）+ 蒲公英野花（dandelion ×10），严格避开拜殿、石阶、观景台与东侧参道
{
  let tuftIdx = 0, dandIdx = 0;
  for (let i = 0; i < 64 && (tuftIdx < 26 || dandIdx < 10); i++) {
    const tx = -18.5 + ((i * 1.6180339) % 1) * 10.6;
    const tz = -6.2 + ((i * 0.754877) % 1) * 20.4;
    if (!isClearOfZone05Solids(tx, tz, 0.30)) continue;
    if (tx > -14.8 && tx < -8.2 && tz > 2.2 && tz < 6.4) continue;
    if (tx > -9.05 && tz < -1.0) continue;
    const gy = westTerrainY(tx, tz);
    const sn = westSlopeNormal(tx, tz);
    if (i % 3 === 0 && dandIdx < 10) {
      zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, {
        variant: 'dandelion', x: tx, y: gy, z: tz, ry: i * 1.1,
        scale: 0.85 + (dandIdx % 3) * 0.12, seed: 670 + dandIdx, weathering: 0.35,
        slopeNormal: sn, name: '西山蒲公英' + (++dandIdx),
      }));
    } else if (tuftIdx < 26) {
      zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, {
        variant: 'grassTuft', x: tx, y: gy, z: tz, ry: i * 1.7,
        scale: 0.82 + (tuftIdx % 4) * 0.10, seed: 690 + tuftIdx, weathering: 0.44,
        slopeNormal: sn, name: '西山野草簇' + (++tuftIdx),
      }));
    }
  }
}

// 5) 孢子青苔毯（moss ×8）
for (let i = 0; i < 8; i++) {
  const [mx, mz, sc] = [
    [-10.1, 3.2, 0.88], [-11.8, 3.6, 0.80], [-14.2, -1.1, 0.92], [-12.9, -1.5, 0.80],
    [-9.4, 13.4, 0.84], [-9.4, 15.8, 0.76], [-8.5, 1.2, 0.78], [-8.6, 7.2, 0.74],
  ][i];
  zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, {
    variant: 'moss', x: mx, y: westTerrainY(mx, mz), z: mz,
    ry: i * 1.25, scale: sc, seed: 730 + i, weathering: 0.56, slopeNormal: westSlopeNormal(mx, mz), name: '西山石畔青苔' + (i + 1),
  }));
}

// ---------- 4. 中区：风化石阶 + 明神鸟居 + 高精莲座斗笠地藏龛 + 石灯笼 ----------
// [HKProps 统一资产库重构] 参道 18 级风化石阶改由 HKProps.buildStoneStairs 构建，自带逐级 climbable 旋转 OBB 精确碰撞
{
  const shrineStairSteps = [];
  for (let i = 0; i < 18; i++) {
    const f = i / 17;
    const sx = -8.55 - f * 5.85;
    const sz = 4.95 - smoothstep(0, 1, f) * 1.55 + Math.sin(i * 0.9) * 0.04;
    const sy = westTerrainY(sx, sz);
    const w = 0.34 + ((i * 7) % 3) * 0.025;
    shrineStairSteps.push({
      x: sx, y: sy, z: sz, w, h: 0.24, len: (i === 6 || i === 12) ? 2.12 : 2.48,
      yaw: 0.24 + Math.cos(i * 1.7) * 0.03,
      pitch: Math.sin(i * 2.3) * 0.025,
      roll: Math.sin(i * 3.1) * 0.028,
      moss: i % 4 === 0,
      split: (i === 4 || i === 9 || i === 14),
    });
  }
  zone05Adopt(westScene, HKProps.buildStoneStairs(westScene, {
    variant: 'curvedPath', steps: shrineStairSteps, seed: 560, weathering: 0.58, name: '西山参道风化石阶',
  }));
}
// [HKProps 统一资产库重构] 废除场景私写蓝桶，改用资产库标准便携蓝塑料水桶（自带真双壁厚碰撞体与拾取/轻放/抛掷协议，置入石阶北侧平地零穿模）
zone05Adopt(westScene, HKProps.buildUtilityBins(westScene, {
  variant: 'hollowBucket', x: -8.25, y: westTerrainY(-8.25, 3.25), z: 3.25,
  ry: 0.55, seed: 562, weathering: 0.55, name: '参道口蓝塑料水桶',
}));
// [HKProps 统一资产库重构] 参道口落石警示牌改由 HKProps.buildStreetPost({ variant: 'warningSign' }) 构建（自带立柱 cylinder + 牌面 obb）
zone05Adopt(westScene, HKProps.buildStreetPost(westScene, {
  variant: 'warningSign', x: -8.15, y: westTerrainY(-8.15, 6.45), z: 6.45,
  ry: 0.25, seed: 561, weathering: 0.65, name: '参道落石警示牌',
}));
// [HKProps v3.2] 参道入口路基凸面镜 + 地表植被（改用 westTerrainY 实测坡面高程贴地，消除 -85mm 埋入）
zone05Adopt(westScene, HKProps.buildStreetLandmarks(westScene, { variant: 'convexMirror', x: -8.98, y: westTerrainY(-8.98, 7.05), z: 7.05, ry: 2.50, seed: 547, weathering: 0.68, name: '参道入口凸面镜' }));
zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'grassTuft', x: -8.55, y: 0.055, z: 7.28, ry: 0.40, seed: 545, weathering: 0.55, name: '参道口野草' }));
zone05Adopt(westScene, HKProps.buildGroundFlora(westScene, { variant: 'moss', x: -8.90, y: 0.055, z: 2.90, ry: 1.20, seed: 546, weathering: 0.60, name: '参道口青苔' }));

// [HKProps v3.4] 明神朱红鸟居（贴合北柱低坡 y=1.67 杜绝悬空，正面向东迎向参道石阶）
const tX = -11.65, tZ = 4.18, tY = 1.67;
const toriiProp = zone05Adopt(westScene, HKProps.buildToriiGate(westScene, {
  variant: 'myojin', x: tX, y: tY, z: tZ, ry: Math.PI * 0.5 + 0.22, scale: 1.24,
  seed: 530, weathering: 0.62, name: 'ひかり稲荷明神鸟居',
}));
// 鸟居旁保留倒伏旧竹竿与红布幡叙事小件
cylinder(westScene, WP.woodLight, [tX - 0.5, tY + 0.32, tZ + 1.55], [tX + 0.45, tY + 0.44, tZ + 2.25], 0.024, 6);
box(westScene, WP.redCloth, tX + 0.08, tY + 0.36, tZ + 1.98, 0.32, 0.02, 0.52).rotation.set(0.08, 0.65, 0.06);

// [HKProps v3.4] 莲座斗笠地藏小龛（移至石阶北侧平缓坡地零重叠，带山坡青苔石砌承台；内置可转风车与供烛交互）
const jX = -10.25, jZ = 1.45, jY = westTerrainY(jX, jZ);
const jizoPad = group(westScene, jX, jY, jZ); jizoPad.rotation.y = 0.28;
box(jizoPad, WP.stoneMoss, 0, -0.18, 0, 1.14, 0.40, 0.68, true);
const jizoProp = zone05Adopt(westScene, HKProps.buildJizoAndFox(westScene, {
  variant: 'jizoShrine', x: jX, y: jY, z: jZ, ry: 0.28,
  seed: 533, weathering: 0.52, name: '山腰莲座地藏小龛',
}));
const pwWorldX = jX + 0.44 * Math.cos(0.28) + 0.26 * Math.sin(0.28), pwWorldZ = jZ - 0.44 * Math.sin(0.28) + 0.26 * Math.cos(0.28);

// [HKProps v3.4] 参道日式石灯笼 × 2（入口北侧平地立灯零穿石阶 + 山腰阶旁青苔微斜古灯，带青苔石承台与点烛交互）
{
  const lx1 = -8.75, lz1 = 1.55, ly1 = westTerrainY(lx1, lz1);
  zone05Adopt(westScene, HKProps.buildStoneLantern(westScene, {
    variant: 'standing', x: lx1, y: ly1, z: lz1, ry: 0.22,
    seed: 531, weathering: 0.45, name: '参道入口石灯笼',
  }));
}
{
  const lx2 = -13.35, lz2 = 2.05, ly2 = westTerrainY(lx2, lz2);
  box(westScene, WP.stoneMoss, lx2, ly2 - 0.22, lz2, 0.56, 0.52, 0.56, true).rotation.y = 0.35;
  zone05Adopt(westScene, HKProps.buildStoneLantern(westScene, {
    variant: 'standing', x: lx2, y: ly2, z: lz2, ry: 0.35,
    seed: 532, weathering: 0.68, name: '参道山腰古石灯笼',
  }));
}

// ---------- 5. 拜殿「ひかり稲荷」+ 绘马架 + 高精蹲坐狛狐 + 竹笕水流手水舍 ----------
const hx = -15.15, hz = -3.35, hy = westTerrainY(hx, hz);
const haiden = group(westScene, hx, hy, hz); haiden.rotation.y = 0.06;
haiden.userData.noMerge = true;
box(haiden, WP.stoneMoss, 0, -0.22, 0, 4.34, 1.26, 4.04, true);
for (const [rx, ry, rz, sx, sy, sz, sd] of [
  [-2.25, -0.35,  1.88, 0.85, 0.65, 0.82, 51], [-2.30, -0.40,  0.92, 0.78, 0.62, 0.95, 53],
  [-1.55, -0.38,  2.12, 0.92, 0.60, 0.72, 57], [ 2.22, -0.38,  1.82, 0.85, 0.62, 0.82, 59],
  [-2.22, -0.38, -1.85, 0.88, 0.65, 0.85, 61], [ 2.22, -0.38, -1.85, 0.88, 0.65, 0.85, 63],
]) {
  sculptedRock(haiden, rx, ry, rz, sx, sy, sz, sd, WP.stoneMoss, 0.35);
}
box(haiden, WP.woodAged,  0, 0.46, 0, 4.02, 0.12, 3.72, true);
for (let st = 0; st < 3; st++) box(haiden, WP.woodAged, 0, 0.12 + st * 0.15, 2.26 - st * 0.22, 1.38, 0.12, 0.24, true);
for (const side of [-0.74, 0.74]) box(haiden, WP.woodDark, side, 0.26, 2.04, 0.10, 0.18, 0.82, true).rotation.x = 0.56;
function giboshiPost(x, z, tilt = 0) {
  const pg = group(haiden, x, 0.52, z); pg.rotation.z = tilt;
  box(pg, WP.woodAged, 0, 0.34, 0, 0.10, 0.68, 0.10, true);
  ellipsoid(pg, WP.goldBronze, 0, 0.72, 0, 0.13, 0.16, 0.13, smoothStone);
}
giboshiPost(-1.92, 1.76, 0); giboshiPost(-0.78, 1.76, 0); giboshiPost(-1.92, -1.76, 0); giboshiPost(0.78, 1.76, -0.18);
box(haiden, WP.woodAged, -1.35, 1.06, 1.76, 1.18, 0.07, 0.09, true);
box(haiden, WP.woodAged, -1.35, 0.80, 1.76, 1.18, 0.05, 0.06, true);
box(haiden, WP.woodAged, -1.92, 1.06, 0.00, 0.09, 0.07, 3.56, true);
box(haiden, WP.woodAged, -1.92, 0.80, 0.00, 0.06, 0.05, 3.56, true);
box(haiden, WP.woodAged, 1.48, 0.56, 1.88, 1.10, 0.07, 0.09, true).rotation.set(0.18, 0.42, -0.22);

for (const [dx, dz] of [[-1.48, -1.36], [1.48, -1.36], [-1.48, 1.36], [1.48, 1.36], [-0.62, 1.36], [0.62, 1.36]]) {
  cylinder(haiden, WP.woodAged, [dx, 0.52, dz], [dx, 3.04, dz], 0.095, 8);
  box(haiden, WP.woodDark, dx, 3.02, dz, 0.34, 0.12, 0.34, true);
}
box(haiden, WP.woodAged, 0, 1.78, -1.38, 3.08, 2.52, 0.16, true);
box(haiden, WP.woodAged, 1.48, 1.78, -0.42, 0.16, 2.52, 1.98, true);
box(haiden, WP.woodAged, -1.48, 1.78, -0.42, 0.16, 2.52, 1.98, true);
box(haiden, WP.woodDark, 0, 2.96, 1.36, 3.24, 0.16, 0.18, true);
const doorL = group(haiden, -1.05, 0.52, 1.36);
box(doorL, WP.woodLight, 0, 1.16, 0, 0.80, 2.28, 0.06, true);
for (let ly = 0.35; ly <= 2.05; ly += 0.34) box(doorL, WP.woodDark, 0, ly, 0.04, 0.74, 0.035, 0.03);
for (let lx = -0.24; lx <= 0.24; lx += 0.24) box(doorL, WP.woodDark, lx, 1.16, 0.04, 0.035, 2.18, 0.03);
const doorR = group(haiden, 1.24, 0.54, 1.02); doorR.rotation.set(-0.08, -0.36, 0.12);
box(doorR, WP.woodLight, 0, 1.12, 0, 0.78, 2.18, 0.06, true);
for (let ly = 0.35; ly <= 1.95; ly += 0.34) box(doorR, WP.woodDark, 0, ly, 0.04, 0.72, 0.035, 0.03);

box(haiden, WP.roofTile, 0, 3.88, -0.58, 4.66, 0.16, 1.35, true).rotation.x = -0.48;
box(haiden, WP.roofTile, 0, 3.30, -1.66, 4.74, 0.14, 1.18, true).rotation.x = -0.26;
box(haiden, WP.roofTile, -1.28, 3.88, 0.58, 2.08, 0.16, 1.35, true).rotation.x = 0.48;
box(haiden, WP.roofTile, -1.32, 3.30, 1.66, 2.12, 0.14, 1.18, true).rotation.x = 0.26;
box(haiden, WP.roofTile,  1.80, 3.92, 0.48, 1.02, 0.16, 1.12, true).rotation.x = 0.48;
for (let vx = -2.15; vx <= 2.15; vx += 0.36) {
  box(haiden, WP.roofRidge, vx, 3.97, -0.58, 0.055, 0.055, 1.32).rotation.x = -0.48;
  if (vx < -0.35) box(haiden, WP.roofRidge, vx, 3.97, 0.58, 0.055, 0.055, 1.32).rotation.x = 0.48;
}
box(haiden, WP.roofRidge, 0, 4.24, 0, 4.84, 0.28, 0.30, true);
box(haiden, WP.roofRidge, -2.44, 4.34, 0, 0.14, 0.44, 0.38, true);
box(haiden, WP.roofRidge,  2.44, 4.34, 0, 0.14, 0.44, 0.38, true);
for (const gx of [-2.28, 2.28]) {
  box(haiden, WP.woodAged, gx, 3.65, -0.95, 0.12, 0.22, 2.35, true).rotation.x = -0.40;
  box(haiden, WP.woodAged, gx, 3.65,  0.95, 0.12, 0.22, 2.35, true).rotation.x =  0.40;
  box(haiden, WP.goldBronze, gx, 3.92, 0, 0.10, 0.36, 0.24, true);
}
for (let rx = -0.10; rx <= 1.25; rx += 0.32) {
  const broken = rx > 0.18 && rx < 0.88;
  box(haiden, WP.woodLight, rx, broken ? 3.38 : 3.64, 0.92, 0.075, 0.075, broken ? 1.65 : 2.28, true).rotation.set(broken ? 0.68 : 0.40, 0, broken ? 0.14 : 0);
}
curve(haiden, WP.vine, [[1.52, 0.6, 1.28], [1.62, 1.9, 1.45], [1.22, 3.1, 1.32], [0.55, 3.55, 1.05]], 0.032, 16, 5);
curve(haiden, WP.vine, [[0.65, 3.50, 1.05], [0.68, 2.75, 1.12], [0.62, 2.15, 1.08]], 0.022, 10, 5);
cylinder(haiden, WP.ropeStraw, [-1.15, 2.74, 1.48], [1.15, 2.74, 1.48], 0.085, 8);
for (const sz of [-0.75, -0.25, 0.25, 0.75]) box(haiden, WP.paperOld, sz, 2.52, 1.50, 0.10, 0.28, 0.025, true).rotation.z = sz * 0.2;

const bellPos = V(hx + 1.50 * Math.sin(0.06), hy + 2.72, hz + 1.50 * Math.cos(0.06));
const bellG = group(westDynamic, bellPos.x, bellPos.y, bellPos.z); bellG.rotation.y = 0.06;
cylinder(bellG, WP.redCloth, [0, 0, 0], [0, -1.16, 0], 0.045, 7);
ellipsoid(bellG, WP.goldBronze, 0, -0.06, 0, 0.20, 0.18, 0.16, smoothStone);
westAnim.bellGroup = bellG;
zone05ClickTarget('zone05_bell', { object: bellG, label: '摇动拜殿古铜铃绪', onClick: ringBell });

// [山顶神社坍塌屋檐丁达尔光束 + 拜殿夜晚微光补光] 光束顶端收束于破损屋顶缺口(hy+3.48)内不穿顶，暖光纳入 HKLightingFX 昼关夜开
if (window.__addDynamicShaft) {
  window.__addDynamicShaft({ top: [hx + 0.62, hy + 3.48, hz + 0.85], low: [hx - 0.10, hy + 0.52, hz + 0.10], floorY: hy + 0.52, r: [0.28, 0.78], power: 0.42 }, 19);
}
if (window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
  window.HKLightingFX.registerEmitter(westDynamic, 'fixture_warm', {
    pos: [hx + 0.25, hy + 2.15, hz + 0.65], color: 0xffcb82, maxIntensity: 1.55, distance: 7.2, decay: 1.75, priority: 3, floorY: hy + 0.52, seed: 548,
  });
} else if (typeof HKProps !== 'undefined' && typeof HKProps.attachTypedLocalLight === 'function') {
  HKProps.attachTypedLocalLight(westDynamic, 'fixture_warm', {
    pos: [hx + 0.25, hy + 2.15, hz + 0.65], color: 0xffcb82, maxIntensity: 1.55, distance: 7.2, decay: 1.75, priority: 3, seed: 548,
  });
}

const altar = group(haiden, -0.15, 0.90, -0.78); altar.rotation.set(0, 0.08, 0.06);
box(altar, WP.woodAged, 0, 0, 0, 1.44, 0.74, 0.58, true);
cylinder(altar, WP.goldBronze, [0, 0.40, -0.05], [0, 0.44, 0.04], 0.16, 12).rotation.x = 1.25;
cylinder(altar, WP.paperOld, [-0.46, 0.37, 0.05], [-0.46, 0.58, 0.05], 0.055, 8);
cylinder(altar, WP.paperOld, [ 0.44, 0.37, 0.05], [ 0.44, 0.58, 0.05], 0.055, 8);
box(altar, WP.paperOld, 0.32, 0.39, 0.16, 0.28, 0.04, 0.20, true).rotation.y = 0.32;

const saisen = box(haiden, WP.woodDark, 0.04, 0.84, 0.92, 1.18, 0.62, 0.54, true); saisen.rotation.y = -0.07;
for (let sb = -0.45; sb <= 0.45; sb += 0.18) box(haiden, WP.woodLight, 0.04 + sb, 1.16, 0.92, 0.04, 0.04, 0.50);
cylinder(haiden, WP.woodLight, [-0.95, 0.56, 0.85], [-1.52, 0.62, 1.45], 0.024, 6);
box(haiden, WP.ropeStraw, -0.88, 0.58, 0.78, 0.28, 0.08, 0.24, true).rotation.y = 0.6;
for (const [dx, dy, dz, rw, rd, ry, isWood] of [[0.52, 0.55, 0.65, 0.34, 0.22, 0.4, false], [0.85, 0.56, 1.12, 0.26, 0.22, 1.2, false], [0.24, 0.55, 1.52, 0.72, 0.09, 0.7, true], [0.68, 0.38, 2.02, 0.30, 0.20, -0.5, false], [1.15, 0.55, 0.28, 0.44, 0.10, -0.9, true]]) {
  box(haiden, isWood ? WP.woodLight : WP.roofRidge, dx, dy, dz, rw, 0.055, rd, true).rotation.set(0.08, ry, 0.12);
}

// [Class 40] 拜殿建筑级精细多图元碰撞体重建（可登3级木阶 + 可踏回廊地台 + 6立柱 + 三面墙 + 障子门 + 栏杆 + 赛钱箱 + 供台）
haiden.userData.colliders = [
  { id: 'haiden_plinth', shape: 'obb', kind: 'solid', center: [0, -0.22, 0], size: [4.34, 1.26, 4.04] },
  { id: 'haiden_step_0', shape: 'obb', kind: 'climbable', center: [0, 0.12, 2.26], size: [1.38, 0.12, 0.24] },
  { id: 'haiden_step_1', shape: 'obb', kind: 'climbable', center: [0, 0.27, 2.04], size: [1.38, 0.12, 0.24] },
  { id: 'haiden_step_2', shape: 'obb', kind: 'climbable', center: [0, 0.42, 1.82], size: [1.38, 0.12, 0.24] },
  { id: 'haiden_veranda', shape: 'obb', kind: 'climbable', center: [0, 0.46, 0], size: [4.02, 0.12, 3.72] },
  { id: 'haiden_pillar_0', shape: 'cylinder', kind: 'solid', p0: [-1.48, 0.52, -1.36], p1: [-1.48, 3.04, -1.36], radius: 0.095 },
  { id: 'haiden_pillar_1', shape: 'cylinder', kind: 'solid', p0: [ 1.48, 0.52, -1.36], p1: [ 1.48, 3.04, -1.36], radius: 0.095 },
  { id: 'haiden_pillar_2', shape: 'cylinder', kind: 'solid', p0: [-1.48, 0.52,  1.36], p1: [-1.48, 3.04,  1.36], radius: 0.095 },
  { id: 'haiden_pillar_3', shape: 'cylinder', kind: 'solid', p0: [ 1.48, 0.52,  1.36], p1: [ 1.48, 3.04,  1.36], radius: 0.095 },
  { id: 'haiden_pillar_4', shape: 'cylinder', kind: 'solid', p0: [-0.62, 0.52,  1.36], p1: [-0.62, 3.04,  1.36], radius: 0.095 },
  { id: 'haiden_pillar_5', shape: 'cylinder', kind: 'solid', p0: [ 0.62, 0.52,  1.36], p1: [ 0.62, 3.04,  1.36], radius: 0.095 },
  { id: 'haiden_wall_back', shape: 'obb', kind: 'solid', center: [ 0.00, 1.78, -1.38], size: [3.08, 2.52, 0.16] },
  { id: 'haiden_wall_east', shape: 'obb', kind: 'solid', center: [ 1.48, 1.78, -0.42], size: [0.16, 2.52, 1.98] },
  { id: 'haiden_wall_west', shape: 'obb', kind: 'solid', center: [-1.48, 1.78, -0.42], size: [0.16, 2.52, 1.98] },
  { id: 'haiden_door_l', shape: 'obb', kind: 'solid', center: [-1.05, 1.68, 1.36], size: [0.80, 2.28, 0.08] },
  { id: 'haiden_door_r', shape: 'obb', kind: 'solid', center: [ 1.24, 1.66, 1.02], size: [0.78, 2.18, 0.08], rot: [0, -0.36, 0] },
  { id: 'haiden_rail_w', shape: 'obb', kind: 'solid', center: [-1.92, 0.90, 0.00], size: [0.12, 0.62, 3.56] },
  { id: 'haiden_rail_fl', shape: 'obb', kind: 'solid', center: [-1.35, 0.90, 1.76], size: [1.18, 0.62, 0.12] },
  { id: 'haiden_saisen', shape: 'obb', kind: 'solid', center: [ 0.04, 0.84, 0.92], size: [1.18, 0.62, 0.54], rot: [0, -0.07, 0] },
  { id: 'haiden_altar', shape: 'obb', kind: 'solid', center: [-0.15, 0.90, -0.78], size: [1.44, 0.74, 0.58], rot: [0, 0.08, 0] },
];
if (window.HKRuntime && window.HKRuntime.lifecycle) {
  window.HKRuntime.lifecycle.registerProp(haiden, { propSource: 'zone05/haiden', skipWorldInteract: true });
}

// [HKProps v3.4] 神社绘马架（外移清离拜殿基座与屋檐，含 12 块五边形祈愿绘马、穿堂风摇曳与拾取交互）
const emaX = -17.95, emaZ = 0.15, emaY = westTerrainY(emaX, emaZ);
const emaProp = zone05Adopt(westScene, HKProps.buildEmaRack(westScene, {
  variant: 'shrineEma', x: emaX, y: emaY, z: emaZ, ry: 0.45,
  seed: 534, weathering: 0.62, name: '拜殿祈愿绘马架',
}));

// [HKProps v3.4] 高精蹲坐狛狐石像 × 2（前移清离拜殿台基与木阶，左完整 / 右缺耳风化，红围兜微风与参拜交互）
zone05Adopt(westScene, HKProps.buildJizoAndFox(westScene, {
  variant: 'komainuFox', x: -16.45, y: westTerrainY(-16.45, -0.05), z: -0.05, ry: 0.08,
  seed: 535, weathering: 0.42, name: '西侧蹲坐狛狐石像',
}));
zone05Adopt(westScene, HKProps.buildJizoAndFox(westScene, {
  variant: 'komainuFox', x: -13.85, y: westTerrainY(-13.85, -0.05) - 0.02, z: -0.05, ry: -0.08,
  seed: 536, weathering: 0.82, name: '东侧风化狛狐石像',
}));

// [Class 71 / 1A] 拜殿竹笕手水舍移至参道石阶顶部旁平地 [-15.90, 1.90]（距阶顶 1.4m，自然坡差仅 6cm）+ 10cm 贴地石砌垫台（带实心碰撞，0.0cm 埋坡/悬空）
const czX = -15.90, czZ = 1.90;
const czCornerMaxY = Math.max(
  westTerrainY(czX, czZ),
  westTerrainY(czX - 0.55, czZ - 0.40),
  westTerrainY(czX + 0.55, czZ - 0.40),
  westTerrainY(czX - 0.55, czZ + 0.40),
  westTerrainY(czX + 0.55, czZ + 0.40)
);
const czY = czCornerMaxY + 0.005;
const chozuPad = group(westScene, czX, czY, czZ); chozuPad.rotation.y = 0.35;
box(chozuPad, WP.stoneMoss, 0, -0.05, 0, 1.18, 0.10, 0.88, true);
chozuPad.userData.noMerge = true;
chozuPad.userData.colliders = [{ id: 'chozu_stone_pad', kind: 'climbable', shape: 'obb', center: [0, -0.05, 0], size: [1.18, 0.10, 0.88] }];
HKProps.tagPropSource(chozuPad, 'zone05/chozuPad');
zone05RegisterColliderRoot(chozuPad, 'zone05/chozuPad');
zone05Adopt(westScene, HKProps.buildChozubachi(westScene, {
  variant: 'bambooBasin', x: czX, y: czY, z: czZ, ry: 0.35,
  seed: 537, weathering: 0.45, name: '拜殿竹笕手水舍',
}));

for (const [px, pz, pw, pd, ry] of [[-15.35, 0.55, 0.68, 0.54, 0.15], [-16.10, 0.90, 0.62, 0.58, -0.22], [-16.85, 1.05, 0.74, 0.52, 0.08], [-17.60, 1.25, 0.64, 0.56, 0.31], [-18.35, 1.45, 0.70, 0.54, -0.12], [-18.95, 1.65, 0.60, 0.52, 0.10]]) {
  box(westScene, WP.stoneLight, px, westTerrainY(px, pz) + 0.02, pz, pw, 0.08, pd, true).rotation.y = ry;
}

// ---------- 6. 南区：嵌山玉石墙 + 滑坡断牌 + 精细构架展望台 + 高精投币双筒望远镜 ----------
function buildEmbeddedCobbleWall(zStart, zEnd, breakSide) {
  for (let r = 0; r < 5; r++) {
    const y = 0.24 + r * 0.38, xFace = -9.62 - r * 0.17, retract = r * 0.26;
    const zs = breakSide === 'north' ? zStart + retract : zStart, ze = breakSide === 'south' ? zEnd - retract : zEnd;
    if (ze - zs < 0.35) continue;
    let zCur = zs + (r % 2) * 0.16, idx = 0;
    while (zCur < ze - 0.18) {
      const stoneLen = 0.44 + ((r * 7 + idx * 13) % 5) * 0.055, zMid = Math.min(zCur + stoneLen * 0.5, ze - 0.12);
      if (y + 0.16 <= westTerrainY(-10.55, zMid) + 0.04) {
        const stoneH = 0.35 + ((r * 5 + idx * 11) % 3) * 0.03;
        const mat = (r + idx) % 4 === 0 ? WP.stoneMoss : (r + idx) % 2 === 0 ? WP.stoneLight : WP.stone;
        const st = rounded(westScene, mat, xFace - 0.14, y, zMid, 0.44, stoneH, Math.min(stoneLen, ze - zCur) * 0.94, 0.09);
        st.rotation.set(Math.sin(r * 3 + idx) * 0.04, Math.cos(r * 2 + idx) * 0.05, -0.22 + Math.sin(r + idx * 2) * 0.04);
        outline(st, lineInk, 28);
      }
      zCur += stoneLen * 0.96; idx++;
    }
  }
}
buildEmbeddedCobbleWall(11.25, 14.15, 'north');
buildEmbeddedCobbleWall(6.35, 8.05, 'south');

for (const [bx, bz, sx, sy, sz, sd] of [[-9.35, 9.55, 0.74, 0.56, 0.68, 51], [-8.65, 10.35, 0.68, 0.50, 0.62, 52], [-10.25, 8.85, 0.44, 0.30, 0.40, 53], [-9.85, 10.15, 0.36, 0.26, 0.34, 54], [-8.25, 9.15, 0.34, 0.22, 0.32, 55], [-8.15, 9.85, 0.26, 0.18, 0.24, 56], [-8.95, 8.65, 0.30, 0.20, 0.28, 57], [-7.95, 10.65, 0.24, 0.16, 0.22, 58]]) {
  zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
    variant: sy >= 0.30 ? 'mossBoulder' : 'rubbleStone', climbable: sy >= 0.30,
    x: bx, y: westTerrainY(bx, bz), z: bz, ry: sd * 0.8,
    sx, sy, sz, seed: 580 + sd, weathering: 0.64, name: '参道山坡散石',
  }));
}
cylinder(westScene, WP.rustMetal, [-10.15, westTerrainY(-10.15, 9.75) + 0.12, 9.75], [-9.45, westTerrainY(-9.45, 9.95) + 0.08, 9.95], 0.055, 7);
// 已移除与参道落石警示牌重复的第二块黄色「注意 立入禁止」warningSign（待用户确认保留清爽或改木质古道指路牌）

const deck = group(westScene, 0, 0, 0);
for (const [px, pz] of [[-10.85, 10.35], [-10.85, 11.90], [-10.85, 13.45], [-12.95, 10.35], [-12.95, 13.45]]) cylinder(deck, WP.woodDark, [px, westTerrainY(px, pz) - 0.15, pz], [px, 2.46, pz], 0.068, 6);
box(deck, WP.woodDark, -10.85, 2.42, 11.90, 0.10, 0.12, 3.35, true);
box(deck, WP.woodDark, -12.95, 2.42, 11.90, 0.10, 0.12, 3.35, true);
for (const jz of [10.45, 11.40, 12.40, 13.35]) box(deck, WP.woodDark, -11.90, 2.42, jz, 2.25, 0.09, 0.09, true); // 横向托梁
for (let p = 0; p < 11; p++) {
  const pz = 10.30 + p * 0.32; if (p === 5) continue;
  const tilt = (p === 4 || p === 6) ? (p === 4 ? 0.08 : -0.07) : 0, len = (p === 4) ? 1.65 : 2.35;
  box(deck, p % 3 === 0 ? WP.woodAged : WP.woodLight, -11.90 - (2.35 - len) * 0.5, 2.49, pz, len, 0.065, 0.26, true).rotation.z = tilt;
}
for (const pz of [10.32, 11.10, 11.88, 12.66]) cylinder(deck, WP.woodAged, [-10.78, 2.52, pz], [-10.78, 2.52 + (pz > 12.0 ? 0.55 : 0.88), pz], 0.036, 6);
box(deck, WP.woodAged, -10.78, 3.36, 11.10, 0.055, 0.055, 1.68, true);
box(deck, WP.woodAged, -10.78, 2.96, 11.10, 0.045, 0.045, 1.68);
box(deck, WP.woodAged, -10.82, 2.86, 12.78, 0.055, 0.055, 1.42, true).rotation.set(0.32, 0.08, 0.14);

// [HKProps 统一碰撞规范] 展望台木平台声明 climbable 可踩踏板面 + 栏杆立柱 cylinder / 扶手 obb 碰撞体
deck.userData.noMerge = true;
deck.userData.colliders = [
  { id: 'deck_floor', kind: 'climbable', shape: 'obb', center: [-11.90, 2.46, 11.90], size: [2.36, 0.14, 3.44] },
  { id: 'deck_under_block', kind: 'solid', shape: 'obb', center: [-11.90, 2.00, 11.90], size: [2.16, 0.78, 3.16] },
  { id: 'deck_leg_0', kind: 'solid', shape: 'cylinder', p0: [-10.85, westTerrainY(-10.85, 10.35) - 0.10, 10.35], p1: [-10.85, 2.46, 10.35], radius: 0.072 },
  { id: 'deck_leg_1', kind: 'solid', shape: 'cylinder', p0: [-10.85, westTerrainY(-10.85, 11.90) - 0.10, 11.90], p1: [-10.85, 2.46, 11.90], radius: 0.072 },
  { id: 'deck_leg_2', kind: 'solid', shape: 'cylinder', p0: [-10.85, westTerrainY(-10.85, 13.45) - 0.10, 13.45], p1: [-10.85, 2.46, 13.45], radius: 0.072 },
  { id: 'deck_leg_3', kind: 'solid', shape: 'cylinder', p0: [-12.95, westTerrainY(-12.95, 10.35) - 0.10, 10.35], p1: [-12.95, 2.46, 10.35], radius: 0.072 },
  { id: 'deck_leg_4', kind: 'solid', shape: 'cylinder', p0: [-12.95, westTerrainY(-12.95, 13.45) - 0.10, 13.45], p1: [-12.95, 2.46, 13.45], radius: 0.072 },
  { id: 'deck_post_0', kind: 'solid', shape: 'cylinder', p0: [-10.78, 2.52, 10.32], p1: [-10.78, 3.40, 10.32], radius: 0.042 },
  { id: 'deck_post_1', kind: 'solid', shape: 'cylinder', p0: [-10.78, 2.52, 11.10], p1: [-10.78, 3.40, 11.10], radius: 0.042 },
  { id: 'deck_post_2', kind: 'solid', shape: 'cylinder', p0: [-10.78, 2.52, 11.88], p1: [-10.78, 3.40, 11.88], radius: 0.042 },
  { id: 'deck_post_3', kind: 'solid', shape: 'cylinder', p0: [-10.78, 2.52, 12.66], p1: [-10.78, 3.07, 12.66], radius: 0.042 },
  { id: 'deck_rail_top', kind: 'solid', shape: 'obb', center: [-10.78, 3.16, 11.10], size: [0.08, 0.48, 1.68] },
  { id: 'deck_rail_broken', kind: 'solid', shape: 'obb', center: [-10.82, 2.86, 12.78], size: [0.07, 0.07, 1.44], rot: [0.32, 0.08, 0.14] },
];
HKProps.tagPropSource(deck, 'zone05/deck');
zone05RegisterColliderRoot(deck, 'zone05/deck');

// [HKProps 统一资产库重构] 投币双筒望远镜改由 HKProps.buildCoinTelescope 构建（自带立柱/镜筒 cylinder + 投币箱/云台 obb）
zone05Adopt(westScene, HKProps.buildCoinTelescope(westScene, {
  variant: 'overlook', x: -11.08, y: 2.52, z: 10.85, ry: 0, scale: 1.12,
  seed: 562, weathering: 0.52, name: '展望台投币双筒望远镜',
}));

for (const [px, pz, ry] of [[-12.15, 6.45, 0.2], [-12.55, 7.55, -0.15], [-13.05, 8.65, 0.3], [-13.35, 9.65, -0.1]]) {
  box(westScene, WP.stoneLight, px, westTerrainY(px, pz) + 0.02, pz, 0.64, 0.08, 0.52, true).rotation.y = ry;
}
// [HKProps v3.2] 展望台昭和铸铁木长椅：显式世界坐标贴地 y = 2.420（westTerrainY(-13.95, 11.85) ≈ 2.416，误差 4mm < 3cm）
const bx = -13.95, bz = 11.85, by = 2.420;
const benchRoot = zone05Adopt(westScene, HKProps.buildParkBench(westScene, {
  x: -13.95, y: 2.420, z: 11.85, ry: Math.PI * 0.5 + 0.10,
  variant: 'classicIron', damageMode: 'auto', seed: 501, weathering: 0.48, name: '展望台木长椅',
})).root;
// [HKProps 统一资产库重构] 长椅保温杯改由 HKProps.buildCafeDessertSet('thermos') 构建，稳立座面 y = 2.886（零穿模 + 自带圆柱碰撞与拾取）
zone05Adopt(westScene, HKProps.buildCafeDessertSet(westScene, {
  variant: 'thermos', x: -13.99, y: 2.886, z: 12.17, ry: 0.45,
  seed: 565, weathering: 0.50, name: '展望台旧保温杯',
}));
// 展望台旧笔记本（HKProps.buildCampusStationery('lessonLedger') 原版便携文具资产稳贴座面 y=2.886）
zone05Adopt(westScene, HKProps.buildCampusStationery(westScene, {
  variant: 'lessonLedger', x: bx + 0.04, y: 2.886, z: bz - 0.35, ry: 0.55,
  seed: 538, weathering: 0.62, name: '展望台旧速写本',
}));

// [HKProps 统一资产库重构] 观景台全景案内看板改由 HKProps.buildNoticeBoard('town') 构建（移至展望台北侧平坦草坪，零穿枯树与崖口）
zone05Adopt(westScene, HKProps.buildNoticeBoard(westScene, {
  variant: 'town', x: -14.55, y: slopeGroundY(-14.55, 10.10, 0.52, 0.04), z: 10.10,
  ry: 0.42, seed: 563, weathering: 0.55, name: 'ひかり坂全景案内公告栏',
}));

// [HKProps 统一资产库重构] 3 处低矮青苔巨石改由 HKProps.buildLandscapeRocks('mossBoulder') 构建，设为 climbable 多球体碰撞供玩家跃上眺望
for (const [rx, rz, sx, sy, sz, sd, nm] of [
  [-13.15,  0.75, 2.05, 1.35, 1.75, 41, '山腰东北青苔巨石'],
  [-16.45, 11.35, 1.75, 1.05, 1.55, 42, '展望台后方青苔巨石'],
  [-17.85,  6.25, 1.45, 0.90, 1.30, 44, '西坡青苔巨石'],
]) {
  zone05Adopt(westScene, HKProps.buildLandscapeRocks(westScene, {
    variant: 'mossBoulder', climbable: true,
    x: rx, y: slopeGroundY(rx, rz, Math.max(sx, sz) * 0.35, 0.06), z: rz, ry: sd * 0.9,
    sx, sy, sz, seed: 570 + sd, weathering: 0.62, name: nm,
  }));
}

// [HKProps 统一资产库重构] 倒伏长菌枯木改由 HKProps.buildRiverbankProps('driftwood') 构建（顺等高线贴坡横卧，消除 -47cm 斜插深埋与错位）
const logX = -14.65, logZ = 7.25, logY = westTerrainY(logX, logZ) - 0.02;
zone05Adopt(westScene, HKProps.buildRiverbankProps(westScene, {
  variant: 'driftwood', x: logX, y: logY, z: logZ,
  ry: Math.PI * 0.5 + 0.14, scale: 1.0, seed: 564, weathering: 0.65, name: '山坡倒伏长菌枯木',
}));

// [v3] 旧手写低模赤狐已彻底移除（高精 SDF 赤狐由 core/wildlife/wildlife_engine.js 统一驱动，含抚摸/祈福交互）

// 飘落金黄银杏叶（16片，使用真实银杏扇叶几何体 + 受昼夜环境光照的 toon 材质，消除深夜发光像素方块）
const ginkgoLeafGeo = (() => {
  const g = new T.BufferGeometry();
  // 扇形二裂银杏叶轮廓（柄底 -> 左翼 -> 中央缺刻 -> 右翼）
  const verts = new Float32Array([
    0.000, 0.000, -0.055,  // 0: 叶柄基部
   -0.058, 0.006,  0.015,  // 1: 左外缘
   -0.036, 0.010,  0.052,  // 2: 左扇顶
   -0.005, 0.004,  0.026,  // 3: 中央浅裂缺口
    0.036, 0.010,  0.052,  // 4: 右扇顶
    0.058, 0.006,  0.015,  // 5: 右外缘
  ]);
  g.setAttribute('position', new T.BufferAttribute(verts, 3));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5]);
  g.computeVertexNormals();
  return g;
})();
const leafDropMat = toon(0xe6bc3e, { side: T.DoubleSide });
for (let i = 0; i < 16; i++) {
  const lm = mesh(ginkgoLeafGeo, leafDropMat, westDynamic, false, false);
  const x = -19.2 + (i % 4) * 0.85, z = -6.8 + Math.floor(i / 4) * 0.80;
  lm.position.set(x, westTerrainY(x, z) + 5.8 - (i % 5) * 0.8, z);
  westAnim.ginkgoLeaves.push({ m: lm, bx: x, bz: z, phase: i * 1.3, spd: 0.45 + (i % 4) * 0.12 });
}
// Class U 统一资产库：西山夏夜萤火虫群（粒子 + firefly_swarm 实光原子绑定）
const westFfAnchors = [];
for (let i = 0; i < 14; i++) {
  const x = -17.5 + (i * 0.85) % 6.2;
  const z = -5.5 + (i * 1.45) % 9.5;
  westFfAnchors.push([x, westTerrainY(x, z) + 0.9 + (i % 3) * 0.5, z, 0.05]);
}
zone05Adopt(westDynamic, HKProps.buildFireflySwarm(westDynamic, {
  variant: 'meadow',
  anchors: westFfAnchors,
  lightOffsets: [
    [-14.5, westTerrainY(-14.5, -1.2) + 0.62, -1.2, 0.95],
    [-11.8, westTerrainY(-11.8, 4.2) + 0.62, 4.2, 0.85],
  ],
  lightPriority: 2,
  seed: 551,
  name: '西山里山夏夜萤火虫群',
}));

// [v3] 西山局部环境动画（风车/挂牌/铜铃/银杏叶/积水隧道小鱼）迁回本区，render_loop 不再保留重复 _stepWestAnim
let _westAnimLastT = 0;
animators.push((t) => {
  const dt = Math.min(0.05, Math.max(0.001, t - _westAnimLastT));
  _westAnimLastT = t;
  westAnim.pinwheelBoost = Math.max(0, westAnim.pinwheelBoost - dt * 2.5);
  if (westAnim.pinwheel) westAnim.pinwheel.rotation.z -= dt * (1.55 + westAnim.pinwheelBoost * 0.94);
  for (const sp of westAnim.swayProps) {
    if (!sp || !sp.obj || !sp.obj.rotation) continue;
    const axis = sp.axis || 'z';
    const base = Number.isFinite(sp.base) ? sp.base : (Number.isFinite(sp.baseZ) ? sp.baseZ : 0);
    const amp = Number.isFinite(sp.amp) ? sp.amp : 0.08;
    const spd = Number.isFinite(sp.spd) ? sp.spd : 2.2;
    const phase = Number.isFinite(sp.phase) ? sp.phase : 0;
    sp.obj.rotation[axis] = base + Math.sin(t * spd + phase) * amp;
  }
  if (westAnim.bellGroup) {
    westAnim.bellSwing = Math.max(0, westAnim.bellSwing - dt * 0.75);
    westAnim.bellGroup.rotation.x = Math.sin(t * 16) * 0.35 * westAnim.bellSwing;
  }
  const isSnow = (typeof WeatherSystem !== 'undefined') && (WeatherSystem.current === 'snow' || WeatherSystem.current === 'snowAfter');
  for (const gl of westAnim.ginkgoLeaves) {
    gl.m.visible = !isSnow;
    if (!isSnow) {
      gl.m.position.y -= dt * (0.75 * gl.spd);
      gl.m.position.x = gl.bx + Math.sin(t * 1.4 + gl.phase) * 0.55;
      gl.m.rotation.set(t * gl.spd, t * 0.8 + gl.phase, Math.sin(t + gl.phase));
      const floorY = (typeof window.__westTerrainY === 'function') ? window.__westTerrainY(gl.m.position.x, gl.m.position.z) : 3.8;
      if (gl.m.position.y < floorY) gl.m.position.y = 8.4 + (gl.phase % 1.4);
    }
  }
  for (const sf of westAnim.subFish) {
    const ax = sf.ampX || 0.95, az = sf.ampZ || 0.22;
    const dx = Math.cos(t * 0.65 + sf.phase) * 0.65 * ax;
    const dz = -Math.sin(t * 0.45 + sf.phase) * 0.45 * az;
    sf.g.position.x = sf.bx + Math.sin(t * 0.65 + sf.phase) * ax;
    sf.g.position.y = -4.16 + Math.sin(t * 2.0 + sf.phase) * 0.02;
    sf.g.position.z = sf.bz + Math.cos(t * 0.45 + sf.phase) * az;
    sf.g.rotation.y = Math.atan2(-dz, dx);
    if (sf.tf) sf.tf.rotation.y = Math.sin(t * 13 + sf.phase) * 0.40;
  }
});

// 分区专属叙事/野生动物交互（所有 HKProps 公共资产：长椅入座 / 双筒望远镜 / 绘马架 / 压水井 / 地藏风车 / 便携物品等均由 HKWorldUnifier 统一接管，严禁分区重复硬编码！）
function ringBell() { westAnim.bellSwing = 1.0; AudioEngine.impact('metal', 0.55); NarrativeCodex.unlock('shrineBell'); InteractionSystem.showToast('清脆的古铜铃声在里山间回荡，惊落了几片金黄银杏叶。'); }
function checkBreachWall() { AudioEngine.impact('stone', 0.45); InteractionSystem.showToast('厚重的钢筋混凝土隔墙被巨榕主根硬生生撑裂炸开，锈蚀的「立入禁止」防爆门也脱轨倒在碎石堆旁。'); }
function checkSubwaySign() { AudioEngine.impact('metal', 0.38); InteractionSystem.showToast('沾满泥浆的破损站牌「← 港南方面」斜插在碎石里——西行隧道早已在上方山腰滑坡时彻底塌方封死。'); }
function checkSubwayCollapse() { AudioEngine.impact('metal', 0.48); InteractionSystem.showToast('山体滑坡压断了地铁顶板，整片泥石与青灰巨岩顺势砸落，将西延的第二节银绿电车车头半埋在积水与碎石中。'); }

// 交互点击目标已在上方逐项通过 HKOverviewInteract.registerClickTarget 注册（strict overview, ZERO FP hooks）
window.__westKit = { WP, sculptedRock, westCoreMat, westLeafMat, pineGreen, bushGreen, susukiBladeCol, susukiPlumeCol, flowerCols, unitIco };

})();
})();

