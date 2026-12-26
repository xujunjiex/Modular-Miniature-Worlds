#!/usr/bin/env python3
"""
tools/gen_catalogs.py — 从 SSOT manifest.json 自动生成超精简双资产速查目录 (<15 KB)
  - core/props/manifest.json    -> docs/PROP_CATALOG.md    (~10 KB)
  - core/wildlife/manifest.json -> docs/WILDLIFE_CATALOG.md (~3 KB)
严禁手改生成的目录文件；每次资产库更新或 ingest_patch.py 合入后自动重新生成。
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DOCS_DIR = ROOT / "docs"


def generate_prop_catalog() -> Path:
    mp = ROOT / "core" / "props" / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    packs = m.get("packs", [])
    total_families = sum(len(p.get("items", [])) for p in packs)
    total_variants = sum(max(1, len(it.get("variants") or ["default"])) for p in packs for it in p.get("items", []))

    lines = [
        "# 光坂町静态公共资产速查目录（PROP_CATALOG）",
        "",
        f"> 自动生成自 `core/props/manifest.json`（**{len(packs)} 包 / {total_families} 族 / {total_variants} 变体**）。",
        "> **选型阶段只读本表，严禁全文读取 `core/props/*.js` 源码！** 仅在需要修改某包或新增损坏变体时，再打开对应的单个 `.js` 文件。",
        "> 通用调用：`const { root, parts } = HKProps.<fnName>(zoneRoot, { variant, x, y, z, ry, scale, seed, weathering });`",
        "> 使用某包资产后，必须在 `zones/<id>/zone.meta.json` 的 `propPacks` 中声明该包 ID。",
        "",
    ]
    for p in packs:
        pid = p["id"]
        lines.append(f"## `{pid}` — {p.get('label', pid)} (`{p.get('file', '')}`)")
        if p.get("description"):
            lines.append(f"_{p['description']}_")
        lines.append("")
        lines.append("| 族 ID | 函数名 (`HKProps.*`) | 贴地 | 变体 (`variants`) | 说明 |")
        lines.append("|---|---|---|---|---|")
        for it in p.get("items", []):
            fid = it.get("id", "")
            fn = it.get("fnName") or it.get("fn", "").split("(")[0].replace("HKProps.", "").strip()
            mt = it.get("mountType", "ground")
            vlist = it.get("variants") or ["default"]
            vstr = ", ".join(f"`{v}`" for v in vlist)
            lbl = str(it.get("label", "")).replace("|", "/")
            lines.append(f"| `{fid}` | `{fn}` | `{mt}` | {vstr} | {lbl} |")
        lines.append("")

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    out = DOCS_DIR / "PROP_CATALOG.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def generate_wildlife_catalog() -> Path:
    mp = ROOT / "core" / "wildlife" / "manifest.json"
    m = json.loads(mp.read_text(encoding="utf-8"))
    packs = m.get("packs", [])
    labels = m.get("actionLabels", {})
    modes = m.get("movementModes", {})
    total_items = sum(len(p.get("items", [])) for p in packs)

    lines = [
        "# 光坂町公共动物动作资产速查目录（WILDLIFE_CATALOG）",
        "",
        f"> 自动生成自 `core/wildlife/manifest.json`（**{len(packs)} 生态包 / {total_items} 刷点组**）。",
        "> 在 `zones/<id>/zone.meta.json` 的 `wildlifeSpawns` 数组中写入 `spawnKey` 即可按需加载对应物种包。",
        "> 仅在需要修改动物建模/动作时，再打开对应的单个 `core/wildlife/species/<pack>.js` 文件。",
        "",
        "### 三类生态运动合同",
    ]
    for k, desc in modes.items():
        lines.append(f"- **`{k}`**：{desc}")
    lines.append("")

    for p in packs:
        pid = p["id"]
        lines.append(f"## `{pid}` — {p.get('label', pid)} (`{p.get('file', '')}`)")
        lines.append("")
        lines.append("| `spawnKey` | 名称 | 运动模式 | 循环随机动作 | 交互动作 |")
        lines.append("|---|---|---|---|---|")
        for it in p.get("items", []):
            sk = it.get("spawnKey", "")
            lbl = str(it.get("label", "")).replace("|", "/")
            mm = it.get("movementMode", "")
            loops = "、".join(f"{labels.get(a, a)}(`{a}`)" for a in it.get("loopActions", []))
            ints = "、".join(f"{labels.get(a, a)}(`{a}`)" for a in it.get("interactActions", []))
            lines.append(f"| `{sk}` | {lbl} | `{mm}` | {loops} | {ints} |")
        lines.append("")

    DOCS_DIR.mkdir(parents=True, exist_ok=True)
    out = DOCS_DIR / "WILDLIFE_CATALOG.md"
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def generate_all() -> dict:
    p_out = generate_prop_catalog()
    w_out = generate_wildlife_catalog()
    return {
        "prop_catalog": p_out,
        "prop_kb": round(p_out.stat().st_size / 1024, 1),
        "wildlife_catalog": w_out,
        "wildlife_kb": round(w_out.stat().st_size / 1024, 1),
    }


if __name__ == "__main__":
    res = generate_all()
    print(
        f"[CATALOGS] Generated {res['prop_catalog'].relative_to(ROOT)} ({res['prop_kb']} KB) "
        f"+ {res['wildlife_catalog'].relative_to(ROOT)} ({res['wildlife_kb']} KB) "
        f"| total={round(res['prop_kb'] + res['wildlife_kb'], 1)} KB"
    )
