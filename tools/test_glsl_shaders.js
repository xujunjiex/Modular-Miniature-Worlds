#!/usr/bin/env node
/**
 * tools/test_glsl_shaders.js — GLSL onBeforeCompile 着色器静态与契约门禁 (Class P / Rule 94)
 * =========================================================================================
 * 在共享无头 Three.js 沙箱 (hk_node_sandbox.js) 中真实实例化全部使用 onBeforeCompile 的
 * 植被/树冠/藤蔓/发光菌/材质着色器，驱动 Three.ShaderLib 模板执行 mat.onBeforeCompile(shader)，
 * 静态校验：
 *   1. 无重复 uniform / attribute / varying 声明（防 Class L uSnowCover/uWetness 重定义）
 *   2. 所有自定义 GLSL 函数调用实参个数（arity）严格匹配已声明签名（防 sampleWindWave 改签漏改）
 *   3. 声明的自定义 uniform（uWind / uSnow / uWet / uNight / uPlayer / uCanopy 等）全部绑定至 shader.uniforms
 *   4. 片段着色器中声明的所有 varying 在顶点着色器中均有对应声明
 *   5. 顶点/片段着色器花括号 {} 与圆括号 () 严格配平
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox } = require('./hk_node_sandbox');

const ROOT = path.resolve(__dirname, '..');

function stripComments(src) {
  return String(src || '')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/\/\/[^\n]*/g, '');
}

function splitTopLevelArgs(argStr) {
  const s = argStr.trim();
  if (!s || s === 'void') return [];
  const args = [];
  let depth = 0;
  let cur = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (ch === '(' || ch === '[' || ch === '{') depth++;
    else if (ch === ')' || ch === ']' || ch === '}') depth--;
    if (ch === ',' && depth === 0) {
      args.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  if (cur.trim()) args.push(cur.trim());
  return args;
}

function validateGLSLStage(stageName, rawCode, label) {
  const errs = [];
  const code = stripComments(rawCode);

  // 1. Balanced braces and parens
  let brace = 0;
  let paren = 0;
  for (let i = 0; i < code.length; i++) {
    const c = code[i];
    if (c === '{') brace++;
    else if (c === '}') brace--;
    else if (c === '(') paren++;
    else if (c === ')') paren--;
    if (brace < 0) { errs.push(`${label} [${stageName}]: unmatched '}'`); break; }
    if (paren < 0) { errs.push(`${label} [${stageName}]: unmatched ')'`); break; }
  }
  if (brace !== 0) errs.push(`${label} [${stageName}]: unbalanced braces delta=${brace}`);
  if (paren !== 0) errs.push(`${label} [${stageName}]: unbalanced parens delta=${paren}`);

  // 2. Duplicate uniform / attribute / varying declarations
  const declRe = /^\s*(uniform|attribute|varying)\s+(?:highp|mediump|lowp\s+)?[A-Za-z_]\w*\s+([A-Za-z_]\w*)(?:\s*\[\s*\d+\s*\])?\s*;/gm;
  const seen = { uniform: new Map(), attribute: new Map(), varying: new Map() };
  let m;
  while ((m = declRe.exec(code)) !== null) {
    const kind = m[1];
    const name = m[2];
    const prev = seen[kind].get(name) || 0;
    if (prev >= 1) {
      errs.push(`${label} [${stageName}]: duplicate ${kind} '${name}' (redefinition kills WebGL shader compile)`);
    }
    seen[kind].set(name, prev + 1);
  }

  // 3. Collect user-defined GLSL function signatures (supporting GLSL overloading)
  const fnDefRe = /\b(?:void|float|int|bool|vec[234]|ivec[234]|bvec[234]|mat[234])\s+([A-Za-z_]\w*)\s*\(([^)]*)\)\s*\{/g;
  const fnSigs = new Map();
  const fnDefRanges = [];
  while ((m = fnDefRe.exec(code)) !== null) {
    const fnName = m[1];
    if (fnName === 'main') continue;
    const arity = splitTopLevelArgs(m[2]).length;
    if (!fnSigs.has(fnName)) fnSigs.set(fnName, new Set());
    fnSigs.get(fnName).add(arity);
    fnDefRanges.push([m.index, m.index + m[0].length]);
  }

  // 4. Verify every call to a user-defined function matches one of its declared arities
  for (const [fnName, arities] of fnSigs.entries()) {
    const callRe = new RegExp(`\\b${fnName}\\s*\\(`, 'g');
    let cm;
    while ((cm = callRe.exec(code)) !== null) {
      // Skip if this occurrence is a function definition header
      const pos = cm.index;
      if (fnDefRanges.some(([a, b]) => pos >= a && pos < b)) continue;
      // Extract balanced argument list
      let idx = callRe.lastIndex;
      let depth = 1;
      const start = idx;
      while (idx < code.length && depth > 0) {
        if (code[idx] === '(') depth++;
        else if (code[idx] === ')') depth--;
        idx++;
      }
      if (depth !== 0) {
        errs.push(`${label} [${stageName}]: unclosed call to '${fnName}(...)'`);
        continue;
      }
      const argSlice = code.slice(start, idx - 1);
      const callArity = splitTopLevelArgs(argSlice).length;
      if (!arities.has(callArity)) {
        errs.push(
          `${label} [${stageName}]: GLSL arity mismatch calling '${fnName}(...)' with ${callArity} arg(s); declared overload(s) accept [${[...arities].join(', ')}] — update call site or add overload`
        );
      }
    }
  }

  return { errs, uniforms: seen.uniform, varyings: seen.varying };
}

function getBaseShaderTemplate(THREE, mat) {
  let lib = THREE.ShaderLib.toon;
  if (mat && mat.isMeshStandardMaterial) lib = THREE.ShaderLib.standard;
  else if (mat && mat.isMeshLambertMaterial) lib = THREE.ShaderLib.lambert;
  else if (mat && mat.isMeshBasicMaterial) lib = THREE.ShaderLib.basic;
  else if (mat && mat.isMeshPhongMaterial) lib = THREE.ShaderLib.phong;
  return {
    vertexShader: lib.vertexShader,
    fragmentShader: lib.fragmentShader,
    uniforms: Object.assign({}, lib.uniforms),
  };
}

function checkMaterialShader(THREE, mat, label) {
  const errs = [];
  if (!mat || typeof mat.onBeforeCompile !== 'function') return errs;
  const fnSrc = Function.prototype.toString.call(mat.onBeforeCompile);
  if (/^\(\)\s*=>\s*\{\s*\}$/.test(fnSrc.trim()) || /^function\s*\(\)\s*\{\s*\}$/.test(fnSrc.trim())) {
    return errs;
  }

  const shader = getBaseShaderTemplate(THREE, mat);
  try {
    mat.onBeforeCompile(shader, null);
  } catch (e) {
    errs.push(`${label}: onBeforeCompile threw ${e && e.message ? e.message : String(e)}`);
    return errs;
  }

  const vRes = validateGLSLStage('vertex', shader.vertexShader, label);
  const fRes = validateGLSLStage('fragment', shader.fragmentShader, label);
  errs.push(...vRes.errs, ...fRes.errs);

  // Fragment varying must exist in vertex varying
  for (const vName of fRes.varyings.keys()) {
    if (!vRes.varyings.has(vName)) {
      errs.push(`${label} [link]: fragment varying '${vName}' is not declared in vertex shader`);
    }
  }

  // Custom HK uniforms declared in GLSL must be present in shader.uniforms
  const customUniformRe = /^u(?:Wind|Snow|Wet|Night|Player|Wall|Foliage|Brush|Gust|Tree|Canopy|Mushroom|Rain)/;
  const allUniforms = new Set([...vRes.uniforms.keys(), ...fRes.uniforms.keys()]);
  for (const uName of allUniforms) {
    if (customUniformRe.test(uName) && !shader.uniforms[uName]) {
      errs.push(`${label} [uniform]: custom uniform '${uName}' declared in GLSL but missing from shader.uniforms`);
    }
  }

  return errs;
}

function checkAllGLSLShaders() {
  const sb = createHKThreeSandbox({ rootDir: ROOT });
  const THREE = sb.DioramaThree.THREE;

  // Extract real applyHKSnowV2Shader from core/engine/engine_core.js via brace matching
  const engineSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8').replace(/\r\n/g, '\n');
  const fnStart = engineSrc.indexOf('function applyHKSnowV2Shader(');
  if (fnStart < 0) throw new Error('Could not find applyHKSnowV2Shader in core/engine/engine_core.js');
  const fnEnd = engineSrc.indexOf('\nsun.shadow.mapSize', fnStart);
  if (fnEnd < 0) throw new Error('Could not find end of applyHKSnowV2Shader in core/engine/engine_core.js');
  const snowFnSrc = engineSrc.slice(fnStart, fnEnd);
  const realApplySnow = vm.runInContext(`(function() {
    var snowCoverUniform = globalSnowUniform;
    var wetnessUniform = globalWeatherUniforms.uWetness;
    var HK_SNOW_SOLID_PARAMS = { value: new THREE.Vector3(0.42, 1.0, 0.32) };
    var HK_SNOW_FOLIAGE_PARAMS = { value: new THREE.Vector3(0.28, 0.92, 0.36) };
    ${snowFnSrc}
    return applyHKSnowV2Shader;
  })()`, sb);

  // Load foliage_erosion.js (replaces stub applyHKSnowV2Shader calls via wrapper)
  const foliageCode = fs.readFileSync(path.join(ROOT, 'core/props/foliage_erosion.js'), 'utf8')
    .replace(/\bapplyHKSnowV2Shader\(/g, 'window.__hkRealApplySnow(');
  sb.window.__hkRealApplySnow = realApplySnow;
  vm.runInContext(foliageCode, sb, { filename: 'core/props/foliage_erosion.js' });

  const HKProps = sb.window.HKProps;
  const group = new THREE.Group();
  const checkedKeys = new Set();
  const failures = [];
  let testedMaterials = 0;

  function inspectRoot(root, tag) {
    if (!root || typeof root.traverse !== 'function') return;
    root.traverse((obj) => {
      if (!obj || !obj.material) return;
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat || typeof mat.onBeforeCompile !== 'function') continue;
        const key = (typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '') || `${tag}#${mat.uuid}`;
        if (checkedKeys.has(key)) continue;
        checkedKeys.add(key);
        testedMaterials++;
        const errs = checkMaterialShader(THREE, mat, `${tag} (${key})`);
        if (errs.length) failures.push(...errs);
      }
    });
  }

  // Instantiate representative variants covering every shader family in foliage_erosion.js
  const cases = [
    ['buildWallVinesAndIvy:blossomCascade', () => HKProps.buildWallVinesAndIvy(group, { variant: 'blossomCascade', points: [[0,0,0],[0.2,-0.5,0.05]], seed: 1 })],
    ['buildWallVinesAndIvy:wallClimber', () => HKProps.buildWallVinesAndIvy(group, { variant: 'wallClimber', seed: 2 })],
    ['buildWallVinesAndIvy:hangingCurtain', () => HKProps.buildWallVinesAndIvy(group, { variant: 'hangingCurtain', seed: 3 })],
    ['buildGroundFlora:fern', () => HKProps.buildGroundFlora(group, { variant: 'fern', seed: 4 })],
    ['buildGroundFlora:wildShrub', () => HKProps.buildGroundFlora(group, { variant: 'wildShrub', seed: 5 })],
    ['buildGroundFlora:dandelion', () => HKProps.buildGroundFlora(group, { variant: 'dandelion', seed: 6 })],
    ['buildHeroTrees:sakura', () => HKProps.buildHeroTrees(group, { variant: 'sakura', seed: 7 })],
    ['buildHeroTrees:pine', () => HKProps.buildHeroTrees(group, { variant: 'pine', seed: 8 })],
    ['buildBioMushrooms:cluster', () => HKProps.buildBioMushrooms(group, { variant: 'cluster', mode: 'bio', seed: 9 })],
    ['buildFireflySwarm:meadow', () => HKProps.buildFireflySwarm(group, { variant: 'meadow', seed: 10 })],
  ];

  for (const [label, factory] of cases) {
    try {
      const res = factory();
      const root = (res && res.root) ? res.root : res;
      inspectRoot(root, label);
    } catch (e) {
      failures.push(`${label}: build threw ${e && e.message ? e.message : String(e)}`);
    }
  }

  // Also test paint_unified_v1 + applyHKSnowV2Shader idempotence (Class L regression)
  const snowMat = new THREE.MeshToonMaterial({ color: 0x88aa77 });
  snowMat.onBeforeCompile = (shader) => {
    realApplySnow(shader, false, '', '');
    realApplySnow(shader, false, '', ''); // double-call must stay idempotent!
  };
  testedMaterials++;
  failures.push(...checkMaterialShader(THREE, snowMat, 'applyHKSnowV2Shader:idempotence'));

  // Phase 2 GLSL Gate: validate HKLightingFX VolumetricShadowPass ShaderMaterial
  const lfxFile = path.join(ROOT, 'core/engine/lighting_fx.js');
  if (fs.existsSync(lfxFile)) {
    const lfxCode = fs.readFileSync(lfxFile, 'utf8');
    vm.runInContext(lfxCode, sb, { filename: 'core/engine/lighting_fx.js' });
    const lfx = sb.window.HKLightingFX;
    if (lfx && typeof lfx.addVolumetricZone === 'function') {
      const volGroup = new THREE.Group();
      const volRec = lfx.addVolumetricZone({
        id: 'glsl_gate_vol_test',
        parent: volGroup,
        bounds: { min: [-2, 0, -2], max: [2, 5, 2] },
        density: 0.7,
        striation: 0.65,
      });
      if (volRec && volRec.material && volRec.material.vertexShader && volRec.material.fragmentShader) {
        testedMaterials++;
        const vRes = validateGLSLStage('vertex', volRec.material.vertexShader, 'HKLightingFX:VolumetricShadowPass');
        const fRes = validateGLSLStage('fragment', volRec.material.fragmentShader, 'HKLightingFX:VolumetricShadowPass');
        failures.push(...vRes.errs, ...fRes.errs);
        for (const uName of fRes.uniforms.keys()) {
          if (uName === 'directionalShadowMap') continue; // injected by Three.js WebGLRenderer when lights:true
          if (!(uName in volRec.material.uniforms)) {
            failures.push(`HKLightingFX:VolumetricShadowPass [fragment]: uniform '${uName}' missing in material.uniforms`);
          }
        }
        for (const varName of fRes.varyings.keys()) {
          if (!vRes.varyings.has(varName)) {
            failures.push(`HKLightingFX:VolumetricShadowPass [fragment]: varying '${varName}' missing in vertexShader`);
          }
        }
      }
    }
  }

  return { ok: failures.length === 0, testedMaterials, failures };
}

if (require.main === module) {
  const res = checkAllGLSLShaders();
  if (!res.ok) {
    console.error(`[GLSL_SHADER_GATE] FAIL (${res.failures.length} error(s) across ${res.testedMaterials} shader program(s)):`);
    for (const f of res.failures) console.error('  -', f);
    process.exit(1);
  }
  console.log(`[GLSL_SHADER_GATE] PASS (${res.testedMaterials} shader program(s) verified: 0 duplicate decls, 0 arity mismatches, 0 missing uniforms/varyings)`);
}

module.exports = { checkAllGLSLShaders, validateGLSLStage, checkMaterialShader };
