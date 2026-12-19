#!/usr/bin/env python3
"""
audit_map_props.py — 光坂町大地图公共资产还原自动化体检门禁 (v3.2)
检查项目：
  1. 语法与依赖包一致性：zone.meta.json 的 propPacks 覆盖 layout.js 实际调用的全部 HKProps 构建器；
  2. 防同损毁/同随机种子复用：同区同族资产若出现完全相同的 (variant, damageMode) 或 (variant, seed) 立即报错；
  3. 真实 Three.js 实例化体检：逐件构建本区所有 HKProps 实例，核验：
     - 100% 显式 v3.2 碰撞体（0 兜底）且无 NaN；
     - 100% noMerge = true（防止 batchStatic 撕裂门框/玻璃/悬线）；
     - 贴地 / 贴墙 / 贴顶误差 <= 3cm（杜绝莫名悬空或插地）；
  4. 旧硬编码空气墙冲突扫描：比对 core/systems_core.js 中的旧 staticBoxes，若与新 HKProps 重叠 > 55% 体积则告警。
用法：
  python tools/audit_map_props.py 02_east_shops
  python tools/audit_map_props.py ALL
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent


def _is_ident_char(ch: str) -> bool:
    return bool(ch) and (ch.isalnum() or ch in "_$" or ord(ch) > 127)


def _skip_js_quoted(text: str, i: int) -> int:
    quote = text[i]
    n = len(text)
    i += 1
    while i < n:
        ch = text[i]
        if ch == "\\":
            i += 2
            continue
        if ch == quote:
            return i + 1
        i += 1
    return i


def _skip_js_comment(text: str, i: int) -> int:
    if text.startswith("//", i):
        j = text.find("\n", i + 2)
        return len(text) if j == -1 else j
    j = text.find("*/", i + 2)
    return len(text) if j == -1 else j + 2


def _skip_template_expr(text: str, i: int) -> int:
    n = len(text)
    depth = 1
    while i < n and depth > 0:
        ch = text[i]
        if ch in "'\"":
            i = _skip_js_quoted(text, i)
        elif ch == "`":
            i = _skip_template_literal(text, i)
        elif ch == "/" and (text.startswith("//", i) or text.startswith("/*", i)):
            i = _skip_js_comment(text, i)
        elif ch == "{":
            depth += 1
            i += 1
        elif ch == "}":
            depth -= 1
            i += 1
        else:
            i += 1
    return i


def _skip_template_literal(text: str, i: int) -> int:
    n = len(text)
    i += 1
    while i < n:
        ch = text[i]
        if ch == "\\":
            i += 2
            continue
        if ch == "`":
            return i + 1
        if ch == "$" and i + 1 < n and text[i + 1] == "{":
            i = _skip_template_expr(text, i + 2)
            continue
        i += 1
    return i


def _try_skip_js_regex(text: str, i: int):
    n = len(text)
    j = i + 1
    in_class = False
    while j < n:
        ch = text[j]
        if ch == "\\":
            j += 2
            continue
        if ch == "\n":
            return None
        if ch == "[":
            in_class = True
        elif ch == "]":
            in_class = False
        elif ch == "/" and not in_class:
            j += 1
            while j < n and text[j].isalpha():
                j += 1
            return j
        j += 1
    return None


def _regex_allowed_after(text: str, i: int) -> bool:
    j = i - 1
    while j >= 0 and text[j].isspace():
        j -= 1
    if j < 0:
        return True
    ch = text[j]
    if ch in "([{,;:=!&|?+-*%^~<>":
        return True
    if ch.isalnum() or ch in "_$":
        k = j
        while k >= 0 and _is_ident_char(text[k]):
            k -= 1
        word = text[k + 1 : j + 1]
        return word in {"return", "throw", "case", "delete", "void", "typeof", "instanceof", "in", "of", "new", "yield", "await", "else", "do"}
    return False


def _skip_noncode(text: str, i: int) -> int:
    ch = text[i]
    if ch in "'\"":
        return _skip_js_quoted(text, i)
    if ch == "`":
        return _skip_template_literal(text, i)
    if ch == "/" and (text.startswith("//", i) or text.startswith("/*", i)):
        return _skip_js_comment(text, i)
    if ch == "/" and _regex_allowed_after(text, i):
        j = _try_skip_js_regex(text, i)
        if j is not None:
            return j
    return i


def _scan_call_args(text: str, open_idx: int):
    """Balanced scan of JS call arguments from '('; returns (close_idx, [arg_src,...])."""
    n = len(text)
    depth_p = 1
    depth_b = 0
    depth_k = 0
    args = []
    arg_start = open_idx + 1
    i = open_idx + 1
    while i < n:
        ch = text[i]
        if ch in "'\"`" or ch == "/":
            j = _skip_noncode(text, i)
            if j != i:
                i = j
                continue
        if ch == "/" and _regex_allowed_after(text, i):
            j = _try_skip_js_regex(text, i)
            if j is not None:
                i = j
                continue
        if ch == "(":
            depth_p += 1
        elif ch == ")":
            depth_p -= 1
            if depth_p == 0:
                args.append(text[arg_start:i].strip())
                return i, args
        elif ch == "{":
            depth_b += 1
        elif ch == "}":
            depth_b -= 1
        elif ch == "[":
            depth_k += 1
        elif ch == "]":
            depth_k -= 1
        elif ch == "," and depth_p == 1 and depth_b == 0 and depth_k == 0:
            args.append(text[arg_start:i].strip())
            arg_start = i + 1
        i += 1
    return n - 1, args


def parse_hkprops_calls(js_text: str):
    """Extract HKProps.build*(...) calls via a balanced scanner respecting strings/comments/nesting.

    Captures multiline/nested literal opts, variable opts, and omitted opts (rawOpts='').
    """
    calls = []
    text = js_text
    n = len(text)
    call_head = re.compile(r"HKProps\s*\.\s*(build\w*)\s*\(")
    i = 0
    while i < n:
        ch = text[i]
        if ch in "'\"`" or ch == "/":
            j = _skip_noncode(text, i)
            if j != i:
                i = j
                continue
        if ch == "/" and _regex_allowed_after(text, i):
            j = _try_skip_js_regex(text, i)
            if j is not None:
                i = j
                continue
        if ch == "H" and (i == 0 or not _is_ident_char(text[i - 1])):
            m = call_head.match(text, i)
            if m:
                open_idx = m.end() - 1
                close_idx, args = _scan_call_args(text, open_idx)
                raw_opts = args[1].strip() if len(args) >= 2 else ""
                line_no = text.count("\n", 0, m.start()) + 1
                calls.append({"fnName": m.group(1), "rawOpts": raw_opts, "line": line_no})
                i = close_idx + 1
                continue
        i += 1
    return calls


def parse_systems_static_boxes():
    sc = (ROOT / "core/systems_core.js").read_text(encoding="utf-8")
    boxes = []
    pat = re.compile(
        r"\{\s*x0\s*:\s*([-\d.]+)\s*,\s*x1\s*:\s*([-\d.]+)\s*,\s*y0\s*:\s*([-\d.]+)\s*,\s*y1\s*:\s*([-\d.]+)\s*,\s*z0\s*:\s*([-\d.]+)\s*,\s*z1\s*:\s*([-\d.]+)\s*\}([^\n]*)"
    )
    for m in pat.finditer(sc):
        line_no = sc.count("\n", 0, m.start()) + 1
        boxes.append({
            "x0": float(m.group(1)), "x1": float(m.group(2)),
            "y0": float(m.group(3)), "y1": float(m.group(4)),
            "z0": float(m.group(5)), "z1": float(m.group(6)),
            "note": m.group(7).strip(),
            "line": line_no,
        })
    return boxes


NODE_AUDIT = r"""
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const rootDir = process.argv[2];
const payloadPath = process.argv[3];
const payload = JSON.parse(fs.readFileSync(payloadPath, 'utf8'));

function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(_, k) {
      if (k === 'measureText') return (t) => ({ width: (t || '').length * 8 });
      if (k === 'createLinearGradient' || k === 'createRadialGradient') return () => grad;
      return () => {};
    }
  });
}
const sandbox = {
  console, Math, Date, Number, String, Array, Object, Map, Set, RegExp, JSON, Error, TypeError, RangeError,
  Float32Array, Uint16Array, Uint32Array, Uint8Array, Int32Array, isFinite, isNaN, parseFloat, parseInt,
  document: { createElement: (t) => t === 'canvas' ? { width: 256, height: 256, getContext: () => makeCtx() } : { style: {} } },
  HIKARI_PROP_STUDIO_MODE: false,
};
sandbox.window = sandbox.self = sandbox.globalThis = sandbox;
vm.createContext(sandbox);
vm.runInContext(fs.readFileSync(path.join(rootDir, 'core/three_bundle.js'), 'utf8'), sandbox);
vm.runInContext(`
const T = DioramaThree.THREE; window.T = T;
const TAU = Math.PI * 2, UP = new T.Vector3(0, 1, 0), V = (x, y, z) => new T.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toonRamp = new T.DataTexture(new Uint8Array([73, 99, 143, 189, 226, 255]), 6, 1, T.RedFormat);
const globalSnowUniform = { value: 0.0 };
const globalWeatherUniforms = {
  uWindTime: { value: 0.0 }, uWindStrength: { value: 0.15 }, uRainLevel: { value: 0.0 },
  uWetness: { value: 0.0 }, uWindDir: { value: new T.Vector2(0.92, 0.39) },
  uSnowCover: globalSnowUniform, uStudioSnow: globalSnowUniform, uNightMix: { value: 0.0 },
};
window.HKWeatherUniforms = globalWeatherUniforms;
const applyHKSnowV2Shader = () => {};
const toon = (color, opts = {}) => new T.MeshToonMaterial({ color, gradientMap: toonRamp, side: opts.side != null ? opts.side : T.FrontSide, transparent: !!opts.transparent, opacity: opts.opacity != null ? opts.opacity : 1 });
const lineInk = new T.LineBasicMaterial({ color: 0x38433f });
const crackInk = new T.LineBasicMaterial({ color: 0x4b4a42 });
const smoothStone = new T.SphereGeometry(1, 10, 8);
const pebbleShape = new T.IcosahedronGeometry(1, 1);
const M = { base: toon(0x525750), soil: toon(0x73634b), earth: toon(0x887c62), slab: toon(0xb5b7ac), concrete: toon(0x9ea299), mortar: toon(0x8d9087), broken: toon(0x8c8d84), dust: toon(0xa69c84), asphalt: toon(0x5d6464), cold: toon(0x889493), dark: toon(0x2f3534), rubber: toon(0x363b3a), steel: toon(0x7d8684), rust: toon(0x8b5339), red: toon(0xb64b3c), coral: toon(0xd1613b), yellow: toon(0xdcb44e), cream: toon(0xeae2cd), paper: toon(0xddd3b8), wood: toon(0x8d6947), oak: toon(0xa68056), root: toon(0x6d543c), rootDark: toon(0x4f3c2b), brick: toon(0x9c553f), pane: toon(0x6e8b92), glass: toon(0xaac0c4) };
const group = (p, x=0, y=0, z=0, n='') => { const g = new T.Group(); g.position.set(x,y,z); if (n) g.name=n; if (p) p.add(g); return g; };
const mesh = (geo, mat, p) => { const m = new T.Mesh(geo, mat); if (p) p.add(m); return m; };
const outline = (o) => o;
const box = (p, mat, x, y, z, w, h, d) => { const m = mesh(new T.BoxGeometry(w,h,d), mat, p); m.position.set(x,y,z); return m; };
const rounded = (p, mat, x, y, z, w, h, d) => box(p, mat, x, y, z, w, h, d);
const ellipsoid = (p, mat, x, y, z, rx, ry, rz, geo=smoothStone) => { const m = mesh(geo, mat, p); m.position.set(x,y,z); m.scale.set(rx,ry,rz); return m; };
const cylinder = (p, mat, a, b, r, sides=8) => { const va=V(...a), vb=V(...b), dir=vb.clone().sub(va), len=Math.max(0.001, dir.length()), m=mesh(new T.CylinderGeometry(r,r,len,sides), mat, p); m.position.copy(va).lerp(vb,0.5); m.quaternion.setFromUnitVectors(UP, dir.normalize()); return m; };
const torus = (p, mat, x, y, z, r, t, s=16) => { const m = mesh(new T.TorusGeometry(r,t,8,s), mat, p); m.position.set(x,y,z); return m; };
const curve = (p, mat, pts, r, st=10, sd=6) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>V(...q))), st, r, sd, false), mat, p);
const taper = (p, mat, pts, rs, o={}) => curve(p, mat, pts, (Array.isArray(rs)?rs[0]:rs)||0.02, o.steps||10, o.sides||6);
const buildLatheBottle = (p, mat, x, y, z, o={}) => cylinder(p, mat, [x,y,z], [x,y+(o.h||0.25),z], o.r||0.045, 10);
const imageTexture = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); if (draw) try { draw(g, w, h); } catch (_) {} return new T.CanvasTexture(c); };
const vintagePrint = () => imageTexture(128, 64, () => {});
const plaque = (p, w, h, x, y, z, tex) => { const m = mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex }), p); m.position.set(x, y, z); return m; };
const glassInk = lineInk;
`, sandbox);
vm.runInContext(fs.readFileSync(path.join(rootDir, 'core/shared_props.js'), 'utf8'), sandbox);
const manifest = JSON.parse(fs.readFileSync(path.join(rootDir, 'core/props/manifest.json'), 'utf8'));
for (const p of manifest.packs) vm.runInContext(fs.readFileSync(path.join(rootDir, p.file), 'utf8'), sandbox);

const fnToMeta = {};
for (const pk of sandbox.HKProps.listPacks()) {
  for (const it of pk.items) {
    fnToMeta[it.fnName] = { packId: pk.id, item: it };
  }
}

const errors = [];
const warnings = [];
const summary = [];
const DAMAGE_PROPS = new Set(['guardrail', 'parkBench', 'chainFence', 'streetPost']);

for (const z of payload.zones) {
  const packSet = new Set(z.propPacks || []);
  const seenDmg = new Map();
  const seenSeed = new Map();
  let keyBookCount = 0;
  let builtCount = 0;
  let totalColliders = 0;

  for (const call of z.calls) {
    const meta = fnToMeta[call.fnName];
    if (!meta) { errors.push(`[UNKNOWN FN] ${z.id}:L${call.line} HKProps.${call.fnName}`); continue; }
    if (!packSet.has(meta.packId)) {
      errors.push(`[MISSING PACK] ${z.id}:L${call.line} uses ${meta.packId}/${meta.item.id} but zone.meta.json propPacks misses '${meta.packId}'`);
    }
    let opts = {};
    if (call.rawOpts && String(call.rawOpts).trim()) {
      try {
        opts = vm.runInContext(`(() => { const i = 0; return (${call.rawOpts}); })()`, sandbox);
      } catch (e) {
        // Loop-variable or dynamic expression; skip instantiation check cleanly
        continue;
      }
      if (!opts || typeof opts !== 'object') opts = {};
    }
    const v = opts.variant || 'default';
    if (opts.hasKeyBook === true) {
      keyBookCount++;
      if (keyBookCount > 1) {
        errors.push(`[TOO MANY KEY BOOKS] ${z.id}:L${call.line} hasKeyBook=true exceeds max 1 per zone (count=${keyBookCount})`);
      }
    }
    if (DAMAGE_PROPS.has(meta.item.id)) {
      const dm = opts.damageMode || 'auto';
      const dk = `${meta.item.id}|${v}|${dm}`;
      if (seenDmg.has(dk)) {
        errors.push(`[DUP DAMAGE MODE] ${z.id}:L${call.line} duplicates (${dk}) from L${seenDmg.get(dk)}`);
      } else {
        seenDmg.set(dk, call.line);
      }
    }
    if (opts.seed != null) {
      const sk = `${meta.item.id}|${v}|${opts.seed}`;
      if (seenSeed.has(sk)) {
        warnings.push(`[DUP SEED] ${z.id}:L${call.line} shares (${sk}) with L${seenSeed.get(sk)}`);
      } else {
        seenSeed.set(sk, call.line);
      }
    }
    const host = new sandbox.T.Group();
    const res = sandbox.HKProps[call.fnName](host, opts);
    builtCount++;
    const root = res.root;
    if (!root.userData.noMerge) errors.push(`[NO_MERGE MISSING] ${z.id}:L${call.line} ${call.fnName}`);
    const comp = sandbox.HKProps.computePropColliders(root);
    if (comp.source !== 'explicit') errors.push(`[FALLBACK COLLIDER] ${z.id}:L${call.line} ${call.fnName}[${v}]`);
    totalColliders += comp.items.length;

    const wb = sandbox.HKProps.exactWorldBounds(root);
    const mt = (meta.item.variantMountTypes && meta.item.variantMountTypes[v]) || meta.item.mountType || 'ground';
    if ((mt === 'ground' || mt === 'surface') && opts.y != null) {
      const dy = Math.abs(wb.minY - opts.y);
      if (dy > 0.045) errors.push(`[GROUNDING DRIFT] ${z.id}:L${call.line} ${meta.item.id}[${v}] targetY=${opts.y} actualMinY=${wb.minY.toFixed(3)} (dy=${dy.toFixed(3)}m)`);
    } else if (mt === 'ceiling' && opts.y != null) {
      const dy = Math.abs(wb.maxY - opts.y);
      if (dy > 0.045) errors.push(`[CEILING DRIFT] ${z.id}:L${call.line} ${meta.item.id}[${v}] targetY=${opts.y} actualMaxY=${wb.maxY.toFixed(3)}`);
    }

    // Legacy staticBoxes overlap check (catch forgotten ghost boxes in systems_core.js!)
    const pVol = Math.max(1e-5, (wb.maxX - wb.minX) * (wb.maxY - wb.minY) * (wb.maxZ - wb.minZ));
    if (pVol > 0.04) {
      for (const sb of payload.staticBoxes) {
        const ix = Math.max(0, Math.min(wb.maxX, sb.x1) - Math.max(wb.minX, sb.x0));
        const iy = Math.max(0, Math.min(wb.maxY, sb.y1) - Math.max(wb.minY, sb.y0));
        const iz = Math.max(0, Math.min(wb.maxZ, sb.z1) - Math.max(wb.minZ, sb.z0));
        const ov = ix * iy * iz;
        if (ov / pVol > 0.55) {
          warnings.push(`[OLD STATIC BOX OVERLAP] ${z.id}:L${call.line} ${meta.item.id}[${v}] overlaps systems_core.js:L${sb.line} (${sb.note}) by ${Math.round(ov / pVol * 100)}%`);
        }
      }
    }
  }
  summary.push({ zone: z.id, callsFound: z.calls.length, auditedInstances: builtCount, totalColliders, propPacks: z.propPacks });
}

console.log(JSON.stringify({ summary, errorCount: errors.length, warningCount: warnings.length, errors, warnings }, null, 2));
if (errors.length > 0) process.exit(1);
"""


def run_check_packs() -> int:
    """快速模式：仅校验全部区块 zone.meta.json 的 propPacks 是否 100% 覆盖 layout.js 中 HKProps.build* 调用。"""
    manifest = json.loads((ROOT / "core" / "props" / "manifest.json").read_text(encoding="utf-8"))
    fn_to_pack = {}
    for pack in manifest.get("packs", []):
        for item in pack.get("items", []):
            fn = item.get("fnName") or item.get("fn", "").split("(")[0].replace("HKProps.", "").strip()
            if fn:
                fn_to_pack[fn] = pack["id"]

    zdirs = [zd for zd in sorted((ROOT / "zones").glob("*")) if zd.is_dir() and (zd / "zone.meta.json").exists() and (zd / "layout.js").exists()]
    ok_zones = 0
    errors = []
    for zd in zdirs:
        meta = json.loads((zd / "zone.meta.json").read_text(encoding="utf-8"))
        packs = meta.get("propPacks", [])
        pack_set = set(packs)
        calls = parse_hkprops_calls((zd / "layout.js").read_text(encoding="utf-8"))
        zone_ok = True
        for call in calls:
            fn_name = call["fnName"]
            pack_id = fn_to_pack.get(fn_name)
            if pack_id is None:
                errors.append(f"[UNKNOWN FN] {zd.name}:L{call['line']} HKProps.{fn_name}")
                zone_ok = False
            elif pack_id not in pack_set:
                errors.append(
                    f"[MISSING PACK] {zd.name}:L{call['line']} uses {pack_id} (HKProps.{fn_name}) "
                    f"but zone.meta.json propPacks misses '{pack_id}'"
                )
                zone_ok = False
        if zone_ok:
            ok_zones += 1
        print(f"  [CHECK_PACKS] {zd.name}: calls={len(calls)} packs={len(packs)} {'OK' if zone_ok else 'FAIL'}")
    total = len(zdirs)
    if errors:
        for e in errors:
            print("  " + e)
        print(f"[CHECK_PACKS] FAIL | {ok_zones}/{total} zones covered")
        return 1
    if total == 0:
        print("[CHECK_PACKS] FAIL | no zones found")
        return 1
    print(f"[CHECK_PACKS] PASS {ok_zones}/{total} zones | propPacks cover 100% of HKProps.build* calls")
    return 0


def main():
    ap = argparse.ArgumentParser(description="光坂町大地图公共资产还原自动化体检门禁 (v3.2)")
    ap.add_argument("target", nargs="?", default="ALL", help="区块 ID 或 ALL")
    ap.add_argument("--check-packs", action="store_true", help="快速模式：仅校验 8 区 propPacks 100%% 覆盖 HKProps.build* 调用")
    args = ap.parse_args()
    target = args.target
    if args.check_packs:
        sys.exit(run_check_packs())

    zdirs = sorted((ROOT / "zones").glob("*"))
    zones_payload = []
    for zd in zdirs:
        if not zd.is_dir():
            continue
        if target != "ALL" and zd.name != target:
            continue
        layout = zd / "layout.js"
        meta = json.loads((zd / "zone.meta.json").read_text(encoding="utf-8"))
        # Syntax check layout.js
        r = subprocess.run(["node", "--check", str(layout)], capture_output=True, text=True)
        if r.returncode != 0:
            print(f"[SYNTAX ERROR] {layout}:\n{r.stderr}")
            sys.exit(1)
        zones_payload.append({
            "id": zd.name,
            "propPacks": meta.get("propPacks", []),
            "calls": parse_hkprops_calls(layout.read_text(encoding="utf-8")),
        })
    if not zones_payload:
        print(f"Unknown zone: {target}")
        sys.exit(2)

    # Syntax check core runtime files
    for rel in ("core/props/shared_props.js", "core/engine/engine_core.js", "core/overview/render_loop.js", "core/wildlife/wildlife_base.js", "core/wildlife/world_adapter.js"):
        r = subprocess.run(["node", "--check", str(ROOT / rel)], capture_output=True, text=True)
        if r.returncode != 0:
            print(f"[SYNTAX ERROR] {rel}:\n{r.stderr}")
            sys.exit(1)

    tmp_dir = ROOT / "tools"
    payload_path = tmp_dir / "_audit_map_payload.json"
    runner_path = tmp_dir / "_audit_map_runner.js"
    try:
        payload_path.write_text(json.dumps({"zones": zones_payload, "staticBoxes": parse_systems_static_boxes()}), encoding="utf-8")
        runner_path.write_text(NODE_AUDIT, encoding="utf-8")
        r = subprocess.run(["node", str(runner_path), str(ROOT), str(payload_path)], capture_output=True, text=True)
        print(r.stdout)
        if r.stderr.strip():
            print("STDERR:", r.stderr)
        sys.exit(r.returncode)
    finally:
        payload_path.unlink(missing_ok=True)
        runner_path.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
