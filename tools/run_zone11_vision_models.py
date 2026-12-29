#!/usr/bin/env python3
"""
tools/run_zone11_vision_models.py — Invoke DepthAnythingV2, VGGT-Omega & TRELLIS.2 on Zone 11
==============================================================================================
Pure Python 3 stdlib + `requests` (zero extra heavy dependencies, zero HF_TOKEN required).
Saves all raw outputs into `zones/11_north_bridge_bank/design/bench/` and writes `models_status.json`.
"""
import json
import os
import subprocess
import sys
import time
from pathlib import Path
import requests

ROOT = Path(r"d:\xjj20\Desktop\Modular-Miniature-Worlds\hikarizaka-clean")
DESIGN = ROOT / "zones/11_north_bridge_bank/design"
BENCH = DESIGN / "bench"
IMG_V1 = DESIGN / "concept_dry_bare_view1_aligned.png"
IMG_V2 = DESIGN / "concept_dry_bare_view2_aligned.png"

DA2_URL = "https://depth-anything-depth-anything-v2.hf.space"
TRELLIS_URL = "https://microsoft-trellis-2.hf.space"


def get_headers():
    tok = os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_HUB_TOKEN")
    return {"Authorization": f"Bearer {tok}"} if tok else {}


def upload_gradio(session: requests.Session, base_url: str, path: Path):
    mime = "image/png" if path.suffix.lower() == ".png" else "image/jpeg"
    with path.open("rb") as f:
        r = session.post(f"{base_url}/gradio_api/upload", files=[("files", (path.name, f, mime))], timeout=60)
    r.raise_for_status()
    arr = r.json()
    return {"path": arr[0], "orig_name": path.name, "meta": {"_type": "gradio.FileData"}}


def call_gradio_sse(session: requests.Session, base_url: str, endpoint: str, data: list, timeout_s: int = 180):
    ep = endpoint.lstrip("/")
    r = session.post(f"{base_url}/gradio_api/call/{ep}", json={"data": data}, timeout=60)
    r.raise_for_status()
    eid = r.json()["event_id"]
    with session.get(f"{base_url}/gradio_api/call/{ep}/{eid}", stream=True, timeout=timeout_s) as sr:
        sr.raise_for_status()
        ev = None
        last_data = None
        for raw in sr.iter_lines(decode_unicode=True):
            if not raw:
                continue
            line = raw.strip()
            if line.startswith("event:"):
                ev = line[6:].strip()
            elif line.startswith("data:"):
                last_data = line[5:].strip()
                if ev == "complete":
                    return json.loads(last_data)
                if ev == "error":
                    raise RuntimeError(f"Gradio {base_url}/{ep} error: {last_data}")
        raise RuntimeError(f"Gradio {base_url}/{ep} ended unexpectedly (event={ev}, data={str(last_data)[:200]})")


def download_file_obj(session: requests.Session, base_url: str, obj, out_path: Path):
    url = None
    if isinstance(obj, dict):
        url = obj.get("url")
        if not url and obj.get("path"):
            url = f"{base_url}/gradio_api/file={obj['path']}"
    elif isinstance(obj, str):
        url = obj if obj.startswith("http") else f"{base_url}/gradio_api/file={obj}"
    if not url:
        raise RuntimeError(f"Could not extract download URL from {obj}")
    r = session.get(url, timeout=120)
    r.raise_for_status()
    out_path.write_bytes(r.content)
    return len(r.content)


def run_da2(session: requests.Session, img_path: Path, tag: str):
    t0 = time.time()
    up = upload_gradio(session, DA2_URL, img_path)
    res = call_gradio_sse(session, DA2_URL, "/on_submit", [up], timeout_s=150)
    gray_p = BENCH / f"da2_{tag}_gray.png"
    raw_p = BENCH / f"da2_{tag}_raw16.png"
    n_gray = download_file_obj(session, DA2_URL, res[1], gray_p)
    n_raw = download_file_obj(session, DA2_URL, res[2], raw_p)
    dt = time.time() - t0
    print(f"[DA2-{tag}] OK in {dt:.1f}s | gray={n_gray:,}B, raw16={n_raw:,}B", flush=True)
    return {"ok": True, "sec": round(dt, 2), "files": {gray_p.name: n_gray, raw_p.name: n_raw}}


def run_vggt():
    t0 = time.time()
    out_glb = BENCH / "vggt_view1_raw.glb"
    cmd = [sys.executable, str(ROOT / "tools/vggt_reconstruct.py"), "--image", str(IMG_V1), "--out", str(out_glb)]
    p = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    dt = time.time() - t0
    print(p.stdout, flush=True)
    if p.returncode != 0:
        print(p.stderr, flush=True)
        return {"ok": False, "sec": round(dt, 2), "error": (p.stderr or p.stdout)[-500:]}
    sz = out_glb.stat().st_size if out_glb.exists() else 0
    print(f"[VGGT-v1] OK in {dt:.1f}s | glb={sz:,}B", flush=True)
    return {"ok": True, "sec": round(dt, 2), "files": {out_glb.name: sz}}


def run_trellis(session: requests.Session):
    t0 = time.time()
    # Try session start (some Gradio apps require same session_hash across calls!)
    sh = "z11bench01"
    def call_with_session(ep, data, timeout_s=180):
        r = session.post(f"{TRELLIS_URL}/gradio_api/call/{ep}", json={"data": data, "session_hash": sh}, timeout=60)
        r.raise_for_status()
        eid = r.json()["event_id"]
        with session.get(f"{TRELLIS_URL}/gradio_api/call/{ep}/{eid}", stream=True, timeout=timeout_s) as sr:
            sr.raise_for_status()
            ev, last_data = None, None
            for raw in sr.iter_lines(decode_unicode=True):
                if not raw:
                    continue
                line = raw.strip()
                if line.startswith("event:"):
                    ev = line[6:].strip()
                elif line.startswith("data:"):
                    last_data = line[5:].strip()
                    if ev == "complete":
                        return json.loads(last_data) if last_data else None
                    if ev == "error":
                        raise RuntimeError(f"TRELLIS {ep} error: {last_data}")
            raise RuntimeError(f"TRELLIS {ep} ended unexpectedly (ev={ev})")

    try:
        call_with_session("start_session", [], timeout_s=60)
    except Exception as e:
        print(f"[TRELLIS] start_session note: {e}", flush=True)

    up = upload_gradio(session, TRELLIS_URL, IMG_V1)
    prep = call_with_session("preprocess_image", [up], timeout_s=90)
    img_prompt = prep[0] if isinstance(prep, list) and prep else up
    print("[TRELLIS] preprocessed OK, calling generate_glb...", flush=True)
    gen = call_with_session("generate_glb", [
        img_prompt, 42, "1024",
        7.5, 0.7, 12, 5.0,
        7.5, 0.5, 12, 3.0,
        1.0, 0.0, 12, 3.0,
        100000, 1024,
    ], timeout_s=240)
    glb_obj = gen[0] if isinstance(gen, list) else gen
    out_glb = BENCH / "trellis_view1_raw.glb"
    sz = download_file_obj(session, TRELLIS_URL, glb_obj, out_glb)
    dt = time.time() - t0
    print(f"[TRELLIS-v1] OK in {dt:.1f}s | glb={sz:,}B", flush=True)
    return {"ok": True, "sec": round(dt, 2), "files": {out_glb.name: sz}}


def main():
    BENCH.mkdir(parents=True, exist_ok=True)
    session = requests.Session()
    session.headers.update(get_headers())
    status = {}

    for label, fn in (
        ("da2_view1", lambda: run_da2(session, IMG_V1, "view1")),
        ("da2_view2", lambda: run_da2(session, IMG_V2, "view2")),
        ("vggt_view1", run_vggt),
        ("trellis_view1", lambda: run_trellis(session)),
    ):
        try:
            print(f"--- Running {label} ---", flush=True)
            status[label] = fn()
        except Exception as e:
            print(f"[{label}] FAILED: {type(e).__name__}: {e}", flush=True)
            status[label] = {"ok": False, "error": f"{type(e).__name__}: {e}"}

    out_json = BENCH / "models_status.json"
    out_json.write_text(json.dumps(status, indent=2) + "\n", encoding="utf-8")
    print(f"[bench] Wrote {out_json}", flush=True)


if __name__ == "__main__":
    main()
