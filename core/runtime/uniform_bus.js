/**
 * core/runtime/uniform_bus.js — Pipeline 6: 灯光 / 天气 / 风动 / 玩家接触 Uniform 唯一总线
 * =============================================================================
 * 统一主世界（render_loop / systems_core / wildlife_engine）与资产工坊
 * （hk_bridge_water / fp_foliage）的时间、风力、雨量、昼夜、光照与玩家接触 Uniform。
 */
(function (global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});

  const state = {
    time: 0,
    windStrength: 0.15,
    rainLevel: 0.0,
    nightK: 0.0,
    sunsetK: 0.0,
    season: 'summer',
    sunDir: { x: 0.55, y: 0.72, z: 0.42 },
    playerPos: { x: 0, y: -999, z: 0 },
    playerVel: { x: 0, y: 0, z: 0 },
    brushDrop: 0.0,
  };

  const subscribers = new Set();

  function subscribe(fn) {
    if (typeof fn === 'function') subscribers.add(fn);
    return () => subscribers.delete(fn);
  }

  function unsubscribe(fn) {
    subscribers.delete(fn);
  }

  function publish(patch) {
    if (patch && typeof patch === 'object') {
      if (typeof patch.time === 'number' && Number.isFinite(patch.time)) state.time = patch.time;
      if (typeof patch.windStrength === 'number' && Number.isFinite(patch.windStrength)) state.windStrength = patch.windStrength;
      if (typeof patch.rainLevel === 'number' && Number.isFinite(patch.rainLevel)) state.rainLevel = patch.rainLevel;
      if (typeof patch.nightK === 'number' && Number.isFinite(patch.nightK)) state.nightK = patch.nightK;
      if (typeof patch.sunsetK === 'number' && Number.isFinite(patch.sunsetK)) state.sunsetK = patch.sunsetK;
      if (typeof patch.season === 'string') state.season = patch.season;
      if (typeof patch.brushDrop === 'number' && Number.isFinite(patch.brushDrop)) state.brushDrop = patch.brushDrop;
      if (patch.sunDir) {
        state.sunDir.x = patch.sunDir.x;
        state.sunDir.y = patch.sunDir.y;
        state.sunDir.z = patch.sunDir.z;
      }
      if (patch.playerPos) {
        state.playerPos.x = patch.playerPos.x;
        state.playerPos.y = patch.playerPos.y;
        state.playerPos.z = patch.playerPos.z;
      }
      if (patch.playerVel) {
        state.playerVel.x = patch.playerVel.x;
        state.playerVel.y = patch.playerVel.y;
        state.playerVel.z = patch.playerVel.z;
      }
    }

    // 同步全局天气 Uniform（主世界 engine_core / systems_core）
    if (typeof global.globalWeatherUniforms !== 'undefined' && global.globalWeatherUniforms) {
      const gwu = global.globalWeatherUniforms;
      if (gwu.uWindStrength) gwu.uWindStrength.value = state.windStrength;
      if (gwu.uRainLevel) gwu.uRainLevel.value = state.rainLevel;
    }

    // 同步植被接触与风动 Uniform（foliage_erosion / fp_foliage）
    if (typeof global.HKWeatherUniforms !== 'undefined' && global.HKWeatherUniforms) {
      const hwu = global.HKWeatherUniforms;
      if (hwu.uWindStrength && typeof hwu.uWindStrength.value === 'number') hwu.uWindStrength.value = state.windStrength;
      if (hwu.uRainLevel && typeof hwu.uRainLevel.value === 'number') hwu.uRainLevel.value = state.rainLevel;
      if (hwu.uBrushDrop && typeof hwu.uBrushDrop.value === 'number') hwu.uBrushDrop.value = state.brushDrop;
    }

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

  HKRuntime.uniformBus = {
    publish,
    subscribe,
    unsubscribe,
    getState,
  };
})(typeof window !== 'undefined' ? window : globalThis);
