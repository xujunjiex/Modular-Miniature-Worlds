/**
 * core/engine/quality_director.js — Low / Medium / High Global Lighting & Quality Director
 * =============================================================================
 * SSOT tier table + live subsystem sync (zero shader recompilation):
 *   1. HKLightBudgetGovernor  -> maxActive / shadowSpotLimit
 *   2. sun.shadow.mapSize     -> dispose old map + recreate (renderer.shadowMap.needsUpdate)
 *   3. HKLightingFX           -> quality mode / volumetric steps / depth prepass scale
 *   4. render_loop.resize()   -> maxDpr / pxBudget + dirty
 *   5. HKWaterBridge          -> shared uWaterLod.value (1/2/3-layer fbm & caustics)
 */
(function installHKQualityDirector(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  const STORAGE_KEY = 'hk_quality_tier';

  const TIERS = Object.freeze({
    low: Object.freeze({
      id: 'low', label: '低', maxActive: 5, shadowSpotLimit: 0, sunShadowRes: 1024,
      shadowInterval: 6, volumetricDepthPass: false, depthPrepassScale: 0, volumetricSteps: 8,
      maxDpr: 1.0, pxBudget: 1300000, waterLod: 0,
    }),
    medium: Object.freeze({
      id: 'medium', label: '中', maxActive: 8, shadowSpotLimit: 2, sunShadowRes: 2048,
      shadowInterval: 3, volumetricDepthPass: true, depthPrepassScale: 0.5, volumetricSteps: 20,
      maxDpr: 1.5, maxDprIntegrated: 1.35, pxBudget: 2200000, waterLod: 1,
    }),
    high: Object.freeze({
      id: 'high', label: '高', maxActive: 11, shadowSpotLimit: 2, sunShadowRes: 4096,
      shadowInterval: 1, volumetricDepthPass: true, depthPrepassScale: 1.0, volumetricSteps: 36,
      maxDpr: 1.75, maxDprIntegrated: 1.5, pxBudget: 3100000, waterLod: 2,
    }),
  });

  const VALID = ['low', 'medium', 'high'];
  const listeners = [];

  function _readInitialTier() {
    try {
      const search = (global.location && global.location.search) || '';
      const fromUrl = new URLSearchParams(search).get('quality');
      if (fromUrl && VALID.includes(fromUrl)) return fromUrl;
    } catch (_e) {}
    try {
      const stored = global.localStorage && typeof global.localStorage.getItem === 'function'
        ? global.localStorage.getItem(STORAGE_KEY) : null;
      if (stored && VALID.includes(stored)) return stored;
    } catch (_e) {}
    return 'medium';
  }

  let _tier = _readInitialTier();

  function _getSun() {
    try { if (typeof sun !== 'undefined' && sun) return sun; } catch (_e) {}
    return global.sun || null;
  }
  function _getRenderer() {
    try { if (typeof renderer !== 'undefined' && renderer) return renderer; } catch (_e) {}
    return global.renderer || null;
  }

  function _applyTier(tier, opts) {
    const cfg = TIERS[tier] || TIERS.medium;
    const o = opts || {};

    // 1) Light budget governor
    const gov = global.HKLightBudgetGovernor || (HKRuntime && HKRuntime.lightGovernor) || null;
    if (gov) {
      if (typeof gov.applyQualityConfig === 'function') {
        try { gov.applyQualityConfig(cfg); } catch (_e) {}
      } else if (typeof gov.setMaxActive === 'function') {
        try { gov.setMaxActive(cfg.maxActive, cfg.shadowSpotLimit); } catch (_e) {}
      }
    }

    // 2) Sun shadow map resolution (dispose + recreate, mark shadow map dirty)
    const sunObj = _getSun();
    const ren = _getRenderer();
    if (sunObj && sunObj.shadow && sunObj.shadow.mapSize && typeof sunObj.shadow.mapSize.set === 'function') {
      const maxTex = (ren && ren.capabilities && Number(ren.capabilities.maxTextureSize)) || 2048;
      const res = Math.max(256, Math.min(Number(cfg.sunShadowRes) || 2048, maxTex));
      if (sunObj.shadow.map) {
        try { if (typeof sunObj.shadow.map.dispose === 'function') sunObj.shadow.map.dispose(); } catch (_e) {}
        sunObj.shadow.map = null;
      }
      sunObj.shadow.mapSize.set(res, res);
      if (ren && ren.shadowMap) {
        ren.shadowMap.needsUpdate = true;
      }
    }

    // 3) HKLightingFX mode / steps / depth prepass scale
    if (global.HKLightingFX && typeof global.HKLightingFX.setQuality === 'function') {
      try { global.HKLightingFX.setQuality(tier); } catch (_e) {}
    }

    // 4) Render loop DPR / pixel budget via resize()
    if (!o.skipResize && global.HKRenderLoop && typeof global.HKRenderLoop.resize === 'function') {
      try { global.HKRenderLoop.resize(); } catch (_e) {}
    }
    if (typeof global.__markSceneDirty === 'function') {
      try { global.__markSceneDirty(); } catch (_e) {}
    } else if (global.HKRenderLoop && typeof global.HKRenderLoop.requestRender === 'function') {
      try { global.HKRenderLoop.requestRender(); } catch (_e) {}
    }

    // 5) Water shader LOD uniform
    const wb = global.HKWaterBridge || (global.HKProps && global.HKProps.Water) || null;
    if (wb && wb.uniforms && wb.uniforms.uWaterLod && typeof wb.uniforms.uWaterLod === 'object') {
      wb.uniforms.uWaterLod.value = cfg.waterLod;
    }

    return cfg;
  }

  function getTier() { return _tier; }

  function getConfig(tier) {
    const id = (tier !== undefined && tier !== null) ? tier : _tier;
    return TIERS[id] || TIERS[_tier] || TIERS.medium;
  }

  function setTier(tier) {
    if (!VALID.includes(tier)) return _tier;
    _tier = tier;
    try {
      if (global.localStorage && typeof global.localStorage.setItem === 'function') {
        global.localStorage.setItem(STORAGE_KEY, tier);
      }
    } catch (_e) {}
    _applyTier(tier);
    for (let i = 0; i < listeners.length; i++) {
      try { listeners[i](TIERS[tier], tier); } catch (_e) {}
    }
    return _tier;
  }

  function onChange(fn) {
    if (typeof fn !== 'function') return () => {};
    listeners.push(fn);
    return () => {
      const idx = listeners.indexOf(fn);
      if (idx >= 0) listeners.splice(idx, 1);
    };
  }

  const api = {
    TIERS,
    STORAGE_KEY,
    getTier,
    setTier,
    getConfig,
    onChange,
    applyCurrent() { return _applyTier(_tier, { skipResize: true }); },
  };

  global.HKQuality = api;
  HKRuntime.quality = api;

  // Apply URL/storage tier to any already-loaded subsystem (e.g. sun shadow size).
  _applyTier(_tier, { skipResize: true });
})(typeof window !== 'undefined' ? window : globalThis);
