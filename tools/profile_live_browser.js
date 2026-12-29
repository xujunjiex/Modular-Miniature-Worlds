#!/usr/bin/env node
/**
 * tools/profile_live_browser.js — Real hardware-GPU live browser profiler for the
 * running Hikarizaka dev server (default http://127.0.0.1:8766/).
 *
 * What it does (no source files are modified):
 *   - launches a real local Chrome/Edge with a fresh --user-data-dir under os.tmpdir()
 *   - requires hardware WebGL (prints UNMASKED_RENDERER_WEBGL and aborts on SwiftShader)
 *   - profiles full city + requested single zones using the live server
 *   - measures 60 frames per baseline/tier (low/medium/high via real [data-quality] clicks),
 *     bracketed by medium control samples to cancel host/clock drift
 *   - runs non-destructive 40-frame A/B tests, each bracketed by pre/post 20-frame controls,
 *     and restores every state change (restore verified via getState)
 *   - instruments the frame loop (subsystems, per-animator, per-updater, per-draw-call,
 *     shadow-map renders, shadowMap.needsUpdate caller stacks, gl.finish GPU drain)
 *   - kills the Chrome process tree and removes the temporary profile in all exit paths
 *
 * Usage:
 *   node tools/profile_live_browser.js > profile.json
 * Optional (debug only):
 *   HK_PROFILE_ONLY=full,01_core_street  HK_PROFILE_BASE=http://127.0.0.1:8766
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const http = require('http');
const { spawn, spawnSync } = require('child_process');

const BASE_URL = (process.env.HK_PROFILE_BASE || 'http://127.0.0.1:8766').replace(/\/+$/, '');
const VIEWPORT = { width: 1600, height: 1000, dpr: 1 };
const FRAME_COUNTS = {
  baseline: intEnv('HK_PROFILE_BASELINE_FRAMES', 60),
  tier: intEnv('HK_PROFILE_TIER_FRAMES', 60),
  ab: intEnv('HK_PROFILE_AB_FRAMES', 40),
  detail: intEnv('HK_PROFILE_DETAIL_FRAMES', 12),
  control: intEnv('HK_PROFILE_CONTROL_FRAMES', 20),
};
const ONLY = process.env.HK_PROFILE_ONLY ? String(process.env.HK_PROFILE_ONLY).split(',').map((s) => s.trim()).filter(Boolean) : null;
const SKIP_AB = process.env.HK_PROFILE_SKIP_AB === '1';
const SCENARIOS = [
  { id: 'full', label: '全城主场景', path: '/', zone: null },
  { id: '01_core_street', label: '01 核心街区单区', path: '/?zones=01_core_street', zone: '01_core_street' },
  { id: '06_north_river_east_wetland', label: '06 北岸河东湿地单区', path: '/?zones=06_north_river_east_wetland', zone: '06_north_river_east_wetland' },
  { id: '07_east_school', label: '07 东侧校园单区', path: '/?zones=07_east_school', zone: '07_east_school' },
].filter((s) => !ONLY || ONLY.includes(s.id));

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const r2 = (v) => Math.round(v * 100) / 100;
const r3 = (v) => Math.round(v * 1000) / 1000;
const log = (...args) => console.error('[profile]', ...args);

function intEnv(name, fallback) {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && v >= 1 ? Math.floor(v) : fallback;
}

function findBrowser() {
  const envPath = process.env.HK_PROFILE_CHROME;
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
  if (process.platform !== 'win32') {
    for (const name of ['google-chrome', 'chromium', 'chromium-browser', 'microsoft-edge']) {
      const r = spawnSync('which', [name], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      if (r.status === 0 && r.stdout && r.stdout.trim()) return r.stdout.trim();
    }
  }
  throw new Error('Chrome/Edge not found. Set HK_PROFILE_CHROME to the browser executable.');
}

function httpJson(url, method = 'GET') {
  return new Promise((resolve, reject) => {
    const req = http.request(url, { method, timeout: 10000 }, (res) => {
      let body = '';
      res.on('data', (c) => { body += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(body)); } catch (e) { reject(new Error(`bad JSON from ${url}: ${body.slice(0, 160)}`)); }
      });
    });
    req.on('timeout', () => { req.destroy(new Error(`timeout ${url}`)); });
    req.on('error', reject);
    req.end();
  });
}

const activeBrowsers = new Set();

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

function syncSleep(ms) {
  try { Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms); } catch (_e) {}
}

function cleanupBrowser(b) {
  if (!b || b.__cleaned) return !!(b && b.userDataDirRemoved);
  b.__cleaned = true;
  activeBrowsers.delete(b);
  try { if (b.cdp) b.cdp.close(); } catch (_e) {}
  try { if (b.child && b.child.exitCode === null) b.child.kill(); } catch (_e) {}
  killTree(b.child && b.child.pid);
  // Wait for the browser process tree to release its profile locks, then remove the temp profile.
  const waitUntil = Date.now() + 4000;
  while (Date.now() < waitUntil && b.child && b.child.exitCode === null) syncSleep(50);
  let removed = false;
  let lastErr = null;
  if (b.userDataDir) {
    for (let attempt = 0; attempt < 16; attempt++) {
      try {
        if (fs.existsSync(b.userDataDir)) fs.rmSync(b.userDataDir, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
        removed = !fs.existsSync(b.userDataDir);
        if (removed) break;
      } catch (e) { lastErr = e; }
      syncSleep(200);
    }
    if (!removed) log(`temp profile cleanup warning: ${lastErr ? lastErr.message : 'directory still present'} (${b.userDataDir})`);
  }
  b.userDataDirRemoved = removed;
  return removed;
}

for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    for (const b of [...activeBrowsers]) cleanupBrowser(b);
    process.exit(sig === 'SIGINT' ? 130 : 143);
  });
}
process.on('exit', () => { for (const b of [...activeBrowsers]) cleanupBrowser(b); });

async function launchBrowser(headless) {
  const browserPath = findBrowser();
  const chromeTmpRoot = path.resolve(__dirname, '..', 'tmp', 'chrome-profiles');
  fs.mkdirSync(chromeTmpRoot, { recursive: true });
  const userDataDir = fs.mkdtempSync(path.join(chromeTmpRoot, 'hk-profile-chrome-'));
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
  ];
  if (headless) args.unshift('--headless=new');
  if (/swiftshader/i.test(args.join(' '))) throw new Error('Refusing to launch with software SwiftShader flags');
  args.push('about:blank');

  const errFd = fs.openSync(errLog, 'w');
  let child;
  try {
    child = spawn(browserPath, args, {
      stdio: ['ignore', 'ignore', errFd],
      windowsHide: !!headless,
      detached: false,
    });
  } finally {
    try { fs.closeSync(errFd); } catch (_e) {}
  }
  const browser = { browserPath, userDataDir, errLog, child, headless, cdp: null, args: args.slice(0, -1), __cleaned: false };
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
      const list = await httpJson(`http://127.0.0.1:${port}/json/list`);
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
  log(`Launched ${path.basename(browserPath)} pid=${child.pid} headless=${headless} port=${port} user-data-dir=${userDataDir}`);
  return browser;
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
      ws.addEventListener('open', () => {
        if (settled) return;
        settled = true;
        resolve();
      });
      ws.addEventListener('error', (ev) => {
        if (settled) return;
        settled = true;
        reject(new Error(`CDP websocket error: ${ev && ev.message ? ev.message : 'unknown'}`));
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
  on(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }
  send(method, params = {}, timeoutMs = 180000) {
    if (this.closed || !this.ws) return Promise.reject(new Error('CDP socket not open'));
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`CDP ${method} timeout after ${timeoutMs}ms`));
        }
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

async function evaluate(cdp, expression, timeoutMs = 180000) {
  const r = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    userGesture: true,
  }, timeoutMs);
  if (r && r.exceptionDetails) {
    const d = r.exceptionDetails;
    const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || JSON.stringify(d);
    throw new Error(`Page evaluate failed: ${String(text).slice(0, 900)}`);
  }
  if (r && r.result && r.result.subtype === 'error') {
    throw new Error(`Page evaluate error: ${r.result.description || r.result.value || 'unknown'}`);
  }
  return r && r.result ? r.result.value : undefined;
}

function isSoftwareRenderer(rendererStr) {
  return /swiftshader|llvmpipe|softpipe|software|basic render driver|microsoft basic/i.test(String(rendererStr || ''));
}

async function probeGpu(cdp) {
  return await evaluate(cdp, `(() => {
    try {
      const c = document.createElement('canvas');
      const gl = c.getContext('webgl2') || c.getContext('webgl');
      if (!gl) return { ok: false, error: 'no WebGL context' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      return {
        ok: true,
        vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
        renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
        version: gl.getParameter(gl.VERSION),
      };
    } catch (e) { return { ok: false, error: String(e) }; }
  })()`);
}

// ---------------------------------------------------------------------------
// Page-side instrumentation (runs only in the temporary browser tab; no repo edits)
// ---------------------------------------------------------------------------
function pageBootstrap() {
  'use strict';
  if (window.__HKPROF && window.__HKPROF.__installed) return { installed: true, already: true };
  const T = (window.DioramaThree && window.DioramaThree.THREE) || window.THREE;
  if (!T) throw new Error('THREE is not available');
  const gl = renderer.getContext();
  const HKRT = window.HKRuntime || {};
  const WS = window.HKLightingFX;

  const P = {
    __installed: true,
    stats: {},
    counters: { renderCalls: 0, outerRenderCalls: 0, shadowMapRenders: 0, rbdCalls: 0 },
    shadow: { trueSets: 0, falseSets: 0, callers: {} },
    finish: { enabled: false, ms: 0, n: 0 },
    rbdDetail: false,
    rbdMs: 0,
    rbdByCam: {},
    rbdByMat: {},
    rbdByProp: {},
    rbdByObj: {},
    _objMeta: new WeakMap(),
  };

  function addStat(label, ms) {
    let e = P.stats[label];
    if (!e) e = P.stats[label] = { ms: 0, n: 0 };
    e.ms += ms; e.n++;
  }

  function wrapMethod(obj, key, label) {
    if (!obj || typeof obj[key] !== 'function') return null;
    const orig = obj[key];
    const wrapped = function () {
      const t0 = performance.now();
      try { return orig.apply(this, arguments); }
      finally { addStat(label, performance.now() - t0); }
    };
    wrapped.__hkOrig = orig;
    obj[key] = wrapped;
    return { orig, wrapped };
  }

  function triOf(o) {
    if (!o || !o.geometry || !(o.isMesh || o.isInstancedMesh || o.isSkinnedMesh)) return 0;
    const g = o.geometry;
    let t = g.index ? g.index.count / 3 : (g.attributes && g.attributes.position ? g.attributes.position.count / 3 : 0);
    if (o.isInstancedMesh) t *= (o.count || 1);
    return Math.max(0, Math.round(t));
  }

  const objOwnerCache = new Map();
  function ownerOf(obj) {
    if (!obj) return { ps: '(none)', zone: '(none)' };
    const key = obj.uuid || obj.id;
    let hit = key ? objOwnerCache.get(key) : null;
    if (hit) return hit;
    let ps = '', zone = '', cur = obj;
    while (cur) {
      const ud = cur.userData || {};
      if (!ps && ud.propSource) ps = String(ud.propSource);
      if (!zone && ud.__hikariZoneId) zone = String(ud.__hikariZoneId);
      if (ps && zone) break;
      cur = cur.parent;
    }
    hit = { ps: ps || '(none)', zone: zone || '(none)' };
    if (key) objOwnerCache.set(key, hit);
    return hit;
  }

  function isShown(obj) {
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return false;
      cur = cur.parent;
    }
    return true;
  }

  // ---- shadowMap.needsUpdate setter spy (captures exact JS caller stacks) ----
  const sm = renderer.shadowMap;
  if (sm) {
    const desc = Object.getOwnPropertyDescriptor(sm, 'needsUpdate');
    let current = !!sm.needsUpdate;
    if (desc && desc.configurable) {
      Object.defineProperty(sm, 'needsUpdate', {
        configurable: true,
        enumerable: true,
        get() { return current; },
        set(v) {
          const b = !!v;
          if (b) {
            P.shadow.trueSets++;
            try {
              const stack = String((new Error()).stack || '').split('\n').slice(1)
                .map((s) => s.trim())
                .filter((s) => s && !/hkprof-install/.test(s));
              const key = stack.slice(0, 4).join(' <- ').slice(0, 520) || '(no stack)';
              P.shadow.callers[key] = (P.shadow.callers[key] || 0) + 1;
            } catch (_e) {}
          } else {
            P.shadow.falseSets++;
          }
          current = b;
        },
      });
    }
  }

  // ---- renderer.render / renderBufferDirect / shadowMap.render ----
  const origRender = renderer.render.bind(renderer);
  const renderWrapper = function () {
    P.counters.renderCalls++;
    const t0 = performance.now();
    try { return origRender.apply(renderer, arguments); }
    finally { addStat('renderer.render', performance.now() - t0); }
  };
  renderer.render = renderWrapper;
  P._renderWrapper = renderWrapper;

  if (sm && typeof sm.render === 'function') {
    const origShadowRender = sm.render;
    sm.render = function () {
      P.counters.shadowMapRenders++;
      const t0 = performance.now();
      try { return origShadowRender.apply(this, arguments); }
      finally { addStat('shadowMap.render', performance.now() - t0); }
    };
  }

  const origRBD = renderer.renderBufferDirect;
  if (typeof origRBD === 'function') {
    renderer.renderBufferDirect = function (camArg, sceneArg, geometry, material, object, group) {
      if (!P.rbdDetail) return origRBD.apply(this, arguments);
      const t0 = performance.now();
      try { return origRBD.apply(this, arguments); }
      finally {
        const ms = performance.now() - t0;
        P.counters.rbdCalls++;
        P.rbdMs += ms;
        let isMainCam = false;
        try { isMainCam = (camArg === camera) || (window.__hkBinocularActive && camArg === window.__hkBinoCamera); } catch (_e) {}
        const camKey = isMainCam ? 'main' : ((material && /Depth/i.test(material.type || '')) ? 'shadow' : 'other');
        const camRec = P.rbdByCam[camKey] || (P.rbdByCam[camKey] = { calls: 0, ms: 0, tris: 0 });
        camRec.calls++; camRec.ms += ms;
        const matKey = (material && (material.type || 'material') || 'null') + '|' + (material && material.name ? material.name : '') + (material && (material.transparent ? '|transparent' : '|opaque')) + (material && material.isShaderMaterial ? '|shader' : '');
        const matRec = P.rbdByMat[matKey] || (P.rbdByMat[matKey] = { calls: 0, ms: 0, tris: 0 });
        matRec.calls++; matRec.ms += ms;
        const owner = ownerOf(object);
        const propRec = P.rbdByProp[owner.ps] || (P.rbdByProp[owner.ps] = { calls: 0, ms: 0, tris: 0 });
        propRec.calls++; propRec.ms += ms;
        let objRec = null;
        if (object && object.uuid) {
          objRec = P.rbdByObj[object.uuid] || (P.rbdByObj[object.uuid] = {
            calls: 0, ms: 0, tris: 0,
            name: object.name || (object.type || '') + '@' + (object.id || ''),
            type: object.type || '', ps: owner.ps, zone: owner.zone,
          });
          objRec.calls++; objRec.ms += ms;
        }
        if (!objRec) {
          P.rbdByObj['__noid_' + (P.counters.rbdCalls)] = {
            calls: 1, ms, tris: 0, name: '(no uuid)', type: object && object.type || '', ps: owner.ps, zone: owner.zone,
          };
        }
        // Triangles per draw call are counted once for the current geometry; keep it lightweight.
        if (object && object.uuid && object.userData && object.userData.__hkProfTris == null) {
          object.userData.__hkProfTris = triOf(object);
        }
        const tris = object && object.userData && object.userData.__hkProfTris != null ? object.userData.__hkProfTris : 0;
        matRec.tris += tris; propRec.tris += tris; camRec.tris += tris;
        if (object && object.uuid && P.rbdByObj[object.uuid]) P.rbdByObj[object.uuid].tris += tris;
      }
    };
  }

  // ---- outer render + gl.finish ----
  if (WS && typeof WS.renderWithDepthTruncation === 'function') {
    const origOuter = WS.renderWithDepthTruncation;
    WS.renderWithDepthTruncation = function () {
      P.counters.outerRenderCalls++;
      const t0 = performance.now();
      try { return origOuter.apply(this, arguments); }
      finally {
        const ms = performance.now() - t0;
        addStat('outerRender', ms);
        if (P.finish.enabled) {
          try {
            const t1 = performance.now();
            gl.finish();
            P.finish.ms += performance.now() - t1;
            P.finish.n++;
          } catch (_e) {}
        }
      }
    };
  }

  // ---- environment / lifecycle / subsystem wrappers ----
  const TS = window.TimeSystem;
  const WSys = window.WeatherSystem;
  if (TS) wrapMethod(TS, 'tick', 'TimeSystem.tick');
  if (WSys) wrapMethod(WSys, 'tick', 'WeatherSystem.tick');
  if (HKRT.envDirector) {
    wrapMethod(HKRT.envDirector, 'publishFrame', 'envDirector.publishFrame');
    wrapMethod(HKRT.envDirector, 'applyTimeLighting', 'envDirector.applyTimeLighting');
    wrapMethod(HKRT.envDirector, 'syncShadowToCamera', 'envDirector.syncShadowToCamera');
  }
  const kernel = HKRT.timeLightingKernel || window.HKTimeLightingKernel;
  if (kernel) wrapMethod(kernel, 'fitShadowFrustum', 'fitShadowFrustum');
  if (window.HKTimeLightingKernel && window.HKTimeLightingKernel !== kernel) wrapMethod(window.HKTimeLightingKernel, 'fitShadowFrustum', 'fitShadowFrustum(global)');
  if (WS) wrapMethod(WS, 'tick', 'HKLightingFX.tick');
  if (window.HKLightBudgetGovernor) wrapMethod(window.HKLightBudgetGovernor, 'tick', 'HKLightBudgetGovernor.tick');
  if (HKRT.overviewCamera) wrapMethod(HKRT.overviewCamera, 'tick', 'overviewCamera.tick');
  if (HKRT.overviewInteract) wrapMethod(HKRT.overviewInteract, 'tick', 'overviewInteract.tick');
  if (HKRT.colliderRegistry) wrapMethod(HKRT.colliderRegistry, 'tick', 'colliderRegistry.tick');
  if (HKRT.buoyancy) wrapMethod(HKRT.buoyancy, 'tick', 'buoyancy.tick');
  if (window.HKModularEdit) wrapMethod(window.HKModularEdit, 'tick', 'HKModularEdit.tick');

  // ---- lifecycle tickUpdaters + per-updater proxies ----
  const updRecs = [];
  const updSlots = [];
  const lc = HKRT.lifecycle;
  if (lc && typeof lc.tickUpdaters === 'function') {
    const origTick = lc.tickUpdaters;
    const wrappedTick = function () {
      const t0 = performance.now();
      try { return origTick.apply(this, arguments); }
      finally { addStat('lifecycle.tickUpdaters', performance.now() - t0); }
    };
    lc.tickUpdaters = wrappedTick;
    P._lifecycleTickWrapped = wrappedTick;
  }
  if (lc && Array.isArray(lc.updaters)) {
    for (let i = 0; i < lc.updaters.length; i++) {
      const root = lc.updaters[i];
      const ud = root && root.userData;
      if (!ud) continue;
      for (const key of ['update', '__streetTick', '__tabletopExtraTick']) {
        const orig = ud[key];
        if (typeof orig !== 'function' || orig.__hkProfWrapped) continue;
        const rec = {
          index: updSlots.length,
          key,
          label: (ud.propSource || root.name || root.type || 'prop') + '#' + i,
          src: String(orig).replace(/\s+/g, ' ').trim().slice(0, 120),
          ms: 0, n: 0,
        };
        const wrapped = function () {
          const t0 = performance.now();
          try { return orig.apply(this, arguments); }
          finally { const dt = performance.now() - t0; rec.ms += dt; rec.n++; }
        };
        wrapped.__hkProfWrapped = true;
        ud[key] = wrapped;
        updRecs.push(rec);
        updSlots.push({ root, key, wrapped, orig, rec });
      }
    }
  }
  P._updRecs = updRecs;
  P._updSlots = updSlots;

  // ---- animators ----
  const animRecs = [];
  const animSlots = [];
  if (typeof animators !== 'undefined' && Array.isArray(animators)) {
    for (let i = 0; i < animators.length; i++) {
      const fn = animators[i];
      if (typeof fn !== 'function' || fn.__hkProfWrapped) continue;
      const rec = {
        index: i,
        src: String(fn).replace(/\s+/g, ' ').trim().slice(0, 120),
        ms: 0, n: 0,
      };
      const wrapped = function () {
        const t0 = performance.now();
        try { return fn.apply(this, arguments); }
        finally { const dt = performance.now() - t0; rec.ms += dt; rec.n++; }
      };
      wrapped.__hkProfWrapped = true;
      animators[i] = wrapped;
      animRecs.push(rec);
      animSlots.push({ index: i, wrapped, orig: fn });
    }
  }
  P._animRecs = animRecs;
  P._animSlots = animSlots;
  P.animatorsLength = animRecs.length;

  // WildlifeV3 keeps its own internal animator array and calls it from one aggregate
  // global animator (core/wildlife/world_adapter.js:589). Instrument those internals too.
  const wildRecs = [];
  try {
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    const wildList = wv3 && Array.isArray(wv3.internalAnimators) ? wv3.internalAnimators : null;
    if (wildList) {
      for (let i = 0; i < wildList.length; i++) {
        const fn = wildList[i];
        if (typeof fn !== 'function' || fn.__hkProfWrapped) continue;
        const rec = {
          index: i,
          src: String(fn).replace(/\s+/g, ' ').trim().slice(0, 120),
          ms: 0, n: 0,
        };
        const wrapped = function () {
          const t0 = performance.now();
          try { return fn.apply(this, arguments); }
          finally { const dt = performance.now() - t0; rec.ms += dt; rec.n++; }
        };
        wrapped.__hkProfWrapped = true;
        wildList[i] = wrapped;
        wildRecs.push(rec);
      }
    }
  } catch (_e) {}
  P._wildRecs = wildRecs;

  // ---- category collection for A/B hide tests ----
  function subtreeStats(node) {
    let meshes = 0, tris = 0;
    if (!node || typeof node.traverse !== 'function') return { meshes, tris };
    node.traverse((o) => {
      if (!isShown(o)) return;
      if (o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isSprite || o.isPoints || o.isLine) {
        meshes++;
        tris += triOf(o);
      }
    });
    return { meshes, tris };
  }
  function topMost(nodes) {
    const set = new Set(nodes.filter(Boolean));
    const out = [];
    for (const n of set) {
      let cur = n.parent, covered = false;
      while (cur) { if (set.has(cur)) { covered = true; break; } cur = cur.parent; }
      if (!covered) out.push(n);
    }
    return out;
  }
  function nodeLabel(n) {
    const ud = n.userData || {};
    return (n.name || n.type || '?') + (ud.propSource ? '[' + ud.propSource + ']' : '');
  }
  function summarizeNodeList(nodes) {
    const stats = { meshCount: 0, triangleCount: 0 };
    for (const n of nodes) {
      const s = subtreeStats(n);
      stats.meshCount += s.meshes;
      stats.triangleCount += s.tris;
    }
    return stats;
  }
  function makeCategory(key, title, nodes) {
    const top = topMost(nodes.filter((n) => n && isShown(n)));
    const s = summarizeNodeList(top);
    return {
      key, title, nodes: top,
      nodeCount: top.length,
      meshCount: s.meshCount,
      triangleCount: s.triangleCount,
      labels: top.slice(0, 12).map(nodeLabel),
    };
  }
  function collectCategories() {
    const cats = {};
    const wildlifeRoots = [];
    scene.traverse((o) => {
      if (!o) return;
      if (o.name === 'HikariWildlifeV3Root' || /^wildlife_v3_root$/i.test(o.name || '') ||
          (o.userData && (o.userData.isWildlifeRoot || o.userData.hkWildlifeRoot)) ||
          (o.userData && o.userData.isWildlife)) {
        wildlifeRoots.push(o);
      }
    });
    if (wildlifeRoots.length === 0 && window.__HIKARI_WILDLIFE_V3__ && window.__HIKARI_WILDLIFE_V3__.wildlifeRoot) {
      wildlifeRoots.push(window.__HIKARI_WILDLIFE_V3__.wildlifeRoot);
    }
    cats.wildlife = makeCategory('wildlife', '野生动物', wildlifeRoots);

    let wildlifeSet = new Set();
    for (const root of cats.wildlife.nodes) {
      if (root && typeof root.traverse === 'function') root.traverse((o) => wildlifeSet.add(o));
    }
    const isInWildlife = (o) => {
      let cur = o;
      while (cur) {
        if (wildlifeSet.has(cur)) return true;
        cur = cur.parent;
      }
      return false;
    };

    const waterNameRe = /water|ripple|culvert|waterfall/i;
    const waterTokenRe = /(^|[_\-])river($|[_\-])|(^|[_\-])pond($|[_\-])/i;
    const excludedWaterNameRe = /screwdriver|egret|koi|fish_pond|dragonfly/i;
    const waterCandidates = [];
    scene.traverse((o) => {
      if (!o || !isShown(o) || isInWildlife(o)) return;
      if (o.isLight || o.isCamera) return;
      const nm = String(o.name || '');
      if (excludedWaterNameRe.test(nm)) return;
      let hit = (waterNameRe.test(nm) || waterTokenRe.test(nm));
      if (!hit) {
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        for (const m of mats) {
          if (!m) continue;
          if ((m.userData && m.userData.spawnRipple) ||
              (m.uniforms && (m.uniforms.uRipples || m.uniforms.uWaterLod || m.uniforms.uWaterDepth)) ||
              /water|ripple/i.test(String(m.name || ''))) { hit = true; break; }
        }
      }
      if (hit) waterCandidates.push(o);
    });
    cats.water = makeCategory('water', '水体', waterCandidates);

    const foliageCandidates = [];
    scene.traverse((o) => {
      if (!o || !isShown(o)) return;
      const ps = o.userData && o.userData.propSource;
      if (typeof ps === 'string' && ps.indexOf('foliage_erosion/') === 0) foliageCandidates.push(o);
    });
    cats.foliage = makeCategory('foliage', '植被(含 foliage_erosion 资产)', foliageCandidates);

    const transparentCandidates = [];
    scene.traverse((o) => {
      if (!o || !isShown(o)) return;
      if (!(o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isSprite || o.isPoints || o.isLine)) return;
      const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
      if (mats.some((m) => m && m.transparent === true)) transparentCandidates.push(o);
    });
    cats.transparent = makeCategory('transparent', '透明物体', transparentCandidates);

    const volSet = new Set();
    const fx = window.HKLightingFX;
    if (fx) {
      if (typeof fx.getVolumetricZones === 'function') {
        for (const z of (fx.getVolumetricZones() || [])) if (z && z.mesh) volSet.add(z.mesh);
      }
      if (typeof fx.getCanopyShaftSystems === 'function') {
        for (const s of (fx.getCanopyShaftSystems() || [])) if (s && s.root) volSet.add(s.root);
      }
    }
    scene.traverse((o) => {
      if (!o) return;
      const ud = o.userData || {};
      if (ud.hkVolumetricZone != null || ud.hkCanopyShaft != null || ud.hkCanopyShafts != null ||
          /^hkfx_(vol|canopy|rays|aperture)/i.test(String(o.name || '')) ||
          Object.keys(ud).some((k) => /aperture/i.test(k))) {
        volSet.add(o);
      }
    });
    cats.volumetric = makeCategory('volumetric', '体积光柱(含树冠光锥)', [...volSet]);
    return cats;
  }
  P.categories = collectCategories();
  P._hidden = [];

  // ---- scene / hardware info ----
  function collectSceneInfo() {
    const countsByType = {}, matMap = {}, propMap = {}, zoneMap = {};
    let meshCount = 0, triangleSum = 0, transparentMeshes = 0, transparentTris = 0, castShadowMeshes = 0, instancedMeshes = 0;
    const lights = { total: 0, byType: {}, activePositive: 0, castShadow: 0, point: 0, spot: 0, directional: 0, hemisphere: 0 };
    scene.traverse((o) => {
      countsByType[o.type] = (countsByType[o.type] || 0) + 1;
      if (o.isLight) {
        lights.total++;
        const ty = o.type || 'Light';
        lights.byType[ty] = (lights.byType[ty] || 0) + 1;
        if ((Number(o.intensity) || 0) > 0.001) lights.activePositive++;
        if (o.castShadow) lights.castShadow++;
        if (o.isPointLight) lights.point++;
        if (o.isSpotLight) lights.spot++;
        if (o.isDirectionalLight) lights.directional++;
        if (o.isHemisphereLight) lights.hemisphere++;
        return;
      }
      if (o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isSprite || o.isPoints || o.isLine) {
        const tr = triOf(o);
        const mats = Array.isArray(o.material) ? o.material : (o.material ? [o.material] : []);
        meshCount++; triangleSum += tr;
        if (o.isInstancedMesh) instancedMeshes++;
        if (o.castShadow) castShadowMeshes++;
        if (mats.some((m) => m && m.transparent)) { transparentMeshes++; transparentTris += tr; }
        for (const m of mats) {
          const mk = (m && (m.type || 'material') || 'null') + (m && m.transparent ? ':transparent' : ':opaque') + (m && m.isShaderMaterial ? ':shader' : '');
          const r = matMap[mk] || (matMap[mk] = { meshes: 0, tris: 0 });
          r.meshes++; r.tris += tr;
        }
        const owner = ownerOf(o);
        const pr = propMap[owner.ps] || (propMap[owner.ps] = { meshes: 0, tris: 0 });
        pr.meshes++; pr.tris += tr;
        const zr = zoneMap[owner.zone] || (zoneMap[owner.zone] = { meshes: 0, tris: 0 });
        zr.meshes++; zr.tris += tr;
      }
    });
    const topMap = (map, n) => Object.entries(map).map(([k, v]) => ({ key: k, ...v })).sort((a, b) => b.tris - a.tris).slice(0, n);
    const catSummary = {};
    for (const [k, c] of Object.entries(P.categories)) {
      catSummary[k] = { title: c.title, nodeCount: c.nodeCount, meshCount: c.meshCount, triangleCount: c.triangleCount, labels: c.labels };
    }
    let worldChildren = [];
    try { worldChildren = world.children.map((c) => ({ name: c.name || c.type, type: c.type, children: c.children ? c.children.length : 0, visible: c.visible !== false })); } catch (_e) {}
    return {
      objectCounts: countsByType,
      meshCount, triangleSum, transparentMeshes, transparentTris, castShadowMeshes, instancedMeshes,
      materialTypes: topMap(matMap, 16),
      propSources: topMap(propMap, 18),
      zones: topMap(zoneMap, 12),
      lights,
      worldChildren,
      topLevelFromOrigin: { sunParent: sun && sun.parent ? sun.parent.type : null, rendererInfoPrograms: renderer.info && Array.isArray(renderer.info.programs) ? renderer.info.programs.length : null },
      categories: catSummary,
      animators: animRecs.length,
      lifecycle: (function () { try { return lc && lc.getStats ? lc.getStats() : null; } catch (_e) { return null; } })(),
      shadow: { enabled: !!(sm && sm.enabled), autoUpdate: !!(sm && sm.autoUpdate), mapSize: sun && sun.shadow ? [sun.shadow.mapSize.x, sun.shadow.mapSize.y] : null },
    };
  }
  P.sceneInfo = collectSceneInfo();

  P.envInfo = function () {
    let sunShadow = null;
    try {
      sunShadow = sun && sun.shadow ? {
        mapSizeX: sun.shadow.mapSize.x, mapSizeY: sun.shadow.mapSize.y,
        map: sun.shadow.map ? [sun.shadow.map.width, sun.shadow.map.height] : null,
      } : null;
    } catch (_e) {}
    let governor = null;
    try { governor = window.HKLightBudgetGovernor && window.HKLightBudgetGovernor.getStats ? window.HKLightBudgetGovernor.getStats() : null; } catch (_e) {}
    let qualityConfig = null;
    try { qualityConfig = window.HKQuality && window.HKQuality.getConfig ? window.HKQuality.getConfig() : null; } catch (_e) {}
    return {
      tier: window.HKQuality && window.HKQuality.getTier ? window.HKQuality.getTier() : null,
      dpr: window.devicePixelRatio,
      canvasW: renderer.domElement ? renderer.domElement.width : null,
      canvasH: renderer.domElement ? renderer.domElement.height : null,
      pixelRatio: renderer.getPixelRatio(),
      sunShadow,
      governor,
      qualityConfig,
      lightingQuality: WS && WS.getQuality ? WS.getQuality() : null,
      depthMode: WS && WS.getDepthMode ? WS.getDepthMode() : null,
      shadowMapEnabled: !!(sm && sm.enabled),
      shadowAutoUpdate: !!(sm && sm.autoUpdate),
      overrideMaterial: scene.overrideMaterial ? scene.overrideMaterial.type : null,
      activeVolumetricZones: (function () { try { return (WS.getVolumetricZones() || []).filter((z) => z && z.mesh && z.mesh.visible).length; } catch (_e) { return null; } })(),
      activeCanopySystems: (function () { try { return (WS.getCanopyShaftSystems() || []).filter((s) => s && s.root && s.root.visible).length; } catch (_e) { return null; } })(),
    };
  };

  P.reset = function (detail) {
    P.stats = {};
    P.counters = { renderCalls: 0, outerRenderCalls: 0, shadowMapRenders: 0, rbdCalls: 0 };
    P.shadow = { trueSets: 0, falseSets: 0, callers: {} };
    P.finish.ms = 0; P.finish.n = 0;
    P.rbdMs = 0;
    P.rbdByCam = {}; P.rbdByMat = {}; P.rbdByProp = {}; P.rbdByObj = {};
    P._objMeta = new WeakMap();
    P.rbdDetail = !!detail;
    for (const r of animRecs) { r.ms = 0; r.n = 0; }
    for (const r of updRecs) { r.ms = 0; r.n = 0; }
    for (const r of wildRecs) { r.ms = 0; r.n = 0; }
  };

  function sortedMap(map, n, metaFn) {
    return Object.entries(map).map(([k, v]) => Object.assign({ key: k }, v, metaFn ? metaFn(k, v) : {}))
      .sort((a, b) => b.ms - a.ms).slice(0, n);
  }

  P.snapshot = function () {
    let animatorsTotalMs = 0;
    for (const r of animRecs) animatorsTotalMs += r.ms;
    let updatersTotalMs = 0;
    for (const r of updRecs) updatersTotalMs += r.ms;
    let wildlifeAnimatorsTotalMs = 0;
    for (const r of wildRecs) wildlifeAnimatorsTotalMs += r.ms;
    const callers = Object.entries(P.shadow.callers).map(([caller, count]) => ({ caller, count }))
      .sort((a, b) => b.count - a.count).slice(0, 8);
    return {
      stats: JSON.parse(JSON.stringify(P.stats)),
      counters: Object.assign({}, P.counters),
      shadow: { trueSets: P.shadow.trueSets, falseSets: P.shadow.falseSets, callers },
      finish: { enabled: P.finish.enabled, ms: P.finish.ms, n: P.finish.n },
      animatorsTotalMs,
      animators: animRecs.map((r) => ({ index: r.index, ms: r.ms, n: r.n, src: r.src })).sort((a, b) => b.ms - a.ms).slice(0, 15),
      updatersTotalMs,
      updaters: updRecs.map((r) => ({ index: r.index, key: r.key, label: r.label, ms: r.ms, n: r.n, src: r.src })).sort((a, b) => b.ms - a.ms).slice(0, 15),
      wildlifeAnimatorsTotalMs,
      wildlifeAnimators: wildRecs.map((r) => ({ index: r.index, ms: r.ms, n: r.n, src: r.src })).sort((a, b) => b.ms - a.ms).slice(0, 20),
      rbd: P.rbdDetail ? {
        totalMs: P.rbdMs,
        calls: P.counters.rbdCalls,
        byCam: Object.entries(P.rbdByCam).map(([k, v]) => ({ key: k, ...v })),
        byMat: sortedMap(P.rbdByMat, 15),
        byProp: sortedMap(P.rbdByProp, 15),
        byObj: sortedMap(P.rbdByObj, 15),
      } : null,
    };
  };

  // ---- measurement primitive ----
  P.measure = function (frames, warmup, flush, detail) {
    return new Promise((resolve, reject) => {
      try {
        let warm = Math.max(0, Number(warmup) || 0);
        function startAfterWarm() {
          if (warm-- > 0) { requestAnimationFrame(startAfterWarm); return; }
          if (flush) { try { gl.finish(); } catch (_e) {} }
          P.reset(!!detail);
          const startFrame = window.__HIKARI_FRAME_ID || 0;
          const deltas = [];
          let count = 0, prev = 0;
          function tick(now) {
            if (count === 0) {
              prev = now;
              count = 1;
              requestAnimationFrame(tick);
              return;
            }
            deltas.push(now - prev);
            prev = now;
            count++;
            if (deltas.length >= frames) {
              const snap = P.snapshot();
              P.rbdDetail = false;
              const endFrame = window.__HIKARI_FRAME_ID || 0;
              let hkPerf = null;
              try { hkPerf = JSON.parse(JSON.stringify(window.__HK_PERF || {})); } catch (_e) { hkPerf = window.__HK_PERF || null; }
              let renderInfo = null;
              try {
                renderInfo = {
                  calls: renderer.info.render.calls, triangles: renderer.info.render.triangles,
                  points: renderer.info.render.points, lines: renderer.info.render.lines,
                  memoryGeometries: renderer.info.memory.geometries, memoryTextures: renderer.info.memory.textures,
                };
              } catch (_e) {}
              resolve({
                ok: true, sampledFrames: frames, frameIdDelta: endFrame - startFrame,
                deltas, snap, hkPerf, renderInfo, env: P.envInfo(),
              });
              return;
            }
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        }
        requestAnimationFrame(startAfterWarm);
      } catch (e) { reject(e); }
    });
  };

  P.settle = function (n, flush) {
    return new Promise((resolve) => {
      let left = Math.max(0, Number(n) || 0);
      (function step() {
        if (left-- <= 0) {
          if (flush) { try { gl.finish(); } catch (_e) {} }
          requestAnimationFrame(() => resolve(true));
        } else requestAnimationFrame(step);
      })();
    });
  };

  // Warm the page up until consecutive rolling frame-time medians settle (bounded),
  // so first-run shader compile / JIT does not bias the baseline or A/B results.
  P.stabilize = function (minFrames, maxFrames, timeoutMs, tolerance) {
    return new Promise((resolve) => {
      const minF = Math.max(6, Number(minFrames) || 24);
      const maxF = Math.max(minF, Number(maxFrames) || 90);
      const timeout = Math.max(5000, Number(timeoutMs) || 40000);
      const tol = Number.isFinite(Number(tolerance)) ? Number(tolerance) : 0.12;
      const t0 = performance.now();
      let last = 0, frames = 0, done = false;
      const deltas = [], medians = [];
      const median = (arr) => { const s = arr.slice().sort((a, b) => a - b); return s[Math.floor(s.length / 2)] || 0; };
      const finish = () => {
        if (done) return;
        done = true;
        resolve({ frames, elapsedMs: Math.round(performance.now() - t0), medians, timeoutHit: (performance.now() - t0) >= timeout - 20 });
      };
      function tick(now) {
        if (done) return;
        if (last) {
          deltas.push(now - last);
          frames++;
          if (frames >= minF && frames % 5 === 0) {
            const m = median(deltas.slice(-10));
            medians.push(Math.round(m * 10) / 10);
            if (medians.length >= 3) {
              const a = medians[medians.length - 3], b = medians[medians.length - 2], c = medians[medians.length - 1];
              if (Math.abs(c - b) / Math.max(1, b) < tol && Math.abs(b - a) / Math.max(1, a) < tol) { finish(); return; }
            }
          }
          if (frames >= maxF || performance.now() - t0 >= timeout) { finish(); return; }
        }
        last = now;
        requestAnimationFrame(tick);
      }
      requestAnimationFrame(tick);
    });
  };

  // ---- A/B helpers ----
  const AB = {};
  AB.settle = function (n, flush) { return P.settle(n, flush); };
  AB.ensureTier = function (tier, forceClick) {
    const cur = window.HKQuality && window.HKQuality.getTier ? window.HKQuality.getTier() : null;
    if (!forceClick && cur === tier) {
      return { requested: tier, clickedButton: false, alreadyActive: true, active: cur };
    }
    const btn = document.querySelector('[data-quality="' + tier + '"]');
    let clicked = false;
    if (btn) { btn.click(); clicked = true; }
    else if (window.HKQuality && typeof window.HKQuality.setTier === 'function') window.HKQuality.setTier(tier);
    return { requested: tier, clickedButton: clicked, alreadyActive: false, active: window.HKQuality && window.HKQuality.getTier ? window.HKQuality.getTier() : null };
  };
  AB.setRenderNoop = function (on) {
    P._renderNoop = !!on;
    renderer.render = on ? function () { return undefined; } : P._renderWrapper;
    P._renderWrapper.__hkNoop = false;
    return { on: !!on, active: on ? 'noop' : 'wrapper' };
  };
  AB.setShadowsEnabled = function (on) {
    if (sm) {
      sm.enabled = !!on;
      if (on) sm.needsUpdate = true;
    }
    return { enabled: !!(sm && sm.enabled) };
  };
  AB.setOverrideMaterial = function (on) {
    if (on) {
      if (!P._overrideMat) P._overrideMat = new T.MeshBasicMaterial({ color: 0x808080 });
      P._prevOverride = scene.overrideMaterial || null;
      scene.overrideMaterial = P._overrideMat;
    } else {
      scene.overrideMaterial = P._prevOverride || null;
      if (P._overrideMat) { try { P._overrideMat.dispose(); } catch (_e) {} P._overrideMat = null; }
    }
    return { override: scene.overrideMaterial ? scene.overrideMaterial.type : null };
  };
  AB.getPixelRatio = function () { return renderer.getPixelRatio(); };
  AB.setPixelRatio = function (ratio) {
    const prev = renderer.getPixelRatio();
    renderer.setPixelRatio(ratio);
    return { prev, now: renderer.getPixelRatio(), canvasW: renderer.domElement.width, canvasH: renderer.domElement.height };
  };
  AB.restorePixelRatio = function (prev) {
    renderer.setPixelRatio(prev);
    return { now: renderer.getPixelRatio(), canvasW: renderer.domElement.width, canvasH: renderer.domElement.height };
  };
  AB.setFinish = function (on) { P.finish.enabled = !!on; return { enabled: P.finish.enabled }; };
  AB.hideCategory = function (key) {
    const cat = P.categories[key];
    if (!cat) return { error: 'unknown category ' + key };
    AB.restoreHidden();
    const hidden = [];
    for (const node of cat.nodes) {
      if (node && node.visible) { node.visible = false; hidden.push(node); }
    }
    P._hidden = hidden;
    return {
      category: key, title: cat.title, hiddenNodes: hidden.length,
      meshCount: cat.meshCount, triangleCount: cat.triangleCount, labels: cat.labels,
    };
  };
  AB.restoreHidden = function () {
    const arr = P._hidden || [];
    for (const node of arr) { if (node) node.visible = true; }
    P._hidden = [];
    return true;
  };
  AB.setAnimatorsNoop = function (on) {
    for (const slot of animSlots) {
      animators[slot.index] = on ? function () {} : slot.wrapped;
    }
    return { on: !!on, count: animSlots.length };
  };
  AB.setAnimatorIndexNoop = function (index, on) {
    const slot = animSlots.find((s) => s.index === Number(index));
    if (!slot) return { error: 'animator index not found', index };
    animators[slot.index] = on ? function () {} : slot.wrapped;
    return { index: slot.index, on: !!on };
  };
  AB.setLifecycleNoop = function (on) {
    if (lc) lc.tickUpdaters = on ? function () {} : P._lifecycleTickWrapped;
    return { on: !!on };
  };
  AB.setUpdaterNoop = function (index, on) {
    const slot = updSlots[Number(index)];
    if (!slot) return { error: 'updater index not found', index };
    slot.root.userData[slot.key] = on ? function () {} : slot.wrapped;
    return { index: Number(index), key: slot.key, label: slot.rec.label, on: !!on };
  };
  AB.getState = function () {
    return {
      render: renderer.render === P._renderWrapper ? 'wrapper' : 'other',
      shadowEnabled: !!(sm && sm.enabled),
      override: scene.overrideMaterial ? scene.overrideMaterial.type : null,
      pixelRatio: renderer.getPixelRatio(),
      hiddenCount: (P._hidden || []).length,
      finishEnabled: !!P.finish.enabled,
      animatorsNoop: animSlots.some((s) => animators[s.index] !== s.wrapped),
    };
  };

  window.__HKPROF = P;
  window.__HKPROF_AB = AB;
  return { installed: true, animators: animRecs.length, updaters: updRecs.length, categories: Object.fromEntries(Object.entries(P.categories).map(([k, c]) => [k, { nodes: c.nodeCount, meshes: c.meshCount, tris: c.triangleCount }])) };
}

// ---------------------------------------------------------------------------
// Node-side measurement + normalization
// ---------------------------------------------------------------------------
function frameStats(deltas) {
  const ds = (deltas || []).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => a - b);
  if (!ds.length) return { frames: 0, fps: null, avgMs: null, medianMs: null, p95Ms: null, minMs: null, maxMs: null };
  const sum = ds.reduce((a, b) => a + b, 0);
  const avg = sum / ds.length;
  const pick = (p) => ds[Math.min(ds.length - 1, Math.floor((ds.length - 1) * p))];
  return {
    frames: ds.length,
    fps: r2(1000 / avg),
    avgMs: r2(avg),
    medianMs: r2(pick(0.5)),
    p95Ms: r2(pick(0.95)),
    minMs: r2(ds[0]),
    maxMs: r2(ds[ds.length - 1]),
  };
}

function normalizeRbd(raw, df) {
  if (!raw) return null;
  const list = (arr) => (arr || []).map((x) => Object.assign({}, x, {
    msPerFrame: r3((x.ms || 0) / df),
    callsPerFrame: r2((x.calls || 0) / df),
    trisPerFrame: r2((x.tris || 0) / df),
  }));
  return {
    totalMsPerFrame: r3((raw.totalMs || 0) / df),
    callsPerFrame: r2((raw.calls || 0) / df),
    byCam: (raw.byCam || []).map((x) => ({ key: x.key, callsPerFrame: r2(x.calls / df), msPerFrame: r3(x.ms / df), trisPerFrame: r2((x.tris || 0) / df) })),
    byMat: list(raw.byMat),
    byProp: list(raw.byProp),
    byObj: list(raw.byObj),
  };
}

function normalizeMeasure(raw) {
  const fs = frameStats(raw.deltas);
  const df = Math.max(1, Number(raw.frameIdDelta) || raw.sampledFrames || 1);
  const p = raw.snap || {};
  const phases = {};
  for (const [k, v] of Object.entries(p.stats || {})) {
    phases[k] = { msPerFrame: r3(v.ms / df), callsPerFrame: r2(v.n / df), totalMs: r2(v.ms), calls: v.n };
  }
  const animators = (p.animators || []).map((a) => ({
    index: a.index, msPerFrame: r3(a.ms / df), callsPerFrame: r2(a.n / df), totalMs: r2(a.ms), calls: a.n, src: a.src,
  }));
  const updaters = (p.updaters || []).map((a) => ({
    index: a.index, key: a.key, label: a.label, msPerFrame: r3(a.ms / df), callsPerFrame: r2(a.n / df), totalMs: r2(a.ms), calls: a.n, src: a.src,
  }));
  const wildlifeAnimators = (p.wildlifeAnimators || []).map((a) => ({
    index: a.index, msPerFrame: r3(a.ms / df), callsPerFrame: r2(a.n / df), totalMs: r2(a.ms), calls: a.n, src: a.src,
  }));
  const counters = {};
  for (const [k, v] of Object.entries(p.counters || {})) counters[k] = r2(v / df);
  return {
    frames: raw.sampledFrames,
    frameIdDelta: df,
    frameStats: fs,
    hkPerf: raw.hkPerf,
    phases,
    countersPerFrame: counters,
    shadow: {
      trueSetsPerFrame: r2((p.shadow && p.shadow.trueSets || 0) / df),
      falseSetsPerFrame: r2((p.shadow && p.shadow.falseSets || 0) / df),
      shadowMapRendersPerFrame: r2((p.counters && p.counters.shadowMapRenders || 0) / df),
      callers: ((p.shadow && p.shadow.callers) || []).map((c) => ({ caller: c.caller, count: c.count, perFrame: r2(c.count / df) })),
    },
    finish: {
      enabled: !!(p.finish && p.finish.enabled),
      msPerFrame: r3((p.finish && p.finish.ms || 0) / df),
      callsPerFrame: r2((p.finish && p.finish.n || 0) / df),
      avgFinishMs: p.finish && p.finish.n ? r3(p.finish.ms / p.finish.n) : null,
    },
    animatorsTotalMsPerFrame: r3((p.animatorsTotalMs || 0) / df),
    animators,
    updatersTotalMsPerFrame: r3((p.updatersTotalMs || 0) / df),
    updaters,
    wildlifeAnimatorsTotalMsPerFrame: r3((p.wildlifeAnimatorsTotalMs || 0) / df),
    wildlifeAnimators,
    rbd: normalizeRbd(p.rbd, df),
    env: raw.env,
    renderInfo: raw.renderInfo,
  };
}

async function measure(cdp, frames, opts) {
  const o = opts || {};
  const warmup = o.warmup == null ? 1 : o.warmup;
  const flush = o.flush !== false;
  const detail = !!o.detail;
  const raw = await evaluate(cdp, `window.__HKPROF.measure(${Number(frames)}, ${Number(warmup)}, ${flush ? 'true' : 'false'}, ${detail ? 'true' : 'false'})`, 900000);
  if (!raw || !raw.ok) throw new Error('profiler measure returned invalid result');
  return normalizeMeasure(raw);
}

async function waitForReady(cdp, targetUrl, expectedZone) {
  const deadline = Date.now() + 240000;
  let last = null;
  while (Date.now() < deadline) {
    try {
      const st = await evaluate(cdp, `(() => {
        try {
          return {
            href: location.href,
            ready: !!(window.HKQuality && window.HKRenderLoop && window.HKLightBudgetGovernor &&
              window.HKLightingFX && window.__HK_PERF && window.__HK_PERF.canvasW > 0 &&
              typeof renderer !== 'undefined' && typeof scene !== 'undefined' &&
              !window.__HKPROF && (window.__HIKARI_FRAME_ID || 0) > 4),
            frameId: window.__HIKARI_FRAME_ID || 0,
            splitTarget: window.__HIKARI_SPLIT_TARGET_ZONE || null,
            perf: window.__HK_PERF ? { fps: window.__HK_PERF.fps, frameMs: window.__HK_PERF.frameMs, drawCalls: window.__HK_PERF.drawCalls } : null,
          };
        } catch (e) { return { ready: false, error: String(e) }; }
      })()`, 10000);
      last = st;
      if (st && st.ready && st.href === targetUrl) {
        if (expectedZone && st.splitTarget && st.splitTarget !== expectedZone) {
          throw new Error(`split target zone mismatch: expected ${expectedZone}, got ${st.splitTarget}`);
        }
        return st;
      }
    } catch (e) {
      if (/split target zone mismatch/.test(String(e.message))) throw e;
    }
    await sleep(250);
  }
  throw new Error(`page not ready (${targetUrl}); last=${JSON.stringify(last)}`);
}

async function collectConsoleErrors(cdp, events, fromIndex) {
  const out = [];
  for (let i = fromIndex; i < events.length; i++) {
    const e = events[i];
    if (e.kind === 'console' && e.type === 'error') out.push(`console.error: ${e.text}`);
    else if (e.kind === 'exception') out.push(`exception: ${e.text}`);
    else if (e.kind === 'log' && e.level === 'error') out.push(`log.error: ${e.text}`);
  }
  const uniq = [];
  const seen = new Set();
  for (const s of out) {
    const k = String(s).slice(0, 600);
    if (seen.has(k)) continue;
    seen.add(k);
    if (uniq.length < 30) uniq.push(k);
  }
  return uniq;
}

function describeHardware(info) {
  return `${info.unmaskedVendor || '?'} | ${info.unmaskedRenderer || '?'}`;
}

function logMeasure(prefix, m) {
  const fs = m.frameStats;
  const hp = m.hkPerf || {};
  log(`${prefix}: fps=${fs.fps} avg=${fs.avgMs}ms p95=${fs.p95Ms}ms | __HK_PERF fps=${hp.fps} frameMs=${hp.frameMs} cpuMs=${hp.cpuMs} renderMs=${hp.renderMs} dc=${hp.drawCalls} tri=${hp.triangles} | shadowSets/frame=${m.shadow.trueSetsPerFrame} shadowRenders/frame=${m.shadow.shadowMapRendersPerFrame} | tier=${m.env && m.env.tier} canvas=${m.env && m.env.canvasW}x${m.env && m.env.canvasH}`);
}

async function runAB(cdp, name, frames, setupExpr, restoreExpr, warmup) {
  const record = { name, frames, warmup, setup: setupExpr || null, restore: restoreExpr || null, setupInfo: null, restoreInfo: null };
  let m = null;
  let err = null;
  try {
    if (setupExpr) record.setupInfo = await evaluate(cdp, setupExpr);
    m = await measure(cdp, frames, { warmup: warmup == null ? 1 : warmup, flush: true, detail: false });
  } catch (e) {
    err = e;
  } finally {
    if (restoreExpr) {
      try { record.restoreInfo = await evaluate(cdp, restoreExpr); } catch (e) { record.restoreError = String(e && e.message || e); }
    }
    try { await evaluate(cdp, 'window.__HKPROF_AB.settle(2, true)', 60000); } catch (_e) {}
    try { record.stateAfterRestore = await evaluate(cdp, 'window.__HKPROF_AB.getState()', 10000); } catch (_e) {}
  }
  if (err) { record.error = String(err && err.message || err); log(`${name}: ERROR ${record.error}`); return record; }
  Object.assign(record, m);
  logMeasure(name, m);
  if (record.setupInfo) record.setupInfoSummary = record.setupInfo;
  return record;
}

function compactControl(m) {
  const hp = m.hkPerf || {};
  const phase = (k) => (m.phases && m.phases[k] ? m.phases[k].msPerFrame : null);
  return {
    frameStats: m.frameStats,
    hkPerf: {
      fps: hp.fps, frameMs: hp.frameMs, cpuMs: hp.cpuMs, renderMs: hp.renderMs,
      drawCalls: hp.drawCalls, triangles: hp.triangles, shadowUpdatesPerSec: hp.shadowUpdatesPerSec,
    },
    tier: m.env && m.env.tier,
    canvasW: m.env && m.env.canvasW,
    canvasH: m.env && m.env.canvasH,
    pixelRatio: m.env && m.env.pixelRatio,
    sunShadowRes: m.env && m.env.sunShadow && m.env.sunShadow.mapSizeX,
    renderMsPhase: phase('outerRender'),
    shadowMsPhase: phase('shadowMap.render'),
    shadowSetsPerFrame: m.shadow.trueSetsPerFrame,
    shadowRendersPerFrame: m.shadow.shadowMapRendersPerFrame,
    animatorsMsPerFrame: m.animatorsTotalMsPerFrame,
    updatersMsPerFrame: m.updatersTotalMsPerFrame,
    renderCallsPerFrame: m.countersPerFrame.renderCalls,
  };
}

function pairedEffect(test, pre, post) {
  const cAvg = (pre.frameStats.avgMs + post.frameStats.avgMs) / 2;
  const cMed = (pre.frameStats.medianMs + post.frameStats.medianMs) / 2;
  const tAvg = test.frameStats.avgMs;
  const tMed = test.frameStats.medianMs;
  return {
    controlAvgMs: r2(cAvg),
    controlMedianMs: r2(cMed),
    testAvgMs: r2(tAvg),
    testMedianMs: r2(tMed),
    avgDeltaMs: r2(tAvg - cAvg),
    avgPct: r2(((tAvg - cAvg) / cAvg) * 100),
    medianDeltaMs: r2(tMed - cMed),
    medianPct: r2(((tMed - cMed) / cMed) * 100),
    controlPreAvgMs: pre.frameStats.avgMs,
    controlPostAvgMs: post.frameStats.avgMs,
    controlPreMedianMs: pre.frameStats.medianMs,
    controlPostMedianMs: post.frameStats.medianMs,
    driftAvgPct: r2(((post.frameStats.avgMs - pre.frameStats.avgMs) / cAvg) * 100),
    driftMedianPct: r2(((post.frameStats.medianMs - pre.frameStats.medianMs) / cMed) * 100),
  };
}

async function runScenario(browser, scenario, sharedEvents, eventMark) {
  const cdp = browser.cdp;
  const url = BASE_URL + scenario.path;
  log(`\n=== Scenario ${scenario.id} (${scenario.label}) -> ${url} ===`);
  const navStartEvents = sharedEvents.length;
  await cdp.send('Page.navigate', { url }, 30000);
  const ready = await waitForReady(cdp, url, scenario.zone);
  log(`Page ready: frameId=${ready.frameId} splitTarget=${ready.splitTarget}`);
  // Let shaders/content settle before installing instrumentation / measuring.
  try { await evaluate(cdp, 'window.__HKPROF_AB ? window.__HKPROF_AB.settle(2, true) : new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 350))))', 60000); } catch (_e) {}
  await sleep(700);

  const hardware = await evaluate(cdp, `(() => {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      unmaskedVendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : null,
      unmaskedRenderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      glVersion: gl.getParameter(gl.VERSION),
      shadingLanguage: gl.getParameter(gl.SHADING_LANGUAGE_VERSION),
      userAgent: navigator.userAgent,
      devicePixelRatio: window.devicePixelRatio,
      innerWidth: window.innerWidth, innerHeight: window.innerHeight,
      canvasW: renderer.domElement.width, canvasH: renderer.domElement.height,
      maxTextureSize: renderer.capabilities && renderer.capabilities.maxTextureSize,
      isWebGL2: !!(renderer.capabilities && renderer.capabilities.isWebGL2),
      initialTier: window.HKQuality && window.HKQuality.getTier ? window.HKQuality.getTier() : null,
      splitTarget: window.__HIKARI_SPLIT_TARGET_ZONE || null,
      title: document.title,
    };
  })()`);
  if (!hardware.unmaskedRenderer || isSoftwareRenderer(hardware.unmaskedRenderer)) {
    throw new Error(`Refusing software WebGL renderer: ${hardware.unmaskedRenderer}`);
  }
  log(`UNMASKED_VENDOR_WEBGL=${hardware.unmaskedVendor}`);
  log(`UNMASKED_RENDERER_WEBGL=${hardware.unmaskedRenderer}`);
  log(`viewport=${hardware.innerWidth}x${hardware.innerHeight} dpr=${hardware.devicePixelRatio} canvas=${hardware.canvasW}x${hardware.canvasH} maxTex=${hardware.maxTextureSize} splitTarget=${hardware.splitTarget}`);

  const installRes = await evaluate(cdp, `(${pageBootstrap.toString()})()\n//# sourceURL=hkprof-install.js`, 60000);
  log(`Instrumentation installed: animators=${installRes.animators} updaters=${installRes.updaters} categories=${JSON.stringify(installRes.categories)}`);

  const initialInfo = await evaluate(cdp, `(() => {
    let sceneInfo = window.__HKPROF.sceneInfo;
    let env = window.__HKPROF.envInfo();
    let perf = null; try { perf = JSON.parse(JSON.stringify(window.__HK_PERF || {})); } catch (_e) {}
    let loopErrs = window.__HK_LOOP_ERRORS ? JSON.parse(JSON.stringify(window.__HK_LOOP_ERRORS)) : null;
    let shaderErrs = window.__HK_SHADER_ERRORS ? JSON.parse(JSON.stringify(window.__HK_SHADER_ERRORS)) : null;
    let perfo = null; try { perfo = { calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, programs: renderer.info.programs ? renderer.info.programs.length : null }; } catch (_e) {}
    return { sceneInfo, env, perf, loopErrors: loopErrs, shaderErrors: shaderErrs, renderInfo: perfo };
  })()`);

  // Ensure we start from the default medium tier for the baseline.
  let startTier = initialInfo.env.tier;
  if (startTier !== 'medium') {
    await evaluate(cdp, `window.__HKPROF_AB.ensureTier('medium')`);
    await evaluate(cdp, `window.__HKPROF_AB.settle(3, true)`);
    startTier = 'medium';
  }

  const result = {
    id: scenario.id,
    label: scenario.label,
    url,
    hardware,
    initialInfo,
    startTier,
    baseline: null,
    baselineDetail: null,
    stabilize: null,
    tiers: {},
    ab: [],
    abExtras: [],
    consoleErrors: [],
    pageErrorsAtEnd: null,
    splitTargetAtEnd: null,
    completed: false,
  };

  try {
    // --- Warm-up until rolling frame-time medians settle (bounded) ---
    log('Stabilizing (settle frame-time medians before baseline)...');
    const stab = await evaluate(cdp, 'window.__HKPROF.stabilize(24, 90, 40000, 0.12)', 120000);
    result.stabilize = stab;
    log(`Stabilized: warmFrames=${stab && stab.frames} elapsedMs=${stab && stab.elapsedMs} medians=${JSON.stringify(stab && stab.medians)}`);

    // --- Baseline (default medium, 60 frames) ---
    log('Baseline (medium default, ' + FRAME_COUNTS.baseline + ' frames)...');
    const baseline = await measure(cdp, FRAME_COUNTS.baseline, { warmup: 3, flush: true, detail: false });
    result.baseline = baseline;
    logMeasure('baseline', baseline);

    // --- Detailed per-material / per-mesh / per-prop / per-cam sample ---
    log(`Detail pass (draw-call attribution, ${FRAME_COUNTS.detail} frames)...`);
    const detail = await measure(cdp, FRAME_COUNTS.detail, { warmup: 1, flush: true, detail: true });
    result.baselineDetail = detail;
    log(`detail: rbd=${detail.rbd ? detail.rbd.callsPerFrame + ' calls/frame, ' + detail.rbd.totalMsPerFrame + 'ms/frame' : 'n/a'} topMat=${detail.rbd && detail.rbd.byMat[0] ? detail.rbd.byMat[0].key + ' ' + detail.rbd.byMat[0].msPerFrame + 'ms' : '-'}`);

    // --- Three tiers via real [data-quality] button clicks, 60 frames each, bracketed by medium controls ---
    for (const tier of ['high', 'medium', 'low']) {
      await evaluate(cdp, `window.__HKPROF_AB.ensureTier('medium')`);
      await evaluate(cdp, 'window.__HKPROF_AB.settle(2, true)');
      const pre = await measure(cdp, FRAME_COUNTS.control, { warmup: 2, flush: true, detail: false });
      const applied = await evaluate(cdp, `window.__HKPROF_AB.ensureTier(${JSON.stringify(tier)}, true)`);
      await evaluate(cdp, 'window.__HKPROF_AB.settle(4, true)');
      log(`Tier ${tier} (buttonClicked=${applied.clickedButton}, active=${applied.active}; ${FRAME_COUNTS.tier} frames)...`);
      const tm = await measure(cdp, FRAME_COUNTS.tier, { warmup: 2, flush: true, detail: false });
      const restored = await evaluate(cdp, `window.__HKPROF_AB.ensureTier('medium')`);
      await evaluate(cdp, 'window.__HKPROF_AB.settle(3, true)');
      const post = await measure(cdp, FRAME_COUNTS.control, { warmup: 2, flush: true, detail: false });
      const effect = pairedEffect(tm, pre, post);
      result.tiers[tier] = Object.assign({ applied, restored, preControl: compactControl(pre), postControl: compactControl(post), effect }, tm);
      logMeasure('tier ' + tier, tm);
      log(`tier ${tier} vs adjacent medium controls: avg Δ ${effect.avgDeltaMs}ms (${effect.avgPct}%) median Δ ${effect.medianDeltaMs}ms (${effect.medianPct}%), control drift avg ${effect.driftAvgPct}%`);
    }

    if (!SKIP_AB) {
      const recordAB = async (name, frames, setupExpr, restoreExpr, warmup) => {
        await evaluate(cdp, 'window.__HKPROF_AB.settle(1, true)');
        const pre = await measure(cdp, FRAME_COUNTS.control, { warmup: 1, flush: true, detail: false });
        const r = await runAB(cdp, name, frames, setupExpr, restoreExpr, warmup);
        let post = null;
        if (!r.error) {
          await evaluate(cdp, 'window.__HKPROF_AB.settle(1, true)');
          post = await measure(cdp, FRAME_COUNTS.control, { warmup: 1, flush: true, detail: false });
          r.preControl = compactControl(pre);
          r.postControl = compactControl(post);
          r.effect = pairedEffect(r, pre, post);
        }
        result.ab.push(r);
        if (r.effect) {
          const e = r.effect;
          log(`${name} effect: avg Δ ${e.avgDeltaMs}ms (${e.avgPct}%) median Δ ${e.medianDeltaMs}ms (${e.medianPct}%), controlDrift avg ${e.driftAvgPct}%`);
        }
        return r;
      };
      // Restore medium before A/B baseline.
      await evaluate(cdp, `window.__HKPROF_AB.ensureTier('medium')`);
      await evaluate(cdp, 'window.__HKPROF_AB.settle(4, true)');

      // A/B baseline (40 frames, medium) + negative control (no state change)
      log(`A/B baseline (medium; ${FRAME_COUNTS.ab} frames)...`);
      await recordAB('baseline_medium', FRAME_COUNTS.ab, null, null, 3);

      // A/B 1: renderer.render -> noop
      await recordAB('ab1_render_noop', FRAME_COUNTS.ab,
        'window.__HKPROF_AB.setRenderNoop(true)',
        'window.__HKPROF_AB.setRenderNoop(false)', 2);

      // A/B 2: subsystem hotspots (conditional extra isolation based on measured baseline)
      const animMs = result.baseline.animatorsTotalMsPerFrame;
      const updMs = result.baseline.updatersTotalMsPerFrame;
      const topAnim = result.baseline.animators[0] || null;
      const topUpd = result.baseline.updaters[0] || null;
      if (animMs > 2) {
        await recordAB('ab2_animators_noop_all', FRAME_COUNTS.ab,
          'window.__HKPROF_AB.setAnimatorsNoop(true)',
          'window.__HKPROF_AB.setAnimatorsNoop(false)', 1);
        if (topAnim && topAnim.msPerFrame > 1) {
          await recordAB('ab2_top_animator_noop', FRAME_COUNTS.ab,
            `window.__HKPROF_AB.setAnimatorIndexNoop(${Number(topAnim.index)}, true)`,
            `window.__HKPROF_AB.setAnimatorIndexNoop(${Number(topAnim.index)}, false)`, 1);
        }
      } else {
        result.abExtras.push({ name: 'ab2_animators_noop_all', skipped: true, reason: `animatorsTotalMsPerFrame=${animMs} <= 2ms` });
      }
      if (updMs > 8) {
        await recordAB('ab2_lifecycle_noop', FRAME_COUNTS.ab,
          'window.__HKPROF_AB.setLifecycleNoop(true)',
          'window.__HKPROF_AB.setLifecycleNoop(false)', 1);
        if (topUpd && topUpd.msPerFrame > 3) {
          await recordAB('ab2_top_updater_noop', FRAME_COUNTS.ab,
            `window.__HKPROF_AB.setUpdaterNoop(${Number(topUpd.index)}, true)`,
            `window.__HKPROF_AB.setUpdaterNoop(${Number(topUpd.index)}, false)`, 1);
        }
      } else {
        result.abExtras.push({ name: 'ab2_lifecycle_noop', skipped: true, reason: `updatersTotalMsPerFrame=${updMs} <= 8ms` });
      }

      // A/B 3: shadows off
      await recordAB('ab3_shadows_off', FRAME_COUNTS.ab,
        'window.__HKPROF_AB.setShadowsEnabled(false)',
        'window.__HKPROF_AB.setShadowsEnabled(true)', 8);

      // A/B 4: geometry/draw-call vs fragment/lighting shader test
      await recordAB('ab4_override_basic_material', FRAME_COUNTS.ab,
        'window.__HKPROF_AB.setOverrideMaterial(true)',
        'window.__HKPROF_AB.setOverrideMaterial(false)', 8);

      // A/B 5: resolution / fill-rate test
      const prevPr = await evaluate(cdp, 'window.__HKPROF_AB.getPixelRatio()');
      await recordAB('ab5_pixel_ratio_0.4', FRAME_COUNTS.ab,
        'window.__HKPROF_AB.setPixelRatio(0.4)',
        `window.__HKPROF_AB.restorePixelRatio(${Number(prevPr)})`, 3);

      // A/B 6: gl.finish() GPU drain time after each render
      await recordAB('ab6_gl_finish', FRAME_COUNTS.ab,
        'window.__HKPROF_AB.setFinish(true)',
        'window.__HKPROF_AB.setFinish(false)', 1);

      // A/B 7: hide broad scene categories
      for (const [cat] of [['wildlife'], ['water'], ['foliage'], ['transparent'], ['volumetric']]) {
        await recordAB('ab7_hide_' + cat, FRAME_COUNTS.ab,
          `window.__HKPROF_AB.hideCategory(${JSON.stringify(cat)})`,
          'window.__HKPROF_AB.restoreHidden()', 1);
      }
    } else {
      log('A/B tests skipped via HK_PROFILE_SKIP_AB=1');
    }

    // Final state/errors while still on this page.
    const endState = await evaluate(cdp, `(() => {
      let perf = null; try { perf = JSON.parse(JSON.stringify(window.__HK_PERF || {})); } catch (_e) {}
      return {
        perf,
        loopErrors: window.__HK_LOOP_ERRORS ? JSON.parse(JSON.stringify(window.__HK_LOOP_ERRORS)) : null,
        shaderErrors: window.__HK_SHADER_ERRORS ? JSON.parse(JSON.stringify(window.__HK_SHADER_ERRORS)) : null,
        splitTarget: window.__HIKARI_SPLIT_TARGET_ZONE || null,
        tier: window.HKQuality && window.HKQuality.getTier ? window.HKQuality.getTier() : null,
      };
    })()`);
    result.pageErrorsAtEnd = { loopErrors: endState.loopErrors, shaderErrors: endState.shaderErrors };
    result.finalPerf = endState.perf;
    result.splitTargetAtEnd = endState.splitTarget;
    result.finalTier = endState.tier;
    result.consoleErrors = await collectConsoleErrors(cdp, sharedEvents, Math.min(navStartEvents, eventMark));
    result.completed = true;
    log(`Scenario ${scenario.id} complete.`);
    return result;
  } catch (e) {
    result.error = String(e && e.stack || e);
    result.consoleErrors = await collectConsoleErrors(cdp, sharedEvents, Math.min(navStartEvents, eventMark));
    log(`Scenario ${scenario.id} FAILED: ${result.error}`);
    return result;
  }
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------
async function main() {
  if (!SCENARIOS.length) throw new Error('No scenarios selected');
  for (const s of SCENARIOS) {
    try {
      const r = await fetch(BASE_URL + s.path);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
    } catch (e) {
      throw new Error(`Live server not reachable at ${BASE_URL}${s.path}: ${e.message}`);
    }
  }

  let browser = await launchBrowser(true);
  let gpu = await probeGpu(browser.cdp);
  log(`Preflight hardware WebGL: vendor=${gpu.vendor} renderer=${gpu.renderer}`);
  if (!gpu.ok || !gpu.renderer || isSoftwareRenderer(gpu.renderer)) {
    log(`GPU preflight is not hardware (${gpu.renderer || gpu.error}); retrying headful hardware Chrome...`);
    cleanupBrowser(browser);
    browser = await launchBrowser(false);
    gpu = await probeGpu(browser.cdp);
    log(`Preflight hardware WebGL (headful): vendor=${gpu.vendor} renderer=${gpu.renderer}`);
    if (!gpu.ok || !gpu.renderer || isSoftwareRenderer(gpu.renderer)) {
      cleanupBrowser(browser);
      throw new Error(`Software WebGL is not allowed (renderer=${gpu.renderer || gpu.error})`);
    }
  }

  const cdp = browser.cdp;
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: VIEWPORT.width, height: VIEWPORT.height, deviceScaleFactor: VIEWPORT.dpr, mobile: false,
  });

  const events = [];
  cdp.on((method, params) => {
    if (method === 'Runtime.consoleAPICalled') {
      const type = params.type || 'log';
      if (type !== 'error' && type !== 'warning') return;
      const text = (params.args || []).map((a) => (a && (a.value != null ? String(a.value) : (a.description || a.type || '')))).join(' ').slice(0, 1000);
      events.push({ kind: 'console', type, text, ts: Date.now() });
    } else if (method === 'Runtime.exceptionThrown') {
      const d = params.exceptionDetails || {};
      const text = (d.exception && (d.exception.description || d.exception.value)) || d.text || 'exception';
      events.push({ kind: 'exception', text: String(text).slice(0, 1000), ts: Date.now() });
    } else if (method === 'Log.entryAdded') {
      const e = params.entry || {};
      if (e.level === 'error') events.push({ kind: 'log', level: e.level, text: (String(e.text || '') + (e.url ? ' @ ' + e.url : '')).slice(0, 1000), ts: Date.now() });
    }
  });

  const meta = {
    startedAt: new Date().toISOString(),
    baseUrl: BASE_URL,
    browserExecutable: browser.browserPath,
    browserHeadless: browser.headless,
    browserArgs: browser.args || null,
    preflightGpu: gpu,
    viewport: VIEWPORT,
    frameCounts: FRAME_COUNTS,
    scenarios: SCENARIOS.map((s) => s.id),
    nodeVersion: process.version,
    platform: process.platform,
  };
  const results = [];
  try {
    for (const scenario of SCENARIOS) {
      const mark = events.length;
      const res = await runScenario(browser, scenario, events, mark);
      results.push(res);
      // Keep page/server alive even if an individual scenario had an issue.
      if (!res.completed && browser.child.exitCode !== null) {
        log('Browser exited unexpectedly; aborting remaining scenarios.');
        break;
      }
    }
  } finally {
    try { await cdp.send('Browser.close', {}, 3000); } catch (_e) {}
    cleanupBrowser(browser);
    log(`Chrome process tree killed; temp profile removed=${browser.userDataDirRemoved} (${browser.userDataDir})`);
  }

  meta.finishedAt = new Date().toISOString();
  meta.chromeExitCode = browser.child.exitCode;
  meta.userDataDirRemoved = browser.userDataDirRemoved;
  meta.chromePid = browser.child.pid;
  const out = { meta, results };
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  for (const b of [...activeBrowsers]) cleanupBrowser(b);
  console.error('[profile] FATAL:', e && e.stack || e);
  process.exit(1);
});
