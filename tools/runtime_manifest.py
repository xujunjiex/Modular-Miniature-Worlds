#!/usr/bin/env python3
"""
tools/runtime_manifest.py — 运行时脚本加载顺序与资产清单的唯一事实来源 (SSOT)
=============================================================================
Clean 5-layer static overview kernel (ZERO FP / ZERO dynamic rigid-body physics):
  core/engine/   engine_core, scene_helpers, env_director, uniform_bus,
                 audio_engine, prop_lifecycle, batch_static
  core/overview/ overview_camera, overview_interact, collider_registry, render_loop
  core/zones/    zone_assembly, split_runtime_shim
  core/props/    shared_props, 12 prop packs, prop_static_polish, manifest.json
  core/wildlife/ manifest.json, wildlife_base.js, species/*.js (7 packs), world_adapter.js

所有工具（merge.py / split.py / dev_server.py / props_studio.py）必须统一从本模块读取
脚本顺序，严禁手写硬编码核心脚本列表。
"""
import json
from pathlib import Path
from typing import Dict, Iterable, List, Optional, Set

ROOT = Path(__file__).resolve().parent.parent
PROP_MANIFEST_PATH = ROOT / "core" / "props" / "manifest.json"
WILDLIFE_MANIFEST_PATH = ROOT / "core" / "wildlife" / "manifest.json"

THREE_BUNDLE_FILE = "core/engine/three_bundle.js"
SHELL_HEAD_FILE = "core/engine/shell_head.html"

CORE_ENGINE_FILES: List[str] = [
    "core/engine/engine_core.js",
    "core/engine/lighting_profiles.js",
    "core/engine/quality_director.js",
    "core/engine/resource_pool.js",
    "core/engine/shelter_map.js",
    "core/engine/planar_reflector.js",
    "core/engine/water_system.js",
    "core/engine/waterfall_fx.js",
    "core/engine/scene_helpers.js",
    "core/engine/time_lighting_kernel.js",
    "core/engine/sky_ibl.js",
    "core/engine/sky_dome.js",
    "core/engine/env_director.js",
    "core/engine/uniform_bus.js",
    "core/engine/lighting_fx.js",
    "core/engine/post_bloom.js",
    "core/engine/weather_fx.js",
    "core/engine/audio_engine.js",
    "core/engine/prop_lifecycle.js",
    "core/engine/batch_static.js",
]

CORE_OVERVIEW_FILES: List[str] = [
    "core/overview/overview_camera.js",
    "core/overview/overview_interact.js",
    "core/overview/collider_registry.js",
]

CORE_ZONE_FILES: List[str] = [
    "core/zones/zone_assembly.js",
]

CORE_PROP_PRE_FILES: List[str] = [
    "core/props/shared_props.js",
]

# Local dev-server-only overview modules (never bundled into dist/*.html or single-zone previews).
DEV_EXTRA_OVERVIEW_FILES: List[str] = [
    "core/overview/modular_edit_mode.js",
]

# Retired dynamic-physics modules (kept as empty lists for import compatibility).
CORE_PHYSICS_FILES: List[str] = []
CORE_RUNTIME_FILES: List[str] = CORE_ENGINE_FILES + CORE_OVERVIEW_FILES + CORE_ZONE_FILES

# World / split post-zone tail (render loop is loaded LAST after zones/shim/wildlife).
WORLD_POST_ZONE_FILES: List[str] = [
    "core/overview/render_loop.js",
]

WILDLIFE_BASE_FILE = "core/wildlife/wildlife_base.js"
WILDLIFE_WORLD_ADAPTER_FILE = "core/wildlife/world_adapter.js"
SPLIT_SHIM_FILE = "core/zones/split_runtime_shim.js"

OPTIONAL_SPEC_FILES: Dict[str, str] = {
    "water_spec": "core/engine/optional/water_spec.js",
    "wildlife_kit": "core/engine/optional/wildlife_kit.js",
}

# No runtimePost pruning map is required any more (single static polish module).
RUNTIME_POST_PACK_MAP: Dict[str, Set[str]] = {}


def load_prop_manifest() -> dict:
    if not PROP_MANIFEST_PATH.exists():
        return {"packs": [], "runtimePre": [], "runtimePost": [], "studioOnlyRuntime": []}
    return json.loads(PROP_MANIFEST_PATH.read_text(encoding="utf-8"))


def load_wildlife_manifest() -> dict:
    if not WILDLIFE_MANIFEST_PATH.exists():
        return {"baseFiles": [WILDLIFE_BASE_FILE], "worldAdapterFile": WILDLIFE_WORLD_ADAPTER_FILE, "packs": []}
    return json.loads(WILDLIFE_MANIFEST_PATH.read_text(encoding="utf-8"))


def resolve_wildlife_packs_for_spawns(
    spawn_keys: Optional[Iterable[str]],
    manifest: Optional[dict] = None,
) -> List[str]:
    """根据区块声明的 wildlifeSpawns（spawnKey 列表）解析需要按需加载的物种包 ID 列表。"""
    wm = manifest if manifest is not None else load_wildlife_manifest()
    packs = list(wm.get("packs", []))
    if spawn_keys is None:
        return [p["id"] for p in packs]
    wanted = set(spawn_keys)
    if not wanted:
        return []
    out: List[str] = []
    for p in packs:
        item_keys = {it.get("spawnKey") for it in p.get("items", []) if it.get("spawnKey")}
        if item_keys & wanted:
            out.append(p["id"])
    return out


def get_wildlife_bundle_files(
    manifest: Optional[dict] = None,
    selected_pack_ids: Optional[Iterable[str]] = None,
    spawn_keys: Optional[Iterable[str]] = None,
    include_world_adapter: bool = True,
) -> List[str]:
    """返回模块化动物资产库加载顺序：wildlife_base.js -> 选中的 species/*.js (-> world_adapter.js)。"""
    wm = manifest if manifest is not None else load_wildlife_manifest()
    packs = list(wm.get("packs", []))
    if selected_pack_ids is not None:
        wanted_packs = set(selected_pack_ids)
    elif spawn_keys is not None:
        wanted_packs = set(resolve_wildlife_packs_for_spawns(spawn_keys, wm))
    else:
        wanted_packs = {p["id"] for p in packs}

    if not wanted_packs:
        return []

    files: List[str] = list(wm.get("baseFiles") or [WILDLIFE_BASE_FILE])
    for p in packs:
        if p.get("id") in wanted_packs and p.get("file"):
            files.append(p["file"])
    if include_world_adapter:
        adapter = wm.get("worldAdapterFile") or WILDLIFE_WORLD_ADAPTER_FILE
        if adapter:
            files.append(adapter)
    return files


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


def get_core_engine_files() -> List[str]:
    return list(CORE_ENGINE_FILES)


def get_core_overview_files() -> List[str]:
    return list(CORE_OVERVIEW_FILES)


def get_core_pre_zone_files() -> List[str]:
    """engine -> overview -> zones/zone_assembly (documents order)."""
    return list(CORE_ENGINE_FILES) + list(CORE_OVERVIEW_FILES) + list(CORE_ZONE_FILES)


def get_dev_extra_overview_files() -> List[str]:
    """Local dev server extra overview scripts (read by dev_server.py)."""
    return list(DEV_EXTRA_OVERVIEW_FILES)


def get_world_core_modules(manifest: Optional[dict] = None) -> List[str]:
    """Canonical flat coreModules list derived 100% from runtime_manifest SSOT."""
    m = manifest if manifest is not None else load_prop_manifest()
    wm = load_wildlife_manifest()
    files: List[str] = [SHELL_HEAD_FILE, THREE_BUNDLE_FILE]
    files.extend(get_core_pre_zone_files())
    files.extend(CORE_PROP_PRE_FILES)
    files.extend(m.get("runtimePre", []))
    files.extend(wm.get("baseFiles") or [WILDLIFE_BASE_FILE])
    adapter = wm.get("worldAdapterFile") or WILDLIFE_WORLD_ADAPTER_FILE
    if adapter:
        files.append(adapter)
    files.extend(m.get("runtimePost", []))
    files.extend(WORLD_POST_ZONE_FILES)
    out: List[str] = []
    seen: Set[str] = set()
    for f in files:
        if f not in seen:
            seen.add(f)
            out.append(f)
    return out


def get_optional_spec_files(uses: Iterable[str]) -> List[str]:
    out: List[str] = []
    for u in uses or []:
        f = OPTIONAL_SPEC_FILES.get(u)
        if f and f not in out:
            out.append(f)
    return out


def get_prop_bundle_files(
    manifest: Optional[dict] = None,
    selected_ids: Optional[Iterable[str]] = None,
    include_studio: bool = False,
) -> List[str]:
    """返回资产层加载顺序：shared_props -> runtimePre -> packs -> runtimePost (-> studioOnlyRuntime)。
    当传入 selected_ids 时，自动补齐跨包传递依赖并剔除空选择时的资产包。
    """
    m = manifest if manifest is not None else load_prop_manifest()
    files: List[str] = []

    if selected_ids is not None:
        closed_ids = compute_transitive_prop_packs(m, selected_ids)
        closed_set = set(closed_ids)
        if not closed_set:
            if include_studio:
                files.extend(CORE_PROP_PRE_FILES)
                files.extend(m.get("runtimePre", []))
                files.extend(m.get("studioOnlyRuntime", []))
            return files
        files.extend(CORE_PROP_PRE_FILES)
        files.extend(m.get("runtimePre", []))
        for p in get_prop_pack_entries(m, selected_ids=closed_ids):
            files.append(p["file"])
        for rf in m.get("runtimePost", []):
            mapped = RUNTIME_POST_PACK_MAP.get(rf)
            if mapped is None or (mapped & closed_set):
                files.append(rf)
    else:
        files.extend(CORE_PROP_PRE_FILES)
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
    include_wildlife: bool = True,
    wildlife_pack_ids: Optional[Iterable[str]] = None,
) -> Dict[str, List[str]]:
    """返回统一资产工坊（静态资产库 + 动物动作库）本地展厅与单文件导出的唯一加载清单（单一真源）。

    顺序与主世界对齐：engine + overview + zone_assembly -> shared_props + runtimePre ->
    packs -> runtimePost -> wildlife(base + species) -> Studio UI -> render_loop（最后加载）。
    """
    m = manifest if manifest is not None else load_prop_manifest()
    selected_pack_entries = get_prop_pack_entries(m, selected_ids=selected_ids)
    runtime_post = list(m.get("runtimePost", []))
    if selected_ids is not None:
        chosen = {p.get("id") for p in selected_pack_entries}
        runtime_post = [
            rf for rf in runtime_post
            if RUNTIME_POST_PACK_MAP.get(rf) is None or (RUNTIME_POST_PACK_MAP[rf] & chosen)
        ]
    wm = load_wildlife_manifest() if include_wildlife else {"baseFiles": [], "packs": []}
    wildlife_files = get_wildlife_bundle_files(
        wm,
        selected_pack_ids=wildlife_pack_ids,
        include_world_adapter=False,
    ) if include_wildlife else []
    return {
        "core_pre": list(CORE_ENGINE_FILES) + list(CORE_OVERVIEW_FILES) + list(CORE_ZONE_FILES) + list(CORE_PROP_PRE_FILES),
        "runtime_pre": list(m.get("runtimePre", [])),
        "packs": [p["file"] for p in selected_pack_entries],
        "runtime_post": runtime_post,
        "wildlife": wildlife_files,
        "post_world": [],
        "studio_only": list(m.get("studioOnlyRuntime", [])),
        "render_loop": list(WORLD_POST_ZONE_FILES),
    }


def get_world_post_zone_files() -> List[str]:
    """返回主世界/单区预览在区块脚本之后的统一加载尾（render_loop）。"""
    return list(WORLD_POST_ZONE_FILES)


def get_world_load_order(
    manifest: Optional[dict] = None,
    zone_files: Optional[List[str]] = None,
    include_shim: bool = False,
    include_wildlife: bool = True,
    uses: Optional[Iterable[str]] = None,
    selected_prop_ids: Optional[Iterable[str]] = None,
) -> List[str]:
    """完整主世界/单区脚本顺序（省略 three_bundle 与 shell_head 由调用方处理）。"""
    files: List[str] = []
    files.extend(get_core_pre_zone_files())
    files.extend(get_prop_bundle_files(manifest, selected_ids=selected_prop_ids))
    files.extend(get_optional_spec_files(uses or []))
    if zone_files:
        files.extend(zone_files)
    if include_shim:
        files.append(SPLIT_SHIM_FILE)
    if include_wildlife:
        files.extend(get_wildlife_bundle_files(include_world_adapter=True))
    files.extend(get_world_post_zone_files())
    return files
