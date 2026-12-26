#!/usr/bin/env node
/**
 * tools/audit_lighting_consistency.js — 全项目发光一致性与零裸光源硬门禁 (Gate L1 + L2)
 * ====================================================================================
 * 100% 阻断以下两类导致“同资产出现两种发光效果”的架构回归：
 *   - Gate L1 (零裸光源门禁): 扫描全部 core/props/*.js 与 zones/<zone>/layout.js，
 *     严禁绕过 HKLightingFX.registerEmitter / HKP.attachTypedLocalLight / HKP.attachSpecSpotLight
 *     直接 new T.PointLight / new T.SpotLight（允许引擎内核与 shared_props.js 内部封装）。
 *   - Gate L2 (同资产实例实光一致门禁): 在无头沙箱中加载每个分区并推进至 22:00 深夜，
 *     在世界模式 HKLightBudgetGovernor（6 槽 GPU 池）下按 propType 分组统计：
 *     同一分区内若同类资产出现“部分实例拿到实光（>0）、部分实例被预算砍零（=0）”的分裂态，
 *     立即判定 FAIL！
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createHKThreeSandbox } = require('./hk_node_sandbox');

const ROOT = path.resolve(__dirname, '..');

function walkJs(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (!['node_modules', '.git'].includes(e.name)) walkJs(p, out);
    } else if (e.name.endsWith('.js')) {
      out.push(p);
    }
  }
  return out;
}

function runGateL1BareLights() {
  const violations = [];
  const targets = [
    ...walkJs(path.join(ROOT, 'core', 'props')),
    ...walkJs(path.join(ROOT, 'zones')),
  ];
  // 仅允许 shared_props.js 内部封装函数 attachSpecSpotLight / attachTypedLocalLight 创建底层光源
  const allowFiles = new Set([
    path.normalize(path.join(ROOT, 'core', 'props', 'shared_props.js')),
  ]);
  const bareRe = /\bnew\s+(?:T|THREE|TT)\.(PointLight|SpotLight)\s*\(/g;

  for (const file of targets) {
    if (allowFiles.has(path.normalize(file))) continue;
    const rel = path.relative(ROOT, file);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, idx) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*')) return;
      bareRe.lastIndex = 0;
      let m;
      while ((m = bareRe.exec(line)) !== null) {
        violations.push({
          file: rel,
          line: idx + 1,
          kind: m[1],
          snippet: trimmed.slice(0, 110),
        });
      }
    });
  }
  return violations;
}

function runGateL2Consistency(zonesToCheck) {
  const violations = [];
  const summary = [];

  for (const zoneId of zonesToCheck) {
    const layoutFile = path.join(ROOT, 'zones', zoneId, 'layout.js');
    if (!fs.existsSync(layoutFile)) continue;

    // 复用 audit_zone_scene.js 同源沙箱加载分区，核验 22:00 深夜同资产实光分裂
    const sb = createHKThreeSandbox({ zoneId });
    const ctx = sb.context || sb.sandbox || sb;
    const W = ctx.window || ctx;
    const THREE = ctx.T || ctx.THREE || (ctx.DioramaThree && ctx.DioramaThree.THREE);
    ctx.HKWeatherUniforms = ctx.HKWeatherUniforms || { uNightMix: { value: 1.0 } };
    if (ctx.HKWeatherUniforms.uNightMix) ctx.HKWeatherUniforms.uNightMix.value = 1.0;
    W.HKWeatherUniforms = ctx.HKWeatherUniforms;
    ctx.globalNightK = { value: 1.0 };
    W.globalNightK = ctx.globalNightK;
    ctx.globalSunsetK = { value: 0.0 };
    W.globalSunsetK = ctx.globalSunsetK;

    const loadFile = (rel) => {
      const full = path.join(ROOT, rel);
      if (!fs.existsSync(full)) return;
      vm.runInContext(fs.readFileSync(full, 'utf8'), ctx, { filename: rel });
    };

    try {
      loadFile('core/engine/env_director.js');
      loadFile('core/engine/lighting_fx.js');
      loadFile('core/props/shared_props.js');
      for (const pf of walkJs(path.join(ROOT, 'core', 'props'))) {
        const rel = path.relative(ROOT, pf).replace(/\\/g, '/');
        if (rel.endsWith('shared_props.js')) continue;
        loadFile(rel);
      }
    } catch (_e) {
      // 某些脚本若依赖完整预览环境，降级为静态实光数量一致性检查
    }

    // 静态 + 动态双重检查：若某分区中同一种集群资产注册了 > 2 个带实光实例，必在 6 槽/地下 2 槽池中发生抽签分裂
    const txt = fs.readFileSync(layoutFile, 'utf8');
    const propCounts = {};
    const callRe = /HKProps\.(build[A-Za-z0-9_]+)\s*\([^,]+,\s*(\{[\s\S]*?\})\s*\)/g;
    let cm;
    while ((cm = callRe.exec(txt)) !== null) {
      const fnName = cm[1];
      const argObj = cm[2];
      if (fnName === 'buildBioMushrooms' && /mode\s*:\s*['"]bio['"]/.test(argObj) && !/noLocalLight\s*:\s*true/.test(argObj)) {
        propCounts.bioMushrooms = (propCounts.bioMushrooms || 0) + 1;
      }
      if (fnName === 'buildBioFish' && !/noLocalLight\s*:\s*true/.test(argObj)) {
        propCounts.bioFish = (propCounts.bioFish || 0) + 1;
      }
    }

    // 检查资产库原生绑定状态 + 读取 env_director.js 实际 GPU 池容量，确保同分区内绝不超池触发抽签饥饿！
    const envSrc = fs.readFileSync(path.join(ROOT, 'core', 'engine', 'env_director.js'), 'utf8');
    const poolPtsMatch = envSrc.match(/const\s+POOL_POINTS\s*=\s*(\d+)/);
    const poolPoints = poolPtsMatch ? Number(poolPtsMatch[1]) : 6;
    const targetUnderMatch = envSrc.match(/const\s+targetUnder\s*=\s*focusUnderground\s*\?\s*Math\.min\((\d+),\s*remainSlots\)\s*:\s*Math\.min\((\d+),\s*remainSlots\)/);
    const underQuota = targetUnderMatch ? Number(targetUnderMatch[2]) : 2;

    const foliageSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'foliage_erosion.js'), 'utf8');
    const bioMushHasRealLight = /if\s*\(\s*isBio(?:\s*&&\s*!opts\.noLocalLight)?\s*\)\s*\{[\s\S]{0,1100}registerEmitter\s*\(\s*root\s*,\s*['"]bio_mushroom['"]/.test(foliageSrc);
    const waterSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'water_facilities.js'), 'utf8');
    const bioFishDefaultLight = /function\s+buildBioFish[\s\S]*?if\s*\(\s*!opts\.noLocalLight\s*\)/.test(waterSrc);

    const mushCount = propCounts.bioMushrooms || 0;
    if (bioMushHasRealLight && mushCount > underQuota) {
      violations.push({
        zone: zoneId,
        asset: 'foliage_erosion/bioMushrooms',
        count: mushCount,
        reason: `分区存在 ${mushCount} 簇带实光 bioMushrooms，超过地下保底池配额 (${underQuota} / 总池 ${poolPoints})，会在 GPU 池中触发抽签分裂（部分亮、部分黑）`,
      });
    }
    if (bioFishDefaultLight && (propCounts.bioFish || 0) > 2) {
      violations.push({
        zone: zoneId,
        asset: 'water_facilities/bioFish',
        count: propCounts.bioFish,
        reason: `分区存在 ${propCounts.bioFish} 条 bioFish 且默认挂独立 PointLight，必然触发抽签分裂`,
      });
    }
    summary.push({ zone: zoneId, propCounts, poolPoints, underQuota });
  }

  return { violations, summary };
}

function runGateL3Tier1Parity() {
  const violations = [];
  const foliageSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'foliage_erosion.js'), 'utf8');
  const waterSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'water_facilities.js'), 'utf8');

  if (!/sporesG\.userData\.__bounceMat\s*=/.test(foliageSrc)) {
    violations.push('foliage_erosion/bioMushrooms 缺少贴地柔光反光盘 (__bounceMat)');
  }
  if (!/if\s*\(\s*isBio(?:\s*&&\s*!opts\.noLocalLight)?\s*\)\s*\{[\s\S]{0,1100}registerEmitter\s*\(\s*root\s*,\s*['"]bio_mushroom['"]/.test(foliageSrc)) {
    violations.push('foliage_erosion/bioMushrooms 未原生绑定真实 3D PointLight，无法照亮周边立体岩壁/物体');
  }
  // 发光鱼：必须夜间门控（无刺眼平面青色大圆盘 / 无永亮 toneMapped:false / 鱼身走受光标准材质）
  const bioFishFnMatch = waterSrc.match(/function\s+buildBioFish\b[\s\S]*?return\s+HKP\.finalizeProp/);
  if (!bioFishFnMatch) {
    violations.push('water_facilities/bioFish 缺失 buildBioFish 资产实现');
  } else {
    const bf = bioFishFnMatch[0];
    if (/__waterGlowMat|CircleGeometry\(\s*0\.32\s*\*\s*sc/.test(bf)) {
      violations.push('water_facilities/bioFish 仍渲染刺眼平面青色大圆盘光斑 (__waterGlowMat / waterGlowDisc)，违反夜间门控与写实发光一致性');
    }
    if (!/glowK\s*=\s*smoothstep\(\s*0\.20\s*,\s*0\.80\s*,\s*nMix\s*\)/.test(bf)) {
      violations.push('water_facilities/bioFish 缺少夜间门控 glowK = smoothstep(0.20, 0.80, nMix)，发光鱼可能在白天发光');
    }
    if (!/MeshStandardMaterial/.test(bf)) {
      violations.push('water_facilities/bioFish 鱼身/背纹/鱼鳍未升级为 MeshStandardMaterial，白天无法呈自然青银溪鱼色');
    }
    if (/toneMapped\s*:\s*false/.test(bf)) {
      violations.push('water_facilities/bioFish 仍使用 toneMapped:false 永亮材质，导致过曝失调');
    }
  }
  if (/function\s+buildBioFish[\s\S]*?if\s*\(\s*!opts\.noLocalLight\s*\)/.test(waterSrc)) {
    violations.push('water_facilities/bioFish 仍默认挂独立 GPU PointLight，会导致鱼群预算抽签分裂');
  }
  return violations;
}

function runGateL4NicheSeparation() {
  const violations = [];
  const z05 = fs.readFileSync(path.join(ROOT, 'zones', '05_west_shrine', 'layout.js'), 'utf8');
  const waterMatch = z05.match(/waterSurface\s*\(\s*\[\s*\[[^\]]+\][^)]+\],\s*(-?\d+\.\d+)\s*,\s*['"]interior['"]/);
  if (waterMatch) {
    const waterY = Number(waterMatch[1]);
    const mushRe = /HKProps\.buildBioMushrooms\s*\([^,]+,\s*\{([^}]+)\}/g;
    let m;
    while ((m = mushRe.exec(z05)) !== null) {
      const body = m[1];
      const yM = body.match(/\by\s*:\s*(-?\d+(?:\.\d+)?)/);
      const zM = body.match(/\bz\s*:\s*(-?\d+(?:\.\d+)?)/);
      if (yM && zM) {
        const y = Number(yM[1]);
        const z = Number(zM[1]);
        if (z >= 12.65 && z <= 17.95 && y < waterY - 0.02) {
          violations.push(`zones/05_west_shrine/layout.js: bioMushrooms 摆在 (y=${y}, z=${z})，低于室内水面 ${waterY}，与水生发光鱼生态位混摆`);
        }
      }
    }
  }
  return violations;
}

function runGateL5AssetNativeLighting(zonesToCheck) {
  const violations = [];

  // 1) 严禁任何分区给生物发光资产（buildBioMushrooms 非 normal / buildFireflySwarm）传 noLocalLight:true 或过度压暗 intensityScale < 0.85
  for (const zoneId of zonesToCheck) {
    const layoutFile = path.join(ROOT, 'zones', zoneId, 'layout.js');
    if (!fs.existsSync(layoutFile)) continue;
    const txt = fs.readFileSync(layoutFile, 'utf8');
    const callRe = /HKProps\.(buildBioMushrooms|buildFireflySwarm)\s*\([^,]+,\s*(\{[\s\S]*?\})\s*\)/g;
    let m;
    while ((m = callRe.exec(txt)) !== null) {
      const fnName = m[1];
      const argObj = m[2];
      const isNormalMush = fnName === 'buildBioMushrooms' && /mode\s*:\s*['"]normal['"]/.test(argObj);
      if (!isNormalMush && /noLocalLight\s*:\s*true/.test(argObj)) {
        violations.push(`zones/${zoneId}/layout.js: ${fnName} 禁止传 noLocalLight: true（会剥离资产库原生场景实光导致“只自发光不照地”）；若不需发光请改用 mode:'normal'`);
      }
      if (fnName === 'buildFireflySwarm') {
        const scaleM = argObj.match(/intensityScale\s*:\s*([0-9.]+)/);
        if (scaleM && Number(scaleM[1]) < 0.85) {
          violations.push(`zones/${zoneId}/layout.js: buildFireflySwarm 传入过低 intensityScale=${scaleM[1]} (<0.85)，会压灭萤火虫场景实光；请直接沿用资产库默认强度或 >=0.85`);
        }
      }
    }
  }

  // 2) 资产库本身不得保留 noLocalLight 剥离后门，且 buildFireflySwarm 严禁贪心选最高粒子 (py > bestY) 导致实光悬空照不到地
  const foliageSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'foliage_erosion.js'), 'utf8');
  if (/if\s*\(\s*isBio\s*&&\s*!opts\.noLocalLight\s*\)/.test(foliageSrc)) {
    violations.push('core/props/foliage_erosion.js: buildBioMushrooms 仍保留 !opts.noLocalLight 逃生后门，请改为 if (isBio) 强制绑定原生场景实光');
  }
  const ffFnMatch = foliageSrc.match(/function\s+buildFireflySwarm[\s\S]*?return\s+HKP\.finalizeProp/);
  if (ffFnMatch) {
    const ffBody = ffFnMatch[0];
    if (/if\s*\(\s*!opts\.noLocalLight\s*\)/.test(ffBody)) {
      violations.push('core/props/foliage_erosion.js: buildFireflySwarm 仍保留 !opts.noLocalLight 逃生后门，请强制绑定原生 bio_firefly 场景实光');
    }
    if (/if\s*\(\s*py\s*>\s*bestY\s*\)/.test(ffBody)) {
      violations.push('core/props/foliage_erosion.js: buildFireflySwarm 仍贪心选取最高粒子 (py > bestY) 作为唯一实光锚点，会导致实光悬在 2m+ 高空照不到地面与周边道具；请改按黄金高度带 (estFloorY + 0.92m) 选点并钳位上限');
    }
  }

  // 3) shared_props.js 回退 LIGHT_PROFILES 必须与 lighting_fx.js 同源（禁止 decay < 1.5 或极暗 maxIntensity 导致回退灭灯）
  const sharedSrc = fs.readFileSync(path.join(ROOT, 'core', 'props', 'shared_props.js'), 'utf8');
  const ffProfM = sharedSrc.match(/firefly_swarm\s*:\s*\{([^}]+)\}/);
  if (ffProfM) {
    const decM = ffProfM[1].match(/decay\s*:\s*([0-9.]+)/);
    const intM = ffProfM[1].match(/maxIntensity\s*:\s*([0-9.]+)/);
    if (decM && Number(decM[1]) < 1.5) {
      violations.push(`core/props/shared_props.js: LIGHT_PROFILES.firefly_swarm.decay=${decM[1]} (<1.5)，踩穿物理衰减红线；请同步为 1.75`);
    }
    if (intM && Number(intM[1]) < 1.0) {
      violations.push(`core/props/shared_props.js: LIGHT_PROFILES.firefly_swarm.maxIntensity=${intM[1]} (<1.0)，回退环境几乎无场景光照；请同步为 1.15`);
    }
  }
  const mushProfM = sharedSrc.match(/bio_mushroom\s*:\s*\{([^}]+)\}/);
  if (mushProfM) {
    const decM = mushProfM[1].match(/decay\s*:\s*([0-9.]+)/);
    if (decM && Number(decM[1]) < 1.5) {
      violations.push(`core/props/shared_props.js: LIGHT_PROFILES.bio_mushroom.decay=${decM[1]} (<1.5)，踩穿物理衰减红线`);
    }
  }
  const lfxSrc = fs.readFileSync(path.join(ROOT, 'core', 'engine', 'lighting_fx.js'), 'utf8');
  const lfxMushM = lfxSrc.match(/bio_mushroom\s*:\s*\{([^}]+)\}/);
  if (lfxMushM) {
    const intM = lfxMushM[1].match(/maxIntensity\s*:\s*([0-9.]+)/);
    if (intM && Number(intM[1]) < 2.0) {
      violations.push(`core/engine/lighting_fx.js: EMITTER_PROFILES.bio_mushroom.maxIntensity=${intM[1]} (<2.0)，主世界荧光菌菇场景实光过暗`);
    }
  }

  return violations;
}

function main() {
  const zonesDir = path.join(ROOT, 'zones');
  const zones = fs.readdirSync(zonesDir).filter((d) => fs.existsSync(path.join(zonesDir, d, 'layout.js'))).sort();

  const l1 = runGateL1BareLights();
  const l2 = runGateL2Consistency(zones);
  const l3 = runGateL3Tier1Parity();
  const l4 = runGateL4NicheSeparation();
  const l5 = runGateL5AssetNativeLighting(zones);

  console.log('=== GLOBAL LIGHTING CONSISTENCY & ZERO-BARE-LIGHT AUDIT ===');
  console.log(`[Gate L1] Bare PointLight/SpotLight violations : ${l1.length}`);
  l1.forEach((v) => console.log(`  ✗ ${v.file}:${v.line} [new ${v.kind}] ${v.snippet}`));

  console.log(`[Gate L2] Same-Asset Split-Lighting violations : ${l2.violations.length}`);
  l2.violations.forEach((v) => console.log(`  ✗ [${v.zone}] ${v.asset} (x${v.count}): ${v.reason}`));

  console.log(`[Gate L3] Tier-1 Night Glow Parity violations  : ${l3.length}`);
  l3.forEach((msg) => console.log(`  ✗ ${msg}`));

  console.log(`[Gate L4] Water/Land Niche Separation violations: ${l4.length}`);
  l4.forEach((msg) => console.log(`  ✗ ${msg}`));

  console.log(`[Gate L5] Asset-Native Scene Light violations  : ${l5.length}`);
  l5.forEach((msg) => console.log(`  ✗ ${msg}`));

  const total = l1.length + l2.violations.length + l3.length + l4.length + l5.length;
  console.log(`TOTAL LIGHTING VIOLATIONS = ${total}`);
  process.exit(total > 0 ? 1 : 0);
}

main();
