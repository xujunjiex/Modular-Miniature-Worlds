#!/usr/bin/env node
'use strict';

/**
 * tools/audit_terrain_quality.js — Executable Gate for docs/expansion/02_TERRAIN_AND_SEAM.md
 * ================================================================================
 * Dual-layer (Static + Real Headless Node.js Three.js Sandbox) terrain quality gate:
 *   [R1] Terrain Shader Redline (Runtime Material Inspection — zero variable-name blindness):
 *        Traverses actual 3D terrain meshes in the scene tree, verifies `toon()` registration
 *        (`material.userData.__toonOpts`), and forbids `paint: 'soil'` on primary relief
 *        terrain meshes (prevents engine_core.js sin(vSite.y * 22.0) horizontal zebra striping).
 *   [R2] Anti-Burger & Anti-Pebble Redline (Static + Runtime Geometry Type Inspection):
 *        Forbids `buildRockMassif` and IcosahedronGeometry / DodecahedronGeometry used as
 *        cliff massifs or ishigaki stones.
 *   [R3] Plinth Alignment Redline (Runtime World Box3):
 *        Verifies expansion zone base plinth matches city standard (`minY=-4.75`, `maxY=-4.40`,
 *        `height=0.35`) and aligns with `zone.meta.json` X/Z bounds.
 *   [R4] Zero Coplanar Skirt / Portal Z-Fighting:
 *        Ensures south boundary strata strip clips the tunnel portal X interval.
 *   [R5] Ishigaki Terrace & Stair Integrity:
 *        Forbids calling pebble helpers (`facetedStone`) inside terrace builders.
 *   [R6] Runtime Grid / Seam Continuity & Slope Discipline:
 *        Verifies real cross-zone C0 (`max |Δy| <= 0.01m`) and C1 (`max |Δslope| <= 0.25`)
 *        seam continuity against loaded neighbor terrain functions when available, plus
 *        terrain bounds coverage & non-cliff mesh diagnostics.
 *   [R7] Main-Core Runtime Alignment:
 *        Verifies river `#waterLevelSlider` binding and covered tunnel `registerSnowShelter`
 *        invocation at runtime.
 *   [R8] Design Archive Consistency Gate:
 *        Verifies `design/blueprint.json` and `design/seam_profile.json` bounds match
 *        `zone.meta.json` (`<= 0.01m`), and surfaces missing `visualMasters` reference images.
 *
 * Usage:
 *   node tools/audit_terrain_quality.js --zone 09_west_satoyama
 *   node tools/audit_terrain_quality.js --zone 10_west_dam_river
 *   node tools/audit_terrain_quality.js --zone 09_west_satoyama --static-only
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const zoneIdx = args.indexOf('--zone');
const targetZone = zoneIdx >= 0 ? args[zoneIdx + 1] : '09_west_satoyama';
const staticOnly = args.includes('--static-only');
const strictRefs = args.includes('--strict-refs');

const zoneDir = path.join(ROOT, 'zones', targetZone);
const layoutPath = path.join(zoneDir, 'layout.js');
const metaPath = path.join(zoneDir, 'zone.meta.json');

if (!fs.existsSync(layoutPath)) {
  console.error(`[FAIL] Zone layout not found: ${layoutPath}`);
  process.exit(1);
}

const src = fs.readFileSync(layoutPath, 'utf8');
const lines = src.split(/\r?\n/);
const meta = fs.existsSync(metaPath) ? JSON.parse(fs.readFileSync(metaPath, 'utf8')) : null;
const isExpansionZone = /^0?9_|^[1-9]\d_/.test(targetZone);

const errors = [];
const warnings = [];
const metrics = {};

function fail(rule, msg, lineNo = null) {
  errors.push({ rule, msg, lineNo });
}
function warn(rule, msg, lineNo = null) {
  warnings.push({ rule, msg, lineNo });
}
function findLine(regex) {
  for (let i = 0; i < lines.length; i++) {
    if (regex.test(lines[i])) return i + 1;
  }
  return null;
}

// ===========================================================================
// PART A — Static Redlines & Design Archive Sync
// ===========================================================================

// [R2-static] Anti-Burger Cliff & Anti-Pebble Ishigaki Redline
const burgerFnLine = findLine(/function\s+buildRockMassif\b/);
if (burgerFnLine) {
  fail('R2_HAMBURGER_ROCKS',
    'Found forbidden `buildRockMassif` stacked-polyhedron cliff builder. Replace with sculpted terrain strata or extruded hard-edge cliff ribbons.',
    burgerFnLine);
}

for (let i = 0; i < lines.length; i++) {
  const ln = lines[i];
  if (/new\s+(?:T|THREE)\.(?:IcosahedronGeometry|DodecahedronGeometry)\b/.test(ln)) {
    const ctx = lines.slice(Math.max(0, i - 4), Math.min(lines.length, i + 3)).join(' ');
    if (!/(?:foam|billow|splash|mist|spray|bubble)/i.test(ctx)) {
      (isExpansionZone ? fail : warn)('R2_PEBBLE_GEOMETRY',
        'IcosahedronGeometry/DodecahedronGeometry used for terrain rock or masonry stone (produces low-poly potato/pebble look). Use cut-stone ExtrudeGeometry/beveled blocks or sculpted terrain mesh.',
        i + 1);
    }
  }
}

// [R3-static] Plinth Alignment Contract
if (isExpansionZone) {
  if (!/baseY\s*:\s*-4\.75\b/.test(src)) {
    fail('R3_PLINTH_BASEY', 'Expansion zone missing `baseY: -4.75` alignment contract in BOUNDS.');
  }
  const hasAlignedPlinth = /-4\.575/.test(src) && /0\.35/.test(src);
  if (!hasAlignedPlinth) {
    fail('R3_PLINTH_SLAB', 'Expansion zone base plinth must align to city standard M.base (y = -4.575, height = 0.35).');
  }
}

// [R4-static] Zero Coplanar Boundary Skirt / Tunnel Portal Z-Fighting
const hasSouthEdge = /\bsouthEdge\b/.test(src);
const hasPortal = /\bPORTAL_X\b|\bportalShape\b|buildArchitecturalSubwayPortal/.test(src);
if (hasSouthEdge && hasPortal) {
  const southBlockMatch = src.match(/southEdge[\s\S]{0,600}addStrataStrip\s*\(\s*southEdge/);
  const southBlock = southBlockMatch ? southBlockMatch[0] : '';
  const hasPortalClip = /(?:PORTAL_X|portal|skip|cutout|break|continue|x\s*<|x\s*<=)/i.test(southBlock);
  if (!hasPortalClip) {
    fail('R4_SKIRT_PORTAL_ZFIGHT',
      'southEdge strata wall runs continuously across z=18.0 without clipping the tunnel portal X span — guaranteed Z-fighting with portal headwall.',
      findLine(/addStrataStrip\s*\(\s*southEdge/));
  }
}

// [R5-static] Ishigaki Terrace & Stair Integrity
const terraceStart = findLine(/function\s+build.*Terrace\b/i);
if (terraceStart) {
  const terraceSlice = lines.slice(terraceStart - 1, Math.min(lines.length, terraceStart + 90)).join('\n');
  if (/\bfacetedStone\s*\(/.test(terraceSlice)) {
    fail('R5_PEBBLE_ISHIGAKI',
      'Terrace ishigaki wall uses `facetedStone` pebbles. Must use battered beveled cut-stone ashlar courses + solid dark backing + corner quoining.',
      terraceStart);
  }
}

// [R7-static] Main-Core Runtime Alignment (Water-Level Slider Bus + Snow Shelters)
if (isExpansionZone) {
  const hasRiver = /river_surface|riverTopMat|__hkWater/.test(src);
  if (hasRiver && !/waterLevelSlider/.test(src)) {
    fail('R7_MISSING_WATER_SLIDER_BIND',
      'Expansion zone has river water but does not bind directly to main-core #waterLevelSlider (water level adjustment will fail in standalone or unhooked loads).');
  }
  if (hasPortal && !/registerSnowShelter/.test(src)) {
    fail('R7_MISSING_SNOW_SHELTER',
      'Expansion zone has a covered tunnel portal/barrel but does not call HikarizakaZoneAPI.registerSnowShelter(...) (snow will fall inside the tunnel).');
  }
}

// [R8] Design Archive Consistency (blueprint.json / seam_profile.json vs zone.meta.json)
if (meta && meta.bounds) {
  const designDir = path.join(zoneDir, 'design');
  const checkBoundsMatch = (fileLabel, docBounds) => {
    if (!docBounds || !Array.isArray(docBounds.x) || !Array.isArray(docBounds.z)) {
      fail('R8_DESIGN_BOUNDS_MISSING', `${fileLabel} is missing valid bounds.x / bounds.z.`);
      return;
    }
    const diffs = [
      Math.abs(docBounds.x[0] - meta.bounds.x[0]),
      Math.abs(docBounds.x[1] - meta.bounds.x[1]),
      Math.abs(docBounds.z[0] - meta.bounds.z[0]),
      Math.abs(docBounds.z[1] - meta.bounds.z[1]),
    ];
    if (Math.max(...diffs) > 0.01) {
      fail('R8_DESIGN_BOUNDS_DRIFT',
        `${fileLabel} bounds x=${JSON.stringify(docBounds.x)} z=${JSON.stringify(docBounds.z)} drift from zone.meta.json x=${JSON.stringify(meta.bounds.x)} z=${JSON.stringify(meta.bounds.z)}.`);
    }
  };

  const bpPath = path.join(designDir, 'blueprint.json');
  if (fs.existsSync(bpPath)) {
    try {
      const bp = JSON.parse(fs.readFileSync(bpPath, 'utf8'));
      checkBoundsMatch(`zones/${targetZone}/design/blueprint.json`, bp.bounds);
      if (bp.visualMasters && typeof bp.visualMasters === 'object') {
        const missingRefs = [];
        for (const [k, v] of Object.entries(bp.visualMasters)) {
          if (k === 'status' || k === 'note') continue;
          const candidate = typeof v === 'string'
            ? path.join(designDir, v)
            : (v && v.expectedRepoPath ? path.join(ROOT, v.expectedRepoPath) : null);
          if (candidate && !fs.existsSync(candidate)) {
            missingRefs.push(`${k} (${path.relative(ROOT, candidate).replace(/\\/g, '/')})`);
          }
        }
        if (missingRefs.length > 0) {
          const msg = `Reference visualMasters not found in workspace: ${missingRefs.join(', ')}.`;
          if (strictRefs) fail('R8_REF_IMAGE_MISSING', msg);
          else warn('R8_REF_IMAGE_MISSING', msg);
        }
      }
    } catch (e) {
      fail('R8_BLUEPRINT_PARSE', `Failed to parse design/blueprint.json: ${e.message}`);
    }
  }

  const spPath = path.join(designDir, 'seam_profile.json');
  if (fs.existsSync(spPath)) {
    try {
      const sp = JSON.parse(fs.readFileSync(spPath, 'utf8'));
      checkBoundsMatch(`zones/${targetZone}/design/seam_profile.json`, sp.bounds);
    } catch (e) {
      fail('R8_SEAM_PROFILE_PARSE', `Failed to parse design/seam_profile.json: ${e.message}`);
    }
  }
}

// ===========================================================================
// PART B — Real Headless Node.js Three.js Sandbox Runtime Audit
// ===========================================================================
function makeCanvas2DContext() {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
    globalAlpha: 1, globalCompositeOperation: 'source-over', shadowColor: '', shadowBlur: 0,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => ({}),
    measureText: (s) => ({ width: String(s || '').length * 8 }),
    getImageData: (_x, _y, w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    createImageData: (w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
  }, { get: (t, p) => (p in t ? t[p] : noop) });
}

function makeFakeElement(tag) {
  const noop = () => {};
  const style = new Proxy({}, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return t[k] || ''; } });
  return {
    tagName: String(tag || 'div').toUpperCase(),
    style, className: '', id: '', textContent: '', innerHTML: '', value: '-2.15',
    width: 256, height: 256, clientWidth: 1280, clientHeight: 720,
    children: [], dataset: {},
    classList: { add: noop, remove: noop, toggle: noop, contains: () => false },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { return c; },
    remove: noop, addEventListener: noop, removeEventListener: noop,
    setAttribute: noop, getAttribute: () => null,
    querySelector: () => null, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    getContext: () => makeCanvas2DContext(),
    toDataURL: () => 'data:image/png;base64,',
    getRootNode: () => ({ addEventListener: noop, removeEventListener: noop }),
    ownerDocument: { addEventListener: noop, removeEventListener: noop },
  };
}

function resolveNeighborZonesForRuntime(zoneMeta) {
  const out = [];
  if (!zoneMeta || !zoneMeta.seams) return out;
  for (const s of Object.values(zoneMeta.seams)) {
    const nb = s && s.neighbor;
    if (!nb || nb === targetZone || out.includes(nb)) continue;
    // Load older/canonical neighbors (num < current num) so seam exports like __westTerrainY exist
    const nbMetaPath = path.join(ROOT, 'zones', nb, 'zone.meta.json');
    if (!fs.existsSync(nbMetaPath)) continue;
    try {
      const nbMeta = JSON.parse(fs.readFileSync(nbMetaPath, 'utf8'));
      if (Number(nbMeta.num || 99) < Number(zoneMeta.num || 99)) {
        out.push(nb);
      }
    } catch (_) {}
  }
  return out.sort();
}

function runRuntimeSandboxAudit() {
  const noop = () => {};
  const idCache = new Map();
  const doc = {
    body: makeFakeElement('body'),
    head: makeFakeElement('head'),
    documentElement: makeFakeElement('html'),
    createElement: (tag) => makeFakeElement(tag),
    createElementNS: (_ns, tag) => makeFakeElement(tag),
    getElementById: (id) => {
      if (!idCache.has(id)) { const el = makeFakeElement('div'); el.id = id; idCache.set(id, el); }
      return idCache.get(id);
    },
    querySelector: () => makeFakeElement('div'),
    querySelectorAll: () => [],
    addEventListener: noop, removeEventListener: noop,
  };
  const win = {
    document: doc, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    location: { search: '', hash: '', href: 'file:///terrain-audit' },
    navigator: { userAgent: 'node-terrain-audit', maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false, addEventListener: noop }),
    addEventListener: noop, removeEventListener: noop,
    requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
    setTimeout: () => 1, clearTimeout: noop, setInterval: () => 1, clearInterval: noop,
    performance: { now: () => Date.now() },
    localStorage: { getItem: () => null, setItem: noop, removeItem: noop },
  };
  win.window = win;
  win.self = win;

  const runtimeErrors = [];
  const sb = vm.createContext({
    window: win, self: win, globalThis: win, document: doc,
    location: win.location, navigator: win.navigator, localStorage: win.localStorage,
    matchMedia: win.matchMedia, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    addEventListener: noop, removeEventListener: noop,
    AudioContext: function () { this.state = 'suspended'; this.createGain = () => ({ gain: { value: 0, setValueAtTime: noop, linearRampToValueAtTime: noop }, connect: noop }); this.destination = {}; },
    MutationObserver: function () { this.observe = noop; this.disconnect = noop; },
    ResizeObserver: function () { this.observe = noop; this.disconnect = noop; },
    console: {
      log: noop, info: noop, warn: noop,
      error: (...a) => runtimeErrors.push(a.map((x) => (x && x.stack) ? x.stack : String(x)).join(' ')),
    },
    Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, WeakMap, Promise, Error, TypeError,
    Float32Array, Float64Array, Uint8Array, Uint16Array, Uint32Array, Int16Array, Int32Array, Uint8ClampedArray,
    performance: win.performance, setTimeout: () => 1, clearTimeout: noop, setInterval: () => 1, clearInterval: noop,
    requestAnimationFrame: () => 0, cancelAnimationFrame: noop,
    Buffer, atob: (s) => Buffer.from(s, 'base64').toString('binary'),
  });

  const loadJs = (rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return;
    vm.runInContext(fs.readFileSync(abs, 'utf8'), sb, { filename: rel });
  };

  loadJs('core/engine/three_bundle.js');
  vm.runInContext(`(function() {
    const origT = DioramaThree.THREE;
    function MockWebGLRenderer() {
      this.domElement = document.createElement('canvas');
      this.shadowMap = { enabled: false, type: 0 };
      this.capabilities = { isWebGL2: true, getMaxAnisotropy: () => 4 };
      this.outputColorSpace = '';
      this.toneMapping = 0;
      this.toneMappingExposure = 1;
      this.setPixelRatio = this.setSize = this.setClearColor = this.render = this.dispose = () => {};
      this.getContext = () => ({ getExtension: () => null, getParameter: () => 4096 });
    }
    const proxied = new Proxy(origT, {
      get(t, p) { return p === 'WebGLRenderer' ? MockWebGLRenderer : t[p]; }
    });
    DioramaThree = Object.assign({}, DioramaThree, { THREE: proxied });
    window.DioramaThree = DioramaThree;
    window.THREE = proxied;
  })();`, sb);

  const preScripts = [
    'core/engine/engine_core.js', 'core/engine/scene_helpers.js', 'core/engine/time_lighting_kernel.js',
    'core/engine/env_director.js', 'core/engine/uniform_bus.js', 'core/engine/audio_engine.js',
    'core/engine/prop_lifecycle.js', 'core/engine/batch_static.js', 'core/props/shared_props.js',
    'core/engine/water_bridge.js', 'core/engine/optional/water_spec.js', 'core/overview/overview_camera.js',
    'core/overview/overview_interact.js', 'core/overview/collider_registry.js', 'core/zones/zone_assembly.js',
  ];
  for (const rel of preScripts) {
    loadJs(rel);
    if (rel === 'core/props/shared_props.js') vm.runInContext('var HKProps = window.HKProps;', sb);
  }
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch (_) {} } }', sb);

  // Load only prop packs required by target zone + runtime neighbors (fast startup)
  const neighbors = resolveNeighborZonesForRuntime(meta);
  const neededPacks = new Set();
  const collectPacks = (zId) => {
    const mp = path.join(ROOT, 'zones', zId, 'zone.meta.json');
    if (!fs.existsSync(mp)) return;
    try {
      const zm = JSON.parse(fs.readFileSync(mp, 'utf8'));
      for (const p of (zm.propPacks || [])) neededPacks.add(p);
    } catch (_) {}
  };
  collectPacks(targetZone);
  neighbors.forEach(collectPacks);

  const propsManifestPath = path.join(ROOT, 'core/props/manifest.json');
  if (fs.existsSync(propsManifestPath)) {
    const pm = JSON.parse(fs.readFileSync(propsManifestPath, 'utf8'));
    for (const f of (pm.runtimePre || [])) loadJs(f);
    for (const p of (pm.packs || [])) {
      if (p.file && (neededPacks.size === 0 || neededPacks.has(p.id))) {
        loadJs(p.file);
      }
    }
    for (const f of (pm.runtimePost || [])) loadJs(f);
  }
  loadJs('core/engine/lighting_fx.js');

  // Track snow shelter registrations triggered by targetZone
  vm.runInContext(`(function() {
    window.__auditSnowShelters = [];
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerSnowShelter === 'function') {
      const orig = window.HikarizakaZoneAPI.registerSnowShelter;
      window.HikarizakaZoneAPI.registerSnowShelter = function(s) {
        if (window.__auditTrackZone) window.__auditSnowShelters.push(s);
        return orig.apply(this, arguments);
      };
    }
  })();`, sb);

  for (const nb of neighbors) {
    loadJs(`zones/${nb}/layout.js`);
  }
  const startChildIdx = vm.runInContext('world.children.length', sb);
  vm.runInContext('window.__auditTrackZone = true;', sb);
  try {
    loadJs(`zones/${targetZone}/layout.js`);
    vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks(); world.updateMatrixWorld(true);', sb);
  } catch (e) {
    fail('RUNTIME_LOAD_ERROR', `Failed to execute zones/${targetZone}/layout.js in headless sandbox: ${e.message}`);
    return;
  }

  if (runtimeErrors.length > 0) {
    fail('RUNTIME_CONSOLE_ERROR', `Zone logged ${runtimeErrors.length} runtime error(s): ${runtimeErrors[0]}`);
  }

  // Inspect actual 3D meshes owned by targetZone
  const report = vm.runInContext(`((startIdx, zoneBounds, isExp) => {
    const T = window.THREE;
    const zoneArea = zoneBounds ? (zoneBounds.x[1] - zoneBounds.x[0]) * (zoneBounds.z[1] - zoneBounds.z[0]) : 0;
    const primaryTerrains = [];
    const pebbleMeshes = [];
    const plinthCandidates = [];
    const allMeshes = [];

    const vA = new T.Vector3(), vB = new T.Vector3(), vC = new T.Vector3();
    const e1 = new T.Vector3(), e2 = new T.Vector3(), triN = new T.Vector3();

    function analyzeMeshTriangles(mesh) {
      const geo = mesh.geometry;
      const pos = geo && geo.attributes && geo.attributes.position;
      if (!pos || pos.count < 3) return { tris: 0, upwardRatio: 0, maxHorizStretch: 1 };
      const idx = geo.index;
      const triCount = idx ? Math.floor(idx.count / 3) : Math.floor(pos.count / 3);
      let totalArea = 0, upArea = 0;
      const matW = mesh.matrixWorld;
      for (let t = 0; t < triCount; t++) {
        const i0 = idx ? idx.getX(t * 3) : t * 3;
        const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
        const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        vA.fromBufferAttribute(pos, i0).applyMatrix4(matW);
        vB.fromBufferAttribute(pos, i1).applyMatrix4(matW);
        vC.fromBufferAttribute(pos, i2).applyMatrix4(matW);
        e1.subVectors(vB, vA);
        e2.subVectors(vC, vA);
        triN.crossVectors(e1, e2);
        const area = triN.length() * 0.5;
        if (area <= 1e-8) continue;
        totalArea += area;
        if (Math.abs(triN.y) / (area * 2) > 0.25) upArea += area;
      }
      return {
        tris: triCount,
        upwardRatio: totalArea > 0 ? upArea / totalArea : 0,
      };
    }

    function isInsideHKProp(obj) {
      let cur = obj;
      while (cur) {
        if (cur.userData && (cur.userData.propId || cur.userData.hkPropId || cur.userData.isHKProp)) return true;
        cur = cur.parent;
      }
      return false;
    }

    for (let i = startIdx; i < world.children.length; i++) {
      world.children[i].traverse((obj) => {
        if (!obj.isMesh || !obj.geometry) return;
        const box = new T.Box3().setFromObject(obj);
        if (box.isEmpty()) return;
        const sz = box.getSize(new T.Vector3());
        const areaXZ = sz.x * sz.z;
        const mats = (Array.isArray(obj.material) ? obj.material : [obj.material]).filter(Boolean);
        const geoType = obj.geometry.type || 'BufferGeometry';
        const fromProp = isInsideHKProp(obj);

        allMeshes.push(obj.name || geoType);

        // Plinth candidate
        if (zoneArea > 0 && areaXZ >= zoneArea * 0.90 && sz.y >= 0.20 && sz.y <= 0.50 && box.min.y <= -4.60) {
          plinthCandidates.push({
            name: obj.name || '(unnamed plinth)',
            minX: box.min.x, maxX: box.max.x,
            minY: box.min.y, maxY: box.max.y,
            minZ: box.min.z, maxZ: box.max.z,
            h: sz.y,
          });
        }

        // Runtime R2: forbidden icosahedron/dodecahedron outside water FX & HKProps
        if (!fromProp && (geoType === 'IcosahedronGeometry' || geoType === 'DodecahedronGeometry')) {
          const allTransparent = mats.length > 0 && mats.every((m) => m.transparent && m.opacity < 0.95);
          if (!allTransparent && !/(?:foam|billow|splash|mist|spray|bubble)/i.test(obj.name || '')) {
            pebbleMeshes.push({ name: obj.name || '(unnamed)', geoType });
          }
        }

        // Runtime R1: primary relief terrain surface detection (pure geometry/material criteria — zero name-bypass loopholes)
        const isPlinth = (sz.y <= 0.45 && box.max.y <= -4.30);
        const allWaterLike = mats.length > 0 && mats.every((m) =>
          (m.transparent && m.opacity < 0.95) ||
          (m.isShaderMaterial && !m.vertexColors)
        );
        if (!fromProp && !allWaterLike && !isPlinth && areaXZ >= 20 && sz.y >= 1.5) {
          const triInfo = analyzeMeshTriangles(obj);
          const anyVertexColors = mats.some((m) => !!m.vertexColors);
          const allVerticalCutaway = mats.length > 0 && mats.every((m) => !!(m.userData && m.userData.__toonOpts && m.userData.__toonOpts.noSnow)) && triInfo.upwardRatio < 0.25;
          const isReliefSurface = !allVerticalCutaway && triInfo.upwardRatio >= 0.20 && (anyVertexColors || triInfo.tris >= 1500);
          if (isReliefSurface) {
            const matAudits = mats.map((m, idx) => {
              const opts = m && m.userData ? m.userData.__toonOpts : null;
              return {
                slot: idx,
                hasToonOpts: !!opts,
                paint: opts ? opts.paint : null,
                noSnow: opts ? !!opts.noSnow : false,
                matType: m ? m.type : 'null',
                vertexColors: !!(m && m.vertexColors),
              };
            });
            primaryTerrains.push({
              name: obj.name || '(unnamed terrain mesh)',
              tris: triInfo.tris,
              upwardRatio: +triInfo.upwardRatio.toFixed(3),
              matAudits,
              bounds: { minX: +box.min.x.toFixed(3), maxX: +box.max.x.toFixed(3), minY: +box.min.y.toFixed(3), maxY: +box.max.y.toFixed(3), minZ: +box.min.z.toFixed(3), maxZ: +box.max.z.toFixed(3) },
            });
          }
        }
      });
    }

    // Runtime R6: East seam C0/C1 continuity check using ACTUAL rendered mesh vertices + height functions
    let seamAudit = null;
    if (zoneBounds && typeof window.__westTerrainY === 'function' && typeof window.__zone09TerrainY === 'function' && Math.abs(zoneBounds.x[1] - (-19.25)) < 0.05 && zoneBounds.z[0] >= -7.30) {
      let maxC0 = 0, maxC1 = 0, worstC0Z = null, worstC1Z = null, meshVertsChecked = 0;
      const z0 = zoneBounds.z[0], z1 = zoneBounds.z[1];
      const eps = 0.25;
      // 1) Independent mesh vertex check against 05_west_shrine ACTUAL rendered seam edge (window.__westTopGeo)
      //    Group boundary vertices by Z and take maxY per Z bucket so closed solid Blender/extruded
      //    terrain meshes (whose bottom skirt also sits at x=-19.25, y=baseY) check only the top seam rim.
      const z09Geo = window.__zone09TopGeo;
      const wGeo = window.__westTopGeo;
      const wNX = window.__westTopNX || 48;
      let sampleNeighborSeamY = (z) => window.__westTerrainY(-19.25, z);
      if (wGeo && wGeo.attributes && wGeo.attributes.position) {
        const wPos = wGeo.attributes.position;
        const wNZ = Math.round(wPos.count / (wNX + 1)) - 1;
        if (wNZ > 0) {
          sampleNeighborSeamY = (z) => {
            const tz = Math.max(0, Math.min(1, (z - z0) / (z1 - z0))) * wNZ;
            const i0 = Math.floor(tz), i1 = Math.min(wNZ, i0 + 1);
            const f = tz - i0;
            const y0 = wPos.getY(i0 * (wNX + 1));
            const y1 = wPos.getY(i1 * (wNX + 1));
            return y0 + (y1 - y0) * f;
          };
        }
      }
      if (z09Geo && z09Geo.attributes && z09Geo.attributes.position) {
        const p = z09Geo.attributes.position;
        const seamBuckets = new Map();
        for (let vi = 0; vi < p.count; vi++) {
          const vx = p.getX(vi);
          if (Math.abs(vx - (-19.25)) <= 0.02) {
            const vz = p.getZ(vi);
            const vy = p.getY(vi);
            const key = Math.round(vz * 20); // 0.05m buckets
            const prev = seamBuckets.get(key);
            if (!prev || vy > prev.y) seamBuckets.set(key, { z: vz, y: vy });
          }
        }
        for (const pt of seamBuckets.values()) {
          const yNb = sampleNeighborSeamY(pt.z);
          const dc0 = Math.abs(yNb - pt.y);
          if (dc0 > maxC0) { maxC0 = dc0; worstC0Z = +pt.z.toFixed(2); }
          meshVertsChecked++;
        }
      }
      // 2) Continuous C0/C1 slope check across the seam
      for (let z = z0; z <= z1 + 1e-6; z += 0.5) {
        const zc = Math.min(z1, z);
        const yNb = window.__westTerrainY(-19.25, zc);
        const yMe = window.__zone09TerrainY(-19.25, zc);
        const dc0 = Math.abs(yNb - yMe);
        if (dc0 > maxC0) { maxC0 = dc0; worstC0Z = +zc.toFixed(2); }
        const sNb = (window.__westTerrainY(-19.25 + eps, zc) - yNb) / eps;
        const sMe = (yMe - window.__zone09TerrainY(-19.25 - eps, zc)) / eps;
        const dc1 = Math.abs(sNb - sMe);
        if (dc1 > maxC1) { maxC1 = dc1; worstC1Z = +zc.toFixed(2); }
      }
      seamAudit = {
        edge: 'east x=-19.25 vs 05_west_shrine',
        meshVertsChecked,
        maxC0: +maxC0.toFixed(4), worstC0Z,
        maxC1: +maxC1.toFixed(4), worstC1Z,
      };
    }

    return {
      meshCount: allMeshes.length,
      primaryTerrains,
      pebbleMeshes,
      plinthCandidates,
      seamAudit,
      snowShelterCount: (window.__auditSnowShelters || []).length,
    };
  })(${startChildIdx}, ${JSON.stringify(meta ? meta.bounds : null)}, ${isExpansionZone})`, sb);

  metrics.runtimeMeshes = report.meshCount;
  metrics.primaryTerrains = report.primaryTerrains.length;
  metrics.neighborsLoaded = neighbors;

  // Evaluate [R1-runtime] (strict FAIL on expansion zones >= 09; advisory WARN on legacy zones 01..08)
  const reportR1 = isExpansionZone ? fail : warn;
  if (isExpansionZone && report.primaryTerrains.length === 0) {
    warn('R1_NO_PRIMARY_TERRAIN_DETECTED', 'No primary relief terrain mesh detected in runtime scene graph.');
  }
  for (const tm of report.primaryTerrains) {
    for (const ma of tm.matAudits) {
      const slotTag = tm.matAudits.length > 1 ? `[slot ${ma.slot}]` : '';
      if (!ma.hasToonOpts) {
        reportR1('R1_UNTOONED_TERRAIN',
          `Runtime terrain mesh "${tm.name}"${slotTag} (${ma.matType}) bypasses engine_core toon() unified shader pipeline.`);
      } else if (ma.paint === 'soil') {
        reportR1('R1_SOIL_ZEBRA',
          `Runtime terrain mesh "${tm.name}"${slotTag} uses toon(..., { paint: 'soil' }) (triggers engine_core.js sin(vSite.y*22.0) horizontal zebra stripes regardless of variable name). Use paint:'cement' or paint:'plain' + grain map instead.`);
      }
    }
  }

  // Evaluate [R2-runtime] (strict FAIL on expansion zones >= 09; advisory WARN on legacy zones 01..08)
  const reportR2 = isExpansionZone ? fail : warn;
  for (const pm of report.pebbleMeshes) {
    reportR2('R2_PEBBLE_GEOMETRY_RUNTIME',
      `Runtime scene mesh "${pm.name}" uses forbidden ${pm.geoType}.`);
  }

  // Evaluate [R3-runtime]
  if (isExpansionZone && meta && meta.bounds) {
    if (report.plinthCandidates.length === 0) {
      fail('R3_PLINTH_RUNTIME_MISSING',
        'No city-standard base plinth mesh found in runtime scene graph (expected minY=-4.75, maxY=-4.40, covering zone X/Z footprint).');
    } else {
      const p = report.plinthCandidates[0];
      const yErr = Math.max(Math.abs(p.minY - (-4.75)), Math.abs(p.maxY - (-4.40)));
      const xzErr = Math.max(
        Math.abs(p.minX - meta.bounds.x[0]), Math.abs(p.maxX - meta.bounds.x[1]),
        Math.abs(p.minZ - meta.bounds.z[0]), Math.abs(p.maxZ - meta.bounds.z[1])
      );
      if (yErr > 0.015) {
        fail('R3_PLINTH_RUNTIME_Y',
          `Runtime plinth "${p.name}" Y=[${p.minY.toFixed(3)}, ${p.maxY.toFixed(3)}] violates city standard [-4.750, -4.400].`);
      }
      if (xzErr > 0.05) {
        fail('R3_PLINTH_RUNTIME_XZ',
          `Runtime plinth "${p.name}" XZ=[${p.minX.toFixed(2)}..${p.maxX.toFixed(2)}, ${p.minZ.toFixed(2)}..${p.maxZ.toFixed(2)}] drifts from zone.meta.json bounds by ${xzErr.toFixed(3)}m.`);
      }
    }
  }

  // Evaluate [R6-runtime]
  if (report.seamAudit) {
    metrics.seamAudit = report.seamAudit;
    if (report.seamAudit.maxC0 > 0.01) {
      fail('R6_SEAM_C0_GAP',
        `Runtime seam ${report.seamAudit.edge} max |Δy| = ${report.seamAudit.maxC0}m at z=${report.seamAudit.worstC0Z} (limit <= 0.01m).`);
    }
    if (report.seamAudit.maxC1 > 0.25) {
      fail('R6_SEAM_C1_KINK',
        `Runtime seam ${report.seamAudit.edge} max |Δslope| = ${report.seamAudit.maxC1} at z=${report.seamAudit.worstC1Z} (limit <= 0.25).`);
    }
  } else if (isExpansionZone) {
    const hasRelaxOrC1 = /(?:talus|relax|hermite|slopeDx|dydx|c1Blend|terraceStep)/i.test(src);
    if (!hasRelaxOrC1) {
      fail('R6_MISSING_SLOPE_DISCIPLINE',
        'Expansion zone terrain lacks explicit talus/slope relaxation or C1 seam-slope continuity.');
    }
  }

  // Evaluate [R7-runtime]
  if (isExpansionZone && hasPortal && report.snowShelterCount === 0) {
    fail('R7_RUNTIME_SNOW_SHELTER_ZERO',
      'Zone declares a tunnel portal but registered 0 snow shelters at runtime via HikarizakaZoneAPI.registerSnowShelter().');
  }
}

if (!staticOnly) {
  runRuntimeSandboxAudit();
} else {
  // Static-only fallback for R1 (checks any paint:'soil' on vertices:true non-noSnow toon material)
  for (let i = 0; i < lines.length; i++) {
    const ln = lines[i];
    if (/toon\s*\([^)]*paint\s*:\s*['"]soil['"][^)]*vertices\s*:\s*true/i.test(ln) && !/noSnow\s*:\s*true/i.test(ln)) {
      fail('R1_SOIL_ZEBRA',
        "Vertex-colored terrain material uses paint:'soil' without noSnow:true (vertical strata only). Use paint:'cement' or paint:'plain' + grain map instead.",
        i + 1);
    }
  }
}

// ===========================================================================
// Report
// ===========================================================================
console.log(`\n=== 02_TERRAIN_AND_SEAM Audit (${staticOnly ? 'Static' : 'Static + Runtime Sandbox'}): ${targetZone} ===`);
if (!staticOnly) {
  const seamStr = metrics.seamAudit
    ? ` | Seam(${metrics.seamAudit.edge}): C0=${metrics.seamAudit.maxC0}m, C1=${metrics.seamAudit.maxC1}`
    : '';
  console.log(`  [INFO] Runtime meshes=${metrics.runtimeMeshes || 0} | Primary terrains=${metrics.primaryTerrains || 0} | Neighbors=[${(metrics.neighborsLoaded || []).join(', ')}]${seamStr}`);
}
if (warnings.length) {
  for (const w of warnings) {
    console.log(`  [WARN] ${w.rule}${w.lineNo ? ` (L${w.lineNo})` : ''}: ${w.msg}`);
  }
}
if (errors.length === 0) {
  console.log(`  [PASS] 0 terrain redline violations in zones/${targetZone}/layout.js`);
  process.exit(0);
} else {
  for (const e of errors) {
    console.error(`  [FAIL] ${e.rule}${e.lineNo ? ` (L${e.lineNo})` : ''}: ${e.msg}`);
  }
  console.error(`\n[RESULT] FAILED with ${errors.length} violation(s). Fix per docs/expansion/02_TERRAIN_AND_SEAM.md before Stage 5.`);
  process.exit(1);
}
