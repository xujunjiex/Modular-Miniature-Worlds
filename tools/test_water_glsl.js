#!/usr/bin/env node
/**
 * tools/test_water_glsl.js — Water Kernel + HKWaterfallFX GLSL / API regression gate
 * =================================================================================
 * Loads the real core/engine/water_system.js and core/engine/waterfall_fx.js inside the shared
 * Node Three.js sandbox (tools/hk_node_sandbox.js), patches water_system onBeforeCompile onto
 * THREE.ShaderLib.physical, and validates:
 *   1. Low / Medium / High and with / without scene depth shader builds
 *   2. zero duplicate uniform/attribute/varying declarations, balanced braces/parens,
 *      matching user-function arities, no undeclared custom uniforms/varyings
 *   3. both HKWaterfallFX draw-call shaders (curtain + bubble pool) compile cleanly and bind
 *      every declared custom uniform, with tonemapping + colorspace includes
 *   4. needsSceneDepth() is false in an empty scene, depth camera signature rejects mirror
 *      cameras, and ripples / fall fields / no-op attachEdgeDistAttr behave correctly
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox } = require('./hk_node_sandbox');
const { validateGLSLStage } = require('./test_glsl_shaders');

const ROOT = path.resolve(__dirname, '..');

function stripComments(src) {
  return String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function collectPrefixed(code, _prefix) {
  // Custom engine uniforms are `u` + UpperCamelCase; ignores locals like `uv`, `uvNear`, `u`.
  const re = /\bu[A-Z]\w*/g;
  const out = [];
  let m;
  while ((m = re.exec(code)) !== null) out.push(m[0]);
  return out;
}

function validateIdentifiers(label, stage, patchedSource, baseSource, shaderUniforms, stageRes) {
  const errs = [];
  const code = stripComments(patchedSource);
  const baseIds = new Set(collectPrefixed(stripComments(baseSource), 'u'));
  const declared = new Set(stageRes.uniforms.keys());
  const bound = new Set(Object.keys(shaderUniforms || {}));
  const used = collectPrefixed(code, 'u');
  const reported = new Set();
  for (const id of used) {
    if (baseIds.has(id) || declared.has(id) || bound.has(id)) continue;
    if (reported.has(id)) continue;
    reported.add(id);
    errs.push(`${label} [${stage}]: undeclared/uniform-not-bound identifier '${id}'`);
  }
  return errs;
}

function makeShaderTemplate(THREE, baseLib) {
  const lib = baseLib || (THREE.ShaderLib && (THREE.ShaderLib.physical || THREE.ShaderLib.standard));
  if (!lib) throw new Error('THREE.ShaderLib.physical/standard missing');
  return {
    vertexShader: lib.vertexShader,
    fragmentShader: lib.fragmentShader,
    uniforms: Object.assign({}, lib.uniforms),
  };
}

function checkPatchedMaterial(label, mat, THREE, failures, extraChecks) {
  const baseLib = THREE.ShaderLib && (THREE.ShaderLib.physical || THREE.ShaderLib.standard);
  const shader = makeShaderTemplate(THREE, baseLib);
  try {
    mat.onBeforeCompile(shader, null);
  } catch (e) {
    failures.push(`${label}: onBeforeCompile threw ${e && e.message ? e.message : String(e)}`);
    return null;
  }
  const vRes = validateGLSLStage('vertex', shader.vertexShader, label);
  const fRes = validateGLSLStage('fragment', shader.fragmentShader, label);
  failures.push(...vRes.errs, ...fRes.errs);

  for (const [name] of vRes.uniforms) {
    if (!shader.uniforms[name]) failures.push(`${label} [vertex]: uniform '${name}' declared but not bound in shader.uniforms`);
  }
  for (const [name] of fRes.uniforms) {
    if (!shader.uniforms[name]) failures.push(`${label} [fragment]: uniform '${name}' declared but not bound in shader.uniforms`);
  }
  for (const [name] of fRes.varyings) {
    if (!vRes.varyings.has(name)) failures.push(`${label} [link]: fragment varying '${name}' missing from vertex shader`);
  }
  failures.push(...validateIdentifiers(label, 'vertex', shader.vertexShader, baseLib.vertexShader, shader.uniforms, vRes));
  failures.push(...validateIdentifiers(label, 'fragment', shader.fragmentShader, baseLib.fragmentShader, shader.uniforms, fRes));

  if (extraChecks) extraChecks(shader, label, failures);
  return shader;
}

function checkWaterfallMaterial(label, mat, failures) {
  if (!mat || typeof mat.vertexShader !== 'string' || typeof mat.fragmentShader !== 'string') {
    failures.push(`${label}: missing ShaderMaterial source`);
    return;
  }
  const vRes = validateGLSLStage('vertex', mat.vertexShader, label);
  const fRes = validateGLSLStage('fragment', mat.fragmentShader, label);
  failures.push(...vRes.errs, ...fRes.errs);
  const builtins = new Set(['projectionMatrix', 'modelViewMatrix', 'modelMatrix', 'viewMatrix', 'normalMatrix', 'cameraPosition', 'isOrthographic']);
  for (const [name] of vRes.uniforms) {
    if (!mat.uniforms[name] && !builtins.has(name)) failures.push(`${label} [vertex]: uniform '${name}' not in material.uniforms`);
  }
  for (const [name] of fRes.uniforms) {
    if (!mat.uniforms[name] && !builtins.has(name)) failures.push(`${label} [fragment]: uniform '${name}' not in material.uniforms`);
  }
  for (const [name] of fRes.varyings) {
    if (!vRes.varyings.has(name)) failures.push(`${label} [link]: fragment varying '${name}' missing from vertex shader`);
  }
  if (!mat.fragmentShader.includes('#include <tonemapping_fragment>')) failures.push(`${label}: missing tonemapping_fragment include`);
  if (!mat.fragmentShader.includes('#include <colorspace_fragment>')) failures.push(`${label}: missing colorspace_fragment include`);
  // Enforce WebGL2 16-attribute ceiling (InstancedMesh reserves 4 slots for instanceMatrix + up to 3 for built-in pos/normal/uv).
  const codeV = stripComments(mat.vertexShader);
  const attrRe = /\battribute\s+(?:float|int|vec2|vec3|vec4|mat2|mat3|mat4)\s+(\w+)/g;
  let customSlots = 0;
  let am;
  while ((am = attrRe.exec(codeV)) !== null) customSlots += 1;
  const builtinSlots = label.includes('bubble') ? 3 : 1; // bubble uses position+normal+uv; curtain uses position (plus custom aCross)
  const totalSlots = 4 + builtinSlots + customSlots;
  if (totalSlots > 14) {
    failures.push(`${label} [vertex]: attribute slot count ${totalSlots} exceeds safe WebGL2 cap 14 (custom=${customSlots}, builtin=${builtinSlots}, instanceMatrix=4)`);
  }
}

function run() {
  const failures = [];
  const notes = [];
  const sb = createHKThreeSandbox({ rootDir: ROOT });
  const THREE = sb.DioramaThree.THREE;

  function load(rel) {
    vm.runInContext(fs.readFileSync(path.join(ROOT, rel), 'utf8'), sb, { filename: rel });
  }
  load('core/engine/water_system.js');
  load('core/engine/waterfall_fx.js');

  const W = sb.window.HKWaterSystem;
  const WF = sb.window.HKWaterfallFX;
  if (!W) { failures.push('HKWaterSystem did not load'); }
  if (!WF) { failures.push('HKWaterfallFX did not load'); }
  if (!W || !WF) return finish(failures, notes);

  for (const fn of ['needsSceneDepth', 'syncOpaque', 'spawnRipple', 'setFallField', 'clearFallField', 'getSharedUniforms', 'attachEdgeDistAttr', 'createWaterMaterial', 'createWaterSectionMaterial', 'createPolygonWater']) {
    if (typeof W[fn] !== 'function') failures.push(`HKWaterSystem.${fn} missing`);
  }

  // Empty scene: no visible water -> must not trigger a depth prepass.
  if (W.needsSceneDepth() !== false) failures.push('needsSceneDepth() must be false before any water mesh exists');

  const shared = W.getSharedUniforms();
  for (const key of ['uSceneDepth', 'uHasSceneDepth', 'uDepthRes', 'uInvProj', 'uInvView', 'uWaterLod', 'uWaterLevelDelta', 'uNoiseTex', 'uHasNoiseTex', 'uFoamTint', 'uRipples', 'uRippleCount', 'uFallA', 'uFallB', 'uFallC', 'uFallCount']) {
    if (!shared[key]) failures.push(`shared uniform ${key} missing`);
  }
  if (shared.uRipples && shared.uRipples.value.length !== 16) failures.push('uRipples must have 16 slots');
  if (shared.uFallA && shared.uFallA.value.length !== 8) failures.push('uFallA must have 8 slots');
  if (shared.uNoiseTex && shared.uNoiseTex.value && W.getSharedUniforms().uHasNoiseTex.value !== 1) {
    failures.push('uHasNoiseTex must be 1 when procedural DataTexture exists');
  }
  if (shared.uNoiseTex && shared.uNoiseTex.value) {
    const tex = shared.uNoiseTex.value;
    if (tex.isDataTexture !== true) failures.push('uNoiseTex is not a DataTexture');
    if (tex.image && (tex.image.width !== 256 || tex.image.height !== 256)) failures.push('noise DataTexture must be 256x256');
    if (tex.wrapS !== THREE.RepeatWrapping || tex.wrapT !== THREE.RepeatWrapping) failures.push('noise DataTexture must use RepeatWrapping');
  } else {
    notes.push('DataTexture unavailable: GLSL analytic noise fallback active');
  }

  // Material + shader validation across Low / Medium / High and with / without scene depth.
  const mat = W.createWaterMaterial('river', { waterDepth: 0.9, interWidth: 0.45, interDissolve: 1.88 });
  if (!mat) {
    failures.push('createWaterMaterial returned null');
    return finish(failures, notes);
  }
  if (mat.customProgramCacheKey() !== 'hk_water_pbr_v3') failures.push('water customProgramCacheKey must stay single/shared (hk_water_pbr_v3)');

  const lods = [0, 1, 2];
  const withDepth = [false, true];
  for (const lod of lods) {
    for (const depth of withDepth) {
      const label = `WaterMaterial[lod=${lod},depth=${depth ? 1 : 0}]`;
      shared.uWaterLod.value = lod;
      shared.uHasSceneDepth.value = depth ? 1 : 0;
      const u = mat.userData.waterUniforms;
      u.uDepthValid.value = depth ? 1 : 0;
      u.uWaterDepth.value = 0.9;
      checkPatchedMaterial(label, mat, THREE, failures, (shader, lab, errs) => {
        const all = shader.vertexShader + '\n' + shader.fragmentShader;
        if (/uUseEdgeAttr|vEdgeDist|aEdgeDist|uWaterCenter|uWaterRadius/.test(all)) {
          errs.push(`${lab}: legacy fake shallow-edge token found in shader`);
        }
        if (!shader.fragmentShader.includes('#include <color_fragment>')) errs.push(`${lab}: missing color_fragment`);
        if (!shader.fragmentShader.includes('#include <normal_fragment_maps>')) errs.push(`${lab}: missing normal_fragment_maps`);
        if (!shader.fragmentShader.includes('#include <opaque_fragment>')) errs.push(`${lab}: missing opaque_fragment`);
        if (!shader.fragmentShader.includes('uRipples') || !shader.fragmentShader.includes('uFallA')) errs.push(`${lab}: ripple/fall layers missing`);
        if (!shader.fragmentShader.includes('uSceneDepth') || !shader.fragmentShader.includes('uInvProj')) errs.push(`${lab}: scene-depth layers missing`);
      });
    }
  }
  shared.uWaterLod.value = 1;

  // attachEdgeDistAttr must remain a safe no-op compatibility export.
  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  try {
    const ret = W.attachEdgeDistAttr(THREE, boxGeo, () => 0.5);
    if (boxGeo.attributes.aEdgeDist) failures.push('attachEdgeDistAttr must not author an edge-distance attribute');
    if (ret !== null && ret !== undefined) notes.push('attachEdgeDistAttr returned a value (harmless)');
  } catch (e) {
    failures.push(`attachEdgeDistAttr threw: ${e && e.message}`);
  }

  // Polygon water visibility + scene depth camera signature (main camera valid, mirror invalid).
  const scene = new THREE.Scene();
  const pts = [[-2, -2], [2, -2], [2, 2], [-2, 2]];
  const waterMesh = W.createPolygonWater(pts, -0.25, 'river', { parent: scene, waterDepth: 0.9 });
  if (!waterMesh) failures.push('createPolygonWater returned null');
  if (W.needsSceneDepth() !== true) failures.push('needsSceneDepth() must be true when visible water exists in scene');
  if (waterMesh) {
    waterMesh.visible = false;
    if (W.needsSceneDepth() !== false) failures.push('needsSceneDepth() must ignore hidden water');
    waterMesh.visible = true;
  }

  const cam = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 120);
  cam.position.set(0, 4, 6);
  cam.lookAt(0, 0, 0);
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld(true);
  const depthTex = new THREE.DepthTexture(32, 32);
  W.syncOpaque(depthTex, 1280, 720, cam);
  if (shared.uHasSceneDepth.value !== 1) failures.push('syncOpaque(depthTex) did not set uHasSceneDepth=1');
  if (Math.abs(shared.uDepthRes.value.x - 1280) > 0.5 || Math.abs(shared.uDepthRes.value.y - 720) > 0.5) {
    failures.push('syncOpaque did not publish full drawing-buffer uDepthRes');
  }
  if (!shared.uInvProj.value || !shared.uInvView.value || shared.uInvProj.value.elements.some((v) => !Number.isFinite(v))) {
    failures.push('syncOpaque did not compute finite inverse projection/view matrices');
  }
  if (waterMesh && mat.onBeforeRender) {
    mat.onBeforeRender(null, scene, cam, waterMesh.geometry, waterMesh, null);
    if (mat.userData.waterUniforms.uDepthValid.value !== 1) failures.push('main camera must validate depth signature (uDepthValid=1)');
    const mirror = cam.clone();
    mirror.position.x += 2.0;
    mirror.updateMatrixWorld(true);
    mat.onBeforeRender(null, scene, mirror, waterMesh.geometry, waterMesh, null);
    if (mat.userData.waterUniforms.uDepthValid.value !== 0) failures.push('mirror camera must invalidate depth signature (uDepthValid=0)');
    // Ensure no fake edge fallback even when depth is unavailable.
    W.syncOpaque(null, 1, 1, cam);
    if (shared.uHasSceneDepth.value !== 0) failures.push('syncOpaque(null) must clear uHasSceneDepth');
  }

  // Ripple pool + fall field packing.
  W.spawnRipple(1.25, -2.5, 0.8);
  const r0 = shared.uRipples.value[0];
  if (Math.abs(r0.x - 1.25) > 1e-4 || Math.abs(r0.y + 2.5) > 1e-4 || Math.abs(r0.w - 0.8) > 1e-4) {
    failures.push('spawnRipple did not populate slot 0 as (x,z,startTime,strength)');
  }
  W.spawnRipple(2.5, 1.5, 0.6);
  if (Math.abs(shared.uRipples.value[0].x - 2.5) > 1e-4 || Math.abs(shared.uRipples.value[1].x - 1.25) > 1e-4) {
    failures.push('spawnRipple ring/shift ordering is wrong');
  }
  W.setFallField('unit_test_zone', [{
    x: 1, z: 2, radius: 0.4, signedStrength: -0.7, dirX: 0, dirZ: 1,
    wakeLen: 1.5, foamAmount: 0.9, waterY: -0.2, foamStart: 0.1, seed: 3, kind: 1,
  }]);
  if (Math.abs(shared.uFallA.value[0].w + 0.7) > 1e-4) failures.push('setFallField did not pack signedStrength');
  if (Math.abs(shared.uFallB.value[0].z - 1.5) > 1e-4) failures.push('setFallField did not pack wakeLen');
  if (shared.uFallCount.value < 1) failures.push('uFallCount did not activate after setFallField');
  W.clearFallField('unit_test_zone');
  if (shared.uFallCount.value !== 0 || shared.uFallA.value[0].w !== 0) failures.push('clearFallField did not reset fall field uniforms');

  // LOD-limited counts after dynamic sync.
  shared.uWaterLod.value = 0;
  if (mat.onBeforeRender) mat.onBeforeRender(null, scene, cam, waterMesh.geometry, waterMesh, null);
  if (shared.uRippleCount.value !== 4) failures.push('Low tier must cap uRippleCount at 4');
  shared.uWaterLod.value = 2;
  if (mat.onBeforeRender) mat.onBeforeRender(null, scene, cam, waterMesh.geometry, waterMesh, null);
  if (shared.uRippleCount.value !== 16) failures.push('High tier must cap uRippleCount at 16');
  shared.uWaterLod.value = 1;

  // Waterfall FX: two draw calls (instanced curtain + instanced bubble pool), shaders valid.
  const wfScene = new THREE.Scene();
  const rig = WF.createRig({ zoneId: 'glsl_gate_zone', scene: wfScene, parent: wfScene });
  if (!rig) {
    failures.push('HKWaterfallFX.createRig returned null');
  } else {
    for (const fn of ['addOutfall', 'updateOutfall', 'setWaterLevel', 'addObstacle', 'tick', 'dispose']) {
      if (typeof rig[fn] !== 'function') failures.push(`waterfall rig missing ${fn}()`);
    }
    const oid = rig.addOutfall({
      id: 'spout', lip: [0, 2, 0], dir: [1, 0, 0], exitSpeed: 2.0, width: 1.0,
      thickness: 0.2, waterY: 0, flow: 0.85, type: 0, state: 1, seed: 5,
    });
    if (!oid) failures.push('rig.addOutfall returned null');
    if (rig.updateOutfall('spout', { waterY: -0.05 }) !== true) failures.push('rig.updateOutfall failed');
    if (rig.setWaterLevel('spout', 0, 0.9, 'pouring') !== true) failures.push('rig.setWaterLevel failed');
    if (rig.addObstacle({ id: 'rock', x: 1, z: 0, radius: 0.4, yMin: -1, yMax: 3 }) < 0) failures.push('rig.addObstacle failed');
    rig.tick(0.0);
    rig.tick(0.1);
    rig.tick(0.5);
    rig.tick(1.0);
    const st = rig.getStats();
    if (!st || st.outfalls < 1) failures.push('waterfall getStats reports no active outfall after tick');
    if (!st || st.bubbles <= 0) failures.push('waterfall bubble pool spawned no bubbles after tick');
    if (st && st.drawCalls !== 2) failures.push(`waterfall rig must use exactly 2 draw calls (got ${st.drawCalls})`);
    if (shared.uFallCount.value < 1) failures.push('waterfall tick did not push fall field to HKWaterSystem');
    if (!(shared.uFallA.value[0].w > 0)) failures.push('pouring outfall must push positive signedStrength');

    const wfMats = [];
    wfScene.traverse((obj) => {
      if (obj && obj.isInstancedMesh && obj.material && obj.material.isShaderMaterial) {
        wfMats.push({ mesh: obj, mat: obj.material });
      }
    });
    if (wfMats.length !== 2) failures.push(`waterfall rig must contain 2 instanced ShaderMaterial meshes (got ${wfMats.length})`);
    for (const item of wfMats) {
      if (item.mesh.frustumCulled !== false) failures.push(`${item.mesh.name}: frustumCulled must be false`);
      if (!item.mesh.userData.noBatch || !item.mesh.userData.noMerge) failures.push(`${item.mesh.name}: must set noBatch/noMerge`);
      checkWaterfallMaterial(`HKWaterfallFX:${item.mesh.name}`, item.mat, failures);
    }
    if (WF.getStats().drawCalls !== 2) failures.push(`HKWaterfallFX.getStats drawCalls must be 2 (got ${WF.getStats().drawCalls})`);
    if ((WF.getStats().maxOutfalls || 0) < 16) failures.push('HKWaterfallFX must expose MAX_OUTFALLS = 16');

    // Submerged pipe intake must push a negative signed strength.
    WF.unregisterZone('glsl_gate_zone');
    const rig2 = WF.createRig({ zoneId: 'glsl_gate_zone', scene: wfScene, parent: wfScene });
    rig2.addOutfall({ id: 'intake', lip: [2, -0.2, 0], dir: [0, 0, 1], exitSpeed: 1.2, width: 0.8, thickness: 0.2, waterY: 0, flow: 0.7, type: 'pipe', state: 'submerged', seed: 9 });
    rig2.tick(2.0);
    rig2.tick(2.2);
    if (!(shared.uFallA.value[0].w < 0)) failures.push('submerged pipe intake must push negative signedStrength (inward vortex)');
    WF.unregisterZone('glsl_gate_zone');
    if (shared.uFallCount.value !== 0) failures.push('unregisterZone must clear the waterfall fall field');
  }

  return finish(failures, notes);
}

function finish(failures, notes) {
  if (failures.length) {
    console.error(`[WATER_GLSL_GATE] FAIL (${failures.length} error(s)):`);
    for (const f of failures) console.error('  -', f);
    return { ok: false, failures, notes };
  }
  console.log(`[WATER_GLSL_GATE] PASS (water Low/Med/High x depth on/off + HKWaterfallFX curtain/bubble shaders verified; 0 duplicate decls, 0 arity mismatches, 0 unbound uniforms/varyings)`);
  for (const n of notes) console.log('  note:', n);
  return { ok: true, failures, notes };
}

if (require.main === module) {
  let res;
  try {
    res = run();
  } catch (e) {
    console.error('[WATER_GLSL_GATE] FAIL (uncaught):', e && e.stack ? e.stack : e);
    process.exit(1);
  }
  process.exit(res && res.ok ? 0 : 1);
}

module.exports = { run };
