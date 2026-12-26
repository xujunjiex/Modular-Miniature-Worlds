#!/usr/bin/env node
'use strict';
/**
 * tools/audit_host_redlines.js — 双宿主统一架构静态 AST 红线门禁 + 201 变体契约守卫 (Class 98)
 * ============================================================================================
 * 不可绕过红线：
 *   [R1] 主世界宿主适配器 (core/hk_world_unifier.js / core/systems_core.js / core/render_loop.js)
 *        严禁新增按资产名/propSource 分流的局部补丁，严禁残留 hkTipHandler / __toggleSchoolEqBox 等单资产外挂。
 *   [R2] 八大分区 (zones/01..08/layout.js)
 *        严禁绕过 HKRuntime.lifecycle 直接 push __HIKARI_PROP_INTERACTIVES/UPDATERS/COLLIDER_ROOTS，
 *        严禁对资产根挂载局部补丁字段 (hkTipHandler / toggleLid / updateLid)。
 *        [R2-bypass] 额外捕捉括号/赋值/逻辑表达式以及局部变量别名的 .push(...) 旁路；既有债务走零回归棘轮。
 *   [R3] 公共资产库 201/201 契约与入口收敛 (core/props/manifest.json + core/shared_props.js)
 *        全量枚举 201 变体，强制校验 HKProps.buildXxx === HKProps.buildById 零分叉、标准返回形态、
 *        parent 挂载、propSource、colliderIR、electronic 双向同步与 __hkContractVersion === 'v4.0'。
 *   [R4-host-fork] 共享 core/props/runtime/*.js（fp_studio_mode.js / studio_ux_meta.js 除外）
 *        严禁宿主分叉反模式：__hkStudio / HIKARI_PROP_STUDIO_MODE / parent.parent === scene / 直接 requestAnimationFrame(；
 *        既有债务按文件/类别记入 tools/host_redline_ratchet.json 零回归棘轮。
 */
const fs = require('fs');
const path = require('path');
let acorn = null;
try {
  acorn = require('acorn');
} catch (_) {
  acorn = null;
}
const { createHKThreeSandbox, runBundleInSandbox } = require('./hk_node_sandbox.js');

const ROOT = path.resolve(__dirname, '..');
const RATCHET_PATH = path.join(ROOT, 'tools', 'host_redline_ratchet.json');
const RUNTIME_DIR = path.join(ROOT, 'core', 'props', 'runtime');
const RUNTIME_EXCLUDED = new Set(['fp_studio_mode.js', 'studio_ux_meta.js']);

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

// [R5] Stage 4 pack unification redline constants (strict 0-tolerance, no ratchet)
const FORBIDDEN_PACK_TOKENS = [
  '_psBindColliders',
  '_slBindColliders',
  '_iwBindColliders',
  '_snapGroupToGround',
  '__hkOrigRegisterPack',
];
const RAW_TOON_CONSTRUCTOR_RE = /new\s+(?:T|THREE)\.MeshToonMaterial\b/g;
const CANONICAL_MOUNT_TYPES = new Set(['ground', 'surface', 'wall', 'ceiling', 'water']);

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

const R2_BYPASS_CATEGORIES = ['parenthesizedAssignmentPush', 'aliasedIdentifierPush'];
const R4_CATEGORIES = ['__hkStudio', 'HIKARI_PROP_STUDIO_MODE', 'parentParentScene', 'directRequestAnimationFrame'];

function blankCounts(categories) {
  const out = {};
  for (const c of categories) out[c] = 0;
  return out;
}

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

function parseCode(code) {
  if (acorn) {
    return { ast: acorn.parse(code, { ecmaVersion: 2022, sourceType: 'script', locations: true }), tokens: null };
  }
  return { ast: null, tokens: tokenizeJS(code) };
}

// ==================== Lightweight fallback lexer (used when acorn is unavailable) ====================
function tokenizeJS(code) {
  const tokens = [];
  const n = code.length;
  let i = 0;
  let line = 1;
  const isIdStart = (c) => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || c === '_' || c === '$' || c.charCodeAt(0) > 127;
  const isIdPart = (c) => isIdStart(c) || (c >= '0' && c <= '9');
  const isDigit = (c) => c >= '0' && c <= '9';
  const push = (type, value, ln) => tokens.push({ type, value, line: ln });

  function regexAllowed() {
    const prev = tokens.length ? tokens[tokens.length - 1] : null;
    if (!prev) return true;
    if (prev.type === 'punc') {
      if (prev.value === ')' || prev.value === ']' || prev.value === '}' || prev.value === '++' || prev.value === '--' || prev.value === '.' || prev.value === '?.') return false;
      return true;
    }
    if (prev.type === 'id') {
      return ['return', 'throw', 'case', 'delete', 'void', 'typeof', 'instanceof', 'in', 'of', 'new', 'yield', 'await', 'else', 'do'].includes(prev.value);
    }
    return false;
  }
  function skipLineComment() {
    while (i < n && code[i] !== '\n') i++;
  }
  function skipBlockComment() {
    i += 2;
    while (i < n) {
      if (code[i] === '\n') line++;
      if (code[i] === '*' && code[i + 1] === '/') {
        i += 2;
        return;
      }
      i++;
    }
  }
  function skipString(quote) {
    const startLine = line;
    i++;
    let out = '';
    while (i < n) {
      const c = code[i++];
      if (c === '\\') {
        if (i < n) {
          const e = code[i++];
          if (e === '\n') line++;
          out += e;
        }
        continue;
      }
      if (c === quote) break;
      if (c === '\n') {
        line++;
        break;
      }
      out += c;
    }
    return { value: out, line: startLine };
  }
  function skipTemplateExpr() {
    let depth = 1;
    while (i < n && depth > 0) {
      const c = code[i];
      if (c === '\n') {
        line++;
        i++;
        continue;
      }
      if (c === "'" || c === '"') {
        skipString(c);
        continue;
      }
      if (c === '`') {
        skipTemplate();
        continue;
      }
      if (c === '/' && code[i + 1] === '/') {
        skipLineComment();
        continue;
      }
      if (c === '/' && code[i + 1] === '*') {
        skipBlockComment();
        continue;
      }
      if (c === '{') {
        depth++;
        i++;
        continue;
      }
      if (c === '}') {
        depth--;
        i++;
        continue;
      }
      i++;
    }
  }
  function skipTemplate() {
    i++;
    while (i < n) {
      const c = code[i++];
      if (c === '\\') {
        if (i < n) {
          if (code[i] === '\n') line++;
          i++;
        }
        continue;
      }
      if (c === '\n') {
        line++;
        continue;
      }
      if (c === '`') break;
      if (c === '$' && code[i] === '{') {
        i++;
        skipTemplateExpr();
      }
    }
  }

  while (i < n) {
    const c = code[i];
    if (c === '\n') {
      line++;
      i++;
      continue;
    }
    if (c === ' ' || c === '\t' || c === '\r' || c === '\f' || c === '\v' || c === '\uFEFF' || c === '\u00A0') {
      i++;
      continue;
    }
    if (c === '/' && code[i + 1] === '/') {
      skipLineComment();
      continue;
    }
    if (c === '/' && code[i + 1] === '*') {
      skipBlockComment();
      continue;
    }
    if (c === "'" || c === '"') {
      const r = skipString(c);
      push('str', r.value, r.line);
      continue;
    }
    if (c === '`') {
      const ln = line;
      skipTemplate();
      push('template', '', ln);
      continue;
    }
    if (c === '/' && regexAllowed()) {
      const ln = line;
      i++;
      let inClass = false;
      let closed = false;
      while (i < n) {
        const r = code[i++];
        if (r === '\\') {
          if (i < n) i++;
          continue;
        }
        if (r === '\n') {
          line++;
          break;
        }
        if (r === '[') inClass = true;
        else if (r === ']') inClass = false;
        else if (r === '/' && !inClass) {
          closed = true;
          break;
        }
      }
      if (closed) {
        while (i < n && /[A-Za-z]/.test(code[i])) i++;
        push('regex', '', ln);
      } else {
        push('punc', '/', ln);
      }
      continue;
    }
    if (isIdStart(c)) {
      const ln = line;
      let j = i + 1;
      while (j < n && isIdPart(code[j])) j++;
      const id = code.slice(i, j);
      i = j;
      push('id', id, ln);
      continue;
    }
    if (isDigit(c) || (c === '.' && isDigit(code[i + 1] || ''))) {
      const ln = line;
      let j = i + 1;
      while (j < n && (isIdPart(code[j]) || code[j] === '.' || ((code[j] === '+' || code[j] === '-') && /[eE]/.test(code[j - 1])))) j++;
      const num = code.slice(i, j);
      i = j;
      push('num', num, ln);
      continue;
    }
    const three = code.slice(i, i + 3);
    const two = code.slice(i, i + 2);
    if (['===', '!==', '>>>', '**=', '&&=', '||=', '??=', '...', '>>=', '<<='].includes(three)) {
      push('punc', three, line);
      i += 3;
      continue;
    }
    if (['==', '!=', '<=', '>=', '=>', '&&', '||', '??', '?.', '++', '--', '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '**', '<<', '>>'].includes(two)) {
      push('punc', two, line);
      i += 2;
      continue;
    }
    push('punc', c, line);
    i++;
  }
  return tokens;
}

// ==================== R1: Host redlines ====================
function auditHostsAst(rel, ast) {
  const violations = [];
  walkAst(ast, (n) => {
    if (n.type === 'MemberExpression') {
      const p = getPropName(n);
      if (FORBIDDEN_HOST_PROPS.has(p)) {
        violations.push(`[R1] ${rel}:${n.loc.start.line}: 禁止在主世界宿主中引用单资产补丁字段 '${p}'`);
      }
    }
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
  return violations;
}

function propSourceMemberAt(tokens, idx) {
  return (
    tokens[idx] &&
    tokens[idx].type === 'id' &&
    tokens[idx].value === 'propSource' &&
    tokens[idx - 1] &&
    tokens[idx - 1].value === '.'
  );
}

function hostTokenWindowHasPropSource(tokens, start, end) {
  for (let k = Math.max(0, start); k < Math.min(tokens.length, end); k++) {
    if (propSourceMemberAt(tokens, k)) return true;
  }
  return false;
}

function auditHostsTokens(rel, tokens) {
  const violations = [];
  const boundaries = new Set([';', ',', '&&', '||', '??', '?', ':', '=', '(', ')', '{', '}']);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'id' && FORBIDDEN_HOST_PROPS.has(t.value) && tokens[i - 1] && tokens[i - 1].value === '.') {
      violations.push(`[R1] ${rel}:${t.line}: 禁止在主世界宿主中引用单资产补丁字段 '${t.value}'`);
    }
    if (
      t.type === 'str' &&
      FORBIDDEN_HOST_PROPS.has(t.value) &&
      tokens[i - 1] && tokens[i - 1].value === '[' &&
      tokens[i + 1] && tokens[i + 1].value === ']'
    ) {
      violations.push(`[R1] ${rel}:${t.line}: 禁止在主世界宿主中引用单资产补丁字段 '${t.value}'`);
    }
    if (t.type === 'punc' && ['===', '!==', '==', '!='].includes(t.value)) {
      const leftLit = tokens[i - 1] && tokens[i - 1].type === 'str' ? tokens[i - 1].value : null;
      const rightLit = tokens[i + 1] && tokens[i + 1].type === 'str' ? tokens[i + 1].value : null;
      if (leftLit !== null && leftLit.includes('/')) {
        let j = i + 1;
        while (j < tokens.length && !boundaries.has(tokens[j].value)) j++;
        if (hostTokenWindowHasPropSource(tokens, i + 1, j)) {
          violations.push(`[R1] ${rel}:${t.line}: 禁止在主世界宿主中按具体 propSource='${leftLit}' 分流特判`);
        }
      } else if (rightLit !== null && rightLit.includes('/')) {
        let j = i - 1;
        while (j >= 0 && !boundaries.has(tokens[j].value)) j--;
        if (hostTokenWindowHasPropSource(tokens, j + 1, i)) {
          violations.push(`[R1] ${rel}:${t.line}: 禁止在主世界宿主中按具体 propSource='${rightLit}' 分流特判`);
        }
      }
    }
    if (
      t.type === 'id' &&
      (t.value === 'includes' || t.value === 'startsWith') &&
      tokens[i - 1] && tokens[i - 1].value === '.' &&
      propSourceMemberAt(tokens, i - 2) &&
      tokens[i + 1] && tokens[i + 1].value === '(' &&
      tokens[i + 2] && tokens[i + 2].type === 'str'
    ) {
      const arg = tokens[i + 2].value;
      if (arg.includes('/') && !arg.endsWith('/')) {
        violations.push(`[R1] ${rel}:${t.line}: 禁止在主世界宿主中按具体资产 propSource.${t.value}('${arg}') 分流`);
      }
    }
  }
  return violations;
}

function auditHosts() {
  const violations = [];
  for (const rel of HOST_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const code = fs.readFileSync(abs, 'utf8');
    const parsed = parseCode(code);
    violations.push(...(parsed.ast ? auditHostsAst(rel, parsed.ast) : auditHostsTokens(rel, parsed.tokens)));
  }
  return violations;
}

// ==================== R2: Zone lifecycle bypass + ratcheted bypass detection ====================
function exprReferencesLifecycleBypass(node) {
  let hit = false;
  walkAst(node, (m) => {
    if (m.type === 'Identifier' && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(m.name)) hit = true;
    if (m.type === 'Literal' && typeof m.value === 'string' && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(m.value)) hit = true;
  });
  return hit;
}

function auditZonesAst(rel, ast) {
  const violations = [];
  const bypass = blankCounts(R2_BYPASS_CATEGORIES);
  const aliasNames = new Set();

  walkAst(ast, (n) => {
    if (n.type === 'VariableDeclarator' && n.id && n.id.type === 'Identifier' && n.init && exprReferencesLifecycleBypass(n.init)) {
      aliasNames.add(n.id.name);
    }
    if (
      n.type === 'AssignmentExpression' &&
      n.left && n.left.type === 'Identifier' &&
      n.right && exprReferencesLifecycleBypass(n.right)
    ) {
      aliasNames.add(n.left.name);
    }
  });

  walkAst(ast, (n) => {
    if (n.type === 'AssignmentExpression' && isUserDataMember(n.left)) {
      const prop = getPropName(n.left);
      if (FORBIDDEN_ZONE_UD_WRITES.has(prop)) {
        violations.push(`[R2] ${rel}:${n.loc.start.line}: 禁止在分区中直接向 userData.${prop} 注入局部资产补丁`);
      }
    }
    if (n.type === 'CallExpression' && n.callee.type === 'MemberExpression' && getPropName(n.callee) === 'push') {
      const obj = n.callee.object;
      let directName = null;
      let bypassCat = null;
      if (obj.type === 'Identifier') {
        if (FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(obj.name)) directName = obj.name;
        else if (aliasNames.has(obj.name)) bypassCat = 'aliasedIdentifierPush';
      } else if (obj.type === 'MemberExpression') {
        const p = getPropName(obj);
        if (p && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(p)) directName = p;
        else if (exprReferencesLifecycleBypass(obj)) bypassCat = 'parenthesizedAssignmentPush';
      } else if (exprReferencesLifecycleBypass(obj)) {
        bypassCat = 'parenthesizedAssignmentPush';
      }
      if (directName) {
        violations.push(`[R2] ${rel}:${n.loc.start.line}: 禁止绕过 HKRuntime.lifecycle 直接向 ${directName}.push(...) 注入外挂`);
      } else if (bypassCat) {
        bypass[bypassCat]++;
      }
    }
  });
  return { violations, bypass };
}

function findMatchingOpen(tokens, closeIdx, openChar, closeChar) {
  let depth = 0;
  for (let k = closeIdx; k >= 0; k--) {
    const v = tokens[k].value;
    if (v === closeChar) depth++;
    else if (v === openChar) {
      depth--;
      if (depth === 0) return k;
    }
  }
  return -1;
}

function sliceReferencesLifecycleBypass(tokens, start, end) {
  for (let k = start; k < end; k++) {
    const t = tokens[k];
    if ((t.type === 'id' || t.type === 'str') && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(t.value)) return true;
  }
  return false;
}

function findStatementEnd(tokens, start) {
  let depth = 0;
  for (let k = start; k < tokens.length; k++) {
    const v = tokens[k].value;
    if (v === '(' || v === '[' || v === '{') depth++;
    else if (v === ')' || v === ']' || v === '}') {
      if (depth === 0) return k;
      depth--;
    } else if (depth === 0 && (v === ';' || v === ',')) {
      return k;
    }
  }
  return tokens.length;
}

function auditZonesTokens(rel, tokens) {
  const violations = [];
  const bypass = blankCounts(R2_BYPASS_CATEGORIES);
  const aliasNames = new Set();
  const NON_DECL_KEYWORDS = new Set(['const', 'let', 'var', 'if', 'while', 'for', 'return', 'function', 'class', 'else', 'switch', 'catch']);

  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'id' && FORBIDDEN_ZONE_UD_WRITES.has(t.value)) {
      const p1 = tokens[i - 1];
      const p2 = tokens[i - 2];
      const p3 = tokens[i - 3];
      const nxt = tokens[i + 1];
      if (
        p1 && p1.value === '.' && p2 && p2.value === 'userData' && p3 && p3.value === '.' &&
        nxt && ['=', '+=', '-=', '*=', '/=', '%=', '**=', '&&=', '||=', '??='].includes(nxt.value)
      ) {
        violations.push(`[R2] ${rel}:${t.line}: 禁止在分区中直接向 userData.${t.value} 注入局部资产补丁`);
      }
    }
    if (t.type === 'id' && ['const', 'let', 'var'].includes(t.value)) {
      const nm = tokens[i + 1];
      const eq = tokens[i + 2];
      if (nm && nm.type === 'id' && eq && eq.value === '=') {
        const end = findStatementEnd(tokens, i + 3);
        if (sliceReferencesLifecycleBypass(tokens, i + 3, end)) aliasNames.add(nm.value);
      }
    }
    if (
      t.type === 'id' &&
      tokens[i + 1] && tokens[i + 1].value === '=' &&
      !(tokens[i - 1] && tokens[i - 1].value === '.') &&
      !NON_DECL_KEYWORDS.has(t.value)
    ) {
      const end = findStatementEnd(tokens, i + 2);
      if (sliceReferencesLifecycleBypass(tokens, i + 2, end)) aliasNames.add(t.value);
    }
    if (
      t.type === 'id' && t.value === 'push' &&
      tokens[i - 1] && tokens[i - 1].value === '.' &&
      tokens[i + 1] && tokens[i + 1].value === '('
    ) {
      const objEndIdx = i - 2;
      const objEnd = tokens[objEndIdx];
      if (!objEnd) continue;
      let direct = false;
      let bypassCat = null;
      let directName = null;
      if (objEnd.type === 'id' && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(objEnd.value)) {
        direct = true;
        directName = objEnd.value;
      } else if (objEnd.type === 'id' && aliasNames.has(objEnd.value)) {
        bypassCat = 'aliasedIdentifierPush';
      } else if (objEnd.value === ')') {
        const open = findMatchingOpen(tokens, objEndIdx, '(', ')');
        if (open >= 0 && sliceReferencesLifecycleBypass(tokens, open + 1, objEndIdx)) bypassCat = 'parenthesizedAssignmentPush';
      } else if (objEnd.value === ']') {
        const open = findMatchingOpen(tokens, objEndIdx, '[', ']');
        if (open >= 0) {
          for (let k = open + 1; k < objEndIdx; k++) {
            if ((tokens[k].type === 'str' || tokens[k].type === 'id') && FORBIDDEN_ZONE_LIFECYCLE_BYPASS.has(tokens[k].value)) {
              direct = true;
              directName = tokens[k].value;
            }
          }
        }
      }
      if (direct) {
        violations.push(`[R2] ${rel}:${t.line}: 禁止绕过 HKRuntime.lifecycle 直接向 ${directName}.push(...) 注入外挂`);
      } else if (bypassCat) {
        bypass[bypassCat]++;
      }
    }
  }
  return { violations, bypass };
}

function auditZones() {
  const violations = [];
  const bypassByFile = {};
  for (const rel of ZONE_FILES) {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) continue;
    const code = fs.readFileSync(abs, 'utf8');
    const parsed = parseCode(code);
    const res = parsed.ast ? auditZonesAst(rel, parsed.ast) : auditZonesTokens(rel, parsed.tokens);
    violations.push(...res.violations);
    bypassByFile[rel] = res.bypass;
  }
  return { violations, bypassByFile };
}

// ==================== R4: Shared runtime host-fork anti-patterns ====================
function isParentParentNode(node) {
  if (!node || node.type !== 'MemberExpression' || node.computed) return false;
  if (!node.property || node.property.type !== 'Identifier' || node.property.name !== 'parent') return false;
  return !!(node.object && node.object.type === 'Identifier' && node.object.name === 'parent');
}

function isSceneNode(node) {
  return node && node.type === 'Identifier' && node.name === 'scene';
}

function countR4Ast(ast) {
  const counts = blankCounts(R4_CATEGORIES);
  walkAst(ast, (n) => {
    if (n.type === 'Identifier') {
      if (n.name === '__hkStudio') counts.__hkStudio++;
      if (n.name === 'HIKARI_PROP_STUDIO_MODE') counts.HIKARI_PROP_STUDIO_MODE++;
    }
    if (n.type === 'BinaryExpression' && ['===', '!==', '==', '!='].includes(n.operator)) {
      if ((isParentParentNode(n.left) && isSceneNode(n.right)) || (isParentParentNode(n.right) && isSceneNode(n.left))) {
        counts.parentParentScene++;
      }
    }
    if (n.type === 'CallExpression' && n.callee && n.callee.type === 'Identifier' && n.callee.name === 'requestAnimationFrame') {
      counts.directRequestAnimationFrame++;
    }
  });
  return counts;
}

function countR4Tokens(tokens) {
  const counts = blankCounts(R4_CATEGORIES);
  for (let i = 0; i < tokens.length; i++) {
    const t = tokens[i];
    if (t.type === 'id' && t.value === '__hkStudio') counts.__hkStudio++;
    if (t.type === 'id' && t.value === 'HIKARI_PROP_STUDIO_MODE') counts.HIKARI_PROP_STUDIO_MODE++;
    if (
      t.type === 'id' && t.value === 'parent' &&
      tokens[i + 1] && tokens[i + 1].value === '.' &&
      tokens[i + 2] && tokens[i + 2].value === 'parent' &&
      tokens[i + 3] && ['===', '!==', '==', '!='].includes(tokens[i + 3].value) &&
      tokens[i + 4] && tokens[i + 4].type === 'id' && tokens[i + 4].value === 'scene'
    ) {
      counts.parentParentScene++;
    } else if (
      t.type === 'id' && t.value === 'scene' &&
      tokens[i + 1] && ['===', '!==', '==', '!='].includes(tokens[i + 1].value) &&
      tokens[i + 2] && tokens[i + 2].value === 'parent' &&
      tokens[i + 3] && tokens[i + 3].value === '.' &&
      tokens[i + 4] && tokens[i + 4].value === 'parent'
    ) {
      counts.parentParentScene++;
    }
    if (
      t.type === 'id' && t.value === 'requestAnimationFrame' &&
      tokens[i + 1] && tokens[i + 1].value === '(' &&
      !(tokens[i - 1] && tokens[i - 1].value === '.')
    ) {
      counts.directRequestAnimationFrame++;
    }
  }
  return counts;
}

function auditRuntimeHostFork() {
  const countsByFile = {};
  if (!fs.existsSync(RUNTIME_DIR)) return countsByFile;
  const files = fs.readdirSync(RUNTIME_DIR)
    .filter((name) => name.endsWith('.js') && !RUNTIME_EXCLUDED.has(name))
    .sort();
  for (const name of files) {
    const rel = `core/props/runtime/${name}`;
    const code = fs.readFileSync(path.join(RUNTIME_DIR, name), 'utf8');
    const parsed = parseCode(code);
    countsByFile[rel] = parsed.ast ? countR4Ast(parsed.ast) : countR4Tokens(parsed.tokens);
  }
  return countsByFile;
}

// ==================== Zero-regression ratchet ====================
function loadRatchet() {
  if (!fs.existsSync(RATCHET_PATH)) return { r2Bypass: {}, r4HostFork: {} };
  try {
    return JSON.parse(fs.readFileSync(RATCHET_PATH, 'utf8'));
  } catch (e) {
    throw new Error(`Invalid ratchet baseline ${path.relative(ROOT, RATCHET_PATH)}: ${e.message}`);
  }
}

function enforceRatchet(kind, actualByFile, baselineByFile) {
  const regressions = [];
  const debtDetails = [];
  let actualTotal = 0;
  let baselineTotal = 0;
  const label = kind === 'r2Bypass' ? 'R2-bypass' : 'R4-host-fork';
  const actualMap = actualByFile || {};
  const baselineMap = baselineByFile || {};
  const files = Array.from(new Set([...Object.keys(baselineMap), ...Object.keys(actualMap)])).sort();
  for (const file of files) {
    const base = baselineMap[file] || {};
    const actual = actualMap[file] || {};
    const cats = Array.from(new Set([...Object.keys(base), ...Object.keys(actual)])).sort();
    const parts = [];
    let fileDebt = 0;
    for (const cat of cats) {
      const av = Number(actual[cat] || 0);
      const bv = Number(base[cat] || 0);
      actualTotal += av;
      baselineTotal += bv;
      if (av > bv) {
        regressions.push(`[${label}] ${file} [${cat}] count=${av} > ratchet baseline=${bv}`);
      }
      if (av > 0) {
        fileDebt += av;
        parts.push(`${cat}=${av}`);
      }
    }
    if (fileDebt > 0 || cats.some((c) => Number(base[c] || 0) > 0)) {
      debtDetails.push(`${file}: ${parts.length ? parts.join(',') : '0'}`);
    }
  }
  return { regressions, debtDetails, actualTotal, baselineTotal };
}

// ==================== R5: Stage 4 pack unification redline gate (zero tolerance, no ratchet) ====================
function auditPackUnification() {
  const violations = [];
  const packDir = path.join(ROOT, 'core', 'props');
  const packFiles = fs.existsSync(packDir)
    ? fs.readdirSync(packDir).filter((f) => f.endsWith('.js')).sort()
    : [];
  let legacyTokenHits = 0;
  let rawToonHits = 0;
  for (const name of packFiles) {
    const rel = `core/props/${name}`;
    const lines = fs.readFileSync(path.join(packDir, name), 'utf8').split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      for (const tok of FORBIDDEN_PACK_TOKENS) {
        if (line.includes(tok)) {
          legacyTokenHits++;
          violations.push(`[R5] ${rel}:${i + 1}: 禁止残留旧代别名/私有补丁 '${tok}' -> 请使用 HKProps.bindColliders / HKP.snapToGround`);
        }
      }
      RAW_TOON_CONSTRUCTOR_RE.lastIndex = 0;
      let m;
      while ((m = RAW_TOON_CONSTRUCTOR_RE.exec(line)) !== null) {
        rawToonHits++;
        violations.push(`[R5] ${rel}:${i + 1}: 禁止直构 raw MeshToonMaterial -> 请改用 HKProps.makeToonMat(...) 统一 paint_unified_v1 着色器`);
      }
    }
  }

  const manifestPath = path.join(packDir, 'manifest.json');
  let manifest = null;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (e) {
    violations.push(`[R5] core/props/manifest.json: JSON 解析失败 -> ${e.message}`);
  }
  let manifestItems = 0;
  let manifestPacks = 0;
  let fnNameCovered = 0;
  let mountTypeCovered = 0;
  if (manifest && Array.isArray(manifest.packs)) {
    manifestPacks = manifest.packs.length;
    for (const pack of manifest.packs) {
      for (const item of (pack.items || [])) {
        manifestItems++;
        const id = `${pack.id}/${item.id}`;
        if (typeof item.fnName === 'string' && /^build[A-Za-z0-9_$]+$/.test(item.fnName)) {
          fnNameCovered++;
        } else {
          violations.push(`[R5] core/props/manifest.json:${id}: 缺少合法 fnName (实际=${JSON.stringify(item.fnName)})`);
        }
        if (typeof item.mountType === 'string' && CANONICAL_MOUNT_TYPES.has(item.mountType)) {
          mountTypeCovered++;
        } else {
          violations.push(`[R5] core/props/manifest.json:${id}: mountType 非法或缺失 (实际=${JSON.stringify(item.mountType)})`);
        }
        if (item.variantMountTypes && typeof item.variantMountTypes === 'object') {
          for (const [variant, mt] of Object.entries(item.variantMountTypes)) {
            if (typeof mt !== 'string' || !CANONICAL_MOUNT_TYPES.has(mt)) {
              violations.push(`[R5] core/props/manifest.json:${id}:${variant}: variantMountTypes 值非法 (${JSON.stringify(mt)})`);
            }
          }
        }
      }
    }
    if (manifestItems !== 66) {
      violations.push(`[R5] core/props/manifest.json: 期望 66 个资产族，实际 ${manifestItems}`);
    }
    if (manifestPacks !== 12) {
      violations.push(`[R5] core/props/manifest.json: 期望 12 个资产包，实际 ${manifestPacks}`);
    }
  }
  return {
    violations,
    packsScanned: packFiles.length,
    legacyTokenHits,
    rawToonHits,
    manifestPacks,
    manifestItems,
    fnNameCovered,
    mountTypeCovered,
  };
}

// ==================== R3: 201-variant public prop contract gate ====================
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
        if (typeof ud1.mountType !== 'string' || !CANONICAL_MOUNT_TYPES.has(ud1.mountType)) {
          violations.push(`[R3] ${id}: root.userData.mountType 缺失或非规范 (${JSON.stringify(ud1.mountType)})`);
        }
        if (typeof ud2.mountType !== 'string' || !CANONICAL_MOUNT_TYPES.has(ud2.mountType)) {
          violations.push(`[R3] ${id}: buildById root.userData.mountType 缺失或非规范 (${JSON.stringify(ud2.mountType)})`);
        } else if (ud1.mountType && ud1.mountType !== ud2.mountType) {
          violations.push(`[R3] ${id}: buildXxx vs buildById mountType 分叉 (${ud1.mountType} vs ${ud2.mountType})`);
        }
      }
    }
  }
  return { checked, violations };
}

function main() {
  const skipContracts = process.argv.includes('--ast-only');
  const vHost = auditHosts();
  const zoneRes = auditZones();
  const r4Counts = auditRuntimeHostFork();
  const r5Res = auditPackUnification();
  const cRes = skipContracts ? { checked: 0, violations: [] } : auditPropContracts();
  const ratchet = loadRatchet();
  const r2Ratchet = enforceRatchet('r2Bypass', zoneRes.bypassByFile, ratchet.r2Bypass || {});
  const r4Ratchet = enforceRatchet('r4HostFork', r4Counts, ratchet.r4HostFork || {});
  console.log(
    `[R5_PACK_UNIFICATION] packs=${r5Res.packsScanned}/12 legacyAliases=${r5Res.legacyTokenHits} ` +
    `rawMeshToonMaterial=${r5Res.rawToonHits} manifest=${r5Res.manifestPacks}/12 packs ${r5Res.manifestItems}/66 items ` +
    `fnName=${r5Res.fnNameCovered}/66 mountType=${r5Res.mountTypeCovered}/66 violations=${r5Res.violations.length}`
  );
  console.log(
    `[REDLINE_RATCHET] R2-bypass remaining debt=${r2Ratchet.actualTotal} (baseline=${r2Ratchet.baselineTotal}) | ` +
    `R4-host-fork remaining debt=${r4Ratchet.actualTotal} (baseline=${r4Ratchet.baselineTotal})`
  );
  if (r2Ratchet.debtDetails.length) {
    console.log(`  [REDLINE_RATCHET] R2-bypass debt -> ${r2Ratchet.debtDetails.join(' | ')}`);
  }
  if (r4Ratchet.debtDetails.length) {
    console.log(`  [REDLINE_RATCHET] R4-host-fork debt -> ${r4Ratchet.debtDetails.join(' | ')}`);
  }
  const all = [
    ...vHost,
    ...zoneRes.violations,
    ...cRes.violations,
    ...r5Res.violations,
    ...r2Ratchet.regressions,
    ...r4Ratchet.regressions,
  ];
  if (all.length === 0) {
    console.log(
      `[REDLINE_GATE] PASS | hosts=${HOST_FILES.length} zones=${ZONE_FILES.length} ` +
      `runtime=${Object.keys(r4Counts).length} contracts=${cRes.checked}/201 | ` +
      `R1/directR2/R3/R5=0 | ratchet debt R2-bypass=${r2Ratchet.actualTotal} R4-host-fork=${r4Ratchet.actualTotal}`
    );
    process.exit(0);
  }
  console.error(`[REDLINE_GATE] FAIL (${all.length} violations):`);
  for (const v of all.slice(0, 30)) console.error('  ' + v);
  if (all.length > 30) console.error(`  ... (+${all.length - 30} more)`);
  process.exit(1);
}

main();
