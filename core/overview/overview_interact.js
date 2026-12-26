/**
 * core/overview/overview_interact.js — Overview Layer: Unified Orbit Interaction Kernel
 * =============================================================================
 * SINGLE global orbit raycaster + click/hover interaction shared 100% identically by
 * Prop Studio AND Main World (ZERO first-person / held / throw / sit / ladder code).
 *
 * Click priority:
 *   1. Direct-hit electronicPart (interactTag -> trigger({ tag }) / onInteract / onTrigger)
 *   2. Direct-hit mechanical (interactables skipping id === 'roll' -> smooth tween 0 <-> 1)
 *   3. Whole-root electronic (when no direct interactTag, or orbit fallback)
 *   4. Fallback mechanical (first non-roll interactable, e.g. valveAssembly handwheel)
 *   5. Registered scene/narrative click targets (animals, subway IC gate, old red car...)
 *      Registered targets NEVER hijack direct HKProps hits.
 *
 * Exposes:
 *   - window.HKOverviewInteract
 *   - window.HKRuntime.overviewInteract
 *   - window.InteractionSystem = { showToast, registerClickTarget, update: () => {} }
 *   - animateInteractable(it, targetVal, opts), tick(dt), showToast(msg, ms)
 */
(function installHKOverviewInteract() {
  'use strict';

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;

  const HKRuntime = (window.HKRuntime = window.HKRuntime || {});
  const _isStudio = !!(window.HIKARI_STAGE_CONFIG && window.HIKARI_STAGE_CONFIG.kind === 'studio');
  const _renderer = (typeof renderer !== 'undefined') ? renderer : null;
  const _scene = (typeof scene !== 'undefined') ? scene : null;
  const _camera = (typeof camera !== 'undefined') ? camera : null;

  // ---------------------------------------------------------------------------
  // Toast (shared compact HUD toast; reuses #hkToast when present)
  // ---------------------------------------------------------------------------
  let _toastEl = null, _toastTimer = null;
  function _ensureToastEl() {
    if (_toastEl) return _toastEl;
    let el = (typeof document !== 'undefined' && typeof document.getElementById === 'function')
      ? (document.getElementById('hkToast') || document.getElementById('fpToast'))
      : null;
    if (!el && typeof document !== 'undefined' && document.body) {
      el = document.createElement('div');
      el.id = 'hkToast';
      el.style.cssText = 'position:fixed;left:50%;bottom:26px;transform:translateX(-50%);max-width:460px;padding:10px 18px;border-radius:12px;background:rgba(252,248,236,0.94);color:#2b3f39;border:1px solid rgba(63,109,96,0.28);font-family:-apple-system,BlinkMacSystemFont,"PingFang SC","Yu Gothic",serif;font-size:13.5px;line-height:1.55;text-align:center;pointer-events:none;z-index:9999;opacity:0;transition:opacity 0.3s ease;box-shadow:0 8px 24px rgba(20,36,31,0.18);';
      document.body.appendChild(el);
    }
    _toastEl = el;
    return el;
  }
  function showToast(msg, ms) {
    if (!msg) return;
    const el = _ensureToastEl();
    if (!el) return;
    el.textContent = msg;
    if (typeof el.classList !== 'undefined' && el.classList.add) {
      el.classList.add('show');
      if (typeof el.classList.contains === 'function' && !el.classList.contains('show')) {
        el.style.opacity = '1';
      }
    } else {
      el.style.opacity = '1';
    }
    // inline fallback always applies so Studio shell (no #hkToast CSS) displays too
    el.style.opacity = '1';
    el.style.transform = 'translateX(-50%) translateY(0)';
    clearTimeout(_toastTimer);
    _toastTimer = setTimeout(() => {
      if (el.classList && el.classList.remove) el.classList.remove('show');
      el.style.opacity = '0';
      el.style.transform = 'translateX(-50%) translateY(12px)';
    }, Math.max(600, ms || 2200));
  }

  // ---------------------------------------------------------------------------
  // Tween queue: smooth cubic ease-in-out for mechanical interactables
  // ---------------------------------------------------------------------------
  const tweens = [];

  function _easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  function animateInteractable(it, targetVal, opts) {
    if (!it || typeof it.setValue !== 'function') return null;
    const o = (typeof opts === 'number') ? { duration: opts } : (opts || {});
    const cur = (it._targetVal !== undefined) ? Number(it._targetVal) : Number(it.value != null ? it.value : 0);
    const to = Number(targetVal);
    if (!Number.isFinite(to)) return null;
    const dur = Number.isFinite(o.duration) ? o.duration
      : (Number.isFinite(o.dur) ? o.dur
        : (Number.isFinite(it.animDuration) ? it.animDuration
          : (it.id && String(it.id).includes('lid') ? 0.65 : 0.50)));
    for (let i = tweens.length - 1; i >= 0; i--) {
      if (tweens[i].it === it) tweens.splice(i, 1);
    }
    it._targetVal = to;
    const tw = { it, from: cur, to, t: 0, dur: Math.max(0.08, dur) };
    tweens.push(tw);
    return tw;
  }

  function _refreshCollidersAfterAnim() {
    if (window.HKColliderRegistry && typeof window.HKColliderRegistry.refresh === 'function') {
      try { window.HKColliderRegistry.refresh(); } catch (_e) {}
    }
    if (typeof window.__syncElectronicUI === 'function') {
      try { window.__syncElectronicUI(); } catch (_e) {}
    }
  }

  function tick(dt) {
    if (!tweens.length) return;
    const cdt = Math.min(0.1, Math.max(0.001, dt || 0.016));
    let finishedAny = false;
    for (let i = tweens.length - 1; i >= 0; i--) {
      const a = tweens[i];
      if (!a.it || typeof a.it.setValue !== 'function') { tweens.splice(i, 1); continue; }
      a.t = Math.min(1, a.t + cdt / a.dur);
      const e = _easeInOutCubic(a.t);
      const v = a.from + (a.to - a.from) * e;
      try { a.it.setValue(v); } catch (_e) {}
      if (a.t >= 1) {
        a.it._targetVal = a.to;
        try { a.it.setValue(a.to); } catch (_e) {}
        tweens.splice(i, 1);
        finishedAny = true;
      }
    }
    if (finishedAny) _refreshCollidersAfterAnim();
  }

  // ---------------------------------------------------------------------------
  // Registered scene / narrative click targets (priority 5 — never hijack props)
  // ---------------------------------------------------------------------------
  const clickTargets = new Map();

  function registerClickTarget(id, spec) {
    if (!id) return null;
    const targetId = String(id);
    const entry = Object.assign({ id: targetId, label: targetId, enabled: true }, spec || {});
    clickTargets.set(targetId, entry);
    _invalidateHoverCache();
    return () => { clickTargets.delete(targetId); _invalidateHoverCache(); };
  }
  function unregisterClickTarget(id) { _invalidateHoverCache(); return clickTargets.delete(String(id)); }

  function _findRegisteredByObject(obj) {
    if (!obj || !clickTargets.size) return null;
    for (const entry of clickTargets.values()) {
      if (!entry || entry.enabled === false) continue;
      const objs = [];
      if (entry.object) objs.push(entry.object);
      if (entry.mesh) objs.push(entry.mesh);
      if (Array.isArray(entry.objects)) objs.push(...entry.objects);
      else if (entry.objects) objs.push(entry.objects);
      if (Array.isArray(entry.meshes)) objs.push(...entry.meshes);
      else if (entry.meshes) objs.push(entry.meshes);
      for (let i = 0; i < objs.length; i++) {
        const o = objs[i];
        if (!o) continue;
        if (o === obj || _isDescendant(obj, o)) return entry;
      }
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // HKProps root + interactTag resolution
  // ---------------------------------------------------------------------------
  function _isDescendant(child, ancestor) {
    let cur = child;
    while (cur) {
      if (cur === ancestor) return true;
      cur = cur.parent;
    }
    return false;
  }

  function _isSkippedNode(obj) {
    if (!obj) return true;
    if (obj.isSprite || obj.isPoints || obj.isLine || obj.isLineSegments) return true;
    const allowTransHit = !!(obj.userData && obj.userData.allowTransparentRaycast) || !!_findRegisteredByObject(obj);
    const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
    if (!allowTransHit && mat && mat.transparent && mat.depthWrite === false && (mat.opacity === undefined || mat.opacity < 0.25)) return true;
    let cur = obj;
    while (cur) {
      if (cur.visible === false) return true;
      if (cur.isSprite) return true;
      const n = cur.name || '';
      if (n === 'GlobalColliderVisualizer' || n === '__HK_COLLIDER_REGISTRY_VIS__' || n === '__HK_OVERVIEW_DEBUG__' || n === 'WORLD_CONTEXT_GHOST_BOUNDS') return true;
      if (cur.userData && (cur.userData.__hkHeld || cur.userData.__hkDebugWireframe || cur.userData.__hkColliderVis || cur.userData.__hkSkipRaycast || cur.userData.noRaycast || cur.userData.__hkRegistryOverlay)) return true;
      cur = cur.parent;
    }
    return false;
  }

  // ##HKPROXY: resolve a merged batch triangle back to its authored asset root.
  // Ranges are emitted in ascending vStart order by the global static batcher.
  function _resolveBatchProxyRoot(obj, hit) {
    const meta = obj && obj.userData && obj.userData.__hkBatchProxy;
    const ranges = meta && Array.isArray(meta.ranges) ? meta.ranges : null;
    if (!ranges || !ranges.length) return null;
    if (!hit || !hit.face || !Number.isFinite(hit.face.a)) return null;
    const v = hit.face.a;
    let lo = 0, hi = ranges.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const r = ranges[mid];
      if (!r || !Number.isFinite(r.vStart) || !Number.isFinite(r.vCount)) return null;
      if (v < r.vStart) hi = mid - 1;
      else if (v >= r.vStart + r.vCount) lo = mid + 1;
      else return r.root || null;
    }
    return null;
  }

  function findPropRoot(obj, hit) {
    let cur = obj;
    if (cur && cur.userData && cur.userData.__hkBatchProxy) {
      const batchRoot = _resolveBatchProxyRoot(cur, hit);
      if (batchRoot) {
        cur = batchRoot;
      } else if (hit && hit.face) {
        // Hit triangle belongs to anonymous architecture welded into this batch —
        // never misattribute it to the batch's arbitrary first-item propSource.
        return null;
      }
    }
    let best = null;
    let sourceBest = null;
    while (cur) {
      const ud = cur.userData;
      if (ud && ud.hkPortable && !ud.__hkHeld) return cur;
      // Authoritative lifecycle prop root (never let a stamped composite wrapper above it hijack resolution)
      if (ud && ud.__hkLifecycleId) return cur;
      if (ud && (
        ud.electronic || ud.electronicInteract || ud.electronicFX ||
        (Array.isArray(ud.interactables) && ud.interactables.length) ||
        (Array.isArray(ud.pickupables) && ud.pickupables.length) ||
        ud.hkPortable || ud.seatSpec || ud.handsetTether || ud.containerSpec
      )) {
        best = cur;
      }
      if (ud && ud.propSource) sourceBest = cur;
      cur = cur.parent;
    }
    return best || sourceBest;
  }

  function _findInteractTag(hitObject, root) {
    let cur = hitObject;
    while (cur) {
      if (cur.userData && cur.userData.interactTag) {
        const raw = cur.userData.interactTag;
        return (typeof raw === 'string') ? raw : (raw && (raw.tag || raw.id) ? String(raw.tag || raw.id) : 'pump');
      }
      if (cur === root) break;
      cur = cur.parent;
    }
    return null;
  }

  function _rootHasInteractTags(root) {
    if (!root || !root.userData) return false;
    if (typeof root.userData.__hkHasInteractTags === 'boolean') return root.userData.__hkHasInteractTags;
    let found = false;
    if (typeof root.traverse === 'function') {
      root.traverse((o) => { if (!found && o && o.userData && o.userData.interactTag) found = true; });
    }
    root.userData.__hkHasInteractTags = found;
    return found;
  }

  function _getElec(ud) {
    if (!ud) return null;
    return ud.electronic || ud.electronicInteract || ud.electronicFX || null;
  }

  function _findMechByDirectHit(root, hitObject, hitTag) {
    if (!root || !root.userData || !Array.isArray(root.userData.interactables)) return null;
    const list = root.userData.interactables;
    // exact interactTag/id match (interactables may declare id matching a node tag)
    if (hitTag) {
      for (let i = 0; i < list.length; i++) {
        const it = list[i];
        if (!it || it.id === 'roll' || it.modeAOnly) continue;
        if (it.id === hitTag) return it;
      }
    }
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || it.id === 'roll' || it.modeAOnly) continue;
      if (typeof it.requireParentOpen === 'function') {
        try { if (!it.requireParentOpen()) continue; } catch (_e) {}
      }
      const cNode = it.node || it.pivot || it.mesh || it.target;
      if (cNode && cNode.isObject3D && hitObject && _isDescendant(hitObject, cNode)) return it;
    }
    return null;
  }

  function _pickFallbackMech(root) {
    if (!root || !root.userData || !Array.isArray(root.userData.interactables)) return null;
    const list = root.userData.interactables;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      if (!it || it.id === 'roll' || it.modeAOnly) continue;
      if (it.requireDirectHit === true) continue;
      if (typeof it.requireParentOpen === 'function') {
        try { if (!it.requireParentOpen()) continue; } catch (_e) {}
      }
      if (typeof it.trigger === 'function' || typeof it.setValue === 'function') return it;
    }
    return null;
  }

  /**
   * Classify a direct raycast hit (object) into a resolved action.
   * Returns { kind, root, target, tag?, label, ... } or null.
   */
  function classifyHit(hitObject, hit) {
    if (!hitObject) return null;
    const root = findPropRoot(hitObject, hit);
    if (root && root.userData) {
      const ud = root.userData;
      const elec = _getElec(ud);
      const hitTag = _findInteractTag(hitObject, root);
      const isStudio = _isStudio;

      // 1) Direct-hit electronicPart (interactTag -> electronic controller)
      if (elec && hitTag && (!elec.studioOnly || isStudio)) {
        const qb = Array.isArray(elec.quickButtons) ? elec.quickButtons.find((b) => b && b.tag === hitTag) : null;
        return { kind: 'electronicPart', root, target: elec, tag: hitTag, label: (qb && qb.label) || elec.label || hitTag };
      }

      // 2) Direct-hit mechanical (interactables, skipping id==='roll')
      const directMech = _findMechByDirectHit(root, hitObject, hitTag);
      if (directMech) {
        return { kind: 'mechanical', root, target: directMech, label: directMech.label || ud.label || root.name || '互动物件' };
      }

      // 3) Whole-root electronic (no direct tag, or orbit fallback)
      if (elec && (!elec.studioOnly || isStudio) && !elec.requireDirectTag) {
        return { kind: 'electronic', root, target: elec, label: elec.title || elec.label || root.name || '互动物件' };
      }
      if (elec && (!elec.studioOnly || isStudio) && elec.requireDirectTag && !_rootHasInteractTags(root)) {
        return { kind: 'electronic', root, target: elec, label: elec.title || elec.label || root.name || '互动物件' };
      }

      // 4) Fallback mechanical (first non-roll interactable)
      const fbMech = _pickFallbackMech(root);
      if (fbMech) {
        return { kind: 'mechanical', root, target: fbMech, label: fbMech.label || ud.label || root.name || '互动物件' };
      }
    }
    // 5) Registered scene / narrative click targets (never hijack HKProps hits)
    if (root) {
      // If the hit belongs to a HKProps asset (has a prop root) but no action → do not let narrative targets steal it.
      const registered = _findRegisteredByObject(hitObject);
      if (registered) return { kind: 'registered', root: null, target: registered, label: registered.label || registered.id };
      return null;
    }
    const registered = _findRegisteredByObject(hitObject);
    if (registered) return { kind: 'registered', root: null, target: registered, label: registered.label || registered.id };
    return null;
  }

  function _invokeElectronic(elec, ctx, root) {
    if (!elec) return false;
    if (typeof elec.trigger === 'function') {
      try { elec.trigger(ctx); } catch (err) { console.error('[OverviewInteract] electronic trigger error:', err); return false; }
      if (elec.statusText) showToast(elec.statusText, 2000);
      return true;
    }
    if (typeof elec.onInteract === 'function') {
      try { elec.onInteract(ctx, elec); } catch (_e) {}
      if (elec.statusText) showToast(elec.statusText, 2000);
      return true;
    }
    if (typeof elec.onTrigger === 'function') {
      try { elec.onTrigger(elec, ctx); } catch (_e) {}
      if (elec.statusText) showToast(elec.statusText, 2000);
      return true;
    }
    return false;
  }

  function _performClassified(cls, hitObject, hit) {
    if (!cls) return false;
    if (cls.kind === 'electronicPart') {
      const ctx = { tag: cls.tag, hitObject, point: hit && hit.point };
      const ok = _invokeElectronic(cls.target, ctx, cls.root);
      if (ok && window.__syncElectronicUI) { try { window.__syncElectronicUI(); } catch (_e) {} }
      return ok;
    }
    if (cls.kind === 'mechanical') {
      const it = cls.target;
      if (!it) return false;
      if (it.type === 'button' && typeof it.trigger === 'function') {
        let msg = '';
        try { msg = it.trigger(); } catch (_e) {}
        if (msg) showToast(msg, 1800);
        return true;
      }
      if (typeof it.setValue !== 'function') return false;
      const cur = (it._targetVal !== undefined) ? Number(it._targetVal) : Number(it.value || 0);
      const next = cur > 0.5 ? 0 : 1;
      animateInteractable(it, next, { duration: it.animDuration || (it.id && String(it.id).includes('lid') ? 0.65 : 0.50) });
      showToast(`${it.label || it.id || '部件'} → ${next > 0.5 ? '正在打开…' : '正在关闭…'}`, 1300);
      return true;
    }
    if (cls.kind === 'electronic') {
      const ctx = { hitObject, point: hit && hit.point };
      const ok = _invokeElectronic(cls.target, ctx, cls.root);
      if (ok && window.__syncElectronicUI) { try { window.__syncElectronicUI(); } catch (_e) {} }
      return ok;
    }
    if (cls.kind === 'registered') {
      const t = cls.target;
      if (!t) return false;
      try {
        if (typeof t.onClick === 'function') return t.onClick({ hitObject, point: hit && hit.point, hit }) !== false;
        if (typeof t.onTrigger === 'function') return t.onTrigger({ hitObject, point: hit && hit.point, hit }) !== false;
        if (typeof t.trigger === 'function') return t.trigger({ hitObject, point: hit && hit.point, hit }) !== false;
      } catch (err) { console.error('[OverviewInteract] registered target error:', err); }
      return false;
    }
    return false;
  }

  // ---------------------------------------------------------------------------
  // Raycasting
  // ---------------------------------------------------------------------------
  let _raycaster = null, _ndc = null;
  function _ensureRaycaster() {
    if (!_raycaster) {
      _raycaster = new TT.Raycaster();
      _raycaster.camera = _camera;
    }
    if (!_ndc) _ndc = new TT.Vector2(0, 0);
    return _raycaster;
  }

  let _hoverTargets = null, _hoverTargetsAt = 0;
  function _invalidateHoverCache() { _hoverTargets = null; }
  function _getHoverTargets() {
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (_hoverTargets && now - _hoverTargetsAt < 2500) return _hoverTargets;
    const set = new Set();
    const lc = window.HKRuntime && window.HKRuntime.lifecycle;
    const propsList = (lc && typeof lc.listProps === 'function') ? lc.listProps() : null;
    if (Array.isArray(propsList)) {
      for (let i = 0; i < propsList.length; i++) {
        const r = propsList[i];
        const ud = r && r.userData;
        if (!ud) continue;
        if (ud.electronic || ud.electronicInteract || (Array.isArray(ud.interactables) && ud.interactables.length > 0)) {
          set.add(r);
        }
      }
    } else if (Array.isArray(window.__HIKARI_PROP_COLLIDER_ROOTS)) {
      for (let i = 0; i < window.__HIKARI_PROP_COLLIDER_ROOTS.length; i++) {
        const r = window.__HIKARI_PROP_COLLIDER_ROOTS[i];
        const ud = r && r.userData;
        if (ud && (ud.electronic || ud.electronicInteract || (Array.isArray(ud.interactables) && ud.interactables.length > 0))) {
          set.add(r);
        }
      }
    }
    for (const entry of clickTargets.values()) {
      if (!entry || entry.enabled === false) continue;
      if (entry.object) set.add(entry.object);
      if (entry.mesh) set.add(entry.mesh);
      if (Array.isArray(entry.objects)) for (let i = 0; i < entry.objects.length; i++) if (entry.objects[i]) set.add(entry.objects[i]);
      if (Array.isArray(entry.meshes)) for (let i = 0; i < entry.meshes.length; i++) if (entry.meshes[i]) set.add(entry.meshes[i]);
    }
    // Do NOT unconditionally push giant merged 静态场景几何 meshes into _hoverTargets:
    // CPU raycasting 500k+ merged triangles on every mousemove costs ~40ms/call.
    // Instead, _raycastAtClientXY pre-filters HKBatchProxy interactive prop AABBs (~0.03ms)
    // and only raycasts the 1-2 specific batches whose interactive prop box the ray hits.
    _hoverTargets = Array.from(set);
    _hoverTargetsAt = now;
    return _hoverTargets;
  }

  let _hoverProxyEntries = null, _hoverProxyEntriesAt = 0;
  let _hoverTmpBox = null;
  function _getHoverProxyBatches(rc) {
    const bp = window.HKBatchProxy;
    if (!bp || typeof bp.getInteractiveEntries !== 'function' || !rc || !rc.ray) return null;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (!_hoverProxyEntries || now - _hoverProxyEntriesAt > 2500) {
      _hoverProxyEntries = bp.getInteractiveEntries() || [];
      _hoverProxyEntriesAt = now;
    }
    if (!_hoverProxyEntries.length) return null;
    const TT = (typeof THREE !== 'undefined' && THREE)
      || (window.DioramaThree && window.DioramaThree.THREE)
      || window.THREE || null;
    if (!TT || !TT.Box3) return null;
    if (!_hoverTmpBox) _hoverTmpBox = new TT.Box3();
    let matched = null;
    for (let i = 0; i < _hoverProxyEntries.length; i++) {
      const e = _hoverProxyEntries[i];
      if (!e || !e.bounds || !e.root || e.root.visible === false) continue;
      const mn = e.bounds.min, mx = e.bounds.max;
      _hoverTmpBox.min.set(mn[0], mn[1], mn[2]);
      _hoverTmpBox.max.set(mx[0], mx[1], mx[2]);
      if (rc.ray.intersectsBox(_hoverTmpBox)) {
        if (!matched) matched = new Set();
        for (let bi = 0; bi < e.batches.length; bi++) {
          const b = e.batches[bi];
          if (b && b.visible) matched.add(b);
        }
      }
    }
    return matched ? Array.from(matched) : null;
  }

  function _isInteractionBlocked() {
    return !!(window.__hkBinocularActive || window.__HK_MODULAR_EDIT_ACTIVE || window.__HIKARI_WORKBENCH_ACTIVE);
  }

  function _isOccludedByOpaqueScene(rc, targetObj, targetDist) {
    if (!_scene || !rc || !Number.isFinite(targetDist)) return false;
    let sceneHits = [];
    try { sceneHits = rc.intersectObjects(_scene.children, true) || []; } catch (_e) { return false; }
    for (let i = 0; i < sceneHits.length; i++) {
      const sh = sceneHits[i];
      if (!sh || !Number.isFinite(sh.distance)) continue;
      if (sh.distance >= targetDist - 0.12) return false;
      const o = sh.object;
      if (!o || o === targetObj || _isDescendant(o, targetObj) || _isDescendant(targetObj, o)) continue;
      if (_isSkippedNode(o)) continue;
      if (o.userData && (o.userData.__hkHitProxy || o.userData.isHitSphere)) continue;
      const mat = Array.isArray(o.material) ? o.material[0] : o.material;
      if (mat && mat.transparent && (mat.opacity === undefined || mat.opacity < 0.85)) continue;
      return true;
    }
    return false;
  }

  function _raycastAtClientXY(clientX, clientY, interactiveOnly) {
    if (!_renderer || !_camera || !_scene) return null;
    const dom = _renderer.domElement;
    if (!dom || typeof dom.getBoundingClientRect !== 'function') return null;
    const rect = dom.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const rc = _ensureRaycaster();
    _ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    _ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    rc.camera = _camera;
    rc.near = 0.05;
    rc.far = 400;
    rc.setFromCamera(_ndc, _camera);
    let targets = (interactiveOnly && !_isStudio) ? _getHoverTargets() : _scene.children;
    if (interactiveOnly && !_isStudio) {
      const proxyBatches = _getHoverProxyBatches(rc);
      if (proxyBatches && proxyBatches.length) {
        targets = targets && targets.length ? targets.concat(proxyBatches) : proxyBatches;
      }
    }
    if (!targets || !targets.length) return null;
    let hits = [];
    try { hits = rc.intersectObjects(targets, true) || []; } catch (_e) { return null; }
    for (let i = 0; i < hits.length; i++) {
      const h = hits[i];
      if (!h || !Number.isFinite(h.distance)) continue;
      if (_isSkippedNode(h.object)) continue;
      if (interactiveOnly && !_isStudio) {
        const isBatch = !!(h.object && h.object.userData && h.object.userData.__hkBatchProxy);
        const cls = classifyHit(h.object, h);
        if (isBatch && !cls) {
          // Mixed batch triangle from a non-interactive prop: it is an opaque wall/trim
          // in front, so nothing behind it may become the hover target.
          return null;
        }
        if (cls && cls.kind === 'registered' && _isOccludedByOpaqueScene(rc, h.object, h.distance)) continue;
      }
      return h;
    }
    return null;
  }

  // ---------------------------------------------------------------------------
  // Hover tooltip + pointer events
  // ---------------------------------------------------------------------------
  let _tipEl = null, _lastHoverT = 0, _lastHoverKey = '';
  function _ensureTipEl() {
    if (_tipEl) return _tipEl;
    if (typeof document === 'undefined' || !document.body) return null;
    _tipEl = document.createElement('div');
    _tipEl.id = 'hkOverviewTip';
    _tipEl.style.cssText = 'position:fixed;z-index:9998;pointer-events:none;padding:4px 9px;border-radius:7px;background:rgba(22,36,32,0.88);color:#f4fbf7;font-size:12px;font-weight:600;font-family:-apple-system,BlinkMacSystemFont,"Microsoft YaHei","PingFang SC",sans-serif;white-space:nowrap;opacity:0;transition:opacity 0.12s ease;box-shadow:0 4px 14px rgba(0,0,0,0.22);';
    document.body.appendChild(_tipEl);
    return _tipEl;
  }
  function _hideTip() {
    if (_tipEl) _tipEl.style.opacity = '0';
    _lastHoverKey = '';
    if (_renderer && _renderer.domElement) _renderer.domElement.style.cursor = '';
  }
  function _showTip(label, clientX, clientY) {
    const el = _ensureTipEl();
    if (!el) return;
    if (_lastHoverKey !== label) {
      el.textContent = label;
      _lastHoverKey = label;
    }
    el.style.left = (clientX + 14) + 'px';
    el.style.top = (clientY + 16) + 'px';
    el.style.opacity = '1';
    if (_renderer && _renderer.domElement) _renderer.domElement.style.cursor = 'pointer';
  }

  let _downX = 0, _downY = 0, _downActive = false, _downButton = 0;

  function _onPointerDown(e) {
    if (e.button !== 0) { _downActive = false; return; }
    _downActive = true;
    _downX = e.clientX; _downY = e.clientY;
    _downButton = e.button;
  }

  function _onPointerUp(e) {
    if (!_downActive) return;
    _downActive = false;
    if (e.button !== 0) return;
    if (_isInteractionBlocked()) { _hideTip(); return; }
    const dx = e.clientX - _downX, dy = e.clientY - _downY;
    if (dx * dx + dy * dy > 36) return; // drag, not a click
    const hit = _raycastAtClientXY(e.clientX, e.clientY, false);
    if (!hit) return;
    const cls = classifyHit(hit.object, hit);
    if (!cls) return;
    const handled = _performClassified(cls, hit.object, hit);
    if (handled) _hideTip();
  }

  function hoverAt(clientX, clientY) {
    if (_isInteractionBlocked()) { _hideTip(); return null; }
    if (!_renderer || !_renderer.domElement) return null;
    const rect = _renderer.domElement.getBoundingClientRect();
    if (clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom) { _hideTip(); return null; }
    const hit = _raycastAtClientXY(clientX, clientY, true);
    if (!hit) { _hideTip(); return null; }
    const cls = classifyHit(hit.object, hit);
    if (!cls) { _hideTip(); return null; }
    let label = cls.label || '';
    if (cls.kind === 'electronicPart') {
      const qb = Array.isArray(cls.target.quickButtons) ? cls.target.quickButtons.find((b) => b && b.tag === cls.tag) : null;
      if (qb && qb.label) label = qb.label;
    } else if (cls.kind === 'electronic') {
      const el = cls.target;
      const firstBtn = (Array.isArray(el.quickButtons) && el.quickButtons[0]) || null;
      label = el.title || (firstBtn && firstBtn.label) || el.label || label;
    } else if (cls.kind === 'mechanical') {
      const it = cls.target;
      const cur = (it._targetVal !== undefined) ? Number(it._targetVal) : Number(it.value || 0);
      label = `${it.label || it.id || '互动物件'} · ${cur > 0.5 ? '点击关闭' : '点击打开'}`;
    }
    if (label) _showTip(label, clientX, clientY);
    else _hideTip();
    return { cls, label, hit };
  }

  function _onPointerMove(e) {
    if (_isInteractionBlocked() || window.__hkCameraMoving === true) { _hideTip(); return; }
    if (_downActive && (Math.abs(e.clientX - _downX) > 6 || Math.abs(e.clientY - _downY) > 6)) {
      // dragging orbit: hide hover tooltip while moving camera
      _hideTip();
      return;
    }
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    if (now - _lastHoverT < 110) return;
    _lastHoverT = now;
    hoverAt(e.clientX, e.clientY);
  }

  function _onPointerLeave() { _hideTip(); }

  function _bindEvents() {
    if (!_renderer || !_renderer.domElement) return;
    const dom = _renderer.domElement;
    if (dom.__hkOverviewInteractBound) return;
    dom.__hkOverviewInteractBound = true;
    dom.addEventListener('pointerdown', _onPointerDown);
    dom.addEventListener('pointerup', _onPointerUp);
    dom.addEventListener('pointermove', _onPointerMove);
    dom.addEventListener('pointerleave', _onPointerLeave);
    dom.addEventListener('pointercancel', () => { _downActive = false; _hideTip(); });
  }

  // Programmatic click (used by tests / accessibility)
  function clickAt(clientX, clientY) {
    if (_isInteractionBlocked()) { _hideTip(); return null; }
    const hit = _raycastAtClientXY(clientX, clientY, false);
    if (!hit) return null;
    const cls = classifyHit(hit.object, hit);
    if (!cls) return null;
    const ok = _performClassified(cls, hit.object, hit);
    if (ok) _hideTip();
    return ok ? cls : null;
  }

  // Click on the center of the canvas (helper for smoke tests)
  function clickCenter() {
    if (!_renderer || !_renderer.domElement) return null;
    const r = _renderer.domElement.getBoundingClientRect();
    return clickAt(r.left + r.width * 0.5, r.top + r.height * 0.5);
  }

  const api = {
    tick,
    animateInteractable,
    showToast,
    registerClickTarget,
    unregisterClickTarget,
    getClickTargets: () => Array.from(clickTargets.values()),
    classifyHit,
    hoverAt,
    clickAt,
    clickCenter,
    findPropRoot,
    _raycastAtClientXY,
    _performClassified,
  };

  window.HKOverviewInteract = api;
  HKRuntime.overviewInteract = api;
  window.InteractionSystem = Object.assign(window.InteractionSystem || {}, {
    showToast,
    registerClickTarget,
    unregisterClickTarget,
    update() {},
  });
  if (HKRuntime && HKRuntime.interactionRouter) HKRuntime.interactionRouter = undefined;
  if (window.Hikarizaka) window.Hikarizaka.InteractionSystem = window.InteractionSystem;

  if (typeof document !== 'undefined' && document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', _bindEvents, { once: true });
  } else {
    _bindEvents();
  }
})();
