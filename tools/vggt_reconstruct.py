#!/usr/bin/env python3
"""
tools/vggt_reconstruct.py — Direct Gradio HTTP client for facebook/vggt-omega HF Space
======================================================================================
Zero cloud server, zero heavy dependencies (uses stdlib + `requests` only).
Uploads 1 or more bare-terrain reference images to https://facebook-vggt-omega.hf.space,
queries /gradio_api/info to discover exact endpoint signature, invokes reconstruction,
and downloads the resulting raw 3D pointcloud/mesh .glb locally.

Usage:
  python tools/vggt_reconstruct.py \
    --image zones/10_west_dam_river/design/concept_bare_view1.jpg \
    --out zones/10_west_dam_river/design/zone10_vggt_raw.glb
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path
import requests

SPACE_URL = "https://facebook-vggt-omega.hf.space"


def get_headers():
    token = os.environ.get("HF_TOKEN") or os.environ.get("HUGGINGFACE_HUB_TOKEN")
    return {"Authorization": f"Bearer {token}"} if token else {}


def inspect_api(session):
    r = session.get(f"{SPACE_URL}/gradio_api/info", timeout=30)
    r.raise_for_status()
    return r.json()


def upload_file(session, img_path: Path):
    with img_path.open("rb") as f:
        files = [("files", (img_path.name, f, "image/jpeg" if img_path.suffix.lower() in (".jpg", ".jpeg") else "image/png"))]
        r = session.post(f"{SPACE_URL}/gradio_api/upload", files=files, timeout=60)
        r.raise_for_status()
        paths = r.json()
        if not paths or not isinstance(paths, list):
            raise RuntimeError(f"Unexpected upload response: {paths}")
        return paths[0]


def parse_sse_result(resp):
    event_type = None
    last_data = None
    for raw_line in resp.iter_lines(decode_unicode=True):
        if raw_line is None:
            continue
        line = raw_line.strip()
        if not line:
            continue
        if line.startswith("event:"):
            event_type = line[len("event:"):].strip()
        elif line.startswith("data:"):
            last_data = line[len("data:"):].strip()
            if event_type in ("complete", "error"):
                return event_type, last_data
    return event_type, last_data


def find_glb_url(obj):
    if isinstance(obj, str):
        if ".glb" in obj.lower():
            return obj
        return None
    if isinstance(obj, dict):
        for k in ("url", "path"):
            v = obj.get(k)
            if isinstance(v, str) and ".glb" in v.lower():
                return v
        for v in obj.values():
            found = find_glb_url(v)
            if found:
                return found
    if isinstance(obj, list):
        for item in obj:
            found = find_glb_url(item)
            if found:
                return found
    return None


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--image", action="append", required=True, help="Input bare-terrain image path (repeatable)")
    ap.add_argument("--out", required=True, help="Output .glb path")
    ap.add_argument("--info-only", action="store_true", help="Print /gradio_api/info and exit")
    args = ap.parse_args()

    session = requests.Session()
    session.headers.update(get_headers())

    info = inspect_api(session)
    if args.info_only:
        print(json.dumps(info, indent=2, ensure_ascii=False))
        return

    named = info.get("named_endpoints", {})
    print(f"[vggt] Connected to {SPACE_URL}. Named endpoints: {list(named.keys())}", flush=True)

    # Upload images
    uploaded = []
    for p_str in args.image:
        p = Path(p_str)
        if not p.exists():
            raise FileNotFoundError(p)
        remote = upload_file(session, p)
        print(f"[vggt] Uploaded {p.name} -> {remote}", flush=True)
        uploaded.append({
            "path": remote,
            "orig_name": p.name,
            "meta": {"_type": "gradio.FileData"},
        })

    # Choose best endpoint matching gradio_demo or update_gallery / predict
    ep_name = None
    for cand in ("/gradio_demo", "/update_gallery_on_upload", "/run_reconstruction", "/predict"):
        if cand in named:
            ep_name = cand
            break
    if not ep_name:
        # Print endpoints for diagnostics
        print("[vggt] Available endpoints schema:", json.dumps(named, indent=2)[:2000], flush=True)
        raise RuntimeError(f"Could not find known reconstruction endpoint in {list(named.keys())}")

    ep = named[ep_name]
    params = ep.get("parameters", [])
    print(f"[vggt] Using endpoint {ep_name} with {len(params)} params: {[x.get('parameter_name') for x in params]}", flush=True)

    # First check if there's an upload->gallery preprocessing step (common in VGGT Spaces)
    # Build data payload matching parameter defaults
    data = []
    for idx, prm in enumerate(params):
        pname = (prm.get("parameter_name") or "").lower()
        ptype = (prm.get("python_type", {}).get("type") or "").lower()
        default_val = prm.get("parameter_default")
        if idx == 0 and ("image" in pname or "file" in pname or "list" in ptype or "gallery" in pname):
            if "list" in ptype or "gallery" in pname or "files" in pname:
                data.append([{"image": u} for u in uploaded] if "gallery" in pname else uploaded)
            else:
                data.append(uploaded[0])
        elif idx == 0 and ("target_dir" in pname or "dir" in pname):
            # Need upload->gallery preprocessing step first (VGGT-Omega uses /update_gallery_on_upload)
            prep_ep = None
            for cand_up in ("/update_gallery_on_upload", "/handle_uploads"):
                if cand_up in named:
                    prep_ep = cand_up
                    break
            if prep_ep:
                print(f"[vggt] Running {prep_ep} first...", flush=True)
                hp = named[prep_ep].get("parameters", [])
                hdata = []
                for p_i, p_def in enumerate(hp):
                    p_n = (p_def.get("parameter_name") or "").lower()
                    if "image" in p_n:
                        hdata.append(uploaded)
                    elif "video" in p_n and "fps" not in p_n:
                        hdata.append(None)
                    else:
                        hdata.append(p_def.get("parameter_default"))
                prep_path = prep_ep.lstrip("/")
                r_up = session.post(f"{SPACE_URL}/gradio_api/call/{prep_path}", json={"data": hdata}, timeout=60)
                r_up.raise_for_status()
                ev_up = r_up.json()["event_id"]
                with session.get(f"{SPACE_URL}/gradio_api/call/{prep_path}/{ev_up}", stream=True, timeout=180) as sse_up:
                    etype, edata = parse_sse_result(sse_up)
                print(f"[vggt] {prep_ep} -> {etype}: {str(edata)[:300]}", flush=True)
                if etype != "complete":
                    raise RuntimeError(f"{prep_ep} failed: {etype} {edata}")
                parsed_up = json.loads(edata)
                tdir = None
                for item in parsed_up:
                    if isinstance(item, str) and ("/" in item or "\\" in item or "tmp" in item or "gradio" in item or "input_" in item):
                        tdir = item
                        break
                if not tdir:
                    tdir = parsed_up[1] if len(parsed_up) > 1 else parsed_up[0]
                print(f"[vggt] Resolved target_dir: {tdir}", flush=True)
                data.append(tdir)
            else:
                data.append(default_val)
        elif pname == "show_cam":
            data.append(False)
        elif pname == "mask_sky":
            data.append(True)
        elif pname == "conf_thres":
            data.append(default_val if default_val is not None else 35.0)
        else:
            data.append(default_val)

    call_path = ep_name.lstrip("/")
    print(f"[vggt] Calling /gradio_api/call/{call_path} ...", flush=True)
    r_call = session.post(f"{SPACE_URL}/gradio_api/call/{call_path}", json={"data": data}, timeout=60)
    r_call.raise_for_status()
    ev_id = r_call.json()["event_id"]
    print(f"[vggt] Queued event_id={ev_id}, waiting for SSE completion...", flush=True)

    t0 = time.time()
    with session.get(f"{SPACE_URL}/gradio_api/call/{call_path}/{ev_id}", stream=True, timeout=300) as sse:
        sse.raise_for_status()
        etype, edata = parse_sse_result(sse)
    dt = time.time() - t0
    print(f"[vggt] SSE finished in {dt:.1f}s -> event={etype}", flush=True)
    if etype != "complete":
        raise RuntimeError(f"VGGT-Omega returned {etype}: {edata}")

    parsed = json.loads(edata)
    glb_ref = find_glb_url(parsed)
    if not glb_ref:
        raise RuntimeError(f"No .glb found in response: {str(parsed)[:600]}")

    glb_url = glb_ref if glb_ref.startswith("http") else f"{SPACE_URL}/gradio_api/file={glb_ref}"
    print(f"[vggt] Downloading GLB from {glb_url} ...", flush=True)
    r_glb = session.get(glb_url, timeout=180)
    r_glb.raise_for_status()

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(r_glb.content)
    print(f"[vggt] SUCCESS: Saved {out_path} ({len(r_glb.content):,} bytes)", flush=True)


if __name__ == "__main__":
    main()
