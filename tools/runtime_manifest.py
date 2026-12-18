#!/usr/bin/env python3
"""
tools/runtime_manifest.py — 运行时脚本加载顺序与资产清单的唯一事实来源 (SSOT)
=============================================================================
凡需要拼接/加载核心引擎、共享物理内核、12 个资产包与主世界统一层的所有工具
（merge.py / split.py / dev_server.py / props_studio.py / validate.py），
必须统一从本模块读取脚本顺序，严禁在各工具中手写多份列表。
"""
import json
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Set

ROOT = Path(__file__).resolve().parent.parent
PROP_MANIFEST_PATH = ROOT / "core" / "props" / "manifest.json"

CORE_PHYSICS_FILES: List[str] = [
    "core/hk_physics_kernel.js",
]

CORE_RUNTIME_FILES: List[str] = [
    "core/runtime/prop_lifecycle.js",
    "core/runtime/uniform_bus.js",
    "core/runtime/env_director.js",
    "core/runtime/input_arbiter.js",
    "core/runtime/physics_bridge.js",
    "core/runtime/tabletop_physics.js",
    "core/runtime/interaction_router.js",
    "core/runtime/held_controller.js",
    "core/runtime/protocol_handlers.js",
    "core/runtime/fp_governor.js",
    "core/runtime/zone_assembly.js",
]

WORLD_POST_ZONE_FILES: List[str] = [
    "core/hk_world_unifier.js",
    "core/render_loop.js",
]

# 按需裁剪映射：仅当目标/参考区命中对应资产包时才挂载该 runtimePost 扩展模块
RUNTIME_POST_PACK_MAP: Dict[str, Set[str]] = {
    "core/props/runtime/fp_containers.js": {"atomic_food_drink", "containers_debris"},
    "core/props/runtime/fp_foliage.js": {"foliage_erosion"},
    "core/props/runtime/fp_street_vehicles.js": {"street_municipal", "vehicles_mobility"},
    "core/props/runtime/fp_interiors_ext.js": {
        "interior_furnishings",
        "industrial_infra",
        "park_playground",
        "shrine_heritage",
        "station_campus",
        "water_facilities",
        "composite_assemblies",
    },
    "core/props/runtime/container_physics.js": {
        "atomic_food_drink",
        "containers_debris",
        "interior_furnishings",
        "water_facilities",
        "composite_assemblies",
    },
}


def load_prop_manifest() -> dict:
    if not PROP_MANIFEST_PATH.exists():
        return {"packs": [], "runtimePre": [], "runtimePost": [], "studioOnlyRuntime": []}
    return json.loads(PROP_MANIFEST_PATH.read_text(encoding="utf-8"))


def compute_transitive_prop_packs(manifest: Optional[dict], seed_ids: Iterable[str]) -> List[str]:
    """根据 core/props/*.js 之间的跨包调用静态计算传递依赖闭包，按 manifest 顺序返回。"""
    m = manifest if manifest is not None else load_prop_manifest()
    packs = list(m.get("packs", []))
    valid_ids = {p["id"] for p in packs}
    fn_to_pack: Dict[str, str] = {}
    for p in packs:
        for it in p.get("items", []):
            fn = it.get("fnName") or it.get("fn", "").split("(")[0].replace("HKProps.", "").strip()
            if fn:
                fn_to_pack[fn] = p["id"]

    pack_deps: Dict[str, Set[str]] = {p["id"]: set() for p in packs}
    for p in packs:
        fp = ROOT / p["file"]
        if not fp.exists():
            continue
        src = fp.read_text(encoding="utf-8")
        for fn, owner in fn_to_pack.items():
            if owner != p["id"] and (f"HKProps.{fn}" in src or f"HKP.{fn}" in src):
                pack_deps[p["id"]].add(owner)

    closed: Set[str] = {pid for pid in seed_ids if pid in valid_ids}
    changed = True
    while changed:
        changed = False
        for pid in list(closed):
            for dep in pack_deps.get(pid, ()):
                if dep not in closed:
                    closed.add(dep)
                    changed = True

    return [p["id"] for p in packs if p["id"] in closed]


def get_prop_pack_entries(
    manifest: Optional[dict] = None,
    selected_ids: Optional[Iterable[str]] = None,
    default_only: bool = False,
) -> List[dict]:
    m = manifest if manifest is not None else load_prop_manifest()
    packs = list(m.get("packs", []))
    if selected_ids is not None:
        wanted = set(selected_ids)
        return [p for p in packs if p.get("id") in wanted]
    if default_only:
        return [p for p in packs if p.get("defaultEnabled", True)]
    return packs


def get_prop_bundle_files(
    manifest: Optional[dict] = None,
    selected_ids: Optional[Iterable[str]] = None,
    include_studio: bool = False,
) -> List[str]:
    """返回标准加载顺序：hk_physics_kernel -> runtimePre -> packs -> runtimePost (-> studioOnlyRuntime)。
    当传入 selected_ids 时，自动补齐跨包传递依赖并按需裁剪未命中的 runtimePost / 空包时的 runtimePre。
    """
    m = manifest if manifest is not None else load_prop_manifest()
    files: List[str] = list(CORE_PHYSICS_FILES) + list(CORE_RUNTIME_FILES)

    if selected_ids is not None:
        closed_ids = compute_transitive_prop_packs(m, selected_ids)
        closed_set = set(closed_ids)
        if not closed_set:
            if include_studio:
                files.extend(m.get("runtimePre", []))
                files.extend(m.get("studioOnlyRuntime", []))
            return files
        files.extend(m.get("runtimePre", []))
        for p in get_prop_pack_entries(m, selected_ids=closed_ids):
            files.append(p["file"])
        for rf in m.get("runtimePost", []):
            mapped = RUNTIME_POST_PACK_MAP.get(rf)
            if mapped is None or (mapped & closed_set):
                files.append(rf)
    else:
        files.extend(m.get("runtimePre", []))
        for p in get_prop_pack_entries(m, selected_ids=None):
            files.append(p["file"])
        files.extend(m.get("runtimePost", []))

    if include_studio:
        files.extend(m.get("studioOnlyRuntime", []))
    return files


def get_studio_script_groups(
    manifest: Optional[dict] = None,
    selected_ids: Optional[Iterable[str]] = None,
) -> Dict[str, List[str]]:
    """返回 Prop Studio 本地展厅与单文件导出的唯一加载清单（单一真源）。

    顺序与主世界对齐：shared_props + 物理内核/统一运行时 -> runtimePre -> packs ->
    runtimePost -> hk_world_unifier（在 runtimePost 之后、Studio UI/studioOnlyRuntime 之前）。
    """
    m = manifest if manifest is not None else load_prop_manifest()
    selected_pack_entries = get_prop_pack_entries(m, selected_ids=selected_ids)
    runtime_post = list(m.get("runtimePost", []))
    if selected_ids is not None:
        chosen = {p.get("id") for p in selected_pack_entries}
        runtime_post = [
            rf
            for rf in runtime_post
            if RUNTIME_POST_PACK_MAP.get(rf) is None or (RUNTIME_POST_PACK_MAP[rf] & chosen)
        ]
    return {
        "core_pre": ["core/engine_core.js", "core/shared_props.js"] + list(CORE_PHYSICS_FILES) + list(CORE_RUNTIME_FILES),
        "runtime_pre": list(m.get("runtimePre", [])),
        "packs": [p["file"] for p in selected_pack_entries],
        "runtime_post": runtime_post,
        "post_world": ["core/hk_world_unifier.js"],
        "studio_only": list(m.get("studioOnlyRuntime", [])),
    }


def get_world_post_zone_files() -> List[str]:
    """返回主世界/单区预览在区块脚本之后、wildlife_engine 之前的统一加载顺序。"""
    return list(WORLD_POST_ZONE_FILES)
