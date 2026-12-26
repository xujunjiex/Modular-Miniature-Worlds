#!/usr/bin/env node
'use strict';
/**
 * tools/audit_zone_geometry.js — 100% 资产无关的通用几何与 AST 预言机
 * =============================================================================
 * 严禁包含任何单资产特判！全部规则基于数学几何（Box3 / colliderIR / 9点坡面差值 / IoU+Contain）
 * 与 Acorn AST 语法结构，支持：
 *   --ast                  扫描 zones/01..08/layout.js 的遗留原语与方块岩石
 *   --snapshot <file.json> 体检运行态场景快照（悬空 / 穿模 / 幽灵碰撞盒 / propSource 泄漏）
 *   --fault-injection      5 类故障注入自证（悬空、穿模、幽灵盒、遗留原语、方块岩石 + 干净对照组 0 误报）
 */
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');

const ROOT = path.resolve(__dirname, '..');
const zoneAssembly = require(path.join(ROOT, 'core/zones/zone_assembly.js'));

function loadZoneIdsFromMeta() {
  const zonesDir = path.join(ROOT, 'zones');
  const list = [];
  if (!fs.existsSync(zonesDir)) return [];
  for (const entry of fs.readdirSync(zonesDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const metaPath = path.join(zonesDir, entry.name, 'zone.meta.json');
    if (!fs.existsSync(metaPath)) continue;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (meta && meta.templateOnly) continue;
      list.push({ id: (meta && meta.id) || entry.name, num: Number(meta && meta.num) || 999 });
    } catch (_e) {
      list.push({ id: entry.name, num: 999 });
    }
  }
  list.sort((a, b) => (a.num - b.num) || String(a.id).localeCompare(String(b.id)));
  return list.map((z) => z.id);
}

const ZONES = loadZoneIdsFromMeta();

const LEGACY_FOLIAGE_CALLEES = new Set([
  'foliageBuffer', 'tuft', 'fern', 'moss', 'addCohesiveCanopy',
  'foliageCluster', 'addMossPatch', 'addShrub', 'addFern', 'addGrassTuft',
  'buildTree', 'addPineTree', 'addGinkgo', 'addSakura', 'addBamboo',
]);

const LEGACY_ROCK_CALLEES = new Set([
  'sculptedRock', 'sculptedRock2', 'addRock', 'rockCluster', 'buildRock',
]);

const ROCK_CONTEXT_RE = /rock|stone|boulder|rubble|石|岩|瓦砾/i;
const PRIVATE_PROP_DEF_RE = /^(build|make|create|add)(Bucket|Bench|Lamp|Trash|Crate|Barrel|Cone|Sign|Lantern|Vending|Hydrant|Mail|Rock|Tree|Bush|Fern|Moss|Tuft|Canopy|Foliage|Fence|Post|Bollard|Table|Chair|Desk|Pot|Planter|Box)/i;

function walkAST(node, visitor) {
  if (!node || typeof node !== 'object') return;
  if (typeof node.type === 'string') visitor(node);
  for (const key of Object.keys(node)) {
    if (key === 'loc' || key === 'start' || key === 'end') continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (let i = 0; i < val.length; i++) {
        if (val[i] && typeof val[i].type === 'string') walkAST(val[i], visitor);
      }
    } else if (val && typeof val.type === 'string') {
      walkAST(val, visitor);
    }
  }
}

function getCalleeName(callee) {
  if (!callee) return null;
  if (callee.type === 'Identifier') return callee.name;
  if (callee.type === 'MemberExpression') {
    const obj = getCalleeName(callee.object);
    const prop = callee.computed
      ? (callee.property.type === 'Literal' ? String(callee.property.value) : '[expr]')
      : callee.property.name;
    return obj ? `${obj}.${prop}` : prop;
  }
  return null;
}

/**
 * 资产无关的 AST 审计器（同时用于真实分区文件与故障注入代码片段）
 */
function auditZoneSourceAST(code, label) {
  const lines = code.split('\n');
  const ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: 'script', locations: true });
  const findings = {
    label,
    LEGACY_PRIMITIVE: [],
    BOX_ON_ROCK: [],
    MANUAL_STATIC_BOX: [],
    PRIVATE_PROP_BUILDER: [],
  };

  walkAST(ast, (node) => {
    if (node.type === 'FunctionDeclaration' && node.id && PRIVATE_PROP_DEF_RE.test(node.id.name)) {
      findings.PRIVATE_PROP_BUILDER.push({ name: node.id.name, line: node.loc.start.line });
    }
    if (node.type === 'NewExpression') {
      const cname = getCalleeName(node.callee) || '';
      if (cname.endsWith('BoxGeometry') || cname.endsWith('BoxBufferGeometry')) {
        const lineText = lines[node.loc.start.line - 1] || '';
        if (ROCK_CONTEXT_RE.test(lineText)) {
          findings.BOX_ON_ROCK.push({ callee: cname, line: node.loc.start.line });
        }
      }
    }
    if (node.type === 'CallExpression') {
      const name = getCalleeName(node.callee);
      if (!name) return;
      const base = name.split('.').pop();
      const line = node.loc.start.line;
      if (LEGACY_FOLIAGE_CALLEES.has(base)) {
        findings.LEGACY_PRIMITIVE.push({ kind: 'foliage', callee: base, line });
      } else if (LEGACY_ROCK_CALLEES.has(base)) {
        findings.LEGACY_PRIMITIVE.push({ kind: 'rock', callee: base, line });
      }
      if (name.endsWith('staticBoxes.push') || base === 'addStaticBox' || base === 'pushStaticBox') {
        findings.MANUAL_STATIC_BOX.push({ callee: name, line });
      }
      if (base === 'box' || base === 'addBox') {
        const lineText = lines[line - 1] || '';
        if (ROCK_CONTEXT_RE.test(lineText)) {
          findings.BOX_ON_ROCK.push({ callee: base, line });
        }
      }
    }
  });

  return findings;
}

/**
 * 5 类故障注入自证（100% 匿名泛化资产名，零单资产特判）
 */
function runFaultInjectionProof() {
  const results = [];

  // Fault 1: 悬空 (FLOATING)
  const f1Snap = {
    staticBoxes: [],
    props: [{
      id: 'generic/asset_alpha',
      zone: 'synthetic_zone',
      pos: [2.0, 0.25, 3.0],
      box: { x0: 1.7, x1: 2.3, y0: 0.25, y1: 1.05, z0: 2.7, z1: 3.3 },
      deltaCenter: 0.25,
      deltaMinSurf: 0.25,
      deltaMaxSurf: 0.25,
      colliders: [{ x0: 1.7, x1: 2.3, y0: 0.25, y1: 1.05, z0: 2.7, z1: 3.3, solid: true }],
      leakedMeshes: 0,
    }],
  };
  const r1 = zoneAssembly.auditRuntimeSnapshot(f1Snap);
  results.push({
    fault: '1. 悬空 (FLOATING)',
    caught: r1.FLOATING.length === 1,
    detail: `caught=${r1.FLOATING.length} (deltaMaxSurf=+0.25m)`,
  });

  // Fault 2: 穿模 (CLIPPING)
  const f2Snap = {
    staticBoxes: [],
    props: [
      {
        id: 'generic/asset_beta_1', zone: 'synthetic_zone', pos: [0, 0, 0],
        box: { x0: -0.5, x1: 0.5, y0: 0, y1: 1.0, z0: -0.5, z1: 0.5 },
        deltaCenter: 0, deltaMinSurf: 0, deltaMaxSurf: 0,
        colliders: [{ x0: -0.5, x1: 0.5, y0: 0, y1: 1.0, z0: -0.5, z1: 0.5, solid: true }],
        leakedMeshes: 0,
      },
      {
        id: 'generic/asset_beta_2', zone: 'synthetic_zone', pos: [0.3, 0, 0],
        box: { x0: -0.2, x1: 0.8, y0: 0, y1: 1.0, z0: -0.5, z1: 0.5 },
        deltaCenter: 0, deltaMinSurf: 0, deltaMaxSurf: 0,
        colliders: [{ x0: -0.2, x1: 0.8, y0: 0, y1: 1.0, z0: -0.5, z1: 0.5, solid: true }],
        leakedMeshes: 0,
      },
    ],
  };
  const r2 = zoneAssembly.auditRuntimeSnapshot(f2Snap);
  results.push({
    fault: '2. 穿模 (CLIPPING)',
    caught: r2.CLIPPING.length === 1,
    detail: `caught=${r2.CLIPPING.length} (contain=${r2.CLIPPING[0] ? r2.CLIPPING[0].contain : 0})`,
  });

  // Fault 3: 幽灵碰撞盒 (GHOST_BOX: 同尺寸重复 staticBox + propSource 泄漏)
  const f3Snap = {
    staticBoxes: [
      { x0: 4.0, x1: 5.0, y0: 0.0, y1: 1.2, z0: 4.0, z1: 5.0 },
    ],
    props: [{
      id: 'generic/asset_gamma', zone: 'synthetic_zone', pos: [4.5, 0, 4.5],
      box: { x0: 4.0, x1: 5.0, y0: 0.0, y1: 1.2, z0: 4.0, z1: 5.0 },
      deltaCenter: 0, deltaMinSurf: 0, deltaMaxSurf: 0,
      colliders: [{ x0: 4.05, x1: 4.95, y0: 0.0, y1: 1.15, z0: 4.05, z1: 4.95, solid: true }],
      leakedMeshes: 2,
    }],
  };
  const r3 = zoneAssembly.auditRuntimeSnapshot(f3Snap);
  results.push({
    fault: '3. 幽灵碰撞盒 (GHOST_BOX)',
    caught: r3.GHOST_BOX.length === 2,
    detail: `caught=${r3.GHOST_BOX.length} (duplicateStaticBox + leakedPropMesh)`,
  });

  // Fault 4: 遗留原语 (LEGACY_PRIMITIVE)
  const f4Code = `
    function syntheticZone() {
      foliageBuffer(parent, 1.2, 0.0, 3.4);
      sculptedRock(parent, 2.0, 0.0, 1.5, 0.8);
    }
  `;
  const r4 = auditZoneSourceAST(f4Code, 'fault4_legacy');
  results.push({
    fault: '4. 遗留原语 (LEGACY_PRIMITIVE)',
    caught: r4.LEGACY_PRIMITIVE.length === 2,
    detail: `caught=${r4.LEGACY_PRIMITIVE.length} (${r4.LEGACY_PRIMITIVE.map(x => x.callee).join(', ')})`,
  });

  // Fault 5: 方块岩石 (BOX_ON_ROCK)
  const f5Code = `
    function syntheticZone() {
      const boulderMesh = box(world, 0.8, 0.5, 0.7, matStone, 1, 0, 2); // mossy rock
      const rubbleGeo = new THREE.BoxGeometry(0.4, 0.3, 0.4); // classroom rubble stone
    }
  `;
  const r5 = auditZoneSourceAST(f5Code, 'fault5_box_on_rock');
  results.push({
    fault: '5. 方块岩石 (BOX_ON_ROCK)',
    caught: r5.BOX_ON_ROCK.length === 2,
    detail: `caught=${r5.BOX_ON_ROCK.length} (${r5.BOX_ON_ROCK.map(x => x.callee).join(', ')})`,
  });

  // Clean Control Group: 经过 zoneAssembly.placeProp 落位 + 建筑主体墙体 staticBox + 显式半埋豁免 -> 必须 0 误报
  const cleanIdx = zoneAssembly.createClearanceIndex();
  const cleanStatic = [];
  zoneAssembly.registerStaticBox(cleanStatic, { x0: -5, x1: 5, y0: 0, y1: 3.5, z0: -0.2, z1: 0.2 }, { role: 'arch_wall', clearanceIndex: cleanIdx });
  const fakeRoot = {
    name: 'generic/clean_prop',
    position: { x: 0, y: 0, z: 0 },
    rotation: { y: 0 },
    userData: {},
    traverse(fn) { fn(this); },
  };
  const placeRes = zoneAssembly.placeProp(null, fakeRoot, {
    x: 2.0, z: 1.5, halfW: 0.3, halfD: 0.3, height: 0.8,
    groundMode: 'upright_skirt',
    querySurfaceY: () => 0.5,
    clearanceIndex: cleanIdx,
  });
  const cleanSnap = {
    staticBoxes: cleanStatic,
    props: [
      {
        id: 'generic/clean_prop', zone: 'synthetic_zone', pos: [placeRes.x, placeRes.y, placeRes.z],
        box: { x0: 1.7, x1: 2.3, y0: 0.49, y1: 1.29, z0: 1.2, z1: 1.8 },
        deltaCenter: -0.01, deltaMinSurf: -0.01, deltaMaxSurf: -0.01,
        colliders: [{ x0: 1.7, x1: 2.3, y0: 0.49, y1: 1.29, z0: 1.2, z1: 1.8, solid: true }],
        leakedMeshes: 0,
      },
      {
        id: 'generic/clean_ruin_exempt', zone: 'synthetic_zone', pos: [0.0, 0.0, 0.15],
        box: { x0: -0.3, x1: 0.3, y0: -0.25, y1: 0.5, z0: -0.1, z1: 0.4 },
        deltaCenter: -0.25, deltaMinSurf: -0.25, deltaMaxSurf: -0.25,
        hkGroundExempt: { reason: 'half_buried', note: 'intentional ruin' },
        colliders: [{ x0: -0.3, x1: 0.3, y0: -0.25, y1: 0.5, z0: -0.1, z1: 0.4, solid: true }],
        leakedMeshes: 0,
      },
    ],
  };
  const rClean = zoneAssembly.auditRuntimeSnapshot(cleanSnap);
  const cleanTotal = rClean.FLOATING.length + rClean.CLIPPING.length + rClean.GHOST_BOX.length + rClean.SINKING_OR_SLOPE.length;
  results.push({
    fault: '6. 干净对照组 (CLEAN CONTROL: arch_wall + placeProp + half_buried exempt)',
    caught: cleanTotal === 0 && fakeRoot.userData.propSource === 'generic/clean_prop',
    detail: `falsePositives=${cleanTotal}, propSourceStamped=${!!fakeRoot.userData.propSource}`,
  });

  const allPass = results.every(r => r.caught);
  console.log('=== 5-CLASS FAULT INJECTION + CLEAN CONTROL PROOF ===');
  for (const r of results) {
    console.log(`  [${r.caught ? 'PASS' : 'FAIL'}] ${r.fault} -> ${r.detail}`);
  }
  console.log(`Result: ${results.filter(r => r.caught).length}/${results.length} passed (100% asset-agnostic)`);
  if (!allPass) process.exit(1);
}

function runAstAuditAll() {
  console.log('=== ZONE AST ORACLE REPORT (ALL 8 ZONES) ===');
  let totLeg = 0, totBoxRock = 0, totStat = 0, totPriv = 0;
  for (const z of ZONES) {
    const fp = path.join(ROOT, 'zones', z, 'layout.js');
    const res = auditZoneSourceAST(fs.readFileSync(fp, 'utf8'), z);
    totLeg += res.LEGACY_PRIMITIVE.length;
    totBoxRock += res.BOX_ON_ROCK.length;
    totStat += res.MANUAL_STATIC_BOX.length;
    totPriv += res.PRIVATE_PROP_BUILDER.length;
    console.log(
      `  ${z.padEnd(28)} | legacyPrim:${String(res.LEGACY_PRIMITIVE.length).padStart(3)} | boxOnRock:${String(res.BOX_ON_ROCK.length).padStart(2)} | manStaticBox:${String(res.MANUAL_STATIC_BOX.length).padStart(2)} | privDef:${String(res.PRIVATE_PROP_BUILDER.length).padStart(2)}`
    );
  }
  console.log(`  TOTAL                        | legacyPrim:${String(totLeg).padStart(3)} | boxOnRock:${String(totBoxRock).padStart(2)} | manStaticBox:${String(totStat).padStart(2)} | privDef:${String(totPriv).padStart(2)}`);
}

const BASELINE_PATH = path.join(ROOT, 'tools/zone_ast_ratchet_baseline.json');

function collectAstMetrics() {
  const out = {};
  for (const z of ZONES) {
    const fp = path.join(ROOT, 'zones', z, 'layout.js');
    const res = auditZoneSourceAST(fs.readFileSync(fp, 'utf8'), z);
    out[z] = {
      legacyPrim: res.LEGACY_PRIMITIVE.length,
      boxOnRock: res.BOX_ON_ROCK.length,
      manStaticBox: res.MANUAL_STATIC_BOX.length,
      privDef: res.PRIVATE_PROP_BUILDER.length,
    };
  }
  return out;
}

function writeRatchetBaseline() {
  const metrics = collectAstMetrics();
  const payload = {
    policy: {
      exemptPolicy: 'explicit_hkGroundExempt_only_no_per_asset_special_casing',
      collisionBoundary: 'arch_wall_staticBoxes_plus_100pct_HKProps_for_props_and_foliage',
      legacyGate: 'ratchet_down_only_per_zone',
    },
    zones: metrics,
  };
  fs.writeFileSync(BASELINE_PATH, JSON.stringify(payload, null, 2) + '\n');
  console.log(`Wrote AST ratchet baseline -> ${BASELINE_PATH}`);
}

function runRatchetCheck() {
  if (!fs.existsSync(BASELINE_PATH)) {
    console.error(`ERROR: Missing ratchet baseline at ${BASELINE_PATH}`);
    process.exit(1);
  }
  const base = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')).zones || {};
  const cur = collectAstMetrics();
  const violations = [];
  const improvements = [];
  for (const z of ZONES) {
    const b = base[z] || { legacyPrim: 0, boxOnRock: 0, manStaticBox: 0, privDef: 0 };
    const c = cur[z];
    for (const k of ['legacyPrim', 'boxOnRock', 'manStaticBox', 'privDef']) {
      if (c[k] > b[k]) {
        violations.push(`${z}.${k}: ${c[k]} > baseline ${b[k]} (+${c[k] - b[k]} regression!)`);
      } else if (c[k] < b[k]) {
        improvements.push(`${z}.${k}: ${b[k]} -> ${c[k]} (-${b[k] - c[k]})`);
      }
    }
  }
  if (violations.length) {
    console.error('=== AST RATCHET GATE FAILED ===');
    for (const v of violations) console.error('  [FAIL]', v);
    process.exit(1);
  }
  console.log(`[PASS] AST Ratchet Gate OK (0 regressions across ${ZONES.length} zones; ${improvements.length} improvements ready to tighten)`);
  if (improvements.length) {
    for (const imp of improvements) console.log('  [IMPROVED]', imp);
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.includes('--write-baseline')) {
    writeRatchetBaseline();
  }
  if (args.includes('--fault-injection')) {
    runFaultInjectionProof();
  }
  if (args.includes('--ast')) {
    runAstAuditAll();
  }
  if (args.includes('--ratchet')) {
    runRatchetCheck();
  }
  const snapIdx = args.indexOf('--snapshot');
  if (snapIdx !== -1 && args[snapIdx + 1]) {
    const snap = JSON.parse(fs.readFileSync(args[snapIdx + 1], 'utf8'));
    const f = zoneAssembly.auditRuntimeSnapshot(snap);
    console.log('=== RUNTIME SNAPSHOT GEOMETRY ORACLE ===');
    console.log({
      FLOATING: f.FLOATING.length,
      CLIPPING: f.CLIPPING.length,
      GHOST_BOX: f.GHOST_BOX.length,
      LEAKED_PROP_MESH: f.LEAKED_PROP_MESH.length,
      SINKING_OR_SLOPE: f.SINKING_OR_SLOPE.length,
    });
  }
  if (args.length === 0) {
    runFaultInjectionProof();
    runAstAuditAll();
    runRatchetCheck();
  }
}

module.exports = { auditZoneSourceAST, runFaultInjectionProof, runRatchetCheck, collectAstMetrics };
