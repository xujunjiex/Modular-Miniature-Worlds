/**
 * tools/zone01_full_diag.js — 1 区端到端全链路性能二分隔离诊断脚本（完全无损，不改写任何源文件）
 *
 * 使用方式（在本地 dev_server.py 1 区预览页打开浏览器 F12 -> Console，粘贴运行）：
 *   fetch('/tools/zone01_full_diag.js').then(r => r.text()).then(eval);
 *
 * 诊断结束后结果保存在 window.__Z01_DIAG_REPORT__，可直接截图或复制汇总表反馈。
 */
(async function runZone01FullDiag() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const ren = (typeof renderer !== 'undefined' && renderer) || window.renderer;
  const scn = (typeof scene !== 'undefined' && scene) || window.scene;
  const cam = (typeof camera !== 'undefined' && camera) || window.camera;
  const wrd = (typeof world !== 'undefined' && world) || window.world;

  if (!T || !ren || !scn || !cam) {
    console.error('[Z01-Diag] 未找到 renderer / scene / camera，请确认当前在 1 区预览页运行。');
    return;
  }

  console.log('%c[Z01-Diag] 开始 1 区全链路性能诊断（硬件上下文 -> 场景结构 -> 120 帧二分隔离实验）...', 'color:#2d8a68;font-weight:bold;font-size:13px');

  // 1) 硬件渲染器与画布物理上下文
  const gl = ren.getContext();
  const dbg = gl.getExtension('WEBGL_debug_renderer_info');
  const unmaskedVendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
  const unmaskedRenderer = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
  const isSoftware = /SwiftShader|llvmpipe|Software|Basic Render/i.test(String(unmaskedRenderer));
  const isIntegrated = /Intel|UHD|Iris|HD Graphics|Radeon\(TM\) Graphics|Apple M/i.test(String(unmaskedRenderer));
  const cv = ren.domElement;
  const dprNow = ren.getPixelRatio();
  const shadowLights = [];
  let totalLights = 0;
  scn.traverse((o) => {
    if (o && o.isLight) {
      totalLights++;
      if (o.castShadow) {
        shadowLights.push({
          name: o.name || o.type,
          type: o.type,
          mapSize: o.shadow && o.shadow.mapSize ? `${o.shadow.mapSize.x}x${o.shadow.mapSize.y}` : 'n/a',
        });
      }
    }
  });

  const envSummary = {
    url: location.href,
    isLocalDev: !!window.HIKARI_LOCAL_DEV,
    gpuVendor: unmaskedVendor,
    gpuRenderer: unmaskedRenderer,
    softwareFallback: isSoftware,
    integratedGPU: isIntegrated,
    windowDPR: window.devicePixelRatio || 1,
    rendererDPR: +dprNow.toFixed(3),
    cssSize: `${cv.clientWidth}x${cv.clientHeight}`,
    physicalPixels: `${cv.width}x${cv.height} (${((cv.width * cv.height) / 1e6).toFixed(2)} MP)`,
    antialias: !!(gl.getContextAttributes && gl.getContextAttributes().antialias),
    shadowEnabled: !!ren.shadowMap.enabled,
    shadowAutoUpdate: !!ren.shadowMap.autoUpdate,
    shadowType: ren.shadowMap.type,
    totalLights,
    shadowCastingLights: shadowLights.length,
    shadowLightDetails: shadowLights,
    animatorsCount: (typeof animators !== 'undefined' && Array.isArray(animators)) ? animators.length : 'n/a',
    propUpdatersCount: Array.isArray(window.__HIKARI_PROP_UPDATERS) ? window.__HIKARI_PROP_UPDATERS.length : 0,
  };

  console.group('1. 硬件渲染上下文与管线配置');
  console.table(Object.entries(envSummary).filter(([k]) => k !== 'shadowLightDetails').map(([k, v]) => ({ 指标: k, 当前值: String(v) })));
  if (isSoftware) {
    console.warn('⚠️ 检测到软件渲染（SwiftShader / llvmpipe）！浏览器未启用硬件 GPU 加速，这会直接导致任何 3D 场景卡顿。');
  }
  console.groupEnd();

  // 2) 全场景 renderer.info 基线
  ren.render(scn, cam);
  const renderInfo = {
    drawCalls: ren.info.render.calls,
    triangles: ren.info.render.triangles,
    lines: ren.info.render.lines,
    points: ren.info.render.points,
    geometries: ren.info.memory.geometries,
    textures: ren.info.memory.textures,
    programs: Array.isArray(ren.info.programs) ? ren.info.programs.length : 0,
  };
  console.group('2. renderer.info 全量基线');
  console.table([renderInfo]);
  console.groupEnd();

  // 3) 按一级场景分组统计 Mesh / 三角面 / 材质 / 阴影 / 透明过绘制
  function analyzeSubtree(rootObj, label) {
    let meshes = 0, instanced = 0, tris = 0, castShadow = 0, transparent = 0, alphaTest = 0, doubleSide = 0;
    const matSet = new Set();
    if (rootObj) {
      rootObj.traverse((o) => {
        if (!o || !o.visible || !o.isMesh || !o.geometry) return;
        const g = o.geometry;
        const count = o.isInstancedMesh ? (o.count || 0) : 1;
        if (o.isInstancedMesh) instanced++; else meshes++;
        const rawTris = g.index ? (g.index.count / 3) : ((g.attributes && g.attributes.position) ? (g.attributes.position.count / 3) : 0);
        tris += Math.round(rawTris * count);
        if (o.castShadow) castShadow++;
        const mats = Array.isArray(o.material) ? o.material : [o.material];
        for (const m of mats) {
          if (!m) continue;
          matSet.add(m.uuid);
          if (m.transparent) transparent++;
          if (m.alphaTest && m.alphaTest > 0) alphaTest++;
          if (m.side === T.DoubleSide) doubleSide++;
        }
      });
    }
    return {
      分组: label,
      可见: rootObj ? !!rootObj.visible : false,
      Mesh数: meshes,
      Instanced数: instanced,
      三角面: tris,
      独立Material: matSet.size,
      castShadow: castShadow,
      transparent: transparent,
      alphaTest: alphaTest,
      DoubleSide: doubleSide,
    };
  }

  const topNodes = [];
  if (wrd && wrd.children) {
    for (const ch of wrd.children) {
      topNodes.push({ node: ch, label: `world/${ch.name || ch.type}` });
    }
  }
  for (const ch of scn.children) {
    if (ch === wrd || ch.isLight) continue;
    topNodes.push({ node: ch, label: `scene/${ch.name || ch.type}` });
  }
  const groupStats = topNodes
    .map((it) => analyzeSubtree(it.node, it.label))
    .filter((r) => r.Mesh数 + r.Instanced数 > 0)
    .sort((a, b) => b.Mesh数 - a.Mesh数);

  console.group('3. 按一级分组拆分（Mesh / 三角面 / 材质 / 阴影 / 透明）');
  console.table(groupStats);
  console.groupEnd();

  // 4) 120 帧单变量隔离实验工具函数
  const FRAMES = 120;
  const WARMUP = 10;

  function percentile(sorted, p) {
    if (!sorted.length) return 0;
    const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor((sorted.length - 1) * p)));
    return sorted[idx];
  }

  // 直接测量纯渲染管线耗时（使用 gl.finish 同步 GPU 真实耗时 + rAF 节拍）
  async function measureRenderOnly(label, fnBefore, fnAfter) {
    if (fnBefore) fnBefore();
    const samples = [];
    let calls = 0, tris = 0;
    try {
      for (let i = 0; i < WARMUP; i++) {
        ren.render(scn, cam);
        gl.finish();
        await new Promise((r) => requestAnimationFrame(r));
      }
      for (let i = 0; i < FRAMES; i++) {
        const t0 = performance.now();
        ren.render(scn, cam);
        gl.finish();
        const dt = performance.now() - t0;
        samples.push(dt);
        if (i === FRAMES - 1) {
          calls = ren.info.render.calls;
          tris = ren.info.render.triangles;
        }
        await new Promise((r) => requestAnimationFrame(r));
      }
    } finally {
      if (fnAfter) fnAfter();
    }
    const sorted = samples.slice().sort((a, b) => a - b);
    return {
      实验项: label,
      DrawCalls: calls,
      三角面: tris,
      P50_ms: +percentile(sorted, 0.50).toFixed(2),
      P95_ms: +percentile(sorted, 0.95).toFixed(2),
      均值_ms: +(samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2),
      推算FPS: +(1000 / Math.max(0.1, percentile(sorted, 0.50))).toFixed(1),
    };
  }

  // 测量真实 rAF 主循环帧间隔（含 TimeSystem / WeatherSystem / DOM HUD / animators / lifecycle / render）
  async function measureFullLoopRAF(label) {
    const prevPaused = window.__HK_MODULAR_EDIT_PAUSED;
    const samples = [];
    let prevT = performance.now();
    try {
      for (let i = 0; i < FRAMES + WARMUP; i++) {
        if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
        await new Promise((r) => requestAnimationFrame((now) => {
          if (i >= WARMUP) samples.push(now - prevT);
          prevT = now;
          r();
        }));
      }
    } finally {
      window.__HK_MODULAR_EDIT_PAUSED = prevPaused;
    }
    const sorted = samples.slice().sort((a, b) => a - b);
    return {
      实验项: label,
      DrawCalls: renderInfo.drawCalls,
      三角面: renderInfo.triangles,
      P50_ms: +percentile(sorted, 0.50).toFixed(2),
      P95_ms: +percentile(sorted, 0.95).toFixed(2),
      均值_ms: +(samples.reduce((a, b) => a + b, 0) / samples.length).toFixed(2),
      推算FPS: +(1000 / Math.max(0.1, percentile(sorted, 0.50))).toFixed(1),
    };
  }

  // 隔离实验期间暂停主循环重复渲染，防止双重渲染干扰单变量计时
  const prevLoopPaused = window.__HK_MODULAR_EDIT_PAUSED;
  const experiments = [];

  console.log('[Z01-Diag] 正在采集 120 帧真实主循环基线（约 2~4 秒，请勿移动视角）...');
  const fullRafBase = await measureFullLoopRAF('0. 真实主循环 rAF（含 JS/DOM/节流）');
  experiments.push(fullRafBase);

  window.__HK_MODULAR_EDIT_PAUSED = true;
  try {
    console.log('[Z01-Diag] 正在采集纯 GPU/WebGL 基线（120 帧）...');
    const gpuBase = await measureRenderOnly('1. 纯渲染基线（无 JS 逻辑，含 gl.finish）');
    experiments.push(gpuBase);

    // Iso-1: 关闭实时阴影
    const prevShadowEnabled = ren.shadowMap.enabled;
    experiments.push(await measureRenderOnly(
      '2. 隔离-关阴影 (shadowMap.enabled=false)',
      () => { ren.shadowMap.enabled = false; },
      () => { ren.shadowMap.enabled = prevShadowEnabled; ren.shadowMap.needsUpdate = true; }
    ));

    // Iso-2: 强制 DPR = 1.0
    const prevW = cv.clientWidth, prevH = cv.clientHeight;
    experiments.push(await measureRenderOnly(
      `3. 隔离-DPR降为1.0 (原 ${dprNow.toFixed(2)})`,
      () => { ren.setPixelRatio(1.0); ren.setSize(prevW, prevH, false); },
      () => { ren.setPixelRatio(dprNow); ren.setSize(prevW, prevH, false); }
    ));

    // Iso-3: 逐个隐藏主要一级图层（仅测 Mesh >= 5 或 三角面 >= 3000 的图层）
    const heavyLayers = topNodes.filter((it) => {
      const st = analyzeSubtree(it.node, it.label);
      return it.node.visible && (st.Mesh数 + st.Instanced数 >= 5 || st.三角面 >= 3000);
    });
    for (const layer of heavyLayers) {
      const prevVis = layer.node.visible;
      experiments.push(await measureRenderOnly(
        `4. 隐藏图层: ${layer.label}`,
        () => { layer.node.visible = false; },
        () => { layer.node.visible = prevVis; }
      ));
    }
  } finally {
    window.__HK_MODULAR_EDIT_PAUSED = prevLoopPaused;
    ren.shadowMap.needsUpdate = true;
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  }

  const gpuBase = experiments[0];

  // 计算每项相对纯渲染基线的 Δms
  const baseP50 = gpuBase.P50_ms;
  const reportRows = experiments.map((row, idx) => ({
    ...row,
    相对基线_ms: idx <= 1 ? '—' : `${(row.P50_ms - baseP50) >= 0 ? '+' : ''}${(row.P50_ms - baseP50).toFixed(2)}`,
    释放占比: idx <= 1 ? '—' : `${(((baseP50 - row.P50_ms) / Math.max(0.1, baseP50)) * 100).toFixed(1)}%`,
  }));

  console.group('4. 120 帧单变量二分隔离实验结果');
  console.table(reportRows);
  console.groupEnd();

  // 自动诊断建议
  const jsOverhead = fullRafBase.P50_ms - gpuBase.P50_ms;
  const findings = [];
  if (isSoftware) findings.push('🔴 浏览器处于软件光栅化（SwiftShader），请开启硬件 GPU 加速！');
  if (jsOverhead > 8) findings.push(`🟠 主循环 JS/DOM/节流额外占用 ~${jsOverhead.toFixed(1)}ms（注意 render_loop.js 静止 25ms 节流与 TimeSystem 每帧 DOM 重排）。`);
  if (gpuBase.P50_ms > 16.6) findings.push(`🟠 纯 WebGL 渲染 P50=${gpuBase.P50_ms}ms (>16.6ms)，请看上表“释放占比”最高项（阴影 / DPR / 某单一图层）。`);
  if (!findings.length) findings.push('🟢 纯渲染 P50 在 16.6ms 以内，卡顿主要来自静止节流或偶发 GC/编译抖动（看 P95）。');

  console.log('%c[Z01-Diag] 诊断结论：\n' + findings.join('\n'), 'color:#c94a38;font-weight:bold;font-size:12px');

  window.__Z01_DIAG_REPORT__ = {
    timestamp: new Date().toISOString(),
    env: envSummary,
    renderInfo,
    groupStats,
    experiments: reportRows,
    findings,
  };
  console.log('[Z01-Diag] 完整 JSON 已存入 window.__Z01_DIAG_REPORT__（可执行 copy(JSON.stringify(window.__Z01_DIAG_REPORT__, null, 2)) 一键复制）。');
})();
