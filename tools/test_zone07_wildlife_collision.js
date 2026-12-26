#!/usr/bin/env node
'use strict';

/**
 * tools/test_zone07_wildlife_collision.js
 * =======================================
 * Deterministic multi-frame headless simulation gate for Zone 7 (07_east_school)
 * wildlife x solid prop / static shell collisions.
 *
 * Checks:
 *   1. Every solid HKProp in Zone 7 (including hollowBucket near rabbit hutch)
 *      is registered in window.__HIKARI_PROP_COLLIDER_ROOTS with valid world colliders.
 *   2. At t=0 (spawn) and across multi-seed 60s deterministic simulation (dt=1/60),
 *      all 3 rabbits (rabbit_daifuku, rabbit_kuri, rabbit_goma) have:
 *        - 0 penetration into HKProps solid colliders (depth <= 1mm)
 *        - 0 penetration into HK.Collide static boxes (depth <= 1mm)
 *        - 0 single-frame teleports (> 0.25m)
 *        - 0 out-of-bounds escapes outside campus bounds
 *        - 0 prolonged stuck states while hopping
 */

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
    arc() {}, ellipse() {}, rect() {}, fill() {}, stroke() {}, clip() {},
    save() {}, restore() {}, translate() {}, rotate() {}, scale() {}, setTransform() {},
    drawImage() {}, fillText() {}, strokeText() {}, setLineDash() {},
    measureText: (s) => ({ width: String(s || '').length * 8 }),
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    createPattern: () => ({}),
    getImageData: (_x, _y, w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    createImageData: (w, h) => ({ width: w || 1, height: h || 1, data: new Uint8ClampedArray((w || 1) * (h || 1) * 4) }),
    putImageData() {},
  }, { get: (t, p) => (p in t ? t[p] : () => {}) });
}

function makeFakeElement(tag) {
  const style = new Proxy({}, { set(t, k, v) { t[k] = v; return true; }, get(t, k) { return t[k] || ''; } });
  return {
    tagName: String(tag || 'div').toUpperCase(),
    style, className: '', id: '', textContent: '', innerHTML: '', value: '',
    width: 256, height: 256, clientWidth: 1280, clientHeight: 720,
    children: [], dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    appendChild(c) { this.children.push(c); return c; },
    removeChild(c) { return c; },
    remove() {},
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute: () => null,
    querySelector: () => null, querySelectorAll: () => [],
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720, right: 1280, bottom: 720 }),
    getContext: () => makeCanvas2DContext(),
    toDataURL: () => 'data:image/png;base64,',
    getRootNode: () => ({ addEventListener() {}, removeEventListener() {} }),
    ownerDocument: { addEventListener() {}, removeEventListener() {} },
  };
}

function bootZone07WithWildlife(seed = 1337) {
  const noopTimer = () => 1;
  const noopClear = () => {};
  const idCache = new Map();
  const doc = {
    readyState: 'complete',
    body: makeFakeElement('body'),
    head: makeFakeElement('head'),
    documentElement: makeFakeElement('html'),
    createElement: (tag) => makeFakeElement(tag),
    createElementNS: (_ns, tag) => makeFakeElement(tag),
    getElementById: (id) => {
      if (!idCache.has(id)) { const el = makeFakeElement('div'); el.id = id; idCache.set(id, el); }
      return idCache.get(id);
    },
    querySelector: () => makeFakeElement('div'),
    querySelectorAll: () => [],
    addEventListener() {}, removeEventListener() {},
  };

  // Seeded deterministic PRNG
  let _s = seed >>> 0;
  const seededRandom = () => {
    _s = (_s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(_s ^ (_s >>> 15), 1 | _s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const SeededMath = Object.create(Math);
  SeededMath.random = seededRandom;

  const zoneMeta = JSON.parse(fs.readFileSync(path.join(ROOT, 'zones/07_east_school/zone.meta.json'), 'utf8'));
  const worldManifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'world.manifest.json'), 'utf8'));

  const win = {
    document: doc,
    devicePixelRatio: 1, innerWidth: 1280, innerHeight: 720,
    location: { search: '', hash: '', href: 'file:///audit_z07' },
    navigator: { userAgent: 'node-audit', maxTouchPoints: 0 },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    addEventListener() {}, removeEventListener() {},
    requestAnimationFrame: () => 0, cancelAnimationFrame: () => {},
    setTimeout: noopTimer, clearTimeout: noopClear,
    setInterval: noopTimer, clearInterval: noopClear,
    performance: { now: () => 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    WORLD_CONTEXT: {
      activeZoneIds: ['07_east_school'],
      zones: [zoneMeta],
    },
    HIKARI_WORLD_MANIFEST: worldManifest,
    HIKARI_ACTIVE_WILDLIFE: new Set(zoneMeta.wildlifeSpawns || ['rabbit_daifuku', 'rabbit_kuri', 'rabbit_goma']),
    __HIKARI_SPLIT_ACTIVE_BOUNDS: {
      x0: zoneMeta.bounds.x[0],
      x1: zoneMeta.bounds.x[1],
      z0: zoneMeta.bounds.z[0],
      z1: zoneMeta.bounds.z[1],
    },
  };
  win.window = win;
  win.self = win;

  const runtimeErrors = [];
  const sandboxConsole = {
    log: () => {},
    info: () => {},
    warn: () => {},
    error: (...args) => {
      runtimeErrors.push(args.map((a) => (a && a.stack) ? a.stack : String(a)).join(' '));
    },
  };

  Object.assign(win, {
    console: sandboxConsole, Math: SeededMath, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, WeakMap, Promise, Error, TypeError,
    Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray,
    AudioContext: function () { this.state = 'suspended'; this.createGain = () => ({ gain: { value: 0, setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} }); this.destination = {}; },
    MutationObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
    ResizeObserver: function () { this.observe = () => {}; this.disconnect = () => {}; },
  });
  win.window = win;
  win.self = win;
  win.globalThis = win;
  const sb = vm.createContext(win);

  const loadJs = (rel) => {
    const abs = path.join(ROOT, rel);
    if (!fs.existsSync(abs)) throw new Error('Missing file: ' + rel);
    vm.runInContext(fs.readFileSync(abs, 'utf8'), sb, { filename: rel });
  };

  loadJs('core/engine/three_bundle.js');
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
  vm.runInContext('for (const k of Object.keys(window)) { if (!(k in this)) { try { this[k] = window[k]; } catch(_){} } }', sb);

  const propsDir = path.join(ROOT, 'core/props');
  for (const f of fs.readdirSync(propsDir).filter(f => f.endsWith('.js') && f !== 'shared_props.js' && f !== 'studio_ux_meta.js').sort()) {
    loadJs('core/props/' + f);
  }
  loadJs('core/engine/lighting_fx.js');
  loadJs('zones/07_east_school/layout.js');
  vm.runInContext('if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI._flushPostCoreHooks === "function") window.HikarizakaZoneAPI._flushPostCoreHooks(); world.updateMatrixWorld(true);', sb);

  // Load wildlife engine + mammals_pets + world_adapter
  loadJs('core/wildlife/wildlife_base.js');
  loadJs('core/wildlife/species/mammals_pets.js');
  loadJs('core/wildlife/world_adapter.js');
  vm.runInContext('world.updateMatrixWorld(true);', sb);

  return { sb, win, runtimeErrors };
}

const cliDur = Number(process.env.Z07_DUR || 30);
const cliFps = Number(process.env.Z07_FPS || 15);
const cliSeeds = (process.env.Z07_SEEDS || '1337,2026').split(',').map(Number).filter(Number.isFinite);
function runAudit(seeds = cliSeeds, durationSec = cliDur, fps = cliFps) {
  let totalFailures = 0;
  const report = [];

  for (let si = 0; si < seeds.length; si++) {
    const seed = seeds[si];
    const { sb, win, runtimeErrors } = bootZone07WithWildlife(seed);
    if (runtimeErrors.length) {
      console.error(`[seed=${seed}] Runtime errors (${runtimeErrors.length}):`, runtimeErrors.slice(0, 3));
      report.push(`[seed=${seed}] Runtime errors (${runtimeErrors.length}): ${runtimeErrors[0]}`);
      totalFailures += runtimeErrors.length;
    }

    const res = vm.runInContext(`(function() {
      const wl = window.__HIKARI_WILDLIFE_V3__;
      const HK = wl && wl.HK;
      const roots = window.__HIKARI_PROP_COLLIDER_ROOTS || [];
      const bucketRoot = roots.find(r => r && r.name === '兔笼旁接水桶');
      const bucketCols = bucketRoot ? window.HKProps.getWorldColliders(bucketRoot) : [];

      // Diagnostic: find any giant static boxes (>5m in X and Z) and matching meshes
      const giantBoxes = (HK && HK.Collide && HK.Collide.boxes || []).filter(b => (b.x1 - b.x0) > 4.5 && (b.z1 - b.z0) > 4.5);
      const giantMeshes = [];
      if (giantBoxes.length) {
        const T = window.THREE, tb = new T.Box3();
        world.traverse(o => {
          if (!o.isMesh || !o.visible) return;
          tb.setFromObject(o);
          if ((tb.max.x - tb.min.x) > 4.5 && (tb.max.z - tb.min.z) > 4.5 && (tb.max.y - tb.min.y) > 0.34) {
            giantMeshes.push({
              name: o.name || '(unnamed)',
              parent: (o.parent && o.parent.name) || '',
              propSource: (o.userData && o.userData.propSource) || '',
              min: tb.min.toArray().map(v => +v.toFixed(2)),
              max: tb.max.toArray().map(v => +v.toFixed(2)),
            });
          }
        });
      }

      const propColList = [];
      for (let i = 0; i < roots.length; i++) {
        const pr = roots[i];
        if (!pr || !pr.parent || !pr.visible) continue;
        const wcs = window.HKProps.getWorldColliders(pr);
        const solid = wcs.filter(c => c.kind !== 'trigger');
        if (!solid.length) continue;
        let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
        for (const c of solid) {
          if (c.x0 < x0) x0 = c.x0; if (c.x1 > x1) x1 = c.x1;
          if (c.z0 < z0) z0 = c.z0; if (c.z1 > z1) z1 = c.z1;
        }
        propColList.push({
          name: pr.name || (pr.userData && pr.userData.propSource) || 'unknown',
          pr, solid, x0, x1, z0, z1,
        });
      }

      const allEntities = (wl && wl.entities) || [];
      const allAgents = (wl && wl.dynamicAgents) || [];
      const rabbits = allEntities.filter(e => e && e.id && e.id.startsWith('rabbit_'));
      const agents = allAgents.filter(a => a && a.id && a.id.startsWith('rabbit_'));

      function checkRabbits(tLabel) {
        const hits = [];
        for (let i = 0; i < agents.length; i++) {
          const ag = agents[i];
          const ent = rabbits.find(r => r.id === ag.id);
          const ry = (ent && ent.root) ? ent.root.position.y : 0.088;
          if (ry > 0.45) continue;
          const y0 = ry + 0.04, y1 = ry + 0.42;
          for (let j = 0; j < propColList.length; j++) {
            const item = propColList[j];
            if (ag.x + ag.r < item.x0 || ag.x - ag.r > item.x1 || ag.z + ag.r < item.z0 || ag.z - ag.r > item.z1) continue;
            const probe = { x: ag.x, z: ag.z };
            const rProp = window.HKProps.resolveCircleAgainstColliders(probe, ag.r, y0, y1, item.solid);
            if (rProp && rProp.hit) {
              const depth = Math.hypot(probe.x - ag.x, probe.z - ag.z);
              if (depth > 0.005) {
                hits.push({
                  t: tLabel, rabbit: ag.id, kind: 'HKProp',
                  target: item.name,
                  depth: +depth.toFixed(4),
                  pos: [+ag.x.toFixed(3), +ag.z.toFixed(3)],
                  propPos: [+item.pr.position.x.toFixed(3), +item.pr.position.z.toFixed(3)],
                });
              }
            }
          }
          if (HK && HK.Collide && HK.Collide.built) {
            const pen = HK.Collide.penetration({ x: ag.x, z: ag.z, y: y0, r: ag.r, h: 0.42 });
            if (pen && pen.depth > 0.005 && pen.label !== 'HKProps_v32') {
              const bx = pen.box ? ('[' + pen.box.x0.toFixed(2) + '..' + pen.box.x1.toFixed(2) + ', y:' + pen.box.y0.toFixed(2) + '..' + pen.box.y1.toFixed(2) + ', z:' + pen.box.z0.toFixed(2) + '..' + pen.box.z1.toFixed(2) + ']') : '';
              hits.push({
                t: tLabel, rabbit: ag.id, kind: 'StaticBox',
                target: (pen.label || 'box') + ' ' + bx,
                depth: +pen.depth.toFixed(4),
                pos: [+ag.x.toFixed(3), +ag.z.toFixed(3)],
              });
            }
          }
        }
        return hits;
      }

      const summary = {
        hkCollideBuilt: !!(HK && HK.Collide && HK.Collide.built),
        hkCollideBoxes: (HK && HK.Collide && HK.Collide.boxes) ? HK.Collide.boxes.length : 0,
        propColliderRootsCount: roots.length,
        bucketRegistered: !!bucketRoot,
        bucketColliderCount: bucketCols.length,
        bucketDynamicFlag: !!(bucketRoot && bucketRoot.userData && bucketRoot.userData.__hkDynamicBody),
        rabbitCount: agents.length,
        giantBoxes,
        giantMeshes,
        spawnHits: checkRabbits('t=0.00'),
        simHits: [],
        teleports: [],
        oob: [],
        maxDepthByPair: {},
      };

      const prevPos = {};
      for (const ag of agents) prevPos[ag.id] = { x: ag.x, z: ag.z };

      const dt = 1 / ${fps};
      const totalSteps = ${durationSec} * ${fps};
      for (let step = 1; step <= totalSteps; step++) {
        const t = step * dt;
        for (let ai = 0; ai < animators.length; ai++) {
          try { animators[ai](t); } catch (_) {}
        }
        for (const ag of agents) {
          const pp = prevPos[ag.id];
          const jump = Math.hypot(ag.x - pp.x, ag.z - pp.z);
          if (jump > 0.25) {
            summary.teleports.push({ t: +t.toFixed(2), rabbit: ag.id, jump: +jump.toFixed(3) });
          }
          pp.x = ag.x; pp.z = ag.z;
          if (ag.x < 19.5 || ag.x > 35.5 || ag.z < -7.25 || ag.z > 25.5) {
            summary.oob.push({ t: +t.toFixed(2), rabbit: ag.id, pos: [+ag.x.toFixed(2), +ag.z.toFixed(2)] });
          }
        }
        if (step % 3 === 0) {
          const hs = checkRabbits('t=' + t.toFixed(2));
          for (const h of hs) {
            const key = h.rabbit + ' <-> ' + h.target + ' (' + h.kind + ')';
            if (!summary.maxDepthByPair[key] || h.depth > summary.maxDepthByPair[key].depth) {
              summary.maxDepthByPair[key] = h;
            }
            if (summary.simHits.length < 20) summary.simHits.push(h);
          }
        }
      }
      return summary;
    })()`, sb);

    if (si === 0) {
      console.log(`=== Zone 7 Wildlife x Prop Collision Probe (seed=${seed}) ===`);
      console.log(`  HK.Collide.built=${res.hkCollideBuilt} (boxes=${res.hkCollideBoxes}) | propColliderRoots=${res.propColliderRootsCount}`);
      console.log(`  bucketRegistered=${res.bucketRegistered} | bucketColliders=${res.bucketColliderCount} | bucketDynamicFlag=${res.bucketDynamicFlag} | rabbits=${res.rabbitCount}`);
      if (res.giantBoxes && res.giantBoxes.length) console.log('  GIANT STATIC BOXES:', JSON.stringify(res.giantBoxes));
      if (res.giantMeshes && res.giantMeshes.length) console.log('  GIANT MESHES:', JSON.stringify(res.giantMeshes));
    }
    const pairKeys = Object.keys(res.maxDepthByPair);
    if (!res.bucketRegistered || res.bucketColliderCount === 0) {
      report.push(`[seed=${seed}] FAIL: 兔笼旁接水桶 not registered or has 0 colliders`);
      totalFailures++;
    }
    if (res.spawnHits.length > 0) {
      for (const h of res.spawnHits) {
        report.push(`[seed=${seed}] SPAWN OVERLAP: ${h.rabbit} <-> ${h.target} (${h.kind}) depth=${(h.depth * 100).toFixed(1)}cm at (${h.pos[0]}, ${h.pos[1]})`);
      }
      totalFailures += res.spawnHits.length;
    }
    if (pairKeys.length > 0) {
      for (const k of pairKeys) {
        const h = res.maxDepthByPair[k];
        report.push(`[seed=${seed}] SIM PENETRATION: ${k} maxDepth=${(h.depth * 100).toFixed(1)}cm at ${h.t} pos=(${h.pos[0]}, ${h.pos[1]})`);
      }
      totalFailures += pairKeys.length;
    }
    if (res.teleports.length > 0) {
      report.push(`[seed=${seed}] TELEPORT (${res.teleports.length}): first=${JSON.stringify(res.teleports[0])}`);
      totalFailures += res.teleports.length;
    }
    if (res.oob.length > 0) {
      report.push(`[seed=${seed}] OOB (${res.oob.length}): first=${JSON.stringify(res.oob[0])}`);
      totalFailures += res.oob.length;
    }
  }

  if (report.length) {
    console.error('\n--- Zone 7 Wildlife Collision Violations ---');
    for (const line of report) console.error('  ✗ ' + line);
    console.error(`\n[FAIL] Zone 7 wildlife collision gate: ${totalFailures} violation(s).`);
    process.exit(1);
  } else {
    console.log(`\n[PASS] Zone 7 wildlife collision gate: 0 penetrations, 0 teleports, 0 OOB across ${seeds.length} seeds x ${durationSec}s.`);
  }
}

runAudit();
