#!/usr/bin/env node
/**
 * tools/capture_zone_context.js — Stage 1 Surroundings & Stage 4 Same-Camera Capture
 * =================================================================================
 * Launches a real hardware-GPU Chrome/Edge (D3D11) via CDP against a live (or
 * auto-spawned temporary) dev_server.py, loads only the requested neighbor zones
 * (e.g. 05+06+09 with 10 hidden), locks crisp clear midday lighting, hides all HUD,
 * optionally draws a subtle runtime-only empty footprint plinth guide for the target
 * zone, and captures clean high-res PNGs + saves camera_rigs.json for Stage 4 QA reuse.
 *
 * Usage:
 *   node tools/capture_zone_context.js \
 *     --zones 05_west_shrine,06_north_river_east_wetland,09_west_satoyama \
 *     --target 10_west_dam_river \
 *     --out zones/10_west_dam_river/design \
 *     --plinth-box -41.25,-19.25,-34.75,-7.25 \
 *     --hour 13.5
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.error('[ctx-cap]', ...a);

function getArg(flag, defVal = null) {
  const idx = process.argv.indexOf(flag);
  if (idx < 0 || idx + 1 >= process.argv.length) return defVal;
  return process.argv[idx + 1];
}

const ZONES_ARG = getArg('--zones', '05_west_shrine,06_north_river_east_wetland,09_west_satoyama');
const TARGET_ZONE = getArg('--target', '10_west_dam_river');
const OUT_DIR = path.resolve(ROOT, getArg('--out', `zones/${TARGET_ZONE}/design`));
const HOUR = Number(getArg('--hour', '13.5'));
const PLINTH_ARG = getArg('--plinth-box', '');
const BASE_ARG = getArg('--base', '');
const RIGS_FILE = getArg('--rigs', '');
const WIDTH = Number(getArg('--width', '1600'));
const HEIGHT = Number(getArg('--height', '1000'));
const PORT = Number(getArg('--port', '8769'));
const ONLY_KEY = getArg('--only', '');
const KEEP_SHADOWS = process.argv.includes('--keep-shadows');
const HIDE_WATER = process.argv.includes('--hide-water');
const ANCHORS_FILE = getArg('--anchors-file', '');
const FILE_PREFIX = getArg('--file-prefix', '');
const MANIFEST_NAME = getArg('--manifest-name', 'camera_rigs.json');

function parsePlinthBox(str) {
  if (!str) return null;
  const nums = str.split(',').map((s) => Number(s.trim()));
  if (nums.length !== 4 || nums.some((n) => !Number.isFinite(n))) {
    throw new Error(`Invalid --plinth-box (expected x0,x1,z0,z1): ${str}`);
  }
  return { x0: nums[0], x1: nums[1], z0: nums[2], z1: nums[3], baseY: -4.75, plinthH: 0.35 };
}

function defaultRigsForZone(zoneId) {
  if (zoneId === '10_west_dam_river') {
    return [
      {
        key: 'surroundings_view1_hero34',
        label: 'View 1 · 东北偏东 3/4 英雄俯视（河口正对上游大坝，100% 无遮挡看清 10 空槽四角 + 06 河口 + 09 山脊）',
        pos: [5.0, 23.5, -36.0],
        target: [-29.0, 1.5, -20.5],
        zoom: 0.90,
      },
      {
        key: 'surroundings_view2_topdown',
        label: 'View 2 · 正顶视俯视图（四周留白，1:1 锁平面边界、大坝轴线与 06/09 接缝）',
        pos: [-27.0, 68.0, -18.5],
        target: [-27.0, 0.0, -19.2],
        zoom: 0.78,
      },
      {
        key: 'surroundings_view3_nw_upstream',
        label: 'View 3 · 西北上游 3/4 回望视角（补齐上游水库、大坝背面与 09 北背坡盲区）',
        pos: [-65.0, 26.0, -46.0],
        target: [-28.5, 1.8, -19.5],
        zoom: 0.90,
      },
    ];
  }
  return [
    {
      key: 'surroundings_view1_hero34',
      label: 'View 1 · 3/4 Iso',
      pos: [12.0, 26.0, 26.0],
      target: [0.0, 2.0, 0.0],
      zoom: 1.0,
    },
    {
      key: 'surroundings_view2_topdown',
      label: 'View 2 · Top-Down',
      pos: [0.0, 64.0, 0.8],
      target: [0.0, 0.0, 0.0],
      zoom: 1.0,
    },
  ];
}

function httpOk(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 4000 }, (res) => {
      res.resume();
      resolve(res.statusCode >= 200 && res.statusCode < 400);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}

function findBrowser() {
  const envPath = process.env.HK_QA_CHROME || process.env.HK_PROFILE_CHROME;
  if (envPath && fs.existsSync(envPath)) return envPath;
  const candidates = process.platform === 'win32'
    ? [
        path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Google\\Chrome\\Application\\chrome.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Google\\Chrome\\Application\\chrome.exe'),
        path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
        path.join(process.env.PROGRAMFILES || 'C:\\Program Files', 'Microsoft\\Edge\\Application\\msedge.exe'),
        path.join(process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)', 'Microsoft\\Edge\\Application\\msedge.exe'),
      ]
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Edge not found.');
}

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true, timeout: 15000 }); } catch (_) {}
  } else {
    try { process.kill(pid, 'SIGKILL'); } catch (_) {}
  }
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.closed = false;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => { if (!settled) { settled = true; resolve(); } });
      ws.addEventListener('error', (ev) => { if (!settled) { settled = true; reject(new Error(ev.message || 'CDP error')); } });
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const p of this.pending.values()) { clearTimeout(p.timer); p.reject(new Error('CDP closed')); }
        this.pending.clear();
      });
      ws.addEventListener('message', (ev) => {
        let msg;
        try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch (_) { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(`CDP ${p.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
          else p.resolve(msg.result);
        }
      });
    });
  }
  send(method, params = {}, timeoutMs = 90000) {
    if (this.closed || !this.ws) return Promise.reject(new Error('CDP not open'));
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP ${method} timeout`)); }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    try { if (this.ws) this.ws.close(); } catch (_) {}
  }
}

async function evaluate(cdp, expression, timeoutMs = 90000) {
  const r = await cdp.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true, userGesture: true }, timeoutMs);
  if (r && r.exceptionDetails) {
    const d = r.exceptionDetails;
    const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || JSON.stringify(d);
    throw new Error(`Evaluate failed: ${String(text).slice(0, 700)}`);
  }
  return r && r.result ? r.result.value : undefined;
}

async function startTempServer(port) {
  const py = process.platform === 'win32' ? 'python' : 'python3';
  const child = spawn(py, [path.join(ROOT, 'tools', 'dev_server.py'), '--host', '127.0.0.1', '--port', String(port)], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'ignore'],
    windowsHide: true,
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    if (child.exitCode !== null) throw new Error(`dev_server.py exited early (code=${child.exitCode})`);
    if (await httpOk(baseUrl + '/')) return { baseUrl, child };
  }
  killTree(child.pid);
  throw new Error(`dev_server.py did not respond on ${baseUrl}`);
}

async function launchBrowser() {
  const browserPath = findBrowser();
  const chromeTmpRoot = path.resolve(__dirname, '..', 'tmp', 'chrome-profiles');
  fs.mkdirSync(chromeTmpRoot, { recursive: true });
  try {
    const cutoff = Date.now() - 2 * 60 * 60 * 1000;
    for (const name of fs.readdirSync(chromeTmpRoot)) {
      if (!name.startsWith('hk-ctx-chrome-')) continue;
      const p = path.join(chromeTmpRoot, name);
      try {
        if (fs.statSync(p).mtimeMs < cutoff) fs.rmSync(p, { recursive: true, force: true });
      } catch (_) {}
    }
  } catch (_) {}
  const userDataDir = fs.mkdtempSync(path.join(chromeTmpRoot, 'hk-ctx-chrome-'));
  const errLog = path.join(userDataDir, 'stderr.log');
  const args = [
    '--headless=new',
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-component-update', '--disable-background-networking', '--disable-sync',
    '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--use-angle=d3d11',
    '--disable-software-rasterizer', '--disable-breakpad', '--disable-crash-reporter',
    `--window-size=${WIDTH},${HEIGHT}`,
    '--remote-allow-origins=*', '--disable-background-timer-throttling',
    '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--hide-scrollbars',
    'about:blank',
  ];
  const errFd = fs.openSync(errLog, 'w');
  let child;
  try {
    child = spawn(browserPath, args, { stdio: ['ignore', 'ignore', errFd], windowsHide: true });
  } finally {
    try { fs.closeSync(errFd); } catch (_) {}
  }
  let port = null;
  for (let i = 0; i < 160; i++) {
    await sleep(150);
    if (child.exitCode !== null) break;
    const f = path.join(userDataDir, 'DevToolsActivePort');
    if (fs.existsSync(f)) {
      const lines = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && Number(lines[0]) > 0) { port = Number(lines[0]); break; }
    }
  }
  if (!port) {
    killTree(child.pid);
    throw new Error('Chrome failed to start for context capture.');
  }
  let page = null;
  for (let i = 0; i < 60; i++) {
    try {
      const list = await new Promise((resolve, reject) => {
        const req = http.get(`http://127.0.0.1:${port}/json/list`, { timeout: 4000 }, (res) => {
          let b = ''; res.on('data', (c) => { b += c; }); res.on('end', () => resolve(JSON.parse(b)));
        });
        req.on('error', reject);
      });
      page = (list || []).find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) break;
    } catch (_) {}
    await sleep(150);
  }
  if (!page) {
    killTree(child.pid);
    throw new Error('No debuggable Chrome page found.');
  }
  const cdp = new CDPClient(page.webSocketDebuggerUrl);
  await cdp.connect();
  return { child, userDataDir, cdp };
}

async function main() {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const plinthBox = parsePlinthBox(PLINTH_ARG);
  const rigs = RIGS_FILE
    ? JSON.parse(fs.readFileSync(path.resolve(ROOT, RIGS_FILE), 'utf8')).rigs
    : defaultRigsForZone(TARGET_ZONE);

  // Merge user-provided world anchors with automatic plinth corner & volume anchors
  const anchorMap = new Map();
  if (ANCHORS_FILE) {
    const rawAnchors = JSON.parse(fs.readFileSync(path.resolve(ROOT, ANCHORS_FILE), 'utf8'));
    const list = Array.isArray(rawAnchors) ? rawAnchors : (rawAnchors.anchors || []);
    for (const a of list) {
      if (a && a.id && Array.isArray(a.world) && a.world.length === 3) {
        anchorMap.set(a.id, { id: a.id, world: a.world.map(Number) });
      }
    }
  }
  if (plinthBox) {
    const topY = plinthBox.baseY + plinthBox.plinthH;
    const growY = 4.0;
    const mx = (plinthBox.x0 + plinthBox.x1) * 0.5;
    const mz = (plinthBox.z0 + plinthBox.z1) * 0.5;
    const autoAnchors = [
      { id: 'plinth_sw', world: [plinthBox.x0, topY, plinthBox.z1] },
      { id: 'plinth_se', world: [plinthBox.x1, topY, plinthBox.z1] },
      { id: 'plinth_nw', world: [plinthBox.x0, topY, plinthBox.z0] },
      { id: 'plinth_ne', world: [plinthBox.x1, topY, plinthBox.z0] },
      { id: 'plinth_mid_s', world: [mx, topY, plinthBox.z1] },
      { id: 'plinth_mid_n', world: [mx, topY, plinthBox.z0] },
      { id: 'plinth_mid_w', world: [plinthBox.x0, topY, mz] },
      { id: 'plinth_mid_e', world: [plinthBox.x1, topY, mz] },
      { id: 'vol_top_sw', world: [plinthBox.x0, growY, plinthBox.z1] },
      { id: 'vol_top_se', world: [plinthBox.x1, growY, plinthBox.z1] },
      { id: 'vol_top_nw', world: [plinthBox.x0, growY, plinthBox.z0] },
      { id: 'vol_top_ne', world: [plinthBox.x1, growY, plinthBox.z0] },
    ];
    for (const a of autoAnchors) {
      if (!anchorMap.has(a.id)) anchorMap.set(a.id, a);
    }
  }
  const allAnchors = Array.from(anchorMap.values());

  let server = null;
  let browser = null;
  try {
    let baseUrl = BASE_ARG.replace(/\/+$/, '');
    if (!baseUrl) {
      log(`Starting temporary dev_server.py on port ${PORT}...`);
      server = await startTempServer(PORT);
      baseUrl = server.baseUrl;
    } else if (!(await httpOk(baseUrl + '/'))) {
      throw new Error(`Provided --base not reachable: ${baseUrl}`);
    }

    browser = await launchBrowser();
    const cdp = browser.cdp;
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false,
    });

    const targetUrl = `${baseUrl}/?zones=${encodeURIComponent(ZONES_ARG)}`;
    log(`Navigating to ${targetUrl}`);
    await cdp.send('Page.navigate', { url: targetUrl });

    // Wait for WebGL render loop readiness (and boot veil clear)
    for (let i = 0; i < 240; i++) {
      try {
        const st = await evaluate(cdp, `(() => ({
          frames: window.__HIKARI_FRAME_ID || 0,
          running: !!(window.HKRenderLoop && window.HKRenderLoop.isRunning && window.HKRenderLoop.isRunning()),
          hasCam: !!(window.HKOverviewCamera && window.HKOverviewCamera.camera),
        }))()`, 15000);
        if (st && st.frames >= 20 && st.running && st.hasCam) break;
      } catch (_) {}
      await sleep(200);
    }

    // Probe GPU
    const gpu = await evaluate(cdp, `(() => {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return { ok: true, renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER) };
    })()`);
    log(`GPU: ${gpu && gpu.renderer}`);

    // Lock crisp midday clear weather & hide ALL HUD overlays
    const prepInfo = await evaluate(cdp, `(() => {
      try { if (window.WeatherSystem && window.WeatherSystem.setWeather) window.WeatherSystem.setWeather('clear'); } catch (_) {}
      const ws = window.WorldState;
      if (ws) {
        ws._forcedMode = null; ws._weatherMode = 'clear';
        ws.rainLevel = 0; ws.wetness = 0; ws.puddleDepth = 0;
        ws.snowLevel = 0; ws.snowDepth = 0; ws.iceThickness = 0; ws.windStrength = 0.08; ws.stormFlash = 0;
      }
      const wu = window.HKWeatherUniforms;
      if (wu) {
        if (wu.uRainLevel) wu.uRainLevel.value = 0;
        if (wu.uWetness) wu.uWetness.value = 0;
        if (wu.uSnowCover) wu.uSnowCover.value = 0;
      }
      const TS = window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
      if (TS && typeof TS.tick === 'function') {
        try { TS.setTimeScale(0); } catch (_) {}
        let g = 0;
        while (g++ < 6000) {
          const h = TS.getHour();
          const d = (((${HOUR} - h) % 24) + 24) % 24;
          if (d <= 0.0005) break;
          TS.setTimeScale(d > 0.004 ? Math.min(60, Math.max(1, Math.floor(d / 0.004))) : 1);
          TS.tick(d > 0.004 ? 0.05 : Math.min(0.05, Math.max(0.001, d / 0.08)));
        }
        TS.setTimeScale(0);
        if (typeof TS.applyContinuousLighting === 'function') TS.applyContinuousLighting(TS.getHour());
      }
      // Disable cast shadows by default for clean AI extension / VGGT reference templates (per docs/expansion/01_PIPELINE_AND_CAPTURE.md Stage 1)
      if (!${KEEP_SHADOWS ? 'true' : 'false'}) {
        const r = window.renderer || (typeof renderer !== 'undefined' ? renderer : null);
        if (r && r.shadowMap) { r.shadowMap.enabled = false; r.shadowMap.needsUpdate = true; }
        const sc = window.scene || (typeof scene !== 'undefined' ? scene : null);
        if (sc && typeof sc.traverse === 'function') {
          sc.traverse((o) => {
            if (o.isLight && 'castShadow' in o) o.castShadow = false;
            if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; }
          });
        }
      }
      // Optionally drain/hide water surfaces, curtains, culverts & waterfalls for dry bare-earth templates
      // Strictly hide leaf Mesh objects ONLY (never parent Groups!) so terrain/bridge/trees are never culled.
      const hiddenWaterNames = [];
      if (${HIDE_WATER ? 'true' : 'false'}) {
        const sc = window.scene || (typeof scene !== 'undefined' ? scene : null);
        const safeKeepRe = /bed|bank|wall|pier|bridge|terrain|plinth|strata|rock|stone|boat|jetty|reed|rail|stair|road|train|sky|dome|duck|fish|egret|bird|hero|foliage|tree/i;
        const waterNameRe = /(^|_)(water|river_section|curtain|culvert_water|waterfall|foam)(_|$)/i;
        if (sc && typeof sc.traverse === 'function') {
          sc.traverse((o) => {
            if (!o || !o.isMesh) return;
            const nm = typeof o.name === 'string' ? o.name : '';
            const isMarked = !!(o.userData && o.userData.__hkWater);
            const isNamedWater = !!(nm && waterNameRe.test(nm) && !safeKeepRe.test(nm));
            const isPlaneWater = !!(
              o.material &&
              o.material.transparent === true &&
              o.geometry &&
              o.geometry.type === 'PlaneGeometry' &&
              o.position &&
              Math.abs(o.position.y - (-2.15)) < 0.35 &&
              !safeKeepRe.test(nm)
            );
            if (isMarked || isNamedWater || isPlaneWater) {
              o.visible = false;
              hiddenWaterNames.push(nm || o.geometry?.type || 'unnamed_water_mesh');
            }
          });
        }
        if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
      }
      // Hide/remove every HUD/overlay DOM node (including boot veil!)
      const veil = document.getElementById('hkBootVeil');
      if (veil && veil.parentNode) veil.parentNode.removeChild(veil);
      const sel = '#mainHudAside, #colliderLegend, #hkToast, #codexDrawer, #hkBootVeil, .hud, .hud-panel, .time-tape, .hud-hint, .clock-readout, .env-meters, aside, nav';
      document.querySelectorAll(sel).forEach((el) => { el.style.display = 'none'; el.style.visibility = 'hidden'; el.style.opacity = '0'; });
      return { ok: true, hiddenWaterCount: hiddenWaterNames.length, hiddenWaterNames };
    })()`);
    if (HIDE_WATER) {
      log(`Hidden water meshes (${prepInfo.hiddenWaterCount}): ${(prepInfo.hiddenWaterNames || []).join(', ')}`);
    }

    // Optional runtime-only subtle footprint baseplate + crisp border guide
    if (plinthBox) {
      await evaluate(cdp, `((pb) => {
        const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
        const root = window.world || (typeof world !== 'undefined' ? world : null);
        if (!T || !root) return false;
        const g = new T.Group();
        g.name = '__ctx_empty_slot_guide';
        const w = pb.x1 - pb.x0, d = pb.z1 - pb.z0;
        const cx = (pb.x0 + pb.x1) * 0.5, cz = (pb.z0 + pb.z1) * 0.5;
        const cy = pb.baseY + pb.plinthH * 0.5;
        // Neutral matte diorama baseplate matching city plinth height
        const slabMat = new T.MeshLambertMaterial({ color: 0xb8bec2 });
        const slab = new T.Mesh(new T.BoxGeometry(w, pb.plinthH, d), slabMat);
        slab.position.set(cx, cy, cz);
        slab.receiveShadow = true;
        g.add(slab);
        // Subtle crisp outline on top surface (y = -4.39) so AI sees exact rectangular boundary
        const topY = pb.baseY + pb.plinthH + 0.02;
        const pts = [
          new T.Vector3(pb.x0, topY, pb.z0),
          new T.Vector3(pb.x1, topY, pb.z0),
          new T.Vector3(pb.x1, topY, pb.z1),
          new T.Vector3(pb.x0, topY, pb.z1),
          new T.Vector3(pb.x0, topY, pb.z0),
        ];
        const borderGeo = new T.BufferGeometry().setFromPoints(pts);
        const borderMat = new T.LineBasicMaterial({ color: 0x3b82f6 });
        g.add(new T.Line(borderGeo, borderMat));
        // Faint 2m grid inside the empty slot to help perspective consistency
        const gridPts = [];
        for (let x = Math.ceil(pb.x0 / 4) * 4; x < pb.x1; x += 4) {
          gridPts.push(new T.Vector3(x, topY, pb.z0), new T.Vector3(x, topY, pb.z1));
        }
        for (let z = Math.ceil(pb.z0 / 4) * 4; z < pb.z1; z += 4) {
          gridPts.push(new T.Vector3(pb.x0, topY, z), new T.Vector3(pb.x1, topY, z));
        }
        const gridGeo = new T.BufferGeometry().setFromPoints(gridPts);
        const gridMat = new T.LineBasicMaterial({ color: 0x94a3b8, transparent: true, opacity: 0.45 });
        g.add(new T.LineSegments(gridGeo, gridMat));
        root.add(g);
        if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
        return true;
      })(${JSON.stringify(plinthBox)})`);
    }

    const manifestPath = path.join(OUT_DIR, MANIFEST_NAME);
    const existingRigs = (ONLY_KEY && fs.existsSync(manifestPath))
      ? (JSON.parse(fs.readFileSync(manifestPath, 'utf8')).rigs || [])
      : [];
    const targetRigs = ONLY_KEY ? rigs.filter((r) => r.key === ONLY_KEY) : rigs;
    const savedMap = new Map(existingRigs.map((r) => [r.key, r]));
    for (const rig of targetRigs) {
      const calib = await evaluate(cdp, `((r, anchors, vw, vh) => {
        const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
        const oc = window.HKOverviewCamera;
        const cam = (oc && oc.camera) || window.camera;
        const ctrls = (oc && oc.controls) || window.controls;
        cam.position.set(r.pos[0], r.pos[1], r.pos[2]);
        if (ctrls && ctrls.target) {
          ctrls.target.set(r.target[0], r.target[1], r.target[2]);
          if (typeof ctrls.update === 'function') ctrls.update();
        } else {
          cam.lookAt(r.target[0], r.target[1], r.target[2]);
        }
        if (typeof r.zoom === 'number' && 'zoom' in cam) {
          cam.zoom = r.zoom;
          if (typeof cam.updateProjectionMatrix === 'function') cam.updateProjectionMatrix();
        }
        cam.updateMatrixWorld(true);
        if (cam.matrixWorldInverse && cam.matrixWorld) {
          cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
        }
        if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
        const vp = new T.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
        const projectedAnchors = anchors.map((a) => {
          const v = new T.Vector3(a.world[0], a.world[1], a.world[2]).project(cam);
          const px = (v.x * 0.5 + 0.5) * vw;
          const py = (0.5 - v.y * 0.5) * vh;
          return {
            id: a.id,
            world: a.world,
            ndc: [Number(v.x.toFixed(6)), Number(v.y.toFixed(6)), Number(v.z.toFixed(6))],
            px: Number(px.toFixed(3)),
            py: Number(py.toFixed(3)),
            inFrame: v.x >= -1 && v.x <= 1 && v.y >= -1 && v.y <= 1,
          };
        });
        const isOrtho = !!cam.isOrthographicCamera;
        const out = {
          cameraType: isOrtho ? 'OrthographicCamera' : 'PerspectiveCamera',
          viewport: [vw, vh],
          pos: cam.position.toArray(),
          target: (ctrls && ctrls.target) ? ctrls.target.toArray() : r.target.slice(),
          up: cam.up ? cam.up.toArray() : [0, 1, 0],
          zoom: cam.zoom,
          near: cam.near,
          far: cam.far,
          matrixWorld: Array.from(cam.matrixWorld.elements),
          matrixWorldInverse: Array.from(cam.matrixWorldInverse.elements),
          projectionMatrix: Array.from(cam.projectionMatrix.elements),
          viewProjectionMatrix: Array.from(vp.elements),
          worldAnchors: projectedAnchors,
        };
        if (isOrtho) {
          out.left = cam.left;
          out.right = cam.right;
          out.top = cam.top;
          out.bottom = cam.bottom;
          out.orthoWidth = (cam.right - cam.left) / cam.zoom;
          out.orthoHeight = (cam.top - cam.bottom) / cam.zoom;
        } else {
          out.fov = cam.fov;
          out.aspect = cam.aspect;
        }
        return out;
      })(${JSON.stringify(rig)}, ${JSON.stringify(allAnchors)}, ${WIDTH}, ${HEIGHT})`);

      // Wait 10 frames to settle
      await evaluate(cdp, `new Promise((res) => { let n = 0; const f = () => (++n >= 10 ? res(n) : requestAnimationFrame(f)); requestAnimationFrame(f); })`);
      await sleep(300);

      const fileName = `${FILE_PREFIX}${rig.key}.png`;
      const outPath = path.join(OUT_DIR, fileName);
      const shot = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true }, 60000);
      fs.writeFileSync(outPath, Buffer.from(shot.data, 'base64'));
      const bytes = fs.statSync(outPath).size;
      log(`Saved ${path.relative(ROOT, outPath)} (${bytes} bytes) [${calib.cameraType}, anchors=${calib.worldAnchors.length}]`);
      savedMap.set(rig.key, { ...rig, ...calib, file: fileName, bytes });
    }
    const saved = rigs.map((r) => savedMap.get(r.key)).filter(Boolean);

    const rigManifest = {
      zoneId: TARGET_ZONE,
      capturedAt: new Date().toISOString(),
      zonesLoaded: ZONES_ARG.split(',').map((s) => s.trim()).filter(Boolean),
      hour: HOUR,
      shadowsDisabled: !KEEP_SHADOWS,
      waterHidden: HIDE_WATER,
      viewport: { width: WIDTH, height: HEIGHT },
      plinthBox,
      gpuRenderer: gpu && gpu.renderer ? gpu.renderer : null,
      rigs: saved,
    };
    fs.writeFileSync(manifestPath, JSON.stringify(rigManifest, null, 2) + '\n', 'utf8');
    console.log(JSON.stringify({ ok: true, outDir: OUT_DIR, manifest: manifestPath, shots: saved.map((s) => s.file) }, null, 2));
  } finally {
    if (browser) {
      try { browser.cdp.close(); } catch (_) {}
      if (browser.child && browser.child.pid) killTree(browser.child.pid);
      for (let attempt = 0; attempt < 5; attempt++) {
        try {
          fs.rmSync(browser.userDataDir, { recursive: true, force: true });
          if (!fs.existsSync(browser.userDataDir)) break;
        } catch (_) {}
        await sleep(200);
      }
    }
    if (server && server.child && server.child.pid) {
      killTree(server.child.pid);
    }
  }
}

main().catch((err) => {
  console.error('[ctx-cap] ERROR:', err && err.stack ? err.stack : err);
  process.exit(1);
});
