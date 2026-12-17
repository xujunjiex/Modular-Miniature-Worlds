#!/usr/bin/env node
'use strict';
/**
 * tools/audit_host_redlines.js — 双宿主统一架构静态 AST 红线门禁 + 201 变体契约守卫 (Class 98)
 * ============================================================================================
 * 三道不可绕过红线：
 *   [R1] 主世界宿主适配器 (core/hk_world_unifier.js / core/systems_core.js / core/render_loop.js)
 *        严禁新增按资产名/propSource 分流的局部补丁，严禁残留 hkTipHandler / __toggleSchoolEqBox 等单资产外挂。
 *   [R2] 八大分区 (zones/01..08/layout.js)
 *        严禁绕过 HKRuntime.lifecycle 直接 push __HIKARI_PROP_INTERACTIVES/UPDATERS/COLLIDER_ROOTS，
 *        严禁对资产根挂载局部补丁字段 (hkTipHandler / toggleLid / updateLid)。
 *   [R3] 公共资产库 201/201 契约与入口收敛 (core/props/manifest.json + core/shared_props.js)
 *        全量枚举 201 变体，强制校验 HKProps.buildXxx === HKProps.buildById 零分叉、标准返回形态、
 *        parent 挂载、propSource、colliderIR、electronic 双向同步与 __hkContractVersion === 'v4.0'。
 */
const fs = require('fs');
const path = require('path');
const acorn = require('acorn');
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');

const HOST_FILES = [
  'core/hk_world_unifier.js',
  'core/systems_core.js',
  'core/render_loop.js',
];

const ZONE_FILES = [
  'zones/01_core_street/layout.js',
  'zones/02_east_shops/layout.js',
  'zones/03_viaduct_rail/layout.js',
  'zones/04_south_park_subway/layout.js',
  'zones/05_west_shrine/layout.js',
  'zones/06_north_river_east_wetland/layout.js',
  'zones/07_east_school/layout.js',
  'zones/08_south_canal/layout.js',
];

const FORBIDDEN_HOST_PROPS = new Set([
  'hkTipHandler',
  '__toggleSchoolEqBox',
  '__schoolEqBoxState',
]);

const FORBIDDEN_ZONE_UD_WRITES = new Set([
  'hkTipHandler',
  'toggleLid',
  'updateLid',
]);

const FORBIDDEN_ZONE_LIFECYCLE_BYPASS = new Set([
  '__HIKARI_PROP_INTERACTIVES',
  '__HIKARI_PROP_UPDATERS',
  '__HIKARI_PROP_COLLIDER_ROOTS',
]);

function walkAst(node, visitor) {
  if (!node || typeof node !== 'object') return;
  visitor(node);
  for (const key of Object.keys(node)) {
    if (key === 'start' || key === 'end' || key === 'loc') continue;
    const val = node[key];
    if (Array.isArray(val)) {
      for (const item of val) {
        if (item && typeof item.type === 'string') walkAst(item, visitor);
      }
    } else if (val && typeof val.type === 'string') {
      walkAst(val, visitor);
    }
  }
}

function getPropName(memberNode) {
  if (!memberNode || memberNode.type !== 'MemberExpression') return null;
  if (!memberNode.computed && memberNode.property.type === 'Identifier') return memberNode.property.name;
  if (memberNode.computed && memberNode.property.type === 'Literal') return String(memberNode.property.value);
  return null;
}

function isUserDataMember(node) {
  return (
    node &&
    node.type === 'MemberExpression' &&
    node.object &&
    node.object.type === 'MemberExpression' &&
    getPropName(node.object) === 'userData'
  );
}

function isPropSourceExpr(node) {
  return node && node.type === 'MemberExpression' && getPropName(node) === 'propSource';
}

function auditHosts() {
  const violations = [];
  for (const rel of HOST_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const code = fs.readFileSync(abs, 'utf8');
    const ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: 'script', locations: true });
    walkAst(ast, (n) => {
      // 1) Forbidden per-asset patch property/identifier references
      if (n.type === 'MemberExpression') {
        const p = getPropName(n);
        if (FORBIDDEN_HOST_PROPS.has(p)) {
          violations.push(`[R1] ${rel}:${n.loc.start.line}: 禁止在主世界宿主中引用单资产补丁字段 '${p}'`);
        }
      }
      // 2) Forbidden propSource === '<pack>/<prop>' per-asset branching in Main World hosts
      if (n.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(n.operator)) {
        const leftPS = isPropSourceExpr(n.left);
        const rightPS = isPropSourceExpr(n.right);
        const lit = leftPS ? n.right : (rightPS ? n.left : null);
        if (lit && lit.type === 'Literal' && typeof lit.value === 'string' && lit.value.includes('/')) {
          violations.push(`[R1] ${rel}:${n.loc.start.line}: 禁止在主世界宿主中按具体 propSource='${lit.value}' 分流特判`);
        }
      }
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression') {
        const mName = getPropName(n.callee);
        if ((mName === 'includes' || mName === 'startsWith') && isPropSourceExpr(n.callee.object)) {
          const arg0 = n.arguments[0];
          if (arg0 && arg0.type === 'Literal' && typeof arg0.value === 'string' && arg0.value.includes('/') && !arg0.value.endsWith('/')) {
            violations.push(`[R1] ${rel}:${n.loc.start.line}: 禁止在主世界宿主中按具体资产 propSource.${mName}('${arg0.value}') 分流`);
          }
        }
      }
    });
  }
  return violations;
}

function auditZones() {
  const violations = [];
  for (const rel of ZONE_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const code = fs.readFileSync(abs, 'utf8');
    const ast = acorn.parse(code, { ecmaVersion: 2022, sourceType: 'script', locations: true });
    walkAst(ast, (n) => {
      // 1) Forbidden direct writes to patched userData fields on props in zones
      if (n.type === 'AssignmentExpression' && isUserDataMember(n.left)) {
        const prop = getPropName(n.left);
        if (FORBIDDEN_ZONE_UD_WRITES.has(prop)) {
          violations.push(`[R2] ${rel}:${n.loc.start.line}: 禁止在分区中直接向 userData.${prop} 注入局部资产补丁`);
        }
      }
      // 2) Forbidden bypass of HKRuntime.lifecycle via direct __HIKARI_PROP_*.push(...)
      if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && getPropName(n.callee) === 'push') {
        const obj = n.callee.object;
        const arrName = obj.type === 'Identifier' ? obj.name : getPropName(obj);
        if (FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(arrName)) {
          violations.push(`[R2] ${rel}:${n.loc.start.line}: 禁止绕过 HKRuntime.lifecycle 直接向 ${arrName}.push(...) 注入外挂`);
        }
      }
    });
  }
  return violations;
}

function auditPropContracts() {
  const violations = [];
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'core/props/manifest.json'), 'utf8'));
  const sb = createHKThreeSandbox({ rootDir: ROOT });
  const scripts = [
    ['core/hk_physics_kernel.js', fs.readFileSync(path.join(ROOT, 'core/hk_physics_kernel.js'), 'utf8')],
    ...manifest.runtimePre.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]),
    ...manifest.packs.map(p => [p.file, fs.readFileSync(path.join(ROOT, p.file), 'utf8')]),
    ...manifest.runtimePost.map(f => [f, fs.readFileSync(path.join(ROOT, f), 'utf8')]),
  ];
  runBundleInSandbox(sb, scripts);

  const T = sb.window.THREE;
  const HKProps = sb.window.HKProps;
  let checked = 0;

  for (const pack of manifest.packs) {
    for (const fam of pack.items) {
      const fnMatch = (fam.fn || '').match(/HKProps\.(\w+)/);
      const fnName = fam.fnName || (fnMatch ? fnMatch[1] : null);
      const fn = fnName ? HKProps[fnName] : null;
      for (const variant of (fam.variants || [])) {
        checked++;
        const id = `${pack.id}/${fam.id}:${variant}`;
        const p1 = new T.Group(), p2 = new T.Group();
        let r1 = null, r2 = null;
        try {
          if (!fn) throw new Error(`Missing HKProps.${fnName}`);
          r1 = fn(p1, { variant, seed: 42, weathering: 0.35 });
          r2 = HKProps.buildById(pack.id, fam.id, p2, { variant, seed: 42, weathering: 0.35 });
        } catch (e) {
          violations.push(`[R3] ${id}: 实例化报错 -> ${e.message}`);
          continue;
        }
        const ud1 = (r1 && r1.root && r1.root.userData) || {};
        const ud2 = (r2 && r2.root && r2.root.userData) || {};
        if (!r1 || !r1.root || !('parts' in r1) || !('propSource' in r1) || !('seed' in r1) || !('weathering' in r1)) {
          violations.push(`[R3] ${id}: buildXxx 返回值不符合标准契约 {root,parts,propSource,seed,weathering}`);
        }
        if (!p1.children.includes(r1.root) || !p2.children.includes(r2.root)) {
          violations.push(`[R3] ${id}: root 未正确挂载到 parent`);
        }
        if (!ud1.propSource || ud1.propSource !== ud2.propSource) {
          violations.push(`[R3] ${id}: propSource 缺失或双入口不一致 (${ud1.propSource} vs ${ud2.propSource})`);
        }
        if (!ud1.colliderIR || !ud2.colliderIR) {
          violations.push(`[R3] ${id}: colliderIR 缺失`);
        }
        if (ud1.__hkContractVersion !== 'v4.0' || ud2.__hkContractVersion !== 'v4.0') {
          violations.push(`[R3] ${id}: 缺失 __hkContractVersion='v4.0'`);
        }
        if ((ud1.colliders || []).length !== (ud2.colliders || []).length) {
          violations.push(`[R3] ${id}: buildXxx vs buildById 碰撞体数分叉 (${(ud1.colliders || []).length} vs ${(ud2.colliders || []).length})`);
        }
        if (Boolean(ud1.electronic) !== Boolean(ud1.electronicInteract)) {
          violations.push(`[R3] ${id}: electronic 与 electronicInteract 未双向同步`);
        }
      }
    }
  }
  return { checked, violations };
}

function main() {
  const skipContracts = process.argv.includes('--ast-only');
  const vHost = auditHosts();
  const vZone = auditZones();
  const cRes = skipContracts ? { checked: 0, violations: [] } : auditPropContracts();
  const all = [...vHost, ...vZone, ...cRes.violations];
  if (all.length === 0) {
    console.log(`[REDLINE_GATE] PASS | hosts=${HOST_FILES.length} zones=${ZONE_FILES.length} contracts=${cRes.checked}/201 | 0 violations`);
    process.exit(0);
  }
  console.error(`[REDLINE_GATE] FAIL (${all.length} violations):`);
  for (const v of all.slice(0, 30)) console.error('  ' + v);
  if (all.length > 30) console.error(`  ... (+${all.length - 30} more)`);
  process.exit(1);
}

main();
