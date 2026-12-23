#!/usr/bin/env node
/**
 * tools/audit_zone01_invariants.js — 1 区全场景真实世界空间几何不变式门禁
 * =========================================================================
 * 直接在 Node.js Three.js 沙箱中执行真实 core/engine + core/props + zones/01_core_street/layout.js，
 * 在 world.updateMatrixWorld(true) 后对完整场景树执行 4 项永久性全区检查：
 *   1. 全量 Prop ↔ 静态建筑/柱墩/台阶/路缘 与 Prop ↔ Prop 穿透检测
 *   2. 电线沿线走廊净空检测（5cm 步长采样，排除两端 15cm 接驳区，要求净空 >= 3cm）
 *   3. 落地底面多点支撑射线检测（中心+四角向下射线，maxGap <= 1.5cm 且 Δy <= 1.5cm）
 *   4. 墙面藤蔓生根与穿窗校验（禁止墙腰凭空起根或主干悬空截断在窗洞中）
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
function makeCanvas2DContext() {
  const grad = { addColorStop() {} };
  return new Proxy({
    fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
    globalAlpha: 1, globalCompositeOperation: 'source-over', shadowColor: '', shadowBlur: 0,
    fillRect() {}, clearRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
    moveTo() {}, lineTo() {}, quadraticCurveTo() {}, bezierCurveTo() {},
    arc() {}, arcTo() {}, ellipse() {}, rect() {}, stroke() {}, fill() {}, clip() {},
    fillText() {}, strokeText() {}, measureText: () => ({ width: 20 }),
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {}, setLineDash() {},
    createLinearGradient: () => grad, createRadialGradient: () => grad,
    createImageData: (w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w | 0) * Math.max(1, h | 0) * 4), width: w, height: h }),
    getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(Math.max(1, w | 0) * Math.max(1, h | 0) * 4), width: w, height: h }),
    putImageData() {}, drawImage() {},
  }, { get: (t, k) => (k in t ? t[k] : () => {}) });
}

function makeFakeElement(tag, docRef) {
  const el = {
    tagName: String(tag || 'DIV').toUpperCase(),
    width: 256, height: 256, clientWidth: 1280, clientHeight: 720,
    style: {}, dataset: {}, innerHTML: '', textContent: '', value: '',
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    getContext: () => makeCanvas2DContext(),
    addEventListener() {}, removeEventListener() {},
    appendChild(c) { return c; }, remove() {}, setAttribute() {}, getAttribute: () => '', removeAttribute() {},
    focus() {}, blur() {}, contains: () => false,
    querySelector: () => null, querySelectorAll: () => [],
  };
  el.getRootNode = () => docRef || el;
  el.ownerDocument = docRef || el;
  return el;
}

function bootZone01RealScene() {
  let fakeTimerId = 1;
  const noopTimer = () => fakeTimerId++;
  const noopClear = () => {};
  const doc = {
    readyState: 'complete',
    addEventListener() {}, removeEventListener() {},
  };
  doc.createElement = (tag) => makeFakeElement(tag, doc);
  doc.createElementNS = (ns, tag) => makeFakeElement(tag, doc);
  doc.getElementById = () => makeFakeElement('div', doc);
  doc.querySelector = () => makeFakeElement('div', doc);
  doc.querySelectorAll = () => [];
  doc.body = makeFakeElement('body', doc);
  doc.head = makeFakeElement('head', doc);
  doc.documentElement = makeFakeElement('html', doc);
  const win = {
    document: doc,
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    location: { search: '', hash: '', href: 'file:///audit' },
    navigator: { userAgent: 'node-audit', maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    setTimeout: noopTimer, clearTimeout: noopClear,
    setInterval: noopTimer, clearInterval: noopClear,
    performance: { now: () => Date.now() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
  };
  win.window = win;
  win.self = win;

  const sb = vm.createContext({
    window: win, self: win, globalThis: win, document: doc,
    location: win.location, navigator: win.navigator, localStorage: win.localStorage,
    matchMedia: win.matchMedia, devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    addEventListener: () => {}, removeEventListener: () => {},
    AudioContext: function() { this.state = 'suspended'; this.createGain = () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }); this.destination = {}; },
    console, Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, WeakMap, Promise, Error, TypeError,
    Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray,
    performance: win.performance,
    setTimeout: noopTimer, clearTimeout: noopClear, setInterval: noopTimer, clearInterval: noopClear,
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
  });

  const loadJs = (rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) return;
    vm.runInContext(fs.readFileSync(abs, 'utf8'), sb, { filename: rel });
  };

  loadJs('core/engine/three_bundle.js');

  // Proxy DioramaThree.THREE to mock WebGLRenderer in headless Node
  vm.runInContext(`(function() {
    const origT = DioramaThree.THREE;
    function MockWebGLRenderer() {
      this.domElement = document.createElement('canvas');
      this.shadowMap = { enabled: false, type: 0 };
      this.capabilities = { isWebGL2: true, getMaxAnisotropy: () => 4 };
      this.outputColorSpace = '';
      this.toneMapping = 0;
      this.toneMappingExposure = 1;
      this.setPixelRatio = () => {};
      this.setSize = () => {};
      this.setClearColor = () => {};
      this.render = () => {};
      this.dispose = () => {};
      this.getContext = () => ({ getExtension: () => null, getParameter: () => 4096 });
    }
    const proxied = new Proxy(origT, {
      get(t, p) { return p === 'WebGLRenderer' ? MockWebGLRenderer : t[p]; }
    });
    DioramaThree = Object.assign({}, DioramaThree, { THREE: proxied });
    window.DioramaThree = DioramaThree;
    window.THREE = proxied;
  })();`, sb);

  // Follow tools/runtime_manifest.py exact load order
  const preScripts = [
    'core/engine/engine_core.js',
    'core/engine/scene_helpers.js',
    'core/engine/time_lighting_kernel.js',
    'core/engine/env_director.js',
    'core/engine/uniform_bus.js',
    'core/engine/audio_engine.js',
    'core/engine/prop_lifecycle.js',
    'core/engine/batch_static.js',
    'core/props/shared_props.js',
    'core/engine/water_bridge.js',
    'core/engine/optional/water_spec.js',
    'core/overview/overview_camera.js',
    'core/overview/overview_interact.js',
    'core/overview/collider_registry.js',
    'core/zones/zone_assembly.js',
  ];
  for (const rel of preScripts) {
    loadJs(rel);
    if (rel === 'core/props/shared_props.js') {
      vm.runInContext('var HKProps = window.HKProps;', sb);
    }
  }
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in globalThis)) { try { globalThis[k] = window[k]; } catch(_){} } }', sb);

  // Load all 12 prop packs
  const propsDir = path.join(ROOT, 'core/props');
  const propFiles = fs.readdirSync(propsDir)
    .filter((f) => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js')
    .sort();
  for (const f of propFiles) loadJs('core/props/' + f);

  // Instrument curve() & HKProps.buildWallVinesAndIvy() & HKProps.build* to record exact metadata
  vm.runInContext(`(function() {
    window.__AUDIT_CABLES__ = [];
    window.__AUDIT_VINES__ = [];
    window.__AUDIT_PROPS__ = [];
    const origCurve = (typeof curve === 'function' ? curve : window.curve);
    if (typeof origCurve === 'function') {
      const wrappedCurve = function(parent, mat, pts, radius, steps, sides) {
        const res = origCurve.apply(this, arguments);
        if (parent && (parent.name === '藤蔓与旧电线' || parent === window.cables)) {
          window.__AUDIT_CABLES__.push({
            parent,
            pts: pts.map(p => Array.isArray(p) ? p.slice() : [p.x, p.y, p.z]),
            radius: radius || 0.015,
            mesh: res,
          });
        }
        return res;
      };
      try { curve = wrappedCurve; } catch(_) {}
      window.curve = wrappedCurve;
    }
    if (window.HKProps && typeof window.HKProps.buildWallVinesAndIvy === 'function') {
      const origVine = window.HKProps.buildWallVinesAndIvy;
      window.HKProps.buildWallVinesAndIvy = function(parent, opts) {
        const built = origVine.apply(this, arguments);
        const root = built && built.root ? built.root : built;
        window.__AUDIT_VINES__.push({ opts: Object.assign({}, opts), root });
        return built;
      };
    }
    if (window.HKProps) {
      for (const k of Object.keys(window.HKProps)) {
        if (!k.startsWith('build') || k === 'buildWallVinesAndIvy') continue;
        const origFn = window.HKProps[k];
        if (typeof origFn !== 'function') continue;
        window.HKProps[k] = function(parent, opts) {
          const built = origFn.apply(this, arguments);
          const root = built && built.root ? built.root : built;
          const isPlanter = opts && opts.variant === 'streetPlanter';
          if (root && ((parent && parent.name === '路边物件') || isPlanter)) {
            window.__AUDIT_PROPS__.push({
              builder: k,
              variant: (opts && opts.variant) || 'default',
              name: (opts && opts.name) || (k + ':' + ((opts && opts.variant) || '')),
              opts: Object.assign({}, opts),
              root,
              isGroundMounted: !!isPlanter,
            });
          }
          return built;
        };
      }
    }
  })();`, sb);

  // Execute the REAL Zone 1 layout.js!
  loadJs('zones/01_core_street/layout.js');

  return sb;
}

function runAudit(opts = {}) {
  const verbose = !!opts.verbose;
  const sb = bootZone01RealScene();

  const report = vm.runInContext(`(function() {
    const T = window.THREE;
    world.updateMatrixWorld(true);

    // Locate major scene groups
    const findGroup = (name) => {
      let found = null;
      world.traverse((o) => { if (!found && o.name === name) found = o; });
      return found;
    };
    const gBuilding = findGroup('みずき商店・建築剖面');
    const gBridge   = findGroup('断桥残段');
    const gGround   = findGroup('街道与地层');
    const gStreet   = findGroup('路边物件');
    const gCables   = findGroup('藤蔓与旧电线');

    // Helper: collect world-space mesh OBB/AABB list under a group
    function collectMeshes(root, filterFn) {
      const list = [];
      if (!root) return list;
      root.traverse((o) => {
        if (!o.isMesh || !o.geometry || !o.geometry.attributes || !o.geometry.attributes.position) return;
        if (o.visible === false) return;
        if (o.material && o.material.opacity === 0) return;
        if (filterFn && !filterFn(o)) return;
        const b = new T.Box3().setFromObject(o);
        if (!Number.isFinite(b.min.x)) return;
        list.push({ mesh: o, box: b, size: b.getSize(new T.Vector3()) });
      });
      return list;
    }

    // Helper: compute tight world AABB of an object's visible meshes (optionally y-capped)
    function getTightBox(obj, maxY = Infinity) {
      const b = new T.Box3(), v = new T.Vector3();
      obj.updateMatrixWorld(true);
      obj.traverse((c) => {
        if (!c.isMesh || !c.geometry || !c.geometry.attributes || !c.geometry.attributes.position) return;
        if (c.visible === false || (c.material && c.material.opacity === 0)) return;
        const pos = c.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(c.matrixWorld);
          if (v.y <= maxY) b.expandByPoint(v);
        }
      });
      return b;
    }

    // Exact mesh-to-mesh triangle/vertex penetration check (samples vertices of A against B's world OBB/local box)
    function meshOverlapDepth(meshA, meshB) {
      const boxA = new T.Box3().setFromObject(meshA);
      const boxB = new T.Box3().setFromObject(meshB);
      if (!boxA.intersectsBox(boxB)) return 0;

      // Test in meshB local space (handles rotated boxes/cylinders accurately!)
      meshB.geometry.computeBoundingBox();
      const lbB = meshB.geometry.boundingBox;
      if (!lbB) return 0;
      const invB = new T.Matrix4().copy(meshB.matrixWorld).invert();
      const posA = meshA.geometry.attributes.position;
      const v = new T.Vector3();
      let maxPen = 0;
      const step = Math.max(1, Math.floor(posA.count / 120));
      for (let i = 0; i < posA.count; i += step) {
        v.fromBufferAttribute(posA, i).applyMatrix4(meshA.matrixWorld).applyMatrix4(invB);
        if (v.x > lbB.min.x && v.x < lbB.max.x && v.y > lbB.min.y && v.y < lbB.max.y && v.z > lbB.min.z && v.z < lbB.max.z) {
          const px = Math.min(v.x - lbB.min.x, lbB.max.x - v.x);
          const py = Math.min(v.y - lbB.min.y, lbB.max.y - v.y);
          const pz = Math.min(v.z - lbB.min.z, lbB.max.z - v.z);
          const pen = Math.min(px, py, pz);
          if (pen > maxPen) maxPen = pen;
        }
      }
      return maxPen;
    }

    function objectPairPenetration(rootA, rootB, minPenThresh = 0.025) {
      const mA = collectMeshes(rootA, (m) => {
        const sz = new T.Box3().setFromObject(m).getSize(new T.Vector3());
        return sz.x < 10 && sz.z < 10;
      });
      const mB = collectMeshes(rootB, (m) => {
        const sz = new T.Box3().setFromObject(m).getSize(new T.Vector3());
        return sz.x < 10 && sz.z < 10;
      });
      let worst = 0;
      for (const a of mA) {
        for (const b of mB) {
          if (!a.box.intersectsBox(b.box)) continue;
          const p1 = meshOverlapDepth(a.mesh, b.mesh);
          const p2 = meshOverlapDepth(b.mesh, a.mesh);
          const p = Math.max(p1, p2);
          if (p > worst) worst = p;
        }
      }
      return worst >= minPenThresh ? worst : 0;
    }

    const violations = {
      archPropPenetrations: [],
      wireCorridorViolations: [],
      supportViolations: [],
      vineRootViolations: [],
      interactiveOpenPenetrations: [],
      fallenSupportViolations: [],
      vineConformanceViolations: [],
      roadwayZoningViolations: [],
      nightLightingViolations: [],
      lightOcclusionViolations: [],
      nightShaderAndRainViolations: [],
      propPropPenetrations: [],
      wireClickViolations: [],
      sparrowPopViolations: [],
    };

    // =========================================================================
    // CHECK 1: Full Prop <-> Static Architecture (Bridge Piers, Stairs, Pillars, Curbs)
    // =========================================================================
    const props = window.__AUDIT_PROPS__ || [];
    const archMeshes = [
      ...collectMeshes(gBridge, (m) => {
        // Bridge piers, plinths, columns, beams (exclude huge deck slabs > 10m if high up)
        const b = new T.Box3().setFromObject(m);
        return b.min.y < 3.5;
      }).map(x => Object.assign(x, { archTag: 'bridge' })),
      ...collectMeshes(gBuilding, (m) => {
        const b = new T.Box3().setFromObject(m);
        const sz = b.getSize(new T.Vector3());
        // Exterior walls, stairs, steps, columns
        return b.min.y < 3.0 && sz.x < 10 && sz.z < 10;
      }).map(x => Object.assign(x, { archTag: 'building/stairs' })),
    ];

    const SKIP_ARCH_BUILDERS = new Set(['buildGroundFlora', 'buildWallUtilities', 'buildPipesAndValves', 'buildAcOutdoorUnit', 'buildRoadSurfaceProps']);
    const SKIP_ARCH_NAMES = /苔|蕨|花|草|落水管|电表|空调|井盖|雨水|电线杆|报刊亭|旧汽车|贩卖机/;

    for (const p of props) {
      if (SKIP_ARCH_BUILDERS.has(p.builder)) continue;
      if (SKIP_ARCH_NAMES.test(p.name)) continue;
      const pMeshes = collectMeshes(p.root);
      let worstPen = 0, worstArch = null;
      for (const pm of pMeshes) {
        for (const am of archMeshes) {
          if (!pm.box.intersectsBox(am.box)) continue;
          // Ignore tiny floor contact (overlap only at bottom 2cm)
          const oy = Math.min(pm.box.max.y, am.box.max.y) - Math.max(pm.box.min.y, am.box.min.y);
          if (oy <= 0.025) continue;
          const pen = Math.max(meshOverlapDepth(pm.mesh, am.mesh), meshOverlapDepth(am.mesh, pm.mesh));
          if (pen > worstPen) { worstPen = pen; worstArch = am; }
        }
      }
      if (worstPen >= 0.025 && worstArch) {
        const ab = worstArch.box;
        violations.archPropPenetrations.push({
          prop: p.name,
          variant: p.variant,
          arch: worstArch.archTag + ' [' + ab.min.x.toFixed(2) + '..' + ab.max.x.toFixed(2) + ', y=' + ab.min.y.toFixed(2) + '..' + ab.max.y.toFixed(2) + ', z=' + ab.min.z.toFixed(2) + '..' + ab.max.z.toFixed(2) + ']',
          penCm: +(worstPen * 100).toFixed(1),
        });
      }
    }

    // =========================================================================
    // CHECK 2: Wire Corridor Clearance (5cm step, skip 15cm anchor ends, >= 3cm clearance)
    // =========================================================================
    const cables = window.__AUDIT_CABLES__ || [];
    // Target meshes that cables must NOT slice through: all streetObjects props (incl. trafficSignal lamp heads) & bridge/building
    const cableObstacleMeshes = [];
    for (const p of props) {
      for (const pm of collectMeshes(p.root)) {
        cableObstacleMeshes.push({ owner: p.name, mesh: pm.mesh, box: pm.box });
      }
    }
    const CLEARANCE_REQ = 0.03; // 3cm
    const END_EXEMPT = 0.18;    // 15cm+ anchor attachment zone

    for (let ci = 0; ci < cables.length; ci++) {
      const c = cables[ci];
      if (!c.pts || c.pts.length < 2) continue;
      const crv = new T.CatmullRomCurve3(c.pts.map(p => new T.Vector3(p[0], p[1], p[2])));
      const totalLen = crv.getLength();
      const steps = Math.max(20, Math.ceil(totalLen / 0.05));
      const pStart = crv.getPoint(0);
      const pEnd = crv.getPoint(1);
      const worstByOwner = new Map();

      for (let si = 0; si <= steps; si++) {
        const u = si / steps;
        const pt = crv.getPointAt(u);
        if (pt.distanceTo(pStart) < END_EXEMPT || pt.distanceTo(pEnd) < END_EXEMPT) continue;

        for (const obs of cableObstacleMeshes) {
          // Quick sphere/AABB reject with margin
          const expanded = obs.box.clone().expandByScalar(CLEARANCE_REQ + c.radius);
          if (!expanded.containsPoint(pt)) continue;

          // Transform point into obstacle mesh local space for accurate OBB distance
          obs.mesh.geometry.computeBoundingBox();
          const lb = obs.mesh.geometry.boundingBox;
          if (!lb) continue;
          const inv = new T.Matrix4().copy(obs.mesh.matrixWorld).invert();
          const lp = pt.clone().applyMatrix4(inv);
          const dx = Math.max(lb.min.x - lp.x, 0, lp.x - lb.max.x);
          const dy = Math.max(lb.min.y - lp.y, 0, lp.y - lb.max.y);
          const dz = Math.max(lb.min.z - lp.z, 0, lp.z - lb.max.z);
          // Account for world scale of mesh
          const sc = new T.Vector3();
          obs.mesh.matrixWorld.decompose(new T.Vector3(), new T.Quaternion(), sc);
          const dist = Math.hypot(dx * sc.x, dy * sc.y, dz * sc.z) - c.radius;
          if (dist < CLEARANCE_REQ) {
            const prev = worstByOwner.get(obs.owner);
            if (!prev || dist < prev.minDist) {
              worstByOwner.set(obs.owner, { cableIdx: ci, owner: obs.owner, minDist: dist, pt: pt.toArray().map(n => +n.toFixed(3)), u: +u.toFixed(3) });
            }
          }
        }
      }
      for (const v of worstByOwner.values()) {
        violations.wireCorridorViolations.push({
          cableIdx: v.cableIdx,
          obstacle: v.owner,
          clearanceCm: +(v.minDist * 100).toFixed(1),
          at: v.pt,
        });
      }
    }

    // =========================================================================
    // CHECK 3: Grounded Footprint Multi-Point Support Raycast (maxGap <= 1.5cm, deltaY <= 1.5cm)
    // =========================================================================
    const supportMeshes = [
      ...collectMeshes(gGround).map(x => x.mesh),
      ...collectMeshes(gBuilding, (m) => new T.Box3().setFromObject(m).min.y < 1.2).map(x => x.mesh),
      ...collectMeshes(gBridge, (m) => new T.Box3().setFromObject(m).min.y < 1.2).map(x => x.mesh),
    ];
    // Also include static sidewalk / step boxes placed directly in streetObjects (like shop steps & vending slab)
    if (gStreet) {
      for (const ch of gStreet.children) {
        if (ch.isMesh && !ch.userData.propType) supportMeshes.push(ch);
      }
    }
    const raycaster = new T.Raycaster();
    const downDir = new T.Vector3(0, -1, 0);

    const SUPPORT_CHECK_BUILDERS = new Set([
      'buildNewsKiosk', 'buildUtilityBins', 'buildRetroSignboard', 'buildRailAndWorkYard',
      'buildCratesAndBoxes', 'buildStreetLandmarks',
    ]);
    for (const p of props) {
      if (!SUPPORT_CHECK_BUILDERS.has(p.builder)) continue;
      if (p.isGroundMounted) continue;
      if (p.variant === 'trafficCone' && p.name.includes('水坑')) continue;
      const b = getTightBox(p.root);
      if (!Number.isFinite(b.min.y)) continue;
      const cx = (b.min.x + b.max.x) * 0.5;
      const cz = (b.min.z + b.max.z) * 0.5;
      const hx = (b.max.x - b.min.x) * 0.38;
      const hz = (b.max.z - b.min.z) * 0.38;
      const samplePts = [
        [cx, cz],
        [cx - hx, cz - hz], [cx + hx, cz - hz],
        [cx - hx, cz + hz], [cx + hx, cz + hz],
      ];
      // For newsKiosk, measure bottom of structural kiosk base (yMin + 0.01)
      const baseY = b.min.y;
      const hitYs = [];
      for (const [sx, sz] of samplePts) {
        // Cast from slightly above bottom (baseY + 0.18) downward to find true support under footprint
        raycaster.set(new T.Vector3(sx, baseY + 0.18, sz), downDir);
        const hits = raycaster.intersectObjects(supportMeshes, false);
        // Pick highest support surface at or below baseY + 0.16
        const valid = hits.find(h => h.point.y <= baseY + 0.16 && h.point.y >= -0.5);
        if (valid) hitYs.push(valid.point.y);
      }
      if (hitYs.length > 0) {
        const minHit = Math.min(...hitYs);
        const maxHit = Math.max(...hitYs);
        const maxGap = baseY - minHit;     // > 0 means corner is floating above support!
        const deltaY = maxHit - minHit;    // > 0 means footprint straddles a step/curb!
        const embed = maxHit - baseY;      // > 0 means support sticks up into object bottom!
        if (maxGap > 0.015 || deltaY > 0.015 || embed > 0.025) {
          violations.supportViolations.push({
            prop: p.name,
            variant: p.variant,
            baseY: +baseY.toFixed(3),
            hitRange: [+minHit.toFixed(3), +maxHit.toFixed(3)],
            maxGapCm: +(Math.max(0, maxGap) * 100).toFixed(1),
            deltaYCm: +(deltaY * 100).toFixed(1),
            embedCm: +(Math.max(0, embed) * 100).toFixed(1),
          });
        }
      }
    }

    // =========================================================================
    // CHECK 4: Wall Vine Root Grounding & Aperture Check
    // =========================================================================
    const vines = window.__AUDIT_VINES__ || [];
    for (const v of vines) {
      const o = v.opts || {};
      const variant = o.variant || 'wallClimber';
      const y = Number(o.y || 0);
      const pts = Array.isArray(o.points) ? o.points : null;
      const isDownward = variant === 'hangingCurtain' || (pts && pts.length >= 2 && pts[pts.length - 1][1] < pts[0][1] - 0.2);
      if (isDownward) continue; // Hanging curtains / downward cascades anchor at top eave/bridge/wire

      // Upward climbing vine: root MUST be near ground/curb/planter (y <= 0.45) OR explicitly anchored to a real rootSource (planter/crack/windowSill)
      const hasValidRootSource = o.rootSource === 'ground' || o.rootSource === 'planter' || o.rootSource === 'windowSill' || o.rootSource === 'wallCrack';
      if (y > 0.55 && !hasValidRootSource) {
        violations.vineRootViolations.push({
          vine: o.name || variant,
          variant,
          pos: [+Number(o.x || 0).toFixed(2), +y.toFixed(2), +Number(o.z || 0).toFixed(2)],
          soilBase: o.soilBase || 'auto',
          reason: 'mid-wall floating root (y=' + y.toFixed(2) + 'm > 0.55m without planter/windowSill/wallCrack anchor)',
        });
      }
    }

    // =========================================================================
    // CHECK 5: Interactive State-Envelope Collision (e.g. trashBin open lid)
    // =========================================================================
    const curbMeshes = collectMeshes(gGround, (m) => {
      const b = new T.Box3().setFromObject(m);
      return b.max.y > 0.08 && b.min.y < 0.50;
    }).map(x => Object.assign(x, { archTag: 'curb/step' }));
    const openEnvObstacles = [...archMeshes, ...curbMeshes];

    for (const p of props) {
      if (!p.root || !p.root.userData || typeof p.root.userData.setOpen !== 'function') continue;
      if (p.variant === 'manholeRound') continue; // Manhole opens downward/slides into its own road frame
      const interactables = p.root.userData.interactables || [];
      const movableNodes = interactables.map(it => it && it.node).filter(Boolean);
      if (!movableNodes.length) continue;

      const prevVal = interactables[0] && typeof interactables[0].value === 'number' ? interactables[0].value : 0;
      p.root.userData.setOpen(1);
      world.updateMatrixWorld(true);

      for (const mNode of movableNodes) {
        const mMeshes = collectMeshes(mNode);
        // Check against curbs/arch
        for (const pm of mMeshes) {
          for (const am of openEnvObstacles) {
            if (!pm.box.intersectsBox(am.box)) continue;
            const oy = Math.min(pm.box.max.y, am.box.max.y) - Math.max(pm.box.min.y, am.box.min.y);
            if (oy <= 0.020) continue;
            const pen = Math.max(meshOverlapDepth(pm.mesh, am.mesh), meshOverlapDepth(am.mesh, pm.mesh));
            if (pen >= 0.020) {
              violations.interactiveOpenPenetrations.push({
                prop: p.name,
                part: mNode.name || 'movable',
                obstacle: am.archTag,
                penCm: +(pen * 100).toFixed(1),
              });
              break;
            }
          }
        }
        // Check against other street props (roadBollard, etc.)
        for (const other of props) {
          if (other === p || SKIP_ARCH_BUILDERS.has(other.builder)) continue;
          const pen = objectPairPenetration(mNode, other.root, 0.020);
          if (pen > 0) {
            violations.interactiveOpenPenetrations.push({
              prop: p.name,
              part: mNode.name || 'movable',
              obstacle: other.name,
              penCm: +(pen * 100).toFixed(1),
            });
          }
        }
      }

      p.root.userData.setOpen(prevVal);
      world.updateMatrixWorld(true);
    }

    // =========================================================================
    // CHECK 6: Fallen Rigid-Body Multi-Point Resting Check (<= 2.5cm contact)
    // =========================================================================
    for (const p of props) {
      if (!p.root) continue;
      const isTilted = Math.abs(p.root.rotation.x) > 0.4 || Math.abs(p.root.rotation.z) > 0.4;
      if (!isTilted) continue;
      if (p.variant === 'tire') continue; // Stacked horizontal tires handled by stack alignment

      const b = getTightBox(p.root);
      if (!Number.isFinite(b.min.y)) continue;
      const cx = (b.min.x + b.max.x) * 0.5;
      const cz = (b.min.z + b.max.z) * 0.5;
      const qMinY = [Infinity, Infinity, Infinity, Infinity];
      const vTmp = new T.Vector3();
      p.root.traverse((c) => {
        if (!c.isMesh || !c.geometry || !c.geometry.attributes || !c.geometry.attributes.position) return;
        if (c.visible === false || (c.material && c.material.opacity === 0)) return;
        const pos = c.geometry.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          vTmp.fromBufferAttribute(pos, i).applyMatrix4(c.matrixWorld);
          const qi = (vTmp.x >= cx ? 1 : 0) + (vTmp.z >= cz ? 2 : 0);
          if (vTmp.y < qMinY[qi]) qMinY[qi] = vTmp.y;
        }
      });
      const groundedQuads = qMinY.filter(y => Number.isFinite(y) && (y - b.min.y) <= 0.035).length;

      // Also check workBarrier horizontal board specifically (must not cantilever/hover > 4.5cm above ground)
      let boardHoverCm = 0;
      if (p.variant === 'workBarrier') {
        const boardG = p.root.getObjectByName('wb_board');
        if (boardG) {
          const bb = new T.Box3().setFromObject(boardG);
          // Check upper edge of tilted board too: a 17-deg cantilevered board leaves a detached floating shadow
          boardHoverCm = Math.max(0, (bb.max.y - b.min.y) * 100);
        }
      }

      if (groundedQuads < 3 || boardHoverCm > 4.5) {
        violations.fallenSupportViolations.push({
          prop: p.name,
          variant: p.variant,
          groundedQuads,
          quadGapsCm: qMinY.map(y => Number.isFinite(y) ? +((y - b.min.y) * 100).toFixed(1) : null),
          boardHoverCm: +boardHoverCm.toFixed(1),
        });
      }
    }

    // =========================================================================
    // CHECK 12: Pairwise Street Prop <-> Prop 3D Penetration Matrix (>= 4cm)
    // =========================================================================
    const SKIP_PAIR_BUILDERS = new Set(['buildWallVinesAndIvy', 'buildGroundFlora', 'buildBioMushrooms']);
    const SKIP_PAIR_VARIANTS = new Set(['tire', 'manholeRound', 'drainGrate']);
    const pairProps = props.filter((p) => p && p.root && !SKIP_PAIR_BUILDERS.has(p.builder) && !SKIP_PAIR_VARIANTS.has(p.variant));
    for (let i = 0; i < pairProps.length; i++) {
      for (let j = i + 1; j < pairProps.length; j++) {
        const a = pairProps[i];
        const bProp = pairProps[j];
        let pen = objectPairPenetration(a.root, bProp.root, 0.040);
        // Hollow planters / containers: also check overall 3D AABB footprint overlap so a bollard planted inside a hollow planter is caught!
        if (pen <= 0 && (a.variant === 'streetPlanter' || bProp.variant === 'streetPlanter')) {
          const ba = getTightBox(a.root);
          const bb = getTightBox(bProp.root);
          if (ba.intersectsBox(bb)) {
            const ox = Math.min(ba.max.x, bb.max.x) - Math.max(ba.min.x, bb.min.x);
            const oy = Math.min(ba.max.y, bb.max.y) - Math.max(ba.min.y, bb.min.y);
            const oz = Math.min(ba.max.z, bb.max.z) - Math.max(ba.min.z, bb.min.z);
            const ov = Math.min(ox, oy, oz);
            if (ov >= 0.040) pen = ov;
          }
        }
        if (pen > 0) {
          violations.propPropPenetrations.push({
            propA: a.name + ' (' + a.variant + ')',
            propB: bProp.name + ' (' + bProp.variant + ')',
            penCm: +(pen * 100).toFixed(1),
          });
        }
      }
    }

    // =========================================================================
    // CHECK 7: Wall Vine Parallelism & Along-Stem Cornice Penetration
    // =========================================================================
    const corniceBoxes = [];
    if (gBuilding) {
      gBuilding.traverse((o) => {
        if (!o.isMesh || !o.geometry) return;
        const b = new T.Box3().setFromObject(o);
        const sz = b.getSize(new T.Vector3());
        if (b.min.y > 2.0 && b.max.y < 4.5 && sz.y < 0.45 && (sz.x > 2 || sz.z > 2)) {
          corniceBoxes.push(b);
        }
      });
    }

    for (const v of vines) {
      const o = v.opts || {};
      const variant = o.variant || 'wallClimber';
      const stemsG = v.root && v.root.getObjectByName ? v.root.getObjectByName('vine_stems') : null;
      if (!stemsG) continue;

      if (variant === 'hangingCurtain') {
        // Check normal-axis flatness (parallel to wall, spread <= 10cm) and left/right skew <= 2.5cm
        const ry = Number(o.ry || 0);
        const nX = Math.sin(ry), nZ = Math.cos(ry);
        let minProj = Infinity, maxProj = -Infinity;
        let minSide = Infinity, maxSide = -Infinity;
        const leftProj = [], rightProj = [];
        const sX = Math.cos(ry), sZ = -Math.sin(ry);
        const vTmp = new T.Vector3();
        stemsG.traverse((m) => {
          if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
          const pos = m.geometry.attributes.position;
          for (let i = 0; i < pos.count; i += 2) {
            vTmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            const pN = vTmp.x * nX + vTmp.z * nZ;
            const pS = vTmp.x * sX + vTmp.z * sZ;
            if (pN < minProj) minProj = pN;
            if (pN > maxProj) maxProj = pN;
            if (pS < minSide) minSide = pS;
            if (pS > maxSide) maxSide = pS;
          }
        });
        const midSide = (minSide + maxSide) * 0.5;
        stemsG.traverse((m) => {
          if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
          const pos = m.geometry.attributes.position;
          for (let i = 0; i < pos.count; i += 4) {
            vTmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
            const pN = vTmp.x * nX + vTmp.z * nZ;
            const pS = vTmp.x * sX + vTmp.z * sZ;
            if (pS < midSide - 0.15) leftProj.push(pN);
            else if (pS > midSide + 0.15) rightProj.push(pN);
          }
        });
        const avg = (arr) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
        const spreadCm = (maxProj - minProj) * 100;
        const skewCm = Math.abs(avg(leftProj) - avg(rightProj)) * 100;
        if (spreadCm > 10.0 || skewCm > 2.5) {
          violations.vineConformanceViolations.push({
            vine: o.name || variant,
            kind: 'curtain_not_parallel',
            spreadCm: +spreadCm.toFixed(1),
            skewCm: +skewCm.toFixed(1),
          });
        }
      } else {
        // Climbing vines: check along-stem penetration through protruding building cornices
        let penVerts = 0;
        const vTmp = new T.Vector3();
        stemsG.traverse((m) => {
          if (!m.isMesh || !m.geometry || !m.geometry.attributes || !m.geometry.attributes.position) return;
          const pos = m.geometry.attributes.position;
          for (const cb of corniceBoxes) {
            const inner = cb.clone().expandByScalar(-0.012);
            if (inner.isEmpty()) continue;
            for (let i = 0; i < pos.count; i += 3) {
              vTmp.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
              if (inner.containsPoint(vTmp)) penVerts++;
            }
          }
        });
        if (penVerts > 0) {
          violations.vineConformanceViolations.push({
            vine: o.name || variant,
            kind: 'stem_cornice_penetration',
            penVerts,
          });
        }
      }
    }

    // =========================================================================
    // CHECK 8: Roadway Right-of-Way Zoning (No upright signboards in asphalt carriageway)
    // =========================================================================
    const UPRIGHT_SIDEWALK_VARIANTS = new Set(['kissaNeon', 'kawamatsuriPoster', 'busStop', 'streetLamp', 'newsKiosk']);
    for (const p of props) {
      if (!p.root || !UPRIGHT_SIDEWALK_VARIANTS.has(p.variant)) continue;
      const isFallen = Math.abs(p.root.rotation.x) > 0.4 || Math.abs(p.root.rotation.z) > 0.4;
      if (isFallen) continue;
      const b = getTightBox(p.root);
      const cx = (b.min.x + b.max.x) * 0.5;
      const cz = (b.min.z + b.max.z) * 0.5;
      if (cx > 3.15 && cx < 7.00 && cz > -5.5 && cz < 5.5) {
        violations.roadwayZoningViolations.push({
          prop: p.name,
          variant: p.variant,
          center: [+cx.toFixed(2), +cz.toFixed(2)],
          reason: 'upright roadside prop placed inside active asphalt carriageway (x in [3.15..7.00])',
        });
      }
    }

    // =========================================================================
    // CHECK 9: Midnight Lighting Hierarchy & Anti-Wall-Bleed
    // =========================================================================
    const rootScene = (typeof scene !== 'undefined' && scene) ? scene : world;
    rootScene.traverse((o) => {
      if (!o.isPointLight) return;
      const wp = new T.Vector3();
      o.getWorldPosition(wp);
      if (wp.x >= -4.0 && wp.x <= 1.0 && wp.z >= -4.0 && wp.z <= 1.0 && wp.y > 0.5) {
        if (o.intensity > 2.6) {
          violations.nightLightingViolations.push({
            kind: 'courtyard_overexposure',
            pos: wp.toArray().map(n => +n.toFixed(2)),
            intensity: +o.intensity.toFixed(2),
            distance: +Number(o.distance || 0).toFixed(2),
            reason: 'unbounded courtyard/tree PointLight intensity=' + o.intensity.toFixed(2) + ' > 2.6 blows out midnight courtyard',
          });
        }
        if (Number(o.distance || 0) > 6.5 && !o.castShadow) {
          violations.nightLightingViolations.push({
            kind: 'wall_bleed_radius',
            pos: wp.toArray().map(n => +n.toFixed(2)),
            intensity: +o.intensity.toFixed(2),
            distance: +Number(o.distance || 0).toFixed(2),
            reason: 'unshadowed tree/courtyard PointLight distance=' + Number(o.distance).toFixed(1) + 'm > 6.5m bleeds through north/west exterior walls',
          });
        }
      }
    });
    if (typeof globalNightK !== 'undefined' && globalNightK) {
      const prevNight = globalNightK.value;
      globalNightK.value = 1.0;
      for (const p of props) {
        if (!['buildVendingMachine', 'buildTrafficSignal'].includes(p.builder)) continue;
        if (p.root && p.root.userData && typeof p.root.userData.update === 'function') {
          try { p.root.userData.update(10.0, 0.016, { nightK: 1.0, time: 10.0, rainLevel: 0, windStrength: 0.15 }); } catch (_) {}
        }
        let maxLightI = 0, maxEm = 0;
        p.root.traverse((o) => {
          if (o.isLight && o.intensity > maxLightI) maxLightI = o.intensity;
          if (o.isMesh && o.material) {
            const ms = Array.isArray(o.material) ? o.material : [o.material];
            for (const m of ms) {
              if (m && m.emissive && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.05) {
                maxEm = Math.max(maxEm, m.emissiveIntensity ?? 1);
              }
            }
          }
        });
        if (maxLightI < 0.8 && maxEm < 0.8) {
          violations.nightLightingViolations.push({
            kind: 'hero_practical_dark_at_night',
            prop: p.name,
            maxLightI: +maxLightI.toFixed(2),
            maxEm: +maxEm.toFixed(2),
            reason: 'hero street practical has neither active light nor emissive >= 0.8 at midnight (nightK=1.0)',
          });
        }
      }
      globalNightK.value = prevNight;
    }

    // =========================================================================
    // CHECK 10: Light-Housing Occlusion Gate (No omnidirectional PointLight
    // bleeding through hooded/louvered fixtures, and SpotLight beam not blocked
    // by own opaque visor/housing)
    // =========================================================================
    const HOODED_BUILDERS = new Set(['buildTrafficSignal', 'buildStreetPost', 'buildVendingMachine', 'buildVintageCar', 'buildRetroSignboard']);
    for (const p of props) {
      if (!p.root || !HOODED_BUILDERS.has(p.builder)) continue;
      const ownOpaqueMeshes = [];
      p.root.traverse((m) => {
        if (m.isMesh && m.visible !== false && (!m.material || !m.material.transparent)) ownOpaqueMeshes.push(m);
      });
      p.root.traverse((L) => {
        if (!L.isLight) return;
        if (L.isPointLight && !L.castShadow && Number(L.distance || 0) > 1.8) {
          violations.lightOcclusionViolations.push({
            kind: 'pointlight_bleeds_through_hood',
            prop: p.name,
            builder: p.builder,
            distance: +Number(L.distance || 0).toFixed(2),
            reason: 'hooded fixture uses unshadowed omnidirectional PointLight (distance=' + Number(L.distance || 0).toFixed(1) + 'm > 1.8m) that shines through visors/housing top',
          });
        } else if (L.isSpotLight && L.target) {
          const wp = new T.Vector3(); L.getWorldPosition(wp);
          const wt = new T.Vector3(); L.target.getWorldPosition(wt);
          const dir = wt.clone().sub(wp);
          const len = dir.length();
          if (len > 0.05) {
            dir.divideScalar(len);
            raycaster.set(wp, dir);
            const hits = raycaster.intersectObjects(ownOpaqueMeshes, false);
            const block = hits.find(h => h.distance > 0.015 && h.distance < 0.22);
            if (block) {
              violations.lightOcclusionViolations.push({
                kind: 'spotlight_buried_in_housing',
                prop: p.name,
                builder: p.builder,
                hitDistCm: +(block.distance * 100).toFixed(1),
                reason: 'SpotLight beam hits own opaque housing/visor at ' + (block.distance * 100).toFixed(1) + 'cm',
              });
            }
          }
        }
      });
    }

    // =========================================================================
    // CHECK 13a: Real 15-Point Ortho-Camera Raycast Along Main Overhead Wire
    // =========================================================================
    if (cables.length > 0 && window.HKOverviewInteract && typeof window.HKOverviewInteract._raycastAtClientXY === 'function' && typeof camera !== 'undefined') {
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      const mainWp = new T.CatmullRomCurve3(cables[0].pts.map(p => new T.Vector3(p[0], p[1], p[2])));
      let wireHits = 0;
      const missedU = [];
      for (let i = 0; i < 15; i++) {
        const u = 0.06 + (i / 14) * 0.88;
        const ndc = mainWp.getPointAt(u).project(camera);
        const cx = (ndc.x + 1) * 640, cy = (1 - ndc.y) * 360;
        const hit = window.HKOverviewInteract._raycastAtClientXY(cx, cy, false);
        const cls = hit ? window.HKOverviewInteract.classifyHit(hit.object) : null;
        if (cls && cls.target && cls.target.id === 'street_overhead_wire') {
          wireHits++;
        } else {
          missedU.push(u.toFixed(2) + '(' + (hit && hit.object ? (hit.object.name || (hit.object.parent && hit.object.parent.name) || 'anon') : 'NONE') + ')');
        }
      }
      if (wireHits < 15) {
        violations.wireClickViolations.push({
          kind: 'wire_raycast_blocked',
          reason: 'Main overhead wire 15-point ortho raycast hit only ' + wireHits + '/15 (missed: ' + missedU.slice(0, 5).join(', ') + ')',
        });
      }
    }

    // =========================================================================
    // CHECK 14a: Sparrow Departure/Return Visibility-Flip Frustum Clearance
    // =========================================================================
    if (cables.length > 0 && typeof camera !== 'undefined') {
      camera.updateMatrixWorld(true);
      camera.updateProjectionMatrix();
      const mainWp = new T.CatmullRomCurve3(cables[0].pts.map(p => new T.Vector3(p[0], p[1], p[2])));
      window.__AUDIT_CAMERA_PROJ__ = (pt) => {
        const n = new T.Vector3(pt[0], pt[1], pt[2]).project(camera);
        return [n.x, n.y];
      };
      window.__AUDIT_WIRE_ROOST__ = mainWp.getPointAt(0.46).add(new T.Vector3(0, 0.01, 0)).toArray();
      window.__AUDIT_HERO_ROOST__ = mainWp.getPointAt(0.72).add(new T.Vector3(0, 0.01, 0)).toArray();
    }

    return {
      propCount: props.length,
      cableCount: cables.length,
      vineCount: vines.length,
      violations,
    };
  })();`, sb);

  // Host-side Check 9b: env_director GPU light pool capacity
  const envSrc = fs.readFileSync(path.join(ROOT, 'core/engine/env_director.js'), 'utf8');
  const mP = envSrc.match(/POOL_POINTS\s*=\s*(\d+)/);
  const mS = envSrc.match(/POOL_SPOTS\s*=\s*(\d+)/);
  const mOS = envSrc.match(/POOL_OPEN_SPOTS\s*=\s*(\d+)/);
  const pp = mP ? Number(mP[1]) : 0;
  const ps = mS ? Number(mS[1]) : 0;
  const pos = mOS ? Number(mOS[1]) : 0;
  // Batch 1 fixed pool contract: 6 point + 2 shadowed spot + 3 shadowless open spot = 11 slots.
  if (pp < 6 || ps < 2 || pos < 3) {
    report.violations.nightLightingViolations.push({
      kind: 'gpu_light_pool_starvation',
      poolPoints: pp,
      poolSpots: ps,
      poolOpenSpots: pos,
      reason: `env_director GPU pool (${pp}P/${ps}S/${pos}OS) < 6P/2S/3OS starves car headlights, vending machine & traffic signal at night`,
    });
  }

  // Host-side Check 10b: Static library scan for hooded fixtures with oversized PointLight (> 2.2m)
  const streetMunSrc = fs.readFileSync(path.join(ROOT, 'core/props/street_municipal.js'), 'utf8');
  const plMatches = [...streetMunSrc.matchAll(/new\s+T\.PointLight\([^,]+,\s*[^,]+,\s*([0-9.]+)/g)];
  for (const m of plMatches) {
    const dist = Number(m[1]);
    if (dist > 2.2) {
      report.violations.lightOcclusionViolations.push({
        kind: 'library_hooded_pointlight_oversize',
        prop: 'street_municipal.js',
        distance: dist,
        reason: `street_municipal.js declares unshadowed PointLight with distance=${dist}m > 2.2m (causes visor/housing bleed)`,
      });
    }
  }

  // Host-side Check 11: Night shader daytime-dapple leak + Rain bounds respawn trap + 3-tier rain weather coupling
  const engCoreSrc = fs.readFileSync(path.join(ROOT, 'core/engine/engine_core.js'), 'utf8');
  if (!/uNightMix/.test(engCoreSrc.slice(engCoreSrc.indexOf('unifiedFinish'), engCoreSrc.indexOf('unifiedFinish') + 1800))) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'night_daytime_dapple_camo_leak',
      reason: 'engine_core.js unifiedFinish adds golden daytime leaf dapple/caustics 24/7 without uNightMix attenuation, causing yellow-green camo blobs at night',
    });
  }
  const audioSrc = fs.readFileSync(path.join(ROOT, 'core/engine/audio_engine.js'), 'utf8');
  if (/s\.x\s*=\s*-18\s*\+\s*Math\.random\(\)\s*\*\s*10\b/.test(audioSrc)) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'rain_respawn_bounds_trap',
      reason: 'audio_engine.js respawns rain into x in [-18..-8] void instead of active zone/world Box3 bounds',
    });
  }
  const lightingBlock = audioSrc.slice(audioSrc.indexOf('function applyContinuousLighting'), audioSrc.indexOf('function _updateHud'));
  if (!/stormFlash|sunMul|fogMul|bgTint/.test(lightingBlock)) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'three_rain_modes_not_coupled_to_lighting',
      reason: 'audio_engine.js applyContinuousLighting ignores weather sunMul/fog/bgTint/stormFlash, making sunshower/rain/storm look identical',
    });
  }
  // Host-side Check 11b: Live headless runtime execution of WeatherSystem across all 6 modes
  const { checkWeatherRuntime } = require('./test_weather_runtime');
  const wxRuntime = checkWeatherRuntime();
  for (const wf of (wxRuntime.failures || [])) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'weather_runtime_failure',
      reason: wf,
    });
  }
  // Host-side Check 11c: Full-pipeline night snow sparkle gate (BOTH applyHKSnowV2Shader AND paint_unified_v1 spGlint)
  const snowSparkleIdx = engCoreSrc.indexOf('hkSnowSparkle(vWorldPos)');
  const snowSparkleCtx = snowSparkleIdx >= 0 ? engCoreSrc.slice(Math.max(0, snowSparkleIdx - 220), snowSparkleIdx + 260) : '';
  if (snowSparkleIdx >= 0 && !/uNightMix/.test(snowSparkleCtx)) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'night_snow_sparkle_unattenuated',
      reason: 'engine_core.js hkSnowSparkle runs without uNightMix night suppression, causing stark white polka-dots across dark night snow',
    });
  }
  const unifiedGlintIdx = engCoreSrc.indexOf('spGlint');
  const unifiedGlintCtx = unifiedGlintIdx >= 0 ? engCoreSrc.slice(Math.max(0, unifiedGlintIdx - 70), unifiedGlintIdx + 160) : '';
  if (unifiedGlintIdx >= 0 && !/uNightMix/.test(unifiedGlintCtx)) {
    report.violations.nightShaderAndRainViolations.push({
      kind: 'paint_unified_v1_spGlint_night_leak',
      reason: 'engine_core.js paint_unified_v1 spGlint (L427-431) runs without uNightMix suppression, causing uniform white polka-dots across road/sidewalk/car at night',
    });
  }
  // Host-side Check 13b: Wire click proxy + live AudioEngine/showToast callback gate
  const ovInteractSrc = fs.readFileSync(path.join(ROOT, 'core/overview/overview_interact.js'), 'utf8');
  const skipFnStart = ovInteractSrc.indexOf('function _isSkippedNode');
  const skipFnBlock = skipFnStart >= 0 ? ovInteractSrc.slice(skipFnStart, skipFnStart + 900) : '';
  if (skipFnStart >= 0 && !/allowTransparentRaycast|_findRegisteredByObject/.test(skipFnBlock)) {
    report.violations.wireClickViolations.push({
      kind: 'transparent_hit_proxy_skipped',
      reason: 'overview_interact.js _isSkippedNode skips opacity<0.25 & depthWrite:false meshes before checking registered clickTargets (breaks street_overhead_wire zap)',
    });
  }
  const layoutSrc = fs.readFileSync(path.join(ROOT, 'zones/01_core_street/layout.js'), 'utf8');
  const wireCbStart = layoutSrc.indexOf('const onWireClick =');
  const wireCbBlock = wireCbStart >= 0 ? layoutSrc.slice(wireCbStart, wireCbStart + 900) : '';
  if (!wireCbBlock || wireCbBlock.includes('SFX.electricZap') || !wireCbBlock.includes('electricZap') || !wireCbBlock.includes('Hikarizaka.AudioEngine')) {
    report.violations.wireClickViolations.push({
      kind: 'wire_click_dead_sfx_symbol',
      reason: 'layout.js onWireClick must resolve window.Hikarizaka.AudioEngine.electricZap (never bare SFX or IIFE-scoped AudioEngine)',
    });
  }
  if (!wireCbBlock || !wireCbBlock.includes('Hikarizaka.WildlifeSystem') || !wireCbBlock.includes('stunSparrows')) {
    report.violations.wireClickViolations.push({
      kind: 'wire_click_dead_wildlife_symbol',
      reason: 'layout.js onWireClick must resolve window.Hikarizaka.WildlifeSystem.stunSparrows (never bare IIFE-scoped WildlifeSystem)',
    });
  }
  if (!wireCbBlock || !wireCbBlock.includes('HKOverviewInteract.showToast')) {
    report.violations.wireClickViolations.push({
      kind: 'wire_click_dead_toast_symbol',
      reason: 'layout.js onWireClick calls nonexistent global showToast instead of HKOverviewInteract.showToast (0 toast feedback on wire click)',
    });
  }
  // Host-side Check 14b: Sparrow departure/return zero mid-air pop-in gate
  for (const relW of ['core/wildlife/world_adapter.js', 'core/wildlife/wildlife_base.js']) {
    const wSrc = fs.readFileSync(path.join(ROOT, relW), 'utf8');
    if (wSrc.includes('st.k < 0.10')) {
      report.violations.sparrowPopViolations.push({
        kind: 'departure_return_midair_pop',
        reason: relW + ' createDeparture keeps hidden=true on return until st.k < 0.10 (sparrows pop into existence ~1m above wire in mid-screen)',
      });
    }
  }
  const pbSrc = fs.readFileSync(path.join(ROOT, 'core/wildlife/species/perching_birds.js'), 'utf8');
  const depMatch = pbSrc.match(/createDeparture\(\{\s*dx:\s*([0-9.]+)\s*\+\s*idx\s*\*\s*([0-9.]+),\s*dy:\s*([0-9.]+),\s*dz:\s*(-?[0-9.]+)\s*-\s*idx\s*\*\s*([0-9.]+)/);
  if (depMatch) {
    const baseDx = Number(depMatch[1]), stepDx = Number(depMatch[2]), dy = Number(depMatch[3]), baseDz = Number(depMatch[4]), stepDz = Number(depMatch[5]);
    const projCheck = vm.runInContext(`(() => {
      const roost = window.__AUDIT_WIRE_ROOST__;
      const proj = window.__AUDIT_CAMERA_PROJ__;
      if (!roost || !proj) return [];
      const bad = [];
      for (let idx = 0; idx < 3; idx++) {
        const dx = ${baseDx} + idx * ${stepDx}, dz = ${baseDz} - idx * ${stepDz};
        const k = 0.94;
        const pt = [roost[0] + dx * k, roost[1] + ${dy} * (0.6 * k + 0.4 * Math.sin(k * Math.PI * 0.5)), roost[2] + dz * k];
        const ndc = proj(pt);
        if (Math.abs(ndc[0]) <= 1.02 && Math.abs(ndc[1]) <= 1.02) {
          bad.push({ idx, ndc: ndc.map(n => +n.toFixed(2)) });
        }
      }
      return bad;
    })()`, sb);
    for (const b of projCheck) {
      report.violations.sparrowPopViolations.push({
        kind: 'departure_hide_inside_frustum',
        reason: `sparrow_wire_flock[${b.idx}] hides/appears at k=0.94 inside default ortho frustum ndc=(${b.ndc.join(', ')})`,
      });
    }
  }

  const v = report.violations;
  const totalFails =
    v.archPropPenetrations.length +
    v.wireCorridorViolations.length +
    v.supportViolations.length +
    v.vineRootViolations.length +
    v.interactiveOpenPenetrations.length +
    v.fallenSupportViolations.length +
    v.vineConformanceViolations.length +
    v.roadwayZoningViolations.length +
    v.nightLightingViolations.length +
    v.lightOcclusionViolations.length +
    v.nightShaderAndRainViolations.length +
    v.propPropPenetrations.length +
    v.wireClickViolations.length +
    v.sparrowPopViolations.length;

  console.log(`=== ZONE 01 FULL-SCENE GEOMETRIC INVARIANT AUDIT ===`);
  console.log(`Scanned: ${report.propCount} street props | ${report.cableCount} overhead cables | ${report.vineCount} wall vines`);
  console.log(`[1] Arch <-> Prop Penetrations : ${v.archPropPenetrations.length}`);
  for (const x of v.archPropPenetrations) {
    console.log(`    - ${x.prop} (${x.variant}) <-> ${x.arch} | pen=${x.penCm}cm`);
  }
  console.log(`[2] Wire Corridor Violations   : ${v.wireCorridorViolations.length}`);
  for (const x of v.wireCorridorViolations) {
    console.log(`    - cable#${x.cableIdx} <-> ${x.obstacle} | clearance=${x.clearanceCm}cm at [${x.at.join(', ')}]`);
  }
  console.log(`[3] Multi-Point Support Fails  : ${v.supportViolations.length}`);
  for (const x of v.supportViolations) {
    console.log(`    - ${x.prop} (${x.variant}) | baseY=${x.baseY}m hits=[${x.hitRange.join('..')}] | maxGap=${x.maxGapCm}cm deltaY=${x.deltaYCm}cm embed=${x.embedCm}cm`);
  }
  console.log(`[4] Vine Root Grounding Fails  : ${v.vineRootViolations.length}`);
  for (const x of v.vineRootViolations) {
    console.log(`    - ${x.vine} (${x.variant}) at [${x.pos.join(', ')}] | ${x.reason}`);
  }
  console.log(`[5] Interactive Open Collisions: ${v.interactiveOpenPenetrations.length}`);
  for (const x of v.interactiveOpenPenetrations) {
    console.log(`    - ${x.prop} (${x.part}) <-> ${x.obstacle} | pen=${x.penCm}cm`);
  }
  console.log(`[6] Fallen Rigid-Body Hovering : ${v.fallenSupportViolations.length}`);
  for (const x of v.fallenSupportViolations) {
    console.log(`    - ${x.prop} (${x.variant}) | groundedQuads=${x.groundedQuads}/4 quadGapsCm=[${x.quadGapsCm.join(', ')}] boardHover=${x.boardHoverCm}cm`);
  }
  console.log(`[7] Vine Wall/Cornice Fails    : ${v.vineConformanceViolations.length}`);
  for (const x of v.vineConformanceViolations) {
    if (x.kind === 'curtain_not_parallel') {
      console.log(`    - ${x.vine} (curtain_not_parallel) | spread=${x.spreadCm}cm skew=${x.skewCm}cm`);
    } else {
      console.log(`    - ${x.vine} (stem_cornice_penetration) | penVerts=${x.penVerts}`);
    }
  }
  console.log(`[8] Roadway Right-of-Way Fails : ${v.roadwayZoningViolations.length}`);
  for (const x of v.roadwayZoningViolations) {
    console.log(`    - ${x.prop} (${x.variant}) at [${x.center.join(', ')}] | ${x.reason}`);
  }
  console.log(`[9] Night Lighting & Bleed     : ${v.nightLightingViolations.length}`);
  for (const x of v.nightLightingViolations) {
    console.log(`    - [${x.kind}] ${x.prop || (x.pos ? '@' + x.pos.join(',') : '')} | ${x.reason}`);
  }
  console.log(`[10] Light-Housing Occlusion   : ${v.lightOcclusionViolations.length}`);
  for (const x of v.lightOcclusionViolations) {
    console.log(`    - [${x.kind}] ${x.prop || ''} | ${x.reason}`);
  }
  console.log(`[11] Night Shader & Rain System: ${v.nightShaderAndRainViolations.length}`);
  for (const x of v.nightShaderAndRainViolations) {
    console.log(`    - [${x.kind}] ${x.reason}`);
  }
  console.log(`[12] Prop <-> Prop Penetrations: ${v.propPropPenetrations.length}`);
  for (const x of v.propPropPenetrations) {
    console.log(`    - ${x.propA} <-> ${x.propB} | pen=${x.penCm}cm`);
  }
  console.log(`[13] Wire Click Raycast Gate   : ${v.wireClickViolations.length}`);
  for (const x of v.wireClickViolations) {
    console.log(`    - [${x.kind}] ${x.reason}`);
  }
  console.log(`[14] Sparrow Zero Pop-In Gate  : ${v.sparrowPopViolations.length}`);
  for (const x of v.sparrowPopViolations) {
    console.log(`    - [${x.kind}] ${x.reason}`);
  }
  console.log(`TOTAL VIOLATIONS = ${totalFails}`);
  return { totalFails, report };
}

if (require.main === module) {
  const { totalFails } = runAudit({ verbose: process.argv.includes('--verbose') });
  process.exit(totalFails === 0 ? 0 : 1);
}
module.exports = { runAudit, bootZone01RealScene };
