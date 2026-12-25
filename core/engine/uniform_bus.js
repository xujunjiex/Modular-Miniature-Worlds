/**
 * core/runtime/uniform_bus.js — Pipeline 6: 灯光 / 天气 / 风动 / 玩家接触 Uniform 唯一总线
 * =============================================================================
 * 统一主世界（render_loop / overview kernel / wildlife_engine）与资产工坊
 * （hk_bridge_water / fp_foliage）的时间、风力、雨量、昼夜、光照与玩家接触 Uniform。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const state = {
    time: 0,
    windStrength: 0.15,
    windDir: { x: 0.92, y: 0.39 },
    rainLevel: 0.0,
    stormIntensity: 0.0,
    wetness: 0.0,
    snowCover: 0.0,
    nightK: 0.0,
    sunsetK: 0.0,
    season: 'summer',
    waterLevel: 0.24,
    sunDir: { x: 0.55, y: 0.72, z: 0.42 },
    sunCol: 0xffe8b6,
    skyRefl: 0xcde2ec,
    playerPos: { x: 0, y: -999, z: 0 },
    playerVel: { x: 0, y: 0, z: 0 },
    // null = auto-detect (pointer lock / world FP flags), true/false = explicit patch override.
    firstPerson: null,
    // Vector4 contract: { x, y, z, w }; NEVER overwrite a THREE.Vector4 uniform with a scalar number.
    brushDrop: { x: 0, y: 0, z: 0, w: 0 },
  };

  let _publishCount = 0;
  const subscribers = new Set();

  function subscribe(fn) {
    if (typeof fn === 'function') subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  function unsubscribe(fn) {
    subscribers.delete(fn);
  }

  function _finite(v) {
    return typeof v === 'number' && Number.isFinite(v);
  }

  function _readVec2(obj, target) {
    if (!obj || typeof obj !== 'object') return false;
    const x = Number(obj.x), y = Number(obj.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    target.x = x; target.y = y;
    return true;
  }

  function _readVec3(obj, target) {
    if (!obj || typeof obj !== 'object') return false;
    const x = Number(obj.x), y = Number(obj.y), z = Number(obj.z);
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return false;
    target.x = x; target.y = y; target.z = z;
    return true;
  }

  function _readVec4(obj, target) {
    if (!obj || typeof obj !== 'object') return false;
    const x = Number(obj.x), y = Number(obj.y), z = Number(obj.z), w = Number(obj.w);
    if (![x, y, z, w].every(Number.isFinite)) return false;
    target.x = x; target.y = y; target.z = z; target.w = w;
    return true;
  }

  function _colorRGB(input) {
    if (input == null) return null;
    if (typeof input === 'number' && Number.isFinite(input)) {
      return { r: ((input >> 16) & 255) / 255, g: ((input >> 8) & 255) / 255, b: (input & 255) / 255 };
    }
    if (typeof input === 'object') {
      if (typeof input.getHex === 'function') return _colorRGB(input.getHex());
      if (typeof input.r === 'number' && typeof input.g === 'number' && typeof input.b === 'number') {
        const scale = (input.r > 1 || input.g > 1 || input.b > 1) ? (1 / 255) : 1;
        return { r: input.r * scale, g: input.g * scale, b: input.b * scale };
      }
      if (typeof input.hex === 'number') return _colorRGB(input.hex);
    }
    return null;
  }

  function _setColorValue(target, input) {
    if (!target || input == null) return;
    if (typeof input === 'number' && Number.isFinite(input)) {
      if (typeof target.setHex === 'function') { target.setHex(input); return; }
      if (typeof target.set === 'function') { target.set(input); return; }
    }
    if (typeof input === 'object' && input.isColor && typeof target.copy === 'function') {
      target.copy(input);
      return;
    }
    const rgb = _colorRGB(input);
    if (!rgb) return;
    if (typeof target.setRGB === 'function') target.setRGB(rgb.r, rgb.g, rgb.b);
    else if (typeof target.copy === 'function' && input && typeof input === 'object' && typeof input.r === 'number') target.copy(input);
  }

  function _syncUniformValue(uniform, value) {
    if (!uniform || !('value' in uniform)) return;
    uniform.value = value;
  }

  function _syncVec2Uniform(uniform, x, y) {
    if (!uniform) return;
    if (!uniform.value || typeof uniform.value !== 'object') {
      uniform.value = { x: 0, y: 0, set(a, b) { this.x = a; this.y = b; return this; } };
    }
    if (typeof uniform.value.set === 'function') uniform.value.set(x, y);
    else { uniform.value.x = x; uniform.value.y = y; }
  }

  function _syncVec3Uniform(uniform, x, y, z, normalize) {
    if (!uniform) return;
    if (!uniform.value || typeof uniform.value !== 'object') {
      uniform.value = { x: 0, y: 0, z: 0, set(a, b, c) { this.x = a; this.y = b; this.z = c; return this; } };
    }
    if (typeof uniform.value.set === 'function') uniform.value.set(x, y, z);
    else { uniform.value.x = x; uniform.value.y = y; uniform.value.z = z; }
    if (normalize && typeof uniform.value.normalize === 'function') {
      const len = Math.hypot(uniform.value.x, uniform.value.y, uniform.value.z);
      if (len > 1e-8) uniform.value.normalize();
    }
  }

  function _syncVec4Uniform(uniform, x, y, z, w) {
    if (!uniform) return;
    if (!uniform.value || typeof uniform.value !== 'object') {
      const V4 = global.THREE && global.THREE.Vector4;
      if (V4) {
        uniform.value = new V4(x, y, z, w);
      } else {
        uniform.value = { x: x, y: y, z: z, w: w, set(a, b, c, d) { this.x = a; this.y = b; this.z = c; this.w = d; return this; } };
      }
      return;
    }
    if (typeof uniform.value.set === 'function') uniform.value.set(x, y, z, w);
    else {
      uniform.value.x = x; uniform.value.y = y; uniform.value.z = z; uniform.value.w = w;
    }
  }

  function _resolveFirstPersonActive() {
    if (state.firstPerson === true) return true;
    if (state.firstPerson === false) return false;
    try {
      if (global.__hkFpActive === true || global.__hkFirstPerson === true) return true;
      const fpc = global.fp || (global.__hkWorldRuntime && global.__hkWorldRuntime.fp);
      if (fpc && fpc.active === true) return true;
      const wr = global.__hkWorldRuntime;
      if (wr && (wr.fpActive === true || wr.firstPersonActive === true || wr.firstPersonMode === true)) return true;
      const doc = global.document;
      if (doc && doc.pointerLockElement) return true;
    } catch (_) {}
    return false;
  }

  function _syncWeatherUniforms() {
    const isFP = _resolveFirstPersonActive();
    // Orbit overview mode MUST keep w = 0 so the OrbitControls focus point never
    // inflates/pushes canopy vertices; only real first-person enables the parting radius.
    const p = { x: state.playerPos.x, y: state.playerPos.y, z: state.playerPos.z, w: isFP ? 0.95 : 0.0 };
    const v = { x: state.playerVel.x, y: state.playerVel.y, z: state.playerVel.z, w: 0 };
    const bd = state.brushDrop;

    const sets = [];
    try {
      if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms) sets.push(globalWeatherUniforms);
    } catch (_) {}
    if (global.HKWeatherUniforms && !sets.includes(global.HKWeatherUniforms)) sets.push(global.HKWeatherUniforms);

    for (let i = 0; i < sets.length; i++) {
      const wx = sets[i];
      if (!wx) continue;
      if (wx.uWindTime) _syncUniformValue(wx.uWindTime, state.time);
      if (wx.uWindStrength) _syncUniformValue(wx.uWindStrength, state.windStrength);
      if (wx.uRainLevel) _syncUniformValue(wx.uRainLevel, state.rainLevel);
      if (wx.uStormIntensity) _syncUniformValue(wx.uStormIntensity, state.stormIntensity);
      if (wx.uWetness) _syncUniformValue(wx.uWetness, state.wetness);
      if (wx.uSnowCover) _syncUniformValue(wx.uSnowCover, state.snowCover);
      if (wx.uStudioSnow) _syncUniformValue(wx.uStudioSnow, state.snowCover);
      if (wx.uNightMix) _syncUniformValue(wx.uNightMix, state.nightK);
      if (wx.uWindDir) _syncVec2Uniform(wx.uWindDir, state.windDir.x, state.windDir.y);
      // Preserve Vector4 uniform object identity via .set(); never assign scalar numbers.
      if (!wx.uPlayerPos) wx.uPlayerPos = { value: null };
      _syncVec4Uniform(wx.uPlayerPos, p.x, p.y, p.z, p.w);
      if (!wx.uPlayerVel) wx.uPlayerVel = { value: null };
      _syncVec4Uniform(wx.uPlayerVel, v.x, v.y, v.z, v.w);
      if (!wx.uBrushDrop) wx.uBrushDrop = { value: null };
      _syncVec4Uniform(wx.uBrushDrop, bd.x, bd.y, bd.z, bd.w);
    }

    try {
      if (typeof clockUniform !== 'undefined' && clockUniform) clockUniform.value = state.time;
      if (typeof wetnessUniform !== 'undefined' && wetnessUniform) wetnessUniform.value = state.wetness;
      if (typeof snowCoverUniform !== 'undefined' && snowCoverUniform) snowCoverUniform.value = state.snowCover;
      if (typeof globalNightK !== 'undefined' && globalNightK) globalNightK.value = state.nightK;
      if (typeof globalSunsetK !== 'undefined' && globalSunsetK) globalSunsetK.value = state.sunsetK;
      if (typeof globalSunDir !== 'undefined' && globalSunDir) {
        _syncVec3Uniform(globalSunDir, state.sunDir.x, state.sunDir.y, state.sunDir.z, true);
      }
      if (typeof globalSunCol !== 'undefined' && globalSunCol && globalSunCol.value) {
        _setColorValue(globalSunCol.value, state.sunCol);
      }
      if (typeof globalSkyRefl !== 'undefined' && globalSkyRefl && globalSkyRefl.value) {
        _setColorValue(globalSkyRefl.value, state.skyRefl);
      }
    } catch (_) {}
  }

  function publish(patch) {
    _publishCount++;
    if (patch && typeof patch === 'object') {
      if (_finite(patch.time)) state.time = patch.time;
      if (_finite(patch.windStrength)) state.windStrength = patch.windStrength;
      if (_finite(patch.rainLevel)) state.rainLevel = patch.rainLevel;
      if (_finite(patch.stormIntensity)) state.stormIntensity = patch.stormIntensity;
      if (_finite(patch.wetness)) state.wetness = patch.wetness;
      if (_finite(patch.snowCover)) state.snowCover = patch.snowCover;
      if (_finite(patch.nightK)) state.nightK = patch.nightK;
      if (_finite(patch.sunsetK)) state.sunsetK = patch.sunsetK;
      if (typeof patch.season === 'string') state.season = patch.season;
      if (_finite(patch.waterLevel)) state.waterLevel = patch.waterLevel;
      if (patch.windDir) _readVec2(patch.windDir, state.windDir);
      if (patch.sunDir) _readVec3(patch.sunDir, state.sunDir);
      if (patch.playerPos) _readVec3(patch.playerPos, state.playerPos);
      if (patch.playerVel) _readVec3(patch.playerVel, state.playerVel);
      if (patch.firstPerson !== undefined) state.firstPerson = patch.firstPerson === null ? null : !!patch.firstPerson;
      else if (patch.fpActive !== undefined) state.firstPerson = !!patch.fpActive;
      else if (patch.firstPersonMode !== undefined) state.firstPerson = !!patch.firstPersonMode;
      // Vector4 contract: only accept vector-like brushDrop objects (never scalar numbers).
      if (patch.brushDrop && typeof patch.brushDrop === 'object') _readVec4(patch.brushDrop, state.brushDrop);
      if (patch.sunCol !== undefined && patch.sunCol !== null) {
        if (typeof patch.sunCol === 'number' && Number.isFinite(patch.sunCol)) state.sunCol = patch.sunCol;
        else if (_colorRGB(patch.sunCol)) state.sunCol = patch.sunCol;
      }
      if (patch.skyRefl !== undefined && patch.skyRefl !== null) {
        if (typeof patch.skyRefl === 'number' && Number.isFinite(patch.skyRefl)) state.skyRefl = patch.skyRefl;
        else if (_colorRGB(patch.skyRefl)) state.skyRefl = patch.skyRefl;
      }
    }

    _syncWeatherUniforms();

    // 通知订阅者（含水体引擎与动物引擎）
    subscribers.forEach((fn) => {
      try {
        fn(state);
      } catch (_) {}
    });
    return state;
  }

  function getState() {
    return state;
  }

  function getPublishCount() {
    return _publishCount;
  }

  HKRuntime.uniformBus = {
    publish,
    subscribe,
    unsubscribe,
    getState,
    getPublishCount,
  };

  // Global modular cutaway / partition hider (window.HKCutaway / HKRuntime.cutaway)
  // Registered exterior walls, basement culvert slabs, or ceiling baffles are marked
  // userData.noBatch = true so batchStatic never merges them away, allowing instant
  // one-click / hotkey ('H') interior inspection in modular dev mode.
  const _cutawayEntries = [];
  const _cutawayListeners = new Set();
  let _cutawayHidden = false;

  function _markNoBatchRecursive(obj, id) {
    if (!obj || typeof obj !== 'object') return;
    obj.userData = obj.userData || {};
    obj.userData.noBatch = true;
    obj.userData.hkCutawayId = id;
    if (typeof obj.traverse === 'function') {
      obj.traverse(function (child) {
        if (!child) return;
        child.userData = child.userData || {};
        child.userData.noBatch = true;
        child.userData.hkCutawayId = id;
      });
    }
  }

  function _applyVisibilityRecursive(obj, visible) {
    if (!obj || typeof obj !== 'object') return;
    obj.visible = visible;
    if (typeof obj.traverse === 'function') {
      obj.traverse(function (child) {
        if (!child) return;
        child.visible = visible;
        child.userData = child.userData || {};
        child.userData.noBatch = true;
      });
    }
  }

  function _refreshCutawayRender() {
    try {
      if (global.world && typeof global.world.updateMatrixWorld === 'function') {
        global.world.updateMatrixWorld(true);
      }
      if (global.renderer && global.renderer.shadowMap) {
        global.renderer.shadowMap.needsUpdate = true;
      }
      if (typeof global.__markSceneDirty === 'function') {
        global.__markSceneDirty();
      }
    } catch (_) {}
  }

  const HKCutaway = {
    register(idOrObj, objOrMeta, maybeMeta) {
      let key;
      let objOrList;
      let meta;
      if (typeof idOrObj === 'string') {
        key = idOrObj || ('cutaway_' + _cutawayEntries.length);
        objOrList = objOrMeta;
        meta = maybeMeta || {};
      } else {
        objOrList = idOrObj;
        meta = (objOrMeta && typeof objOrMeta === 'object' && !objOrMeta.isObject3D && !Array.isArray(objOrMeta)) ? objOrMeta : {};
        key = String((meta && (meta.id || meta.label)) || (objOrList && objOrList.name) || ('cutaway_' + _cutawayEntries.length));
      }
      const list = Array.isArray(objOrList) ? objOrList.filter(Boolean) : (objOrList ? [objOrList] : []);
      if (!list.length) return null;
      list.forEach(function (obj) {
        _markNoBatchRecursive(obj, key);
        _applyVisibilityRecursive(obj, !_cutawayHidden);
      });
      const existingIdx = _cutawayEntries.findIndex(function (e) { return e.id === key; });
      const entry = {
        id: key,
        label: (meta && meta.label) || key,
        group: (meta && meta.group) || 'exterior',
        zone: (meta && (meta.zoneId || meta.zone)) || '',
        objects: list,
      };
      if (existingIdx >= 0) {
        _cutawayEntries[existingIdx] = entry;
      } else {
        _cutawayEntries.push(entry);
      }
      _cutawayListeners.forEach(function (fn) {
        try { fn(_cutawayHidden, _cutawayEntries.length); } catch (_) {}
      });
      return entry;
    },
    setHidden(hidden) {
      const next = !!hidden;
      _cutawayHidden = next;
      _cutawayEntries.forEach(function (entry) {
        entry.objects.forEach(function (obj) {
          if (obj) _applyVisibilityRecursive(obj, !next);
        });
      });
      _refreshCutawayRender();
      _cutawayListeners.forEach(function (fn) {
        try { fn(_cutawayHidden, _cutawayEntries.length); } catch (_) {}
      });
      return _cutawayHidden;
    },
    toggle() {
      return HKCutaway.setHidden(!_cutawayHidden);
    },
    isHidden() {
      return _cutawayHidden;
    },
    getCount() {
      return _cutawayEntries.length;
    },
    list() {
      return _cutawayEntries.map(function (e) {
        return { id: e.id, label: e.label, zone: e.zone, count: e.objects.length };
      });
    },
    onChange(fn) {
      if (typeof fn === 'function') _cutawayListeners.add(fn);
      return function () { _cutawayListeners.delete(fn); };
    },
  };

  HKRuntime.cutaway = HKCutaway;
  global.HKCutaway = HKCutaway;

  // Live-dev hot-bootstrap: if an already-running dev_server.py cached the old runtime_manifest
  // before lighting_fx.js was added, synchronously load /core/engine/lighting_fx.js so Ctrl+Shift+R
  // activates HKLightingFX immediately even without restarting dev_server.py.
  if (
    typeof window !== 'undefined' &&
    !window.HKLightingFX &&
    typeof XMLHttpRequest !== 'undefined' &&
    window.location &&
    /^https?:$/.test(window.location.protocol)
  ) {
    try {
      const xhr = new XMLHttpRequest();
      xhr.open('GET', '/core/engine/lighting_fx.js?hot=' + Date.now(), false);
      xhr.send(null);
      if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
        (0, eval)(xhr.responseText);
      }
    } catch (_e) {}
  }
})(typeof window !== 'undefined' ? window : globalThis);
