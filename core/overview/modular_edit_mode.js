/**
 * core/overview/modular_edit_mode.js — Local Dev Pure Mesh-Body Modular Edit Mode
 * =============================================================================
 * 零选框、零丑陋方盒！复刻并升级「纯净 3D 模型本体呼吸高亮 + 可开关透视模式」：
 *   1. 主场景全城模式（!HIKARI_SPLIT_CONFIG）：「🧩 模块编辑」
 *      - 暂停正常点击交互（可选暂停场景动画）
 *      - 直接对每个模块的真实 3D 模型本体施加呼吸高亮：
 *          ★ 主选模块：暖金高亮呼吸闪烁
 *          ◆ 组合/邻区：翡翠青高亮呼吸闪烁
 *          未选模块：轻度压暗（开启「👁️ 透视模式」后半透明玻璃化，一眼透视遮挡区域）
 *      - 直接点击 3D 建筑/地面或列表多选，一键选邻区 / 单独打开 / 导出单 HTML
 *   2. 单场景模式（HIKARI_SPLIT_CONFIG）：「🧩 资产编辑」
 *      - 同样零选框！非资产建筑/地形自动压暗（开启「👁️ 透视模式」后建筑壳体半透明玻璃化，
 *        直接 X 光透视楼内与地下溶洞里的所有资产库物品！）
 *      - 本区所有公共资产库物品以真实 3D 模型本体亮显（悬停亮青发光 / 点击暖金呼吸高亮）
 *      - 直接点击场景中任意 3D 资产本体即可勾选并一键导出所选资产的独立工坊 HTML
 */
(function installHKModularEditMode() {
  'use strict';
  if (!window.HIKARI_LOCAL_DEV) return;

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;

  let active = false;
  let pauseAnim = true;
  let xrayMode = false;
  let isSingleMode = false;

  // Material derivation & pure mesh-body glow caches (ZERO wireframe boxes!)
  const origMaterials = new WeakMap();  // Object3D -> original material(s)
  const derivedMatCache = new Map();    // `${origMat.uuid}|${mode}` -> cloned Material
  const targetPulseMats = [];           // warm gold breathing
  const refPulseMats = [];              // emerald breathing
  const hoverPulseMats = [];            // bright aqua highlight

  // Main-world indexed meshes by zoneId
  let worldIndexed = false;
  const zoneMetaList = [];              // [{ id, num, name, color, bounds, seams }]
  const zoneMeshes = new Map();         // zoneId -> Set<Object3D>
  const selectedZones = [];             // ordered: [0]=★ primary, [1..]=◆ ref
  let hoveredZoneId = '';

  // Single-zone indexed meshes by propSource vs non-asset architecture
  let singleIndexed = false;
  const propFamilyMeshes = new Map();   // propSource -> Set<Object3D>
  const propFamilyMeta = new Map();     // propSource -> { propSource, label, packLabel, count, box3 }
  const nonAssetMeshes = new Set();     // terrain / landmark building meshes (dim or xray)
  const allAssetMeshList = [];          // flat array for fast mesh raycast
  const wlMetaList = [];                // [{ spawnKey, label }]
  const selectedPropKeys = new Set();
  const selectedWlKeys = new Set();
  let hoveredPropKey = '';
  let assetSearch = '';

  // Raycast & DOM
  let raycaster = null;
  const _ndc = new TT.Vector2();
  let dockEl = null;
  let tipEl = null;
  let toggleBtn = null;
  let _downX = 0, _downY = 0, _downActive = false;
  let _lastHoverMs = 0;

  const GOLD_EMISSIVE = new TT.Color(0xffbe2e);
  const GOLD_TINT = new TT.Color(0xfff1ba);
  const REF_EMISSIVE = new TT.Color(0x1cd49a);
  const REF_TINT = new TT.Color(0xbef7df);
  const HOVER_EMISSIVE = new TT.Color(0x52dcff);
  const HOVER_TINT = new TT.Color(0xdcf8ff);
  const AVAIL_EMISSIVE = new TT.Color(0x2fb8e6);

  const SKIP_ROOT_NAMES = new Set([
    'GlobalColliderVisualizer', '__HK_COLLIDER_REGISTRY_VIS__', '__HK_OVERVIEW_DEBUG__',
    'WORLD_CONTEXT_GHOST_BOUNDS', '__HK_MODULAR_EDIT_OVERLAY__',
  ]);

  function _getWorld() { return (typeof world !== 'undefined' && world) ? world : (window.world || null); }
  function _getScene() { return (typeof scene !== 'undefined' && scene) ? scene : (window.scene || null); }
  function _getCamera() { return (typeof camera !== 'undefined' && camera) ? camera : (window.HKOverviewCamera && window.HKOverviewCamera.camera) || null; }
  function _getControls() { return (typeof controls !== 'undefined' && controls) ? controls : (window.HKOverviewCamera && window.HKOverviewCamera.controls) || null; }
  function _getRenderer() { return (typeof renderer !== 'undefined' && renderer) ? renderer : null; }
  function _toast(msg, ms) {
    if (window.HKOverviewInteract && typeof window.HKOverviewInteract.showToast === 'function') {
      window.HKOverviewInteract.showToast(msg, ms || 3000);
    }
  }
  function _esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
  function _fmtBytes(b) { return b >= 1048576 ? (b / 1048576).toFixed(2) + ' MB' : Math.round((b || 0) / 1024) + ' KB'; }
  function _triggerDownload(url, filename) {
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || '';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  function _isSkippedObj(obj) {
    if (!obj) return true;
    // Skip source meshes whose visible geometry was already baked into 静态场景几何
    // (including invisible _hkBakedCarrierMat collider carriers) so edit-mode highlights
    // only target real rendered meshes and never double-index or clone invisible carriers.
    if (obj.userData && obj.userData.__hkBatchHidden === true) return true;
    if (obj.material && !Array.isArray(obj.material) && obj.material.userData && obj.material.userData.__hkColliderCarrier === true) return true;
    let cur = obj;
    while (cur) {
      if (SKIP_ROOT_NAMES.has(cur.name)) return true;
      if (cur.userData && (cur.userData.__hkColliderVis || cur.userData.__hkRegistryOverlay || cur.userData.__hkDebugWireframe)) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _resolvePropSource(obj) {
    let cur = obj;
    while (cur) {
      if (cur.userData && typeof cur.userData.propSource === 'string' && cur.userData.propSource.includes('/')) {
        return cur.userData.propSource;
      }
      cur = cur.parent;
    }
    return '';
  }

  // A globally batched mesh merges many prop sources into one geometry. Resolve the true
  // source asset from the hit triangle's vertex index via HKBatchProxy ranges.
  function _resolveBatchHitPropSource(obj, face) {
    const meta = obj && obj.userData && obj.userData.__hkBatchProxy;
    const ranges = meta && Array.isArray(meta.ranges) ? meta.ranges : null;
    if (!ranges || !face || !Number.isFinite(face.a)) return '';
    const v = face.a;
    for (let i = 0; i < ranges.length; i++) {
      const r = ranges[i];
      if (!r || !Number.isFinite(r.vStart) || !Number.isFinite(r.vCount)) continue;
      if (v >= r.vStart && v < r.vStart + r.vCount) {
        const root = r.root;
        if (root && root.userData && typeof root.userData.propSource === 'string') return root.userData.propSource;
        return _resolvePropSource(root);
      }
    }
    return '';
  }

  function _resolveZoneId(obj, b3, ctr) {
    let cur = obj;
    while (cur) {
      if (cur.userData && cur.userData.__hikariZoneId && zoneMeshes.has(cur.userData.__hikariZoneId)) {
        return cur.userData.__hikariZoneId;
      }
      cur = cur.parent;
    }
    try {
      b3.setFromObject(obj);
      if (!b3.isEmpty()) {
        b3.getCenter(ctr);
        for (let i = 0; i < zoneMetaList.length; i++) {
          const z = zoneMetaList[i];
          if (!z.bounds || !z.bounds.x || !z.bounds.z) continue;
          if (ctr.x >= z.bounds.x[0] - 0.15 && ctr.x <= z.bounds.x[1] + 0.15 &&
              ctr.z >= z.bounds.z[0] - 0.15 && ctr.z <= z.bounds.z[1] + 0.15) {
            return z.id;
          }
        }
      }
    } catch (_e) {}
    return '';
  }

  function _ensureWorldIndexed() {
    if (worldIndexed) return;
    worldIndexed = true;
    zoneMetaList.length = 0;
    zoneMeshes.clear();
    const zones = (window.WORLD_CONTEXT && Array.isArray(window.WORLD_CONTEXT.zones)) ? window.WORLD_CONTEXT.zones : [];
    for (let i = 0; i < zones.length; i++) {
      const z = zones[i];
      if (!z || !z.id || z.id === '99_template_demo') continue;
      zoneMetaList.push(z);
      zoneMeshes.set(z.id, new Set());
    }
    const wRoot = _getWorld();
    const sc = _getScene();
    if (sc) sc.updateMatrixWorld(true);
    const b3 = new TT.Box3();
    const ctr = new TT.Vector3();

    const visit = (root) => {
      if (!root) return;
      root.traverse((obj) => {
        if (!obj || obj.isPoints || !(obj.isMesh || obj.isLineSegments || obj.isSprite)) return;
        if (_isSkippedObj(obj)) return;
        const zid = _resolveZoneId(obj, b3, ctr);
        if (zid && zoneMeshes.has(zid)) {
          zoneMeshes.get(zid).add(obj);
          if (!origMaterials.has(obj)) origMaterials.set(obj, obj.material);
        }
      });
    };
    visit(wRoot);
    const wv3 = window.__HIKARI_WILDLIFE_V3__;
    if (wv3 && wv3.wildlifeRoot) visit(wv3.wildlifeRoot);
  }

  function _ensureSingleZoneIndexed() {
    if (singleIndexed) return;
    singleIndexed = true;
    propFamilyMeshes.clear();
    propFamilyMeta.clear();
    nonAssetMeshes.clear();
    allAssetMeshList.length = 0;
    wlMetaList.length = 0;

    // Seed friendly labels + instance counts + focus Box3 from pre-batch snapshots
    const snaps = Array.isArray(window.__HK_SCENE_PROP_INSTANCES) ? window.__HK_SCENE_PROP_INSTANCES : [];
    for (let i = 0; i < snaps.length; i++) {
      const s = snaps[i];
      if (!s || !s.propSource) continue;
      if (!propFamilyMeta.has(s.propSource)) {
        const b = (s.min && s.max) ? new TT.Box3(new TT.Vector3(...s.min), new TT.Vector3(...s.max)) : null;
        propFamilyMeta.set(s.propSource, {
          propSource: s.propSource,
          label: s.label || s.propId || s.propSource,
          packLabel: s.packLabel || s.packId || '',
          count: 0,
          box3: b,
        });
      }
      propFamilyMeta.get(s.propSource).count++;
    }

    const packLabelLookup = new Map();
    if (window.HKProps && typeof window.HKProps.listPacks === 'function') {
      for (const pk of window.HKProps.listPacks()) {
        for (const it of (pk.items || [])) {
          packLabelLookup.set(`${pk.id}/${it.id}`, { label: it.label || it.id, packLabel: pk.label || pk.id });
        }
      }
    }

    const wRoot = _getWorld();
    const sc = _getScene();
    if (sc) sc.updateMatrixWorld(true);
    if (wRoot) {
      wRoot.traverse((obj) => {
        if (!obj || obj.isPoints || !(obj.isMesh || obj.isLineSegments || obj.isSprite)) return;
        if (_isSkippedObj(obj)) return;
        if (!origMaterials.has(obj)) origMaterials.set(obj, obj.material);
        const ps = _resolvePropSource(obj);
        if (ps) {
          if (!propFamilyMeshes.has(ps)) propFamilyMeshes.set(ps, new Set());
          propFamilyMeshes.get(ps).add(obj);
          if (obj.isMesh) allAssetMeshList.push(obj);
          if (!propFamilyMeta.has(ps)) {
            const info = packLabelLookup.get(ps);
            const parts = ps.split('/');
            const b = new TT.Box3().setFromObject(obj);
            propFamilyMeta.set(ps, {
              propSource: ps,
              label: (info && info.label) || parts[1] || ps,
              packLabel: (info && info.packLabel) || parts[0] || '',
              count: 1,
              box3: b.isEmpty() ? null : b,
            });
          }
        } else {
          nonAssetMeshes.add(obj);
        }
      });
    }

    // Wildlife declared in active zone(s)
    const ctx = window.WORLD_CONTEXT;
    const activeWl = [];
    if (ctx && Array.isArray(ctx.zones) && Array.isArray(ctx.activeZoneIds)) {
      const actSet = new Set(ctx.activeZoneIds);
      for (const z of ctx.zones) {
        if (actSet.has(z.id) && Array.isArray(z.wildlifeSpawns)) {
          for (const sk of z.wildlifeSpawns) if (!activeWl.includes(sk)) activeWl.push(sk);
        }
      }
    }
    const wlLabels = {
      cat_calico: '三花猫', cat_ginger: '橘猫', sparrow_flock: '电线麻雀群', sparrow_hero: '地面主角麻雀',
      koi: '溪潭锦鲤', dragonfly: '水岸蜻蜓', swallow: '高空雨燕', butterflies: '公园彩蝶',
      salamander: '溶洞蓝斑水蝾螈', bat: '溶洞栖息蝙蝠', underground_fish: '地下暗河盲鱼',
      fox: '西山神社赤狐', duck: '北岸绿头鸭', duckling: '幼年小黄鸭', egret: '浅滩大白鹭',
      kingfisher: '栖木翠鸟', river_fish: '北岸溪鱼群',
      rabbit_daifuku: '校园大福白兔', rabbit_kuri: '校园板栗褐兔', rabbit_goma: '校园芝麻灰兔',
    };
    for (const sk of activeWl) wlMetaList.push({ spawnKey: sk, label: wlLabels[sk] || sk });
  }

  function _getDerivedMaterial(origMat, mode) {
    if (!origMat || mode === 'normal') return origMat;
    if (Array.isArray(origMat)) return origMat.map(m => _getDerivedMaterial(m, mode));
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
          cloned.color.r * 0.40 + 0.08,
          cloned.color.g * 0.43 + 0.09,
          cloned.color.b * 0.47 + 0.11
        );
      }
      if (cloned.isLineBasicMaterial) {
        cloned.transparent = true;
        cloned.opacity = Math.min(cloned.opacity || 1, 0.22);
      }
    } else if (mode === 'xray') {
      cloned.transparent = true;
      cloned.opacity = cloned.isLineBasicMaterial ? 0.12 : 0.15;
      cloned.depthWrite = false;
      if (cloned.color && cloned.color.isColor) {
        cloned.color.setRGB(
          cloned.color.r * 0.55 + 0.16,
          cloned.color.g * 0.62 + 0.18,
          cloned.color.b * 0.68 + 0.20
        );
      }
    } else if (mode === 'avail') {
      if (cloned.emissive && cloned.emissive.isColor) {
        cloned.emissive.copy(AVAIL_EMISSIVE);
        cloned.emissiveIntensity = 0.14;
      }
    } else if (mode === 'hover') {
      const hasEm = !!(cloned.emissive && cloned.emissive.isColor);
      if (hasEm) {
        cloned.emissive.copy(HOVER_EMISSIVE);
        cloned.emissiveIntensity = 0.42;
      }
      if (cloned.color && cloned.color.isColor && !cloned.isLineBasicMaterial) {
        cloned.color.lerp(HOVER_TINT, 0.22);
      }
      hoverPulseMats.push({ mat: cloned, hasEm });
    } else if (mode === 'target') {
      const hasEm = !!(cloned.emissive && cloned.emissive.isColor);
      if (hasEm) {
        cloned.emissive.copy(GOLD_EMISSIVE);
        cloned.emissiveIntensity = 0.30;
      }
      targetPulseMats.push({
        mat: cloned,
        baseColor: (cloned.color && cloned.color.isColor) ? origMat.color.clone() : null,
        hasEm,
        isLine: !!cloned.isLineBasicMaterial,
      });
    } else if (mode === 'ref') {
      const hasEm = !!(cloned.emissive && cloned.emissive.isColor);
      if (hasEm) {
        cloned.emissive.copy(REF_EMISSIVE);
        cloned.emissiveIntensity = 0.20;
      }
      refPulseMats.push({
        mat: cloned,
        baseColor: (cloned.color && cloned.color.isColor) ? origMat.color.clone() : null,
        hasEm,
        isLine: !!cloned.isLineBasicMaterial,
      });
    }

    derivedMatCache.set(key, cloned);
    return cloned;
  }

  function _applyMaterialMode(objSet, mode) {
    if (!objSet) return;
    for (const obj of objSet) {
      const orig = origMaterials.get(obj);
      if (!orig) continue;
      obj.material = _getDerivedMaterial(orig, mode);
    }
  }

  function _applyVisualStates() {
    if (!isSingleMode) {
      _ensureWorldIndexed();
      const anySelected = selectedZones.length > 0;
      const bgMode = xrayMode ? 'xray' : (anySelected ? 'dim' : 'normal');
      for (const [zid, objs] of zoneMeshes.entries()) {
        if (!active) {
          _applyMaterialMode(objs, 'normal');
          continue;
        }
        const idx = selectedZones.indexOf(zid);
        if (idx === 0) _applyMaterialMode(objs, 'target');
        else if (idx > 0) _applyMaterialMode(objs, 'ref');
        else if (hoveredZoneId === zid) _applyMaterialMode(objs, 'hover');
        else _applyMaterialMode(objs, bgMode);
      }
    } else {
      _ensureSingleZoneIndexed();
      if (!active) {
        _applyMaterialMode(nonAssetMeshes, 'normal');
        for (const objs of propFamilyMeshes.values()) _applyMaterialMode(objs, 'normal');
      } else {
        // Non-asset architecture/terrain: dimmed normally, or translucent X-ray glass when透视模式 ON!
        _applyMaterialMode(nonAssetMeshes, xrayMode ? 'xray' : 'dim');
        const anySel = selectedPropKeys.size > 0;
        for (const [ps, objs] of propFamilyMeshes.entries()) {
          if (selectedPropKeys.has(ps)) _applyMaterialMode(objs, 'target');
          else if (hoveredPropKey === ps) _applyMaterialMode(objs, 'hover');
          else _applyMaterialMode(objs, anySel ? 'avail' : 'avail');
        }
      }
    }
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  }

  function _tickPulse(tSec) {
    if (!active) return;
    const kTgt = 0.5 + 0.5 * Math.sin(tSec * 3.4);
    for (let i = 0; i < targetPulseMats.length; i++) {
      const it = targetPulseMats[i];
      if (it.hasEm) it.mat.emissiveIntensity = 0.16 + kTgt * 0.48;
      if (it.baseColor && !it.isLine) it.mat.color.copy(it.baseColor).lerp(GOLD_TINT, 0.08 + kTgt * 0.18);
    }
    const kRef = 0.5 + 0.5 * Math.sin(tSec * 2.6 + 1.4);
    for (let i = 0; i < refPulseMats.length; i++) {
      const it = refPulseMats[i];
      if (it.hasEm) it.mat.emissiveIntensity = 0.10 + kRef * 0.30;
      if (it.baseColor && !it.isLine) it.mat.color.copy(it.baseColor).lerp(REF_TINT, 0.05 + kRef * 0.12);
    }
    if (targetPulseMats.length || refPulseMats.length) {
      if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
    }
  }

  function _injectStyles() {
    if (document.getElementById('hkModEditStyles')) return;
    const st = document.createElement('style');
    st.id = 'hkModEditStyles';
    st.textContent = `
      #hkModDock {
        position: fixed; left: 16px; bottom: 16px; z-index: 9990;
        width: min(375px, calc(100vw - 32px)); max-height: min(68vh, 520px);
        display: none; flex-direction: column; gap: 8px;
        background: rgba(251, 248, 238, 0.95); color: #223530;
        border: 1.5px solid rgba(52, 108, 90, 0.36); border-radius: 14px;
        box-shadow: 0 12px 32px rgba(18, 34, 29, 0.22);
        padding: 12px 13px; backdrop-filter: blur(8px);
        font-family: -apple-system, BlinkMacSystemFont, "Microsoft YaHei", "PingFang SC", sans-serif;
      }
      #hkModDock.open { display: flex; }
      #hkModDock .hd { display: flex; align-items: center; justify-content: space-between; gap: 8px; border-bottom: 1px solid rgba(52,72,66,0.14); padding-bottom: 7px; }
      #hkModDock .hd h3 { margin: 0; font-size: 13.5px; font-weight: 800; color: #1f4d3f; }
      #hkModDock .sub { font-size: 11px; color: #566b64; line-height: 1.4; }
      #hkModDock .row { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
      #hkModDock .btn {
        font: inherit; font-size: 11.5px; font-weight: 700; padding: 5px 9px; border-radius: 8px;
        border: 1px solid rgba(52,72,66,0.22); background: #fff; color: #243832; cursor: pointer;
        display: inline-flex; align-items: center; gap: 4px; text-decoration: none;
      }
      #hkModDock .btn:hover { border-color: #2f6c5a; color: #2f6c5a; }
      #hkModDock .btn.on { background: #2f6c5a; color: #fff; border-color: #2f6c5a; }
      #hkModDock .btn.primary { background: #2f6c5a; color: #fff; border-color: #2f6c5a; }
      #hkModDock .btn.primary:hover { background: #245748; color: #fff; }
      #hkModDock .btn.primary:disabled, #hkModDock .btn:disabled { opacity: 0.45; cursor: not-allowed; }
      #hkModDock .list {
        overflow-y: auto; max-height: 245px; display: flex; flex-direction: column; gap: 4px; padding-right: 2px;
      }
      #hkModDock .chip-item {
        display: flex; align-items: center; justify-content: space-between; gap: 6px;
        padding: 6px 8px; border-radius: 8px; border: 1px solid rgba(52,72,66,0.14);
        background: rgba(255,255,255,0.84); cursor: pointer; font-size: 12px; transition: all 0.12s;
      }
      #hkModDock .chip-item:hover { border-color: #2f6c5a; background: #f4faf7; }
      #hkModDock .chip-item.sel-primary { border-color: #d99116; background: #fff7e6; font-weight: 700; }
      #hkModDock .chip-item.sel-ref { border-color: #248a63; background: #e8f8f1; font-weight: 700; }
      #hkModDock .badge { font-size: 10.5px; padding: 1px 6px; border-radius: 999px; background: rgba(52,72,66,0.1); color: #3d524b; white-space: nowrap; }
      #hkModDock .chip-item.sel-primary .badge { background: #e09f1f; color: #fff; }
      #hkModDock .chip-item.sel-ref .badge { background: #248a63; color: #fff; }
      #hkModDock input[type="search"] {
        width: 100%; box-sizing: border-box; padding: 5px 8px; border-radius: 8px;
        border: 1px solid rgba(52,72,66,0.22); background: #fff; font-size: 12px; outline: none;
      }
      #hkModTip {
        position: fixed; z-index: 9999; pointer-events: none; display: none;
        padding: 5px 10px; border-radius: 8px; background: rgba(20, 38, 33, 0.92); color: #f6fcf9;
        font-size: 12px; font-weight: 700; white-space: nowrap;
        box-shadow: 0 6px 18px rgba(0,0,0,0.25);
        font-family: -apple-system, BlinkMacSystemFont, "Microsoft YaHei", "PingFang SC", sans-serif;
      }
      #modularEditBtn.active {
        background: #d99116 !important; color: #fff !important; border-color: #b8760b !important;
      }
    `;
    document.head.appendChild(st);
  }

  function _ensureDOM() {
    _injectStyles();
    if (!dockEl) {
      dockEl = document.createElement('aside');
      dockEl.id = 'hkModDock';
      document.body.appendChild(dockEl);
    }
    if (!tipEl) {
      tipEl = document.createElement('div');
      tipEl.id = 'hkModTip';
      document.body.appendChild(tipEl);
    }
  }

  function _focusBox(box3) {
    if (!box3 || box3.isEmpty()) return;
    const ctrls = _getControls();
    const cam = _getCamera();
    if (!ctrls || !cam) return;
    const c = new TT.Vector3();
    const sz = new TT.Vector3();
    box3.getCenter(c);
    box3.getSize(sz);
    const dx = cam.position.x - ctrls.target.x;
    const dy = cam.position.y - ctrls.target.y;
    const dz = cam.position.z - ctrls.target.z;
    ctrls.target.copy(c);
    cam.position.set(c.x + dx, c.y + dy, c.z + dz);
    const radius = Math.max(0.8, Math.hypot(sz.x, sz.y, sz.z) * 0.5);
    cam.zoom = TT.MathUtils.clamp(12 / radius, 1.0, 4.6);
    cam.updateProjectionMatrix();
    ctrls.update();
    if (typeof window.__markSceneDirty === 'function') window.__markSceneDirty();
  }

  function _toggleZoneSelection(zid) {
    const idx = selectedZones.indexOf(zid);
    if (idx >= 0) selectedZones.splice(idx, 1);
    else selectedZones.push(zid);
    _applyVisualStates();
    _renderDock();
  }

  function _togglePropSelection(ps) {
    if (selectedPropKeys.has(ps)) selectedPropKeys.delete(ps);
    else selectedPropKeys.add(ps);
    _applyVisualStates();
    _renderDock();
  }

  function _toggleWlSelection(sk) {
    if (selectedWlKeys.has(sk)) selectedWlKeys.delete(sk);
    else selectedWlKeys.add(sk);
    _renderDock();
  }

  function setXrayMode(next) {
    xrayMode = !!next;
    if (active) {
      _applyVisualStates();
      _renderDock();
    }
  }

  async function _exportSelectedZones() {
    if (!selectedZones.length) return;
    _toast(`⏳ 正在导出所选 ${selectedZones.length} 个模块的单 HTML…`, 4000);
    try {
      const res = await fetch('/api/split', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ zones: selectedZones.slice(), allProps: false, withWildlife: false }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '导出失败');
      _toast(`✅ 已导出 ${data.filename}（${_fmtBytes(data.sizeBytes)}），开始下载`, 4200);
      _triggerDownload(data.downloadUrl, data.filename);
    } catch (err) {
      _toast(`❌ 导出失败：${err.message}`, 4200);
    }
  }

  async function _exportSelectedAssets() {
    const items = Array.from(selectedPropKeys);
    const wl = Array.from(selectedWlKeys);
    if (!items.length && !wl.length) return;
    const activeZone = (window.HIKARI_SPLIT_CONFIG && window.HIKARI_SPLIT_CONFIG.targetZoneId) || 'zone';
    const scopeTitle = `${activeZone}_selected_${items.length}p_${wl.length}w`;
    _toast(`⏳ 正在导出所选资产（${items.length} 族静态 · ${wl.length} 组动物）为单 HTML…`, 4000);
    try {
      const res = await fetch('/api/props/export', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items, wildlifeSpawns: wl, includeWildlife: wl.length > 0, scopeTitle }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || '导出失败');
      _toast(`✅ 已导出 ${data.filename}（${_fmtBytes(data.sizeBytes)}），开始下载`, 4200);
      _triggerDownload(data.downloadUrl, data.filename);
    } catch (err) {
      _toast(`❌ 资产导出失败：${err.message}`, 4200);
    }
  }

  function _renderDock() {
    _ensureDOM();
    if (!active) {
      dockEl.classList.remove('open');
      return;
    }
    dockEl.classList.add('open');

    if (!isSingleMode) {
      dockEl.innerHTML = `
        <div class="hd">
          <h3>🧩 全城模块化编辑（模型本体高亮）</h3>
          <button class="btn" id="hkModCloseBtn" style="padding:2px 7px;">✕ 退出</button>
        </div>
        <div class="row" style="justify-content:space-between;">
          <div class="row">
            <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="checkbox" id="hkModPauseCb" ${pauseAnim ? 'checked' : ''} /> ⏸ 暂停动画
            </label>
            <button class="btn ${xrayMode ? 'on' : ''}" id="hkModXrayBtn" title="快捷键 X：未选模块半透明玻璃化，透视看穿遮挡与地下层">👁️ 透视模式${xrayMode ? '：开' : ''}</button>
          </div>
          <div class="row">
            <button class="btn" id="hkModPickNeighbors" ${selectedZones.length ? '' : 'disabled'} title="自动加入所选模块的接缝邻区">🔗 选邻区</button>
            <button class="btn" id="hkModClearBtn">清空</button>
          </div>
        </div>
        <div class="list" id="hkModZoneList">
          ${zoneMetaList.map(z => {
            const idx = selectedZones.indexOf(z.id);
            const cls = idx === 0 ? 'sel-primary' : (idx > 0 ? 'sel-ref' : '');
            const tag = idx === 0 ? '★ 主选' : (idx > 0 ? '◆ 组合' : '未选');
            return `<div class="chip-item ${cls}" data-zid="${_esc(z.id)}">
              <span>${String(z.num).padStart(2, '0')} · ${_esc((z.name || z.id).split('（')[0].split('・')[0])}</span>
              <span class="badge">${tag}</span>
            </div>`;
          }).join('')}
        </div>
        <div class="row">
          <button class="btn" id="hkModOpenSingle" style="flex:1;justify-content:center;" ${selectedZones.length ? '' : 'disabled'}>⚡ 单独打开所选</button>
          <button class="btn primary" id="hkModExportZones" style="flex:1.3;justify-content:center;" ${selectedZones.length ? '' : 'disabled'}>📦 导出所选 HTML (${selectedZones.length})</button>
        </div>
      `;
      dockEl.querySelector('#hkModCloseBtn').onclick = () => setActive(false);
      dockEl.querySelector('#hkModPauseCb').onchange = (e) => {
        pauseAnim = !!e.target.checked;
        window.__HK_MODULAR_EDIT_PAUSED = active && pauseAnim;
      };
      dockEl.querySelector('#hkModXrayBtn').onclick = () => setXrayMode(!xrayMode);
      dockEl.querySelector('#hkModClearBtn').onclick = () => { selectedZones.length = 0; _applyVisualStates(); _renderDock(); };
      dockEl.querySelector('#hkModPickNeighbors').onclick = () => {
        if (!selectedZones.length) return;
        const base = zoneMetaList.find(z => z.id === selectedZones[0]);
        if (base && base.seams) {
          for (const s of Object.values(base.seams)) {
            if (s && s.neighbor && !selectedZones.includes(s.neighbor) && zoneMeshes.has(s.neighbor)) {
              selectedZones.push(s.neighbor);
            }
          }
          _applyVisualStates();
          _renderDock();
        }
      };
      dockEl.querySelector('#hkModOpenSingle').onclick = () => {
        if (!selectedZones.length) return;
        location.href = '/?zones=' + encodeURIComponent(selectedZones.join(','));
      };
      dockEl.querySelector('#hkModExportZones').onclick = _exportSelectedZones;
      dockEl.querySelectorAll('#hkModZoneList .chip-item').forEach(el => {
        el.onmouseenter = () => { hoveredZoneId = el.dataset.zid; _applyVisualStates(); };
        el.onmouseleave = () => { hoveredZoneId = ''; _applyVisualStates(); };
        el.onclick = () => _toggleZoneSelection(el.dataset.zid);
      });
    } else {
      const q = (assetSearch || '').trim().toLowerCase();
      const fams = Array.from(propFamilyMeta.values()).filter(f => !q || `${f.label} ${f.propSource} ${f.packLabel}`.toLowerCase().includes(q));
      const wls = wlMetaList.filter(w => !q || `${w.label} ${w.spawnKey}`.toLowerCase().includes(q));
      const totalSel = selectedPropKeys.size + selectedWlKeys.size;
      const totalInst = Array.from(propFamilyMeta.values()).reduce((s, f) => s + (f.count || 0), 0);

      dockEl.innerHTML = `
        <div class="hd">
          <h3>🧩 资产模块化编辑（模型本体高亮）</h3>
          <button class="btn" id="hkModCloseBtn" style="padding:2px 7px;">✕ 退出</button>
        </div>
        <div class="sub">已亮显本区 <b>${propFamilyMeta.size}</b> 族（${totalInst} 件）资产库模型${wlMetaList.length ? `与 <b>${wlMetaList.length}</b> 组动物` : ''}。直接点击 3D 物件选择导出。</div>
        <div class="row" style="justify-content:space-between;">
          <div class="row">
            <label style="font-size:11.5px;display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
              <input type="checkbox" id="hkModPauseCb" ${pauseAnim ? 'checked' : ''} /> ⏸ 暂停
            </label>
            <button class="btn ${xrayMode ? 'on' : ''}" id="hkModXrayBtn" title="快捷键 X：非资产建筑/地形半透明玻璃化，透视看穿楼内与地下资产">👁️ 透视模式${xrayMode ? '：开' : ''}</button>
          </div>
          <div class="row">
            <button class="btn" id="hkModSelAll">全选</button>
            <button class="btn" id="hkModClearBtn">清空</button>
          </div>
        </div>
        <input type="search" id="hkModSearch" placeholder="🔍 筛选本区资产…" value="${_esc(assetSearch)}" />
        <div class="list" id="hkModAssetList">
          ${fams.map(f => {
            const isSel = selectedPropKeys.has(f.propSource);
            return `<div class="chip-item ${isSel ? 'sel-primary' : ''}" data-ps="${_esc(f.propSource)}">
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">📦 ${_esc(f.label)}</span>
              <span class="badge">${isSel ? '★ 已选' : '×' + f.count}</span>
            </div>`;
          }).join('')}
          ${wls.map(w => {
            const isSel = selectedWlKeys.has(w.spawnKey);
            return `<div class="chip-item ${isSel ? 'sel-ref' : ''}" data-wl="${_esc(w.spawnKey)}">
              <span>🐾 ${_esc(w.label)}</span>
              <span class="badge">${isSel ? '★ 已选' : '动物'}</span>
            </div>`;
          }).join('')}
        </div>
        <div class="row">
          <button class="btn" id="hkModOpenStudio" style="flex:1;justify-content:center;" ${totalSel ? '' : 'disabled'}>🎨 工坊查看</button>
          <button class="btn primary" id="hkModExportAssets" style="flex:1.4;justify-content:center;" ${totalSel ? '' : 'disabled'}>📦 导出所选资产 HTML (${totalSel})</button>
        </div>
      `;
      dockEl.querySelector('#hkModCloseBtn').onclick = () => setActive(false);
      dockEl.querySelector('#hkModPauseCb').onchange = (e) => {
        pauseAnim = !!e.target.checked;
        window.__HK_MODULAR_EDIT_PAUSED = active && pauseAnim;
      };
      dockEl.querySelector('#hkModXrayBtn').onclick = () => setXrayMode(!xrayMode);
      dockEl.querySelector('#hkModSelAll').onclick = () => {
        for (const f of propFamilyMeta.values()) selectedPropKeys.add(f.propSource);
        for (const w of wlMetaList) selectedWlKeys.add(w.spawnKey);
        _applyVisualStates();
        _renderDock();
      };
      dockEl.querySelector('#hkModClearBtn').onclick = () => {
        selectedPropKeys.clear();
        selectedWlKeys.clear();
        _applyVisualStates();
        _renderDock();
      };
      const inp = dockEl.querySelector('#hkModSearch');
      inp.oninput = () => { assetSearch = inp.value || ''; _renderDock(); };
      dockEl.querySelector('#hkModOpenStudio').onclick = () => {
        const qs = [];
        if (selectedPropKeys.size) qs.push('items=' + encodeURIComponent(Array.from(selectedPropKeys).join(',')));
        if (selectedWlKeys.size) qs.push('wildlife=' + encodeURIComponent(Array.from(selectedWlKeys).join(',')));
        if (qs.length) window.open('/studio?' + qs.join('&'), '_blank');
      };
      dockEl.querySelector('#hkModExportAssets').onclick = _exportSelectedAssets;
      dockEl.querySelectorAll('#hkModAssetList [data-ps]').forEach(el => {
        const ps = el.dataset.ps;
        el.onmouseenter = () => { hoveredPropKey = ps; _applyVisualStates(); };
        el.onmouseleave = () => { hoveredPropKey = ''; _applyVisualStates(); };
        el.onclick = () => {
          _togglePropSelection(ps);
          const fam = propFamilyMeta.get(ps);
          if (fam && fam.box3 && selectedPropKeys.has(ps)) _focusBox(fam.box3);
        };
      });
      dockEl.querySelectorAll('#hkModAssetList [data-wl]').forEach(el => {
        el.onclick = () => _toggleWlSelection(el.dataset.wl);
      });
    }
  }

  function _pickRealMeshAt(clientX, clientY) {
    const ren = _getRenderer();
    const cam = _getCamera();
    if (!ren || !cam) return null;
    const rect = ren.domElement.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) return null;
    if (!raycaster) raycaster = new TT.Raycaster();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(_ndc, cam);

    if (isSingleMode) {
      if (!allAssetMeshList.length) return null;
      let hits = [];
      try { hits = raycaster.intersectObjects(allAssetMeshList, false) || []; } catch (_e) { return null; }
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (!h || !h.object || !h.object.visible) continue;
        let ps = '';
        if (h.object.userData && h.object.userData.__hkBatchProxy && h.face) {
          ps = _resolveBatchHitPropSource(h.object, h.face);
        }
        if (!ps) ps = _resolvePropSource(h.object);
        if (ps && propFamilyMeta.has(ps)) return { kind: 'prop', propSource: ps, meta: propFamilyMeta.get(ps) };
      }
      return null;
    } else {
      const wRoot = _getWorld();
      if (!wRoot) return null;
      let hits = [];
      try { hits = raycaster.intersectObject(wRoot, true) || []; } catch (_e) { return null; }
      const b3 = new TT.Box3();
      const ctr = new TT.Vector3();
      for (let i = 0; i < hits.length; i++) {
        const h = hits[i];
        if (!h || !h.object || !h.object.visible || !h.object.isMesh) continue;
        if (_isSkippedObj(h.object)) continue;
        const zid = _resolveZoneId(h.object, b3, ctr);
        if (zid && zoneMeshes.has(zid)) {
          const z = zoneMetaList.find(m => m.id === zid);
          return { kind: 'zone', zoneId: zid, meta: z };
        }
      }
      return null;
    }
  }

  function _onPointerDown(e) {
    if (!active || e.button !== 0) { _downActive = false; return; }
    _downActive = true;
    _downX = e.clientX;
    _downY = e.clientY;
  }

  function _onPointerMove(e) {
    if (!active) return;
    if (_downActive && Math.hypot(e.clientX - _downX, e.clientY - _downY) > 6) {
      if (tipEl) tipEl.style.display = 'none';
      return;
    }
    const now = performance.now();
    if (now - _lastHoverMs < 55) return;
    _lastHoverMs = now;
    const hit = _pickRealMeshAt(e.clientX, e.clientY);
    if (!hit) {
      if (hoveredZoneId || hoveredPropKey) {
        hoveredZoneId = '';
        hoveredPropKey = '';
        _applyVisualStates();
      }
      if (tipEl) tipEl.style.display = 'none';
      return;
    }
    if (hit.kind === 'zone') {
      if (hoveredZoneId !== hit.zoneId) { hoveredZoneId = hit.zoneId; _applyVisualStates(); }
      if (tipEl && hit.meta) {
        tipEl.textContent = `🗺️ ${String(hit.meta.num).padStart(2, '0')} · ${(hit.meta.name || hit.zoneId).split('（')[0]}（点击选中/取消）`;
        tipEl.style.left = (e.clientX + 14) + 'px';
        tipEl.style.top = (e.clientY + 16) + 'px';
        tipEl.style.display = 'block';
      }
    } else if (hit.kind === 'prop') {
      if (hoveredPropKey !== hit.propSource) { hoveredPropKey = hit.propSource; _applyVisualStates(); }
      if (tipEl && hit.meta) {
        tipEl.textContent = `📦 ${hit.meta.label} · ${hit.propSource}（点击选中/取消）`;
        tipEl.style.left = (e.clientX + 14) + 'px';
        tipEl.style.top = (e.clientY + 16) + 'px';
        tipEl.style.display = 'block';
      }
    }
  }

  function _onPointerUp(e) {
    if (!active || !_downActive) return;
    _downActive = false;
    if (e.button !== 0) return;
    if (Math.hypot(e.clientX - _downX, e.clientY - _downY) > 6) return;
    const hit = _pickRealMeshAt(e.clientX, e.clientY);
    if (!hit) return;
    if (hit.kind === 'zone') _toggleZoneSelection(hit.zoneId);
    else if (hit.kind === 'prop') _togglePropSelection(hit.propSource);
  }

  function setActive(next) {
    const target = !!next;
    if (active === target) return;
    active = target;
    isSingleMode = !!(window.HIKARI_SPLIT_CONFIG && window.HIKARI_SPLIT_CONFIG.targetZoneId);
    window.__HK_MODULAR_EDIT_ACTIVE = active;
    window.__HK_MODULAR_EDIT_PAUSED = active && pauseAnim;
    if (toggleBtn) toggleBtn.classList.toggle('active', active);

    if (active) {
      _applyVisualStates();
      _renderDock();
      _toast(
        isSingleMode
          ? '🧩 资产编辑模式：模型本体亮显（按 X 或点「透视模式」可透视楼内/地下资产）'
          : '🧩 模块编辑模式：点击 3D 模块本体呼吸高亮选择（按 X 可开启透视模式）',
        3400
      );
    } else {
      hoveredZoneId = '';
      hoveredPropKey = '';
      if (tipEl) tipEl.style.display = 'none';
      _applyVisualStates();
      _renderDock();
    }
  }

  function _bind() {
    toggleBtn = document.getElementById('modularEditBtn');
    if (toggleBtn && !toggleBtn.__hkModBound) {
      toggleBtn.__hkModBound = true;
      toggleBtn.addEventListener('click', () => setActive(!active));
      // 本地开发顶栏并排挂载一键「⚡ 性能诊断」按钮（免开 F12 控制台）
      if (!document.getElementById('hkPerfDiagBtn') && toggleBtn.parentElement) {
        const diagBtn = document.createElement('button');
        diagBtn.id = 'hkPerfDiagBtn';
        diagBtn.type = 'button';
        diagBtn.className = toggleBtn.className;
        diagBtn.textContent = '⚡ 性能诊断';
        diagBtn.title = '一键运行 120 帧二分隔离性能诊断并弹出报告';
        diagBtn.addEventListener('click', async () => {
          if (diagBtn.disabled) return;
          diagBtn.disabled = true;
          diagBtn.textContent = '⏳ 诊断中...';
          try {
            const resp = await fetch('/core/overview/zone01_full_diag.js?t=' + Date.now());
            const code = await resp.text();
            (0, eval)(code);
            if (typeof window.__runZone01FullDiag === 'function') {
              await window.__runZone01FullDiag({
                T: TT,
                renderer: _getRenderer(),
                scene: _getScene(),
                camera: _getCamera(),
                world: _getWorld(),
                controls: _getControls(),
                animators: (typeof animators !== 'undefined' && Array.isArray(animators)) ? animators : null,
                TimeSystem: (typeof TimeSystem !== 'undefined') ? TimeSystem : window.TimeSystem,
                WeatherSystem: (typeof WeatherSystem !== 'undefined') ? WeatherSystem : window.WeatherSystem,
                HKLightBudgetGovernor: window.HKLightBudgetGovernor || null,
                HKRuntime: window.HKRuntime || null,
              });
            }
          } catch (err) {
            _toast('性能诊断加载失败: ' + err, 3500);
          } finally {
            diagBtn.disabled = false;
            diagBtn.textContent = '⚡ 性能诊断';
          }
        });
        toggleBtn.parentElement.insertBefore(diagBtn, toggleBtn.nextSibling);
      }
      // 模块化工具栏通用开关：🧱 隐藏隔板 / 👁️ 显示隔板（同时支持快捷键 H，一键透看所有室内与地下室）
      if (toggleBtn.parentElement && !document.getElementById('hkCutawayToggleBtn')) {
        const cutBtn = document.createElement('button');
        cutBtn.id = 'hkCutawayToggleBtn';
        cutBtn.type = 'button';
        cutBtn.className = toggleBtn.className || '';
        const _syncCutBtn = (isHidden) => {
          cutBtn.textContent = isHidden ? '👁️ 显示隔板' : '🧱 隐藏隔板';
          cutBtn.title = isHidden ? '恢复显示地下室挡板（快捷键 H）' : '一键隐藏遮挡视线的地下室挡板以便查看内部（快捷键 H）';
          cutBtn.style.background = isHidden ? 'rgba(20, 150, 136, 0.92)' : '';
          cutBtn.style.color = isHidden ? '#f2fffd' : '';
          cutBtn.style.borderColor = isHidden ? 'rgba(110, 245, 224, 0.78)' : '';
        };
        _syncCutBtn(!!(window.HKCutaway && window.HKCutaway.isHidden()));
        if (window.HKCutaway && typeof window.HKCutaway.onChange === 'function') {
          window.HKCutaway.onChange(_syncCutBtn);
        }
        cutBtn.addEventListener('click', () => {
          if (!window.HKCutaway || typeof window.HKCutaway.toggle !== 'function') {
            _toast('当前场景未注册可隐藏隔板', 2200);
            return;
          }
          const hidden = window.HKCutaway.toggle();
          const n = window.HKCutaway.getCount();
          _toast(hidden ? `🧱 已隐藏 ${n} 处地下隔板（按 H 恢复）` : '👁️ 已恢复显示地下隔板', 2200);
        });
        toggleBtn.parentElement.insertBefore(cutBtn, toggleBtn.nextSibling);
      }
    }
    const ren = _getRenderer();
    if (ren && ren.domElement && !ren.domElement.__hkModBound) {
      ren.domElement.__hkModBound = true;
      ren.domElement.addEventListener('pointerdown', _onPointerDown);
      ren.domElement.addEventListener('pointermove', _onPointerMove);
      ren.domElement.addEventListener('pointerup', _onPointerUp);
    }
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) return;
      if (e.key === 'Escape' && active) setActive(false);
      if ((e.key === 'x' || e.key === 'X') && active) setXrayMode(!xrayMode);
      if ((e.key === 'h' || e.key === 'H') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (window.HKCutaway && typeof window.HKCutaway.toggle === 'function') {
          const hidden = window.HKCutaway.toggle();
          const n = window.HKCutaway.getCount();
          _toast(hidden ? `🧱 已隐藏 ${n} 处地下隔板（按 H 恢复）` : '👁️ 已恢复显示地下隔板', 2200);
        }
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', _bind, { once: true });
  else _bind();

  window.HKModularEdit = {
    isActive: () => active,
    isXray: () => xrayMode,
    setActive,
    setXrayMode,
    toggle: () => setActive(!active),
    tick: (tSec) => _tickPulse(tSec),
    getStats: () => ({
      active,
      xrayMode,
      isSingleMode,
      zonesIndexed: zoneMeshes.size,
      propFamiliesIndexed: propFamilyMeshes.size,
      assetMeshCount: allAssetMeshList.length,
      nonAssetMeshCount: nonAssetMeshes.size,
      wildlifeCount: wlMetaList.length,
      selectedZones: selectedZones.slice(),
      selectedProps: Array.from(selectedPropKeys),
      selectedWildlife: Array.from(selectedWlKeys),
    }),
  };
})();
