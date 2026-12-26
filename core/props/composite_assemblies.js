// core/props/composite_assemblies.js — Pack 12: 大型复合场景资产组 (v3.1 Standalone)
(function registerCompositeAssembliesPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;
  const {
    _wbRng,
    _psRng, _psMetalTex, _psSteelSlideTex, _psWoodTex, _psStoneTex, _psLeafyVine, _psTag,
    _slRng, _slMetalTex, _slWoodTex, _slLacquerTex, _slStoneTex, _slLeafyVine, _slGlowSprite, _slTag,
    _iwRng, _iwPlankTex, _iwMetalTex, _iwTag,
    _aRng, _toonMat, buildMilkBottle, _memoTex,
    _createBarrelMeshRig, buildCellarOakBarrel, _COFFEE_ORIGINS, _createSculptedBurlapSack, buildCoffeeBurlapSack,
  } = window._HKPackHelpers || {};
  if (typeof _memoTex === 'function') {
    _makeWashbasinTileTex = _memoTex('caWashTile', _makeWashbasinTileTex);
    _makeTinRoofTex = _memoTex('caTinRoof', _makeTinRoofTex);
    _makeTimberTex = _memoTex('caTimber', _makeTimberTex);
    _makeWashNoticeTex = _memoTex('caWashNotice', _makeWashNoticeTex);
  }
  // ---------------------------------------------------------------------------
  // Wave-2 DC/tri budget helpers (composite_assemblies only)
  // ---------------------------------------------------------------------------
  // Replace high-segment primitive geometries (Cylinder/Sphere/Torus/Lathe/Capsule)
  // with cheaper equivalents while keeping the authored proportions. Sub-assets are
  // shared with other packs, so this pass only runs on this composite's own copy.
  function _caSlimGeo(g) {
    const p = g && g.parameters;
    if (!p || !g.type) return null;
    if (g.groups && g.groups.length) return null;
    if (g.attributes) {
      const keys = Object.keys(g.attributes);
      for (let i = 0; i < keys.length; i++) {
        if (keys[i] !== 'position' && keys[i] !== 'normal' && keys[i] !== 'uv') return null;
      }
    }
    const ty = g.type;
    if (ty === 'CylinderGeometry') {
      const rs = p.radialSegments | 0;
      if (rs <= 12) return null;
      return new T.CylinderGeometry(p.radiusTop, p.radiusBottom, p.height, 12, Math.min(2, p.heightSegments | 0), p.openEnded, p.thetaStart, p.thetaLength);
    }
    if (ty === 'SphereGeometry') {
      const ws = p.widthSegments | 0, hs = p.heightSegments | 0;
      if (ws <= 9 && hs <= 7) return null;
      return new T.SphereGeometry(p.radius, Math.min(ws, 9), Math.min(hs, 7), p.phiStart, p.phiLength, p.thetaStart, p.thetaLength);
    }
    if (ty === 'TorusGeometry') {
      const rs = p.radialSegments | 0, ts = p.tubularSegments | 0;
      if (rs <= 6 && ts <= 16) return null;
      return new T.TorusGeometry(p.radius, p.tube, Math.min(rs, 6), Math.min(ts, 16), p.arc);
    }
    if (ty === 'LatheGeometry') {
      const seg = p.segments | 0;
      if (seg <= 18) return null;
      return new T.LatheGeometry(p.points, 18, p.phiStart, p.phiLength);
    }
    if (ty === 'CapsuleGeometry') {
      const rs = p.radialSegments | 0, cs = p.capSegments | 0;
      if (rs <= 8 && cs <= 4) return null;
      return new T.CapsuleGeometry(p.radius, p.length, Math.min(cs, 4), Math.min(rs, 8), p.heightSegments || 1);
    }
    return null;
  }
  function _caSlimTree(obj) {
    if (!obj || typeof obj.traverse !== 'function') return;
    const swaps = [];
    obj.traverse((o) => {
      if (o && o.isMesh && o.geometry) {
        const ng = _caSlimGeo(o.geometry);
        if (ng) swaps.push([o, ng]);
      }
    });
    for (let i = 0; i < swaps.length; i++) swaps[i][0].geometry = swaps[i][1];
  }
  // Rebuild the shared 28x10x20 multi-material burlap sack at 10x4x8 in a single
  // material (the original 6-material groups blew both the DC and triangle budget).
  function _caLowPolySack(sg) {
    if (!sg || typeof sg.traverse !== 'function') return;
    let target = null;
    sg.traverse((o) => {
      if (target || !o || !o.isMesh || !o.geometry) return;
      if (!Array.isArray(o.material)) return;
      const p = o.geometry.parameters;
      if (!p || o.geometry.type !== 'BoxGeometry' || (p.widthSegments | 0) < 12) return;
      target = o;
    });
    if (!target) return;
    const geo = new T.BoxGeometry(0.48, 0.165, 0.34, 10, 4, 8);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      let vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
      const nx = vx / 0.24, ny = vy / 0.0825, nz = vz / 0.17;
      const rEdgeX = Math.max(0, 1.0 - Math.pow(Math.abs(nx), 2.4));
      const rEdgeZ = Math.max(0, 1.0 - Math.pow(Math.abs(nz), 2.4));
      const dome = Math.pow(rEdgeX * rEdgeZ, 0.42);
      const wrinkle = (Math.sin(nx * 9.5 + nz * 4.2) * 0.0028 + Math.cos(nz * 11.0 - nx * 5.0) * 0.0022) * (1.0 - Math.abs(ny) * 0.25);
      let newY;
      if (ny >= 0) newY = 0.045 + ny * (0.048 + 0.086 * dome) + wrinkle;
      else newY = Math.max(0.0, 0.045 + ny * (0.045 * (0.55 + 0.45 * dome)));
      const cornerSoft = 1.0 - 0.11 * (nx * nx) * (nz * nz) + 0.025 * Math.pow(Math.abs(nx * nz), 3.0);
      const sideSwell = 1.0 + 0.055 * (1.0 - ny * ny) * (1.0 - 0.5 * nx * nx);
      vx = vx * cornerSoft * sideSwell;
      vz = vz * cornerSoft * sideSwell;
      pos.setXYZ(i, vx, newY, vz);
    }
    geo.computeVertexNormals();
    target.geometry = geo;
    target.material = Array.isArray(target.material) ? target.material[0] : target.material;
  }

  function buildCellarBarrelStack(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'coffeeCellar';
    const tier = HKP.getWearTier(weathering);
    const rnd = _iwRng(seed * 43 + tier * 103);
    const root = HKP.createPropRoot(parent, opts, `prop_cellarbarrels_${variant}_t${tier}`);
    root.userData.isComposition = true;
    root.userData.composedOf = [
      'HKProps.buildCellarOakBarrel (昭和橡木酒桶 ×2)',
      'HKProps.buildCoffeeBurlapSack (雕塑粗麻珈琲豆袋 ×3)',
      'HKProps.buildCratesAndBoxes({ variant: "beerCrate" }) (昭和啤酒瓶箱)',
      '防潮木栈板 + 中空陶土酒杯 + 地下室水位联动积水面',
    ];

    const palletG  = group(root, 0, 0, 0, 'pallet');
    const barrelsG = group(root, 0, 0, 0, 'barrels');
    const sacksG   = group(root, 0, 0, 0, 'sacks');
    const cratesG  = group(root, 0, 0, 0, 'crates');
    const detailsG = group(root, 0, 0, 0, 'details');
    const waterG   = group(root, 0, 0, 0, 'water');

    const palMat = HKP.makeToonMat({ map: _iwPlankTex(seed + 7, tier, 0x5f4a34, 4, false), color: 0xffffff });
    const colliders = [];

    // 1) palletG: 稳固防潮木栈板（严密落地 y=0..0.090，T3 前角断板，零悬空斑点！）
    for (const pz of [-0.38, 0, 0.38]) box(palletG, palMat, 0, 0.030, pz, 1.38, 0.060, 0.085, true);
    for (let i = 0; i < 6; i++) {
      const sx = -0.58 + i * 0.232;
      if (tier >= 3 && i === 0) {
        box(palletG, palMat, sx, 0.075, -0.14, 0.18, 0.030, 0.58, true);
      } else {
        box(palletG, palMat, sx, 0.075, 0, 0.18, 0.030, 0.90, true);
      }
    }
    const PAL_Y = 0.090;

    // 2) barrelsG: 复用 _createBarrelMeshRig（双面加厚桶底零透视！彻底删除莫名黑棕地面污渍！）
    const b1Home = { x: -0.34, y: PAL_Y, z: 0.06, rx: 0, ry: 0, rz: 0 };
    const b1 = _createBarrelMeshRig(barrelsG, { seed, tier, x: b1Home.x, y: b1Home.y, z: b1Home.z, withSpigot: true, sprungHoop: tier >= 3 });
    let b2Home, b2;
    if (tier >= 3) {
      b2Home = { x: -0.58, y: 0.256, z: 0.72, rx: 0, ry: 0.42, rz: Math.PI / 2 };
      b2 = _createBarrelMeshRig(barrelsG, { seed: seed + 17, tier, x: b2Home.x, y: b2Home.y, z: b2Home.z, withSpigot: false, sprungHoop: true });
      b2.rotation.set(b2Home.rx, b2Home.ry, b2Home.rz);
    } else {
      b2Home = { x: -0.36, y: PAL_Y, z: -0.36, rx: 0, ry: 0, rz: 0 };
      b2 = _createBarrelMeshRig(barrelsG, { seed: seed + 17, tier, x: b2Home.x, y: b2Home.y, z: b2Home.z, withSpigot: false, sprungHoop: false });
    }

    // 3) sacksG: 复用高精细度雕塑粗麻珈琲豆袋（按 seed 随机产地印章与堆叠微角度，零散落黑点！）
    const s1 = _createSculptedBurlapSack(sacksG, { tier, seed: seed + 11, x: 0.32, y: PAL_Y, z: -0.18, ry: 0.08 + (rnd() - 0.5) * 0.14 });
    const s2 = _createSculptedBurlapSack(sacksG, { tier, seed: seed + 29, x: 0.32, y: PAL_Y, z:  0.22, ry: -0.10 + (rnd() - 0.5) * 0.14 });
    const topSack = _createSculptedBurlapSack(sacksG, { tier, seed: seed + 47, x: tier >= 3 ? 0.36 : 0.31, y: PAL_Y + 0.150, z: 0.02, ry: 0.18 + (rnd() - 0.5) * 0.22 });
    if (tier >= 3) topSack.rotation.z = -0.16;

    // 4) cratesG: 直接复用空啤酒瓶筐壳 buildCratesAndBoxes(beerCrate, fillRate:0) + 4~6 支独立可滑出/倒出的复用饮料瓶罐 buildBottlesAndCans！
    box(cratesG, palMat, -0.34, PAL_Y + 0.022, 0.378, 0.15, 0.044, 0.14, true);
    const crateHome = { x: 0.02, y: PAL_Y, z: -0.28, rx: 0, ry: (rnd() - 0.5) * 0.14, rz: 0 };
    const crateWrapG = group(cratesG, crateHome.x, crateHome.y, crateHome.z, 'reused_beerCrate');
    crateWrapG.rotation.y = crateHome.ry;
    let reusedCrateRoot = null;
    if (typeof HKP.buildCratesAndBoxes === 'function') {
      const reusedShell = HKP.buildCratesAndBoxes(crateWrapG, { variant: 'beerCrate', seed: seed + 29, weathering, fillRate: 0.0 });
      if (reusedShell && reusedShell.root) {
        reusedShell.root.scale.setScalar(0.74);
        reusedShell.root.position.set(0, 0, 0);
        reusedCrateRoot = reusedShell.root;
      }
    }
    // 按 seed 随机在 6 个格位内放入 4~6 支完整复用玻璃瓶装酒水（琥珀啤酒瓶 / 翠绿清酒瓶 / 波子汽水瓶），绝不塞入截断感小罐！
    const looseDrinks = [];
    const drinkPool = ['beerBottle', 'glassBottle', 'ramuneBottle'];
    const cellCoords = [[-0.105, -0.056], [0.0, -0.056], [0.105, -0.056], [-0.105, 0.056], [0.0, 0.056], [0.105, 0.056]];
    cellCoords.forEach(([cx, cz], ci) => {
      if (ci >= 4 && rnd() < 0.35) return; // seed 随机 4~6 支完整玻璃瓶
      const dv = drinkPool[Math.floor(rnd() * drinkPool.length)];
      const _chCos = Math.cos(crateHome.ry), _chSin = Math.sin(crateHome.ry);
      const ix = crateHome.x + cx * _chCos + cz * _chSin;
      const iz = crateHome.z - cx * _chSin + cz * _chCos;
      const localYaw = rnd() * 6.28;
      const dg = group(cratesG, ix, crateHome.y + 0.018, iz, `crate_drink_${ci}`);
      dg.rotation.y = crateHome.ry + localYaw;
      let drinkRoot = null;
      if (typeof HKP.buildBottlesAndCans === 'function') {
        const db = HKP.buildBottlesAndCans(dg, { variant: dv, seed: seed * 19 + ci * 13, weathering });
        if (db && db.root) {
          db.root.scale.setScalar(dv === 'ramuneBottle' ? 0.96 : 0.80);
          drinkRoot = db.root;
        }
      }
      // 倒出方向朝向红框外侧，且初始推离距箱心 >= 0.44m 绝不穿箱壁
      const spillAngle = -0.6 + ci * 1.15 + (rnd() - 0.5) * 0.45;
      const spillDist = 0.44 + rnd() * 0.24;
      looseDrinks.push({
        obj: dg,
        root: drinkRoot,
        variant: dv,
        cellOffset: { x: cx, y: 0.018, z: cz },
        localYaw,
        spilled: false,
        canSpill: ci < 3, // 高水位洪水倾侧时前 3 支从箱中倒出浮水漂散，其余留在箱格内随箱摇晃
        x: ix, y: crateHome.y + 0.018, z: iz,
        rx: 0, ry: crateHome.ry + localYaw, rz: 0,
        driftOff: { x: Math.cos(spillAngle) * spillDist, z: Math.sin(spillAngle) * spillDist },
        ph: rnd() * 6.28,
        radius: 0.068,
      });
    });

    // 5) detailsG: 中空釉面陶土酒杯（内含真实 HKProps.Water 琥珀红酒液面）+ HKProps.Water 真实流动酒柱
    const cupHome = { x: -0.34, y: PAL_Y + 0.044, z: 0.378, rx: 0, ry: 0, rz: 0 };
    const cupMat = toon(tier >= 3 ? 0xc2b9a4 : 0xf0e8d4);
    const cupRimMat = toon(tier >= 3 ? 0x6c4c34 : 0x7b4e2d);
    const cupG = group(detailsG, cupHome.x, cupHome.y, cupHome.z);
    const mugPts = [
      new T.Vector2(0.0, 0.0), new T.Vector2(0.032, 0.0), new T.Vector2(0.0355, 0.006),
      new T.Vector2(0.0365, 0.042), new T.Vector2(0.0375, 0.072), new T.Vector2(0.0362, 0.077),
      new T.Vector2(0.0328, 0.077), new T.Vector2(0.0315, 0.071), new T.Vector2(0.0300, 0.012), new T.Vector2(0.0, 0.011),
    ];
    const mugMesh = mesh(new T.LatheGeometry(mugPts, 24), cupMat, cupG, true, true);
    outline(mugMesh, lineInk, 40);
    const rimBand = mesh(new T.TorusGeometry(0.0348, 0.0022, 8, 24), cupRimMat, cupG, false, false);
    rimBand.rotation.x = Math.PI / 2; rimBand.position.y = 0.076;
    const cupHandle = mesh(new T.TorusGeometry(0.020, 0.0046, 8, 18, Math.PI * 1.08), cupMat, cupG, true, false);
    cupHandle.rotation.z = -Math.PI * 0.54; cupHandle.position.set(0.034, 0.040, 0);

    // 杯内真实 HKProps.Water 红酒液面（非死板圆片！）
    const cupWineMat = HKP.Water.createSurfaceMaterial('basin', {
      shape: 1,
      dirty: 0.15,
      opacity: 0.92,
      foamRim: 0.16,
      tint: 0x6b1712,
      tintMix: 0.88,
    });
    const cupLiquid = new T.Mesh(new T.PlaneGeometry(0.062, 0.062), cupWineMat);
    cupLiquid.rotation.x = -Math.PI / 2;
    cupLiquid.position.y = tier >= 3 ? 0.022 : 0.056;
    cupG.add(cupLiquid);

    // 真实 HKProps.Water 红酒流柱（从龙头嘴口精准注入陶杯内液面）
    const wineFlowMat = HKP.Water.createFlowMaterial({ speed: 8.8, tint: 0x6e1812, tintMix: 0.88 });
    const streamMesh = new T.Mesh(new T.CylinderGeometry(0.0030, 0.0038, 0.064, 10, 1, true), wineFlowMat);
    streamMesh.position.set(-0.34, cupHome.y + 0.080, 0.378);
    streamMesh.visible = false;
    detailsG.add(streamMesh);

    // 6) waterG: 地下室漫水联动水体（响应全局「🌊 河道水位」滑块；水位 <= 0.03m 时自动隐藏保持干燥地面）
    const stageW = 2.55, stageD = 2.25;
    waterG.userData.noCollide = true; // 漫水水面/侧壁为纯液体视觉表现，不参与刚体网格 AABB 碰撞审计
    const cellarWaterMat = HKP.Water.createSurfaceMaterial('open', {
      dirty: tier >= 3 ? 0.34 : 0.14,
      depthScale: 0.95,
      waveAmp: 0.0035,
      hullCutout: 0.0,
    });
    const cellarWaterMesh = mesh(new T.PlaneGeometry(stageW, stageD, 22, 22), cellarWaterMat, waterG, false, false);
    cellarWaterMesh.rotation.x = -Math.PI / 2;
    cellarWaterMesh.userData.noCollide = true;
    const cellarSideMat = HKP.Water.createSideMaterial({ dirty: tier >= 3 ? 0.34 : 0.14 });
    const cSides = [];
    for (const [sx, sz, sw, ry] of [
      [0,  stageD * 0.5, stageW, 0],
      [0, -stageD * 0.5, stageW, Math.PI],
      [ stageW * 0.5, 0, stageD, Math.PI / 2],
      [-stageW * 0.5, 0, stageD, -Math.PI / 2],
    ]) {
      const sm = mesh(new T.PlaneGeometry(sw, 1.0, 1, 1), cellarSideMat, waterG, false, false);
      sm.position.set(sx, 0.05, sz); sm.rotation.y = ry;
      sm.userData.noCollide = true;
      cSides.push(sm);
    }
    const readGlobalWaterY = () => (window.HKProps && window.HKProps.Water && typeof window.HKProps.Water.getWaterLevel === 'function')
      ? window.HKProps.Water.getWaterLevel()
      : ((window.WorldState && typeof window.WorldState.waterLevel === 'number') ? window.WorldState.waterLevel : 0.02);
    let curWaterY = readGlobalWaterY();
    const syncCellarWater = (wy) => {
      const show = wy > 0.032;
      waterG.visible = show;
      if (!show) return;
      cellarWaterMesh.position.y = wy;
      const sh = Math.max(0.015, wy);
      cSides.forEach(sm => { sm.scale.y = sh; sm.position.y = sh * 0.5; });
    };
    syncCellarWater(curWaterY);

    // 精准三级碰撞体（随可漂浮物体 bindTo 实时联动！）
    const addBarrelCols = (bgObj) => {
      colliders.push(
        { type: 'frustum',  tag: 'trunk', a: [0, 0, 0],    b: [0, 0.22, 0], rA: 0.195, rB: 0.248, radialSegs: 16, bindTo: bgObj },
        { type: 'cylinder', tag: 'trunk', a: [0, 0.22, 0], b: [0, 0.48, 0], radius: 0.248, radialSegs: 16, bindTo: bgObj },
        { type: 'frustum',  tag: 'trunk', a: [0, 0.48, 0], b: [0, 0.70, 0], rA: 0.248, rB: 0.195, radialSegs: 16, bindTo: bgObj }
      );
    };
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.045, 0], size: [1.38, 0.090, 0.90] });
    addBarrelCols(b1);
    addBarrelCols(b2);
    colliders.push({ type: 'box', tag: 'bough', center: [0.32, PAL_Y + 0.082, -0.18], size: [0.48, 0.165, 0.34], rotation: [0, 0.10, 0] });
    colliders.push({ type: 'box', tag: 'bough', center: [0.32, PAL_Y + 0.082,  0.22], size: [0.48, 0.165, 0.34], rotation: [0, -0.12, 0] });
    colliders.push({ type: 'box', tag: 'bough', center: [tier >= 3 ? 0.36 : 0.31, PAL_Y + 0.232, 0.02], size: [0.48, 0.165, 0.34], rotation: [0, 0.22, tier >= 3 ? -0.16 : 0] });
    colliders.push({ type: 'cylinder', tag: 'branch', a: [0, 0.155, 0.23], b: [0, 0.155, 0.33], radius: 0.026, radialSegs: 8, bindTo: b1 });
    colliders.push({ type: 'box', tag: 'branch', center: [-0.34, PAL_Y + 0.022, 0.378], size: [0.15, 0.044, 0.14] });
    colliders.push({ type: 'cylinder', tag: 'pickup', a: [0, 0, 0], b: [0, 0.077, 0], radius: 0.038, radialSegs: 14, bindTo: cupG });
    root.userData.pickupables = [
      { id: 'cellar_wine_cup', label: '陶土酒杯（退水后可手动捡回）', mesh: cupG, partKey: 'details', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
      { id: 'cellar_beer_crate', label: '昭和啤酒瓶箱（复用组件·可手动捡回）', mesh: crateWrapG, partKey: 'crates', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] },
    ];
    barrelsG.userData.interactTag = 'tap';
    sacksG.userData.interactTag = 'dust';

    // 浮力、刚体防穿模碰撞与退水搁浅状态（漂移方向按 seed 随机，两桶绝不互穿，饮料瓶会从浮箱倒出，退水后需手动捡回！）
    let isFilled = typeof opts.filled === 'boolean' ? opts.filled : (tier < 3);
    const makeFloatState = (obj, home, floatThresh, driftTarget, groundY, tiltOnStrand, radius) => ({
      obj, home, floatThresh, driftTarget, groundY, tiltOnStrand, radius,
      displaced: false, x: home.x, y: home.y, z: home.z, rx: home.rx, ry: home.ry, rz: home.rz,
      ph: rnd() * 6.28,
    });
    const floatItems = {
      cup:   makeFloatState(cupG,       cupHome,   cupHome.y + 0.025, { x: -0.12 + (rnd() - 0.5) * 0.26, z:  0.66 + (rnd() - 0.5) * 0.18 }, 0.036, { rx: 0.92, rz: 0.38 }, 0.055),
      crate: makeFloatState(crateWrapG, crateHome, PAL_Y + 0.055,     { x:  0.34 + (rnd() - 0.5) * 0.28, z: -0.68 + (rnd() - 0.5) * 0.14 }, 0.0,   { rx: 0.0,  rz: 0.0   }, 0.24),
      b1:    makeFloatState(b1,         b1Home,    PAL_Y + 0.11,      { x: -0.78 + (rnd() - 0.5) * 0.14, z: -0.18 + (rnd() - 0.5) * 0.22 }, 0.256, { rx: 0.08, rz: 1.48 }, 0.31),
      b2:    makeFloatState(b2,         b2Home,    (tier >= 3 ? 0.14 : PAL_Y + 0.11), { x: -0.76 + (rnd() - 0.5) * 0.14, z:  0.68 + (rnd() - 0.5) * 0.18 }, 0.256, { rx: 0.0, rz: Math.PI / 2 }, 0.31),
    };
    const restoreAllDisplaced = () => {
      Object.values(floatItems).forEach(st => {
        st.displaced = false;
        st.x = st.home.x; st.y = st.home.y; st.z = st.home.z;
        st.rx = st.home.rx; st.ry = st.home.ry; st.rz = st.home.rz;
        st.obj.position.set(st.x, st.y, st.z);
        st.obj.rotation.set(st.rx, st.ry, st.rz);
      });
      looseDrinks.forEach(dr => {
        dr.spilled = false;
        const c = Math.cos(crateHome.ry), s = Math.sin(crateHome.ry);
        dr.x = crateHome.x + dr.cellOffset.x * c + dr.cellOffset.z * s;
        dr.z = crateHome.z - dr.cellOffset.x * s + dr.cellOffset.z * c;
        dr.y = crateHome.y + dr.cellOffset.y;
        dr.rx = 0; dr.rz = 0;
        dr.obj.position.set(dr.x, dr.y, dr.z);
        dr.obj.rotation.set(dr.rx, dr.ry, dr.rz);
      });
    };
    restoreAllDisplaced();

    let tapTimer = 0, dustTimer = 0, localT = 0, rippleAcc = 0;
    let cupFillH = isFilled ? 0.052 : 0.014;
    cupLiquid.position.y = cupFillH;

    HKP.attachElectronicFX(root, {
      id: 'cellarBarrelStack',
      label: '[组合场景] 地下室酒窖储物组合',
      initialStatus: isFilled
        ? '已装填红酒：可拧开龙头接酒（真实水体）；拖动底部「🌊 河道水位」可触发地下室淹没漂浮'
        : '主酒桶当前为空桶：拧龙头无水流，拉高「🌊 河道水位」空桶与杯箱均会漂浮',
      quickButtons: [
        { label: '☕ 拧开铜龙头接酒', tag: 'tap' },
        { label: '🍷 切换装填酒水/空桶', tag: 'toggleFill' },
        { label: '🤲 手动捡起放回原位', tag: 'returnItems' },
        { label: '💨 轻拍珈琲豆麻袋', tag: 'dust' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'tap';
        if (tag === 'toggleFill') {
          isFilled = !isFilled;
          tapTimer = 0;
          api.statusText = isFilled
            ? '主酒桶已装满红酒：可拧开铜龙头接酒，遇水稳沉栈板不漂浮'
            : '主酒桶已设为空桶：拧开龙头将无液体流出，水位上升后会浮起漂离！';
          return;
        }
        if (tag === 'returnItems') {
          restoreAllDisplaced();
          api.statusText = '已手动将漂移散落的陶土酒杯、啤酒瓶箱与空木桶一一捡回原位摆放！';
          return;
        }
        if (tag === 'dust') {
          dustTimer = 1.6;
          api.statusText = '轻拍高精细雕塑粗麻袋，散发出浓郁深烘珈琲豆香气…';
          return;
        }
        // tap
        if (!isFilled) {
          tapTimer = 0.55;
          api.statusText = '当前木桶未装填酒水，拧开龙头没有任何水流反应（点「切换装填酒水/空桶」可装满红酒）';
          return;
        }
        if (floatItems.b1.displaced || floatItems.cup.displaced) {
          api.statusText = '酒杯或木桶已被洪水冲离原位！请先退水并点击「🤲 手动捡起放回原位」后再接酒';
          return;
        }
        tapTimer = 2.6;
        api.statusText = '拧开黄铜龙头，真实物理光学红酒（HKProps.Water）缓缓注入陶土酒杯…';
      },
      onReset(api) {
        tapTimer = 0; dustTimer = 0;
        streamMesh.visible = false;
        restoreAllDisplaced();
        api.statusText = '已全部复位至原位';
      },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        const targetWY = readGlobalWaterY();
        if (Math.abs(curWaterY - targetWY) > 0.0004) {
          curWaterY += (targetWY - curWaterY) * Math.min(1, cdt * 6.0);
        }
        syncCellarWater(curWaterY);

        if (tapTimer > 0) tapTimer = Math.max(0, tapTimer - cdt);
        if (dustTimer > 0) dustTimer = Math.max(0, dustTimer - cdt);
        if (b1.userData.tapHandle) b1.userData.tapHandle.rotation.y = tapTimer > 0 ? Math.PI * 0.45 : 0;

        const pouring = isFilled && tapTimer > 0.15 && !floatItems.b1.displaced && !floatItems.cup.displaced;
        streamMesh.visible = pouring;
        if (pouring) {
          cupFillH = Math.min(0.066, cupFillH + cdt * 0.012);
          cupLiquid.position.y = cupFillH;
          rippleAcc += cdt;
          if (rippleAcc >= 0.24) {
            rippleAcc = 0;
            cupWineMat.userData.spawnRipple(0, 0, 0.85);
          }
        }
        topSack.scale.y = dustTimer > 0 ? (1 - Math.sin((dustTimer / 1.6) * Math.PI * 3) * 0.06) : 1;

        // 实时地下室淹没浮力与退水搁浅（不自动归位！）
        const updateFloatItem = (st, canFloat, draftOff, bobAmp) => {
          const submerged = canFloat && curWaterY > st.floatThresh;
          const sm = Math.min(1, cdt * 3.8);
          if (submerged) {
            st.displaced = true;
            const tgtX = st.driftTarget.x + Math.sin(localT * 0.7 + st.ph) * 0.045;
            const tgtZ = st.driftTarget.z + Math.cos(localT * 0.6 + st.ph) * 0.045;
            const tgtY = Math.max(st.groundY, curWaterY - draftOff + Math.sin(localT * 2.2 + st.ph) * bobAmp);
            st.x += (tgtX - st.x) * Math.min(1, cdt * 1.4);
            st.z += (tgtZ - st.z) * Math.min(1, cdt * 1.4);
            st.y += (tgtY - st.y) * sm;
            st.rx += (st.tiltOnStrand.rx * 0.65 + Math.sin(localT * 1.8 + st.ph) * 0.10 - st.rx) * sm;
            st.rz += (st.tiltOnStrand.rz * 0.65 + Math.cos(localT * 1.5 + st.ph) * 0.10 - st.rz) * sm;
            st.ry += cdt * 0.22;
          } else if (st.displaced) {
            // 水位退去：保持在漂移后的位置搁浅落回地面，绝不自动瞬移回原位！
            st.rx += (st.tiltOnStrand.rx - st.rx) * sm;
            st.rz += (st.tiltOnStrand.rz - st.rz) * sm;
            const cornerLift = (st === floatItems.crate)
              ? (0.165 * Math.abs(Math.sin(st.rz)) + 0.120 * Math.abs(Math.sin(st.rx)))
              : 0;
            const targetFloorY = st.groundY + cornerLift;
            st.y += (targetFloorY - st.y) * Math.min(1, cdt * 5.0);
          }
          // 无论漂浮还是退水过渡，严格保证箱体最低角点 >= groundY（零穿地！）
          if (st === floatItems.crate) {
            const minCrateY = st.groundY + 0.165 * Math.abs(Math.sin(st.rz)) + 0.120 * Math.abs(Math.sin(st.rx));
            if (st.y < minCrateY) st.y = minCrateY;
          }
          st.obj.position.set(st.x, st.y, st.z);
          st.obj.rotation.set(st.rx, st.ry, st.rz);
        };
        updateFloatItem(floatItems.cup,   true,      0.018, 0.008);
        updateFloatItem(floatItems.crate, true,      0.045, 0.010);
        updateFloatItem(floatItems.b1,    !isFilled, 0.12,  0.012);
        updateFloatItem(floatItems.b2,    tier >= 3 || !isFilled, 0.12, 0.012);

        // 实时同步啤酒瓶箱内的完整玻璃酒瓶：高水位 (>0.27m) 箱子浮起倾侧时部分酒瓶真实倒出漂散，平水位稳留筐内！
        const crateHighFlood = curWaterY > 0.27;
        const cCos = Math.cos(floatItems.crate.ry), cSin = Math.sin(floatItems.crate.ry);
        looseDrinks.forEach(dr => {
          if (crateHighFlood && dr.canSpill) dr.spilled = true;
          if (!dr.spilled) {
            dr.x = floatItems.crate.x + dr.cellOffset.x * cCos + dr.cellOffset.z * cSin;
            dr.z = floatItems.crate.z - dr.cellOffset.x * cSin + dr.cellOffset.z * cCos;
            dr.y = floatItems.crate.y + dr.cellOffset.y;
            dr.rx = floatItems.crate.rx;
            dr.rz = floatItems.crate.rz;
          } else {
            const sm = Math.min(1, cdt * 3.5);
            if (curWaterY > 0.055) {
              const tx = floatItems.crate.x + dr.driftOff.x + Math.sin(localT * 0.9 + dr.ph) * 0.04;
              const tz = floatItems.crate.z + dr.driftOff.z + Math.cos(localT * 0.8 + dr.ph) * 0.04;
              dr.x += (tx - dr.x) * Math.min(1, cdt * 1.3);
              dr.z += (tz - dr.z) * Math.min(1, cdt * 1.3);
              dr.y += (curWaterY - 0.012 + Math.sin(localT * 2.5 + dr.ph) * 0.006 - dr.y) * sm;
              dr.rx += (Math.PI * 0.5 + Math.sin(localT * 1.9 + dr.ph) * 0.10 - dr.rx) * sm;
              dr.ry += cdt * 0.35;
              dr.rz += (Math.cos(localT * 1.7 + dr.ph) * 0.08 - dr.rz) * sm;
            } else {
              dr.y += (0.032 - dr.y) * Math.min(1, cdt * 5.0);
              dr.rx += (Math.PI * 0.5 - dr.rx) * sm;
            }
          }
        });

        // 精确世界坐标胶囊体（Segment-vs-Segment）6 轮刚体碰撞分离解算！
        // 彻底解决横躺木桶轴心位于底端 (y=0..0.70) 导致的圆心错位穿模，以及瓶子穿红框壁问题！
        const _tmpEu = new T.Euler();
        const _tmpV0 = new T.Vector3();
        const _tmpV1 = new T.Vector3();
        const getCapsuleXZ = (st) => {
          if (st === floatItems.b1 || st === floatItems.b2) {
            _tmpEu.set(st.rx, st.ry, st.rz);
            _tmpV0.set(0, 0.18, 0).applyEuler(_tmpEu);
            _tmpV1.set(0, 0.52, 0).applyEuler(_tmpEu);
            return { ax: st.x + _tmpV0.x, az: st.z + _tmpV0.z, bx: st.x + _tmpV1.x, bz: st.z + _tmpV1.z, r: 0.268 };
          }
          return { ax: st.x, az: st.z, bx: st.x, bz: st.z, r: st.radius };
        };
        const closestPtOnSeg = (px, pz, ax, az, bx, bz) => {
          const abx = bx - ax, abz = bz - az;
          const len2 = abx * abx + abz * abz;
          const t = len2 > 1e-6 ? Math.max(0, Math.min(1, ((px - ax) * abx + (pz - az) * abz) / len2)) : 0;
          return [ax + abx * t, az + abz * t];
        };
        const segSegDelta = (cA, cB) => {
          // 采样端点与中点求精确最近点对，保证胶囊-胶囊零穿模
          let bestD2 = 1e9, bestDx = 1, bestDz = 0;
          const samplesA = [[cA.ax, cA.az], [(cA.ax + cA.bx) * 0.5, (cA.az + cA.bz) * 0.5], [cA.bx, cA.bz]];
          const samplesB = [[cB.ax, cB.az], [(cB.ax + cB.bx) * 0.5, (cB.az + cB.bz) * 0.5], [cB.bx, cB.bz]];
          for (const [px, pz] of samplesA) {
            const [qx, qz] = closestPtOnSeg(px, pz, cB.ax, cB.az, cB.bx, cB.bz);
            const dx = qx - px, dz = qz - pz, d2 = dx * dx + dz * dz;
            if (d2 < bestD2) { bestD2 = d2; bestDx = dx; bestDz = dz; }
          }
          for (const [qx, qz] of samplesB) {
            const [px, pz] = closestPtOnSeg(qx, qz, cA.ax, cA.az, cA.bx, cA.bz);
            const dx = qx - px, dz = qz - pz, d2 = dx * dx + dz * dz;
            if (d2 < bestD2) { bestD2 = d2; bestDx = dx; bestDz = dz; }
          }
          return [Math.sqrt(bestD2), bestDx, bestDz];
        };

        const bodies = [floatItems.b1, floatItems.b2, floatItems.crate, floatItems.cup];
        looseDrinks.forEach(dr => { if (dr.spilled) bodies.push(dr); });
        for (let iter = 0; iter < 6; iter++) {
          for (let i = 0; i < bodies.length; i++) {
            const A = bodies[i];
            const aMov = A.displaced || A.spilled;
            for (let j = i + 1; j < bodies.length; j++) {
              const B = bodies[j];
              const bMov = B.displaced || B.spilled;
              if (!aMov && !bMov) continue;
              const cA = getCapsuleXZ(A), cB = getCapsuleXZ(B);
              const [dist, dx, dz] = segSegDelta(cA, cB);
              const minD = cA.r + cB.r + 0.028;
              if (dist < minD) {
                const inv = dist > 1e-4 ? 1.0 / dist : 1.0;
                const nx = dist > 1e-4 ? dx * inv : 0.707;
                const nz = dist > 1e-4 ? dz * inv : 0.707;
                const push = minD - dist;
                if (aMov && bMov) {
                  A.x -= nx * push * 0.5; A.z -= nz * push * 0.5;
                  B.x += nx * push * 0.5; B.z += nz * push * 0.5;
                } else if (aMov) {
                  A.x -= nx * push; A.z -= nz * push;
                } else {
                  B.x += nx * push; B.z += nz * push;
                }
              }
            }
            if (aMov) {
              const cA = getCapsuleXZ(A);
              // 推离静态麻袋堆 (cx=0.34, cz=0.02, r=0.38)
              const [px, pz] = closestPtOnSeg(0.34, 0.02, cA.ax, cA.az, cA.bx, cA.bz);
              const sdx = px - 0.34, sdz = pz - 0.02;
              const sdist = Math.hypot(sdx, sdz) || 0.001;
              const sMin = cA.r + 0.38;
              if (sdist < sMin) {
                const push = sMin - sdist;
                A.x += (sdx / sdist) * push;
                A.z += (sdz / sdist) * push;
              }
              // 约束整个胶囊体两端均位于水池边界 [-1.14..1.14] x [-1.00..1.00] 内
              const c2 = getCapsuleXZ(A);
              const minX = Math.min(c2.ax, c2.bx) - c2.r, maxX = Math.max(c2.ax, c2.bx) + c2.r;
              const minZ = Math.min(c2.az, c2.bz) - c2.r, maxZ = Math.max(c2.az, c2.bz) + c2.r;
              if (minX < -1.16) A.x += (-1.16 - minX);
              if (maxX >  1.16) A.x -= (maxX -  1.16);
              if (minZ < -1.02) A.z += (-1.02 - minZ);
              if (maxZ >  1.02) A.z -= (maxZ -  1.02);
            }
          }
        }
        bodies.forEach(st => {
          st.obj.position.set(st.x, st.y, st.z);
          st.obj.rotation.set(st.rx, st.ry, st.rz);
        });
        // 未倒出的瓶子严格用四元数复合 (crateQuat * localSpinY) 锁定在红框啤酒箱 6 格正中央，
        // 彻底杜绝欧拉角 Y 轴自转与箱体 X/Z 倾角打架导致的瓶身穿红格挡板！
        _tmpEu.set(floatItems.crate.rx, floatItems.crate.ry, floatItems.crate.rz, 'XYZ');
        const _crateQ = new T.Quaternion().setFromEuler(_tmpEu);
        const _spinQ = new T.Quaternion();
        const _yAxis = new T.Vector3(0, 1, 0);
        looseDrinks.forEach(dr => {
          if (!dr.spilled) {
            _tmpV0.set(dr.cellOffset.x, dr.cellOffset.y, dr.cellOffset.z).applyQuaternion(_crateQ);
            dr.x = floatItems.crate.x + _tmpV0.x;
            dr.y = floatItems.crate.y + _tmpV0.y;
            dr.z = floatItems.crate.z + _tmpV0.z;
            dr.obj.position.set(dr.x, dr.y, dr.z);
            _spinQ.setFromAxisAngle(_yAxis, dr.localYaw);
            dr.obj.quaternion.copy(_crateQ).multiply(_spinQ);
          }
        });
      },
    });

    HKP.bindColliders(root, colliders);
    // 复用子资产碰撞体统一继承进复合根并由父根单一驱动，避免子根重复注册与粗盒叠画
    if (reusedCrateRoot && typeof HKP.inheritSubAssetColliders === 'function') {
      HKP.inheritSubAssetColliders(root, reusedCrateRoot, {
        prefix: 'cellar_crate', packId: 'containers_debris', propId: 'cratesAndBoxes', variant: 'beerCrate',
      });
    }
    if (typeof HKP.inheritSubAssetColliders === 'function') {
      looseDrinks.forEach((dr, di) => {
        if (dr.root) {
          HKP.inheritSubAssetColliders(root, dr.root, {
            prefix: `cellar_drink_${di}`, packId: 'atomic_food_drink', propId: 'bottlesAndCans', variant: dr.variant,
          });
        }
      });
    }
    // --- Wave-2 DC/tri budget pass -------------------------------------------------
    // Reused children (crate shell + glass bottles) keep their own authored structure /
    // collider metadata; lock them out of the parent flatten pass.
    if (reusedCrateRoot) reusedCrateRoot.userData.noBatch = true;
    looseDrinks.forEach((dr) => { if (dr.root) dr.root.userData.noBatch = true; });
    // The multi-effect water group (surface + side sheets + flow stream + splash FX)
    // drives its own visibility/position/geometry every frame; never flatten it.
    waterG.userData.noBatch = true;
    // Trim oversized primitive tessellation on barrel hoops / bottles / cup while
    // keeping the rounded silhouette, and rebuild the 6-material burlap sacks as
    // low-poly single-material shells.
    _caSlimTree(barrelsG);
    _caSlimTree(cratesG);
    _caSlimTree(detailsG);
    _caLowPolySack(s1);
    _caLowPolySack(s2);
    _caLowPolySack(topSack);
    // Explicit registry of every closure-animated node (float/tilt/scale/visible/handles).
    const _cellarDyn = [b1, b2, cupG, cupLiquid, streamMesh, crateWrapG, topSack];
    if (b1 && b1.userData && b1.userData.tapHandle) _cellarDyn.push(b1.userData.tapHandle);
    if (b2 && b2.userData && b2.userData.tapHandle) _cellarDyn.push(b2.userData.tapHandle);
    looseDrinks.forEach((dr) => _cellarDyn.push(dr.obj));
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = _cellarDyn;
    return HKP.finalizeProp(root, {
      pallet: palletG, barrels: barrelsG, sacks: sacksG, crates: cratesG, details: detailsG, water: waterG,
    }, 'scene_interiors_waterfront/cellarBarrelStack', seed, weathering);
  }

  // ==========================================================================
  // 3. 昭和地下铁驾驶操纵台与司机圆凳（trainControlDesk · v2.0 精修重制）
  //    正向清晰表盘+双针气压表 + 镀铬带铭牌指示灯 + 扇形档位槽主控拉杆 + 制动阀气压管 + T3 弹开检修门露线束
  // ==========================================================================
  function _makeWashbasinTileTex(seed, tier) {
    const r = _wbRng(seed * 31 + tier * 97 + 11);
    const tex = imageTexture(256, 256, (g, w, h) => {
      const bg = ['#f4f0e4', '#eae3d2', '#d7ceb8', '#bdb39b'][tier];
      const grout = ['#b8b2a2', '#9d9584', '#746c5c', '#4e483c'][tier];
      g.fillStyle = bg; g.fillRect(0, 0, w, h);

      const n = 8, cw = w / n;
      for (let iy = 0; iy < n; iy++) {
        for (let ix = 0; ix < n; ix++) {
          const x = ix * cw, y = iy * cw;
          const v = r();
          if (tier >= 3 && v < 0.16) {
            g.fillStyle = '#7e7b72'; g.fillRect(x + 1, y + 1, cw - 2, cw - 2);
            g.fillStyle = 'rgba(55,52,46,0.45)'; g.fillRect(x + 4, y + 4, cw - 8, cw - 8);
          } else if (v > 0.84) {
            g.fillStyle = tier >= 2 ? '#8ea4a8' : '#b7d4dc';
            g.fillRect(x + 1, y + 1, cw - 2, cw - 2);
          } else if (v < 0.12 && tier <= 1) {
            g.fillStyle = '#ece5cf'; g.fillRect(x + 1, y + 1, cw - 2, cw - 2);
          }
          g.strokeStyle = grout;
          g.lineWidth = tier >= 2 ? 2.4 : 1.8;
          g.strokeRect(x + 0.5, y + 0.5, cw - 1, cw - 1);
          if (tier >= 2 && r() < (tier === 3 ? 0.35 : 0.16)) {
            g.strokeStyle = 'rgba(48,42,36,0.72)'; g.lineWidth = 1.3;
            g.beginPath();
            g.moveTo(x + 2, y + cw * (0.2 + r() * 0.6));
            g.lineTo(x + cw * 0.5, y + cw * (0.3 + r() * 0.4));
            g.lineTo(x + cw - 2, y + cw * (0.1 + r() * 0.8));
            g.stroke();
          }
        }
      }
      if (tier >= 1) {
        const streaks = [0, 7, 16, 28][tier];
        for (let i = 0; i < streaks; i++) {
          const sx = r() * w, sy = r() * h * 0.55;
          const sh = 32 + r() * (tier * 46), sw = 3 + r() * (4 + tier * 2.5);
          const isMoss = tier >= 2 && r() < 0.38;
          g.fillStyle = isMoss
            ? `rgba(68,94,48,${0.18 + r() * 0.25})`
            : `rgba(136,78,38,${0.12 + r() * (0.12 * tier)})`;
          g.fillRect(sx, sy, sw, sh);
        }
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function _makeTinRoofTex(seed, tier) {
    const r = _wbRng(seed * 47 + tier * 113 + 5);
    const tex = imageTexture(256, 256, (g, w, h) => {
      const base = ['#3f6a56', '#4a6959', '#576256', '#615648'][tier];
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        g.fillStyle = 'rgba(255,255,255,0.06)'; g.fillRect(x, 0, 4, h);
        g.fillStyle = 'rgba(0,0,0,0.09)'; g.fillRect(x + 8, 0, 3, h);
      }
      if (tier >= 1) {
        const cnt = [0, 12, 34, 68][tier];
        for (let i = 0; i < cnt; i++) {
          const rx = r() * w, ry = r() * h;
          const rw = 8 + r() * (14 + tier * 10), rh = 10 + r() * (20 + tier * 12);
          g.fillStyle = (tier >= 2 && r() < 0.25)
            ? `rgba(66,92,46,${0.22 + r() * 0.28})`
            : `rgba(${132 + Math.floor(r() * 35)},${62 + Math.floor(r() * 24)},${28 + Math.floor(r() * 14)},${0.16 + r() * (0.14 * tier)})`;
          g.fillRect(rx, ry, rw, rh);
        }
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function _makeTimberTex(seed, tier) {
    const r = _wbRng(seed * 53 + tier * 83 + 7);
    const tex = imageTexture(128, 256, (g, w, h) => {
      const base = ['#6b4a31', '#5f4531', '#524438', '#443c34'][tier];
      g.fillStyle = base; g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 6) {
        g.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.12)' : 'rgba(255,235,205,0.06)';
        g.fillRect(x, 0, 2 + r() * 3, h);
      }
      if (tier >= 2) {
        for (let i = 0; i < 14 * tier; i++) {
          g.fillStyle = r() < 0.45 ? 'rgba(60,84,42,0.28)' : 'rgba(32,26,20,0.30)';
          g.fillRect(r() * w, r() * h, 6 + r() * 14, 10 + r() * 22);
        }
      }
    });
    tex.wrapS = tex.wrapT = T.RepeatWrapping;
    return tex;
  }

  function _makeWashNoticeTex(seed, tier) {
    const r = _wbRng(seed * 61 + tier * 71 + 3);
    return imageTexture(256, 128, (g, w, h) => {
      g.fillStyle = ['#f5f2e6', '#e8e0cc', '#d4c9b0', '#b8ab90'][tier];
      g.fillRect(0, 0, w, h);
      g.strokeStyle = tier >= 2 ? '#5a4a38' : '#255c8a';
      g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12);
      g.fillStyle = tier >= 2 ? '#4d3e30' : '#1d4d75';
      g.font = 'bold 28px "Hiragino Mincho ProN", serif';
      g.textAlign = 'center'; g.fillText('水を大切に', w * 0.5, 52);
      g.font = 'bold 20px sans-serif';
      g.fillStyle = tier >= 2 ? '#6e3a28' : '#c04434';
      g.fillText('手洗い・うがい', w * 0.5, 92);
      if (tier >= 1) {
        const spots = [0, 6, 18, 36][tier];
        for (let i = 0; i < spots; i++) {
          g.fillStyle = r() < 0.7 ? `rgba(128,62,28,${0.18 + r() * 0.35})` : `rgba(62,84,42,${0.25 + r() * 0.25})`;
          g.beginPath(); g.arc(r() * w, r() * h, 4 + r() * (4 + tier * 3.5), 0, TAU); g.fill();
        }
      }
    });
  }

  function buildSchoolWashbasin(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const tier = HKP.getWearTier(weathering);
    const rnd = _wbRng(seed * 23 + tier * 89);
    const root = HKP.createPropRoot(parent, opts, `prop_washbasin_t${tier}`);

    // ========== 单一真源锚点常量 ==========
    const LEN_Z = 3.12;
    const LEG_ZS = [-1.22, 0, 1.22];
    const FAUCET_ZS = [-1.08, -0.36, 0.36, 1.08];
    const BASIN_FLOOR_Y = 0.70;
    const RIM_TOP_Y = 0.98;
    const BACK_X = -0.36;
    const BACK_FRONT_X = -0.28;
    const BACK_TOP_Y = 1.60;
    const POST_ZS = [-1.42, 1.42];
    const POST_TOP_Y = 2.58;
    const ROOF_SLOPE = -0.20;
    const ROOF_TAN = Math.tan(ROOF_SLOPE);
    const FRONT_PURLIN_X = 0.44;
    const FRONT_PURLIN_Y = POST_TOP_Y + (FRONT_PURLIN_X - BACK_X) * ROOF_TAN;
    const DRAIN_X = 0.06;
    const SPOUT_X = -0.02;
    const SPOUT_Y = 1.01;

    // ========== 8 个真正独立的可拆模块化 parts ==========
    const legsG        = group(root, 0, 0, 0, 'legs');
    const troughG      = group(root, 0, 0, 0, 'trough');
    const backsplashG  = group(root, 0, 0, 0, 'backsplash');
    const plumbingG    = group(root, 0, 0, 0, 'plumbing');
    const faucetsG     = group(root, 0, 0, 0, 'faucets');
    const canopyFrameG = group(root, 0, 0, 0, 'canopyFrame');
    const canopyRoofG  = group(root, 0, 0, 0, 'canopyRoof');
    const _wsReuseGuards = [];

    // 每状态随机程序化材质（彻底杜绝未定义材质白膜！）
    const tileBaseTex = _makeWashbasinTileTex(seed, tier);
    const tileMat = (uLen, vLen) => {
      const t = tileBaseTex.clone();
      t.needsUpdate = true;
      t.repeat.set(Math.max(0.5, uLen / 0.52), Math.max(0.5, vLen / 0.52));
      return HKP.makeToonMat({ map: t, gradientMap: toonRamp });
    };
    const tinRoofMat = HKP.makeToonMat({ map: _makeTinRoofTex(seed, tier), gradientMap: toonRamp });
    const woodMat    = HKP.makeToonMat({ map: _makeTimberTex(seed, tier), gradientMap: toonRamp });
    const noticeTex  = _makeWashNoticeTex(seed, tier);
    const legMat     = tier >= 2 ? M.concrete : M.concrete;
    const padMat     = tier >= 2 ? M.concrete : M.slab;
    const copingMat  = tier >= 2 ? M.concrete : M.slab;
    const metalMat   = tier >= 3 ? M.rust : (tier === 2 ? M.dark : M.steel);
    const brassTarnish = HKP.makeToonMat({ color: 0xa6833c, gradientMap: toonRamp });
    const brassMat   = tier >= 3 ? M.rust : (tier === 2 ? brassTarnish : M.yellow);
    const vineMat    = HKP.makeToonMat({ color: 0x435a33, gradientMap: toonRamp });

    // ==================== PART 1: legs（3 座水平贴地混凝土支墩 + 地面排水地漏） ====================
    for (const lz of LEG_ZS) {
      box(legsG, padMat, -0.02, 0.04, lz, 0.60, 0.08, 0.24, true); // y: 0.00..0.08
      box(legsG, legMat, -0.02, 0.31, lz, 0.50, 0.46, 0.16, true); // y: 0.08..0.54
    }
    box(legsG, metalMat, DRAIN_X, 0.012, 0, 0.24, 0.024, 0.24, true);

    // ==================== PART 2: trough（瓷砖水槽底板 + 前/左/右围墙 + 水磨石压顶 + 4 滤网） ====================
    box(troughG, tileMat(LEN_Z, 0.88), 0,    0.62, 0,     0.88, 0.16, LEN_Z, true);
    box(troughG, tileMat(LEN_Z, 0.28), 0.38, 0.84, 0,     0.12, 0.28, LEN_Z, true);
    box(troughG, tileMat(0.60,  0.28), 0.02, 0.84, -1.50, 0.60, 0.28, 0.12, true);
    box(troughG, tileMat(0.60,  0.28), 0.02, 0.84,  1.50, 0.60, 0.28, 0.12, true);
    box(troughG, copingMat, 0.38, RIM_TOP_Y + 0.016, 0,     0.145, 0.032, LEN_Z + 0.02, true);
    box(troughG, copingMat, 0.02, RIM_TOP_Y + 0.016, -1.50, 0.62,  0.032, 0.145, true);
    box(troughG, copingMat, 0.02, RIM_TOP_Y + 0.016,  1.50, 0.62,  0.032, 0.145, true);
    for (const dz of FAUCET_ZS) {
      cylinder(troughG, tier >= 2 ? M.rust : M.steel, [DRAIN_X, BASIN_FLOOR_Y, dz], [DRAIN_X, BASIN_FLOOR_Y + 0.018, dz], 0.044, 10);
      cylinder(troughG, M.dark, [DRAIN_X, BASIN_FLOOR_Y + 0.016, dz], [DRAIN_X, BASIN_FLOOR_Y + 0.020, dz], 0.028, 10);
    }

    // ==================== PART 3: backsplash（高背瓷砖墙 + 压顶 + 昭和搪瓷标牌） ====================
    box(backsplashG, tileMat(LEN_Z, 0.90), BACK_X, 1.15, 0, 0.16, 0.90, LEN_Z, true);
    box(backsplashG, copingMat, BACK_X, BACK_TOP_Y + 0.016, 0, 0.185, 0.032, LEN_Z + 0.02, true);
    const signG = group(backsplashG, BACK_FRONT_X + 0.012, 1.43, 0);
    signG.rotation.x = tier >= 3 ? 0.14 : (tier === 2 ? 0.04 : 0);
    box(signG, metalMat, 0, 0, 0, 0.016, 0.24, 0.46, true);
    const signFace = plaque(signG, 0.43, 0.21, 0.010, 0, 0, noticeTex);
    signFace.rotation.y = Math.PI * 0.5;

    // ==================== PART 4: plumbing（给水主横管 + 槽外供水立管/总止水阀 + 槽底排水管网） ====================
    cylinder(plumbingG, metalMat, [BACK_FRONT_X + 0.032, 1.16, -1.62], [BACK_FRONT_X + 0.032, 1.16, 1.16], 0.022, 10);
    ellipsoid(plumbingG, metalMat, BACK_FRONT_X + 0.032, 1.16,  1.165, 0.026, 0.026, 0.022, smoothStone);
    ellipsoid(plumbingG, metalMat, BACK_FRONT_X + 0.032, 1.16, -1.62,  0.028, 0.028, 0.028, smoothStone);
    const PIPE_X = BACK_FRONT_X + 0.032;
    cylinder(plumbingG, metalMat, [PIPE_X, 1.16, -1.62], [PIPE_X, 0.0, -1.62], 0.024, 10);
    // 落地法兰盘 + 阶梯套环 + 4 颗地脚螺栓（严密贴地 y=0.0）
    cylinder(plumbingG, M.dark, [PIPE_X, 0.0, -1.62], [PIPE_X, 0.022, -1.62], 0.068, 14);
    cylinder(plumbingG, M.dark, [PIPE_X, 0.022, -1.62], [PIPE_X, 0.056, -1.62], 0.040, 12);
    for (let bi = 0; bi < 4; bi++) {
      const ba = bi * Math.PI * 0.5 + Math.PI * 0.25;
      cylinder(plumbingG, metalMat,
        [PIPE_X + Math.cos(ba) * 0.050, 0.020, -1.62 + Math.sin(ba) * 0.050],
        [PIPE_X + Math.cos(ba) * 0.050, 0.032, -1.62 + Math.sin(ba) * 0.050], 0.008, 6);
    }
    // 两道抱箍管卡支架：将供水立管牢牢锚固到洗手池端墙（消除视觉悬空感）
    for (const by of [0.62, 0.88]) {
      cylinder(plumbingG, M.dark, [PIPE_X, by - 0.014, -1.62], [PIPE_X, by + 0.014, -1.62], 0.031, 10);
      box(plumbingG, M.dark, PIPE_X, by, -1.588, 0.036, 0.026, 0.068, true);
      box(plumbingG, M.dark, PIPE_X, by, -1.556, 0.064, 0.048, 0.012, true);
    }

    // 红色总止水阀（铸铁阀体 + 压盖螺母 + 十字辐条手轮，带独立 interactTag: 'main_valve'）
    const valveG = group(plumbingG, PIPE_X, 0.38, -1.62, 'mainValve');
    valveG.userData.interactTag = 'main_valve';
    const wheelMat = tier >= 3 ? M.rust : M.red;
    // 铸铁阀体与上下六角活接螺母
    cylinder(valveG, brassMat, [0, -0.044, 0], [0, 0.044, 0], 0.036, 12);
    cylinder(valveG, M.dark,   [0,  0.040, 0], [0, 0.058, 0], 0.038, 6);
    cylinder(valveG, M.dark,   [0, -0.058, 0], [0,-0.040, 0], 0.038, 6);
    // 横向阀盖、填料压盖螺母与阀杆
    cylinder(valveG, brassMat, [0.018, 0, 0], [0.052, 0, 0], 0.022, 8);
    cylinder(valveG, M.dark,   [0.050, 0, 0], [0.064, 0, 0], 0.018, 6);
    cylinder(valveG, metalMat, [0.060, 0, 0], [0.094, 0, 0], 0.010, 8);
    // 手轮中心轮毂 + 锁紧螺母 + 十字 4 根实体辐条 + 红色轮圈
    cylinder(valveG, wheelMat, [0.077, 0, 0], [0.093, 0, 0], 0.016, 10);
    cylinder(valveG, metalMat, [0.092, 0, 0], [0.100, 0, 0], 0.009, 6);
    cylinder(valveG, wheelMat, [0.085, -0.050, 0], [0.085, 0.050, 0], 0.0065, 8);
    cylinder(valveG, wheelMat, [0.085, 0, -0.050], [0.085, 0, 0.050], 0.0065, 8);
    const valveWheel = mesh(new T.TorusGeometry(0.052, 0.012, 8, 16), wheelMat, valveG, true, true);
    valveWheel.position.set(0.085, 0, 0);
    valveWheel.rotation.y = Math.PI * 0.5;
    outline(valveWheel, lineInk, 38);

    for (const cz of [-1.32, -0.72, 0, 0.72, 1.12]) {
      box(plumbingG, M.dark, BACK_FRONT_X + 0.018, 1.16, cz, 0.042, 0.062, 0.028, true);
    }
    // 槽底 4 组 S 弯排水竖管 + 汇流干管 + 落地排水立管
    cylinder(plumbingG, tier >= 2 ? M.rust : M.dark, [DRAIN_X, 0.44, -1.10], [DRAIN_X, 0.44, 1.10], 0.028, 10);
    cylinder(plumbingG, tier >= 2 ? M.rust : M.dark, [DRAIN_X, 0.44, 0],     [DRAIN_X, 0.02, 0],    0.034, 10);
    for (let i = 0; i < FAUCET_ZS.length; i++) {
      const dz = FAUCET_ZS[i];
      if (tier >= 3 && i === 3) {
        cylinder(plumbingG, M.rust, [DRAIN_X, 0.54, dz], [DRAIN_X + 0.04, 0.44, dz + 0.03], 0.022, 8);
      } else {
        cylinder(plumbingG, tier >= 2 ? M.rust : M.dark, [DRAIN_X, 0.54, dz], [DRAIN_X, 0.44, dz], 0.022, 8);
      }
    }

    // ==================== PART 5: faucets（4 组独立可射线点击的十字水龙头 + 真实物理水滴/水流粒子） ====================
    const handlePivots = [];
    const faucetGroups = [];
    const spoutTips = [];
    const faucetColliderSpecs = [];
    const hitMat = new T.MeshBasicMaterial({ visible: false });
    for (let i = 0; i < FAUCET_ZS.length; i++) {
      const fz = FAUCET_ZS[i];
      const fg = group(faucetsG, 0, 0, 0, `faucet_${i}`);
      faucetGroups.push(fg);
      fg.userData.interactTag = `faucet_${i}`;
      const fMat = (tier >= 3 && i % 2 === 1) ? M.rust : metalMat;
      // 隐形易点碰撞热区（精准包住单个龙头与手轮，方便鼠标精准单独点选！）
      const hitBox = mesh(new T.BoxGeometry(0.34, 0.34, 0.24), hitMat, fg, false, false);
      hitBox.position.set(-0.12, 1.14, fz);

      // 贴墙圆法兰 + 六角锁紧螺母 + 阀体主座
      cylinder(fg, fMat, [BACK_FRONT_X, 1.16, fz], [BACK_FRONT_X + 0.028, 1.16, fz], 0.044, 14);
      cylinder(fg, fMat, [BACK_FRONT_X + 0.024, 1.16, fz], [BACK_FRONT_X + 0.056, 1.16, fz], 0.030, 6); // 六角螺母
      cylinder(fg, fMat, [BACK_FRONT_X + 0.048, 1.16, fz], [-0.11, 1.16, fz], 0.024, 14);
      // 阶梯阀芯上盖 + 六角压盖 + 精细十字手轮
      cylinder(fg, fMat, [-0.145, 1.16, fz], [-0.145, 1.215, fz], 0.022, 6);
      cylinder(fg, fMat, [-0.145, 1.215, fz], [-0.145, 1.248, fz], 0.013, 12);
      const hp = group(fg, -0.145, 1.252, fz, `faucetHandle_${i}`);
      if (!(tier >= 3 && i === 1)) {
        if (tier >= 2 && i === 2) hp.rotation.z = 0.24;
        for (let arm = 0; arm < 4; arm++) {
          const ang = arm * (Math.PI * 0.5);
          const ax = Math.cos(ang) * 0.046, az = Math.sin(ang) * 0.046;
          cylinder(hp, brassMat, [0, 0, 0], [ax, 0, az], 0.0085, 8);
          ellipsoid(hp, brassMat, ax, 0, az, 0.011, 0.011, 0.011, smoothStone); // 圆润手轮端珠
        }
        cylinder(hp, fMat, [0, -0.012, 0], [0, 0.014, 0], 0.015, 12);
      }
      handlePivots.push(hp);

      // 顺滑鹅颈弧形弯嘴（16段高精圆弧弯管，彻底告别粗糙直角硬拼！）+ 滚花起泡器喷嘴
      const bent = (tier >= 3 && i === 3);
      const tipX = bent ? SPOUT_X + 0.050 : SPOUT_X;
      const tipY = bent ? SPOUT_Y - 0.025 : SPOUT_Y;
      const neckPts = bent
        ? [[-0.12, 1.16, fz], [-0.04, 1.165, fz], [0.015, 1.13, fz], [tipX, tipY + 0.012, fz]]
        : [[-0.12, 1.16, fz], [-0.055, 1.165, fz], [-0.022, 1.135, fz], [tipX, 1.075, fz], [tipX, tipY + 0.012, fz]];
      curve(fg, fMat, neckPts, 0.0155, 18, 12);
      // 镀铬起泡器双环喷嘴（实体封口套环）
      cylinder(fg, fMat,   [tipX, tipY + 0.022, fz], [tipX, tipY + 0.005, fz], 0.0195, 14);
      cylinder(fg, M.dark, [tipX, tipY + 0.006, fz], [tipX, tipY - 0.008, fz], 0.0175, 14);
      spoutTips.push([tipX, tipY - 0.010, fz]);
      // 真实贴面水龙头碰撞（贴墙法兰+阀体水平圆柱 + 90°鹅颈弯管tube + 起泡器喷嘴 + 竖阀芯 + 动态旋转十字手轮）
      faucetColliderSpecs.push(
        { type: 'cylinder', tag: 'branch', a: [BACK_FRONT_X, 1.16, fz], b: [BACK_FRONT_X + 0.030, 1.16, fz], radius: 0.044, radialSegs: 12 },
        { type: 'cylinder', tag: 'branch', a: [BACK_FRONT_X + 0.028, 1.16, fz], b: [-0.11, 1.16, fz], radius: 0.025, radialSegs: 10 },
        { type: 'cylinder', tag: 'branch', a: [-0.145, 1.16, fz], b: [-0.145, 1.252, fz], radius: 0.021, radialSegs: 10 },
        { type: 'tube',     tag: 'branch', points: HKP.sampleCurvePoints(neckPts, 10), radius: 0.017, radialSegs: 8 },
        { type: 'cylinder', tag: 'branch', a: [tipX, tipY - 0.008, fz], b: [tipX, tipY + 0.022, fz], radius: 0.020, radialSegs: 10 }
      );
      if (!(tier >= 3 && i === 1)) {
        faucetColliderSpecs.push(
          { type: 'cylinder', tag: 'branch', a: [-0.052, 0, 0], b: [0.052, 0, 0], radius: 0.011, radialSegs: 8, bindTo: hp },
          { type: 'cylinder', tag: 'branch', a: [0, 0, -0.052], b: [0, 0, 0.052], radius: 0.011, radialSegs: 8, bindTo: hp }
        );
      }
    }

    // ==================== PART 6: canopyFrame（真实木纹立柱/钢柱脚/斜撑/檩条/椽条，零白膜零穿模！） ====================
    for (const pz of POST_ZS) {
      box(canopyFrameG, metalMat, BACK_X, BACK_TOP_Y + 0.075, pz, 0.125, 0.11, 0.125, true);
      box(canopyFrameG, woodMat,  BACK_X, (BACK_TOP_Y + 0.032 + POST_TOP_Y) * 0.5, pz, 0.10, POST_TOP_Y - BACK_TOP_Y - 0.032, 0.10, true);
      const braceEndX = 0.22;
      const braceEndY = POST_TOP_Y + (braceEndX - BACK_X) * ROOF_TAN + 0.032; // 严密吃进椽条底面，彻底零悬空！
      cylinder(canopyFrameG, woodMat, [BACK_X, 1.98, pz], [braceEndX, braceEndY, pz], 0.036, 8);
    }
    box(canopyFrameG, woodMat, BACK_X,         POST_TOP_Y,     0, 0.095, 0.095, 3.24, true);
    box(canopyFrameG, woodMat, FRONT_PURLIN_X, FRONT_PURLIN_Y, 0, 0.085, 0.085, 3.24, true);
    const roofMidX = (BACK_X + FRONT_PURLIN_X) * 0.5 + 0.04;
    const roofMidY = POST_TOP_Y + (roofMidX - BACK_X) * ROOF_TAN;
    for (let rz = -1.42; rz <= 1.44; rz += 0.71) {
      const raf = box(canopyFrameG, woodMat, roofMidX, roofMidY + 0.038, rz, 1.32, 0.056, 0.056, true);
      raf.rotation.z = ROOF_SLOPE;
    }

    // ==================== PART 7: canopyRoof（压型铁皮屋面 + 厚壁 U 型雨樋；T3 雨樋彻底脱落平躺地面！） ====================
    const leftRoofG = group(canopyRoofG, roofMidX, roofMidY + 0.088, -0.85);
    leftRoofG.rotation.z = ROOF_SLOPE;
    box(leftRoofG, tinRoofMat, 0, 0, 0, 1.42, 0.038, 1.72, true);
    for (const rz of [-0.66, -0.22, 0.22, 0.66]) {
      box(leftRoofG, tier >= 2 ? M.rust : M.steel, 0, 0.026, rz, 1.40, 0.022, 0.032, true);
    }

    // T3 右片铁皮略向上掀翘一角（绝不向下压穿椽条！）
    const rightRoofG = group(canopyRoofG, roofMidX, roofMidY + 0.088 + (tier >= 3 ? 0.045 : 0), 0.85);
    rightRoofG.rotation.set(tier >= 3 ? -0.05 : 0, 0, ROOF_SLOPE + (tier >= 3 ? 0.055 : 0));
    box(rightRoofG, tinRoofMat, 0, 0, 0, 1.42, 0.038, 1.72, true);
    for (const rz of [-0.66, -0.22, 0.22, 0.66]) {
      box(rightRoofG, tier >= 2 ? M.rust : M.steel, 0, 0.026, rz, 1.40, 0.022, 0.032, true);
    }

    // 前檐实心厚壁 U 型雨樋（T0/T1 严丝合缝固定不动；T2 固定微垂不晃动；T3 彻底折断脱落平躺地面 y=0！）
    const gLen = 3.28;
    const gMat = tier >= 2 ? M.rust : metalMat;
    const buildGutterBody = (parentG, len) => {
      box(parentG, gMat, 0,      -0.028, len * 0.5, 0.088, 0.016, len, true);
      box(parentG, gMat, -0.036,  0.008, len * 0.5, 0.016, 0.072, len, true);
      box(parentG, gMat,  0.036,  0.008, len * 0.5, 0.016, 0.072, len, true);
      box(parentG, gMat, 0,       0.008, 0.008,     0.088, 0.072, 0.016, true);
      box(parentG, gMat, 0,       0.008, len - 0.008, 0.088, 0.072, 0.016, true);
    };
    let t2GutterPivot = null;
    if (tier <= 2) {
      const gutterX = roofMidX + Math.cos(ROOF_SLOPE) * 0.70;
      const gutterY = roofMidY + 0.088 + Math.sin(ROOF_SLOPE) * 0.70 - 0.04;
      const gutterG = group(canopyRoofG, gutterX, gutterY, -1.64, 'rainGutter');
      gutterG.rotation.x = tier === 2 ? 0.075 : 0; // T0/T1 固定稳固；T2 半脱落微垂并随风轻晃
      buildGutterBody(gutterG, gLen);
      if (tier === 2) t2GutterPivot = gutterG;
    } else {
      // T3 废土重锈：前檐雨樋彻底脱落，干净平躺在地面 y=0（零穿模杂块！）+ 爬柱废土藤蔓
      const fgLen = gLen * 0.86;
      const fgOrigin = [0.56, 0.038, -1.38];
      const fgRotY = 0.06;
      const fallenGutterG = group(canopyRoofG, fgOrigin[0], fgOrigin[1], fgOrigin[2], 'fallenGutter');
      fallenGutterG.rotation.set(0, fgRotY, 0);
      buildGutterBody(fallenGutterG, fgLen);
      const fallenTin = box(canopyRoofG, M.rust, 0.54, 0.014, 1.66, 0.34, 0.022, 0.26, true);
      fallenTin.rotation.y = 0.28;
      // 攀爬右木柱的废土藤蔓（归属 canopyRoofG，清爽干净无穿模杂块）
      const vPts = [];
      for (let vi = 0; vi <= 12; vi++) {
        const t = vi / 12;
        const vy = BACK_TOP_Y + t * 1.00;
        const va = t * Math.PI * 3.2 + seed;
        vPts.push([BACK_X + Math.cos(va) * 0.068, vy, POST_ZS[1] + Math.sin(va) * 0.068]);
      }
      curve(canopyRoofG, vineMat, vPts, 0.014, 24, 6);
      for (let li = 2; li < vPts.length; li += 2) {
        const p = vPts[li];
        ellipsoid(canopyRoofG, vineMat, p[0] + 0.02, p[1], p[2], 0.048, 0.018, 0.034, smoothStone);
      }
    }

    // 统一 HKP.Water GPU 势场融合水膜（零 CPU 像素重绘！真实菲涅尔反射 + 三渲二涟漪 + 昼夜自动同步）
    const waterSurfMat = HKP.Water.createSurfaceMaterial('film', {
      dirty: tier >= 2 ? 0.42 : 0.0,
      opacity: tier >= 2 ? 0.90 : 0.86,
      spoutX: SPOUT_X - 0.02,
    });
    waterSurfMat.uniforms.uFaucetZ.value.set(FAUCET_ZS[0], FAUCET_ZS[1], FAUCET_ZS[2], FAUCET_ZS[3]);
    const waterPlane = mesh(new T.PlaneGeometry(0.56, 2.84), waterSurfMat, troughG, false, false);
    waterPlane.rotation.x = -Math.PI * 0.5;
    waterPlane.position.set(0.02, BASIN_FLOOR_Y + 0.008, 0);
    const puddleWets = FAUCET_ZS.map((_, idx) => (tier === 2 && (idx === 1 || idx === 2)) ? 0.36 : 0);
    let lastWaterDraw = -1;
    const redrawWaterSurface = (tNow = 0) => {
      let maxW = 0;
      for (const w of puddleWets) if (w > maxW) maxW = w;
      waterPlane.visible = maxW >= 0.015;
      waterSurfMat.uniforms.uFaucetWet.value.set(puddleWets[0], puddleWets[1], puddleWets[2], puddleWets[3]);
    };
    redrawWaterSurface(0);

    // ==================== 统一 HKP.Water 流动水柱 Shader + 真实重力物理水滴飞溅系统 ====================
    const waterPhysMat = HKP.Water.createFlowMaterial({ dirty: tier >= 2 ? 0.48 : 0.0, speed: 7.2 });
    const rustDustMat = HKP.makeToonMat({ color: 0x8f4e27, gradientMap: toonRamp });
    const dropGeo = new T.SphereGeometry(0.011, 8, 8);
    const beadGeo = new T.SphereGeometry(0.007, 6, 6);
    const streamH = SPOUT_Y - BASIN_FLOOR_Y - 0.01;
    const HIT_Y = BASIN_FLOOR_Y + 0.018;

    // 每个水龙头独立一套物理状态：独立开关 + 凝结下落水滴 + 脉动水柱 + 12 颗碰撞弹射飞溅微珠！
    const faucetStates = [0, 1, 2, 3].map(i => {
      const tip = spoutTips[i];
      // 流水主柱（仅在开启流水时显现，带真实水流脉动与底部微散）
      // 单一真源锚点：水柱曲线在局部 (0, y, 0) 构建，mesh 定位至 (tip[0], 0, tip[2])，确保脉动缩放 0.000mm 漂移！
      const _swCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, tip[1] + 0.006, 0),
        new T.Vector3(0.004, (tip[1] + HIT_Y) * 0.5, 0),
        new T.Vector3(0.007, HIT_Y - 0.012, 0),
      ]);
      const _swGeo = new T.TubeGeometry(_swCurve, 20, 0.0092, 8, false);
      _swGeo.setDrawRange(0, 0);
      const stream = mesh(_swGeo, waterPhysMat, faucetsG, false, false);
      stream.position.set(tip[0], 0, tip[2]);
      stream.visible = false;
      stream.userData._swHead = 0; stream.userData._swTail = 0;

      // 真实重力水滴池（每个龙头 5 颗可独立凝结->加速下落->撞击碎裂的水滴）
      const drops = [];
      for (let dIdx = 0; dIdx < 5; dIdx++) {
        const dm = new T.Mesh(dropGeo, waterPhysMat);
        dm.visible = false;
        faucetsG.add(dm);
        drops.push({ mesh: dm, state: 'idle', swell: 0, x: tip[0], y: tip[1], z: tip[2], vx: 0, vy: 0, vz: 0 });
      }

      // 真实物理撞击飞溅微水珠池（每个龙头 14 颗带径向初速度+重力抛物线的飞溅微珠）
      const beads = [];
      for (let bIdx = 0; bIdx < 14; bIdx++) {
        const bm = new T.Mesh(beadGeo, tier >= 3 ? rustDustMat : waterPhysMat);
        bm.visible = false;
        faucetsG.add(bm);
        beads.push({ mesh: bm, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0, maxLife: 0.35 });
      }

      return {
        idx: i,
        tip,
        mode: (tier === 1 && i === 1) ? 'drip' : ((tier === 2 && (i === 1 || i === 2)) ? 'drip' : 'off'), // off | drip | flow | rustBurst | dryBurst
        burstTimer: 0,
        dripCooldown: 0.4 + i * 0.35,
        rattle: 0,
        stream,
        drops,
        beads,
      };
    });

    // All particle/stream FX live in their own opaque-protected group so the static
    // trough/plumbing/canopy geometry can safely flatten into shared material batches.
    const faucetFxG = group(faucetsG, 0, 0, 0, 'faucetFx');
    faucetFxG.userData.noBatch = true;
    faucetStates.forEach((fs) => {
      faucetFxG.add(fs.stream);
      fs.drops.forEach((dr) => faucetFxG.add(dr.mesh));
      fs.beads.forEach((bd) => faucetFxG.add(bd.mesh));
    });

    const emitSplashBeads = (fs, count, power = 1.0, isRustDust = false) => {
      let emitted = 0;
      for (const b of fs.beads) {
        if (b.life > 0) continue;
        const ang = Math.random() * TAU;
        const spd = (0.28 + Math.random() * 0.52) * power;
        b.x = fs.tip[0] + (Math.random() - 0.5) * 0.018;
        b.y = isRustDust ? fs.tip[1] : HIT_Y + 0.008;
        b.z = fs.tip[2] + (Math.random() - 0.5) * 0.018;
        b.vx = Math.cos(ang) * spd;
        b.vy = isRustDust ? (-0.12 - Math.random() * 0.35) : ((0.42 + Math.random() * 0.68) * power);
        b.vz = Math.sin(ang) * spd;
        b.life = 0.24 + Math.random() * 0.24;
        b.maxLife = b.life;
        b.mesh.material = isRustDust ? rustDustMat : waterPhysMat;
        b.mesh.position.set(b.x, b.y, b.z);
        b.mesh.visible = true;
        emitted++;
        if (emitted >= count) break;
      }
    };

    const formatFaucetStatus = () => {
      const labels = faucetStates.map((fs, idx) => {
        const m = fs.mode === 'flow' ? '流水' : (fs.mode === 'rustBurst' ? '锈水喷溅' : (fs.mode === 'drip' ? '滴水' : (fs.mode === 'dryBurst' ? '锈尘' : '关')));
        return `${idx + 1}号[${m}]`;
      });
      return `${labels.join(' · ')}（可直接点3D模型单个龙头或红色总阀）`;
    };

    const toggleSingleFaucet = (idx) => {
      const fs = faucetStates[idx];
      if (!fs) return;
      fs.rattle = 1.0;
      if (tier === 0) {
        fs.mode = fs.mode === 'flow' ? 'off' : 'flow';
      } else if (tier === 1) {
        fs.mode = fs.mode === 'flow' ? 'drip' : 'flow';
      } else if (tier === 2) {
        if (fs.mode === 'rustBurst') { fs.mode = 'drip'; fs.burstTimer = 0; }
        else { fs.mode = 'rustBurst'; fs.burstTimer = 2.6; }
      } else {
        fs.mode = 'dryBurst';
        fs.burstTimer = 1.5;
        emitSplashBeads(fs, 8, 0.75, true);
      }
    };

    // ==================== 逐龙头独立 + 总止水阀电子/物理交互 ====================
    let fxTime = 0;
    HKP.attachElectronicFX(root, {
      id: 'schoolWashbasin',
      label: '逐龙头独立开关 / 总止水阀控制',
      quickButtons: [
        { label: '🚰 1号', tag: 'faucet_0' },
        { label: '🚰 2号', tag: 'faucet_1' },
        { label: '🚰 3号', tag: 'faucet_2' },
        { label: '🚰 4号', tag: 'faucet_3' },
        { label: '🔴 总阀', tag: 'main_valve' },
      ],
      initialState: 'ready',
      initialStatus: formatFaucetStatus(),
      onTrigger(api, hitCtx) {
        const tag = hitCtx && hitCtx.tag;
        if (tag && tag.startsWith('faucet_')) {
          const idx = parseInt(tag.split('_')[1], 10);
          toggleSingleFaucet(idx);
          api.audioHint = tier >= 3 ? 'metal_creak' : (tier === 2 ? 'pipe_sputter' : 'water_flow');
        } else {
          // 点击红色总止水阀或右侧“点击交互”按钮：一键总控全部 4 个龙头
          const anyActive = faucetStates.some(fs => fs.mode === 'flow' || fs.mode === 'rustBurst');
          for (let i = 0; i < 4; i++) {
            const fs = faucetStates[i];
            fs.rattle = 1.0;
            if (tier === 0) fs.mode = anyActive ? 'off' : 'flow';
            else if (tier === 1) fs.mode = anyActive ? (i === 1 ? 'drip' : 'off') : 'flow';
            else if (tier === 2) {
              if (anyActive) { fs.mode = (i === 1 || i === 2) ? 'drip' : 'off'; fs.burstTimer = 0; }
              else { fs.mode = 'rustBurst'; fs.burstTimer = 2.6; }
            } else {
              fs.mode = 'dryBurst'; fs.burstTimer = 1.5;
              emitSplashBeads(fs, 6, 0.75, true);
            }
          }
          api.audioHint = tier >= 3 ? 'metal_creak' : (anyActive ? 'valve_close' : 'water_flow');
        }
        api.statusText = formatFaucetStatus();
      },
      onReset() {
        for (let i = 0; i < 4; i++) {
          const fs = faucetStates[i];
          fs.mode = (tier === 1 && i === 1) ? 'drip' : ((tier === 2 && (i === 1 || i === 2)) ? 'drip' : 'off');
          fs.burstTimer = 0; fs.rattle = 0; fs.stream.visible = false;
          for (const d of fs.drops) { d.state = 'idle'; d.mesh.visible = false; }
          for (const b of fs.beads) { b.life = 0; b.mesh.visible = false; }
        }
      },
      onUpdate(dt, api) {
        const d = Math.min(dt || 0.016, 0.04);
        fxTime += d;
        if (t2GutterPivot) {
          const maxRattle = Math.max(faucetStates[0].rattle, faucetStates[1].rattle, faucetStates[2].rattle, faucetStates[3].rattle);
          t2GutterPivot.rotation.x = 0.075 + Math.sin(fxTime * 1.9) * 0.024 + Math.sin(fxTime * 22) * maxRattle * 0.032;
        }
        const G = -9.8; // 真实物理重力加速度 m/s²
        let anyWet = (tier === 2);

        for (let i = 0; i < 4; i++) {
          const fs = faucetStates[i];
          fs.rattle = Math.max(0, fs.rattle - d * 3.0);

          // 倒计时自然衰减
          if (fs.mode === 'rustBurst' || fs.mode === 'dryBurst') {
            fs.burstTimer -= d;
            if (fs.burstTimer <= 0) {
              fs.mode = (tier === 2 && (i === 1 || i === 2)) ? 'drip' : 'off';
              api.statusText = formatFaucetStatus();
            }
          }

          // 十字手轮旋转 / 锈死卡顿抖动
          const isOpen = (fs.mode === 'flow' || fs.mode === 'rustBurst');
          const jitter = fs.rattle > 0.04 ? Math.sin(fxTime * 46 + i) * fs.rattle * 0.25 : 0;
          const targetRot = isOpen ? Math.PI * 0.75 : 0;
          handlePivots[i].rotation.y += (targetRot - handlePivots[i].rotation.y) * Math.min(1, d * 9) + jitter;

          // 流水主柱 + 连续高频物理飞溅微珠
          const _swWant = (fs.mode === 'flow' || fs.mode === 'rustBurst');
          if (_swWant) {
            anyWet = true;
            fs.stream.userData._swTail = 0;
            fs.stream.userData._swHead = Math.min(1, fs.stream.userData._swHead + d * 3.1);
          } else if (fs.stream.userData._swHead > fs.stream.userData._swTail) {
            fs.stream.userData._swTail = Math.min(fs.stream.userData._swHead, fs.stream.userData._swTail + d * 3.6);
            if (fs.stream.userData._swTail >= fs.stream.userData._swHead - 0.01) {
              fs.stream.userData._swHead = 0; fs.stream.userData._swTail = 0;
            }
          }
          const _ss0 = Math.floor(fs.stream.userData._swTail * 20);
          const _ss1 = Math.ceil(fs.stream.userData._swHead * 20);
          const _sc = Math.max(0, _ss1 - _ss0);
          fs.stream.geometry.setDrawRange(_ss0 * 48, _sc * 48);
          fs.stream.visible = _sc > 0;
          if (fs.stream.visible) {
            const amp = fs.mode === 'rustBurst' ? 0.24 : 0.14;
            const pulse = 0.88 + Math.sin(fxTime * 24 + i * 1.7) * amp;
            fs.stream.scale.set(pulse, 1, 0.88 + Math.cos(fxTime * 21 + i) * amp);
            if (fs.stream.userData._swHead >= 0.88 && Math.random() < d * 38) {
              emitSplashBeads(fs, 2, fs.mode === 'rustBurst' ? 0.95 : 1.05, false);
            }
          }

          // 真实物理滴水：嘴口凝结膨胀 -> 脱离自由落体加速拉伸 -> 撞击池底碎裂弹射微水珠！
          if (fs.mode === 'drip' || fs.mode === 'dryBurst') {
            fs.dripCooldown -= d;
            if (fs.dripCooldown <= 0) {
              const idleDrop = fs.drops.find(dr => dr.state === 'idle');
              if (idleDrop) {
                idleDrop.state = 'swell';
                idleDrop.swell = 0;
                idleDrop.x = fs.tip[0];
                idleDrop.y = fs.tip[1];
                idleDrop.z = fs.tip[2];
                idleDrop.vx = 0; idleDrop.vy = 0; idleDrop.vz = 0;
                idleDrop.mesh.position.set(idleDrop.x, idleDrop.y, idleDrop.z);
                idleDrop.mesh.visible = true;
              }
              fs.dripCooldown = fs.mode === 'dryBurst' ? 0.55 : (0.95 + (i % 2) * 0.35);
            }
          }

          // 更新每颗物理水滴运动学（凝结表面张力拉伸 -> 自由落体速度拉伸 -> 撞击爆裂）
          for (const dr of fs.drops) {
            if (dr.state === 'idle') continue;
            if (dr.state === 'swell') {
              dr.swell += d * 2.4;
              const s = Math.min(1.0, dr.swell);
              dr.mesh.scale.set(0.45 + s * 0.55, 0.5 + s * 0.95, 0.45 + s * 0.55);
              dr.mesh.position.set(fs.tip[0], fs.tip[1] - s * 0.014, fs.tip[2]);
              if (dr.swell >= 1.0) {
                dr.state = 'fall';
                dr.y = fs.tip[1] - 0.014;
                dr.vy = -0.15;
              }
            } else if (dr.state === 'fall') {
              dr.vy += G * d;
              dr.y += dr.vy * d;
              const stretch = Math.min(2.1, 1.0 + Math.abs(dr.vy) * 0.32);
              const thin = 1 / Math.sqrt(stretch);
              dr.mesh.scale.set(thin, stretch, thin);
              dr.mesh.position.set(dr.x, dr.y, dr.z);
              if (dr.y <= HIT_Y) {
                dr.state = 'idle';
                dr.mesh.visible = false;
                emitSplashBeads(fs, 7, 0.82, false); // 真实撞击爆裂飞溅 7 颗物理微珠！
              }
            }
          }

          // 更新所有飞溅微水珠 / 锈尘的真实重力抛物线运动
          for (const b of fs.beads) {
            if (b.life <= 0) continue;
            b.life -= d;
            if (b.life <= 0) { b.mesh.visible = false; continue; }
            b.vy += G * d;
            b.x += b.vx * d;
            b.y += b.vy * d;
            b.z += b.vz * d;
            if (b.y < HIT_Y) {
              b.y = HIT_Y;
              b.vy = -b.vy * 0.25; // 微弱二次弹跳衰减
              b.vx *= 0.6; b.vz *= 0.6;
            }
            b.mesh.position.set(b.x, b.y, b.z);
            b.mesh.scale.setScalar(Math.max(0.15, b.life / b.maxLife));
          }
        }

        // 逐龙头平滑更新势场水膜（30fps 节流重绘 CanvasTexture，相邻水洼自然融合零重叠！）
        let wetChanged = false;
        let maxWet = 0;
        for (let i = 0; i < 4; i++) {
          const fs = faucetStates[i];
          const pouring = (fs.mode === 'flow' || fs.mode === 'rustBurst');
          const dripping = (fs.mode === 'drip');
          const targetWet = pouring ? 1.0 : (dripping ? (tier === 2 ? 0.45 : 0.22) : 0.0);
          const rate = pouring ? 0.36 : 0.22;
          const prev = puddleWets[i];
          puddleWets[i] += (targetWet - prev) * Math.min(1, d * rate * 3.0);
          if (Math.abs(puddleWets[i] - prev) > 0.002) wetChanged = true;
          if (puddleWets[i] > maxWet) maxWet = puddleWets[i];
        }
        if ((wetChanged || maxWet > 0.05) && (fxTime - lastWaterDraw > 0.055)) {
          lastWaterDraw = fxTime;
          redrawWaterSurface(fxTime);
        }
        if (waterPlane.visible) {
          waterPlane.position.y = BASIN_FLOOR_Y + 0.007 + maxWet * 0.006;
        }
      }
    });

    // ==================== 15+ 组紧贴几何真相源的精准混合 3D 碰撞体（box + capsule） ====================
    const colliders = [
      // 3 座独立混凝土支墩 + 垫脚（留出墩间镂空空间！）
      ...LEG_ZS.flatMap(lz => [
        { type: 'box', tag: 'trunk', center: [-0.02, 0.04, lz], size: [0.60, 0.08, 0.24] },
        { type: 'box', tag: 'trunk', center: [-0.02, 0.31, lz], size: [0.50, 0.46, 0.16] },
      ]),
      // 水槽底板 + 3 面独立围墙 + 磨石压顶（保留水槽空腔！）
      { type: 'box', tag: 'trunk', center: [0.00, 0.62,  0.00], size: [0.88, 0.16, 3.12] },
      { type: 'box', tag: 'trunk', center: [0.38, 0.84,  0.00], size: [0.12, 0.28, 3.12] },
      { type: 'box', tag: 'trunk', center: [0.02, 0.84, -1.50], size: [0.60, 0.28, 0.12] },
      { type: 'box', tag: 'trunk', center: [0.02, 0.84,  1.50], size: [0.60, 0.28, 0.12] },
      { type: 'box', tag: 'trunk', center: [0.38, RIM_TOP_Y + 0.016,  0.00], size: [0.145, 0.034, LEN_Z + 0.02] },
      { type: 'box', tag: 'trunk', center: [0.02, RIM_TOP_Y + 0.016, -1.50], size: [0.62,  0.034, 0.145] },
      { type: 'box', tag: 'trunk', center: [0.02, RIM_TOP_Y + 0.016,  1.50], size: [0.62,  0.034, 0.145] },
      // 高背瓷砖墙 + 磨石压顶（昭和搪瓷牌匾仅 T0-T2 在墙上，T3 已脱落地面）
      { type: 'box', tag: 'bough', center: [BACK_X, 1.15, 0.00], size: [0.16, 0.90, 3.12] },
      { type: 'box', tag: 'bough', center: [BACK_X, BACK_TOP_Y + 0.016, 0.00], size: [0.185, 0.034, LEN_Z + 0.02] },
      ...(tier <= 2 ? [{ type: 'box', tag: 'branch', center: [BACK_FRONT_X + 0.012, 1.43, 0], size: [0.028, 0.24, 0.46] }] : []),
      // 地面排水地漏盒 + 柱脚钢靴 + 左右方形木立柱 + 2 根斜撑 + 槽外供水立管
      { type: 'box',      tag: 'trunk', center: [DRAIN_X, 0.012, 0], size: [0.24, 0.026, 0.24] },
      { type: 'box',      tag: 'bough', center: [BACK_X, BACK_TOP_Y + 0.075, -1.42], size: [0.125, 0.11, 0.125] },
      { type: 'box',      tag: 'bough', center: [BACK_X, BACK_TOP_Y + 0.075,  1.42], size: [0.125, 0.11, 0.125] },
      { type: 'box',      tag: 'bough', center: [BACK_X, (BACK_TOP_Y + 0.032 + POST_TOP_Y) * 0.5, -1.42], size: [0.105, POST_TOP_Y - BACK_TOP_Y - 0.02, 0.105] },
      { type: 'box',      tag: 'bough', center: [BACK_X, (BACK_TOP_Y + 0.032 + POST_TOP_Y) * 0.5,  1.42], size: [0.105, POST_TOP_Y - BACK_TOP_Y - 0.02, 0.105] },
      { type: 'cylinder', tag: 'bough', a: [BACK_X, 1.98, -1.42], b: [0.22, POST_TOP_Y + (0.22 - BACK_X) * ROOF_TAN + 0.032, -1.42], radius: 0.038, radialSegs: 8 },
      { type: 'cylinder', tag: 'bough', a: [BACK_X, 1.98,  1.42], b: [0.22, POST_TOP_Y + (0.22 - BACK_X) * ROOF_TAN + 0.032,  1.42], radius: 0.038, radialSegs: 8 },
      { type: 'cylinder', tag: 'bough', a: [BACK_FRONT_X + 0.032, 0.00, -1.62], b: [BACK_FRONT_X + 0.032, 1.16, -1.62], radius: 0.032, radialSegs: 10 },
      // 红色总止水阀（阀杆 + 阀轮）
      { type: 'cylinder', tag: 'branch', a: [0, 0, 0], b: [0.085, 0, 0], radius: 0.016, radialSegs: 8, bindTo: valveG },
      { type: 'cylinder', tag: 'branch', a: [0.070, 0, 0], b: [0.100, 0, 0], radius: 0.066, radialSegs: 12, bindTo: valveG },
      // 水平给水主横管 + 4 组原生贴面鹅颈水龙头 + 槽底排水汇流管与落地立管
      { type: 'cylinder', tag: 'bough', a: [BACK_FRONT_X + 0.032, 1.16, -1.62], b: [BACK_FRONT_X + 0.032, 1.16, 1.16], radius: 0.028, radialSegs: 10 },
      ...faucetColliderSpecs,
      { type: 'cylinder', tag: 'bough', a: [DRAIN_X, 0.44, -1.10], b: [DRAIN_X, 0.44, 1.10], radius: 0.034, radialSegs: 10 },
      { type: 'cylinder', tag: 'bough', a: [DRAIN_X, 0.00, 0],     b: [DRAIN_X, 0.44, 0],    radius: 0.038, radialSegs: 10 },
      // 前后两根屋顶横檩 + 7 根倾斜椽子
      { type: 'box', tag: 'bough', center: [BACK_X, POST_TOP_Y, 0], size: [0.096, 0.096, 3.24] },
      { type: 'box', tag: 'bough', center: [FRONT_PURLIN_X, FRONT_PURLIN_Y, 0], size: [0.086, 0.086, 3.24] },
      ...[-1.50, -1.00, -0.50, 0.00, 0.50, 1.00, 1.50].map(rz => ({
        type: 'box', tag: 'bough',
        center: [roofMidX, roofMidY + 0.038, rz], size: [1.32, 0.056, 0.056],
        rotation: [0, 0, ROOF_SLOPE],
      })),
      // 左右两片贴合屋面坡度的薄铁皮屋顶盒
      { type: 'box', tag: 'branch', center: [roofMidX, roofMidY + 0.088, -0.85], size: [1.42, 0.056, 1.72], rotation: [0, 0, ROOF_SLOPE] },
      { type: 'box', tag: 'branch', center: [roofMidX, roofMidY + 0.088 + (tier >= 3 ? 0.045 : 0), 0.85], size: [1.42, 0.056, 1.72], rotation: [tier >= 3 ? -0.05 : 0, 0, ROOF_SLOPE + (tier >= 3 ? 0.055 : 0)] },
    ];
    if (tier <= 2) {
      const gutterX = roofMidX + Math.cos(ROOF_SLOPE) * 0.70;
      const gutterY = roofMidY + 0.088 + Math.sin(ROOF_SLOPE) * 0.70 - 0.04;
      if (t2GutterPivot) {
        colliders.push({ type: 'box', tag: 'branch', center: [0, 0, gLen * 0.5], size: [0.092, 0.076, gLen], bindTo: t2GutterPivot });
      } else {
        colliders.push({ type: 'box', tag: 'branch', center: [gutterX, gutterY, 0], size: [0.092, 0.076, gLen] });
      }
    }
    if (tier >= 3) {
      const fgLen = gLen * 0.86;
      const fgRotY = 0.06;
      const fgMidX = 0.56 + Math.sin(fgRotY) * (fgLen * 0.5);
      const fgMidZ = -1.38 + Math.cos(fgRotY) * (fgLen * 0.5);
      colliders.push({ type: 'box', tag: 'branch', center: [fgMidX, 0.042, fgMidZ], size: [0.10, 0.09, fgLen], rotation: [0, fgRotY, 0] });
      colliders.push({ type: 'box', tag: 'pickup', center: [0.54, 0.016, 1.66], size: [0.36, 0.032, 0.28], rotation: [0, 0.28, 0] });
    }
    // ==================== PART 8: accessories（复用水桶 ×2 + 校园清扫小组件 · 完整 4 态演化） ====================
    const accG = group(root, 0, 0, 0, 'accessories');

    // 8a) 复用 utilityBins/hollowBucket ×2（1 号地面接水桶 + 2 号水槽内/侧方备用桶，4 态联动倾翻与旧化）
    if (typeof HKP.buildUtilityBins === 'function') {
      const bktGround = group(accG, 0, 0, 0, 'reused_bucket_ground');
      _wsReuseGuards.push(bktGround);
      const b1 = HKP.buildUtilityBins(bktGround, { variant: 'hollowBucket', seed: seed + 51, weathering });
      if (b1 && b1.root) { b1.root.position.set(0, 0, 0); b1.root.userData.name = '地面接水桶'; }
      if (tier === 0) {
        bktGround.position.set(0.54, 0, 1.18); bktGround.rotation.y = 0.35;
      } else if (tier === 1) {
        bktGround.position.set(0.58, 0, 1.24); bktGround.rotation.y = 0.62;
      } else if (tier === 2) {
        bktGround.position.set(0.64, 0, 1.32); bktGround.rotation.set(0, 0.95, 0.12);
      } else {
        // 废土态：水桶翻倒滚至侧旁空地，彻底避开掉落天沟与木板（零互穿）
        bktGround.position.set(1.22, 0.145, 0.82); bktGround.rotation.set(0.16, 0.88, 1.48);
      }
      // [Class 93] 便携子资产由自身 colliders 独立接管碰撞，避免被拾取后在洗手池父节点残留幽灵碰撞盒！

      const bktTrough = group(accG, 0, 0, 0, 'reused_bucket_trough');
      _wsReuseGuards.push(bktTrough);
      const b2 = HKP.buildUtilityBins(bktTrough, { variant: 'hollowBucket', seed: seed + 79, weathering });
      if (b2 && b2.root) { b2.root.scale.setScalar(0.84); b2.root.position.set(0, 0, 0); b2.root.userData.name = '槽内备用桶'; }
      if (tier <= 1) {
        // 完好/轻旧：稳立于 4 号龙头正下方水槽底板上接水
        bktTrough.position.set(0.03, BASIN_FLOOR_Y + 0.004, FAUCET_ZS[3]);
        bktTrough.rotation.y = -0.45;
      } else if (tier === 2) {
        // 重度旧化：在槽内歪斜移位
        bktTrough.position.set(0.06, BASIN_FLOOR_Y + 0.004, FAUCET_ZS[3] - 0.10);
        bktTrough.rotation.set(0.12, -0.85, 0.18);
      } else {
        // 废土态：倒卧在槽底
        bktTrough.position.set(0.05, BASIN_FLOOR_Y + 0.125, FAUCET_ZS[3] - 0.16);
        bktTrough.rotation.set(0.22, -0.60, 1.52);
      }
    }

    // 8b) 复用 cleaningTools（挂式网兜昭和柠檬肥皂 ×2 + 木柄棉线拖把 + 池沿木柄毛刷与抹布，完整 4 态）
    if (typeof HKP.buildCleaningTools === 'function') {
      const isWasteClean = weathering >= 0.5;
      // [Class 93] 1 号龙头挂式网兜肥皂：挂环精确套在水平水龙头颈管 (x=-0.095, y=1.16, z=FAUCET_ZS[0])，零悬空！
      const soap1 = group(accG, -0.095, 1.16, FAUCET_ZS[0], 'reused_soap_1');
      _wsReuseGuards.push(soap1);
      const s1 = HKP.buildCleaningTools(soap1, { variant: 'soapNet', seed: seed + 13, weathering });
      if (s1 && s1.root) s1.root.position.set(isWasteClean ? -0.022 : 0, isWasteClean ? -0.104 : -0.152, 0);
      soap1.rotation.z = tier >= 2 ? 0.06 : 0.03;

      // 3 号龙头网兜肥皂（完好/轻旧挂在龙头颈管，重旧/废土平稳滑落至前池沿压顶/槽底，零悬空零穿沿）
      const soap2 = group(accG, 0, 0, 0, 'reused_soap_2');
      _wsReuseGuards.push(soap2);
      const s2 = HKP.buildCleaningTools(soap2, { variant: 'soapNet', seed: seed + 29, weathering });
      if (tier <= 1) {
        if (s2 && s2.root) s2.root.position.set(0, -0.152, 0);
        soap2.position.set(-0.095, 1.16, FAUCET_ZS[2]);
      } else if (tier === 2) {
        if (s2 && s2.root) s2.root.position.set(0, 0, 0);
        soap2.position.set(0.38, RIM_TOP_Y + 0.033, FAUCET_ZS[2] + 0.18);
        soap2.rotation.set(0, 0.35, 0);
      } else {
        if (s2 && s2.root) s2.root.position.set(0, 0, 0);
        soap2.position.set(0.08, BASIN_FLOOR_Y + 0.006, FAUCET_ZS[2] + 0.08);
        soap2.rotation.set(0, 0.85, 0);
      }

      // [Class 93] 校园木柄棉线拖把：weathering>=0.5 时资产本体已平躺地面，严禁再叠加 rotation.x 导致木柄半截插地！
      const mopSlot = group(accG, 0, 0, 0, 'reused_mop');
      _wsReuseGuards.push(mopSlot);
      const mRes = HKP.buildCleaningTools(mopSlot, { variant: 'woodenMop', seed: seed + 67, weathering });
      if (mRes && mRes.root) mRes.root.position.set(0, 0, 0);
      if (isWasteClean) {
        mopSlot.position.set(0.56, 0.004, -1.92);
        mopSlot.rotation.set(0, 0.32, 0);
      } else if (tier === 0) {
        mopSlot.position.set(0.18, 0, -1.78); mopSlot.rotation.set(0.190, 0.0, 0.0);
      } else {
        mopSlot.position.set(0.22, 0, -1.82); mopSlot.rotation.set(0.222, 0.0, 0.0);
      }

      // 木柄毛刷与软折抹布（沿前池沿压顶顶面 y=RIM_TOP_Y+0.032 顺向摆放，废土态跌落槽底）
      const brushSlot = group(accG, 0, 0, 0, 'reused_brush');
      _wsReuseGuards.push(brushSlot);
      const brRes = HKP.buildCleaningTools(brushSlot, { variant: 'scrubBrush', seed: seed + 83, weathering });
      if (brRes && brRes.root) brRes.root.position.set(0, 0, 0);
      if (tier <= 2) {
        brushSlot.position.set(0.38, RIM_TOP_Y + 0.033, -0.02 + tier * 0.05);
        brushSlot.rotation.y = Math.PI * 0.5 + tier * 0.06;
      } else {
        brushSlot.position.set(0.10, BASIN_FLOOR_Y + 0.004, -0.18);
        brushSlot.rotation.set(0, 0.85, 0);
      }
    }

    HKP.bindColliders(root, colliders);

    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Reused cleaning/bucket sub-assets keep their own part structure and colliders.
    _wsReuseGuards.forEach((g) => { if (g) g.userData.noBatch = true; });
    // Closure-animated nodes: faucet handwheels / stream+droplet pools (in the noBatch
    // faucetFx group) / wet-film plane / T2 rattle gutter / total valve.
    const _washDyn = [waterPlane, valveG].concat(handlePivots, faucetGroups);
    if (t2GutterPivot) _washDyn.push(t2GutterPivot);
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = _washDyn;

    return HKP.finalizeProp(root, {
      legs: legsG, trough: troughG, backsplash: backsplashG, plumbing: plumbingG,
      faucets: faucetsG, canopyFrame: canopyFrameG, canopyRoof: canopyRoofG, accessories: accG,
    }, 'school_campus/schoolWashbasin', seed, weathering);
  }
  HKP.registerPack({
  "id": "composite_assemblies",
  "label": "🧩 大型复合场景资产组",
  "description": "多组件拼装的场景级组合设施（均声明 uses 依赖清单与主场景坐标）",
  "defaultEnabled": true,
  "items": [
    {
      "id": "cellarBarrelStack",
      "fnName": "buildCellarBarrelStack",
      "label": "地下室酒窖储物组合",
      "mountType": "ground",
      "variants": [
        "coffeeCellar"
      ],
      "parts": [
        "pallet",
        "barrels",
        "sacks",
        "crates",
        "details",
        "water"
      ]
    },
    {
      "id": "schoolWashbasin",
      "fnName": "buildSchoolWashbasin",
      "label": "4 龙头瓷砖户外洗手池（复合设施组）",
      "mountType": "ground",
      "variants": [
        "concreteTrough"
      ],
      "parts": [
        "legs",
        "trough",
        "backsplash",
        "plumbing",
        "faucets",
        "canopyFrame",
        "canopyRoof",
        "accessories"
      ]
    }
  ]
}, {
    buildCellarBarrelStack, buildSchoolWashbasin
  });
})();
