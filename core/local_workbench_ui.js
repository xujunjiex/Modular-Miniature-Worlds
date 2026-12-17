// ============================================================================
// [HIKARIZAKA LOCAL WORKBENCH UI v2.3]
// 仅在本地模块化直跑服务器 (tools/dev_server.py) 模式下加载；
// 最终单文件打包 (dist/hikarizaka_world_merged.html) 与单区拆分包均不含本脚本。
// 核心交互原则：
//   1. 100% 保留原有 OrbitControls 镜头拖拽/缩放/平移逻辑，绝不劫持或阻断 pointer 事件；
//   2. 进入模块工坊后：场景动画与物理/动物/天气/昼夜完全静止，并自动禁用地图道具与动物点击；
//   3. 纯净场景本体高亮闪烁（无丑陋厚边框、无遮挡大标牌）：
//      - 目标拆分模块（★）：模块自身全部 3D 模型呈柔和暖金高亮呼吸闪烁
//      - 参考邻区（◆）：模块自身全部 3D 模型呈清透翡翠青高亮呼吸闪烁
//      - 未选中模块：优雅暗化退隐，并支持列表逐区隐藏/显示（👁️）与「仅看已选」
//   4. 3D 场景直接左键点选设为目标区、Shift+左键勾选参考邻区；退出工坊 100% 无损复原。
// ============================================================================
(function initHikariLocalWorkbench() {
  'use strict';
  if (!window.HIKARI_LOCAL_DEV) return;
  if (document.getElementById('hkWbToggle')) return;

  // --- 样式注入 ---
  const style = document.createElement('style');
  style.textContent = `
    #hkWbRoot {
      position: fixed; top: 14px; left: 14px; z-index: 60;
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Yu Gothic", sans-serif;
      color: #243832; pointer-events: none;
    }
    body.mood-night #hkWbRoot { color: #e2f3ec; }
    #hkWbBar { display: flex; align-items: center; gap: 6px; pointer-events: auto; }
    .hkwb-pill {
      appearance: none; border: 1px solid rgba(56,72,67,0.22);
      background: rgba(252,250,240,0.92); color: #243832;
      font-size: 12px; font-weight: 700; padding: 6px 12px; border-radius: 10px;
      cursor: pointer; backdrop-filter: blur(8px);
      box-shadow: 0 4px 14px rgba(24,40,35,0.14); transition: all .15s ease;
    }
    body.mood-night .hkwb-pill {
      background: rgba(18,33,44,0.90); color: #dff2eb; border-color: rgba(164,214,200,0.26);
    }
    .hkwb-pill:hover { border-color: #3f7a68; transform: translateY(-1px); }
    .hkwb-pill.active { background: #2f6657; color: #fffdf5; border-color: #2f6657; }
    .hkwb-badge {
      font-size: 10.5px; font-weight: 700; padding: 3px 8px; border-radius: 8px;
      background: rgba(52,104,90,0.14); color: #2d5c4e; border: 1px solid rgba(52,104,90,0.24);
      backdrop-filter: blur(6px);
    }
    body.mood-night .hkwb-badge {
      background: rgba(94,165,143,0.18); color: #9ce0ca; border-color: rgba(156,224,202,0.28);
    }
    #hkWbDrawer {
      display: none; flex-direction: column; width: 396px; max-width: calc(100vw - 28px);
      max-height: calc(100vh - 68px); margin-top: 8px; border-radius: 14px;
      background: rgba(252,250,242,0.95); border: 1px solid rgba(56,72,67,0.20);
      box-shadow: 0 12px 32px rgba(20,36,31,0.22); backdrop-filter: blur(12px);
      overflow: hidden; pointer-events: auto;
    }
    body.mood-night #hkWbDrawer {
      background: rgba(16,29,39,0.95); border-color: rgba(164,214,200,0.24);
    }
    #hkWbDrawer.open { display: flex; }
    .hkwb-tabs {
      display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px;
      padding: 8px 8px 6px; border-bottom: 1px solid rgba(56,72,67,0.12);
    }
    body.mood-night .hkwb-tabs { border-bottom-color: rgba(164,214,200,0.16); }
    .hkwb-tab {
      appearance: none; border: 1px solid transparent; background: transparent;
      color: inherit; font-size: 11.5px; font-weight: 700; padding: 6px 4px;
      border-radius: 8px; cursor: pointer; opacity: 0.72; transition: all .14s;
    }
    .hkwb-tab:hover { opacity: 1; background: rgba(63,109,96,0.10); }
    .hkwb-tab.active { opacity: 1; background: #2f6657; color: #fffdf5; }
    .hkwb-body {
      padding: 10px 12px 12px; overflow-y: auto; display: flex; flex-direction: column; gap: 9px;
      font-size: 12px;
    }
    .hkwb-sec {
      display: flex; flex-direction: column; gap: 6px;
      padding: 8px 9px; border-radius: 10px;
      background: rgba(255,255,255,0.62); border: 1px solid rgba(56,72,67,0.12);
    }
    body.mood-night .hkwb-sec {
      background: rgba(26,44,56,0.58); border-color: rgba(164,214,200,0.15);
    }
    .hkwb-label { font-size: 11px; font-weight: 700; opacity: 0.85; display: flex; justify-content: space-between; align-items: center; gap: 6px; }
    .hkwb-row { display: flex; gap: 5px; align-items: center; flex-wrap: wrap; }
    .hkwb-grid2 { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
    .hkwb-grid4 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 5px; }
    .hkwb-input, .hkwb-textarea {
      width: 100%; box-sizing: border-box; font-size: 12px; font-family: inherit;
      padding: 6px 8px; border-radius: 7px; border: 1px solid rgba(56,72,67,0.22);
      background: rgba(255,255,255,0.88); color: #1f322c; outline: none;
    }
    body.mood-night .hkwb-input, body.mood-night .hkwb-textarea {
      background: rgba(12,24,33,0.88); color: #e2f4ee; border-color: rgba(164,214,200,0.26);
    }
    .hkwb-textarea { min-height: 105px; resize: vertical; font-family: ui-monospace, Consolas, monospace; font-size: 11px; }
    .hkwb-btn {
      appearance: none; border: 1px solid rgba(56,72,67,0.22); border-radius: 7px;
      background: rgba(255,255,255,0.84); color: #243832; font-size: 11.5px; font-weight: 700;
      padding: 6px 9px; cursor: pointer; transition: all .14s;
    }
    body.mood-night .hkwb-btn {
      background: rgba(34,58,72,0.84); color: #def2eb; border-color: rgba(164,214,200,0.26);
    }
    .hkwb-btn:hover { border-color: #3f7a68; }
    .hkwb-btn.on { background: #2f6657; color: #fffdf5; border-color: #2f6657; }
    .hkwb-btn:disabled { opacity: 0.45; cursor: not-allowed; }
    .hkwb-btn.primary { background: #2f6657; color: #fffdf5; border-color: #2f6657; width: 100%; padding: 8px 10px; font-size: 12px; }
    .hkwb-btn.primary:hover { background: #255649; }
    .hkwb-btn.sm { padding: 3px 7px; font-size: 11px; }
    .hkwb-zlist { display: flex; flex-direction: column; gap: 4px; max-height: 235px; overflow-y: auto; }
    .hkwb-zrow {
      display: grid; grid-template-columns: 24px 24px 1fr auto; align-items: center; gap: 5px;
      padding: 5px 6px; border-radius: 8px; border: 1px solid rgba(56,72,67,0.12);
      background: rgba(255,255,255,0.52); transition: all .12s;
    }
    body.mood-night .hkwb-zrow { background: rgba(16,32,42,0.52); border-color: rgba(164,214,200,0.14); }
    .hkwb-zrow.is-target {
      border-color: #d99b1e; background: rgba(255,209,102,0.26);
      box-shadow: inset 3px 0 0 #d99b1e;
    }
    .hkwb-zrow.is-ref {
      border-color: #16a34a; background: rgba(74,222,128,0.20);
      box-shadow: inset 3px 0 0 #16a34a;
    }
    .hkwb-zrow.is-hidden { opacity: 0.46; }
    .hkwb-iconbtn {
      appearance: none; border: 1px solid rgba(56,72,67,0.18); background: rgba(255,255,255,0.75);
      color: inherit; border-radius: 6px; width: 24px; height: 24px; padding: 0;
      display: inline-flex; align-items: center; justify-content: center;
      font-size: 12px; cursor: pointer; transition: all .12s;
    }
    body.mood-night .hkwb-iconbtn { background: rgba(28,48,60,0.85); border-color: rgba(164,214,200,0.22); }
    .hkwb-iconbtn.tgt-on { background: #e09f1f; color: #fff; border-color: #c2840e; }
    .hkwb-iconbtn.ref-on { background: #16a34a; color: #fff; border-color: #15803d; }
    .hkwb-iconbtn.eye-off { background: #64748b; color: #fff; border-color: #475569; }
    .hkwb-zinfo { min-width: 0; cursor: pointer; }
    .hkwb-ztitle { font-size: 11.5px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hkwb-zsub { font-size: 10px; opacity: 0.74; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .hkwb-tag {
      font-size: 9.5px; font-weight: 700; padding: 1px 4px; border-radius: 4px;
      background: rgba(52,104,90,0.16); color: #2b5d4e; margin-left: 4px;
    }
    body.mood-night .hkwb-tag { background: rgba(110,190,165,0.22); color: #a7e8d4; }
    .hkwb-chk { display: flex; align-items: center; gap: 6px; font-size: 11.5px; cursor: pointer; padding: 2px 4px; border-radius: 6px; }
    .hkwb-log {
      font-family: ui-monospace, Consolas, monospace; font-size: 10.5px; line-height: 1.45;
      white-space: pre-wrap; word-break: break-all; max-height: 140px; overflow-y: auto;
      padding: 7px 8px; border-radius: 8px; background: rgba(20,32,29,0.08);
    }
    body.mood-night .hkwb-log { background: rgba(6,14,20,0.65); }
    .hkwb-log.ok { border-left: 3px solid #2e8b6a; }
    .hkwb-log.err { border-left: 3px solid #c95244; color: #b53428; }
    body.mood-night .hkwb-log.err { color: #ff9c92; }
    .hkwb-assets { font-size: 11px; max-height: 105px; overflow-y: auto; line-height: 1.5; opacity: 0.92; }
    .hkwb-link { color: #2b6f5c; font-weight: 700; text-decoration: underline; cursor: pointer; }
    body.mood-night .hkwb-link { color: #7cd4ba; }
    #hkWbHintBar {
      display: none; position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
      z-index: 60; padding: 6px 14px; border-radius: 999px; font-size: 11.5px; font-weight: 700;
      background: rgba(20,32,36,0.88); color: #eef7f4; border: 1px solid rgba(255,209,102,0.50);
      box-shadow: 0 6px 20px rgba(0,0,0,0.24); backdrop-filter: blur(8px); pointer-events: none;
    }
    #hkWbHintBar.show { display: block; }
    .hkwb-packbox {
      border: 1px solid rgba(56,74,69,0.16); border-radius: 9px; overflow: hidden;
      background: rgba(255,255,255,0.45);
    }
    body.mood-night .hkwb-packbox { border-color: rgba(160,210,200,0.16); background: rgba(18,32,38,0.45); }
    .hkwb-packhead {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 6px 8px; font-size: 11.5px; font-weight: 700; cursor: pointer;
      background: rgba(47,93,80,0.08);
    }
    body.mood-night .hkwb-packhead { background: rgba(120,190,175,0.10); }
    .hkwb-packitems { display: flex; flex-direction: column; gap: 3px; padding: 5px 6px; }
    .hkwb-pitem {
      display: flex; align-items: center; justify-content: space-between; gap: 6px;
      padding: 5px 7px; border-radius: 7px; font-size: 11.5px; cursor: pointer;
      border: 1px solid transparent; transition: all .12s;
    }
    .hkwb-pitem:hover { background: rgba(47,93,80,0.10); }
    .hkwb-pitem.active { background: rgba(235,176,42,0.22); border-color: rgba(214,148,18,0.68); font-weight: 700; }
    body.mood-night .hkwb-pitem.active { background: rgba(240,185,55,0.20); }
    .hkwb-chipbar { display: flex; flex-wrap: wrap; gap: 4px; }
    .hkwb-chip {
      padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; cursor: pointer;
      border: 1px solid rgba(56,74,69,0.24); background: rgba(255,255,255,0.65); color: inherit;
    }
    body.mood-night .hkwb-chip { background: rgba(26,42,50,0.72); border-color: rgba(160,210,200,0.22); }
    .hkwb-chip.active { background: #2f6c5a; color: #f6f3e6; border-color: transparent; }
    .hkwb-range { width: 100%; accent-color: #2f6c5a; cursor: pointer; }
    .hkwb-code {
      font-family: ui-monospace, Consolas, monospace; font-size: 10.5px; line-height: 1.45;
      padding: 6px 8px; border-radius: 7px; background: rgba(20,32,29,0.08);
      word-break: break-all; user-select: text;
    }
    body.mood-night .hkwb-code { background: rgba(6,14,20,0.65); }
  `;
  document.head.appendChild(style);

  // --- DOM ---
  const root = document.createElement('div');
  root.id = 'hkWbRoot';
  root.innerHTML = `
    <div id="hkWbBar">
      <button id="hkWbToggle" class="hkwb-pill" title="快捷键 M：进入/退出模块工坊（场景自动静止）">📦 模块工坊 (M)</button>
      <a class="hkwb-pill" href="/props" target="_blank" rel="noopener" style="text-decoration:none;" title="在新标签页打开独立的 60fps 公共资产库 3D 展厅与导出/合入工坊">🎨 资产展厅</a>
      <span class="hkwb-badge" id="hkWbModeBadge">本地拆分直跑</span>
    </div>
    <div id="hkWbDrawer" role="dialog" aria-label="本地模块工坊">
      <div class="hkwb-tabs">
        <button class="hkwb-tab active" data-tab="split">选区拆分</button>
        <button class="hkwb-tab" data-tab="new">新建扩展</button>
        <button class="hkwb-tab" data-tab="ingest">交回合并</button>
        <button class="hkwb-tab" data-tab="build">打包体检</button>
      </div>
      <div class="hkwb-body" id="hkWbBody"></div>
    </div>
  `;
  document.body.appendChild(root);

  const DEFAULT_HINT_TEXT = '模块工坊（场景已静止 · 地图物体交互已屏蔽）：左键点选目标区(金闪) · Shift+左键勾选参考区(青闪) · 正常拖拽缩放镜头';
  const STUDIO_HINT_TEXT = '🎨 公共资产 3D 展厅（同源三渲二画风 · 右上角可实时切换 24h 昼夜与雨雪试光）：拖拽旋转缩放 · 左侧调 seed 随机贴图与部件显隐';
  const hintBar = document.createElement('div');
  hintBar.id = 'hkWbHintBar';
  hintBar.textContent = DEFAULT_HINT_TEXT;
  document.body.appendChild(hintBar);

  // 仅阻止抽屉内部滚轮/键盘穿透到画布，绝不干预画布本身的 OrbitControls 事件
  const drawer = document.getElementById('hkWbDrawer');
  for (const ev of ['wheel', 'pointerdown', 'mousedown', 'keydown', 'keyup']) {
    drawer.addEventListener(ev, (e) => e.stopPropagation());
  }

  // --- 状态 ---
  const state = {
    open: false,
    tab: 'split',
    zones: [],
    propPacks: [],
    proposals: [],
    selectedZoneId: '',
    selectedRefs: new Set(),
    selectedPropPacks: new Set(['foliage_erosion']),
    hiddenZones: new Set(),
    focusDim: true,         // 暗化未选中的模块
    isolateSelected: false, // 仅显示已选区（目标 + 参考）
    optWater: false,
    optWildlife: false,
    showAssets: false,
    // 公共资产 3D 展厅状态
    studioActive: false,
    studioPackId: 'street_municipal',
    studioPropId: 'guardrail',
    studioVariant: 'default',
    studioSeed: 101,
    studioWeathering: 0.35,
    studioAutoSpin: false,
    studioHiddenParts: new Set(),
    studioLastParts: [],
    studioLastSize: [0, 0, 0],
    studioCopiedHint: false,
    studioShowIngest: false,
    studioIngestMode: 'slots',
    studioIngestText: '',
    studioIngestFile: 'prop_studio_patch.txt',
    studioAllowDiff: false,
    // 新建扩展区状态
    newId: '08_south_canal',
    newName: '南侧运河废墟',
    newBounds: [-7.25, 19.50, 18.00, 32.00],
    newRefs: new Set(['04_south_park_subway']),
    newPropPacks: new Set(['foliage_erosion', 'street_municipal', 'containers_debris']),
    newWater: true,
    newWildlife: true,
    ingestMode: 'slots',
    ingestText: '',
    ingestFileName: 'webui_paste.txt',
    allowCoreDiff: false,
    rebuildAfterIngest: false,
    busy: false,
    lastResult: null,
  };

  // --- 1. 按区块归属索引全部真实 3D 模型 + 材质脉冲闪烁高亮系统 ---
  const zoneObjects = new Map();       // zoneId -> Set<Object3D>
  const origMaterials = new WeakMap(); // Object3D -> original material(s)
  const origVisibility = new WeakMap();// Object3D -> original visible
  const derivedMatCache = new Map();   // `${origMat.uuid}|${mode}` -> cloned Material
  const targetPulseMats = [];          // { mat, baseColor, hasEmissive }
  const refPulseMats = [];             // { mat, baseColor, hasEmissive }
  let sceneIndexed = false;

  const WORKBENCH_SKIP_NAMES = new Set(['LocalWorkbenchNewPreview', 'LocalWorkbenchPickers', 'LocalWorkbenchPropStudio', 'GlobalColliderVisualizer']);

  function findSpatialZoneId(x, z) {
    for (const zDef of state.zones) {
      if (!zDef.bounds || !zDef.bounds.x || !zDef.bounds.z) continue;
      const [x0, x1] = zDef.bounds.x, [z0, z1] = zDef.bounds.z;
      if (x >= x0 - 0.15 && x <= x1 + 0.15 && z >= z0 - 0.15 && z <= z1 + 0.15) return zDef.id;
    }
    return null;
  }

  function ensureSceneIndexed() {
    if (sceneIndexed || !state.zones.length) return;
    sceneIndexed = true;
    for (const z of state.zones) zoneObjects.set(z.id, new Set());
    scene.updateMatrixWorld(true);
    const b3 = new T.Box3();
    const ctr = new T.Vector3();

    const visit = (rootObj) => {
      if (!rootObj) return;
      rootObj.traverse((obj) => {
        if (WORKBENCH_SKIP_NAMES.has(obj.name)) return;
        let p = obj.parent;
        while (p) {
          if (WORKBENCH_SKIP_NAMES.has(p.name)) return;
          p = p.parent;
        }
        if (!(obj.isMesh || obj.isLineSegments || obj.isSprite)) return;
        if (obj.isPoints) return;

        let zid = obj.userData && obj.userData.__hikariZoneId;
        if (!zid) {
          try {
            b3.setFromObject(obj);
            if (!b3.isEmpty()) {
              b3.getCenter(ctr);
              zid = findSpatialZoneId(ctr.x, ctr.z);
            }
          } catch (_e) {}
        }
        if (zid && zoneObjects.has(zid)) {
          zoneObjects.get(zid).add(obj);
          if (!origMaterials.has(obj)) origMaterials.set(obj, obj.material);
          if (!origVisibility.has(obj)) origVisibility.set(obj, obj.visible);
        }
      });
    };

    visit(world);
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    if (wv3 && wv3.wildlifeRoot) visit(wv3.wildlifeRoot);
  }

  const GOLD_EMISSIVE = new T.Color(0xffc238);
  const GOLD_TINT = new T.Color(0xfff0b5);
  const REF_EMISSIVE = new T.Color(0x1cd49a);
  const REF_TINT = new T.Color(0xbef7df);

  function getDerivedMaterial(origMat, mode) {
    if (!origMat || mode === 'normal') return origMat;
    if (Array.isArray(origMat)) return origMat.map(m => getDerivedMaterial(m, mode));
    if (origMat.isShaderMaterial || origMat.isRawShaderMaterial) return origMat;

    const key = `${origMat.uuid}|${mode}`;
    if (derivedMatCache.has(key)) return derivedMatCache.get(key);

    let cloned;
    try { cloned = origMat.clone(); } catch (_e) { return origMat; }
    if (origMat.onBeforeCompile) cloned.onBeforeCompile = origMat.onBeforeCompile;
    if (origMat.customProgramCacheKey) cloned.customProgramCacheKey = origMat.customProgramCacheKey;

    if (mode === 'dim') {
      if (cloned.color && cloned.color.isColor) {
        cloned.color.setRGB(
          cloned.color.r * 0.34 + 0.08,
          cloned.color.g * 0.38 + 0.10,
          cloned.color.b * 0.42 + 0.12
        );
      }
      if (cloned.isLineBasicMaterial) {
        cloned.transparent = true;
        cloned.opacity = Math.min(cloned.opacity || 1, 0.18);
      }
    } else if (mode === 'target') {
      const hasEmissive = !!(cloned.emissive && cloned.emissive.isColor);
      if (hasEmissive) {
        cloned.emissive.copy(GOLD_EMISSIVE);
        cloned.emissiveIntensity = 0.25;
      }
      targetPulseMats.push({
        mat: cloned,
        baseColor: (cloned.color && cloned.color.isColor) ? origMat.color.clone() : null,
        hasEmissive,
        isLine: !!cloned.isLineBasicMaterial,
      });
    } else if (mode === 'ref') {
      const hasEmissive = !!(cloned.emissive && cloned.emissive.isColor);
      if (hasEmissive) {
        cloned.emissive.copy(REF_EMISSIVE);
        cloned.emissiveIntensity = 0.18;
      }
      refPulseMats.push({
        mat: cloned,
        baseColor: (cloned.color && cloned.color.isColor) ? origMat.color.clone() : null,
        hasEmissive,
        isLine: !!cloned.isLineBasicMaterial,
      });
    }

    derivedMatCache.set(key, cloned);
    return cloned;
  }

  // 每帧仅驱动选中模块的呼吸高亮闪烁（或展厅模式可选缓慢转盘）
  let lastStudioTickMs = 0;
  window.__hikariWorkbenchTick = function (nowMs) {
    if (!state.open) return false;
    if (state.studioActive) {
      if (state.studioAutoSpin && studioPropHolder) {
        const dt = lastStudioTickMs ? Math.min(0.05, (nowMs - lastStudioTickMs) * 0.001) : 0.016;
        studioPropHolder.rotation.y += dt * 0.55;
        if (typeof dirty !== 'undefined') dirty = true;
      }
      lastStudioTickMs = nowMs;
      return state.studioAutoSpin;
    }
    const t = nowMs * 0.001;
    // 目标区：温暖明快的呼吸闪烁（0..1）
    const kTgt = 0.5 + 0.5 * Math.sin(t * 3.4);
    for (let i = 0; i < targetPulseMats.length; i++) {
      const item = targetPulseMats[i];
      if (item.hasEmissive) {
        item.mat.emissiveIntensity = 0.14 + kTgt * 0.46;
      }
      if (item.baseColor && !item.isLine) {
        item.mat.color.copy(item.baseColor).lerp(GOLD_TINT, 0.06 + kTgt * 0.16);
      }
    }
    // 参考区：柔和沉稳的青绿呼吸高亮（相位错开，一眼区分）
    const kRef = 0.5 + 0.5 * Math.sin(t * 2.6 + 1.4);
    for (let i = 0; i < refPulseMats.length; i++) {
      const item = refPulseMats[i];
      if (item.hasEmissive) {
        item.mat.emissiveIntensity = 0.10 + kRef * 0.30;
      }
      if (item.baseColor && !item.isLine) {
        item.mat.color.copy(item.baseColor).lerp(REF_TINT, 0.05 + kRef * 0.12);
      }
    }
    return targetPulseMats.length > 0 || refPulseMats.length > 0;
  };

  function applyZoneVisualStates() {
    ensureSceneIndexed();
    const refSet = state.tab === 'new' ? state.newRefs : state.selectedRefs;
    const targetId = state.tab === 'split' ? state.selectedZoneId : '';

    for (const [zid, objs] of zoneObjects.entries()) {
      const isTarget = state.open && zid === targetId;
      const isRef = state.open && refSet.has(zid);
      const isManuallyHidden = state.open && state.hiddenZones.has(zid);
      const isIsolatedOut = state.open && state.isolateSelected && !isTarget && !isRef;
      const shouldHide = isManuallyHidden || isIsolatedOut;

      let matMode = 'normal';
      if (state.open && !shouldHide) {
        if (isTarget) matMode = 'target';
        else if (isRef) matMode = 'ref';
        else if (state.focusDim && (targetId || refSet.size > 0 || state.tab === 'new')) matMode = 'dim';
      }

      for (const obj of objs) {
        const baseVis = origVisibility.has(obj) ? origVisibility.get(obj) : true;
        obj.visible = shouldHide ? false : baseVis;
        const baseMat = origMaterials.get(obj);
        if (baseMat) obj.material = getDerivedMaterial(baseMat, matMode);
      }
    }
    if (typeof dirty !== 'undefined') dirty = true;
  }

  // --- 2. 极简点击拾取体（不可见）+ 仅在「新建扩展」空白区使用的轻质预览框 ---
  const pickGroup = new T.Group();
  pickGroup.name = 'LocalWorkbenchPickers';
  pickGroup.visible = false;
  world.add(pickGroup);

  const newPreviewGroup = new T.Group();
  newPreviewGroup.name = 'LocalWorkbenchNewPreview';
  newPreviewGroup.visible = false;
  world.add(newPreviewGroup);

  // --- 2B. 同源 3D 公共资产实时预览展厅舞台（直接挂在 scene 上，切入时隐藏大地图） ---
  const studioStageGroup = new T.Group();
  studioStageGroup.name = 'LocalWorkbenchPropStudio';
  studioStageGroup.visible = false;
  scene.add(studioStageGroup);

  const studioPlinthMat = toon(0xd8d5c8, { paint: 'concrete' });
  const studioPlinthRimMat = toon(0x8a918b, { paint: 'concrete' });
  const studioPlinth = new T.Mesh(new T.CylinderGeometry(2.35, 2.52, 0.22, 48), studioPlinthMat);
  studioPlinth.position.set(0, -0.11, 0);
  studioPlinth.receiveShadow = true;
  studioStageGroup.add(studioPlinth);
  const studioRingBase = new T.Mesh(new T.CylinderGeometry(2.54, 2.60, 0.05, 48), studioPlinthRimMat);
  studioRingBase.position.set(0, -0.22, 0);
  studioRingBase.receiveShadow = true;
  studioStageGroup.add(studioRingBase);

  // 0.5m / 1.0m / 1.5m / 2.0m 比例参考圆环 + 十字轴线（一眼感知真实米制尺度）
  const ringLineMat = new T.LineBasicMaterial({ color: 0x62736d, transparent: true, opacity: 0.34 });
  for (const rad of [0.5, 1.0, 1.5, 2.0]) {
    const pts = [];
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * TAU;
      pts.push(new T.Vector3(Math.cos(a) * rad, 0.003, Math.sin(a) * rad));
    }
    studioStageGroup.add(new T.LineLoop(new T.BufferGeometry().setFromPoints(pts), ringLineMat));
  }
  const crossGeo = new T.BufferGeometry().setFromPoints([
    new T.Vector3(-2.1, 0.004, 0), new T.Vector3(2.1, 0.004, 0),
    new T.Vector3(0, 0.004, -2.1), new T.Vector3(0, 0.004, 2.1),
  ]);
  studioStageGroup.add(new T.LineSegments(crossGeo, ringLineMat));

  const studioPropHolder = new T.Group();
  studioPropHolder.name = 'LocalWorkbenchPropHolder';
  studioStageGroup.add(studioPropHolder);

  let savedWorldCam = null;
  let savedMaxZoom = 5.4;
  let studioCurrentParts = {};

  function disposeStudioProp() {
    while (studioPropHolder.children.length) {
      const ch = studioPropHolder.children[0];
      studioPropHolder.remove(ch);
      ch.traverse((o) => {
        if (o.geometry && typeof o.geometry.dispose === 'function') o.geometry.dispose();
      });
    }
    studioCurrentParts = {};
  }

  function applyStudioPartVisibility() {
    for (const [k, partObj] of Object.entries(studioCurrentParts)) {
      if (partObj && partObj.isObject3D) {
        partObj.visible = !state.studioHiddenParts.has(k);
      }
    }
    if (typeof dirty !== 'undefined') dirty = true;
  }

  function rebuildStudioProp(reframeCamera = false) {
    if (!window.HKProps) return;
    disposeStudioProp();
    studioPropHolder.rotation.set(0, 0, 0);
    const prevZone = window.__HIKARI_BUILDING_ZONE;
    window.__HIKARI_BUILDING_ZONE = null;
    let res = null;
    try {
      res = window.HKProps.buildById(state.studioPackId, state.studioPropId, studioPropHolder, {
        variant: state.studioVariant === 'default' ? undefined : state.studioVariant,
        seed: Number(state.studioSeed) || 101,
        weathering: Number(state.studioWeathering),
      });
    } catch (err) {
      console.error('[AssetStudio] build error:', err);
    } finally {
      window.__HIKARI_BUILDING_ZONE = prevZone;
    }
    if (!res || !res.root) return;

    // 水平居中 + 底部严格落到转盘 y = 0
    studioPropHolder.updateMatrixWorld(true);
    const b3 = new T.Box3().setFromObject(res.root);
    const sz = new T.Vector3();
    const ctr = new T.Vector3();
    if (!b3.isEmpty()) {
      b3.getSize(sz);
      b3.getCenter(ctr);
      res.root.position.x -= ctr.x;
      res.root.position.z -= ctr.z;
      res.root.position.y -= b3.min.y;
    }
    state.studioLastSize = [Number(sz.x.toFixed(2)), Number(sz.y.toFixed(2)), Number(sz.z.toFixed(2))];
    studioCurrentParts = res.parts || {};
    state.studioLastParts = Object.keys(studioCurrentParts).filter(k => studioCurrentParts[k] && studioCurrentParts[k].isObject3D);
    applyStudioPartVisibility();

    if (reframeCamera) {
      const maxDim = Math.max(sz.x, sz.y, sz.z, 0.48);
      controls.target.set(0, Math.max(0.18, sz.y * 0.46), 0);
      camera.position.set(16, 11.5, 18);
      camera.zoom = clamp(14.5 / maxDim, 2.2, 28.0);
      camera.updateProjectionMatrix();
      controls.update();
    }
    if (window.HKWorldUnifier && typeof window.HKWorldUnifier.syncScene === 'function') {
      window.HKWorldUnifier.syncScene(scene, res.root);
    }
    renderer.shadowMap.needsUpdate = true;
    if (typeof dirty !== 'undefined') dirty = true;
  }

  function setStudioMode(active) {
    const next = !!active;
    if (state.studioActive === next) return;
    state.studioActive = next;
    window.__HIKARI_STUDIO_ACTIVE = next;
    const wv3 = window.__HIKARI_WILDLIFE_V3__;

    if (next) {
      savedWorldCam = {
        pos: camera.position.clone(),
        target: controls.target.clone(),
        zoom: camera.zoom,
      };
      savedMaxZoom = controls.maxZoom;
      controls.maxZoom = 36;
      world.visible = false;
      if (wv3 && wv3.wildlifeRoot) wv3.wildlifeRoot.visible = false;
      studioStageGroup.visible = true;
      hintBar.textContent = STUDIO_HINT_TEXT;
      rebuildStudioProp(true);
    } else {
      studioStageGroup.visible = false;
      disposeStudioProp();
      world.visible = true;
      if (wv3 && wv3.wildlifeRoot) wv3.wildlifeRoot.visible = true;
      if (window.HKWorldUnifier && typeof window.HKWorldUnifier.syncScene === 'function') {
        window.HKWorldUnifier.syncScene(scene);
      }
      controls.maxZoom = savedMaxZoom || 5.4;
      if (savedWorldCam) {
        camera.position.copy(savedWorldCam.pos);
        controls.target.copy(savedWorldCam.target);
        camera.zoom = savedWorldCam.zoom;
        camera.updateProjectionMatrix();
        controls.update();
        savedWorldCam = null;
      }
      hintBar.textContent = DEFAULT_HINT_TEXT;
      renderer.shadowMap.needsUpdate = true;
      if (typeof dirty !== 'undefined') dirty = true;
    }
  }

  function clearGroup(g) {
    while (g.children.length) {
      const c = g.children[0];
      g.remove(c);
      if (c.geometry) c.geometry.dispose();
      if (c.material) c.material.dispose();
    }
  }

  function rebuildPickersAndNewPreview() {
    clearGroup(pickGroup);
    pickGroup.visible = state.open;
    for (const z of state.zones) {
      if (!z.bounds || !z.bounds.x || !z.bounds.z) continue;
      const [x0, x1] = z.bounds.x, [z0, z1] = z.bounds.z;
      const pMesh = new T.Mesh(
        new T.BoxGeometry(x1 - x0, 8.0, z1 - z0),
        new T.MeshBasicMaterial({ visible: false })
      );
      pMesh.position.set((x0 + x1) * 0.5, 0.2, (z0 + z1) * 0.5);
      pMesh.userData.pickZoneId = z.id;
      pickGroup.add(pMesh);
    }

    // 仅在「新建扩展」标签页显示轻质半透明蓝底框（因新建区尚无实体建筑）
    clearGroup(newPreviewGroup);
    const showNew = state.open && state.tab === 'new';
    newPreviewGroup.visible = showNew;
    if (showNew) {
      const [nx0, nx1, nz0, nz1] = state.newBounds.map(Number);
      if ([nx0, nx1, nz0, nz1].every(Number.isFinite) && nx1 > nx0 && nz1 > nz0) {
        const nw = nx1 - nx0, nd = nz1 - nz0, ncx = (nx0 + nx1) * 0.5, ncz = (nz0 + nz1) * 0.5;
        const nPlane = new T.Mesh(
          new T.PlaneGeometry(nw, nd),
          new T.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.24, depthWrite: false, side: T.DoubleSide })
        );
        nPlane.rotation.x = -Math.PI * 0.5;
        nPlane.position.set(ncx, 0.08, ncz);
        newPreviewGroup.add(nPlane);
        const nWire = new T.LineSegments(
          new T.EdgesGeometry(new T.BoxGeometry(nw, 4.8, nd)),
          new T.LineBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
        );
        nWire.position.set(ncx, -2.35, ncz);
        newPreviewGroup.add(nWire);
      }
    }

    applyZoneVisualStates();
  }

  // --- 3. 零侵入 3D 点选模块（绝不阻断 OrbitControls 任何事件！） ---
  const raycaster = new T.Raycaster();
  const pointerNdc = new T.Vector2();
  let mapDownX = 0, mapDownY = 0, mapDownBtn = -1;

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!state.open || state.studioActive) return;
    mapDownX = e.clientX;
    mapDownY = e.clientY;
    mapDownBtn = e.button;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (!state.open || state.studioActive) return;
    // 只有左键原地轻点（移动 < 5px）才视作选区；任何拖动/右键/中键全部交还给原生 OrbitControls
    if (mapDownBtn !== 0 || e.button !== 0) return;
    if (Math.hypot(e.clientX - mapDownX, e.clientY - mapDownY) >= 5) return;

    const rect = renderer.domElement.getBoundingClientRect();
    pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    pickGroup.updateMatrixWorld(true);
    const hits = raycaster.intersectObjects(pickGroup.children, false);
    if (!hits.length) return;

    let zid = null;
    for (const h of hits) {
      const id = h.object.userData.pickZoneId;
      if (id && !state.hiddenZones.has(id) && (!state.isolateSelected || id === state.selectedZoneId || state.selectedRefs.has(id))) {
        zid = id;
        break;
      }
    }
    if (!zid) return;

    if (state.tab === 'new') {
      if (state.newRefs.has(zid)) state.newRefs.delete(zid); else state.newRefs.add(zid);
      rebuildPickersAndNewPreview();
      renderBody();
    } else if (e.shiftKey || e.ctrlKey) {
      if (zid !== state.selectedZoneId) {
        if (state.selectedRefs.has(zid)) state.selectedRefs.delete(zid);
        else { state.selectedRefs.add(zid); state.hiddenZones.delete(zid); }
        rebuildPickersAndNewPreview();
        renderBody();
      }
    } else {
      selectZone(zid);
      if (state.tab !== 'split') setTab('split');
      else renderBody();
    }
  });

  // --- 4. 辅助函数与 API ---
  function flyToZone(z) {
    if (!z || !z.defaultCamera) return;
    const dc = z.defaultCamera;
    camera.position.set(dc.pos[0], dc.pos[1], dc.pos[2]);
    controls.target.set(dc.target[0], dc.target[1], dc.target[2]);
    camera.zoom = dc.zoom || 1.45;
    camera.updateProjectionMatrix();
    controls.update();
    if (typeof dirty !== 'undefined') dirty = true;
  }

  function triggerDownload(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function formatKB(bytes) {
    if (!bytes) return '0 KB';
    return bytes >= 1048576 ? `${(bytes / 1048576).toFixed(2)} MB` : `${(bytes / 1024).toFixed(0)} KB`;
  }

  function selectZone(zid) {
    state.selectedZoneId = zid;
    state.hiddenZones.delete(zid);
    const z = state.zones.find(item => item.id === zid);
    if (z) {
      const uses = new Set(z.uses || []);
      state.optWater = uses.has('water_spec');
      state.optWildlife = uses.has('wildlife_engine') || ((z.wildlifeSpawns || []).length > 0);
      state.selectedRefs.delete(zid);
      const nextPacks = new Set();
      for (const p of state.propPacks) if (p.defaultEnabled) nextPacks.add(p.id);
      for (const pid of (z.propPacks || [])) nextPacks.add(pid);
      state.selectedPropPacks = nextPacks;
    }
    rebuildPickersAndNewPreview();
  }

  async function fetchZones() {
    const res = await fetch('/api/zones', { cache: 'no-store' });
    const data = await res.json();
    if (!data.ok) throw new Error(data.error || '加载区块列表失败');
    state.zones = data.zones || [];
    state.propPacks = data.propPacks || (window.HKProps ? window.HKProps.listPacks() : []);
    state.proposals = data.proposals || [];
    document.getElementById('hkWbModeBadge').textContent = `本地拆分直跑 · ${state.zones.length} 区`;
    if (!state.selectedZoneId && state.zones.length) {
      selectZone(state.zones[state.zones.length - 1].id);
    } else {
      rebuildPickersAndNewPreview();
    }
    renderBody();
  }

  async function apiPost(url, payload) {
    state.busy = true;
    state.lastResult = { ok: true, text: '执行中，请稍候...' };
    renderBody();
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload || {}),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        state.lastResult = { ok: false, text: data.error || data.output || `HTTP ${res.status}` };
        return null;
      }
      return data;
    } catch (err) {
      state.lastResult = { ok: false, text: String(err) };
      return null;
    } finally {
      state.busy = false;
      renderBody();
    }
  }

  function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  function renderResultBox() {
    if (!state.lastResult) return '';
    const r = state.lastResult;
    const cls = r.ok ? 'ok' : 'err';
    const links = r.downloadUrl
      ? `<div class="hkwb-row" style="margin-top:6px;">
           <a class="hkwb-link" href="${esc(r.downloadUrl)}" download="${esc(r.filename || '')}">⬇ 再次下载 ${esc(r.filename || '')}</a>
           ${r.previewUrl ? `<a class="hkwb-link" href="${esc(r.previewUrl)}" target="_blank" rel="noopener">🔗 新标签页预览</a>` : ''}
           ${r.reloadHint ? `<button class="hkwb-btn sm" id="hkWbReloadNow">🔄 立即刷新本地场景</button>` : ''}
         </div>`
      : (r.reloadHint ? `<div class="hkwb-row" style="margin-top:6px;"><button class="hkwb-btn sm" id="hkWbReloadNow">🔄 立即刷新本地场景</button></div>` : '');
    return `<div class="hkwb-sec"><div class="hkwb-log ${cls}">${esc(r.text)}</div>${links}</div>`;
  }

  function renderBody() {
    const body = document.getElementById('hkWbBody');
    if (!body) return;
    const staleWarn = (typeof window.__HIKARI_BUILDING_ZONE === 'undefined')
      ? `<div class="hkwb-sec"><div class="hkwb-log err">检测到本地开发服务为旧进程，尚未注入区块归属标签。请关闭旧控制台窗口后重新双击「启动本地场景.bat」，即可启用 100% 精准按区隔离与高亮！</div></div>`
      : '';

    if (state.tab === 'split') {
      const z = state.zones.find(item => item.id === state.selectedZoneId) || state.zones[0];
      const directNeighbors = new Set(Object.values((z && z.seams) || {}).map(s => s && s.neighbor).filter(Boolean));

      const assetsHtml = (z && state.showAssets)
        ? `<div class="hkwb-assets">
            <div><b>节点</b>: ${(z.assets?.stats?.namedNodes) || 0} | <b>交互体</b>: ${(z.assets?.stats?.interactables) || 0} | <b>动物</b>: ${(z.wildlifeSpawns || []).join(', ') || '无'}</div>
            <div><b>代表节点</b>: ${(z.assets?.namedNodes || []).slice(0, 12).map(n => esc(n.name)).join('、') || '暂无'}</div>
          </div>`
        : '';

      body.innerHTML = `
        ${staleWarn}
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>场景已静止 · 高亮与显隐控制</span></div>
          <div class="hkwb-row">
            <button class="hkwb-btn sm ${state.focusDim ? 'on' : ''}" id="hkWbBtnDim" title="暗化未选中的模块，突出当前闪烁高亮区">✨ 暗化未选</button>
            <button class="hkwb-btn sm ${state.isolateSelected ? 'on' : ''}" id="hkWbBtnIso" title="仅显示目标区和参考邻区">🎯 仅看已选</button>
            <button class="hkwb-btn sm" id="hkWbBtnShowAll" title="恢复全部隐藏的模块">👁️ 全部显示</button>
          </div>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>模块列表（★金闪目标 · ◆青闪参考 · 👁️隐藏）</span>
          </div>
          <div class="hkwb-zlist" id="hkWbZoneList">
            ${state.zones.map(item => {
              const isTgt = z && item.id === z.id;
              const isRef = state.selectedRefs.has(item.id);
              const isHid = state.hiddenZones.has(item.id);
              const isNb = directNeighbors.has(item.id);
              const rowCls = `${isTgt ? 'is-target' : (isRef ? 'is-ref' : '')} ${isHid ? 'is-hidden' : ''}`;
              return `
                <div class="hkwb-zrow ${rowCls}" data-zid="${esc(item.id)}">
                  <button class="hkwb-iconbtn ${isTgt ? 'tgt-on' : ''}" data-act="target" title="设为目标拆分模块（金色闪烁高亮）">★</button>
                  <button class="hkwb-iconbtn ${isRef ? 'ref-on' : ''}" data-act="ref" title="勾选/取消参考邻区（青色闪烁高亮）" ${isTgt ? 'disabled' : ''}>◆</button>
                  <div class="hkwb-zinfo" data-act="target">
                    <div class="hkwb-ztitle">#${item.num} ${esc(item.id)}${isNb && !isTgt ? '<span class="hkwb-tag">相邻</span>' : ''}</div>
                    <div class="hkwb-zsub">${esc(item.name)}</div>
                  </div>
                  <div class="hkwb-row" style="gap:3px;flex-wrap:nowrap;">
                    <button class="hkwb-iconbtn ${isHid ? 'eye-off' : ''}" data-act="hide" title="${isHid ? '显示此模块' : '隐藏此模块'}">${isHid ? '🙈' : '👁'}</button>
                    <button class="hkwb-iconbtn" data-act="fly" title="飞镜聚焦此模块">🎯</button>
                  </div>
                </div>
              `;
            }).join('')}
          </div>
          ${z ? `<div class="hkwb-row" style="justify-content:space-between;font-size:10.5px;opacity:.82;">
            <span>边界 X:[${z.bounds.x[0]}, ${z.bounds.x[1]}] Z:[${z.bounds.z[0]}, ${z.bounds.z[1]}]</span>
            <span class="hkwb-link" id="hkWbToggleAssets">${state.showAssets ? '收起资产' : '本区资产'}</span>
          </div>` : ''}
          ${assetsHtml}
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>按需携带公共资产包 (propPacks)</span>
            <span class="hkwb-link" id="hkWbOpenStudioFromSplit">🎨 打开 3D 展厅预览</span>
          </div>
          <div class="hkwb-grid2" id="hkWbSplitPropPacks">
            ${(state.propPacks.length ? state.propPacks : (window.HKProps ? window.HKProps.listPacks() : [])).map(p => `
              <label class="hkwb-chk" title="${esc(p.description || '')}">
                <input type="checkbox" value="${esc(p.id)}" ${state.selectedPropPacks.has(p.id) ? 'checked' : ''}>
                <span>${esc(p.label)}</span>
              </label>
            `).join('')}
          </div>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>按需挂载可选接口</span></div>
          <label class="hkwb-chk"><input type="checkbox" id="hkWbOptWater" ${state.optWater ? 'checked' : ''}> <span>水体规范 (DioramaWaterSpec v2.0)</span></label>
          <label class="hkwb-chk"><input type="checkbox" id="hkWbOptWildlife" ${state.optWildlife ? 'checked' : ''}> <span>HK 18种工坊动物引擎 (wildlife_engine)</span></label>
        </div>
        <button class="hkwb-btn primary" id="hkWbDoSplit" ${state.busy ? 'disabled' : ''}>📦 拆分导出「${z ? esc(z.id) : ''}」（下载 + 存至 dist/）</button>
        ${renderResultBox()}
      `;

      document.getElementById('hkWbBtnDim')?.addEventListener('click', () => { state.focusDim = !state.focusDim; applyZoneVisualStates(); renderBody(); });
      document.getElementById('hkWbBtnIso')?.addEventListener('click', () => { state.isolateSelected = !state.isolateSelected; rebuildPickersAndNewPreview(); renderBody(); });
      document.getElementById('hkWbBtnShowAll')?.addEventListener('click', () => { state.hiddenZones.clear(); state.isolateSelected = false; rebuildPickersAndNewPreview(); renderBody(); });
      document.getElementById('hkWbToggleAssets')?.addEventListener('click', () => { state.showAssets = !state.showAssets; renderBody(); });
      document.getElementById('hkWbOpenStudioFromSplit')?.addEventListener('click', () => window.open('/props', '_blank', 'noopener'));
      document.querySelectorAll('#hkWbSplitPropPacks input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) state.selectedPropPacks.add(cb.value);
          else state.selectedPropPacks.delete(cb.value);
        });
      });

      document.querySelectorAll('#hkWbZoneList .hkwb-zrow').forEach(row => {
        const zid = row.dataset.zid;
        row.querySelectorAll('[data-act]').forEach(el => {
          el.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const act = el.dataset.act;
            if (act === 'target') {
              selectZone(zid);
              renderBody();
            } else if (act === 'ref') {
              if (zid === state.selectedZoneId) return;
              if (state.selectedRefs.has(zid)) state.selectedRefs.delete(zid);
              else { state.selectedRefs.add(zid); state.hiddenZones.delete(zid); }
              rebuildPickersAndNewPreview();
              renderBody();
            } else if (act === 'hide') {
              if (state.hiddenZones.has(zid)) state.hiddenZones.delete(zid);
              else state.hiddenZones.add(zid);
              rebuildPickersAndNewPreview();
              renderBody();
            } else if (act === 'fly') {
              const targetZ = state.zones.find(item => item.id === zid);
              flyToZone(targetZ);
            }
          });
        });
      });

      document.getElementById('hkWbOptWater')?.addEventListener('change', (e) => { state.optWater = e.target.checked; });
      document.getElementById('hkWbOptWildlife')?.addEventListener('change', (e) => { state.optWildlife = e.target.checked; });
      document.getElementById('hkWbDoSplit')?.addEventListener('click', async () => {
        if (!z) return;
        const data = await apiPost('/api/split', {
          target: z.id,
          refs: Array.from(state.selectedRefs),
          propPacks: Array.from(state.selectedPropPacks),
          withWater: state.optWater,
          withWildlife: state.optWildlife,
        });
        if (data) {
          state.lastResult = {
            ok: true,
            text: `已导出 ${data.distRelPath} (${data.lines} 行 / ${formatKB(data.sizeBytes)})\n已携带公共包: ${Array.from(state.selectedPropPacks).join(', ') || '自动兜底'}\n已自动触发下载，可直接投喂给外部网页端 AI。`,
            downloadUrl: data.downloadUrl, previewUrl: data.previewUrl, filename: data.filename,
          };
          renderBody();
          triggerDownload(data.downloadUrl, data.filename);
        }
      });
    } else if (state.tab === 'studio') {
      const packs = window.HKProps ? window.HKProps.listPacks() : [];
      const curPack = packs.find(p => p.id === state.studioPackId) || packs[0];
      const curItem = curPack ? (curPack.items.find(it => it.id === state.studioPropId) || curPack.items[0]) : null;
      if (curPack && curItem && (state.studioPackId !== curPack.id || state.studioPropId !== curItem.id)) {
        state.studioPackId = curPack.id;
        state.studioPropId = curItem.id;
        state.studioVariant = (curItem.variants && curItem.variants[0]) || 'default';
      }
      const variants = (curItem && curItem.variants && curItem.variants.length) ? curItem.variants : ['default'];
      const optParts = [];
      if (state.studioVariant && state.studioVariant !== 'default') optParts.push(`variant: '${state.studioVariant}'`);
      optParts.push(`seed: ${state.studioSeed}`);
      optParts.push(`weathering: ${Number(state.studioWeathering).toFixed(2)}`);
      const snippet = curItem ? `const { root, parts } = HKProps.${curItem.fnName}(zoneRoot, { x: 0, y: 0.055, z: 0, ${optParts.join(', ')} });` : '';
      const carriedCnt = state.selectedPropPacks.size;

      body.innerHTML = `
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>公共资产实时 3D 展厅（同源三渲二 + 昼夜/雨雪）</span>
            <span class="hkwb-tag">已勾携带 ${carriedCnt} 包</span>
          </div>
          <div class="hkwb-row">
            <button class="hkwb-btn sm ${state.studioAutoSpin ? 'on' : ''}" id="hkStSpin">${state.studioAutoSpin ? '⏸ 停止转盘' : '🔄 缓慢旋转'}</button>
            <button class="hkwb-btn sm" id="hkStReframe">🎯 居中适配</button>
            <button class="hkwb-btn sm" id="hkStBackMap">🗺️ 返回主场景</button>
          </div>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>1. 按 6 大资产包浏览（右侧 ☑ 同步拆分导出携带）</span></div>
          <div class="hkwb-zlist" style="max-height:215px;gap:6px;">
            ${packs.map(p => {
              const isCarried = state.selectedPropPacks.has(p.id);
              return `
                <div class="hkwb-packbox">
                  <div class="hkwb-packhead">
                    <span>${esc(p.label)} <span class="hkwb-tag">${p.items.length}族</span></span>
                    <label class="hkwb-chk" style="padding:0;font-size:11px;" title="勾选后，拆分导出时自动打包此资产包">
                      <input type="checkbox" class="hkStCarryCb" data-pack="${esc(p.id)}" ${isCarried ? 'checked' : ''}>
                      <span>导出携带</span>
                    </label>
                  </div>
                  <div class="hkwb-packitems">
                    ${p.items.map(it => {
                      const active = curPack && curItem && p.id === curPack.id && it.id === curItem.id;
                      return `<div class="hkwb-pitem ${active ? 'active' : ''}" data-pack="${esc(p.id)}" data-prop="${esc(it.id)}">
                        <span>${esc(it.label)}</span>
                        <span style="font-size:10px;opacity:.68;">${it.variants && it.variants.length > 1 ? `${it.variants.length}变体` : '基础款'}</span>
                      </div>`;
                    }).join('')}
                  </div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
        ${curItem ? `
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>2. 外观与随机贴图调试（${esc(curItem.label)}）</span>
            <span style="font-size:10.5px;opacity:.75;">${state.studioLastSize[0]}×${state.studioLastSize[1]}×${state.studioLastSize[2]} m</span>
          </div>
          ${variants.length > 1 ? `
            <div class="hkwb-chipbar" id="hkStVariants">
              ${variants.map(v => `<button class="hkwb-chip ${state.studioVariant === v ? 'active' : ''}" data-var="${esc(v)}">${esc(v)}</button>`).join('')}
            </div>
          ` : ''}
          <div class="hkwb-row" style="justify-content:space-between;">
            <span style="font-size:11.5px;font-weight:700;">随机种子 (seed)</span>
            <div class="hkwb-row" style="gap:4px;">
              <input class="hkwb-input" id="hkStSeed" type="number" value="${state.studioSeed}" style="width:76px;padding:3px 6px;">
              <button class="hkwb-btn sm" id="hkStRandSeed" title="随机换一颗贴图种子">🎲 随机贴图</button>
            </div>
          </div>
          <div>
            <div class="hkwb-label" style="margin-bottom:2px;">
              <span>做旧与风化强度 (weathering)</span>
              <span>${Math.round(state.studioWeathering * 100)}%</span>
            </div>
            <input class="hkwb-range" id="hkStWeather" type="range" min="0" max="1" step="0.05" value="${state.studioWeathering}">
          </div>
          <div>
            <div class="hkwb-label" style="margin-bottom:3px;">
              <span>可拆部件句柄 (parts) · 勾选验证显隐</span>
              <span class="hkwb-link" id="hkStShowAllParts" style="font-size:10.5px;">全显</span>
            </div>
            <div class="hkwb-chipbar" id="hkStParts">
              ${state.studioLastParts.map(pk => {
                const vis = !state.studioHiddenParts.has(pk);
                return `<label class="hkwb-chk" style="background:rgba(47,93,80,0.08);padding:2px 6px;">
                  <input type="checkbox" data-part="${esc(pk)}" ${vis ? 'checked' : ''}>
                  <span style="font-family:monospace;font-size:10.5px;">${esc(pk)}</span>
                </label>`;
              }).join('') || '<span style="font-size:11px;opacity:.7;">无子部件</span>'}
            </div>
          </div>
          <div style="font-size:11px;opacity:.82;line-height:1.45;">
            <b>来源标签</b>：<code>${esc(curPack.id)}/${esc(curItem.id)}</code><br>
            ${esc(curItem.usageNote || '')}
          </div>
          <div class="hkwb-code">${esc(snippet)}</div>
          <button class="hkwb-btn sm" id="hkStCopyCode">${state.studioCopiedHint ? '✅ 已复制调用代码' : '📋 复制调用代码'}</button>
        </div>` : ''}
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>3. 独立提取 / 合并主资产库（精修与新增基础资产）</span>
          </div>
          <div style="font-size:11px;opacity:.84;line-height:1.45;">
            不含大场景，单独导出轻量 3D 资产工坊 HTML 交给外部 AI 拉高精细度或新增基础资产；交回后经 3 道门禁自动备份并合入主库。
          </div>
          <div class="hkwb-grid2">
            <button class="hkwb-btn primary" id="hkStExportSel" ${state.busy ? 'disabled' : ''}>📤 导出已勾 ${carriedCnt} 包</button>
            <button class="hkwb-btn" id="hkStExportAll" ${state.busy ? 'disabled' : ''}>📦 导出全部 6 包</button>
          </div>
          <button class="hkwb-btn sm" id="hkStToggleIngest">${state.studioShowIngest ? '▲ 收起资产库合并面板' : '📥 合并外部 AI 交回的资产库'}</button>
          ${state.studioShowIngest ? `
            <div style="display:flex;flex-direction:column;gap:5px;padding-top:4px;border-top:1px dashed rgba(56,74,69,0.2);">
              <label class="hkwb-chk"><input type="radio" name="hkStIngMode" value="slots" ${state.studioIngestMode === 'slots' ? 'checked' : ''}> <span>模式 A：仅贴回 SLOT:PROP_PACK 片段（推荐）</span></label>
              <label class="hkwb-chk"><input type="radio" name="hkStIngMode" value="html" ${state.studioIngestMode === 'html' ? 'checked' : ''}> <span>模式 B：完整资产库工坊 HTML（SHA-256 验签）</span></label>
              <input type="file" id="hkStIngFile" accept=".html,.js,.txt,.md" style="font-size:11px;">
              <textarea class="hkwb-textarea" id="hkStIngText" style="min-height:86px;" placeholder="粘贴外部 AI 交回的 SLOT:PROP_PACK:<id> 或 SLOT:NEW_PROP_PACK...">${esc(state.studioIngestText)}</textarea>
              ${state.studioIngestMode === 'html' ? `<label class="hkwb-chk"><input type="checkbox" id="hkStAllowDiff" ${state.studioAllowDiff ? 'checked' : ''}> <span>忽略只读区 SHA-256 告警（慎用）</span></label>` : ''}
              <button class="hkwb-btn primary" id="hkStDoIngest" ${state.busy ? 'disabled' : ''}>📥 3道门禁校验并合入主资产库</button>
            </div>
          ` : ''}
        </div>
        ${renderResultBox()}
      `;

      document.getElementById('hkStSpin')?.addEventListener('click', () => { state.studioAutoSpin = !state.studioAutoSpin; renderBody(); });
      document.getElementById('hkStReframe')?.addEventListener('click', () => rebuildStudioProp(true));
      document.getElementById('hkStBackMap')?.addEventListener('click', () => setTab('split'));

      document.querySelectorAll('.hkStCarryCb').forEach(cb => {
        cb.addEventListener('click', (e) => e.stopPropagation());
        cb.addEventListener('change', () => {
          const pid = cb.dataset.pack;
          if (cb.checked) state.selectedPropPacks.add(pid);
          else state.selectedPropPacks.delete(pid);
          renderBody();
        });
      });

      document.querySelectorAll('.hkwb-pitem').forEach(el => {
        el.addEventListener('click', () => {
          const pid = el.dataset.pack, propId = el.dataset.prop;
          const pk = packs.find(p => p.id === pid);
          const it = pk && pk.items.find(x => x.id === propId);
          state.studioPackId = pid;
          state.studioPropId = propId;
          state.studioVariant = (it && it.variants && it.variants[0]) || 'default';
          state.studioHiddenParts.clear();
          state.studioCopiedHint = false;
          rebuildStudioProp(true);
          renderBody();
        });
      });

      document.querySelectorAll('#hkStVariants .hkwb-chip').forEach(btn => {
        btn.addEventListener('click', () => {
          state.studioVariant = btn.dataset.var;
          state.studioHiddenParts.clear();
          rebuildStudioProp(true);
          renderBody();
        });
      });

      document.getElementById('hkStSeed')?.addEventListener('change', (e) => {
        state.studioSeed = parseInt(e.target.value, 10) || 1;
        rebuildStudioProp(false);
        renderBody();
      });
      document.getElementById('hkStRandSeed')?.addEventListener('click', () => {
        state.studioSeed = Math.floor(1 + Math.random() * 9999);
        rebuildStudioProp(false);
        renderBody();
      });
      document.getElementById('hkStWeather')?.addEventListener('input', (e) => {
        state.studioWeathering = parseFloat(e.target.value);
        rebuildStudioProp(false);
        renderBody();
      });
      document.getElementById('hkStShowAllParts')?.addEventListener('click', () => {
        state.studioHiddenParts.clear();
        applyStudioPartVisibility();
        renderBody();
      });
      document.querySelectorAll('#hkStParts input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', () => {
          const pk = cb.dataset.part;
          if (cb.checked) state.studioHiddenParts.delete(pk);
          else state.studioHiddenParts.add(pk);
          applyStudioPartVisibility();
        });
      });
      document.getElementById('hkStCopyCode')?.addEventListener('click', async () => {
        try { await navigator.clipboard.writeText(snippet); state.studioCopiedHint = true; renderBody(); } catch (_e) {}
      });
      const exportStudio = async (packList) => {
        const data = await apiPost('/api/props/export', { packs: packList });
        if (data) {
          state.lastResult = {
            ok: true,
            text: `已导出独立公共资产库工坊：${data.distRelPath} (${data.lines} 行 / ${formatKB(data.sizeBytes)})\n包含资产包：${(data.packs || []).join(', ')}\n可直接双击预览或投喂外部网页 AI 进行精修/新增基础资产。`,
            downloadUrl: data.downloadUrl, previewUrl: data.previewUrl, filename: data.filename,
          };
          renderBody();
          triggerDownload(data.downloadUrl, data.filename);
        }
      };
      document.getElementById('hkStExportSel')?.addEventListener('click', () => {
        const sel = Array.from(state.selectedPropPacks);
        exportStudio(sel.length ? sel : ['all']);
      });
      document.getElementById('hkStExportAll')?.addEventListener('click', () => exportStudio(['all']));
      document.getElementById('hkStToggleIngest')?.addEventListener('click', () => { state.studioShowIngest = !state.studioShowIngest; renderBody(); });
      document.querySelectorAll('input[name=hkStIngMode]').forEach(r => {
        r.addEventListener('change', () => { state.studioIngestMode = r.value; renderBody(); });
      });
      document.getElementById('hkStIngFile')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        state.studioIngestFile = f.name;
        state.studioIngestText = await f.text();
        if (f.name.endsWith('.html') && state.studioIngestText.includes('HIKARI_PROP_STUDIO_SHA256')) state.studioIngestMode = 'html';
        renderBody();
      });
      document.getElementById('hkStIngText')?.addEventListener('input', (e) => { state.studioIngestText = e.target.value; });
      document.getElementById('hkStAllowDiff')?.addEventListener('change', (e) => { state.studioAllowDiff = e.target.checked; });
      document.getElementById('hkStDoIngest')?.addEventListener('click', async () => {
        const data = await apiPost('/api/props/ingest', {
          mode: state.studioIngestMode, content: state.studioIngestText,
          sourceName: state.studioIngestFile, allowCoreDiff: state.studioAllowDiff,
        });
        if (data) {
          state.lastResult = {
            ok: true,
            text: `主资产库合入成功！更新包：${(data.updatedPacks || []).join(', ')}\n旧版备份：${data.backupDir}\n${data.log || ''}`,
            reloadHint: true,
          };
          renderBody();
        }
      });
    } else if (state.tab === 'new') {
      const nextNum = String(Math.max(0, ...state.zones.map(z => z.num || 0)) + 1).padStart(2, '0');
      if (state.zones.some(z => z.id === state.newId)) state.newId = `${nextNum}_new_zone`;
      body.innerHTML = `
        ${staleWarn}
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>1. 新扩展区块标识与名称</span></div>
          <div class="hkwb-grid2">
            <input class="hkwb-input" id="hkWbNewId" placeholder="如 08_south_canal" value="${esc(state.newId)}">
            <input class="hkwb-input" id="hkWbNewName" placeholder="中文名称" value="${esc(state.newName)}">
          </div>
          <div class="hkwb-row" style="margin-top:2px;">
            <span style="font-size:11px;opacity:.78;">紧贴边缘预设:</span>
            <button class="hkwb-btn sm" data-preset="south">向南(z=18)</button>
            <button class="hkwb-btn sm" data-preset="east">向东(x=35.5)</button>
            <button class="hkwb-btn sm" data-preset="west">向西(x=-19.25)</button>
            <button class="hkwb-btn sm" data-preset="north">向北(z=-34.75)</button>
          </div>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>2. 边界坐标（空白扩展区实时预览）</span></div>
          <div class="hkwb-grid4">
            <label><span style="font-size:10px;opacity:.75;">x0</span><input class="hkwb-input" id="hkWbNx0" type="number" step="0.25" value="${state.newBounds[0]}"></label>
            <label><span style="font-size:10px;opacity:.75;">x1</span><input class="hkwb-input" id="hkWbNx1" type="number" step="0.25" value="${state.newBounds[1]}"></label>
            <label><span style="font-size:10px;opacity:.75;">z0</span><input class="hkwb-input" id="hkWbNz0" type="number" step="0.25" value="${state.newBounds[2]}"></label>
            <label><span style="font-size:10px;opacity:.75;">z1</span><input class="hkwb-input" id="hkWbNz1" type="number" step="0.25" value="${state.newBounds[3]}"></label>
          </div>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>3. 勾选参考邻区 (--refs，青色闪烁高亮)</span></div>
          <div class="hkwb-zlist" id="hkWbNewRefList" style="max-height:125px;">
            ${state.zones.map(oz => `
              <label class="hkwb-chk">
                <input type="checkbox" value="${esc(oz.id)}" ${state.newRefs.has(oz.id) ? 'checked' : ''}>
                <span>#${oz.num} ${esc(oz.id)}</span>
              </label>
            `).join('')}
          </div>
          <label class="hkwb-chk"><input type="checkbox" id="hkWbNewWater" ${state.newWater ? 'checked' : ''}> <span>启用水体规范 (water_spec)</span></label>
          <label class="hkwb-chk"><input type="checkbox" id="hkWbNewWildlife" ${state.newWildlife ? 'checked' : ''}> <span>启用 HK 动物引擎 (wildlife_engine)</span></label>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>4. 携带公共资产包 (propPacks)</span>
            <span class="hkwb-link" id="hkWbOpenStudioFromNew">🎨 展厅预览</span>
          </div>
          <div class="hkwb-grid2" id="hkWbNewPropPacks">
            ${(state.propPacks.length ? state.propPacks : (window.HKProps ? window.HKProps.listPacks() : [])).map(p => `
              <label class="hkwb-chk" title="${esc(p.description || '')}">
                <input type="checkbox" value="${esc(p.id)}" ${state.newPropPacks.has(p.id) ? 'checked' : ''}>
                <span>${esc(p.label)}</span>
              </label>
            `).join('')}
          </div>
        </div>
        <button class="hkwb-btn primary" id="hkWbDoNew" ${state.busy ? 'disabled' : ''}>✨ 创建新区脚手架并导出单 HTML</button>
        ${renderResultBox()}
      `;

      const bindBound = (id, idx) => {
        document.getElementById(id)?.addEventListener('input', (e) => {
          state.newBounds[idx] = parseFloat(e.target.value);
          rebuildPickersAndNewPreview();
        });
      };
      bindBound('hkWbNx0', 0); bindBound('hkWbNx1', 1); bindBound('hkWbNz0', 2); bindBound('hkWbNz1', 3);
      document.getElementById('hkWbNewId')?.addEventListener('input', (e) => { state.newId = e.target.value.trim(); });
      document.getElementById('hkWbNewName')?.addEventListener('input', (e) => { state.newName = e.target.value; });
      document.querySelectorAll('[data-preset]').forEach(btn => {
        btn.addEventListener('click', () => {
          const p = btn.dataset.preset;
          if (p === 'south') { state.newBounds = [-7.25, 19.50, 18.00, 32.00]; state.newRefs = new Set(['04_south_park_subway']); }
          if (p === 'east')  { state.newBounds = [35.50, 50.50, -7.25, 25.50]; state.newRefs = new Set(['07_east_school']); }
          if (p === 'west')  { state.newBounds = [-34.25, -19.25, -7.25, 18.00]; state.newRefs = new Set(['05_west_shrine']); }
          if (p === 'north') { state.newBounds = [-19.25, 35.50, -48.75, -34.75]; state.newRefs = new Set(['06_north_river_east_wetland']); }
          rebuildPickersAndNewPreview();
          renderBody();
        });
      });
      document.querySelectorAll('#hkWbNewRefList input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) state.newRefs.add(cb.value); else state.newRefs.delete(cb.value);
          rebuildPickersAndNewPreview();
        });
      });
      document.getElementById('hkWbNewWater')?.addEventListener('change', (e) => { state.newWater = e.target.checked; });
      document.getElementById('hkWbNewWildlife')?.addEventListener('change', (e) => { state.newWildlife = e.target.checked; });
      document.getElementById('hkWbOpenStudioFromNew')?.addEventListener('click', () => window.open('/props', '_blank', 'noopener'));
      document.querySelectorAll('#hkWbNewPropPacks input[type=checkbox]').forEach(cb => {
        cb.addEventListener('change', () => {
          if (cb.checked) state.newPropPacks.add(cb.value);
          else state.newPropPacks.delete(cb.value);
        });
      });
      document.getElementById('hkWbDoNew')?.addEventListener('click', async () => {
        const data = await apiPost('/api/new-zone', {
          id: state.newId, name: state.newName, bounds: state.newBounds,
          refs: Array.from(state.newRefs), propPacks: Array.from(state.newPropPacks),
          withWater: state.newWater, withWildlife: state.newWildlife,
        });
        if (data) {
          state.lastResult = {
            ok: true,
            text: `已创建 zones/${data.zoneId}/ 并导出 ${data.distRelPath} (${data.lines} 行 / ${formatKB(data.sizeBytes)})\n${data.log || ''}`,
            downloadUrl: data.downloadUrl, previewUrl: data.previewUrl, filename: data.filename, reloadHint: true,
          };
          await fetchZones();
          triggerDownload(data.downloadUrl, data.filename);
        }
      });
    } else if (state.tab === 'ingest') {
      const propHtml = state.proposals.length
        ? `<div class="hkwb-sec">
            <div class="hkwb-label"><span>待本地 Agent 审阅的内核提案 (${state.proposals.length})</span></div>
            <div class="hkwb-assets">${state.proposals.map(p => `• <b>${esc(p.file)}</b> (${esc(p.zoneId)}, ${p.count} 条)`).join('<br>')}</div>
          </div>`
        : '';

      body.innerHTML = `
        ${staleWarn}
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>1. 选择外部网页端交回模式</span></div>
          <label class="hkwb-chk"><input type="radio" name="hkIngMode" value="slots" ${state.ingestMode === 'slots' ? 'checked' : ''}> <span>模式 A：仅贴回 3 个 SLOT 片段（推荐防截断）</span></label>
          <label class="hkwb-chk"><input type="radio" name="hkIngMode" value="html" ${state.ingestMode === 'html' ? 'checked' : ''}> <span>模式 B：完整单 HTML（自动校验 SHA-256 防改内核）</span></label>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label">
            <span>2. 选择文件或直接粘贴内容</span>
            <input type="file" id="hkWbIngFile" accept=".html,.js,.txt,.md" style="font-size:11px;max-width:170px;">
          </div>
          <textarea class="hkwb-textarea" id="hkWbIngText" placeholder="在此粘贴外部 AI 返回的 SLOT:TARGET_ZONE / SLOT:ZONE_ASSETS_MANIFEST / SLOT:SPEC_PROPOSALS 片段...">${esc(state.ingestText)}</textarea>
          ${state.ingestMode === 'html' ? `<label class="hkwb-chk"><input type="checkbox" id="hkWbAllowDiff" ${state.allowCoreDiff ? 'checked' : ''}> <span>允许忽略只读区 SHA-256 告警（慎用）</span></label>` : ''}
          <label class="hkwb-chk"><input type="checkbox" id="hkWbRebuildMerged" ${state.rebuildAfterIngest ? 'checked' : ''}> <span>入库后同时重打包最终单文件</span></label>
        </div>
        <button class="hkwb-btn primary" id="hkWbDoIngest" ${state.busy ? 'disabled' : ''}>📥 验签入库至本地 zones/</button>
        ${propHtml}
        ${renderResultBox()}
      `;

      document.querySelectorAll('input[name=hkIngMode]').forEach(r => {
        r.addEventListener('change', () => { state.ingestMode = r.value; renderBody(); });
      });
      document.getElementById('hkWbIngFile')?.addEventListener('change', async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        state.ingestFileName = f.name;
        state.ingestText = await f.text();
        if (f.name.endsWith('.html') && state.ingestText.includes('HIKARI_READONLY_SHA256')) state.ingestMode = 'html';
        renderBody();
      });
      document.getElementById('hkWbIngText')?.addEventListener('input', (e) => { state.ingestText = e.target.value; });
      document.getElementById('hkWbAllowDiff')?.addEventListener('change', (e) => { state.allowCoreDiff = e.target.checked; });
      document.getElementById('hkWbRebuildMerged')?.addEventListener('change', (e) => { state.rebuildAfterIngest = e.target.checked; });
      document.getElementById('hkWbDoIngest')?.addEventListener('click', async () => {
        const data = await apiPost('/api/ingest', {
          mode: state.ingestMode, content: state.ingestText, sourceName: state.ingestFileName,
          allowCoreDiff: state.allowCoreDiff, rebuildMerged: state.rebuildAfterIngest,
        });
        if (data) {
          state.lastResult = { ok: true, text: (data.log || '入库成功！') + '\n点击下方按钮刷新本地场景。', reloadHint: true };
          await fetchZones();
        }
      });
    } else if (state.tab === 'build') {
      body.innerHTML = `
        ${staleWarn}
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>最终发布单文件导出</span></div>
          <div style="font-size:11.5px;opacity:.85;line-height:1.5;">
            日常本地开发已通过拆分文件直接运行；仅在需要分享、归档或离线双击打开完整世界时，点击下方生成 <code>dist/hikarizaka_world_merged.html</code>。
          </div>
          <button class="hkwb-btn primary" id="hkWbDoBuild" ${state.busy ? 'disabled' : ''}>🚀 导出最终单文件主世界（下载 + 存至 dist/）</button>
        </div>
        <div class="hkwb-sec">
          <div class="hkwb-label"><span>自动化工程体检门禁 (validate.py)</span></div>
          <div class="hkwb-grid2">
            <button class="hkwb-btn" id="hkWbValFast" ${state.busy ? 'disabled' : ''}>🩺 快速体检</button>
            <button class="hkwb-btn" id="hkWbValFull" ${state.busy ? 'disabled' : ''}>🩺 全区拆分回归</button>
          </div>
        </div>
        ${renderResultBox()}
      `;

      document.getElementById('hkWbDoBuild')?.addEventListener('click', async () => {
        const data = await apiPost('/api/build-merged', {});
        if (data) {
          state.lastResult = {
            ok: true, text: `最终单文件已生成：${data.distRelPath}\n${data.lines} 行 / ${formatKB(data.sizeBytes)}`,
            downloadUrl: data.downloadUrl, previewUrl: data.previewUrl, filename: data.filename,
          };
          renderBody();
          triggerDownload(data.downloadUrl, data.filename);
        }
      });
      const runVal = async (full) => {
        const data = await apiPost('/api/validate', { full });
        if (data) {
          state.lastResult = { ok: true, text: data.output || 'ALL VALIDATIONS PASSED' };
          renderBody();
        }
      };
      document.getElementById('hkWbValFast')?.addEventListener('click', () => runVal(false));
      document.getElementById('hkWbValFull')?.addEventListener('click', () => runVal(true));
    }

    document.getElementById('hkWbReloadNow')?.addEventListener('click', () => window.location.reload());
  }

  // --- 顶栏事件与快捷键 ---
  const toggleBtn = document.getElementById('hkWbToggle');

  function setTab(t) {
    state.tab = t;
    document.querySelectorAll('.hkwb-tab').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
    setStudioMode(state.open && t === 'studio');
    if (!state.studioActive) rebuildPickersAndNewPreview();
    renderBody();
  }

  function setDrawerOpen(v) {
    state.open = !!v;
    window.__HIKARI_WORKBENCH_ACTIVE = state.open;
    if (state.open && window.Hikarizaka && Hikarizaka.FPController && Hikarizaka.FPController.active && typeof Hikarizaka.FPController.toggle === 'function') {
      Hikarizaka.FPController.toggle();
    }
    drawer.classList.toggle('open', state.open);
    toggleBtn.classList.toggle('active', state.open);
    toggleBtn.textContent = state.open ? '📦 退出模块工坊 (M)' : '📦 模块工坊 (M)';
    hintBar.classList.toggle('show', state.open);
    if (state.open && !state.zones.length) fetchZones();
    setStudioMode(state.open && state.tab === 'studio');
    if (!state.studioActive) rebuildPickersAndNewPreview();
    renderBody();
  }

  toggleBtn.addEventListener('click', () => setDrawerOpen(!state.open));

  document.querySelectorAll('.hkwb-tab').forEach(btn => {
    btn.addEventListener('click', () => setTab(btn.dataset.tab));
  });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT' || e.target.isContentEditable)) return;
    if (e.key === 'm' || e.key === 'M') setDrawerOpen(!state.open);
    if (e.key === 'Escape' && state.open) setDrawerOpen(false);
  });

  fetchZones().catch(err => console.warn('[LocalWorkbench] init error:', err));
})();
