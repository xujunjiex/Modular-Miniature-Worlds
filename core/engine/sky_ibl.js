/**
 * core/engine/sky_ibl.js — Lightweight Procedural Sky IBL (HKSkyIBL)
 * =============================================================================
 * One-shot PMREM pre-bake of three tiny procedural gradient sky spheres
 * (day / dusk / night). Zero per-frame baking: the generator and temp sky
 * meshes are disposed immediately after init(). sync() only switches
 * scene.environment and modulates PBR (MeshStandard/Physical) envMapIntensity
 * for metal, glass, car windows and water — never MeshToonMaterial.
 */
(function installHKSkyIBL(global) {
  'use strict';

  const HKRuntime = (global.HKRuntime = global.HKRuntime || {});
  if (global.HKSkyIBL && global.HKSkyIBL.__hkSkyIBL) {
    HKRuntime.skyIBL = global.HKSkyIBL;
    return;
  }

  function _getTHREE() {
    return global.THREE || (global.DioramaThree && global.DioramaThree.THREE) || null;
  }

  // Very low-cost gradient palettes (top / mid / bottom).
  const MOODS = {
    day:   { top: 0x9dc8ee, mid: 0xe9f4ff, bottom: 0x7e9078 },
    dusk:  { top: 0x7f74b8, mid: 0xffb47a, bottom: 0x5e4c66 },
    night: { top: 0x1a2f55, mid: 0x3a5c8c, bottom: 0x0d1a2b },
  };

  let _initialized = false;
  let _renderer = null;
  let _env = null; // { day, dusk, night }
  let _activeKey = null;
  let _currentEnv = null;
  const _matCache = new WeakMap();

  function _buildSkyScene(T, mood) {
    const skyScene = new T.Scene();
    const geo = new T.SphereGeometry(50, 24, 16);
    const colTop = new T.Color(mood.top);
    const colMid = new T.Color(mood.mid);
    const colBot = new T.Color(mood.bottom);
    const pos = geo.attributes && geo.attributes.position;
    const colors = new Float32Array(pos ? pos.count * 3 : 0);
    const c = new T.Color();
    for (let i = 0; i < (pos ? pos.count : 0); i++) {
      const y = pos.getY(i) / 50; // -1..1
      const t = y * 0.5 + 0.5;
      if (t >= 0.5) c.copy(colMid).lerp(colTop, (t - 0.5) * 2.0);
      else c.copy(colBot).lerp(colMid, t * 2.0);
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    const mat = new T.MeshBasicMaterial({
      side: T.BackSide,
      vertexColors: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    });
    const mesh = new T.Mesh(geo, mat);
    mesh.frustumCulled = false;
    skyScene.add(mesh);
    return { scene: skyScene, geo, mat };
  }

  function init(renderer, scene) {
    const T = _getTHREE();
    if (!T || !renderer || typeof T.PMREMGenerator !== 'function') {
      _initialized = false;
      return false;
    }
    if (_initialized && _env) {
      _renderer = renderer;
      return true;
    }
    _renderer = renderer;
    const pmrem = new T.PMREMGenerator(renderer);
    try {
      const env = {};
      for (const key of ['day', 'dusk', 'night']) {
        const built = _buildSkyScene(T, MOODS[key]);
        try {
          const rt = pmrem.fromScene(built.scene, 0, 0.1, 100);
          env[key] = rt && rt.texture ? rt.texture : null;
        } catch (_e) {
          env[key] = null;
        } finally {
          try { if (built.geo && typeof built.geo.dispose === 'function') built.geo.dispose(); } catch (_e2) {}
          try { if (built.mat && typeof built.mat.dispose === 'function') built.mat.dispose(); } catch (_e3) {}
          try { built.scene.clear(); } catch (_e4) {}
        }
      }
      _env = env;
    } finally {
      try { if (pmrem && typeof pmrem.dispose === 'function') pmrem.dispose(); } catch (_e) {}
    }
    _initialized = !!(_env && (_env.day || _env.dusk || _env.night));
    _activeKey = null;
    _currentEnv = null;
    return _initialized;
  }

  function _collectPbrMaterials(scene) {
    let list = _matCache.get(scene);
    if (list) return list;
    list = [];
    scene.traverse((o) => {
      if (!o || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        // Strictly PBR only: MeshToonMaterial is never touched.
        if (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial) {
          if (list.indexOf(m) < 0) list.push(m);
        }
      }
    });
    _matCache.set(scene, list);
    return list;
  }

  function sync(scene, opts) {
    if (!_initialized || !_env || !scene) return false;
    const o = opts || {};
    const nightK = Number.isFinite(Number(o.nightK)) ? Math.max(0, Math.min(1, Number(o.nightK))) : 0;
    const sunsetK = Number.isFinite(Number(o.sunsetK)) ? Math.max(0, Math.min(1, Number(o.sunsetK))) : 0;
    const wetness = Number.isFinite(Number(o.wetness)) ? Math.max(0, Math.min(1, Number(o.wetness))) : 0;

    let key = 'day';
    if (nightK >= 0.65) key = 'night';
    else if (sunsetK >= 0.30) key = 'dusk';
    const envTex = _env[key] || _env.day || _env.dusk || _env.night || null;
    if (!envTex) return false;

    const envChanged = envTex !== _currentEnv;
    if (scene.environment !== envTex) {
      scene.environment = envTex;
      _activeKey = key;
    }
    _currentEnv = envTex;

    const base = key === 'night' ? 0.55 : (key === 'dusk' ? 0.52 : 0.50);
    const intensity = base + wetness * 0.40;
    const mats = _collectPbrMaterials(scene);
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i];
      if (!m) continue;
      m.envMapIntensity = intensity;
      if (envChanged) m.needsUpdate = true;
    }
    return true;
  }

  function getState() {
    return {
      initialized: _initialized,
      active: _activeKey,
      moods: _env ? Object.keys(_env).filter((k) => !!_env[k]) : [],
    };
  }

  function dispose() {
    if (_env) {
      for (const key of Object.keys(_env)) {
        const tex = _env[key];
        try { if (tex && typeof tex.dispose === 'function') tex.dispose(); } catch (_e) {}
      }
    }
    _env = null;
    _initialized = false;
    _activeKey = null;
    _currentEnv = null;
  }

  const api = {
    __hkSkyIBL: true,
    init,
    sync,
    getState,
    dispose,
  };

  global.HKSkyIBL = api;
  HKRuntime.skyIBL = api;
})(typeof window !== 'undefined' ? window : globalThis);
