/**
 * core/engine/planar_reflector.js — HKPlanarReflector
 * =============================================================================
 * Real planar reflection for the wet street: mirrors the active orthographic
 * (or perspective) camera across the horizontal plane y = planeY into a
 * persistent low-cost WebGL2 render target, tags only a curated reflectable
 * layer (REFLECT_LAYER = 2) so reflections stay cheap and keep working with
 * the fixed GPU light pool, and exposes the scene-projected reflection matrix
 * plus mipmapped texture to `HKWeatherUniforms` for the wet-road toon shader.
 *
 * Key invariants:
 *  - renderer.clippingPlanes always keeps EXACTLY ONE Plane (zero shader
 *    recompiles on Intel UHD 630); constant 1e6 in main pass, -planeY+0.015
 *    during the reflection pass, restored in `finally`.
 *  - Reflection pass never re-renders the 4096 shadow map
 *    (shadowMap.autoUpdate / needsUpdate disabled and restored).
 *  - Before rendering into the reflection target the source sampler is
 *    rebound to a 1x1 dummy so no framebuffer feedback loop can form.
 *  - Dry weather (uWetness < 0.015) skips the street pass entirely unless
 *    `?reflect=only` forces it for mirror-alignment diagnostics.
 *  - URL flags: `?reflect=off` (skip all, ready=0) / `?reflect=only`
 *    (uReflectDebug = 1, renders mirrored image even when dry).
 */
(function () {
  if (typeof window === 'undefined' || window.HKPlanarReflector) return;
  'use strict';

  const REFLECT_LAYER = 2;
  const DEFAULT_PLANE_Y = 0.055;
  const TIER_PRESETS = {
    low: { width: 480, height: 270, interval: 4, maxLod: 4 },
    medium: { width: 640, height: 360, interval: 2, maxLod: 5 },
    high: { width: 768, height: 432, interval: 1, maxLod: 6 },
  };

  const _planes = new Map();
  let _renderer = null;
  let _scene = null;
  let _clipPlane = null;
  let _bias = null;
  let _dummyTex = null;
  let _vCam = null;
  let _vCamIsOrtho = false;
  let _frame = 0;
  let _lastLightSyncFrame = -1;
  let _initialized = false;
  let _reflectMode = 'auto';
  let _forward = null;
  let _workMatrix = null;

  function _getThree() {
    return (typeof THREE !== 'undefined' && THREE)
      || (window.DioramaThree && window.DioramaThree.THREE)
      || null;
  }

  function _readReflectMode() {
    try {
      const search = (window.location && window.location.search) || '';
      const mode = (new URLSearchParams(search).get('reflect') || '').toLowerCase();
      if (mode === 'off' || mode === 'only') return mode;
    } catch (_e) {}
    return 'auto';
  }

  function _getTier() {
    let tier = 'medium';
    try {
      if (window.HKQuality && typeof window.HKQuality.getTier === 'function') {
        tier = window.HKQuality.getTier() || 'medium';
      }
    } catch (_e) {}
    return TIER_PRESETS[tier] ? tier : 'medium';
  }

  function _readWetness() {
    const wu = window.HKWeatherUniforms || null;
    if (wu && wu.uWetness && Number.isFinite(Number(wu.uWetness.value))) {
      return Number(wu.uWetness.value);
    }
    const ws = (typeof WorldState !== 'undefined' && WorldState) || window.WorldState;
    if (ws && Number.isFinite(Number(ws.wetness))) return Number(ws.wetness);
    return 0;
  }

  function _ensureDummyTexture(T) {
    if (_dummyTex) return _dummyTex;
    _dummyTex = new T.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1, T.RGBAFormat, T.UnsignedByteType);
    _dummyTex.minFilter = T.LinearFilter;
    _dummyTex.magFilter = T.LinearFilter;
    _dummyTex.generateMipmaps = false;
    _dummyTex.needsUpdate = true;
    return _dummyTex;
  }

  function init(renderer, scene) {
    const T = _getThree();
    if (!T || !renderer || !scene) return false;
    _renderer = renderer;
    _scene = scene;
    _reflectMode = _readReflectMode();
    if (!_clipPlane) _clipPlane = new T.Plane(new T.Vector3(0, 1, 0), 1e6);
    _clipPlane.constant = 1e6;
    // Length must remain exactly 1 for the whole lifetime (no shader recompile).
    renderer.clippingPlanes = [_clipPlane];
    if (!_bias) {
      _bias = new T.Matrix4().set(
        0.5, 0.0, 0.0, 0.5,
        0.0, 0.5, 0.0, 0.5,
        0.0, 0.0, 0.5, 0.5,
        0.0, 0.0, 0.0, 1.0
      );
    }
    if (!_forward) _forward = new T.Vector3(0, 0, -1);
    if (!_workMatrix) _workMatrix = new T.Matrix4();
    _ensureDummyTexture(T);
    _initialized = true;
    const wu = window.HKWeatherUniforms || null;
    if (wu) {
      if (wu.uStreetReflMap) wu.uStreetReflMap.value = _dummyTex;
      if (wu.uStreetReflReady) wu.uStreetReflReady.value = 0.0;
      if (wu.uReflectDebug) wu.uReflectDebug.value = _reflectMode === 'only' ? 1.0 : 0.0;
    }
    return true;
  }

  function registerPlane(id, opts) {
    if (!id) return null;
    const opt = opts || {};
    const prev = _planes.get(id);
    if (prev && prev.rt) {
      try { prev.rt.dispose(); } catch (_e) {}
    }
    const yRaw = Number(opt.y);
    const T = _getThree();
    const plane = {
      id: String(id),
      y: Number.isFinite(yRaw) ? yRaw : DEFAULT_PLANE_Y,
      role: opt.role ? String(opt.role) : '',
      ready: false,
      lastFrame: -9999,
      rt: null,
      tier: '',
      width: 0,
      height: 0,
      interval: 2,
      maxLod: 5,
      matrix: (T && T.Matrix4) ? new T.Matrix4() : null,
    };
    _planes.set(plane.id, plane);
    if (plane.role === 'street') {
      const wu = window.HKWeatherUniforms || null;
      if (wu && wu.uStreetReflY && wu.uStreetReflY.value != null) wu.uStreetReflY.value = plane.y;
    }
    return plane;
  }

  function _tagLights(scene) {
    const sc = scene || _scene;
    if (!sc || typeof sc.traverse !== 'function') return 0;
    let count = 0;
    sc.traverse((obj) => {
      if (obj && obj.isLight) {
        obj.layers.enable(REFLECT_LAYER);
        count++;
      }
    });
    return count;
  }

  function tagReflectable(scene) {
    const sc = scene || _scene;
    const T = _getThree();
    if (!sc || typeof sc.traverse !== 'function' || !T) return 0;
    try { sc.updateMatrixWorld(true); } catch (_e) {}
    const box = new T.Box3();
    const size = new T.Vector3();
    let tagged = 0;
    sc.traverse((obj) => {
      if (!obj) return;
      if (obj.isLight) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
        return;
      }
      const ud = obj.userData || {};
      if (ud.isSkyBackdrop) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
        return;
      }
      if (!obj.isMesh || obj.isSprite || obj.isPoints || obj.isLine) return;
      if (obj.visible === false) return;
      if (ud.__hkWater || ud.isWeatherFx || ud.hkVolumetricZone || ud.hkCanopyShaft
          || ud.__hkHitProxy || ud.ignoreReflection) {
        return;
      }
      const rawMat = obj.material;
      if (!rawMat) return;
      const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
      let skip = false;
      let hasEmissive = false;
      let hasCanopyPaint = false;
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        const op = (m.opacity != null && Number.isFinite(Number(m.opacity))) ? Number(m.opacity) : 1.0;
        if (m.blending === T.AdditiveBlending) { skip = true; break; }
        if (m.transparent && op < 0.35) { skip = true; break; }
        const ei = Number(m.emissiveIntensity);
        if (Number.isFinite(ei) && ei >= 0.35) hasEmissive = true;
        const paint = (m.userData && m.userData.__toonOpts && m.userData.__toonOpts.paint)
          || (m.userData && m.userData.paint);
        if (paint === 'canopy') hasCanopyPaint = true;
      }
      if (skip) return;
      let largeEnough = false;
      if (!hasEmissive && !hasCanopyPaint) {
        try {
          box.setFromObject(obj);
          box.getSize(size);
          const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort((a, b) => b - a);
          largeEnough = dims[1] >= 0.14;
        } catch (_e) {}
      }
      if (largeEnough || hasEmissive || hasCanopyPaint) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
      }
    });
    return tagged;
  }

  function _ensureTarget(plane, tier) {
    const T = _getThree();
    const cfg = TIER_PRESETS[tier] || TIER_PRESETS.medium;
    if (plane.rt && plane.tier === tier && plane.width === cfg.width && plane.height === cfg.height) {
      plane.interval = cfg.interval;
      plane.maxLod = cfg.maxLod;
      return plane.rt;
    }
    if (plane.rt) {
      try { plane.rt.dispose(); } catch (_e) {}
      plane.rt = null;
    }
    if (!T || !T.WebGLRenderTarget) return null;
    const rt = new T.WebGLRenderTarget(cfg.width, cfg.height, {
      minFilter: T.LinearMipmapLinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.UnsignedByteType,
      generateMipmaps: true,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });
    rt.texture.generateMipmaps = true;
    rt.texture.minFilter = T.LinearMipmapLinearFilter;
    rt.texture.magFilter = T.LinearFilter;
    rt.texture.wrapS = T.ClampToEdgeWrapping;
    rt.texture.wrapT = T.ClampToEdgeWrapping;
    rt.texture.name = `hk_planar_refl_${plane.id}`;
    plane.rt = rt;
    plane.tier = tier;
    plane.width = cfg.width;
    plane.height = cfg.height;
    plane.interval = cfg.interval;
    plane.maxLod = cfg.maxLod;
    // New target holds no reflection yet: force an immediate pass.
    plane.ready = false;
    plane.lastFrame = -9999;
    return rt;
  }

  function _configureVirtualCamera(T, cam, controls, planeY) {
    const wantOrtho = !!cam.isOrthographicCamera;
    if (!_vCam || _vCamIsOrtho !== wantOrtho) {
      _vCam = wantOrtho
        ? new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 100)
        : new T.PerspectiveCamera(50, 1, 0.1, 100);
      _vCamIsOrtho = wantOrtho;
    }
    const v = _vCam;
    if (!_forward) _forward = new T.Vector3(0, 0, -1);
    const cp = cam.position;
    let tx, ty, tz;
    const tgt = controls && controls.target;
    if (tgt && Number.isFinite(tgt.x) && Number.isFinite(tgt.y) && Number.isFinite(tgt.z)) {
      tx = tgt.x; ty = tgt.y; tz = tgt.z;
    } else {
      if (typeof cam.getWorldDirection === 'function') {
        cam.getWorldDirection(_forward);
      } else if (cam.quaternion && T.Vector3) {
        _forward.set(0, 0, -1).applyQuaternion(cam.quaternion);
      } else {
        _forward.set(0, 0, -1);
      }
      tx = cp.x + _forward.x * 20;
      ty = cp.y + _forward.y * 20;
      tz = cp.z + _forward.z * 20;
    }
    if (wantOrtho) {
      v.left = cam.left;
      v.right = cam.right;
      v.top = cam.top;
      v.bottom = cam.bottom;
      v.near = cam.near;
      v.far = cam.far;
      v.zoom = Number.isFinite(cam.zoom) ? cam.zoom : 1;
    } else {
      v.fov = cam.fov;
      v.aspect = cam.aspect;
      v.near = cam.near;
      v.far = cam.far;
      v.zoom = Number.isFinite(cam.zoom) ? cam.zoom : 1;
    }
    v.position.set(cp.x, 2 * planeY - cp.y, cp.z);
    v.up.set(0, -1, 0);
    v.lookAt(tx, 2 * planeY - ty, tz);
    v.layers.set(REFLECT_LAYER);
    v.updateProjectionMatrix();
    v.updateMatrixWorld(true);
    v.matrixWorldInverse.copy(v.matrixWorld).invert();
    return v;
  }

  function _syncStreetUniforms(wu, plane, state) {
    if (!wu) return;
    if (wu.uStreetReflMap) wu.uStreetReflMap.value = state.map || _dummyTex;
    if (wu.uStreetReflReady) wu.uStreetReflReady.value = state.ready ? 1.0 : 0.0;
    if (wu.uStreetReflMaxLod) wu.uStreetReflMaxLod.value = plane.maxLod;
    if (wu.uStreetReflY) wu.uStreetReflY.value = plane.y;
    if (wu.uStreetReflMatrix && plane.matrix) {
      if (state.matrix) wu.uStreetReflMatrix.value.copy(state.matrix);
    }
  }

  function renderScheduled(renderer, scene, camera, controls, opts) {
    if (!_initialized) {
      if (!init(renderer, scene)) return null;
    }
    const T = _getThree();
    if (!T || !renderer || !scene || !camera) return null;
    _frame++;
    const wu = window.HKWeatherUniforms || null;
    const forceOnly = _reflectMode === 'only';
    if (wu && wu.uReflectDebug) wu.uReflectDebug.value = forceOnly ? 1.0 : 0.0;

    // Periodically make sure newly created/pooled lights are in the reflect layer.
    if (_lastLightSyncFrame < 0 || _frame - _lastLightSyncFrame >= 30) {
      _tagLights(scene);
      _lastLightSyncFrame = _frame;
    }

    const tier = _getTier();
    const cfg = TIER_PRESETS[tier] || TIER_PRESETS.medium;
    const skipForWeather = _readWetness() < 0.015 && !forceOnly;
    const skipAll = _reflectMode === 'off' || skipForWeather;

    for (const plane of _planes.values()) {
      const isStreet = plane.role === 'street';
      if (skipAll) {
        plane.ready = false;
        if (isStreet && wu) {
          _syncStreetUniforms(wu, plane, {
            ready: false,
            map: plane.rt ? plane.rt.texture : _dummyTex,
          });
        }
        continue;
      }
      if (!plane.rt || plane.tier !== tier || plane.width !== cfg.width || plane.height !== cfg.height) {
        _ensureTarget(plane, tier);
      }
      if (!plane.rt) {
        plane.ready = false;
        if (isStreet && wu) _syncStreetUniforms(wu, plane, { ready: false, map: _dummyTex });
        continue;
      }
      plane.interval = cfg.interval;
      plane.maxLod = cfg.maxLod;

      // Camera below / on the plane: no valid mirror image this frame.
      if (!(Number(camera.position.y) > plane.y + 0.05)) {
        plane.ready = false;
        if (isStreet && wu) {
          _syncStreetUniforms(wu, plane, { ready: false, map: plane.rt.texture });
        }
        continue;
      }

      // Throttle by tier interval, keeping the previous target/matrix alive.
      if (plane.ready && (_frame - plane.lastFrame) < plane.interval) {
        if (isStreet && wu) {
          _syncStreetUniforms(wu, plane, { ready: true, map: plane.rt.texture });
        }
        continue;
      }

      let rendered = false;
      const prevRT = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
      const prevAutoClear = renderer.autoClear;
      const shadowMap = renderer.shadowMap || null;
      const prevShadowAuto = shadowMap ? shadowMap.autoUpdate : false;
      const prevShadowNeeds = shadowMap ? shadowMap.needsUpdate : false;
      const prevClipConst = _clipPlane.constant;
      let vCam = null;
      try {
        vCam = _configureVirtualCamera(T, camera, controls, plane.y);
        _workMatrix.multiplyMatrices(_bias, vCam.projectionMatrix).multiply(vCam.matrixWorldInverse);
        plane.matrix = plane.matrix || new T.Matrix4();
        plane.matrix.copy(_workMatrix);

        // No sampler feedback loop: bind dummy + mark not-ready while rendering.
        if (wu) {
          if (wu.uStreetReflMap) wu.uStreetReflMap.value = _dummyTex;
          if (wu.uStreetReflReady) wu.uStreetReflReady.value = 0.0;
        }
        _clipPlane.constant = -plane.y + 0.015;
        renderer.autoClear = true;
        if (shadowMap) {
          shadowMap.autoUpdate = false;
          shadowMap.needsUpdate = false;
        }
        renderer.setRenderTarget(plane.rt);
        renderer.clear(true, true, true);
        renderer.render(scene, vCam);
        rendered = true;
      } catch (err) {
        console.error('[HKPlanarReflector] reflection pass error:', err);
      } finally {
        _clipPlane.constant = 1e6;
        renderer.autoClear = prevAutoClear;
        if (shadowMap) {
          shadowMap.autoUpdate = prevShadowAuto;
          shadowMap.needsUpdate = prevShadowNeeds;
        }
        try { renderer.setRenderTarget(prevRT); } catch (_e) {}
      }

      if (rendered) {
        plane.ready = true;
        plane.lastFrame = _frame;
        if (isStreet && wu) {
          _syncStreetUniforms(wu, plane, { ready: true, map: plane.rt.texture, matrix: plane.matrix });
        }
      } else {
        plane.ready = false;
        if (isStreet && wu) {
          _syncStreetUniforms(wu, plane, { ready: false, map: _dummyTex });
        }
      }
    }
    return null;
  }

  function getPlane(id) {
    return _planes.get(id) || null;
  }

  function isReady(id) {
    const plane = _planes.get(id);
    return !!(plane && plane.ready);
  }

  function dispose() {
    for (const plane of _planes.values()) {
      if (plane.rt) {
        try { plane.rt.dispose(); } catch (_e) {}
      }
    }
    _planes.clear();
    if (_clipPlane) {
      // Keep the single global clipping plane array length invariant (1) for the renderer lifetime.
      _clipPlane.constant = 1e6;
      if (_renderer) {
        try { _renderer.clippingPlanes = [_clipPlane]; } catch (_e) {}
      }
    }
    if (_dummyTex) {
      try { _dummyTex.dispose(); } catch (_e) {}
    }
    _dummyTex = null;
    _clipPlane = null;
    _bias = null;
    _forward = null;
    _workMatrix = null;
    _vCam = null;
    _vCamIsOrtho = false;
    _renderer = null;
    _scene = null;
    _initialized = false;
    _lastLightSyncFrame = -1;
  }

  const api = {
    REFLECT_LAYER,
    TIER_PRESETS,
    init,
    registerPlane,
    tagReflectable,
    renderScheduled,
    getPlane,
    isReady,
    dispose,
  };
  window.HKPlanarReflector = api;
  if (window.HKRuntime) window.HKRuntime.planarReflector = api;
})();
