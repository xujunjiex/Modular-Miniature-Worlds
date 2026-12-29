#!/usr/bin/env python3
"""
tools/test_lighting_shadow_webgl_e2e.py — 真实 WebGL 昼夜明暗反差 + 实时动态阴影像素门禁
========================================================================================
使用真实无头 Chrome/Edge (SwiftShader WebGL + CDP) 加载 dist/preview_01_core_street.html，
在 08:00 / 13:00 / 16:00 / 17:30 / 22:00 五个时刻真实回读 WebGL Canvas 3D 前景像素（alpha > 200，
自动剔除 CSS 背景），量化验证：
  1. 零 WebGL 着色器错误、零主循环报错、batchStatic 合批网格保留 castShadow/receiveShadow
  2. 夜晚真黑下来：22:00 前景平均亮度 <= 0.38 * 13:00 午后亮度（深邃夜目标 0.22–0.28，清透夜 0.32–0.38）
  3. 早/中/晚色温一眼分明：17:30 黄昏 R/B 显著高于 13:00（暖橘夕阳），22:00 深夜 B/R 显著高于 13:00（冷蓝月夜）
  4. 实时动态阴影存在且真实移动：固定相机下 08:00 与 16:00 前景像素存在显著方向性明暗翻转（非均匀调亮/调暗）
"""
import functools
import http.server
import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"
PREVIEW_HTML = "preview_01_core_street.html"

sys.path.insert(0, str(ROOT / "tools"))
from test_clean_overview_e2e import (
    ERROR_COLLECTOR_SRC,
    MiniCDP,
    QuietHandler,
    evaluate,
    find_chrome_binary,
    navigate_and_wait,
    wait_frames,
)


def sample_hour_pixels(cdp, hour: float):
    """Force TimeSystem to `hour`, render a fresh frame with shadowMap update, and sample 160x100 foreground pixels."""
    js = f"""(() => {{
      const TS = window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
      if (!TS) return {{ error: 'TimeSystem missing' }};
      TS.setTimeScale(0);
      if (window.WorldState) {{
        window.WorldState._weatherMode = 'clear';
        window.WorldState.stormFlash = 0;
      }}
      TS.applyContinuousLighting({hour});
      if (typeof renderer !== 'undefined' && renderer && renderer.shadowMap) {{
        renderer.shadowMap.needsUpdate = true;
      }}
      if (typeof renderer !== 'undefined' && typeof scene !== 'undefined' && typeof camera !== 'undefined') {{
        renderer.render(scene, camera);
      }}
      const src = (typeof renderer !== 'undefined' && renderer && renderer.domElement)
        ? renderer.domElement
        : document.querySelector('canvas');
      if (!src) return {{ error: 'canvas missing' }};
      const W = 160, H = 100;
      const c2 = document.createElement('canvas');
      c2.width = W; c2.height = H;
      const ctx = c2.getContext('2d', {{ willReadFrequently: true }});
      ctx.clearRect(0, 0, W, H);
      ctx.drawImage(src, 0, 0, W, H);
      const data = ctx.getImageData(0, 0, W, H).data;
      let fgCount = 0, sumR = 0, sumG = 0, sumB = 0, sumLum = 0, cyanGlowPx = 0, whiteSpikePx = 0;
      const lums = [];
      for (let i = 0; i < W * H; i++) {{
        const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
        if (a > 200) {{
          fgCount++;
          sumR += r; sumG += g; sumB += b;
          const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          sumLum += lum;
          lums.push(Math.round(lum));
          if (g > 110 && b > 105 && g > r * 1.25 && lum > 95) cyanGlowPx++;
          if (r > 180 && g > 180 && b > 170) whiteSpikePx++;
        }} else {{
          lums.push(-1);
        }}
      }}
      const meanR = fgCount ? sumR / fgCount : 0;
      const meanG = fgCount ? sumG / fgCount : 0;
      const meanB = fgCount ? sumB / fgCount : 0;
      const meanLum = fgCount ? sumLum / fgCount : 0;
      return {{
        hour: {hour},
        fgCount,
        meanR: +meanR.toFixed(2),
        meanG: +meanG.toFixed(2),
        meanB: +meanB.toFixed(2),
        meanLum: +meanLum.toFixed(2),
        rbRatio: meanB > 0.5 ? +(meanR / meanB).toFixed(3) : 0,
        cyanGlowPct: fgCount ? +(100.0 * cyanGlowPx / fgCount).toFixed(2) : 0,
        whiteSpikePct: fgCount ? +(100.0 * whiteSpikePx / fgCount).toFixed(2) : 0,
        sunInt: (typeof sun !== 'undefined' && sun) ? +sun.intensity.toFixed(3) : null,
        skyInt: (typeof sky !== 'undefined' && sky) ? +sky.intensity.toFixed(3) : null,
        sunPos: (typeof sun !== 'undefined' && sun) ? [+sun.position.x.toFixed(2), +sun.position.y.toFixed(2), +sun.position.z.toFixed(2)] : null,
        lums,
      }};
    }})()"""
    return evaluate(cdp, js)


def compute_shadow_shift(sample_a, sample_b):
    """Compare 08:00 vs 16:00 foreground luminance maps to verify real directional shadow movement."""
    la, lb = sample_a["lums"], sample_b["lums"]
    both = 0
    pos_flip = 0  # brighter in morning, darker in afternoon (by >= 12)
    neg_flip = 0  # darker in morning, brighter in afternoon (by >= 12)
    sum_abs = 0.0
    for a, b in zip(la, lb):
        if a >= 0 and b >= 0:
            both += 1
            d = a - b
            sum_abs += abs(d)
            if d >= 12:
                pos_flip += 1
            elif d <= -12:
                neg_flip += 1
    return {
        "overlapPx": both,
        "meanAbsDiff": round(sum_abs / max(1, both), 2),
        "posFlipPct": round(100.0 * pos_flip / max(1, both), 2),
        "negFlipPct": round(100.0 * neg_flip / max(1, both), 2),
    }


def main():
    target = DIST / PREVIEW_HTML
    if not target.exists():
        print(f"[WEBGL_LIGHTING_E2E] FAIL: missing {target}")
        return 1
    chrome_bin = find_chrome_binary()
    if not chrome_bin:
        print("[WEBGL_LIGHTING_E2E] FAIL: no Chrome/Chromium/Edge binary found")
        return 1

    handler = functools.partial(QuietHandler, directory=str(DIST))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base_url = f"http://127.0.0.1:{port}"

    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        cdp_port = s.getsockname()[1]
    _chrome_tmp_root = Path(__file__).resolve().parent.parent / "tmp" / "chrome-profiles"
    _chrome_tmp_root.mkdir(parents=True, exist_ok=True)
    user_data = tempfile.mkdtemp(prefix="hk_lighting_webgl_e2e_", dir=str(_chrome_tmp_root))
    proc = subprocess.Popen([
        chrome_bin,
        "--headless=new",
        "--no-sandbox",
        "--disable-gpu-sandbox",
        "--use-gl=angle",
        "--use-angle=swiftshader",
        "--enable-unsafe-swiftshader",
        "--disable-dev-shm-usage",
        "--window-size=1280,800",
        f"--remote-debugging-port={cdp_port}",
        f"--user-data-dir={user_data}",
        "about:blank",
    ], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    cdp = None
    failures = []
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

        cdp = MiniCDP(ws_url, timeout=180.0)
        cdp.call("Page.enable")
        cdp.call("Runtime.enable")
        cdp.call("Emulation.setDeviceMetricsOverride", {
            "width": 1280, "height": 800, "deviceScaleFactor": 1, "mobile": False,
        })
        cdp.call("Page.addScriptToEvaluateOnNewDocument", {"source": ERROR_COLLECTOR_SRC})

        nav = navigate_and_wait(cdp, f"{base_url}/{PREVIEW_HTML}", PREVIEW_HTML, min_frames=5, timeout=180.0)
        if nav["errors"]:
            failures.append(f"Page errors on load: {nav['errors'][:5]}")
        wait_frames(cdp, delta=2, timeout=20.0)

        # Scene shadow & error census
        census = evaluate(cdp, r"""(() => {
          let totalMeshes = 0, castCount = 0, recvCount = 0;
          if (typeof world !== 'undefined' && world) {
            world.traverse((o) => {
              if (o && o.isMesh) {
                totalMeshes++;
                if (o.castShadow) castCount++;
                if (o.receiveShadow) recvCount++;
              }
            });
          }
          return {
            sunCastShadow: !!(typeof sun !== 'undefined' && sun && sun.castShadow),
            shadowMapEnabled: !!(typeof renderer !== 'undefined' && renderer && renderer.shadowMap && renderer.shadowMap.enabled),
            totalMeshes, castCount, recvCount,
            loopErrors: Array.isArray(window.__HK_LOOP_ERRORS) ? window.__HK_LOOP_ERRORS.slice() : [],
            shaderErrors: Array.isArray(window.__HK_SHADER_ERRORS) ? window.__HK_SHADER_ERRORS.slice() : [],
          };
        })()""")

        if not census["sunCastShadow"]:
            failures.append("sun.castShadow is false")
        if not census["shadowMapEnabled"]:
            failures.append("renderer.shadowMap.enabled is false")
        if census["castCount"] < 5 or census["recvCount"] < 5:
            failures.append(f"Insufficient shadow meshes after batchStatic: cast={census['castCount']}, recv={census['recvCount']}")
        if census["loopErrors"]:
            failures.append(f"__HK_LOOP_ERRORS non-empty: {census['loopErrors'][:3]}")
        if census["shaderErrors"]:
            failures.append(f"__HK_SHADER_ERRORS non-empty: {census['shaderErrors'][:3]}")

        samples = {}
        for h in (8.0, 13.0, 16.0, 17.5, 22.0):
            s = sample_hour_pixels(cdp, h)
            if "error" in s:
                failures.append(f"hour={h}: {s['error']}")
            samples[h] = s

        s08, s13, s16, s175, s22 = samples[8.0], samples[13.0], samples[16.0], samples[17.5], samples[22.0]
        shift = compute_shadow_shift(s08, s16)

        night_ratio = s22["meanLum"] / max(1.0, s13["meanLum"])
        dusk_warm_delta = s175["rbRatio"] - s13["rbRatio"]
        night_cool_delta = s13["rbRatio"] - s22["rbRatio"]

        print("=== REAL WEBGL LIGHTING & SHADOW PIXEL AUDIT ===")
        print(f"Census: meshes={census['totalMeshes']} cast={census['castCount']} recv={census['recvCount']} loopErr={len(census['loopErrors'])} shaderErr={len(census['shaderErrors'])}")
        for h, s in samples.items():
            print(f"  {h:05.2f}h | fgPx={s['fgCount']:5d} | meanLum={s['meanLum']:6.2f} | RGB=({s['meanR']:5.1f},{s['meanG']:5.1f},{s['meanB']:5.1f}) | R/B={s['rbRatio']:.3f} | sunInt={s['sunInt']} skyInt={s['skyInt']}")
        print(f"Night/Noon lum ratio  : {night_ratio:.3f} (target <= 0.32, cinematic band 0.20-0.30)")
        print(f"Night cyan-water leak : {s22['cyanGlowPct']:.2f}% (target <= 1.20%)")
        print(f"Night white-spike leak: {s22['whiteSpikePct']:.2f}% (target <= 0.80%)")
        print(f"Dusk warm R/B delta   : {dusk_warm_delta:+.3f} (target >= +0.12)")
        print(f"Night cool R/B delta  : {night_cool_delta:+.3f} (target >= +0.10)")
        print(f"08:00 vs 16:00 shadow : meanAbsDiff={shift['meanAbsDiff']} posFlip={shift['posFlipPct']}% negFlip={shift['negFlipPct']}% (both >= 2.0%)")

        if s13["fgCount"] < 1500:
            failures.append(f"3D foreground too small ({s13['fgCount']} px)")
        if night_ratio > 0.32:
            failures.append(f"22:00 夜晚前景亮度过高: night/noon={night_ratio:.3f} > 0.32 (22:00 meanLum={s22['meanLum']}, 13:00 meanLum={s13['meanLum']})")
        if s22["cyanGlowPct"] > 1.20:
            failures.append(f"22:00 水体过曝发青: cyanGlowPct={s22['cyanGlowPct']:.2f}% > 1.20%")
        if s22["whiteSpikePct"] > 0.80:
            failures.append(f"22:00 存在刺眼亮白 Unlit 漏光(裂纹/招牌等): whiteSpikePct={s22['whiteSpikePct']:.2f}% > 0.80%")
        if dusk_warm_delta < 0.12:
            failures.append(f"17:30 黄昏暖橘色温区分不足: dusk R/B - noon R/B = {dusk_warm_delta:+.3f} < +0.12")
        if night_cool_delta < 0.10:
            failures.append(f"22:00 深夜冷蓝色温区分不足: noon R/B - night R/B = {night_cool_delta:+.3f} < +0.10")
        if shift["posFlipPct"] < 2.0 or shift["negFlipPct"] < 2.0:
            failures.append(f"08:00 vs 16:00 缺乏方向性阴影翻转: posFlip={shift['posFlipPct']}%, negFlip={shift['negFlipPct']}% (均需 >= 2.0%)")
    finally:
        if cdp:
            cdp.close()
        try:
            proc.terminate()
            proc.wait(timeout=5)
        except Exception:
            try:
                proc.kill()
            except Exception:
                pass
        server.shutdown()
        shutil.rmtree(user_data, ignore_errors=True)

    if failures:
        print(f"[WEBGL_LIGHTING_E2E] FAIL ({len(failures)} violations):")
        for f in failures:
            print("  -", f)
        return 1
    print("[WEBGL_LIGHTING_E2E] PASS (real WebGL pixels verified)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
