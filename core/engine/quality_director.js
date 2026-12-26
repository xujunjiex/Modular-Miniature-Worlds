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
  const SMART_LOD_STORAGE_KEY = 'hk_smart_lod_enabled';

  const TIERS = Object.freeze({
    low: Object.freeze({
      id: 'low', label: '低', shadowsEnabled: false, showOutlines: false, lowQualityShader: true,
      resolutionScale: 0.75, maxActive: 5, visiblePoints: 2, visibleShadowSpots: 0, visibleOpenSpots: 3,
      shadowSpotLimit: 0, sunShadowRes: 1024, shadowInterval: 10,
      volumetricDepthPass: false, depthPrepassScale: 0, volumetricSteps: 8,
      maxDpr: 1.0, pxBudget: 900000, waterLod: 0, wildlifeTickDiv: 2,
    }),
    medium: Object.freeze({
      id: 'medium', label: '中', shadowsEnabled: true, showOutlines: true, lowQualityShader: false,
      resolutionScale: 1.0, maxActive: 8, visiblePoints: 4, visibleShadowSpots: 1, visibleOpenSpots: 3,
      shadowSpotLimit: 1, sunShadowRes: 2048, shadowInterval: 4,
      volumetricDepthPass: true, depthPrepassScale: 0.5, volumetricSteps: 20,
      maxDpr: 1.5, maxDprIntegrated: 1.35, pxBudget: 2200000, waterLod: 1, wildlifeTickDiv: 1,
    }),
    high: Object.freeze({
      id: 'high', label: '高', shadowsEnabled: true, showOutlines: true, lowQualityShader: false,
      resolutionScale: 1.0, maxActive: 11, visiblePoints: 6, visibleShadowSpots: 2, visibleOpenSpots: 3,
      shadowSpotLimit: 2, sunShadowRes: 4096, shadowInterval: 1,
      volumetricDepthPass: true, depthPrepassScale: 1.0, volumetricSteps: 36,
      maxDpr: 1.75, maxDprIntegrated: 1.5, pxBudget: 3100000, waterLod: 2, wildlifeTickDiv: 1,
    }),
  });

  const VALID = ['low', 'medium', 'high'];
  const listeners = [];

  // Device-class default tier (used only when neither ?quality= nor localStorage specifies one).
  // Automation/CI is pinned to 'medium' so gates never drift with host hardware.
  function detectDeviceDefaultTier() {
    let ua = '';
    let webdriver = false;
    let deviceMemory = 0;
    try {
      const nav = (global.navigator && typeof global.navigator === 'object') ? global.navigator : {};
      ua = String(nav.userAgent || '');
      webdriver = nav.webdriver === true;
      deviceMemory = Number(nav.deviceMemory);
    } catch (_e) {}
    if (webdriver || /HeadlessChrome|Playwright|Puppeteer|node-perf-gate/i.test(ua)) return 'medium';
    let coarsePointer = false;
    try {
      if (typeof global.matchMedia === 'function') {
        const mq = global.matchMedia('(pointer: coarse)');
        coarsePointer = !!(mq && mq.matches === true);
      }
    } catch (_e) {}
    const isMobileUa = /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
    const lowMemory = Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4;
    if (isMobileUa || coarsePointer || lowMemory) return 'low';
    return 'medium';
  }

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
    return detectDeviceDefaultTier();
  }

  let _tier = _readInitialTier();

  function _parseToggleBool(v) {
    if (v === null || v === undefined) return null;
    const s = String(v).trim().toLowerCase();
    if (s === '0' || s === 'off' || s === 'false' || s === 'no') return false;
    if (s === '1' || s === 'on' || s === 'true' || s === 'yes') return true;
    return null;
  }

  function _readQueryValue(name) {
    try {
      const search = (global.location && global.location.search) || '';
      if (typeof global.URLSearchParams === 'function') {
        const viaApi = new global.URLSearchParams(search).get(name);
        if (viaApi !== null) return viaApi;
      }
      const m = new RegExp('[?&]' + name + '=([^&]*)').exec(search);
      if (m) {
        try { return decodeURIComponent(m[1].replace(/\+/g, ' ')); } catch (_e) { return m[1]; }
      }
    } catch (_e) {}
    return null;
  }

  function _readInitialSmartLod() {
    const fromUrl = _parseToggleBool(_readQueryValue('lod'));
    if (fromUrl !== null) return fromUrl;
    try {
      if (global.localStorage && typeof global.localStorage.getItem === 'function') {
        const stored = _parseToggleBool(global.localStorage.getItem(SMART_LOD_STORAGE_KEY));
        if (stored !== null) return stored;
      }
    } catch (_e) {}
    return true;
  }

  let _smartLodEnabled = _readInitialSmartLod();

  function _getSun() {
    try { if (typeof sun !== 'undefined' && sun) return sun; } catch (_e) {}
    return global.sun || null;
  }
  function _getRenderer() {
    try { if (typeof renderer !== 'undefined' && renderer) return renderer; } catch (_e) {}
    return global.renderer || null;
  }
  function _getScene() {
    try { if (typeof scene !== 'undefined' && scene && typeof scene.traverse === 'function') return scene; } catch (_e) {}
    if (global.scene && typeof global.scene.traverse === 'function') return global.scene;
    if (global.__hkStudio && global.__hkStudio.scene && typeof global.__hkStudio.scene.traverse === 'function') return global.__hkStudio.scene;
    return null;
  }
  function _getWeatherUniforms() {
    try { if (typeof globalWeatherUniforms !== 'undefined' && globalWeatherUniforms) return globalWeatherUniforms; } catch (_e) {}
    return global.HKWeatherUniforms || null;
  }
  function _applyOutlineVisibility(show) {
    const sc = _getScene();
    if (!sc) return;
    sc.traverse((o) => {
      if (!o || !o.userData || !o.userData.__hkOutlineLine) return;
      if (o.userData.__hkBatchHidden) return;
      o.visible = !!show;
    });
  }

  function _applyTier(tier, opts) {
    const cfg = TIERS[tier] || TIERS.medium;
    const o = opts || {};

    // 1) Real-time shadow switch: low tier turns shadow rendering entirely off.
    const renNow = _getRenderer();
    if (renNow && renNow.shadowMap) {
      const shadowsOn = !!cfg.shadowsEnabled;
      renNow.shadowMap.enabled = shadowsOn;
      if (shadowsOn) renNow.shadowMap.needsUpdate = true;
    }

    // 2) Light budget governor + per-tier visible pool slot counts (low 2P/0S/3OS, med 4P/1S/3OS, high 6P/2S/3OS)
    const gov = global.HKLightBudgetGovernor || (HKRuntime && HKRuntime.lightGovernor) || null;
    if (gov) {
      if (typeof gov.applyQualityConfig === 'function') {
        try { gov.applyQualityConfig(cfg); } catch (_e) {}
      } else if (typeof gov.setMaxActive === 'function') {
        try { gov.setMaxActive(cfg.maxActive, cfg.shadowSpotLimit); } catch (_e) {}
      }
    }

    // 3) Sun shadow map resolution (dispose + recreate, mark shadow map dirty)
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

    // 4) HKLightingFX mode / steps / depth prepass scale
    if (global.HKLightingFX && typeof global.HKLightingFX.setQuality === 'function') {
      try { global.HKLightingFX.setQuality(tier); } catch (_e) {}
    }

    // 4b) HKPostBloom tier policy: high ON by default, medium/low OFF; manual HUD override persisted.
    if (global.HKPostBloom && typeof global.HKPostBloom.syncQualityTier === 'function') {
      try { global.HKPostBloom.syncQualityTier(tier); } catch (_e) {}
    }

    // 5) Low-quality shader uniform (paint_unified_v1 skips 3D paintNoise / snow noise)
    //    + High-quality 16-tap Vogel-Disk PCF soft-shadow toggle.
    const wu = _getWeatherUniforms();
    if (wu && wu.uLowQuality && typeof wu.uLowQuality === 'object') {
      wu.uLowQuality.value = cfg.lowQualityShader ? 1.0 : 0.0;
    }
    if (wu && wu.uHighShadowPCF && typeof wu.uHighShadowPCF === 'object') {
      wu.uHighShadowPCF.value = cfg.id === 'high' ? 1.0 : 0.0;
    }

    // 6) Decorative ink/outline lines hidden on low, restored on medium/high.
    _applyOutlineVisibility(cfg.showOutlines !== false);

    // 7) Render loop DPR / pixel budget / resolutionScale via resize()
    if (!o.skipResize && global.HKRenderLoop && typeof global.HKRenderLoop.resize === 'function') {
      try { global.HKRenderLoop.resize(); } catch (_e) {}
    }
    if (typeof global.__markSceneDirty === 'function') {
      try { global.__markSceneDirty(); } catch (_e) {}
    } else if (global.HKRenderLoop && typeof global.HKRenderLoop.requestRender === 'function') {
      try { global.HKRenderLoop.requestRender(); } catch (_e) {}
    }

    // 8) Water shader LOD uniform
    const wb = global.HKWaterBridge || (global.HKProps && global.HKProps.Water) || null;
    if (wb && wb.uniforms && wb.uniforms.uWaterLod && typeof wb.uniforms.uWaterLod === 'object') {
      wb.uniforms.uWaterLod.value = cfg.waterLod;
    }

    return cfg;
  }

  function getTier() { return _tier; }

  function isSmartLodEnabled() { return !!_smartLodEnabled; }

  function setSmartLodEnabled(enabled, isManual) {
    _smartLodEnabled = !!enabled;
    if (isManual) {
      try {
        if (global.localStorage && typeof global.localStorage.setItem === 'function') {
          global.localStorage.setItem(SMART_LOD_STORAGE_KEY, _smartLodEnabled ? '1' : '0');
        }
      } catch (_e) {}
    }
    const cfg = TIERS[_tier] || TIERS.medium;
    for (let i = 0; i < listeners.length; i++) {
      try { listeners[i](cfg, _tier); } catch (_e) {}
    }
    if (typeof global.__markSceneDirty === 'function') {
      try { global.__markSceneDirty(); } catch (_e) {}
    } else if (global.HKRenderLoop && typeof global.HKRenderLoop.requestRender === 'function') {
      try { global.HKRenderLoop.requestRender(); } catch (_e) {}
    }
    return _smartLodEnabled;
  }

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
    SMART_LOD_STORAGE_KEY,
    getTier,
    setTier,
    getConfig,
    isSmartLodEnabled,
    setSmartLodEnabled,
    detectDeviceDefaultTier,
    onChange,
    applyCurrent() { return _applyTier(_tier, { skipResize: true }); },
  };

  global.HKQuality = api;
  HKRuntime.quality = api;

  // Apply URL/storage tier to any already-loaded subsystem (e.g. sun shadow size).
  _applyTier(_tier, { skipResize: true });
})(typeof window !== 'undefined' ? window : globalThis);
