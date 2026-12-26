// core/engine/resource_pool.js — shared ref-counted GPU resource pool + exclusive-tree disposal.
// Exports window.HKResourcePool and HKRuntime.resources. Strict IIFE; no DOM / network access.
(function initHKResourcePool(global) {
  'use strict';

  const textures = new Map();   // key -> { refs, resource }
  const geometries = new Map(); // key -> { refs, resource }
  const TEXTURE_MAP_KEYS = [
    'map', 'emissiveMap', 'alphaMap', 'normalMap', 'aoMap', 'roughnessMap',
    'metalnessMap', 'bumpMap', 'displacementMap', 'lightMap', 'specularMap',
    'envMap', 'gradientMap',
  ];

  function _key(key) {
    return (key === null || key === undefined) ? '' : String(key);
  }

  function _markPooled(resource, flag) {
    if (!resource) return;
    try {
      if (!resource.userData) resource.userData = {};
      resource.userData[flag] = true;
    } catch (_e) {}
  }

  function _acquire(pool, key, factory, flag) {
    const k = _key(key);
    if (!k) return null;
    let entry = pool.get(k);
    if (entry) {
      entry.refs++;
      return entry.resource;
    }
    const resource = typeof factory === 'function' ? factory() : null;
    if (!resource) return null;
    _markPooled(resource, flag);
    entry = { refs: 1, resource };
    pool.set(k, entry);
    return resource;
  }

  function _release(pool, key) {
    const k = _key(key);
    if (!k) return false;
    const entry = pool.get(k);
    if (!entry) return false;
    entry.refs--;
    if (entry.refs <= 0) {
      pool.delete(k);
      try {
        if (entry.resource && typeof entry.resource.dispose === 'function') entry.resource.dispose();
      } catch (_e) {}
    }
    return true;
  }

  function acquireTexture(key, factory) {
    return _acquire(textures, key, factory, '__hkPooledTexture');
  }

  function releaseTexture(key) {
    return _release(textures, key);
  }

  function acquireGeometry(key, factory) {
    return _acquire(geometries, key, factory, '__hkPooledGeometry');
  }

  function releaseGeometry(key) {
    return _release(geometries, key);
  }

  function disposeObjectTree(root) {
    if (!root || typeof root.traverse !== 'function') return 0;
    const pooledTextures = new Set();
    const pooledGeometries = new Set();
    textures.forEach((entry) => { if (entry && entry.resource) pooledTextures.add(entry.resource); });
    geometries.forEach((entry) => { if (entry && entry.resource) pooledGeometries.add(entry.resource); });

    const materials = new Set();
    const geos = new Set();
    const texs = new Set();
    root.traverse((obj) => {
      if (!obj) return;
      if (obj.geometry) geos.add(obj.geometry);
      const mats = Array.isArray(obj.material) ? obj.material : (obj.material ? [obj.material] : []);
      for (let i = 0; i < mats.length; i++) {
        const mat = mats[i];
        if (!mat) continue;
        materials.add(mat);
        for (let k = 0; k < TEXTURE_MAP_KEYS.length; k++) {
          const tex = mat[TEXTURE_MAP_KEYS[k]];
          if (tex && tex.isTexture) texs.add(tex);
        }
      }
    });

    let disposed = 0;
    geos.forEach((geo) => {
      if (!geo || pooledGeometries.has(geo)) return;
      const ud = geo.userData || {};
      if (ud.__hkPooledGeometry || ud.__hkSharedGeometry || ud.__hkSharedGeoAttrs) return;
      if (typeof geo.dispose === 'function') {
        try { geo.dispose(); disposed++; } catch (_e) {}
      }
    });
    materials.forEach((mat) => {
      if (!mat) return;
      const ud = mat.userData || {};
      // Pooled/shared cache materials are still referenced by the library caches.
      if (ud.__hkSharedMat || ud.__hkCachedMat || ud.__hkPooledMaterial || ud.__hkWeatheredPooled) return;
      if (Array.isArray(mat.userData && mat.userData.__hkCacheRefs) && mat.userData.__hkCacheRefs.length) return;
      if (typeof mat.dispose === 'function') {
        try { mat.dispose(); disposed++; } catch (_e) {}
      }
    });
    texs.forEach((tex) => {
      if (!tex || pooledTextures.has(tex)) return;
      const ud = tex.userData || {};
      if (ud.__hkPooledTexture || ud.__hkSharedTexture) return;
      if (typeof tex.dispose === 'function') {
        try { tex.dispose(); disposed++; } catch (_e) {}
      }
    });
    return disposed;
  }

  function getStats() {
    let totalTexRefs = 0;
    let totalGeoRefs = 0;
    textures.forEach((entry) => { totalTexRefs += entry ? entry.refs : 0; });
    geometries.forEach((entry) => { totalGeoRefs += entry ? entry.refs : 0; });
    return {
      textures: textures.size,
      geometries: geometries.size,
      totalTexRefs,
      totalGeoRefs,
    };
  }

  const api = {
    acquireTexture,
    releaseTexture,
    acquireGeometry,
    releaseGeometry,
    disposeObjectTree,
    getStats,
  };

  global.HKResourcePool = api;
  global.HKRuntime = global.HKRuntime || {};
  global.HKRuntime.resources = api;
})(typeof window !== 'undefined' ? window : globalThis);
