#!/usr/bin/env node
/**
 * tools/audit_prop_dc_budget.js
 * ============================================================================
 * Asset-library "factory" draw-call budget audit.
 *
 * Instantiates every registered prop family (default variant) inside the shared
 * Node VM sandbox (tools/hk_node_sandbox.js) and reports:
 *   opaqueDC / transDC / outlineDC / totalDC / tris
 *
 * Draw-call model (matches what the renderer actually submits):
 *   - visible opaque Mesh           -> opaqueDC
 *   - visible transparent Mesh      -> transDC
 *   - visible Line / LineSegments   -> outlineDC
 *   - visible Points / Sprite       -> transDC
 *   - multi-material Mesh           -> one DC per material group
 *
 * The script always exits 0 (it is an audit, not a hard gate). Warnings make
 * regressions obvious in CI logs and can drive a ratchet later.
 *
 * Usage:
 *   node tools/audit_prop_dc_budget.js
 *   node tools/audit_prop_dc_budget.js --json
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const MANIFEST = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
const JSON_OUT = process.argv.includes('--json');

// Anti-regression budgets. A family over any of these gets a WARN line.
const THRESHOLDS = {
  singleDC: Number(process.env.HK_DC_MAX_SINGLE || 12),
  singleTris: Number(process.env.HK_DC_MAX_TRIS || 45000),
  libraryAvgDC: Number(process.env.HK_DC_MAX_AVG || 6),
  libraryMaxDC: Number(process.env.HK_DC_MAX_TOP || 12),
};

function loadSandbox() {
  const sb = createHKThreeSandbox({ rootDir: ROOT });
  // batch_static.js relies on this global (normally destructured in engine_core.js).
  const pre = (MANIFEST.runtimePre || []).map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]);
  const batchFile = 'core/engine/batch_static.js';
  const packs = [];
  for (const pack of MANIFEST.packs) {
    if (!pack.file) continue;
    const abs = path.join(ROOT, pack.file);
    if (!fs.existsSync(abs)) continue;
    packs.push([pack.file, fs.readFileSync(abs, 'utf8')]);
  }
  // Load order: runtimePre -> batch_static -> prop packs -> runtimePost.
  const pairs = [
    ['hk_merge_geometries_bind.js', 'var mergeGeometries = DioramaThree.mergeGeometries;'],
    ...pre,
    [batchFile, fs.readFileSync(path.join(ROOT, batchFile), 'utf8')],
    ...packs,
    ...(MANIFEST.runtimePost || []).map((f) => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]),
  ];
  runBundleInSandbox(sb, pairs);
  return sb;
}

function runAudit() {
  const sb = loadSandbox();
  return vm.runInContext(`(() => {
    const T = window.THREE;
    const THRESHOLDS = ${JSON.stringify(THRESHOLDS)};
    const packs = HKProps.listPacks();
    const rows = [];
    const failures = [];

    function countFactoryDC(root) {
      let opaqueDC = 0, transDC = 0, outlineDC = 0, tris = 0;
      let meshCount = 0;
      const hidden = new WeakSet();
      root.updateMatrixWorld(true);
      root.traverse((o) => {
        if (!o) return;
        if (o.visible === false) { hidden.add(o); return; }
        if (o.isMesh) {
          meshCount++;
          let p = o.parent, vis = true;
          while (p) { if (hidden.has(p) || p.visible === false) { vis = false; break; } p = p.parent; }
          if (!vis) return;
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          let groups = 1;
          if (Array.isArray(o.material) && o.geometry && Array.isArray(o.geometry.groups) && o.geometry.groups.length) {
            groups = o.geometry.groups.length;
          }
          for (let g = 0; g < groups; g++) {
            const mat = mats[Math.min(g, mats.length - 1)];
            if (!mat) { opaqueDC++; continue; }
            if (mat.transparent === true || mat.blending === T.AdditiveBlending) transDC++;
            else opaqueDC++;
          }
          const geo = o.geometry;
          if (geo) {
            const idx = geo.index;
            const pos = geo.attributes && geo.attributes.position;
            if (idx) tris += (idx.count / 3) * Math.max(1, groups);
            else if (pos) tris += (pos.count / 3) * Math.max(1, groups);
          }
        } else if (o.isLine || o.isLineSegments || o.isLineLoop) {
          outlineDC++;
        } else if (o.isPoints || o.isSprite) {
          transDC++;
        }
      });
      return {
        opaqueDC, transDC, outlineDC,
        totalDC: opaqueDC + transDC + outlineDC,
        tris: Math.round(tris), meshCount,
      };
    }

    for (const pack of packs) {
      for (const item of (pack.items || [])) {
        const fn = HKProps[item.fnName];
        if (typeof fn !== 'function') {
          failures.push(pack.id + '/' + item.id + ': missing builder ' + item.fnName);
          continue;
        }
        const variant = (Array.isArray(item.variants) && item.variants[0]) || undefined;
        const holder = new T.Group();
        let built;
        try {
          built = fn(holder, { variant, seed: 101, weathering: 0.35, x: 0, y: 0, z: 0 });
        } catch (err) {
          failures.push(pack.id + '/' + item.id + ': BUILD FAIL ' + (err && err.message));
          continue;
        }
        const root = built && built.root ? built.root : built;
        if (!root || !root.isObject3D) {
          failures.push(pack.id + '/' + item.id + ': missing root');
          continue;
        }
        holder.updateMatrixWorld(true);
        const stats = countFactoryDC(root);
        rows.push(Object.assign({
          pack: pack.id, family: item.id, variant: variant || 'default',
        }, stats));
      }
    }

    rows.sort((a, b) => b.totalDC - a.totalDC || b.tris - a.tris);
    const totalFamilies = rows.length;
    const sumDC = rows.reduce((s, r) => s + r.totalDC, 0);
    const sumTris = rows.reduce((s, r) => s + r.tris, 0);
    const avgDC = totalFamilies ? sumDC / totalFamilies : 0;
    const maxDC = rows.length ? rows[0].totalDC : 0;
    const maxTris = rows.reduce((m, r) => Math.max(m, r.tris), 0);

    const warnings = [];
    for (const r of rows) {
      if (r.totalDC > THRESHOLDS.singleDC) {
        warnings.push(r.pack + '/' + r.family + ' totalDC=' + r.totalDC + ' > ' + THRESHOLDS.singleDC);
      }
      if (r.tris > THRESHOLDS.singleTris) {
        warnings.push(r.pack + '/' + r.family + ' tris=' + r.tris + ' > ' + THRESHOLDS.singleTris);
      }
    }
    if (avgDC > THRESHOLDS.libraryAvgDC) {
      warnings.push('library avgDC=' + avgDC.toFixed(2) + ' > ' + THRESHOLDS.libraryAvgDC);
    }
    if (maxDC > THRESHOLDS.libraryMaxDC) {
      warnings.push('library maxDC=' + maxDC + ' > ' + THRESHOLDS.libraryMaxDC);
    }

    return {
      thresholds: THRESHOLDS,
      totalFamilies: totalFamilies,
      expectedFamilies: ${MANIFEST.packs.reduce((n, p) => n + (p.items ? p.items.length : 0), 0)},
      totalDC: sumDC,
      totalTris: sumTris,
      avgDC: Number(avgDC.toFixed(2)),
      avgTris: totalFamilies ? Math.round(sumTris / totalFamilies) : 0,
      maxDC,
      maxTris,
      rows,
      warnings,
      failures,
    };
  })()`, sb);
}

function pad(s, n) { s = String(s); return s.length >= n ? s : s + ' '.repeat(n - s.length); }
function lpad(s, n) { s = String(s); return s.length >= n ? s : ' '.repeat(n - s.length) + s; }

const report = runAudit();
if (JSON_OUT) {
  process.stdout.write(JSON.stringify(report, null, 2) + '\n');
  process.exit(0);
}

console.log('=== HKProps factory DC budget audit (default variant per family) ===');
console.log(`sandbox families: ${report.totalFamilies}/${report.expectedFamilies} | totalDC=${report.totalDC} | avgDC=${report.avgDC} | maxDC=${report.maxDC} | totalTris=${report.totalTris} | maxTris=${report.maxTris}`);
console.log(`thresholds: singleDC<=${report.thresholds.singleDC} singleTris<=${report.thresholds.singleTris} avgDC<=${report.thresholds.libraryAvgDC} maxDC<=${report.thresholds.libraryMaxDC}`);
console.log('');
console.log('Top 20 families by totalDC:');
console.log(pad('#', 3) + pad(' pack/family', 52) + lpad('opaque', 8) + lpad('trans', 8) + lpad('outline', 9) + lpad('total', 7) + lpad('tris', 10));
const top = report.rows.slice(0, 20);
for (let i = 0; i < top.length; i++) {
  const r = top[i];
  console.log(
    pad(i + 1, 3) +
    pad(' ' + r.pack + '/' + r.family, 52) +
    lpad(r.opaqueDC, 8) + lpad(r.transDC, 8) + lpad(r.outlineDC, 9) +
    lpad(r.totalDC, 7) + lpad(r.tris, 10)
  );
}
console.log('');
if (report.failures.length) {
  console.log(`BUILD FAILURES (${report.failures.length}):`);
  for (const f of report.failures) console.log('  FAIL ' + f);
}
if (report.warnings.length) {
  console.log(`WARNINGS (${report.warnings.length}):`);
  for (const w of report.warnings) console.log('  WARN ' + w);
  console.log('RESULT: WARN (budget exceeded; review the families listed above)');
} else {
  console.log('RESULT: PASS (all families within the DC / triangle budget)');
}

process.exit(0);
