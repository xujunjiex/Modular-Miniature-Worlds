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

// ============================================================================
// SLICE 2 — Seam 2: Single-Engine FP Governor Dual-Host Parity & Legacy Purge
// ============================================================================
console.log('\n=== Slice 2: Single-Engine FP Governor Dual-Host Parity & Legacy Purge ===');
{
  const govPath = path.join(ROOT, 'core/runtime/fp_governor.js');
  check(fs.existsSync(govPath), 'core/runtime/fp_governor.js exists as single FP interaction governor');

  const manifestPy = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
  check(/core\/runtime\/fp_governor\.js/.test(manifestPy),
    'tools/runtime_manifest.py registers core/runtime/fp_governor.js in CORE_RUNTIME_FILES');

  if (fs.existsSync(govPath)) {
    const { win, ctx } = makeBaseSandbox();
    loadScriptInSandbox('core/runtime/input_arbiter.js', ctx);
    loadScriptInSandbox('core/runtime/interaction_router.js', ctx);
    loadScriptInSandbox('core/runtime/held_controller.js', ctx);
    loadScriptInSandbox('core/runtime/protocol_handlers.js', ctx);
    loadScriptInSandbox('core/runtime/fp_governor.js', ctx);

    const gov = win.HKRuntime && win.HKRuntime.fpGovernor;
    check(!!(gov && typeof gov.resolveAction === 'function' && typeof gov.executeAction === 'function' &&
      typeof gov.executeSecondary === 'function' && typeof gov.handleKey === 'function' &&
      typeof gov.registerProvider === 'function' && Number.isFinite(gov.INTERACT_REACH)),
      'HKRuntime.fpGovernor exposes resolveAction, executeAction, executeSecondary, handleKey, registerProvider, INTERACT_REACH');

    if (gov && typeof gov.resolveAction === 'function') {
      // Helper to build parent-linked mock scene nodes
      const mkNode = (name, parent, userData = {}) => {
        const n = { name, parent: parent || null, visible: true, children: [], userData };
        if (parent) parent.children.push(n);
        n.traverse = function (fn) { fn(this); for (const ch of this.children) ch.traverse(fn); };
        return n;
      };

      // --- 2.1 phoneBooth: door hit vs handset hit vs coin/light tag hit (Studio === World) ---
      const pbRoot = mkNode('phoneBooth', null, { propSource: 'street_municipal/phoneBooth', label: '公用电话亭' });
      const pbDoorNode = mkNode('pb_door', pbRoot);
      const pbDoorLeaf = mkNode('pb_door_leaf', pbDoorNode);
      const pbPhoneBody = mkNode('pb_phone', pbRoot);
      const pbHandsetNode = mkNode('pb_handset', pbPhoneBody);
      const pbHandsetMesh = mkNode('pb_handset_mesh', pbHandsetNode);
      const pbCoinMesh = mkNode('pb_coin_slot', pbPhoneBody, { interactTag: 'coin_slot' });

      let pbDoorVal = 0;
      const pbDoorIt = { id: 'door', label: '电话亭折门', node: pbDoorNode, value: 0, setValue(v) { this.value = v; pbDoorVal = v; } };
      let pbCoinTriggered = 0;
      let pbHandsetPicked = 0;
      pbRoot.userData.interactables = [pbDoorIt];
      pbRoot.userData.handsetTether = {
        label: '话机听筒',
        handsetNode: pbHandsetNode,
        pickup() { pbHandsetPicked++; return true; },
      };
      pbRoot.userData.electronic = {
        label: '公用电话机',
        quickButtons: [{ tag: 'coin_slot', label: '投币拨号' }],
        trigger(tag) { if (tag === 'coin_slot') pbCoinTriggered++; return true; },
      };

      for (const hostKind of ['studio', 'world']) {
        const aDoor = gov.resolveAction({ root: pbRoot, hitObject: pbDoorLeaf, distance: 1.2, hostKind });
        const aHandset = gov.resolveAction({ root: pbRoot, hitObject: pbHandsetMesh, distance: 1.0, hostKind });
        const aCoin = gov.resolveAction({ root: pbRoot, hitObject: pbCoinMesh, distance: 1.0, hostKind });
        check(aDoor && aDoor.kind === 'mechanical' && aDoor.target === pbDoorIt,
          `[${hostKind}] phoneBooth door hit resolves to mechanical door (got ${aDoor && aDoor.kind})`);
        check(aHandset && aHandset.kind === 'handsetTether',
          `[${hostKind}] phoneBooth handset hit resolves to handsetTether (got ${aHandset && aHandset.kind})`);
        check(aCoin && aCoin.kind === 'electronicPart' && aCoin.tag === 'coin_slot',
          `[${hostKind}] phoneBooth coin slot hit resolves to electronicPart(coin_slot) (got ${aCoin && aCoin.kind}:${aCoin && aCoin.tag})`);
      }
      pbDoorVal = 0; pbDoorIt.value = 0;
      const doorAct = gov.resolveAction({ root: pbRoot, hitObject: pbDoorLeaf, distance: 1.2, hostKind: 'world' });
      gov.executeAction(doorAct, { hostKind: 'world' });
      check(pbDoorVal === 1, `phoneBooth door executeAction opens door in world host (val=${pbDoorVal})`);
      const coinAct = gov.resolveAction({ root: pbRoot, hitObject: pbCoinMesh, distance: 1.0, hostKind: 'world' });
      gov.executeAction(coinAct, { hostKind: 'world' });
      check(pbCoinTriggered === 1, `phoneBooth coin_slot executeAction triggers coin_slot (count=${pbCoinTriggered})`);

      // --- 2.2 pipesAndValves: valveAssembly wheel, breakerBox door vs switch, wallMeterBox door vs meter ---
      const vRoot = mkNode('valveAssembly', null, { propSource: 'industrial_infra/pipesAndValves', label: '工业管阀' });
      const vWheel = mkNode('wheelG', vRoot);
      let vVal = 0;
      const itValve = { id: 'valveWheel', label: '阀门手轮', node: vWheel, value: 0, setValue(v) { this.value = v; vVal = v; } };
      vRoot.userData.interactables = [itValve];

      for (const hostKind of ['studio', 'world']) {
        const aValve = gov.resolveAction({ root: vRoot, hitObject: vWheel, distance: 1.1, hostKind });
        check(aValve && aValve.kind === 'mechanical' && aValve.target === itValve,
          `[${hostKind}] valveAssembly wheel hit resolves to mechanical valveWheel (got ${aValve && aValve.kind})`);
      }
      gov.executeAction(gov.resolveAction({ root: vRoot, hitObject: vWheel, distance: 1.1, hostKind: 'world' }), { hostKind: 'world' });
      check(vVal === 1, `valveAssembly executeAction turns wheel in world host (val=${vVal})`);

      const bbRoot = mkNode('breakerBox', null, { propSource: 'industrial_infra/pipesAndValves', label: '配电箱' });
      const bbDoor = mkNode('bb_door', bbRoot);
      const bbDoorMesh = mkNode('bb_door_mesh', bbDoor);
      const bbSwitch = mkNode('bb_switch', bbRoot, { interactTag: 'breakerPower' });
      const itBbDoor = { id: 'door', label: '配电箱门', node: bbDoor, value: 0, setValue(v) { this.value = v; } };
      let bbPowerCount = 0;
      bbRoot.userData.interactables = [itBbDoor];
      bbRoot.userData.electronic = {
        label: '主断路器合闸测试',
        quickButtons: [{ tag: 'breakerPower', label: '主断路器合闸测试' }],
        trigger() { bbPowerCount++; return true; },
      };
      for (const hostKind of ['studio', 'world']) {
        const aBbDoor = gov.resolveAction({ root: bbRoot, hitObject: bbDoorMesh, distance: 1.1, hostKind });
        const aBbSw = gov.resolveAction({ root: bbRoot, hitObject: bbSwitch, distance: 1.1, hostKind });
        check(aBbDoor && aBbDoor.kind === 'mechanical' && aBbDoor.target === itBbDoor,
          `[${hostKind}] breakerBox door hit resolves to mechanical door (got ${aBbDoor && aBbDoor.kind})`);
        check(aBbSw && aBbSw.kind === 'electronicPart' && aBbSw.tag === 'breakerPower',
          `[${hostKind}] breakerBox switch hit resolves to electronicPart(breakerPower) (got ${aBbSw && aBbSw.kind})`);
      }

      // --- 2.3 parkSwing: fallen seat pickupable + left/right seat tags ---
      const swRoot = mkNode('parkSwing', null, { propSource: 'park_playground/parkSwing', label: '公园秋千' });
      const swFallenSeat = mkNode('fallenSeatG', swRoot);
      const swFallenPlank = mkNode('fallen_plank', swFallenSeat);
      const swLeftSeat = mkNode('leftSeatG', swRoot, { interactTag: 'swing_left' });
      const swRightSeat = mkNode('rightSeatG', swRoot, { interactTag: 'swing_right' });
      swRoot.userData.pickupables = [{ id: 'swing_fallen_seat', label: '断裂脱落秋千木座板', mesh: swFallenSeat, action: 'pickup' }];
      swRoot.userData.electronic = {
        label: '秋千',
        quickButtons: [{ tag: 'swing_left', label: '推左秋千' }, { tag: 'swing_right', label: '推右秋千' }],
        trigger() { return true; },
      };
      for (const hostKind of ['studio', 'world']) {
        const aFallen = gov.resolveAction({ root: swRoot, hitObject: swFallenPlank, distance: 1.3, hostKind });
        const aRight = gov.resolveAction({ root: swRoot, hitObject: swRightSeat, distance: 1.3, hostKind });
        check(aFallen && aFallen.kind === 'pickupable' && aFallen.target.id === 'swing_fallen_seat',
          `[${hostKind}] parkSwing fallen seat hit resolves to pickupable (got ${aFallen && aFallen.kind})`);
        check(aRight && aRight.kind === 'electronicPart' && aRight.tag === 'swing_right',
          `[${hostKind}] parkSwing right seat hit resolves to electronicPart(swing_right) (got ${aRight && aRight.kind})`);
      }

      // --- 2.4 produceCrate: sub-body orange pickup beats root containerSpec; [Q] tips container ---
      const crRoot = mkNode('produceCrate', null, { propSource: 'containers_debris/cratesAndBoxes', label: '公园蔬果筐' });
      const orangeMesh = mkNode('orange_01', crRoot);
      const orangeBody = { id: 'orange_01', mesh: orangeMesh, label: '蜜橘', held: false };
      let tippedCount = 0;
      crRoot.userData.containerSpec = {
        kind: 'produceCrate',
        label: '公园蔬果筐',
        onTip() { tippedCount++; },
      };
      crRoot.userData.__containerPhysics = { bodies: [orangeBody] };
      for (const hostKind of ['studio', 'world']) {
        const aOrange = gov.resolveAction({
          root: crRoot, hitObject: orangeMesh, distance: 1.1, hostKind,
          aimedSubBody: { kind: 'container', sim: crRoot.userData.__containerPhysics, body: orangeBody },
        });
        check(aOrange && aOrange.kind === 'subBody' && aOrange.body === orangeBody,
          `[${hostKind}] produceCrate orange hit resolves to subBody pickup instead of root touch (got ${aOrange && aOrange.kind})`);
      }
      const crateAct = gov.resolveAction({ root: crRoot, hitObject: crRoot, distance: 1.1, hostKind: 'world' });
      gov.executeSecondary(crateAct, { hostKind: 'world' });
      check(tippedCount === 1, `produceCrate executeSecondary [Q] tips container via unified protocol (tipped=${tippedCount})`);

      // --- 2.5 Registered Zone Narrative Provider NEVER hijacks direct HKProps hit ---
      let provExecuted = 0;
      gov.registerProvider('test_zone_narrative', {
        resolve() { return { kind: 'provider', label: '地铁刷卡闸机', prompt: '[E] 刷卡过闸', execute() { provExecuted++; return { handled: true }; } }; },
      });
      const hitPropOverProv = gov.resolveAction({ root: vRoot, hitObject: vWheel, distance: 1.1, hostKind: 'world' });
      check(hitPropOverProv && hitPropOverProv.kind === 'mechanical',
        'Direct HKProps hit beats registered zone narrative provider (zero hijacking)');
      const fallbackProv = gov.resolveAction({ root: null, hitObject: null, distance: Infinity, hostKind: 'world' });
      check(fallbackProv && fallbackProv.kind === 'provider' && fallbackProv.label === '地铁刷卡闸机',
        'When no HKProp is hit, registered zone narrative provider resolves cleanly');
      gov.executeAction(fallbackProv, { hostKind: 'world' });
      check(provExecuted === 1, 'Zone narrative provider executes through unified fpGovernor.executeAction');
      gov.unregisterProvider('test_zone_narrative');
    }
  }

  // --- 2.6 Host Wiring & Legacy Purge Static Verification ---
  const studioSrc = fs.readFileSync(path.join(ROOT, 'core/props/runtime/fp_studio_mode.js'), 'utf8');
  const unifierSrc = fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8');
  const sysSrc2 = fs.readFileSync(path.join(ROOT, 'core/systems_core.js'), 'utf8');
  check(/fpGovernor/.test(studioSrc), 'core/props/runtime/fp_studio_mode.js delegates FP interaction to HKRuntime.fpGovernor');
  check(/fpGovernor/.test(unifierSrc), 'core/hk_world_unifier.js delegates FP interaction to HKRuntime.fpGovernor');
  check(/fpGovernor/.test(sysSrc2), 'core/systems_core.js delegates FP interaction & narrative providers to HKRuntime.fpGovernor');
  check(!/__hkParkPhoneEntry/.test(sysSrc2), 'core/systems_core.js purged obsolete __hkParkPhoneEntry legacy override');
  check(!/function\s+toggleDessertCase\b/.test(sysSrc2), 'core/systems_core.js purged obsolete empty toggleDessertCase');
  check(!/function\s+hitVending\b/.test(sysSrc2), 'core/systems_core.js purged obsolete hitVending legacy override');
  check(!/toggleSit\s*\(\s*['"]swing['"]\s*\)/.test(sysSrc2), 'core/systems_core.js purged duplicate legacy swing toggleSit override');
}

console.log(`\nTDD SUMMARY: ${passed} passed, ${failures.length} failed`);
process.exit(failures.length ? 1 : 0);
