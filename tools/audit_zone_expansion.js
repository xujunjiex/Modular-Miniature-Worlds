#!/usr/bin/env node
/**
 * tools/audit_zone_expansion.js — Unified Zone Expansion Gate (docs/expansion/README.md)
 * ======================================================================================
 * Encodes mechanically enforceable zone-expansion redlines (E0/E1/E2) and chains all
 * authoritative Stage 5 gates scoped to a single target zone.
 *
 * Usage:
 *   node tools/audit_zone_expansion.js --zone 10_west_dam_river [--static-only]
 *   node tools/audit_zone_expansion.js --self-test
 */
'use strict';

const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');

function getArg(flag, defVal = null) {
  const idx = process.argv.indexOf(flag);
  if (idx < 0 || idx + 1 >= process.argv.length) return defVal;
  return process.argv[idx + 1];
}

function stripCommentsAndLongPayloads(src) {
  // Replace huge single-line JSON/Base64 constants (e.g. Z10_PAYLOAD / BLENDER_PAYLOAD) with placeholders
  let out = src.replace(/(const\s+\w*PAYLOAD\s*=\s*)[^\r\n]{2000,}/g, '$1{}');
  // Strip block comments preserving newlines
  out = out.replace(/\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\r\n]/g, ' '));
  // Strip single-line comments (avoiding URLs like http:// or file://)
  out = out.split(/\r?\n/).map((line) => {
    const idx = line.indexOf('//');
    if (idx < 0) return line;
    const before = line.slice(0, idx);
    if (/https?:$|file:$/.test(before)) return line;
    // Ignore '//' inside simple quotes heuristically if balanced quotes odd before it
    const sq = (before.match(/'/g) || []).length;
    const dq = (before.match(/"/g) || []).length;
    if (sq % 2 === 1 || dq % 2 === 1) return line;
    return before;
  }).join('\n');
  return out;
}

function lineOfOffset(text, offset) {
  let line = 1;
  for (let i = 0; i < offset && i < text.length; i++) {
    if (text.charCodeAt(i) === 10) line++;
  }
  return line;
}

function auditZoneExpansionStatic(zoneId, layoutSrc, opts = {}) {
  const errors = [];
  const warnings = [];
  const checkFiles = opts.checkFiles !== false;
  const zoneDir = path.join(ROOT, 'zones', zoneId);

  // E0: Required directory & JSON contract files
  if (checkFiles) {
    const required = [
      'zone.meta.json',
      'assets.manifest.json',
      'layout.js',
      path.join('design', 'seam_profile.json'),
      path.join('design', 'blueprint.json'),
    ];
    for (const rel of required) {
      const full = path.join(zoneDir, rel);
      if (!fs.existsSync(full)) {
        errors.push({ rule: 'E0_MISSING_FILE', msg: `Missing required file zones/${zoneId}/${rel.replace(/\\/g, '/')}` });
      } else if (rel.endsWith('.json')) {
        try {
          JSON.parse(fs.readFileSync(full, 'utf8'));
        } catch (e) {
          errors.push({ rule: 'E0_INVALID_JSON', msg: `Invalid JSON in zones/${zoneId}/${rel.replace(/\\/g, '/')}: ${e.message}` });
        }
      }
    }
  }

  const clean = stripCommentsAndLongPayloads(layoutSrc);

  // E0: Strict IIFE isolation
  const hasIIFE = /\(\s*(?:\(\s*\)\s*=>|function\s*\()/.test(clean) && /['"]use strict['"]/.test(clean);
  if (!hasIIFE) {
    errors.push({
      rule: 'E0_NOT_STRICT_IIFE',
      msg: 'zones/<zone>/layout.js must be wrapped in a strict-mode IIFE (() => { "use strict"; ... })() per docs/expansion/README.md.',
    });
  }

  // E1: Zone lighting redlines (prevents bare lights, hand-rolled additive halo balloons, fake cone shafts)
  const bareLightRe = /\bnew\s+(?:T|THREE|TT)\.(PointLight|SpotLight|RectAreaLight)\s*\(/g;
  let m;
  while ((m = bareLightRe.exec(clean)) !== null) {
    errors.push({
      rule: 'E1_BARE_LIGHT',
      line: lineOfOffset(clean, m.index),
      msg: `Forbidden \`new ${m[0].trim()}\` in zone layout -> use \`HKLightingFX.registerEmitter()\` or \`HKProps.build*\` (docs/expansion/03_LIGHTING_AND_PROPS_BINDING.md).`,
    });
  }

  const spriteRe = /\bnew\s+(?:T|THREE|TT)\.Sprite\s*\(/g;
  while ((m = spriteRe.exec(clean)) !== null) {
    errors.push({
      rule: 'E1_HANDROLLED_SPRITE_HALO',
      line: lineOfOffset(clean, m.index),
      msg: 'Forbidden hand-rolled `new T.Sprite(...)` in zone layout -> use `HKProps.buildBridgeBeacon` (tight pure-white dome halo) or `HKLightingFX.registerEmitter()` (docs/expansion/03_LIGHTING_AND_PROPS_BINDING.md).',
    });
  }

  const spriteMatAddRe = /\bnew\s+(?:T|THREE|TT)\.SpriteMaterial\s*\([\s\S]{0,260}?AdditiveBlending/g;
  while ((m = spriteMatAddRe.exec(clean)) !== null) {
    errors.push({
      rule: 'E1_ADDITIVE_SPRITE_MAT',
      line: lineOfOffset(clean, m.index),
      msg: 'Forbidden additive `SpriteMaterial` halo in zone layout -> reuse `HKProps.buildBridgeBeacon` and tighten its internal sprite instead.',
    });
  }

  if (/\bConeGeometry\b/.test(clean) && /\bAdditiveBlending\b/.test(clean)) {
    errors.push({
      rule: 'E1_FAKE_LIGHT_CONE',
      msg: 'Forbidden `ConeGeometry` + `AdditiveBlending` fake light shaft -> use `HKLightingFX.addVolumetricZone()` or `HKLightingFX.addCanopyShafts()`.',
    });
  }

  // Warn if WorldState.nightK is read directly without HKWeatherUniforms.uNightMix anywhere in the file
  if (/\bWorldState\.nightK\b/.test(clean) && !/\bHKWeatherUniforms\.uNightMix\b/.test(clean)) {
    warnings.push({
      rule: 'E1_NIGHTK_SOURCE',
      msg: 'Reads `WorldState.nightK` without `HKWeatherUniforms.uNightMix` -> prefer `window.HKWeatherUniforms.uNightMix.value` (SSOT night factor).',
    });
  }

  // E2: Prop lifecycle adoption whenever HKProps.build* is used
  const hasHKPropsBuild = /\bHKProps\.build[A-Z]\w*\s*\(/.test(clean);
  if (hasHKPropsBuild) {
    const hasAdopt = /\bplaceProp\s*\(/.test(clean) || /\blifecycle\.registerProp\s*\(/.test(clean);
    if (!hasAdopt) {
      errors.push({
        rule: 'E2_UNADOPTED_HKPROPS',
        msg: 'Calls `HKProps.build*` without adopting via `HKRuntime.zoneAssembly.placeProp` / `HKRuntime.lifecycle.registerProp` -> add a `zoneAdopt(parent, built)` helper (docs/expansion/03_LIGHTING_AND_PROPS_BINDING.md).',
      });
    }
  }

  return { errors, warnings };
}

function runSelfTest() {
  let failures = 0;
  const assertCase = (name, cond, detail) => {
    if (cond) console.log(`  [PASS] ${name}`);
    else { console.error(`  [FAIL] ${name}: ${detail}`); failures++; }
  };

  const badLighting = `(() => {
    'use strict';
    const l = new T.PointLight(0xffaa44, 2, 6, 2);
    const sm = new T.SpriteMaterial({ transparent: true, blending: T.AdditiveBlending });
    const sp = new T.Sprite(sm);
    const g = new T.ConeGeometry(1, 3);
    const bm = new T.MeshBasicMaterial({ blending: T.AdditiveBlending });
    HKProps.buildBridgeBeacon(scene, { x: 0, y: 0, z: 0 });
  })();`;
  const rBad = auditZoneExpansionStatic('__selftest_bad', badLighting, { checkFiles: false });
  const rules = new Set(rBad.errors.map((e) => e.rule));
  assertCase('Catches E1_BARE_LIGHT', rules.has('E1_BARE_LIGHT'), [...rules].join(','));
  assertCase('Catches E1_HANDROLLED_SPRITE_HALO', rules.has('E1_HANDROLLED_SPRITE_HALO'), [...rules].join(','));
  assertCase('Catches E1_ADDITIVE_SPRITE_MAT', rules.has('E1_ADDITIVE_SPRITE_MAT'), [...rules].join(','));
  assertCase('Catches E1_FAKE_LIGHT_CONE', rules.has('E1_FAKE_LIGHT_CONE'), [...rules].join(','));
  assertCase('Catches E2_UNADOPTED_HKPROPS', rules.has('E2_UNADOPTED_HKPROPS'), [...rules].join(','));

  const goodZone = `(() => {
    'use strict';
    function adopt(parent, built) {
      window.HKRuntime.zoneAssembly.placeProp(parent, built.root, { propSource: 'x' });
      window.HKRuntime.lifecycle.registerProp(built.root, { propSource: 'x' });
      return built;
    }
    adopt(scene, HKProps.buildBridgeBeacon(scene, { variant: 'railTruss', x: 0, y: 0, z: 0 }));
    if (window.HKLightingFX) window.HKLightingFX.registerEmitter(scene, 'fixture_warm', { pos: [0, 2, 0] });
    // Commented out bad code must be ignored: new T.PointLight(0,0,0) new T.Sprite(m)
  })();`;
  const rGood = auditZoneExpansionStatic('__selftest_good', goodZone, { checkFiles: false });
  assertCase('Clean compliant zone has 0 errors', rGood.errors.length === 0, JSON.stringify(rGood.errors));

  const badNoIIFE = `const x = 1;`;
  const rNoIIFE = auditZoneExpansionStatic('__selftest_noiife', badNoIIFE, { checkFiles: false });
  assertCase('Catches E0_NOT_STRICT_IIFE', rNoIIFE.errors.some((e) => e.rule === 'E0_NOT_STRICT_IIFE'), JSON.stringify(rNoIIFE.errors));

  if (failures > 0) {
    console.error(`[SELF-TEST] FAILED (${failures} assertion(s))`);
    process.exit(1);
  }
  console.log('[SELF-TEST] PASS (all 7 assertions verified)');
}

function runCmd(cmd, args) {
  return spawnSync(cmd, args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
}

function runFullZoneAudit(zoneId, staticOnly) {
  const layoutPath = path.join(ROOT, 'zones', zoneId, 'layout.js');
  if (!fs.existsSync(layoutPath)) {
    console.error(`[FAIL] Zone layout not found: ${layoutPath}`);
    process.exit(1);
  }
  console.log(`\n=== Zone Expansion Gate: ${zoneId} (${staticOnly ? 'static' : 'full'}) ===`);
  const src = fs.readFileSync(layoutPath, 'utf8');
  const { errors, warnings } = auditZoneExpansionStatic(zoneId, src, { checkFiles: true });
  for (const w of warnings) console.log(`  [WARN] ${w.rule}: ${w.msg}`);
  for (const e of errors) console.error(`  [FAIL] ${e.rule}${e.line ? ` (L${e.line})` : ''}: ${e.msg}`);
  let failed = errors.length > 0;
  if (!failed) console.log('  [PASS] E0/E1/E2 expansion contract checks (0 violations)');

  if (!staticOnly) {
    // 1. JS syntax
    const g1 = runCmd('node', ['--check', `zones/${zoneId}/layout.js`]);
    if (g1.status === 0) console.log('  [PASS] node --check');
    else { console.error('  [FAIL] node --check\n' + (g1.stderr || g1.stdout)); failed = true; }

    // 2. Terrain quality (R1-R8)
    const g2 = runCmd('node', ['tools/audit_terrain_quality.js', '--zone', zoneId, '--strict-refs']);
    if (g2.status === 0) console.log('  [PASS] audit_terrain_quality.js --strict-refs');
    else { console.error('  [FAIL] audit_terrain_quality.js\n' + (g2.stderr || g2.stdout).trim()); failed = true; }

    // 3. Lighting consistency (scoped to target zone so unrelated legacy zones do not mask/block)
    const g3 = runCmd('node', ['tools/audit_lighting_consistency.js']);
    const lOut = (g3.stdout || '') + '\n' + (g3.stderr || '');
    const zoneLines = lOut.split(/\r?\n/).filter((l) => l.includes(`[${zoneId}]`));
    if (zoneLines.length === 0 && !/\[Gate L1\][^\n]*:\s*[1-9]/.test(lOut)) {
      console.log(`  [PASS] audit_lighting_consistency.js (0 violations for ${zoneId})`);
    } else if (zoneLines.length > 0) {
      console.error(`  [FAIL] audit_lighting_consistency.js violations for ${zoneId}:\n  ` + zoneLines.join('\n  '));
      failed = true;
    } else {
      console.error('  [FAIL] audit_lighting_consistency.js reported Gate L1 violation:\n' + lOut.trim());
      failed = true;
    }

    // 4. GLSL shaders
    const g4 = runCmd('node', ['tools/test_glsl_shaders.js']);
    if (g4.status === 0) console.log('  [PASS] test_glsl_shaders.js');
    else { console.error('  [FAIL] test_glsl_shaders.js\n' + (g4.stderr || g4.stdout).trim()); failed = true; }

    // 5. Continuous time & lighting runtime
    const g5 = runCmd('node', ['tools/test_time_lighting_runtime.js']);
    if (g5.status === 0) console.log('  [PASS] test_time_lighting_runtime.js');
    else { console.error('  [FAIL] test_time_lighting_runtime.js\n' + (g5.stderr || g5.stdout).trim()); failed = true; }

    // 6. propPacks coverage
    const g6 = runCmd('python', ['tools/audit_map_props.py', '--check-packs']);
    const pOut = (g6.stdout || '') + '\n' + (g6.stderr || '');
    const pLine = pOut.split(/\r?\n/).find((l) => l.includes(`[CHECK_PACKS] ${zoneId}:`));
    if (g6.status === 0 && pLine && pLine.includes(' OK')) {
      console.log(`  [PASS] audit_map_props.py (${pLine.trim()})`);
    } else {
      console.error(`  [FAIL] audit_map_props.py for ${zoneId}: ${pLine || pOut.trim()}`);
      failed = true;
    }
  }

  if (failed) {
    console.error(`\n[RESULT] FAILED zone expansion gate for ${zoneId}`);
    process.exit(1);
  }
  console.log(`\n[RESULT] PASS — ${zoneId} meets docs/expansion/ contracts`);
}

if (process.argv.includes('--self-test')) {
  runSelfTest();
} else {
  const zoneId = getArg('--zone', '');
  if (!zoneId) {
    console.error('Usage: node tools/audit_zone_expansion.js --zone <NN_zone_id> [--static-only] | --self-test');
    process.exit(2);
  }
  runFullZoneAudit(zoneId, process.argv.includes('--static-only'));
}
