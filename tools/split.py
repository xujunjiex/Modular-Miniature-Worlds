#!/usr/bin/env python3
"""
split.py — 光坂町单区实时预览与对话区扩展包导出工具 (v2.1)
功能：
  1. --target <zone_id> [--refs z1,z2] [--with-wildlife] [--with-water] [--out path]
     导出任意现有区块的单文件实时可预览 HTML：
       - 内置 100% 真实主场景核心引擎（离线 Three.js + toon() + HUD + 天气/雨雪 + 24h时间 + Physics3D + FPController + ZoneAPI）
       - 与 merge.py 保持 100% 一致的两阶段加载时序（01~04 -> systems_core -> 05~07/08+ -> render_loop -> wildlife_engine）
       - 每个区块独立 <script> 标签，彻底消除与 split_runtime_shim 的 var/const 语法冲突
       - 可选接口（water_spec / wildlife_kit / wildlife_engine）真正按需挂载
       - 内置 HIKARI_READONLY_SHA256 只读区指纹，防止外部网页 AI 私改内核或参考邻区
       - 包含三大机器可读可逆插槽：SLOT:ZONE_ASSETS_MANIFEST / SLOT:TARGET_ZONE / SLOT:SPEC_PROPOSALS
  2. --new <zone_id> --name "<名称>" --bounds x0,x1,z0,z1 [--refs z1]
     新建空白扩展区块目录（含完整 spawnPoint / wildlifeSpawns / 自动接缝检测 / ZoneAPI 脚手架），并导出可直接投喂对话区的单 HTML。
"""
import argparse
import hashlib
import json
import re
import sys
from pathlib import Path
from runtime_manifest import (
    compute_transitive_prop_packs,
    get_core_pre_zone_files,
    get_prop_bundle_files,
    get_world_post_zone_files,
    get_optional_spec_files,
    get_wildlife_bundle_files,
    load_wildlife_manifest,
)

ROOT = Path(__file__).resolve().parent.parent

READONLY_HASH_PLACEHOLDER_ASSET = "__HIKARI_SLOT_ZONE_ASSETS_MANIFEST__"
READONLY_HASH_PLACEHOLDER_ZONE = "__HIKARI_SLOT_TARGET_ZONE__"
READONLY_HASH_PLACEHOLDER_PROP = "__HIKARI_SLOT_SPEC_PROPOSALS__"


def compute_readonly_sha256(html_text: str, zone_id: str) -> str:
    """将三大可编辑插槽正文与指纹注释本身替换为固定占位符后计算只读区 SHA-256。"""
    norm = html_text.replace("\r\n", "\n")
    norm = re.sub(r"\n?<!-- HIKARI_READONLY_SHA256: [0-9a-f]{64} -->\n?", "\n", norm)

    def blank_between(text: str, start_pat: str, end_pat: str, placeholder: str) -> str:
        return re.sub(
            re.escape(start_pat) + r".*?" + re.escape(end_pat),
            start_pat + "\n" + placeholder + "\n" + end_pat,
            text,
            count=1,
            flags=re.S,
        )

    # 支持新版 JSON script 注释标记与旧版 JS 注释标记
    norm = blank_between(
        norm,
        f"<!-- === [SLOT:ZONE_ASSETS_MANIFEST_START:{zone_id}] === -->",
        f"<!-- === [SLOT:ZONE_ASSETS_MANIFEST_END:{zone_id}] === -->",
        READONLY_HASH_PLACEHOLDER_ASSET,
    )
    norm = blank_between(
        norm,
        f"// === [SLOT:ZONE_ASSETS_MANIFEST_START:{zone_id}] ===",
        f"// === [SLOT:ZONE_ASSETS_MANIFEST_END:{zone_id}] ===",
        READONLY_HASH_PLACEHOLDER_ASSET,
    )
    norm = blank_between(
        norm,
        f"// === [SLOT:TARGET_ZONE_START:{zone_id}] ===",
        f"// === [SLOT:TARGET_ZONE_END:{zone_id}] ===",
        READONLY_HASH_PLACEHOLDER_ZONE,
    )
    norm = blank_between(
        norm,
        "<!-- === [SLOT:SPEC_PROPOSALS_START] === -->",
        "<!-- === [SLOT:SPEC_PROPOSALS_END] === -->",
        READONLY_HASH_PLACEHOLDER_PROP,
    )
    norm = blank_between(
        norm,
        "// === [SLOT:SPEC_PROPOSALS_START] ===",
        "// === [SLOT:SPEC_PROPOSALS_END] ===",
        READONLY_HASH_PLACEHOLDER_PROP,
    )
    return hashlib.sha256(norm.encode("utf-8")).hexdigest()


def load_prop_packs_manifest() -> dict:
    p = ROOT / "core" / "props" / "manifest.json"
    if p.exists():
        return json.loads(p.read_text(encoding="utf-8"))
    return {"schemaVersion": "2.0", "designRules": [], "packs": []}


def resolve_selected_prop_packs(
    target_id: str,
    ref_ids: list,
    explicit_packs: list = None,
    active_code: str = "",
    include_all_props: bool = False,
) -> dict:
    """按需依赖裁剪（v2.4）：自动扫描目标区 + 参考邻区实际调用的 HKProps.build* 并计算跨包传递依赖闭包，
    剔除所有未用到的资产包；仅在显式传入 --props 或 --all-props 时额外并入指定/全量资产包。
    """
    pm = load_prop_packs_manifest()
    all_packs = pm.get("packs", [])
    valid_ids = {p["id"] for p in all_packs}

    # 1) 代码强依赖扫描（扫描目标区 + 参考邻区源码实际调用的 HKProps.build*）
    code_required = set()
    for p in all_packs:
        for it in p.get("items", []):
            fn_name = it.get("fnName") or it.get("fn", "").split("(")[0].replace("HKProps.", "").strip()
            if fn_name and (
                f"HKProps.{fn_name}" in active_code
                or (fn_name == "buildGuardrail" and "buildGuardrailUnit" in active_code)
            ):
                code_required.add(p["id"])

    # 2) 按需选择策略：默认仅携带代码实际依赖；显式 --props / --all-props 时再并入额外包
    if include_all_props:
        seed_set = set(valid_ids)
        target_chosen = set(valid_ids)
    elif explicit_packs is not None:
        target_chosen = {pid for pid in explicit_packs if pid in valid_ids}
        seed_set = target_chosen | code_required
    else:
        target_chosen = set(code_required)
        seed_set = set(code_required)

    # 3) 自动补齐跨包传递依赖闭包（如 containers_debris -> atomic_food_drink）
    bundled_ids = compute_transitive_prop_packs(pm, seed_set)
    bundled_set = set(bundled_ids)
    bundled_packs = [p for p in all_packs if p["id"] in bundled_set]
    pruned_ids = [p["id"] for p in all_packs if p["id"] not in bundled_set]
    return {
        "packs": bundled_packs,
        "targetIds": [p["id"] for p in all_packs if p["id"] in target_chosen],
        "refRequiredIds": [p["id"] for p in all_packs if p["id"] in bundled_set - target_chosen],
        "bundledIds": bundled_ids,
        "prunedIds": pruned_ids,
    }


def load_all_zone_metas() -> list:
    """以 zones/*/zone.meta.json 为单一真相源加载所有区块元数据。"""
    metas = []
    zones_dir = ROOT / "zones"
    if zones_dir.exists():
        for mp in sorted(zones_dir.glob("*/zone.meta.json")):
            m = json.loads(mp.read_text(encoding="utf-8"))
            m.setdefault("path", f"zones/{mp.parent.name}")
            metas.append(m)
    metas.sort(key=lambda z: (z.get("num", 999), z.get("id", "")))
    return metas


def get_pre_sys_zone_ids(metas: list = None) -> list:
    """Dynamically derive pre-system zone ids from zone.meta.json (loadPhase or num <= 4)."""
    metas = metas if metas is not None else load_all_zone_metas()
    out = []
    for m in metas:
        phase = m.get("loadPhase")
        if isinstance(phase, str) and phase:
            if phase in ("pre", "pre_sys"):
                out.append(m["id"])
        elif m.get("num", 999) <= 4:
            out.append(m["id"])
    return out


def infer_seams(x0: float, x1: float, z0: float, z1: float, existing_zones: list, tol: float = 0.25) -> dict:
    """自动检测与已有区块共边的接缝。"""
    seams = {}
    for z in existing_zones:
        b = z.get("bounds", {})
        bx, bz = b.get("x"), b.get("z")
        if not bx or not bz:
            continue
        ov_x = min(x1, bx[1]) - max(x0, bx[0])
        ov_z = min(z1, bz[1]) - max(z0, bz[0])
        elev = b.get("streetY", 0.055)
        if ov_x > 0.5 and abs(z0 - bz[1]) <= tol:
            seams.setdefault("north", {"neighbor": z["id"], "edgeZ": z0, "elevation": elev})
        if ov_x > 0.5 and abs(z1 - bz[0]) <= tol:
            seams.setdefault("south", {"neighbor": z["id"], "edgeZ": z1, "elevation": elev})
        if ov_z > 0.5 and abs(x0 - bx[1]) <= tol:
            seams.setdefault("west", {"neighbor": z["id"], "edgeX": x0, "elevation": elev})
        if ov_z > 0.5 and abs(x1 - bx[0]) <= tol:
            seams.setdefault("east", {"neighbor": z["id"], "edgeX": x1, "elevation": elev})
    return seams


def scaffold_new_zone(zone_id: str, name: str, bounds_str: str, uses_list: list = None, prop_packs: list = None):
    x0, x1, z0, z1 = [float(v.strip()) for v in bounds_str.split(",")]
    x0, x1 = min(x0, x1), max(x0, x1)
    z0, z1 = min(z0, z1), max(z0, z1)
    cx, cz = (x0 + x1) * 0.5, (z0 + z1) * 0.5
    w, d = x1 - x0, z1 - z0
    existing = load_all_zone_metas()
    next_num = max((z.get("num", 0) for z in existing), default=0) + 1
    seams = infer_seams(x0, x1, z0, z1, existing)
    default_packs = [p["id"] for p in load_prop_packs_manifest().get("packs", []) if p.get("defaultEnabled")]
    chosen_packs = list(prop_packs) if prop_packs is not None else default_packs

    zdir = ROOT / "zones" / zone_id
    (zdir / "assets").mkdir(parents=True, exist_ok=True)
    meta = {
        "id": zone_id,
        "num": next_num,
        "name": name,
        "bounds": {"x": [x0, x1], "z": [z0, z1], "baseY": -4.75, "streetY": 0.055},
        "uses": uses_list if uses_list is not None else ["water_spec"],
        "propPacks": chosen_packs,
        "defaultCamera": {"pos": [round(cx + 22.0, 2), 18.0, round(cz + 26.0, 2)], "target": [round(cx, 2), 1.5, round(cz, 2)], "zoom": 1.45},
        "seams": seams,
        "color": "#a8d8b9",
        "status": "draft",
        "assetsDir": "assets/",
        "assetsManifest": "assets.manifest.json",
        "entry": "layout.js",
        "wildlifeSpawns": [],
        "spawnPoint": {"x": round(cx, 2), "y": 0.10, "z": round(cz, 2), "yaw": 0.0},
    }
    (zdir / "zone.meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    assets_manifest = {
        "schemaVersion": "2.2",
        "zoneId": zone_id,
        "ownership": "zone-private",
        "note": "本区块独立资产库清单；在对话区新增的建筑、桌椅道具、交互体、本区专属小动物以及复用的公共资产来源(sharedPropsUsed)均需同步登记于此。",
        "stats": {"namedNodes": 1, "interactables": 0, "localBuilders": 1, "linesOfCode": 36},
        "sharedPropsUsed": [],
        "namedNodes": [{"name": f"{name}_静态", "kind": "group", "approxPos": [f"{cx:.2f}", "0", f"{cz:.2f}"]}],
        "interactables": [],
        "localBuilders": [f"build_{zone_id}"],
        "localMaterialTables": [],
        "customWildlife": [],
    }
    (zdir / "assets.manifest.json").write_text(json.dumps(assets_manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    safe_fn = re.sub(r"[^A-Za-z0-9_]", "_", zone_id)
    starter_js = f"""(function build_{safe_fn}() {{
  'use strict';
  const BOUNDS = {{ x: [{x0:.2f}, {x1:.2f}], z: [{z0:.2f}, {z1:.2f}] }};
  const zoneRoot = group(world, 0, 0, 0, '{name}_静态');
  const zoneDyn = group(world, 0, 0, 0, '{name}_动态');
  staticRoots.push(zoneRoot);

  // 1) 标准微缩剖面基底与主街标高地面（对齐 streetY = 0.055, baseY = -4.75）
  box(zoneRoot, M.base, {cx:.2f}, -4.575, {cz:.2f}, {w:.2f}, 0.35, {d:.2f}, true);
  box(zoneRoot, M.soil, {cx:.2f}, -2.21, {cz:.2f}, {max(0.5, w - 0.4):.2f}, 4.38, {max(0.5, d - 0.4):.2f}, false);
  box(zoneRoot, M.asphalt, {cx:.2f}, 0.0, {cz:.2f}, {w:.2f}, 0.11, {d:.2f}, true);

  // 2) 通过 HikarizakaZoneAPI 注册第一人称漫游范围、地面高度与碰撞体（同时同步至 Physics3D 与 HK.Collide）
  if (window.HikarizakaZoneAPI) {{
    HikarizakaZoneAPI.registerWalkBounds(BOUNDS);
    HikarizakaZoneAPI.registerFloorHeight(BOUNDS, (x, z, curY) => 0.08);
    // 示例：HikarizakaZoneAPI.registerStaticBoxes([{{ x0: ..., x1: ..., y0: 0, y1: 3.2, z0: ..., z1: ... }}]);
    // 示例：HikarizakaZoneAPI.registerSnowShelter({{ x0: ..., x1: ..., y0: 0, y1: 3.5, z0: ..., z1: ... }});
    // 示例：HikarizakaZoneAPI.onWildlifeReady(({{ HK, wildlifeRoot, EnvState, hitMeshes, dynamicAgents, HKAnimalCtx }}) => {{ ... }});
  }}

  // TODO: 在此 IIFE 内继续扩建「{name}」的昭和废土建筑、道具、植被、碰撞体、交互与本区专属小动物
  // 严禁在 IIFE 外声明顶层 const/let/var/function，严禁添加夜晚人类供电照明！
}})();
"""
    (zdir / "layout.js").write_text(starter_js, encoding="utf-8")
    print(f"[NEW] 已创建新区块脚手架 -> zones/{zone_id}/ (seams={list(seams.keys())})")
    return meta



def compact_js_bundle(js_text: str) -> str:
    """Safely compact read-only JS bundles by dropping whole-line // comments, leading/trailing spaces, and blank lines outside multi-line template literals."""
    out = []
    in_tpl = False
    for raw_line in js_text.splitlines():
        if not in_tpl:
            s = raw_line.strip()
            if not s:
                continue
            if s.startswith("//") and not s.startswith("// ==="):
                continue
            out.append(s)
        else:
            out.append(raw_line)
        # Track unescaped backticks outside single/double-quoted strings on this line
        in_sq = False
        in_dq = False
        esc = False
        i = 0
        n = len(raw_line)
        while i < n:
            ch = raw_line[i]
            if esc:
                esc = False
                i += 1
                continue
            if ch == "\\":
                esc = True
                i += 1
                continue
            if not in_tpl:
                if not in_dq and ch == "'":
                    in_sq = not in_sq
                elif not in_sq and ch == '"':
                    in_dq = not in_dq
                elif not in_sq and not in_dq:
                    if ch == "/" and i + 1 < n and raw_line[i + 1] == "/":
                        break
                    if ch == "`":
                        in_tpl = True
            else:
                if ch == "`":
                    in_tpl = False
            i += 1
    return "\n".join(out)

def export_split_html(
    target_id: str,
    ref_ids: list,
    out_path: Path,
    include_wildlife: bool = False,
    include_water: bool = False,
    prop_packs: list = None,
    include_all_props: bool = False,
    compact: bool = True,
):
    manifest = json.loads((ROOT / "world.manifest.json").read_text(encoding="utf-8"))
    zdir = ROOT / "zones" / target_id
    if not zdir.exists():
        raise SystemExit(f"[ERROR] 区块不存在: zones/{target_id}")

    meta = json.loads((zdir / "zone.meta.json").read_text(encoding="utf-8"))
    assets_manifest = json.loads((zdir / "assets.manifest.json").read_text(encoding="utf-8"))
    target_code = (zdir / "layout.js").read_text(encoding="utf-8")

    def read_rel(rel: str, allow_compact: bool = True) -> str:
        txt = (ROOT / rel).read_text(encoding="utf-8")
        if compact and allow_compact and rel.endswith(".js") and not rel.endswith("three_bundle.js") and not rel.startswith("zones/"):
            return compact_js_bundle(txt)
        return txt

    # 汇总 WORLD_CONTEXT（优先从各区 zone.meta.json 读取，确保 spawnPoint/bounds/seams 最新）
    all_metas = load_all_zone_metas()
    zones_ctx = []
    for zm in all_metas:
        zones_ctx.append({
            "id": zm["id"],
            "num": zm["num"],
            "name": zm["name"],
            "bounds": zm["bounds"],
            "uses": zm.get("uses", []),
            "defaultCamera": zm.get("defaultCamera"),
            "spawnPoint": zm.get("spawnPoint"),
            "wildlifeSpawns": zm.get("wildlifeSpawns", []),
            "wildlifeConfig": zm.get("wildlifeConfig"),
            "seams": zm.get("seams", {}),
            "color": zm.get("color", "#a8d8b9"),
            "status": zm.get("status", "draft"),
        })

    clean_refs = [r for r in ref_ids if r and r != target_id]
    active_ids = [target_id] + clean_refs
    active_set = set(active_ids)

    active_code_blob = target_code + "\n" + "\n".join(read_rel(f"zones/{r}/layout.js") for r in clean_refs)
    pack_resolution = resolve_selected_prop_packs(target_id, clean_refs, explicit_packs=prop_packs, active_code=active_code_blob, include_all_props=include_all_props)
    selected_packs = pack_resolution["packs"]
    prop_manifest_root = load_prop_packs_manifest()

    world_context = {
        "schemaVersion": "2.4",
        "worldName": manifest["worldName"],
        "targetZoneId": target_id,
        "targetZoneName": meta["name"],
        "activeZoneIds": active_ids,
        "refZoneIds": clean_refs,
        "targetPropPacks": pack_resolution["targetIds"],
        "refRequiredPropPacks": pack_resolution["refRequiredIds"],
        "bundledPropPacks": pack_resolution["bundledIds"],
        "worldviewRedLines": manifest["worldviewRedLines"],
        "assetReuseRules": {
            "specVersion": "v3.0 (SPEC_PROPS_V3.md: 6 packs / 28 assets / 106 variants)",
            "sharedPropPacks": "场景构建阶段公共资产库（window.HKProps）100% 只读锁定，严禁修改任何资产库源码！调用 HKProps.build*(parent, { x, y, z, ry, variant, seed, weathering, openAmount }) 即获得已按 mountType 精确对齐的独立实例副本 { root, parts, propSource, seed, weathering }，可在本区 SLOT:TARGET_ZONE 里自由拆件、折弯、压埋、缠藤做二级魔改后放置到场景，并登记至本区 assets.manifest.json 的 sharedPropsUsed。",
            "newZoneAssetsFidelity": "外部 AI 可在本区 SLOT:TARGET_ZONE 中自由新建专属资产，但建模精细度必须与 HKProps v3.0 公共资产库完全统一（见 SPEC_PROPS_V3.md 9 条红线）：LatheGeometry 严格自底向上绕序、容器/井口真中空双壁厚、圆弧支承精确贴合、outline() 墨线描边与 HKProps.makeWeatheredMat 程序化四级做旧贴图（T0~T3），严禁单方块或素色低模占位！",
            "lightingPolicy": "严禁假光锥（ConeGeometry+AdditiveBlending）；单向灯具/发光箱强制定向 SpotLight（decay>=1.5）；废土主场景 T3 态（weathering>=0.80）默认断电熄灯，点击交互可触发短暂频闪/火花/出货反馈。",
            "refZones": "本次通过 --refs 附带的相邻区仅作实景坐标/标高/风格参考（其依赖资产包已自动附带在 refRequiredPropPacks 中），严禁对参考区活体物体调用 .clone() 或依赖其内部变量。",
            "designRules": prop_manifest_root.get("designRules", []),
        },
        "sharedPropPacks": selected_packs,
        "extensionApi": [
            "HikarizakaZoneAPI.registerWalkBounds({ x: [x0, x1], z: [z0, z1] })",
            "HikarizakaZoneAPI.registerFloorHeight(bounds, (x, z, curY) => y)",
            "HikarizakaZoneAPI.registerStaticBoxes([{ x0, x1, y0, y1, z0, z1 }])",
            "HikarizakaZoneAPI.registerWildlifeObstacles([{ x0, x1, y0, y1, z0, z1 } | { x, z, r }])",
            "HikarizakaZoneAPI.registerSnowShelter({ x0, x1, y0, y1, z0, z1 })",
            "HikarizakaZoneAPI.registerFPResolver((fp, mvx, mvz, dt, t) => {})",
            "HikarizakaZoneAPI.onWildlifeReady(({ HK, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, STATIC_OBSTACLES, HKAnimalCtx }) => {})",
        ],
        "zones": zones_ctx,
    }

    # 真正按需收集可选接口（目标区 + 参考邻区 + CLI 开关）
    uses = set(meta.get("uses", []))
    for r in clean_refs:
        rm = ROOT / "zones" / r / "zone.meta.json"
        if rm.exists():
            uses.update(json.loads(rm.read_text(encoding="utf-8")).get("uses", []))
    if include_water:
        uses.add("water_spec")

    active_wildlife = []
    for aid in active_ids:
        am_path = ROOT / "zones" / aid / "zone.meta.json"
        if am_path.exists():
            active_wildlife.extend(json.loads(am_path.read_text(encoding="utf-8")).get("wildlifeSpawns", []))
    need_wildlife_engine = bool(include_wildlife or len(active_wildlife) > 0 or ("wildlife_engine" in uses))

    # 构造单个区块的独立 <script> 块（确保 var/const 作用域与 merge.py 100% 兼容）
    def make_zone_script(zid: str) -> str:
        if zid == target_id:
            return (
                f"\n<!-- === [SLOT:ZONE_ASSETS_MANIFEST_START:{target_id}] === -->\n"
                f'<script id="slot-zone-assets-manifest" type="application/json">\n'
                f"{json.dumps(assets_manifest, ensure_ascii=False, indent=2)}\n"
                f"</script>\n"
                f"<!-- === [SLOT:ZONE_ASSETS_MANIFEST_END:{target_id}] === -->\n"
                f"<script>\n"
                f"window.TARGET_ZONE_ASSETS = JSON.parse(document.getElementById('slot-zone-assets-manifest').textContent);\n"
                f"</script>\n"
                f"<script>\n"
                f"// === [SLOT:TARGET_ZONE_START:{target_id}] ===\n"
                f"{target_code.rstrip()}\n"
                f"// === [SLOT:TARGET_ZONE_END:{target_id}] ===\n"
                f"</script>\n"
            )
        ref_code = read_rel(f"zones/{zid}/layout.js")
        return (
            f"\n<script>\n"
            f"// === [REF_ZONE_READONLY_START:{zid}] ===\n"
            f"{ref_code.rstrip()}\n"
            f"// === [REF_ZONE_READONLY_END:{zid}] ===\n"
            f"</script>\n"
        )

    # Single-phase clean 5-layer load:
    #   engine -> overview -> zones/zone_assembly -> props (+ runtimePre/Post)
    #   -> optional specs -> target zones -> split_runtime_shim -> wildlife -> render_loop
    parts = [
        read_rel("core/engine/shell_head.html"),
        "<script>\n",
        read_rel("core/engine/three_bundle.js"),
        "\n</script>\n",
        "<script>\n",
        f"window.WORLD_CONTEXT = {json.dumps(world_context, ensure_ascii=False, indent=2)};\n",
    ]
    for rf in get_core_pre_zone_files():
        parts.append(f"\n// === [CORE:{rf}] ===\n")
        parts.append(read_rel(rf))
    for rf in get_prop_bundle_files(prop_manifest_root, selected_ids=[p["id"] for p in selected_packs]):
        parts.append(f"\n// === [RUNTIME_BUNDLE:{rf}] ===\n")
        parts.append(read_rel(rf))
    for rf in get_optional_spec_files(uses):
        parts.append(f"\n// === [OPTIONAL_SPEC:{rf}] ===\n")
        parts.append(read_rel(rf))
    parts.append("\n</script>\n")

    # Target zones (canonical manifest order) as independent <script> blocks
    ordered_active = [z["id"] for z in zones_ctx if z["id"] in active_set]
    if target_id in ordered_active:
        ordered_active = [z for z in ordered_active if z != target_id]
    # Preserve two-stage load semantics dynamically (pre-system zones first, rest after) without hardcoding ids.
    pre_ids = set(get_pre_sys_zone_ids(all_metas))
    ordered_active = (
        [zid for zid in ordered_active if zid in pre_ids]
        + [zid for zid in ordered_active if zid not in pre_ids]
    )
    # target zone needs the editable SLOT block; place it last for clarity
    ordered_active.append(target_id)
    for zid in ordered_active:
        parts.append(make_zone_script(zid))

    # 规范提案插槽（标准 JSON 块 + 自动挂载到 window.HIKARI_SPEC_PROPOSALS）
    parts.append(
        "\n<!-- === [SLOT:SPEC_PROPOSALS_START] === -->\n"
        '<script id="slot-spec-proposals" type="application/json">\n'
        "[]\n"
        "</script>\n"
        "<!-- === [SLOT:SPEC_PROPOSALS_END] === -->\n"
        "<script>\n"
        "// 如需向全局核心新增规范/接口，请把提案对象追加至上方 #slot-spec-proposals JSON 数组（本地 Agent 在 merge 时审阅）\n"
        "window.HIKARI_SPEC_PROPOSALS = JSON.parse(document.getElementById('slot-spec-proposals').textContent);\n"
        "</script>\n"
    )

    # Split runtime shim (pure overview): active bounds + camera framing + colliderRegistry.syncScene + [B]
    parts.append("\n<script>\n// === [SPLIT_RUNTIME_SHIM] ===\n")
    parts.append(f"window.HIKARI_SPLIT_CONFIG = {json.dumps({'targetZoneId': target_id, 'activeZoneIds': active_ids}, ensure_ascii=False)};\n")
    parts.append(read_rel("core/zones/split_runtime_shim.js"))
    parts.append("\n</script>\n")

    if need_wildlife_engine:
        _wm = load_wildlife_manifest()
        wl_files = get_wildlife_bundle_files(
            _wm,
            spawn_keys=active_wildlife if (active_wildlife and not include_wildlife and "wildlife_engine" not in uses) else None,
            include_world_adapter=True,
        )
        if wl_files:
            parts.append("\n<script>\n")
            if active_wildlife:
                parts.append(f"window.HIKARI_ACTIVE_WILDLIFE = new Set({json.dumps(active_wildlife, ensure_ascii=False)});\n")
            for rf in wl_files:
                parts.append(f"\n// === [WILDLIFE:{rf}] ===\n")
                parts.append(read_rel(rf))
            parts.append("\n</script>\n")

    # Render loop LAST (auto-starts the unified static overview render loop)
    parts.append("\n<script>\n")
    for rf in get_world_post_zone_files():
        parts.append(read_rel(rf))
    parts.append("\n</script>\n")

    body_without_hash = "".join(parts) + "</body>\n</html>\n"
    ro_hash = compute_readonly_sha256(body_without_hash, target_id)
    final_html = "".join(parts) + f"<!-- HIKARI_READONLY_SHA256: {ro_hash} -->\n</body>\n</html>\n"

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(final_html, encoding="utf-8")
    total_lines = len(final_html.splitlines())
    opt_loaded = sorted(uses | ({"wildlife_engine"} if need_wildlife_engine else set()))
    pack_ids = [p["id"] for p in selected_packs]
    print(f"[SPLIT] 已导出单区预览/扩展包 -> {out_path} ({total_lines} lines | target={target_id} | refs={clean_refs} | props={len(pack_ids)}/12:{pack_ids} | pruned={len(pack_resolution['prunedIds'])} | optional={opt_loaded})")



def resolve_deliver_path(target_id: str) -> Path:
    """Resolve user-facing output/preview_<zone>.html path for interactive preview delivery."""
    for parent in ROOT.parents:
        if parent.name == "intermediate":
            out_dir = parent.parent / "output"
            out_dir.mkdir(parents=True, exist_ok=True)
            return out_dir / f"preview_{target_id}.html"
    return ROOT / f"dist/preview_{target_id}.html"

def main():
    ap = argparse.ArgumentParser(description="光坂町单区拆分与扩展包导出工具 (v2.3)")
    ap.add_argument("--target", type=str, help="要拆分的现有区块 ID，支持单个或逗号分隔多个（如 04_south_park_subway 或 04_south_park_subway,08_south_canal）")
    ap.add_argument("--new", type=str, help="新建空白扩展区块 ID（如 08_south_canal）")
    ap.add_argument("--name", type=str, default="新建扩展区块", help="新建区块中文名称")
    ap.add_argument("--bounds", type=str, default="-7.25,19.50,18.00,32.00", help="新建区块边界 x0,x1,z0,z1")
    ap.add_argument("--uses", type=str, default="water_spec", help="新建区块默认启用的可选接口，逗号分隔（如 water_spec,wildlife_engine）")
    ap.add_argument("--props", type=str, default=None, help="按需携带的公共资产包 ID，逗号分隔（如 foliage_erosion,street_municipal,containers_debris）")
    ap.add_argument("--all-props", action="store_true", help="强制打包全部 12 个公共资产包（关闭默认按需依赖裁剪）")
    ap.add_argument("--no-compact", action="store_true", help="关闭只读运行时 JS 注释与空行压缩（保留完整缩进）")
    ap.add_argument("--refs", type=str, default="", help="可选：附带加载的只读参考邻区ID，逗号分隔")
    ap.add_argument("--with-wildlife", action="store_true", help="强制挂载 HK 18 种动物引擎（供新建本区专属小动物调用）")
    ap.add_argument("--with-water", action="store_true", help="强制挂载 DioramaWaterSpec 水体规范")
    ap.add_argument("--out", type=Path, help="输出单HTML路径")
    ap.add_argument("--deliver", action="store_true", help="直接导出交互式单区预览至 output/preview_<zone>.html 供 google:show_file 展示给用户")
    # 兼容负坐标写法 `--bounds -7.25,19.50,20.25,34.00`（防止 argparse 把以 '-' 开头的值误判为参数名）
    raw_argv = []
    i = 0
    argv = sys.argv[1:]
    while i < len(argv):
        if argv[i] == "--bounds" and i + 1 < len(argv):
            raw_argv.append(f"--bounds={argv[i + 1]}")
            i += 2
        else:
            raw_argv.append(argv[i])
            i += 1
    args = ap.parse_args(raw_argv)

    ref_ids = [s.strip() for s in args.refs.split(",") if s.strip()]
    explicit_packs = [s.strip() for s in args.props.split(",") if s.strip()] if args.props is not None else None
    if args.new:
        uses_list = [s.strip() for s in args.uses.split(",") if s.strip()]
        if args.with_wildlife and "wildlife_engine" not in uses_list:
            uses_list.append("wildlife_engine")
        if args.with_water and "water_spec" not in uses_list:
            uses_list.append("water_spec")
        scaffold_new_zone(args.new, args.name, args.bounds, uses_list=uses_list, prop_packs=explicit_packs)
        target_id = args.new
    elif args.target:
        target_list = [s.strip() for s in args.target.split(",") if s.strip()]
        if not target_list:
            raise SystemExit("[ERROR] --target 不能为空")
        target_id = target_list[0]
        # Comma-separated multi-zone composition: additional targets are loaded as active readonly zones.
        for extra_zid in target_list[1:]:
            if extra_zid != target_id and extra_zid not in ref_ids:
                ref_ids.append(extra_zid)
    else:
        raise SystemExit("请指定 --target <zone_id> 或 --new <zone_id>")

    if args.deliver:
        out_path = args.out or resolve_deliver_path(target_id)
        if out_path.name.startswith("hikarizaka_world_"):
            raise SystemExit("[FAIL] Rule 17 红线：严禁向用户交付完整主世界单文件 hikarizaka_world_*.html，请仅交付单区 preview_<zone>.html！")
    else:
        out_path = args.out or (ROOT / f"dist/preview_{target_id}.html")
    export_split_html(
        target_id,
        ref_ids,
        out_path,
        include_wildlife=args.with_wildlife,
        include_water=args.with_water,
        prop_packs=explicit_packs,
        include_all_props=args.all_props,
        compact=not args.no_compact,
    )
    if args.deliver:
        print(f"[DELIVER] 已导出交互式单区预览 -> {out_path}")
        print(f"[DELIVER] 请立即调用 google:show_file 展示该文件给用户预览（切勿仅发静态截图）")


if __name__ == "__main__":
    main()
