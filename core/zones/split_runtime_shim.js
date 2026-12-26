/**
 * core/zones/split_runtime_shim.js — Zone Layer: Pure Global Overview Split Shim
 * =============================================================================
 * Rewritten for the clean 5-layer static overview kernel (loaded in split exports
 * AFTER target zones, BEFORE wildlife_engine / render_loop):
 *   - NO first-person controller, NO pointer lock, NO dynamic rigid-body physics
 *   - Sets active zone bounds + __HIKARI_SPLIT_TARGET_ZONE
 *   - Flushes post-core zone hooks and triggers HKColliderRegistry.syncScene(scene)
 *   - Frames HKOverviewCamera on the target zone default camera
 *   - Connects the [B] collider wireframe visualizer (HKColliderRegistry)
 *   - Provides lightweight material fallbacks (__EP / __WP2 / __sculptedRock2 / trainG)
 *     referenced by optional onPostCoreReady hooks of zones 03/04 when zone 06 is absent.
 */
(function initHKSplitOverviewShim() {
  'use strict';

  const TT = (typeof T !== 'undefined') ? T : (window.THREE || (window.DioramaThree && window.DioramaThree.THREE));
  if (!TT) return;

  window.HIKARI_SPLIT_MODE = true;

  const def = (name, val) => {
    if (typeof window[name] === 'undefined') window[name] = val;
  };
  const defLazy = (name, factory) => {
    if (typeof window[name] === 'undefined') window[name] = factory();
  };

  // ---- Zone material fallbacks (used only when source zone 06 is not loaded) ----
  defLazy('__EP', () => ({
    plaster: toon(0xe8e0cb, { paint: 'stucco' }), plasterDmg: toon(0xcfc5ad, { paint: 'stucco' }),
    cedar: toon(0x96704b, { paint: 'wood' }), cedarDark: toon(0x63452b, { paint: 'wood' }), cedarLite: toon(0xb48e66, { paint: 'wood' }),
    tinGreen: toon(0x749483, { paint: 'roof' }), tinDark: toon(0x557062, { paint: 'roof' }), tinRust: toon(0x8f5236, { paint: 'rust', noSnow: true }),
    brickRed: toon(0x9e5340, { paint: 'stone' }), brickDark: toon(0x753b2c, { paint: 'stone' }),
    dirtYard: toon(0xc5ad82, { paint: 'earth' }), dirtEdge: toon(0xa68e66, { paint: 'earth' }),
    clover: toon(0x6e944d, { paint: 'moss' }), ginkgo: toon(0xd8bf48, { paint: 'foliage' }),
    chalkboard: toon(0x234737, { paint: 'wood' }), tileWhite: toon(0xcfd3cb, { paint: 'tile' }),
    fenceWire: toon(0x5a6362, { paint: 'metal', noSnow: true }),
    flowerW: toon(0xf8f3e2), flowerY: toon(0xf0c94d), flowerP: toon(0xe496a8),
    tireRed: toon(0xa64e44, { paint: 'metal' }), tireYel: toon(0xc69d46, { paint: 'metal' }), tireBlu: toon(0x4d738a, { paint: 'metal' }),
  }));
  defLazy('__WP2', () => ({
    ironDark: toon(0x3a4042, { paint: 'metal', noSnow: true }), vine: toon(0x4f7840, { paint: 'foliage' }),
    stone: toon(0x969388, { paint: 'stone' }), stoneLight: toon(0xb2afa4, { paint: 'cement' }), stoneMoss: toon(0x748662, { paint: 'stone' }), rockDark: toon(0x61605a, { paint: 'stone' }),
    woodAged: toon(0x88694c, { paint: 'wood' }), woodDark: toon(0x573f2c, { paint: 'wood' }), woodLight: toon(0xae8d6a, { paint: 'wood' }),
    ropeStraw: toon(0xc8b27c, { paint: 'wood' }), rustMetal: toon(0x884e35, { paint: 'rust' }),
    strata: toon(0xffffff, { paint: 'soil', vertices: true, noSnow: true }),
    terrain: new TT.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp, side: TT.DoubleSide }),
  }));
  defLazy('__westKit', () => ({
    WP: window.__WP2,
    sculptedRock: function (parent, x, y, z, sx, sy, sz, seed, mat, rotY = 0, addInk = false) {
      const geo = new TT.IcosahedronGeometry(0.5, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const n = 0.85 + 0.25 * Math.sin(vx * 5.2 + seed) * Math.cos(vy * 4.7 - seed * 0.7) + 0.10 * Math.sin(vz * 7.1 + seed * 1.3);
        pos.setXYZ(i, vx * sx * n, vy * sy * n, vz * sz * n);
      }
      geo.computeVertexNormals();
      const m = mesh(geo, mat, parent, true, true);
      m.position.set(x, y, z); m.rotation.y = rotY;
      if (addInk) outline(m, lineInk, 34);
      return m;
    },
    westCoreMat: toon(0x5c7c48, { paint: 'foliage' }),
    westLeafMat: toon(0x688f4c, { paint: 'foliage' }),
    pineGreen: [0x2e533e, 0x386447, 0x457550].map((c) => new TT.Color(c)),
    bushGreen: [0x4c7c46, 0x62944c, 0x7aa857].map((c) => new TT.Color(c)),
    susukiBladeCol: new TT.Color(0x90a45a),
    susukiPlumeCol: new TT.Color(0xe6d9b8),
    flowerCols: [0xf6efd4, 0xf2c95c, 0xe394a6].map((c) => new TT.Color(c)),
    unitIco: new TT.IcosahedronGeometry(1, 1),
  }));
  defLazy('__sculptedRock2', () => window.__westKit.sculptedRock);

  // Virtual anchor for the viaduct train when zone 03 is not loaded alongside zone 06.
  defLazy('trainG', () => {
    const g = new TT.Group();
    g.name = '昭和悬空旧电车(虚拟锚点)';
    g.position.set(16.90, 6.46, 1.45);
    g.rotation.set(0.22, -0.07, -0.04);
    g.updateMatrixWorld(true);
    return g;
  });

  // Wrap animators so missing neighbouring-zone global callbacks never break a split preview.
  if (typeof animators !== 'undefined' && Array.isArray(animators) && !animators.__splitWrapped) {
    const rawPush = animators.push.bind(animators);
    animators.push = function (...fns) {
      return rawPush(...fns.map((fn) => (t) => { try { fn(t); } catch (_e) {} }));
    };
    animators.__splitWrapped = true;
  }

  function _resolveContext() {
    const ctx = window.WORLD_CONTEXT || window.HIKARI_WORLD_MANIFEST || {};
    const cfg = window.HIKARI_SPLIT_CONFIG || {};
    const zones = Array.isArray(ctx.zones) ? ctx.zones : [];
    let targetZoneId = cfg.targetZoneId || ctx.targetZoneId || window.__HIKARI_BUILDING_ZONE || null;
    if (!targetZoneId && Array.isArray(ctx.activeZoneIds) && ctx.activeZoneIds.length) targetZoneId = ctx.activeZoneIds[0];
    if (!targetZoneId && zones.length) targetZoneId = zones[0].id;
    return { ctx, cfg, zones, targetZoneId };
  }

  function _computeBounds(zones, targetZoneId) {
    const z = zones.find((it) => it && it.id === targetZoneId);
    if (z && z.bounds) {
      const x = Array.isArray(z.bounds.x) ? z.bounds.x : [z.bounds.x0, z.bounds.x1];
      const zz = Array.isArray(z.bounds.z) ? z.bounds.z : [z.bounds.z0, z.bounds.z1];
      return { x0: Number(x[0]), x1: Number(x[1]), z0: Number(zz[0]), z1: Number(zz[1]), streetY: Number.isFinite(z.bounds.streetY) ? z.bounds.streetY : 0.055 };
    }
    return { x0: -7.25, x1: 7.25, z0: -7.25, z1: 7.25, streetY: 0.055 };
  }

  function _initOverlayContext() {
    // Debug ghost bounds overlay is intentionally omitted in the clean static overview.
    window.__splitOverlayReady = true;
  }

  function finalizeSplitIsolation(opts) {
    const o = opts || {};
    const { zones, targetZoneId } = _resolveContext();
    const b = _computeBounds(zones, targetZoneId);
    window.__HIKARI_SPLIT_TARGET_ZONE = targetZoneId || window.__HIKARI_SPLIT_TARGET_ZONE || null;
    window.__HIKARI_SPLIT_ACTIVE_BOUNDS = { x0: b.x0, x1: b.x1, z0: b.z0, z1: b.z1 };
    if (targetZoneId) window.HIKARI_SINGLE_ZONE = targetZoneId;

    // Frame the overview camera on the target zone's default camera.
    if (window.HKOverviewCamera) {
      if (targetZoneId && typeof window.HKOverviewCamera.frameZone === 'function') {
        if (!window.HKOverviewCamera.frameZone(targetZoneId, { duration: 0.001 })) {
          window.HKOverviewCamera.frameBounds({ x: [b.x0, b.x1], z: [b.z0, b.z1], streetY: b.streetY }, { duration: 0.001 });
        }
      } else if (typeof window.HKOverviewCamera.frameBounds === 'function') {
        window.HKOverviewCamera.frameBounds({ x: [b.x0, b.x1], z: [b.z0, b.z1], streetY: b.streetY }, { duration: 0.001 });
      }
    }

    // Unified static collider registry + [B] visualizer wiring.
    if (window.HKColliderRegistry) {
      if (typeof window.HKColliderRegistry.syncScene === 'function') window.HKColliderRegistry.syncScene((typeof scene !== 'undefined') ? scene : null);
      if (typeof window.HKColliderRegistry.syncLayers === 'function') window.HKColliderRegistry.syncLayers();
      if (typeof window.HKColliderRegistry.setVisible === 'function' && o.showColliders === true) window.HKColliderRegistry.setVisible(true);
    }
    _initOverlayContext();
    return true;
  }

  // Public hooks (compat names retained for split tests / host scripts)
  window.__flushSplitFoliage = function () {};
  window.__initSplitWorldContextOverlay = _initOverlayContext;
  window.__finalizeSplitIsolation = finalizeSplitIsolation;

  // Flush post-core zone hooks now so their geometry/props are part of the collider snapshot,
  // then trigger colliderRegistry.syncScene(scene) + frame the target zone.
  if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === 'function') {
    try { window.HikarizakaZoneAPI._flushPostCoreHooks(); } catch (_e) {}
  }
  if (typeof window.__syncLateZoneProps === 'function') { try { window.__syncLateZoneProps(); } catch (_e) {} }
  finalizeSplitIsolation({ skipColliderVis: true });
})();
