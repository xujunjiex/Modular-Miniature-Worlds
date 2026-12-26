/**
 * core/overview/zone01_full_diag.js — 1 区端到端全链路性能诊断（含 JS 子模块毫秒级拆解 + 实时进度弹窗）
 * 纯诊断脚本，不修改任何渲染逻辑或场景资产。
 */
window.__runZone01FullDiag = async function runZone01FullDiag(ctx) {
  'use strict';
  const old = document.getElementById('hk-z01-diag-modal');
  if (old) old.remove();

  const wrap = document.createElement('div');
  wrap.id = 'hk-z01-diag-modal';
  wrap.style.cssText = 'position:fixed;right:16px;top:56px;width:680px;max-width:94vw;max-height:84vh;overflow:auto;z-index:99999;background:rgba(20,24,28,0.96);color:#eef3f6;border:1px solid rgba(255,255,255,0.2);border-radius:12px;padding:14px 16px;font:12px/1.5 ui-monospace,Consolas,monospace;box-shadow:0 12px 36px rgba(0,0,0,0.48);backdrop-filter:blur(8px);';
  wrap.innerHTML = `
    <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;">
      <div style="font-size:14px;font-weight:bold;color:#7ee2b8;">⚡ 1 区全链路性能诊断（含 JS 子模块拆解）</div>
      <button id="hk-z01-diag-close" style="cursor:pointer;background:rgba(255,255,255,0.12);color:#fff;border:none;border-radius:6px;padding:4px 10px;">✕ 关闭</button>
    </div>
    <div id="hk-z01-diag-body" style="color:#cfe3ec;">⏳ 正在初始化诊断环境，请保持画面静止（约 8 秒）...</div>
  `;
  document.body.appendChild(wrap);
  let aborted = false;
  wrap.querySelector('#hk-z01-diag-close').onclick = () => { aborted = true; wrap.remove(); };
  const bodyEl = wrap.querySelector('#hk-z01-diag-body');
  const setStatus = (msg) => { if (bodyEl) bodyEl.innerHTML = `<div style="padding:6px 0;color:#ffd166;">${msg}</div>`; };
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx];
  }
  function statsOf(arr) {
    if (!arr.length) return { p50: 0, p95: 0, max: 0, avg: 0 };
    const s = arr.slice().sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    return {
      p50: +percentile(s, 0.50).toFixed(3),
      p95: +percentile(s, 0.95).toFixed(3),
      max: +s[s.length - 1].toFixed(3),
      avg: +avg.toFixed(3),
    };
  }

  try {
    const c = ctx || window.__HK_DIAG_CTX__ || {};
    const T = c.T || window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
    const ren = c.renderer || (typeof renderer !== 'undefined' && renderer) || window.renderer;
    const scn = c.scene || (typeof scene !== 'undefined' && scene) || window.scene;
    const cam = c.camera || (typeof camera !== 'undefined' && camera) || window.camera;
    const wrd = c.world || (typeof world !== 'undefined' && world) || window.world;
    const ctl = c.controls || (typeof controls !== 'undefined' && controls) || null;
    const animArr = c.animators || ((typeof animators !== 'undefined' && Array.isArray(animators)) ? animators : null);
    const TS = c.TimeSystem || (typeof TimeSystem !== 'undefined' ? TimeSystem : window.TimeSystem);
    const WS = c.WeatherSystem || (typeof WeatherSystem !== 'undefined' ? WeatherSystem : window.WeatherSystem);
    const LBG = c.HKLightBudgetGovernor || window.HKLightBudgetGovernor || null;
    const RT = c.HKRuntime || window.HKRuntime || null;
    const propUpdaters = Array.isArray(window.__HIKARI_PROP_UPDATERS) ? window.__HIKARI_PROP_UPDATERS : [];

    if (!T || !ren || !scn || !cam) {
      throw new Error(`未找到核心实例: T=${!!T}, renderer=${!!ren}, scene=${!!scn}, camera=${!!cam}`);
    }

    const gl = ren.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const unmaskedRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const isSoftware = /SwiftShader|llvmpipe|Software|Basic Render/i.test(String(unmaskedRenderer));
    const cv = ren.domElement;
    const dprNow = ren.getPixelRatio();

    const envSummary = {
      url: location.href,
      gpuRenderer: unmaskedRenderer,
      softwareFallback: isSoftware,
      windowDPR: window.devicePixelRatio || 1,
      rendererDPR: +dprNow.toFixed(3),
      physicalPixels: `${cv.width}x${cv.height} (${((cv.width * cv.height) / 1e6).toFixed(2)} MP)`,
      shadowEnabled: !!ren.shadowMap.enabled,
      shadowAutoUpdate: !!ren.shadowMap.autoUpdate,
      animatorsCount: animArr ? animArr.length : 0,
      propUpdatersCount: propUpdaters.length,
    };

    ren.render(scn, cam);
    const renderInfo = {
      drawCalls: ren.info.render.calls,
      triangles: ren.info.render.triangles,
      geometries: ren.info.memory.geometries,
      textures: ren.info.memory.textures,
      programs: Array.isArray(ren.info.programs) ? ren.info.programs.length : 0,
    };

    const prevLoopPaused = window.__HK_MODULAR_EDIT_PAUSED;

    // ---------- 1) 真实主循环 rAF 帧间隔 ----------
    setStatus('⏳ [1/4] 测量真实主循环 rAF 间隔...');
    const rafRealSamples = [];
    let prevT = performance.now();
    const tRealStart = performance.now();
    for (let i = 0; i < 20; i++) {
      if (aborted) break;
      if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
      await new Promise((r) => requestAnimationFrame((now) => {
        if (i >= 3) rafRealSamples.push(now - prevT);
        prevT = now;
        r();
      }));
      if (rafRealSamples.length >= 6 && performance.now() - tRealStart > 1000) break;
    }
    const rafReal = statsOf(rafRealSamples);

    // 暂停主循环内部逻辑，单独隔离 JS 子模块
    window.__HK_MODULAR_EDIT_PAUSED = true;

    // ---------- 2) 空 rAF 节拍（验证是否是浏览器/显示器本身限帧） ----------
    setStatus('⏳ [2/4] 测量暂停逻辑后的空 rAF 间隔...');
    const rafIdleSamples = [];
    prevT = performance.now();
    for (let i = 0; i < 20; i++) {
      if (aborted) break;
      await new Promise((r) => requestAnimationFrame((now) => {
        if (i >= 3) rafIdleSamples.push(now - prevT);
        prevT = now;
        r();
      }));
    }
    const rafIdle = statsOf(rafIdleSamples);

    // ---------- 3) JS 子模块毫秒级拆解 ----------
    setStatus('⏳ [3/4] 逐项拆解 JS 子模块耗时（TimeSystem / WeatherSystem / propUpdaters / animators / lightGovernor）...');
    const SAMPLE_N = 15;
    const playerPos = (ctl && ctl.target) ? { x: ctl.target.x, y: ctl.target.y, z: ctl.target.z } : { x: 0, y: 0, z: 0 };

    function benchFn(name, note, fn, iters = SAMPLE_N) {
      const samples = [];
      let errStr = '';
      for (let i = 0; i < iters; i++) {
        const t0 = performance.now();
        try { fn(i); } catch (e) { errStr = String(e && e.message ? e.message : e); }
        samples.push(performance.now() - t0);
      }
      const st = statsOf(samples);
      return {
        模块: name,
        P50_ms: st.p50,
        P95_ms: st.p95,
        Max_ms: st.max,
        说明: errStr ? `ERR:${errStr}` : note,
      };
    }

    const baseElapsed = performance.now() * 0.001;
    const jsBreakdown = [];

    if (TS && typeof TS.tick === 'function') {
      jsBreakdown.push(benchFn('TimeSystem.tick', '含太阳轨迹+DOM _updateHud+publishFrame', (i) => TS.tick(0.016)));
    }
    if (WS && typeof WS.tick === 'function') {
      jsBreakdown.push(benchFn('WeatherSystem.tick', '天气过渡+雨雪粒子位置更新', (i) => WS.tick(0.016, baseElapsed + i * 0.016)));
    }
    if (RT && RT.envDirector && typeof RT.envDirector.publishFrame === 'function') {
      const snap = { time: baseElapsed, windStrength: 0.15, rainLevel: 0, wetness: 0, snowCover: 0, nightK: 0, sunsetK: 0, season: 'summer', waterLevel: 0.24 };
      jsBreakdown.push(benchFn('envDirector.publishFrame', '独立环境快照广播', () => RT.envDirector.publishFrame(snap)));
    }
    if (RT && RT.lifecycle && typeof RT.lifecycle.tickUpdaters === 'function') {
      jsBreakdown.push(benchFn('lifecycle.tickUpdaters (总)', `${propUpdaters.length} 个动态道具`, (i) => {
        RT.lifecycle.tickUpdaters(0.016, { elapsed: baseElapsed + i * 0.016, still: false, playerPos });
      }));
    }
    if (animArr && animArr.length) {
      jsBreakdown.push(benchFn('animators (总)', `${animArr.length} 个每帧动画回调`, (i) => {
        const t = baseElapsed + i * 0.016;
        for (let ai = 0; ai < animArr.length; ai++) {
          try { animArr[ai](t); } catch (_e) {}
        }
      }));
    }
    if (RT && RT.overviewInteract && typeof RT.overviewInteract.tick === 'function') {
      jsBreakdown.push(benchFn('overviewInteract.tick', '机械缓动交互', () => RT.overviewInteract.tick(0.016)));
    }
    if (RT && RT.colliderRegistry && typeof RT.colliderRegistry.tick === 'function') {
      jsBreakdown.push(benchFn('colliderRegistry.tick', '碰撞体线框同步', () => RT.colliderRegistry.tick(0.016)));
    }
    if (window.HKModularEdit && typeof window.HKModularEdit.tick === 'function') {
      jsBreakdown.push(benchFn('HKModularEdit.tick', '编辑模式呼吸高亮', (i) => window.HKModularEdit.tick(baseElapsed + i * 0.016)));
    }
    if (LBG && typeof LBG.tick === 'function') {
      jsBreakdown.push(benchFn('HKLightBudgetGovernor.tick', '局部灯光池距离排序与同步', () => LBG.tick(0.016, cam)));
    }
    if (ctl && typeof ctl.update === 'function') {
      jsBreakdown.push(benchFn('controls.update()', 'OrbitControls 阻尼计算', () => ctl.update()));
    }
    jsBreakdown.push(benchFn('renderer.render (纯CPU)', '不含 gl.finish()，仅 JS 提交命令', () => ren.render(scn, cam), 10));
    jsBreakdown.push(benchFn('renderer.render (+gl.finish)', '含 GPU 等待的完整单帧渲染', () => { ren.render(scn, cam); gl.finish(); }, 8));

    jsBreakdown.sort((a, b) => b.P50_ms - a.P50_ms);

    // ---------- 4) 细拆每个 propUpdater 与每个 animator 的耗时 Top 8 ----------
    setStatus('⏳ [4/4] 细拆单个最慢 propUpdater 与 animator...');
    const propDetails = [];
    const uCtx = { elapsed: baseElapsed + 0.1, playerPos, dt: 0.016 };
    for (let i = 0; i < propUpdaters.length; i++) {
      const r = propUpdaters[i];
      if (!r || !r.userData) continue;
      const ud = r.userData;
      const fnList = [];
      if (typeof ud.update === 'function') fnList.push(() => ud.update(0.016, uCtx));
      if (typeof ud.__streetTick === 'function') fnList.push(() => ud.__streetTick(0.016, uCtx));
      if (typeof ud.__tabletopExtraTick === 'function') fnList.push(() => ud.__tabletopExtraTick(0.016, uCtx));
      if (!fnList.length) continue;
      const samples = [];
      for (let k = 0; k < 8; k++) {
        uCtx.elapsed += 0.016;
        const t0 = performance.now();
        for (let fi = 0; fi < fnList.length; fi++) { try { fnList[fi](); } catch (_e) {} }
        samples.push(performance.now() - t0);
      }
      const st = statsOf(samples);
      propDetails.push({
        索引: i,
        名称: r.name || 'unnamed',
        资产源: ud.propSource || '',
        P50_ms: st.p50,
        Max_ms: st.max,
      });
    }
    propDetails.sort((a, b) => b.P50_ms - a.P50_ms);

    const animDetails = [];
    if (animArr && animArr.length) {
      for (let i = 0; i < animArr.length; i++) {
        const fn = animArr[i];
        if (typeof fn !== 'function') continue;
        const samples = [];
        for (let k = 0; k < 8; k++) {
          const t0 = performance.now();
          try { fn(baseElapsed + k * 0.016); } catch (_e) {}
          samples.push(performance.now() - t0);
        }
        const st = statsOf(samples);
        const src = String(fn).replace(/\s+/g, ' ').slice(0, 72);
        animDetails.push({
          索引: i,
          P50_ms: st.p50,
          Max_ms: st.max,
          函数摘要: src,
        });
      }
      animDetails.sort((a, b) => b.P50_ms - a.P50_ms);
    }

    // ---------- 5) 深入拆解野生动物内部 animators（定位 animators[41] 的 81.5ms 真凶）----------
    const wildlifeDetails = [];
    const wlRoot = window.__HIKARI_WILDLIFE_V3__;
    const wlAnims = (wlRoot && Array.isArray(wlRoot.internalAnimators)) ? wlRoot.internalAnimators : null;
    if (wlAnims && wlAnims.length) {
      for (let i = 0; i < wlAnims.length; i++) {
        const fn = wlAnims[i];
        if (typeof fn !== 'function') continue;
        const samples = [];
        for (let k = 0; k < 8; k++) {
          const t0 = performance.now();
          try { fn(baseElapsed + k * 0.016); } catch (_e) {}
          samples.push(performance.now() - t0);
        }
        const st = statsOf(samples);
        wildlifeDetails.push({
          索引: i,
          P50_ms: st.p50,
          Max_ms: st.max,
          函数摘要: String(fn).replace(/\s+/g, ' ').slice(0, 96),
        });
      }
      wildlifeDetails.sort((a, b) => b.P50_ms - a.P50_ms);
    }

    // 恢复主循环
    window.__HK_MODULAR_EDIT_PAUSED = prevLoopPaused;
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
    if (aborted) return;

    const totalJsP50 = jsBreakdown
      .filter((x) => !x.模块.startsWith('renderer.render') && !x.模块.startsWith('envDirector.publishFrame'))
      .reduce((acc, x) => acc + x.P50_ms, 0);

    const findings = [];
    findings.push(`真实主循环 rAF P50 = ${rafReal.p50}ms (P95=${rafReal.p95}ms)，暂停逻辑空 rAF P50 = ${rafIdle.p50}ms。`);
    findings.push(`JS 子模块总计 P50 ≈ ${totalJsP50.toFixed(2)}ms；最慢子模块：${jsBreakdown[0] ? `${jsBreakdown[0].模块} (${jsBreakdown[0].P50_ms}ms)` : '—'}。`);
    if (wildlifeDetails.length) {
      findings.push(`野生动物内部最慢回调：#${wildlifeDetails[0].索引} (${wildlifeDetails[0].P50_ms}ms)`);
    }

    window.__Z01_JS_DIAG__ = {
      timestamp: new Date().toISOString(),
      env: envSummary,
      renderInfo,
      rafReal,
      rafIdle,
      totalJsP50: +totalJsP50.toFixed(3),
      jsBreakdown,
      slowPropUpdaters: propDetails.slice(0, 10),
      slowAnimators: animDetails.slice(0, 10),
      slowWildlifeAnimators: wildlifeDetails.slice(0, 10),
      findings,
    };

    const mkRows = (arr, cols) => arr.map((r) => `<tr>${cols.map((col, idx) => {
      const val = r[col];
      const align = idx === 0 || col === '说明' || col === '函数摘要' || col === '名称' || col === '资产源' ? 'left' : 'right';
      const color = col === 'P50_ms' ? (val >= 5 ? '#ff6b6b' : (val >= 1 ? '#ffd166' : '#7ee2b8')) : '#e6eef2';
      return `<td style="padding:3px 6px;text-align:${align};border-bottom:1px solid rgba(255,255,255,0.07);color:${color};max-width:220px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${esc(val)}">${esc(val)}</td>`;
    }).join('')}</tr>`).join('');

    const wlTableHtml = wildlifeDetails.length ? `
      <div style="font-weight:bold;margin:6px 0 4px;color:#ff9b85;">🎯 2b. 野生动物内部回调拆解（Top 8，定位 81.5ms 真凶）</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
        <thead><tr style="color:#9db4c0;"><th style="text-align:right;padding:3px 6px;">#</th><th style="text-align:right;padding:3px 6px;">P50</th><th style="text-align:right;padding:3px 6px;">Max</th><th style="text-align:left;padding:3px 6px;">函数摘要</th></tr></thead>
        <tbody>${mkRows(wildlifeDetails.slice(0, 8), ['索引', 'P50_ms', 'Max_ms', '函数摘要'])}</tbody>
      </table>` : '';

    bodyEl.innerHTML = `
      <div style="margin-bottom:8px;">
        <button id="hk-z01-diag-copy" style="cursor:pointer;background:#2d8a68;color:#fff;border:none;border-radius:6px;padding:6px 12px;font-weight:bold;">📋 复制完整 JS 拆解 JSON</button>
      </div>
      <div style="background:rgba(255,255,255,0.06);padding:8px 10px;border-radius:8px;margin-bottom:10px;">
        <div><b>真实 rAF：</b>P50=${rafReal.p50}ms / P95=${rafReal.p95}ms | <b>暂停空 rAF：</b>P50=${rafIdle.p50}ms</div>
        <div><b>JS 总计(估算)：</b>${totalJsP50.toFixed(2)}ms | <b>DrawCalls：</b>${renderInfo.drawCalls} | <b>三角面：</b>${renderInfo.triangles}</div>
        <div style="margin-top:4px;color:#ffb4a2;">${findings.map(esc).join('<br>')}</div>
      </div>
      <div style="font-weight:bold;margin:6px 0 4px;color:#a8dadc;">1. JS 主循环子模块毫秒级拆解（按 P50 降序）</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
        <thead><tr style="color:#9db4c0;"><th style="text-align:left;padding:3px 6px;">模块</th><th style="text-align:right;padding:3px 6px;">P50</th><th style="text-align:right;padding:3px 6px;">P95</th><th style="text-align:right;padding:3px 6px;">Max</th><th style="text-align:left;padding:3px 6px;">说明</th></tr></thead>
        <tbody>${mkRows(jsBreakdown, ['模块', 'P50_ms', 'P95_ms', 'Max_ms', '说明'])}</tbody>
      </table>
      ${wlTableHtml}
      <div style="font-weight:bold;margin:6px 0 4px;color:#a8dadc;">2. Top 8 最慢单个 animator 回调</div>
      <table style="width:100%;border-collapse:collapse;margin-bottom:10px;">
        <thead><tr style="color:#9db4c0;"><th style="text-align:right;padding:3px 6px;">#</th><th style="text-align:right;padding:3px 6px;">P50</th><th style="text-align:right;padding:3px 6px;">Max</th><th style="text-align:left;padding:3px 6px;">函数摘要</th></tr></thead>
        <tbody>${mkRows(animDetails.slice(0, 8), ['索引', 'P50_ms', 'Max_ms', '函数摘要'])}</tbody>
      </table>
      <div style="font-weight:bold;margin:6px 0 4px;color:#a8dadc;">3. Top 8 最慢单个 propUpdater</div>
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr style="color:#9db4c0;"><th style="text-align:left;padding:3px 6px;">名称</th><th style="text-align:left;padding:3px 6px;">资产源</th><th style="text-align:right;padding:3px 6px;">P50</th><th style="text-align:right;padding:3px 6px;">Max</th></tr></thead>
        <tbody>${mkRows(propDetails.slice(0, 8), ['名称', '资产源', 'P50_ms', 'Max_ms'])}</tbody>
      </table>
    `;
    bodyEl.querySelector('#hk-z01-diag-copy').onclick = async (e) => {
      const btn = e.currentTarget;
      const txt = JSON.stringify(window.__Z01_JS_DIAG__, null, 2);
      try {
        await navigator.clipboard.writeText(txt);
      } catch (_err) {
        const ta = document.createElement('textarea');
        ta.value = txt;
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        ta.remove();
      }
      btn.textContent = '✅ 已复制，可直接粘贴发给我';
      setTimeout(() => { btn.textContent = '📋 复制完整 JS 拆解 JSON'; }, 2500);
    };
  } catch (err) {
    bodyEl.innerHTML = `<div style="color:#ff8a75;white-space:pre-wrap;">❌ 诊断脚本运行出错：\n${esc(err && err.stack ? err.stack : err)}</div>`;
  }
};
