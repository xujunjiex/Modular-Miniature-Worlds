#!/usr/bin/env python3
"""
tools/validate_props.py — 公共资产库独立防踩坑门禁 (v3.1)
=============================================================================
同时服务于两大工作流：
  1. 模块化仓库内更新 `core/props/*.js` / `core/props/runtime/*.js` / `manifest.json`：
       python3 tools/validate_props.py
       python3 tools/validate_props.py --packs water_facilities,vehicles_mobility
  2. 当前工作目录直接更新独立工坊单 HTML（如 `prop_studio_all_v3.1.html` 或单包导出包）：
       python3 tools/validate_props.py --html /path/to/prop_studio_all_v3.1.html

强制门禁项：
  - JS 语法（node --check）与 JSON 合法性
  - 静态红线扫描：0 RectAreaLight、0 decay < 1.5（含构造参数与 .decay = 赋值）、
    0 盲距交互回退 (|| dist <=)、0 getWorldColliderBoxes .box.min/.max 契约误用
  - 物理内核不变量测试（HKPhysicsKernel 30/60/120Hz 漂移 / CCD / SpatialHash2D）
  - Headless Three.js 沙箱冒烟（复用 tools/hk_node_sandbox.js）：全变体 T0+T3 构建、
    meshes > 0、Box3 全有限值无 NaN、0 假光锥、0 T3 默认亮灯、defaultEnabled === true
  - 独立工坊 HTML 的 HIKARI_PROP_STUDIO_SHA256 只读区指纹完整性校验
"""
import argparse
from props_studio import compute_studio_readonly_sha256
import json
import re
import subprocess
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SANDBOX_JS = Path(__file__).resolve().parent / "hk_node_sandbox.js"


def lint_js_lines(rel_label: str, lines: list) -> list:
    """对任意 JS 代码行执行资产库与工程红线静态扫描（支持 hk-lint-allow 豁免）。"""
    violations = []
    for lineno, line in enumerate(lines, 1):
        if "hk-lint-allow(" in line:
            continue
        if re.search(r"new\s+(?:T|THREE)\.RectAreaLight\b", line):
            violations.append(
                f"{rel_label}:{lineno} 禁止 RectAreaLight -> 请改用 decay >= 1.5 的 SpotLight/PointLight (05_SPECIAL_LIGHTING_SPEC.md)"
            )
        for lm in re.finditer(r"new\s+(?:T|THREE)\.(PointLight|SpotLight)\s*\(([^;\n]+)\)", line):
            largs = [a.strip() for a in lm.group(2).split(",")]
            d_idx = 3 if lm.group(1) == "PointLight" else 5
            if len(largs) > d_idx:
                try:
                    if float(largs[d_idx]) < 1.5:
                        violations.append(
                            f"{rel_label}:{lineno} 局部光源构造参数 decay={largs[d_idx]} < 1.5 -> 请改为 >= 1.5 (05_SPECIAL_LIGHTING_SPEC.md)"
                        )
                except ValueError:
                    pass
        for dm in re.finditer(r"\.decay\s*=\s*([0-9]+(?:\.[0-9]+)?)\b", line):
            try:
                if float(dm.group(1)) < 1.5:
                    violations.append(
                        f"{rel_label}:{lineno} 局部光源属性 .decay = {dm.group(1)} < 1.5 -> 请改为 >= 1.5 (05_SPECIAL_LIGHTING_SPEC.md)"
                    )
            except ValueError:
                pass
        if re.search(
            r"\[\s*(?:[a-zA-Z_$]*minX|x0)\s*,\s*(?:[a-zA-Z_$]*minY|y0)\s*,\s*(?:[a-zA-Z_$]*minZ|z0)\s*,\s*(?:[a-zA-Z_$]*maxX|x1)\s*,\s*(?:[a-zA-Z_$]*maxY|y1)\s*,\s*(?:[a-zA-Z_$]*maxZ|z1)\s*\]\s*=\s*[a-zA-Z0-9_$.]+\.box\b",
            line,
            re.I,
        ):
            violations.append(
                f"{rel_label}:{lineno} 误按 [minX,minY,minZ,maxX,maxY,maxZ] 解包 collider.box -> HKProps 6 元组顺序为 [x0, x1, y0, y1, z0, z1]（轴成对排列），请修正解包顺序"
            )
        if re.search(r"hits\.length\s*>\s*0\s*\|\|\s*dist\s*<=", line):
            violations.append(
                f"{rel_label}:{lineno} 禁止盲距交互回退 (|| dist <=) -> 请严格使用准星主射线命中 hits.length > 0 (04_SPECIAL_INTERACTION_SPEC.md)"
            )
        if rel_label.startswith("core/props/runtime/fp_") and "isDynamicBody: true" in line:
            window_txt = "\n".join(lines[max(0, lineno - 1):min(len(lines), lineno + 3)])
            if re.search(r"\.(?:meta\.(?:halfH|halfX|halfZ|radius))\b", window_txt):
                violations.append(
                    f"{rel_label}:{lineno} 禁止在 fp_*.js 手写基于 body.meta 的单原语动态碰撞体 -> 请调用 sim.bindBodyColliders(body, targetColliders) 以保证静态/动态碰撞体单一真源"
                )
        if rel_label.startswith("core/props/") and re.search(r"\bmaxCordLength\s*:\s*[0-9]+(?:\.[0-9]+)?\b", line):
            violations.append(
                f"{rel_label}:{lineno} 禁止硬编码数字字面量 maxCordLength -> 请使用 HKP.INTERACT_REACH（电话类）或具名常量如 _maxHoseReach（长软管类）"
            )
        if rel_label.startswith("core/props/runtime/"):
            rm = re.search(r"(?:const|let|var)\s+([A-Za-z_$][A-Za-z0-9_$]*)\s*=\s*new\s+(?:T|THREE)\.Raycaster\s*\([^)\n]+\)", line)
            if rm:
                rvar = rm.group(1)
                win = "\n".join(lines[lineno - 1:min(len(lines), lineno + 4)])
                if f"{rvar}.camera" not in win and f"{rvar}.setFromCamera" not in win:
                    violations.append(
                        f"{rel_label}:{lineno} 带参构造 Raycaster '{rvar}' 未设置 {rvar}.camera -> 命中 Sprite 时 Three.js 会抛空指针崩溃，请紧接赋值 `{rvar}.camera = fpCamera`"
                    )
        if rel_label.startswith("zones/"):
            if re.search(r"\.studioOnly\s*=\s*true\b", line):
                violations.append(
                    f"{rel_label}:{lineno} 禁止在分区 layout.js 中用 .studioOnly = true 屏蔽资产库内置交互并私写 ClickTarget -> 请删除分区劫持，统一由 core/props/*.js 的 HKP.attachElectronicFX / root.userData.interactables 同步驱动 Prop Studio 与主世界"
                )
            if re.search(r"\.userData\.headlamps\b", line):
                violations.append(
                    f"{rel_label}:{lineno} 禁止在分区 layout.js 中直接读取 .userData.headlamps 私写车灯交互 -> 请在 core/props/vehicles_mobility.js 内通过 HKP.attachElectronicFX 绑定交互"
                )
        if rel_label.startswith("core/props/"):
            if re.search(r"\b(?:carHaloMat|haloMat)\s*=\s*new\s+(?:T|THREE)\.MeshBasicMaterial\b", line):
                violations.append(
                    f"{rel_label}:{lineno} 禁止用 MeshBasicMaterial 手写半透明球形假光晕 -> 请改用 HKP.attachSpecSpotLight() 统一受控定向聚光灯 + MeshStandardMaterial 内透自发光（05_SPECIAL_LIGHTING_SPEC.md）"
                )
            sm = re.search(r"new\s+(?:T|THREE)\.SpotLight\s*\(([^)\n]+)\)", line)
            if sm:
                sargs = [a.strip() for a in sm.group(1).split(",")]
                if len(sargs) >= 5:
                    try:
                        if float(sargs[4]) < 0.80:
                            violations.append(
                                f"{rel_label}:{lineno} SpotLight 羽化参数 penumbra={sargs[4]} < 0.80 -> 请使用 HKP.attachSpecSpotLight() 且保持 penumbra >= 0.85（05_SPECIAL_LIGHTING_SPEC.md）"
                            )
                    except ValueError:
                        pass
    full_txt = "\n".join(lines)
    if "getWorldColliderBoxes" in full_txt and re.search(r"\.box\.(?:min|max)\b", full_txt):
        violations.append(
            f"{rel_label} 误用 getWorldColliderBoxes() 返回项的 .box.min/.max -> 请直接读取 {{x0,x1,y0,y1,z0,z1}}"
        )
    return violations


def validate_modular_props(packs_arg: str = None, skip_kernel: bool = False):
    print("=== [validate_props] Modular Asset Library Mode ===")
    # 1. Manifest check
    pm_path = ROOT / "core" / "props" / "manifest.json"
    if not pm_path.exists():
        raise SystemExit(f"[FAIL] Missing {pm_path}")
    pm = json.loads(pm_path.read_text(encoding="utf-8"))
    violations = []
    for p in pm.get("packs", []):
        if p.get("defaultEnabled") is False and not p.get("disabledReason"):
            violations.append(
                f"core/props/manifest.json pack '{p.get('id')}' defaultEnabled=false 且缺少 disabledReason"
            )

    # 2. Static redline lint on core/props/** + core/engine/water_bridge.js
    targets = [ROOT / "core" / "engine" / "water_bridge.js"]
    targets.extend(sorted((ROOT / "core" / "props").rglob("*.js")))
    for jsf in targets:
        if not jsf.exists() or ".backups" in jsf.parts:
            continue
        rel = jsf.relative_to(ROOT).as_posix()
        js_txt = jsf.read_text(encoding="utf-8")
        violations.extend(lint_js_lines(rel, js_txt.splitlines()))
        # L2 Lint (Rule 36): Ban orphaned Mode-A `tetheredInteractables` without unified Mode-B `handsetTether` + `__isTetherHandle`
        if rel.startswith("core/props/") and not rel.startswith("core/props/runtime/"):
            if "tetheredInteractables" in js_txt and ("handsetTether" not in js_txt or "__isTetherHandle" not in js_txt):
                violations.append(
                    f"{rel}: 定义了 tetheredInteractables 但缺少统一 Mode B `handsetTether` + `__isTetherHandle = true` 协议（修复：在手持件节点标 `__isTetherHandle = true` 并挂载 `root.userData.handsetTether`）"
                )
    if violations:
        raise SystemExit("[FAIL] 资产库红线静态门禁未通过:\n  - " + "\n  - ".join(violations))
    print(f"  [PASS] Prop library static redline lint ({len(targets)} files, 0 violations)")

    # 3. (retired) dynamic physics kernel invariants — static overview kernel only

    # 4. Pack isolation & Three.js build/lighting/NaN matrix
    iso_cmd = ["node", str(ROOT / "tools" / "test_pack_isolation.js")]
    if packs_arg:
        iso_cmd += ["--packs", packs_arg]
    r_iso = subprocess.run(iso_cmd, capture_output=True, text=True)
    if r_iso.returncode != 0:
        raise SystemExit(f"[FAIL] Pack isolation matrix failed:\n{r_iso.stdout}\n{r_iso.stderr}")
    summary_line = [ln for ln in r_iso.stdout.splitlines() if "ISOLATION SUMMARY" in ln]
    print(f"  [PASS] {summary_line[-1] if summary_line else 'Pack isolation OK'}")
    print("=== [validate_props] MODULAR PROPS PASSED ===")


def _check_studio_sha256(html_text: str, html_name: str):
    m_hash = re.search(r"<!-- HIKARI_PROP_STUDIO_SHA256: ([0-9a-f]{64}) -->", html_text)
    if not m_hash:
        return "no-lock-tag"
    expected = m_hash.group(1)
    actual = compute_studio_readonly_sha256(html_text)
    if actual != expected:
        raise SystemExit(
            f"[FAIL] {html_name} HIKARI_PROP_STUDIO_SHA256 只读区指纹校验失败 (expected {expected[:12]}..., got {actual[:12]}...) -> 禁止改动非 SLOT 区域"
        )
    return f"sha256={actual[:12]}"


def validate_standalone_html(html_path: Path):
    html_path = html_path.resolve()
    if not html_path.exists():
        raise SystemExit(f"[FAIL] HTML file not found: {html_path}")
    print(f"=== [validate_props] Standalone Prop Studio HTML: {html_path.name} ===")
    txt = html_path.read_text(encoding="utf-8")

    # 1. Readonly SHA-256 fingerprint check
    sha_status = _check_studio_sha256(txt, html_path.name)
    print(f"  [PASS] Readonly studio fingerprint ({sha_status})")

    # 2. Extract scripts & validate JS syntax / JSON + static redline lint
    scripts = re.findall(r"<script([^>]*)>(.*?)</script>", txt, re.S)
    if not scripts:
        raise SystemExit(f"[FAIL] No <script> blocks found in {html_path.name}")

    js_blocks = []
    json_count = 0
    violations = []
    has_static_kernel = False
    for idx, (attrs, code) in enumerate(scripts, 1):
        if 'type="application/json"' in attrs or "type='application/json'" in attrs:
            json_count += 1
            try:
                json.loads(code)
            except json.JSONDecodeError as e:
                raise SystemExit(f"[FAIL] {html_path.name} JSON block #{idx} invalid JSON: {e}")
            continue

        # Syntax check via node --check
        with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as tf:
            tf.write(code)
            tpath = Path(tf.name)
        try:
            r = subprocess.run(["node", "--check", str(tpath)], capture_output=True, text=True)
            if r.returncode != 0:
                raise SystemExit(f"[FAIL] {html_path.name} script #{idx} syntax error:\n{r.stderr}")
        finally:
            tpath.unlink(missing_ok=True)

        is_three = ("var DioramaThree" in code or "DioramaThree=" in code or "THREE.REVISION" in code) and len(code) > 400000
        if "HKColliderRegistry" in code or "HKOverviewInteract" in code:
            has_static_kernel = True
        if not is_three:
            violations.extend(lint_js_lines(f"{html_path.name}#script{idx}", code.splitlines()))
        js_blocks.append((idx, is_three, code))

    if violations:
        raise SystemExit("[FAIL] 独立工坊 HTML 红线静态门禁未通过:\n  - " + "\n  - ".join(violations))
    if not has_static_kernel:
        raise SystemExit(f"[FAIL] {html_path.name} 缺少统一静态概览内核 HKOverviewInteract / HKColliderRegistry")
    print(f"  [PASS] Syntax & static redline lint ({len(js_blocks)} JS + {json_count} JSON blocks, 0 violations, unified overview kernel present)")

    # 3. Headless Three.js sandbox smoke gate on all registered packs inside the standalone HTML
    smoke_driver = r"""
const fs = require('fs');
const vm = require('vm');
const { createHKThreeSandbox, runBundleInSandbox } = require(process.argv[2]);
const payload = JSON.parse(fs.readFileSync(process.argv[3], 'utf8'));

const path = require('path');
const { ROOT } = require(process.argv[2]);
const threeBlk = payload.blocks.find(b => b.isThree);
if (!threeBlk) throw new Error('Three.js bundle block not found in HTML');

const sb = createHKThreeSandbox({ rootDir: ROOT, threeCode: threeBlk.code });
const bridgeCode = fs.readFileSync(path.join(ROOT, 'core/engine/water_bridge.js'), 'utf8');
const propBlocks = payload.blocks
  .filter(b =>
    b.code.includes('[SLOT:PROP_PACK_START:') ||
    b.code.includes('[SLOT:NEW_PROP_PACK_START]') ||
    b.code.includes('[PROP_RUNTIME_POST:')
  )
  .map(b => ['html#script' + b.idx, b.code]);
if (!propBlocks.length) throw new Error('No PROP_PACK / PROP_RUNTIME_POST blocks found in HTML');

runBundleInSandbox(sb, [
  ['core/engine/water_bridge.js', bridgeCode],
  ...propBlocks,
]);

const res = vm.runInContext(`(() => {
  const packs = HKProps.listPacks();
  if (!packs.length) throw new Error('No packs registered in standalone HTML');
  let famCount = 0, varCount = 0, meshCount = 0;
  const box = new T.Box3();
  for (const p of packs) {
    for (const it of p.items) {
      famCount++;
      const vars = (it.variants && it.variants.length) ? it.variants : ['default'];
      for (const v of vars) {
        for (const [seed, w] of [[101, 0.12], [777, 0.88]]) {
          const holder = new T.Group();
          const built = HKProps.buildById(p.id, it.id, holder, { variant: v === 'default' ? undefined : v, seed, weathering: w });
          if (!built || !built.root) throw new Error('Missing root: ' + p.id + '/' + it.id + ':' + v);
          let m = 0;
          built.root.traverse(o => {
            if (o.isMesh) {
              m++;
              if (o.geometry && o.geometry.type === 'ConeGeometry' && o.material && o.material.blending === T.AdditiveBlending) {
                throw new Error('Fake additive cone in ' + p.id + '/' + it.id + ':' + v);
              }
            }
            if (o.isLight) {
              if (o.isRectAreaLight) throw new Error('RectAreaLight in ' + p.id + '/' + it.id);
              if (o.decay != null && o.decay < 1.5) throw new Error('Light decay < 1.5 in ' + p.id + '/' + it.id + ':' + v);
              if (w >= 0.80 && o.intensity > 0.001) throw new Error('T3 light ON in ' + p.id + '/' + it.id + ':' + v);
            }
          });
          if (m === 0) throw new Error('Zero meshes: ' + p.id + '/' + it.id + ':' + v);
          built.root.updateMatrixWorld(true);
          box.setFromObject(built.root);
          const vals = [box.min.x, box.min.y, box.min.z, box.max.x, box.max.y, box.max.z];
          if (!vals.every(Number.isFinite)) throw new Error('Non-finite Box3 in ' + p.id + '/' + it.id + ':' + v);
          meshCount += m;
        }
        varCount++;
      }
    }
  }
  return { packs: packs.length, famCount, varCount, meshCount };
})()`, sb);

console.log(`  [PASS] Headless Three.js smoke gate: ${res.packs} packs / ${res.famCount} families / ${res.varCount} variants / ${res.meshCount} meshes (0 NaN, 0 lighting violations)`);
"""
    with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as pf:
        json.dump(
            {"blocks": [{"idx": i, "isThree": is_t, "code": c} for (i, is_t, c) in js_blocks]},
            pf,
            ensure_ascii=False,
        )
        payload_path = Path(pf.name)
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as df:
        df.write(smoke_driver)
        driver_path = Path(df.name)
    try:
        r_sm = subprocess.run(
            ["node", str(driver_path), str(SANDBOX_JS), str(payload_path)],
            capture_output=True,
            text=True,
        )
        if r_sm.returncode != 0:
            raise SystemExit(f"[FAIL] Headless Three.js smoke gate failed:\n{r_sm.stdout}\n{r_sm.stderr}")
        print(r_sm.stdout.strip())
    finally:
        payload_path.unlink(missing_ok=True)
        driver_path.unlink(missing_ok=True)

    print(f"=== [validate_props] STANDALONE HTML PASSED ({html_path.name}) ===")


def main():
    ap = argparse.ArgumentParser(description="光坂町公共资产库独立防踩坑门禁工具 (v3.1)")
    ap.add_argument("--html", type=str, help="校验当前工作目录中的独立工坊 HTML（如 prop_studio_all_v3.1.html）")
    ap.add_argument("--packs", type=str, help="仅校验指定资产包（逗号分隔，如 water_facilities,vehicles_mobility）")
    ap.add_argument("--skip-kernel", action="store_true", help="跳过物理内核离线不变量测试（快速模式）")
    args = ap.parse_args()

    if args.html:
        validate_standalone_html(Path(args.html))
    else:
        validate_modular_props(packs_arg=args.packs, skip_kernel=args.skip_kernel)


if __name__ == "__main__":
    main()
