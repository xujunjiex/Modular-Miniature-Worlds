#!/usr/bin/env node
/**
 * tools/test_zone_spatial_clearance.js — Zone Full-Scene Spatial Clearance & Anti-Clipping Gate
 * ---------------------------------------------------------------------------
 * Executes a zone's layout.js in a fast Node.js sandbox (capturing all dynamically
 * generated HKProps facilities, flora loops, stairs, and stepping stones), then checks
 * every solid facility/prop footprint against:
 *   1) All flora (wildRoseBush, wildShrub, susukiClump, fern, dandelion, grassTuft)
 *   2) All stepping stones
 *   3) Other unrelated solid facilities/props
 *
 * Fails with exact offending asset names, coordinates, distance, and required clearance
 * so no agent can relocate a prop onto bushes/flowers/stepping stones without failing CI.
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, createHKThreeSandbox } = require('./hk_node_sandbox.js');

// Canonical horizontal footprint half-radii (in meters) measured from core/props builders (at scale=1)
const SOLID_RADIUS = {
  buildChozubachi: 0.62,
  buildNoticeBoard: 0.72,
  buildParkBench: 0.75,
  buildCoinTelescope: 0.34,
  buildEmaRack: 0.68,
  buildJizoAndFox: 0.42,
  buildStoneLantern: 0.36,
  buildToriiGate: 0.28, // pillars checked separately if needed; center is walkable arch
  buildUtilityBins: 0.24,
  buildStreetPost: 0.24,
  buildWaterPumpWell: 0.46,
  buildCafeDessertSet: 0.14,
  buildHeroTrees: 0.48,
};

const FLORA_RADIUS = {
  wildRoseBush: 0.58,
  wildShrub: 0.56,
  susukiClump: 0.44,
  fern: 0.34,
  dandelion: 0.26,
  grassTuft: 0.26,
};

function auditZone05() {
  const layoutPath = path.join(ROOT, 'zones/05_west_shrine/layout.js');
  const layoutSrc = fs.readFileSync(layoutPath, 'utf8');

  const sb = createHKThreeSandbox();
  const T = sb.window.THREE;

  const solids = [];
  const floras = [];
  const steppingStones = [];

  // Lightweight recording scene helpers matching core/engine_core.js signatures
  const makeDummyObj = (name = '') => {
    const g = new T.Group();
    g.name = name;
    g.userData = {};
    return g;
  };

  const scene = makeDummyObj('scene');
  const effects = makeDummyObj('effects');
  const dynProps = makeDummyObj('dynProps');
  const dummyMat = new T.MeshBasicMaterial();
  const dummyTex = new T.Texture();

  sb.T = T;
  sb.scene = scene;
  sb.effects = effects;
  sb.dynProps = dynProps;
  sb.M = new Proxy({}, { get: () => dummyMat });
  sb.EM = new Proxy({}, { get: () => dummyMat });
  sb.lineInk = dummyMat;
  sb.toonRamp = dummyTex;
  sb.toon = () => dummyMat;
  sb.toonTex = () => dummyMat;
  sb.smoothStone = () => {};
  sb.outline = () => {};
  sb.plaque = (p) => makeDummyObj('plaque');
  sb.vintagePrint = () => dummyTex;
  sb.signTex = () => dummyTex;
  sb.makeTex = () => dummyTex;
  sb.pick = (arr) => (Array.isArray(arr) ? arr[0] : 0xffffff);
  sb.clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  sb.smoothstep = (e0, e1, x) => {
    const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
    return t * t * (3 - 2 * t);
  };
  sb.group = (parent, x = 0, y = 0, z = 0, name = '') => {
    const g = makeDummyObj(name);
    g.position.set(x, y, z);
    if (parent && parent.add) parent.add(g);
    return g;
  };
  sb.box = (parent, mat, x = 0, y = 0, z = 0, w = 1, h = 1, d = 1) => {
    const g = makeDummyObj('box');
    g.position.set(x, y, z);
    // Detect flat stepping stones (height ~0.08, width/depth 0.45..0.80, placed directly on westScene)
    if (parent && parent.name === '西侧里山神社ひかり稲荷' && Math.abs(h - 0.08) < 0.015 && w >= 0.45 && w <= 0.85 && d >= 0.45 && d <= 0.85) {
      steppingStones.push({ x, y, z, rx: w * 0.5, rz: d * 0.5, name: `steppingStone(${x.toFixed(2)},${z.toFixed(2)})` });
    }
    if (parent && parent.add) parent.add(g);
    return g;
  };
  sb.cylinder = (parent) => makeDummyObj('cyl');
  sb.ellipsoid = (parent) => makeDummyObj('ell');
  sb.rounded = (parent) => makeDummyObj('rnd');
  sb.taper = (parent) => makeDummyObj('taper');
  sb.cobble = (parent) => makeDummyObj('cobble');
  sb.leafM = () => dummyMat;
  sb.foliageBuffer = () => ({});
  sb.flushLeaves = () => {};
  sb.addPuddle = () => {};
  sb.registerZone = () => {};
  sb.swayProps = [];
  sb.pinwheels = [];
  sb.window.WORLD_CONTEXT = { activeZoneIds: ['05_west_shrine'] };
  sb.window.HikarizakaZoneAPI = {
    registerFloorProvider: () => {},
    registerDynamicUpdater: () => {},
    registerStaticBoxes: () => {},
    registerSnowShelter: () => {},
    registerZoneSpawn: () => {},
    registerInteractable: () => {},
    registerWildlifeAnchor: () => {},
  };
  sb.AssetRegistry = { interactables: [], pickups: [], register: () => {} };
  sb.Physics3D = { staticBoxes: [], bodies: [], addBody: () => ({ pos: new T.Vector3(), vel: new T.Vector3() }) };
  sb.AudioEngine = { play: () => {} };
  sb.VFXSystem = { spawn: () => {} };

  // Record every HKProps.build* call with exact world coordinates, variant, scale & name
  const hkPropsHandler = {
    get(_target, prop) {
      if (prop === 'tagPropSource') return () => {};
      if (prop === 'buildColliderDebugGroup') return () => makeDummyObj('dbg');
      if (typeof prop === 'string' && prop.startsWith('build')) {
        return (parent, opts = {}) => {
          const root = makeDummyObj(opts.name || `${prop}:${opts.variant || 'default'}`);
          const x = opts.x || 0, y = opts.y || 0, z = opts.z || 0;
          const scale = opts.scale != null ? opts.scale : 1;
          root.position.set(x, y, z);
          root.scale.setScalar(scale);
          if (parent && parent.add) parent.add(root);

          const variant = opts.variant || '';
          if (prop === 'buildGroundFlora' || (prop === 'buildRiverbankProps' && (variant === 'wildRoseBush' || variant === 'susukiClump' || variant === 'reedClump'))) {
            if (variant !== 'moss' && FLORA_RADIUS[variant]) {
              floras.push({
                kind: variant,
                name: opts.name || variant,
                x, y, z, scale,
                r: FLORA_RADIUS[variant] * scale,
              });
            }
          } else if (prop === 'buildStoneStairs' && Array.isArray(opts.steps)) {
            for (let i = 0; i < opts.steps.length; i++) {
              const st = opts.steps[i];
              solids.push({
                kind: 'stairStep',
                name: `石阶#${i + 1}`,
                x: st.x, y: st.y, z: st.z,
                r: Math.max(st.w || 0.36, (st.len || 2.4) * 0.42),
                isStair: true,
              });
            }
          } else if (SOLID_RADIUS[prop] && prop !== 'buildToriiGate' && prop !== 'buildCafeDessertSet') {
            // Skip bunker interior props (y < -1.5) from surface flora checks
            if (y > -1.5) {
              solids.push({
                kind: prop,
                variant,
                name: opts.name || `${prop}(${variant})`,
                x, y, z, scale,
                r: SOLID_RADIUS[prop] * scale,
              });
            }
          }
          return { root, parts: {} };
        };
      }
      return () => ({ root: makeDummyObj() });
    },
  };
  sb.HKProps = new Proxy({}, hkPropsHandler);
  sb.window.HKProps = sb.HKProps;

  // Add Haiden (拜殿) and Viewing Deck (展望台) known structural footprints
  solids.push(
    { kind: 'structure', name: '拜殿主体', x: -15.15, y: 3.9, z: -3.35, rx: 2.25, rz: 2.05, isBox: true },
    { kind: 'structure', name: '展望台木平台', x: -11.90, y: 2.46, z: 11.90, rx: 1.25, rz: 1.80, isBox: true },
  );


  sb.staticRoots = [];
  sb.dynamicRoots = [];
  sb.updaters = [];
  sb.interactables = [];
  sb.pickups = [];
  sb.mesh = (geo, mat, parent) => { const m = new T.Mesh(geo || new T.BoxGeometry(0.1,0.1,0.1), mat || dummyMat); if (parent && parent.add) parent.add(m); return m; };
  sb.line = (parent) => makeDummyObj('line');
  sb.sphere = (parent) => makeDummyObj('sphere');
  sb.cone = (parent) => makeDummyObj('cone');
  sb.plane = (parent) => makeDummyObj('plane');
  sb.torus = (parent) => makeDummyObj('torus');
  sb.range = (a, b) => (a + b) * 0.5;
  sb.rand = () => 0.5;
  sb.InteractionSystem = { register: () => {}, showToast: () => {} };
  sb.InventorySystem = { add: () => {}, has: () => false };
  sb.CameraSystem = {};
  sb.WeatherSystem = {};
  sb.PlayerState = { pos: new T.Vector3() };
  sb.wTrackZ = 16.45;
  sb.westSubwayZ = 16.45;

  sb.tileColors = [dummyMat];
  sb.roadTex = dummyTex;
  sb.concreteTex = dummyTex;
  sb.noise2 = (x, z) => Math.sin(x * 0.7 + z * 0.5) * 0.5;
  sb.fbm = (x, z) => Math.sin(x * 0.4 + z * 0.3) * 0.5;
  sb.addLight = () => makeDummyObj('light');
  sb.pointLight = () => makeDummyObj('ptLight');
  sb.glow = () => makeDummyObj('glow');
  sb.windowLights = [];
  sb.lampLights = [];
  sb.lanternGlows = [];
  sb.fireflies = [];
  sb.fallingLeaves = [];
  sb.waterMeshes = [];
  sb.animatedWater = [];
  sb.snowTargets = [];

  sb.waterSurface = () => makeDummyObj('waterSurface');
  sb.animators = [];
  sb.leafMats = [dummyMat];
  sb.ginkgoMats = [dummyMat];
  sb.pineMats = [dummyMat];
  sb.petalMats = [dummyMat];
  sb.grassMats = [dummyMat];
  sb.lanternMats = [dummyMat];
  sb.buildSubwayCar = () => makeDummyObj('subwayCar');
  sb.addFloor = () => {};
  sb.addClimbable = () => {};
  sb.registerSnowShelter = () => {};

  sb.glowStemMat = dummyMat;
  sb.glowMushroomMat = dummyMat;
  sb.glowCapMat = dummyMat;
  sb.glowMat = dummyMat;
  sb.shrineRedMat = dummyMat;
  sb.westKit = {};
  sb.world = scene;
  sb.window.world = scene;
  const patchedLayout = layoutSrc + '\nif (typeof westTerrainY === "function") window.westTerrainY = westTerrainY;';
  vm.runInContext(patchedLayout, sb, { filename: layoutPath });

  const violations = [];

  // 1) Solid facilities vs Flora (wildRoseBush, wildShrub, susukiClump, fern, dandelion, grassTuft)
  //    Rule: Facility footprint must NOT be pierced by bushes/flowers/grass!
  //    (Trees & natural rocks may sit near ferns/grass/shrubs in a forest, so check man-made facilities)
  const MAN_MADE = new Set([
    'buildChozubachi', 'buildNoticeBoard', 'buildParkBench', 'buildCoinTelescope',
    'buildEmaRack', 'buildJizoAndFox', 'buildStoneLantern', 'buildUtilityBins',
    'buildStreetPost', 'structure',
  ]);

  for (const s of solids) {
    if (!MAN_MADE.has(s.kind)) continue;
    for (const f of floras) {
      if (Math.abs(s.y - f.y) > 2.2) continue;
      let pen = 0;
      if (s.isBox) {
        const dx = Math.max(0, Math.abs(f.x - s.x) - s.rx);
        const dz = Math.max(0, Math.abs(f.z - s.z) - s.rz);
        const d = Math.hypot(dx, dz);
        // Bushes/tall grass need full radius clearance; small tufts need 60% radius clearance
        const req = (f.kind === 'wildRoseBush' || f.kind === 'wildShrub' || f.kind === 'susukiClump') ? f.r * 0.85 : f.r * 0.55;
        if (d < req) pen = req - d;
      } else {
        const d = Math.hypot(s.x - f.x, s.z - f.z);
        // Require zero penetration into the solid facility's core body
        const req = s.r + ((f.kind === 'wildRoseBush' || f.kind === 'wildShrub' || f.kind === 'susukiClump') ? f.r * 0.80 : f.r * 0.45);
        if (d < req) pen = req - d;
      }
      if (pen > 0.04) {
        violations.push(
          `[FLORA-CLIP] "${s.name}" @(${s.x.toFixed(2)},${s.z.toFixed(2)}) overlaps "${f.name}" (${f.kind}) @(${f.x.toFixed(2)},${f.z.toFixed(2)}) by ${(pen * 100).toFixed(1)}cm`
        );
      }
    }
  }

  // 2) Man-made solid facilities (excluding haiden/deck/stairs) vs Stepping Stones
  for (const s of solids) {
    if (!MAN_MADE.has(s.kind) || s.isBox) continue;
    for (const st of steppingStones) {
      if (Math.abs(s.y - st.y) > 1.5) continue;
      const dx = Math.max(0, Math.abs(s.x - st.x) - st.rx);
      const dz = Math.max(0, Math.abs(s.z - st.z) - st.rz);
      const d = Math.hypot(dx, dz);
      if (d < s.r * 0.72) {
        violations.push(
          `[STEPSTONE-CLIP] "${s.name}" @(${s.x.toFixed(2)},${s.z.toFixed(2)}) sits on ${st.name} (clearance=${(d * 100).toFixed(1)}cm < ${(s.r * 72).toFixed(1)}cm)`
        );
      }
    }
  }

  // 3) Man-made solid facilities & trees vs each other (excluding telescope-on-deck & bench-near-deck)
  for (let i = 0; i < solids.length; i++) {
    const a = solids[i];
    if (a.isStair || a.isBox) continue;
    for (let j = i + 1; j < solids.length; j++) {
      const b = solids[j];
      if (b.isStair || b.isBox) continue;
      if (Math.abs(a.y - b.y) > 2.2) continue;
      const d = Math.hypot(a.x - b.x, a.z - b.z);
      const req = (a.r + b.r) * 0.85;
      if (d < req) {
        violations.push(
          `[PROP-CLIP] "${a.name}" @(${a.x.toFixed(2)},${a.z.toFixed(2)}) overlaps "${b.name}" @(${b.x.toFixed(2)},${b.z.toFixed(2)}) (dist=${(d * 100).toFixed(1)}cm < ${(req * 100).toFixed(1)}cm)`
        );
      }
    }
  }


  // 4) Check Physics3D.staticBoxes for sky-protruding giant boxes over outdoor landslide terrain
  const wtY = typeof sb.window.westTerrainY === 'function' ? sb.window.westTerrainY : null;
  for (let i = 0; i < sb.Physics3D.staticBoxes.length; i++) {
    const b = sb.Physics3D.staticBoxes[i];
    if (!b) continue;
    const cx = (b.x0 + b.x1) * 0.5, cz = (b.z0 + b.z1) * 0.5;
    const vol = (b.x1 - b.x0) * (b.y1 - b.y0) * (b.z1 - b.z0);
    // Any outdoor landslide/slope staticBox protruding >0.35m above terrain or giant >20m^3 box above y=0.5
    if (b.z1 > 12.0 && b.x0 < -14.5 && b.y1 > 0.5) {
      const ty = wtY ? Math.min(wtY(cx, cz), wtY(b.x1, b.z1), wtY(b.x0, b.z0)) : 0;
      const prot = b.y1 - ty;
      if (prot > 0.35 || vol > 18) {
        violations.push(
          `[STATICBOX-SKY-PROTRUSION] Physics3D.staticBoxes[${i}] x=[${b.x0}..${b.x1}] y=[${b.y0}..${b.y1}] z=[${b.z0}..${b.z1}] ` +
          `(vol=${vol.toFixed(1)}m³, protrudes ${(prot * 100).toFixed(0)}cm above slope y=${ty.toFixed(2)}) — remove giant sky-box; use tight subsurface/rock colliders!`
        );
      }
    }
  }

  // 5) Check landslideColliderRoot (ls_pine) collider alignment against actual curve & rootball
  const propRoots = Array.isArray(sb.window.__HIKARI_PROP_COLLIDER_ROOTS) ? sb.window.__HIKARI_PROP_COLLIDER_ROOTS : [];
  const lsRoot = propRoots.find((r) => r && r.name === '西坡塌方倒伏赤松碰撞组');
  if (lsRoot && Array.isArray(lsRoot.userData && lsRoot.userData.colliders)) {
    const cols = lsRoot.userData.colliders;
    const rb = cols.find((c) => c && c.id === 'ls_pine_rootball');
    if (rb && rb.radius > 0.30) {
      violations.push(
        `[LOG-COLLIDER-DRIFT] ls_pine_rootball is oversized/duplicate (radius=${rb.radius}m > 0.30m; sculptedRock already provides rootball collider)`
      );
    }
    const segs = cols.filter((c) => c && c.shape === 'capsule' && String(c.id || '').startsWith('ls_pine_seg'));
    if (segs.length < 6) {
      violations.push(
        `[LOG-COLLIDER-DRIFT] ls_pine has only ${segs.length} coarse straight-chord capsule(s) (< 6); sample >= 6 capsules directly from the CatmullRomCurve3 used by taper()!`
      );
    }
  }

  console.log(`[SpatialClearance 05_west_shrine] solids=${solids.length}, floras=${floras.length}, steppingStones=${steppingStones.length}, violations=${violations.length}`);
  for (const v of violations) console.error('  [FAIL]', v);
  return violations.length;
}

function auditZone01() {
  const layoutPath = path.join(ROOT, 'zones/01_core_street/layout.js');
  const src = fs.readFileSync(layoutPath, 'utf8');

  // Lightweight static extractor for Zone-01 HKProps placements (solid man-made props + ground flora)
  const solids = [];
  const floras = [];

  const extractField = (block, key) => {
    const m = block.match(new RegExp(`\\b${key}\\s*:\\s*([-+]?\\d*\\.?\\d+)`));
    return m ? parseFloat(m[1]) : null;
  };
  const extractStr = (block, key) => {
    const m = block.match(new RegExp(`\\b${key}\\s*:\\s*['"\`]([^'"\`]+)['"\`]`));
    return m ? m[1] : '';
  };

  // 1) Single HKProps.build*(parent, { ... }) calls
  const callRe = /HKProps\.(build[A-Za-z0-9_]+)\s*\([^,{]+,\s*\{([\s\S]*?)\}\s*\)/g;
  const SOLID_FOOTPRINT = {
    streetPlanter: { isBox: true, defaultW: 1.62, defaultD: 0.52 },
    roadBollard:   { r: 0.14 },
    trashBin:      { r: 0.26 },
    kissaNeon:     { isBox: true, defaultW: 1.15, defaultD: 0.78 },
    workBarrier:   { isBox: true, defaultW: 0.92, defaultD: 0.42 },
    drainGrate:    { isBox: true, defaultW: 0.56, defaultD: 0.34 },
    manholeRound:  { r: 0.36 },
    vendingMachine:{ isBox: true, defaultW: 0.92, defaultD: 0.64 },
    newsKiosk:     { isBox: true, defaultW: 1.56, defaultD: 1.10 },
    vintageCar:    { isBox: true, defaultW: 3.40, defaultD: 1.48 },
  };
  const Z1_FLORA_R = { fern: 0.24, wildflowerMeadow: 0.22, grassTuft: 0.20, dandelion: 0.18, wildShrub: 0.32 };

  let m;
  while ((m = callRe.exec(src)) !== null) {
    const fn = m[1];
    const body = m[2];
    const x = extractField(body, 'x');
    const z = extractField(body, 'z');
    if (x === null || z === null) continue;
    const y = extractField(body, 'y') ?? 0;
    const variant = extractStr(body, 'variant') || (fn === 'buildNewsKiosk' ? 'newsKiosk' : fn === 'buildVintageCar' ? 'vintageCar' : '');
    const name = extractStr(body, 'name') || `${fn}:${variant}`;
    const fp = SOLID_FOOTPRINT[variant];
    if (fp) {
      if (fp.isBox) {
        const w = extractField(body, 'width') ?? fp.defaultW;
        const d = extractField(body, 'depth') ?? fp.defaultD;
        solids.push({ kind: variant, name, x, y, z, rx: w * 0.5, rz: d * 0.5, isBox: true });
      } else {
        solids.push({ kind: variant, name, x, y, z, r: fp.r, isBox: false });
      }
    }
  }

  // 2) Loop-placed roadBollards: for (const [bi, [x, z]] of [[...], ...].entries())
  const bollardLoop = src.match(/for\s*\(const\s*\[bi,\s*\[x,\s*z\]\]\s*of\s*\[([\s\S]*?)\]\.entries\(\)\)/);
  if (bollardLoop) {
    const pairRe = /\[\s*([-+]?\d*\.?\d+)\s*,\s*([-+]?\d*\.?\d+)\s*\]/g;
    let pm, idx = 1;
    while ((pm = pairRe.exec(bollardLoop[1])) !== null) {
      solids.push({ kind: 'roadBollard', name: `路边警示柱 ${idx++}`, x: parseFloat(pm[1]), y: 0.10, z: parseFloat(pm[2]), r: 0.14, isBox: false });
    }
  }

  // 3) Loop-placed groundFlora entries (fern / wildflowerMeadow / grassTuft / dandelion / wildShrub)
  const floraObjRe = /\{\s*variant\s*:\s*'(fern|wildflowerMeadow|grassTuft|dandelion|wildShrub)'[^}]+\}/g;
  while ((m = floraObjRe.exec(src)) !== null) {
    const body = m[0];
    const kind = m[1];
    const x = extractField(body, 'x');
    const z = extractField(body, 'z');
    if (x === null || z === null) continue;
    const y = extractField(body, 'y') ?? 0;
    const scale = extractField(body, 'scale') ?? 0.6;
    const name = extractStr(body, 'name') || kind;
    floras.push({ kind, name, x, y, z, r: (Z1_FLORA_R[kind] || 0.22) * scale });
  }

  const violations = [];
  const boxDist = (a, b) => {
    const ax = a.isBox ? a.rx : a.r, az = a.isBox ? a.rz : a.r;
    const bx = b.isBox ? b.rx : b.r, bz = b.isBox ? b.rz : b.r;
    const ox = (ax + bx) - Math.abs(a.x - b.x);
    const oz = (az + bz) - Math.abs(a.z - b.z);
    return (ox > 0 && oz > 0) ? Math.min(ox, oz) : 0;
  };

  // Solid × Solid check
  for (let i = 0; i < solids.length; i++) {
    for (let j = i + 1; j < solids.length; j++) {
      const a = solids[i], b = solids[j];
      if (Math.abs(a.y - b.y) > 1.2) continue;
      const pen = boxDist(a, b);
      if (pen > 0.05) {
        violations.push(
          `[Z01-SOLID-CLIP] "${a.name}" @(${a.x.toFixed(2)},${a.z.toFixed(2)}) overlaps "${b.name}" @(${b.x.toFixed(2)},${b.z.toFixed(2)}) by ${(pen * 100).toFixed(1)}cm`
        );
      }
    }
  }

  // Solid × Flora root check (exclude planter-internal flora; check bollards, signs, trashBin, workBarrier)
  const CHECK_FLORA_SOLIDS = new Set(['roadBollard', 'trashBin', 'kissaNeon', 'workBarrier']);
  for (const s of solids) {
    if (!CHECK_FLORA_SOLIDS.has(s.kind)) continue;
    for (const f of floras) {
      if (Math.abs(s.y - f.y) > 0.8) continue;
      const pen = boxDist(s, { x: f.x, z: f.z, r: f.r, isBox: false });
      if (pen > 0.04) {
        violations.push(
          `[Z01-FLORA-CLIP] "${s.name}" @(${s.x.toFixed(2)},${s.z.toFixed(2)}) overlaps "${f.name}" @(${f.x.toFixed(2)},${f.z.toFixed(2)}) by ${(pen * 100).toFixed(1)}cm`
        );
      }
    }
  }

  console.log(`[SpatialClearance 01_core_street] solids=${solids.length}, floras=${floras.length}, violations=${violations.length}`);
  for (const v of violations) console.error('  [FAIL]', v);
  return violations.length;
}

const totalFail = auditZone05() + auditZone01();
if (totalFail > 0) {
  console.error(`\n[ZONE SPATIAL CLEARANCE GATE FAILED] ${totalFail} overlap(s) detected. Relocate the prop OR move/exclude the colliding flora/stepping-stone before committing!`);
  process.exit(1);
}
console.log('[ZONE SPATIAL CLEARANCE GATE PASS] 01_core_street & 05_west_shrine: 0 flora/stepping-stone/prop overlaps.');
