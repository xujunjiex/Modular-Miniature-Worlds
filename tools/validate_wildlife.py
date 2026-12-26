#!/usr/bin/env python3
"""
tools/validate_wildlife.py — 光坂町公共动物动作资产库自动校验门禁 (v1.0)
校验项：
  1. core/wildlife/manifest.json 结构完整性（7 物种包、baseFiles、worldAdapterFile、movementModes）
  2. 所有 JS 文件（base / world_adapter / species/*.js）node --check 语法零报错
  3. 严禁残留旧独立沙盒死代码（HK.Time/Weather/Precip）与旧第一人称交互死代码（FPController / findNearestWildlifeInteractable）
  4. 每个 manifest spawnKey 在对应物种包中均有 W.registerActorRecipe('<spawnKey>')
  5. 所有 zones/*/zone.meta.json 声明的 wildlifeSpawns 全部在 manifest.json 中有定义
  6. 每个物种条目的 loopActions / interactActions 非空且均在 actionLabels 中有中文名
"""
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WL_DIR = ROOT / "core" / "wildlife"
MANIFEST_PATH = WL_DIR / "manifest.json"
VALID_MODES = {"ground_waypoints", "water_zone", "air_perch"}
FORBIDDEN_PATTERNS = [
    (r"\bHK\.Time\s*=", "遗留旧沙盒死代码 HK.Time"),
    (r"\bHK\.Weather\s*=", "遗留旧沙盒死代码 HK.Weather"),
    (r"\bHK\.Precip\s*=", "遗留旧沙盒死代码 HK.Precip"),
    (r"\bfindNearestWildlifeInteractable\b", "遗留旧第一人称准星交互死代码"),
    (r"\binteractWildlifeByKey\b", "遗留旧第一人称按键交互死代码"),
    (r"\bFPController\b", "违禁第一人称引用 FPController"),
]


def main() -> int:
    errors = []
    if not MANIFEST_PATH.exists():
        print(f"[FAIL] 缺失清单文件: {MANIFEST_PATH}")
        return 1

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    base_files = manifest.get("baseFiles", [])
    adapter_file = manifest.get("worldAdapterFile", "")
    packs = manifest.get("packs", [])
    action_labels = manifest.get("actionLabels", {})

    if not base_files or not adapter_file or not packs:
        errors.append("manifest.json 缺少 baseFiles / worldAdapterFile / packs")

    # 1) Check files exist + node --check + forbidden dead code scan
    all_js_rels = list(base_files) + ([adapter_file] if adapter_file else []) + [p.get("file", "") for p in packs]
    file_texts = {}
    for rel in all_js_rels:
        fp = ROOT / rel
        if not fp.exists():
            errors.append(f"缺失文件: {rel}")
            continue
        txt = fp.read_text(encoding="utf-8")
        file_texts[rel] = txt
        r = subprocess.run(["node", "--check", str(fp)], capture_output=True, text=True)
        if r.returncode != 0:
            errors.append(f"JS 语法错误 ({rel}): {r.stderr.strip()}")
        for pat, desc in FORBIDDEN_PATTERNS:
            if re.search(pat, txt):
                errors.append(f"违禁残留 ({rel}): {desc}")

    # 2) Ensure retired monolithic wildlife_engine.js does not coexist
    if (WL_DIR / "wildlife_engine.js").exists():
        errors.append("检测到已退休的单体文件 core/wildlife/wildlife_engine.js，请移除避免双份并存")

    # 3) Check every manifest item recipe + movementMode + actions
    known_spawns = {}
    total_actions = 0
    for p in packs:
        pid = p.get("id", "")
        pfile = p.get("file", "")
        src = file_texts.get(pfile, "")
        if f"registerPack('{pid}'" not in src and f'registerPack("{pid}"' not in src:
            errors.append(f"物种包 {pfile} 缺少 W.registerPack('{pid}', ...)")
        for it in p.get("items", []):
            sk = it.get("spawnKey", "")
            if not sk:
                errors.append(f"物种包 {pid} 存在无 spawnKey 条目")
                continue
            if sk in known_spawns:
                errors.append(f"重复 spawnKey: {sk}")
            known_spawns[sk] = pid
            if f"registerActorRecipe('{sk}'" not in src and f'registerActorRecipe("{sk}"' not in src:
                errors.append(f"物种包 {pfile} 缺少 W.registerActorRecipe('{sk}', ...)")
            mm = it.get("movementMode")
            if mm not in VALID_MODES:
                errors.append(f"{sk}: 非法 movementMode={mm!r}")
            loops = it.get("loopActions") or []
            ints = it.get("interactActions") or []
            if not loops:
                errors.append(f"{sk}: loopActions 不能为空")
            if not ints:
                errors.append(f"{sk}: interactActions 不能为空")
            for act in loops + ints:
                total_actions += 1
                if act not in action_labels:
                    errors.append(f"{sk}: 动作 {act!r} 缺少 actionLabels 中文名")

    # 4) Cross-check all zones/*/zone.meta.json wildlifeSpawns
    zone_count = 0
    for zp in sorted((ROOT / "zones").glob("*/zone.meta.json")):
        meta = json.loads(zp.read_text(encoding="utf-8"))
        zone_count += 1
        for sk in meta.get("wildlifeSpawns", []):
            if sk not in known_spawns:
                errors.append(f"{zp.parent.name}/zone.meta.json 声明了未登记的 wildlifeSpawn: {sk}")

    if errors:
        print(f"[FAIL] validate_wildlife.py 发现 {len(errors)} 项问题:")
        for e in errors:
            print("  -", e)
        return 1

    print(
        f"[PASS] validate_wildlife.py: {len(packs)} 物种包 / {len(known_spawns)} 刷点组 / "
        f"{total_actions} 动作绑定 / {zone_count} 分区声明一致 / 0 死代码 / 0 违规"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
