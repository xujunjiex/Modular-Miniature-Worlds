#!/usr/bin/env node
/**
 * tools/test_foundation_batch2.js
 * ============================================================================
 * Frozen Acceptance Gate for Batch 2 (Foundation Hardening, Security, Gate
 * Credibility, SSOT Unification, Dynamic Zone Discovery, Resource Pool &
 * Batch-Proxy Lifecycle, Fresh Dist Builds):
 *
 *   [F1] Security: tools/merge.py has ZERO vm.runInNewContext / eval, strict
 *        JSON parsing, and repo-anchored readonly SHA-256 verification
 *   [F2] Gate Credibility: tools/validate.py removes _has_pk silent skip,
 *        wires all audit/perf/foundation gates & dist freshness check;
 *        test_weather_runtime covers 6/6 modes (incl. snowAfter);
 *        zone01_full_diag uses try/finally for pause restore
 *   [F3] SSOT & Zero Hardcoded Zone Lists: manifest counts consistent,
 *        dev_server uses runtime_manifest, split.py removes PRE_SYS_IDS,
 *        validate.py/test_all_zones_e2e/audit_zone_geometry discover zones
 *        dynamically from zone.meta.json
 *   [F4] Resource Pool & Batch-Proxy Separation: core/engine/resource_pool.js
 *        (HKResourcePool ref-counted acquire/release + disposeObjectTree),
 *        finalizeProp dispose() contract, HKBatchProxy detach/stats support
 *   [F5] Fresh Dist Builds: key dist/*.html rebuilt with HKQuality +
 *        HKLightingProfiles + HKResourcePool
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const failures = [];
const passed = [];

function check(cond, msg) {
  if (cond) passed.push(msg);
  else failures.push(msg);
}

// ============================================================================
// [F1] Security: merge.py zero VM eval + repo-anchored SHA
// ============================================================================
const mergeSrc = fs.readFileSync(path.join(ROOT, 'tools/merge.py'), 'utf8');
check(
  !/vm\.runInNewContext|vm\.runInContext|\beval\s*\(/.test(mergeSrc),
  'F1.1: tools/merge.py removes Node vm.runInNewContext / eval arbitrary code execution'
);
check(
  /export_split_html|compute_expected_readonly_sha256|repo_readonly_sha/.test(mergeSrc),
  'F1.2: tools/merge.py computes trusted expected readonly SHA-256 from repo sources (not trusting HTML comment alone)'
);

// Runtime probe: merge.py parse helper must reject JS code injection
const pyProbe = spawnSync('python', [
  '-c',
  'import sys; sys.path.insert(0, "tools"); import merge; '
  + 'ok = merge.parse_json_or_js_literal(\'{"a":1,"b":[2,3]}\', "ok"); '
  + 'assert ok == {"a":1,"b":[2,3]}; '
  + 'rejected = False\n'
  + 'try:\n'
  + '    merge.parse_json_or_js_literal("(() => { throw new Error(1); })()", "evil")\n'
  + 'except BaseException:\n'
  + '    rejected = True\n'
  + 'assert rejected, "must reject JS expression"\n'
  + 'print("MERGE_JSON_OK")',
], { cwd: ROOT, encoding: 'utf8' });
check(
  pyProbe.status === 0 && (pyProbe.stdout || '').includes('MERGE_JSON_OK'),
  `F1.3: merge.py strictly parses JSON and rejects JS expressions (status=${pyProbe.status}, err=${(pyProbe.stderr || '').slice(0, 140)})`
);

// ============================================================================
// [F2] Gate Credibility: validate.py + weather 6/6 + zone01_full_diag try/finally
// ============================================================================
const valSrc = fs.readFileSync(path.join(ROOT, 'tools/validate.py'), 'utf8');
check(!/\b_has_pk\b/.test(valSrc), 'F2.1: tools/validate.py removes _has_pk silent-skip bypass');

const requiredWiredGates = [
  'test_quality_tiers_and_perf_budget.js',
  'test_foundation_batch2.js',
  'audit_lighting_consistency.js',
  'audit_studio_scene_parity.js',
  'audit_wildlife_interaction.js',
  'audit_zone_boundaries.js',
  'audit_z06_lighting_and_lamps.js',
  'audit_z06_manhole_guardrail.js',
  'audit_zone02_basement.js',
  'test_zone07_wildlife_collision.js',
];
for (const g of requiredWiredGates) {
  check(valSrc.includes(g), `F2.2: tools/validate.py wires ${g}`);
}
check(
  /check_dist_freshness|HIKARI_BUILD_SOURCE_SHA|dist_freshness|HKQuality/.test(valSrc),
  'F2.3: tools/validate.py checks dist/*.html freshness against current source'
);

const weatherTestSrc = fs.readFileSync(path.join(ROOT, 'tools/test_weather_runtime.js'), 'utf8');
check(weatherTestSrc.includes('snowAfter'), 'F2.4: tools/test_weather_runtime.js covers snowAfter (6/6 weather modes)');

const diagSrc = fs.readFileSync(path.join(ROOT, 'tools/zone01_full_diag.js'), 'utf8');
check(
  /try\s*\{[\s\S]*__HK_MODULAR_EDIT_PAUSED[\s\S]*\}\s*finally\s*\{[\s\S]*__HK_MODULAR_EDIT_PAUSED/.test(diagSrc),
  'F2.5: tools/zone01_full_diag.js restores __HK_MODULAR_EDIT_PAUSED inside try/finally'
);

// ============================================================================
// [F3] SSOT & Dynamic Zone Discovery (Zero Hardcoded Zone Lists)
// ============================================================================
const propMan = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
const actualPacks = propMan.packs.length;
const actualFams = propMan.packs.reduce((s, p) => s + (p.items ? p.items.length : 0), 0);
const actualVars = propMan.packs.reduce((s, p) => s + (p.items || []).reduce((sv, it) => sv + ((it.variants && it.variants.length) || 1), 0), 0);
const rulesText = (propMan.designRules || []).join('\n');
check(
  !rulesText.includes('hk_physics_kernel.js'),
  'F3.1: core/props/manifest.json removes retired hk_physics_kernel.js claim'
);
check(
  String(propMan.libraryName || '').includes(`${actualPacks}`) &&
  String(propMan.libraryName || '').includes(`${actualFams}`) &&
  String(propMan.libraryName || '').includes(`${actualVars}`),
  `F3.2: core/props/manifest.json libraryName matches actual counts (${actualPacks}/${actualFams}/${actualVars}, got "${propMan.libraryName}")`
);

const worldMan = JSON.parse(fs.readFileSync(path.join(ROOT, 'world.manifest.json'), 'utf8'));
check(
  !JSON.stringify(worldMan).includes('hk_physics_kernel.js') &&
  !JSON.stringify(worldMan).includes('60 族'),
  'F3.3: world.manifest.json removes retired hk_physics_kernel.js and stale 60-family counts'
);
check(
  !worldMan.coreModules || (
    worldMan.coreModules.includes('core/engine/lighting_profiles.js') &&
    worldMan.coreModules.includes('core/engine/quality_director.js') &&
    worldMan.coreModules.includes('core/engine/resource_pool.js')
  ),
  'F3.4: world.manifest.json removes duplicate coreModules or syncs 100% with runtime_manifest.py'
);

const devSrvSrc = fs.readFileSync(path.join(ROOT, 'tools/dev_server.py'), 'utf8');
check(
  !/["']core\/overview\/modular_edit_mode\.js["']/.test(devSrvSrc),
  'F3.5: tools/dev_server.py gets modular_edit_mode.js from runtime_manifest.py (no hardcoded path)'
);

const splitSrc = fs.readFileSync(path.join(ROOT, 'tools/split.py'), 'utf8');
check(
  !/PRE_SYS_IDS\s*=\s*\[/.test(splitSrc),
  'F3.6: tools/split.py removes hardcoded PRE_SYS_IDS list'
);

const e2eSrc = fs.readFileSync(path.join(ROOT, 'tools/test_all_zones_e2e.py'), 'utf8');
check(
  /load_all_zone_metas|zone\.meta\.json/.test(e2eSrc),
  'F3.7: tools/test_all_zones_e2e.py discovers zones dynamically from zone.meta.json'
);

const azgSrc = fs.readFileSync(path.join(ROOT, 'tools/audit_zone_geometry.js'), 'utf8');
check(
  !azgSrc.includes('core/runtime/zone_assembly.js') &&
  azgSrc.includes('core/zones/zone_assembly.js') &&
  /zone\.meta\.json/.test(azgSrc),
  'F3.8: tools/audit_zone_geometry.js uses core/zones/zone_assembly.js and discovers zones from zone.meta.json'
);

// ============================================================================
// [F4] Resource Pool, Dispose Contract & Batch-Proxy Separation
// ============================================================================
const rpPath = path.join(ROOT, 'core/engine/resource_pool.js');
check(fs.existsSync(rpPath), 'F4.1: core/engine/resource_pool.js exists');

const rtSrc = fs.readFileSync(path.join(ROOT, 'tools/runtime_manifest.py'), 'utf8');
check(rtSrc.includes('core/engine/resource_pool.js'), 'F4.2: tools/runtime_manifest.py registers core/engine/resource_pool.js');

if (fs.existsSync(rpPath)) {
  const sb = vm.createContext({
    window: {}, self: {}, globalThis: {},
    console, Math, Object, Array, Number, String, Boolean, Map, Set, WeakMap, WeakSet, RegExp, Error,
    Float32Array, Uint32Array, Uint16Array, Uint8Array,
  });
  sb.window = sb; sb.self = sb; sb.globalThis = sb;
  const load = (rel) => vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb, { filename: rel });
  load('core/engine/three_bundle.js');
  vm.runInContext('var T = DioramaThree.THREE; window.THREE = T;', sb);
  load('core/engine/lighting_profiles.js');
  load('core/engine/resource_pool.js');
  load('core/engine/batch_static.js');
  load('core/props/shared_props.js');

  const f4Res = vm.runInContext(`(function(){
    const out = {};
    const RP = window.HKResourcePool || (window.HKRuntime && window.HKRuntime.resources);
    out.hasRP = !!RP;
    if (RP) {
      let texCreated = 0, texDisposed = 0;
      const t1 = RP.acquireTexture('test_tex_1', () => { texCreated++; return { isTexture: true, dispose() { texDisposed++; } }; });
      const t2 = RP.acquireTexture('test_tex_1', () => { texCreated++; return { isTexture: true, dispose() { texDisposed++; } }; });
      out.texShared = (t1 === t2 && texCreated === 1);
      RP.releaseTexture('test_tex_1');
      out.notDisposedYet = (texDisposed === 0);
      RP.releaseTexture('test_tex_1');
      out.disposedAtZero = (texDisposed === 1);

      let geoCreated = 0, geoDisposed = 0;
      const g1 = RP.acquireGeometry('test_geo_1', () => { geoCreated++; return { isBufferGeometry: true, dispose() { geoDisposed++; } }; });
      const g2 = RP.acquireGeometry('test_geo_1', () => { geoCreated++; return { isBufferGeometry: true, dispose() { geoDisposed++; } }; });
      out.geoShared = (g1 === g2 && geoCreated === 1);
      RP.releaseGeometry('test_geo_1');
      RP.releaseGeometry('test_geo_1');
      out.geoDisposedAtZero = (geoDisposed === 1);
      out.hasStats = typeof RP.getStats === 'function';
      out.hasDisposeTree = typeof RP.disposeObjectTree === 'function';
    }

    // finalizeProp dispose() contract
    const parent = new T.Group();
    const root = new T.Group();
    const m = new T.Mesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial());
    root.add(m);
    parent.add(root);
    const fin = window.HKProps.finalizeProp(root, { body: m }, 'test_pack/test_prop', 1, 0);
    out.hasDisposeFn = (typeof fin.dispose === 'function' && typeof root.userData.dispose === 'function');
    if (typeof fin.dispose === 'function') {
      fin.dispose();
      out.removedOnDispose = (root.parent === null);
    }

    // Batch proxy metadata / detach API
    const BP = window.HKBatchProxy || (window.HKRuntime && window.HKRuntime.batchProxy);
    out.hasBatchProxy = !!(BP && typeof BP.getStats === 'function' && typeof BP.detachProp === 'function');
    if (BP && typeof batchStatic === 'function') {
      const world = new T.Group();
      const mat = new T.MeshToonMaterial({ color: 0x8899aa });
      const p1 = new T.Group(); p1.userData.propSource = 'test_pack/staticCrate';
      const p2 = new T.Group(); p2.userData.propSource = 'test_pack/staticCrate';
      const m1 = new T.Mesh(new T.BoxGeometry(1, 1, 1), mat);
      const m2 = new T.Mesh(new T.BoxGeometry(1, 1, 1), mat);
      p1.add(m1); p2.add(m2);
      p2.position.set(3, 0, 0);
      world.add(p1, p2);
      world.updateMatrixWorld(true);
      batchStatic([world]);
      const st = BP.getStats();
      out.proxyRecorded = (st && st.trackedProps >= 2);
      const detached = BP.detachProp(p1);
      out.proxyDetached = !!detached;
    }
    return out;
  })();`, sb);

  check(f4Res.hasRP, 'F4.3: window.HKResourcePool / HKRuntime.resources exported');
  check(f4Res.texShared && f4Res.notDisposedYet && f4Res.disposedAtZero,
    `F4.4: HKResourcePool texture ref-counting works (${JSON.stringify({ texShared: f4Res.texShared, notDisposedYet: f4Res.notDisposedYet, disposedAtZero: f4Res.disposedAtZero })})`);
  check(f4Res.geoShared && f4Res.geoDisposedAtZero && f4Res.hasStats && f4Res.hasDisposeTree,
    'F4.5: HKResourcePool geometry ref-counting + getStats + disposeObjectTree work');
  check(f4Res.hasDisposeFn && f4Res.removedOnDispose,
    'F4.6: HKProps.finalizeProp returns dispose() and detaches/cleans root on dispose()');
  check(f4Res.hasBatchProxy && f4Res.proxyRecorded && f4Res.proxyDetached,
    `F4.7: HKBatchProxy tracks batched props and supports detachProp() (${JSON.stringify({ hasBatchProxy: f4Res.hasBatchProxy, proxyRecorded: f4Res.proxyRecorded, proxyDetached: f4Res.proxyDetached })})`);
}

// ============================================================================
// [F5] Fresh Dist Builds (contain HKQuality + HKLightingProfiles + HKResourcePool)
// ============================================================================
const distTargets = [
  'dist/hikarizaka_world_merged.html',
  'dist/preview_01_core_street.html',
  'dist/preview_02_east_shops.html',
  'dist/preview_03_viaduct_rail.html',
  'dist/preview_04_south_park_subway.html',
  'dist/preview_05_west_shrine.html',
  'dist/preview_06_north_river_east_wetland.html',
  'dist/preview_07_east_school.html',
  'dist/prop_studio_all.html',
  'dist/wildlife_studio_all.html',
];
for (const rel of distTargets) {
  const abs = path.join(ROOT, rel);
  if (!fs.existsSync(abs)) {
    check(false, `F5: ${rel} exists`);
    continue;
  }
  const txt = fs.readFileSync(abs, 'utf8');
  const isStudio = rel.includes('_studio_');
  const hasCore = txt.includes('HKLightingProfiles') && (isStudio || (txt.includes('HKQuality') && txt.includes('HKResourcePool')));
  check(hasCore, `F5: ${rel} rebuilt with latest Batch 1+2 runtime (HKLightingProfiles/HKQuality/HKResourcePool)`);
}

console.log(`=== Batch 2 Foundation, Security, SSOT & Dist Gate ===`);
console.log(`Passed: ${passed.length} | Failed: ${failures.length}`);
for (const f of failures) console.error('  [FAIL]', f);
if (failures.length > 0) process.exit(1);
console.log('[PASS] All Batch 2 foundation, security, SSOT, resource-pool and dist gates passed.');
