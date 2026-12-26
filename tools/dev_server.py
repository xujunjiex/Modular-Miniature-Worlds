#!/usr/bin/env python3
"""
dev_server.py — 光坂町本地模块化开发服务器与 WebUI 拆分工作台后端 (v2.1)
职责：
  1. 本地直接按拆分后的多文件结构运行完整主世界（core/*.js + zones/*/layout.js），
     无需合并为巨型单 HTML；修改任意区块文件后刷新页面立即生效。
  2. 为内嵌本地 WebUI（core/local_workbench_ui.js）提供本地 API：
     - GET  /api/zones        : 获取全部区块元数据、独立资产清单摘要与待审 proposals
     - POST /api/split        : 按选区/邻区/可选接口实时生成单 HTML（落盘 dist/ 并供直接下载）
     - POST /api/new-zone     : 创建新扩展区块脚手架并立即导出单 HTML
     - POST /api/ingest       : 双模式交回入库（精简 3-SLOT 片段 / 完整单 HTML SHA-256 验签）
     - POST /api/build-merged : 最终打包单文件 dist/hikarizaka_world_merged.html
     - POST /api/validate     : 运行自动化体检门禁并返回纯文本结果
     - GET  /api/download     : 触发浏览器直接下载 dist/ 下指定导出文件
"""
import argparse
import io
import json
import mimetypes
import re
import subprocess
import sys
import urllib.parse
import webbrowser
from contextlib import redirect_stderr, redirect_stdout
from http import HTTPStatus
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from merge import build_merged_world, ingest_content, sync_world_manifest
from props_studio import export_prop_studio_html, ingest_prop_studio, render_local_props_studio_html
from runtime_manifest import (
    get_core_pre_zone_files,
    get_prop_bundle_files,
    get_optional_spec_files,
    get_wildlife_bundle_files,
    get_world_post_zone_files,
    load_wildlife_manifest,
    SHELL_HEAD_FILE,
    THREE_BUNDLE_FILE,
)
from split import export_split_html, load_all_zone_metas, load_prop_packs_manifest, scaffold_new_zone

ROOT = Path(__file__).resolve().parent.parent


def split_zone1_parts() -> list:
    z1_full = (ROOT / "zones/01_core_street/layout.js").read_text(encoding="utf-8")
    m_s2 = z1_full.find("// [SOURCE_SLICE L7523..L8044]")
    m_s3 = z1_full.find("// [SOURCE_SLICE L8098..L8413]")
    m_s4 = z1_full.find("// [SOURCE_SLICE L10343..L10653]")
    if m_s2 == -1 or m_s3 == -1 or m_s4 == -1:
        raise RuntimeError("zones/01_core_street/layout.js 缺失关键 SOURCE_SLICE 切片标记")
    return [z1_full[:m_s2], z1_full[m_s2:m_s3], z1_full[m_s3:m_s4], z1_full[m_s4:]]


def _build_live_world_context(manifest: dict, all_metas: list, active_ids: list, target_id: str) -> dict:
    zones_ctx = []
    meta_by_id = {m["id"]: m for m in all_metas}
    for zm in all_metas:
        zones_ctx.append({
            "id": zm["id"], "num": zm["num"], "name": zm["name"],
            "bounds": zm["bounds"], "uses": zm.get("uses", []),
            "defaultCamera": zm.get("defaultCamera"),
            "spawnPoint": zm.get("spawnPoint"),
            "wildlifeSpawns": zm.get("wildlifeSpawns", []),
            "wildlifeConfig": zm.get("wildlifeConfig"),
            "seams": zm.get("seams", {}),
            "color": zm.get("color", "#a8d8b9"),
            "status": zm.get("status", "draft"),
        })
    tmeta = meta_by_id.get(target_id, {})
    return {
        "schemaVersion": "2.5-live",
        "worldName": manifest.get("worldName", "光坂町"),
        "targetZoneId": target_id,
        "targetZoneName": tmeta.get("name", target_id),
        "activeZoneIds": active_ids,
        "refZoneIds": [z for z in active_ids if z != target_id],
        "targetPropPacks": [],
        "refRequiredPropPacks": [],
        "bundledPropPacks": [],
        "worldviewRedLines": manifest.get("worldviewRedLines", []),
        "extensionApi": [
            "HikarizakaZoneAPI.registerWalkBounds({ x: [x0, x1], z: [z0, z1] })",
            "HikarizakaZoneAPI.registerFloorHeight(bounds, (x, z, curY) => y)",
            "HikarizakaZoneAPI.registerStaticBoxes([{ x0, x1, y0, y1, z0, z1 }])",
            "HikarizakaZoneAPI.registerWildlifeObstacles([{ x0, x1, y0, y1, z0, z1 } | { x, z, r }])",
            "HikarizakaZoneAPI.registerSnowShelter({ x0, x1, y0, y1, z0, z1 })",
            "HikarizakaZoneAPI.onPostCoreReady(zoneId, fn)",
            "HikarizakaZoneAPI.onWildlifeReady(({ HK, wildlifeRoot, EnvState, water, mainMap, hitMeshes, dynamicAgents, STATIC_OBSTACLES, HKAnimalCtx }) => {})",
            "HKOverviewInteract.registerClickTarget(id, { object, label, onClick })",
        ],
        "zones": zones_ctx,
    }


def render_modular_index_html(zones_param: str = "") -> str:
    """生成真正按模块分文件加载的本地开发入口 HTML（实时 <script src> 服务，不拼接巨型单文件）。

    路由：
      /                                    -> 完整工程级主世界（全部启用区块 + 全部资产包）
      /?zones=04_south_park_subway         -> 实时单区组合
      /?zones=04_south_park_subway,08_...  -> 实时多区组合
    所有核心模块与资产包均直接以 /core/... 与 /zones/... 文件加载（零复制资产库代码到区文件）。
    """
    manifest = sync_world_manifest()
    shell_head = (ROOT / SHELL_HEAD_FILE).read_text(encoding="utf-8")
    all_metas = load_all_zone_metas()
    all_zone_ids = [z["id"] for z in manifest.get("zones", [])]
    # Template-only zones (templateOnly=true) are not in the merged 8-zone manifest,
    # but must still be directly loadable via /?zones=99_template_demo.
    known_zone_ids = list(all_zone_ids)
    for zm in all_metas:
        if zm.get("id") and zm["id"] not in known_zone_ids:
            known_zone_ids.append(zm["id"])
    valid_ids = set(known_zone_ids)

    requested = [s.strip() for s in (zones_param or "").split(",") if s.strip()]
    is_subset = bool(requested)
    if is_subset:
        wanted = [z for z in requested if z in valid_ids]
        if not wanted:
            wanted = list(all_zone_ids)
        active_ids = [zid for zid in known_zone_ids if zid in set(wanted)]
    else:
        active_ids = list(all_zone_ids)
    active_ids = active_ids or list(all_zone_ids)
    target_id = active_ids[0]
    world_context = _build_live_world_context(manifest, all_metas, active_ids, target_id)

    pm = load_prop_packs_manifest()
    all_prop_files = get_prop_bundle_files(pm)

    scripts = [
        f'<script src="/{THREE_BUNDLE_FILE}"></script>',
        f"<script>\nwindow.HIKARI_LOCAL_DEV = true;\nwindow.__HIKARI_BUILDING_ZONE = null;\n"
        f"window.HIKARI_WORLD_MANIFEST = {json.dumps(manifest, ensure_ascii=False)};\n"
        f"window.WORLD_CONTEXT = {json.dumps(world_context, ensure_ascii=False)};\n"
        f"</script>",
    ]
    # engine -> overview -> zones/zone_assembly (dynamically reload runtime_manifest so newly added core scripts take effect without restarting dev_server.py)
    import importlib
    import runtime_manifest as _rm_live
    try:
        importlib.reload(_rm_live)
    except Exception:
        pass
    for rf in _rm_live.get_core_pre_zone_files():
        scripts.append(f'<script src="/{rf}"></script>')
    # props: shared_props -> runtimePre -> packs -> runtimePost (all loaded live from /core/props/*)
    for rf in all_prop_files:
        scripts.append(f'<script src="/{rf}"></script>')
    # optional specs
    for rf in get_optional_spec_files(["water_spec", "wildlife_kit"]):
        scripts.append(f'<script src="/{rf}"></script>')

    # active zones (live /zones/<id>/layout.js; no prop library code copied into zone files)
    def _emit_zone_script(zid: str, part: int = 0):
        scripts.append(f'<script>window.__HIKARI_BUILDING_ZONE = {json.dumps(zid)};</script>')
        q = urllib.parse.quote(zid)
        src = f'/zones/{q}/layout.js' + (f'?part={part}' if part else '')
        scripts.append(f'<script src="{src}"></script>')

    # every zone layout (including 01_core_street) is a self-contained strict IIFE
    for zid in active_ids:
        _emit_zone_script(zid)
    scripts.append('<script>window.__HIKARI_BUILDING_ZONE = null;</script>')

    # subset composition gets the pure-overview split shim (bounds + camera framing + colliderRegistry.syncScene)
    if is_subset:
        scripts.append(
            "<script>window.HIKARI_SPLIT_CONFIG = "
            + json.dumps({"targetZoneId": target_id, "activeZoneIds": active_ids}, ensure_ascii=False)
            + ";</script>"
        )
        scripts.append('<script src="/core/zones/split_runtime_shim.js"></script>')

    # modular wildlife asset library (on-demand species packs per active zone; full 7 packs in full world)
    _wm = load_wildlife_manifest()
    if is_subset:
        active_wildlife = []
        for zid in active_ids:
            mp = ROOT / "zones" / zid / "zone.meta.json"
            if mp.exists():
                try:
                    active_wildlife.extend(json.loads(mp.read_text(encoding="utf-8")).get("wildlifeSpawns", []))
                except Exception:
                    pass
        if active_wildlife:
            scripts.append(f"<script>window.HIKARI_ACTIVE_WILDLIFE = new Set({json.dumps(active_wildlife, ensure_ascii=False)});</script>")
            for rf in get_wildlife_bundle_files(_wm, spawn_keys=active_wildlife, include_world_adapter=True):
                scripts.append(f'<script src="/{rf}"></script>')
    else:
        for rf in get_wildlife_bundle_files(_wm, include_world_adapter=True):
            scripts.append(f'<script src="/{rf}"></script>')

    # Local dev modular edit mode (main world zone selector + single-zone asset highlighter/exporter)
    # Path comes from runtime_manifest.py SSOT (DEV_EXTRA_OVERVIEW_FILES), never hardcoded here.
    for rf in _rm_live.get_dev_extra_overview_files():
        scripts.append(f'<script src="/{rf}"></script>')

    # unified overview render loop LAST (auto-starts)
    for rf in get_world_post_zone_files():
        scripts.append(f'<script src="/{rf}"></script>')

    return shell_head + "\n" + "\n".join(scripts) + "\n</body>\n</html>\n"


def collect_zones_payload() -> dict:
    manifest = sync_world_manifest()
    metas = load_all_zone_metas()
    zones_out = []
    for m in metas:
        zid = m["id"]
        am_path = ROOT / "zones" / zid / "assets.manifest.json"
        am = json.loads(am_path.read_text(encoding="utf-8")) if am_path.exists() else {}
        zones_out.append({
            **m,
            "assets": {
                "stats": am.get("stats", {}),
                "namedNodes": am.get("namedNodes", []),
                "interactables": am.get("interactables", []),
                "localBuilders": am.get("localBuilders", []),
                "customWildlife": am.get("customWildlife", []),
            },
        })
    proposals = []
    pdir = ROOT / "proposals"
    if pdir.exists():
        for pf in sorted(pdir.glob("*.json"), reverse=True):
            try:
                pdata = json.loads(pf.read_text(encoding="utf-8"))
                proposals.append({
                    "file": pf.name,
                    "zoneId": pdata.get("zoneId", ""),
                    "status": pdata.get("status", ""),
                    "count": len(pdata.get("proposals", [])),
                    "proposals": pdata.get("proposals", []),
                })
            except Exception:
                pass
    prop_manifest = load_prop_packs_manifest()
    return {
        "ok": True,
        "worldName": manifest.get("worldName", "光坂町"),
        "schemaVersion": manifest.get("schemaVersion", "2.3"),
        "worldviewRedLines": manifest.get("worldviewRedLines", []),
        "propPacks": prop_manifest.get("packs", []),
        "propDesignRules": prop_manifest.get("designRules", []),
        "zones": zones_out,
        "proposals": proposals,
    }


def safe_resolve_under(base: Path, rel_str: str):
    rel_clean = rel_str.lstrip("/\\")
    target = (base / rel_clean).resolve()
    try:
        target.relative_to(base.resolve())
    except ValueError:
        return None
    return target


class HikariDevHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        sys.stdout.write(f"[DEV] {self.address_string()} - {fmt % args}\n")

    def _send_bytes(self, data: bytes, content_type: str, status: int = 200, extra_headers: dict = None):
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate")
        if extra_headers:
            for k, v in extra_headers.items():
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _send_json(self, obj: dict, status: int = 200):
        raw = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self._send_bytes(raw, "application/json; charset=utf-8", status=status)

    def _read_json_body(self) -> dict:
        length = int(self.headers.get("Content-Length", "0") or "0")
        if length <= 0:
            return {}
        raw = self.rfile.read(length)
        return json.loads(raw.decode("utf-8"))

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)
        qs = urllib.parse.parse_qs(parsed.query)

        try:
            if path in ("/", "/index.html"):
                zones_param = (qs.get("zones") or [""])[0]
                html = render_modular_index_html(zones_param)
                self._send_bytes(html.encode("utf-8"), "text/html; charset=utf-8")
                return

            if path in ("/studio", "/studio/", "/studio.html", "/props", "/props/", "/props.html"):
                html = render_local_props_studio_html()
                self._send_bytes(html.encode("utf-8"), "text/html; charset=utf-8")
                return

            if path in ("/export", "/export/", "/export.html"):
                panel_path = ROOT / "tools" / "export_panel.html"
                self._send_bytes(panel_path.read_bytes(), "text/html; charset=utf-8")
                return

            if path == "/api/zones":
                self._send_json(collect_zones_payload())
                return

            if path == "/api/download":
                rel = (qs.get("file") or [""])[0]
                target = safe_resolve_under(ROOT / "dist", rel[5:] if rel.startswith("dist/") else rel)
                if not target or not target.is_file():
                    self._send_json({"ok": False, "error": f"文件不存在: {rel}"}, status=404)
                    return
                data = target.read_bytes()
                fname_ascii = re.sub(r"[^A-Za-z0-9_.\-]", "_", target.name)
                fname_utf8 = urllib.parse.quote(target.name)
                self._send_bytes(
                    data,
                    "application/octet-stream",
                    extra_headers={
                        "Content-Disposition": f"attachment; filename=\"{fname_ascii}\"; filename*=UTF-8''{fname_utf8}"
                    },
                )
                return

            # 01_core_street 按 part=1..4 动态切片输出，保证模块化加载与主场景 100% 同序
            if path == "/zones/01_core_street/layout.js" and "part" in qs:
                part_idx = int(qs["part"][0])
                parts = split_zone1_parts()
                if not (1 <= part_idx <= len(parts)):
                    self._send_json({"ok": False, "error": "Invalid part index"}, status=400)
                    return
                self._send_bytes(parts[part_idx - 1].encode("utf-8"), "application/javascript; charset=utf-8")
                return

            # 受限静态文件服务（仅允许 core/ zones/ dist/ proposals/ 与根清单）
            allowed_prefixes = ("/core/", "/zones/", "/dist/", "/proposals/")
            if path.startswith(allowed_prefixes) or path in ("/world.manifest.json", "/SPEC_V2.md"):
                target = safe_resolve_under(ROOT, path)
                if not target or not target.is_file():
                    self._send_bytes(b"Not Found", "text/plain; charset=utf-8", status=404)
                    return
                ctype, _ = mimetypes.guess_type(str(target))
                if target.suffix == ".js":
                    ctype = "application/javascript; charset=utf-8"
                elif target.suffix == ".json":
                    ctype = "application/json; charset=utf-8"
                elif target.suffix == ".html":
                    ctype = "text/html; charset=utf-8"
                elif target.suffix == ".md":
                    ctype = "text/markdown; charset=utf-8"
                else:
                    ctype = ctype or "application/octet-stream"
                self._send_bytes(target.read_bytes(), ctype)
                return

            self._send_bytes(b"Not Found", "text/plain; charset=utf-8", status=404)
        except Exception as exc:
            self._send_json({"ok": False, "error": str(exc)}, status=500)

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        path = urllib.parse.unquote(parsed.path)

        try:
            body = self._read_json_body()
        except Exception as exc:
            self._send_json({"ok": False, "error": f"无效的 JSON 请求体: {exc}"}, status=400)
            return

        buf = io.StringIO()
        try:
            if path == "/api/split":
                raw_zones = body.get("zones")
                if isinstance(raw_zones, list) and raw_zones:
                    clean_zones = [str(z).strip() for z in raw_zones if re.match(r"^[A-Za-z0-9_\-]+$", str(z).strip())]
                    if not clean_zones:
                        self._send_json({"ok": False, "error": "无效的区块 ID 列表"}, status=400)
                        return
                    target_id = clean_zones[0]
                    refs = clean_zones[1:]
                else:
                    target_id = str(body.get("target", "")).strip()
                    if not re.match(r"^[A-Za-z0-9_\-]+$", target_id):
                        self._send_json({"ok": False, "error": "无效的区块 ID"}, status=400)
                        return
                    refs = [str(r).strip() for r in (body.get("refs") or []) if str(r).strip() and str(r).strip() != target_id]
                with_wildlife = bool(body.get("withWildlife", False))
                with_water = bool(body.get("withWater", False))
                include_all_props = bool(body.get("allProps", False))
                prop_packs = body.get("propPacks", None)
                if isinstance(prop_packs, list):
                    prop_packs = [str(p).strip() for p in prop_packs if str(p).strip()]
                else:
                    prop_packs = None
                if not refs:
                    fname = f"preview_{target_id}.html"
                elif len(refs) == 1:
                    fname = f"preview_{target_id}__{refs[0]}.html"
                else:
                    fname = f"preview_{target_id}_plus_{len(refs)}zones.html"
                out_path = ROOT / "dist" / fname
                with redirect_stdout(buf), redirect_stderr(buf):
                    export_split_html(
                        target_id,
                        refs,
                        out_path,
                        include_wildlife=with_wildlife,
                        include_water=with_water,
                        prop_packs=prop_packs,
                        include_all_props=include_all_props,
                    )
                txt = out_path.read_text(encoding="utf-8")
                rel_path = f"dist/{out_path.name}"
                self._send_json({
                    "ok": True,
                    "zoneId": target_id,
                    "zones": [target_id] + refs,
                    "filename": out_path.name,
                    "distRelPath": rel_path,
                    "downloadUrl": f"/api/download?file={urllib.parse.quote(rel_path)}",
                    "previewUrl": f"/{urllib.parse.quote(rel_path)}",
                    "sizeBytes": out_path.stat().st_size,
                    "lines": len(txt.splitlines()),
                    "log": buf.getvalue().strip(),
                })
                return

            if path == "/api/new-zone":
                zid = str(body.get("id", "")).strip()
                name = str(body.get("name", "")).strip() or zid
                bounds = body.get("bounds")
                if not re.match(r"^[A-Za-z0-9_\-]+$", zid):
                    self._send_json({"ok": False, "error": "区块 ID 仅允许字母、数字、下划线与连字符（如 08_south_canal）"}, status=400)
                    return
                if (ROOT / "zones" / zid).exists():
                    self._send_json({"ok": False, "error": f"区块 zones/{zid} 已存在"}, status=400)
                    return
                if not (isinstance(bounds, list) and len(bounds) == 4):
                    self._send_json({"ok": False, "error": "bounds 必须为 [x0, x1, z0, z1]"}, status=400)
                    return
                bounds_str = ",".join(str(float(v)) for v in bounds)
                refs = [str(r).strip() for r in (body.get("refs") or []) if str(r).strip()]
                with_wildlife = bool(body.get("withWildlife", False))
                with_water = bool(body.get("withWater", True))
                prop_packs = body.get("propPacks", None)
                if isinstance(prop_packs, list):
                    prop_packs = [str(p).strip() for p in prop_packs if str(p).strip()]
                else:
                    prop_packs = None
                uses = []
                if with_water:
                    uses.append("water_spec")
                if with_wildlife:
                    uses.append("wildlife_engine")
                out_path = ROOT / "dist" / f"preview_{zid}.html"
                with redirect_stdout(buf), redirect_stderr(buf):
                    meta = scaffold_new_zone(zid, name, bounds_str, uses_list=uses, prop_packs=prop_packs)
                    sync_world_manifest()
                    export_split_html(zid, refs, out_path, include_wildlife=with_wildlife, include_water=with_water, prop_packs=prop_packs)
                txt = out_path.read_text(encoding="utf-8")
                rel_path = f"dist/{out_path.name}"
                self._send_json({
                    "ok": True,
                    "zoneId": zid,
                    "meta": meta,
                    "filename": out_path.name,
                    "distRelPath": rel_path,
                    "downloadUrl": f"/api/download?file={urllib.parse.quote(rel_path)}",
                    "previewUrl": f"/{urllib.parse.quote(rel_path)}",
                    "sizeBytes": out_path.stat().st_size,
                    "lines": len(txt.splitlines()),
                    "log": buf.getvalue().strip(),
                })
                return

            if path == "/api/ingest":
                mode = str(body.get("mode", "slots")).strip()
                content = str(body.get("content", ""))
                source_name = str(body.get("sourceName", "webui_paste")).strip() or "webui_paste"
                allow_core_diff = bool(body.get("allowCoreDiff", False))
                rebuild_merged = bool(body.get("rebuildMerged", False))
                if not content.strip():
                    self._send_json({"ok": False, "error": "请粘贴 SLOT 片段或选择交回的 HTML 文件"}, status=400)
                    return
                with redirect_stdout(buf), redirect_stderr(buf):
                    ingest_content(
                        content,
                        source_name,
                        verify_readonly=(mode == "html"),
                        allow_core_diff=(allow_core_diff if mode == "html" else True),
                    )
                    if rebuild_merged:
                        build_merged_world(ROOT / "dist/hikarizaka_world_merged.html")
                self._send_json({"ok": True, "log": buf.getvalue().strip()})
                return

            if path == "/api/build-merged":
                out_path = ROOT / "dist/hikarizaka_world_merged.html"
                with redirect_stdout(buf), redirect_stderr(buf):
                    build_merged_world(out_path)
                txt = out_path.read_text(encoding="utf-8")
                rel_path = f"dist/{out_path.name}"
                self._send_json({
                    "ok": True,
                    "filename": out_path.name,
                    "distRelPath": rel_path,
                    "downloadUrl": f"/api/download?file={urllib.parse.quote(rel_path)}",
                    "previewUrl": f"/{urllib.parse.quote(rel_path)}",
                    "sizeBytes": out_path.stat().st_size,
                    "lines": len(txt.splitlines()),
                    "log": buf.getvalue().strip(),
                })
                return

            if path == "/api/props/export":
                raw_packs = body.get("packs")
                raw_items = body.get("items")
                raw_wl_spawns = body.get("wildlifeSpawns")
                scope_title = str(body.get("scopeTitle", "")).strip()
                clean_items = [str(x).strip() for x in raw_items if str(x).strip()] if isinstance(raw_items, list) else []
                clean_wl = [str(x).strip() for x in raw_wl_spawns if str(x).strip()] if isinstance(raw_wl_spawns, list) else []
                if isinstance(raw_packs, list) and raw_packs:
                    pack_ids = [str(p).strip() for p in raw_packs if str(p).strip()]
                elif clean_items:
                    pack_ids = ["auto"]
                else:
                    pack_ids = ["all"]
                include_wildlife = bool(body.get("includeWildlife", bool(clean_wl) or not clean_items))
                wl_packs = body.get("wildlifePacks", None)
                if isinstance(wl_packs, list) and wl_packs:
                    wl_packs = [str(p).strip() for p in wl_packs if str(p).strip()]
                else:
                    wl_packs = None
                if clean_items or clean_wl:
                    slug = re.sub(r"[^A-Za-z0-9_\-]", "_", scope_title or f"selected_{len(clean_items)}p_{len(clean_wl)}w")[:48]
                    out_path = ROOT / "dist" / f"assets_{slug}.html"
                else:
                    tag = "all" if pack_ids == ["all"] else ("_".join(pack_ids) if len(pack_ids) <= 2 else f"{len(pack_ids)}packs")
                    wl_suffix = "_with_wildlife" if include_wildlife else ""
                    out_path = ROOT / "dist" / f"prop_studio_{tag}{wl_suffix}.html"
                with redirect_stdout(buf), redirect_stderr(buf):
                    res = export_prop_studio_html(
                        pack_ids,
                        out_path,
                        include_wildlife=include_wildlife,
                        wildlife_pack_ids=wl_packs,
                        filter_items=clean_items or None,
                        filter_wildlife=clean_wl or None,
                        scope_title=scope_title,
                    )
                rel_path = f"dist/{out_path.name}"
                self._send_json({
                    "ok": True,
                    "packs": res["packs"],
                    "filename": out_path.name,
                    "distRelPath": rel_path,
                    "downloadUrl": f"/api/download?file={urllib.parse.quote(rel_path)}",
                    "previewUrl": f"/{urllib.parse.quote(rel_path)}",
                    "sizeBytes": out_path.stat().st_size,
                    "lines": res["lines"],
                    "log": buf.getvalue().strip(),
                })
                return

            if path == "/api/props/ingest":
                mode = str(body.get("mode", "slots")).strip()
                content = str(body.get("content", ""))
                source_name = str(body.get("sourceName", "prop_studio_paste.txt")).strip() or "prop_studio_paste.txt"
                allow_core_diff = bool(body.get("allowCoreDiff", False))
                if not content.strip():
                    self._send_json({"ok": False, "error": "请粘贴 SLOT:PROP_PACK 片段或选择交回的资产库工坊 HTML 文件"}, status=400)
                    return
                with redirect_stdout(buf), redirect_stderr(buf):
                    res = ingest_prop_studio(
                        content,
                        source_name,
                        verify_readonly=(mode == "html"),
                        allow_core_diff=(allow_core_diff if mode == "html" else True),
                    )
                self._send_json({
                    "ok": True,
                    "updatedPacks": res["updatedPacks"],
                    "backupDir": res["backupDir"],
                    "gate": res["gate"],
                    "log": buf.getvalue().strip(),
                })
                return

            if path == "/api/validate":
                full = bool(body.get("full", False))
                cmd = [sys.executable, str(ROOT / "tools/validate.py")]
                if not full:
                    cmd.append("--skip-split-matrix")
                r = subprocess.run(cmd, cwd=str(ROOT), capture_output=True, text=True)
                self._send_json({
                    "ok": r.returncode == 0,
                    "output": (r.stdout + "\n" + r.stderr).strip(),
                }, status=(200 if r.returncode == 0 else 400))
                return

            self._send_json({"ok": False, "error": f"未知接口: {path}"}, status=404)
        except SystemExit as se:
            msg = str(se) or buf.getvalue().strip() or "操作被校验门禁拦截"
            self._send_json({"ok": False, "error": msg, "log": buf.getvalue().strip()}, status=400)
        except Exception as exc:
            self._send_json({"ok": False, "error": str(exc), "log": buf.getvalue().strip()}, status=500)


def main():
    if hasattr(sys.stdout, "reconfigure"):
        try:
            sys.stdout.reconfigure(encoding="utf-8", errors="replace")
            sys.stderr.reconfigure(encoding="utf-8", errors="replace")
        except Exception:
            pass

    ap = argparse.ArgumentParser(description="光坂町本地模块化开发服务器与 WebUI 拆分工作台")
    ap.add_argument("--host", default="127.0.0.1", help="监听地址（默认 127.0.0.1）")
    ap.add_argument("--port", type=int, default=8765, help="监听端口（默认 8765）")
    ap.add_argument("--no-open", action="store_true", help="启动后不自动打开浏览器")
    args = ap.parse_args()

    import os
    class ReusableThreadingHTTPServer(ThreadingHTTPServer):
        allow_reuse_address = (os.name != "nt")

    server = None
    bound_port = args.port
    for p in range(args.port, args.port + 10):
        try:
            server = ReusableThreadingHTTPServer((args.host, p), HikariDevHandler)
            bound_port = p
            break
        except OSError:
            continue
    if server is None:
        raise SystemExit(f"[ERROR] 端口 {args.port}~{args.port + 9} 均被占用，请关闭占用进程或通过 --port 指定其他端口。")

    url = f"http://{args.host}:{bound_port}/"
    print("=" * 68, flush=True)
    print(" 光坂町 (Hikarizaka) 本地模块化直跑服务已启动", flush=True)
    print(f" 访问地址: {url}", flush=True)
    print(" 加载模式: 真实多文件直跑 (/core/engine + /core/overview + /core/props + /zones/*/layout.js)", flush=True)
    print(f" 单/多区  : {url}?zones=04_south_park_subway 或 ?zones=04_south_park_subway,08_south_canal", flush=True)
    print(f" 导出面板 : {url}export  (零 WebGL 轻量网页勾选导出单个/多区/资产库 HTML)", flush=True)
    print(f" 资产工坊 : {url}studio  (实时加载同一套 /core/engine + /core/overview + /core/props 文件)", flush=True)
    print(" WebUI   : /api/zones /api/split /api/new-zone /api/ingest /api/build-merged /api/validate 仍可用", flush=True)
    print(" 按 Ctrl+C 停止服务（关闭此窗口也会停止本地服务）", flush=True)
    print("=" * 68, flush=True)
    if not args.no_open:
        try:
            webbrowser.open(url)
        except Exception:
            pass
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n[DEV] 服务已停止。", flush=True)
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
