/**
 * core/engine/planar_reflector.js — HKPlanarReflector
 * =============================================================================
 * Real planar reflection for the wet street + water surfaces: mirrors the active
 * orthographic (or perspective) camera across the horizontal plane y = planeY
 * into a persistent low-cost WebGL2 render target, tags only a curated
 * reflectable layer (REFLECT_LAYER = 2) so reflections stay cheap and keep
 * working with the fixed GPU light pool, and exposes the scene-projected
 * reflection matrix plus texture to `HKWeatherUniforms`:
 *   - 'street' role -> uStreetRefl* (wet road, skipped when dry)
 *   - 'water'  role -> uWaterRefl* (river/pond, registered automatically by
 *     HKWaterSystem; height can be updated live via updatePlane('water', {y})).
 *
 * Dual-plane policy:
 *   - Sunny (streetDry): street pass is skipped, only the water plane renders.
 *   - Rain (street + water): when the camera moves/zooms/first-frames, BOTH
 *     planes are rendered in the same frame (zero 1-frame lag on either). When
 *     stationary each plane throttles independently by its own interval.
 *   - Water target uses a lighter budget (medium 384x216 / high 512x288).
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
  // Intel UHD 630 safe budgets: generateMipmaps=false eliminates the 220ms D3D11 GPU flush stall!
  // Low disables planar RT (30+ FPS); Medium/High round-robin at most 1 plane every 3-4 frames.
  const TIER_PRESETS = {
    low: { enabled: false, width: 256, height: 144, interval: 6, maxLod: 0 },
    medium: { enabled: true, width: 448, height: 252, interval: 6, maxLod: 0 },
    high: { enabled: true, width: 640, height: 360, interval: 4, maxLod: 0 },
  };
  // Water reflection runs alongside the wet street; lighter targets keep Intel UHD 630 smooth.
  const WATER_TIER_PRESETS = {
    low: { enabled: false, width: 256, height: 144, interval: 6, maxLod: 0 },
    medium: { enabled: true, width: 384, height: 216, interval: 6, maxLod: 0 },
    high: { enabled: true, width: 512, height: 288, interval: 4, maxLod: 0 },
  };
  let _rrCursor = 0;
  let _lastAnyPassFrame = -9999;

  const _planes = new Map();
  const _planeList = [];
  // Full-world medium tier at wide zoom: keep a soft wet-road reflection alive with a
  // lightweight 320x180 target every 5 frames instead of skipping the pass entirely.
  const FULL_WORLD_MEDIUM_WIDE = { enabled: true, width: 320, height: 180, interval: 5, maxLod: 0 };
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
  // [Water Frustum Gate] Water meshes are static, so cache their padded world AABBs and only
  // recompute when HKWaterSystem's mesh list identity or length changes (zero per-frame GC).
  let _waterFrustum = null;
  let _waterProjMat = null;
  let _waterBox = null;
  let _waterBoxes = [];
  let _waterBoxListRef = null;
  let _waterBoxLen = -1;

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
    // [P0 Speed Fix] NEVER set renderer.clippingPlanes globally (forces all 120+ scene materials to
    // recompile with NUM_CLIPPING_PLANES=1, causing 30-55s D3D11 FXC freeze!). Clip via uReflClipY instead.
    if (!_clipPlane) _clipPlane = new T.Plane(new T.Vector3(0, 1, 0), 1e6);
    _clipPlane.constant = 1e6;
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
      if (wu.uWaterReflMap) wu.uWaterReflMap.value = _dummyTex;
      if (wu.uWaterReflReady) wu.uWaterReflReady.value = 0.0;
      if (wu.uReflectDebug) wu.uReflectDebug.value = _reflectMode === 'only' ? 1.0 : 0.0;
    }
    return true;
  }

  function _syncPlaneHeightUniform(plane) {
    const wu = window.HKWeatherUniforms || null;
    if (!wu || !plane) return;
    if (plane.role === 'street') {
      if (wu.uStreetReflY && wu.uStreetReflY.value != null) wu.uStreetReflY.value = plane.y;
    } else if (plane.role === 'water') {
      if (wu.uWaterReflY && wu.uWaterReflY.value != null) wu.uWaterReflY.value = plane.y;
    }
  }

  function _setPlaneY(plane, yRaw) {
    if (!plane) return false;
    const y = Number(yRaw);
    if (!Number.isFinite(y)) {
      _syncPlaneHeightUniform(plane);
      return false;
    }
    if (plane.y === y) {
      _syncPlaneHeightUniform(plane);
      return false;
    }
    plane.y = y;
    // Mirror plane moved: the previous reflection image is mirrored across a stale plane.
    plane.ready = false;
    plane.lastFrame = -9999;
    plane.lastCamSig = '';
    _syncPlaneHeightUniform(plane);
    return true;
  }

  function updatePlane(id, opts) {
    const plane = _planes.get(String(id));
    if (!plane) return null;
    if (opts) {
      if (opts.y != null) _setPlaneY(plane, opts.y);
      if (opts.role != null) plane.role = String(opts.role);
    }
    _syncPlaneHeightUniform(plane);
    return plane;
  }

  function registerPlane(id, opts) {
    if (!id) return null;
    const opt = opts || {};
    const T = _getThree();
    const yRaw = Number(opt.y);
    const y = Number.isFinite(yRaw) ? yRaw : DEFAULT_PLANE_Y;
    const role = opt.role ? String(opt.role) : '';
    const prev = _planes.get(String(id));
    if (prev) {
      // Idempotent re-registration (render loop + water system): keep the live RT and only sync height.
      if (prev.role === role) {
        _setPlaneY(prev, y);
        return prev;
      }
      if (prev.rt) {
        try { prev.rt.dispose(); } catch (_e) {}
      }
    }
    const plane = {
      id: String(id),
      y,
      role,
      ready: false,
      lastFrame: -9999,
      lastCamSig: '',
      rt: null,
      tier: '',
      width: 0,
      height: 0,
      interval: 2,
      maxLod: 5,
      matrix: (T && T.Matrix4) ? new T.Matrix4() : null,
    };
    _planes.set(plane.id, plane);
    if (prev) {
      const idx = _planeList.indexOf(prev);
      if (idx >= 0) _planeList[idx] = plane;
      else _planeList.push(plane);
    } else {
      _planeList.push(plane);
    }
    _syncPlaneHeightUniform(plane);
    return plane;
  }

  function setPlaneY(id, y) {
    return updatePlane(id, { y: y }) ? true : false;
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

  // Water-side volumes from the live HKWaterSystem meshes: geometry whose AABB overlaps a water
  // sheet (expanded to dock/bridge/bank reach) gets relaxed curation thresholds so half-sunk trams,
  // wooden docks, broken bridge legs, piles and bank-side woodwork are all reflected.
  function _collectWaterVolumes(T) {
    const out = [];
    try {
      const ws = window.HKWaterSystem || null;
      const list = (ws && typeof ws.getWaterMeshes === 'function') ? ws.getWaterMeshes() : null;
      if (list && list.length) {
        for (let i = 0; i < list.length; i++) {
          const wm = list[i];
          if (!wm) continue;
          const b = new T.Box3();
          try { b.setFromObject(wm); } catch (_e) { continue; }
          if (!Number.isFinite(b.min.x) || !Number.isFinite(b.max.x)
              || !Number.isFinite(b.min.y) || !Number.isFinite(b.max.y)
              || !Number.isFinite(b.min.z) || !Number.isFinite(b.max.z)) continue;
          b.min.x -= 2.2; b.max.x += 2.2;
          b.min.z -= 2.2; b.max.z += 2.2;
          b.min.y -= 1.0; b.max.y += 3.0;
          out.push(b);
        }
      }
    } catch (_e) {}
    return out;
  }

  // [Water Frustum Gate] Cached padded water AABBs. Returns [] when no water data exists;
  // callers treat an empty list as "cannot prove water is off-screen" and keep rendering.
  function _refreshWaterBoxes(T) {
    let list = null;
    try {
      const ws = window.HKWaterSystem || null;
      list = (ws && typeof ws.getWaterMeshes === 'function') ? ws.getWaterMeshes() : null;
    } catch (err) {
      console.warn('[HKPlanarReflector] water mesh list probe warning:', err);
      return [];
    }
    const len = (list && list.length) ? list.length : 0;
    if (list === _waterBoxListRef && len === _waterBoxLen) return _waterBoxes;
    _waterBoxListRef = list || null;
    _waterBoxLen = len;
    const boxes = [];
    for (let i = 0; i < len; i++) {
      const wm = list[i];
      if (!wm) continue;
      try {
        if (typeof wm.updateMatrixWorld === 'function') wm.updateMatrixWorld(true);
        const b = new T.Box3();
        b.setFromObject(wm);
        if (!Number.isFinite(b.min.x) || !Number.isFinite(b.max.x)
            || !Number.isFinite(b.min.y) || !Number.isFinite(b.max.y)
            || !Number.isFinite(b.min.z) || !Number.isFinite(b.max.z)) continue;
        // Safe margins so water entering the viewport at its edge never pops a frame late.
        b.min.x -= 4.0; b.max.x += 4.0;
        b.min.y -= 2.0; b.max.y += 2.0;
        b.min.z -= 4.0; b.max.z += 4.0;
        boxes.push(b);
      } catch (err) {
        console.warn('[HKPlanarReflector] water mesh bounds skipped:', err);
      }
    }
    _waterBoxes = boxes;
    return boxes;
  }

  function _isAnyWaterInView(T, camera) {
    const boxes = _refreshWaterBoxes(T);
    // Safe default: missing/empty water metadata must never suppress the water reflection pass.
    if (!boxes.length) return true;
    if (!camera || !camera.projectionMatrix || !camera.matrixWorldInverse) return true;
    if (!_waterFrustum) _waterFrustum = new T.Frustum();
    if (!_waterProjMat) _waterProjMat = new T.Matrix4();
    if (!_waterBox) _waterBox = new T.Box3();
    _waterProjMat.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    _waterFrustum.setFromProjectionMatrix(_waterProjMat);
    for (let i = 0; i < boxes.length; i++) {
      _waterBox.copy(boxes[i]);
      if (_waterFrustum.intersectsBox(_waterBox)) return true;
    }
    return false;
  }

  // 真实水面高度（用于 role:'water' 反射层过滤完全位于水下的地形/河床子网格）
  function _getTagWaterY(role) {
    try {
      let hasWaterPlane = false;
      for (let i = 0; i < _planeList.length; i++) {
        const p = _planeList[i];
        if (p && p.role === 'water') { hasWaterPlane = true; break; }
      }
      if (role && role !== 'water') return null;
      if (!role && !hasWaterPlane) return null;
      for (let i = 0; i < _planeList.length; i++) {
        const p = _planeList[i];
        if (p && p.role === 'water' && Number.isFinite(Number(p.y))) return Number(p.y);
      }
      const wu = window.HKWeatherUniforms || null;
      if (wu && wu.uWaterReflY && Number.isFinite(Number(wu.uWaterReflY.value))) return Number(wu.uWaterReflY.value);
      if (typeof window.__hkRiverWaterY === 'number' && Number.isFinite(window.__hkRiverWaterY)) return window.__hkRiverWaterY;
    } catch (_e) {}
    return null;
  }

  function tagReflectable(scene, role) {
    const sc = scene || _scene;
    const T = _getThree();
    if (!sc || typeof sc.traverse !== 'function' || !T) return 0;
    try { sc.updateMatrixWorld(true); } catch (_e) {}
    const box = new T.Box3();
    const size = new T.Vector3();
    const waterVolumes = _collectWaterVolumes(T);
    const tagWaterY = _getTagWaterY(role);
    const isStreetRole = role === 'street';
    const STREET_UNDERGROUND_Y = -0.02;
    const STREET_TINY_EMISSIVE_MAX = 0.55;
    let tagged = 0;
    // Shared material scan: additive/translucent sheets never enter the reflection layer,
    // while emissive lamp lenses, sign faces and neon strips are recognised even at intensity 0.
    const scanMaterial = (rawMat) => {
      const flags = { skip: false, hasEmissive: false, hasCanopyPaint: false, hasPaint: false };
      if (!rawMat) return flags;
      const mats = Array.isArray(rawMat) ? rawMat : [rawMat];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m) continue;
        const op = (m.opacity != null && Number.isFinite(Number(m.opacity))) ? Number(m.opacity) : 1.0;
        if (m.blending === T.AdditiveBlending) { flags.skip = true; break; }
        if (m.transparent && op < 0.35) { flags.skip = true; break; }
        // MeshToonMaterial default emissiveIntensity=1 with black emissive must not look emissive.
        const em = m.emissive;
        const emBright = em
          ? Math.abs(Number(em.r) || 0) + Math.abs(Number(em.g) || 0) + Math.abs(Number(em.b) || 0)
          : 0;
        const ei = Number(m.emissiveIntensity);
        if (Number.isFinite(ei) && ei >= 0.35 && emBright > 0.05) flags.hasEmissive = true;
        // Dynamic lamp covers (build-time emissive colour, intensity driven per frame) still tag.
        if (emBright > 0.08) flags.hasEmissive = true;
        const paint = (m.userData && m.userData.__toonOpts && m.userData.__toonOpts.paint)
          || (m.userData && m.userData.paint);
        if (paint) flags.hasPaint = true;
        if (paint === 'canopy' || paint === 'leaf') flags.hasCanopyPaint = true;
      }
      return flags;
    };
    const getMaxDim = () => {
      try {
        box.getSize(size);
        return Math.max(Math.abs(size.x), Math.abs(size.y), Math.abs(size.z));
      } catch (_e) {
        return NaN;
      }
    };
    // Reflection curation: wildlife actors and any node explicitly opted out (on itself or an
    // ancestor) never enter the planar mirror.
    const isExcludedTree = (node) => {
      let cur = node;
      while (cur) {
        if (cur.name === 'HikariWildlifeV3Root') return true;
        if (cur.userData && cur.userData.ignoreReflection) return true;
        if (cur === sc) break;
        cur = cur.parent;
      }
      return false;
    };
    sc.traverse((obj) => {
      if (!obj) return;
      const ud = obj.userData || {};
      // Skip wildlife subtrees, LOD detail/outline helpers and eroding ground flora before any
      // further tagging (they add hundreds of sub-pixel draw calls to the 512px mirror).
      if (ud.__hkLodTier === 'detail' || ud.__hkLodTier === 'outline'
          || ud.__hkOutlineLine || ud.propSource === 'foliage_erosion/groundFlora'
          || isExcludedTree(obj)) {
        return;
      }
      if (obj.isLight) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
        return;
      }
      if (ud.isSkyBackdrop) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
        return;
      }
      if (!obj.isMesh || obj.isSprite || obj.isPoints || obj.isLine) return;
      if (obj.visible === false) return;
      // [Street Reflection Clean-up] role:'street' must never mirror anything under the road:
      // riverbed plants / underwater lights / sub-surface meshes would otherwise bleed through
      // as blurry coloured smudges on the 512² wet-road reflection.
      let streetBoxReady = false;
      if (isStreetRole) {
        try {
          box.setFromObject(obj);
          if (Number.isFinite(box.max.y)) {
            streetBoxReady = true;
            if (box.max.y <= STREET_UNDERGROUND_Y) return;
          }
        } catch (_e) {}
      }
      // [Water Reflection Clean-up] role:'water' 时过滤完全沉在水面以下的地形/河床子网格，
      // 防止水下背面遮挡天空/岸景倒影；仅保留跨过水线或高于水面的网格。
      if (tagWaterY != null) {
        try {
          box.setFromObject(obj);
          if (Number.isFinite(box.max.y) && box.max.y <= tagWaterY - 0.012) return;
        } catch (_e) {}
      }
      // Explicit opt-in from a prop/group (and its descendants): half-sunk trams, docks, bridges...
      if (ud.hkReflectAlways || ud.hkReflect) {
        if (isStreetRole) {
          const earlyFlags = scanMaterial(obj.material);
          if (earlyFlags.hasEmissive) {
            try {
              if (!streetBoxReady) box.setFromObject(obj);
              const maxDim = getMaxDim();
              if (Number.isFinite(maxDim) && maxDim < STREET_TINY_EMISSIVE_MAX) return;
            } catch (_e) {}
          }
        }
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
        return;
      }
      if (ud.__hkWater || ud.isWeatherFx || ud.hkVolumetricZone || ud.hkCanopyShaft
          || ud.__hkHitProxy || ud.ignoreReflection) {
        return;
      }
      const flags = scanMaterial(obj.material);
      if (flags.skip) return;
      const hasEmissive = flags.hasEmissive;
      const hasCanopyPaint = flags.hasCanopyPaint;
      const hasPaint = flags.hasPaint;
      // [Street Reflection Clean-up] Tiny isolated emissive lamp dots / warning LEDs are
      // sub-pixel on the low-res road mirror and read as floating cyan/yellow dirty blobs.
      // Their road glints are handled by the anisotropic puddle-streak specular in engine_core.js.
      if (isStreetRole && hasEmissive) {
        try {
          if (!streetBoxReady) box.setFromObject(obj);
          const maxDim = getMaxDim();
          if (Number.isFinite(maxDim) && maxDim < STREET_TINY_EMISSIVE_MAX) return;
        } catch (_e) {}
      }
      let largeEnough = false;
      if (hasEmissive) {
        // 真实发光体（交通灯芯 / 贩卖机灯箱 / 路灯罩 / 商店招牌灯）无条件进入倒影层（只跳过 AdditiveBlending 大光晕片）
        try {
          box.setFromObject(obj);
          if (Number.isFinite(box.max.y) && box.max.y <= -2.4) return;
        } catch (_e) {}
        largeEnough = true;
      } else {
        try {
          box.setFromObject(obj);
          if (!Number.isFinite(box.max.y)) return;
          // Skip underground/sub-surface geometry so reflection pass stays ultra-clean without global clip planes
          if (box.max.y <= -2.4) return;
          if (!hasCanopyPaint) {
            box.getSize(size);
            const dims = [Math.abs(size.x), Math.abs(size.y), Math.abs(size.z)].sort((a, b) => b - a);
            // Aggressive reflection layer curation: major architecture/cars/bridges/trees/signs only (~75% fewer reflection draw calls)
            largeEnough = dims[0] >= 0.85 && dims[1] >= 0.40 && size.y >= 0.20;
            if (!largeEnough && hasPaint && waterVolumes.length) {
              for (let wi = 0; wi < waterVolumes.length; wi++) {
                const wb = waterVolumes[wi];
                if (box.max.x >= wb.min.x && box.min.x <= wb.max.x
                    && box.max.z >= wb.min.z && box.min.z <= wb.max.z
                    && box.max.y >= wb.min.y && box.min.y <= wb.max.y) {
                  // Water-side structure: planks/decks, piles/posts/trunks, long rails & beams.
                  largeEnough = (dims[1] >= 0.28 && size.y >= 0.045)
                    || (dims[0] >= 0.55 && size.y >= 0.28)
                    || (dims[0] >= 1.1 && dims[1] >= 0.045);
                  break;
                }
              }
            }
          }
        } catch (_e) {}
      }
      if (largeEnough || hasEmissive || hasCanopyPaint) {
        obj.layers.enable(REFLECT_LAYER);
        tagged++;
      }
    });
    return tagged;
  }

  function _ensureTarget(plane, tier, cfgOverride) {
    const T = _getThree();
    const cfg = cfgOverride || TIER_PRESETS[tier] || TIER_PRESETS.medium;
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
      minFilter: T.LinearFilter,
      magFilter: T.LinearFilter,
      format: T.RGBAFormat,
      type: T.UnsignedByteType,
      generateMipmaps: false,
      depthBuffer: true,
      stencilBuffer: false,
      samples: 0,
    });
    rt.texture.generateMipmaps = false;
    rt.texture.minFilter = T.LinearFilter;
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

  function _syncPlaneUniforms(wu, plane, state) {
    if (!wu) return;
    if (plane.role === 'street') {
      if (wu.uStreetReflMap) wu.uStreetReflMap.value = state.map || _dummyTex;
      if (wu.uStreetReflReady) wu.uStreetReflReady.value = state.ready ? 1.0 : 0.0;
      if (wu.uStreetReflMaxLod) wu.uStreetReflMaxLod.value = plane.maxLod;
      if (wu.uStreetReflY) wu.uStreetReflY.value = plane.y;
      if (wu.uStreetReflMatrix && state.matrix) wu.uStreetReflMatrix.value.copy(state.matrix);
    } else if (plane.role === 'water') {
      if (wu.uWaterReflMap) wu.uWaterReflMap.value = state.map || _dummyTex;
      if (wu.uWaterReflReady) wu.uWaterReflReady.value = state.ready ? 1.0 : 0.0;
      if (wu.uWaterReflMaxLod) wu.uWaterReflMaxLod.value = plane.maxLod;
      if (wu.uWaterReflY) wu.uWaterReflY.value = plane.y;
      if (wu.uWaterReflMatrix && state.matrix) wu.uWaterReflMatrix.value.copy(state.matrix);
    }
  }

  function _renderPlaneNow(T, renderer, scene, camera, controls, plane, wu, camSig) {
    let rendered = false;
    const prevRT = (typeof renderer.getRenderTarget === 'function') ? renderer.getRenderTarget() : null;
    const prevAutoClear = renderer.autoClear;
    const shadowMap = renderer.shadowMap || null;
    const prevShadowAuto = shadowMap ? shadowMap.autoUpdate : false;
    const prevShadowNeeds = shadowMap ? shadowMap.needsUpdate : false;
    let vCam = null;
    try {
      vCam = _configureVirtualCamera(T, camera, controls, plane.y);
      _workMatrix.multiplyMatrices(_bias, vCam.projectionMatrix).multiply(vCam.matrixWorldInverse);
      plane.matrix = plane.matrix || new T.Matrix4();
      plane.matrix.copy(_workMatrix);

      // No sampler feedback loop: bind dummy while rendering into this plane's RT.
      if (wu) {
        if (plane.role === 'street') {
          if (wu.uStreetReflMap) wu.uStreetReflMap.value = _dummyTex;
          if (wu.uStreetReflReady) wu.uStreetReflReady.value = 0.0;
        } else if (plane.role === 'water') {
          if (wu.uWaterReflMap) wu.uWaterReflMap.value = _dummyTex;
          if (wu.uWaterReflReady) wu.uWaterReflReady.value = 0.0;
        }
      }
      if (wu && wu.uReflClipY) wu.uReflClipY.value = plane.y + 0.012;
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
      if (wu && wu.uReflClipY) wu.uReflClipY.value = -9999.0;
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
      plane.lastCamSig = camSig;
      _lastAnyPassFrame = _frame;
      _syncPlaneUniforms(wu, plane, { ready: true, map: plane.rt.texture, matrix: plane.matrix });
    } else {
      plane.ready = false;
      _syncPlaneUniforms(wu, plane, { ready: false, map: _dummyTex });
    }
    return rendered;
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

    if (_lastLightSyncFrame < 0 || _frame - _lastLightSyncFrame >= 45) {
      _tagLights(scene);
      _lastLightSyncFrame = _frame;
    }

    const tier = _getTier();
    const cfg = TIER_PRESETS[tier] || TIER_PRESETS.medium;
    const waterCfg = WATER_TIER_PRESETS[tier] || WATER_TIER_PRESETS.medium;
    const isFullWorld = !window.__HIKARI_SPLIT_TARGET_ZONE;
    const wideDowngrade = isFullWorld && tier === 'medium' && (Number(camera.zoom) || 1) < 1.12;
    const activeCfg = wideDowngrade ? FULL_WORLD_MEDIUM_WIDE : cfg;
    const effectiveInterval = (isFullWorld && !wideDowngrade) ? Math.max(5, activeCfg.interval + 2) : activeCfg.interval;
    const skipAll = _reflectMode === 'off' || ((!activeCfg.enabled) && !forceOnly);
    const streetDry = _readWetness() < 0.015 && !forceOnly;

    const planeList = _planeList;
    // Compute lightweight camera signature so stationary cameras refresh reflections smoothly at 2x interval
    // while moving cameras stay responsive at full tier cadence.
    const ct = controls && controls.target;
    const camSig = `${camera.position.x.toFixed(2)},${camera.position.y.toFixed(2)},${camera.position.z.toFixed(2)},${(Number(camera.zoom) || 1).toFixed(2)},${ct ? ct.x.toFixed(2) + ',' + ct.y.toFixed(2) + ',' + ct.z.toFixed(2) : ''}`;
    // Defer reflection RT compilation by 2 frames so Frame 1 paints the main scene immediately.
    const coldDefer = _frame <= 2 && !forceOnly;
    const duePlanes = [];
    let hasUrgent = false;
    let waterInView = null;
    for (let i = 0; i < planeList.length; i++) {
      const plane = planeList[i];
      const isStreet = plane.role === 'street';
      const isWater = plane.role === 'water';
      const pCfg = isWater ? waterCfg : activeCfg;
      if (skipAll || (isStreet && streetDry) || (isWater && !pCfg.enabled && !forceOnly)) {
        plane.ready = false;
        _syncPlaneUniforms(wu, plane, { ready: false, map: _dummyTex });
        continue;
      }
      // [Water Frustum Gate] Skip the water reflection pass entirely (0 DC, zero lag) while no
      // water mesh is inside the camera frustum; the first frame water enters view re-renders
      // immediately because plane.ready was cleared (urgent same-frame pass).
      if (isWater && !forceOnly) {
        if (waterInView === null) waterInView = _isAnyWaterInView(T, camera);
        if (!waterInView) {
          plane.ready = false;
          _syncPlaneUniforms(wu, plane, { ready: false, map: _dummyTex });
          continue;
        }
      }
      if (coldDefer) {
        _syncPlaneUniforms(wu, plane, { ready: false, map: _dummyTex });
        continue;
      }
      if (!(Number(camera.position.y) > plane.y + 0.05)) {
        plane.ready = false;
        _syncPlaneUniforms(wu, plane, { ready: false, map: plane.rt ? plane.rt.texture : _dummyTex });
        continue;
      }
      if (!plane.rt || plane.tier !== tier || plane.width !== pCfg.width || plane.height !== pCfg.height) {
        _ensureTarget(plane, tier, pCfg);
      }
      if (!plane.rt) {
        plane.ready = false;
        _syncPlaneUniforms(wu, plane, { ready: false, map: _dummyTex });
        continue;
      }
      // [0-Lag Fix] Whenever the camera moves/orbits/zooms, update reflection ON THIS EXACT FRAME (0-frame lag!).
      // Never defer a reflection pass across camera motion — stale reflection matrices ghost and teleport on water!
      // When stationary, relax to cfg.interval (6 frames med / 4 frames high) to save iGPU budget.
      const camMoved = camSig !== plane.lastCamSig;
      const planeInterval = camMoved ? 1 : Math.max(effectiveInterval, 4);
      plane.interval = planeInterval;
      plane.maxLod = pCfg.maxLod;
      if (!plane.ready || camMoved || (_frame - plane.lastFrame) >= planeInterval) {
        if (!plane.ready || camMoved) hasUrgent = true;
        duePlanes.push(plane);
      } else {
        _syncPlaneUniforms(wu, plane, { ready: true, map: plane.rt.texture });
      }
    }

    if (!duePlanes.length) return null;

    if (!hasUrgent) {
      // Stationary camera: idle spacing + strict 1 reflection pass per frame (round-robin) to protect iGPU pacing.
      const minGlobalGap = tier === 'high' ? 1 : 2;
      if ((_frame - _lastAnyPassFrame) < minGlobalGap) {
        for (let i = 0; i < duePlanes.length; i++) {
          const p = duePlanes[i];
          if (p.ready && p.rt) _syncPlaneUniforms(wu, p, { ready: true, map: p.rt.texture });
        }
        return null;
      }
      const chosen = duePlanes[_rrCursor % duePlanes.length];
      _rrCursor = (_rrCursor + 1) % 1024;
      for (let i = 0; i < duePlanes.length; i++) {
        const p = duePlanes[i];
        if (p !== chosen && p.ready && p.rt) {
          _syncPlaneUniforms(wu, p, { ready: true, map: p.rt.texture });
        }
      }
      _renderPlaneNow(T, renderer, scene, camera, controls, chosen, wu, camSig);
      return null;
    }

    // [0-Lag Dual Plane] Camera moved/zoomed (or first ready frame): render BOTH street and water
    // reflections in the SAME frame so neither plane ever trails by a frame. Water uses the lighter
    // 384x216 (medium) / 512x288 (high) target to keep integrated GPUs smooth.
    for (let i = 0; i < duePlanes.length; i++) {
      _renderPlaneNow(T, renderer, scene, camera, controls, duePlanes[i], wu, camSig);
    }
    _rrCursor = (_rrCursor + duePlanes.length) % 1024;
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
    _planeList.length = 0;
    if (_clipPlane) {
      _clipPlane.constant = 1e6;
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
    _lastAnyPassFrame = -9999;
    _waterFrustum = null;
    _waterProjMat = null;
    _waterBox = null;
    _waterBoxes = [];
    _waterBoxListRef = null;
    _waterBoxLen = -1;
  }

  const api = {
    REFLECT_LAYER,
    TIER_PRESETS,
    WATER_TIER_PRESETS,
    init,
    registerPlane,
    updatePlane,
    setPlaneY,
    tagReflectable,
    renderScheduled,
    getPlane,
    isReady,
    dispose,
  };
  window.HKPlanarReflector = api;
  if (window.HKRuntime) window.HKRuntime.planarReflector = api;
})();
