#!/usr/bin/env node
/**
 * tools/test_pack_isolation.js — 12×1 单包隔离构建矩阵门禁 (v3.2)
 * ---------------------------------------------------------------------------
 * 复用 tools/hk_node_sandbox.js (SSOT)，逐一在独立 Node.js vm 沙箱中仅加载：
 *   three_bundle + shared_props + hk_physics_kernel + runtimePre + <单个 pack.js> + runtimePost
 * 验证该包在脱离其余 11 个包时能够零报错注册并构建全部变体：
 *   - T0 + T3 双态构建成功且 meshes > 0
 *   - 几何包围盒 Box3 全有限值（禁止 NaN / Infinity 爆炸）
 *   - 05 受控光照红线（0 RectAreaLight、0 decay < 1.5、0 T3 默认亮灯、0 假光锥）
 *   - manifest 注册默认 defaultEnabled === true
 *
 * 用法：
 *   node tools/test_pack_isolation.js                       # 全量 12 包
 *   node tools/test_pack_isolation.js --packs water_facilities,vehicles_mobility
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
const THREE_CODE = fs.readFileSync(path.join(ROOT, 'core/three_bundle.js'), 'utf8');
const SHARED_CODE = fs.readFileSync(path.join(ROOT, 'core/shared_props.js'), 'utf8');
const KERNEL_CODE = fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8');
const PRE_CODES = (MANIFEST.runtimePre || []).map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
const POST_CODES = (MANIFEST.runtimePost || []).map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);

let filterIds = null;
const packsArgIdx = process.argv.indexOf('--packs');
if (packsArgIdx !== -1 && process.argv[packsArgIdx + 1]) {
  filterIds = new Set(process.argv[packsArgIdx + 1].split(',').map(s => s.trim()).filter(Boolean));
}
const targetPacks = filterIds ? MANIFEST.packs.filter(p => filterIds.has(p.id)) : MANIFEST.packs;
if (filterIds && targetPacks.length !== filterIds.size) {
  const found = new Set(targetPacks.map(p => p.id));
  const missing = [...filterIds].filter(id => !found.has(id));
  console.error(`[FAIL] Unknown pack id(s): ${missing.join(', ')}`);
  process.exit(1);
}

let totalPacks = 0, totalFamilies = 0, totalVariants = 0, failures = 0;

console.log(`=== Pack Isolation Matrix (${targetPacks.length}/${MANIFEST.packs.length} packs) ===`);
for (const pack of targetPacks) {
  const sb = createHKThreeSandbox({ rootDir: ROOT, threeCode: THREE_CODE, sharedCode: SHARED_CODE });
  try {
    const packCode = fs.readFileSync(path.join(ROOT, pack.file), 'utf8');
    runBundleInSandbox(sb, [
      ['core/hk_physics_kernel.js', KERNEL_CODE],
      ...PRE_CODES,
      [pack.file, packCode],
      ...POST_CODES,
    ]);

    const res = vm.runInContext(`(() => {
      const p = HKProps.listPacks().find(x => x.id === ${JSON.stringify(pack.id)});
      if (!p) throw new Error('Pack not registered: ${pack.id}');
      if (p.defaultEnabled !== true) throw new Error('Pack defaultEnabled must default to true: ${pack.id}');
      let famCount = 0, varCount = 0, meshCount = 0;
      const box = new T.Box3();
      for (const it of p.items) {
        famCount++;
        const vars = (it.variants && it.variants.length) ? it.variants : ['default'];
        for (const v of vars) {
          for (const [seed, w] of [[101, 0.12], [777, 0.88]]) {
            const holder = new T.Group();
            const built = HKProps.buildById(p.id, it.id, holder, { variant: v === 'default' ? undefined : v, seed, weathering: w });
            if (!built || !built.root) throw new Error('Missing root for ' + p.id + '/' + it.id + ':' + v);
            let m = 0;
            built.root.traverse(o => {
              if (o.isMesh) {
                m++;
                if (o.geometry && o.geometry.type === 'ConeGeometry' && o.material && o.material.blending === T.AdditiveBlending) {
                  throw new Error('Fake additive cone in ' + p.id + '/' + it.id + ':' + v);
                }
              }
              if (o.isLight) {
                if (o.isRectAreaLight) throw new Error('RectAreaLight in ' + p.id + '/' + it.id);
                if (o.decay != null && o.decay < 1.5) throw new Error('Light decay < 1.5 in ' + p.id + '/' + it.id + ':' + v);
                if (w >= 0.80 && o.intensity > 0.001) throw new Error('T3 light ON in ' + p.id + '/' + it.id + ':' + v);
              }
            });
            if (m === 0) throw new Error('Zero meshes in ' + p.id + '/' + it.id + ':' + v);
            built.root.updateMatrixWorld(true);
            box.setFromObject(built.root);
            const vals = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
            if (!vals.every(Number.isFinite)) {
              throw new Error('Non-finite Box3 bounds (NaN/Infinity) in ' + p.id + '/' + it.id + ':' + v);
            }
            meshCount += m;
          }
          varCount++;
        }
      }
      return { famCount, varCount, meshCount };
    })()`, sb);

    totalPacks++;
    totalFamilies += res.famCount;
    totalVariants += res.varCount;
    console.log(`  [PASS] ${pack.id.padEnd(24)} | families=${String(res.famCount).padStart(2)} | variants=${String(res.varCount).padStart(2)} | meshes=${res.meshCount}`);
  } catch (err) {
    failures++;
    console.error(`  [FAIL] ${pack.id}: ${err.message}`);
  }
}

console.log(`\nISOLATION SUMMARY: ${totalPacks}/${targetPacks.length} packs | ${totalFamilies} families | ${totalVariants} variants | failures=${failures}`);
if (failures > 0 || (!filterIds && (totalPacks !== 12 || totalFamilies < 62 || totalVariants < 189))) {
  process.exit(1);
}
