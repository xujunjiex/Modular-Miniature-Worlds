#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const http = require('http');
const path = require('path');
const { spawn } = require('child_process');

const ROOT = path.resolve(__dirname, '..');
const HTTP_PORT = 8768;
const CDP_PORT = 9232;
const CHROME_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
];

function findBrowser() {
  for (const p of CHROME_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('No Chrome/Edge executable found');
}

function httpGetJson(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let data = '';
      res.on('data', (c) => { data += c; });
      res.on('end', () => {
        try { resolve(JSON.parse(data)); }
        catch (e) { reject(new Error(`Invalid JSON from ${url}: ${data.slice(0, 120)}`)); }
      });
    });
    req.on('error', reject);
    req.setTimeout(5000, () => { req.destroy(new Error(`Timeout: ${url}`)); });
  });
}

function waitForUrl(url, timeoutMs = 15000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    function attempt() {
      const req = http.get(url, (res) => { res.resume(); resolve(); });
      req.on('error', () => {
        if (Date.now() - start > timeoutMs) reject(new Error(`Timed out waiting for ${url}`));
        else setTimeout(attempt, 250);
      });
      req.setTimeout(2000, () => req.destroy());
    }
    attempt();
  });
}

async function connectCDP(wsUrl) {
  const WS = global.WebSocket;
  if (!WS) throw new Error('Node >= 22 global WebSocket required');
  const ws = new WS(wsUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener('open', resolve, { once: true });
    ws.addEventListener('error', (e) => reject(new Error(`WS error: ${e.message || e}`)), { once: true });
  });
  let seq = 1;
  const pending = new Map();
  ws.addEventListener('message', (ev) => {
    const msg = JSON.parse(String(ev.data));
    if (msg.method === 'Runtime.consoleAPICalled') {
      const txt = (msg.params.args || []).map((a) => a.value != null ? String(a.value) : (a.description || '')).join(' ');
      console.log('[PAGE]', txt);
    }
    if (msg.id && pending.has(msg.id)) {
      const { resolve, reject } = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
      else resolve(msg.result);
    }
  });
  return {
    send(method, params = {}) {
      const id = seq++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    close() { ws.close(); },
  };
}

async function evalInPage(cdp, expression) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (res.exceptionDetails) {
    const msg = res.exceptionDetails.exception
      ? (res.exceptionDetails.exception.description || res.exceptionDetails.exception.value)
      : res.exceptionDetails.text;
    throw new Error(`Page eval exception: ${msg}`);
  }
  return res.result ? res.result.value : undefined;
}

async function main() {
  const browserPath = findBrowser();
  const serverProc = spawn('python', ['-u', 'tools/dev_server.py', '--port', String(HTTP_PORT), '--no-open'], {
    cwd: ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let chromeProc = null;
  let cdp = null;

  try {
    await waitForUrl(`http://127.0.0.1:${HTTP_PORT}/`, 15000);

    const chromeTmpRoot = path.resolve(__dirname, '..', 'tmp', 'chrome-profiles');
    fs.mkdirSync(chromeTmpRoot, { recursive: true });
    const userDataDir = fs.mkdtempSync(path.join(chromeTmpRoot, 'hk-audit-chrome-'));
    let chromeErr = '';
    chromeProc = spawn(browserPath, [
      '--headless=new',
      `--remote-debugging-port=${CDP_PORT}`,
      '--remote-debugging-address=127.0.0.1',
      `--user-data-dir=${userDataDir}`,
      '--window-size=480,300',
      '--no-sandbox',
      '--no-first-run',
      '--no-default-browser-check',
      '--ignore-gpu-blocklist',
      '--enable-webgl',
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      'about:blank',
    ], { stdio: ['ignore', 'pipe', 'pipe'] });
    chromeProc.stderr.on('data', (d) => { chromeErr += String(d); });

    try {
      await waitForUrl(`http://127.0.0.1:${CDP_PORT}/json/version`, 15000);
    } catch (e) {
      throw new Error(`${e.message}\n[CHROME_STDERR]\n${chromeErr.slice(0, 1200)}`);
    }

    const targets = await httpGetJson(`http://127.0.0.1:${CDP_PORT}/json/list`);
    const pageTarget = targets.find((t) => t.type === 'page') || targets[0];
    if (!pageTarget || !pageTarget.webSocketDebuggerUrl) throw new Error('No inspectable page target');

    cdp = await connectCDP(pageTarget.webSocketDebuggerUrl);
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 480, height: 300, deviceScaleFactor: 1, mobile: false,
    });

    await cdp.send('Page.navigate', { url: `http://127.0.0.1:${HTTP_PORT}/` });

    const ready = await evalInPage(cdp, `
      new Promise((resolve, reject) => {
        const t0 = Date.now();
        function check() {
          if (window.HKLightingFX && typeof window.HKLightingFX.renderWithDepthTruncation === 'function'
              && typeof renderer !== 'undefined' && typeof scene !== 'undefined' && typeof camera !== 'undefined'
              && window.HKLightingFX.getVolumetricZones().length >= 2) {
            const gl = renderer.getContext();
            const dbg = gl.getExtension('WEBGL_debug_renderer_info');
            setTimeout(() => resolve({
              zones: window.HKLightingFX.getVolumetricZones().map(z => ({ id: z.id, bounds: z.bounds })),
              isWebGL2: !!(renderer.capabilities && renderer.capabilities.isWebGL2),
              gpu: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
              shaderErrors: (window.__HK_SHADER_ERRORS || []).slice(),
            }), 400);
          } else if (Date.now() - t0 > 35000) {
            reject(new Error('Scene boot timeout'));
          } else {
            setTimeout(check, 250);
          }
        }
        check();
      })
    `);

    console.log('[BOOT] WebGL2:', ready.isWebGL2, '| GPU:', ready.gpu);
    console.log('[ZONES]', JSON.stringify(ready.zones));
    if (ready.shaderErrors.length > 0) console.error('[SHADER_ERRORS_ON_BOOT]', ready.shaderErrors);

    await evalInPage(cdp, `
      window.__hkAuditMode = function(mode) {
        const T = DioramaThree.THREE;
        const gl = renderer.getContext();
        if (window.HKRenderLoop && typeof window.HKRenderLoop.setPaused === 'function') {
          window.HKRenderLoop.setPaused(true);
        }
        if (window.WeatherSystem && typeof window.WeatherSystem.setMode === 'function') {
          window.WeatherSystem.setMode('clear');
        }
        if (window.TimeSystem && typeof window.TimeSystem.setTime === 'function') {
          window.TimeSystem.setTime(22.5);
          if (typeof window.TimeSystem.tick === 'function') window.TimeSystem.tick(0.016);
        } else if (typeof TimeSystem !== 'undefined' && TimeSystem.setTime) {
          TimeSystem.setTime(22.5);
        }

        function setCam(pos, target, zoom) {
          camera.position.set(pos[0], pos[1], pos[2]);
          camera.zoom = zoom;
          camera.updateProjectionMatrix();
          if (typeof controls !== 'undefined' && controls) {
            controls.target.set(target[0], target[1], target[2]);
            controls.update();
          } else {
            camera.lookAt(target[0], target[1], target[2]);
          }
          camera.updateMatrixWorld(true);
        }

        function renderAndRead(label, quality) {
          const t0 = performance.now();
          console.log('renderAndRead start:', label, quality);
          window.HKLightingFX.setQuality(quality);
          window.HKLightingFX.tick(0.016, 12.0);
          window.HKLightingFX.renderWithDepthTruncation(renderer, scene, camera);
          const w = gl.drawingBufferWidth;
          const h = gl.drawingBufferHeight;
          const buf = new Uint8Array(w * h * 4);
          gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, buf);
          console.log('renderAndRead done:', label, quality, (performance.now() - t0).toFixed(1) + 'ms', 'glErr=' + gl.getError());
          return { w, h, buf };
        }

        function projectWorldToPx(wx, wy, wz, w, h) {
          const v = new T.Vector3(wx, wy, wz).project(camera);
          const px = Math.round((v.x * 0.5 + 0.5) * w);
          const py = Math.round((v.y * 0.5 + 0.5) * h);
          return [px, py];
        }

        function samplePatchDelta(frameOn, frameOff, px, py, radius) {
          const w = frameOn.w, h = frameOn.h;
          let maxD = 0, sumD = 0, cnt = 0;
          for (let dy = -radius; dy <= radius; dy++) {
            for (let dx = -radius; dx <= radius; dx++) {
              const x = px + dx, y = py + dy;
              if (x < 0 || x >= w || y < 0 || y >= h) continue;
              const idx = (y * w + x) * 4;
              const dr = Math.abs(frameOn.buf[idx] - frameOff.buf[idx]);
              const dg = Math.abs(frameOn.buf[idx + 1] - frameOff.buf[idx + 1]);
              const db = Math.abs(frameOn.buf[idx + 2] - frameOff.buf[idx + 2]);
              const d = Math.max(dr, dg, db);
              if (d > maxD) maxD = d;
              sumD += d;
              cnt++;
            }
          }
          return { maxD, meanD: cnt ? Number((sumD / cnt).toFixed(2)) : 0, px, py };
        }

        function scanWorldPoints(frameOn, frameOff, pts, radius) {
          let overallMax = 0, overallSum = 0;
          const details = [];
          for (const [wx, wy, wz] of pts) {
            const [px, py] = projectWorldToPx(wx, wy, wz, frameOn.w, frameOn.h);
            const r = samplePatchDelta(frameOn, frameOff, px, py, radius);
            if (r.maxD > overallMax) overallMax = r.maxD;
            overallSum += r.meanD;
            details.push({ w: [wx, wy, wz], px, py, maxD: r.maxD, meanD: r.meanD });
          }
          return { maxD: overallMax, meanD: Number((overallSum / Math.max(1, pts.length)).toFixed(2)), details };
        }

        window.HKLightingFX.setDepthMode(mode);
        for (let ek = 0; ek < 8 && gl.getError() !== gl.NO_ERROR; ek++) {}

        // View 1: Zone 01 Night (image_88e199.jpg)
        setCam([0.5, 4.2, 26.0], [-0.5, 3.0, -2.5], 2.15);
        const z1Off = renderAndRead('z1', 'off');
        const z1On = renderAndRead('z1', 'high');

        const z1Sky = scanWorldPoints(z1On, z1Off, [
          [2.15, 5.55, -3.50], [2.45, 5.20, -3.80], [2.85, 5.60, -3.20], [2.05, 6.10, -2.50], [3.10, 5.40, -4.00],
        ], 4);

        const z1BeamPts = [];
        for (let x = -3.0; x <= 0.8; x += 0.65) {
          for (let y = 1.6; y <= 5.4; y += 0.75) z1BeamPts.push([x, y, -1.8]);
        }
        const z1Beam = scanWorldPoints(z1On, z1Off, z1BeamPts, 2);

        // View 2: Zone 02 Night (image_88e1fa.jpg)
        setCam([10.5, 9.8, 12.5], [10.4, 4.4, -3.2], 3.10);
        const z2Off = renderAndRead('z2', 'off');
        const z2On = renderAndRead('z2', 'high');

        const z2IntactRoof = scanWorldPoints(z2On, z2Off, [
          [10.35, 6.76, -2.65], [10.95, 6.66, -2.35], [11.55, 6.60, -2.15], [10.80, 6.92, -3.20], [11.40, 6.88, -3.10],
        ], 3);
        const z2FlatRoof = scanWorldPoints(z2On, z2Off, [
          [12.45, 6.22, -3.60], [12.90, 6.22, -3.20], [13.20, 6.22, -4.10],
        ], 4);
        const z2FloorSlab = scanWorldPoints(z2On, z2Off, [
          [9.10, 2.52, -1.16], [9.80, 2.52, -1.16], [10.60, 2.52, -1.16],
        ], 2);

        const z2BeamPts = [];
        for (let x = 8.25; x <= 9.55; x += 0.32) {
          for (let y = 3.1; y <= 5.8; y += 0.55) z2BeamPts.push([x, y, -2.5]);
        }
        const z2Beam = scanWorldPoints(z2On, z2Off, z2BeamPts, 2);

        const syncPx = new Uint8Array(4);
        window.HKLightingFX.setQuality('high');
        window.HKLightingFX.tick(0.016, 12.0);
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
        const tBench0 = performance.now();
        for (let f = 0; f < 4; f++) {
          window.HKLightingFX.renderWithDepthTruncation(renderer, scene, camera);
        }
        gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, syncPx);
        const avgMs = Number(((performance.now() - tBench0) / 4).toFixed(2));
        const glErr = gl.getError();

        return {
          mode,
          avgMs,
          glErr,
          shaderErrors: (window.__HK_SHADER_ERRORS || []).slice(),
          z1SkyMaxD: z1Sky.maxD,
          z1BeamMaxD: z1Beam.maxD,
          z2IntactRoofMaxD: z2IntactRoof.maxD,
          z2FlatRoofMaxD: z2FlatRoof.maxD,
          z2FloorSlabMaxD: z2FloorSlab.maxD,
          z2BeamMaxD: z2Beam.maxD,
          z2IntactRoofDetails: z2IntactRoof.details,
          z2FloorSlabDetails: z2FloorSlab.details,
        };
      };
      true;
    `);

    console.log('[RUN] Mode A: prepass ...');
    const resPrepass = await evalInPage(cdp, `window.__hkAuditMode('prepass')`);
    console.log('[RESULT prepass]', JSON.stringify(resPrepass, null, 2));

    console.log('[RUN] Mode B: msaa_rt ...');
    const resMsaa = await evalInPage(cdp, `window.__hkAuditMode('msaa_rt')`);
    console.log('[RESULT msaa_rt]', JSON.stringify(resMsaa, null, 2));

    const p = resPrepass;
    const failures = [];
    if (p.shaderErrors.length > 0) failures.push(`Shader errors: ${p.shaderErrors.join('; ')}`);
    if (p.glErr !== 0) failures.push(`WebGL error code: ${p.glErr}`);
    if (p.z1SkyMaxD > 0) failures.push(`Zone 01 east sky above overpass ΔRGB=${p.z1SkyMaxD} (expected 0)`);
    if (p.z2IntactRoofMaxD > 0) failures.push(`Zone 02 intact corrugated roof ΔRGB=${p.z2IntactRoofMaxD} (expected 0)`);
    if (p.z2FlatRoofMaxD > 0) failures.push(`Zone 02 flat roof under water tank ΔRGB=${p.z2FlatRoofMaxD} (expected 0)`);
    if (p.z2FloorSlabMaxD > 0) failures.push(`Zone 02 3F concrete floor slab ΔRGB=${p.z2FloorSlabMaxD} (expected 0)`);
    if (p.z1BeamMaxD < 8) failures.push(`Zone 01 interior banyan beam too weak ΔRGB=${p.z1BeamMaxD} (expected >= 8)`);
    if (p.z2BeamMaxD < 8) failures.push(`Zone 02 interior broken-roof beam too weak ΔRGB=${p.z2BeamMaxD} (expected >= 8)`);

    if (failures.length > 0) {
      console.error('\n[FAIL] Volumetric Render Pixel-Diff Audit:');
      for (const f of failures) console.error('  -', f);
      process.exitCode = 1;
    } else {
      console.log('\n[PASS] Volumetric Render Pixel-Diff Audit: ALL forbidden ROIs ΔRGB == 0, interior beams visible!');
    }
  } finally {
    if (cdp) try { cdp.close(); } catch (_) {}
    if (chromeProc) try { chromeProc.kill(); } catch (_) {}
    if (serverProc) try { serverProc.kill(); } catch (_) {}
  }
}

main().catch((err) => {
  console.error('[FATAL]', err && err.stack ? err.stack : err);
  process.exit(1);
});
