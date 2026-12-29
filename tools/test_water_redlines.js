#!/usr/bin/env node
/**
 * tools/test_water_redlines.js — Water / Waterfall static redline gate
 * =====================================================================
 * Default mode (full): Wave 1 engine redlines + Z06/Z01/Z02 legacy 2D-sticker /
 * toothpaste-tube clearance checks.
 * `--wave=1`: engine redlines only (for fast Wave 1 iteration before zone waves land).
 *
 * Verifies:
 *   - water_system.js has ZERO fake shallow-edge tokens / emissive lift / radial white fallback
 *   - real scene-depth four-layer shader API + shared uniforms are present
 *   - attachEdgeDistAttr stays a safe no-op compatibility export
 *   - lighting_fx.js reuses the existing opaque depth prepass (no new lights/cameras/RT)
 *   - waterfall_fx.js has exactly two instanced draw calls (curtain + bubble pool),
 *     no legacy 2D ring/torus/plane waterfall geometry, no lights/cameras/RT
 *   - runtime_manifest.py loads waterfall_fx.js right after water_system.js
 *   - scene_helpers.waterSurface forwards opts.rippleEvents to spawnRipple
 */
'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const args = process.argv.slice(2);
const waveArg = args.find((a) => /^--wave(?:=|\s)/.test(a)) || '';
let wave = '';
if (waveArg) {
  const m = waveArg.match(/--wave(?:=|\s)(\d+)/);
  if (m) wave = m[1];
}
const wave1Only = wave === '1';

const failures = [];
const passes = [];
function check(ok, msg) {
  if (ok) passes.push(msg);
  else failures.push(msg);
}
function read(rel) {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\r\n/g, '\n');
}
function exists(rel) {
  return fs.existsSync(path.join(ROOT, rel));
}

// ---------------------------------------------------------------------------
// 1. core/engine/water_system.js — no fake shallow edge, real scene-depth layers
// ---------------------------------------------------------------------------
const wsPath = 'core/engine/water_system.js';
check(exists(wsPath), 'water_system.js exists');
const ws = exists(wsPath) ? read(wsPath) : '';
check(!/\b(uUseEdgeAttr|vEdgeDist|aEdgeDist|uWaterCenter|uWaterRadius)\b/.test(ws),
  'water_system.js: all fake shallow-edge tokens removed (uUseEdgeAttr/vEdgeDist/aEdgeDist/uWaterCenter/uWaterRadius)');
check(!/totalEmissiveRadiance\s*\+=/.test(ws) && !/\bemissive\b/i.test(ws),
  'water_system.js: no shallow/water emissive lift remains');
check(!/setAttribute\(\s*['"]aEdgeDist['"]/.test(ws),
  'water_system.js: no geometry edge-distance attribute authored');
check(/function\s+_attachEdgeDistAttr\s*\([^)]*\)\s*\{\s*return null;/.test(ws) && /attachEdgeDistAttr\s*:\s*_attachEdgeDistAttr/.test(ws),
  'water_system.js: attachEdgeDistAttr stays a safe no-op compatibility export');
for (const sym of [
  'needsSceneDepth', 'syncOpaque', 'spawnRipple', 'setFallField', 'clearFallField', 'getSharedUniforms',
  'createWaterMaterial', 'createWaterSectionMaterial', 'createPolygonWater', 'registerExternalWater',
]) {
  check(new RegExp(`function\\s+${sym}\\s*\\(|\\b${sym}\\s*[=:]`).test(ws), `water_system.js: API symbol '${sym}' present`);
}
check(/needsSceneDepth\s*:\s*needsSceneDepth|needsSceneDepth,/.test(ws) && /spawnRipple\s*:\s*spawnRipple|spawnRipple,/.test(ws),
  'water_system.js: needsSceneDepth/spawnRipple exported on HKWaterSystem');
for (const token of [
  'uSceneDepth', 'uHasSceneDepth', 'uDepthRes', 'uInvProj', 'uInvView', 'uWaterLod', 'uWaterLevelDelta',
  'uNoiseTex', 'uHasNoiseTex', 'uFoamTint', 'uRipples[16]', 'uRippleCount', 'uFallA[8]', 'uFallB[8]',
  'uFallC[8]', 'uFallCount', 'uInterWidth', 'uInterDissolve', 'uSLWaterDepth', 'uSLSpeed', 'uSLAmmount',
  'uSLThickness', 'uDepthValid',
]) {
  check(new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`).test(ws), `water_system.js: uniform '${token}' present`);
}
check(/exp\(-hkWorldDepth\s*\/\s*max\(uWaterDepth/.test(ws),
  'water_system.js: depth layer uses exp(-worldWaterDepth / uWaterDepth)');
check(/hkIntersectionMask/.test(ws) && /hkShoreMask/.test(ws) && /hkSurfFoam/.test(ws),
  'water_system.js: intersection / shoreline / surfaceFoam layers present');
check(/hkDepthAvail\s*>\s*0\.5/.test(ws) && /hkDepthAvail\s*=\s*uHasSceneDepth\s*\*\s*uDepthValid/.test(ws),
  'water_system.js: depth layers gated by uHasSceneDepth * uDepthValid (mirror camera safe)');
check(/DataTexture/.test(ws) && /RepeatWrapping/.test(ws) && /LinearMipmapLinearFilter/.test(ws),
  'water_system.js: 256^2 procedural tileable noise DataTexture setup present');
check(/hkNoiseSample/.test(ws) && /uHasNoiseTex\s*>\s*0\.5/.test(ws),
  'water_system.js: analytic GLSL noise fallback present when DataTexture unavailable');
check(/hkSceneSurfaceY|hkRawDepthToWorld/.test(ws) && /uInvProj/.test(ws) && /uInvView/.test(ws),
  'water_system.js: world-space depth reconstruction via uInvProj/uInvView present');
check(/1e-4/.test(ws) && /_cameraMatchesDepth/.test(ws),
  'water_system.js: camera-matrix depth signature tolerance 1e-4 present');
check(/_fallFields/.test(ws) && /setFallField/.test(ws) && /clearFallField/.test(ws),
  'water_system.js: per-zone fall field store + pack/unpack present');

// ---------------------------------------------------------------------------
// 2. core/engine/lighting_fx.js — reuses existing opaque depth prepass only
// ---------------------------------------------------------------------------
const lfxPath = 'core/engine/lighting_fx.js';
check(exists(lfxPath), 'lighting_fx.js exists');
const lfx = exists(lfxPath) ? read(lfxPath) : '';
check(/waterNeedsDepth/.test(lfx) && /needsSceneDepth\s*\(/.test(lfx),
  'lighting_fx.js: waterNeedsDepth derives from HKWaterSystem.needsSceneDepth(camera)');
check(/const\s+needDepth\s*=\s*hasActiveVol\s*\|\|\s*waterNeedsDepth/.test(lfx),
  'lighting_fx.js: needDepth = hasActiveVol || waterNeedsDepth');
check(/_syncWaterDepth\s*\(/.test(lfx) && /syncOpaque\s*\(/.test(lfx),
  'lighting_fx.js: syncs HKWaterSystem.syncOpaque(depthTex, fullW, fullH, camera) after prepass/skip');
check(/Math\.min\(maxScale,\s*0\.5\)/.test(lfx) && /waterNeedsDepth\s*&&\s*!hasActiveVol/.test(lfx),
  'lighting_fx.js: water-only prepass scale clamped to <= 0.5');
check(/_depthPrepassNeeded\(cam,\s*w,\s*h,\s*prepassScale,\s*waterNeedsDepth\)/.test(lfx),
  'lighting_fx.js: _depthPrepassNeeded receives hasWater=waterNeedsDepth for ~15Hz refresh');
check(/waterNeedsDepth\s*\?\s*null/.test(lfx),
  'lighting_fx.js: full-world camera motion passes null depth to water (no stale ghosting)');
check(/__hkWaterDepthExclude/.test(lfx) && /alphaTest\s*>\s*0/.test(lfx) && /m\.alphaMap/.test(lfx) && /alphaToCoverage/.test(lfx),
  'lighting_fx.js: depth-pass hide predicate excludes cutout/alpha-mapped/alpha-to-coverage materials');
check(/attrs\.aSway\s*\|\|\s*attrs\.aPivot/.test(lfx),
  'lighting_fx.js: depth-pass hide predicate excludes aSway/aPivot wind foliage');
check(/MeshDepthMaterial/.test(lfx) && /_ensureDepthRT/.test(lfx) && /renderWithDepthTruncation/.test(lfx),
  'lighting_fx.js: still reuses existing MeshDepthMaterial/_ensureDepthRT pipeline (no parallel depth RT)');

// ---------------------------------------------------------------------------
// 3. core/engine/waterfall_fx.js — 2 instanced draw calls, no legacy 2D pieces
// ---------------------------------------------------------------------------
const wfPath = 'core/engine/waterfall_fx.js';
check(exists(wfPath), 'waterfall_fx.js exists');
const wf = exists(wfPath) ? read(wfPath) : '';
check(!/\b(RingGeometry|TorusGeometry|PlaneGeometry)\b/.test(wf),
  'waterfall_fx.js: no RingGeometry/TorusGeometry/PlaneGeometry (2D sticker / toothpaste-tube legacy)');
check(!/\b(PointLight|SpotLight|DirectionalLight|AmbientLight|HemisphereLight)\b/.test(wf),
  'waterfall_fx.js: zero added lights');
check(!/\b(PerspectiveCamera|OrthographicCamera|CubeCamera|WebGLRenderTarget|WebGLRenderTargetCube)\b/.test(wf),
  'waterfall_fx.js: zero added cameras / render targets');
check(/MAX_OUTFALLS\s*=\s*16/.test(wf) && /MAX_BUBBLES\s*=\s*512/.test(wf) && /MAX_OBS\s*=\s*8/.test(wf),
  'waterfall_fx.js: MAX_OUTFALLS=16 / MAX_BUBBLES=512 / MAX_OBS=8 constants present');
check(/InstancedMesh/.test(wf) && /IcosahedronGeometry\s*\(\s*1\s*,\s*1\s*\)/.test(wf),
  'waterfall_fx.js: single IcosahedronGeometry(1,1) instanced bubble pool present');
check(/renderOrder\s*=\s*3/.test(wf) && /renderOrder\s*=\s*4/.test(wf),
  'waterfall_fx.js: curtain renderOrder=3 and bubble renderOrder=4');
check(/depthWrite\s*:\s*false/.test(wf) && /depthTest\s*:\s*true/.test(wf),
  'waterfall_fx.js: depthWrite:false + depthTest:true');
check(/window\.HKWaterfallFX|global\.HKWaterfallFX/.test(wf) && /HKRuntime\.waterfallFX/.test(wf),
  'waterfall_fx.js: exports window.HKWaterfallFX + HKRuntime.waterfallFX');
for (const sym of ['createRig', 'addOutfall', 'updateOutfall', 'setWaterLevel', 'addObstacle', 'tick', 'dispose', 'unregisterZone', 'getStats']) {
  check(new RegExp(`\\b${sym}\\b`).test(wf), `waterfall_fx.js: symbol '${sym}' present`);
}
check(/setFallField\s*\(/.test(wf) && /clearFallField/.test(wf),
  'waterfall_fx.js: tick pushes active outfalls/submerged intake into HKWaterSystem.setFallField');
check(/uObsA\[8\]/.test(wf) && /uObsB\[8\]/.test(wf) && /uObsCount/.test(wf),
  'waterfall_fx.js: 8-slot analytic obstacle SDF uniforms present');
check(/uNightK/.test(wf) && /uSunsetK/.test(wf) && /gl_FrontFacing/.test(wf),
  'waterfall_fx.js: day/sunset/night tinting + front/back face split present');
check(/#include <tonemapping_fragment>/.test(wf) && /#include <colorspace_fragment>/.test(wf),
  'waterfall_fx.js: tonemapping_fragment + colorspace_fragment included');
check(/HKQuality/.test(wf) && /onChange/.test(wf),
  'waterfall_fx.js: subscribes to HKQuality tier changes (instance count/uniform only)');
check(/userData\.noBatch\s*=\s*true/.test(wf) && /userData\.noMerge\s*=\s*true/.test(wf) && /frustumCulled\s*=\s*false/.test(wf),
  'waterfall_fx.js: noBatch/noMerge/frustumCulled=false on nodes');

// ---------------------------------------------------------------------------
// 4. runtime manifest + scene_helpers wiring + new tests present
// ---------------------------------------------------------------------------
const manifestPath = 'tools/runtime_manifest.py';
check(exists(manifestPath), 'runtime_manifest.py exists');
const manifest = exists(manifestPath) ? read(manifestPath) : '';
check(/"core\/engine\/water_system\.js",\s*"core\/engine\/waterfall_fx\.js"/.test(manifest),
  'runtime_manifest.py: waterfall_fx.js inserted immediately after water_system.js');

const shPath = 'core/engine/scene_helpers.js';
const sh = exists(shPath) ? read(shPath) : '';
check(/o\.rippleEvents/.test(sh) && /spawnRipple\s*\(/.test(sh),
  'scene_helpers.js: waterSurface opts.rippleEvents forwarded to HKWaterSystem.spawnRipple (nullable safe)');

check(exists('tools/test_water_glsl.js'), 'tools/test_water_glsl.js exists');
check(exists('tools/test_water_redlines.js'), 'tools/test_water_redlines.js exists');

// ---------------------------------------------------------------------------
// 5. Full mode — Z06/Z01/Z02 legacy 2D sticker / toothpaste-tube clearance
// ---------------------------------------------------------------------------
if (!wave1Only) {
  const zoneFiles = [
    ['zones/06_north_river_east_wetland/layout.js', 'Z06'],
    ['zones/01_core_street/layout.js', 'Z01'],
    ['zones/02_east_shops/layout.js', 'Z02'],
  ];
  for (const [rel, tag] of zoneFiles) {
    if (!exists(rel)) {
      check(false, `${tag}: ${rel} missing`);
      continue;
    }
    const src = read(rel);
    const lines = src.split('\n');
    const ringTorus = /new\s+T\.(?:RingGeometry|TorusGeometry)\s*\(/;
    check(!ringTorus.test(src), `${tag}: no 2D ring / torus waterfall sticker constructors`);
    check(!/牙膏/.test(src), `${tag}: no toothpaste-tube placeholder comment`);
    let legacyPatch = 0;
    let legacyTube = 0;
    const fallWord = /(waterfall|fallSheet|waterCurtain|跌水|水幕|瀑布|落水口|toothpaste)/i;
    for (const line of lines) {
      if (!fallWord.test(line)) continue;
      if (/new\s+T\.PlaneGeometry\s*\(/.test(line)) legacyPatch++;
      if (/new\s+T\.CylinderGeometry\s*\(/.test(line)) legacyTube++;
    }
    check(legacyPatch === 0, `${tag}: no 2D plane/ribbon waterfall patch`);
    check(legacyTube === 0, `${tag}: no toothpaste-tube CylinderGeometry waterfall`);
  }
  // Z06 waterfall ownership moved to Z02; no legacy zone06 waterfall owner left behind.
  const z06 = exists('zones/06_north_river_east_wetland/layout.js') ? read('zones/06_north_river_east_wetland/layout.js') : '';
  check(!/zone06[^\n]*(?:waterfall|Waterfall)/.test(z06) && !/(?:waterfall|Waterfall)[^\n]*zone06/.test(z06),
    'Z06: legacy zone06 waterfall owner removed (waterfall now owned by Z02)');
  // Z02 waterfall migrated to engine HKWaterfallFX (2-DrawCall volumetric curtain + dissolve foam pool).
  const z02 = exists('zones/02_east_shops/layout.js') ? read('zones/02_east_shops/layout.js') : '';
  check(/zone02_volumetric_waterfall/.test(z02) && /HKWaterfallFX\.createRig/.test(z02),
    'Z02: volumetric waterfall migrated to HKWaterfallFX.createRig');
  check(!/RingGeometry|TorusGeometry/.test(z02),
    'Z02: no legacy ring/torus waterfall geometry');
}

if (failures.length) {
  console.error(`[WATER_REDLINES] FAIL (${failures.length} error(s)${wave1Only ? ', wave=1' : ', full'}):`);
  for (const f of failures) console.error('  -', f);
  process.exit(1);
}
console.log(`[WATER_REDLINES] PASS (${passes.length} redline checks${wave1Only ? ', wave=1' : ', full mode incl. Z06/Z01/Z02 clearance'})`);
