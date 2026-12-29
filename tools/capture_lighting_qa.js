#!/usr/bin/env node
/**
 * tools/capture_lighting_qa.js — Real-Hardware Multi-Zone Multi-Time Visual QA Capture
 * =============================================================================
 * Connects to the LIVE local dev server (default http://127.0.0.1:8766/), launches a real
 * hardware-GPU Chrome/Edge (same D3D11 flags as tools/profile_live_browser.js) with a fresh
 * temporary --user-data-dir under os.tmpdir(), and captures high-res screenshots into
 * dist/_lighting_qa_shots/:
 *
 *   zones : 01_core_street, 02_east_shops, 06_north_river_east_wetland, 07_east_school
 *   shots : 17:45 dusk (medium), 18:30 twilight (medium), 22:00 night (medium),
 *           22:00 night (high + HDR selective bloom)
 *
 * The script forces clear weather, drives TimeSystem to the exact target hour via its own
 * tick(), hides the HUD for clean frame review, then verifies zero console / shader / loop
 * errors (window.__HK_SHADER_ERRORS, window.__HK_LOOP_ERRORS) and kills the browser tree
 * and removes the temp profile in every exit path.
 *
 * Usage:
 *   node tools/capture_lighting_qa.js
 * Optional env:
 *   HK_QA_BASE   = http://127.0.0.1:8766
 *   HK_QA_ZONES  = 01_core_street,02_east_shops (subset)
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const BASE_URL = (process.env.HK_QA_BASE || 'http://127.0.0.1:8766').replace(/\/+$/, '');
const OUT_DIR = path.join(ROOT, 'dist', '_lighting_qa_shots');
const VIEWPORT = { width: 1600, height: 1000 };

const ALL_ZONES = [
  { id: '01_core_street', prefix: '01', label: '01 核心街区' },
  { id: '02_east_shops', prefix: '02', label: '02 东侧商铺' },
  { id: '06_north_river_east_wetland', prefix: '06', label: '06 北岸湿地' },
  { id: '07_east_school', prefix: '07', label: '07 东侧校园' },
];
const ONLY_ZONES = (process.env.HK_QA_ZONES || '').split(',').map((s) => s.trim()).filter(Boolean);
const ZONES = ALL_ZONES.filter((z) => !ONLY_ZONES.length || ONLY_ZONES.includes(z.id));

const ALL_SHOTS = [
  { key: 'dusk_med', hour: 17.75, tier: 'medium' },
  { key: 'twilight_med', hour: 18.5, tier: 'medium' },
  { key: 'night_med', hour: 22.0, tier: 'medium' },
  { key: 'night_high_bloom', hour: 22.0, tier: 'high', bloom: true },
];
const EXTRA_SHOTS = [
  { key: 'rain_night_med', hour: 22.0, tier: 'medium', weather: 'rain' },
  { key: 'storm_night_med', hour: 22.0, tier: 'medium', weather: 'storm' },
];
const ONLY_SHOTS = (process.env.HK_QA_SHOTS || '').split(',').map((s) => s.trim()).filter(Boolean);
const SHOTS = ONLY_SHOTS.length
  ? [...ALL_SHOTS, ...EXTRA_SHOTS].filter((s) => ONLY_SHOTS.includes(s.key))
  : ALL_SHOTS;
const WANT_CLOSEUPS = process.env.HK_QA_CLOSEUPS === '1' || process.env.HK_QA_CLOSEUPS === 'true';

// Phase 0/1/4 Devil Close-Up camera rigs (Zone 01 exact bug-repro angles):
const DEVIL_CLOSEUPS_Z01 = [
  { key: 'closeup_signal_night',      hour: 22.0, tier: 'medium', weather: 'clear', pos: [6.5, 6.2, 11.4],  target: [6.0, 1.35, 2.8],  zoom: 2.9 },
  { key: 'closeup_signal_rain_night', hour: 22.0, tier: 'medium', weather: 'rain',  pos: [6.5, 6.2, 11.4],  target: [6.0, 1.35, 2.8],  zoom: 2.7 },
  { key: 'closeup_pond_day',           hour: 13.5, tier: 'medium', weather: 'clear', pos: [2.8, 5.4, 11.8],  target: [2.8, 0.20, 4.2],  zoom: 3.3 },
  { key: 'closeup_pond_rain_day',      hour: 13.5, tier: 'medium', weather: 'rain',  pos: [2.8, 5.4, 11.8],  target: [2.8, 0.20, 4.2],  zoom: 3.3 },
  { key: 'closeup_pond_day_high',      hour: 13.5, tier: 'high',   bloom: true, weather: 'clear', pos: [2.8, 5.4, 11.8],  target: [2.8, 0.20, 4.2],  zoom: 3.3 },
  { key: 'closeup_trunk_day',          hour: 13.5, tier: 'medium', weather: 'clear', pos: [-2.1, 5.8, 7.6],  target: [-2.4, 3.55, -1.2], zoom: 3.1 },
  { key: 'closeup_trunk_night',        hour: 22.0, tier: 'medium', weather: 'clear', pos: [-2.1, 5.8, 7.6],  target: [-2.4, 3.55, -1.2], zoom: 3.1 },
  { key: 'closeup_pond_rain_night',    hour: 22.0, tier: 'medium', weather: 'rain',  pos: [1.8, 5.6, 12.2],  target: [1.4, 0.45, 3.8],  zoom: 2.6 },
  { key: 'closeup_pond_rain_night_high', hour: 22.0, tier: 'high', bloom: true, weather: 'rain',  pos: [1.8, 5.6, 12.2],  target: [1.4, 0.45, 3.8],  zoom: 2.6 },
  { key: 'closeup_pond_low_night',     hour: 22.0, tier: 'medium', weather: 'clear', pos: [2.2, 2.9, 10.6],  target: [2.1, 0.35, 3.0],  zoom: 3.1 },
  { key: 'closeup_shop_rain_night',   hour: 22.0, tier: 'medium', weather: 'rain',  pos: [-1.8, 5.2, 11.5], target: [-2.2, 1.65, 1.2], zoom: 2.3 },
];

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const log = (...args) => console.error('[qa]', ...args);

function httpStatus(url) {
  return new Promise((resolve) => {
    const req = http.get(url, { timeout: 6000 }, (res) => {
      res.resume();
      resolve({ ok: res.statusCode >= 200 && res.statusCode < 400, status: res.statusCode });
    });
    req.on('timeout', () => { req.destroy(); resolve({ ok: false, status: 'timeout' }); });
    req.on('error', (e) => resolve({ ok: false, status: e.message }));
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
    : ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge'];
  for (const p of candidates) {
    if (p && fs.existsSync(p)) return p;
  }
  throw new Error('Chrome/Edge not found. Set HK_QA_CHROME to the browser executable.');
}

function killTree(pid) {
  if (!pid) return;
  if (process.platform === 'win32') {
    try {
      spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], {
        stdio: ['ignore', 'ignore', 'ignore'], windowsHide: true, timeout: 20000,
      });
    } catch (_e) {}
  } else {
    try { process.kill(-pid, 'SIGKILL'); } catch (_e) {}
    try { process.kill(pid, 'SIGKILL'); } catch (_e) {}
  }
}

const activeBrowsers = new Set();

function cleanupBrowser(b) {
  if (!b || b.__cleaned) return;
  b.__cleaned = true;
  try { if (b.cdp) b.cdp.close(); } catch (_e) {}
  try { if (b.child && b.child.pid) killTree(b.child.pid); } catch (_e) {}
  try { if (b.child && b.child.pid) { try { process.kill(b.child.pid); } catch (_e) {} } } catch (_e) {}
  let removed = false;
  for (let i = 0; i < 20 && !removed; i++) {
    try { fs.rmSync(b.userDataDir, { recursive: true, force: true }); removed = !fs.existsSync(b.userDataDir); } catch (_e) {}
    if (!removed) {
      try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 120); } catch (_e) {}
    }
  }
  activeBrowsers.delete(b);
  if (!removed) log(`temp profile cleanup warning: ${b.userDataDir} still present`);
}

process.on('exit', () => { for (const b of [...activeBrowsers]) cleanupBrowser(b); });
for (const sig of ['SIGINT', 'SIGTERM']) {
  try {
    process.on(sig, () => {
      for (const b of [...activeBrowsers]) cleanupBrowser(b);
      process.exit(1);
    });
  } catch (_e) {}
}

class CDPClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.ws = null;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Set();
    this.closed = false;
  }
  connect() {
    return new Promise((resolve, reject) => {
      let settled = false;
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      ws.addEventListener('open', () => { if (!settled) { settled = true; resolve(); } });
      ws.addEventListener('error', (ev) => {
        if (!settled) { settled = true; reject(new Error(`CDP websocket error: ${ev && ev.message ? ev.message : 'unknown'}`)); }
      });
      ws.addEventListener('close', () => {
        this.closed = true;
        for (const p of this.pending.values()) {
          clearTimeout(p.timer);
          p.reject(new Error('CDP connection closed'));
        }
        this.pending.clear();
      });
      ws.addEventListener('message', (ev) => {
        let msg;
        try { msg = JSON.parse(typeof ev.data === 'string' ? ev.data : String(ev.data)); } catch (_e) { return; }
        if (msg.id && this.pending.has(msg.id)) {
          const p = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          clearTimeout(p.timer);
          if (msg.error) p.reject(new Error(`CDP ${p.method} failed: ${msg.error.message || JSON.stringify(msg.error)}`));
          else p.resolve(msg.result);
        } else if (msg.method) {
          for (const fn of [...this.listeners]) {
            try { fn(msg.method, msg.params || {}); } catch (_e) {}
          }
        }
      });
    });
  }
  on(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  send(method, params = {}, timeoutMs = 120000) {
    if (this.closed || !this.ws) return Promise.reject(new Error('CDP socket not open'));
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) { this.pending.delete(id); reject(new Error(`CDP ${method} timeout after ${timeoutMs}ms`)); }
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, timer, method });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch (e) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(e);
      }
    });
  }
  close() {
    if (this.closed) return;
    this.closed = true;
    try { if (this.ws) this.ws.close(); } catch (_e) {}
  }
}

async function evaluate(cdp, expression, timeoutMs = 120000) {
  const r = await cdp.send('Runtime.evaluate', {
    expression, awaitPromise: true, returnByValue: true, userGesture: true,
  }, timeoutMs);
  if (r && r.exceptionDetails) {
    const d = r.exceptionDetails;
    const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || JSON.stringify(d);
    const frames = (d.stackTrace && d.stackTrace.callFrames || [])
      .map((f) => `${f.functionName || '?'}@${f.lineNumber + 1}:${f.columnNumber + 1}`).join(' <- ');
    throw new Error(`Page evaluate failed: ${String(text).slice(0, 900)}${frames ? ` [${frames}]` : ''}`);
  }
  if (r && r.result && r.result.subtype === 'error') {
    throw new Error(`Page evaluate error: ${r.result.description || r.result.value || 'unknown'}`);
  }
  return r && r.result ? r.result.value : undefined;
}

async function launchBrowser(headless) {
  const browserPath = findBrowser();
  const chromeTmpRoot = path.resolve(__dirname, '..', 'tmp', 'chrome-profiles');
  fs.mkdirSync(chromeTmpRoot, { recursive: true });
  const userDataDir = fs.mkdtempSync(path.join(chromeTmpRoot, 'hk-qa-chrome-'));
  const errLog = path.join(userDataDir, 'chrome-stderr.log');
  const args = [
    '--remote-debugging-port=0',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-component-update',
    '--disable-background-networking',
    '--disable-sync',
    '--no-service-autorun',
    '--disable-background-mode',
    '--enable-gpu',
    '--ignore-gpu-blocklist',
    '--enable-webgl',
    '--use-angle=d3d11',
    '--disable-software-rasterizer',
    '--disable-breakpad',
    '--disable-crash-reporter',
    '--disable-features=Crashpad',
    `--window-size=${VIEWPORT.width},${VIEWPORT.height}`,
    '--remote-allow-origins=*',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    '--hide-scrollbars',
  ];
  if (headless) args.unshift('--headless=new');
  if (/swiftshader/i.test(args.join(' '))) throw new Error('Refusing to launch with software SwiftShader flags');
  args.push('about:blank');

  const errFd = fs.openSync(errLog, 'w');
  let child;
  try {
    child = spawn(browserPath, args, { stdio: ['ignore', 'ignore', errFd], windowsHide: !!headless, detached: false });
  } finally {
    try { fs.closeSync(errFd); } catch (_e) {}
  }
  const browser = { browserPath, userDataDir, errLog, child, headless, cdp: null, __cleaned: false };
  activeBrowsers.add(browser);
  child.on('error', () => {});

  let port = null;
  for (let i = 0; i < 200; i++) {
    await sleep(150);
    if (child.exitCode !== null) break;
    const f = path.join(userDataDir, 'DevToolsActivePort');
    if (fs.existsSync(f)) {
      const lines = fs.readFileSync(f, 'utf8').trim().split(/\r?\n/);
      if (lines[0] && Number(lines[0]) > 0) { port = Number(lines[0]); break; }
    }
  }
  if (!port) {
    let tail = '';
    try { tail = fs.readFileSync(errLog, 'utf8').slice(-1600); } catch (_e) {}
    cleanupBrowser(browser);
    throw new Error(`Chrome failed to start (exit=${child.exitCode}). ${tail.replace(/\s+/g, ' ').slice(0, 700)}`);
  }
  let page = null;
  for (let i = 0; i < 80; i++) {
    try {
      const list = await new Promise((resolve, reject) => {
        const req = http.get(`http://127.0.0.1:${port}/json/list`, { timeout: 5000 }, (res) => {
          let body = '';
          res.on('data', (c) => { body += c; });
          res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
        });
        req.on('error', reject);
      });
      page = (list || []).find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) break;
    } catch (_e) {}
    await sleep(150);
  }
  if (!page) {
    cleanupBrowser(browser);
    throw new Error('Chrome started but no debuggable page target was exposed');
  }
  browser.cdp = new CDPClient(page.webSocketDebuggerUrl);
  await browser.cdp.connect();
  browser.port = port;
  log(`Launched ${path.basename(browserPath)} pid=${child.pid} headless=${headless} port=${port}`);
  return browser;
}

async function waitForReady(cdp, expectedZone) {
  for (let i = 0; i < 240; i++) {
    try {
      const st = await evaluate(cdp, `(() => {
        const frames = window.__HIKARI_FRAME_ID || 0;
        const running = !!(window.HKRenderLoop && typeof window.HKRenderLoop.isRunning === 'function' && window.HKRenderLoop.isRunning());
        return {
          frames, running,
          zone: window.__HIKARI_SPLIT_TARGET_ZONE || window.HIKARI_SINGLE_ZONE || null,
          ready: document.readyState,
          hasScene: typeof scene !== 'undefined' || !!(window.scene),
        };
      })()`, 15000);
      if (st && st.frames >= 20 && st.running && (!expectedZone || st.zone === expectedZone)) return st;
    } catch (_e) {}
    await sleep(150);
  }
  throw new Error(`Page not ready within timeout (expectedZone=${expectedZone})`);
}

async function probeGpu(cdp) {
  const info = await evaluate(cdp, `(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false, error: 'no WebGL context' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      let samplesRGBA16F = [];
      try {
        const gl2 = c.getContext('webgl2');
        if (gl2 && gl2.RGBA16F != null) {
          samplesRGBA16F = Array.from(gl2.getInternalformatParameter(gl2.RENDERBUFFER, gl2.RGBA16F, gl2.SAMPLES) || []);
        }
      } catch (_e) {}
      return {
        ok: true,
        vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        webgl2: !!(c.getContext('webgl2')),
        samplesRGBA16F,
        extColorBufFloat: !!(gl.getExtension('EXT_color_buffer_float')),
        extColorBufHalfFloat: !!(gl.getExtension('EXT_color_buffer_half_float')),
      };
    } catch (e) { return { ok: false, error: String(e && e.message || e) }; }
  })()`);
  return info;
}

function isSoftware(rendererStr) {
  return /swiftshader|llvmpipe|softpipe|software|basic render driver|microsoft basic/i.test(String(rendererStr || ''));
}

async function forceWeatherMode(cdp, mode) {
  const m = mode || 'clear';
  await evaluate(cdp, `(() => {
    const mode = ${JSON.stringify(m)};
    try { if (window.WeatherSystem && typeof window.WeatherSystem.setWeather === 'function') window.WeatherSystem.setWeather(mode); } catch (_e) {}
    const ws = window.WorldState;
    if (ws) {
      ws._forcedMode = mode === 'clear' ? null : mode;
      ws._weatherMode = mode;
      if (mode === 'rain') {
        ws.rainLevel = 0.85; ws.wetness = 0.90; ws.puddleDepth = 0.85;
        ws.snowLevel = 0; ws.snowDepth = 0; ws.iceThickness = 0; ws.windStrength = 0.55; ws.stormFlash = 0;
      } else {
        ws.rainLevel = 0; ws.wetness = 0; ws.puddleDepth = 0;
        ws.snowLevel = 0; ws.snowDepth = 0; ws.iceThickness = 0; ws.windStrength = 0.15; ws.stormFlash = 0;
      }
    }
    const wu = window.HKWeatherUniforms;
    if (wu) {
      if (wu.uRainLevel) wu.uRainLevel.value = mode === 'rain' ? 0.85 : 0.0;
      if (wu.uWetness) wu.uWetness.value = mode === 'rain' ? 0.90 : 0.0;
      if (wu.uSnowCover) wu.uSnowCover.value = 0.0;
    }
    return true;
  })()`);
}

async function forceClearWeather(cdp) {
  return forceWeatherMode(cdp, 'clear');
}

async function setCameraRig(cdp, rig) {
  return evaluate(cdp, `(() => {
    const oc = window.HKOverviewCamera;
    const cam = (oc && oc.camera) || window.camera;
    const ctrls = (oc && oc.controls) || window.controls;
    if (!cam) return { ok: false, err: 'no camera' };
    const r = ${JSON.stringify(rig)};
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
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
    return { ok: true, pos: cam.position.toArray(), zoom: cam.zoom };
  })()`);
}

async function setTierMode(cdp, tier, wantBloom) {
  const res = await evaluate(cdp, `(() => {
    try { localStorage.removeItem('hk_bloom_enabled'); } catch (_e) {}
    if (window.HKQuality && typeof window.HKQuality.setTier === 'function') window.HKQuality.setTier(${JSON.stringify(tier)});
    const pb = window.HKPostBloom;
    if (pb && typeof pb.syncQualityTier === 'function') pb.syncQualityTier(${JSON.stringify(tier)});
    if (pb && typeof pb.setEnabled === 'function') {
      const cur = !!pb.isEnabled();
      if (cur !== ${wantBloom ? 'true' : 'false'}) pb.setEnabled(${wantBloom ? 'true' : 'false'}, true);
    }
    return {
      tier: window.HKQuality ? window.HKQuality.getTier() : null,
      bloom: pb && typeof pb.isEnabled === 'function' ? !!pb.isEnabled() : null,
    };
  })()`);
  if (res.tier !== tier || (typeof res.bloom === 'boolean' && res.bloom !== !!wantBloom)) {
    throw new Error(`Tier/bloom mismatch: wanted tier=${tier} bloom=${wantBloom}, got ${JSON.stringify(res)}`);
  }
  return res;
}

async function setExactHour(cdp, targetHour) {
  const res = await evaluate(cdp, `(() => {
    try {
      const TS = window.TimeSystem || (window.Hikarizaka && window.Hikarizaka.TimeSystem);
      if (!TS || typeof TS.tick !== 'function') return { ok: false, error: 'TimeSystem.tick missing' };
      try { TS.setTimeScale(0); } catch (_e) {}
      let guard = 0;
      while (guard++ < 6000) {
        const h = TS.getHour();
        const d = (((${targetHour} - h) % 24) + 24) % 24;
        if (d <= 0.0004) break;
        if (d > 0.004) {
          const scale = Math.min(60, Math.max(1, Math.floor(d / 0.004)));
          TS.setTimeScale(scale);
          TS.tick(0.05);
        } else {
          TS.setTimeScale(1);
          TS.tick(Math.min(0.05, Math.max(0.001, d / 0.08)));
        }
      }
      TS.setTimeScale(0);
      // Tiny residual (<= 0.0004h) -> keep internal clock; apply lighting for current hour.
      if (typeof TS.applyContinuousLighting === 'function') TS.applyContinuousLighting(TS.getHour());
      return { ok: true, hour: TS.getHour(), tickCount: guard };
    } catch (e) {
      return { ok: false, error: String(e && e.stack ? e.stack : e) };
    }
  })()`, 120000);
  if (!res || !res.ok) throw new Error(`setExactHour failed: ${JSON.stringify(res)}`);
  log(`    clock driven @ hour=${res.hour} (ticks=${res.tickCount})`);
  return { requested: targetHour, hour: Math.round(res.hour * 1000) / 1000 };
}

async function waitFrames(cdp, label) {
  // Let the render loop draw fresh frames and finish any first-frame shader compilation.
  log(`    wait 8 frames (${label})`);
  const r = await evaluate(cdp, `new Promise((resolve) => {
    let n = 0;
    const start = performance.now();
    const step = () => {
      n++;
      if (n >= 8 || performance.now() - start > 60000) resolve({ frames: n, ms: Math.round(performance.now() - start) });
      else requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  })`, 180000);
  log(`    frames settled: ${JSON.stringify(r)}`);
  await sleep(450);
}

async function hideChromeUi(cdp) {
  await evaluate(cdp, `(() => {
    for (const id of ['mainHudAside', 'colliderLegend', 'hkToast', 'codexDrawer', 'hkBootVeil']) {
      const el = document.getElementById(id);
      if (el) { el.style.display = 'none'; el.style.visibility = 'hidden'; }
    }
    return true;
  })()`);
}

async function captureScreenshot(cdp, outPath) {
  const res = await cdp.send('Page.captureScreenshot', { format: 'png', fromSurface: true, captureBeyondViewport: false }, 60000);
  if (!res || !res.data) throw new Error('Page.captureScreenshot returned no data');
  fs.writeFileSync(outPath, Buffer.from(res.data, 'base64'));
  const size = fs.statSync(outPath).size;
  if (size < 5000) throw new Error(`Screenshot suspiciously small (${size} bytes): ${outPath}`);
  return size;
}

function collectWindowErrors(cdp) {
  return evaluate(cdp, `(() => ({
    shader: Array.isArray(window.__HK_SHADER_ERRORS) ? window.__HK_SHADER_ERRORS.slice(0, 20) : [],
    loop: Array.isArray(window.__HK_LOOP_ERRORS) ? window.__HK_LOOP_ERRORS.slice(0, 20) : [],
    bloom: window.HKPostBloom ? window.HKPostBloom.getConfig() : null,
    ibl: window.HKSkyIBL && typeof window.HKSkyIBL.getState === 'function' ? window.HKSkyIBL.getState() : null,
    shelter: window.HKShelterMap && typeof window.HKShelterMap.getStats === 'function' ? window.HKShelterMap.getStats() : null,
    weatherFx: window.HKWeatherFX && typeof window.HKWeatherFX.getStats === 'function' ? window.HKWeatherFX.getStats() : null,
    zone: window.__HIKARI_SPLIT_TARGET_ZONE || null,
    frames: window.__HIKARI_FRAME_ID || 0,
  }))()`);
}

async function main() {
  const health = await httpStatus(BASE_URL + '/');
  if (!health.ok) {
    throw new Error(`Local dev server not reachable at ${BASE_URL}/ (${health.status}). Start it first; this script never starts a server.`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const browser = await launchBrowser(true);
  const cdp = browser.cdp;
  const consoleErrors = [];
  let collecting = true;

  cdp.on((method, params) => {
    if (!collecting) return;
    if (method === 'Runtime.consoleAPICalled' && params.type === 'error') {
      const text = (params.args || []).map((a) => (a.value !== undefined ? String(a.value) : (a.description || ''))).join(' ').slice(0, 600);
      consoleErrors.push(`console.error: ${text}`);
    } else if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails || {};
      const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception';
      consoleErrors.push(`uncaught: ${String(text).slice(0, 600)}`);
    } else if (method === 'Log.entryAdded') {
      const e = params.entry || {};
      if (e.level === 'error' && !/favicon\.ico/i.test(String(e.url || '') + String(e.text || ''))) {
        consoleErrors.push(`log.error: ${String(e.text || '').slice(0, 500)} (${e.url || ''})`);
      }
    }
  });

  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: 1, mobile: false,
  });

  const results = [];
  const windowErrorsAll = [];
  try {
    for (const zone of ZONES) {
      const url = `${BASE_URL}/?zones=${encodeURIComponent(zone.id)}`;
      log(`=== ${zone.label} (${zone.id}) ===`);
      let ready = null;
      let gpuLogged = false;
      for (let attempt = 1; attempt <= 3; attempt++) {
        consoleErrors.length = 0;
        await cdp.send('Page.navigate', { url }, 30000);
        await sleep(700);
        const gpu = await probeGpu(cdp);
        if (!gpu || !gpu.ok) throw new Error(`WebGL unavailable: ${JSON.stringify(gpu)}`);
        if (isSoftware(gpu.renderer)) {
          throw new Error(`Refusing software renderer (${gpu.renderer}); real hardware GPU is required.`);
        }
        if (!gpuLogged) {
          log(`GPU: ${gpu.vendor || '?'} | ${gpu.renderer} | WebGL2=${!!gpu.webgl2} | RGBA16F MSAA=${JSON.stringify(gpu.samplesRGBA16F)} | colorFloat=${gpu.extColorBufFloat} halfFloat=${gpu.extColorBufHalfFloat}`);
          gpuLogged = true;
        }
        ready = await waitForReady(cdp, zone.id);
        await sleep(350);
        const transient = consoleErrors.some((e) => /ERR_CONNECTION_REFUSED|ERR_CONNECTION_RESET|ERR_EMPTY_RESPONSE|ERR_NETWORK_CHANGED/.test(e));
        if (!transient) break;
        if (attempt === 3) throw new Error(`Persistent page-load network errors for ${zone.id}: ${consoleErrors.slice(0, 3).join(' | ')}`);
        log(`Transient network error on load (attempt ${attempt}); retrying ${zone.id}...`);
        await sleep(1200);
        ready = null;
      }
      if (!ready) throw new Error(`Zone ${zone.id} failed to become ready`);
      log(`Ready: zone=${ready.zone} frames=${ready.frames}`);
      await forceClearWeather(cdp);
      await hideChromeUi(cdp);
      // Ensure medium/default start for this page.
      const baseTier = await setTierMode(cdp, 'medium', false);
      log(`Initial tier=${baseTier.tier} bloom=${baseTier.bloom}`);

      for (const shot of SHOTS) {
        const fileName = `${zone.prefix}_${shot.key}.png`;
        const outPath = path.join(OUT_DIR, fileName);
        const wMode = shot.weather || 'clear';
        await forceWeatherMode(cdp, wMode);
        // Drive the clock BEFORE switching tiers: the synchronous TimeSystem.tick loop stays
        // responsive while the previous (medium) tier is active, then the tier switch's costly
        // first-frame shader compile is absorbed by the long-timeout frame wait below.
        log(`  shot ${shot.key}: driving clock -> ${shot.hour} weather=${wMode}`);
        const clock = await setExactHour(cdp, shot.hour);
        log(`  shot ${shot.key}: setting tier=${shot.tier} bloom=${!!shot.bloom}`);
        await setTierMode(cdp, shot.tier, !!shot.bloom);
        await forceWeatherMode(cdp, wMode);
        await waitFrames(cdp, shot.key);
        await hideChromeUi(cdp);
        // Re-assert weather after settle frames so wetness/rainLevel match target mode cleanly.
        await forceWeatherMode(cdp, wMode);
        await waitFrames(cdp, shot.key + '_wx');
        const bytes = await captureScreenshot(cdp, outPath);
        const wErr = await collectWindowErrors(cdp);
        const rec = {
          zone: zone.id,
          shot: shot.key,
          file: path.relative(ROOT, outPath).replace(/\\/g, '/'),
          hour: clock.hour,
          weather: wMode,
          tier: wErr.bloom ? wErr.bloom.tier : shot.tier,
          bloom: wErr.bloom ? wErr.bloom.enabled : null,
          ibl: wErr.ibl ? wErr.ibl.active : null,
          shelter: wErr.shelter || null,
          weatherFx: wErr.weatherFx || null,
          bytes,
          frames: wErr.frames,
        };
        results.push(rec);
        if (wErr.shader.length || wErr.loop.length) {
          windowErrorsAll.push({ zone: zone.id, shot: shot.key, shader: wErr.shader, loop: wErr.loop });
        }
        log(`  [SHOT] ${rec.file} hour=${rec.hour} weather=${wMode} tier=${rec.tier} shelter=${JSON.stringify(rec.shelter)} wxFx=${JSON.stringify(rec.weatherFx)} ${bytes}B`);
      }
      if (WANT_CLOSEUPS && zone.id === '01_core_street') {
        for (const cu of DEVIL_CLOSEUPS_Z01) {
          const fileName = `${zone.prefix}_${cu.key}.png`;
          const outPath = path.join(OUT_DIR, fileName);
          await forceWeatherMode(cdp, cu.weather || 'clear');
          log(`  closeup ${cu.key}: clock -> ${cu.hour}, weather=${cu.weather || 'clear'}`);
          const clock = await setExactHour(cdp, cu.hour);
          await setTierMode(cdp, cu.tier || 'medium', !!cu.bloom);
          await setCameraRig(cdp, cu);
          await forceWeatherMode(cdp, cu.weather || 'clear');
          await waitFrames(cdp, cu.key);
          await hideChromeUi(cdp);
          const bytes = await captureScreenshot(cdp, outPath);
          const wErr = await collectWindowErrors(cdp);
          const rec = {
            zone: zone.id,
            shot: cu.key,
            file: path.relative(ROOT, outPath).replace(/\\/g, '/'),
            hour: clock.hour,
            weather: cu.weather || 'clear',
            tier: wErr.bloom ? wErr.bloom.tier : (cu.tier || 'medium'),
            bloom: wErr.bloom ? wErr.bloom.enabled : null,
            bytes,
            frames: wErr.frames,
          };
          results.push(rec);
          if (wErr.shader.length || wErr.loop.length) {
            windowErrorsAll.push({ zone: zone.id, shot: cu.key, shader: wErr.shader, loop: wErr.loop });
          }
          log(`  [CLOSEUP] ${rec.file} hour=${rec.hour} weather=${rec.weather} ${bytes}B`);
        }
      }
      if (consoleErrors.length) {
        windowErrorsAll.push({ zone: zone.id, console: consoleErrors.slice(0, 20) });
      }
    }
  } finally {
    try { await cdp.send('Browser.close', {}, 3000); } catch (_e) {}
    cleanupBrowser(browser);
  }

  const summary = {
    baseUrl: BASE_URL,
    viewport: VIEWPORT,
    outDir: path.relative(ROOT, OUT_DIR).replace(/\\/g, '/'),
    shots: results,
    errors: windowErrorsAll,
  };
  fs.writeFileSync(path.join(OUT_DIR, 'capture_report.json'), JSON.stringify(summary, null, 2), 'utf8');
  console.log(JSON.stringify(summary, null, 2));
  if (windowErrorsAll.length) {
    console.error(`[qa] FAIL: ${windowErrorsAll.length} error bucket(s) collected (console/shader/loop).`);
    process.exitCode = 1;
  } else {
    console.log(`[qa] PASS: ${results.length} screenshots captured with 0 console/shader/loop errors.`);
  }
}

main().catch((err) => {
  for (const b of [...activeBrowsers]) cleanupBrowser(b);
  console.error('[qa] FATAL:', err && err.stack ? err.stack : err);
  process.exit(1);
});
