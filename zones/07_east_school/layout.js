// [SOURCE_SLICE L23553..L25947]
(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Zone-07 self-contained overview module:
  //   - strict IIFE with zero top-level global pollution (only the eastFloorY
  //     compat floor bridge consumed by core overview collider_registry / wildlife)
  //   - local eastScene / eastDynamic groups (never depends on zone 06 globals)
  //   - local material fallbacks so split preview_07_east_school.html boots alone
  //   - ZERO dynamic rigid bodies / FP hooks / legacy global exports
  // ---------------------------------------------------------------------------
  const EP = window.__EP || {
    plaster: toon(0xe8e0cb, { paint: 'stucco' }), plasterDmg: toon(0xcfc5ad, { paint: 'stucco' }),
    cedar: toon(0x96704b, { paint: 'wood' }), cedarDark: toon(0x63452b, { paint: 'wood' }),
    cedarLite: toon(0xb48e66, { paint: 'wood' }),
    tinGreen: toon(0x749483, { paint: 'roof' }), tinDark: toon(0x557062, { paint: 'roof' }),
    tinRust: toon(0x8f5236, { paint: 'rust', noSnow: true }),
    brickRed: toon(0x9e5340, { paint: 'stone' }), brickDark: toon(0x753b2c, { paint: 'stone' }),
    ginkgo: toon(0xd8bf48, { paint: 'foliage' }),
    fenceWire: toon(0x5a6362, { paint: 'metal', noSnow: true }),
    flowerW: toon(0xf8f3e2), flowerY: toon(0xf0c94d), flowerP: toon(0xe496a8),
    tireRed: toon(0xa64e44, { paint: 'metal' }), tireYel: toon(0xc69d46, { paint: 'metal' }), tireBlu: toon(0x4d738a, { paint: 'metal' }),
  };
  const WP = window.__WP2 || {
    ironDark: toon(0x3a4042, { paint: 'metal', noSnow: true }),
    stone: toon(0x969388, { paint: 'stone' }), stoneMoss: toon(0x748662, { paint: 'stone' }),
    terrain: new T.MeshToonMaterial({ vertexColors: true, gradientMap: toonRamp, side: T.DoubleSide }),
  };

  const eastScene = group(world, 0, 0, 0, '东侧校园_静态');
  const eastDynamic = group(world, 0, 0, 0, '东侧校园_动态');
  staticRoots.push(eastScene);

  function zone07RegisterShellBox(boxDef) {
    const raw = { x0: boxDef.x0, x1: boxDef.x1, y0: boxDef.y0, y1: boxDef.y1, z0: boxDef.z0, z1: boxDef.z1 };
    const za = window.HKRuntime && window.HKRuntime.zoneAssembly;
    const arr = (window.Physics3D && Array.isArray(window.Physics3D.staticBoxes))
      ? window.Physics3D.staticBoxes
      : ((window.Hikarizaka && window.Hikarizaka.Physics3D && Array.isArray(window.Hikarizaka.Physics3D.staticBoxes))
        ? window.Hikarizaka.Physics3D.staticBoxes : null);
    if (za && typeof za.registerStaticBox === 'function' && arr) {
      const res = za.registerStaticBox(arr, raw, { role: boxDef.role || 'arch_wall' });
      if (res && res.ok) return res;
    }
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBox === 'function') {
      return window.HikarizakaZoneAPI.registerStaticBox(raw, { role: boxDef.role || 'arch_wall', id: boxDef.id });
    }
    if (window.HikarizakaZoneAPI && typeof window.HikarizakaZoneAPI.registerStaticBoxes === 'function') {
      window.HikarizakaZoneAPI.registerStaticBoxes([raw]);
    }
    return { ok: true };
  }

  function zone07Adopt(parent, built) {
    const root = built && built.root ? built.root : built;
    if (!root) return built;
    const propSource = (root.userData && root.userData.propSource) || `zone07/${root.name || 'prop'}`;
    if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.placeProp === 'function') {
      window.HKRuntime.zoneAssembly.placeProp(parent, root, {
        x: root.position ? root.position.x : 0,
        y: root.position ? root.position.y : 0,
        z: root.position ? root.position.z : 0,
        yaw: root.rotation ? root.rotation.y : 0,
        propSource,
        groundMode: 'preserve',
        skipClearance: true,
      });
    } else if (window.HKRuntime && window.HKRuntime.zoneAssembly && typeof window.HKRuntime.zoneAssembly.stampPropSourceDeep === 'function') {
      window.HKRuntime.zoneAssembly.stampPropSourceDeep(root, propSource);
    }
    if (window.HKRuntime && window.HKRuntime.lifecycle && typeof window.HKRuntime.lifecycle.registerProp === 'function') {
      const lc = window.HKRuntime.lifecycle;
      if (typeof lc.getRecord !== 'function' || !lc.getRecord(root)) {
        lc.registerProp(root, { propSource });
      }
    }
    return built;
  }

  // =========================================================================
  // [PHASE 2 - ROUND 2] L型昭和分校・操场・兔笼・植被 (pure static HKProps SSOT)
  // =========================================================================
  (function buildPhase2Round2() {
    const sX0 = 19.50, sX1 = 35.50, sW = sX1 - sX0, sCX = (sX0 + sX1) * 0.5;
  const sZ0 = -7.25, sZ1 = 25.50, sD = sZ1 - sZ0, sCZ = (sZ0 + sZ1) * 0.5;

  // 1) L型外扩校园基座 + 真正向内凹陷的暗腔地下剖面
  box(eastScene, M.base, sCX, -4.575, sCZ, sW, 0.35, sD, true);
  box(eastScene, M.soil, 26.78, -2.21, 8.40, 14.55, 4.38, 31.30, false);
  box(eastScene, M.rootDark, 34.05, -2.35, 11.20, 0.16, 4.05, 25.80, false);
  box(eastScene, M.rootDark, 27.30, -2.35, 24.05, 13.60, 4.05, 0.16, false);
  box(eastScene, M.soil,     34.78, -0.18, 8.95,  1.45, 0.42, 32.40, true);
  box(eastScene, M.soil,     27.50, -0.18, 24.78, 16.00, 0.42, 1.45, true);
  box(eastScene, M.soil,     34.78, -2.21, -4.45, 1.45, 4.38, 5.60, true);
  box(eastScene, M.soil,     20.10, -2.21, 24.78, 1.20, 4.38, 1.45, true);

  for (const [bx, by, bz, rotZ, rotY] of [
    [34.62, -2.55,  3.2,  0.22, 0.10], [34.55, -3.15,  7.6, -0.30, -0.15],
    [34.68, -2.40, 13.4,  0.18, 0.08], [34.52, -3.05, 19.2, -0.25, -0.12],
    [24.20, -2.65, 24.62, -0.20, 0.08], [29.80, -2.95, 24.58, 0.26, -0.10],
  ]) {
    const rw = group(eastScene, bx, by, bz);
    rw.rotation.set(0, rotY, rotZ);
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4 - (row % 2); col++) {
        const isEast = bx > 33.5;
        const ox = isEast ? ((row % 2) * 0.06) : (col * 0.56 - 0.85);
        const oz = isEast ? (col * 0.56 - 0.85) : ((row % 2) * 0.06);
        box(rw, (row + col) % 2 ? EP.brickRed : EP.brickDark, ox, row * 0.28, oz, isEast ? 0.34 : 0.50, 0.24, isEast ? 0.50 : 0.34, true);
      }
    }
    for (let k = 0; k < 3; k++) {
      const db = box(eastScene, EP.brickDark, bx + (k - 1) * 0.32, -4.18, bz + (k % 2 - 0.5) * 0.36, 0.26, 0.16, 0.20, true);
      db.rotation.set(k * 0.5, k * 0.8, k * 0.3);
    }
  }
  for (const [pts, rad] of [
    [[[34.25, -0.35, 1.8], [34.85, -1.55, 3.2], [34.55, -2.95, 4.6], [34.92, -4.25, 5.5]], 0.13],
    [[[34.25, -0.35, 1.8], [34.72, -1.80, 0.8], [34.48, -3.40, -0.4]], 0.09],
    [[[34.30, -0.35, 9.8], [34.82, -1.65, 8.6], [34.55, -3.15, 7.2], [34.88, -4.25, 6.4]], 0.12],
    [[[34.30, -0.35, 16.2], [34.88, -1.75, 17.6], [34.52, -3.35, 19.0], [34.80, -4.25, 20.1]], 0.11],
    [[[23.2, -0.35, 24.30], [24.6, -1.75, 24.85], [26.2, -3.25, 24.52], [27.4, -4.25, 24.88]], 0.13],
    [[[30.5, -0.35, 24.30], [29.2, -1.85, 24.82], [28.0, -3.40, 24.55]], 0.10],
  ]) curve(eastScene, M.rootDark, pts, rad, 14, 6);

  // 2) 【完全重设计】一整块 32×48 连续高细分顶点着色校园地表（彻底废弃圆盘花生壳、发霉麻点与纯灰井盖水洼！）
  (function buildSmoothSchoolyardGround() {
    const nx = 32, nz = 48;
    const pos = [], col = [], idx = [];
    const cDirt = new T.Color(0xc7b28a), cDirtWarm = new T.Color(0xb79f77), cBlend = new T.Color(0x8e9660), cGrass = new T.Color(0x667f4a), tmp = new T.Color();
    for (let iz = 0; iz <= nz; iz++) {
      const vz = mix(sZ0, sZ1, iz / nz);
      for (let ix = 0; ix <= nx; ix++) {
        const vx = mix(sX0, sX1, ix / nx);
        pos.push(vx, 0.088, vz);
        // 用柔和圆角矩形距离场 + 自然低频微扰定义温暖开阔的砂土操场（x:23.2..33.4, z:-5.4..13.8）
        const dx = Math.max(0, Math.abs(vx - 28.6) - 4.2);
        const dz = Math.max(0, Math.abs(vz -  4.2) - 7.8);
        const wobble = Math.sin(vx * 0.42 + vz * 0.31) * 0.45 + Math.cos(vz * 0.55 - vx * 0.25) * 0.28;
        const dist = Math.hypot(dx, dz) + wobble;
        // 在玄关门前与校门通道处平滑延展砂土
        const gateCh = (Math.abs(vx - 27.3) < 1.9 && vz > -7.2 && vz < -3.0) ? -1.2 : 0;
        const kGrass = clamp((dist + gateCh - 0.55) / 1.85, 0, 1);
        const sGrass = kGrass * kGrass * (3 - 2 * kGrass);
        // 内部柔和色差（细腻自然，零大麻点！）
        const tone = 0.5 + 0.5 * Math.sin(vx * 0.65 - vz * 0.48) * Math.cos(vz * 0.35);
        tmp.copy(cDirt).lerp(cDirtWarm, tone * 0.45);
        if (sGrass > 0.01) {
          tmp.lerp(cBlend, Math.min(1, sGrass * 1.4) * 0.45);
          tmp.lerp(cGrass, sGrass);
        }
        col.push(tmp.r, tmp.g, tmp.b);
      }
    }
    for (let iz = 0; iz < nz; iz++) {
      for (let ix = 0; ix < nx; ix++) {
        const a = iz * (nx + 1) + ix;
        idx.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
      }
    }
    const gGeo = new T.BufferGeometry();
    gGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    gGeo.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    gGeo.setIndex(idx);
    gGeo.computeVertexNormals();
    mesh(gGeo, WP.terrain, eastScene, false, true);
  })();
  // 【第3批精修 #32】柔和斑驳褪色粉笔灰跑道残线（低透明淡白，告别生硬小白棍！）
  const chalkMat = new T.MeshBasicMaterial({ color: 0xefe9d6, transparent: true, opacity: 0.36 });
  for (const [cx, cz, cl] of [[29.85, -0.4, 1.8], [29.85, 2.4, 2.2], [29.85, 6.2, 1.5], [30.95, 0.8, 1.9], [30.95, 4.5, 2.1], [30.95, 8.2, 1.4]]) {
    const ln = mesh(new T.PlaneGeometry(0.11, cl), chalkMat, eastScene, false, false);
    ln.rotation.x = -Math.PI / 2; ln.position.set(cx, 0.093, cz);
  }
  // [HKProps v3.0] 操场残损木长椅（damageMode: strippedRuin 空架散落断板）
  zone07Adopt(eastScene, HKProps.buildParkBench(eastScene, {
    x: 30.65, y: 0.08, z: 13.65, ry: -0.42,
    variant: 'classicIron', damageMode: 'strippedRuin', seed: 701, weathering: 0.88, name: '操场残损旧长椅',
  }));
  // [HKProps Single Source of Truth · @correct] 体育用具箱统一升级为资产库标准真中空可开合资产
  zone07Adopt(eastScene, HKProps.buildSportsEquipmentBox(eastScene, {
    variant: 'schoolChest', x: 33.45, y: 0.088, z: -0.15, ry: -0.18,
    seed: 730, weathering: 0.58, name: '体育用具箱',
  }));
  // 【第3批精修 #30/#31】自然不规则温润旧石板小径（干净止步于玄关踏步前，绝不穿进踏步底、绝不像麻将牌！）
  const pathPts = [
    [27.30, -6.30, 0.84, 0.56], [27.34, -5.05, 0.76, 0.52], [27.44, -3.75, 0.90, 0.58],
    [27.54, -2.42, 0.74, 0.50], [27.62, -1.10, 0.86, 0.56], [27.66,  0.22, 0.78, 0.52],
    [27.64,  1.58, 0.88, 0.58], [27.56,  2.95, 0.76, 0.50], [27.46,  4.32, 0.84, 0.54],
    [27.38,  5.68, 0.78, 0.52], [27.34,  7.05, 0.86, 0.56], [27.32,  8.45, 0.76, 0.52],
    [27.30,  9.85, 0.84, 0.54], [27.28, 11.20, 0.82, 0.56], // 干净止于玄关石踏步(12.2..13.4)前！
  ];
  const stonePathMats = [M.slab, M.concrete, WP.stone];
  pathPts.forEach(([px, pz, sw, sd], i) => {
    const st = rounded(eastScene, stonePathMats[i % 3], px + Math.sin(i * 2.7) * 0.08, 0.098, pz, sw, 0.032, sd, 0.06);
    st.rotation.y = Math.sin(i * 1.9) * 0.14;
  });

  // 3) 校园四周完整日式铁丝网围栏（修正转角收口，不探头不漏缝）
  const wireTex = imageTexture(128, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.strokeStyle = 'rgba(78, 88, 86, 0.82)';
    g.lineWidth = 3.2;
    for (let i = -w; i <= w * 2; i += 16) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
      g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke();
    }
  });
  wireTex.wrapS = wireTex.wrapT = T.RepeatWrapping;
  const wireMatCache = (repX, repY) => {
    const t = wireTex.clone(); t.needsUpdate = true; t.repeat.set(repX, repY);
    return new T.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.18, side: T.DoubleSide });
  };
  function buildSchoolPerimeterFenceRun(xA, zA, xB, zB, withCurb = true) {
    const len = Math.hypot(xB - xA, zB - zA);
    if (len < 0.2) return;
    const cx = (xA + xB) * 0.5, cz = (zA + zB) * 0.5;
    const ang = Math.atan2(xB - xA, zB - zA);
    const fg = group(eastScene, cx, 0.08, cz);
    fg.rotation.y = ang;
    if (withCurb) box(fg, M.concrete, 0, 0.15, 0, 0.22, 0.30, len, true);
    const yBase = withCurb ? 0.30 : 0.04, hMesh = 1.48;
    box(fg, EP.fenceWire, 0, yBase + hMesh, 0, 0.045, 0.045, len, true);
    box(fg, EP.fenceWire, 0, yBase + hMesh * 0.5, 0, 0.032, 0.032, len);
    box(fg, EP.fenceWire, 0, yBase + 0.04, 0, 0.038, 0.038, len);
    const nPosts = Math.max(1, Math.round(len / 2.1));
    for (let i = 0; i <= nPosts; i++) {
      const pz = -len * 0.5 + (i / nPosts) * len;
      cylinder(fg, M.rust, [0, yBase - 0.05, pz], [0, yBase + hMesh + 0.06, pz], 0.036, 6);
    }
    const net = mesh(new T.PlaneGeometry(len - 0.06, hMesh), wireMatCache(Math.max(1, len * 1.4), 2.1), fg, false, false);
    net.rotation.y = Math.PI / 2;
    net.position.set(0, yBase + hMesh * 0.5, 0);
  }
  buildSchoolPerimeterFenceRun(19.72, -7.10, 24.85, -7.10, true);
  buildSchoolPerimeterFenceRun(29.75, -7.10, 35.28, -7.10, true);
  buildSchoolPerimeterFenceRun(35.28, -7.10, 35.28, 25.20, true);
  buildSchoolPerimeterFenceRun(35.28, 25.20, 19.72, 25.20, true);
  buildSchoolPerimeterFenceRun(19.72, 25.20, 19.72, -7.10, true);

  // 4) 【修复 #5~#9】高精 L 型昭和乡村分校（修正玄关衔接、移除浮空铁皮与浮空绿斑、清理东北走廊穿模与精修室内！）
  const scG = group(eastScene, 0, 0, 0, 'L型ひかり坂分校校舍');
  const flY = 0.32;
  box(scG, WP.stone, 23.10, 0.18, 16.10, 4.56, 0.28, 12.76, true);
  box(scG, WP.stone, 29.75, 0.18, 19.30, 9.06, 0.28,  6.36, true);
  box(scG, M.oak,    23.10, flY,  16.10, 4.24, 0.06, 12.44);
  box(scG, M.oak,    29.75, flY,  19.30, 8.76, 0.06,  6.04);
  for (let fx = 21.3; fx <= 33.9; fx += 0.58) {
    const zStart = fx < 25.3 ? 10.0 : 16.4;
    box(scG, EP.cedarDark, fx, flY + 0.032, (zStart + 22.2) * 0.5, 0.025, 0.008, 22.2 - zStart);
  }
  // 【第3批精修 #28】L型内庭木走廊(缘侧)：彻底清除不顶屋檐的悬空孤立柱与杂乱栏杆，立柱严格支撑西翼檐梁！
  box(scG, EP.cedar, 25.72, 0.26, 13.00, 0.92, 0.08, 6.20, true);
  box(scG, EP.cedar, 26.95, 0.26, 15.65, 3.10, 0.08, 0.96, true);
  for (const [px, pz] of [[25.72, 10.15], [25.72, 15.65]]) {
    box(scG, EP.cedarDark, px, 1.72, pz, 0.11, 2.96, 0.11, true); // 顶端稳稳托住西翼东檐(y=3.20)！
  }

  // 【完全重设计】彻底废弃粗糙迷彩斑点贴图，全面回归原场景细腻水彩笔触材质系统！
  const matPlasterDecay = EP.plaster;   // 原版柔和 stucco 水彩笔触暖米白灰泥
  const matCedarDecay   = EP.cedar;     // 原版柔和 wood 笔触暖杉木下见板
  const matTinDecay     = EP.tinGreen;  // 原版柔和 roof 笔触淡青灰绿铁皮

  function buildSchoolWall(x0, z0, x1, z1, opts = {}) {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const cx = (x0 + x1) * 0.5, cz = (z0 + z1) * 0.5;
    const ang = Math.atan2(x1 - x0, z1 - z0);
    const wg = group(scG, cx, flY, cz);
    wg.rotation.y = ang;
    const hWain = 0.98, hTotal = opts.h || 2.95;
    box(wg, matCedarDecay, 0, hWain * 0.5, 0, 0.20, hWain, len, true);
    box(wg, EP.cedarDark, 0, hWain + 0.03, 0, 0.25, 0.06, len, true);
    if (opts.windows) {
      box(wg, matPlasterDecay, 0, hTotal - 0.30, 0, 0.20, 0.60, len, true);
      const nWin = Math.max(1, Math.floor(len / 1.55));
      const step = len / nWin;
      for (let i = 0; i <= nWin; i++) {
        const pz = -len * 0.5 + i * step;
        box(wg, EP.cedarDark, 0, hTotal * 0.5, pz, 0.24, hTotal, 0.14, true);
        if (i < nWin) {
          const wcz = pz + step * 0.5, ww = step - 0.16;
          // 约半数木格窗做成锯齿碎裂玻璃与歪斜窗扇，呈现中度沧桑感！
          if ((i + Math.round(x0)) % 2 === 0) {
            const swg = group(wg, 0, hWain + 0.72, wcz);
            swg.rotation.y = Math.PI / 2;
            shards(swg, 0, 0, 0, ww * 0.96, 1.24);
          } else {
            box(wg, M.glass, 0, hWain + 0.72, wcz, 0.04, 1.32, ww);
          }
          box(wg, EP.cedarDark, 0, hWain + 0.08, wcz, 0.26, 0.06, ww + 0.06);
          box(wg, EP.cedarDark, 0, hWain + 1.38, wcz, 0.28, 0.06, ww + 0.08);
          for (const f of [-0.33, 0, 0.33]) {
            if (f === 0 && (i + Math.round(z0)) % 3 === 0) continue; // 局部残缺窗棂
            box(wg, EP.cedarDark, 0, hWain + 0.72, wcz + f * ww, 0.08, 1.32, 0.038);
          }
          for (const oy of [-0.36, 0, 0.36]) box(wg, EP.cedarDark, 0, hWain + 0.72 + oy, wcz, 0.08, 0.035, ww);
        }
      }
    } else {
      box(wg, matPlasterDecay, 0, hWain + (hTotal - hWain) * 0.5, 0, 0.20, hTotal - hWain, len, true);
      const nPosts = Math.max(1, Math.round(len / 1.8));
      for (let i = 0; i <= nPosts; i++) box(wg, EP.cedarDark, 0, hTotal * 0.5, -len * 0.5 + (i / nPosts) * len, 0.24, hTotal, 0.13, true);
    }
    return wg;
  }

  buildSchoolWall(20.90, 22.40, 34.20, 22.40, { windows: false });
  buildSchoolWall(20.90,  9.80, 20.90, 22.40, { windows: true });
  buildSchoolWall(20.90,  9.80, 25.30,  9.80, { windows: false });
  buildSchoolWall(25.30,  9.80, 25.30, 12.15, { windows: true });
  box(scG, matPlasterDecay, 25.30, flY + 2.52, 12.80, 0.20, 0.86, 1.32, true);
  buildSchoolWall(25.30, 13.45, 25.30, 16.20, { windows: true });
  buildSchoolWall(25.30, 16.20, 25.30, 17.40, { windows: false });
  box(scG, matPlasterDecay, 25.30, flY + 2.52, 18.00, 0.18, 0.86, 1.24, true);
  buildSchoolWall(25.30, 18.60, 25.30, 22.40, { windows: false });
  buildSchoolWall(25.30, 16.20, 28.50, 16.20, { windows: true });
  buildSchoolWall(34.20, 19.30, 34.20, 22.40, { windows: false });
  for (const [bx, by, bz, bw, bh, bd, mat] of [
    [28.75, 0.88, 16.20, 0.52, 1.12, 0.20, EP.plasterDmg],
    [29.18, 0.56, 16.20, 0.42, 0.48, 0.20, matCedarDecay],
    [33.75, 0.62, 16.20, 0.85, 0.60, 0.20, matCedarDecay],
    [34.20, 1.38, 18.85, 0.20, 1.28, 0.88, EP.plasterDmg],
    [34.20, 0.78, 17.85, 0.20, 0.88, 1.12, matCedarDecay],
  ]) box(scG, mat, bx, by, bz, bw, bh, bd, true);
  for (let k = 0; k < 4; k++) {
    cylinder(scG, EP.cedarDark, [28.76, 0.82 + k * 0.20, 16.20], [29.18 + (k % 2) * 0.10, 0.79 + k * 0.19, 16.20], 0.014, 4);
    cylinder(scG, EP.cedarDark, [34.20, 1.10 + k * 0.22, 18.88], [34.20, 1.06 + k * 0.20, 18.42 - (k % 2) * 0.10], 0.014, 4);
  }

  // 【根除图 5 漏空 & 消除北山墙冒顶白块】用精准 ExtrudeGeometry 三角山花严密封闭西翼南/北两端山墙！
  const gableShape = new T.Shape();
  gableShape.moveTo(-2.22, 3.22);
  gableShape.lineTo( 2.22, 3.22);
  gableShape.lineTo( 2.22, 3.44);
  gableShape.lineTo( 0.00, 4.50);
  gableShape.lineTo(-2.22, 3.44);
  gableShape.closePath();
  const gableGeo = new T.ExtrudeGeometry(gableShape, { depth: 0.20, bevelEnabled: false });
  for (const gz of [9.70, 22.30]) {
    const gm = mesh(gableGeo, matPlasterDecay, scG, true, true);
    gm.position.set(23.10, 0, gz);
    // 山花木百叶透气窗（绝不探出屋顶！）
    box(scG, EP.cedarDark, 23.10, 3.84, gz + (gz < 15 ? -0.02 : 0.22), 0.58, 0.34, 0.06, true);
  }

  // 【计划4+5合并 — 模块2：荒废破败玄关重构（低矮人字顶严密嵌入主檐下 + 歪挂木框校牌 + 散落旧室内鞋 + 走廊腐朽破板/歪牌/倒桶！）】
  const porch = group(scG, 26.12, flY, 12.80);
  box(porch, WP.stone, 0.18, -0.16, 0, 1.92, 0.20, 2.15, true);
  box(porch, WP.stone, 1.05, -0.22, 0, 0.56, 0.12, 1.85, true);
  for (const pz of [-0.84, 0.84]) {
    box(porch, EP.cedarDark, 0.78, 1.08, pz, 0.14, 2.16, 0.14, true);
    // 斜撑下移避让校牌，留出清晰净空！
    cylinder(porch, EP.cedarDark, [0.78, 1.56, pz], [0.78, 1.98, pz * 0.62], 0.042, 5);
  }
  box(porch, EP.cedarDark, 0.78, 2.10, 0, 0.14, 0.15, 1.82, true); // 门楣横梁（略调低彻底低于主檐 3.24！）
  const pRoofL = box(porch, matTinDecay, 0.04, 2.48, -0.52, 1.86, 0.075, 1.24, true); pRoofL.rotation.x = -0.42;
  const pRoofR = box(porch, matTinDecay, 0.04, 2.48,  0.52, 1.86, 0.075, 1.24, true); pRoofR.rotation.x =  0.42;
  box(porch, EP.tinRust, 0.04, 2.74, 0, 1.92, 0.09, 0.15, true); // 屋脊 y=2.74+flY=3.09，完美嵌入主檐下零顶穿！
  // 【计划4+5终审精修】暖米白灰泥三角山花抬高顶角并加宽底边，深度嵌合进铁皮斜顶内底，彻底消除漏光缝隙！
  const pGab = new T.Shape(); pGab.moveTo(-0.90, 2.12); pGab.lineTo(0.90, 2.12); pGab.lineTo(0, 2.79); pGab.closePath();
  const pGabM = mesh(new T.ExtrudeGeometry(pGab, { depth: 0.14, bevelEnabled: false }), EP.plaster, porch, true, true);
  pGabM.rotation.y = Math.PI / 2; pGabM.position.set(0.70, 0, 0);
  // 带立体深杉木外框 + 顶部防雨铜条的「ひかり坂分校」校牌（一侧铁钩脱落微微歪挂 6°，沧桑弃用感！）
  const signG = group(porch, 0.87, 2.08, 0);
  signG.rotation.x = 0.095; // 顺门面微倾歪挂！
  box(signG, EP.cedarDark, -0.012, 0, 0, 0.028, 0.25, 0.90, true);
  box(signG, M.rust,        0.002, 0.13, 0, 0.045, 0.02, 0.92);
  plaque(signG, 0.82, 0.19, 0.008, 0, 0, vintagePrint('ひかり坂分校', 'Hikarizaka School', '#e8dec4', '#3c2d1e', false, 260, 64)).rotation.y = Math.PI / 2;
  // 镂空铁环旧雨伞架（建筑铁环架保留；旧伞改由 HKProps.buildDebrisScatter('umbrella')）
  const umbG = group(porch, 0.48, 0.0, 0.64);
  torus(umbG, WP.ironDark, 0, 0.06, 0, 0.13, 0.014, 12).rotation.x = Math.PI / 2;
  torus(umbG, WP.ironDark, 0, 0.46, 0, 0.14, 0.014, 12).rotation.x = Math.PI / 2;
  for (let k = 0; k < 4; k++) {
    const a = k * Math.PI * 0.5;
    cylinder(umbG, WP.ironDark, [Math.cos(a) * 0.13, 0.06, Math.sin(a) * 0.13], [Math.cos(a) * 0.14, 0.46, Math.sin(a) * 0.14], 0.010, 4);
  }
  zone07Adopt(scG, HKProps.buildDebrisScatter(scG, {
    variant: 'umbrella', x: 26.60, y: 0.32, z: 13.44, ry: 0.55,
    scale: 0.72, seed: 738, weathering: 0.70, name: '玄关雨伞架里的旧伞',
  }));
  // 踏步上落单的一只旧室内鞋（HKProps.buildUwabakiShoes 标准便携鞋，贴合石阶踏步顶面 y = 0.26）
  zone07Adopt(scG, HKProps.buildUwabakiShoes(scG, {
    variant: 'redToe', x: 27.04, y: 0.26, z: 12.48, ry: 0.65,
    seed: 737, weathering: 0.62, name: '玄关落单的旧室内鞋（上履き）',
  }));
  // [v66 图2修复] 昭和玄关真实上下滑轨 + 可推拉木格磨砂玻璃拉门（完全嵌合门框零穿模，[E]/点击可滑动开关！）
  box(scG, EP.cedarDark, 25.30, flY + 0.025, 12.80, 0.16, 0.045, 1.32, true); // 下木滑轨
  box(scG, EP.cedarDark, 25.30, flY + 2.085, 12.80, 0.16, 0.055, 1.32, true); // 上木滑轨
  const slideDoorG = group(scG, 25.27, flY + 0.05, 12.50, '玄关木格拉门');
  slideDoorG.userData.noMerge = true;
  // 拉门外框（左右立梃 + 上下冒头 + 中腰板）
  box(slideDoorG, EP.cedarDark, 0, 1.01, -0.34, 0.048, 2.02, 0.065, true);
  box(slideDoorG, EP.cedarDark, 0, 1.01,  0.34, 0.048, 2.02, 0.065, true);
  box(slideDoorG, EP.cedarDark, 0, 1.99,  0.00, 0.048, 0.065, 0.68, true);
  box(slideDoorG, EP.cedarDark, 0, 0.04,  0.00, 0.048, 0.08,  0.68, true);
  box(slideDoorG, EP.cedar,     0, 0.44,  0.00, 0.034, 0.72,  0.62, true); // 下半实木腰板
  box(slideDoorG, EP.cedarDark, 0, 0.82,  0.00, 0.050, 0.055, 0.64, true); // 中横棂
  // 上半昭和磨砂玻璃 + 3x3 精细木格棂 + 凹槽铜拉手
  box(slideDoorG, M.glass,      0, 1.39,  0.00, 0.016, 1.12,  0.62);
  for (const lz of [-0.15, 0.15]) box(slideDoorG, EP.cedarDark, 0, 1.39, lz, 0.036, 1.12, 0.024);
  for (const ly of [1.10, 1.39, 1.68]) box(slideDoorG, EP.cedarDark, 0, ly, 0, 0.036, 0.024, 0.62);
  box(slideDoorG, WP.ironDark,  0.028, 0.96, 0.25, 0.016, 0.11, 0.045);
  box(slideDoorG, WP.ironDark, -0.028, 0.96, 0.25, 0.016, 0.11, 0.045);
  // 玄关木格拉门点击交互：迁移至 HKOverviewInteract.registerClickTarget，零 window 全局污染
  let slideDoorOpen = true, slideDoorZ = 12.50, slideDoorTargetZ = 12.50;
  if (window.HKOverviewInteract && typeof window.HKOverviewInteract.registerClickTarget === 'function') {
    window.HKOverviewInteract.registerClickTarget('zone07_slideDoor', {
      label: '玄关木格拉门',
      object: slideDoorG,
      onClick: () => {
        slideDoorOpen = !slideDoorOpen;
        slideDoorTargetZ = slideDoorOpen ? 12.48 : 12.84;
        if (window.InteractionSystem && typeof window.InteractionSystem.showToast === 'function') {
          window.InteractionSystem.showToast(slideDoorOpen ? '推开了玄关木格拉门' : '拉上了玄关木格拉门');
        }
        return true;
      },
    });
  }
  let _sdLastT = 0;
  if (typeof animators !== 'undefined') animators.push((t) => {
    const dt = Math.min(0.08, Math.max(0.004, t - _sdLastT));
    _sdLastT = t;
    slideDoorZ += (slideDoorTargetZ - slideDoorZ) * Math.min(1, dt * 7.5);
    slideDoorG.position.z = slideDoorZ;
  });

  // [v66 图2修复] 真中空 3列×3层 日式下駄箱鞋柜（挪至靠北墙 x=23.65, z=10.18 避开窗格与通道，无穿模！）
  const shoeCab = group(scG, 23.65, flY, 10.20, '日式下駄箱鞋柜');
  const cabW = 1.32, cabH = 1.04, cabD = 0.36;
  // 背板、顶板（带前出檐）、底座踢脚、左右侧板（全部独立薄板拼合，真中空！）
  box(shoeCab, EP.cedarDark, 0, cabH * 0.5, -cabD * 0.5 + 0.015, cabW, cabH, 0.028, true);
  box(shoeCab, EP.cedar,     0, cabH + 0.02, 0.01, cabW + 0.06, 0.042, cabD + 0.05, true);
  box(shoeCab, EP.cedarDark, 0, 0.055, -0.01, cabW - 0.04, 0.11, cabD - 0.04, true);
  for (const sx of [-cabW * 0.5 + 0.02, cabW * 0.5 - 0.02]) {
    box(shoeCab, EP.cedarDark, sx, cabH * 0.5, 0, 0.036, cabH, cabD, true);
  }
  // 2 块竖隔板 + 2 块横隔板 -> 组成 3×3=9 个真中空格口！
  for (const dx of [-0.215, 0.215]) box(shoeCab, EP.cedarDark, dx, 0.56, 0.01, 0.026, 0.90, cabD - 0.04, true);
  for (const sy of [0.12, 0.42, 0.72]) box(shoeCab, EP.cedarLite, 0, sy, 0.01, cabW - 0.06, 0.026, cabD - 0.04, true);
  // 柜顶名牌贴条
  for (const nx of [-0.42, 0, 0.42]) box(shoeCab, M.paper, nx, cabH - 0.02, cabD * 0.5 + 0.006, 0.24, 0.032, 0.008);
  // [HKProps Single Source of Truth · @correct] 鞋柜室内鞋统一升级为高精便携标准资产 HKProps.buildUwabakiShoes（每格放 1 双，避免同格双鞋互穿）
  const uwabakiPlacements = [
    [-0.42, 0.135, 0.02,  0.08, 'redToe',  711],
    [ 0.00, 0.135, 0.03, -0.12, 'redToe',  712],
    [ 0.00, 0.435, 0.01,  0.14, 'blueToe', 713],
    [ 0.42, 0.435, 0.03, -0.06, 'blueToe', 714],
    [-0.42, 0.735, 0.02, -0.16, 'redToe',  715],
    [ 0.42, 0.735, 0.04,  0.18, 'redToe',  716],
  ];
  for (const [lx, ly, lz, ry, v, sd] of uwabakiPlacements) {
    zone07Adopt(scG, HKProps.buildUwabakiShoes(scG, {
      variant: v, x: 23.65 + lx, y: flY + ly, z: 10.20 + lz, ry,
      seed: sd, weathering: 0.45, name: v === 'blueToe' ? '蓝色胶头室内鞋（上履き）' : '红色胶头室内鞋（上履き）',
    }));
  }
  // 缘侧木走廊荒废叙事：2 处腐朽深色破板洞 + 歪挂值日木牌 + 倒地扫帚 + 倾翻旧铁水桶 + 校铃喇叭！
  for (const [hx, hz] of [[25.88, 10.65], [25.92, 14.85]]) {
    box(scG, M.dark, hx, flY - 0.02, hz, 0.56, 0.04, 0.34);
    const brokenPl = box(scG, EP.cedarDark, hx + 0.06, flY + 0.02, hz + 0.12, 0.48, 0.03, 0.14, true);
    brokenPl.rotation.set(0.12, 0.22, -0.18);
  }
  const dutyBoard = box(scG, EP.cedarLite, 25.32, flY + 1.48, 10.75, 0.03, 0.42, 0.34, true);
  dutyBoard.rotation.x = 0.18; // 歪斜挂在走廊墙上的旧值日牌
  // [HKProps Single Source of Truth · @correct] 校舍壁挂广播号角与走廊扫帚统一替换为标准资产
  const { root: paHornRoot } = zone07Adopt(scG, HKProps.buildPaHornSpeaker(scG, {
    variant: 'wallHorn', x: 25.36, y: flY + 2.30, z: 11.20, ry: Math.PI * 0.5,
    seed: 734, weathering: 0.58, name: '昭和校舍号角喇叭',
  }));
  paHornRoot.userData.hkGroundExempt = { reason: 'wall_mounted', note: '校舍走廊外墙壁挂广播号角喇叭' };
  const { root: corMop } = zone07Adopt(scG, HKProps.buildCleaningAndPaper(scG, {
    variant: 'woodenMop', x: 25.95, y: flY + 0.08, z: 13.85, ry: 0.78,
    seed: 735, weathering: 0.65, name: '走廊倒地旧拖把',
  }));
  corMop.rotation.order = 'YXZ';
  corMop.rotation.set(Math.PI * 0.5, 0.78, 0.0);
  corMop.updateMatrixWorld(true);
  {
    const _mb = new THREE.Box3().setFromObject(corMop);
    if (isFinite(_mb.min.y)) { corMop.position.y += (flY - _mb.min.y); corMop.updateMatrixWorld(true); }
  }
  corMop.userData.hkGroundExempt = { reason: 'tipped_ruin', note: '走廊倒地木柄拖把（横向平躺于木廊地板）' };
  // [HKProps Single Source of Truth · Class 91] 清除全库最后 1 处私有 buildHollowBucket，统一接入标准中空蓝水桶
  const { root: corBkt } = zone07Adopt(scG, HKProps.buildUtilityBins(scG, {
    variant: 'hollowBucket', x: 25.96, y: flY + 0.195, z: 15.05, ry: -0.52,
    scale: 0.88, seed: 707, weathering: 0.62,
  }));
  corBkt.name = '走廊倾翻蓝水桶';
  corBkt.userData.noMerge = true;
  corBkt.userData.hkGroundExempt = { reason: 'tipped_ruin', note: '走廊倾翻蓝水桶（横向侧躺）' };
  corBkt.rotation.order = 'YXZ';
  corBkt.rotation.set(1.48, -0.52, 0.15);
  corBkt.updateMatrixWorld(true);
  {
    const _bb = new THREE.Box3().setFromObject(corBkt);
    if (isFinite(_bb.min.y)) { corBkt.position.y += (flY - _bb.min.y); corBkt.updateMatrixWorld(true); }
  }
  // 走廊蓝水桶已交由标准 HKProps 资产静态总览呈现（零私有动态循环）

  // 【计划4+5合并 — 模块1：真实 45° 斜沟裁剪 L 型铁皮屋顶（零互穿、两翼压条统一、掀翘锈皮、断卡下坠西檐天沟与 S 形落水管！）】
  function addRoofSlope(verts, mat, thick = 0.08) {
    // 将有序多边形顶点挤出成带厚度的实体屋面板（双面封闭、精确 45° 斜沟裁剪、绝不互穿！）
    const pos = [], idx = [];
    const n = verts.length;
    for (let i = 0; i < n; i++) pos.push(verts[i][0], verts[i][1], verts[i][2]);
    for (let i = 0; i < n; i++) pos.push(verts[i][0], verts[i][1] - thick, verts[i][2]);
    // 顶面与底面扇形三角化
    for (let i = 1; i < n - 1; i++) {
      idx.push(0, i, i + 1);
      idx.push(n, n + i + 1, n + i);
    }
    // 四周封边厚度面
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      idx.push(i, n + i, j, j, n + i, n + j);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = mesh(g, mat, scG, true, true);
    outline(m, lineInk, 38);
    return m;
  }
  const rYTop = 4.58, rYBot = 3.24, rSpan = 2.72; // 精确 1.34 / 2.72 统一坡度！
  const roofYWest = (x) => mix(rYTop, rYBot, (23.10 - x) / rSpan);
  const roofYNorth = (z) => mix(rYTop, rYBot, (19.30 - z) / rSpan);

  // 1) 【计划4+5终审精修】西翼西坡：在中段 x∈[21.15..22.35], z∈[13.10..14.90] 真正挖穿一块屋顶破洞！
  //    拆分为北/南/上/下四块无缝实体屋面板，彻底露出下方深黑阁楼腔体与断裂木檩条！
  const h1x0 = 21.15, h1x1 = 22.35, h1z0 = 13.10, h1z1 = 14.90;
  addRoofSlope([[23.10, rYTop, 9.40], [23.10, rYTop, h1z0], [20.38, rYBot, h1z0], [20.38, rYBot, 9.40]], matTinDecay);
  addRoofSlope([[23.10, rYTop, h1z1], [23.10, rYTop, 22.80], [20.38, rYBot, 22.80], [20.38, rYBot, h1z1]], matTinDecay);
  addRoofSlope([[23.10, rYTop, h1z0], [23.10, rYTop, h1z1], [h1x1, roofYWest(h1x1), h1z1], [h1x1, roofYWest(h1x1), h1z0]], matTinDecay);
  addRoofSlope([[h1x0, roofYWest(h1x0), h1z0], [h1x0, roofYWest(h1x0), h1z1], [20.38, rYBot, h1z1], [20.38, rYBot, h1z0]], matTinDecay);

  // 2) 西翼东坡（在南翼交界 z∈[16.58..22.02] 按真实 45° 斜沟精准挖空，拆为北/南两块无缝拼接！）
  addRoofSlope([[23.10, rYTop, 9.40], [25.82, rYBot, 9.40], [25.82, rYBot, 16.58], [23.10, rYTop, 19.30]], matTinDecay);
  addRoofSlope([[23.10, rYTop, 19.30], [25.82, rYBot, 22.02], [25.82, rYBot, 22.80], [23.10, rYTop, 22.80]], matTinDecay);

  // 3) 【计划4+5终审精修】南翼北坡：在 x∈[26.35..27.85], z∈[17.15..18.45] 挖穿第 2 处真实破损洞口，衔接东端塌方屋架！
  const h2x0 = 26.35, h2x1 = 27.85, h2z0 = 17.15, h2z1 = 18.45;
  addRoofSlope([[23.10, rYTop, 19.30], [25.82, rYBot, 16.58], [h2x0, rYBot, 16.58], [h2x0, rYTop, 19.30]], matTinDecay);
  addRoofSlope([[h2x1, rYTop, 19.30], [h2x1, rYBot, 16.58], [28.88, rYBot, 16.58], [28.88, rYTop, 19.30]], matTinDecay);
  addRoofSlope([[h2x0, rYTop, 19.30], [h2x0, roofYNorth(h2z1), h2z1], [h2x1, roofYNorth(h2z1), h2z1], [h2x1, rYTop, 19.30]], matTinDecay);
  addRoofSlope([[h2x0, roofYNorth(h2z0), h2z0], [h2x0, rYBot, 16.58], [h2x1, rYBot, 16.58], [h2x1, roofYNorth(h2z0), h2z0]], matTinDecay);
  // 南翼南坡（完整 45° 斜沟收口）
  addRoofSlope([[23.10, rYTop, 19.30], [28.88, rYTop, 19.30], [28.88, rYBot, 22.02], [25.82, rYBot, 22.02]], matTinDecay);

  // 统一做旧锈红主屋脊瓦（两翼交汇于 (23.10, 4.62, 19.30) 严丝合缝！）
  box(scG, EP.tinRust, 23.10, 4.61, 16.10, 0.22, 0.13, 13.48, true);
  box(scG, EP.tinRust, 25.99, 4.61, 19.30, 5.82, 0.13, 0.22, true);
  // 两条真实 45° 暗灰金属阴角天沟压条（Valley Flashing）
  cylinder(scG, EP.tinDark, [23.10, 4.58, 19.30], [25.82, 3.26, 16.58], 0.068, 6);
  cylinder(scG, EP.tinDark, [23.10, 4.58, 19.30], [25.82, 3.26, 22.02], 0.068, 6);

  // 两翼 100% 统一深青灰压型楞条（EP.tinDark），遇到破洞精准断开绝不穿洞悬空！
  for (let rz = 9.85; rz <= 22.35; rz += 0.88) {
    if (rz > h1z0 - 0.08 && rz < h1z1 + 0.08) {
      cylinder(scG, EP.tinDark, [23.10, rYTop + 0.025, rz], [h1x1, roofYWest(h1x1) + 0.025, rz], 0.024, 5);
      cylinder(scG, EP.tinDark, [h1x0, roofYWest(h1x0) + 0.025, rz], [20.42, rYBot + 0.025, rz], 0.024, 5);
    } else {
      cylinder(scG, EP.tinDark, [23.10, rYTop + 0.025, rz], [20.42, rYBot + 0.025, rz], 0.024, 5);
    }
    const maxDx = Math.min(rSpan - 0.04, Math.abs(rz - 19.30));
    if (maxDx > 0.28) {
      const f = maxDx / rSpan;
      cylinder(scG, EP.tinDark, [23.10, rYTop + 0.025, rz], [23.10 + maxDx, mix(rYTop, rYBot, f) + 0.025, rz], 0.024, 5);
    }
    if (rz < 16.45) box(scG, EP.cedarDark, 25.68, 3.22, rz, 0.24, 0.06, 0.055);
  }
  for (let rx = 23.85; rx <= 28.65; rx += 0.80) {
    const maxDz = Math.min(rSpan - 0.04, rx - 23.10);
    if (maxDz > 0.28) {
      const f = maxDz / rSpan;
      const yEnd = mix(rYTop, rYBot, f) + 0.025;
      if (rx > h2x0 - 0.08 && rx < h2x1 + 0.08) {
        cylinder(scG, EP.tinDark, [rx, rYTop + 0.025, 19.30], [rx, roofYNorth(h2z1) + 0.025, h2z1], 0.024, 5);
        cylinder(scG, EP.tinDark, [rx, roofYNorth(h2z0) + 0.025, h2z0], [rx, yEnd, 19.30 - maxDz], 0.024, 5);
      } else {
        cylinder(scG, EP.tinDark, [rx, rYTop + 0.025, 19.30], [rx, yEnd, 19.30 - maxDz], 0.024, 5);
      }
      cylinder(scG, EP.tinDark, [rx, rYTop + 0.025, 19.30], [rx, yEnd, 19.30 + maxDz], 0.024, 5);
    }
  }

  // 两处屋顶破洞内部细节：深暗阁楼内腔、断裂旧木檩条/椽子、锯齿卷边锈铁皮与探出藤蔓！
  const atticDarkMat = toon(0x1f1916);
  // 破洞 #1（西翼西坡）
  const h1MidX = (h1x0 + h1x1) * 0.5, h1MidZ = (h1z0 + h1z1) * 0.5, h1MidY = roofYWest(h1MidX);
  const h1Back = box(scG, atticDarkMat, h1MidX + 0.14, h1MidY - 0.32, h1MidZ, 1.18, 0.05, 1.76);
  h1Back.rotation.z = 0.458;
  // 洞内横穿 3 根断裂腐木檩条与 2 根折断椽子
  for (const px of [21.35, 21.75, 22.15]) {
    const py = roofYWest(px) - 0.10;
    cylinder(scG, EP.cedarDark, [px, py, h1z0 - 0.08], [px, py - 0.04, h1z0 + 0.78], 0.042, 6);
    cylinder(scG, EP.cedarDark, [px, py - 0.03, h1z1 - 0.62], [px, py, h1z1 + 0.08], 0.040, 6);
  }
  cylinder(scG, EP.cedarDark, [h1x1 + 0.06, roofYWest(h1x1) - 0.09, h1MidZ - 0.35], [h1x0 - 0.05, roofYWest(h1x0) - 0.12, h1MidZ - 0.35], 0.048, 6);
  cylinder(scG, EP.cedarDark, [h1x1 + 0.06, roofYWest(h1x1) - 0.09, h1MidZ + 0.38], [h1MidX - 0.10, h1MidY - 0.22, h1MidZ + 0.32], 0.046, 6);
  // 洞口四周锯齿卷翘锈铁皮残片
  for (const [fx, fz, fw, fd, rx, ry, rz] of [
    [h1x1 - 0.06, h1z0 + 0.32, 0.42, 0.58,  0.18,  0.14, 0.85],
    [h1x0 + 0.08, h1z1 - 0.36, 0.46, 0.62, -0.14, -0.18, 0.12],
    [h1MidX,      h1z0 + 0.04, 0.55, 0.34,  0.48,  0.08, 0.45],
    [h1MidX + 0.12, h1z1 - 0.06, 0.48, 0.32, -0.42, -0.12, 0.52],
  ]) {
    const flp = box(scG, EP.tinRust, fx, roofYWest(fx) + 0.04, fz, fw, 0.028, fd, true);
    flp.rotation.set(rx, ry, rz);
  }

  // 破洞 #2（南翼北坡）
  const h2MidX = (h2x0 + h2x1) * 0.5, h2MidZ = (h2z0 + h2z1) * 0.5, h2MidY = roofYNorth(h2MidZ);
  const h2Back = box(scG, atticDarkMat, h2MidX, h2MidY - 0.30, h2MidZ + 0.12, 1.46, 0.05, 1.28);
  h2Back.rotation.x = -0.458;
  for (const pz of [17.42, 17.85, 18.22]) {
    const py = roofYNorth(pz) - 0.10;
    cylinder(scG, EP.cedarDark, [h2x0 - 0.06, py, pz], [h2x0 + 0.62, py - 0.05, pz], 0.042, 6);
    cylinder(scG, EP.cedarDark, [h2x1 - 0.55, py - 0.03, pz], [h2x1 + 0.06, py, pz], 0.040, 6);
  }
  cylinder(scG, EP.cedarDark, [h2MidX - 0.32, roofYNorth(h2z1) - 0.09, h2z1 + 0.06], [h2MidX - 0.32, roofYNorth(h2z0) - 0.11, h2z0 - 0.06], 0.048, 6);
  cylinder(scG, EP.cedarDark, [h2MidX + 0.35, roofYNorth(h2z1) - 0.09, h2z1 + 0.06], [h2MidX + 0.28, h2MidY - 0.22, h2MidZ - 0.12], 0.046, 6);
  for (const [fx, fz, fw, fd, rx, ry, rz] of [
    [h2x0 + 0.08, h2MidZ + 0.10, 0.36, 0.54, -0.35,  0.16, -0.45],
    [h2x1 - 0.10, h2z0 + 0.26,   0.44, 0.48, -0.82, -0.14,  0.22],
    [h2MidX,      h2z1 - 0.05,   0.62, 0.32, -0.08,  0.10, -0.12],
  ]) {
    const flp = box(scG, EP.tinRust, fx, roofYNorth(fz) + 0.04, fz, fw, 0.028, fd, true);
    flp.rotation.set(rx, ry, rz);
  }
  // 东坡中段再添 1 处卷边锈铁皮斑块呼应破败质感
  const eastFlap = box(scG, EP.tinRust, 24.35, 3.96, 12.15, 0.52, 0.028, 0.76, true);
  eastFlap.rotation.set(-0.10, -0.15, -0.58);
  // [HKProps 统一植被资产] 西坡破洞边缘野蔓改用 buildWallVinesAndIvy
  const { root: roofHoleVine } = HKProps.buildWallVinesAndIvy(scG, {
    variant: 'cornerWrap', x: h1x0 - 0.06, y: roofYWest(h1x0) - 0.16, z: h1z1 - 0.02,
    ry: Math.PI * 0.5, scale: 0.58, seed: 731, weathering: 0.65,
  });
  roofHoleVine.userData.hkGroundExempt = { reason: 'wall_mounted', note: '西坡屋顶破洞边缘攀墙野蔓' };
  // 彻底重做西檐雨樋与落水管：紧贴檐底暗灰金属天沟（中段吊卡断裂微微下坠！）+ 集水斗 + S形鹅颈弯头贴墙落水管接入地面雨水井！
  cylinder(scG, EP.tinDark, [20.38, 3.21, 9.45],  [20.38, 3.21, 16.80], 0.050, 6);
  cylinder(scG, EP.tinDark, [20.38, 3.21, 16.80], [20.32, 2.94, 22.75], 0.048, 6); // 断卡微垂的南半截旧天沟
  for (const hz of [10.2, 12.6, 15.0, 16.7]) box(scG, WP.ironDark, 20.44, 3.21, hz, 0.14, 0.03, 0.03);
  // 集水斗 + 贴墙 S 形鹅颈弯头落水管 + 3 道墙卡 + 地面方形雨水井盖
  box(scG, EP.tinDark, 20.40, 3.10, 9.65, 0.14, 0.16, 0.16, true);
  curve(scG, EP.tinDark, [[20.40, 3.04, 9.65], [20.52, 2.86, 9.65], [20.78, 2.72, 9.65], [20.82, 2.52, 9.65]], 0.040, 10, 6);
  cylinder(scG, EP.tinDark, [20.82, 2.54, 9.65], [20.82, 0.16, 9.65], 0.040, 7);
  for (const cy of [0.75, 1.55, 2.30]) box(scG, WP.ironDark, 20.84, cy, 9.65, 0.12, 0.03, 0.10);
  box(scG, M.slab, 20.80, 0.10, 9.65, 0.36, 0.06, 0.36, true);
  box(scG, WP.ironDark, 20.80, 0.135, 9.65, 0.24, 0.015, 0.24);
  // [HKProps 统一植被资产] 南翼屋檐垂挂常春藤改用 buildWallVinesAndIvy
  [[25.80, 16.54, 1.25], [28.75, 16.56, 1.55]].forEach(([ex, ez, lenV], vi) => {
    const { root: eaveVine } = HKProps.buildWallVinesAndIvy(scG, {
      variant: 'hangingCurtain', x: ex, y: 3.24 - lenV, z: ez - 0.04,
      ry: Math.PI, scale: lenV * 0.42, seed: 732 + vi, weathering: 0.60,
    });
    eaveVine.userData.hkGroundExempt = { reason: 'wall_mounted', note: '南翼屋檐垂挂常春藤' };
  });
  for (const [tx, broken] of [[29.4, false], [30.9, true], [32.4, true]]) {
    cylinder(scG, EP.cedarDark, [tx, 3.24, 22.30], [tx, 4.64, 19.30], 0.072, 6);
    cylinder(scG, EP.cedarDark, [tx, 3.28, 22.25], [tx, 3.28, broken ? 18.20 : 16.35], 0.068, 6);
    cylinder(scG, EP.cedarDark, [tx, 3.28, 19.30], [tx, 4.64, 19.30], 0.062, 6);
    cylinder(scG, EP.cedarDark, [tx, 3.28, 20.60], [tx, 4.02, 19.30], 0.048, 5);
    if (!broken) cylinder(scG, EP.cedarDark, [tx, 4.64, 19.30], [tx, 3.24, 16.30], 0.068, 6);
    else         cylinder(scG, EP.cedarDark, [tx, 4.64, 19.30], [tx + 0.14, 3.55, 17.75], 0.062, 6);
  }
  cylinder(scG, EP.cedarDark, [28.7, 4.64, 19.30], [32.8, 4.50, 19.30], 0.085, 6);
  // [HKProps Single Source of Truth · Class 91] 塌方口 3 处残墙碎石升级为 buildLandscapeRocks('rubbleStone') 多球体精确碰撞
  [
    [29.05, 16.48, 0.56, 0.28, 0.48, 761],
    [33.55, 16.52, 0.62, 0.31, 0.54, 762],
    [33.65, 17.85, 0.68, 0.35, 0.60, 763],
  ].forEach(([rx, rz, sx, sy, sz, seed]) => {
    HKProps.buildLandscapeRocks(scG, {
      variant: 'rubbleStone', x: rx, y: 0.35, z: rz,
      sx, sy, sz, seed, weathering: 0.66, climbable: true,
    });
  });
  cylinder(scG, EP.cedarLite, [28.05, 0.38, 21.82], [28.22, 1.50, 21.96], 0.016, 5);
  box(scG, EP.ginkgo, 28.02, 0.44, 21.79, 0.22, 0.16, 0.05);

  // [v66] 教室室内：沧桑破损黑板（真实颗粒粉笔字 + 雨水冲刷模糊 + 裂纹缺角）+ 褪色课程表海报 + 精工讲台 + 独立多样式动态书本 + 可推课桌椅！
  const boardTex = imageTexture(640, 280, (g, w, h) => {
    // 1) 经年失修的老旧深绿黑板底色 + 不均匀板擦粉尘云雾
    const bg = g.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#1e3a2d'); bg.addColorStop(0.5, '#254537'); bg.addColorStop(1, '#1a3126');
    g.fillStyle = bg; g.fillRect(0, 0, w, h);
    let seed = 4217;
    const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
    // 大面积横向粉笔擦抹痕（灰白粉尘雾）
    for (let i = 0; i < 65; i++) {
      const sx = rnd() * w, sy = rnd() * h, sw = 50 + rnd() * 160, sh = 10 + rnd() * 28;
      g.fillStyle = `rgba(225,232,224,${0.018 + rnd() * 0.038})`;
      g.fillRect(sx, sy, sw, sh);
    }
    // 顶部漏雨流挂水渍与局部潮湿暗斑
    for (let i = 0; i < 18; i++) {
      const rx = 20 + rnd() * (w - 40), rh = 45 + rnd() * 210, rw = 4 + rnd() * 16;
      const rg = g.createLinearGradient(rx, 0, rx, rh);
      rg.addColorStop(0, 'rgba(14,24,18,0.48)');
      rg.addColorStop(0.6, 'rgba(18,32,24,0.22)');
      rg.addColorStop(1, 'rgba(18,32,24,0.0)');
      g.fillStyle = rg; g.fillRect(rx, 0, rw, rh);
    }
    // 2) 真实手写颗粒粉笔字：抖动+低不透明度+断续粉笔纹理+部分被雨水冲淡难以辨认！
    const drawChalkLine = (txt, x, y, size, baseAlpha, color, slant = -0.04) => {
      g.save();
      g.translate(x, y);
      g.transform(1, 0, slant, 1, 0, 0);
      g.font = `italic ${size}px "Klee One", "Yu Mincho", "Hiragino Mincho ProN", cursive, serif`;
      let cx = 0;
      for (let i = 0; i < txt.length; i++) {
        const ch = txt[i];
        const fade = (cx > 280 ? 0.52 : 1.0) * (0.45 + rnd() * 0.55); // 右侧与局部因漏雨冲刷明显模糊！
        const a = baseAlpha * fade;
        const jy = (rnd() - 0.5) * 3.5;
        // 粉笔颗粒：多层微偏虚描营造粗糙干粉感
        for (let k = 0; k < 3; k++) {
          g.fillStyle = color.replace('A', (a * (0.35 + k * 0.18)).toFixed(2));
          g.fillText(ch, cx + (rnd() - 0.5) * 2.2, jy + (rnd() - 0.5) * 2.0);
        }
        cx += g.measureText(ch).width + (rnd() - 0.3) * 2.5;
      }
      g.restore();
    };
    drawChalkLine('五月十四日（木）  日直：さとう', 42, 74, 30, 0.58, 'rgba(238,236,226,A)');
    drawChalkLine('一時間目：国語   二時間目：算数', 46, 126, 25, 0.48, 'rgba(232,230,220,A)');
    drawChalkLine('あしたは みんなで えんそく！', 52, 178, 26, 0.44, 'rgba(242,238,225,A)');
    drawChalkLine('ひかり坂分校 ４年１組', 310, 232, 22, 0.36, 'rgba(235,212,148,A)');
    // 3) 覆盖随机细碎黑板划痕与粉尘擦除斑点，打断字迹连续性，彻底消除印刷感！
    for (let i = 0; i < 480; i++) {
      g.fillStyle = rnd() > 0.35 ? `rgba(28,54,42,${0.25 + rnd() * 0.45})` : `rgba(220,226,218,${0.06 + rnd() * 0.12})`;
      g.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 6, 1 + rnd() * 3);
    }
    // 4) 黑板破损：斜向贯穿裂纹 + 右下角表层漆皮剥落露出深褐木底！
    g.strokeStyle = 'rgba(18,16,12,0.78)'; g.lineWidth = 3.2;
    g.beginPath(); g.moveTo(435, 16); g.lineTo(418, 92); g.lineTo(446, 168); g.lineTo(428, 264); g.stroke();
    g.strokeStyle = 'rgba(180,192,182,0.22)'; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(437, 16); g.lineTo(420, 92); g.lineTo(448, 168); g.lineTo(430, 264); g.stroke();
    // 右下角剥落露木底 + 左上角小片脱漆
    g.fillStyle = '#5c4632';
    g.beginPath(); g.moveTo(510, 268); g.lineTo(548, 212); g.lineTo(626, 186); g.lineTo(626, 268); g.closePath(); g.fill();
    g.fillStyle = '#473423';
    g.beginPath(); g.moveTo(534, 268); g.lineTo(568, 226); g.lineTo(626, 208); g.lineTo(626, 268); g.closePath(); g.fill();
    g.fillStyle = '#533e2b';
    g.beginPath(); g.moveTo(16, 16); g.lineTo(68, 16); g.lineTo(38, 52); g.lineTo(16, 62); g.closePath(); g.fill();
    // 破损旧木框内边
    g.strokeStyle = '#62442c'; g.lineWidth = 16; g.strokeRect(8, 8, w - 16, h - 16);
  });
  box(scG, EP.cedarDark, 29.85, 1.82, 22.22, 3.65, 1.48, 0.08, true);
  plaque(scG, 3.46, 1.32, 29.85, 1.82, 22.16, boardTex).rotation.y = Math.PI;
  // 右端微松脱下垂的旧粉笔槽（沧桑破损细节！）
  const chalkTray = box(scG, EP.cedar, 29.85, 1.07, 22.10, 3.60, 0.07, 0.16, true);
  chalkTray.rotation.z = 0.022;
  box(scG, M.cream,  29.15, 1.14, 22.10, 0.19, 0.055, 0.085); // 黑板擦
  box(scG, EP.cedarDark, 29.15, 1.17, 22.10, 0.19, 0.02, 0.085);
  for (const [cx, cm] of [[29.55, M.cream], [29.68, EP.flowerY], [29.82, EP.flowerP]]) {
    cylinder(scG, cm, [cx, 1.12, 22.08], [cx + 0.06, 1.12, 22.10], 0.011, 5);
  }
  // [v66 隐藏Bug #2修复] 黑板两侧褪色泛黄旧课程表 & 卷角手绘远足海报（告别纯色便利贴！）
  const posterL = imageTexture(160, 210, (g, w, h) => {
    g.fillStyle = '#ddd2b8'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#8b6e4e'; g.fillRect(10, 10, w - 20, 22);
    g.fillStyle = '#f2ead8'; g.font = 'bold 13px sans-serif'; g.fillText('じかんわり', 44, 26);
    g.strokeStyle = 'rgba(92,74,56,0.45)'; g.lineWidth = 1.5;
    for (let r = 0; r < 6; r++) g.strokeRect(12, 40 + r * 26, w - 24, 26);
    for (let c = 1; c < 5; c++) { g.beginPath(); g.moveTo(12 + c * 27, 40); g.lineTo(12 + c * 27, 196); g.stroke(); }
    g.fillStyle = 'rgba(130,108,74,0.22)'; g.fillRect(0, 140, w, 70);
  });
  const posterR = imageTexture(160, 130, (g, w, h) => {
    g.fillStyle = '#e2d7be'; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(196,118,96,0.55)'; g.beginPath(); g.arc(46, 48, 22, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(86,128,84,0.55)'; g.beginPath(); g.moveTo(10, 118); g.lineTo(70, 62); g.lineTo(150, 118); g.closePath(); g.fill();
    g.fillStyle = 'rgba(72,56,42,0.55)'; g.font = '12px serif'; g.fillText('はるのえんそく', 34, 110);
    g.fillStyle = 'rgba(110,90,62,0.20)'; g.fillRect(90, 0, 70, 50);
  });
  const pLM = plaque(scG, 0.70, 0.90, 27.35, 1.88, 22.19, posterL); pLM.rotation.set(0, Math.PI, -0.04);
  const pRM = plaque(scG, 0.64, 0.50, 32.35, 1.92, 22.19, posterR); pRM.rotation.set(0, Math.PI, 0.08);
  // 讲台 + 精工桌面陈设（翻开双页点名簿 + 木制教鞭 + 粉笔盒）
  box(scG, EP.cedar,     29.85, 0.42, 21.15, 2.65, 0.18, 1.25, true);
  box(scG, EP.cedarDark, 29.85, 0.92, 21.08, 0.98, 0.84, 0.58, true);
  box(scG, EP.cedarLite, 29.85, 1.36, 21.08, 1.08, 0.06, 0.64, true);
  // 翻开的点名簿（底壳 + 左右微翘双页）
  const regG = group(scG, 29.74, 1.40, 21.06); regG.rotation.y = 0.14;
  box(regG, toon(0x3a5244), 0, 0.006, 0, 0.34, 0.012, 0.23, false);
  const pgL = box(regG, M.paper, -0.078, 0.018, 0, 0.15, 0.012, 0.21, false); pgL.rotation.z = -0.07;
  const pgR = box(regG, M.paper,  0.078, 0.018, 0, 0.15, 0.012, 0.21, false); pgR.rotation.z =  0.07;
  cylinder(scG, EP.cedarDark, [29.45, 1.405, 20.92], [30.18, 1.405, 20.86], 0.008, 5); // 木制教鞭
  box(scG, M.red, 30.16, 1.425, 21.14, 0.12, 0.055, 0.09, false); // 粉笔纸盒

  // [HKProps Single Source of Truth · @correct] 教室9套静置课桌椅 + 桌面书本（纯静态总览，零动态物理队列）
  function buildSchoolBook(style, colIdx, x, y, z, yaw, seed) {
    zone07Adopt(scG, HKProps.buildCampusStationery(scG, {
      variant: 'schoolTextbook', bookStyle: style, colorIndex: colIdx,
      x, y, z, ry: yaw, seed, weathering: 0.45,
      name: style === 1 ? '翻开的练习册' : (style === 3 ? '笔记本与铅笔' : '昭和小学课本'),
    }));
  }

  function buildSchoolDesk(dx, dz, tilt = 0, hasBag = false, idx = 0) {
    const yaw = tilt * 1.4;
    const deskRoot = zone07Adopt(scG, HKProps.buildTablesAndDesks(scG, {
      x: dx, y: flY + 0.03, z: dz, ry: yaw,
      variant: 'schoolDesk', seed: 702 + idx, weathering: 0.56, name: '昭和课桌',
    })).root;
    if (hasBag) {
      const bagG = group(deskRoot, 0.30, 0.35, 0);
      box(bagG, M.red, 0, 0.15, 0, 0.14, 0.30, 0.24, true);
      box(bagG, M.dark, 0, 0.305, 0, 0.15, 0.025, 0.25, true);
      curve(bagG, M.dark, [[-0.04, 0.30, 0], [-0.02, 0.335, 0], [0.02, 0.335, 0], [0.04, 0.30, 0]], 0.008, 6, 4);
      if (window.HKRuntime && window.HKRuntime.zoneAssembly) {
        window.HKRuntime.zoneAssembly.stampPropSourceDeep(deskRoot, deskRoot.userData.propSource);
      }
    }

    const deskTopY = flY + 0.03 + 0.733;
    const cosY = Math.cos(yaw), sinY = Math.sin(yaw);
    const ldx1 = (idx % 2 === 0 ? -0.10 : 0.08), ldz1 = (idx % 3 === 0 ? 0.04 : -0.03);
    const bx1 = dx + ldx1 * cosY + ldz1 * sinY, bz1 = dz - ldx1 * sinY + ldz1 * cosY;
    buildSchoolBook(idx % 4, idx, bx1, deskTopY, bz1, yaw + ((idx % 3) - 1) * 0.18, 760 + idx * 4 + (idx % 4));
    if (idx % 3 === 0) {
      const ldx2 = 0.18, ldz2 = -0.08;
      const bx2 = dx + ldx2 * cosY + ldz2 * sinY, bz2 = dz - ldx2 * sinY + ldz2 * cosY;
      buildSchoolBook((idx + 2) % 4, idx + 3, bx2, deskTopY, bz2, yaw - 0.32, 761 + idx * 4 + ((idx + 2) % 4));
    }

    const chairOffset = 0.58 + Math.abs(tilt) * 0.16;
    const cx = dx - Math.sin(yaw) * chairOffset, cz = dz - Math.cos(yaw) * chairOffset;
    const chairYaw = yaw + tilt * 0.18;
    zone07Adopt(scG, HKProps.buildSeating(scG, {
      x: cx, y: flY + 0.03, z: cz, ry: chairYaw,
      variant: 'schoolChair', seed: 711 + idx, weathering: 0.56, name: '昭和学生椅',
    }));
  }
  let _deskIdx = 0;
  // [Class 95] 课桌三排整体北移留足讲台前 >=0.90m 宽敞通道，彻底杜绝角色在讲台边沿被课桌与讲桌夹卡！
  [27.45, 29.85, 32.25].forEach((dx, ci) => [17.10, 18.40, 19.65].forEach((dz, ri) => {
    const tilt = (ci === 2 && ri === 0) ? 0.24 : ((ci === 2 && ri === 1) ? -0.18 : ((ci === 0 && ri === 2) ? 0.16 : Math.sin(ci * 3 + ri) * 0.05));
    buildSchoolDesk(dx, dz, tilt, (ci === 0 && ri === 1) || (ci === 1 && ri === 0), _deskIdx++);
  }));
  // 教室地板散落旧报纸/试卷（统一升级为 HKProps.buildCleaningAndPaper('newspaper')）
  [[28.45, 17.85, 0.6], [30.85, 18.25, -0.9], [29.15, 19.65, 1.3], [31.55, 16.95, 0.3]].forEach(([px, pz, ry], pi) => {
    zone07Adopt(scG, HKProps.buildCleaningAndPaper(scG, {
      variant: 'newspaper', x: px, y: flY + 0.025, z: pz, ry,
      seed: 780 + pi, weathering: 0.62, scale: 0.56, name: '教室地板散落旧报纸',
    }));
  });

  // [HKProps Single Source of Truth · @correct] 职员室办公桌改由 buildTablesAndDesks('workBench') 原版资产（实际桌面顶 y = 1.216）
  zone07Adopt(scG, HKProps.buildTablesAndDesks(scG, {
    variant: 'workBench', x: 23.15, y: flY + 0.03, z: 18.25, ry: 0,
    seed: 720, weathering: 0.58, name: '职员室办公桌',
  }));
  const staffDeskTopY = 1.216;
  // 1) 银行台灯
  zone07Adopt(scG, HKProps.buildRetroAppliances(scG, {
    variant: 'bankerLamp', x: 22.72, y: staffDeskTopY, z: 18.44, ry: -0.35,
    seed: 721, weathering: 0.58, name: '职员室办公桌银行台灯',
  }));
  // 2) 陶瓷茶杯与茶托 / 教案册与钢笔 / 铁质笔筒 / 复古台历（全部 hkPortable: true，严密贴合桌面 y = 1.216）
  zone07Adopt(scG, HKProps.buildCampusStationery(scG, {
    variant: 'teacupSaucer', x: 23.56, y: staffDeskTopY, z: 18.14, ry: 0.20,
    seed: 751, weathering: 0.42, name: '职员室陶瓷茶杯',
  }));
  zone07Adopt(scG, HKProps.buildCampusStationery(scG, {
    variant: 'lessonLedger', x: 22.92, y: staffDeskTopY, z: 18.18, ry: 0.12,
    seed: 752, weathering: 0.48, name: '职员室教案册',
  }));
  zone07Adopt(scG, HKProps.buildCampusStationery(scG, {
    variant: 'penCup', x: 23.62, y: staffDeskTopY, z: 18.42, ry: -0.15,
    seed: 753, weathering: 0.45, name: '职员室铁质笔筒',
  }));
  zone07Adopt(scG, HKProps.buildCampusStationery(scG, {
    variant: 'deskCalendar', x: 23.30, y: staffDeskTopY, z: 18.44, ry: -0.22,
    seed: 754, weathering: 0.44, name: '职员室复古台历',
  }));

  // 3) 职员室老师木椅（HKProps.buildSeating('woodChair') 静置标准资产）
  zone07Adopt(scG, HKProps.buildSeating(scG, {
    variant: 'woodChair', x: 23.15, y: flY + 0.03, z: 19.12, ry: Math.PI,
    seed: 726, weathering: 0.58, name: '职员室老师木椅',
  }));

  // 4) 教员室后墙书柜（HKProps 标准书柜）
  zone07Adopt(scG, HKProps.buildShelvingAndStorage(scG, {
    variant: 'bookshelf', hasKeyBook: false, x: 22.15, y: flY, z: 22.08, ry: Math.PI,
    seed: 725, weathering: 0.58, name: '教员室木质书柜（西）',
  }));
  zone07Adopt(scG, HKProps.buildShelvingAndStorage(scG, {
    variant: 'bookshelf', hasKeyBook: false, x: 23.15, y: flY, z: 22.08, ry: Math.PI,
    seed: 727, weathering: 0.62, name: '教员室木质书柜（东）',
  }));

  // 5) 铸铁煤炉 + 四面安全护栏 + 屋顶烟囱（西移至 stX=21.68, stZ=20.30，彻底让开东侧蓝色铁柜前的 1.45m 宽通行净空！）
  const stX = 21.68, stZ = 20.30;
  cylinder(scG, M.dark, [stX, flY + 0.04, stZ], [stX, flY + 1.02, stZ], 0.26, 12);
  cylinder(scG, M.rust, [stX, flY + 0.44, stZ], [stX, flY + 0.62, stZ], 0.30, 12);
  cylinder(scG, M.steel,[stX, flY + 1.02, stZ], [stX, flY + 1.18, stZ], 0.13, 10);
  cylinder(scG, M.dark, [stX, flY + 1.02, stZ], [stX, 5.25, stZ], 0.088, 8);
  cylinder(scG, M.rust, [stX, 3.68, stZ], [stX, 3.76, stZ], 0.16, 10);
  cylinder(scG, M.rust, [stX, 5.22, stZ], [stX, 5.38, stZ], 0.15, 8);
  for (const [ox, oz] of [[-0.45, -0.45], [0.45, -0.45], [0.45, 0.45], [-0.45, 0.45]]) cylinder(scG, M.rust, [stX + ox, flY + 0.04, stZ + oz], [stX + ox, flY + 0.72, stZ + oz], 0.018, 5);
  box(scG, M.rust, stX, flY + 0.70, stZ - 0.45, 0.92, 0.03, 0.03);
  box(scG, M.rust, stX, flY + 0.70, stZ + 0.45, 0.92, 0.03, 0.03);
  box(scG, M.rust, stX - 0.45, flY + 0.70, stZ, 0.03, 0.03, 0.92);
  box(scG, M.rust, stX + 0.45, flY + 0.70, stZ, 0.03, 0.03, 0.92);

  // 6) 走廊机关书架（唯一 hasKeyBook: true）+ 职员室三门蓝色铁皮柜（前方 >1.45m 净空完全可达！）+ 挂钟 + 吊灯
  HKProps.buildShelvingAndStorage(scG, {
    variant: 'bookshelf', hasKeyBook: true, x: 21.90, y: 0.35, z: 10.05, ry: 0,
    seed: 723, weathering: 0.62,
  });
  HKProps.buildShelvingAndStorage(scG, {
    variant: 'lockerUnit', x: 24.55, y: 0.35, z: 22.02, ry: Math.PI,
    seed: 724, weathering: 0.60,
  });
  const { root: wallClockRoot } = HKProps.buildRetroAppliances(scG, {
    variant: 'wallClock', x: 25.40, y: 2.05, z: 19.30, ry: Math.PI / 2,
    seed: 722, weathering: 0.55,
  });
  wallClockRoot.userData.hkGroundExempt = { reason: 'wall_mounted', note: '教室西墙挂钟' };
  const { root: pendantLampRoot } = HKProps.buildRetroAppliances(scG, {
    variant: 'pendantLamp', noWallSwitch: true, x: 24.95, y: 3.65, z: 19.60, ry: 0,
    seed: 721, weathering: 0.60,
  });
  pendantLampRoot.userData.hkGroundExempt = { reason: 'ceiling_mounted', note: '职员室天花吊灯' };

  // 5) 室外全套设施 22 项微精修！
  // [Class 91 空间净空表] 统一登记校舍/校门/花坛/洗手池/时钟/兔笼/朝礼台/单杠/轮胎等实心占用，禁止植被穿模
  const ZONE07_SOLID_FOOTPRINTS = [
    { name: 'schoolhouse_west', x0: 20.65, x1: 25.58, z0: 9.55, z1: 22.65 },
    { name: 'schoolhouse_east', x0: 25.15, x1: 34.48, z0: 16.00, z1: 22.65 },
    { name: 'entrance_porch',   x0: 25.35, x1: 27.10, z0: 11.75, z1: 13.85 },
    { name: 'gate_west',        x0: 24.70, x1: 25.60, z0: -7.55, z1: -6.65 },
    { name: 'gate_east',        x0: 29.00, x1: 29.90, z0: -7.55, z1: -6.65 },
    { name: 'notice_board',     x0: 23.00, x1: 24.70, z0: -6.55, z1: -5.65 },
    { name: 'flowerbed_west',   x0: 20.25, x1: 22.65, z0: -6.58, z1: -5.26 },
    { name: 'flowerbed_east',   x0: 30.08, x1: 34.62, z0: -6.58, z1: -5.26 },
    { name: 'washbasin',        x0: 21.05, x1: 22.85, z0: -4.05, z1: 0.25 },
    { name: 'bicycle_mamachari', x0: 28.45, x1: 30.35, z0: -5.05, z1: -3.65 },
    { name: 'trash_bin',        x0: 22.90, x1: 23.80, z0: -3.40, z1: -2.50 },
    { name: 'wood_crate',       x0: 26.85, x1: 27.85, z0: 14.05, z1: 15.05 },
    { name: 'clock_tower',      x0: 23.15, x1: 24.15, z0: 5.72, z1: 6.68 },
    { name: 'rabbit_hutch',     x0: 20.38, x1: 22.32, z0: 7.28, z1: 8.92 },
    { name: 'hutch_bucket',     x0: 21.55, x1: 22.15, z0: 6.55, z1: 7.15 },
    { name: 'ginkgo_trunk',     x0: 22.05, x1: 23.28, z0: 2.65, z1: 3.88 },
    { name: 'podium_flag',      x0: 31.10, x1: 33.72, z0: -3.45, z1: -1.35 },
    { name: 'equip_chalk',      x0: 31.92, x1: 34.15, z0: -0.62, z1: 1.06 },
    { name: 'bars_and_tires',   x0: 32.82, x1: 33.48, z0: 1.95, z1: 12.62 },
    { name: 'main_walkway',     x0: 26.25, x1: 28.55, z0: -6.90, z1: 12.85 },
  ];
  function isZone07Clear(x, z, pad = 0.22) {
    for (let i = 0; i < ZONE07_SOLID_FOOTPRINTS.length; i++) {
      const fp = ZONE07_SOLID_FOOTPRINTS[i];
      if (x >= fp.x0 - pad && x <= fp.x1 + pad && z >= fp.z0 - pad && z <= fp.z1 + pad) return false;
    }
    return true;
  }

  // 5A. 【计划4+5合并 — 模块3：半垮沧桑石砌校门（一侧碎灯罩 + 爬藤柱 + 铰链松脱微垂卡草铁艺门！）】
  for (const [gx, brokenLamp] of [[25.15, false], [29.45, true]]) {
    box(eastScene, WP.stone,     gx, 0.18, -7.10, 0.74, 0.22, 0.74, true);
    box(eastScene, WP.stone,     gx, 1.02, -7.10, 0.58, 1.56, 0.58, true);
    box(eastScene, WP.stoneMoss, gx, 1.88, -7.10, 0.72, 0.16, 0.72, true);
    box(eastScene, WP.stone,     gx, 2.02, -7.10, 0.48, 0.12, 0.48, true);
    // 复古玻璃球门柱灯（东柱灯罩碎裂微歪！）
    cylinder(eastScene, WP.ironDark, [gx, 2.08, -7.10], [gx, 2.22, -7.10], 0.055, 8);
    if (!brokenLamp) {
      ellipsoid(eastScene, M.cream, gx, 2.34, -7.10, 0.13, 0.14, 0.13, smoothStone);
    } else {
      const brkPts = [
        new T.Vector2(0.001, -0.05), new T.Vector2(0.062, -0.05),
        new T.Vector2(0.112, 0.05), new T.Vector2(0.102, 0.052),
        new T.Vector2(0.054, -0.042), new T.Vector2(0.001, -0.042),
      ];
      const brokenCap = mesh(new T.LatheGeometry(brkPts, 10), M.cream, eastScene, true, true);
      brokenCap.position.set(gx + 0.02, 2.28, -7.10); brokenCap.rotation.z = 0.28;
    }
  }
  // [Class 94] 东侧门柱爬藤严密贴靠东门柱外侧东南角表面 (柱体 x:29.16..29.74, z:-7.39..-6.81)，绝不埋入柱心！
  zone07Adopt(eastScene, HKProps.buildWallVinesAndIvy(eastScene, {
    variant: 'cornerWrap', x: 29.76, y: 0.08, z: -6.78,
    ry: 0, scale: 0.56, seed: 734, weathering: 0.62, name: '东门柱爬藤',
  }));
  plaque(eastScene, 0.24, 0.74, 25.15, 1.15, -7.41, vintagePrint('ひかり坂', '小学校分校', '#ddd5be', '#2b4238', false, 80, 220));
  // 铁艺双开门静置为半敞校门（建筑门扇）
  for (const [gx, dir, ang, sag] of [
    [25.46,  1,  1.15, 0.0],
    [29.06, -1, -0.82, 0.082]
  ]) {
    const pivotY = 0.38; // 下铰链支点高度
    const gateLeaf = group(eastScene, gx, pivotY, -7.10);
    gateLeaf.userData.noMerge = true;
    gateLeaf.rotation.set(0, ang, sag);
    // 门柱侧固定下铰链与崩断残留的上铰链座
    box(gateLeaf, WP.ironDark, -dir * 0.02, 0.04, 0, 0.10, 0.09, 0.09, true);
    if (sag === 0) {
      box(gateLeaf, WP.ironDark, -dir * 0.02, 1.04, 0, 0.10, 0.09, 0.09, true);
    } else {
      // 断裂脱开的上铰链（柱侧残座 + 随门外倾脱开的门侧断耳）
      box(eastScene, WP.ironDark, 29.10, 1.42, -7.12, 0.09, 0.09, 0.09, true);
      box(gateLeaf, WP.ironDark, 0.02, 1.04, 0, 0.08, 0.08, 0.08, true);
    }
    box(gateLeaf, M.rust, dir * 0.90, 1.08, 0, 1.80, 0.07, 0.06, true);
    box(gateLeaf, M.rust, dir * 0.90, 0.52, 0, 1.80, 0.05, 0.05, true);
    box(gateLeaf, M.rust, dir * 0.90, -0.02, 0, 1.80, 0.07, 0.06, true);
    for (let k = 0; k <= 8; k++) {
      const px = dir * (0.08 + k * 0.21);
      cylinder(gateLeaf, M.rust, [px, -0.06, 0], [px, 1.24, 0], 0.020, 6);
      const tip = mesh(new T.ConeGeometry(0.032, 0.10, 4), M.rust, gateLeaf, true, true);
      tip.position.set(px, 1.29, 0);
    }
  }

  // 5B. 【计划4+5合并 — 模块3：失修破败红砖花坛（崩裂石压顶 + 疯长野生灌木/野草/野波斯菊，零乒乓球假花！）+ 东移分离的微倾老旧公告栏！】
  const brickTex = imageTexture(256, 128, (g, w, h) => {
    g.fillStyle = '#8c7b6a'; g.fillRect(0, 0, w, h);
    const tones = ['#8f5544', '#7e4a3b', '#965d4b', '#764538'];
    for (let r = 0; r < 4; r++) {
      const off = (r % 2) * 32;
      for (let c = -1; c < 5; c++) {
        g.fillStyle = tones[(r * 3 + c + 8) % 4];
        g.fillRect(c * 64 + off + 2, r * 32 + 2, 60, 28);
      }
    }
    g.fillStyle = 'rgba(78,98,54,0.34)'; g.fillRect(0, h - 30, w, 30);
  });
  brickTex.wrapS = brickTex.wrapT = T.RepeatWrapping;
  const brickMatFor = (rx, ry) => { const t = brickTex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); return new T.MeshToonMaterial({ map: t, gradientMap: toonRamp }); };
  const bedGrassCols = [new T.Color(0x4c743a), new T.Color(0x638a44), new T.Color(0x7e9a4e), new T.Color(0x9a8c50)];
  for (const [fx, fz, fw, fd] of [[21.45, -5.92, 2.20, 1.12], [32.35, -5.92, 4.35, 1.12]]) {
    box(eastScene, brickMatFor(fw * 1.1, 1.0), fx, 0.28, fz, fw, 0.40, fd, true);
    // 分段倒角风化青灰石压顶条（故意缺损一截 + 局部歪塌碎裂，告别光滑红板盖！）
    const nSeg = Math.max(3, Math.round(fw / 0.85));
    const segW = (fw + 0.04) / nSeg;
    for (let si = 0; si < nSeg; si++) {
      if (si === 1 && fw < 3.0) continue; // 西花坛缺损一块压顶石，透出松土！
      const sx = fx - (fw + 0.04) * 0.5 + (si + 0.5) * segW;
      const tilt = (si === 2) ? 0.14 : 0;
      rounded(eastScene, si % 2 ? M.slab : WP.stone, sx, 0.49 - tilt * 0.15, fz + fd * 0.48, segW - 0.03, 0.07, 0.14, 0.015).rotation.z = tilt;
      rounded(eastScene, WP.stone, sx, 0.49, fz - fd * 0.48, segW - 0.03, 0.07, 0.14, 0.015);
    }
    box(eastScene, M.soil, fx, 0.42, fz, fw - 0.20, 0.14, fd - 0.20);
    // [HKProps 统一植被资产] 红砖花坛内野草、蒲公英与野生灌木改用 buildGroundFlora
    const nClumps = Math.max(4, Math.round(fw * 2.2));
    for (let k = 0; k < nClumps; k++) {
      const wx = fx - fw * 0.30 + ((k + 0.5) / nClumps) * fw * 0.60 + Math.sin(k * 4.1) * 0.04;
      const wz = fz + Math.cos(k * 3.3) * 0.12;
      const vKind = (k % 4 === 1) ? 'dandelion' : ((k % 3 === 0) ? 'wildShrub' : 'grassTuft');
      HKProps.buildGroundFlora(eastScene, {
        variant: vKind, x: wx, y: 0.48, z: wz,
        ry: k * 1.15 + fx, scale: vKind === 'wildShrub' ? 0.44 : 0.58,
        seed: 740 + Math.round(fx * 10) + k, weathering: 0.58,
      });
    }
  }
  // [HKProps Single Source of Truth · @correct] 校园公告栏统一升级为标准资产 HKProps.buildNoticeBoard('school')
  HKProps.buildNoticeBoard(eastScene, {
    variant: 'school', x: 23.85, y: 0.08, z: -6.08, ry: 0.14,
    seed: 732, weathering: 0.65, name: '昭和木质公告栏',
  });

  // 5C. 【计划4+5合并 — 模块4：开裂长苔朝礼台 + 断绳空旗杆 + 砸裂体育器材箱 + 滚落泄气排球与生锈画线车！】
  box(eastScene, M.concrete, 32.40, 0.30, -2.40, 2.25, 0.46, 1.75, true);
  box(eastScene, M.slab,     32.40, 0.54, -2.40, 2.36, 0.07, 1.86, true);
  // [v64 图2&图3] 朝礼台旧草坪防滑垫（包边框架+防滑肋条）
  const podiumMatG = group(eastScene, 32.92, 0.582, -1.78);
  podiumMatG.rotation.y = 0.08;
  box(podiumMatG, toon(0x3b4d34, { paint: 'rough' }), 0, 0, 0, 0.70, 0.016, 0.46, true);
  box(podiumMatG, WP.stoneMoss, 0, 0.006, 0, 0.62, 0.012, 0.38, false);
  for (let ri = -2; ri <= 2; ri++) box(podiumMatG, toon(0x4a633d), 0, 0.013, ri * 0.068, 0.58, 0.005, 0.018, false);

  box(eastScene, M.concrete, 31.12, 0.24, -2.40, 0.42, 0.30, 1.35, true);
  box(eastScene, M.concrete, 30.72, 0.14, -2.40, 0.38, 0.14, 1.35, true);
  cylinder(eastScene, WP.ironDark, [32.40, 0.57, -2.92], [32.40, 0.70, -2.92], 0.17, 12);
  cylinder(eastScene, M.rust,      [32.40, 0.68, -2.92], [32.54, 5.65, -2.98], 0.048, 8);
  // 顶部滑轮罩与下部羊角系绳扣
  box(eastScene, WP.ironDark, 32.54, 5.58, -2.92, 0.07, 0.08, 0.09, false);
  cylinder(eastScene, M.steel, [32.54, 5.56, -2.86], [32.54, 5.56, -2.90], 0.028, 8);
  box(eastScene, WP.ironDark, 32.43, 1.48, -2.86, 0.05, 0.16, 0.05, false);
  cylinder(eastScene, WP.ironDark, [32.43, 1.40, -2.83], [32.43, 1.56, -2.83], 0.016, 6);
  ellipsoid(eastScene, M.yellow, 32.54, 5.74, -2.98, 0.10, 0.10, 0.10, smoothStone);

  // [v64 图2] 随风实时飘动摆荡的旗杆绳（顶部滑轮 <-> 下部系绳扣 + 下垂飘摆绳尾，动态顶点动画！）
  (function buildAnimatedFlagRope() {
    const N = 22;
    const pTop = V(32.54, 5.56, -2.88);
    const pCleat = V(32.43, 1.48, -2.84);
    const pTailEnd = V(32.46, 0.96, -2.76);
    const ropeMat = toon(0xece6d4, { side: T.DoubleSide });
    const makeRopeRibbon = (nSeg, width) => {
      const pos = new Float32Array((nSeg + 1) * 2 * 3);
      const idx = [];
      for (let i = 0; i < nSeg; i++) {
        const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
        idx.push(a, b, c, b, d, c);
      }
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const m = mesh(geo, ropeMat, eastScene, false, false);
      m.userData.noMerge = true;
      m.frustumCulled = false;
      return { geo, pos, nSeg, width };
    };
    const mainRope = makeRopeRibbon(N, 0.013);
    const tailRope = makeRopeRibbon(8, 0.012);
    const updateRibbon = (rb, pts) => {
      const pa = rb.pos;
      for (let i = 0; i <= rb.nSeg; i++) {
        const p = pts[i];
        const hw = rb.width * 0.5;
        pa[i * 6 + 0] = p.x - hw; pa[i * 6 + 1] = p.y; pa[i * 6 + 2] = p.z - hw * 0.6;
        pa[i * 6 + 3] = p.x + hw; pa[i * 6 + 4] = p.y; pa[i * 6 + 5] = p.z + hw * 0.6;
      }
      rb.geo.attributes.position.needsUpdate = true;
      rb.geo.computeVertexNormals();
    };
    const ptsMain = Array.from({ length: N + 1 }, () => V(0, 0, 0));
    const ptsTail = Array.from({ length: 9 }, () => V(0, 0, 0));
    const evalRope = (t) => {
      const gust = 0.72 + 0.28 * Math.sin(t * 1.45) + 0.16 * Math.sin(t * 3.6);
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        const belly = Math.sin(u * Math.PI);
        const wave = Math.sin(t * 2.6 - u * 4.2) * 0.085 * belly + Math.sin(t * 4.8 - u * 7.0) * 0.028 * belly;
        ptsMain[i].set(
          mix(pTop.x, pCleat.x, u) + (0.16 * gust + wave) * belly,
          mix(pTop.y, pCleat.y, u),
          mix(pTop.z, pCleat.z, u) + (0.12 * gust + wave * 0.75) * belly
        );
      }
      updateRibbon(mainRope, ptsMain);
      for (let i = 0; i <= 8; i++) {
        const u = i / 8;
        const whip = u * u * (0.14 * gust + Math.sin(t * 3.8 - u * 4.5) * 0.075);
        ptsTail[i].set(
          mix(pCleat.x, pTailEnd.x, u) + whip,
          mix(pCleat.y, pTailEnd.y, u) + Math.abs(whip) * 0.18,
          mix(pCleat.z, pTailEnd.z, u) + whip * 0.65
        );
      }
      updateRibbon(tailRope, ptsTail);
    };
    evalRope(0);
    if (typeof animators !== 'undefined') animators.push(evalRope);
  })();

  // [HKProps Single Source of Truth · @correct] 操场排球 / 石灰划线车 / 接力棒统一替换为标准资产
  zone07Adopt(eastScene, HKProps.buildCampusSportsGear(eastScene, {
    variant: 'volleyball', x: 31.35, y: 0.088, z: -0.35, ry: 0.4,
    seed: 741, weathering: 0.52, name: '操场排球',
  }));

  zone07Adopt(eastScene, HKProps.buildCampusSportsGear(eastScene, {
    variant: 'chalkLineCart', x: 32.35, y: 0.088, z: 0.62, ry: -0.68,
    seed: 742, weathering: 0.58, name: '操场石灰划线车',
  }));

  zone07Adopt(eastScene, HKProps.buildCampusSportsGear(eastScene, {
    variant: 'relayBaton', batonColor: 'red', x: 31.52, y: 0.088, z: 0.12, ry: -0.29,
    seed: 743, weathering: 0.45, name: '红色运动接力棒',
  }));
  zone07Adopt(eastScene, HKProps.buildCampusSportsGear(eastScene, {
    variant: 'relayBaton', batonColor: 'yellow', x: 31.58, y: 0.088, z: 0.56, ry: 0.28,
    seed: 744, weathering: 0.45, name: '黄色运动接力棒',
  }));
  // 操场褪色残缺「跳房子」粉笔圈（半被砂土落叶掩埋）
  for (const [hx, hz] of [[28.4, 3.2], [28.4, 3.85], [28.08, 4.45], [28.72, 4.45], [28.4, 5.05]]) {
    const ring = mesh(new T.RingGeometry(0.24, 0.28, 16), new T.MeshBasicMaterial({ color: 0xeae4d2, transparent: true, opacity: 0.34, side: T.DoubleSide }), eastScene, false, false);
    ring.rotation.x = -Math.PI / 2; ring.position.set(hx, 0.092, hz);
  }

  // 5D. [HKProps Single Source of Truth · @correct] 户外 4 龙头瓷砖洗手池统一替换为资产库标准复合设施
  HKProps.buildSchoolWashbasin(eastScene, {
    x: 21.75, y: 0.088, z: -1.65, ry: 0,
    seed: 731, weathering: 0.68, name: '4龙头瓷砖户外洗手池',
  });

  // [HKProps v3.2] 5D. 校园外墙水电件 + 操场/校门公共街具（外墙件贴墙并显式声明 wall_mounted，地面件严格贴操场/地面）
  const { root: wallAcRoot } = zone07Adopt(eastScene, HKProps.buildAcOutdoorUnit(eastScene, {
    variant: 'wallBracket', x: 34.30, y: 1.78, z: 20.90, ry: Math.PI / 2,
    seed: 730, weathering: 0.78,
  }));
  wallAcRoot.userData.hkGroundExempt = { reason: 'wall_mounted', note: '东翼教室外墙空调挂架' };
  const { root: wallMeterRoot } = zone07Adopt(eastScene, HKProps.buildPipesAndValves(eastScene, {
    variant: 'wallMeterBox', x: 34.30, y: 1.55, z: 19.70, ry: Math.PI / 2,
    seed: 731, weathering: 0.82,
  }));
  wallMeterRoot.userData.hkGroundExempt = { reason: 'wall_mounted', note: '东翼教室外墙水电表箱' };
  zone07Adopt(eastScene, HKProps.buildWallUtilities(eastScene, {
    variant: 'drainPipeSet', x: 34.30, y: 0.09, z: 20.25, ry: Math.PI / 2,
    seed: 732, weathering: 0.80,
  }));
  zone07Adopt(eastScene, HKProps.buildUtilityBins(eastScene, {
    variant: 'trashBin', x: 23.35, y: 0.09, z: -2.95, ry: 0.35,
    seed: 725, weathering: 0.76,
  }));
  // [Class 93+] 移至兔笼北侧靠边位 (21.85, 6.85)，把兔笼坡道正前方完全腾空给小兔子
  zone07Adopt(eastScene, HKProps.buildUtilityBins(eastScene, {
    variant: 'hollowBucket', x: 21.85, y: 0.09, z: 6.85, ry: -0.40,
    seed: 726, weathering: 0.68, name: '兔笼旁接水桶',
  }));
  HKProps.buildCratesAndBoxes(eastScene, {
    variant: 'woodCrate', x: 27.35, y: 0.09, z: 14.55, ry: 0.18,
    seed: 727, weathering: 0.66,
  });
  const { root: milkBoxRoot } = HKProps.buildCratesAndBoxes(eastScene, {
    variant: 'milkBox', x: 25.40, y: 0.85, z: 14.30, ry: Math.PI / 2,
    seed: 728, weathering: 0.70,
  });
  milkBoxRoot.userData.hkGroundExempt = { reason: 'wall_mounted', note: '校舍外墙挂式木制牛奶箱' };
  // [Class 94] 移出东侧红砖花坛 (x:30.08..34.62, z:-6.58..-5.26) 与东门柱，停放校庭空地可自由推滚/踢翻/扶正
  HKProps.buildBicycle(eastScene, {
    variant: 'mamachari', x: 29.40, y: 0.09, z: -4.35, ry: -0.25,
    seed: 729, weathering: 0.74, name: '昭和买菜自行车',
  });
  HKProps.buildGroundFlora(eastScene, {
    variant: 'wildShrub', x: 20.35, y: 0.09, z: 5.30, ry: 0.60,
    seed: 733, weathering: 0.72,
  });
  HKProps.buildGroundFlora(eastScene, {
    variant: 'grassTuft', x: 24.10, y: 0.09, z: -4.55, ry: 1.10,
    seed: 734, weathering: 0.68,
  });
  HKProps.buildWallVinesAndIvy(eastScene, {
    variant: 'wallClimber', x: 21.70, y: 0.09, z: 9.70, ry: Math.PI,
    seed: 735, weathering: 0.70,
  });

  // 5E. [HKProps Single Source of Truth · @correct] 校庭机械时钟塔统一替换为标准资产 HKProps.buildSchoolClockTower
  HKProps.buildSchoolClockTower(eastDynamic, {
    variant: 'campusClock', x: 23.65, y: 0.08, z: 6.20, ry: Math.PI * 0.35,
    seed: 733, weathering: 0.55, name: '校庭双面机械时钟塔',
  });

  // 5F. 【计划4+5合并 — 模块4：锈蚀三段铁单杠（垂挂断跳绳）+ 高精圆润褪色昭和彩色半埋轮胎（彻底删除10枚丑陋黑尖刺！）】
  const barX = 33.15, barZs = [2.20, 3.60, 5.00, 6.40], barHs = [1.02, 1.34, 1.66];
  for (let i = 0; i < 4; i++) {
    const h = i === 0 ? barHs[0] : (i === 3 ? barHs[2] : Math.max(barHs[i - 1], barHs[i]));
    box(eastScene, M.concrete, barX, 0.14, barZs[i], 0.30, 0.18, 0.30, true);
    cylinder(eastScene, M.rust, [barX, 0.14, barZs[i]], [barX, h + 0.14, barZs[i]], 0.052, 8);
  }
  for (let i = 0; i < 3; i++) {
    const yBar = barHs[i] + 0.10;
    cylinder(eastScene, i === 0 ? M.rust : M.steel, [barX, yBar, barZs[i]], [barX, yBar, barZs[i + 1]], 0.032, 8);
    for (const bz of [barZs[i], barZs[i + 1]]) cylinder(eastScene, WP.ironDark, [barX, yBar - 0.05, bz], [barX, yBar + 0.05, bz], 0.066, 8);
  }
  // 挂在中段铁单杠上的一截断掉褪色旧跳绳
  curve(eastScene, M.coral, [[barX, 1.44, 4.35], [barX - 0.06, 1.05, 4.38], [barX + 0.04, 0.56, 4.32]], 0.010, 10, 4);
  // 高细分圆润复古半埋彩色轮胎（零黑尖刺！含内侧轮唇边环、第3只微歪下陷 + 胎圈内外疯长野草与蒲公英！）
  const tireMats = [EP.tireRed, EP.tireYel, EP.tireBlu, EP.tinGreen];
  for (let i = 0; i < 4; i++) {
    const tz = 8.20 + i * 1.25;
    const tg = group(eastScene, 33.15, i === 2 ? 0.14 : 0.17, tz);
    if (i === 2) tg.rotation.set(0.06, 0.14, 0.16); // 第 3 只蓝轮胎略微歪斜下陷！
    else tg.rotation.y = (i % 2 ? 0.06 : -0.05);
    const tire = mesh(new T.TorusGeometry(0.44, 0.16, 16, 28), tireMats[i], tg, true, true);
    tire.rotation.y = Math.PI / 2;
    outline(tire, lineInk, 40);
    // 两侧微凹轮唇细节环（纯正圆润轮胎工艺，绝无外凸黑刺！）
    for (const ox of [-0.12, 0.12]) {
      const lip = mesh(new T.TorusGeometry(0.31, 0.022, 8, 22), M.dark, tg, false, true);
      lip.rotation.y = Math.PI / 2; lip.position.x = ox;
    }
    // [HKProps 统一植被资产] 胎脚杂草改用 buildGroundFlora
    HKProps.buildGroundFlora(eastScene, {
      variant: i % 2 === 0 ? 'grassTuft' : 'dandelion',
      x: 33.15 + (i % 2 ? -0.22 : 0.22), y: 0.09, z: tz + 0.34,
      ry: i * 1.35, scale: 0.58, seed: 755 + i, weathering: 0.56,
    });
  }

  // 5G. 【计划4+5合并 — 模块5：铁丝网门半敞空置的荒废木制兔笼（内里散乱干草 + 打翻小陶食盆 + 笼顶银杏落叶！）】
  const hutch = group(eastScene, 21.05, 0.08, 8.35);
  for (const hx of [-0.52, 0.52]) for (const hz of [-0.42, 0.42]) box(hutch, EP.cedarDark, hx, 0.30, hz, 0.09, 0.60, 0.09, true);
  box(hutch, EP.cedar, 0, 0.98, -0.40, 1.16, 0.88, 0.08, true);
  box(hutch, EP.cedar, 0, 0.98,  0.40, 1.16, 0.88, 0.08, true);
  box(hutch, EP.cedar, -0.54, 1.02, 0, 0.08, 0.96, 0.84, true);
  box(hutch, EP.cedarDark, 0, 0.56, 0, 1.14, 0.06, 0.84, true);
  box(hutch, EP.ginkgo, 0, 0.63, 0, 0.86, 0.08, 0.64);
  // 打翻侧倒的小陶食盆
  const bowl = cylinder(hutch, M.cream, [0.16, 0.66, 0.12], [0.26, 0.68, 0.16], 0.09, 8);
  // 半敞开的铁丝网门（早已空置荒废！）
  const hDoorG = group(hutch, 0.54, 0.97, -0.39);
  hDoorG.rotation.y = 2.18; // [v64] 大幅向外敞开 125°，彻底让开坡道供兔子自由进出！
  box(hDoorG, EP.cedarDark, 0,  0.37, 0.39, 0.05, 0.06, 0.80, true);
  box(hDoorG, EP.cedarDark, 0, -0.37, 0.39, 0.05, 0.06, 0.80, true);
  box(hDoorG, EP.cedarDark, 0, 0, 0.01, 0.05, 0.74, 0.06, true);
  box(hDoorG, EP.cedarDark, 0, 0, 0.77, 0.05, 0.74, 0.06, true);
  const hMesh = mesh(new T.PlaneGeometry(0.72, 0.68), wireMatCache(2.4, 2.4), hDoorG, false, false);
  hMesh.rotation.y = Math.PI / 2; hMesh.position.set(0, 0, 0.39);
  const hRoof = box(hutch, EP.tinRust, 0.02, 1.46, 0, 1.44, 0.07, 1.16, true); hRoof.rotation.z = -0.14;
  const hRamp = box(hutch, EP.cedarLite, 0.88, 0.34, 0, 0.88, 0.06, 0.36, true); hRamp.rotation.z = -0.58;

  // 5H. [HKProps Single Source of Truth · Class 91] 校庭大银杏树统一迁移至 HKProps.buildHeroTrees('ginkgo')（自带胶囊主干碰撞体）+ 保留 36 片实时风吹飘落银杏叶！
  const gx = 22.65, gz = 3.25;
  let gSeed = 29;
  const gRand = () => { gSeed = (gSeed * 16807) % 2147483647; return (gSeed - 1) / 2147483646; };
  zone07Adopt(eastScene, HKProps.buildHeroTrees(eastScene, {
    variant: 'ginkgo', x: gx, y: 0.08, z: gz, ry: 0.28,
    scale: 1.08, seed: 729, weathering: 0.55, name: '校庭大银杏',
  }));

  // 4) 36 片动态实时风吹飘落银杏叶粒子（扇形薄片 + 螺旋翻转飘坠 + 联动大风/暴雨/雪天！）
  const fallLeafGeo = new T.CircleGeometry(0.085, 5, 0.2, Math.PI * 0.85);
  const fallLeafMats = [toon(0xf2dc68), toon(0xe6c844), toon(0xd8ae34)];
  fallLeafMats.forEach(m => { m.side = T.DoubleSide; });
  const fallingGinkgo = [];
  for (let fi = 0; fi < 36; fi++) {
    const fm = mesh(fallLeafGeo, fallLeafMats[fi % 3], eastDynamic, false, false);
    const ang = gRand() * TAU, r0 = 0.4 + gRand() * 2.1;
    const bx = gx + Math.cos(ang) * r0, bz = gz + Math.sin(ang) * r0;
    const startY = 3.6 + gRand() * 2.2;
    fm.position.set(bx, 0.12 + gRand() * (startY - 0.12), bz);
    fallingGinkgo.push({
      m: fm, bx, bz, startY,
      spd: 0.34 + gRand() * 0.32,
      swayR: 0.32 + gRand() * 0.48,
      phase: gRand() * TAU,
      restTimer: 0
    });
  }
  let lastGinkgoT = 0;
  animators.push((t) => {
    const dt = Math.min(0.05, Math.max(0.001, t - lastGinkgoT));
    lastGinkgoT = t;
    const wCur = (typeof WeatherSystem !== 'undefined' && WeatherSystem.current) ? WeatherSystem.current : 'clear';
    const isSnow = (wCur === 'snow');
    const windMult = (wCur === 'windy' || wCur === 'storm') ? 2.45 : (wCur === 'rain' ? 1.35 : 1.0);
    for (const gl of fallingGinkgo) {
      gl.m.visible = !isSnow;
      if (isSnow) continue;
      if (gl.restTimer > 0) {
        gl.restTimer -= dt;
        if (gl.restTimer <= 0) {
          gl.m.position.set(gl.bx, gl.startY, gl.bz);
        }
        continue;
      }
      gl.m.position.y -= dt * gl.spd * (0.85 + 0.35 * windMult);
      const drift = (gl.startY - gl.m.position.y) * 0.28 * windMult;
      gl.m.position.x = gl.bx + drift + Math.sin(t * 1.6 * windMult + gl.phase) * gl.swayR;
      gl.m.position.z = gl.bz + drift * 0.42 + Math.cos(t * 1.2 * windMult + gl.phase) * gl.swayR * 0.75;
      gl.m.rotation.set(
        t * 2.2 * gl.spd + gl.phase,
        t * 1.5 + gl.phase * 1.3,
        Math.sin(t * 2.6 + gl.phase) * 0.9
      );
      if (gl.m.position.y <= 0.105) {
        gl.m.position.y = 0.105;
        gl.m.rotation.set(-Math.PI * 0.5, gl.phase, 0);
        gl.restTimer = 2.2 + (gl.phase % 2.4);
      }
    }
  });

  // 5I. 【全场景统一小动物规范 DioramaWildlifeKit v2.0】按 window.DIORAMA_WILDLIFE_TABLE 1:1 绑定注册全图16组动物并生成3只多动作小兔子！
  if (window.DioramaWildlifeKit && window.DIORAMA_WILDLIFE_TABLE) {
    for (const [k, entry] of Object.entries(window.DIORAMA_WILDLIFE_TABLE)) {
      if (entry.species === 'rabbit') {
        window.DioramaWildlifeKit.registerExisting(k, entry); // upgraded to v2.6 workshop rabbits
      } else {
        window.DioramaWildlifeKit.registerExisting(k, entry);
      }
    }
  }
  // [HKProps 统一植被资产 · Class 91] 校园围栏边杂草、蕨类与苔藓全量迁移至 buildGroundFlora（受 ZONE07_SOLID_FOOTPRINTS 净空保护）
  for (let i = 0; i < 24; i++) {
    const fx = 20.65 + gRand() * 13.4, fz = -5.6 + gRand() * 27.6;
    if (!isZone07Clear(fx, fz, 0.42)) continue;
    if (fx > 24.5 && fx < 32.5 && fz > -3.5 && fz < 12.0 && i % 4 !== 0) continue;
    const vKind = (i % 7 === 0) ? 'fern' : ((i % 5 === 0) ? 'moss' : ((i % 4 === 0) ? 'dandelion' : 'grassTuft'));
    zone07Adopt(eastScene, HKProps.buildGroundFlora(eastScene, {
      variant: vKind, x: fx, y: 0.09, z: fz,
      ry: gRand() * TAU, scale: vKind === 'fern' ? (0.68 + gRand() * 0.22) : (0.62 + gRand() * 0.26),
      seed: 770 + i, weathering: 0.56, name: '校园围栏边野草',
    }));
  }
  // 大银杏树下无人清扫的金黄银杏落叶厚毯（InstancedMesh 单 DrawCall，纯静态观感细节）
  const fallGkCols = [new T.Color(0xe6cf4e), new T.Color(0xd5b83c), new T.Color(0xf0e072), new T.Color(0xc99c38)];
  const fallenPts = [];
  for (let k = 0; k < 115; k++) {
    const a = gRand() * TAU;
    const dist = Math.pow(gRand(), 0.75) * 5.2;
    const lx = gx + Math.cos(a) * dist, lz = gz + Math.sin(a) * dist;
    if (lx < 20.1 || lx > 34.4 || lz < -5.8 || lz > 12.6) continue;
    if (lx > 21.1 && lx < 22.3 && lz > -3.4 && lz < 0.1) continue; // 避开洗手池本体内部
    fallenPts.push([lx, 0.095, lz, gRand() * TAU, 0.90 + gRand() * 0.35, k % 4]);
  }
  for (const [lx, ly, lz] of [[20.95, 1.56, 8.22], [21.18, 1.54, 8.48], [21.02, 1.56, 8.55], [25.65, 3.30, 16.50], [24.85, 3.74, 17.30], [23.95, 4.18, 18.25]]) {
    fallenPts.push([lx, ly, lz, lx * 2.1, 1.05, Math.round(lx * 10) % 4]);
  }
  if (fallenPts.length > 0) {
    const instMat = new T.MeshToonMaterial({ color: 0xffffff, gradientMap: toonRamp, side: T.DoubleSide });
    const instLeaves = new T.InstancedMesh(fallLeafGeo, instMat, fallenPts.length);
    const dummy = new T.Object3D();
    for (let idx = 0; idx < fallenPts.length; idx++) {
      const [lx, ly, lz, ry, sc, ci] = fallenPts[idx];
      dummy.position.set(lx, ly, lz);
      dummy.rotation.set(-Math.PI * 0.5, ry, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      instLeaves.setMatrixAt(idx, dummy.matrix);
      instLeaves.setColorAt(idx, fallGkCols[ci]);
    }
    instLeaves.instanceMatrix.needsUpdate = true;
    if (instLeaves.instanceColor) instLeaves.instanceColor.needsUpdate = true;
    instLeaves.name = '银杏落叶厚毯';
    instLeaves.userData.noCollide = true;
    instLeaves.receiveShadow = true;
    eastScene.add(instLeaves);
  }
})();

// =========================================================================
// [PHASE 2 - ROUND 3] 精准对齐 L 型校舍、校园围栏、高架车厢贯通与第3节脱轨车厢真中空可进入碰撞
// =========================================================================
(function buildPhase2Round3() {
  const tmpCar3V = new T.Vector3();
  const tmpCar3Out = new T.Vector3();

  window.__eastFloorY = function(x, z, curY) {
    // 0) 脱轨第 3 节尾车真中空可进入车厢内部倾斜木地板！
    if (window.__car3InvMat && window.__car3Mat && x >= 21.0 && x <= 27.8 && z <= -15.0 && z >= -21.8) {
      tmpCar3V.set(x, curY, z).applyMatrix4(window.__car3InvMat);
      if (Math.abs(tmpCar3V.x) < 0.88 && Math.abs(tmpCar3V.z) < 3.16 && tmpCar3V.y > -1.45 && tmpCar3V.y < 1.15) {
        tmpCar3Out.set(tmpCar3V.x, -0.82, tmpCar3V.z).applyMatrix4(window.__car3Mat);
        return tmpCar3Out.y;
      }
    }
    // 1) L型校舍室内地板与讲台
    const inWestWing = (x >= 20.85 && x <= 25.35 && z >= 9.75 && z <= 22.45);
    const inSouthWing = (x >= 25.25 && x <= 34.25 && z >= 16.15 && z <= 22.45);
    if (inWestWing || inSouthWing) {
      if (x >= 28.50 && x <= 31.20 && z >= 20.50 && z <= 21.85) return 0.50;
      return 0.35;
    }
    if ((x >= 25.30 && x <= 26.55 && z >= 9.90 && z <= 16.20) || (x >= 25.30 && x <= 28.65 && z >= 15.05 && z <= 16.20)) return 0.30;
    // [v66] 玄关门外石踏步平滑阶梯过渡
    if (x > 26.55 && x <= 27.18 && z >= 11.72 && z <= 13.88) return 0.22;
    // 2) 操场水泥朝礼台与西向踏步
    if (x >= 31.22 && x <= 33.58 && z >= -3.32 && z <= -1.48) return 0.57;
    if (x >= 30.52 && x < 31.22 && z >= -3.10 && z <= -1.70) return 0.34;
    // [v66/v67] 校门两侧红砖花坛、4只彩色轮胎、倾倒木长椅、合盖体育用具箱均可正常起跳站上去！
    if (z >= -6.50 && z <= -5.34 && ((x >= 20.32 && x <= 22.58) || (x >= 30.15 && x <= 34.55)) && curY >= 0.30) return 0.50;
    if (x >= 32.92 && x <= 33.38 && curY >= 0.44) {
      for (const tz of [8.20, 9.45, 10.70, 11.95]) {
        if (Math.abs(z - tz) <= 0.56) return 0.74;
      }
    }
    if (x >= 29.85 && x <= 31.45 && z >= 13.15 && z <= 14.22 && curY >= 0.34) return 0.56;
    if (x >= 32.85 && x <= 34.05 && z >= -0.52 && z <= 0.22 && curY >= 0.58) return 0.86;
    // 3) 操场砂土与公路
    if (z >= -7.25) return 0.10;
    if (z >= -8.95 || (z >= -15.35 && z <= -14.25)) return 0.105;
    if (z > -14.25 && z < -8.95) return 0.055;
    // 4) 观鸟木栈道及引桥踏步（精确匹配远端 z < -22.0 塌陷下沉坡度，杜绝浮空）
    if (x >= 27.95 && x <= 29.75 && z >= -25.10 && z <= -17.10) {
      if (z > -18.85) {
        const t = clamp((-17.10 - z) / 1.75, 0, 1);
        return mix(-0.32, -1.28, t);
      }
      if (z < -22.00) {
        const sagT = clamp((-22.00 - z) / 3.05, 0, 1);
        return -1.28 - sagT * 0.36;
      }
      return -1.28;
    }
    return typeof window.__eastBankY === 'function' ? window.__eastBankY(x, z) : -3.78;
  };

  // ---------------------------------------------------------------------------
  // Zone-07 Architectural Shell Static Boxes — 100% owned by this zone.
  // Migrated out of legacy inline registration; every box is registered through
  // HKRuntime.zoneAssembly.registerStaticBox (core/overview/collider_registry.js
  // keeps ZERO hardcoded Zone-07 boxes). HKProps assets carry their own precise
  // colliders, so no coarse boxes duplicate upgraded assets (e.g. removed the
  // old teacher-desk box after upgrading to buildTablesAndDesks('workBench')).
  // ---------------------------------------------------------------------------
  const ZONE07_SHELL_BOXES = [
    // 校园四周铁丝网围栏（仅留空石砌校门 x: 25.25..29.35, z = -7.10）
    { id: 'zone07_fence_nw',        x0: 19.60, x1: 24.90, y0: 0.05, y1: 1.95, z0: -7.25, z1: -6.95 },
    { id: 'zone07_fence_ne',        x0: 29.70, x1: 35.40, y0: 0.05, y1: 1.95, z0: -7.25, z1: -6.95 },
    { id: 'zone07_fence_east',      x0: 35.15, x1: 35.42, y0: 0.05, y1: 1.95, z0: -7.20, z1: 25.35 },
    { id: 'zone07_fence_south',     x0: 19.60, x1: 35.40, y0: 0.05, y1: 1.95, z0: 25.05, z1: 25.35 },
    { id: 'zone07_fence_west',      x0: 19.58, x1: 19.86, y0: 0.05, y1: 1.95, z0: -7.20, z1: 25.35 },
    // L型校舍外墙与隔墙
    { id: 'zone07_school_south_wall', x0: 20.78, x1: 34.32, y0: 0.05, y1: 3.40, z0: 22.28, z1: 22.54 },
    { id: 'zone07_school_west_wall',  x0: 20.78, x1: 21.04, y0: 0.05, y1: 3.40, z0:  9.68, z1: 22.52 },
    { id: 'zone07_school_north_wall', x0: 20.78, x1: 25.42, y0: 0.05, y1: 3.40, z0:  9.68, z1:  9.94 },
    { id: 'zone07_school_east_wall_n', x0: 25.18, x1: 25.44, y0: 0.05, y1: 3.40, z0:  9.70, z1: 12.18 },
    { id: 'zone07_school_east_wall_m', x0: 25.18, x1: 25.44, y0: 0.05, y1: 3.40, z0: 13.42, z1: 17.42 },
    { id: 'zone07_school_east_wall_s', x0: 25.18, x1: 25.44, y0: 0.05, y1: 3.40, z0: 18.58, z1: 22.45 },
    { id: 'zone07_school_mid_wall',    x0: 25.20, x1: 28.55, y0: 0.05, y1: 3.40, z0: 16.08, z1: 16.34 },
    { id: 'zone07_school_east_wing',   x0: 34.08, x1: 34.34, y0: 0.05, y1: 3.40, z0: 18.80, z1: 22.52 },
    // 室内硬质建筑/设备陈设（讲台、铸铁煤炉、真中空下駄箱）
    { id: 'zone07_class_podium',    x0: 29.32, x1: 30.38, y0: 0.30, y1: 1.42, z0: 20.75, z1: 21.42 },
    { id: 'zone07_staff_stove',     x0: 21.21, x1: 22.15, y0: 0.30, y1: 2.30, z0: 19.83, z1: 20.77 },
    { id: 'zone07_shoe_cabinet',    x0: 22.96, x1: 24.34, y0: 0.30, y1: 1.38, z0:  9.98, z1: 10.42 },
    // 室外校园建筑设施
    { id: 'zone07_gate_pillar_w',   x0: 24.78, x1: 25.52, y0: 0.05, y1: 2.15, z0: -7.48, z1: -6.72 },
    { id: 'zone07_gate_pillar_e',   x0: 29.08, x1: 29.82, y0: 0.05, y1: 2.15, z0: -7.48, z1: -6.72 },
    { id: 'zone07_flowerbed_w',     x0: 20.35, x1: 22.55, y0: 0.05, y1: 0.49, z0: -6.48, z1: -5.36 },
    { id: 'zone07_flowerbed_e',     x0: 30.18, x1: 34.52, y0: 0.05, y1: 0.49, z0: -6.48, z1: -5.36 },
    // 兔笼本体 / 敞开门 / 坡道（建筑木构与铁丝网设施）
    { id: 'zone07_rabbit_hutch',    x0: 20.48, x1: 21.65, y0: 0.05, y1: 1.55, z0:  7.88, z1:  8.82 },
    { id: 'zone07_hutch_door',      x0: 21.12, x1: 21.66, y0: 0.55, y1: 1.40, z0:  7.36, z1:  7.96 },
    { id: 'zone07_hutch_ramp',      x0: 21.58, x1: 22.22, y0: 0.08, y1: 0.56, z0:  8.14, z1:  8.56 },
    // 朝礼台台体与旗杆
    { id: 'zone07_podium_base',     x0: 31.22, x1: 33.58, y0: 0.05, y1: 0.55, z0: -3.34, z1: -1.46 },
    { id: 'zone07_flagpole',        x0: 32.22, x1: 32.68, y0: 0.56, y1: 5.80, z0: -3.12, z1: -2.74 },
    // 三段式铁单杠 4 根独立立柱 + 3 根悬空横杠
    { id: 'zone07_bar_post_1',      x0: 33.00, x1: 33.30, y0: 0.05, y1: 1.18, z0:  2.06, z1:  2.34 },
    { id: 'zone07_bar_post_2',      x0: 33.00, x1: 33.30, y0: 0.05, y1: 1.50, z0:  3.46, z1:  3.74 },
    { id: 'zone07_bar_post_3',      x0: 33.00, x1: 33.30, y0: 0.05, y1: 1.82, z0:  4.86, z1:  5.14 },
    { id: 'zone07_bar_post_4',      x0: 33.00, x1: 33.30, y0: 0.05, y1: 1.82, z0:  6.26, z1:  6.54 },
    { id: 'zone07_bar_low',         x0: 33.08, x1: 33.22, y0: 1.07, y1: 1.17, z0:  2.20, z1:  3.60 },
    { id: 'zone07_bar_mid',         x0: 33.08, x1: 33.22, y0: 1.39, y1: 1.49, z0:  3.60, z1:  5.00 },
    { id: 'zone07_bar_high',        x0: 33.08, x1: 33.22, y0: 1.71, y1: 1.81, z0:  5.00, z1:  6.40 },
    // 4 只半埋彩色轮胎
    { id: 'zone07_tire_red',        x0: 32.95, x1: 33.35, y0: 0.05, y1: 0.72, z0:  7.64, z1:  8.76 },
    { id: 'zone07_tire_yellow',     x0: 32.95, x1: 33.35, y0: 0.05, y1: 0.72, z0:  8.89, z1: 10.01 },
    { id: 'zone07_tire_blue',       x0: 32.95, x1: 33.35, y0: 0.05, y1: 0.70, z0: 10.14, z1: 11.26 },
    { id: 'zone07_tire_green',      x0: 32.95, x1: 33.35, y0: 0.05, y1: 0.72, z0: 11.39, z1: 12.51 },
    // 玄关雨棚立柱 / 雨伞架 / 缘侧走廊立柱
    { id: 'zone07_porch_post_n',    x0: 26.82, x1: 26.98, y0: 0.05, y1: 2.50, z0: 11.88, z1: 12.04 },
    { id: 'zone07_porch_post_s',    x0: 26.82, x1: 26.98, y0: 0.05, y1: 2.50, z0: 13.56, z1: 13.72 },
    { id: 'zone07_umbrella_rack',   x0: 26.45, x1: 26.75, y0: 0.05, y1: 0.80, z0: 13.29, z1: 13.59 },
    { id: 'zone07_engawa_post_1',   x0: 25.65, x1: 25.79, y0: 0.05, y1: 3.20, z0: 10.08, z1: 10.22 },
    { id: 'zone07_engawa_post_2',   x0: 25.65, x1: 25.79, y0: 0.05, y1: 3.20, z0: 15.58, z1: 15.72 },
    // 教室正面残墙段
    { id: 'zone07_class_nwall_w',   x0: 28.48, x1: 29.40, y0: 0.05, y1: 1.44, z0: 16.08, z1: 16.34 },
    { id: 'zone07_class_nwall_e',   x0: 33.32, x1: 34.34, y0: 0.05, y1: 0.94, z0: 16.08, z1: 16.34 },
    { id: 'zone07_class_ewall_mid', x0: 34.08, x1: 34.34, y0: 0.05, y1: 1.24, z0: 17.28, z1: 18.42 },
    { id: 'zone07_class_ewall_s',   x0: 34.08, x1: 34.34, y0: 0.05, y1: 2.04, z0: 18.40, z1: 19.32 },
  ];
  for (let bi = 0; bi < ZONE07_SHELL_BOXES.length; bi++) zone07RegisterShellBox(ZONE07_SHELL_BOXES[bi]);

  // ---------------------------------------------------------------------------
  // 7) 07 区废土世界观纯自然夜景光影（零电力：银杏树冠月光光锥 + 校舍屋顶破洞体积月光
  //    + 大银杏/兔笼草坪原生实光萤火虫群 ×2 + 室内定向防漏光荧光菌菇 ×2 + 室外原生实光荧光菌菇 ×2）
  //    总实光占 6/16 槽位（4 PointLight + 2 inward_spotlight），全部由资产库原生驱动，零 noLocalLight 旁路。
  // ---------------------------------------------------------------------------
  (function buildZone07NightLighting() {
    // 7A. 大银杏树冠丝绸月光光锥（零 raymarch 开销，自带 uSceneDepth 软深度裁切，晴夜自动转 #9ec8ff 银蓝月光）
    if (window.HKLightingFX && typeof window.HKLightingFX.addCanopyShafts === 'function') {
      window.HKLightingFX.addCanopyShafts({
        id: 'zone07_ginkgo_canopy',
        parent: eastDynamic,
        nightAtten: 0.72,
        maxSwingDeg: 12,
        shafts: [
          { top: [22.10, 4.75, 2.95], low: [23.35, 0.10, 4.15], r: [0.24, 0.82], power: 0.34 },
          { top: [23.15, 4.95, 3.55], low: [24.40, 0.10, 4.85], r: [0.22, 0.74], power: 0.30 },
          { top: [22.35, 4.45, 4.20], low: [23.45, 0.10, 5.55], r: [0.20, 0.66], power: 0.26 },
        ],
      });
    }

    // 7B. L 型校舍南翼屋顶破洞 #2 真实阴影体积月光盒（roofClip 严格低于铁皮屋顶下表面 0.02m，零溢光）
    if (window.HKLightingFX && typeof window.HKLightingFX.addVolumetricZone === 'function') {
      window.HKLightingFX.addVolumetricZone({
        id: 'zone07_school_roof_hole',
        parent: eastDynamic,
        bounds: { min: [25.60, 0.35, 16.35], max: [28.75, 4.56, 19.25] },
        roofClip: { ridgeZ: 19.30, ridgeY: 4.56, slope: 0.493 },
        shape: 'softbox',
        crepuscular: 1.0,
        bottomFade: 0.36,
        density: 0.84,
        striation: 0.54,
        heightFalloff: 0.26,
        power: 0.70,
        dayScale: 0.56,
        nightScale: 1.18,
        angleWindow: { minElevDeg: 20, maxElevDeg: 70 },
      });
    }

    // 7C. 主焦点暖黄绿萤火虫群 ×2（沿用资产库黄金高度带原生领航实光，自然照亮银杏树干、草坪、钟楼与兔笼周边）
    const ginkgoFireflyAnchors = [
      [21.65, 0.92, 2.55, 0.04], [22.25, 1.35, 2.25, 0.08], [23.35, 1.15, 2.45, 0.02],
      [24.15, 0.98, 2.95, 0.10], [21.85, 1.55, 3.65, 0.06], [23.85, 1.45, 3.80, 0.04],
      [24.55, 1.05, 4.25, 0.12], [22.55, 0.96, 4.55, 0.05], [23.25, 1.38, 4.90, 0.08],
      [21.95, 0.88, 5.05, 0.03], [24.20, 1.22, 5.30, 0.09], [22.95, 1.62, 3.15, 0.05],
      [23.55, 0.95, 3.35, 0.06], [22.05, 1.25, 4.15, 0.10], [24.40, 1.42, 3.45, 0.04],
      [22.80, 1.10, 5.45, 0.07],
    ];
    zone07Adopt(eastDynamic, HKProps.buildFireflySwarm(eastDynamic, {
      variant: 'meadow',
      anchors: ginkgoFireflyAnchors,
      floorY: 0.088,
      lightPriority: 2,
      seed: 761,
      name: '大银杏树下夏夜萤火虫群',
    }));

    const hutchLawnFireflyAnchors = [
      [22.55, 0.92, 7.10, 0.05], [23.35, 1.18, 7.35, 0.08], [24.25, 1.02, 7.60, 0.03],
      [22.75, 1.35, 8.15, 0.10], [23.65, 0.96, 8.45, 0.04], [24.65, 1.28, 8.40, 0.08],
      [22.95, 1.08, 9.15, 0.06], [24.10, 1.42, 9.35, 0.12], [25.05, 1.05, 9.65, 0.05],
      [23.55, 0.90, 9.80, 0.07], [24.85, 1.32, 10.25, 0.09], [23.20, 1.52, 7.90, 0.04],
    ];
    zone07Adopt(eastDynamic, HKProps.buildFireflySwarm(eastDynamic, {
      variant: 'meadow',
      anchors: hutchLawnFireflyAnchors,
      floorY: 0.088,
      lightPriority: 2,
      seed: 762,
      name: '兔笼草坪夏夜萤火虫群',
    }));

    // 7D. 室内暗角定向幽青荧光菌菇 ×2（自动升级为 inward_spotlight，外墙背面 0 漏光）
    const z7WestWingBounds = { minX: 21.02, maxX: 25.18, minZ: 9.92, maxZ: 22.28 };
    const z7EastWingBounds = { minX: 25.30, maxX: 34.08, minZ: 16.32, maxZ: 22.28 };
    zone07Adopt(eastScene, HKProps.buildBioMushrooms(eastScene, {
      mode: 'bio', variant: 'cluster',
      x: 21.22, y: 0.35, z: 14.35, ry: 0.45, scale: 0.64,
      distance: 4.0, maxIntensity: 1.65,
      inwardDir: [0.92, -0.34, 0.15],
      wallSafeBounds: z7WestWingBounds,
      seed: 763, weathering: 0.64, name: '西翼走廊阴湿墙角荧光菌菇',
    }));
    zone07Adopt(eastScene, HKProps.buildBioMushrooms(eastScene, {
      mode: 'bio', variant: 'cluster',
      x: 33.80, y: 0.35, z: 21.92, ry: -2.35, scale: 0.68,
      distance: 4.0, maxIntensity: 1.60,
      inwardDir: [-0.78, -0.34, -0.52],
      wallSafeBounds: z7EastWingBounds,
      seed: 764, weathering: 0.66, name: '东翼塌方教室墙角荧光菌菇',
    }));

    // 7E. 室外湿润阴影荧光菌菇 ×2（资产库原生 3D 荧光实光 + 贴地反光盘，真实照亮银杏树根草地与洗手池基座）
    zone07Adopt(eastScene, HKProps.buildBioMushrooms(eastScene, {
      mode: 'bio', variant: 'bellLantern',
      x: 21.72, y: 0.088, z: 3.12, ry: 0.60, scale: 0.60,
      distance: 4.2, maxIntensity: 2.20,
      seed: 765, weathering: 0.68, name: '大银杏树根阴湿荧光菌菇',
    }));
    zone07Adopt(eastScene, HKProps.buildBioMushrooms(eastScene, {
      mode: 'bio', variant: 'cluster',
      x: 21.18, y: 0.088, z: 0.68, ry: 0.95, scale: 0.56,
      distance: 4.2, maxIntensity: 2.20,
      seed: 766, weathering: 0.70, name: '洗手池南侧阴湿墙根荧光菌菇',
    }));
  })();
})();
})();
