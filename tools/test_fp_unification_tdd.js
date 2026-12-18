#!/usr/bin/env node
'use strict';
/**
 * tools/test_fp_unification_tdd.js
 * ============================================================================
 * Behavioral TDD suite for True Single Runtime Substrate unification:
 *   Slice 1 (Seam 1): Unified Collision & [B] Snapshot Seam
 *   Slice 2 (Seam 2): Single-Engine FP Governor Dual-Host Parity Seam (added in Slice 2)
 *   Slice 3 (Seam 3): Real Terrain Grounding, Climbable Slide & Zone-04 Seam (added in Slice 3)
 */

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
let passed = 0;
const failures = [];

function check(cond, msg) {
  if (cond) {
    passed++;
    console.log(`  [PASS] ${msg}`);
  } else {
    failures.push(msg);
    console.error(`  [FAIL] ${msg}`);
  }
}

function loadScriptInSandbox(relPath, sandbox) {
  const full = path.join(ROOT, relPath);
  const code = fs.readFileSync(full, 'utf8');
  vm.runInContext(code, sandbox, { filename: relPath });
}

function makeBaseSandbox() {
  const win = {
    Math,
    performance: { now: () => Date.now() },
    HKRuntime: {},
    __HIKARI_PROP_COLLIDER_ROOTS: [],
    addEventListener: () => {},
    removeEventListener: () => {},
  };
  win.window = win;
  win.globalThis = win;
  const ctx = vm.createContext(win);
  return { win, ctx };
}

// ============================================================================
// SLICE 1 — Seam 1: Unified Collision & [B] Snapshot Seam
// ============================================================================
console.log('\n=== Slice 1: Unified Collision & [B] Snapshot Seam ===');
{
  const { win, ctx } = makeBaseSandbox();
  loadScriptInSandbox('core/hk_physics_kernel.js', ctx);
  loadScriptInSandbox('core/runtime/physics_bridge.js', ctx);

  const K = win.HKPhysicsKernel;
  const PB = win.HKRuntime.physicsBridge;

  // 1.1 Legacy {x0,x1,y0,y1,z0,z1} subway wall & gate boxes MUST block KCC via SpatialHash2D
  const sh = new K.SpatialHash2D(4.0);
  const subwayGate = { x0: 1.0, x1: 1.35, y0: 0.0, y1: 1.25, z0: -1.5, z1: 1.5, _hkSource: 'legacy_static' };
  const suppressedBox = { x0: -1.0, x1: -0.5, y0: 0.0, y1: 2.0, z0: -1.0, z1: 1.0, _suppressed: true };
  sh.rebuildStatic([subwayGate, suppressedBox]);

  const queried = [];
  sh.queryCircle(0.6, 0.0, 1.2, queried, false);
  check(queried.length === 1 && queried[0] === subwayGate,
    'SpatialHash2D returns unsuppressed {x0,x1,y0,y1,z0,z1} subway gate and excludes _suppressed boxes');

  // Feed SpatialHash2D result directly into K.moveAndSlideKCC (simulating hk_world_unifier + Physics3D)
  const kccCols = queried.map((c) => ({
    kind: 'aabb',
    minX: c.minX != null ? c.minX : c.x0,
    maxX: c.maxX != null ? c.maxX : c.x1,
    minY: c.minY != null ? c.minY : c.y0,
    maxY: c.maxY != null ? c.maxY : c.y1,
    minZ: c.minZ != null ? c.minZ : c.z0,
    maxZ: c.maxZ != null ? c.maxZ : c.z1,
    noStep: true,
  }));
  const player = { x: 0.55, y: 0.0, z: 0.0, radius: 0.30, height: 1.48 };
  const res = K.moveAndSlideKCC(player, 1.2, 0.0, kccCols, { radius: 0.30, height: 1.48, stepHeight: 0.34 });
  const endX = (res && Number.isFinite(res.x)) ? res.x : player.x;
  check(endX <= 0.72, `Player attempting +1.2m walk into subway gate at x=1.0 is blocked (endX=${endX.toFixed(3)} <= 0.72)`);

  // 1.2 Single Collision Snapshot API on HKRuntime.physicsBridge (shared by KCC & [B] visualizer)
  check(typeof PB.setCollisionSnapshotSource === 'function' && typeof PB.getCollisionSnapshot === 'function',
    'HKRuntime.physicsBridge exposes setCollisionSnapshotSource & getCollisionSnapshot');

  if (typeof PB.setCollisionSnapshotSource === 'function' && typeof PB.getCollisionSnapshot === 'function') {
    PB.setCollisionSnapshotSource({
      spatialHash: sh,
      getStaticBoxes: () => [subwayGate, suppressedBox],
    });
    const snap = PB.getCollisionSnapshot();
    check(snap && Array.isArray(snap.staticBoxes) && snap.staticBoxes.length === 1 && snap.staticBoxes[0].minX === 1.0,
      'getCollisionSnapshot returns active normalized static boxes matching SpatialHash2D (excludes _suppressed)');
  }

  // 1.3 collectWorldColliders({ excludeDynamic: true }) MUST exclude dynamic HKProps even without __hkDynamicBody
  const staticBench = {
    parent: {}, visible: true, position: { x: 0, y: 0, z: 0 },
    userData: { propSource: 'street_furniture', __hkWorldColSpan: { x0: -1, x1: 1, z0: -1, z1: 1 } },
  };
  const dynamicCrate = {
    parent: {}, visible: true, position: { x: 0, y: 0, z: 0 },
    userData: { propSource: 'crates_and_boxes', __containerPhysics: { id: 'c1' }, spillableContainer: true, __hkWorldColSpan: { x0: -1, x1: 1, z0: -1, z1: 1 } },
  };
  const dynamicBike = {
    parent: {}, visible: true, position: { x: 0, y: 0, z: 0 },
    userData: { propSource: 'street_vehicles', __vehiclePhysics: { id: 'v1' }, __hkWorldColSpan: { x0: -1, x1: 1, z0: -1, z1: 1 } },
  };
  win.__HIKARI_PROP_COLLIDER_ROOTS = [staticBench, dynamicCrate, dynamicBike];
  win.HKProps = {
    getWorldColliders(pr, out) {
      out.push({ id: pr.userData.propSource, x0: -0.5, x1: 0.5, y0: 0, y1: 0.6, z0: -0.5, z1: 0.5 });
      return out;
    },
  };
  const nonDynCols = PB.collectWorldColliders([], { nearX: 0, nearZ: 0, maxDist: 5.0, excludeDynamic: true });
  check(nonDynCols.length === 1 && nonDynCols[0].id === 'street_furniture',
    `collectWorldColliders(excludeDynamic=true) skips __containerPhysics/__vehiclePhysics props (got ${nonDynCols.length}: ${nonDynCols.map(c => c.id).join(',')})`);

  // 1.4 Zero legacy parkBasket / parkPot coarse wrapper hijacking in Zone 04 & systems_core
  const z04Src = fs.readFileSync(path.join(ROOT, 'zones/04_south_park_subway/layout.js'), 'utf8');
  check(!/adoptLegacy\s*\(\s*parkBasket\b/.test(z04Src) && !/adoptLegacy\s*\(\s*parkPot\b/.test(z04Src),
    'Zone 04 no longer wraps parkBasketV32/parkPotV32 inside legacy Physics3D parkBasket/parkPot shells');

  const sysSrc = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  check(!/Physics3D\.addBody\(\s*parkBasket\b/.test(sysSrc) && !/Physics3D\.addBody\(\s*parkPot\b/.test(sysSrc),
    'systems_core.js no longer registers legacy Physics3D.addBody(parkBasket/parkPot) ghost coarse boxes');

  // 1.5 [B] Visualizer in wildlife_engine.js & split_runtime_shim.js must consume unified collision snapshot
  const wildSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife_engine.js'), 'utf8');
  const shimSrc = fs.readFileSync(path.join(ROOT, 'core/split_runtime_shim.js'), 'utf8');
  check(/getCollisionSnapshot/.test(wildSrc),
    'wildlife_engine.js [B] visualizer consumes unified HKRuntime.physicsBridge.getCollisionSnapshot()');
  check(/getCollisionSnapshot/.test(shimSrc),
    'split_runtime_shim.js [B] visualizer consumes unified HKRuntime.physicsBridge.getCollisionSnapshot()');
}

console.log(`\nTDD SUMMARY: ${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
