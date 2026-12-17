#!/usr/bin/env node
/**
 * tools/test_repo_invariants.js — 历史高频踩坑行为回归门禁 (v1.0)
 * =====================================================================
 * 针对真实踩过的契约与性能坑建立行为级回归测试：
 *   1. registerPack 省略 defaultEnabled 时默认 true（防 --ingest 静默丢包）
 *   2. HKProps.getWorldColliderBoxes() 返回 {x0,x1,y0,y1,z0,z1} 契约 + HKWorldUnifier 精确碰撞体注册 > 0
 *   3. HKWorldUnifier.tick() 动态物件静止时 0 次 Box3.setFromObject 扫描（零空闲开销）
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const sb = createHKThreeSandbox({ rootDir: ROOT });
runBundleInSandbox(sb, [
  ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
  ['core/props/runtime/hk_bridge_water.js', fs.readFileSync(path.join(ROOT, 'core/props/runtime/hk_bridge_water.js'), 'utf8')],
  ['core/props/containers_debris.js', fs.readFileSync(path.join(ROOT, 'core/props/containers_debris.js'), 'utf8')],
  ['core/hk_world_unifier.js', fs.readFileSync(path.join(ROOT, 'core/hk_world_unifier.js'), 'utf8')],
]);

const results = vm.runInContext(`(() => {
  const failures = [];
  function check(name, cond, detail) {
    if (!cond) failures.push(name + ': ' + detail);
  }

  // Invariant 1: registerPack defaultEnabled defaults to true when omitted, respects explicit false
  HKProps.registerPack({ id: '__test_default_on', label: 't1', items: [] }, {});
  HKProps.registerPack({ id: '__test_explicit_off', label: 't2', defaultEnabled: false, items: [] }, {});
  const pOn = HKProps.listPacks().find(p => p.id === '__test_default_on');
  const pOff = HKProps.listPacks().find(p => p.id === '__test_explicit_off');
  check('registerPack.defaultEnabled=true', pOn && pOn.defaultEnabled === true, 'got ' + (pOn && pOn.defaultEnabled));
  check('registerPack.explicitFalse', pOff && pOff.defaultEnabled === false, 'got ' + (pOff && pOff.defaultEnabled));

  // Invariant 2: getWorldColliderBoxes returns {x0,x1,y0,y1,z0,z1} and HKWorldUnifier extracts >0 colliders
  const scene = new T.Scene();
  const cdPack = HKProps.listPacks().find(p => p.id === 'containers_debris');
  const firstItem = cdPack.items[0];
  const built = HKProps.buildById('containers_debris', firstItem.id, scene, { variant: (firstItem.variants || [])[0], seed: 7, weathering: 0.1 });
  const boxes = HKProps.getWorldColliderBoxes(built.root);
  check('getWorldColliderBoxes.nonEmpty', Array.isArray(boxes) && boxes.length > 0, 'len=' + (boxes && boxes.length));
  if (boxes && boxes.length > 0) {
    const b0 = boxes[0];
    const hasCoords = ['x0', 'x1', 'y0', 'y1', 'z0', 'z1'].every(k => typeof b0[k] === 'number' && Number.isFinite(b0[k]));
    check('getWorldColliderBoxes.schema', hasCoords, 'keys=' + Object.keys(b0).join(','));
  }

  // Invariant 3: HKWorldUnifier zero-idle Box3.setFromObject scans when dynamic prop is at rest
  const staticBoxes = [];
  const fakePhysics = { staticBoxes };
  const fakeCamera = new T.PerspectiveCamera(60, 1, 0.1, 100);
  fakeCamera.position.set(0, 1.6, 3);
  window.scene = scene;
  window.Physics3D = fakePhysics;
  window.HKWorldUnifier.init({ scene, camera: fakeCamera, Physics3D: fakePhysics });
  window.HKWorldUnifier.syncScene();
  const st = window.HKWorldUnifier.getStats();
  check('unifier.syncScene.propRoots', st.propRoots >= 1, 'propRoots=' + st.propRoots);
  check('unifier.syncScene.colliders', (st.hkPropExact + st.hkPropDynamic) >= 1, 'exact=' + st.hkPropExact + ' dyn=' + st.hkPropDynamic);

  let setFromObjCalls = 0;
  const origSetFromObject = T.Box3.prototype.setFromObject;
  T.Box3.prototype.setFromObject = function(obj) {
    setFromObjCalls++;
    return origSetFromObject.call(this, obj);
  };
  try {
    for (let i = 0; i < 10; i++) window.HKWorldUnifier.tick(1 / 60, fakeCamera, true);
    check('unifier.idleZeroSetFromObject', setFromObjCalls === 0, 'idle calls=' + setFromObjCalls);
  } finally {
    T.Box3.prototype.setFromObject = origSetFromObject;
  }

  return { failures, st, setFromObjCalls };
})()`, sb);

if (results.failures.length > 0) {
  console.error('[FAIL] Repo Invariants failed:\n  - ' + results.failures.join('\n  - '));
  process.exit(1);
}
console.log(`[PASS] Repo Invariants OK (propRoots=${results.st.propRoots}, exact=${results.st.hkPropExact}, dyn=${results.st.hkPropDynamic}, idleScans=0)`);
