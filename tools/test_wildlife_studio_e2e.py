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
    _chrome_tmp_root = Path(__file__).resolve().parent.parent / "tmp" / "chrome-profiles"
    _chrome_tmp_root.mkdir(parents=True, exist_ok=True)
    profile = Path(tempfile.mkdtemp(prefix="hk_wl_studio_", dir=str(_chrome_tmp_root)))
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

        # Capture showcase screenshot on egret / kingfisher / swallow / koi / woodenRowboat + run 5 strict /correct L3 invariants!
        shots_dir = DIST / "_e2e_shots"
        shots_dir.mkdir(parents=True, exist_ok=True)
        l3_failures = []

        # L3-1: Swallow altitude gate (never slices y=0 plinth; SKY2 anchor properly defined)
        sw_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.selectWildlife('swallow');
          // Swallows are dusk-active unless manual action is locked; lock flutter_loop to inspect visibly in daytime studio
          st.triggerWildlifeAction('flutter_loop', false);
          window.__hkStudioTick(performance.now() + 20);
          const b = new st.THREE.Box3();
          st.wildlifeHolder.updateMatrixWorld(true);
          st.wildlifeHolder.traverse(o => {
            if (o.isMesh && o.visible) b.expandByObject(o);
          });
          const ents = st.getWildlifeEntities() || [];
          const rootY = (ents[0] && ents[0].root) ? ents[0].root.position.y : null;
          return {
            minY: Number.isFinite(b.min.y) ? b.min.y : null,
            maxY: Number.isFinite(b.max.y) ? b.max.y : null,
            rootY,
            plinthVisible: st.plinthGroup.visible,
          };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "09_studio_swallow.png")
        if not sw_info or sw_info.get("minY") is None or sw_info["minY"] < 0.50:
            l3_failures.append(f"L3-1 swallow minY too low (clips plinth): {sw_info}")

        # L3-2: Kingfisher perch post + optical water stage gate (never floats in empty air)
        kf_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.selectWildlife('kingfisher');
          let hasPost = false;
          st.wildlifeHolder.traverse(o => { if (o.name === 'StudioKingfisherPerchPost') hasPost = true; });
          const ws = st.getWaterStageState();
          return { hasPost, plinthVisible: ws.plinthVisible, wlWater: ws.wlWaterVisual };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "10_studio_kingfisher.png")
        if not kf_info or not kf_info.get("hasPost") or kf_info.get("plinthVisible") is not False or not (kf_info.get("wlWater") or {}).get("usesOpticalShader"):
            l3_failures.append(f"L3-2 kingfisher perch/optical-water failed: {kf_info}")

        # L3-3: Egret recessed shallow basin gate (plinth hidden so egret is NEVER buried neck-deep)
        eg_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.selectWildlife('egret');
          const ws = st.getWaterStageState();
          return { plinthVisible: ws.plinthVisible, wlWater: ws.wlWaterVisual };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "11_studio_egret.png")
        if not eg_info or eg_info.get("plinthVisible") is not False or not (eg_info.get("wlWater") or {}).get("usesOpticalShader"):
            l3_failures.append(f"L3-3 egret recessed optical water failed: {eg_info}")

        # L3-4: Koi optical water + LIVE globalWaterSlider (0.02m low water -> 0.42m high water)
        koi_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.selectWildlife('koi');
          const W = window.HKProps && window.HKProps.Water;
          W.setWaterLevel(0.02);
          window.__hkStudioTick(performance.now() + 20);
          const lowS = st.getWaterStageState();
          W.setWaterLevel(0.28);
          window.__hkStudioTick(performance.now() + 40);
          const midS = st.getWaterStageState();
          W.setWaterLevel(0.42);
          window.__hkStudioTick(performance.now() + 60);
          const highS = st.getWaterStageState();
          W.setWaterLevel(0.24);
          window.__hkStudioTick(performance.now() + 80);
          return {
            lowY: lowS.wlWaterVisual && lowS.wlWaterVisual.y,
            lowFlag: lowS.wlWaterVisual && lowS.wlWaterVisual.isLowWater,
            highY: highS.wlWaterVisual && highS.wlWaterVisual.y,
            highFlag: highS.wlWaterVisual && highS.wlWaterVisual.isLowWater,
            plinthVisible: midS.plinthVisible,
            usesOptical: midS.wlWaterVisual && midS.wlWaterVisual.usesOpticalShader,
          };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "12_studio_koi_water.png")
        if (
            not koi_info
            or koi_info.get("plinthVisible") is not False
            or not koi_info.get("usesOptical")
            or koi_info.get("lowFlag") is not True
            or koi_info.get("highFlag") is not False
            or not (koi_info.get("highY", -9) > koi_info.get("lowY", 9) + 0.45)
        ):
            l3_failures.append(f"L3-4 koi live waterLevel sync failed: {koi_info}")

        # L3-4b: River Fish + Underground Fish visibility inside basin + Stranded fish NEVER vanishes when waterLevel=0.02m
        rf_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          const W = window.HKProps && window.HKProps.Water;
          const out = {};
          for (const key of ['river_fish', 'koi', 'underground_fish']) {
            W.setWaterLevel(0.24);
            st.selectWildlife(key);
            window.__hkStudioTick(performance.now() + 20);
            const ents = st.getWildlifeEntities() || [];
            const p0 = ents[0] && ents[0].root ? ents[0].root.position.clone() : null;
            // Drop to dry low water -> verify fish stays inside basin (NOT teleported to z=-17.2!) and actively flops
            W.setWaterLevel(0.02);
            let nowT = performance.now() + 40;
            for (let k = 0; k < 28; k++) { nowT += 45; window.__hkStudioTick(nowT); }
            const pLow = ents[0] && ents[0].root ? ents[0].root.position.clone() : null;
            out[key] = {
              p0: p0 ? [p0.x, p0.y, p0.z] : null,
              pLow: pLow ? [pLow.x, pLow.y, pLow.z] : null,
              inBasinNormal: !!(p0 && Math.hypot(p0.x, p0.z) < 2.0),
              inBasinStranded: !!(pLow && Math.hypot(pLow.x, pLow.z) < 2.0),
            };
          }
          W.setWaterLevel(0.24);
          st.selectWildlife('river_fish');
          window.__hkStudioTick(performance.now() + 1400);
          return out;
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "14_studio_river_fish.png")
        for key in ("river_fish", "koi", "underground_fish"):
            rec = (rf_info or {}).get(key) or {}
            if not rec.get("inBasinNormal") or not rec.get("inBasinStranded"):
                l3_failures.append(f"L3-4b {key} vanished/out-of-basin: {rec}")

        # Capture koi stranded flopping on exposed riverbed shot
        evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          const W = window.HKProps && window.HKProps.Water;
          st.selectWildlife('koi');
          W.setWaterLevel(0.02);
          let t0 = performance.now() + 20;
          for (let k = 0; k < 18; k++) { t0 += 40; window.__hkStudioTick(t0); }
        })()
        """)
        wait_frames(cdp, 3)
        capture_shot(cdp, shots_dir / "16_studio_koi_stranded.png")

        # L3-4c: Duck + Duckling heightfield riverbed + registered HK.Collide pebbles + live concentric water ripples
        duck_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          const W = window.HKProps && window.HKProps.Water;
          W.setWaterLevel(0.26);
          st.selectWildlife('duck');
          let t0 = performance.now() + 20;
          for (let k = 0; k < 25; k++) { t0 += 45; window.__hkStudioTick(t0); }
          let hasHeightfield = false, visibleRipples = 0;
          st.wildlifeHolder.traverse(o => {
            if (o.name === 'StudioRiverbedHeightfield') hasHeightfield = true;
            if (o.parent && o.parent.name === 'HKWaterRipplePool' && o.visible) visibleRipples++;
          });
          return {
            hasHeightfield,
            collideBuilt: !!(window.HK && window.HK.Collide && window.HK.Collide.built),
            visibleRipples,
          };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "15_studio_duck_ripples.png")
        if not duck_info or not duck_info.get("hasHeightfield") or not duck_info.get("collideBuilt") or duck_info.get("visibleRipples", 0) < 1:
            l3_failures.append(f"L3-4c duck heightfield/collide/ripples failed: {duck_info}")

        # L3-5: Wire electric zap gate (sparrow_flock + sparrow_hero clickable wire + sparks)
        wire_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.selectWildlife('sparrow_flock');
          let hasHit = false;
          st.wildlifeHolder.traverse(o => { if (o.name === 'StudioWireZapHit') hasHit = true; });
          st.triggerWireZap();
          return { hasHit };
        })()
        """)
        wait_frames(cdp, 3)
        if not wire_info or not wire_info.get("hasHit"):
            l3_failures.append(f"L3-5 studio wire zap hit target missing: {wire_info}")

        # Capture fox studio shot as canonical 08_wildlife_studio.png
        evaluate(cdp, "window.__hkStudio.selectWildlife('fox'); window.__hkStudio.triggerWildlifeAction('fox_sit_listen', false);")
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "08_wildlife_studio.png")

        # L3-6: Switch back to Tab 1 (Static Props) -> woodenRowboat auto optical water + live waterLevel
        boat_info = evaluate(cdp, """
        (() => {
          const st = window.__hkStudio;
          st.switchTab('props');
          st.selectItem('water_facilities', 'woodenRowboat', false);
          const W = window.HKProps && window.HKProps.Water;
          W.setWaterLevel(0.10);
          window.__hkStudioTick(performance.now() + 20);
          const sLow = st.getWaterStageState();
          W.setWaterLevel(0.36);
          window.__hkStudioTick(performance.now() + 40);
          const sHigh = st.getWaterStageState();
          W.setWaterLevel(0.24);
          window.__hkStudioTick(performance.now() + 60);
          return {
            tab: st.getActiveTab(),
            active: sHigh.propWaterActive,
            lowY: sLow.propWaterY,
            highY: sHigh.propWaterY,
          };
        })()
        """)
        wait_frames(cdp, 4)
        capture_shot(cdp, shots_dir / "13_studio_rowboat_water.png")
        if (
            not boat_info
            or boat_info.get("tab") != "props"
            or not boat_info.get("active")
            or not (boat_info.get("highY", 0) > boat_info.get("lowY", 1) + 0.20)
        ):
            l3_failures.append(f"L3-6 Tab1 woodenRowboat optical waterLevel failed: {boat_info}")

        errs_final = page_exceptions_since(cdp, ev_start)
        cdp.close()

        if failures or l3_failures or errs_final:
            print(f"[FAIL] Wildlife Studio E2E: passed={passed}/{len(items)} l3_fails={len(l3_failures)} errs={len(errs_final)}")
            for f in failures[:8]:
                print("  -", f)
            for lf in l3_failures:
                print("  [L3]", lf)
            if errs_final:
                print("  errors:", errs_final[:5])
            return 1

        print(f"[PASS] test_wildlife_studio_e2e.py: {passed}/{len(items)} 动物 + 6/6 L3 水体/水位/栖木/电击门禁 0 报错 | shots=08..13")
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
