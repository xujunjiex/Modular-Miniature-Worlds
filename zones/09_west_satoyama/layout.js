// ============================================================================
// 09_west_satoyama — 西侧深山里山（严格遵循 06_SPECIAL_TERRAIN_SPEC v1.0 重构版）
//   - R1: Zero paint:'soil' on main terrain (uses paint:'cement' + grain map, 0 zebra stripes)
//   - R2: Zero hamburger rocks (buildRockMassif) & zero IcosahedronGeometry pebbles;
//         warm grey-brown weathered granite mountain sculpted directly into 96x272 relaxed mesh
//   - R3: City-aligned plinth M.base (y=-4.575, h=0.35, bottom=-4.75)
//   - R4: southEdge strictly split around PORTAL_X span -> ZERO coplanar Z-fighting
//   - R5: Deeper-embedded mid-mountain terrace (5.5m x 4.5m clean pad at y=5.95m, zero buildings),
//         ancient mossy fissured battered cut-stone ashlar ishigaki (1:5 batter, corner quoining,
//         solid buried core), uphill West/North cut into rocky hillside (zero pebble ring),
//         100% exposed 13-step stairs on solid masonry ramp + twin battered cheek walls (zero void)
//   - R6: 24-pass Talus-Angle Relaxation + Hermite C1 east seam blending + 2:1 vertex weld to 05/06
//   - Seamless 06-shared riverTopMat/riverSideMat + bed-fitted glass curtains + live water sync
// ============================================================================
(() => {
  'use strict';

  const clamp = (v, lo, hi) => (v < lo ? lo : (v > hi ? hi : v));
  const mix = (a, b, t) => a + (b - a) * t;
  const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0 || 1e-6), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const BOUNDS = { x: [-33.25, -19.25], z: [-34.75, 18.0], baseY: -4.75, streetY: 0.055, waterY: -2.15 };
  const PORTAL_X = -27.10;
  const TRACK_Z = 16.30;
  const PAD_Y = 5.95;

  const satoyamaScene = group(world, 0, 0, 0, '西侧深山里山_静态地形与岩石山体');
  staticRoots.push(satoyamaScene);
  const satoyamaDynamic = group(world, 0, 0, 0, '西侧深山里山_动态水体');
  satoyamaDynamic.userData.dynamic = true;
  satoyamaDynamic.userData.noBatch = true;

  function getHKProps() {
    return (typeof HKProps !== 'undefined' && HKProps) ? HKProps : (window.HKProps || null);
  }

  function zone09Adopt(parent, built, propSource = 'HKProps') {
    if (!built) return null;
    const root = built.group || built;
    if (parent && root && !root.parent) parent.add(root);
    if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
      const lc = window.HKRuntime.lifecycle;
      if (typeof lc.getRecord !== 'function' || !lc.getRecord(root)) {
        lc.registerProp(root, { propSource });
      }
    }
    return built;
  }

  // ---------------------------------------------------------------------------
  // Zone-09 Architectural Shell Static Boxes (self-managed, zero core edits)
  // ---------------------------------------------------------------------------
  const ZONE09_SHELL_BOXES = [
    { id: 'zone09_terrace_wall_south',   x0: -28.65, x1: -22.90, y0:  3.60, y1:  5.95, z0:  2.85, z1:  3.42 },
    { id: 'zone09_terrace_wall_east',    x0: -23.15, x1: -22.65, y0:  3.80, y1:  5.95, z0: -1.55, z1:  1.15 },
    { id: 'zone09_gorge_stone_weir',     x0: -31.60, x1: -26.80, y0: -2.40, y1:  0.15, z0: -19.00, z1: -17.90 },
    { id: 'zone09_tunnel_portal_north',  x0: -27.95, x1: -26.45, y0: -4.35, y1: -0.90, z0: 14.15, z1: 14.95 },
    { id: 'zone09_tunnel_portal_south',  x0: -27.95, x1: -26.45, y0: -4.35, y1: -0.90, z0: 17.55, z1: 17.98 },
    { id: 'zone09_tunnel_cavity_west',   x0: -32.20, x1: -31.30, y0: -4.35, y1: -0.95, z0: 14.50, z1: 17.90 },
  ];

  function zone09RegisterShellBox(boxDef) {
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
  for (let i = 0; i < ZONE09_SHELL_BOXES.length; i++) zone09RegisterShellBox(ZONE09_SHELL_BOXES[i]);

  // ---------------------------------------------------------------------------
  // Warm Grey-Brown Weathered Granite & Zero-Stripe Terrain Materials (Spec R1)
  // ---------------------------------------------------------------------------
  function makeGraniteGrainTex() {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#ece9e1';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5200; i++) {
      const x = (i * 73) % 256, y = (i * 139 + (i >> 3) * 19) % 256;
      const v = 218 + ((i * 29) % 34);
      ctx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new T.CanvasTexture(c);
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    tex.colorSpace = T.SRGBColorSpace;
    return tex;
  }

  const sharedGrainMap = (window.__westKit && window.__westKit.WP && window.__westKit.WP.terrain && window.__westKit.WP.terrain.map)
    ? window.__westKit.WP.terrain.map
    : makeGraniteGrainTex();

  const rockyTerrainMat = toon(0xffffff, { paint: 'cement', vertices: true, side: T.DoubleSide, unique: true });
  rockyTerrainMat.map = sharedGrainMap;
  rockyTerrainMat.needsUpdate = true;

  const Z9M = {
    terrain:        rockyTerrainMat,
    strata:         toon(0xffffff, { paint: 'cement', vertices: true, side: T.DoubleSide, noSnow: true, unique: true }),
    graniteWarmA:   toon(0x948a7a, { paint: 'cement' }),
    graniteWarmB:   toon(0x817768, { paint: 'cement' }),
    graniteWarmC:   toon(0xa19787, { paint: 'cement' }),
    graniteWeath:   toon(0x6e6659, { paint: 'cement' }),
    graniteMoss:    toon(0x6b7757, { paint: 'cement' }),
    mossFissure:    toon(0x4a593c, { paint: 'cement', noSnow: true }),
    mortarCore:     toon(0x3e3b35, { paint: 'cement', noSnow: true }),
    terracePad:     toon(0xa89f8b, { paint: 'cement' }),
    weirGraniteA:   toon(0x7c7365, { paint: 'cement' }),
    weirGraniteB:   toon(0x676055, { paint: 'cement' }),
    concrete:       toon(0x7e827d, { paint: 'cement' }),
    concreteCap:    toon(0x9ca098, { paint: 'cement' }),
    concreteDark:   toon(0x5b5f5c, { paint: 'cement', noSnow: true }),
    tunnelLiner:    toon(0x282c30, { paint: 'cement', side: T.DoubleSide, noSnow: true }),
    tunnelRib:      toon(0x3a3f44, { paint: 'cement', noSnow: true }),
    cavityVoid:     toon(0x0b0e12, { paint: 'plain', noSnow: true }),
    rustMetal:      toon(0x884e35, { paint: 'rust', noSnow: true }),
    woodSleeper:    toon(0x4d3a2c, { paint: 'wood', noSnow: true }),
    steelRail:      toon(0x6c7278, { paint: 'metal', noSnow: true }),
  };

  // Beveled trapezoidal cut-stone block (ExtrudeGeometry — ZERO icosahedrons!)
  function buildCutStoneBlock(parent, x, y, z, w, h, d, mat, rotX = 0, rotY = 0, rotZ = 0, taperTop = 0.04) {
    const hw = w * 0.5, hh = h * 0.5;
    const tw = Math.max(0.04, hw - taperTop);
    const sh = new T.Shape();
    sh.moveTo(-hw, -hh);
    sh.lineTo( hw, -hh);
    sh.lineTo( tw,  hh);
    sh.lineTo(-tw,  hh);
    sh.closePath();
    const bev = Math.min(0.022, w * 0.08, h * 0.09, d * 0.08);
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(0.04, d - bev * 2),
      bevelEnabled: true,
      bevelThickness: bev,
      bevelSize: bev,
      bevelSegments: 1,
    });
    geo.translate(0, 0, -(d - bev * 2) * 0.5);
    const m = mesh(geo, mat, parent, true, true);
    m.position.set(x, y, z);
    m.rotation.order = 'YXZ';
    m.rotation.set(rotX, rotY, rotZ);
    return m;
  }

  // ---------------------------------------------------------------------------
  // 1. Exact Seam Fallback Table (standalone single-zone preview fallback only)
  // ---------------------------------------------------------------------------
  const FALLBACK_EAST_SEAM_05 = [
    [-7.25, 4.1468], [-6.75, 4.1219], [-6.25, 4.0972], [-5.75, 4.0768], [-5.25, 4.0562],
    [-4.75, 4.0378], [-4.25, 4.0265], [-3.75, 4.0230], [-3.25, 4.0257], [-2.75, 4.0314],
    [-2.25, 4.0328], [-1.75, 4.0143], [-1.25, 3.9723], [-0.75, 3.9332], [-0.25, 3.9241],
    [0.25, 3.9327], [0.75, 3.9217], [1.25, 3.8936], [1.75, 3.8696], [2.25, 3.8455],
    [2.75, 3.7564], [3.25, 3.5855], [3.75, 3.3871], [4.25, 3.2443], [4.75, 3.2212],
    [5.25, 3.2184], [5.75, 3.2110], [6.25, 3.1987], [6.75, 3.1828], [7.25, 3.1666],
    [7.75, 3.1541], [8.25, 3.1486], [8.75, 3.1524], [9.25, 3.1659], [9.75, 3.1873],
    [10.25, 3.2133], [10.75, 3.2384], [11.25, 3.2504], [11.75, 3.2446], [12.25, 3.2196],
    [12.75, 2.9300], [13.25, 1.8214], [13.75, 0.7677], [14.25, -0.2539], [14.75, -1.0865],
    [15.25, -1.7457], [15.75, -2.2798], [16.25, -2.7114], [16.75, -3.0982], [17.25, -3.5096],
    [17.75, -3.9500], [18.00, -3.9500],
  ];

  function fallbackSeam05Y(z) {
    if (z <= -7.25) return FALLBACK_EAST_SEAM_05[0][1];
    if (z >= 18.0) return FALLBACK_EAST_SEAM_05[FALLBACK_EAST_SEAM_05.length - 1][1];
    for (let i = 0; i < FALLBACK_EAST_SEAM_05.length - 1; i++) {
      const [z0, y0] = FALLBACK_EAST_SEAM_05[i];
      const [z1, y1] = FALLBACK_EAST_SEAM_05[i + 1];
      if (z >= z0 && z <= z1) return mix(y0, y1, (z - z0) / (z1 - z0));
    }
    return FALLBACK_EAST_SEAM_05[0][1];
  }

  function fallbackSeam06Y(z) {
    const baseEdgeY = fallbackSeam05Y(-7.25);
    const tNorth = clamp((-7.25 - z) / 27.5, 0, 1);
    const hillKeep = 1 - smoothstep(0.06, 0.58, tNorth);
    const riverCut = smoothstep(0.42, 0.68, tNorth);
    const undulate = Math.sin(-19.25 * 0.48 + z * 0.36) * 0.18 * (1 - riverCut) * smoothstep(0.0, 0.14, tNorth);
    const y = baseEdgeY * hillKeep + undulate;
    return mix(y, -3.55, riverCut);
  }

  function exactEastSeamY(z) {
    if (z >= -7.25) {
      return (typeof window.__westTerrainY === 'function')
        ? window.__westTerrainY(-19.25, z)
        : fallbackSeam05Y(z);
    }
    return (typeof window.__nwBankY === 'function')
      ? window.__nwBankY(-19.25, z)
      : fallbackSeam06Y(z);
  }

  function exactEastSlopeDx(z) {
    const y0 = exactEastSeamY(z);
    if (z >= -7.25 && typeof window.__westTerrainY === 'function') {
      return clamp((window.__westTerrainY(-18.75, z) - y0) / 0.50, -0.65, 0.65);
    }
    if (z < -7.25 && typeof window.__nwBankY === 'function') {
      return clamp((window.__nwBankY(-18.75, z) - y0) / 0.50, -0.65, 0.65);
    }
    return 0.0;
  }

  // ---------------------------------------------------------------------------
  // 2. Unified 96x272 Sculpted Granite Mountain Grid + 24-Pass Talus Relaxation
  //    + Hermite C1 East Seam Continuity (Spec R6)
  // ---------------------------------------------------------------------------
  const NX = 96;
  const NZ_N = 144; // 2x 06_north_river_east_wetland (72)
  const NZ_S = 128; // 2x 05_west_shrine (64)
  const NZ = NZ_N + NZ_S;
  const X0 = BOUNDS.x[0], X1 = BOUNDS.x[1];
  const Z0 = BOUNDS.z[0], Z_MID = -7.25, Z1 = BOUNDS.z[1];

  function gridX(ix) { return X0 + (X1 - X0) * (ix / NX); }
  function gridZ(iz) {
    return iz <= NZ_N
      ? Z0 + (Z_MID - Z0) * (iz / NZ_N)
      : Z_MID + (Z1 - Z_MID) * ((iz - NZ_N) / NZ_S);
  }

  function ridgeNoise(x, z) {
    const n1 = 1.0 - Math.abs(Math.sin(x * 0.46 + z * 0.30 + 0.72));
    const n2 = 1.0 - Math.abs(Math.cos(x * 0.94 - z * 0.76 - 0.38));
    const n3 = 1.0 - Math.abs(Math.sin(x * 1.65 + z * 1.35 + 1.10));
    return n1 * 0.58 + n2 * 0.28 + n3 * 0.14;
  }

  function rawGeologicalHeight(x, z) {
    const eastY = exactEastSeamY(z);
    const eastSlope = exactEastSlopeDx(z);
    const dx = clamp(-19.25 - x, 0, 14.0);

    // Hermite C1 transition: continues neighbor slope across x=-19.25 then blends smoothly
    const blendW = mix(2.20, 4.90, smoothstep(9.2, 14.5, z));
    const c1Blend = smoothstep(0.0, blendW, dx);
    const slopeCarry = -eastSlope * dx * Math.exp(-dx * 0.65);

    // Multi-tier weathered granite massif with natural strata ledges
    const ridgeRise = 2.45 * smoothstep(0.0, 13.0, dx) + 0.05 * dx;
    const dMainCrown = Math.hypot((x - (-31.8)) / 8.8, (z - (-2.8)) / 10.6);
    const dSouthCrown = Math.hypot((x - (-31.4)) / 7.2, (z - 9.0) / 7.8);
    const crownBoost = 1.35 * Math.exp(-dMainCrown * dMainCrown) + 0.95 * Math.exp(-dSouthCrown * dSouthCrown);

    const strataBase = ridgeRise + crownBoost;
    const terraceStep = strataBase + 0.16 * Math.sin(strataBase * 3.2) + 0.22 * (ridgeNoise(x, z) - 0.5);
    let y = eastY + slopeCarry + c1Blend * terraceStep;

    // Gentle fore-slope south of terrace so South/East ishigaki stands ~1.10-1.30m proud (deeper embedded!)
    const dBowl = Math.hypot((x - (-25.6)) / 3.9, (z - 4.7) / 2.7);
    y -= 0.72 * Math.exp(-dBowl * dBowl) * c1Blend;

    // B) North Slope & Northwest Granite Gorge (z < -7.25)
    if (z < -7.25) {
      const northRiverMask = smoothstep(-17.4, -24.0, z);
      const hillRiseWest = (1 - northRiverMask) * (ridgeRise * 0.78 + crownBoost * 0.62);
      let northY = eastY + slopeCarry + c1Blend * (hillRiseWest + 0.20 * (ridgeNoise(x, z) - 0.5));

      let streamCx = -29.3;
      if (z > -18.5) {
        const ts = clamp((-7.25 - z) / 11.25, 0, 1);
        streamCx = -30.2 + 0.9 * ts;
      } else {
        const ts = clamp((-18.5 - z) / 16.25, 0, 1);
        streamCx = -29.3 + 4.2 * smoothstep(0, 1, ts);
      }
      const distStream = Math.abs(x - streamCx);
      const valleyMask = (1 - smoothstep(1.35, 6.40, distStream)) * smoothstep(-7.5, -14.8, z) * c1Blend;
      const headDescent = smoothstep(-9.0, -15.2, z);
      const weirDrop = smoothstep(-17.6, -21.2, z);
      const upperStreamBed = mix(2.15, -0.78, headDescent);
      const streamBed = mix(upperStreamBed, -3.40, weirDrop);
      const bedTarget = mix(streamBed, -3.55, northRiverMask);
      northY = mix(northY, bedTarget, Math.max(valleyMask, northRiverMask * c1Blend));

      const northBlend = smoothstep(-7.25, -11.5, z);
      y = mix(y, northY, northBlend);
    }

    // C) 2D SDF Carve: Deeper-Embedded Mid-Mountain Terrace Pad (PAD_Y = 5.95m)
    //    Uphill West & North hillside rises naturally above PAD_Y; South & East sit ~1.10-1.30m below
    {
      const tx0 = -28.5, tx1 = -23.0, tz0 = -1.5, tz1 = 3.0;
      const dxt = Math.max(tx0 - x, 0, x - tx1);
      const dzt = Math.max(tz0 - z, 0, z - tz1);
      const distT = Math.hypot(dxt, dzt);
      if (distT < 2.4) {
        const padMask = 1 - smoothstep(0.0, 0.42, distT);
        if (padMask > 0.001) {
          y = mix(y, PAD_Y - 0.05, padMask);
        } else if (x >= tx0 + 0.1 && z >= tz0 + 0.1) {
          const apronMask = (1 - smoothstep(0.32, 2.35, distT)) * c1Blend;
          y = mix(y, Math.min(y, PAD_Y - 1.22), apronMask * 0.62);
        }
      }
    }

    // D) 2D SDF Carve: Approach Stair Trench (strictly 0.16m below 13-step flight!)
    if (x >= -23.30 && x <= -19.25 && z >= 0.70 && z <= 3.15) {
      const u = clamp((-19.25 - x) / 3.75, 0, 1);
      const pathZ = mix(1.72, 1.98, u);
      const distP = Math.abs(z - pathZ);
      const trenchMask = (1 - smoothstep(0.68, 1.35, distP)) * smoothstep(0.0, 0.06, u);
      const rampY = mix(3.82, PAD_Y - 0.16, u);
      y = mix(y, rampY, trenchMask);
    }

    // E) South Multi-Tier Terraced Granite Cut & Flush Portal Roof (fixes hollow cave 1 & steep wall 2!)
    if (z > 6.8) {
      // Broad stepped granite slope from z=6.8 -> 14.2 (~36-42 deg instead of 65 deg mud wall)
      const preSlopeZ = smoothstep(6.8, 14.2, z);
      const preSlopeX = 1 - smoothstep(-26.6, -30.0, x);
      const steppedTarget = mix(3.55, -0.55, smoothstep(7.2, 13.8, z)) + 0.16 * Math.sin(z * 1.45);
      y = mix(y, Math.min(y, steppedTarget), preSlopeZ * preSlopeX * c1Blend * 0.84);

      // Railway trough east of PORTAL_X = -27.10
      const pitXMask = 1 - smoothstep(-26.25, -27.15, x);
      const pitZMask = smoothstep(11.2, 15.1, z);
      const pitSeam = smoothstep(0.0, 1.15, dx);
      const trackDist = Math.abs(z - TRACK_Z);
      const pitFloor = -4.24 + 0.28 * smoothstep(1.35, 3.2, trackDist);
      y = mix(y, pitFloor, pitXMask * pitZMask * pitSeam);

      // Portal roof & west rock shoulder: rests FLUSH on concrete cornice (-0.36m) at PORTAL_X
      // and rises smoothly westward at ~30 deg -> ZERO hollow gap above tunnel portal!
      if (x <= -26.35 && z >= 13.0) {
        const roofZ = smoothstep(13.0, 14.6, z);
        const roofX = smoothstep(-26.35, -27.05, x);
        const westRise = 0.52 * clamp(-27.25 - x, 0, 6.0);
        const portalCrownY = -0.34 + westRise + 0.14 * (ridgeNoise(x, z) - 0.5);
        y = mix(y, portalCrownY, roofZ * roofX);
      }
    }

    return y;
  }

  // Build unified height grid & run 24-pass Talus-Angle Relaxation
  const H_GRID = new Float32Array((NX + 1) * (NZ + 1));
  const LOCK_GRID = new Uint8Array((NX + 1) * (NZ + 1));
  for (let iz = 0; iz <= NZ; iz++) {
    const z = gridZ(iz);
    for (let ix = 0; ix <= NX; ix++) {
      const x = gridX(ix);
      const idx = iz * (NX + 1) + ix;
      H_GRID[idx] = rawGeologicalHeight(x, z);
      const onEastSeam = ix >= NX - 1;
      const inPad = (x >= -28.5 && x <= -23.0 && z >= -1.5 && z <= 3.0);
      const stairU = clamp((-19.25 - x) / 3.75, 0, 1);
      const inStairCore = (x >= -23.08 && x <= -19.32 && Math.abs(z - mix(1.72, 1.98, stairU)) < 0.72);
      const inTrack = (x >= -26.6 && z >= 14.8 && z <= 18.0);
      const onPortalShoulder = (x <= -27.25 && z >= 13.8 && z <= 18.0);
      if (onEastSeam || inPad || inStairCore || inTrack || onPortalShoulder) {
        LOCK_GRID[idx] = 1;
      }
    }
  }

  for (let iter = 0; iter < 24; iter++) {
    const dx = (X1 - X0) / NX;
    for (let iz = 1; iz < NZ; iz++) {
      const z = gridZ(iz);
      const dz = Math.abs(gridZ(iz + 1) - gridZ(iz));
      for (let ix = 1; ix < NX; ix++) {
        const idx = iz * (NX + 1) + ix;
        if (LOCK_GRID[idx]) continue;
        const x = gridX(ix);
        const isRockCliff = (z > 11.2 && x < -25.6) || (z < -12.5 && z > -20.5 && x < -25.0);
        const maxTan = isRockCliff ? 1.42 : 0.96; // 54.8 deg granite cliffs vs 43.8 deg soil slopes
        const hC = H_GRID[idx];
        let delta = 0;
        const nL = H_GRID[idx - 1], nR = H_GRID[idx + 1];
        const nN = H_GRID[idx - (NX + 1)], nS = H_GRID[idx + (NX + 1)];
        const dL = hC - nL, mX = maxTan * dx;
        if (Math.abs(dL) > mX) delta -= Math.sign(dL) * (Math.abs(dL) - mX) * 0.24;
        const dR = hC - nR;
        if (Math.abs(dR) > mX) delta -= Math.sign(dR) * (Math.abs(dR) - mX) * 0.24;
        const dN = hC - nN, mZ = maxTan * dz;
        if (Math.abs(dN) > mZ) delta -= Math.sign(dN) * (Math.abs(dN) - mZ) * 0.24;
        const dS = hC - nS;
        if (Math.abs(dS) > mZ) delta -= Math.sign(dS) * (Math.abs(dS) - mZ) * 0.24;
        H_GRID[idx] = hC + delta;
      }
    }
  }

  function zone09TerrainY(x, z) {
    if (x >= -19.25 - 1e-4) return exactEastSeamY(z);
    const fx = clamp(((x - X0) / (X1 - X0)) * NX, 0, NX);
    const fz = (z <= Z_MID)
      ? clamp(((z - Z0) / (Z_MID - Z0)) * NZ_N, 0, NZ_N)
      : NZ_N + clamp(((z - Z_MID) / (Z1 - Z_MID)) * NZ_S, 0, NZ_S);
    const ix = Math.min(NX - 1, Math.floor(fx));
    const iz = Math.min(NZ - 1, Math.floor(fz));
    const tx = fx - ix;
    const tz = fz - iz;
    const i00 = iz * (NX + 1) + ix;
    const h0 = mix(H_GRID[i00], H_GRID[i00 + 1], tx);
    const h1 = mix(H_GRID[i00 + NX + 1], H_GRID[i00 + NX + 2], tx);
    return mix(h0, h1, tz);
  }

  function zone09SlopeNormal(cx, cz, eps = 0.20) {
    const yL = zone09TerrainY(cx - eps, cz);
    const yR = (cx + eps > -19.25)
      ? (cz >= -7.25
          ? (typeof window.__westTerrainY === 'function' ? window.__westTerrainY(cx + eps, cz) : zone09TerrainY(-19.25, cz))
          : (typeof window.__nwBankY === 'function' ? window.__nwBankY(cx + eps, cz) : zone09TerrainY(-19.25, cz)))
      : zone09TerrainY(cx + eps, cz);
    const yN = zone09TerrainY(cx, cz - eps);
    const yS = zone09TerrainY(cx, cz + eps);
    const n = new T.Vector3(yL - yR, 2 * eps, yN - yS).normalize();
    return [n.x, n.y, n.z];
  }

  window.__zone09TerrainY = zone09TerrainY;
  window.__zone09SlopeNormal = zone09SlopeNormal;

  if (window.HikarizakaZoneAPI) {
    if (typeof window.HikarizakaZoneAPI.registerWalkBounds === 'function') {
      window.HikarizakaZoneAPI.registerWalkBounds({ x: BOUNDS.x, z: BOUNDS.z });
    }
    if (typeof window.HikarizakaZoneAPI.registerFloorHeight === 'function') {
      window.HikarizakaZoneAPI.registerFloorHeight({ x: BOUNDS.x, z: BOUNDS.z }, zone09TerrainY);
    }
    if (typeof window.HikarizakaZoneAPI.registerSnowShelter === 'function') {
      // Tunnel portal & concrete barrel roof snow shelter (Spec R7)
      window.HikarizakaZoneAPI.registerSnowShelter({
        x0: -32.60, x1: -26.40, y0: -4.40, y1: -0.35, z0: 14.20, z1: 18.00,
      });
    }
  }

  // ---------------------------------------------------------------------------
  // 3. Sculpted Warm-Granite Mountain Mesh + Aligned Plinth + Split Strata Walls
  // ---------------------------------------------------------------------------
  (function buildSculptedGraniteMountain() {
    // Warm grey-brown weathered granite palette matching 05_west_shrine stones
    const cSunGrass   = new T.Color(0x80a056);
    const cShadeMoss  = new T.Color(0x527242);
    const cRockWarmHi = new T.Color(0x988e7f);
    const cRockWarmMd = new T.Color(0x7c7265);
    const cRockWarmDk = new T.Color(0x5a5248);
    const cRockMoss   = new T.Color(0x616e4b);
    const cPathDirt   = new T.Color(0xb09670);
    const cSlideMud   = new T.Color(0x906947);
    const cWetClay    = new T.Color(0x5a4532);
    const cBankGravel = new T.Color(0x827968);
    const cRiverSilt  = new T.Color(0x4c5e5a);
    const tmpC = new T.Color();
    const rockC = new T.Color();

    function computeVertexColor(x, y, z) {
      const nPatch = 0.5 + 0.5 * Math.sin(x * 0.55 + z * 0.42) * Math.cos(x * 0.32 - z * 0.48);
      const nRock  = ridgeNoise(x * 1.15, z * 1.15);
      tmpC.copy(cSunGrass).lerp(cShadeMoss, nPatch * 0.48 + smoothstep(6.0, -8.0, z) * 0.22);

      // Slope-driven warm weathered granite exposure (> 24 deg transitions to granite strata!)
      const gx = (zone09TerrainY(x + 0.20, z) - zone09TerrainY(x - 0.20, z)) / 0.40;
      const gz = (zone09TerrainY(x, z + 0.20) - zone09TerrainY(x, z - 0.20)) / 0.40;
      const slopeMag = Math.hypot(gx, gz);
      const rockK = smoothstep(0.42, 0.88, slopeMag);
      if (rockK > 0.01) {
        rockC.copy(cRockWarmHi)
          .lerp(cRockWarmMd, nRock * 0.72)
          .lerp(cRockWarmDk, smoothstep(0.85, 1.50, slopeMag) * 0.55);
        // Subtle moss streaks in granite crevices
        const mossK = smoothstep(0.62, 0.88, Math.sin(x * 1.4 - z * 1.1 + y * 0.8) * 0.5 + 0.5) * 0.32;
        rockC.lerp(cRockMoss, mossK);
        tmpC.lerp(rockC, rockK * 0.94);
      }

      // Organic cross-seam landslide earth/rock flowing smoothly from 05 across x=-19.25
      const edgeWobble = Math.sin(z * 0.92) * 1.10 + Math.cos(x * 0.78 + z * 0.42) * 0.62;
      if (z > 10.2 && x > -27.6) {
        const slideZ = smoothstep(10.6 + edgeWobble * 0.55, 13.8, z);
        const slideX = 1 - smoothstep(-24.4 + edgeWobble * 0.60, -27.2, x);
        const slideK = slideZ * slideX;
        tmpC.lerp(cSlideMud, slideK * 0.76);
        if (y < -1.2) tmpC.lerp(cWetClay, smoothstep(-1.2, -3.7, y) * slideK * 0.54);
      }

      if (z < -11.5) {
        if (y < -1.35) tmpC.lerp(cBankGravel, smoothstep(-1.35, -2.02, y) * 0.90);
        if (y < -2.00) tmpC.lerp(cRiverSilt, smoothstep(-2.00, -2.95, y) * 0.95);
      }

      // Warm compacted earth along stair approach trench
      const dApproach = Math.hypot((x + 21.1) / 2.6, (z - 1.85) / 1.20);
      if (dApproach < 1.2) tmpC.lerp(cPathDirt, (1 - smoothstep(0.35, 1.15, dApproach)) * 0.56);

      return [tmpC.r, tmpC.g, tmpC.b];
    }

    function buildTerrainPatch(x0, x1, z0, z1, nx, nz, weldToWestTop, cutTunnelMouth) {
      const pos = [], col = [], uv = [], norm = [], idx = [];
      for (let iz = 0; iz <= nz; iz++) {
        const z = z0 + (z1 - z0) * (iz / nz);
        for (let ix = 0; ix <= nx; ix++) {
          const x = x0 + (x1 - x0) * (ix / nx);
          const y = zone09TerrainY(x, z);
          pos.push(x, y, z);
          uv.push((x - x0) * 0.68, (z - z0) * 0.68);
          const [r, g, b] = computeVertexColor(x, y, z);
          col.push(r, g, b);
          const [nxv, nyv, nzv] = zone09SlopeNormal(x, z, 0.20);
          norm.push(nxv, nyv, nzv);
        }
      }
      for (let iz = 0; iz < nz; iz++) {
        const zMid = z0 + (z1 - z0) * ((iz + 0.5) / nz);
        for (let ix = 0; ix < nx; ix++) {
          const xMid = x0 + (x1 - x0) * ((ix + 0.5) / nx);
          // Cut ONLY the recessed archway below cornice (-0.55m), never the roof resting on cornice!
          if (cutTunnelMouth && xMid > -27.40 && xMid < -26.45 && zMid > 15.05 && zMid < 17.55 && zone09TerrainY(xMid, zMid) < -0.55) {
            continue;
          }
          const a = iz * (nx + 1) + ix;
          idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
      geo.setAttribute('normal', new T.Float32BufferAttribute(norm, 3));
      geo.setIndex(idx);

      // Exact 2:1 watertight seam weld to 05_west_shrine (nz05 = 64, our nz = 128)
      if (weldToWestTop && window.__westTopGeo && window.__westTopGeo.attributes) {
        const wGeo = window.__westTopGeo;
        const wNX = window.__westTopNX || 48;
        const wp = wGeo.attributes.position;
        const wc = wGeo.attributes.color;
        const wn = wGeo.attributes.normal;
        const pAttr = geo.attributes.position;
        const cAttr = geo.attributes.color;
        const nAttr = geo.attributes.normal;
        for (let iz = 0; iz <= nz; iz++) {
          const myIdx = iz * (nx + 1) + nx;
          const f05 = iz * 0.5;
          const i0 = Math.floor(f05);
          const i1 = Math.min(64, Math.ceil(f05));
          const t = f05 - i0;
          const w0 = i0 * (wNX + 1);
          const w1 = i1 * (wNX + 1);
          if (w1 < wp.count) {
            const sx = mix(wp.getX(w0), wp.getX(w1), t);
            const sy = mix(wp.getY(w0), wp.getY(w1), t);
            const sz = mix(wp.getZ(w0), wp.getZ(w1), t);
            pAttr.setXYZ(myIdx, sx, sy, sz);
            cAttr.setXYZ(
              myIdx,
              mix(wc.getX(w0), wc.getX(w1), t),
              mix(wc.getY(w0), wc.getY(w1), t),
              mix(wc.getZ(w0), wc.getZ(w1), t)
            );
            const [snx, sny, snz] = zone09SlopeNormal(sx, sz, 0.22);
            nAttr.setXYZ(myIdx, snx, sny, snz);
            if (t === 0) wn.setXYZ(w0, snx, sny, snz);
          }
        }
        pAttr.needsUpdate = true;
        cAttr.needsUpdate = true;
        nAttr.needsUpdate = true;
        wn.needsUpdate = true;
      }
      return geo;
    }

    const southGeo = buildTerrainPatch(X0, X1, Z_MID, Z1, NX, NZ_S, true, true);
    const northGeo = buildTerrainPatch(X0, X1, Z0, Z_MID, NX, NZ_N, false, false);

    // Weld internal z = -7.25 seam
    {
      const nRowOff = NZ_N * (NX + 1);
      const np = northGeo.attributes.position, nn = northGeo.attributes.normal, nc = northGeo.attributes.color;
      const sp = southGeo.attributes.position, sn = southGeo.attributes.normal, sc = southGeo.attributes.color;
      for (let ix = 0; ix <= NX; ix++) {
        const sx = sp.getX(ix), sy = sp.getY(ix), sz = sp.getZ(ix);
        np.setXYZ(nRowOff + ix, sx, sy, sz);
        nc.setXYZ(nRowOff + ix, sc.getX(ix), sc.getY(ix), sc.getZ(ix));
        const ax = (nn.getX(nRowOff + ix) + sn.getX(ix)) * 0.5;
        const ay = (nn.getY(nRowOff + ix) + sn.getY(ix)) * 0.5;
        const az = (nn.getZ(nRowOff + ix) + sn.getZ(ix)) * 0.5;
        const l = Math.hypot(ax, ay, az) || 1;
        nn.setXYZ(nRowOff + ix, ax / l, ay / l, az / l);
        sn.setXYZ(ix, ax / l, ay / l, az / l);
      }
      np.needsUpdate = true; nn.needsUpdate = true; nc.needsUpdate = true;
      sn.needsUpdate = true;
    }

    mesh(southGeo, Z9M.terrain, satoyamaScene, true, true);
    mesh(northGeo, Z9M.terrain, satoyamaScene, true, true);

    // Solid bottom plinth base 100% aligned to 05 & 06: y=-4.575, h=0.35 (bottom -4.75, top -4.40)
    box(satoyamaScene, M.base, -26.25, -4.575, -8.375, 14.0, 0.35, 52.75, true);

    // Geological strata walls on West (x=-33.25), North (z=-34.75), and SPLIT South (z=18.0)
    // Spec R4: southEdge explicitly skips the tunnel portal headwall span [PORTAL_X - 0.72, PORTAL_X + 0.72]
    // so ZERO coplanar faces can Z-fight with the concrete portal!
    const cTopSoil = new T.Color(0x6b5c46), cClay = new T.Color(0x80654c), cBedrock = new T.Color(0x595248);
    const wPos = [], wCol = [];
    function pushStrataV(x, y, z, topY) {
      wPos.push(x, y, z);
      const d = clamp(topY - y, 0, 12.0);
      const c = tmpC.copy(cTopSoil);
      if (d > 0.35) c.lerp(cClay, smoothstep(0.35, 1.45, d));
      if (d > 1.80) c.lerp(cBedrock, smoothstep(1.80, 3.40, d));
      wCol.push(c.r, c.g, c.b);
    }
    function addStrataStrip(pts) {
      const bot = -4.40;
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay, az] = pts[i], [bx, by, bz] = pts[i + 1];
        const topA = Math.max(ay, bot + 0.06), topB = Math.max(by, bot + 0.06);
        const midA = Math.max(bot + 0.20, topA - 1.30), midB = Math.max(bot + 0.20, topB - 1.30);
        pushStrataV(ax, topA, az, topA); pushStrataV(ax, midA, az, topA); pushStrataV(bx, topB, bz, topB);
        pushStrataV(bx, topB, bz, topB); pushStrataV(ax, midA, az, topA); pushStrataV(bx, midB, bz, topB);
        pushStrataV(ax, midA, az, topA); pushStrataV(ax, bot, az, topA);  pushStrataV(bx, midB, bz, topB);
        pushStrataV(bx, midB, bz, topB); pushStrataV(ax, bot, az, topA);  pushStrataV(bx, bot, bz, topB);
      }
    }
    const westEdge = [], northEdge = [], southEdgeWest = [], southEdgeEast = [];
    for (let iz = 0; iz <= 128; iz++) {
      const z = Z0 + (Z1 - Z0) * (iz / 128);
      westEdge.push([X0, zone09TerrainY(X0, z), z]);
    }
    for (let ix = 0; ix <= NX; ix++) {
      const x = X0 + (X1 - X0) * (ix / NX);
      northEdge.push([x, zone09TerrainY(x, Z0), Z0]);
      // Disjoint split around PORTAL_X to prevent coplanar Z-fighting (Spec R4)
      if (x <= PORTAL_X - 0.72) {
        southEdgeWest.push([x, zone09TerrainY(x, Z1), Z1]);
      } else if (x >= PORTAL_X + 0.72) {
        southEdgeEast.push([x, zone09TerrainY(x, Z1), Z1]);
      }
    }
    // Exact endpoints right up to the safe clearance margin outside portal headwall
    southEdgeWest.push([PORTAL_X - 0.72, zone09TerrainY(PORTAL_X - 0.72, Z1), Z1]);
    southEdgeEast.unshift([PORTAL_X + 0.72, zone09TerrainY(PORTAL_X + 0.72, Z1), Z1]);

    addStrataStrip(westEdge);
    addStrataStrip([...northEdge].reverse());
    addStrataStrip(southEdgeWest);
    addStrataStrip(southEdgeEast);

    const isEastLoaded = !(window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.activeZoneIds)
      && !window.WORLD_CONTEXT.activeZoneIds.includes('05_west_shrine'));
    if (!isEastLoaded) {
      const eastEdge = [];
      for (let iz = 0; iz <= 128; iz++) {
        const z = Z0 + (Z1 - Z0) * (iz / 128);
        eastEdge.push([X1, zone09TerrainY(X1, z), z]);
      }
      addStrataStrip([...eastEdge].reverse());
    }

    const strataGeo = new T.BufferGeometry();
    strataGeo.setAttribute('position', new T.Float32BufferAttribute(wPos, 3));
    strataGeo.setAttribute('color', new T.Float32BufferAttribute(wCol, 3));
    strataGeo.computeVertexNormals();
    mesh(strataGeo, Z9M.strata, satoyamaScene, true, true);

    // Subtle native HKProps landslide accent boulders strictly along the C1 east seam (zero hamburger stacks!)
    const hkProps = getHKProps();
    if (hkProps && typeof hkProps.buildLandscapeRocks === 'function') {
      const seamAccents = [
        [-20.15, 14.85, 'mossBoulder', 1.15, 0.65, 0.98, 0.45, 951],
        [-21.45, 14.15, 'rubbleStone', 0.95, 0.54, 0.85, 1.85, 952],
        [-20.65, 13.10, 'mossBoulder', 1.05, 0.60, 0.92, 2.60, 953],
        [-22.65, 13.75, 'rubbleStone', 0.92, 0.50, 0.82, 0.95, 954],
      ];
      for (let i = 0; i < seamAccents.length; i++) {
        const [bx, bz, v, sx, sy, sz, ry, seed] = seamAccents[i];
        const by = zone09TerrainY(bx, bz);
        zone09Adopt(satoyamaScene, hkProps.buildLandscapeRocks(satoyamaScene, {
          variant: v, x: bx, y: by - 0.12, z: bz, ry, sx, sy, sz, seed, weathering: 0.84, name: `跨区塌方点景岩_${i + 1}`,
        }));
      }
    }
  })();

  // ---------------------------------------------------------------------------
  // 4. Seamless North River + Cut-Granite Weir + Organic Creek Pool + Volumetric Waterfall
  // ---------------------------------------------------------------------------
  (function buildRiverGorgeAndWaterfall() {
    const gorgeGroup = group(satoyamaScene, 0, 0, 0, '西北岩谷拦水堰');
    const z6 = window.__hkZone06River || null;
    const rs = (z6 && z6.riverShared) ? z6.riverShared : null;
    const sliderEl = (typeof document !== 'undefined') ? document.getElementById('waterLevelSlider') : null;
    const sliderInitY = (sliderEl && Number.isFinite(parseFloat(sliderEl.value))) ? parseFloat(sliderEl.value) : null;
    let curWY = (typeof window.__hkRiverWaterY === 'number' && Number.isFinite(window.__hkRiverWaterY))
      ? window.__hkRiverWaterY
      : ((window.WorldState && typeof window.WorldState.waterY === 'number' && Number.isFinite(window.WorldState.waterY))
        ? window.WorldState.waterY
        : ((rs && typeof rs.getWaterY === 'function') ? rs.getWaterY() : (sliderInitY !== null ? sliderInitY : BOUNDS.waterY)));

    const riverTopMat = (rs && rs.riverTopMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterMaterial === 'function')
      ? window.HKWaterSystem.createWaterMaterial('river', {
          useEdgeAttr: true, flowVec: [0.42, 0.0],
          shallowDay: 0x6ecac0, deepDay: 0x145a6e, shallowNight: 0x1f556e, deepNight: 0x05213a, alphaRange: [0.34, 0.68],
        })
      : new T.MeshPhysicalMaterial({ color: 0x2b7e86, roughness: 0.185, transparent: true, opacity: 0.56, depthWrite: false, side: T.FrontSide }));

    const riverSideMat = (rs && rs.riverSideMat) || ((window.HKWaterSystem && typeof window.HKWaterSystem.createWaterSectionMaterial === 'function')
      ? window.HKWaterSystem.createWaterSectionMaterial('river', { topY: curWY, bottomY: -4.4 })
      : new T.MeshPhysicalMaterial({ color: 0x145a6e, roughness: 0.22, transparent: true, opacity: 0.58, depthWrite: false, side: T.DoubleSide }));

    const w09X0 = -33.24, w09X1 = -19.23;
    const w09W = w09X1 - w09X0;
    const w09CX = (w09X0 + w09X1) * 0.5;
    const waterLen = rs ? rs.waterLen : 18.55;
    const waterCZ = rs ? rs.waterCZ : -25.475;
    const zNorth = rs ? rs.zNorth : -34.75;

    const wPlane09Geo = new T.PlaneGeometry(w09W, waterLen, 28, 24);
    function refreshRiver09EdgeDist(wy) {
      if (!window.HKWaterSystem || typeof window.HKWaterSystem.attachEdgeDistAttr !== 'function') return;
      window.HKWaterSystem.attachEdgeDistAttr(T, wPlane09Geo, (vx, vy) => {
        const wx = w09CX + vx, wz = waterCZ - vy;
        return clamp((wy - zone09TerrainY(wx, wz)) / 1.55, 0.0, 1.0);
      });
    }
    refreshRiver09EdgeDist(curWY);

    const wPlane09 = mesh(wPlane09Geo, riverTopMat, satoyamaDynamic, false, true);
    wPlane09.name = 'zone09_river_surface';
    wPlane09.rotation.x = -Math.PI / 2;
    wPlane09.position.set(w09CX, curWY, waterCZ);
    wPlane09.renderOrder = 2;
    wPlane09.userData.__hkWater = true;

    function _curtainBot09(x, z, topY) {
      const bed = zone09TerrainY(x, z);
      return Math.min(topY - 0.02, (Number.isFinite(bed) ? bed : -3.55) - 0.05);
    }
    function buildCurtain09(axis, fixed, a0, a1, segs, topY) {
      const n = Math.max(2, Math.floor(segs) + 1);
      const pos = new Float32Array(n * 2 * 3);
      const uv = new Float32Array(n * 2 * 2);
      const idx = [];
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1), s = a0 + (a1 - a0) * u;
        const x = axis === 'x' ? s : fixed, z = axis === 'x' ? fixed : s;
        const bed = zone09TerrainY(x, z);
        const isWet = bed < topY - 0.03;
        const p = i * 6;
        pos[p] = x; pos[p + 1] = isWet ? topY : bed - 0.05; pos[p + 2] = z;
        pos[p + 3] = x; pos[p + 4] = isWet ? _curtainBot09(x, z, topY) : bed - 0.05; pos[p + 5] = z;
        const q = i * 4;
        uv[q] = u; uv[q + 1] = 1; uv[q + 2] = u; uv[q + 3] = 0;
        if (i < n - 1) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uv, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      geo.userData.__hkBedCurtain09 = { axis, fixed, a0, a1, count: n };
      return geo;
    }
    function updateCurtain09(meshObj, topY) {
      if (!meshObj || !meshObj.geometry) return;
      const geo = meshObj.geometry, meta = geo.userData.__hkBedCurtain09, attr = geo.attributes.position;
      if (!meta || !attr) return;
      for (let i = 0; i < meta.count; i++) {
        const u = i / (meta.count - 1), s = meta.a0 + (meta.a1 - meta.a0) * u;
        const x = meta.axis === 'x' ? s : meta.fixed, z = meta.axis === 'x' ? meta.fixed : s;
        const bed = zone09TerrainY(x, z);
        const isWet = bed < topY - 0.03;
        attr.setY(i * 2, isWet ? topY : bed - 0.05);
        attr.setY(i * 2 + 1, isWet ? _curtainBot09(x, z, topY) : bed - 0.05);
      }
      attr.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
    }

    const wNorth09 = mesh(buildCurtain09('x', zNorth + 0.01, w09X0, w09X1, 48, curWY), riverSideMat, satoyamaDynamic, false, false);
    wNorth09.name = 'zone09_river_section_north';
    const wWest09 = mesh(buildCurtain09('z', w09X0, zNorth + 0.01, -18.50, 48, curWY), riverSideMat, satoyamaDynamic, false, false);
    wWest09.name = 'zone09_river_section_west';

    // B) Recessed Mountain Creek Pool (strictly nested inside carved creek bed -0.78m, ZERO floating disc!)
    const upperStreamMat = (window.HKWaterSystem && typeof window.HKWaterSystem.createWaterMaterial === 'function')
      ? window.HKWaterSystem.createWaterMaterial('stream', { flowVec: [0.0, -0.55], alphaRange: [0.38, 0.66] })
      : riverTopMat;
    const upperPoolY = -0.58;
    const poolShape = new T.Shape();
    poolShape.moveTo(-1.15, -2.35);
    poolShape.bezierCurveTo(-1.55, -1.10, -1.45,  0.65, -0.85,  1.85);
    poolShape.bezierCurveTo(-0.20,  2.25,  0.65,  2.15,  1.05,  1.45);
    poolShape.bezierCurveTo( 1.45,  0.55,  1.40, -1.05,  1.05, -2.35);
    poolShape.closePath();
    const upperPool = mesh(new T.ShapeGeometry(poolShape, 14), upperStreamMat, satoyamaDynamic, false, true);
    upperPool.name = 'zone09_upper_gorge_stream';
    upperPool.rotation.x = -Math.PI / 2;
    upperPool.position.set(-29.32, upperPoolY, -16.15);
    upperPool.renderOrder = 2;
    upperPool.userData.__hkWater = true;

    // C) South landslide interior shallow pool flush with 05's y = -4.10m pool
    const interiorPoolMat = (window.HKWaterSystem && typeof window.HKWaterSystem.createWaterMaterial === 'function')
      ? window.HKWaterSystem.createWaterMaterial('interior', { alphaRange: [0.14, 0.30] })
      : riverTopMat;
    const southPool = mesh(new T.PlaneGeometry(7.80, 3.60, 6, 4), interiorPoolMat, satoyamaDynamic, false, true);
    southPool.name = 'zone09_south_landslide_pool';
    southPool.rotation.x = -Math.PI / 2;
    southPool.position.set(-23.15, -4.10, 16.15);
    southPool.renderOrder = 2;
    southPool.userData.__hkWater = true;

    // D) Cut-Granite Stepped Check-Dam Weir (mortar core recessed BEHIND front granite courses!)
    box(gorgeGroup, Z9M.mortarCore, -29.30, -1.55, -18.22, 4.10, 1.80, 0.56, true);
    for (let row = 0; row < 4; row++) {
      const wy = -2.18 + row * 0.42;
      const wz = -18.78 + row * 0.08;
      for (let c = 0; c < 6; c++) {
        const wx = -31.15 + c * 0.74 + (row % 2) * 0.14;
        // Center spillway notch on top 2 courses
        if (row === 3 && wx > -30.15 && wx < -28.45) continue;
        const mat = (row + c) % 4 === 0 ? Z9M.graniteMoss : ((row + c) % 2 === 0 ? Z9M.graniteWarmA : Z9M.graniteWarmB);
        buildCutStoneBlock(gorgeGroup, wx, wy, wz, 0.72, 0.40, 0.76, mat, -0.06, 0, 0, 0.025);
      }
    }
    // Warm granite spillway sill lip flush below upperPoolY (-0.58m)
    buildCutStoneBlock(gorgeGroup, -29.30, -0.72, -18.58, 1.95, 0.22, 0.88, Z9M.graniteWarmC, 0, 0, 0, 0.02);
    // Continuous translucent weir-crest water sheet bridging upper pool -> 5 waterfall streams (ZERO black U-gaps!)
    const crestSheet = mesh(new T.BoxGeometry(1.74, 0.09, 0.58), upperStreamMat, satoyamaDynamic, false, false);
    crestSheet.position.set(-29.30, -0.58, -18.58);
    crestSheet.renderOrder = 3;

    const hkProps = getHKProps();
    if (hkProps && typeof hkProps.buildLandscapeRocks === 'function') {
      const bankRocks = [
        [-27.60, -19.85, 'mossBoulder', 1.10, 0.52, 0.90, 0.4, 901],
        [-30.95, -19.75, 'mossBoulder', 1.12, 0.54, 0.92, 1.7, 902],
      ];
      for (let i = 0; i < bankRocks.length; i++) {
        const [bx, bz, v, sx, sy, sz, ry, seed] = bankRocks[i];
        zone09Adopt(gorgeGroup, hkProps.buildLandscapeRocks(gorgeGroup, {
          variant: v, x: bx, y: zone09TerrainY(bx, bz) - 0.08, z: bz, ry, sx, sy, sz, seed, weathering: 0.80, name: `溪畔苔岩_${i + 1}`,
        }));
      }
    }

    // E) Volumetric 5-Stream Waterfall + Plunge Impact Foam
    const wfGroup = group(satoyamaDynamic, 0, 0, 0, '西北峡谷立体跌水');
    const z9FallU = {
      uTime: (window.HKWaterSystem && window.HKWaterSystem.uniforms) ? window.HKWaterSystem.uniforms.uTime : { value: 0 },
      uNightK: (window.HKWaterSystem && window.HKWaterSystem.uniforms) ? window.HKWaterSystem.uniforms.uNightK : { value: 0 },
    };
    const wfStreamMat = new T.ShaderMaterial({
      uniforms: {
        uTime: z9FallU.uTime, uNightK: z9FallU.uNightK,
        uColCoreDay: { value: new T.Color(0x52a8be) }, uColEdgeDay: { value: new T.Color(0xd2f4f8) },
        uColCoreNight: { value: new T.Color(0x1b4e68) }, uColEdgeNight: { value: new T.Color(0x5e9cb2) },
      },
      vertexShader: `
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vN = normalize(normalMatrix * normal);
          vView = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime; uniform float uNightK;
        uniform vec3 uColCoreDay; uniform vec3 uColEdgeDay;
        uniform vec3 uColCoreNight; uniform vec3 uColEdgeNight;
        varying vec2 vUv; varying vec3 vN; varying vec3 vView;
        void main() {
          float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vView))), 1.75);
          float streak1 = sin(vUv.x * 36.0 + sin(vUv.y * 10.0 - uTime * 3.8) * 1.4) * 0.5 + 0.5;
          float streak2 = sin(vUv.x * 64.0 - uTime * 2.1 + vUv.y * 18.0) * 0.5 + 0.5;
          float rush = smoothstep(0.32, 0.92, streak1 * 0.65 + streak2 * 0.35);
          float crest = smoothstep(0.14, 0.0, vUv.y) * 0.55;
          float plunge = smoothstep(0.76, 1.0, vUv.y) * 0.72;
          vec3 coreC = mix(uColCoreDay, uColCoreNight, uNightK);
          vec3 edgeC = mix(uColEdgeDay, uColEdgeNight, uNightK);
          vec3 col = mix(coreC, edgeC, clamp(fres * 0.58 + rush * 0.42 + crest + plunge, 0.0, 1.0));
          float alpha = clamp(0.62 + fres * 0.24 + rush * 0.10 + crest * 0.14, 0.0, 0.92);
          gl_FragColor = vec4(col, alpha);
        }
      `,
      transparent: true, depthWrite: false, side: T.FrontSide,
    });

    const wfDefs = [
      { ox: -0.68, rxBase: 0.20, ryBase: 0.14, reachZ: -1.16, phase: 0.2 },
      { ox: -0.34, rxBase: 0.26, ryBase: 0.17, reachZ: -1.24, phase: 1.5 },
      { ox:  0.00, rxBase: 0.30, ryBase: 0.19, reachZ: -1.28, phase: 2.9 },
      { ox:  0.34, rxBase: 0.25, ryBase: 0.16, reachZ: -1.22, phase: 4.1 },
      { ox:  0.66, rxBase: 0.19, ryBase: 0.13, reachZ: -1.14, phase: 5.3 },
    ];
    const wfSegLen = 22, wfSegRad = 12, lipY = -0.56, lipZ = -18.62;
    const wfMeshes = wfDefs.map((sd, si) => {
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
          const a = iv * (wfSegRad + 1) + ir, b = a + 1, c = a + (wfSegRad + 1), d = c + 1;
          idxArr.push(a, c, b, b, c, d);
        }
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(posArr, 3));
      geo.setAttribute('normal', new T.BufferAttribute(normArr, 3));
      geo.setAttribute('uv', new T.BufferAttribute(uvArr, 2));
      geo.setIndex(idxArr);
      const m = mesh(geo, wfStreamMat, wfGroup, false, false);
      m.name = `zone09_wf_stream_${si + 1}`;
      m.renderOrder = 3;
      return { sd, geo, posArr, normArr };
    });

    const _ptC = new T.Vector3(), _ptP = new T.Vector3(), _ptN = new T.Vector3();
    const _tan = new T.Vector3(), _radN = new T.Vector3(), _radX = new T.Vector3();
    const _upRef = new T.Vector3(1, 0, 0);

    function rebuildZ9Streams(waterTopY) {
      const botY = waterTopY - 0.14;
      const dropH = Math.max(0.55, lipY - botY);
      for (let s = 0; s < wfMeshes.length; s++) {
        const sm = wfMeshes[s], sd = sm.sd;
        const evalCenter = (fv, out) => {
          const z = lipZ + sd.reachZ * Math.pow(fv, 0.72);
          const y = lipY - dropH * (0.14 * fv + 0.86 * fv * fv);
          const x = -29.30 + sd.ox * (1.0 + 0.16 * fv);
          return out.set(x, y, z);
        };
        for (let iv = 0; iv <= wfSegLen; iv++) {
          const fv = iv / wfSegLen;
          evalCenter(fv, _ptC);
          evalCenter(Math.max(0, fv - 0.025), _ptP);
          evalCenter(Math.min(1, fv + 0.025), _ptN);
          _tan.subVectors(_ptN, _ptP).normalize();
          _radN.crossVectors(_tan, _upRef);
          if (_radN.lengthSq() < 1e-5) _radN.set(0, 0, 1);
          _radN.normalize();
          _radX.crossVectors(_radN, _tan).normalize();
          const waveR = 1.0 + 0.08 * Math.sin(fv * 9.0 + sd.phase);
          const rx = sd.rxBase * (1.0 - 0.10 * fv + 0.22 * fv * fv) * waveR;
          const ry = sd.ryBase * (1.0 - 0.22 * fv) * waveR;
          for (let ir = 0; ir <= wfSegRad; ir++) {
            const a = (ir / wfSegRad) * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
            const nx = _radX.x * (ca / Math.max(0.01, rx)) + _radN.x * (sa / Math.max(0.01, ry));
            const ny = _radX.y * (ca / Math.max(0.01, rx)) + _radN.y * (sa / Math.max(0.01, ry));
            const nz = _radX.z * (ca / Math.max(0.01, rx)) + _radN.z * (sa / Math.max(0.01, ry));
            const nLen = Math.hypot(nx, ny, nz) || 1;
            const k = (iv * (wfSegRad + 1) + ir) * 3;
            sm.posArr[k]     = _ptC.x + _radX.x * ca * rx + _radN.x * sa * ry;
            sm.posArr[k + 1] = _ptC.y + _radX.y * ca * rx + _radN.y * sa * ry;
            sm.posArr[k + 2] = _ptC.z + _radX.z * ca * rx + _radN.z * sa * ry;
            sm.normArr[k] = nx / nLen; sm.normArr[k + 1] = ny / nLen; sm.normArr[k + 2] = nz / nLen;
          }
        }
        sm.geo.attributes.position.needsUpdate = true;
        sm.geo.attributes.normal.needsUpdate = true;
        sm.geo.computeBoundingSphere();
        sm.geo.computeBoundingBox();
      }
    }
    rebuildZ9Streams(curWY);

    const foamMat = new T.MeshStandardMaterial({
      color: 0xd8f3f7, roughness: 0.45, metalness: 0.0,
      emissive: 0x3b7a8c, emissiveIntensity: 0.16,
      transparent: true, opacity: 0.54, depthWrite: false,
    });
    const BILLOW_COUNT = 22;
    const wfBillowInst = new T.InstancedMesh(new T.IcosahedronGeometry(0.11, 1), foamMat, BILLOW_COUNT);
    wfBillowInst.name = 'zone09_wf_impact_billows_3d';
    wfBillowInst.renderOrder = 4;
    wfGroup.add(wfBillowInst);
    const billowSeeds = [];
    for (let i = 0; i < BILLOW_COUNT; i++) {
      const rk = i < 8 ? 0.28 : (i < 16 ? 0.58 : 0.88);
      billowSeeds.push({
        ang: (i / BILLOW_COUNT) * Math.PI * 2 + (i % 3) * 0.35,
        dist: rk * (0.75 + ((i * 11) % 5) * 0.11),
        ph: (i * 0.37) % 1.0,
        sb: (i < 8 ? 1.05 : 0.72) + ((i * 7) % 5) * 0.09,
      });
    }

    const _dummy = new T.Object3D();
    animators.push((t) => {
      const nk = z9FallU.uNightK ? z9FallU.uNightK.value : 0;
      foamMat.emissiveIntensity = mix(0.18, 0.06, nk);
      for (let i = 0; i < BILLOW_COUNT; i++) {
        const b = billowSeeds[i];
        const cyc = (t * 1.25 + b.ph) % 1.0;
        const r = b.dist * 0.82 * (0.65 + cyc * 0.55);
        const ang = b.ang + t * 0.32 * (i % 2 === 0 ? 1 : -1);
        const env = Math.sin(cyc * Math.PI);
        _dummy.position.set(-29.30 + Math.cos(ang) * r * 1.22, curWY + 0.01 + env * 0.05, lipZ - 1.22 + Math.sin(ang) * r * 0.68);
        _dummy.rotation.set(t * 1.2 + i, ang, 0);
        const sc = b.sb * (0.50 + env * 0.55);
        _dummy.scale.set(sc * 1.35, sc * 0.38, sc * 1.15);
        _dummy.updateMatrix();
        wfBillowInst.setMatrixAt(i, _dummy.matrix);
      }
      wfBillowInst.instanceMatrix.needsUpdate = true;
    });

    function syncWestWaterLevel(newWY) {
      const wy = Number(newWY);
      if (!Number.isFinite(wy)) return;
      curWY = clamp(wy, -3.55, -1.65);
      wPlane09.position.y = curWY;
      refreshRiver09EdgeDist(curWY);
      updateCurtain09(wNorth09, curWY);
      updateCurtain09(wWest09, curWY);
      rebuildZ9Streams(curWY);
    }
    if (z6) z6.onWestWaterLevel = syncWestWaterLevel;
    window.__hkSyncZone09Water = syncWestWaterLevel;

    // Direct main-core #waterLevelSlider binding (works in both full-world & standalone preview, Spec R7)
    if (sliderEl && typeof sliderEl.addEventListener === 'function') {
      sliderEl.addEventListener('input', (ev) => {
        const v = parseFloat(ev && ev.target ? ev.target.value : sliderEl.value);
        if (Number.isFinite(v)) syncWestWaterLevel(v);
      });
    }

    // Main-core waterField / buoyancy water volume registration for 09 north river gorge
    const _z9WaterQuery = (wx, wz) => {
      if (wx < w09X0 || wx > w09X1 || wz < zNorth || wz > -16.20) return null;
      const bed = zone09TerrainY(wx, wz);
      if (!(bed < curWY - 0.04)) return null;
      return {
        waterY: curWY,
        ceilingY: 12.0,
        bounds: { minX: w09X0, maxX: w09X1, minZ: zNorth, maxZ: -16.20 },
      };
    };
    if (window.HKRuntime && window.HKRuntime.waterField && typeof window.HKRuntime.waterField.registerZone === 'function') {
      window.HKRuntime.waterField.registerZone('zone09_north_river', _z9WaterQuery);
    } else if (window.HKRuntime && window.HKRuntime.buoyancy && typeof window.HKRuntime.buoyancy.registerWaterVolume === 'function') {
      window.HKRuntime.buoyancy.registerWaterVolume('zone09_north_river', _z9WaterQuery);
    }
  })();

  // ---------------------------------------------------------------------------
  // 5. Ancient Mossy Battered Cut-Stone Ishigaki Terrace (Spec R5)
  //    - Deeper-embedded clean 5.5m x 4.5m pad at PAD_Y = 5.95m (ZERO buildings)
  //    - ZERO icosahedron pebbles! Beveled trapezoidal cut-granite ashlar courses,
  //      1:5 inward batter, interlocking corner quoining, recessed moss fissures,
  //      solid dark buried core, uphill West/North cut into rocky slope (low curb only)
  // ---------------------------------------------------------------------------
  (function buildAncientCutStoneTerrace() {
    const terraceGroup = group(satoyamaScene, 0, 0, 0, '中层古旧青苔切石石垣台地');
    const x0 = -28.50, x1 = -23.00, z0 = -1.50, z1 = 3.00;
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    const ashlarMats = [Z9M.graniteWarmA, Z9M.graniteWarmB, Z9M.graniteWarmC, Z9M.graniteWeath, Z9M.graniteMoss, Z9M.graniteWarmA];

    // Solid buried dark masonry/rammed-earth core (0.60m+ deep below ground — ZERO void/light leaks!)
    box(terraceGroup, Z9M.mortarCore, cx, PAD_Y - 1.35, cz, 5.42, 2.66, 4.42, true);
    // Clean compacted earth-gravel reserved pad surface
    rounded(terraceGroup, Z9M.terracePad, cx, PAD_Y - 0.04, cz, 5.48, 0.10, 4.48, 0.02);

    // A) South Battered Cut-Stone Ashlar Wall (5 staggered courses, 1:5 inward batter + mossy fissures)
    const courseH = 0.36;
    const batterPerRow = 0.072; // 1:5 inward batter
    for (let row = 0; row < 5; row++) {
      const ry = (PAD_Y - 0.24) - (4 - row) * courseH;
      const zFace = z1 + 0.34 - row * batterPerRow;
      // Recessed moss fissure mortar band between aged courses
      if (row > 0 && row < 4) {
        box(terraceGroup, Z9M.mossFissure, cx, ry - courseH * 0.50, zFace - 0.10, 5.46, 0.05, 0.24, false);
      }
      let xCur = x0 - 0.04 + (row % 2) * 0.26;
      let idx = 0;
      while (xCur < x1 + 0.06) {
        // Interlocking corner quoining (算木积) at SW & SE corners
        const isSW = (idx === 0);
        const rem = x1 + 0.08 - xCur;
        const isSE = (rem <= 0.85);
        const sw = isSW ? ((row % 2 === 0) ? 0.78 : 0.52)
          : (isSE ? rem : Math.min(0.56 + ((row * 7 + idx * 11) % 4) * 0.11, rem));
        const xm = xCur + sw * 0.5;
        const gy = zone09TerrainY(xm, zFace + 0.18);
        if (ry + courseH * 0.5 >= gy - 0.42) {
          const mat = (isSW || isSE)
            ? (row % 2 === 0 ? Z9M.graniteWarmC : Z9M.graniteWarmA)
            : ashlarMats[(row * 5 + idx * 3) % ashlarMats.length];
          const jitterY = Math.sin(row * 2.7 + idx * 1.9) * 0.012;
          const jitterZ = Math.cos(row * 1.7 + idx * 2.3) * 0.018;
          buildCutStoneBlock(
            terraceGroup, xm, ry + jitterY, zFace + jitterZ,
            sw - 0.025, courseH - 0.022, 0.44, mat,
            -0.19, Math.sin(row + idx) * 0.015, Math.cos(row * 2 + idx) * 0.012, 0.025
          );
        }
        xCur += sw;
        idx++;
      }
    }

    // B) East Battered Cut-Stone Ashlar Wall (North of stair opening: z in [-1.50, 1.18])
    for (let row = 0; row < 5; row++) {
      const ry = (PAD_Y - 0.24) - (4 - row) * courseH;
      const xFace = x1 + 0.34 - row * batterPerRow;
      if (row > 0 && row < 4) {
        box(terraceGroup, Z9M.mossFissure, xFace - 0.10, ry - courseH * 0.50, -0.16, 0.24, 0.05, 2.70, false);
      }
      let zCur = z0 - 0.04 + (row % 2) * 0.22;
      let idx = 0;
      while (zCur < 1.18) {
        const rem = 1.20 - zCur;
        const sd = (rem <= 0.72) ? rem : Math.min(0.54 + ((row * 5 + idx * 13) % 4) * 0.10, rem);
        const zm = zCur + sd * 0.5;
        const gy = zone09TerrainY(xFace + 0.18, zm);
        if (ry + courseH * 0.5 >= gy - 0.42) {
          const mat = ashlarMats[(row * 3 + idx * 7) % ashlarMats.length];
          const jitterY = Math.cos(row * 2.3 + idx * 1.7) * 0.012;
          buildCutStoneBlock(
            terraceGroup, xFace, ry + jitterY, zm,
            sd - 0.025, courseH - 0.022, 0.44, mat,
            -0.18, Math.PI * 0.5, 0, 0.025
          );
        }
        zCur += sd;
        idx++;
      }
    }

    // C) East South-Corner Pier (South of stair opening: z in [2.66, 3.06], seals SE corner!)
    for (let row = 0; row < 5; row++) {
      const ry = (PAD_Y - 0.24) - (4 - row) * courseH;
      const xFace = x1 + 0.34 - row * batterPerRow;
      const mat = row % 2 === 0 ? Z9M.graniteWarmC : Z9M.graniteWarmB;
      buildCutStoneBlock(terraceGroup, xFace, ry, 2.86, 0.42, courseH - 0.02, 0.46, mat, -0.18, Math.PI * 0.5, 0, 0.025);
    }

    // D) Weathered Cut-Granite Coping Slabs along exposed South & East rims
    for (let i = 0; i < 8; i++) {
      const cxSlab = x0 + 0.35 + i * 0.69;
      buildCutStoneBlock(terraceGroup, cxSlab, PAD_Y + 0.02, z1 + 0.04, 0.66, 0.11, 0.34,
        i % 3 === 0 ? Z9M.graniteWarmC : (i % 4 === 1 ? Z9M.graniteMoss : Z9M.graniteWarmA),
        0, 0, 0, 0.012);
    }
    for (let i = 0; i < 4; i++) {
      const czSlab = z0 + 0.34 + i * 0.66;
      buildCutStoneBlock(terraceGroup, x1 + 0.04, PAD_Y + 0.02, czSlab, 0.64, 0.11, 0.34,
        i % 2 === 0 ? Z9M.graniteWarmC : Z9M.graniteWarmA,
        0, Math.PI * 0.5, 0, 0.012);
    }

    // E) Uphill West & North Sides: NO pebble ring! Low, tidy cut-stone drainage curb flush with rocky slope
    for (let i = 0; i < 6; i++) {
      buildCutStoneBlock(terraceGroup, x0 - 0.04, PAD_Y + 0.06, z0 + 0.38 + i * 0.74, 0.72, 0.18, 0.24,
        i % 3 === 0 ? Z9M.graniteMoss : Z9M.graniteWeath, 0, Math.PI * 0.5, 0, 0.015);
    }
    for (let i = 0; i < 7; i++) {
      buildCutStoneBlock(terraceGroup, x0 + 0.40 + i * 0.78, PAD_Y + 0.06, z0 - 0.04, 0.76, 0.18, 0.24,
        i % 3 === 1 ? Z9M.graniteMoss : Z9M.graniteWeath, 0, 0, 0, 0.015);
    }
  })();

  // ---------------------------------------------------------------------------
  // 6. 100% Exposed 13-Step Stone Stairs + Solid Masonry Ramp + Twin Cut-Stone Cheek Walls
  //    (Spec R5: ZERO buried steps, ZERO black void at east opening!)
  // ---------------------------------------------------------------------------
  (function buildApproachStairsAndCheekWalls() {
    const stairsGroup = group(satoyamaScene, 0, 0, 0, '衔接风化石阶与切石翼墙');
    const stepCount = 13;
    const stairSteps = [];

    // Continuous stepped masonry ramp core underneath stairs (seals east opening 100%, ZERO black hole!)
    for (let i = 0; i < stepCount; i++) {
      const f = i / (stepCount - 1);
      const sx = mix(-19.48, -22.98, f);
      const sz = mix(1.72, 1.98, f);
      const sy = mix(3.98, PAD_Y - 0.03, f);
      const gy = zone09TerrainY(sx, sz);
      // Guarantee every step sits 0.12-0.22m proudly above carved stair trench!
      const stepY = Math.max(sy, gy + 0.14);

      // Recessed masonry foundation strictly 18cm BELOW and narrower than granite treads (ZERO black treads!)
      box(stairsGroup, Z9M.mortarCore, sx, stepY - 0.58, sz, 0.30, 0.80, 1.24, true);

      stairSteps.push({
        x: sx, y: stepY, z: sz,
        w: 0.34, h: 0.22, len: 1.46,
        yaw: -0.07 + Math.cos(i * 1.4) * 0.015,
        pitch: 0, roll: 0,
        moss: i % 4 === 0, split: (i === 5 || i === 10),
      });
    }

    // Twin continuous monolithic sloped granite cheek walls (ExtrudeGeometry — ZERO mushroom teeth!)
    const cheekShape = new T.Shape();
    cheekShape.moveTo(0.0,  3.25);
    cheekShape.lineTo(0.0,  PAD_Y + 0.06);
    cheekShape.lineTo(3.65, 4.18);
    cheekShape.lineTo(3.65, 3.25);
    cheekShape.closePath();
    const cheekGeo = new T.ExtrudeGeometry(cheekShape, {
      depth: 0.26, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 1,
    });
    cheekGeo.translate(0, 0, -0.13);
    const capLen = Math.hypot(3.65, (PAD_Y + 0.06) - 4.18);
    const capSlope = Math.atan2(4.18 - (PAD_Y + 0.06), 3.65);
    for (let side = -1; side <= 1; side += 2) {
      const cw = mesh(cheekGeo, side > 0 ? Z9M.graniteWarmA : Z9M.graniteWarmB, stairsGroup, true, true);
      cw.position.set(-23.02, 0, 1.98 + side * 0.84);
      cw.rotation.y = -0.074;
      const cap = box(stairsGroup, Z9M.graniteWarmC, -21.20, (PAD_Y + 0.06 + 4.18) * 0.5 + 0.06, 1.85 + side * 0.84, capLen + 0.06, 0.09, 0.32, true);
      cap.rotation.order = 'YXZ';
      cap.rotation.set(0, -0.074, capSlope);
    }

    const hkProps = getHKProps();
    if (hkProps && typeof hkProps.buildStoneStairs === 'function') {
      zone09Adopt(stairsGroup, hkProps.buildStoneStairs(stairsGroup, {
        variant: 'curvedPath', steps: stairSteps, seed: 910, weathering: 0.68, name: '西里山台地衔接风化石阶',
      }));
    } else {
      for (let i = 0; i < stairSteps.length; i++) {
        const s = stairSteps[i];
        buildCutStoneBlock(stairsGroup, s.x, s.y, s.z, s.w, 0.16, s.len,
          s.moss ? Z9M.graniteMoss : Z9M.graniteWarmC, 0, s.yaw, 0, 0.015);
      }
    }
  })();

  // ---------------------------------------------------------------------------
  // 7. Architectural Subway Tunnel Portal + Monolithic Sloped Wing Wall
  //    + True Semicircular Vaulted Concrete Barrel & 5 Arch Ribs
  // ---------------------------------------------------------------------------
  (function buildArchitecturalSubwayPortal() {
    const tunnelGroup = group(satoyamaScene, 0, 0, 0, '南侧塌方地铁隧道洞门与圆拱衬砌');

    // A) Continuous railway ballast, wooden sleepers & twin rusted rails extending 4.5m INTO tunnel
    box(tunnelGroup, M.dust, -25.45, -4.35, TRACK_Z, 12.35, 0.16, 3.25);
    for (let sx = -31.4; sx <= -19.5; sx += 0.50) {
      box(tunnelGroup, Z9M.woodSleeper, sx, -4.24, TRACK_Z, 0.16, 0.08, 1.82);
    }
    box(tunnelGroup, Z9M.rustMetal, -25.45, -4.16, TRACK_Z - 0.58, 12.35, 0.10, 0.09, true);
    box(tunnelGroup, Z9M.rustMetal, -25.45, -4.16, TRACK_Z + 0.58, 12.35, 0.10, 0.09, true);
    box(tunnelGroup, Z9M.steelRail, -25.45, -4.12, TRACK_Z - 0.98, 12.35, 0.08, 0.07);

    // B) ExtrudeGeometry Concrete Portal Headwall (world Z in [14.20..17.96], strictly <= 18.0!)
    const portalShape = new T.Shape();
    portalShape.moveTo(-1.66, -4.40);
    portalShape.lineTo(-1.66, -0.45);
    portalShape.lineTo( 2.10, -0.45);
    portalShape.lineTo( 2.10, -4.40);
    portalShape.lineTo( 1.36, -4.40);
    portalShape.lineTo( 1.36, -2.35);
    portalShape.absarc(0, -2.35, 1.36, 0, Math.PI, false);
    portalShape.lineTo(-1.36, -4.40);
    portalShape.closePath();

    const portalGeo = new T.ExtrudeGeometry(portalShape, {
      depth: 1.32, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2, curveSegments: 24,
    });
    portalGeo.rotateY(Math.PI * 0.5);
    const portalMesh = mesh(portalGeo, Z9M.concrete, tunnelGroup, true, true);
    portalMesh.position.set(PORTAL_X - 0.66, 0, TRACK_Z);
    outline(portalMesh, lineInk, 32);

    // Protruding semicircular arch ring trim & bevelled cornice
    const ringShape = new T.Shape();
    ringShape.absarc(0, -2.35, 1.56, 0, Math.PI, false);
    ringShape.lineTo(-1.36, -2.35);
    ringShape.absarc(0, -2.35, 1.36, Math.PI, 0, true);
    ringShape.closePath();
    const ringGeo = new T.ExtrudeGeometry(ringShape, { depth: 0.14, bevelEnabled: false, curveSegments: 24 });
    ringGeo.rotateY(Math.PI * 0.5);
    const ringMesh = mesh(ringGeo, Z9M.concreteCap, tunnelGroup, true, true);
    ringMesh.position.set(PORTAL_X + 0.64, 0, TRACK_Z);

    rounded(tunnelGroup, Z9M.concreteCap, PORTAL_X + 0.04, -0.40, TRACK_Z - 0.22, 1.50, 0.18, 3.80, 0.03);

    // C) Monolithic Sloped Concrete Wing Wall integrated with portal north pier + 3 drainage weep-holes
    const wingShape = new T.Shape();
    wingShape.moveTo(0.0,  -4.65);
    wingShape.lineTo(0.0,  -0.52);
    wingShape.lineTo(0.45, -0.52);
    wingShape.lineTo(3.45, -3.15);
    wingShape.lineTo(3.45, -4.65);
    wingShape.closePath();
    const wingGeo = new T.ExtrudeGeometry(wingShape, {
      depth: 0.52, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 2,
    });
    const wingMesh = mesh(wingGeo, Z9M.concrete, tunnelGroup, true, true);
    wingMesh.position.set(PORTAL_X + 0.52, 0, TRACK_Z - 1.96);
    wingMesh.rotation.y = 0.08;
    outline(wingMesh, lineInk, 32);

    for (let w = 0; w < 3; w++) {
      const wx = PORTAL_X + 1.15 + w * 0.92;
      const wz = TRACK_Z - 1.68 - w * 0.13;
      const hole = mesh(new T.CylinderGeometry(0.065, 0.065, 0.14, 10), Z9M.cavityVoid, tunnelGroup, false, false);
      hole.rotation.x = Math.PI * 0.5;
      hole.position.set(wx, -3.65, wz);
    }

    // D) True Semicircular Vaulted Concrete Tunnel Barrel (upward arch y >= -2.35!) + 5 Arch Ribs
    const barrelLen = 4.95;
    const barrelCX = PORTAL_X - 0.55 - barrelLen * 0.5; // -30.125
    const vaultGeo = new T.CylinderGeometry(1.38, 1.38, barrelLen, 24, 1, true, 0, Math.PI);
    vaultGeo.rotateZ(Math.PI * 0.5);
    const vaultMesh = mesh(vaultGeo, Z9M.tunnelLiner, tunnelGroup, false, true);
    vaultMesh.position.set(barrelCX, -2.35, TRACK_Z);

    box(tunnelGroup, Z9M.tunnelLiner, barrelCX, -3.38, TRACK_Z - 1.40, barrelLen, 2.08, 0.16, false);
    box(tunnelGroup, Z9M.tunnelLiner, barrelCX, -3.38, TRACK_Z + 1.40, barrelLen, 2.08, 0.16, false);
    box(tunnelGroup, Z9M.tunnelLiner, barrelCX, -4.42, TRACK_Z, barrelLen, 0.16, 3.05, false);

    const ribGeo = new T.TorusGeometry(1.34, 0.075, 8, 20, Math.PI);
    ribGeo.rotateY(Math.PI * 0.5);
    for (let r = 0; r < 5; r++) {
      const rx = PORTAL_X - 0.95 - r * 0.92;
      const rib = mesh(ribGeo, Z9M.tunnelRib, tunnelGroup, false, true);
      rib.position.set(rx, -2.35, TRACK_Z);
    }

    // Deep dark end bulkhead
    box(tunnelGroup, Z9M.cavityVoid, -32.52, -2.65, TRACK_Z, 0.22, 3.65, 3.05, false);
  })();
})();
