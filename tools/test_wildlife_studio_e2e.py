#!/usr/bin/env python3
"""
tools/test_wildlife_studio_e2e.py — 统一工坊 Tab 2「🐾 动物动作库」真实 Chrome E2E 门禁
========================================================================================
驱动本地 Chrome 无头访问 http://127.0.0.1:8765/studio?tab=wildlife（若未启动则测 dist/prop_studio_all.html）：
  - 遍历全部 20 组动物刷点，逐一加载并校验 meshes > 0、entities >= 1
  - 逐一触发首个循环随机动作 (loopActions[0]) 与首个点击交互动作 (interactActions[0])
  - 切回 Tab 1「📦 静态资产库」确认无冲突、0 报错
  - 截取动物工坊实景截图 dist/_e2e_shots/08_wildlife_studio.png
"""
import json
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_clean_overview_e2e import (  # noqa: E402
    MiniCDP,
    ERROR_COLLECTOR_SRC,
    evaluate,
    page_exceptions_since,
    page_error_snapshot,
    wait_frames,
    capture_shot,
    find_chrome_binary,
    ROOT,
    DIST,
)


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def main() -> int:
    chrome = find_chrome_binary()
    if not chrome:
        print("[FAIL] Chrome binary not found")
        return 1

    # Prefer live local dev_server (/studio), fallback to dist/prop_studio_all.html via file://
    url = "http://127.0.0.1:8765/studio?tab=wildlife"
    try:
        urllib.request.urlopen("http://127.0.0.1:8765/studio", timeout=2).close()
    except Exception:
        url = (DIST / "prop_studio_all.html").resolve().as_uri() + "?tab=wildlife"

    port = _free_port()
    profile = Path(tempfile.mkdtemp(prefix="hk_wl_studio_"))
    proc = subprocess.Popen(
        [
            str(chrome),
            "--headless=new",
            "--disable-gpu-sandbox",
            "--use-gl=angle",
            "--use-angle=swiftshader",
            "--enable-unsafe-swiftshader",
            "--window-size=1280,800",
            f"--remote-debugging-port={port}",
            f"--user-data-dir={profile}",
            "about:blank",
        ],
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    try:
        # Wait for DevTools
        ws_url = None
        for _ in range(50):
            try:
                data = json.loads(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=1).read())
                for t in data:
                    if t.get("type") == "page" and t.get("webSocketDebuggerUrl"):
                        ws_url = t["webSocketDebuggerUrl"]
                        break
                if ws_url:
                    break
            except Exception:
                pass
            time.sleep(0.2)
        if not ws_url:
            print("[FAIL] Could not connect to Chrome CDP")
            return 1

        cdp = MiniCDP(ws_url)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": ERROR_COLLECTOR_SRC})
        cdp.call("Page.navigate", {"url": url})

        # Wait until window.__hkStudio is mounted
        ready = False
        for _ in range(80):
            res = evaluate(cdp, "Boolean(window.__hkStudio && window.HKWildlife && window.HIKARI_WILDLIFE_MANIFEST)")
            if res:
                ready = True
                break
            time.sleep(0.25)
        if not ready:
            print("[FAIL] Studio wildlife host did not initialize in time")
            return 1

        wait_frames(cdp, 4)
        ev_start = len(cdp.events)
        manifest = json.loads((ROOT / "core/wildlife/manifest.json").read_text(encoding="utf-8"))
        items = [it for p in manifest["packs"] for it in p["items"]]

        failures = []
        passed = 0
        for it in items:
            sk = it["spawnKey"]
            loop0 = (it.get("loopActions") or [None])[0]
            int0 = (it.get("interactActions") or [None])[0]
            js = f"""
            (() => {{
              const st = window.__hkStudio;
              st.selectWildlife({json.dumps(sk)});
              if ({json.dumps(loop0)}) st.triggerWildlifeAction({json.dumps(loop0)}, false);
              if ({json.dumps(int0)}) st.triggerWildlifeAction({json.dumps(int0)}, true);
              const ents = st.getWildlifeEntities() || [];
              let meshes = 0;
              if (st.wildlifeHolder) st.wildlifeHolder.traverse(o => {{ if (o.isMesh) meshes++; }});
              const labels = (window.HIKARI_WILDLIFE_MANIFEST && window.HIKARI_WILDLIFE_MANIFEST.actionLabels) || {{}};
              const missingLabels = [];
              for (const e of ents) {{
                for (const a of [...(e.loopActions || []), ...(e.interactActions || [])]) {{
                  if (!labels[a]) missingLabels.push(a);
                }}
              }}
              return {{ tab: st.getActiveTab(), entities: ents.length, meshes, missingLabels }};
            }})()
            """
            info = evaluate(cdp, js)
            wait_frames(cdp, 2)
            errs = page_exceptions_since(cdp, ev_start)
            if not info or info.get("tab") != "wildlife" or info.get("entities", 0) < 1 or info.get("meshes", 0) < 1 or info.get("missingLabels") or errs:
                failures.append((sk, info, errs))
            else:
                passed += 1

        # Capture showcase screenshot on fox (rich skeletal rig + sit listen)
        evaluate(cdp, "window.__hkStudio.selectWildlife('fox'); window.__hkStudio.triggerWildlifeAction('fox_sit_listen', false);")
        wait_frames(cdp, 4)
        shots_dir = DIST / "_e2e_shots"
        shots_dir.mkdir(parents=True, exist_ok=True)
        capture_shot(cdp, shots_dir / "08_wildlife_studio.png")

        # Switch back to Tab 1 (Static Props) and confirm clean transition
        tab1 = evaluate(cdp, "window.__hkStudio.switchTab('props'); window.__hkStudio.getActiveTab();")
        wait_frames(cdp, 3)
        errs_final = page_exceptions_since(cdp, ev_start)
        cdp.close()

        if failures or tab1 != "props" or errs_final:
            print(f"[FAIL] Wildlife Studio E2E: passed={passed}/{len(items)} tab1={tab1} errs={len(errs_final)}")
            for f in failures[:8]:
                print("  -", f)
            if errs_final:
                print("  errors:", errs_final[:5])
            return 1

        print(f"[PASS] test_wildlife_studio_e2e.py: {passed}/{len(items)} 动物刷点 + 循环/交互动作 + 双 Tab 切换 0 报错 | shot=dist/_e2e_shots/08_wildlife_studio.png")
        return 0
    finally:
        try:
            proc.terminate()
            proc.wait(timeout=4)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        shutil.rmtree(profile, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
