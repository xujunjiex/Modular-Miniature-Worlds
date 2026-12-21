#!/usr/bin/env node
/**
 * tools/hk_node_sandbox.js — Three.js + HKProps 无头 Node.js 沙箱唯一事实来源 (SSOT)
 * ===================================================================================
 * 被 tools/test_pack_isolation.js 与 tools/props_studio.py (--ingest 冒烟门禁) 共同复用，
 * 彻底消灭两套沙箱桩代码漂移，并禁用真实 setInterval/setTimeout 以杜绝 Node 事件循环挂死。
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

function makeFakeElement(tag) {
  return {
    tagName: String(tag || 'DIV').toUpperCase(),
    width: 256,
    height: 256,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    getContext: () => makeCanvas2DContext(),
    addEventListener() {},
    removeEventListener() {},
    appendChild() {},
    remove() {},
    querySelector: () => null,
    querySelectorAll: () => [],
  };
}

/**
 * 创建隔离的 Three.js + HKProps VM 沙箱。
 * 注意：setInterval / setTimeout 均为无泄漏 no-op 句柄，防止任何包注册定时器导致进程挂起。
 */
function createHKThreeSandbox(options) {
  const opts = options || {};
  const rootDir = opts.rootDir || ROOT;
  const threeCode = opts.threeCode || fs.readFileSync(path.join(rootDir, 'core/engine/three_bundle.js'), 'utf8');
  const sharedCode = opts.sharedCode || fs.readFileSync(path.join(rootDir, 'core/props/shared_props.js'), 'utf8');

  let fakeTimerId = 1;
  const noopTimer = () => fakeTimerId++;
  const noopClear = () => {};

  const doc = {
    readyState: 'complete',
    createElement: (tag) => makeFakeElement(tag),
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {},
    removeEventListener() {},
    body: { appendChild() {} },
    head: { appendChild() {} },
  };

  const win = {
    document: doc,
    devicePixelRatio: 1,
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
    setTimeout: noopTimer,
    clearTimeout: noopClear,
    setInterval: noopTimer,
    clearInterval: noopClear,
    performance: { now: () => Date.now() },
  };
  win.window = win;
  win.self = win;

  const sb = vm.createContext({
    window: win,
    self: win,
    globalThis: win,
    document: doc,
    console,
    Math, Date, JSON, Array, Object, Number, String, Boolean, RegExp, Map, Set, WeakMap, Promise, Error, TypeError,
    Float32Array, Uint8Array, Uint16Array, Uint32Array, Int32Array, Uint8ClampedArray,
    performance: win.performance,
    setTimeout: noopTimer,
    clearTimeout: noopClear,
    setInterval: noopTimer,
    clearInterval: noopClear,
    requestAnimationFrame: () => 0,
    cancelAnimationFrame: () => {},
  });

  vm.runInContext(threeCode, sb, { filename: 'three_bundle.js' });
  vm.runInContext(`
const T = DioramaThree.THREE;
const THREE = T;
window.THREE = T;
window.T = T;
const TAU = Math.PI * 2, UP = new T.Vector3(0, 1, 0), V = (x, y, z) => new T.Vector3(x, y, z);
const mix = (a, b, t) => a + (b - a) * t, clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const toonRamp = new T.DataTexture(new Uint8Array([73, 99, 143, 189, 226, 255]), 6, 1, T.RedFormat);
const globalSnowUniform = { value: 0.0 };
const globalWeatherUniforms = {
  uWindTime: { value: 0.0 }, uWindStrength: { value: 0.15 }, uRainLevel: { value: 0.0 },
  uWetness: { value: 0.0 }, uWindDir: { value: new T.Vector2(0.92, 0.39) },
  uSnowCover: globalSnowUniform, uStudioSnow: globalSnowUniform, uNightMix: { value: 0.0 },
};
window.HKWeatherUniforms = globalWeatherUniforms;
const applyHKSnowV2Shader = () => {};
const toon = (color, opts = {}) => new T.MeshToonMaterial({ color: color != null ? color : 0xffffff, gradientMap: toonRamp, side: opts.side != null ? opts.side : T.FrontSide, transparent: !!opts.transparent, opacity: opts.opacity != null ? opts.opacity : 1 });
const toonMat = (color, opts) => toon(color, opts);
const mkMat = (color, opts) => toon(color, opts);
const mkMetal = (color, opts) => new T.MeshStandardMaterial(Object.assign({ color: color != null ? color : 0x888888, metalness: 0.7, roughness: 0.35 }, opts || {}));
const lineInk = new T.LineBasicMaterial({ color: 0x38433f });
const crackInk = new T.LineBasicMaterial({ color: 0x4b4a42 });
const smoothStone = new T.SphereGeometry(1, 10, 8);
const pebbleShape = new T.IcosahedronGeometry(1, 1);
const M = {
  base: toon(0x525750), soil: toon(0x73634b), earth: toon(0x887c62), slab: toon(0xb5b7ac),
  concrete: toon(0x9ea299), mortar: toon(0x8d9087), broken: toon(0x8c8d84), dust: toon(0xa69c84),
  asphalt: toon(0x5d6464), cold: toon(0x889493), dark: toon(0x2f3534), rubber: toon(0x363b3a),
  steel: toon(0x7d8684), rust: toon(0x8b5339), red: toon(0xb64b3c), coral: toon(0xd1613b),
  yellow: toon(0xdcb44e), cream: toon(0xeae2cd), paper: toon(0xddd3b8), wood: toon(0x8d6947),
  oak: toon(0xa68056), root: toon(0x6d543c), rootDark: toon(0x4f3c2b), brick: toon(0x9c553f),
  pane: toon(0x6e8b92), glass: toon(0xaac0c4),
};
let _s = 42;
const random = () => { _s = (_s * 16807) % 2147483647; return (_s - 1) / 2147483646; };
const range = (a, b) => a + (b - a) * random();
const pick = (a) => a[Math.floor(random() * a.length)];
const group = (p, x=0, y=0, z=0, n='') => { const g = new T.Group(); g.position.set(x,y,z); if (n) g.name=n; if (p) p.add(g); return g; };
const mesh = (geo, mat, p) => { const m = new T.Mesh(geo, mat); if (p) p.add(m); return m; };
const outline = (o) => o;
const box = (p, mat, x, y, z, w, h, d) => { const m = mesh(new T.BoxGeometry(w,h,d), mat, p); m.position.set(x,y,z); return m; };
const rounded = (p, mat, x, y, z, w, h, d) => box(p, mat, x, y, z, w, h, d);
const ellipsoid = (p, mat, x, y, z, rx, ry, rz, geo=smoothStone) => { const m = mesh(geo, mat, p); m.position.set(x,y,z); m.scale.set(rx,ry,rz); return m; };
const cobble = (p, x, y, z, s, mat, flat=0.55) => ellipsoid(p, mat || toon(0x7c7b72), x, y, z, s, s * flat, s);
const foliageBuffer = () => ({ positions: [], normals: [], colors: [] });
const leaf = (buf, a, b, w, col, up) => {
  const c = (col && col.isColor) ? col : new T.Color(col || 0x528d45);
  const mid = a.clone().lerp(b, 0.5).addScaledVector(up || UP, w * 0.25);
  buf.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, mid.x + w, mid.y, mid.z);
  buf.normals.push(0, 1, 0, 0, 1, 0, 0, 1, 0);
  buf.colors.push(c.r, c.g, c.b, c.r, c.g, c.b, c.r, c.g, c.b);
};
const flower = (buf, pos, r, col) => leaf(buf, pos, pos.clone().add(V(r, r * 0.5, 0)), r, col, UP);
const flushLeaves = (buf, mat, parent, cast = true) => {
  if (!buf || !buf.positions || !buf.positions.length) return null;
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(buf.positions, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(buf.normals, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(buf.colors, 3));
  const m = mesh(g, mat || toon(0xffffff, { vertices: true, side: T.DoubleSide }), parent);
  m.castShadow = !!cast;
  return m;
};
const leafM = toon(0xffffff, { vertices: true, side: T.DoubleSide });
const bloomM = toon(0xffffff, { vertices: true, side: T.DoubleSide });
const stemM = toon(0x4f6d3b);
const fernGreens = [new T.Color(0x3a6d3b), new T.Color(0x528d45), new T.Color(0x6ea84d), new T.Color(0x8bc05a)];
const cylinder = (p, mat, a, b, r, sides=8) => { const va=V(...a), vb=V(...b), dir=vb.clone().sub(va), len=Math.max(0.001, dir.length()), m=mesh(new T.CylinderGeometry(r,r,len,sides), mat, p); m.position.copy(va).lerp(vb,0.5); m.quaternion.setFromUnitVectors(UP, dir.normalize()); return m; };
const torus = (p, mat, x, y, z, r, t, s=16) => { const m = mesh(new T.TorusGeometry(r,t,8,s), mat, p); m.position.set(x,y,z); return m; };
const curve = (p, mat, pts, r, st=10, sd=6) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3(pts.map(q=>V(...q))), st, r, sd, false), mat, p);
const taper = (p, mat, pts, rs, o={}) => curve(p, mat, pts, (Array.isArray(rs)?rs[0]:rs)||0.02, o.steps||10, o.sides||6);
const imageTexture = (w, h, fn) => { const cv = document.createElement('canvas'); cv.width=w; cv.height=h; if (typeof fn === 'function') fn(cv.getContext('2d'), w, h); return new T.CanvasTexture(cv); };
const vintagePrint = (w, h, fn) => imageTexture(w || 128, h || 128, fn);
const plaque = (p, w, h, x, y, z, tx) => { const m = mesh(new T.PlaneGeometry(w,h), new T.MeshBasicMaterial({ map: tx }), p); m.position.set(x,y,z); return m; };
const buildLatheBottle = (p, mat, x, y, z, o={}) => cylinder(p, mat, [x,y,z], [x,y+(o.h||0.25),z], o.r||0.045, 10);
const buildHollowBucket = (p, mat, o={}) => cylinder(p, mat, [0,0,0], [0,o.h||0.28,0], o.rTop||0.16, 12);
window.toon = toon; window.toonMat = toonMat; window.mkMat = mkMat; window.mkMetal = mkMetal; window.vintagePrint = vintagePrint;
`, sb, { filename: 'hk_sandbox_prelude.js' });

  vm.runInContext(sharedCode, sb, { filename: 'core/props/shared_props.js' });
  vm.runInContext('var HKProps = window.HKProps;', sb, { filename: 'hk_bind_props.js' });
  return sb;
}

/**
 * 按顺序在沙箱中执行脚本数组 [[name, code], ...]；自动桥接 hk_bridge_water 暴露的 arbitraryGeometry。
 */
function runBundleInSandbox(sb, scriptPairs) {
  for (const [name, code] of scriptPairs) {
    vm.runInContext(code, sb, { filename: String(name).endsWith('.js') ? String(name) : `${name}.js` });
    if (String(name).includes('water_bridge') || String(name).includes('hk_bridge_water')) {
      vm.runInContext('var arbitraryGeometry = window.arbitraryGeometry;', sb, { filename: 'hk_bridge_water_bind.js' });
    }
  }
  return sb;
}

module.exports = {
  ROOT,
  makeCanvas2DContext,
  createHKThreeSandbox,
  runBundleInSandbox,
};
