/**
 * core/runtime/prop_lifecycle.js — Pipeline 7: 唯一真源资产注册与生命周期内核
 * =============================================================================
 * 统一 Prop Studio 与主世界的资产登记、协议字段规范化、帧更新推进与卸载清理。
 * 兼容旧全局数组 __HIKARI_PROP_UPDATERS / __HIKARI_PROP_COLLIDER_ROOTS /
 * __HIKARI_PROP_INTERACTIVES（由本模块作为唯一写入口维护，去重并防孤儿泄漏）。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const updaters = (global.__HIKARI_PROP_UPDATERS = Array.isArray(global.__HIKARI_PROP_UPDATERS)
    ? global.__HIKARI_PROP_UPDATERS
    : []);
  const colliderRoots = (global.__HIKARI_PROP_COLLIDER_ROOTS = Array.isArray(global.__HIKARI_PROP_COLLIDER_ROOTS)
    ? global.__HIKARI_PROP_COLLIDER_ROOTS
    : []);
  const interactives = (global.__HIKARI_PROP_INTERACTIVES = Array.isArray(global.__HIKARI_PROP_INTERACTIVES)
    ? global.__HIKARI_PROP_INTERACTIVES
    : []);

  const registeredMap = new WeakMap();
  const updaterSet = new Set(updaters);
  const colliderSet = new Set(colliderRoots);
  const interactiveByRoot = new WeakMap();
  let nextLifecycleId = 1;

  function normalizeProtocols(root) {
    if (!root || !root.userData) return;
    const ud = root.userData;
    // 唯一规范化 electronic 字段，消除 electronicInteract / electronicFX 历史漂移
    if (!ud.electronic) {
      if (ud.electronicInteract) ud.electronic = ud.electronicInteract;
      else if (ud.electronicFX) ud.electronic = ud.electronicFX;
    }
    if (ud.electronic && !ud.electronicInteract) {
      ud.electronicInteract = ud.electronic;
    }
  }

  function hasTickUpdater(root) {
    const ud = root && root.userData;
    return !!ud && (typeof ud.update === 'function' || typeof ud.__streetTick === 'function' || typeof ud.__tabletopExtraTick === 'function');
  }

  function registerProp(root, opts) {
    if (!root || !root.userData) return null;
    const o = opts || {};
    normalizeProtocols(root);

    const existing = registeredMap.get(root);
    if (existing) {
      // Idempotently sync protocols added by runtimePost after initial finalizeProp
      if (hasTickUpdater(root) && !updaterSet.has(root)) {
        updaterSet.add(root);
        updaters.push(root);
        existing.hasUpdater = true;
      }
      const elecNow = root.userData.electronic || null;
      const mechNow = Array.isArray(root.userData.interactables)
        ? root.userData.interactables.filter((it) => it && it.id !== 'roll' && typeof it.setValue === 'function')
        : [];
      const isStudioNow = !!global.HIKARI_PROP_STUDIO_MODE;
      const psNow = existing.propSource || root.userData.propSource || '';
      const isPassiveNow = (typeof psNow === 'string' && psNow.startsWith('foliage_erosion/')) || !!root.userData.passiveFoliage;
      const elecAllowedNow = elecNow && (!elecNow.studioOnly || isStudioNow) && !isPassiveNow ? elecNow : null;
      if (existing.interactiveEntry) {
        existing.interactiveEntry.electronic = elecAllowedNow || null;
        existing.interactiveEntry.mechList = mechNow;
      } else if ((elecAllowedNow || (!isPassiveNow && mechNow.length)) && !o.skipWorldInteract) {
        const entry = {
          root,
          label: (elecAllowedNow && elecAllowedNow.label) || (mechNow[0] && mechNow[0].label) || root.name || '互动道具',
          electronic: elecAllowedNow || null,
          mechList: mechNow,
          mechIndex: 0,
        };
        interactives.push(entry);
        interactiveByRoot.set(root, entry);
        existing.interactiveEntry = entry;
      }
      return existing;
    }

    const id = nextLifecycleId++;
    root.userData.__hkLifecycleId = id;
    const propSource = o.propSource || root.userData.propSource || '';
    if (propSource) {
      if (HKRuntime.zoneAssembly && typeof HKRuntime.zoneAssembly.stampPropSourceDeep === 'function') {
        HKRuntime.zoneAssembly.stampPropSourceDeep(root, propSource);
      } else if (typeof root.traverse === 'function') {
        root.userData.propSource = propSource;
        root.traverse((ch) => {
          if (!ch.userData) ch.userData = {};
          if (!ch.userData.propSource) ch.userData.propSource = propSource;
        });
      }
    }
    const isStudio = !!global.HIKARI_PROP_STUDIO_MODE;
    const skipWorldInteract = !!o.skipWorldInteract;

    const record = {
      id,
      root,
      propSource,
      host: isStudio ? 'studio' : 'world',
      hasUpdater: false,
      hasCollider: false,
      interactiveEntry: null,
      disposers: [],
    };
    registeredMap.set(root, record);

    if (hasTickUpdater(root) && !updaterSet.has(root)) {
      updaterSet.add(root);
      updaters.push(root);
      record.hasUpdater = true;
    }

    if (!colliderSet.has(root)) {
      colliderSet.add(root);
      colliderRoots.push(root);
      record.hasCollider = true;
    }

    const elec = root.userData.electronic || null;
    const mechList = Array.isArray(root.userData.interactables)
      ? root.userData.interactables.filter((it) => it && it.id !== 'roll' && typeof it.setValue === 'function')
      : [];
    // [Class 54 门禁] 被动植被（foliage_erosion/*）与 studioOnly 展厅演示特效绝不注册为主世界 [E] 交互
    const isPassiveFoliage =
      (typeof propSource === 'string' && propSource.startsWith('foliage_erosion/')) ||
      !!root.userData.passiveFoliage;
    const elecAllowed = elec && (!elec.studioOnly || isStudio) && !isPassiveFoliage ? elec : null;

    if ((elecAllowed || (!isPassiveFoliage && mechList.length)) && !skipWorldInteract) {
      const entry = {
        root,
        label: (elecAllowed && elecAllowed.label) || (mechList[0] && mechList[0].label) || root.name || '互动道具',
        electronic: elecAllowed || null,
        mechList,
        mechIndex: 0,
      };
      interactives.push(entry);
      interactiveByRoot.set(root, entry);
      record.interactiveEntry = entry;
    }

    return record;
  }

  function removeFromArray(arr, item) {
    const idx = arr.indexOf(item);
    if (idx !== -1) arr.splice(idx, 1);
  }

  function _unregisterSingle(node) {
    if (!node) return false;
    const rec = registeredMap.get(node);
    if (updaterSet.has(node)) {
      updaterSet.delete(node);
      removeFromArray(updaters, node);
    }
    if (colliderSet.has(node)) {
      colliderSet.delete(node);
      removeFromArray(colliderRoots, node);
    }
    const iEntry = interactiveByRoot.get(node);
    if (iEntry) {
      interactiveByRoot.delete(node);
      removeFromArray(interactives, iEntry);
    }
    if (rec) {
      for (let i = 0; i < rec.disposers.length; i++) {
        try { rec.disposers[i](node); } catch (_) {}
      }
      rec.disposers.length = 0;
      registeredMap.delete(node);
      return true;
    }
    return false;
  }

  function unregisterProp(root) {
    if (!root) return false;
    let anyRemoved = false;
    if (typeof root.traverse === 'function') {
      root.traverse((n) => {
        if (_unregisterSingle(n)) anyRemoved = true;
      });
    } else {
      anyRemoved = _unregisterSingle(root);
    }
    return anyRemoved;
  }

  function disposeProp(root) {
    if (!root) return false;
    const removed = unregisterProp(root);
    if (root.parent && typeof root.parent.remove === 'function') {
      root.parent.remove(root);
    }
    pruneOrphans();
    return removed;
  }

  function _isOrphanedNode(r) {
    if (!r || !r.parent) return true;
    // Detect throwaway scratch groups (e.g. probeG = new THREE.Group()) disconnected from any live Scene
    if (typeof global.scene !== 'undefined' && global.scene && global.scene.isScene) {
      let top = r;
      while (top.parent) top = top.parent;
      if (!top.isScene) return true;
    }
    return false;
  }

  function pruneOrphans() {
    let pruned = 0;
    for (let i = updaters.length - 1; i >= 0; i--) {
      const r = updaters[i];
      if (_isOrphanedNode(r)) {
        if (r) { updaterSet.delete(r); registeredMap.delete(r); }
        updaters.splice(i, 1);
        pruned++;
      }
    }
    for (let i = colliderRoots.length - 1; i >= 0; i--) {
      const r = colliderRoots[i];
      if (_isOrphanedNode(r)) {
        if (r) { colliderSet.delete(r); registeredMap.delete(r); }
        colliderRoots.splice(i, 1);
        pruned++;
      }
    }
    for (let i = interactives.length - 1; i >= 0; i--) {
      const e = interactives[i];
      if (!e || _isOrphanedNode(e.root)) {
        if (e && e.root) { interactiveByRoot.delete(e.root); registeredMap.delete(e.root); }
        interactives.splice(i, 1);
        pruned++;
      }
    }
    return pruned;
  }

  let _lastAwakeCount = 0;
  let _lastSleepingCount = 0;
  const _sleepState = new WeakMap(); // root -> boolean (true = sleeping)
  const _forceWakeUntil = new WeakMap(); // root -> ms timestamp

  function wakeProp(root, durationSec) {
    if (!root) return;
    _sleepState.set(root, false);
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    _forceWakeUntil.set(root, now + Math.max(0.5, Number(durationSec) || 4.0) * 1000);
  }

  function shouldTickProp(root, playerPos, wakeR, sleepR) {
    if (!root || !root.parent) return false;
    if (root.userData && root.userData.__hkLodCulled === true) return false;
    if (!root.visible) return false;
    // LOD-culled zone roots stay offscreen; skip every prop beneath them, but never
    // block Studio editing where hidden/selected previews must still animate.
    if (!global.HIKARI_PROP_STUDIO_MODE) {
      const _worldRef = (typeof world !== 'undefined' && world) ? world : null;
      if (_worldRef) {
        let _anc = root.parent;
        while (_anc && _anc !== _worldRef) {
          if (_anc.visible === false) return false;
          _anc = _anc.parent;
        }
      }
    }
    if (!playerPos || global.HIKARI_PROP_STUDIO_MODE) return true;
    const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const forceUntil = _forceWakeUntil.get(root) || 0;
    if (forceUntil > now) {
      _sleepState.set(root, false);
      return true;
    }
    const px = Number(playerPos.x) || 0;
    const pz = Number(playerPos.z) || 0;
    const m = root.matrixWorld && root.matrixWorld.elements;
    const rx = m ? m[12] : (root.position ? root.position.x : 0);
    const rz = m ? m[14] : (root.position ? root.position.z : 0);
    const dx = rx - px;
    const dz = rz - pz;
    const d2 = dx * dx + dz * dz;
    const wR = Number(wakeR) || 22;
    const sR = Number(sleepR) || 26;
    const wasSleeping = !!_sleepState.get(root);
    if (wasSleeping) {
      if (d2 <= wR * wR) {
        _sleepState.set(root, false);
        return true;
      }
      return false;
    }
    if (d2 > sR * sR) {
      _sleepState.set(root, true);
      return false;
    }
    return true;
  }

  function stepModeADoorAnims(dt) {
    const anims = global.__hkModeADoorAnims;
    if (!Array.isArray(anims) || anims.length === 0) return;
    let finished = false;
    for (let ai = anims.length - 1; ai >= 0; ai--) {
      const a = anims[ai];
      if (!a || !a.it) { anims.splice(ai, 1); continue; }
      a.t += dt;
      const u = Math.min(1, a.t / (a.dur || 0.48));
      const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
      const val = a.from + (a.to - a.from) * e;
      if (typeof a.it.setValue === 'function') a.it.setValue(val);
      const pct = Math.round(val * 100);
      if (a.it.id && global.document && typeof global.document.querySelector === 'function') {
        const rng = global.document.querySelector(`.rng-it[data-id="${a.it.id}"]`);
        if (rng) rng.value = String(pct);
        const lbl = global.document.querySelector(`.it-pct[data-id="${a.it.id}"]`);
        if (lbl) lbl.textContent = pct + '%';
      }
      if (u >= 1) {
        a.it._targetVal = a.to;
        anims.splice(ai, 1);
        finished = true;
      }
    }
    if (finished && global.__hkStudio && typeof global.__hkStudio.refreshColliders === 'function') {
      try { global.__hkStudio.refreshColliders(); } catch (_) {}
    }
  }

  function tickUpdaters(dt, opts) {
    const o = opts || {};
    if (o.still) return;
    const pPos = o.playerPos || null;
    const wR = o.wakeRadius || 22;
    const sR = o.sleepRadius || 26;
    const bus = HKRuntime.uniformBus;
    const busTime = bus && typeof bus.getState === 'function' ? Number(bus.getState().time) : NaN;
    const elapsed = (typeof o.elapsed === 'number' && Number.isFinite(o.elapsed))
      ? o.elapsed
      : (Number.isFinite(busTime) ? busTime : 0);
    const ctx = { elapsed, playerPos: pPos, dt };
    let awake = 0;
    let sleeping = 0;
    for (let i = 0; i < updaters.length; i++) {
      const propRoot = updaters[i];
      if (propRoot && propRoot.userData && propRoot.userData.__hkLodCulled === true) {
        sleeping++;
        continue;
      }
      if (!propRoot || !propRoot.parent || !propRoot.visible || !propRoot.userData) continue;
      const ud = propRoot.userData;
      if (typeof ud.update !== 'function' && typeof ud.__streetTick !== 'function' && typeof ud.__tabletopExtraTick !== 'function') continue;
      if (!shouldTickProp(propRoot, pPos, wR, sR)) {
        sleeping++;
        continue;
      }
      awake++;
      if (typeof ud.update === 'function') ud.update(dt, elapsed, ctx);
      if (typeof ud.__streetTick === 'function') ud.__streetTick(dt, elapsed);
      if (typeof ud.__tabletopExtraTick === 'function') ud.__tabletopExtraTick(dt, elapsed);
    }
    _lastAwakeCount = awake;
    _lastSleepingCount = sleeping;
    stepModeADoorAnims(dt);
    for (let i = 0; i < interactives.length; i++) {
      const entry = interactives[i];
      if (!entry || !entry.mechList || !entry.root || !entry.root.parent || !entry.root.visible) continue;
      for (let j = 0; j < entry.mechList.length; j++) {
        const ctrl = entry.mechList[j];
        if (!ctrl || ctrl.__hkTgt == null) continue;
        const cur = Number.isFinite(ctrl.__hkCur) ? ctrl.__hkCur : 0;
        const diff = ctrl.__hkTgt - cur;
        if (Math.abs(diff) < 0.004) {
          ctrl.__hkCur = ctrl.__hkTgt;
          ctrl.setValue(ctrl.__hkTgt);
          ctrl.__hkTgt = null;
        } else {
          ctrl.__hkCur = cur + Math.sign(diff) * Math.min(Math.abs(diff), dt * 3.4);
          ctrl.setValue(ctrl.__hkCur);
        }
      }
    }
  }

  function getRecord(root) {
    return root ? (registeredMap.get(root) || null) : null;
  }

  function getStats() {
    return {
      updaters: updaters.length,
      colliderRoots: colliderRoots.length,
      interactives: interactives.length,
      awakeUpdaters: _lastAwakeCount,
      sleepingUpdaters: _lastSleepingCount,
      nextLifecycleId,
    };
  }

  HKRuntime.lifecycle = {
    registerProp,
    unregisterProp,
    disposeProp,
    pruneOrphans,
    tickUpdaters,
    shouldTickProp,
    wakeProp,
    getRecord,
    normalizeProtocols,
    getStats,
    get updaters() { return updaters; },
    get colliderRoots() { return colliderRoots; },
    get interactives() { return interactives; },
  };
})(typeof window !== 'undefined' ? window : globalThis);
