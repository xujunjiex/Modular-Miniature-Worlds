/**
 * core/runtime/input_arbiter.js — Pipeline 1: 相机与输入显式模式仲裁栈
 * =============================================================================
 * 基于显式模式堆栈（pushMode / popMode）替代分散的 window.addEventListener 与
 * 全局布尔标志位，确保 Orbit / FP / Seated / Binocular / Workbench 模式切换零泄漏、
 * PointerLock 唯一所有权，以及全模式统一的键位语义与右键纯镜头控制边界。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  // 100% 强制统一的跨宿主语义键位表（Prop Studio <-> Main World 唯一真源）
  const KEYMAP = Object.freeze({
    KeyE: 'INTERACT',
    KeyQ: 'GENTLE_PLACE_OR_TIP',
    KeyG: 'THROW',
    KeyU: 'USE_HELD',
    KeyZ: 'RETURN_OR_BINOCULAR',
    KeyB: 'COLLIDER_OR_OPTICS_TOGGLE',
    Escape: 'EXIT_TOP_MODE',
  });

  const baseMode = {
    id: 'orbit',
    allowRmbDrag: true,
    allowPointerLock: false,
    allowWasd: false,
    onExit: null,
  };

  // 显式模式默认能力表：ladder 与 fp 同样允许拖动鼠标环顾/WASD 攀爬且可请求 PointerLock
  const MODE_PROFILES = {
    fp: { allowRmbDrag: true, allowPointerLock: true, allowWasd: true },
    seated: { allowRmbDrag: true, allowPointerLock: true, allowWasd: false },
    ladder: { allowRmbDrag: true, allowPointerLock: true, allowWasd: true },
  };

  const stack = [baseMode];
  let pointerLockOwner = null;
  let metrics = { transitions: 0, blockedLeaks: 0, rmbBlockedFromInteract: 0 };

  function syncGlobals() {
    const top = stack[stack.length - 1];
    global.__hkActiveInputMode = top.id;
    global.__hkInputStack = stack.map((m) => m.id);
  }

  function pushMode(id, spec) {
    if (!id || id === 'orbit') return baseMode;
    const top = stack[stack.length - 1];
    if (top.id === id) return top;
    const entry = Object.assign(
      {
        id,
        allowRmbDrag: true,
        allowPointerLock: id === 'fp' || id === 'seated' || id === 'ladder',
        allowWasd: id === 'fp' || id === 'ladder',
        onExit: null,
      },
      MODE_PROFILES[id] || null,
      spec || {}
    );
    stack.push(entry);
    metrics.transitions++;
    syncGlobals();
    return entry;
  }

  function popMode(id) {
    if (stack.length <= 1) return null;
    let idx = stack.length - 1;
    if (id) {
      idx = -1;
      for (let i = stack.length - 1; i >= 1; i--) {
        if (stack[i].id === id) {
          idx = i;
          break;
        }
      }
      if (idx === -1) return null;
    }
    const [removed] = stack.splice(idx, 1);
    if (pointerLockOwner === removed.id) {
      pointerLockOwner = null;
    }
    metrics.transitions++;
    syncGlobals();
    if (removed && typeof removed.onExit === 'function') {
      try {
        removed.onExit();
      } catch (_) {}
    }
    return removed;
  }

  function getTopMode() {
    return stack[stack.length - 1];
  }

  // 仅当输入栈真正处于 Orbit 顶层且未进入望远镜视图时，轨道相机方向键/缩放键才可被消费
  function canHandleOrbitKeys() {
    return getTopMode().id === 'orbit' && !global.__hkBinocularActive;
  }

  function hasMode(id) {
    for (let i = 0; i < stack.length; i++) {
      if (stack[i].id === id) return true;
    }
    return false;
  }

  function getStackIds() {
    return stack.map((m) => m.id);
  }

  function resolveAction(code) {
    return KEYMAP[code] || null;
  }

  function isOwner(modeId) {
    const top = stack[stack.length - 1];
    if (top.id === modeId) return true;
    metrics.blockedLeaks++;
    return false;
  }

  // 右键在所有模式下严格保留给镜头拖拽，严禁触发拾取/交互
  function isRightClickCameraOnly(ev) {
    if (ev && ev.button === 2) {
      metrics.rmbBlockedFromInteract++;
      return true;
    }
    return false;
  }

  function requestPointerLock(el, ownerMode) {
    const top = stack[stack.length - 1];
    if (ownerMode && top.id !== ownerMode) {
      metrics.blockedLeaks++;
      return false;
    }
    if (!top.allowPointerLock) {
      metrics.blockedLeaks++;
      return false;
    }
    if (el && typeof el.requestPointerLock === 'function') {
      try {
        el.requestPointerLock();
        pointerLockOwner = top.id;
        return true;
      } catch (_) {}
    }
    return false;
  }

  function exitPointerLock(ownerMode) {
    if (ownerMode && pointerLockOwner && pointerLockOwner !== ownerMode) {
      return false;
    }
    pointerLockOwner = null;
    if (typeof document !== 'undefined' && document.pointerLockElement && typeof document.exitPointerLock === 'function') {
      try {
        document.exitPointerLock();
        return true;
      } catch (_) {}
    }
    return false;
  }

  function getMetrics() {
    return Object.assign({}, metrics, {
      topMode: stack[stack.length - 1].id,
      depth: stack.length,
      pointerLockOwner,
    });
  }

  syncGlobals();

  HKRuntime.inputArbiter = {
    KEYMAP,
    pushMode,
    popMode,
    getTopMode,
    canHandleOrbitKeys,
    hasMode,
    getStackIds,
    resolveAction,
    isOwner,
    isRightClickCameraOnly,
    requestPointerLock,
    exitPointerLock,
    getMetrics,
  };
})(typeof window !== 'undefined' ? window : globalThis);
