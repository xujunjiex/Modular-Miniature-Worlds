#!/usr/bin/env python3
"""
tools/test_all_zones_e2e.py — Batch 3 all-zones + full merged world Headless Chrome E2E gate
================================================================================================
Drives real Headless Chrome via CDP over dist/:
  - preview_01_core_street.html .. preview_08_south_canal.html
  - hikarizaka_world_merged.html
For every bundle:
  frames >= 5, uncaughtErrors === 0, FPController === undefined, Physics3D.bodies.length === 0,
  [B] collider overlay toggles ON then OFF cleanly with zero errors.
Captures 3 final showcase PNGs into dist/_e2e_shots/:
  05_full_world_overview.png
  06_full_world_colliders_B.png
  07_zone01_core_street.png
Exits 0 only when every check passes.
"""
import functools
import http.server
import json
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_clean_overview_e2e import (  # noqa: E402
    MiniCDP,
    QuietHandler,
    ERROR_COLLECTOR_SRC,
    evaluate,
    page_exceptions_since,
    page_error_snapshot,
    dispatch_key,
    wait_frames,
    capture_shot,
    find_chrome_binary,
    ROOT,
    DIST,
    ZONE04_HIDE_HUD_JS,
)

def load_preview_zones(root=None):
    """Discover all non-template zones dynamically from zones/*/zone.meta.json."""
    base = Path(root) if root else ROOT
    zones = []
    for mp in sorted((base / "zones").glob("*/zone.meta.json")):
        try:
            meta = json.loads(mp.read_text(encoding="utf-8"))
        except Exception:
            continue
        if meta.get("templateOnly"):
            continue
        zones.append((int(meta.get("num", 999)), meta.get("id") or mp.parent.name))
    return [zid for _, zid in sorted(zones)]


PREVIEW_ZONES = load_preview_zones()
MERGED_WORLD = "hikarizaka_world_merged.html"

OVERLAY_STATE_JS = r"""
(() => {
  const reg = window.HKColliderRegistry;
  const stats = reg && typeof reg.getStats === 'function' ? reg.getStats() : null;
  const sc = (typeof scene !== 'undefined' && scene) ? scene : null;
  let overlay = null;
  if (sc) sc.traverse((o) => { if (!overlay && o && o.name === '__HK_COLLIDER_REGISTRY_VIS__') overlay = o; });
  const grpStatic = overlay && overlay.getObjectByName('VisArchStaticBoxes');
  const grpProps = overlay && overlay.getObjectByName('VisHKPropsMultiPrimitive');
  const countDrawable = (g) => {
    let n = 0;
    if (!g) return 0;
    g.traverse((o) => { if (o && (o.isMesh || o.isLine || o.isLineSegments)) n++; });
    return n;
  };
  const bodies = (window.Physics3D && Array.isArray(window.Physics3D.bodies))
    ? window.Physics3D.bodies.length
    : ((window.Hikarizaka && window.Hikarizaka.Physics3D && Array.isArray(window.Hikarizaka.Physics3D.bodies))
      ? window.Hikarizaka.Physics3D.bodies.length : -1);
  return {
    frames: Number(window.__HIKARI_FRAME_ID || 0),
    FPControllerUndefined: (typeof FPController === 'undefined') && (typeof window.FPController === 'undefined'),
    bodies,
    splitTargetZone: window.__HIKARI_SPLIT_TARGET_ZONE || null,
    hasOverviewInteract: !!(window.HKOverviewInteract && window.HKOverviewInteract.clickAt),
    hasColliderRegistry: !!(reg && typeof reg.toggle === 'function'),
    hasLegacyOrphans: {
      origMovables: typeof window.origMovables !== 'undefined',
      origCrates: typeof window.origCrates !== 'undefined',
      zoneShelfPickups: typeof window.__zoneShelfPickups !== 'undefined',
      FPController: typeof window.FPController !== 'undefined',
    },
    visible: !!(reg && reg.isVisible && reg.isVisible()),
    stats: stats || null,
    overlayFound: !!overlay,
    overlayVisible: !!(overlay && overlay.visible),
    archMeshCount: countDrawable(grpStatic),
    propMeshCount: countDrawable(grpProps),
  };
})()
"""

NAV_STATE_JS = r"""(() => ({
  href: String(location.href),
  readyState: document.readyState,
  frames: Number(window.__HIKARI_FRAME_ID || 0),
  hasTHREE: typeof THREE !== 'undefined',
  hasOverview: !!(window.HKOverviewInteract && window.HKColliderRegistry && window.HKOverviewCamera),
  hasLifecycle: !!(window.HKRuntime && window.HKRuntime.lifecycle),
  pageErrors: Array.isArray(window.__e2eErrors) ? window.__e2eErrors.slice() : [],
  loopErrors: Array.isArray(window.__HK_LOOP_ERRORS) ? window.__HK_LOOP_ERRORS.slice() : [],
  shaderErrors: Array.isArray(window.__HK_SHADER_ERRORS) ? window.__HK_SHADER_ERRORS.slice() : [],
}))()"""

SCREENSHOT_CAMERA_TEMPLATE = r"""
(async (pose) => {
  const cam = window.HKOverviewCamera && window.HKOverviewCamera.camera;
  const ctrls = window.HKOverviewCamera && window.HKOverviewCamera.controls;
  if (!cam || !ctrls) return false;
  cam.position.set(pose.pos[0], pose.pos[1], pose.pos[2]);
  ctrls.target.set(pose.target[0], pose.target[1], pose.target[2]);
  cam.zoom = pose.zoom;
  cam.updateProjectionMatrix();
  cam.lookAt(ctrls.target);
  cam.updateMatrixWorld(true);
  ctrls.update();
  cam.updateMatrixWorld(true);
  if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  return true;
})(__ARGS__)
"""


def navigate_zone(cdp, url: str, filename: str, min_frames: int = 5, timeout: float = 300.0, log_progress: bool = False):
    ev_start = len(cdp.events)
    cdp.call("Page.navigate", {"url": url})
    t_start = time.perf_counter()
    deadline = t_start + timeout
    last_log = 0.0
    state = None
    while time.perf_counter() < deadline:
        try:
            state = evaluate(cdp, NAV_STATE_JS)
        except Exception:
            state = None
        if state and filename in state.get("href", "") and state.get("readyState") == "complete":
            if state.get("hasOverview") and state.get("hasLifecycle") and int(state.get("frames") or 0) >= min_frames:
                break
        if log_progress and (time.perf_counter() - t_start - last_log) >= 10.0:
            last_log = time.perf_counter() - t_start
            print(
                f"[ALLZONES]   waiting {filename} t={last_log:.0f}s "
                f"readyState={(state or {}).get('readyState')} frames={(state or {}).get('frames')}",
                flush=True,
            )
        time.sleep(0.15)
    else:
        raise RuntimeError(
            f"{filename}: timed out waiting for {min_frames} frames (last state={json.dumps(state, ensure_ascii=False)})"
        )
    page_errors = list(state.get("pageErrors") or [])
    loop_errors = list(state.get("loopErrors") or [])
    shader_errors = list(state.get("shaderErrors") or [])
    cdp_errors = page_exceptions_since(cdp, ev_start)
    return {
        "state": state,
        "frames": int(state.get("frames") or 0),
        "errors": page_errors + loop_errors + shader_errors + cdp_errors,
    }


def probe_zone(cdp, base_url: str, filename: str, expected_target: str, require_colliders: bool = True, nav_timeout: float = 240.0):
    page = navigate_zone(cdp, f"{base_url}/{filename}", filename, min_frames=5, timeout=nav_timeout, log_progress=(nav_timeout > 240.0))
    before = evaluate(cdp, OVERLAY_STATE_JS) or {}
    checks = {
        "frames": page["frames"] >= 5,
        "zeroUncaughtErrors": len(page["errors"]) == 0,
        "FPControllerUndefined": before.get("FPControllerUndefined") is True,
        "bodiesZero": int(before.get("bodies") if before.get("bodies") is not None else -1) == 0,
        "colliderRegistryPresent": before.get("hasColliderRegistry") is True,
        "splitTargetZone": before.get("splitTargetZone") == expected_target,
        "noLegacyOrphans": not any((before.get("hasLegacyOrphans") or {}).values()),
    }
    if "preview_0" in filename:
        checks["splitTargetZone"] = before.get("splitTargetZone") == expected_target
    else:
        checks["splitTargetZone"] = before.get("splitTargetZone") in (None, expected_target)

    # [B] toggle ON
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.35)
    on = evaluate(cdp, OVERLAY_STATE_JS) or {}
    # [B] toggle OFF
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.25)
    off = evaluate(cdp, OVERLAY_STATE_JS) or {}

    checks["colliderBToggleOn"] = (
        on.get("visible") is True and on.get("overlayVisible") is True
    )
    if require_colliders:
        checks["colliderOnVisibleRan"] = (
            int(on.get("archMeshCount") or 0) > 0 and int(on.get("propMeshCount") or 0) > 0
        )
    checks["colliderBToggleOff"] = off.get("visible") is False and off.get("overlayVisible") is False
    leftover = page_error_snapshot(cdp)
    checks["zeroUncaughtErrorsAfter"] = len(leftover) == 0
    display = filename.replace("preview_", "").replace(".html", "")
    print(
        f"[ALLZONES] {display}: frames={page['frames']} errors={len(page['errors'])} "
        f"bodies={before.get('bodies')} staticBoxes={(before.get('stats') or {}).get('staticBoxes')} "
        f"propRoots={(before.get('stats') or {}).get('propRoots')} "
        f"B_on(arch={on.get('archMeshCount')},props={on.get('propMeshCount')})"
    )
    if leftover:
        print(f"[ALLZONES] {display} leftoverErrors={json.dumps(leftover[:5], ensure_ascii=False)}")
    return {
        "ok": all(checks.values()),
        "checks": checks,
        "frames": page["frames"],
        "errors": page["errors"][:10],
        "before": before,
        "on": on,
        "off": off,
    }


def capture_world_shots(cdp, frame_timeout: float = 15.0):
    shots = []
    pose_full = {"pos": [46.0, 52.0, 72.0], "target": [6.0, 0.0, -2.0], "zoom": 0.48}
    pose_zone01 = {"pos": [1.8, 14.0, 26.5], "target": [0.0, 2.0, 0.5], "zoom": 1.95}

    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    evaluate(cdp, SCREENSHOT_CAMERA_TEMPLATE.replace("__ARGS__", json.dumps(pose_full)), await_promise=True)
    wait_frames(cdp, delta=2, timeout=frame_timeout)
    time.sleep(0.2)
    rel, size = capture_shot(cdp, "05_full_world_overview.png")
    shots.append({"file": rel, "bytes": size})

    # Turn [B] ON and capture colliders showcase
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.4)
    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    evaluate(cdp, SCREENSHOT_CAMERA_TEMPLATE.replace("__ARGS__", json.dumps(pose_full)), await_promise=True)
    wait_frames(cdp, delta=2, timeout=frame_timeout)
    time.sleep(0.2)
    rel, size = capture_shot(cdp, "06_full_world_colliders_B.png")
    shots.append({"file": rel, "bytes": size})
    # Turn [B] back OFF
    dispatch_key(cdp, "b", "KeyB", 66)
    time.sleep(0.25)

    # Zone 01 core street close-up
    evaluate(cdp, ZONE04_HIDE_HUD_JS)
    evaluate(cdp, SCREENSHOT_CAMERA_TEMPLATE.replace("__ARGS__", json.dumps(pose_zone01)), await_promise=True)
    wait_frames(cdp, delta=2, timeout=frame_timeout)
    time.sleep(0.2)
    rel, size = capture_shot(cdp, "07_zone01_core_street.png")
    shots.append({"file": rel, "bytes": size})
    return shots


def main():
    argv = sys.argv[1:]
    only = None
    merged_timeout = 1200.0
    viewport_w, viewport_h = 1440, 900
    i = 0
    while i < len(argv):
        if argv[i] == "--only" and i + 1 < len(argv):
            only = argv[i + 1]
            i += 2
        elif argv[i] == "--merged-timeout" and i + 1 < len(argv):
            merged_timeout = float(argv[i + 1])
            i += 2
        elif argv[i] == "--width" and i + 1 < len(argv):
            viewport_w = int(argv[i + 1])
            i += 2
        elif argv[i] == "--height" and i + 1 < len(argv):
            viewport_h = int(argv[i + 1])
            i += 2
        else:
            i += 1
    zones_to_run = PREVIEW_ZONES if not only or only == "all" else ([only] if only in PREVIEW_ZONES else [])
    run_merged = (not only) or only in ("all", "merged", MERGED_WORLD)
    missing = []
    for zid in zones_to_run:
        f = f"preview_{zid}.html"
        if not (DIST / f).is_file():
            missing.append(f)
    if run_merged and not (DIST / MERGED_WORLD).is_file():
        missing.append(MERGED_WORLD)
    if missing:
        print(f"[ALLZONES] FAIL: missing dist files: {missing}")
        return 1
    chrome_bin = find_chrome_binary()
    if not chrome_bin:
        print("[ALLZONES] FAIL: no Chrome/Chromium/Edge binary found")
        return 1

    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    base_url = f"http://127.0.0.1:{port}"

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        cdp_port = s.getsockname()[1]
    _chrome_tmp_root = Path(__file__).resolve().parent.parent / "tmp" / "chrome-profiles"
    _chrome_tmp_root.mkdir(parents=True, exist_ok=True)
    user_data = tempfile.mkdtemp(prefix="hk_all_zones_e2e_", dir=str(_chrome_tmp_root))
    proc = subprocess.Popen([
        chrome_bin,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-dev-shm-usage",
        f"--window-size={viewport_w},{viewport_h}",
        f"--remote-debugging-port={cdp_port}",
        f"--user-data-dir={user_data}",
        "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    cdp = None
    ok = False
    results = {}
    try:
        ws_url = None
        for _ in range(120):
            try:
                tabs = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{cdp_port}/json", timeout=1).read().decode())
                page_tabs = [t for t in tabs if t.get("type") == "page" and t.get("webSocketDebuggerUrl")]
                if page_tabs:
                    ws_url = page_tabs[0]["webSocketDebuggerUrl"]
                    break
            except Exception:
                pass
            time.sleep(0.15)
        if not ws_url:
            raise RuntimeError("Chrome CDP endpoint failed to start")
        cdp = MiniCDP(ws_url, timeout=300.0)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {
            "width": viewport_w, "height": viewport_h, "deviceScaleFactor": 1, "mobile": False,
        })
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": ERROR_COLLECTOR_SRC})

        for zid in zones_to_run:
            filename = f"preview_{zid}.html"
            print(f"[ALLZONES] --- {filename} ---")
            results[zid] = probe_zone(cdp, base_url, filename, zid, require_colliders=(zid != "08_south_canal"))
            print(f"[ALLZONES] checks {zid}: {json.dumps(results[zid]['checks'], ensure_ascii=False)}")

        if run_merged:
            print(f"[ALLZONES] --- {MERGED_WORLD} ---")
            merged = probe_zone(cdp, base_url, MERGED_WORLD, None, require_colliders=True, nav_timeout=merged_timeout)
            merged_checks = merged["checks"]
            before = merged["before"]
            merged_checks["mergedHasZones"] = int((before.get("stats") or {}).get("staticBoxes") or 0) > 100
            merged_checks["mergedPropRoots"] = int((merged.get("on", {}).get("stats") or {}).get("propRoots") or 0) > 50
            frame_timeout = max(60.0, merged_timeout / 4.0)
            shots = capture_world_shots(cdp, frame_timeout=frame_timeout)
            leftover = page_error_snapshot(cdp)
            merged_checks["zeroUncaughtErrorsAfterShots"] = len(leftover) == 0
            merged_checks["screenshotsCaptured"] = all((ROOT / s["file"]).is_file() and s["bytes"] > 1000 for s in shots)
            merged["checks"] = merged_checks
            merged["ok"] = all(merged_checks.values())
            merged["shots"] = shots
            results["merged"] = merged
            print(f"[ALLZONES] checks merged: {json.dumps(merged_checks, ensure_ascii=False)}")
            print(f"[ALLZONES] screenshots: {json.dumps(shots, ensure_ascii=False)}")

        ok = all(bool(r.get("ok")) for r in results.values())
        failed = [k for k, r in results.items() if not r.get("ok")]
        print(f"[ALLZONES] RESULT: {'PASS' if ok else 'FAIL'} failed={failed} total={len(results)}")
    except Exception as exc:
        print(f"[ALLZONES] FAIL: {exc}")
        ok = False
    finally:
        if cdp is not None:
            try:
                cdp.call("Browser.close")
            except Exception:
                pass
            cdp.close()
        try:
            proc.wait(timeout=5)
        except Exception:
            proc.kill()
        server.shutdown()
        server.server_close()
        shutil.rmtree(user_data, ignore_errors=True)
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
