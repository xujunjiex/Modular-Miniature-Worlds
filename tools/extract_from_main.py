#!/usr/bin/env python3
"""
extract_from_main.py (v2.1) — 无损提取器
将主场景单文件（默认 dist/完整原始场景.html）拆分为：
- core/（100% 真实主场景核心引擎、材质、HUD、物理、天气、时间、动物引擎）
- core/optional/（可选接口：水体规范、动物套件）
- zones/01..07/（7 个真实独立区块 + 含完整 wildlifeSpawns/spawnPoint 的 zone.meta.json 与独立 assets.manifest.json）
注意：若核心层已人工维护增量接口（如 HikarizakaZoneAPI），默认仅在传入 --overwrite-core 时覆盖 core/。
"""
import argparse
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_SRC_HTML = ROOT / "dist" / "完整原始场景.html"

# 行号均为 1-indexed 闭区间 [start, end]
CORE_SLICES = {
    "core/shell_head.html": (1, 398),
    "core/three_bundle.js": (400, 4625),
    "core/engine_core.js": (4628, 5240),
    "core/optional/water_spec.js": (7045, 7091),
    "core/optional/wildlife_kit.js": (7092, 7522),
    "core/batch_static.js": (8045, 8097),
    "core/systems_core.js": (10654, 14701),
    "core/render_loop.js": (25948, 26113),
    "core/wildlife_engine.js": (26114, 38192),
}

ZONE_DEFS = [
    {
        "id": "01_core_street",
        "num": 1,
        "name": "核心老街（巨榕・みずき商店・旧红车・陨石水坑）",
        "slices": [(5241, 7044), (7523, 8044), (8098, 8413), (10343, 10653)],
        "bounds": {"x": [-7.25, 7.25], "z": [-7.25, 7.25], "baseY": -4.75, "streetY": 0.055},
        "uses": ["water_spec", "wildlife_kit"],
        "defaultCamera": {"pos": [0.4, 21.0, 56.5], "target": [0.2, 2.0, 5.2], "zoom": 1.15},
        "seams": {
            "north": {"neighbor": "06_north_river_east_wetland", "edgeZ": -7.25, "elevation": 0.055},
            "east":  {"neighbor": "02_east_shops", "edgeX": 7.25, "elevation": 0.055},
            "south": {"neighbor": "04_south_park_subway", "edgeZ": 7.25, "elevation": 0.055},
            "west":  {"neighbor": "05_west_shrine", "edgeX": -7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["cat_calico", "sparrow_flock", "sparrow_hero", "koi", "dragonfly", "swallow"],
        "spawnPoint": {"x": 4.2, "y": 0.08, "z": 4.8, "yaw": 2.35},
        "color": "#7ec88b",
    },
    {
        "id": "02_east_shops",
        "num": 2,
        "name": "东侧商铺（純喫茶「ひかり」& 古書「ひかり堂」）",
        "slices": [(8414, 8962)],
        "bounds": {"x": [7.25, 14.80], "z": [-7.25, 7.25], "baseY": -4.75, "streetY": 0.055},
        "uses": [],
        "defaultCamera": {"pos": [10.8, 8.6, 22.0], "target": [10.6, 3.3, -3.0], "zoom": 1.95},
        "seams": {
            "west":  {"neighbor": "01_core_street", "edgeX": 7.25, "elevation": 0.055},
            "east":  {"neighbor": "03_viaduct_rail", "edgeX": 14.80, "elevation": 0.055},
            "north": {"neighbor": "06_north_river_east_wetland", "edgeZ": -7.25, "elevation": 0.055},
            "south": {"neighbor": "04_south_park_subway", "edgeZ": 7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["cat_ginger"],
        "spawnPoint": {"x": 11.2, "y": 0.08, "z": 3.5, "yaw": 0.0},
        "color": "#e6b87d",
    },
    {
        "id": "03_viaduct_rail",
        "num": 3,
        "name": "纵贯高架铁路、双断桥与悬空电车",
        "slices": [(8963, 9302)],
        "bounds": {"x": [14.80, 19.50], "z": [-7.25, 18.00], "baseY": -4.75, "streetY": 0.055, "railY": 5.30},
        "uses": [],
        "defaultCamera": {"pos": [29.5, 13.5, 24.5], "target": [16.9, 4.2, 6.8], "zoom": 1.55},
        "seams": {
            "west":  {"neighbor": "02_east_shops", "edgeX": 14.80, "elevation": 0.055},
            "east":  {"neighbor": "07_east_school", "edgeX": 19.50, "elevation": 0.055},
            "north": {"neighbor": "06_north_river_east_wetland", "edgeZ": -7.25, "elevation": 5.30},
        },
        "wildlifeSpawns": [],
        "spawnPoint": {"x": 16.5, "y": 0.08, "z": 4.0, "yaw": 0.0},
        "color": "#c98a7c",
    },
    {
        "id": "04_south_park_subway",
        "num": 4,
        "name": "南侧破败口袋公园・地铁南口・地下站台与溶洞剖面",
        "slices": [(9303, 10342)],
        "bounds": {"x": [-7.25, 14.80], "z": [7.25, 18.00], "baseY": -4.75, "streetY": 0.055},
        "uses": ["water_spec"],
        "defaultCamera": {"pos": [2.2, 11.2, 34.0], "target": [3.5, 0.9, 13.0], "zoom": 1.65},
        "seams": {
            "north": {"neighbor": "01_core_street", "edgeZ": 7.25, "elevation": 0.055},
            "east":  {"neighbor": "03_viaduct_rail", "edgeX": 14.80, "elevation": 0.055},
            "west":  {"neighbor": "05_west_shrine", "edgeX": -7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["butterflies", "salamander", "bat", "underground_fish"],
        "spawnPoint": {"x": 1.5, "y": 0.12, "z": 12.0, "yaw": 0.0},
        "color": "#89c2a3",
    },
    {
        "id": "05_west_shrine",
        "num": 5,
        "name": "西山神社「ひかり稲荷」・鸟居石阶・观景台・防空洞",
        "slices": [(14702, 16419)],
        "bounds": {"x": [-19.25, -7.25], "z": [-7.25, 18.00], "baseY": -4.75, "streetY": 0.055},
        "uses": ["wildlife_kit"],
        "defaultCamera": {"pos": [1.8, 18.8, 29.0], "target": [-12.8, 2.0, 4.2], "zoom": 1.35},
        "seams": {
            "east":  {"neighbor": "01_core_street", "edgeX": -7.25, "elevation": 0.055},
            "north": {"neighbor": "06_north_river_east_wetland", "edgeZ": -7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["fox"],
        "spawnPoint": {"x": -11.5, "y": 0.25, "z": 4.5, "yaw": 1.4},
        "color": "#d9a95b",
    },
    {
        "id": "06_north_river_east_wetland",
        "num": 6,
        "name": "北岸ひかり川・沿河公路・钢桁架桥・西北里山・东岸湿地与3号脱轨车",
        "slices": [(16420, 23552)],
        "bounds": {"x": [-19.25, 35.50], "z": [-34.75, -7.25], "baseY": -4.75, "streetY": 0.055, "waterY": -2.15},
        "uses": ["water_spec", "wildlife_kit"],
        "defaultCamera": {"pos": [9.5, 29.5, -66.0], "target": [4.5, 0.8, -14.5], "zoom": 0.95},
        "seams": {
            "south_west": {"neighbor": "05_west_shrine", "edgeZ": -7.25, "elevation": 0.055},
            "south_mid":  {"neighbor": "01_core_street", "edgeZ": -7.25, "elevation": 0.055},
            "south_east": {"neighbor": "07_east_school", "edgeZ": -7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["duck", "duckling", "egret", "kingfisher", "river_fish"],
        "spawnPoint": {"x": 2.0, "y": 0.08, "z": -10.0, "yaw": 0.0},
        "color": "#6ba8c9",
    },
    {
        "id": "07_east_school",
        "num": 7,
        "name": "东侧废弃昭和小学・操场・L型校舍与兔笼",
        "slices": [(23553, 25947)],
        "bounds": {"x": [19.50, 35.50], "z": [-7.25, 25.50], "baseY": -4.75, "streetY": 0.055},
        "uses": ["wildlife_kit"],
        "defaultCamera": {"pos": [44.5, 16.5, 22.5], "target": [26.8, 1.8, 9.5], "zoom": 1.60},
        "seams": {
            "west":  {"neighbor": "03_viaduct_rail", "edgeX": 19.50, "elevation": 0.055},
            "north": {"neighbor": "06_north_river_east_wetland", "edgeZ": -7.25, "elevation": 0.055},
        },
        "wildlifeSpawns": ["rabbit_daifuku", "rabbit_kuri", "rabbit_goma"],
        "spawnPoint": {"x": 28.2, "y": 0.1, "z": 6.8, "yaw": 1.15},
        "color": "#c996b8",
    },
]


def scan_zone_assets(zone_id: str, code: str) -> dict:
    groups, seen = [], set()
    for m in re.finditer(r"group\s*\([^,]+,\s*([^,]+),\s*([^,]+),\s*([^,]+),\s*['\"]([^'\"]+)['\"]\)", code):
        name = m.group(4).strip()
        if name and name not in seen:
            seen.add(name)
            groups.append({"name": name, "kind": "group", "approxPos": [m.group(1).strip(), m.group(2).strip(), m.group(3).strip()]})
    for m in re.finditer(r"\.name\s*=\s*['\"]([^'\"]+)['\"]", code):
        name = m.group(1).strip()
        if name and name not in seen and len(name) <= 48:
            seen.add(name)
            groups.append({"name": name, "kind": "named_node"})
    interactables = []
    for m in re.finditer(r"label\s*:\s*['\"]([^'\"]+)['\"]", code):
        lbl = m.group(1).strip()
        if lbl and lbl not in interactables:
            interactables.append(lbl)
    builders = []
    for m in re.finditer(r"function\s+((?:build|make|add|create)[A-Za-z0-9_]+)\s*\(", code):
        if m.group(1) not in builders:
            builders.append(m.group(1))
    materials = []
    for m in re.finditer(r"\bconst\s+(EM|WP|EP|M_[A-Za-z0-9_]+)\s*=\s*\{", code):
        if m.group(1) not in materials:
            materials.append(m.group(1))
    return {
        "schemaVersion": "2.1",
        "zoneId": zone_id,
        "ownership": "zone-private",
        "note": "此区块独立资产库清单；任何新增/修改的道具、建筑构件、交互体与本区专属小动物均归属本区块目录。",
        "stats": {
            "namedNodes": len(groups),
            "interactables": len(interactables),
            "localBuilders": len(builders),
            "linesOfCode": len(code.splitlines()),
        },
        "namedNodes": groups[:80],
        "interactables": interactables[:60],
        "localBuilders": builders[:60],
        "localMaterialTables": materials,
    }


def main():
    ap = argparse.ArgumentParser(description="从原始主场景单 HTML 无损提取区块与核心切片 (v2.1)")
    ap.add_argument("--src", type=Path, default=DEFAULT_SRC_HTML, help="原始主场景单 HTML 路径")
    ap.add_argument("--overwrite-core", action="store_true", help="是否同时覆盖 core/（默认保留已增强的 ZoneAPI 核心）")
    args = ap.parse_args()

    assert args.src.exists(), f"Source HTML not found: {args.src}"
    lines = args.src.read_text(encoding="utf-8").splitlines(keepends=True)
    print(f"Loaded {args.src.name}: {len(lines)} lines")

    if args.overwrite_core:
        for rel, (s, e) in CORE_SLICES.items():
            dst = ROOT / rel
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_text("".join(lines[s - 1 : e]), encoding="utf-8")
            print(f"  [CORE] {rel:35s} L{s:5d}..L{e:5d} ({e - s + 1:5d} lines)")
    else:
        print("  [SKIP] 保留现有 core/（如需覆盖请显式传入 --overwrite-core）")

    for z in ZONE_DEFS:
        zdir = ROOT / "zones" / z["id"]
        (zdir / "assets").mkdir(parents=True, exist_ok=True)
        chunks = [f"// [SOURCE_SLICE L{s}..L{e}]\n" + "".join(lines[s - 1 : e]) for s, e in z["slices"]]
        code = "\n".join(chunks)
        (zdir / "layout.js").write_text(code, encoding="utf-8")
        meta = {k: v for k, v in z.items() if k != "slices"}
        meta.update({"status": "committed", "assetsDir": "assets/", "assetsManifest": "assets.manifest.json", "entry": "layout.js"})
        (zdir / "zone.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        assets_manifest = scan_zone_assets(z["id"], code)
        (zdir / "assets.manifest.json").write_text(json.dumps(assets_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
        print(f"  [ZONE {z['num']}] {z['id']:30s} {len(code.splitlines()):5d} lines")

    from merge import sync_world_manifest
    sync_world_manifest()
    print(f"Synced {ROOT / 'world.manifest.json'}")


if __name__ == "__main__":
    main()
