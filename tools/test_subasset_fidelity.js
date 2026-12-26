#!/usr/bin/env node
/**
 * tools/test_subasset_fidelity.js — 跨资产复用保真门禁 (@correct)
 * =========================================================================
 * 防止不同场景/容器/载具调用子资产时发生：
 *   1. 剥离原生碰撞体并用粗大 OBB / 方形盒替代（如 comboScene 假桌子整块盒、架上/冰柜内罐头变方盒）。
 *   2. 剥离原生可交互部件（如 flatCart 载货工具箱或独立工具箱缺失翻盖 fpInteractable）。
 *   3. 未在 manifest.json 与运行时 root.userData.usedAssets 中声明跨资产引用。
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');
const sb = createHKThreeSandbox();
const bundleFiles = [
  'core/hk_physics_kernel.js',
  'core/shared_props.js',
  'core/props/runtime/hk_bridge_water.js',
  'core/props/runtime/container_physics.js',
  'core/runtime/tabletop_physics.js',
  'core/props/atomic_food_drink.js',
  'core/props/containers_debris.js',
  'core/props/interior_furnishings.js',
  'core/props/industrial_infra.js',
  'core/props/vehicles_mobility.js',
  'core/props/runtime/fp_containers.js',
  'core/props/runtime/fp_street_vehicles.js',
  'core/props/runtime/fp_interiors_ext.js',
];
runBundleInSandbox(sb, bundleFiles.map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]));

const T = sb.window.THREE;
const HKP = sb.window.HKProps;

let failures = 0;
function assert(cond, msg) {
  if (!cond) {
    console.error(`  [FAIL] ${msg}`);
    failures++;
  }
}

// 1) Verify standalone cafeTable collider signature (baseline)
const ctStandalone = HKP.buildById('interior_furnishings', 'tablesAndDesks', new T.Group(), { variant: 'cafeTable', seed: 101 });
const ctCols = ctStandalone.root.userData.colliders || [];
assert(ctCols.some((c) => c.kind === 'climbable'), 'baseline cafeTable missing climbable tabletop');
assert(ctCols.some((c) => c.shape === 'cylinder'), 'baseline cafeTable missing cylinder pedestal');
assert(ctCols.length === 4, `baseline cafeTable expected 4 colliders, got ${ctCols.length}`);

// 2) Verify bottlesAndCans:comboScene inherits cafeTable's exact 4-part colliders (2 tables = 8 sub-colliders, 0 coarse full-height boxes)
const bcCombo = HKP.buildById('atomic_food_drink', 'bottlesAndCans', new T.Group(), { variant: 'comboScene', seed: 101 });
const bcCols = bcCombo.root.userData.colliders || [];
const bcClimb = bcCols.filter((c) => c.kind === 'climbable');
const bcCyl = bcCols.filter((c) => c.shape === 'cylinder' && String(c.id || '').includes('cafeTbl'));
const bcCoarse = bcCols.filter((c) => c.shape === 'obb' && Array.isArray(c.box) && Math.abs(c.box[2]) < 0.01 && Math.abs(c.box[3] - 0.736) < 0.02);
assert(bcClimb.length >= 2, `bottlesAndCans:comboScene missing inherited cafeTable climbable tabletops (got ${bcClimb.length})`);
assert(bcCyl.length >= 2, `bottlesAndCans:comboScene missing inherited cafeTable cylinder pedestals (got ${bcCyl.length})`);
assert(bcCoarse.length === 0, `bottlesAndCans:comboScene still has ${bcCoarse.length} coarse full-volume table OBB(s)!`);
assert((bcCombo.root.userData.usedAssets || []).includes('interior_furnishings/tablesAndDesks:cafeTable'),
  'bottlesAndCans:comboScene missing usedAssets declaration for cafeTable');

// 3) Verify cleaningAndPaper:comboScene also inherits cafeTable's exact 4-part colliders
const cpCombo = HKP.buildById('containers_debris', 'cleaningAndPaper', new T.Group(), { variant: 'comboScene', seed: 101 });
const cpCols = cpCombo.root.userData.colliders || [];
assert(cpCols.some((c) => String(c.id || '').includes('clean_cafeTbl') && c.shape === 'cylinder'),
  'cleaningAndPaper:comboScene missing inherited cafeTable cylinder pedestal');
assert(!cpCols.some((c) => c.id === 'clean_cafeTable_obb'),
  'cleaningAndPaper:comboScene still has legacy coarse clean_cafeTable_obb!');
assert((cpCombo.root.userData.usedAssets || []).includes('interior_furnishings/tablesAndDesks:cafeTable'),
  'cleaningAndPaper:comboScene missing usedAssets declaration for cafeTable');

// 4) Verify canned/bottled items inside containers preserve their native CYLINDER collider (NOT flattened to OBB!)
const containerChecks = [
  ['interior_furnishings', 'shelvingAndStorage', 'bookshelf', 'coffeeCan'],
  ['interior_furnishings', 'shelvingAndStorage', 'shopCounter', 'sodaCan'],
  ['interior_furnishings', 'shelvingAndStorage', 'cabinet', 'sakeBottle'],
  ['interior_furnishings', 'chestFreezer', 'default', 'iceCreamCup'],
];
for (const [pk, pid, v, expectedChild] of containerChecks) {
  const res = HKP.buildById(pk, pid, new T.Group(), { variant: v, seed: 101, weathering: 0.12 });
  const cols = (res.root && res.root.userData && res.root.userData.colliders) || [];
  const dynCyls = cols.filter((c) => c.isDynamicBody && c.shape === 'cylinder');
  assert(dynCyls.length > 0, `${pid}:${v} has 0 inherited dynamic cylinder colliders (cans/bottles were flattened to OBB!)`);
  const used = (res.root && res.root.userData && res.root.userData.usedAssets) || [];
  assert(used.some((u) => u.includes(expectedChild)), `${pid}:${v} missing usedAssets record for ${expectedChild}`);
}

// 5) Verify toolBox (BOTH standalone AND mounted on flatCart!) has working lid fpInteractable
const tbSolo = HKP.buildById('industrial_infra', 'railAndWorkYard', new T.Group(), { variant: 'toolBox', seed: 101 });
const tbLid = (tbSolo.root.userData.interactables || []).find((x) => x.id === 'lid');
assert(!!tbLid && tbLid.node && tbLid.node.userData && tbLid.node.userData.fpInteractable === tbLid,
  'standalone toolBox missing lid.node.userData.fpInteractable');

const fc = HKP.buildById('vehicles_mobility', 'handTruck', new T.Group(), { variant: 'flatCart', seed: 101 });
assert((fc.root.userData.usedAssets || []).includes('industrial_infra/railAndWorkYard:toolBox'),
  'flatCart missing usedAssets declaration for industrial_infra/railAndWorkYard:toolBox');
let foundCargoTbLid = null;
fc.root.traverse((o) => {
  if (!foundCargoTbLid && o.userData && o.userData.fpInteractable && o.userData.fpInteractable.id === 'lid') {
    foundCargoTbLid = o.userData.fpInteractable;
  }
});
assert(!!foundCargoTbLid, 'flatCart mounted toolBox missing lid fpInteractable (cannot open lid on flatCart!)');
if (foundCargoTbLid) {
  foundCargoTbLid.setValue(1);
  assert(foundCargoTbLid.value === 1 && Math.abs(foundCargoTbLid.node.rotation.x + 1.65) < 0.05,
    'flatCart mounted toolBox lid setValue(1) did not rotate lid open!');
}

// 6) Verify manifest.json declares usesAssets on cross-pack consumers
const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
for (const reqPack of ['atomic_food_drink', 'containers_debris', 'vehicles_mobility', 'interior_furnishings']) {
  const pk = manifest.packs.find((p) => p.id === reqPack);
  assert(pk && Array.isArray(pk.usesAssets) && pk.usesAssets.length > 0,
    `manifest.json pack "${reqPack}" missing usesAssets declaration`);
}

if (failures > 0) {
  console.error(`[SUBASSET FIDELITY GATE FAIL] ${failures} violations.`);
  process.exit(1);
}
console.log('[SUBASSET FIDELITY GATE PASS] cafeTable(x2 comboScene) + 4 container cylinder-inheritors + toolBox(solo+flatCart) + manifest usesAssets | 0 violations.');
process.exit(0);
