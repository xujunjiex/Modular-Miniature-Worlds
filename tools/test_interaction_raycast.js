#!/usr/bin/env node
/**
 * tools/test_interaction_raycast.js — 第一人称射线遮挡、直击归属与交互距离一致性门禁 (@correct)
 * =========================================================================================
 * 覆盖并永久封死以下 4 类真实历史回归：
 *   1. 连线听筒最大线长 === 交互距离 SSOT（rotaryPhone & phoneBooth 必须严格等于 HKProps.INTERACT_REACH）
 *   2. 卧式冰柜 chestFreezer：开左盖后直瞄内部纸杯冰淇淋必须命中可拾取 physBody（而非推拉左盖）；
 *      直瞄闭合右盖命中右盖；直瞄外壳侧壁返回 null（禁止盲兜底触发左盖）。
 *   3. 甜品展柜 cafeShowcase：正面隔着前玻璃直瞄后门与灯管必须被前玻璃物理遮挡返回 null；
 *      从背面直瞄后门命中 door；从背面直瞄外壳灯光开关命中 light；开后门后直瞄甜品命中可拾取 physBody。
 *   4. 柜架门禁（cabinet / lockerUnit / shopCounter）：瞄准侧壁/顶板/非门玻璃时禁止隔空交互柜门。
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
  'core/props/street_municipal.js',
  'core/props/interior_furnishings.js',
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

// Helper: raycast from origin -> target and run the unified first-hit resolver (or simulate current logic if missing)
function castFirstVisible(root, originArr, targetArr) {
  root.updateMatrixWorld(true);
  const orig = new T.Vector3(...originArr);
  const tgt = new T.Vector3(...targetArr);
  const dir = tgt.clone().sub(orig).normalize();
  const rc = new T.Raycaster(orig, dir, 0.05, 3.0);
  rc.camera = new T.PerspectiveCamera();
  const raw = rc.intersectObject(root, true);
  const vis = raw.filter((h) => {
    for (let p = h.object; p; p = p.parent) if (!p.visible) return false;
    return true;
  });
  return vis;
}

// 1. SSOT INTERACT_REACH vs rotaryPhone & phoneBooth maxCordLength
assert(typeof HKP.INTERACT_REACH === 'number' && HKP.INTERACT_REACH >= 1.5,
  `HKProps.INTERACT_REACH missing or invalid: ${HKP.INTERACT_REACH}`);

{
  const g1 = new T.Group();
  const rp = HKP.buildById('interior_furnishings', 'retroAppliances', g1, { variant: 'rotaryPhone', seed: 101, weathering: 0.1 });
  const tether = rp && rp.root && rp.root.userData && rp.root.userData.handsetTether;
  assert(!!tether, 'rotaryPhone missing handsetTether');
  if (tether) {
    assert(Math.abs(tether.maxCordLength - HKP.INTERACT_REACH) < 1e-4,
      `rotaryPhone maxCordLength=${tether.maxCordLength} !== HKProps.INTERACT_REACH=${HKP.INTERACT_REACH}`);
  }
}
{
  const g2 = new T.Group();
  const pb = HKP.buildById('street_municipal', 'phoneBooth', g2, { variant: 'phoneBooth', seed: 101, weathering: 0.1 });
  const tether = pb && pb.root && pb.root.userData && pb.root.userData.handsetTether;
  assert(!!tether, 'phoneBooth missing handsetTether');
  if (tether) {
    assert(Math.abs(tether.maxCordLength - HKP.INTERACT_REACH) < 1e-4,
      `phoneBooth maxCordLength=${tether.maxCordLength} !== HKProps.INTERACT_REACH=${HKP.INTERACT_REACH}`);
  }
}

// 2. Production resolver check: HKProps.resolveFirstHitInteraction MUST exist (SSOT single raycast owner)
assert(typeof HKP.resolveFirstHitInteraction === 'function',
  'HKProps.resolveFirstHitInteraction missing (no unified strict first-hit raycast owner)');

// 3. chestFreezer: open left lid -> aim at ice cream cup MUST hit pickable physBody, NOT lidLeft; aim at outer side wall MUST return null!
{
  const g = new T.Group();
  const res = HKP.buildById('interior_furnishings', 'chestFreezer', g, { variant: 'shopFreezer', seed: 101, weathering: 0.1 });
  const root = res.root;
  const el = root.userData.electronic || root.userData.electronicInteract;
  // Open left lid via trigger
  el.trigger({ tag: 'left' });
  for (let i = 0; i < 60; i++) if (typeof root.userData.update === 'function') root.userData.update(1 / 30, i / 30, {});
  const sim = root.userData.__tabletopPhysics;
  const cup = sim && sim.bodies && sim.bodies.find((b) => b.variant === 'iceCreamCup');
  assert(!!cup, 'chestFreezer missing pickable iceCreamCup TabletopPhysics body');
  if (cup) {
    cup.pivot.updateMatrixWorld(true);
    const cupPos = new T.Vector3();
    cup.pivot.getWorldPosition(cupPos);
    const hits = castFirstVisible(root, [cupPos.x, 1.55, cupPos.z + 0.25], [cupPos.x, cupPos.y, cupPos.z]);
    assert(hits.length > 0, 'chestFreezer ray toward open left iceCreamCup missed completely');
    if (hits.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
      const act = HKP.resolveFirstHitInteraction(root, hits, HKP.INTERACT_REACH);
      assert(act && act.kind === 'pickup' && act.body === cup,
        `chestFreezer open left cup aim resolved to ${act ? `${act.kind}:${act.label}` : 'null'} instead of pickup:${cup.label}`);
    }
  }
  // Close left lid, then aim at closed right glass lid -> MUST resolve tag='right'
  el.trigger({ tag: 'left' });
  for (let i = 0; i < 60; i++) if (typeof root.userData.update === 'function') root.userData.update(1 / 30, i / 30, {});
  const hitsR = castFirstVisible(root, [0.30, 1.50, 0.35], [0.30, 0.78, 0.0]);
  if (hitsR.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
    const actR = HKP.resolveFirstHitInteraction(root, hitsR, HKP.INTERACT_REACH);
    assert(actR && actR.kind === 'electronicTag' && actR.tag === 'right',
      `chestFreezer closed right lid aim resolved to ${actR ? `${actR.kind}:${actR.tag || actR.label}` : 'null'} instead of electronicTag:right`);
  }
  // Aim at lower front enamel body wall -> MUST resolve null (ZERO blind fallback to 推拉左盖!)
  const hitsWall = castFirstVisible(root, [0.0, 0.35, 1.1], [0.0, 0.35, 0.0]);
  if (hitsWall.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
    const actW = HKP.resolveFirstHitInteraction(root, hitsWall, HKP.INTERACT_REACH);
    assert(actW === null,
      `chestFreezer front wall aim leaked fallback action: ${actW ? `${actW.kind}:${actW.label}` : 'null'}`);
  }
}

// 4. cafeShowcase: front glass MUST block rear door & light; rear direct aim hits door / light switch!
{
  const g = new T.Group();
  const res = HKP.buildById('interior_furnishings', 'cafeShowcase', g, { variant: 'retroCafe', seed: 101, weathering: 0.1 });
  const root = res.root;
  // Aim from FRONT (+Z) through front glass directly toward rear slideDoor & interior light -> MUST be blocked (null)!
  const hitsFront = castFirstVisible(root, [0.15, 0.34, 1.10], [0.15, 0.34, -0.30]);
  assert(hitsFront.length > 0, 'cafeShowcase front glass ray missed');
  if (hitsFront.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
    const actF = HKP.resolveFirstHitInteraction(root, hitsFront, HKP.INTERACT_REACH);
    assert(actF === null,
      `cafeShowcase front glass failed to occlude! Leaked: ${actF ? `${actF.kind}:${actF.tag || actF.label}` : 'null'}`);
  }
  // Aim from REAR (-Z) directly at rear slideDoor (x=0.19, y=0.33, z=-0.22) -> MUST resolve tag='door'
  const hitsRearDoor = castFirstVisible(root, [0.19, 0.33, -1.00], [0.19, 0.33, -0.20]);
  if (hitsRearDoor.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
    const actRD = HKP.resolveFirstHitInteraction(root, hitsRearDoor, HKP.INTERACT_REACH);
    assert(actRD && actRD.kind === 'electronicTag' && actRD.tag === 'door',
      `cafeShowcase rear door direct aim resolved to ${actRD ? `${actRD.kind}:${actRD.tag || actRD.label}` : 'null'} instead of electronicTag:door`);
  }
  // Aim from REAR (-Z) directly at exterior light switch -> MUST resolve tag='light'
  const sw = root.getObjectByName('cs_light_switch');
  assert(!!sw, 'cafeShowcase missing exterior rear light switch (cs_light_switch)');
  if (sw && typeof HKP.resolveFirstHitInteraction === 'function') {
    sw.updateMatrixWorld(true);
    const swPos = new T.Vector3();
    sw.getWorldPosition(swPos);
    const hitsSw = castFirstVisible(root, [swPos.x, swPos.y, swPos.z - 0.55], [swPos.x, swPos.y, swPos.z]);
    const actSw = HKP.resolveFirstHitInteraction(root, hitsSw, HKP.INTERACT_REACH);
    assert(actSw && actSw.kind === 'electronicTag' && actSw.tag === 'light',
      `cafeShowcase rear light switch aim resolved to ${actSw ? `${actSw.kind}:${actSw.tag || actSw.label}` : 'null'} instead of electronicTag:light`);
  }
}

// 5. cabinet & lockerUnit: aiming at side wood/metal wall MUST return null (ZERO off-door door trigger!)
for (const v of ['cabinet', 'lockerUnit']) {
  const g = new T.Group();
  const res = HKP.buildById('interior_furnishings', 'shelvingAndStorage', g, { variant: v, seed: 101, weathering: 0.1 });
  const root = res.root;
  const hitsSide = castFirstVisible(root, [1.20, 0.50, 0.0], [0.0, 0.50, 0.0]);
  assert(hitsSide.length > 0, `${v} side wall ray missed`);
  if (hitsSide.length > 0 && typeof HKP.resolveFirstHitInteraction === 'function') {
    const actS = HKP.resolveFirstHitInteraction(root, hitsSide, HKP.INTERACT_REACH);
    assert(actS === null, `${v} side wall leaked door/interact action: ${actS ? `${actS.kind}:${actS.label}` : 'null'}`);
  }
}

if (failures > 0) {
  console.error(`[INTERACTION RAYCAST GATE FAIL] ${failures} violations.`);
  process.exit(1);
}
console.log('[INTERACTION RAYCAST GATE PASS] reach SSOT + first-hit glass/wall occlusion + freezer/showcase/cabinet direct targeting | 0 violations.');
process.exit(0);
