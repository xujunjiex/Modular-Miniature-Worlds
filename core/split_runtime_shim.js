// ============================================================================
// [HIKARIZAKA SPLIT RUNTIME SHIM v2.1]
// 仅在 split.py 导出单区/局部预览与扩展包时注入（全量 merge 时不注入）。
// 核心设计原则：
//   - 全程包裹在 IIFE 内，所有兜底符号均以 window.<name> 可配置属性挂载，绝不使用
//     顶层 var/const/let，从而保证后续独立 <script> 中的任意区块（01~07 及新区）
//     声明同名 const/function 时零 SyntaxError 冲突且平滑覆盖兜底桩；
//   - 补全真实 EM 材质表与 01 区公共建筑/植被构建器，确保 02~06 区脱离 01 区独立
//     拆分时仍能 100% 渲染真实几何；
//   - 修复单区碰撞盒调试器(B)、HK.Collide.boxes 过滤、相机 0/Home 复位与残余树叶合批。
// ============================================================================
(function initSplitRuntimeShim() {
  'use strict';
  window.HIKARI_SPLIT_MODE = true;

  const def = (name, val) => {
    if (typeof window[name] === 'undefined') window[name] = val;
  };
  const defLazy = (name, factory) => {
    if (typeof window[name] === 'undefined') window[name] = factory();
  };

  // 保护 shapeGeometry：单区模式下空水体多边形不触发 Three.Shape 空数组异常
  if (typeof window.shapeGeometry === 'function' || typeof shapeGeometry === 'function') {
    const __origShapeGeometry = shapeGeometry;
    window.__safeShapeGeometry = function (points, holes = []) {
      if (!points || points.length < 3) return new T.BufferGeometry();
      return __origShapeGeometry(points, holes);
    };
  }

  // 单区模式安全动画调度：隔离未加载邻区在 systems_core 中遗留的局部动画回调
  if (typeof animators !== 'undefined' && Array.isArray(animators) && !animators.__splitWrapped) {
    const __rawAnimPush = animators.push.bind(animators);
    animators.push = function (...fns) {
      return __rawAnimPush(...fns.map(fn => (t) => { try { fn(t); } catch (_e) {} }));
    };
    animators.__splitWrapped = true;
  }

  // 1. 离屏安全桩容器（不加入 scene，仅用于承接未加载区块在 systems_core 中的引用）
  const __dummyRoot = new T.Group();
  const __makeDummy = (name) => {
    const g = new T.Group();
    g.name = '__stub_' + name;
    __dummyRoot.add(g);
    return g;
  };
  const __makeDummyLight = () => new T.PointLight(0xffffff, 0, 1, 1.5);

  // 2. 真实植被原语、核心材质表与 01 区公共构造器（仅当 01 区未加载时兜底生效）
  defLazy('vegetation', () => {
    const g = group(world, 0, 0, 0, '单区植被容器');
    staticRoots.push(g);
    return g;
  });
  defLazy('effects', () => group(world, 0, 0, 0, '单区特效容器'));
  defLazy('extRoot', () => {
    const g = group(world, 0, 0, 0, '单区扩展根');
    staticRoots.push(g);
    return g;
  });
  defLazy('extGround', () => group(window.extRoot, 0, 0, 0, '扩展地层与街道'));
  defLazy('eastScene', () => {
    const g = group(world, 0, 0, 0, '东侧扩展区_静态');
    staticRoots.push(g);
    return g;
  });
  defLazy('eastDynamic', () => group(world, 0, 0, 0, '东侧扩展区_动态'));
  defLazy('westScene', () => {
    const g = group(world, 0, 0, 0, '西侧里山神社_静态');
    staticRoots.push(g);
    return g;
  });
  defLazy('westDynamic', () => group(world, 0, 0, 0, '西侧里山神社_动态'));

  defLazy('leafM', () => toon(0xffffff, { paint: 'leaf', wind: .022, vertices: true, side: T.DoubleSide }));
  defLazy('crownM', () => toon(0xffffff, { paint: 'leaf', wind: .057, vertices: true, side: T.DoubleSide }));
  defLazy('canopyM', () => toon(0xffffff, { paint: 'canopy', wind: .057, vertices: true }));
  defLazy('stemM', () => toon(0x527541, { paint: 'wood' }));
  defLazy('greens', () => [0x30654b, 0x397e53, 0x4a9454, 0x569e5a, 0x6fae61, 0x89b866, 0xb0ce81].map(c => new T.Color(c)));
  defLazy('fernGreens', () => [0x397d4d, 0x4f9c56, 0x68ab55, 0x87b858, 0xb5cd70].map(c => new T.Color(c)));
  defLazy('roseColors', () => [0xa34571, 0xbb547d, 0xce5e87, 0xdd7f9a, 0xef9baa, 0xe8aeab].map(c => new T.Color(c)));
  defLazy('creamPetal', () => new T.Color(0xf5e8ba));
  defLazy('softYellow', () => new T.Color(0xf2c855));
  defLazy('whitePetal', () => new T.Color(0xf6f1d2));
  defLazy('berryPetal', () => new T.Color(0xbf678e));
  defLazy('mossM', () => [0x56734b, 0x67894a, 0x7a9849, 0x90a852].map(c => toon(c, { paint: 'soil' })));
  defLazy('floorLeaves', () => ({ positions: [], colors: [] }));
  defLazy('blossoms', () => ({ positions: [], colors: [] }));
  defLazy('extLeaves', () => ({ positions: [], colors: [] }));
  defLazy('extBlossoms', () => ({ positions: [], colors: [] }));
  defLazy('bookColors', () => [M.jade, M.red, M.oak, M.cream, M.cold, M.steel]);
  defLazy('bottleColors', () => [0xe6ae63, 0x86bab2, 0xc57a68, 0x8ca77a, 0xd2d5a7].map(c => toon(c, { paint: 'rust' })));
  defLazy('curtainMaterials', () => [
    toon(0xd5c7a7, { paint: 'tile', side: T.DoubleSide, vertices: true }),
    toon(0xa38d63, { paint: 'tile', side: T.DoubleSide, vertices: true }),
  ]);
  defLazy('interiorPlacard', () => vintagePrint('水辺の町', '窓をあけよう', '#ddd0ac', '#785746', true, 280, 360));

  def('foliageBuffer', function () { return { positions: [], colors: [] }; });
  def('triangle', function (buffer, a, b, c, color, brightness = 1) {
    buffer.positions.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
    for (let i = 0; i < 3; i++) buffer.colors.push(color.r * brightness, color.g * brightness, color.b * brightness);
  });
  def('flushLeaves', function (buffer, material, parent = window.vegetation, cast = true) {
    if (!buffer || !buffer.positions || !buffer.positions.length) return;
    const object = mesh(arbitraryGeometry(buffer.positions, null, buffer.colors), material, parent, cast);
    object.name = '叶片';
    return object;
  });
  def('leaf', function (buffer, origin, tip, width, color, normal = UP, form = 'point') {
    const vector = tip.clone().sub(origin);
    const across = new T.Vector3().crossVectors(normal, vector).normalize();
    if (across.lengthSq() < .1) across.set(1, 0, 0);
    const bend = new T.Vector3().crossVectors(vector, across).normalize();
    const rounded = form === 'round', heart = form === 'ivy';
    const broadAt = rounded ? .45 : heart ? .28 : .42;
    const lower = origin.clone().addScaledVector(vector, broadAt).addScaledVector(across, -width * .50).addScaledVector(bend, -width * .06);
    const upper = origin.clone().addScaledVector(vector, broadAt).addScaledVector(across, width * .50).addScaledVector(bend, -width * .06);
    const shoulderA = origin.clone().addScaledVector(vector, rounded ? .80 : .73).addScaledVector(across, -width * .38);
    const shoulderB = origin.clone().addScaledVector(vector, rounded ? .80 : .73).addScaledVector(across, width * .38);
    const apex = origin.clone().addScaledVector(vector, .53).addScaledVector(bend, width * .155);
    if (heart) {
      const lobeA = origin.clone().addScaledVector(vector, .12).addScaledVector(across, -width * .37).addScaledVector(bend, width * .055);
      const lobeB = origin.clone().addScaledVector(vector, .12).addScaledVector(across, width * .37).addScaledVector(bend, width * .055);
      window.triangle(buffer, origin, lobeA, apex, color, .89); window.triangle(buffer, lobeA, lower, apex, color, .91);
      window.triangle(buffer, origin, apex, lobeB, color, .96); window.triangle(buffer, lobeB, apex, upper, color, 1.02);
    } else {
      window.triangle(buffer, origin, lower, apex, color, .88); window.triangle(buffer, origin, apex, upper, color, .96);
    }
    window.triangle(buffer, lower, shoulderA, apex, color, .93); window.triangle(buffer, shoulderA, tip, apex, color, 1.00);
    window.triangle(buffer, upper, apex, shoulderB, color, 1.02); window.triangle(buffer, shoulderB, apex, tip, color, 1.07);
  });
  def('tuft', function (parent, x, y, z, size = .4, rich = false) {
    const output = parent || window.floorLeaves;
    const count = rich ? 15 : 10;
    const hue = range(0, 1);
    for (let i = 0; i < count; i++) {
      const axis = range(0, TAU), height = size * range(.31, 1.11), outward = size * range(.18, .73);
      const start = V(x + range(-.045, .045) * size, y, z + range(-.045, .045) * size);
      const tip = start.clone().add(V(Math.cos(axis) * outward, height, Math.sin(axis) * outward));
      const color = window.greens[clamp(Math.floor(hue * 3 + i % 4), 1, 6)];
      window.leaf(output, start, tip, size * range(.045, .119), color, V(Math.cos(axis), .50, Math.sin(axis)));
    }
  });
  def('fern', function (x, y, z, size = .65, buffer = window.floorLeaves, parent = window.vegetation) {
    const offset = range(0, TAU), fronds = Math.floor(range(5, 8));
    for (let i = 0; i < fronds; i++) {
      const a = i * TAU / fronds + offset + range(-.27, .27);
      const spread = size * range(.55, 1.03), rise = size * range(.46, .85);
      const f = (p) => V(x + Math.cos(a) * p * spread, y + Math.sin(p * 1.83) * rise, z + Math.sin(a) * p * spread);
      const arm = V(-Math.sin(a), .03, Math.cos(a));
      curve(parent, window.stemM, [f(0), f(.3), f(.60), f(.82), f(1)].map(p => p.toArray()), .010 * size, 8, 4);
      const color = pick(window.fernGreens.slice(1));
      for (let j = 0; j < 10; j++) {
        const k = .11 + j * .084, origin = f(k), w = (Math.sin(k * Math.PI) * .24 + .025) * size * (1 - .37 * k);
        for (const side of [-1, 1]) window.leaf(buffer, origin, f(k + .1).addScaledVector(arm, w * side).add(V(0, -.035 * size, 0)), w * .55, color, UP, 'point');
      }
      window.leaf(buffer, f(.88), f(1.09), size * .07, window.fernGreens[4]);
    }
  });
  def('flowers', function (x, y, z, size = .45, style = 'daisy', buffer = window.blossoms, parent = window.vegetation) {
    const count = Math.ceil(range(4, 10));
    for (let i = 0; i < count; i++) {
      const a = range(0, TAU), radius = size * range(.12, .77);
      const top = V(x + Math.cos(a) * radius, y + size * range(.30, 1), z + Math.sin(a) * radius);
      const start = V(x + range(-.11, .11) * size, y, z + range(-.11, .11) * size);
      cylinder(parent, window.stemM, start.toArray(), top.toArray(), .008 * size / .4, 4);
      window.leaf(parent === window.vegetation ? window.floorLeaves : buffer, start.clone().lerp(top, .42), start.clone().lerp(top, .55).add(V(radius * .55, .01, -radius * .49)), radius * .32, pick(window.fernGreens), UP);
      const normal = V(range(-.37, .37), 1, range(-.37, .37)).normalize();
      const bloom = size * range(.13, .21), rotation = range(0, TAU);
      const petals = style === 'daisy' ? 7 : 5;
      const color = style === 'daisy' ? window.whitePetal : style === 'gold' ? window.softYellow : pick([window.berryPetal, window.roseColors[4], window.creamPetal]);
      for (let petal = 0; petal < petals; petal++) {
        const angle = petal * TAU / petals + rotation;
        window.leaf(buffer, top, top.clone().add(V(Math.cos(angle) * bloom, range(-.02, .028), Math.sin(angle) * bloom)), bloom * .51, color, normal, 'round');
      }
      const middle = new T.Color(style === 'gold' ? 0xc98639 : 0xe8ae3d);
      for (let point = 0; point < 6; point++) {
        const angle = point * TAU / 6;
        window.triangle(buffer, top.clone().add(V(0, .016, 0)), top.clone().add(V(Math.cos(angle) * bloom * .27, .005, Math.sin(angle) * bloom * .27)),
          top.clone().add(V(Math.cos(angle + TAU / 6) * bloom * .27, .005, Math.sin(angle + TAU / 6) * bloom * .27)), middle);
      }
    }
  });
  def('moss', function (x, y, z, s, parent = window.vegetation) {
    for (let i = 0; i < 3; i++) {
      const a = range(0, TAU), v = range(0, s * .62), size = range(s * .37, s * .74);
      const pad = ellipsoid(parent, pick(window.mossM), x + Math.cos(a) * v, y + range(-.02, .02), z + Math.sin(a) * v, size, range(.12, .29) * size, size * range(.68, 1.1), smoothStone);
      if (size < .16) pad.castShadow = false;
    }
  });
  def('ivy', function (x, y, z, points, width = .16, flowerDensity = 0, hanging = false, face = V(.3, .16, 1), parent = window.vegetation) {
    const g = hanging ? moving(parent, x, y, z) : group(parent, x, y, z);
    const path = new T.CatmullRomCurve3(points.map(p => V(...p)));
    taper(g, window.stemM, points, points.map((p, i) => mix(width * .146, width * .035, i / (points.length - 1))), { sides: 5, steps: points.length * 5 });
    const leaves = window.foliageBuffer();
    const walk = path.getLength(), count = Math.ceil(walk / width * 1.52);
    const sideways = new T.Vector3().crossVectors(face, UP).normalize();
    for (let i = 0; i < count; i++) {
      const k = i / count, center = path.getPointAt(k), sign = i % 2 ? -1 : 1;
      const opening = width * range(.68, 1.29) * mix(1, .55, k);
      const point = center.clone().addScaledVector(sideways, range(.21, .71) * opening * sign).addScaledVector(face, opening * .20);
      const tip = point.clone().addScaledVector(sideways, opening * range(.29, .79) * sign).add(V(range(-.036, .036), -opening * range(.29, 1.06), range(-.04, .04)));
      window.leaf(leaves, point, tip, opening * range(.56, 1.05), window.greens[clamp(Math.floor(range(1, 6)), 0, 6)], face, 'ivy');
    }
    window.flushLeaves(leaves, window.leafM, g, false);
    return g;
  });

  // 2B. 01 区公共建筑/道具构建器（供 02~06 区脱离 01 区独立拆分时 100% 真实还原）
  def('strip', function (parent, material, x, z, width, length, rotation, height = .060) {
    const points = [[-.5, -.50], [.34, -.49], [.40, -.37], [.50, -.34], [.49, .48], [.02, .50], [-.08, .45], [-.47, .50], [-.41, .21], [-.50, .15]]
      .map(([a, b]) => [x + a * width * Math.cos(rotation) - b * length * Math.sin(rotation),
                        z + a * width * Math.sin(rotation) + b * length * Math.cos(rotation)]);
    surface(parent, material, points, height);
  });
  def('chipRebar', function (parent, edgePoints, y, amount, loose = false) {
    for (let i = 0; i < amount; i++) {
      const a = pick(edgePoints), b = pick(edgePoints);
      const p = a[0] === b[0] && a[1] === b[1] ? a : [mix(a[0], b[0], .13), mix(a[1], b[1], .13)];
      const reach = range(.16, .49) * (loose ? 1.65 : 1);
      const xyz = [p[0], y - range(.11, .21), p[1]];
      const tail = [xyz[0] + range(-.24, .32), xyz[1] - range(.12, .52), xyz[2] + reach];
      curve(parent, M.rust, [xyz, [xyz[0] + .02, xyz[1] - .015, xyz[2] + reach * .49], tail], range(.012, .022), 10, 5);
      if (random() < .29) cobble(parent, xyz[0], y - .17, xyz[2] + .02, range(.06, .15), M.broken, .72);
    }
  });
  let __shimShardSeq = 1;
  def('shards', function (parent, x, y, z, w, h, seedOverride) {
    const s0 = (seedOverride !== undefined ? seedOverride : (__shimShardSeq++)) * 137.508 + x * 19.3 + y * 31.7 + z * 47.1;
    let st = Math.abs(Math.floor(s0 * 1000)) % 2147483647 || 1;
    const sr = () => { st = (st * 16807) % 2147483647; return (st - 1) / 2147483646; };
    const jr = (a, b) => a + (b - a) * sr();
    const mode = Math.floor(sr() * 6);
    const flipX = sr() < 0.5 ? -1 : 1, flipY = sr() < 0.5 ? -1 : 1;
    const polys = [];
    if (mode === 0) {
      polys.push([[-.50, -.49], [-.50, .49], [-.18 + jr(-.08, .08), .49], [-.32 + jr(-.06, .06), .10 + jr(-.08, .08)], [-.05 + jr(-.06, .06), -.18 + jr(-.06, .06)], [-.26 + jr(-.05, .05), -.49]]);
      polys.push([[.50, -.49], [.50, .18 + jr(-.08, .12)], [.28 + jr(-.06, .06), .04 + jr(-.06, .06)], [.36 + jr(-.05, .05), -.22 + jr(-.05, .05)], [.12 + jr(-.06, .06), -.49]]);
    } else if (mode === 1) {
      polys.push([[-.50, -.49], [-.50, -.05 + jr(-.10, .15)], [-.22 + jr(-.06, .06), -.18 + jr(-.06, .06)], [-.02 + jr(-.06, .06), -.04 + jr(-.08, .08)], [.18 + jr(-.06, .06), -.24 + jr(-.05, .05)], [.50, -.08 + jr(-.08, .12)], [.50, -.49]]);
      polys.push([[-.50, .49], [-.12 + jr(-.08, .08), .49], [-.34 + jr(-.06, .06), .24 + jr(-.06, .06)], [-.50, .18 + jr(-.06, .06)]]);
    } else if (mode === 2) {
      polys.push([[-.50, .49], [.08 + jr(-.10, .10), .49], [-.15 + jr(-.06, .06), .26 + jr(-.06, .06)], [-.30 + jr(-.05, .05), .30 + jr(-.05, .05)], [-.50, .05 + jr(-.08, .08)]]);
      polys.push([[.50, .49], [.50, -.04 + jr(-.10, .10)], [.30 + jr(-.06, .06), .14 + jr(-.06, .06)], [.20 + jr(-.06, .06), .49]]);
      polys.push([[-.50, -.49], [-.50, -.18 + jr(-.06, .06)], [-.25 + jr(-.06, .06), -.32 + jr(-.05, .05)], [-.08 + jr(-.06, .06), -.49]]);
    } else if (mode === 3) {
      polys.push([[-.50, -.49], [-.50, .49], [.10 + jr(-.10, .08), .49], [-.04 + jr(-.06, .06), .16 + jr(-.08, .08)], [.14 + jr(-.06, .06), -.14 + jr(-.06, .06)], [-.12 + jr(-.06, .06), -.49]]);
      polys.push([[.50, .49], [.50, .15 + jr(-.08, .08)], [.30 + jr(-.05, .05), .30 + jr(-.05, .05)], [.25 + jr(-.06, .06), .49]]);
    } else if (mode === 4) {
      polys.push([[-.50, .49], [.50, .49], [.50, .14 + jr(-.08, .08)], [.22 + jr(-.06, .06), .28 + jr(-.06, .06)], [.02 + jr(-.06, .06), .08 + jr(-.06, .06)], [-.24 + jr(-.06, .06), .26 + jr(-.06, .06)], [-.50, .06 + jr(-.08, .08)]]);
      polys.push([[.50, -.49], [.50, -.16 + jr(-.06, .06)], [.22 + jr(-.06, .06), -.34 + jr(-.05, .05)], [.04 + jr(-.06, .06), -.49]]);
    } else {
      polys.push([[-.50, -.49], [-.50, .32 + jr(-.08, .08)], [-.30 + jr(-.05, .05), .18 + jr(-.05, .05)], [-.36 + jr(-.05, .05), -.12 + jr(-.05, .05)], [-.14 + jr(-.06, .06), -.34 + jr(-.05, .05)], [-.02 + jr(-.06, .06), -.49]]);
      polys.push([[.50, -.49], [.50, .49], [.16 + jr(-.08, .08), .49], [.30 + jr(-.06, .06), .12 + jr(-.08, .08)], [.12 + jr(-.06, .06), -.18 + jr(-.06, .06)], [.28 + jr(-.05, .05), -.49]]);
    }
    const geom = [];
    for (const poly of polys) {
      const vertices = poly.map(([u, v]) => [x + u * flipX * w, y + v * flipY * h, z]);
      if (flipX * flipY < 0) vertices.reverse();
      const corners = T.ShapeUtils.triangulateShape(vertices.map(([s, t]) => new T.Vector2(s, t)), []);
      for (const face of corners) for (const index of face) geom.push(...vertices[index]);
      line(parent, vertices, glassInk);
    }
    if (geom.length > 0) {
      const glass = mesh(arbitraryGeometry(geom), M.glass, parent, false, false);
      glass.renderOrder = 1;
    }
    const cracks = 2 + Math.floor(sr() * 2);
    for (let c = 0; c < cracks; c++) {
      const p = polys[c % polys.length];
      const base = p[Math.floor(sr() * p.length)];
      const x0 = x + base[0] * flipX * w * 0.92, y0 = y + base[1] * flipY * h * 0.92;
      const x1 = x0 + jr(-0.18, 0.18) * w, y1 = y0 + jr(-0.18, 0.18) * h;
      const x2 = x1 + jr(-0.14, 0.14) * w, y2 = y1 + jr(-0.14, 0.14) * h;
      line(parent, [[x0, y0, z + 0.003], [x1, y1, z + 0.003], [x2, y2, z + 0.003]], glassInk);
    }
  });
  def('shardsHorizontal', function (parent, x, y, z, w, d, seedOverride) {
    const g = group(parent, x, y, z);
    g.rotation.x = -Math.PI / 2;
    window.shards(g, 0, 0, 0, w, d, seedOverride);
  });
  def('completeWindow', function (parent, x, y, z, w, h, number) {
    const frame = M.steel;
    box(parent, M.slab, x, y - h * .53, z, w + .23, .12, .24);
    for (const s of [-1, 1]) {
      box(parent, frame, x + s * w * .5, y, z, .062, h + .065, .075);
      box(parent, frame, x, y + s * h * .5, z, w, .060, .075);
    }
    if (number % 3 !== 1) {
      const rail = box(parent, number % 3 ? M.dark : frame, x + w * .02, y, z, .032, h, .067);
      rail.rotation.z = number % 3 ? .027 : -.037;
    }
    if (number % 4 !== 2) box(parent, frame, x, y - h * .061, z, w, .033, .062);
    window.shards(parent, x, y, z, w, h);
  });
  def('brickReveal', function (parent, x, y, z, w, h, angle = 0) {
    const g = group(parent, x, y, z);
    g.rotation.y = angle;
    const rx = Math.max(0.24, w * 0.72), ry = Math.max(0.22, h * 0.62);
    const seed = Math.abs(Math.round(x * 37 + y * 53 + z * 19)) + 7;
    let s = seed >>> 0;
    const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const N = 18, holePts = [], outerPts = [];
    for (let i = 0; i < N; i++) {
      const a = (i / N) * TAU, jag = 0.76 + rn() * 0.38;
      const hx = Math.cos(a) * rx * jag, hy = Math.sin(a) * ry * jag;
      holePts.push(new T.Vector2(hx, hy));
      outerPts.push(new T.Vector2(hx * (1.07 + rn() * 0.05), hy * (1.07 + rn() * 0.05)));
    }
    const mortarMat = toon(0x888072, { paint: 'rough' });
    const mBack = mesh(new T.ShapeGeometry(new T.Shape(holePts)), mortarMat, g, false, true);
    mBack.position.set(0, h * 0.46, 0.006);
    const brickA = toon(0x94523e, { paint: 'rough' }), brickB = toon(0x7f4536, { paint: 'rough' }), brickC = toon(0xa4624b, { paint: 'rough' });
    const brickPoly = holePts.map(v => [v.x * 0.96, v.y * 0.96 + h * 0.46]);
    const rows = Math.max(3, Math.ceil((ry * 2.2) / 0.088));
    for (let r = 0; r < rows; r++) {
      const by = h * 0.46 + (r - (rows - 1) * 0.5) * 0.086, xOff = (r % 2) * 0.082;
      for (let bx = -rx * 1.15; bx <= rx * 1.15; bx += 0.164) {
        const px = bx + xOff;
        if (!inPolygon(px, by, brickPoly) || rn() < 0.10) continue;
        const bm = rn() < 0.42 ? brickA : (rn() < 0.74 ? brickB : brickC);
        const bw = 0.142 + rn() * 0.014, bh = 0.068 + rn() * 0.008, bd = 0.010 + rn() * 0.005;
        const bk = box(g, bm, px, by, 0.008 + bd * 0.5, bw, bh, bd, false);
        bk.rotation.z = (rn() - 0.5) * 0.036;
      }
    }
    const shLip = new T.Shape(outerPts);
    shLip.holes.push(new T.Path(holePts.slice().reverse()));
    const mLip = mesh(new T.ExtrudeGeometry(shLip, { depth: 0.023, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.004, bevelSegments: 1 }), M.concrete, g, true, true);
    mLip.position.set(0, h * 0.46, 0.002);
    const crackM = toon(0x525552);
    for (let c = 0; c < 2; c++) {
      const p0 = holePts[(c * 8 + 2) % N], ang = Math.atan2(p0.y, p0.x), len = 0.18 + rn() * 0.22;
      curve(g, crackM, [[p0.x * 1.04, p0.y + h * 0.46, 0.010],
        [p0.x + Math.cos(ang + 0.22) * len * 0.48, p0.y + h * 0.46 + Math.sin(ang + 0.22) * len * 0.48, 0.009],
        [p0.x + Math.cos(ang - 0.12) * len, p0.y + h * 0.46 + Math.sin(ang - 0.12) * len, 0.008]], 0.005, 5, 4);
    }
  });
  def('buildGroundedWallVine', function (parent, points, opts = {}) {
    const g = group(parent, 0, 0, 0, '零悬空藤蔓');
    const face = opts.face || V(0, 0.15, -1);
    const baseW = opts.leafSize || 0.115;
    const flowerProb = opts.flowerProb || 0.05;
    let s = (opts.seed || 41) >>> 0;
    const rn = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const addBranch = (pts, r0, r1, leafCount, sizeMul) => {
      const path = new T.CatmullRomCurve3(pts.map(p => V(p[0], p[1], p[2])));
      taper(g, window.stemM, pts, pts.map((_, i) => mix(r0, r1, i / Math.max(1, pts.length - 1))), { sides: 6 });
      const leafBuf = window.foliageBuffer(), flwBuf = window.foliageBuffer();
      for (let i = 1; i <= leafCount; i++) {
        const t = i / (leafCount + 1), pt = path.getPoint(t), tan = path.getTangent(t).normalize();
        const side = new T.Vector3().crossVectors(tan, face);
        if (side.lengthSq() < 1e-4) side.set(1, 0, 0);
        side.normalize();
        const sign = (i % 2 === 0 ? 1 : -1);
        const lScale = baseW * sizeMul * (1.12 - t * 0.48) * (0.82 + rn() * 0.36);
        const dir = side.clone().multiplyScalar(sign * (0.72 + rn() * 0.25)).addScaledVector(tan, 0.32 + rn() * 0.25).addScaledVector(face, 0.26 + rn() * 0.16).normalize();
        window.leaf(leafBuf, pt, pt.clone().addScaledVector(dir, lScale * 1.18), lScale * 0.78, window.greens[clamp(Math.floor(1 + rn() * 5), 0, window.greens.length - 1)], face, 'ivy');
        if (i % 3 === 0) {
          const dir2 = side.clone().multiplyScalar(-sign * 0.65).addScaledVector(tan, 0.22).addScaledVector(face, 0.30).normalize();
          window.leaf(leafBuf, pt, pt.clone().addScaledVector(dir2, lScale * 0.85), lScale * 0.58, window.greens[clamp(Math.floor(2 + rn() * 4), 0, window.greens.length - 1)], face, 'ivy');
        }
        if (rn() < flowerProb && t > 0.25) {
          const fCol = window.roseColors[Math.floor(rn() * window.roseColors.length)];
          const fDir = face.clone().addScaledVector(side, sign * 0.35).normalize();
          window.leaf(flwBuf, pt, pt.clone().addScaledVector(fDir, lScale * 0.52), lScale * 0.44, fCol, face, 'round');
        }
      }
      window.flushLeaves(leafBuf, window.leafM, g);
      window.flushLeaves(flwBuf, window.leafM, g, false);
      return path;
    };
    const mainPath = addBranch(points, opts.r0 || 0.022, opts.r1 || 0.007, opts.leafCount || 26, 1.0);
    if (opts.subBranches) {
      for (const sb of opts.subBranches) {
        const p0 = mainPath.getPoint(sb.t);
        addBranch([[p0.x, p0.y, p0.z], ...sb.offsets.map(o => [p0.x + o[0], p0.y + o[1], p0.z + o[2]])], 0.011, 0.004, sb.leaves || 9, 0.76);
      }
    }
    return g;
  });
  def('book', function (parent, x, y, z, angle = 0) {
    const w = range(.09, .19), d = range(.12, .23), h = range(.027, .061);
    const g = group(parent, x, y, z);
    g.rotation.y = angle;
    box(g, M.paper, 0, 0, 0, w - .011, h, d - .013);
    const bookColor = pick(window.bookColors);
    box(g, bookColor, 0, -h * .51, 0, w, .012, d);
    box(g, bookColor, 0, h * .51, 0, w, .013, d);
    box(g, bookColor, -w * .48, 0, 0, .016, h, d);
    return g;
  });
  def('sheet', function (parent, x, y, z, angle, sc = .16) {
    const g = group(parent, x, y, z);
    g.rotation.y = angle;
    mesh(arbitraryGeometry([
      -sc * .42, .002, -sc * .63, sc * .50, .004, -sc * .58, -sc * .50, .005, sc * .65,
      sc * .50, .004, -sc * .58, sc * .43, .047, sc * .57, -sc * .50, .005, sc * .65,
    ]), M.paper, g, false, true);
    for (let i = 0; i < 4; i++) {
      const zz = -sc * .36 + i * sc * .19;
      line(g, [[-sc * .32, .012, zz], [sc * (i === 3 ? .14 : .30), .016, zz + .003]], lineInk);
    }
    return g;
  });
  def('crate', function (parent, x, y, z, w = .56, angle = .14) {
    const g = group(parent, x, y, z);
    g.rotation.y = angle;
    box(g, M.rootDark, 0, .06, 0, w, .11, w * .81);
    for (let i = 0; i < 3; i++) {
      const h = .12 + i * w * .182;
      for (const side of [-1, 1]) {
        box(g, M.oak, 0, h, side * w * .39, w, .086, .055);
        box(g, M.oak, side * w * .48, h, 0, .052, .086, w * .78);
      }
    }
    for (const a of [-1, 1]) for (const b of [-1, 1]) box(g, M.wood, a * w * .43, .22, b * w * .35, .067, w * .78, .067);
    return g;
  });
  def('linen', function (x, y, z, w, h, rotation, phase, variant) {
    const g = moving(window.effects, x, y, z);
    g.rotation.y = rotation;
    const meshWidth = 20, meshHeight = 14, vertices = [], colors = [], indices = [];
    for (let row = 0; row <= meshHeight; row++) {
      for (let column = 0; column <= meshWidth; column++) {
        vertices.push(0, 0, 0);
        const stripe = variant === 0 ? column % 7 === 0 : .28 + .7 * (column % 5 !== 0);
        const tint = stripe ? 1 : .81;
        colors.push(tint, tint, tint);
        if (row === meshHeight || column === meshWidth) continue;
        const k = row * (meshWidth + 1) + column;
        indices.push(k, k + 1, k + meshWidth + 1, k + 1, k + meshWidth + 2, k + meshWidth + 1);
      }
    }
    const geometry = new T.BufferGeometry();
    const positions = new T.Float32BufferAttribute(vertices, 3).setUsage(T.DynamicDrawUsage);
    geometry.setAttribute('position', positions);
    geometry.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    const cloth = mesh(geometry, window.curtainMaterials[variant] || window.curtainMaterials[0], g, false, true);
    cloth.frustumCulled = false;
    const anchor = range(.61, .94);
    function fold(t) {
      for (let row = 0; row <= meshHeight; row++) {
        for (let column = 0; column <= meshWidth; column++) {
          const u = column / meshWidth, v = row / meshHeight;
          const thread = 1 - .26 * Math.pow(u, 2) + .048 * Math.cos(u * 37) - .119 * Math.max(0, Math.sin(u * 14 + phase)) ** 4;
          const wave = Math.sin(t * 1.66 + u * 10.3 - v * 3.1 + phase);
          const wrinkle = .065 * Math.sin(u * 26.7 + v * .9) + .030 * Math.sin(u * 44.7 - phase);
          positions.setXYZ(row * (meshWidth + 1) + column,
            (u - .5) * w * (anchor + .18 * v) + w * .04 * v * wave,
            -v * h * thread + w * .043 * wave * v * v,
            wrinkle * (.64 + .4 * v) + v * v * (.052 * wave + .043 * Math.sin(t * 2.42 + u * 18 + phase))
          );
        }
      }
      positions.needsUpdate = true;
      geometry.computeVertexNormals();
    }
    fold(0);
    animators.push(fold);
  });
  def('subwayTileWallTexture', function () {
    return imageTexture(512, 256, (g, w, h) => {
      g.fillStyle = '#d3d9c8'; g.fillRect(0, 0, w, h);
      g.strokeStyle = 'rgba(72, 88, 78, 0.26)'; g.lineWidth = 2;
      for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
      for (let y = 0; y <= h; y += 24) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
      for (let i = 0; i < 48; i++) {
        const gx = range(0, w), gy = range(0, h), gr = range(10, 44);
        const grad = g.createRadialGradient(gx, gy, 0, gx, gy, gr);
        grad.addColorStop(0, i % 3 ? 'rgba(92, 114, 86, 0.22)' : 'rgba(128, 102, 72, 0.16)');
        grad.addColorStop(1, 'rgba(92, 114, 86, 0)');
        g.fillStyle = grad; g.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }
      g.fillStyle = 'rgba(64, 126, 110, 0.68)'; g.fillRect(0, 26, w, 14);
      g.fillStyle = 'rgba(232, 206, 134, 0.55)'; g.fillRect(0, 40, w, 4);
    });
  });
  def('stationSignTex', function (title, sub, accent = '#3e7c6d') {
    return imageTexture(384, 112, (g, w, h) => {
      g.fillStyle = '#efe8d0'; g.fillRect(0, 0, w, h);
      g.fillStyle = accent; g.fillRect(0, h - 22, w, 22);
      g.fillStyle = '#d8b45c'; g.fillRect(w * 0.43, h - 22, w * 0.14, 22);
      g.strokeStyle = '#384b44'; g.lineWidth = 4; g.strokeRect(4, 4, w - 8, h - 8);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillStyle = '#2d4039'; g.font = '700 40px "Yu Gothic", "Meiryo", sans-serif'; g.fillText(title, w / 2, 42);
      g.fillStyle = '#4e635b'; g.font = '600 17px "Yu Gothic", sans-serif'; g.fillText(sub, w / 2, 75);
      for (let i = 0; i < 160; i++) {
        g.fillStyle = 'rgba(110, 104, 82, 0.16)'; g.fillRect(range(0, w), range(0, h), range(1, 7), range(1, 3));
      }
    });
  });
  def('buildCutWall', function (x0, z0, x1, z1, yTop, yBot, steps = 16, parent = window.extGround) {
    const targetParent = parent || window.extGround;
    const pts = [];
    for (let i = 0; i <= steps; i++) pts.push([mix(x0, x1, i / steps), mix(z0, z1, i / steps)]);
    const rawBands = [[yTop, -0.24, M.tar], [-0.24, -0.62, M.mortar], [-0.62, -2.85, M.soil], [-2.85, yBot, M.base]];
    for (const [ra, rb, mat] of rawBands) {
      const ya = Math.min(yTop, ra), yb = Math.max(yBot, rb);
      if (ya <= yb + 0.005) continue;
      const verts = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const a = [pts[i][0], ya, pts[i][1]], b = [pts[i + 1][0], ya, pts[i + 1][1]];
        const c = [pts[i + 1][0], yb, pts[i + 1][1]], d = [pts[i][0], yb, pts[i][1]];
        verts.push(...a, ...d, ...b, ...b, ...d, ...c);
      }
      mesh(arbitraryGeometry(verts), mat, targetParent);
    }
    const len = Math.hypot(x1 - x0, z1 - z0), hSpan = Math.max(0.2, yTop - yBot);
    const count = Math.floor(len * Math.min(4.2, hSpan * 1.4));
    for (let i = 0; i < count; i++) {
      const f = range(0.02, 0.98), px = mix(x0, x1, f), pz = mix(z0, z1, f), py = range(yBot + 0.14, yTop - 0.14);
      cobble(targetParent, px, py, pz, range(0.05, 0.14), py < -1.5 ? M.base : pick(rockColors), 0.55);
    }
  });
  def('buildGuardrailUnit', function (parent, opts = {}) {
    const mapped = { ...opts };
    if (mapped.weathering == null) {
      if (opts.brokenMid) mapped.weathering = 0.85;
      else if (opts.rightRust || (opts.rightDrop && opts.rightDrop > 0.02)) mapped.weathering = 0.62;
      else mapped.weathering = 0.42;
    }
    if (!mapped.damageMode && opts.brokenMid) mapped.damageMode = 'brokenMid';
    return window.HKProps.buildGuardrail(parent, mapped);
  });

  defLazy('rippleEvents', () => [
    { x: 0, z: 0, period: 3.2, offset: 0.0 },
    { x: 0.8, z: 0.4, period: 4.1, offset: 1.3 },
    { x: -0.6, z: -0.5, period: 3.7, offset: 2.4 },
  ]);
  def('waterSurface', function (points, height, kind) {
    if (!points || points.length < 3) return null;
    const geometry = shapeGeometry(points);
    const mat = new T.MeshToonMaterial({
      color: kind === 'pond' ? 0x4f9ca6 : 0x62b0b8,
      transparent: true, opacity: 0.78, side: T.DoubleSide, gradientMap: toonRamp
    });
    const m = mesh(geometry, mat, world, false, true);
    m.position.y = height;
    return m;
  });

  // 3. 真实 26 色 EM 材质表（与 01_core_street 100% 同源）+ 东区/西区通用色板
  // [Class 38] 若公共资产包已提前挂载部分 window.EM，必须逐键补齐缺失材质（如 subwaySilver/subwayTeal），绝不跳过导致列车白膜！
  (() => {
    const __fullEM = {
    stucco: toon(0xe6dec6, { paint: 'cement' }),
    stuccoDark: toon(0xc8c0a8, { paint: 'cement' }),
    trimWood: toon(0x8a6445, { paint: 'wood' }),
    darkWood: toon(0x5d4131, { paint: 'wood' }),
    roofMetal: toon(0x5d7e70, { paint: 'rust' }),
    roofRust: toon(0x9a5940, { paint: 'rust' }),
    trainCream: toon(0xeee2bf, { paint: 'rust' }),
    trainGreen: toon(0x467963, { paint: 'rust' }),
    trainSeat: toon(0x5c896a, { paint: 'tile' }),
    subwaySilver: toon(0xb8c6c2, { paint: 'rust' }),
    subwayTeal: toon(0x3a7c73, { paint: 'rust' }),
    boothGreen: toon(0x3f7c61, { paint: 'rust' }),
    slideBlue: toon(0x688d97, { paint: 'rust' }),
    swingYellow: toon(0xdba954, { paint: 'rust' }),
    subwayTile: toon(0xd8ddd0, { paint: 'tile' }),
    subwayDark: toon(0x7c8a84, { paint: 'cement' }),
    gateMetal: toon(0x889e98, { paint: 'rust' }),
    velvetRed: toon(0xa94d4b, { paint: 'tile' }),
    safetyYellow: toon(0xe6be5a, { paint: 'road' }),
    catOrange: toon(0xd98448),
    catDark: toon(0x413c38),
    egretWhite: toon(0xf5f2e6),
    lampWarm: new T.MeshPhongMaterial({ color: 0xc2bcac, emissive: 0x000000, emissiveIntensity: 0.0, shininess: 18 }),
    lampCyan: new T.MeshPhongMaterial({ color: 0xdff5ec, emissive: 0x9de6cf, emissiveIntensity: 0.25, shininess: 45 }),
    emergencyGreen: new T.MeshPhongMaterial({ color: 0x456356, emissive: 0x000000, emissiveIntensity: 0.0, shininess: 18 }),
    gateLed: new T.MeshPhongMaterial({ color: 0x495450, emissive: 0x000000, emissiveIntensity: 0.0 }),
    };
    if (!window.EM) window.EM = {};
    for (const [k, v] of Object.entries(__fullEM)) { if (window.EM[k] === undefined) window.EM[k] = v; }
  })();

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
    terrain: new T.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide }),
  }));
  defLazy('__westKit', () => ({
    WP: window.__WP2,
    sculptedRock: function (parent, x, y, z, sx, sy, sz, seed, mat, rotY = 0, addInk = false) {
      const geo = new T.IcosahedronGeometry(0.5, 1);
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
    pineGreen: [0x2e533e, 0x386447, 0x457550].map(c => new T.Color(c)),
    bushGreen: [0x4c7c46, 0x62944c, 0x7aa857].map(c => new T.Color(c)),
    susukiBladeCol: new T.Color(0x90a45a),
    susukiPlumeCol: new T.Color(0xe6d9b8),
    flowerCols: [0xf6efd4, 0xf2c95c, 0xe394a6].map(c => new T.Color(c)),
    unitIco: new T.IcosahedronGeometry(1, 1),
  }));
  defLazy('__sculptedRock2', () => window.__westKit.sculptedRock);
  // 03_viaduct_rail 未加载时为 06_north_river_east_wetland 脱轨 2 号车提供 1 号车真实世界锚点
  defLazy('trainG', () => {
    const g = new T.Group();
    g.name = '昭和悬空旧电车(虚拟锚点)';
    g.position.set(16.90, 6.46, 1.45);
    g.rotation.set(0.22, -0.07, -0.04);
    g.updateMatrixWorld(true);
    return g;
  });

  // 4. 离屏灯光与跨区交互对象安全兜底（仅当对应区块未加载时生效）
  const dummyLights = [
    'cafeLight', 'trainGlow', 'subLight1', 'subLight2', 'caveLight', 'basementLight', 'subCarLight',
    'bioLightTree', 'bioLightRoad', 'bioLightTrain', 'bioLightPark', 'bioLightSubway',
  ];
  for (const k of dummyLights) defLazy(k, __makeDummyLight);

  defLazy('glowMushroomMat', () => new T.MeshBasicMaterial({ color: 0x8af6e2 }));
  defLazy('glowStemMat', () => new T.MeshBasicMaterial({ color: 0x7ad6c4 }));
  defLazy('fireflyOpacity', () => ({ value: 0.0 }));
  defLazy('globalShaftFade', () => ({ value: 1.0 }));
  defLazy('viewScale', () => ({ value: 3.0 }));
  def('edge', 7.25);

  const dummyGroups = [
    'ground', 'lights', 'southPark', 'piano', 'vending', 'car', 'bicycle', 'swing', 'swingSeat',
    'chair', 'table', 'stool', 'atticChair', 'atticDesk', 'bChair', 'readDesk', 'droppedLamp',
    'dessertGlassLid', 'hatchLid', 'looseTire', 'liveGateFlapL', 'liveGateFlapR',
    'calicoCat', 'egret', 'egretBeak', 'egretWingL', 'egretWingR', 'baseG', 'rear', 'salamander', 'salaTail', 'roots',
  ];
  for (const k of dummyGroups) defLazy(k, () => __makeDummy(k));
  def('lightShaft', () => null);

  defLazy('swingPhys', () => ({ angle: 0, vel: 0 }));
  defLazy('liveGateLedMat', () => new T.MeshBasicMaterial({ color: 0x55aa88 }));
  defLazy('amberLens', () => new T.MeshBasicMaterial({ color: 0xffaa44 }));
  defLazy('redLens', () => new T.MeshBasicMaterial({ color: 0xff4444 }));
  defLazy('tealLens', () => new T.MeshBasicMaterial({ color: 0x44ffcc }));
  defLazy('catPinkMat', () => new T.MeshBasicMaterial({ color: 0xf4a8b0 }));
  defLazy('calicoCtrl', () => ({ mood: 'idle', boost: 0 }));
  defLazy('egretAI', () => ({ state: 'idle' }));
  def('buildDetailedCat', () => {
    const d = __makeDummy('cat');
    d.position.set(0, -999, 0);
    return { root: d, head: d, bodyG: d, tail: d, petTimer: 0, voiceIdx: 0 };
  });

  const dummyArrays = [
    'baseCrates', 'origCrates', 'cafeStools', 'basePuddle', 'cavePoolPoly', 'roadPuddlePoly',
    'caveWildlife', 'caveBats', 'caveFishes', 'pondOutline', 'streamPath', 'indoorWater',
  ];
  for (const k of dummyArrays) defLazy(k, () => []);

  // 刷新单区模式下尚未合批的植被缓冲（在 batchStatic 之前调用）
  window.__flushSplitFoliage = function () {
    const flushOne = (buf, parent) => {
      if (buf && Array.isArray(buf.positions) && buf.positions.length > 0) {
        const fn = (typeof flushLeaves === 'function') ? flushLeaves : window.flushLeaves;
        const mat = (typeof leafM !== 'undefined') ? leafM : window.leafM;
        fn(buf, mat, parent || (typeof vegetation !== 'undefined' ? vegetation : window.vegetation), false);
        buf.positions.length = 0;
        buf.colors.length = 0;
      }
    };
    const vParent = (typeof vegetation !== 'undefined') ? vegetation : window.vegetation;
    const eParent = (typeof extRoot !== 'undefined') ? extRoot : window.extRoot;
    flushOne(typeof floorLeaves !== 'undefined' ? floorLeaves : window.floorLeaves, vParent);
    flushOne(typeof blossoms !== 'undefined' ? blossoms : window.blossoms, vParent);
    flushOne(typeof extLeaves !== 'undefined' ? extLeaves : window.extLeaves, eParent);
    flushOne(typeof extBlossoms !== 'undefined' ? extBlossoms : window.extBlossoms, eParent);
  };

  // 5. WORLD_CONTEXT 邻区半透明空间参考线框 + 悬浮标签（按 G 键切换显示）
  window.__initSplitWorldContextOverlay = function () {
    if (window.__splitOverlayReady) return;
    window.__splitOverlayReady = true;
    const ctx = window.WORLD_CONTEXT;
    if (!ctx || !Array.isArray(ctx.zones)) return;
    const activeSet = new Set(ctx.activeZoneIds || []);
    const ghostGroup = new T.Group();
    ghostGroup.name = 'WORLD_CONTEXT_GHOST_BOUNDS';
    world.add(ghostGroup);

    for (const z of ctx.zones) {
      if (activeSet.has(z.id)) continue;
      const x0 = z.bounds.x[0], x1 = z.bounds.x[1];
      const z0 = z.bounds.z[0], z1 = z.bounds.z[1];
      const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
      const h = 5.4, cy = -4.75 + h * 0.5;
      const col = new T.Color(z.color || '#88b4c4');

      const floorMat = new T.MeshBasicMaterial({ color: col, transparent: true, opacity: 0.10, depthWrite: false, side: T.DoubleSide });
      const floorMesh = new T.Mesh(new T.PlaneGeometry(w, d), floorMat);
      floorMesh.rotation.x = -Math.PI * 0.5;
      floorMesh.position.set(cx, z.bounds.streetY || 0.055, cz);
      ghostGroup.add(floorMesh);

      const wire = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), new T.LineBasicMaterial({ color: col, transparent: true, opacity: 0.52 }));
      wire.position.set(cx, cy, cz);
      ghostGroup.add(wire);

      const cvs = document.createElement('canvas');
      cvs.width = 512; cvs.height = 128;
      const g2 = cvs.getContext('2d');
      g2.fillStyle = 'rgba(22, 30, 34, 0.80)';
      g2.strokeStyle = z.color || '#9ad0e0';
      g2.lineWidth = 4;
      if (typeof g2.roundRect === 'function') {
        g2.beginPath(); g2.roundRect(8, 12, 496, 104, 18); g2.fill(); g2.stroke();
      } else {
        g2.fillRect(8, 12, 496, 104); g2.strokeRect(8, 12, 496, 104);
      }
      g2.fillStyle = '#ffffff'; g2.font = 'bold 30px sans-serif'; g2.textAlign = 'center';
      g2.fillText(`邻区 #${z.num} · ${z.id}`, 256, 56);
      g2.fillStyle = '#cfe5ee'; g2.font = '22px sans-serif';
      g2.fillText((z.name || '').slice(0, 22), 256, 94);
      const tex = new T.CanvasTexture(cvs);
      const spr = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, depthTest: true }));
      spr.position.set(cx, 2.8, cz);
      spr.scale.set(Math.min(11, w * 0.72), Math.min(2.75, w * 0.18), 1);
      ghostGroup.add(spr);
    }

    const badge = document.createElement('div');
    badge.id = 'splitModeBadge';
    badge.style.cssText = 'position:fixed;top:64px;right:14px;z-index:9999;background:rgba(20,28,32,0.86);color:#eef7f2;padding:8px 14px;border-radius:10px;font:12px/1.4 system-ui,sans-serif;border:1px solid rgba(154,208,180,0.45);backdrop-filter:blur(8px);display:flex;align-items:center;gap:10px;box-shadow:0 4px 16px rgba(0,0,0,0.28);';
    badge.innerHTML = `<span><b>单区扩展模式</b> · ${ctx.targetZoneName || ctx.targetZoneId}</span><button id="toggleGhostBtn" style="background:#385b52;color:#fff;border:none;border-radius:6px;padding:4px 9px;cursor:pointer;font-size:11px;">邻区线框(G): 开</button>`;
    document.body.appendChild(badge);
    const btn = document.getElementById('toggleGhostBtn');
    const toggleGhost = () => {
      ghostGroup.visible = !ghostGroup.visible;
      btn.textContent = `邻区线框(G): ${ghostGroup.visible ? '开' : '关'}`;
      if (typeof dirty !== 'undefined') dirty = true;
    };
    btn.addEventListener('click', toggleGhost);
    window.addEventListener('keydown', (e) => {
      if ((e.key === 'g' || e.key === 'G') && document.activeElement?.tagName !== 'INPUT') toggleGhost();
    });

    // 自动聚焦到目标区块的默认相机位置，并更新 controls.saveState() 令 0/Home 回到本区视角
    const tz = ctx.zones.find(z => z.id === ctx.targetZoneId);
    if (tz && tz.defaultCamera) {
      const dc = tz.defaultCamera;
      camera.position.set(dc.pos[0], dc.pos[1], dc.pos[2]);
      controls.target.set(dc.target[0], dc.target[1], dc.target[2]);
      camera.zoom = dc.zoom || 1.45;
      camera.updateProjectionMatrix();
      controls.update();
      controls.saveState();
      if (typeof dirty !== 'undefined') dirty = true;
    }
  };

  // 6. Canvas/iframe 安全防护：捕获 PointerLock 沙盒拒绝异常
  try {
    const __rawReqLock = Element.prototype.requestPointerLock;
    if (__rawReqLock) {
      Element.prototype.requestPointerLock = function (...args) {
        try {
          const res = __rawReqLock.apply(this, args);
          if (res && typeof res.catch === 'function') return res.catch(() => {});
          return res;
        } catch (_e) { return undefined; }
      };
    }
  } catch (_e) {}

  // 7. 单区隔离清扫 + 碰撞体原地过滤 + 单区碰撞调试器(B) + 第一人称出生点重定向
  window.__finalizeSplitIsolation = function (opts = {}) {
    const ctx = window.WORLD_CONTEXT;
    if (!ctx || !Array.isArray(ctx.zones)) return;
    const activeZones = ctx.zones.filter(z => (ctx.activeZoneIds || []).includes(z.id));
    if (!activeZones.length) return;

    const isInsideActive = (x, z, pad = 1.0) => activeZones.some(az =>
      x >= az.bounds.x[0] - pad && x <= az.bounds.x[1] + pad &&
      z >= az.bounds.z[0] - pad && z <= az.bounds.z[1] + pad
    );

    // A) 清扫 systems_core 在 effects 中为未加载邻区创建的残留道具
    const keepNames = new Set(['WORLD_CONTEXT_GHOST_BOUNDS', '太阳雨彩虹', '东侧扩展区_静态', '东侧扩展区_动态', '西侧里山神社_静态', '西侧里山神社_动态']);
    scene.updateMatrixWorld(true);
    const b3 = new T.Box3();
    const ctr = new T.Vector3();
    const toRemove = [];
    const eff = (typeof effects !== 'undefined') ? effects : window.effects;
    if (eff) {
      for (const child of [...eff.children]) {
        if (keepNames.has(child.name)) continue;
        let hasPoints = false;
        child.traverse(o => { if (o.isPoints) hasPoints = true; });
        const isDynRoot = child.name === '动态可拾取道具层' || (window.Hikarizaka && Hikarizaka.AssetRegistry && child === Hikarizaka.AssetRegistry.dynRoot);
        if (child.name === '雪后微缩道具层' || isDynRoot) {
          for (const sub of [...child.children]) {
            b3.setFromObject(sub);
            if (!b3.isEmpty()) {
              b3.getCenter(ctr);
              if (!isInsideActive(ctr.x, ctr.z, 1.2)) sub.removeFromParent();
            } else if (!isInsideActive(sub.position.x, sub.position.z, 1.2)) {
              sub.removeFromParent();
            }
          }
          continue;
        }
        if (hasPoints) continue;
        b3.setFromObject(child);
        if (b3.isEmpty()) continue;
        b3.getCenter(ctr);
        if (!isInsideActive(ctr.x, ctr.z, 1.2)) toRemove.push(child);
      }
    }
    for (const obj of toRemove) obj.removeFromParent();

    // 原地过滤 Physics3D.staticBoxes 与 Physics3D.bodies
    const filterBoxArray = (arr, pad = 0.8) => {
      if (!Array.isArray(arr)) return;
      const kept = arr.filter(b => {
        const bx0 = b.x0 !== undefined ? b.x0 : b.minX;
        const bx1 = b.x1 !== undefined ? b.x1 : b.maxX;
        const bz0 = b.z0 !== undefined ? b.z0 : b.minZ;
        const bz1 = b.z1 !== undefined ? b.z1 : b.maxZ;
        if (!Number.isFinite(bx0) || !Number.isFinite(bx1) || !Number.isFinite(bz0) || !Number.isFinite(bz1)) return false;
        return isInsideActive((bx0 + bx1) * 0.5, (bz0 + bz1) * 0.5, pad);
      });
      arr.length = 0;
      for (const b of kept) arr.push(b);
    };

    if (window.Hikarizaka && Hikarizaka.Physics3D) {
      filterBoxArray(Hikarizaka.Physics3D.staticBoxes, 0);
      const bodies = Hikarizaka.Physics3D.bodies;
      if (Array.isArray(bodies)) {
        const keptB = bodies.filter(bd => {
          const p = bd.obj ? bd.obj.position : (bd.pos || null);
          if (!p) return false;
          const ok = isInsideActive(p.x, p.z, 0.8);
          if (!ok && bd.obj) bd.obj.visible = false;
          return ok;
        });
        bodies.length = 0;
        for (const bd of keptB) bodies.push(bd);
      }
    }

    // 同步过滤 HK.Collide.boxes，避免单区按 B 键在虚空中显示未加载邻区的绿色障碍盒
    if (window.HK && window.HK.Collide && Array.isArray(window.HK.Collide.boxes)) {
      filterBoxArray(window.HK.Collide.boxes, 0);
    }

    // 同步过滤交互物注册表
    if (window.Hikarizaka && Hikarizaka.AssetRegistry) {
      for (const key of ['interactables', 'pickables', 'pickups']) {
        const arr = Hikarizaka.AssetRegistry[key];
        if (Array.isArray(arr)) {
          const kept = arr.filter(it => {
            const p = it.pos || (it.obj && it.obj.position);
            return !p || isInsideActive(p.x, p.z, 1.0);
          });
          arr.length = 0;
          for (const it of kept) arr.push(it);
        }
      }
    }

    // [Class 72 & 74] 暴露单区目标标识与活跃微缩底座最外缘边界，供 FP 温柔空气墙与自动化截图自检校验
    window.__HIKARI_SPLIT_TARGET_ZONE = ctx.targetZoneId;
    {
      const activeList = Array.isArray(ctx.activeZones) && ctx.activeZones.length && typeof ctx.activeZones[0] === 'object'
        ? ctx.activeZones
        : (Array.isArray(ctx.zones) ? ctx.zones.filter(z => z && (z.id === ctx.targetZoneId || (ctx.activeZoneIds && ctx.activeZoneIds.includes(z.id)) || (ctx.activeZones && typeof ctx.activeZones.has === 'function' && ctx.activeZones.has(z.id)))) : []);
      let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
      for (const az of activeList) {
        if (!az || !az.bounds) continue;
        if (az.bounds.x[0] < bx0) bx0 = az.bounds.x[0];
        if (az.bounds.x[1] > bx1) bx1 = az.bounds.x[1];
        if (az.bounds.z[0] < bz0) bz0 = az.bounds.z[0];
        if (az.bounds.z[1] > bz1) bz1 = az.bounds.z[1];
      }
      if (Number.isFinite(bx0) && Number.isFinite(bx1) && Number.isFinite(bz0) && Number.isFinite(bz1)) {
        window.__HIKARI_SPLIT_ACTIVE_BOUNDS = { x0: bx0, x1: bx1, z0: bz0, z1: bz1 };
      }
    }

    // B) 将第一人称漫游出生点重定向至目标区块规范 spawnPoint
    const tz = ctx.zones.find(z => z.id === ctx.targetZoneId);
    if (tz && window.Hikarizaka && Hikarizaka.FPController && Hikarizaka.FPController.state) {
      const st = Hikarizaka.FPController.state;
      const sp = tz.spawnPoint || {
        x: (tz.bounds.x[0] + tz.bounds.x[1]) * 0.5,
        y: (tz.bounds.streetY || 0.055) + 0.05,
        z: (tz.bounds.z[0] + tz.bounds.z[1]) * 0.5,
        yaw: 0.8,
      };
      st.x = sp.x; st.z = sp.z; st.vy = 0;
      const p3d = window.Hikarizaka && Hikarizaka.Physics3D;
      const floorY = (p3d && typeof p3d.getFloorHeight === 'function')
        ? p3d.getFloorHeight(sp.x, sp.z, Math.max(sp.y, 4.0))
        : sp.y;
      st.y = Number.isFinite(floorY) ? Math.max(sp.y, floorY + 0.02) : sp.y;
      if (sp.yaw !== undefined) st.yaw = sp.yaw;
      st.pitch = -0.06;
    }

    // C) 仅当未加载 wildlife_engine（无全局碰撞调试器）时，挂载轻量单区碰撞盒调试器
    if (!opts.skipColliderVis && !window.__COLLIDER_VIS__) {
      const visRoot = new T.Group();
      visRoot.name = 'SplitColliderVis';
      visRoot.visible = false;
      scene.add(visRoot);
      let built = false;
      const buildVis = () => {
        if (built) return;
        built = true;
        const matStatic = new T.LineBasicMaterial({ color: 0x38e8c8, transparent: true, opacity: 0.85 });
        const matPush = new T.LineBasicMaterial({ color: 0xffa63d, transparent: true, opacity: 0.90 });
        const pbVis = window.HKRuntime && window.HKRuntime.physicsBridge;
        let boxes = [];
        if (pbVis && typeof pbVis.getCollisionSnapshot === 'function') {
          const snap = pbVis.getCollisionSnapshot();
          boxes = (snap && Array.isArray(snap.staticBoxes)) ? snap.staticBoxes : [];
        } else if (window.Hikarizaka && Hikarizaka.Physics3D && Array.isArray(Hikarizaka.Physics3D.staticBoxes)) {
          boxes = Hikarizaka.Physics3D.staticBoxes.filter(b => b && !b._suppressed);
        }
        for (const b of boxes) {
          if (!b || b._suppressed) continue;
          const x0 = b.x0 !== undefined ? b.x0 : b.minX;
          const x1 = b.x1 !== undefined ? b.x1 : b.maxX;
          const y0 = b.y0 !== undefined ? b.y0 : b.minY;
          const y1 = b.y1 !== undefined ? b.y1 : b.maxY;
          const z0 = b.z0 !== undefined ? b.z0 : b.minZ;
          const z1 = b.z1 !== undefined ? b.z1 : b.maxZ;
          if (!Number.isFinite(x0) || !Number.isFinite(x1) || !Number.isFinite(y0) || !Number.isFinite(y1) || !Number.isFinite(z0) || !Number.isFinite(z1)) continue;
          const h = Math.max(0.05, Math.abs(y1 - y0));
          const obb = b._obb2d;
          if (obb && Number.isFinite(obb.hx) && Number.isFinite(obb.hz)) {
            const w = Math.max(0.05, obb.hx * 2), d = Math.max(0.05, obb.hz * 2);
            const wMesh = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), matStatic);
            wMesh.position.set(obb.cx, (y0 + y1) * 0.5, obb.cz);
            wMesh.rotation.y = obb.yaw || 0;
            visRoot.add(wMesh);
          } else {
            const w = Math.max(0.05, Math.abs(x1 - x0)), d = Math.max(0.05, Math.abs(z1 - z0));
            const wMesh = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(w, h, d)), matStatic);
            wMesh.position.set((x0 + x1) * 0.5, (y0 + y1) * 0.5, (z0 + z1) * 0.5);
            visRoot.add(wMesh);
          }
        }
        if (Array.isArray(window.__schoolPushables)) {
          for (const p of window.__schoolPushables) {
            const pw = (p.hw !== undefined) ? p.hw * 2 : (p.w || 0.5);
            const ph = p.h || 0.7;
            const pd = (p.hd !== undefined) ? p.hd * 2 : (p.d || 0.5);
            const wMesh = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(pw, ph, pd)), matPush);
            wMesh.position.set(p.x, p.y + ph * 0.5, p.z);
            wMesh.rotation.y = p.yaw || 0;
            visRoot.add(wMesh);
          }
        }
        const elFP = document.getElementById('clCntFP');
        if (elFP) elFP.textContent = String(boxes.length);
      };
      const btn = document.getElementById('colliderVisBtn');
      const legend = document.getElementById('colliderLegend');
      const closeBtn = document.getElementById('colliderCloseBtn');
      const setVisible = (v) => {
        if (v) buildVis();
        visRoot.visible = !!v;
        if (btn) btn.classList.toggle('active', visRoot.visible);
        if (legend) legend.style.display = visRoot.visible ? 'block' : 'none';
        if (typeof dirty !== 'undefined') dirty = true;
      };
      if (btn) btn.addEventListener('click', (e) => { e.stopPropagation(); setVisible(!visRoot.visible); });
      if (closeBtn) closeBtn.addEventListener('click', (e) => { e.stopPropagation(); setVisible(false); });
      window.__COLLIDER_VIS__ = { setVisible, isVisible: () => visRoot.visible, syncLayers: () => {} };
      window.addEventListener('keydown', (e) => {
        if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.isContentEditable)) return;
        if (e.key === 'b' || e.key === 'B') setVisible(!visRoot.visible);
      });
    }
    // 同步统一物理宽相与门禁/动态碰撞体索引至过滤后的单区场景
    if (window.HKWorldUnifier && typeof window.HKWorldUnifier.syncScene === 'function') {
      window.HKWorldUnifier.syncScene(scene);
    }
    if (typeof dirty !== 'undefined') dirty = true;
  };
})();
