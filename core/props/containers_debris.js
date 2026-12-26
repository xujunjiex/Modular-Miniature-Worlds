// ============================================================================
// core/props/containers_debris.js — 【公共资产包】容器与生活杂物包 (v2.0)
// 包含：bottlesAndCans（5款）/ cratesAndBoxes（7款）/ utilityBins（6款）/ debrisScatter（7款）
// 规范：箱桶 L2 四级 / 瓶罐杂物 L1 二级 · 0 随机值 · 0 PointLight · 精确挂载
// ============================================================================
(function registerContainersDebrisPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;


  // ==================== 电子/电气交互辅助（已提升至 core/shared_props.js，此处保留回退） ====================
  if (!HKP.createSparkFx) HKP.createSparkFx = function createSparkFx(parent, x, y, z) {
    const g = new T.Group();
    g.name = 'fx_sparks';
    g.position.set(x, y, z);
    g.visible = false;
    parent.add(g);
    const mat = new T.MeshBasicMaterial({ color: 0xffe478, transparent: true, opacity: 1 });
    const shards = [];
    for (let i = 0; i < 8; i++) {
      const m = new T.Mesh(new T.BoxGeometry(0.006, 0.006, 0.022), mat);
      g.add(m);
      shards.push({ m, vx: 0, vy: 0, vz: 0 });
    }
    let life = 0, maxLife = 0.36;
    return {
      group: g,
      burst(power = 1.0, colHex = 0xffe478) {
        mat.color.setHex(colHex);
        life = maxLife;
        g.visible = true;
        shards.forEach((s, i) => {
          const a = (i / shards.length) * Math.PI * 2 + Math.random() * 0.5;
          const spd = (0.35 + Math.random() * 0.65) * power;
          s.vx = Math.cos(a) * spd;
          s.vy = (0.25 + Math.random() * 0.85) * power;
          s.vz = (Math.sin(a) * 0.6 + 0.35) * spd;
          s.m.position.set(0, 0, 0);
          s.m.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
        });
      },
      update(dt) {
        if (life <= 0) return;
        life -= dt;
        if (life <= 0) { g.visible = false; return; }
        const k = life / maxLife;
        mat.opacity = Math.min(1, k * 1.4);
        for (const s of shards) {
          s.vy -= 2.4 * dt;
          s.m.position.x += s.vx * dt;
          s.m.position.y += s.vy * dt;
          s.m.position.z += s.vz * dt;
          s.m.scale.setScalar(0.4 + k * 0.8);
        }
      }
    };
  };

  if (!HKP.attachElectronicFX) HKP.attachElectronicFX = function attachElectronicFX(root, spec) {
    const api = {
      id: spec.id || 'electronic',
      label: spec.label || '电子交互',
      clickCount: 0,
      state: spec.initialState || 'idle',
      statusText: spec.initialStatus || '待机（点击触发交互）',
      audioHint: spec.initialAudio || 'none',
      trigger() {
        this.clickCount++;
        if (typeof spec.onTrigger === 'function') spec.onTrigger(this);
        return { state: this.state, statusText: this.statusText, audioHint: this.audioHint, clickCount: this.clickCount };
      },
      reset() {
        this.clickCount = 0;
        this.state = spec.initialState || 'idle';
        this.statusText = spec.initialStatus || '待机（点击触发交互）';
        this.audioHint = spec.initialAudio || 'none';
        if (typeof spec.onReset === 'function') spec.onReset(this);
      },
      update(dt) {
        if (typeof spec.onUpdate === 'function') spec.onUpdate(dt, this);
      }
    };
    root.userData.electronicInteract = api;
    const prevUpdate = root.userData.update;
    root.userData.update = (dt) => {
      if (prevUpdate) prevUpdate(dt);
      api.update(dt);
    };
    return api;
  };

  // ==================== 1. 瓶罐类（bottlesAndCans · 5款 · L1 二级 · surface） ====================
  function buildBottlesAndCans(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isDirty = weathering >= 0.5;
    const effW = isDirty ? 0.88 : 0.12;
    const variant = opts.variant || 'cluster';
    if ((variant === 'milkBottle' || variant === 'wholeMilk' || variant === 'lowFatMilk' || variant === 'coffeeMilk' || variant === 'emptyBottle') && typeof HKP.buildMilkBottle === 'function') {
      return HKP.buildMilkBottle(parent, opts);
    }

    const root = HKP.createPropRoot(parent, opts, `prop_bottles_${variant}`);
    const bAG = group(root, 0, 0, 0, 'bc_bottleA');
    const bBG = group(root, 0, 0, 0, 'bc_bottleB');
    const sodaG = group(root, 0, 0, 0, 'bc_sodaCan');
    const coffeeG = group(root, 0, 0, 0, 'bc_coffeeCan');

    const glassGreen = HKP.makeWeatheredMat(0x3a6a42, { seed: 901, weathering: effW, style: 'glass', noSnow: true });
    const glassBlue = HKP.makeWeatheredMat(0x3c708a, { seed: 902, weathering: effW, style: 'glass', noSnow: true });
    const ramuneGlass = HKP.makeWeatheredMat(0x7ac4b8, { seed: 903, weathering: effW * 0.5, style: 'glass', transparent: true, opacity: 0.72, noSnow: true });
    const alumMat = HKP.makeWeatheredMat(0xc8ced4, { seed: 904, weathering: effW, style: 'metal', noSnow: true });
    const capMat = HKP.makeWeatheredMat(0x2e3236, { seed: 905, weathering: effW, style: 'plastic', noSnow: true });

    const sakeLabel = HKP.makePrintMat(`lbl_sake_${isDirty ? 1 : 0}`, 128, 128, (g, w, h) => {
      g.fillStyle = isDirty ? '#bfb496' : '#f2ead4'; g.fillRect(0, 0, w, h);
      g.strokeStyle = '#9c3226'; g.lineWidth = 5; g.strokeRect(8, 8, w - 16, h - 16);
      g.fillStyle = '#24201c'; g.font = 'bold 34px serif'; g.textAlign = 'center';
      g.fillText('光坂', 64, 56); g.fillText('清酒', 64, 98);
    }, { noSnow: true });
    const sodaLabel = HKP.makePrintMat(`lbl_soda_${isDirty ? 1 : 0}`, 128, 128, (g, w, h) => {
      g.fillStyle = isDirty ? '#a84434' : '#d84432'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#f4efe2'; g.fillRect(0, 44, w, 40);
      g.fillStyle = '#c83424'; g.font = 'bold 22px sans-serif'; g.textAlign = 'center'; g.fillText('SODA', 64, 72);
    }, { noSnow: true });
    const coffeeLabel = HKP.makePrintMat(`lbl_coffee_${isDirty ? 1 : 0}`, 128, 96, (g, w, h) => {
      g.fillStyle = isDirty ? '#4a3222' : '#5e3c24'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#e6d8b8'; g.fillRect(0, 26, w, 44);
      g.fillStyle = '#3a2416'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center'; g.fillText('COFFEE', 64, 54);
    }, { noSnow: true });

    const addSakeBottle = (target, x, z, gMat, hScale = 1.0) => {
      const bg = group(target, x, 0, z);
      const pts = [
        new T.Vector2(0.0, 0), new T.Vector2(0.042, 0), new T.Vector2(0.042, 0.16 * hScale),
        new T.Vector2(0.016, 0.22 * hScale), new T.Vector2(0.015, 0.285 * hScale), new T.Vector2(0.018, 0.295 * hScale), new T.Vector2(0.0, 0.295 * hScale)
      ];
      mesh(new T.LatheGeometry(pts, 14), gMat, bg, true, true);
      cylinder(bg, capMat, [0, 0.29 * hScale, 0], [0, 0.308 * hScale, 0], 0.017, 10);
      const lbl = mesh(new T.CylinderGeometry(0.043, 0.043, 0.095 * hScale, 14, 1, true), sakeLabel, bg, false, true);
      lbl.position.y = 0.09 * hScale;
    };

    const addCan = (target, x, z, H, R, lblMat) => {
      const cg = group(target, x, 0, z);
      cylinder(cg, alumMat, [0, 0, 0], [0, H, 0], R, 14);
      const wrap = mesh(new T.CylinderGeometry(R + 0.0008, R + 0.0008, H * 0.84, 14, 1, true), lblMat, cg, false, true);
      wrap.position.y = H * 0.5;
      // 顶部易拉环微细节
      box(cg, alumMat, 0.006, H + 0.002, 0, 0.018, 0.003, 0.010, false);
    };

    const addRamune = (target, x, z) => {
      const rg = group(target, x, 0, z);
      // 标志性束腰波子汽水玻璃瓶 + 内部弹珠
      const pts = [
        new T.Vector2(0, 0), new T.Vector2(0.030, 0), new T.Vector2(0.030, 0.115),
        new T.Vector2(0.017, 0.145), new T.Vector2(0.022, 0.165), new T.Vector2(0.015, 0.195), new T.Vector2(0.018, 0.205), new T.Vector2(0, 0.205)
      ];
      mesh(new T.LatheGeometry(pts, 14), ramuneGlass, rg, true, true);
      ellipsoid(rg, alumMat, 0, 0.155, 0, 0.010, 0.010, 0.010); // 瓶内玻璃弹珠
      cylinder(rg, glassBlue, [0, 0.20, 0], [0, 0.214, 0], 0.018, 10);
    };

    // 合并为单一附属杂物组（含清酒瓶 + 波子汽水瓶 + 汽水罐 + 咖啡罐，按 seed 微调自然摆位与朝向，0 穿模，各件独立成组可附着/单独拾取）
    const rn = HKP.makeRng(seed * 29 + 11);
    const jx = (r) => (rn() - 0.5) * r;
    const pSake   = [-0.085 + jx(0.016), -0.045 + jx(0.016)];
    const pRamune = [-0.010 + jx(0.016),  0.058 + jx(0.016)];
    const pSoda   = [ 0.088 + jx(0.016), -0.028 + jx(0.016)];
    const pCoffee = [ 0.082 + jx(0.016),  0.068 + jx(0.016)];

    if (variant === 'glassBottle' || variant === 'beerBottle' || variant === 'sakeBottle') {
      addSakeBottle(bAG, 0, 0, glassGreen, 1.0);
      bAG.children[0].rotation.y = rn() * TAU;
      root.userData.colliders = [HKP.colliderCylinder('sake_bottle', [0, 0, 0], [0, 0.310, 0], 0.044)];
    } else if (variant === 'ramuneBottle') {
      addRamune(bBG, 0, 0);
      bBG.children[0].rotation.y = rn() * TAU;
      root.userData.colliders = [HKP.colliderCylinder('ramune_bottle', [0, 0, 0], [0, 0.215, 0], 0.032)];
    } else if (variant === 'sodaCan') {
      addCan(sodaG, 0, 0, 0.122, 0.033, sodaLabel);
      sodaG.children[0].rotation.y = rn() * TAU;
      root.userData.colliders = [HKP.colliderCylinder('soda_can', [0, 0, 0], [0, 0.124, 0], 0.034)];
    } else if (variant === 'coffeeCan') {
      addCan(coffeeG, 0, 0, 0.104, 0.028, coffeeLabel);
      coffeeG.children[0].rotation.y = rn() * TAU;
      root.userData.colliders = [HKP.colliderCylinder('coffee_can', [0, 0, 0], [0, 0.106, 0], 0.030)];
    } else {
      addSakeBottle(bAG, pSake[0], pSake[1], glassGreen, 1.0);
      bAG.children[0].rotation.y = rn() * TAU;
      addRamune(bBG, pRamune[0], pRamune[1]);
      bBG.children[0].rotation.y = rn() * TAU;
      addCan(sodaG, pSoda[0], pSoda[1], 0.122, 0.033, sodaLabel);
      sodaG.children[0].rotation.y = rn() * TAU;
      addCan(coffeeG, pCoffee[0], pCoffee[1], 0.104, 0.028, coffeeLabel);
      coffeeG.children[0].rotation.y = rn() * TAU;

      // 显式精雕碰撞（v3.2）：4 件独立小型圆柱体贴合各自酒瓶/易拉罐真实尺寸（高度低不挡走路）
      root.userData.colliders = [
        HKP.colliderCylinder('sake_bottle',   [pSake[0],   0, pSake[1]],   [pSake[0],   0.310, pSake[1]],   0.044),
        HKP.colliderCylinder('ramune_bottle', [pRamune[0], 0, pRamune[1]], [pRamune[0], 0.215, pRamune[1]], 0.032),
        HKP.colliderCylinder('soda_can',      [pSoda[0],   0, pSoda[1]],   [pSoda[0],   0.124, pSoda[1]],   0.034),
        HKP.colliderCylinder('coffee_can',    [pCoffee[0], 0, pCoffee[1]], [pCoffee[0], 0.106, pCoffee[1]], 0.030),
      ];
    }

    // 若选中单瓶/单罐变体，则隐藏其余件并将该单件归中展示，同时收敛为单件碰撞体
    const singleMap = {
      sakeBottle: { g: bAG, p: pSake, colIdx: 0 },
      ramuneBottle: { g: bBG, p: pRamune, colIdx: 1 },
      sodaCan: { g: sodaG, p: pSoda, colIdx: 2 },
      coffeeCan: { g: coffeeG, p: pCoffee, colIdx: 3 },
    };
    if (singleMap[variant]) {
      const target = singleMap[variant];
      [bAG, bBG, sodaG, coffeeG].forEach(g => { if (g !== target.g) g.visible = false; });
      target.g.position.set(-target.p[0], 0, -target.p[1]);
      const col = root.userData.colliders[target.colIdx];
      if (col && col.a && col.b) {
        col.a[0] = 0; col.a[2] = 0; col.b[0] = 0; col.b[2] = 0;
        root.userData.colliders = [col];
      }
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { sakeBottle: bAG, ramuneBottle: bBG, sodaCan: sodaG, coffeeCan: coffeeG }, 'atomic_food_drink/bottlesAndCans', seed, weathering);
  }
  if (typeof HKP.buildBottlesAndCans !== 'function') HKP.buildBottlesAndCans = buildBottlesAndCans;

  // ==================== 2. 箱筐与储液桶（cratesAndBoxes · 7款 · L2 四级） ====================
  function buildCratesAndBoxes(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'woodCrate'; // woodCrate | beerCrate | cardboardBox | oakBarrel | produceCrate | jerryCan | milkBox
    const wQ = HKP.quantizeWeathering(weathering);
    const rn = HKP.makeRng(seed * 73 + variant.length * 19);

    const root = HKP.createPropRoot(parent, opts, `prop_crate_${variant}`);
    root.userData.__hkAllowGuardedFlatten = true;
    const frameG = group(root, 0, 0, 0, 'cb_frame');
    const bodyG = group(root, 0, 0, 0, 'cb_body');
    const lidG = group(root, 0, 0, 0, 'cb_lid');
    const contentsG = group(root, 0, 0, 0, 'cb_contents');

    const woodMat = HKP.makeWeatheredMat(0x9a7242, { seed: 911, weathering, style: 'wood' });
    const woodDark = HKP.makeWeatheredMat(0x6e4e2e, { seed: 912, weathering, style: 'wood' });
    const redPlas = HKP.makeWeatheredMat(0xc43c2c, { seed: 913, weathering, style: 'plastic', noSnow: true });
    const greenPlas = HKP.makeWeatheredMat(0x367252, { seed: 914, weathering, style: 'plastic', noSnow: true });
    const ironMat = HKP.makeWeatheredMat(0x3a3e44, { seed: 915, weathering, style: 'metal' });
    const cardMat = HKP.makeWeatheredMat(0xb69464, { seed: 916, weathering, style: 'cardboard' });
    const tapeMat = HKP.makeWeatheredMat(0xd4be8e, { seed: 917, weathering, style: 'plastic' });

    // 共享小瓶构造器（啤酒大瓶 / 昭和玻璃牛奶瓶 / 罐头）
    const addShowaBeerBottle = (target, x, y, z, isGreen) => {
      const bMat = HKP.makeWeatheredMat(isGreen ? 0x265436 : 0x5c3418, { seed: 960 + (isGreen ? 1 : 0), weathering: weathering * 0.4, style: 'glass', transparent: true, opacity: 0.84, noSnow: true });
      const lblMat = HKP.makeWeatheredMat(0xe8d084, { seed: 962, weathering: weathering * 0.4, style: 'paper', noSnow: true });
      const capMat = HKP.makeWeatheredMat(0xd4a438, { seed: 963, weathering: weathering * 0.4, style: 'metal', noSnow: true });
      const bg = group(target, x, y, z);
      cylinder(bg, bMat, [0, 0, 0], [0, 0.165, 0], 0.036, 12);
      const sh = mesh(new T.CylinderGeometry(0.014, 0.036, 0.055, 12), bMat, bg, true, true);
      sh.position.y = 0.192;
      cylinder(bg, bMat, [0, 0.218, 0], [0, 0.278, 0], 0.013, 10);
      cylinder(bg, capMat, [0, 0.276, 0], [0, 0.288, 0], 0.0155, 10); // 皇冠金属瓶盖
      cylinder(bg, lblMat, [0, 0.055, 0], [0, 0.135, 0], 0.0372, 12); // 昭和金黄啤酒贴标
      return bg;
    };

    const addShowaMilkBottle = (target, x, y, z, capColorHex) => {
      const clearGlass = HKP.makeWeatheredMat(0xd8e8ec, { seed: 965, weathering: weathering * 0.3, style: 'glass', transparent: true, opacity: 0.42, noSnow: true });
      const milkWhite = HKP.makeWeatheredMat(0xf4f0e4, { seed: 966, weathering: 0.05, style: 'plastic', noSnow: true });
      const capMat = HKP.makeWeatheredMat(capColorHex, { seed: 967, weathering: weathering * 0.3, style: 'paper', noSnow: true });
      const mg = group(target, x, y, z);
      // 内部乳白牛奶液柱
      cylinder(mg, milkWhite, [0, 0.008, 0], [0, 0.105, 0], 0.025, 12);
      // 外部透明玻璃瓶身 + 经典收颈 + 宽口沿
      cylinder(mg, clearGlass, [0, 0, 0], [0, 0.095, 0], 0.0285, 14);
      const sh = mesh(new T.CylinderGeometry(0.016, 0.0285, 0.038, 14), clearGlass, mg, false, true);
      sh.position.y = 0.114;
      cylinder(mg, clearGlass, [0, 0.132, 0], [0, 0.152, 0], 0.0165, 12);
      // 经典昭和纸封盖 + 蓝/红瓶腰环
      cylinder(mg, capMat, [0, 0.148, 0], [0, 0.160, 0], 0.0185, 12);
      cylinder(mg, capMat, [0, 0.042, 0], [0, 0.068, 0], 0.0292, 14);
      return mg;
    };

    const cbCols = [];
    if (variant === 'woodCrate') {
      const W = 0.56, H = 0.36, D = 0.40;
      cbCols.push(...HKP.colliderHollowBox('wood_crate', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: 0.026, bottomT: 0.026 }));
      for (const cx of [-W * 0.46, W * 0.46]) for (const cz of [-D * 0.45, D * 0.45]) box(frameG, woodDark, cx, H * 0.5, cz, 0.042, H, 0.042, true);
      box(bodyG, woodMat, 0, 0.014, 0, W - 0.02, 0.024, D - 0.02, true);
      for (const sy of [0.07, 0.18, 0.29]) {
        box(bodyG, woodMat, 0, sy, D * 0.48, W, 0.078, 0.018, true);
        box(bodyG, woodMat, 0, sy, -D * 0.48, W, 0.078, 0.018, true);
        box(bodyG, woodMat, -W * 0.48, sy, 0, 0.018, 0.078, D, true);
        box(bodyG, woodMat, W * 0.48, sy, 0, 0.018, 0.078, D, true);
      }
      // 程序化装箱货物（parts.contents，支持 fillRate 控制，默认由 seed 填充玻璃瓶与昭和罐头/纸盒，绝非空壳！）
      const fillRate = opts.fillRate != null ? opts.fillRate : 0.85;
      if (fillRate > 0.05) {
        const floorY = 0.026;
        // 瓦楞纸垫底
        box(contentsG, cardMat, 0, floorY + 0.005, 0, W - 0.09, 0.010, D - 0.09, false);
        const canColors = [0xc43c2c, 0x2e6a8c, 0xd8a638, 0x3c764e];
        const slots = [
          [-0.14, -0.08], [0.0, -0.08], [0.14, -0.08],
          [-0.14,  0.08], [0.0,  0.08], [0.14,  0.08],
        ];
        slots.forEach(([sx, sz], idx) => {
          if (rn() > fillRate) return;
          if (idx % 2 === 0) {
            // 昭和酱油/啤酒玻璃瓶（附带独立圆柱碰撞！）
            const bx = sx + (rn() - 0.5) * 0.02, bz = sz + (rn() - 0.5) * 0.02;
            const b = addShowaBeerBottle(contentsG, bx, floorY + 0.010, bz, rn() > 0.5);
            b.rotation.y = rn() * TAU;
            // Node-free root-space collider: the bottle can merge with the other contents
            // instead of holding its own guard context (root transform still carries it).
            cbCols.push(HKP.colliderCylinder(`wood_bottle_${idx}`, [b.position.x, b.position.y, b.position.z], [b.position.x, b.position.y + 0.288, b.position.z], 0.038));
          } else {
            // 叠放罐头或小纸盒（附带独立圆柱碰撞！）
            const cMat = HKP.makeWeatheredMat(canColors[idx % canColors.length], { seed: 970 + idx, weathering: weathering * 0.4, style: 'metal', noSnow: true });
            const cTop = HKP.makeWeatheredMat(0xbcc2c8, { seed: 975, weathering: weathering * 0.4, style: 'metal', noSnow: true });
            const cx = sx + (rn() - 0.5) * 0.02, cz = sz + (rn() - 0.5) * 0.02;
            cylinder(contentsG, cMat, [cx, floorY + 0.010, cz], [cx, floorY + 0.135, cz], 0.046, 12);
            cylinder(contentsG, cTop, [cx, floorY + 0.135, cz], [cx, floorY + 0.140, cz], 0.044, 12);
            let topY = floorY + 0.140;
            if (rn() < 0.7) {
              cylinder(contentsG, cMat, [cx, floorY + 0.140, cz], [cx, floorY + 0.255, cz], 0.044, 12);
              cylinder(contentsG, cTop, [cx, floorY + 0.255, cz], [cx, floorY + 0.260, cz], 0.042, 12);
              topY = floorY + 0.260;
            }
            cbCols.push(HKP.colliderCylinder(`wood_can_${idx}`, [cx, floorY + 0.010, cz], [cx, topY, cz], 0.047));
          }
        });
      }

    } else if (variant === 'beerCrate') {
      const W = 0.44, H = 0.30, D = 0.32;
      cbCols.push(...HKP.colliderHollowBox('beer_crate', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: 0.022, bottomT: 0.024 }));
      box(bodyG, redPlas, 0, 0.012, 0, W, 0.022, D, true);
      for (const cx of [-W * 0.47, W * 0.47]) for (const cz of [-D * 0.46, D * 0.46]) box(frameG, redPlas, cx, H * 0.5, cz, 0.028, H, 0.028, true);
      for (const sy of [0.05, H - 0.022]) {
        box(frameG, redPlas, 0, sy, D * 0.47, W, 0.044, 0.020, true);
        box(frameG, redPlas, 0, sy, -D * 0.47, W, 0.044, 0.020, true);
        box(frameG, redPlas, -W * 0.47, sy, 0, 0.020, 0.044, D, true);
        box(frameG, redPlas, W * 0.47, sy, 0, 0.020, 0.044, D, true);
      }
      // 内部 6 格分隔十字板（补齐真实薄壁 hollow_wall 碰撞，彻底修复图 1！）
      for (const gx of [-0.072, 0.072]) {
        box(bodyG, redPlas, gx, H * 0.45, 0, 0.010, H * 0.72, D - 0.04, false);
        cbCols.push({ id: gx < 0 ? 'divider_x_l' : 'divider_x_r', kind: 'hollow_wall', shape: 'obb', box: [gx - 0.008, gx + 0.008, 0.024, H * 0.81, -(D - 0.04) * 0.5, (D - 0.04) * 0.5] });
      }
      box(bodyG, redPlas, 0, H * 0.45, 0, W - 0.04, H * 0.72, 0.010, false);
      cbCols.push({ id: 'divider_z', kind: 'hollow_wall', shape: 'obb', box: [-(W - 0.04) * 0.5, (W - 0.04) * 0.5, 0.024, H * 0.81, -0.008, 0.008] });

      // 按 seed 在 6 个格子里程序化生成 4~6 瓶昭和大瓶装啤酒（每瓶绑定独立圆柱碰撞体，跟随倾斜！）
      const fillRate = opts.fillRate != null ? opts.fillRate : 0.85;
      const cellXs = [-0.142, 0.0, 0.142];
      const cellZs = [-0.076, 0.076];
      let placed = 0;
      const cells = [];
      for (const cx of cellXs) for (const cz of cellZs) cells.push([cx, cz]);
      cells.forEach(([cx, cz], idx) => {
        const mustPlace = (placed < 3 && idx >= cells.length - (3 - placed));
        if (fillRate > 0.05 && (mustPlace || rn() < fillRate)) {
          placed++;
          const isGreen = rn() > 0.65;
          const b = addShowaBeerBottle(contentsG, cx + (rn() - 0.5) * 0.014, 0.023, cz + (rn() - 0.5) * 0.014, isGreen);
          b.rotation.y = rn() * TAU;
          b.rotation.z = (rn() - 0.5) * 0.06;
          cbCols.push(HKP.colliderCylinder(`beer_bottle_${idx}`, [b.position.x, b.position.y, b.position.z], [b.position.x, b.position.y + 0.288, b.position.z], 0.038));
        }
      });

    } else if (variant === 'cardboardBox') {
      // 真中空 5 面瓦楞纸箱 + 4 片独立可翻转顶盖折耳（支持 setOpen(t) 从封箱展开为敞口空箱！）
      const W = 0.48, H = 0.34, D = 0.38, wt = 0.010;
      box(bodyG, cardMat, 0, wt * 0.5, 0, W, wt, D, true);
      box(bodyG, cardMat, 0, H * 0.5,  D * 0.5 - wt * 0.5, W, H, wt, true);
      box(bodyG, cardMat, 0, H * 0.5, -D * 0.5 + wt * 0.5, W, H, wt, true);
      box(bodyG, cardMat, -W * 0.5 + wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      box(bodyG, cardMat,  W * 0.5 - wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      // 4 片独立铰接顶盖折耳
      const flapF = group(lidG, 0, H,  D * 0.5 - wt * 0.5, 'cb_flapF');
      box(flapF, cardMat, 0, 0.004, -D * 0.245, W - 0.008, 0.008, D * 0.49, true);
      const flapB = group(lidG, 0, H, -D * 0.5 + wt * 0.5, 'cb_flapB');
      box(flapB, cardMat, 0, 0.004,  D * 0.245, W - 0.008, 0.008, D * 0.49, true);
      const flapL = group(lidG, -W * 0.5 + wt * 0.5, H - 0.004, 0, 'cb_flapL');
      box(flapL, cardMat,  W * 0.20, 0, 0, W * 0.40, 0.007, D - 0.024, true);
      const flapR = group(lidG,  W * 0.5 - wt * 0.5, H - 0.004, 0, 'cb_flapR');
      box(flapR, cardMat, -W * 0.20, 0, 0, W * 0.40, 0.007, D - 0.024, true);
      const tapeStrip = box(lidG, tapeMat, 0, H + 0.010, 0, W + 0.004, 0.004, 0.056, false);
      root.userData.__hkDynamicParts = [tapeStrip];
      const setBoxFlaps = (t = 0) => {
        const cl = Math.max(0, Math.min(1, t));
        // 真实纸箱 2 段顺序掀盖（彻底修复图 2 内外折耳互穿！）：
        // 0~0.55 先掀开前后两片外折耳（>90° 彻底让开空间），0.45~1.0 再掀开左右两片内折耳！
        const outerK = Math.min(1, cl / 0.55);
        const outerE = outerK * outerK * (3 - 2 * outerK);
        const innerK = Math.max(0, Math.min(1, (cl - 0.45) / 0.55));
        const innerE = innerK * innerK * (3 - 2 * innerK);
        flapF.rotation.x =  outerE * 2.15;
        flapB.rotation.x = -outerE * 2.15;
        flapL.rotation.z =  innerE * 1.95;
        flapR.rotation.z = -innerE * 1.95;
        tapeStrip.visible = cl < 0.04;
      };
      const itBoxFlaps = { id: 'flaps', label: '四片顶盖折耳', type: 'hinge', node: lidG, value: 0, setValue(v) { this.value = v; setBoxFlaps(v); } };
      root.userData.interactables = [itBoxFlaps];
      root.userData.setOpen = (t = 0) => itBoxFlaps.setValue(t);
      itBoxFlaps.setValue(opts.openAmount ?? 0);
      const lblMat = HKP.makePrintMat(`box_ship_${wQ}`, 128, 96, (g, w, h) => {
        g.fillStyle = '#e8e0cc'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#222'; g.lineWidth = 3; g.strokeRect(4, 4, w - 8, h - 8);
        g.fillStyle = '#c43628'; g.font = 'bold 18px sans-serif'; g.fillText('ワレモノ注意', 10, 30);
        g.fillStyle = '#222'; g.fillRect(12, 46, 104, 4); g.fillRect(12, 58, 72, 4); g.fillRect(12, 70, 90, 12);
      }, { noSnow: true });
      lblMat.polygonOffset = true; lblMat.polygonOffsetFactor = -1;
      const lp = mesh(new T.PlaneGeometry(0.18, 0.13), lblMat, bodyG, false, true);
      lp.position.set(0.08, H * 0.56, D * 0.5 + 0.005);
      // 真中空 5 面纸箱 + 4 片随铰链节点旋转的翻盖薄板 OBB！
      cbCols.push(...HKP.colliderHollowBox('cardboard', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: 0.016, bottomT: 0.016 }));
      cbCols.push(
        { id: 'flap_f', kind: 'door', shape: 'obb', node: flapF, box: [-(W - 0.008) * 0.5, (W - 0.008) * 0.5, -0.004, 0.012, -D * 0.49, 0], linkedInteractable: 'flaps' },
        { id: 'flap_b', kind: 'door', shape: 'obb', node: flapB, box: [-(W - 0.008) * 0.5, (W - 0.008) * 0.5, -0.004, 0.012, 0, D * 0.49], linkedInteractable: 'flaps' },
        { id: 'flap_l', kind: 'door', shape: 'obb', node: flapL, box: [0, W * 0.40, -0.006, 0.006, -(D - 0.024) * 0.5, (D - 0.024) * 0.5], linkedInteractable: 'flaps' },
        { id: 'flap_r', kind: 'door', shape: 'obb', node: flapR, box: [-W * 0.40, 0, -0.006, 0.006, -(D - 0.024) * 0.5, (D - 0.024) * 0.5], linkedInteractable: 'flaps' }
      );

    } else if (variant === 'oakBarrel') {
      const pts = [new T.Vector2(0, -0.42)];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10, y = (t - 0.5) * 0.84;
        const r = 0.24 + Math.sin(t * Math.PI) * 0.065;
        pts.push(new T.Vector2(r, y));
      }
      pts.push(new T.Vector2(0, 0.42));
      const bGeo = new T.LatheGeometry(pts, 20); bGeo.rotateZ(Math.PI * 0.5);
      const bMesh = mesh(bGeo, woodDark, bodyG, true, true); bMesh.position.y = 0.36;
      for (const hx of [-0.32, -0.14, 0.14, 0.32]) {
        const hr = 0.24 + Math.sin(((hx + 0.42) / 0.84) * Math.PI) * 0.066;
        const hoop = torus(frameG, ironMat, hx, 0.36, 0, hr, 0.010, 22); hoop.rotation.y = Math.PI * 0.5;
      }
      for (const sx of [-0.24, 0.24]) rounded(frameG, woodMat, sx, 0.08, 0, 0.08, 0.16, 0.44, 0.008);
      cbCols.push(
        HKP.colliderCylinder('barrel_body', [-0.42, 0.36, 0], [0.42, 0.36, 0], 0.305),
        { id: 'cradle_l', kind: 'solid', shape: 'obb', box: [-0.28, -0.20, 0, 0.16, -0.22, 0.22] },
        { id: 'cradle_r', kind: 'solid', shape: 'obb', box: [ 0.20,  0.28, 0, 0.16, -0.22, 0.22] }
      );

    } else if (variant === 'produceCrate') {
      // 镂空绿色塑料蔬果周转筐 + 按 seed 程序化装填昭和橘子/圆白菜（parts.contents）
      const W = 0.52, H = 0.24, D = 0.36;
      root.userData.containerSpec = {
        kind: 'produceCrate',
        label: '公园蔬果筐',
        minX: -0.242, maxX: 0.242, minY: 0.022, maxY: 0.242, minZ: -0.162, maxZ: 0.162,
      };
      cbCols.push(...HKP.colliderHollowBox('produce_crate', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: 0.020, bottomT: 0.020 }));
      box(bodyG, greenPlas, 0, 0.012, 0, W, 0.018, D, true);
      for (const sy of [0.02, H]) {
        box(frameG, greenPlas, 0, sy, D * 0.48, W, 0.022, 0.018, true);
        box(frameG, greenPlas, 0, sy, -D * 0.48, W, 0.022, 0.018, true);
        box(frameG, greenPlas, -W * 0.48, sy, 0, 0.018, 0.022, D, true);
        box(frameG, greenPlas, W * 0.48, sy, 0, 0.018, 0.022, D, true);
      }
      for (let i = -5; i <= 5; i++) {
        box(bodyG, greenPlas, i * 0.046, H * 0.5, D * 0.48, 0.012, H, 0.010, false);
        box(bodyG, greenPlas, i * 0.046, H * 0.5, -D * 0.48, 0.012, H, 0.010, false);
      }
      for (let i = -3; i <= 3; i++) {
        box(bodyG, greenPlas, -W * 0.48, H * 0.5, i * 0.052, 0.010, H, 0.012, false);
        box(bodyG, greenPlas, W * 0.48, H * 0.5, i * 0.052, 0.010, H, 0.012, false);
      }
      const fillRate = opts.fillRate != null ? opts.fillRate : 0.85;
      const produceBodies = [];
      const produceLabels = { mikan: '蜜柑', apple: '苹果', cabbage: '卷心菜', daikon: '白萝卜' };
      if (fillRate > 0.05) {
        // 直接复用独立高精蔬果小组件 HKProps.buildProduceItems（卷心菜 / 蜜柑 / 富士苹果 / 白萝卜）
        const pKind = opts.produceType || ['mikan', 'cabbage', 'apple', 'daikon'][Math.abs(seed) % 4];
        const spawnProduce = (pv, px, py, pz, ry, sc) => {
          if (typeof HKP.buildProduceItems !== 'function') return null;
          const slot = new T.Group(); slot.position.set(px, py, pz); slot.rotation.y = ry;
          contentsG.add(slot);
          const rP = HKP.buildProduceItems(slot, { variant: pv, seed: seed + Math.round((px + pz) * 97), weathering: weathering * 0.4 });
          if (rP && rP.root) { rP.root.position.set(0, 0, 0); if (sc) rP.root.scale.setScalar(sc); }
          const fruitMesh = (rP && rP.root) || slot;
          const body = {
            id: `${pv}_${produceBodies.length}`,
            family: 'produceItems',
            variant: pv,
            label: produceLabels[pv] || '蔬果',
            mesh: fruitMesh,
            pivot: slot,
            root: fruitMesh,
            pos: slot.position.clone(),
            quat: slot.quaternion.clone(),
            vel: new T.Vector3(),
            yaw: ry || 0,
            held: false,
            shattered: false,
            canPickup: true,
          };
          fruitMesh.userData = fruitMesh.userData || {};
          fruitMesh.userData.physBody = body;
          slot.userData = slot.userData || {};
          slot.userData.physBody = body;
          produceBodies.push(body);
          return body;
        };
        if (pKind === 'cabbage') {
          let cIdx = 0;
          for (const [ox, oz, ry] of [[-0.13, -0.06, 0.4], [0.06, -0.05, 1.8], [-0.04, 0.07, 3.1], [0.14, 0.06, 4.5]]) {
            if (rn() > fillRate) continue;
            spawnProduce('cabbage', ox, 0.022, oz, ry, 0.96);
            cbCols.push(HKP.colliderSphere(`cabbage_${cIdx++}`, [ox, 0.095, oz], 0.084));
          }
        } else if (pKind === 'daikon') {
          let dIdx = 0;
          for (const [oz, oy, ry] of [[-0.08, 0.022, 0.06], [0.00, 0.022, -0.04], [0.08, 0.022, 0.08], [-0.04, 0.082, -0.05], [0.05, 0.082, 0.04]]) {
            if (rn() > fillRate) continue;
            spawnProduce('daikon', -0.02, oy, oz, ry, 0.92);
            cbCols.push(HKP.colliderCylinder(`daikon_${dIdx++}`, [-0.18, oy + 0.032, oz], [0.18, oy + 0.032, oz], 0.034));
          }
        } else if (pKind === 'apple') {
          let aIdx = 0;
          for (let ix = -2; ix <= 2; ix++) {
            for (let iz = -1; iz <= 1; iz++) {
              if (rn() > fillRate) continue;
              const ax = ix * 0.088 + (rn() - 0.5) * 0.01, az = iz * 0.092 + (rn() - 0.5) * 0.01;
              spawnProduce('apple', ax, 0.022, az, rn() * 6.28, 0.96);
              cbCols.push(HKP.colliderSphere(`apple_${aIdx++}`, [ax, 0.060, az], 0.040));
            }
          }
        } else {
          let mIdx = 0;
          for (let ix = -3; ix <= 3; ix++) {
            for (let iz = -2; iz <= 2; iz++) {
              if (rn() > fillRate) continue;
              const mx = ix * 0.065 + (rn() - 0.5) * 0.008, mz = iz * 0.064 + (rn() - 0.5) * 0.008;
              spawnProduce('mikan', mx, 0.022, mz, rn() * 6.28, 0.95);
              cbCols.push(HKP.colliderSphere(`mikan_${mIdx++}`, [mx, 0.050, mz], 0.032));
            }
          }
          for (let ix = -2; ix <= 2; ix++) {
            for (let iz = -1; iz <= 1; iz++) {
              if (rn() > fillRate * 0.85) continue;
              const mx = ix * 0.074 + 0.012, mz = iz * 0.070;
              spawnProduce('mikan', mx, 0.074, mz, rn() * 6.28, 0.93);
              cbCols.push(HKP.colliderSphere(`mikan_${mIdx++}`, [mx, 0.102, mz], 0.031));
            }
          }
        }
      }

    } else if (variant === 'jerryCan') {
      // 昭和 18L 红塑料煤油桶（ポリタンク）
      const redCanMat = HKP.makeWeatheredMat(0xc83828, { seed: 918, weathering, style: 'plastic' });
      const redDarkMat = HKP.makeWeatheredMat(0xa62a1e, { seed: 917, weathering, style: 'plastic' });
      const whiteCap = HKP.makeWeatheredMat(0xece8dc, { seed: 919, weathering, style: 'plastic', noSnow: true });
      const capRing = HKP.makeWeatheredMat(0xd4cfc0, { seed: 929, weathering, style: 'plastic', noSnow: true });
      rounded(bodyG, redCanMat, 0, 0.155, 0, 0.34, 0.31, 0.21, 0.026);
      rounded(bodyG, redCanMat, -0.112, 0.338, 0, 0.110, 0.072, 0.195, 0.020);
      rounded(bodyG, redCanMat,  0.112, 0.338, 0, 0.110, 0.072, 0.195, 0.020);
      rounded(frameG, redCanMat, 0, 0.362, 0, 0.150, 0.030, 0.044, 0.012);
      for (const sz of [-0.106, 0.106]) {
        for (const ry of [0.085, 0.155, 0.225]) {
          rounded(frameG, redDarkMat, 0, ry, sz, 0.25, 0.018, 0.014, 0.005);
        }
      }
      rounded(frameG, redDarkMat, 0, 0.016, 0, 0.346, 0.032, 0.216, 0.010);
      const jcLbl = HKP.makePrintMat(`jerry_lbl_${wQ}`, 128, 96, (g, w, h) => {
        g.fillStyle = '#f2ece0'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#b42c20'; g.lineWidth = 5; g.strokeRect(5, 5, w - 10, h - 10);
        g.fillStyle = '#b42c20'; g.font = 'bold 28px sans-serif'; g.textAlign = 'center';
        g.fillText('灯 油', w * 0.5, 38);
        g.fillStyle = '#222'; g.font = 'bold 16px sans-serif';
        g.fillText('18L · 火気厳禁', w * 0.5, 72);
      }, { noSnow: true });
      jcLbl.polygonOffset = true; jcLbl.polygonOffsetFactor = -1;
      const jp = mesh(new T.PlaneGeometry(0.14, 0.10), jcLbl, bodyG, false, true);
      jp.position.set(0, 0.268, 0.108);
      cylinder(lidG, redDarkMat, [0.112, 0.370, 0], [0.112, 0.396, 0], 0.032, 14);
      cylinder(lidG, capRing, [0.112, 0.392, 0], [0.112, 0.402, 0], 0.036, 14);
      cylinder(lidG, whiteCap, [0.112, 0.400, 0], [0.112, 0.436, 0], 0.034, 14);
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        const rib = box(lidG, capRing, 0.112 + Math.cos(a) * 0.034, 0.418, Math.sin(a) * 0.034, 0.005, 0.032, 0.005, false);
        rib.rotation.y = -a;
      }
      cylinder(lidG, redDarkMat, [-0.112, 0.370, 0], [-0.112, 0.388, 0], 0.018, 12);
      cylinder(lidG, whiteCap, [-0.112, 0.386, 0], [-0.112, 0.414, 0], 0.022, 12);
      cbCols.push(
        { id: 'jerry_body', kind: 'solid', shape: 'obb', box: [-0.175, 0.175, 0, 0.375, -0.110, 0.110] },
        HKP.colliderCylinder('cap_main', [0.112, 0.370, 0], [0.112, 0.438, 0], 0.036),
        HKP.colliderCylinder('cap_vent', [-0.112, 0.370, 0], [-0.112, 0.416, 0], 0.023)
      );

    } else {
      // milkBox（日式昭和壁挂木质送奶箱 · wall 挂载 z = 0）：
      // 真五面中空木箱（上方真实开口可见内腔！）+ 可真实绕合页掀开顶盖 lid + 内部 2 瓶独立昭和玻璃牛奶瓶 contents！
      const whiteWood = HKP.makeWeatheredMat(0xe4decb, { seed: 920, weathering, style: 'wood' });
      const innerWood = HKP.makeWeatheredMat(0xcbbca0, { seed: 924, weathering: weathering * 0.7, style: 'wood' });
      const trimWood = HKP.makeWeatheredMat(0xc8bfa6, { seed: 921, weathering, style: 'wood' });
      const metalHinge = HKP.makeWeatheredMat(0x52585e, { seed: 922, weathering, style: 'metal', noSnow: true });
      const W = 0.25, H = 0.28, D = 0.18, t = 0.016;
      // 1) 背板（严密紧贴 z = 0，上下延伸挂墙耳）+ 螺丝帽
      box(frameG, trimWood, 0, 0.005, t * 0.5, W + 0.01, H + 0.06, t, true);
      for (const sy of [-H * 0.5 - 0.016, H * 0.5 + 0.024]) {
        for (const sx of [-0.088, 0.088]) {
          cylinder(frameG, trimWood, [sx, sy, t], [sx, sy, t + 0.008], 0.008, 8);
        }
      }
      // 2) 真五面围合中空箱体（底板 + 左右侧板 + 前板，顶部完全敞开可见内腔！）
      const floorY = -H * 0.5 + t * 0.5;
      box(bodyG, innerWood, 0, floorY, t + (D - t) * 0.5, W - t * 2, t, D - t, true); // 内底板
      box(bodyG, whiteWood, -W * 0.5 + t * 0.5, 0, t + (D - t) * 0.5, t, H, D - t, true); // 左侧板
      box(bodyG, whiteWood,  W * 0.5 - t * 0.5, 0, t + (D - t) * 0.5, t, H, D - t, true); // 右侧板
      box(bodyG, whiteWood, 0, -0.010, D - t * 0.5, W - t * 2, H - 0.020, t, true); // 前板（略低形成斜口）
      // 正面凸起珐琅木牌（「光坂牛乳 · 毎日配達」）
      const mLbl = HKP.makePrintMat(`milk_box_${wQ}`, 160, 160, (g, w, h) => {
        g.fillStyle = '#ece6d4'; g.fillRect(0, 0, w, h);
        g.strokeStyle = '#245282'; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
        g.fillStyle = '#245282'; g.fillRect(8, 8, w - 16, 36);
        g.fillStyle = '#f4efe0'; g.font = 'bold 20px sans-serif'; g.textAlign = 'center';
        g.fillText('毎日配達', w * 0.5, 33);
        g.fillStyle = '#245282'; g.font = 'bold 38px sans-serif';
        g.fillText('光坂', w * 0.5, 92); g.fillText('牛乳', w * 0.5, 136);
      }, { noSnow: true });
      mLbl.polygonOffset = true; mLbl.polygonOffsetFactor = -1;
      const mp = mesh(new T.PlaneGeometry(0.185, 0.205), mLbl, bodyG, false, true);
      mp.position.set(0, -0.015, D + 0.004);

      // 3) 独立可真实绕后合页旋转打开的防雨斜顶盖（lidOpen 默认微掀 0.45 rad 露出箱内牛奶瓶，传 0 即闭合！）
      const lPiv = group(lidG, 0, H * 0.5 + 0.004, t + 0.004);
      const itMilkLid = { id: 'lid', label: '防雨铰链顶盖', type: 'hinge', axis: 'x', range: [0, -0.82], node: lPiv, value: 0, setValue(v) { const cl = Math.max(0, Math.min(1, v)); this.value = cl; lPiv.rotation.x = -cl * 0.82; } };
      root.userData.interactables = [itMilkLid];
      root.userData.setOpen = (t = 0) => itMilkLid.setValue(t);
      const initOpen = opts.openAmount !== undefined ? opts.openAmount : (opts.lidOpen != null ? opts.lidOpen / 0.82 : 0.48);
      itMilkLid.setValue(initOpen);
      const lidSlab = rounded(lPiv, whiteWood, 0, 0.008, D * 0.52, W + 0.028, 0.020, D + 0.024, 0.005);
      lidSlab.rotation.x = 0.10;
      const frontLip = rounded(lPiv, trimWood, 0, -0.012, D + 0.012, W + 0.028, 0.026, 0.014, 0.004);
      frontLip.rotation.x = 0.10;
      for (const hx of [-0.075, 0.075]) {
        // Hinges share the lid's wood map so the whole pivoting lid merges into one DC.
        box(lPiv, trimWood, hx, 0.014, 0, 0.024, 0.014, 0.024, false);
      }

      // 4) 内部垫高木格 + 直接复用独立高精小组件 HKProps.buildMilkBottle ×2
      const botFloorY = -H * 0.5 + t + 0.056;
      box(bodyG, innerWood, 0, -H * 0.5 + t + 0.028, t + (D - t) * 0.5, W - t * 2 - 0.008, 0.056, D - t - 0.008, true);
      if (typeof HKP.buildMilkBottle === 'function') {
        const mL = new T.Group(); mL.position.set(-0.048, botFloorY, 0.098); contentsG.add(mL);
        const rML = HKP.buildMilkBottle(mL, { variant: 'wholeMilk', seed: seed + 11, weathering: weathering * 0.5 });
        if (rML && rML.root) rML.root.position.set(0, 0, 0);
        const mR = new T.Group(); mR.position.set( 0.048, botFloorY, 0.098); contentsG.add(mR);
        const rMR = HKP.buildMilkBottle(mR, { variant: 'lowFatMilk', seed: seed + 23, weathering: weathering * 0.5 });
        if (rMR && rMR.root) rMR.root.position.set(0, 0, 0);
      } else {
        addShowaMilkBottle(contentsG, -0.048, botFloorY, 0.098, 0xc8382c);
        addShowaMilkBottle(contentsG,  0.048, botFloorY, 0.098, 0x2c68a4);
      }

      // 显式精雕碰撞（v3.2 壁挂送奶箱）：真中空 5 面箱体 + 随合页掀开的动态顶盖 OBB + 内部 2 瓶牛奶圆柱！
      root.userData.colliders = [
        ...HKP.colliderHollowBox('milk_box', -W * 0.5, W * 0.5, -H * 0.5, H * 0.5, 0, D, { wallT: 0.018, bottomT: 0.018 }),
        { id: 'milk_lid', kind: 'door', shape: 'obb', node: lPiv, box: [-(W + 0.028) * 0.5, (W + 0.028) * 0.5, -0.022, 0.024, 0, D + 0.024], linkedInteractable: 'lid' },
        HKP.colliderCylinder('milk_bottle_l', [-0.048, botFloorY, 0.098], [-0.048, botFloorY + 0.160, 0.098], 0.030),
        HKP.colliderCylinder('milk_bottle_r', [ 0.048, botFloorY, 0.098], [ 0.048, botFloorY + 0.160, 0.098], 0.030),
      ];

      HKP.snapToWall(root, 0);
      return HKP.finalizeProp(root, { frame: frameG, body: bodyG, lid: lidG, contents: contentsG }, 'containers_debris/cratesAndBoxes', seed, weathering);
    }

    root.userData.colliders = cbCols;
    if (variant === 'milkBox') {
      // [DC] The reused milk-bottle liquid + shell share one wood map, but mixed
      // shadow flags split them; aligning opaque flags collapses them into one batch.
      root.traverse((o) => {
        if (o.isMesh && o.material && !Array.isArray(o.material) && !o.material.transparent) {
          o.castShadow = true; o.receiveShadow = true;
        }
      });
    }
    HKP.snapToGround(root, 0);
    if (typeof HKP.setBuoyancy === 'function') {
      if (variant === 'woodCrate') HKP.setBuoyancy(root, { seed, buoyancyClass: 'hollow_float', draft: 0.14, bobAmp: 0.026, tiltAmp: 0.22, driftAmp: 0.10, freq: 1.42, maxRise: 2.35, height: 0.42, radius: 0.28 });
      else if (variant === 'beerCrate') HKP.setBuoyancy(root, { seed, buoyancyClass: 'hollow_float', draft: 0.16, bobAmp: 0.022, tiltAmp: 0.20, driftAmp: 0.09, freq: 1.38, maxRise: 2.35, height: 0.38, radius: 0.26 });
      else if (variant === 'cardboardBox') HKP.setBuoyancy(root, { seed, buoyancyClass: 'hollow_float', draft: 0.10, bobAmp: 0.030, tiltAmp: 0.26, driftAmp: 0.13, freq: 1.62, maxRise: 2.35, height: 0.36, radius: 0.24 });
    }
    return HKP.finalizeProp(root, { frame: frameG, body: bodyG, lid: lidG, contents: contentsG }, 'containers_debris/cratesAndBoxes', seed, weathering);
  }

  // ==================== 3. 桶锥与油桶（utilityBins · 6款全系真双壁厚实体中空重构 · L2 四级） ====================
  function buildUtilityBins(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'trashBin'; // trashBin | trafficCone | hollowBucket | streetBin | polyBin | oilDrum
    const wQ = HKP.quantizeWeathering(weathering);

    const root = HKP.createPropRoot(parent, opts, `prop_bin_${variant}`);
    const bodyG = group(root, 0, 0, 0, 'ub_body');
    const lidG = group(root, 0, 0, 0, 'ub_lid');
    const detailG = group(root, 0, 0, 0, 'ub_detail');

    const galvMat = HKP.makeWeatheredMat(0x8c949a, { seed: 921, weathering, style: 'metal' });
    const galvInMat = HKP.makeWeatheredMat(0x646a70, { seed: 929, weathering, style: 'metal', noSnow: true });
    const darkMat = HKP.makeWeatheredMat(0x24272c, { seed: 922, weathering, style: 'metal', noSnow: true });
    const bluePlas = HKP.makeWeatheredMat(0x2f6894, { seed: 923, weathering, style: 'plastic' });
    const orangePlas = HKP.makeWeatheredMat(0xdc5822, { seed: 924, weathering, style: 'plastic' });
    const whiteRefl = HKP.makeWeatheredMat(0xf0ece0, { seed: 925, weathering: weathering * 0.5, style: 'plastic', noSnow: true });
    const redDrum = HKP.makeWeatheredMat(0x9e3428, { seed: 926, weathering, style: 'paint' });

    // 工具：生成真正内外双壁厚度的实体中空圆桶（外壁 + 卷边厚口沿 + 内壁 + 实底，0 单面隐形穿帮！）
    const makeSolidHollowTub = (rBot, rTop, H, wallT, segs = 22) => {
      const pts = [
        new T.Vector2(0.001, 0),
        new T.Vector2(rBot, 0),
        new T.Vector2(rTop, H - 0.010),
        new T.Vector2(rTop + 0.008, H - 0.004), // 顶部外卷边
        new T.Vector2(rTop + 0.004, H),
        new T.Vector2(rTop - wallT, H),
        new T.Vector2(rTop - wallT, H - 0.012),
        new T.Vector2(rBot - wallT, wallT + 0.004), // 真内壁
        new T.Vector2(0.001, wallT + 0.004),        // 真内底面
      ];
      return new T.LatheGeometry(pts, segs);
    };

    if (variant === 'trashBin') {
      // 昭和镀锌铁皮垃圾桶：真双壁厚中空桶身（掀开 lid 可见真实内腔！）+ 3 道加强筋 + 双侧提耳 + 独立可掀桶盖
      mesh(makeSolidHollowTub(0.20, 0.24, 0.62, 0.010, 22), galvMat, bodyG, true, true);
      for (const ry of [0.18, 0.36, 0.52]) {
        const r = torus(detailG, galvMat, 0, ry, 0, 0.20 + (ry / 0.62) * 0.04 + 0.004, 0.008, 22);
        r.rotation.x = Math.PI * 0.5;
      }
      for (const sgn of [-1, 1]) {
        curve(detailG, darkMat, [[sgn * 0.232, 0.44, -0.05], [sgn * 0.275, 0.44, 0], [sgn * 0.232, 0.44, 0.05]], 0.008, 8, 6);
      }
      // 独立真双壁厚度扣盖（外壁 + 顶盖 + 内底面 + 内扣沿，从底面仰看 0 单面透明穿帮！独立可拆卸组件）
      const lidGeo = new T.LatheGeometry([
        new T.Vector2(0.246, 0.000),
        new T.Vector2(0.260, 0.000),
        new T.Vector2(0.260, 0.034),
        new T.Vector2(0.242, 0.046),
        new T.Vector2(0.001, 0.052),
        new T.Vector2(0.001, 0.043),
        new T.Vector2(0.236, 0.037),
        new T.Vector2(0.246, 0.028),
        new T.Vector2(0.246, 0.000),
      ], 22);
      mesh(lidGeo, galvMat, lidG, true, true);
      curve(lidG, darkMat, [[-0.065, 0.047, 0], [-0.055, 0.097, 0], [0.055, 0.097, 0], [0.065, 0.047, 0]], 0.009, 8, 6);
      const lidClosedY = 0.605;
      const setLidDetach = (t = 0) => {
        const cl = Math.max(0, Math.min(1, t));
        // 3 段零穿模开盖轨迹（彻底修复图 3 桶盖穿桶壁！）：
        // 0~0.28 垂直提起至桶沿上方 +0.16m -> 0.28~0.68 水平移出至 x=+0.58（0.58-0.26=0.32 > 桶顶半径 0.24，留足 8cm 净空！）-> 0.68~1.0 垂直平稳落地 y=0！
        if (cl <= 0.001) {
          lidG.position.set(0, lidClosedY, 0);
          lidG.rotation.set(0, 0, 0);
        } else if (cl <= 0.28) {
          const k = cl / 0.28;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(0, lidClosedY + ease * 0.16, 0);
          lidG.rotation.set(0, 0, -0.10 * ease);
        } else if (cl <= 0.68) {
          const k = (cl - 0.28) / 0.40;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(ease * 0.58, lidClosedY + 0.16 + Math.sin(k * Math.PI) * 0.04, ease * 0.04);
          lidG.rotation.set(0, 0, -0.10 * (1 - ease));
        } else {
          const k = (cl - 0.68) / 0.32;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(0.58, (lidClosedY + 0.16) * (1 - ease), 0.04);
          lidG.rotation.set(0, 0, 0);
        }
      };
      const itLid = { id: 'lid', label: '镀锌桶盖', type: 'detachable', node: lidG, value: 0, setValue(v) { this.value = v; setLidDetach(v); } };
      root.userData.interactables = [itLid];
      root.userData.setOpen = (t = 0) => itLid.setValue(t);
      itLid.setValue(opts.openAmount ?? 0);

      // [Base v4.0] 洁净中空桶腔 + 真实刚体随动中空碰撞体（node: bodyG）+ 自声明 containerSpec
      root.userData.detachables = [
        {
          id: 'lid', label: '镀锌垃圾桶盖',
          story: '可独立拿在手里、按 G 抛掷，或对准桶口按 E 盖回。',
          node: lidG, parentNode: root,
          restPos: [0, lidClosedY, 0], restRot: [0, 0, 0],
          returnNode: bodyG, returnOffsetY: lidClosedY, returnRadius: 0.36,
          detached: false,
          physOpts: { hx: 0.25, hy: 0.048, hz: 0.25, cy: 0.045, r: 0.26, mass: 0.42, matType: 'metal', buoyant: false, restEuler: [0, 0], restHy: 0.002 }
        },
      ];
      root.userData.spillableContainer = {
        name: '镀锌铁皮垃圾桶', lidId: 'lid',
        hx: 0.25, hy: 0.32, hz: 0.25, cy: 0.32, r: 0.27,
        mass: 1.05, matType: 'metal', mode: 'tippable', tipThreshold: 0.85,
      };
      root.userData.containerSpec = {
        kind: 'trashTub',
        rBot: 0.172, rTop: 0.208, minY: 0.020, maxY: 0.505,
        height: 0.62, lidClosedY: 0.605,
        outerRBot: 0.205, outerRTop: 0.248, lidR: 0.262, lidH: 0.056,
      };
      root.userData.colliders = [
        ...HKP.colliderHollowCylinder('trash_bin', 0, 0, 0.205, 0.248, 0, 0.62, { segments: 10, wallT: 0.022, node: bodyG }),
        HKP.colliderCylinder('bin_lid', [0, 0, 0], [0, 0.056, 0], 0.262, { node: lidG }),
        HKP.colliderCapsule('bin_lid_handle', [-0.06, 0.095, 0], [0.06, 0.095, 0], 0.015, { node: lidG }),
        ...HKP.colliderFromCurve([[-0.232, 0.444, -0.05], [-0.275, 0.444, 0], [-0.232, 0.444, 0.05]], 0.010, { id: 'trash_bin_ear_l', segments: 2, node: detailG }),
        ...HKP.colliderFromCurve([[ 0.232, 0.444, -0.05], [ 0.275, 0.444, 0], [ 0.232, 0.444, 0.05]], 0.010, { id: 'trash_bin_ear_r', segments: 2, node: detailG }),
      ];

    } else if (variant === 'trafficCone') {
      // 施工雪糕筒：真双壁厚中空锥壳（底部开口、顶部开圆孔，真实可叠放！）+ 加重橡胶方底座
      // 橡胶方底座中心挖空（四条边框围合）
      const bW = 0.36, bH = 0.042, holeR = 0.115;
      const stripW = (bW - holeR * 2) * 0.5;
      box(bodyG, darkMat, 0, bH * 0.5, -(holeR + stripW * 0.5), bW, bH, stripW, true);
      box(bodyG, darkMat, 0, bH * 0.5,  (holeR + stripW * 0.5), bW, bH, stripW, true);
      box(bodyG, darkMat, -(holeR + stripW * 0.5), bH * 0.5, 0, stripW, bH, holeR * 2, true);
      box(bodyG, darkMat,  (holeR + stripW * 0.5), bH * 0.5, 0, stripW, bH, holeR * 2, true);
      // 真壁厚中空橙色圆锥壳（顶部圆孔半径 0.022）
      const conePts = [
        new T.Vector2(0.145, 0.040),
        new T.Vector2(0.030, 0.700),
        new T.Vector2(0.022, 0.700),
        new T.Vector2(0.135, 0.040),
        new T.Vector2(0.145, 0.040),
      ];
      mesh(new T.LatheGeometry(conePts, 20), orangePlas, bodyG, true, true);
      // 双白反光条环（紧贴外壁 +2mm）
      mesh(new T.CylinderGeometry(0.060, 0.080, 0.11, 20, 1, true), whiteRefl, detailG, false, true).position.y = 0.47;
      mesh(new T.CylinderGeometry(0.096, 0.113, 0.088, 20, 1, true), whiteRefl, detailG, false, true).position.y = 0.29;
      root.userData.colliders = [
        { id: 'cone_base', kind: 'solid', shape: 'obb', box: [-0.18, 0.18, 0, 0.044, -0.18, 0.18] },
        HKP.colliderCylinder('cone_body', [0, 0.04, 0], [0, 0.70, 0], 0.146, { radiusTop: 0.032, radiusBottom: 0.146 }),
      ];

    } else if (variant === 'hollowBucket') {
      // 昭和便携水桶（默认蓝色塑料；opts.material === 'galvanized' / opts.metal 时切换标准镀锌铁皮配色）
      const isGalvBucket = !!(opts.metal || opts.material === 'galvanized');
      const bucketMat = isGalvBucket ? galvMat : bluePlas;
      const gripMat = isGalvBucket ? darkMat : bluePlas;
      mesh(makeSolidHollowTub(0.125, 0.168, 0.285, 0.008, 22), bucketMat, bodyG, true, true);
      // 桶身双加强细凸环
      for (const ry of [0.10, 0.20]) {
        const rr = 0.125 + (ry / 0.285) * 0.043 + 0.002;
        const r = torus(bodyG, bucketMat, 0, ry, 0, rr, 0.0035, 22);
        r.rotation.x = Math.PI * 0.5;
      }
      // 两侧实体提耳挂扣
      for (const sgn of [-1, 1]) {
        rounded(detailG, bucketMat, sgn * 0.172, 0.268, 0, 0.020, 0.032, 0.030, 0.005);
      }
      // 弧形金属提手 + 顶部握套
      curve(detailG, galvMat, [[-0.172, 0.272, 0], [-0.15, 0.41, 0], [0, 0.455, 0], [0.15, 0.41, 0], [0.172, 0.272, 0]], 0.0055, 14, 6);
      cylinder(detailG, gripMat, [-0.045, 0.453, 0], [0.045, 0.453, 0], 0.011, 8);
      root.userData.colliders = [
        ...HKP.colliderHollowCylinder('bucket', 0, 0, 0.128, 0.172, 0, 0.285, { segments: 10, wallT: 0.018 }),
        HKP.colliderCapsule('handle_l', [-0.172, 0.272, 0], [-0.12, 0.42, 0], 0.014),
        HKP.colliderCapsule('handle_top', [-0.12, 0.42, 0], [0.12, 0.42, 0], 0.016),
        HKP.colliderCapsule('handle_r', [0.12, 0.42, 0], [0.172, 0.272, 0], 0.014),
      ];
      root.userData.hkPortable = true;

    } else if (variant === 'streetBin') {
      // 日式街角双投口分类垃圾箱：真中空五面箱体 + 中隔板 + 内部双深黑内胆桶 + 真镂空双投口可掀顶盖！
      const creamMat = HKP.makeWeatheredMat(0xe2ddd0, { seed: 927, weathering, style: 'paint' });
      const greenTop = HKP.makeWeatheredMat(0x2f6850, { seed: 928, weathering, style: 'paint' });
      const W = 0.58, H = 0.72, D = 0.38, wt = 0.022;
      // 真中空箱体（底板 + 前后左右四壁 + 中央隔板）
      box(bodyG, creamMat, 0, wt * 0.5, 0, W, wt, D, true);
      box(bodyG, creamMat, 0, H * 0.5, -D * 0.5 + wt * 0.5, W, H, wt, true);
      box(bodyG, creamMat, 0, H * 0.5,  D * 0.5 - wt * 0.5, W, H, wt, true);
      box(bodyG, creamMat, -W * 0.5 + wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      box(bodyG, creamMat,  W * 0.5 - wt * 0.5, H * 0.5, 0, wt, H, D - wt * 2, true);
      box(bodyG, galvInMat, 0, H * 0.5, 0, 0.014, H - wt, D - wt * 2, false); // 内部双腔隔板
      // 内部两个深黑内胆桶（透过上方真镂空投口清晰可见深腔！）
      mesh(makeSolidHollowTub(0.105, 0.118, 0.62, 0.006, 16), darkMat, detailG, false, true).position.set(-0.14, 0.022, 0);
      mesh(makeSolidHollowTub(0.105, 0.118, 0.62, 0.006, 16), darkMat, detailG, false, true).position.set( 0.14, 0.022, 0);

      // 独立真镂空绿色顶罩（前立面真正挖出左圆孔与右方孔，绝非实心黑贴片！）
      const capY = H, capH = 0.20;
      box(lidG, greenTop, 0, capY + capH - 0.012, 0, W + 0.02, 0.024, D + 0.02, true); // 顶板
      box(lidG, greenTop, 0, capY + capH * 0.5, -D * 0.5, W + 0.02, capH, 0.022, true); // 后板
      box(lidG, greenTop, -W * 0.5, capY + capH * 0.5, 0, 0.022, capH, D, true); // 左板
      box(lidG, greenTop,  W * 0.5, capY + capH * 0.5, 0, 0.022, capH, D, true); // 右板
      // 前面板用 Shape + Holes 真实挖出左圆投口 + 右方投口！
      const frontShape = new T.Shape();
      frontShape.moveTo(-W * 0.5 - 0.01, 0);
      frontShape.lineTo( W * 0.5 + 0.01, 0);
      frontShape.lineTo( W * 0.5 + 0.01, capH);
      frontShape.lineTo(-W * 0.5 - 0.01, capH);
      frontShape.closePath();
      const holeL = new T.Path(); holeL.absarc(-0.14, capH * 0.48, 0.056, 0, TAU, true);
      frontShape.holes.push(holeL);
      const holeR = new T.Path();
      holeR.moveTo(0.065, 0.045); holeR.lineTo(0.215, 0.045); holeR.lineTo(0.215, 0.145); holeR.lineTo(0.065, 0.145); holeR.closePath();
      frontShape.holes.push(holeR);
      const fGeo = new T.ExtrudeGeometry(frontShape, { depth: 0.022, bevelEnabled: false });
      const fMesh = mesh(fGeo, greenTop, lidG, true, true);
      fMesh.position.set(0, capY, D * 0.5 - 0.011);

      // 正面分类印刷标牌
      const sbLbl = HKP.makePrintMat(`streetbin_${wQ}`, 192, 96, (g, w, h) => {
        g.fillStyle = '#e8e2d2'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2d6a4f'; g.fillRect(0, 0, w * 0.5 - 2, 28);
        g.fillStyle = '#c43c2c'; g.fillRect(w * 0.5 + 2, 0, w * 0.5 - 2, 28);
        g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
        g.fillText('カン・ビン', w * 0.25, 19); g.fillText('燃えるゴミ', w * 0.75, 19);
        g.fillStyle = '#333'; g.font = 'bold 16px sans-serif'; g.fillText('分別にご協力を', w * 0.5, 66);
      }, { noSnow: true });
      sbLbl.polygonOffset = true; sbLbl.polygonOffsetFactor = -1;
      const p = mesh(new T.PlaneGeometry(0.46, 0.22), sbLbl, detailG, false, true);
      p.position.set(0, 0.46, D * 0.5 + 0.005);
      // 分类垃圾箱：真中空 5 面下箱体 + 内部中央隔板 + 顶部镂空投口罩（顶/后/左/右薄壁，保留前方双投口！）
      root.userData.colliders = [
        ...HKP.colliderHollowBox('streetbin_body', -W * 0.5, W * 0.5, 0, H, -D * 0.5, D * 0.5, { wallT: 0.026, bottomT: 0.026 }),
        { id: 'streetbin_divider', kind: 'hollow_wall', shape: 'obb', box: [-0.010, 0.010, 0.024, H, -D * 0.5 + 0.026, D * 0.5 - 0.026] },
        ...HKP.colliderHollowBox('streetbin_hood', -W * 0.51, W * 0.51, H, H + capH, -D * 0.51, D * 0.51, { wallT: 0.024, hasBottom: false, hasTop: true, openFront: true }),
      ];

    } else if (variant === 'polyBin') {
      // 昭和带盖蓝色大号塑料垃圾桶：真双壁厚中空桶身 + 锁扣耳 + 独立可掀盖
      mesh(makeSolidHollowTub(0.21, 0.26, 0.66, 0.010, 22), bluePlas, bodyG, true, true);
      // 真双壁厚度塑料圆盖（底面闭合实体，仰视 0 透明穿帮！独立可拆卸组件）
      const lidGeo = new T.LatheGeometry([
        new T.Vector2(0.258, 0.000),
        new T.Vector2(0.274, 0.000),
        new T.Vector2(0.274, 0.046),
        new T.Vector2(0.245, 0.070),
        new T.Vector2(0.001, 0.077),
        new T.Vector2(0.001, 0.067),
        new T.Vector2(0.238, 0.060),
        new T.Vector2(0.258, 0.039),
        new T.Vector2(0.258, 0.000),
      ], 22);
      mesh(lidGeo, bluePlas, lidG, true, true);
      rounded(lidG, bluePlas, 0, 0.088, 0, 0.14, 0.030, 0.038, 0.008);
      for (const sgn of [-1, 1]) rounded(detailG, darkMat, sgn * 0.268, 0.618, 0, 0.022, 0.095, 0.042, 0.005);
      const lidClosedY = 0.648;
      const setPolyDetach = (t = 0) => {
        const cl = Math.max(0, Math.min(1, t));
        // 3 段零穿模开盖轨迹：先垂直抬升 +0.16m -> 水平越过桶沿移至 x=+0.62（留足 8.6cm 净空！）-> 垂直平稳落地 y=0！
        if (cl <= 0.001) {
          lidG.position.set(0, lidClosedY, 0);
          lidG.rotation.set(0, 0, 0);
        } else if (cl <= 0.28) {
          const k = cl / 0.28;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(0, lidClosedY + ease * 0.16, 0);
          lidG.rotation.set(0, 0, -0.10 * ease);
        } else if (cl <= 0.68) {
          const k = (cl - 0.28) / 0.40;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(ease * 0.62, lidClosedY + 0.16 + Math.sin(k * Math.PI) * 0.04, ease * 0.04);
          lidG.rotation.set(0, 0, -0.10 * (1 - ease));
        } else {
          const k = (cl - 0.68) / 0.32;
          const ease = k * k * (3 - 2 * k);
          lidG.position.set(0.62, (lidClosedY + 0.16) * (1 - ease), 0.04);
          lidG.rotation.set(0, 0, 0);
        }
      };
      const itPoly = { id: 'lid', label: '塑料桶盖', type: 'detachable', node: lidG, value: 0, setValue(v) { this.value = v; setPolyDetach(v); } };
      root.userData.interactables = [itPoly];
      root.userData.setOpen = (t = 0) => itPoly.setValue(t);
      itPoly.setValue(opts.openAmount ?? 0);

      // [Base v4.0] 洁净中空塑料桶腔 + 真实刚体随动中空碰撞体（node: bodyG）+ 自声明 containerSpec
      root.userData.detachables = [
        {
          id: 'lid', label: '蓝色塑料桶盖',
          story: '轻巧的塑料桶盖，可拿在手里、按 G 扔掉，或对准桶口按 E 盖回。',
          node: lidG, parentNode: root,
          restPos: [0, lidClosedY, 0], restRot: [0, 0, 0],
          returnNode: bodyG, returnOffsetY: lidClosedY, returnRadius: 0.38,
          detached: false,
          physOpts: { hx: 0.27, hy: 0.05, hz: 0.27, cy: 0.045, r: 0.28, mass: 0.28, matType: 'can', buoyant: true, restEuler: [0, 0], restHy: 0.002 }
        },
      ];
      root.userData.spillableContainer = {
        name: '蓝色塑料垃圾桶', lidId: 'lid',
        hx: 0.27, hy: 0.34, hz: 0.27, cy: 0.34, r: 0.28,
        mass: 0.85, matType: 'can', mode: 'tippable', tipThreshold: 0.78,
      };
      root.userData.containerSpec = {
        kind: 'trashTub',
        rBot: 0.172, rTop: 0.214, minY: 0.020, maxY: 0.545,
        height: 0.66, lidClosedY: 0.648,
        outerRBot: 0.215, outerRTop: 0.268, lidR: 0.276, lidH: 0.088,
      };
      root.userData.colliders = [
        ...HKP.colliderHollowCylinder('poly_bin', 0, 0, 0.215, 0.268, 0, 0.66, { segments: 10, wallT: 0.022, node: bodyG }),
        HKP.colliderCylinder('poly_lid', [0, 0, 0], [0, 0.088, 0], 0.276, { node: lidG }),
      ];

    } else {
      // oilDrum（200L 工业铁皮大油桶）：Lathe 一体冲压滚筋桶身 + 顶部真实内凹桶盖盘（卷边围堰）+ 大小螺纹注油口
      const drumPts = [
        new T.Vector2(0.001, 0.014), // 底面内凹
        new T.Vector2(0.276, 0.014),
        new T.Vector2(0.292, 0.000), // 底部卷边落地环
        new T.Vector2(0.295, 0.024),
        new T.Vector2(0.288, 0.275),
        new T.Vector2(0.304, 0.295), // 下滚筋
        new T.Vector2(0.288, 0.315),
        new T.Vector2(0.288, 0.565),
        new T.Vector2(0.304, 0.585), // 上滚筋
        new T.Vector2(0.288, 0.605),
        new T.Vector2(0.295, 0.858),
        new T.Vector2(0.292, 0.880), // 顶部卷边围堰
        new T.Vector2(0.278, 0.880),
        new T.Vector2(0.276, 0.852), // 顶部真实内凹盖盘！
        new T.Vector2(0.001, 0.852),
      ];
      mesh(new T.LatheGeometry(drumPts, 24), redDrum, bodyG, true, true);
      // 顶部内凹盘上的大小注油口螺盖（2英寸主口 + 3/4英寸透气口）
      cylinder(lidG, darkMat, [0.12, 0.852, 0.06], [0.12, 0.876, 0.06], 0.032, 12);
      box(lidG, galvMat, 0.12, 0.878, 0.06, 0.040, 0.008, 0.012, false);
      cylinder(lidG, darkMat, [-0.14, 0.852, -0.04], [-0.14, 0.872, -0.04], 0.018, 10);
      // 桶身警示弧形腰标
      const drumLbl = HKP.makePrintMat(`drum_lbl_${wQ}`, 160, 80, (g, w, h) => {
        g.fillStyle = '#e8dfc8'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#222'; g.fillRect(0, 0, w, 22);
        g.fillStyle = '#f2d448'; g.font = 'bold 14px sans-serif'; g.textAlign = 'center';
        g.fillText('危険物 · 火気厳禁', w * 0.5, 16);
        g.fillStyle = '#222'; g.font = 'bold 20px monospace'; g.fillText('OIL 200L', w * 0.5, 56);
      }, { noSnow: true });
      drumLbl.polygonOffset = true; drumLbl.polygonOffsetFactor = -1;
      const lblM = mesh(new T.CylinderGeometry(0.292, 0.292, 0.16, 16, 1, true, -0.55, 1.10), drumLbl, detailG, false, true);
      lblM.position.y = 0.44;
      // 密闭 200L 油桶：1 个精准 3D 圆柱体
      root.userData.colliders = [
        HKP.colliderCylinder('oil_drum', [0, 0, 0], [0, 0.88, 0], 0.300),
      ];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, lid: lidG, detail: detailG }, 'containers_debris/utilityBins', seed, weathering);
  }

  // ==================== 4. 杂物散落类（debrisScatter · 7款 · L1 二级） ====================
  function buildDebrisScatter(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isDirty = weathering >= 0.5;
    const effW = isDirty ? 0.88 : 0.12;
    const variant = opts.variant || 'tire'; // tire | newspaper | paperWad | bookStack | cardboardPile | umbrella | pottedPlant

    const root = HKP.createPropRoot(parent, opts, `prop_debris_${variant}`);
    const mainG = group(root, 0, 0, 0, 'ds_main');
    const detailG = group(root, 0, 0, 0, 'ds_detail');

    const tireMat = HKP.makeWeatheredMat(0x26282c, { seed: 931, weathering: effW, style: 'rubber' });
    const rimMat = HKP.makeWeatheredMat(0x788086, { seed: 932, weathering: effW, style: 'metal' });
    const cardMat = HKP.makeWeatheredMat(0xb69464, { seed: 933, weathering: effW, style: 'cardboard' });
    const twineMat = HKP.makeWeatheredMat(0xd4c49c, { seed: 934, weathering: effW, style: 'fabric' });
    const terraMat = HKP.makeWeatheredMat(0xb45c3c, { seed: 935, weathering: effW, style: 'concrete' });
    const soilMat = HKP.makeWeatheredMat(0x3a2e24, { seed: 936, weathering: effW, style: 'concrete', noSnow: true });

    const newsMat = HKP.makePrintMat(`news_sheet_${isDirty ? 1 : 0}`, 128, 128, (g, w, h) => {
      g.fillStyle = isDirty ? '#b8ae92' : '#e8e2d0'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#242220'; g.fillRect(8, 8, w - 16, 18);
      g.fillStyle = '#eee8d8'; g.font = 'bold 12px serif'; g.fillText('光坂町報 · 日刊', 14, 21);
      g.fillStyle = '#383634';
      for (let y = 34; y < h - 10; y += 9) { g.fillRect(10, y, 48, 4); g.fillRect(68, y, 48, 4); }
      if (isDirty) { g.fillStyle = 'rgba(96,74,48,0.28)'; g.fillRect(0, 0, w, h); }
    }, { noSnow: true, side: T.DoubleSide });

    if (variant === 'tire') {
      // 高精废旧汽车轮胎：Lathe 真实截面胎冠/胎肩/胎壁 + 双排水沟 + 24 对人字胎纹块 + 深凹冲压 5 孔钢轮毂与 5 颗螺母
      const tg = group(mainG, 0, 0.34, 0);
      const treadMat = HKP.makeWeatheredMat(0x1f2125, { seed: 930, weathering: effW, style: 'rubber' });
      const hubDarkMat = HKP.makeWeatheredMat(0x2e3238, { seed: 939, weathering: effW, style: 'metal', noSnow: true });
      // 真实轮胎外轮廓（LatheGeometry 绕 Y 轴，旋 X=PI/2 立起）
      const tirePts = [
        new T.Vector2(0.172, -0.088),
        new T.Vector2(0.188, -0.096),
        new T.Vector2(0.255, -0.104), // 侧壁鼓腹
        new T.Vector2(0.312, -0.094), // 胎肩圆角
        new T.Vector2(0.336, -0.072),
        new T.Vector2(0.340,  0.000), // 平直宽胎冠
        new T.Vector2(0.336,  0.072),
        new T.Vector2(0.312,  0.094),
        new T.Vector2(0.255,  0.104),
        new T.Vector2(0.188,  0.096),
        new T.Vector2(0.172,  0.088),
        new T.Vector2(0.172, -0.088),
      ];
      const tireGeo = new T.LatheGeometry(tirePts, 28);
      tireGeo.rotateX(Math.PI * 0.5);
      mesh(tireGeo, tireMat, tg, true, true);
      // 24 对交错立体胎纹花块 + 胎侧装饰加强环
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * TAU;
        const ca = Math.cos(a), sa = Math.sin(a);
        // 左右交错斜胎块（中间留出主排水沟槽）
        for (const sz of [-0.048, 0.048]) {
          const aOff = a + (sz > 0 ? 0.065 : -0.065);
          const lug = box(detailG, treadMat, Math.cos(aOff) * 0.340, 0.34 + Math.sin(aOff) * 0.340, sz, 0.016, 0.036, 0.046, false);
          lug.rotation.z = aOff;
          lug.rotation.x = sz > 0 ? 0.14 : -0.14;
        }
        // 中央细胎肋块
        const midLug = box(detailG, treadMat, ca * 0.341, 0.34 + sa * 0.341, 0, 0.014, 0.032, 0.024, false);
        midLug.rotation.z = a;
      }
      // 两侧胎壁细凸环
      for (const sz of [-0.101, 0.101]) {
        torus(detailG, treadMat, 0, 0.34, sz, 0.255, 0.005, 24);
      }
      // 深凹冲压钢轮毂（Lathe 碗形盘 + 轮唇 + 5 个椭圆散热孔 + 中心轴盖 + 5 颗轮毂螺母）
      const rimPts = [
        new T.Vector2(0.001, -0.020),
        new T.Vector2(0.055, -0.020),
        new T.Vector2(0.075, -0.006),
        new T.Vector2(0.135, -0.016),
        new T.Vector2(0.162, -0.078),
        new T.Vector2(0.178, -0.086),
        new T.Vector2(0.178,  0.086),
        new T.Vector2(0.162,  0.078),
        new T.Vector2(0.135,  0.016),
        new T.Vector2(0.075,  0.006),
        new T.Vector2(0.055,  0.020),
        new T.Vector2(0.001,  0.020),
      ];
      const rimGeo = new T.LatheGeometry(rimPts, 24);
      rimGeo.rotateX(Math.PI * 0.5);
      const rimMesh = mesh(rimGeo, rimMat, detailG, true, true);
      rimMesh.position.y = 0.34;
      // 中心轴头盖 + 5 颗螺母 + 8 个深色散热圆孔
      for (const sgn of [-1, 1]) {
        const cap = cylinder(detailG, hubDarkMat, [0, 0.34, sgn * 0.016], [0, 0.34, sgn * 0.042], 0.036, 12);
        cap.rotation.x = Math.PI * 0.5;
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * TAU;
          const nut = cylinder(detailG, rimMat, [Math.cos(a) * 0.056, 0.34 + Math.sin(a) * 0.056, sgn * 0.010], [Math.cos(a) * 0.056, 0.34 + Math.sin(a) * 0.056, sgn * 0.026], 0.009, 6);
          nut.rotation.x = Math.PI * 0.5;
        }
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          const slot = cylinder(detailG, hubDarkMat, [Math.cos(a) * 0.112, 0.34 + Math.sin(a) * 0.112, sgn * 0.010], [Math.cos(a) * 0.112, 0.34 + Math.sin(a) * 0.112, sgn * 0.022], 0.017, 10);
          slot.rotation.x = Math.PI * 0.5;
        }
      }
      // 显式精雕碰撞（v3.2 轮胎标杆，彻底修复图 4 方盒！）：1 个轴向 3D 圆柱体精准贴合胎宽与外径
      root.userData.colliders = [
        HKP.colliderCylinder('tire_wheel', [0, 0.34, -0.106], [0, 0.34, 0.106], 0.346),
      ];

    } else if (variant === 'newspaper') {
      // seed 驱动的确定性防穿模散落旧报纸组（3~5 份：微卷边折页 + 水平重叠检测自动分层，0 穿模 0 闪烁！）
      const rn = HKP.makeRng(seed * 53 + 17);
      const count = opts.count || (3 + Math.floor(rn() * 3)); // 3~5 份
      const spreadR = opts.spreadRadius || 0.42;
      const placed = [];

      for (let i = 0; i < count; i++) {
        const w = 0.34 + rn() * 0.07;
        const h = 0.24 + rn() * 0.06;
        const rad = Math.hypot(w, h) * 0.5;
        let px = 0, pz = 0;
        if (i > 0) {
          // 优先分散落点，允许适度自然叠放，绝不完全重合
          let bestX = 0, bestZ = 0, bestScore = -1;
          for (let tries = 0; tries < 24; tries++) {
            const ang = rn() * TAU;
            const dist = (0.14 + rn() * 0.86) * spreadR;
            const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
            let minD = 99;
            for (const p of placed) minD = Math.min(minD, Math.hypot(cx - p.x, cz - p.z));
            if (minD > bestScore) { bestScore = minD; bestX = cx; bestZ = cz; }
            if (minD > rad * 1.15) break;
          }
          px = bestX; pz = bestZ;
        }
        // 检查与已放置报纸的水平重叠：若有重叠，将本张抬升至下层最高顶点之上 +0.005m，彻底杜绝穿插！
        let baseY = 0.002;
        for (const p of placed) {
          if (Math.hypot(px - p.x, pz - p.z) < rad + p.rad + 0.015) {
            baseY = Math.max(baseY, p.topY + 0.005);
          }
        }
        // 微翘自然起伏网格（折痕中缝微微拱起 6mm）
        const geo = new T.PlaneGeometry(w, h, 6, 4);
        const pos = geo.attributes.position;
        let maxLift = 0;
        const curlPh = rn() * TAU;
        for (let k = 0; k < pos.count; k++) {
          const lx = pos.getX(k), ly = pos.getY(k);
          const crease = Math.max(0, 1 - Math.abs(lx) / (w * 0.25)) * 0.005;
          const corner = Math.max(0, (Math.abs(lx) / (w * 0.5) + Math.abs(ly) / (h * 0.5) - 1.35)) * (0.010 + 0.008 * Math.sin(curlPh));
          const lift = crease + corner;
          if (lift > maxLift) maxLift = lift;
          pos.setZ(k, lift);
        }
        geo.computeVertexNormals();
        const sh = mesh(geo, newsMat, mainG, false, true);
        sh.rotation.x = -Math.PI * 0.5;
        sh.rotation.z = (rn() - 0.5) * TAU;
        sh.position.set(px, baseY, pz);
        placed.push({ x: px, z: pz, rad, topY: baseY + maxLift });
      }
      root.userData.colliders = [{ id: 'newspaper_none', kind: 'none' }];

    } else if (variant === 'paperWad') {
      // seed 驱动的确定性防穿模揉皱废纸团组（圆心排斥采样 dist >= r_i + r_j + 0.018 + 逐颗精确贴地，0 穿模 0 悬空！）
      const rn = HKP.makeRng(seed * 67 + 29);
      const linedPaperMat = HKP.makePrintMat(`paper_wad_lined_${isDirty ? 1 : 0}`, 128, 128, (g, w, h) => {
        g.fillStyle = isDirty ? '#cfc4a6' : '#f0ead8'; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(84,126,168,0.45)'; g.lineWidth = 1.2;
        for (let y = 14; y < h; y += 11) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        g.strokeStyle = 'rgba(186,78,72,0.45)'; g.lineWidth = 1.5;
        g.beginPath(); g.moveTo(18, 0); g.lineTo(18, h); g.stroke();
        g.strokeStyle = 'rgba(42,46,52,0.55)'; g.lineWidth = 1.4;
        for (let r = 0; r < 6; r++) {
          const ly = 22 + r * 17;
          g.beginPath(); g.moveTo(24, ly);
          for (let x = 28; x < w - 14; x += 9) g.lineTo(x, ly + Math.sin(x * 0.4 + r) * 3);
          g.stroke();
        }
        g.strokeStyle = isDirty ? 'rgba(92,74,50,0.38)' : 'rgba(130,122,106,0.28)'; g.lineWidth = 2.0;
        g.beginPath(); g.moveTo(0, 32); g.lineTo(74, 62); g.lineTo(128, 18); g.stroke();
        g.beginPath(); g.moveTo(22, 128); g.lineTo(68, 58); g.lineTo(116, 114); g.stroke();
        if (isDirty) { g.fillStyle = 'rgba(104,84,56,0.22)'; g.fillRect(0, 0, w, h); }
      }, { noSnow: true, side: T.DoubleSide });
      // Note: MeshToonMaterial does not expose a flatShading property in this Three.js build.

      const makeCrumpledBall = (rad, phase, sx, sy, sz) => {
        const geo = new T.IcosahedronGeometry(rad, 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
          const len = Math.hypot(vx, vy, vz) || 1;
          const nx = vx / len, ny = vy / len, nz = vz / len;
          const f1 = Math.abs(Math.sin(nx * 5.2 + ny * 3.7 + phase));
          const f2 = Math.abs(Math.cos(ny * 6.4 - nz * 4.8 + phase * 1.7));
          const f3 = Math.sin(nz * 8.1 + nx * 6.3 - phase * 0.9);
          const disp = 0.72 + f1 * 0.24 + f2 * 0.20 + f3 * 0.11;
          pos.setXYZ(i, vx * disp * sx, vy * disp * sy, vz * disp * sz);
        }
        geo.computeVertexNormals();
        return geo;
      };

      const spreadR = opts.spreadRadius || 0.34;
      const wadCount = opts.count || (4 + Math.floor(rn() * 3)); // 4~6 颗
      const placedCircles = [];

      // 先放 1 张半展开折角笔记本废纸，记录其安全占地区域，防止纸团穿进纸片里！
      const sx0 = (rn() - 0.5) * 0.14, sz0 = (rn() - 0.5) * 0.14;
      const sheetGeo = new T.PlaneGeometry(0.17, 0.21, 6, 8);
      const sp = sheetGeo.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        const px = sp.getX(i), py = sp.getY(i);
        const fold = Math.abs(Math.sin(px * 22 + py * 14 + seed)) * 0.012 + Math.max(0, (px + py - 0.05)) * 0.22;
        sp.setZ(i, fold);
      }
      sheetGeo.computeVertexNormals();
      const sheetM = mesh(sheetGeo, linedPaperMat, detailG, true, true);
      sheetM.rotation.x = -Math.PI * 0.5;
      sheetM.rotation.z = rn() * TAU;
      sheetM.position.set(sx0, 0.003, sz0);
      placedCircles.push({ x: sx0, z: sz0, r: 0.135 });

      // 逐颗排斥采样放置揉皱纸团（强制与所有已有纸团和纸片保持 >= 0.018m 安全间距，并逐颗精确贴地！）
      for (let i = 0; i < wadCount; i++) {
        const rad = 0.032 + rn() * 0.020;
        const sx = 0.92 + rn() * 0.26, sy = 0.76 + rn() * 0.18, sz = 0.92 + rn() * 0.26;
        const boundR = rad * Math.max(sx, sz) * 1.25;
        let wx = 0, wz = 0, found = false;
        for (let tries = 0; tries < 60; tries++) {
          const ang = rn() * TAU;
          const dist = (0.20 + rn() * 0.80) * spreadR;
          const cx = Math.cos(ang) * dist, cz = Math.sin(ang) * dist;
          let ok = true;
          for (const c of placedCircles) {
            if (Math.hypot(cx - c.x, cz - c.z) < boundR + c.r + 0.018) { ok = false; break; }
          }
          if (ok) { wx = cx; wz = cz; found = true; break; }
        }
        if (!found) continue;
        placedCircles.push({ x: wx, z: wz, r: boundR });
        const mat = (i % 3 === 1) ? newsMat : linedPaperMat;
        const m = mesh(makeCrumpledBall(rad, rn() * 10, sx, sy, sz), mat, mainG, true, true);
        m.position.set(wx, 0.05, wz);
        m.rotation.set(rn() * TAU, rn() * TAU, rn() * TAU);
        // 单独贴地，确保不同大小的纸团 100% 各自着地 0 悬空！
        const mb = HKP.exactWorldBounds(m);
        if (isFinite(mb.minY)) m.position.y -= mb.minY;
      }
      root.userData.colliders = [{ id: 'paperwad_none', kind: 'none' }];

    } else if (variant === 'bookStack') {
      // 5 本错落叠放旧书（带白纸页内凹层次与多彩硬壳封面）
      const bCols = [0x3c5a74, 0x8c3a32, 0x42684a, 0xb88c38, 0x4e425a];
      const pageMat = HKP.makeWeatheredMat(0xe8e0c8, { seed: 938, weathering: effW, style: 'paper', noSnow: true });
      let y = 0;
      bCols.forEach((hex, i) => {
        const bh = 0.034 + (i % 2) * 0.008;
        const bw = 0.23 - i * 0.008, bd = 0.165 - i * 0.004;
        const bg = group(mainG, 0, y + bh * 0.5, 0);
        bg.rotation.y = (i % 2 === 0 ? 1 : -1) * (0.06 + i * 0.04);
        const cMat = HKP.makeWeatheredMat(hex, { seed: 940 + i, weathering: effW, style: 'fabric', noSnow: true });
        // 上下封面 + 书脊 + 内凹书页芯
        box(bg, cMat, 0, bh * 0.44, 0, bw, 0.005, bd, true);
        box(bg, cMat, 0, -bh * 0.44, 0, bw, 0.005, bd, true);
        box(bg, cMat, -bw * 0.49, 0, 0, 0.006, bh, bd, true);
        box(bg, pageMat, 0.003, 0, 0, bw - 0.012, bh - 0.010, bd - 0.010, false);
        y += bh;
      });
      root.userData.colliders = [
        { id: 'book_stack', kind: 'solid', shape: 'obb', box: [-0.125, 0.125, 0, y + 0.005, -0.095, 0.095] },
      ];

    } else if (variant === 'cardboardPile') {
      // 麻绳十字捆扎的旧纸箱/报纸回收捆
      for (let i = 0; i < 6; i++) {
        rounded(mainG, i % 2 === 0 ? cardMat : newsMat, 0, 0.02 + i * 0.042, 0, 0.42, 0.038, 0.30, 0.004);
      }
      // 十字麻绳捆绑带 + 顶部提结
      box(detailG, twineMat, 0, 0.13, 0, 0.435, 0.258, 0.012, false);
      box(detailG, twineMat, 0, 0.13, 0, 0.012, 0.258, 0.315, false);
      root.userData.colliders = [
        { id: 'cardboard_pile', kind: 'solid', shape: 'obb', box: [-0.218, 0.218, 0, 0.26, -0.158, 0.158] },
      ];

    } else if (variant === 'umbrella') {
      // 日系透明长柄塑料伞（半开撑地，透明伞面 + 8 根伞骨 + 白色弯钩柄）
      const clearVinyl = HKP.makeWeatheredMat(0xdce6ea, { seed: 948, weathering: effW * 0.6, style: 'glass', transparent: true, opacity: 0.50, noSnow: true, side: T.DoubleSide });
      const whiteHandle = HKP.makeWeatheredMat(0xece8dc, { seed: 949, weathering: effW, style: 'plastic', noSnow: true });
      const ug = group(mainG, 0, 0.38, 0);
      ug.rotation.z = 0.72;
      // 透明八角圆锥伞面 + 8 根细钢伞骨
      const canopy = mesh(new T.ConeGeometry(0.46, 0.22, 8, 1, true), clearVinyl, ug, false, true);
      canopy.position.y = 0.26;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU;
        cylinder(detailG, rimMat, [0, 0.36, 0], [Math.cos(a) * 0.46, 0.15, Math.sin(a) * 0.46], 0.004, 4);
      }
      // 中轴长杆 + J 形白色塑料弯钩柄
      cylinder(ug, rimMat, [0, -0.44, 0], [0, 0.42, 0], 0.007, 8);
      curve(ug, whiteHandle, [[0, -0.42, 0], [0, -0.52, 0], [0.05, -0.56, 0], [0.10, -0.51, 0]], 0.012, 8, 6);
      // 同步让伞骨跟随 ug（挂到 ug 内）
      detailG.children.slice().forEach(c => ug.add(c));
      // 伞面按 4 段等比例收分圆台贴合（避免单根最大径长圆柱在倾斜态过胖 16cm）
      const _umbConeYs = [0.15, 0.205, 0.26, 0.315, 0.37];
      const _umbConeRs = [0.46, 0.3525, 0.245, 0.1375, 0.030];
      const _umbCanopyCols = [];
      for (let _ci = 0; _ci < 4; _ci++) {
        _umbCanopyCols.push(HKP.colliderCylinder(
          `umbrella_canopy_${_ci}`,
          [0, _umbConeYs[_ci], 0], [0, _umbConeYs[_ci + 1], 0], _umbConeRs[_ci],
          { radiusBottom: _umbConeRs[_ci], radiusTop: _umbConeRs[_ci + 1], node: ug }
        ));
      }
      root.userData.colliders = [
        HKP.colliderCapsule('umbrella_shaft', [0, -0.54, 0], [0, 0.42, 0], 0.018, { node: ug }),
        ..._umbCanopyCols,
        ...HKP.colliderFromCurve([[0, -0.42, 0], [0, -0.52, 0], [0.05, -0.56, 0], [0.10, -0.51, 0]], 0.014, { id: 'umbrella_handle', segments: 3, node: ug }),
      ];

    } else {
      // pottedPlant（街边经典红陶花盆 + 接水托盘 + 黑土，可自由与植物包叠放）
      cylinder(detailG, terraMat, [0, 0, 0], [0, 0.032, 0], 0.15, 18); // 接水盘
      mesh(new T.CylinderGeometry(0.165, 0.115, 0.24, 18), terraMat, mainG, true, true).position.y = 0.15;
      const rimT = torus(mainG, terraMat, 0, 0.265, 0, 0.162, 0.020, 20); rimT.rotation.x = Math.PI * 0.5;
      cylinder(detailG, soilMat, [0, 0.24, 0], [0, 0.274, 0], 0.150, 16);
      root.userData.colliders = [
        HKP.colliderCylinder('saucer', [0, 0, 0], [0, 0.034, 0], 0.152),
        HKP.colliderCylinder('pot', [0, 0.03, 0], [0, 0.28, 0], 0.174, { radiusTop: 0.175, radiusBottom: 0.118 }),
      ];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { main: mainG, detail: detailG }, 'containers_debris/debrisScatter', seed, weathering);
  }

  HKP.registerPack({
    id: 'containers_debris',
    label: '容器与日常小件包',
    description: '底层通用容器与日常仓储小件：箱筐储液箱、桶锥垃圾箱、酒窖橡木桶/珈琲豆袋、清扫工具/废纸回收、街角生活散件',
    defaultEnabled: true,
    items: [
      {
        id: 'cratesAndBoxes', fnName: 'buildCratesAndBoxes', label: '箱筐与储液箱（6 款·复用牛乳/蔬果）',
        variants: ['comboScene', 'woodCrate', 'beerCrate', 'cardboardBox', 'produceCrate', 'jerryCan', 'milkBox'], approxSize: [0.84, 0.68, 0.44],
        parts: ['frame', 'body', 'lid', 'contents'], wearLevel: 'L2', mountType: 'ground',
        variantMountTypes: { woodCrate: 'ground', beerCrate: 'ground', cardboardBox: 'ground', produceCrate: 'ground', jerryCan: 'ground', milkBox: 'wall' },
        usageNote: '木箱、红啤酒筐、货运纸箱、蔬果筐（复用 produceItems）、红煤油桶、光坂牛乳箱（复用 bottlesAndCans 牛乳瓶）。',
      },
      {
        id: 'utilityBins', fnName: 'buildUtilityBins', label: '桶锥 / 分类垃圾箱 / 油桶（6 款）',
        variants: ['comboScene', 'trashBin', 'trafficCone', 'hollowBucket', 'streetBin', 'polyBin', 'oilDrum'], approxSize: [0.58, 0.90, 0.40],
        parts: ['body', 'lid', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '带盖铁皮垃圾桶（内腔复用废纸团/旧报纸）、安全锥、塑料提水桶（供户外洗手池复用）、分类垃圾箱、蓝塑料桶、200L 油桶。',
      },
      {
        id: 'cellarStorageItems', fnName: 'buildCellarStorageItems', label: '酒窖仓储单品（橡木酒桶 / 珈琲豆袋）',
        variants: ['comboScene', 'standingBarrel', 'horizontalBarrel', 'burlapSack'], approxSize: [0.76, 0.72, 0.56],
        parts: ['barrel', 'water', 'sack'], wearLevel: 'L3', mountType: 'ground',
        usageNote: '合并统一高精橡木酒桶（立式龙头 / 立式储酒 / 卧式木架）与粗麻珈琲豆袋（平放 / 敞口），供地下室酒窖组合直接复用。',
      },
      {
        id: 'cleaningAndPaper', fnName: 'buildCleaningAndPaper', label: '清扫工具与废纸回收（6 款小件）',
        variants: ['comboScene', 'soapNet', 'woodenMop', 'scrubBrush', 'newspaper', 'paperWad', 'cardboardPile'], approxSize: [0.44, 1.22, 0.32],
        parts: ['main', 'detail'], wearLevel: 'L2', mountType: 'ground',
        usageNote: '合并校园清扫小件（网兜柠檬肥皂 / 木柄拖把 / 毛刷抹布）与废纸回收小件（日文旧报纸 / 废纸团 / 麻绳纸板捆），供洗手池与垃圾桶复用。',
      },
      {
        id: 'debrisScatter', fnName: 'buildDebrisScatter', label: '街角生活散件（旧书堆 / 塑料伞 / 花盆 / 轮胎）',
        variants: ['comboScene', 'bookStack', 'umbrella', 'pottedPlant', 'tire', 'fireExtinguisher', 'mailLetter'], approxSize: [0.68, 0.68, 0.46],
        parts: ['main', 'detail'], wearLevel: 'L1', mountType: 'ground',
        variantMountTypes: { bookStack: 'surface', umbrella: 'ground', pottedPlant: 'ground', tire: 'ground' },
        usageNote: '纯街角/门廊日常散件：旧书堆、透明长柄塑料伞、红陶花盆、胎纹废轮胎。',
      },
    ],
  }, {
    buildCratesAndBoxes,
    buildUtilityBins,
    buildCellarStorageItems: (p, o) => HKP.buildCellarStorageItems(p, o),
    buildCleaningAndPaper: (p, o) => HKP.buildCleaningAndPaper(p, o),
    buildDebrisScatter,
  });
})();

// Pack 02 Extensions: cellarStorageItems + cleaningAndPaper
(function extendContainersDebrisPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;
  const {
    _wbRng,
    _psRng, _psMetalTex, _psSteelSlideTex, _psWoodTex, _psStoneTex, _psLeafyVine, _psTag,
    _slRng, _slMetalTex, _slWoodTex, _slLacquerTex, _slStoneTex, _slLeafyVine, _slGlowSprite, _slTag,
    _iwRng, _iwPlankTex, _iwMetalTex, _iwTag,
    _aRng, _toonMat, buildMilkBottle,
    _createBarrelMeshRig, buildCellarOakBarrel, _COFFEE_ORIGINS, _createSculptedBurlapSack, buildCoffeeBurlapSack,
  } = window._HKPackHelpers || {};
  function buildPaperAndTrash(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.30;
    const variant = opts.variant || 'newspaper';
    const tier = HKP.getWearTier(weathering);
    const rn = _aRng(seed * 41 + variant.length * 13);
    const root = HKP.createPropRoot(parent, opts, `prop_paperTrash_${variant}_t${tier}`);
    const mainG = new T.Group(); mainG.name = 'main'; root.add(mainG);
    const detailG = new T.Group(); detailG.name = 'detail'; root.add(detailG);

    if (variant === 'newspaper') {
      const nMat = HKP.makePrintMat(`hikari_news_${tier}`, 256, 192, (g, w, h) => {
        g.fillStyle = tier >= 2 ? '#d6ccb4' : '#ebe4d2'; g.fillRect(0, 0, w, h);
        g.fillStyle = '#24282c'; g.fillRect(12, 12, w - 24, 26);
        g.fillStyle = '#f2ece0'; g.font = 'bold 18px sans-serif'; g.textAlign = 'center';
        g.fillText('光 坂 新 聞 · 朝刊', w * 0.5, 31);
        g.fillStyle = '#3c4044';
        for (let r = 0; r < 6; r++) {
          g.fillRect(14, 48 + r * 20, w * 0.44, 6);
          g.fillRect(14, 57 + r * 20, w * 0.38, 4);
        }
        g.fillStyle = '#6e767c'; g.fillRect(w * 0.54, 48, w * 0.38, 64);
        g.fillStyle = '#3c4044';
        for (let r = 0; r < 3; r++) g.fillRect(w * 0.54, 122 + r * 16, w * 0.38, 5);
      }, { noSnow: true, side: T.DoubleSide });
      // 两张微错位折叠报纸
      for (let i = 0; i < 2; i++) {
        const pg = new T.Mesh(new T.BoxGeometry(0.30, 0.005, 0.22), nMat);
        pg.position.set((i - 0.5) * 0.014, 0.003 + i * 0.0055, (i - 0.5) * 0.010);
        pg.rotation.y = (i - 0.5) * 0.14;
        pg.castShadow = true; pg.receiveShadow = true;
        mainG.add(pg);
      }
      root.userData.colliders = [{ id: 'newspaper_stack', kind: 'solid', shape: 'obb', box: [-0.16, 0.16, 0, 0.014, -0.12, 0.12] }];

    } else if (variant === 'paperWad') {
      // 揉皱废纸团（多面皱折白纸球 + 局部折角印刷纹）
      const wadMat = _toonMat(tier >= 2 ? 0xcac2ae : 0xeae4d6, { seed: seed + 17 });
      const geo = new T.IcosahedronGeometry(0.042, 1);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const s = 0.78 + rn() * 0.42;
        pos.setXYZ(i, vx * s, vy * s * 0.86, vz * s);
      }
      geo.computeVertexNormals();
      const wad = new T.Mesh(geo, wadMat);
      wad.position.y = 0.036;
      wad.castShadow = true; wad.receiveShadow = true;
      mainG.add(wad);
      root.userData.colliders = [HKP.colliderSphere('paper_wad', [0, 0.036, 0], 0.044)];

    } else {
      // cardboardPile（麻绳十字捆扎旧瓦楞纸板回收捆）
      const cbMat = HKP.makeWeatheredMat(0xb68b58, { seed: seed + 5, weathering, style: 'wood' });
      const cbDark = HKP.makeWeatheredMat(0x8e683e, { seed: seed + 6, weathering, style: 'wood' });
      const twineMat = _toonMat(0xd6c49a, { seed: seed + 9 });
      for (let i = 0; i < 6; i++) {
        const slab = new T.Mesh(new T.BoxGeometry(0.42 + (rn() - 0.5) * 0.03, 0.016, 0.30 + (rn() - 0.5) * 0.025), i % 2 === 0 ? cbMat : cbDark);
        slab.position.set((rn() - 0.5) * 0.012, 0.008 + i * 0.0175, (rn() - 0.5) * 0.010);
        slab.rotation.y = (rn() - 0.5) * 0.06;
        slab.castShadow = true; slab.receiveShadow = true;
        mainG.add(slab);
      }
      const H = 6 * 0.0175;
      // 十字麻绳捆绑 + 顶部绳结
      const strapX = new T.Mesh(new T.BoxGeometry(0.44, H + 0.008, 0.010), twineMat);
      strapX.position.y = H * 0.5; detailG.add(strapX);
      const strapZ = new T.Mesh(new T.BoxGeometry(0.010, H + 0.008, 0.32), twineMat);
      strapZ.position.y = H * 0.5; detailG.add(strapZ);
      const knot = new T.Mesh(new T.SphereGeometry(0.013, 8, 6), twineMat);
      knot.position.y = H + 0.006; detailG.add(knot);
      root.userData.colliders = [{ id: 'cardboard_pile', kind: 'solid', shape: 'obb', box: [-0.22, 0.22, 0, H + 0.01, -0.16, 0.16] }];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { main: mainG, detail: detailG }, 'atomic_components/paperAndTrash', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 4. 校园清扫小组件（cleaningTools · 4 态旧化）
  //    variants: soapNet | woodenMop | scrubBrush
  // --------------------------------------------------------------------------
  function buildCleaningTools(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.25;
    const variant = opts.variant || 'soapNet';
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, `prop_cleanTool_${variant}_t${tier}`);
    const mainG = new T.Group(); mainG.name = 'main'; root.add(mainG);
    const detailG = new T.Group(); detailG.name = 'detail'; root.add(detailG);

    if (variant === 'soapNet') {
      // 昭和校园标志性：橘红塑料网兜 + 柠檬黄肥皂块（4 态随使用缩小与褪色）
      const sc = tier === 0 ? 1.0 : tier === 1 ? 0.90 : tier === 2 ? 0.76 : 0.62;
      const soapMat = _toonMat(tier >= 3 ? 0xc2b26e : tier >= 2 ? 0xdec85e : 0xf4dc52, { seed: seed + 3 });
      const soapGeo = new T.SphereGeometry(0.036 * sc, 14, 10);
      soapGeo.scale(1.18, 0.72, 0.78);
      const soap = new T.Mesh(soapGeo, soapMat);
      soap.position.y = 0.038;
      soap.castShadow = true;
      mainG.add(soap);

      // 橘红色菱形塑料网兜纹理
      const netMat = HKP.makePrintMat(`soap_net_${tier}`, 96, 96, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = tier >= 3 ? 'rgba(182,82,48,0.88)' : 'rgba(232,96,42,0.92)';
        g.lineWidth = 3.5;
        for (let i = -w; i < w * 2; i += 14) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
          g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke();
        }
      }, { noSnow: true, transparent: true, side: T.DoubleSide });
      const netBag = new T.Mesh(new T.CylinderGeometry(0.012, 0.044 * sc, 0.095, 14, 1, true), netMat);
      netBag.position.y = 0.056;
      detailG.add(netBag);
      // 束口与挂环
      const tieMat = _toonMat(tier >= 3 ? 0x9c4828 : 0xe25824);
      const neck = new T.Mesh(new T.CylinderGeometry(0.008, 0.012, 0.022, 10), tieMat);
      neck.position.y = 0.106; detailG.add(neck);
      const loop = new T.Mesh(new T.TorusGeometry(0.022, 0.0032, 8, 16), tieMat);
      loop.position.y = 0.135; detailG.add(loop);

      root.userData.colliders = [HKP.colliderSphere('soap_net', [0, 0.048, 0], 0.046)];

    } else if (variant === 'woodenMop') {
      // 校园木柄棉线拖把（1.18m 榉木长柄 + 镀锌夹头 + 蓬松棉线拖把头，4 态渐脏与松散）
      const woodMat = HKP.makeWeatheredMat(tier >= 3 ? 0x6e5438 : 0xb48a58, { seed: seed + 11, weathering, style: 'wood' });
      const metalMat = HKP.makeWeatheredMat(tier >= 3 ? 0x7a4832 : 0x8e969c, { seed: seed + 12, weathering, style: 'metal' });
      const yarnCol = tier === 0 ? 0xebe6d8 : tier === 1 ? 0xd2cbb8 : tier === 2 ? 0xa49b88 : 0x766c5a;
      const yarnMat = _toonMat(yarnCol, { seed: seed + 13 });

      const pole = new T.Mesh(new T.CylinderGeometry(0.013, 0.014, 1.14, 10), woodMat);
      pole.position.y = 0.64; pole.castShadow = true;
      mainG.add(pole);
      // 顶部塑料挂帽
      const tipCap = new T.Mesh(new T.CylinderGeometry(0.015, 0.015, 0.036, 10), _toonMat(0x2d6896));
      tipCap.position.y = 1.21; detailG.add(tipCap);
      // 镀锌金属夹头
      const clamp = new T.Mesh(new T.BoxGeometry(0.145, 0.036, 0.032), metalMat);
      clamp.position.y = 0.095; clamp.castShadow = true;
      detailG.add(clamp);
      // 多束散开棉线拖把头
      for (let i = -3; i <= 3; i++) {
        const strand = new T.Mesh(new T.CylinderGeometry(0.012, 0.022, 0.11, 8), yarnMat);
        strand.position.set(i * 0.021, 0.052, ((i & 1) ? 0.008 : -0.008));
        strand.rotation.z = -i * 0.06;
        strand.castShadow = true;
        detailG.add(strand);
      }
      root.userData.colliders = [
        HKP.colliderCylinder('mop_handle', [0, 0.08, 0], [0, 1.22, 0], 0.018),
        { id: 'mop_head', kind: 'solid', shape: 'obb', box: [-0.09, 0.09, 0, 0.11, -0.04, 0.04] },
      ];

    } else {
      // scrubBrush（木柄硬毛刷 + 折叠红线学校抹布 ぞうきん）
      const woodMat = HKP.makeWeatheredMat(tier >= 3 ? 0x6b5136 : 0xb88f5a, { seed: seed + 21, weathering, style: 'wood' });
      const bristleMat = _toonMat(tier >= 2 ? 0x7e6d52 : 0xcab486, { seed: seed + 22 });
      const ragMat = HKP.makePrintMat(`school_rag_${tier}`, 128, 128, (g, w, h) => {
        g.fillStyle = tier === 0 ? '#f0ece0' : tier === 1 ? '#dcd5c4' : tier === 2 ? '#b6ae9a' : '#8a826e';
        g.fillRect(0, 0, w, h);
        // 经典红线十字缝线（日本学校ぞうきん标志）
        g.strokeStyle = tier >= 3 ? '#7c3c36' : '#c44238';
        g.lineWidth = 3;
        g.setLineDash([7, 5]);
        g.strokeRect(10, 10, w - 20, h - 20);
        g.beginPath(); g.moveTo(10, 10); g.lineTo(w - 10, h - 10); g.moveTo(w - 10, 10); g.lineTo(10, h - 10); g.stroke();
      }, { noSnow: true });

      // 折叠抹布
      const rag = new T.Mesh(new T.BoxGeometry(0.145, 0.014, 0.125), ragMat);
      rag.position.set(0.025, 0.007, 0); rag.rotation.y = 0.12;
      rag.castShadow = true; rag.receiveShadow = true;
      detailG.add(rag);
      // 木柄硬毛刷叠放在抹布一侧
      const brHead = new T.Mesh(new T.BoxGeometry(0.115, 0.016, 0.048), woodMat);
      brHead.position.set(-0.02, 0.036, -0.01); brHead.rotation.y = -0.22; brHead.castShadow = true;
      mainG.add(brHead);
      const bristles = new T.Mesh(new T.BoxGeometry(0.108, 0.022, 0.042), bristleMat);
      bristles.position.set(-0.02, 0.019, -0.01); bristles.rotation.y = -0.22;
      mainG.add(bristles);

      root.userData.colliders = [
        { id: 'cloth_rag', kind: 'solid', shape: 'obb', node: rag, box: [-0.073, 0.073, -0.007, 0.007, -0.063, 0.063] },
        { id: 'brush_wood', kind: 'solid', shape: 'obb', node: brHead, box: [-0.058, 0.058, -0.028, 0.009, -0.024, 0.024] },
      ];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { main: mainG, detail: detailG }, 'atomic_components/cleaningTools', seed, weathering);
  }

  if (typeof HKP.buildMilkBottle !== 'function') HKP.buildMilkBottle = buildMilkBottle;
  HKP.buildPaperAndTrash = buildPaperAndTrash;
  HKP.buildCleaningTools = buildCleaningTools;
})();

// ----------------------------------------------------------------------------
// 5. 统一路由小组件入口：
//    - buildCellarStorageItems: 橡木酒桶 (spigotBarrel/plainBarrel/horizontalBarrel) + 珈琲豆袋 (lyingFlat/standingOpen)
//    - buildCleaningAndPaper:   校园清扫 (soapNet/woodenMop/scrubBrush) + 废纸回收 (newspaper/paperWad/cardboardPile)
// ----------------------------------------------------------------------------
(function registerUnifiedAtomicRouters() {
  const HKP = window.HKProps;
  if (!HKP) return;

  HKP.buildCellarStorageItems = function buildCellarStorageItems(parent, opts = {}) {
    const v = opts.variant || 'standingBarrel';
    const seed = opts.seed ?? 101;
    if (v === 'burlapSack' || v === 'lyingFlat' || v === 'standingOpen') {
      const pose = (v === 'lyingFlat' || v === 'standingOpen')
        ? v
        : (opts.pose || ((Math.abs(Math.floor(seed)) % 2 === 0) ? 'lyingFlat' : 'standingOpen'));
      const out = HKP.buildCoffeeBurlapSack(parent, Object.assign({}, opts, { variant: pose }));
      if (out && out.root && typeof HKP.setBuoyancy === 'function') {
        HKP.setBuoyancy(out.root, { seed, enabled: false, buoyancyClass: 'heavy_sink' });
      }
      return out;
    }
    if (v === 'standingBarrel') {
      const bv = (opts.hasSpigot === true) ? 'spigotBarrel'
        : (opts.hasSpigot === false) ? 'plainBarrel'
        : ((Math.abs(Math.floor(seed)) % 2 === 0) ? 'spigotBarrel' : 'plainBarrel');
      const out = HKP.buildCellarOakBarrel(parent, Object.assign({}, opts, { variant: bv }));
      if (out && out.root && typeof HKP.setBuoyancy === 'function') {
        HKP.setBuoyancy(out.root, { seed, buoyancyClass: 'hollow_float', draft: 0.34, bobAmp: 0.026, tiltAmp: 0.24, driftAmp: 0.11, freq: 1.25, maxRise: 2.35, height: 0.80, radius: 0.34 });
      }
      return out;
    }
    const out = HKP.buildCellarOakBarrel(parent, opts);
    if (out && out.root && typeof HKP.setBuoyancy === 'function') {
      HKP.setBuoyancy(out.root, { seed, buoyancyClass: 'hollow_float', draft: 0.32, bobAmp: 0.026, tiltAmp: 0.24, driftAmp: 0.11, freq: 1.25, maxRise: 2.35, height: 0.80, radius: 0.34 });
    }
    return out;
  };

  HKP.buildCleaningAndPaper = function buildCleaningAndPaper(parent, opts = {}) {
    const v = opts.variant || 'soapNet';
    if (v === 'newspaper' || v === 'paperWad' || v === 'cardboardPile') {
      return HKP.buildPaperAndTrash(parent, opts);
    }
    return HKP.buildCleaningTools(parent, opts);
  };
})();
// ============================================================================
// [HERO REBUILD v2] cleaning_paper_hero.js — 清扫工具与废纸回收（6 款高精重制 + 真 3D 废土态）
//   完好态 vs 废土态具备显著 3D 物理形态差异（塌陷/翘角/断绳/散乱/霉变/浸水变形），绝不敷衍换色！
// ============================================================================
(function installHKCleaningPaperHero() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _rng(seed) {
    let s = (Math.floor(seed) || 101) >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function makeCanvasMat(key, w, h, drawFn, extra = {}) {
    if (typeof HKP.makePrintMat === 'function') {
      const m = HKP.makePrintMat(key, w, h, drawFn, extra);
      if (extra.transparent) m.transparent = true;
      if (extra.alphaTest) m.alphaTest = extra.alphaTest;
      if (extra.side) m.side = extra.side;
      return m;
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    drawFn(ctx, w, h);
    const tex = new T.CanvasTexture(c);
    tex.colorSpace = T.SRGBColorSpace;
    tex.needsUpdate = true;
    return HKP.makeToonMat(Object.assign({ map: tex }, extra));
  }

  function buildCleaningAndPaperHero(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.25;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w' : 'c';
    const variant = opts.variant || 'soapNet';
    const rn = _rng(seed * 41 + 17);

    const root = HKP.createPropRoot(parent, opts, `cleaningPaper_${variant}`, 'containers_debris/cleaningAndPaper');
    root.userData.__hkAllowGuardedFlatten = true;

    const mainG = new T.Group(); mainG.name = 'main'; root.add(mainG);
    const detailG = new T.Group(); detailG.name = 'detail'; root.add(detailG);
    const cols = [];

    // ------------------------------------------------------------------------
    // 1. soapNet — 昭和校园网兜柠檬肥皂（完好饱满悬垂 / 废土干裂萎缩塌陷歪斜）
    // ------------------------------------------------------------------------
    if (variant === 'soapNet') {
      const netColor = (Math.floor(seed) % 2 === 0) ? '#e85a2a' : '#d63e38';
      const soapMat = makeCanvasMat(`hero_soap_v2_${wTag}_${seed % 3}`, 256, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#b5aa72' : '#f7e45b');
        grd.addColorStop(0.55, isWaste ? '#948956' : '#efd23c');
        grd.addColorStop(1, isWaste ? '#6d6540' : '#dcba28');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? 'rgba(65,58,34,0.65)' : 'rgba(205,165,25,0.45)';
        g.lineWidth = 3; g.strokeRect(24, 24, w - 48, h - 48);
        g.fillStyle = isWaste ? 'rgba(72,64,34,0.7)' : 'rgba(195,148,18,0.65)';
        g.font = 'bold 26px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText('レモン石鹸', w * 0.5, h * 0.5);
        if (isWaste) {
          // 干裂深纹 + 碱霜白斑
          g.fillStyle = 'rgba(225,222,205,0.52)';
          for (let i = 0; i < 8; i++) {
            g.beginPath(); g.arc(25 + i * 30, 30 + (i % 3) * 32, 14 + (i % 4) * 5, 0, Math.PI * 2); g.fill();
          }
          g.strokeStyle = 'rgba(48,40,22,0.85)'; g.lineWidth = 2.5;
          for (let i = 0; i < 9; i++) {
            g.beginPath(); g.moveTo(18 + i * 26, 12); g.lineTo(32 + i * 24, 64); g.lineTo(20 + i * 28, 114); g.stroke();
          }
        }
      });

      // 肥皂本体：废土态明显萎缩、干裂凹陷变形
      const soapGeo = new T.SphereGeometry(1, 28, 20);
      soapGeo.scale(isWaste ? 0.034 : 0.044, isWaste ? 0.022 : 0.030, isWaste ? 0.018 : 0.025);
      if (isWaste) {
        const sp = soapGeo.attributes.position;
        for (let i = 0; i < sp.count; i++) {
          const x = sp.getX(i), y = sp.getY(i), z = sp.getZ(i);
          const dent = Math.sin(x * 90 + seed) * Math.cos(y * 85) * 0.004;
          sp.setXYZ(i, x * (0.92 + dent * 8), y + dent, z);
        }
        soapGeo.computeVertexNormals();
      }
      const soapMesh = new T.Mesh(soapGeo, soapMat);
      soapMesh.position.set(isWaste ? 0.004 : 0, isWaste ? 0.026 : 0.040, 0);
      if (isWaste) soapMesh.rotation.set(0.35, 0.4, -0.45);
      soapMesh.castShadow = true; soapMesh.receiveShadow = true;
      mainG.add(soapMesh);

      const netMat = makeCanvasMat(`hero_soapnet_v2_${netColor}_${wTag}`, 256, 256, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.strokeStyle = isWaste ? '#7d4534' : netColor;
        g.lineWidth = 6.5;
        const step = 24;
        for (let i = -h; i < w + h; i += step) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
          g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke();
        }
        if (isWaste) {
          // 破洞撕裂感（擦除局部网格）
          g.clearRect(84, 110, 44, 36);
        }
      }, { transparent: true, alphaTest: 0.25, side: T.DoubleSide });

      const pouchPts = isWaste
        ? [
            new T.Vector2(0.002, 0.003), new T.Vector2(0.036, 0.008),
            new T.Vector2(0.048, 0.020), new T.Vector2(0.044, 0.036),
            new T.Vector2(0.030, 0.056), new T.Vector2(0.014, 0.076),
            new T.Vector2(0.009, 0.092),
          ]
        : [
            new T.Vector2(0.002, 0.004), new T.Vector2(0.032, 0.010),
            new T.Vector2(0.048, 0.026), new T.Vector2(0.052, 0.042),
            new T.Vector2(0.046, 0.060), new T.Vector2(0.028, 0.078),
            new T.Vector2(0.011, 0.098), new T.Vector2(0.008, 0.112),
          ];
      const pouchGeo = new T.LatheGeometry(pouchPts, 28);
      pouchGeo.scale(1.0, 1.0, 0.68);
      if (isWaste) {
        // 网袋松垮歪斜塌陷
        const pp = pouchGeo.attributes.position;
        for (let i = 0; i < pp.count; i++) {
          const y = pp.getY(i);
          pp.setX(i, pp.getX(i) + Math.pow(y / 0.092, 1.5) * 0.022);
          pp.setZ(i, pp.getZ(i) + Math.sin(y * 55) * 0.005);
        }
        pouchGeo.computeVertexNormals();
      }
      const pouchMesh = new T.Mesh(pouchGeo, netMat);
      pouchMesh.castShadow = true;
      detailG.add(pouchMesh);

      const clipMat = HKP.makeWeatheredMat(isWaste ? 0x766c5c : 0xf4efe4, { seed: seed + 3, weathering, style: 'plastic', noSnow: true });
      const topX = isWaste ? 0.022 : 0;
      const topY = isWaste ? 0.092 : 0.112;
      const topCollar = new T.Mesh(new T.CylinderGeometry(0.010, 0.011, 0.014, 16), clipMat);
      topCollar.position.set(topX, topY, 0);
      if (isWaste) topCollar.rotation.z = -0.42;
      detailG.add(topCollar);

      const loopCurve = isWaste
        ? new T.CatmullRomCurve3([
            new T.Vector3(topX, topY + 0.004, 0),
            new T.Vector3(topX + 0.024, topY + 0.018, 0.012),
            new T.Vector3(topX + 0.044, topY - 0.002, 0.018),
            new T.Vector3(topX + 0.022, topY - 0.016, 0.006),
            new T.Vector3(topX + 0.004, topY + 0.002, 0),
          ])
        : new T.CatmullRomCurve3([
            new T.Vector3(-0.004, topY + 0.006, 0),
            new T.Vector3(-0.018, topY + 0.033, 0),
            new T.Vector3(0, topY + 0.056, 0),
            new T.Vector3(0.018, topY + 0.033, 0),
            new T.Vector3(0.004, topY + 0.006, 0),
          ]);
      detailG.add(new T.Mesh(new T.TubeGeometry(loopCurve, 20, 0.0026, 8, false), clipMat));
      cols.push(HKP.colliderSphere('soap_body', [0, 0.042, 0], 0.052));
      const _soapHanger = HKP.colliderFromNode(detailG, { id: 'soap_net_hanger', kind: 'solid', pad: 0.002 });
      if (_soapHanger) cols.push(_soapHanger);
    }

    // ------------------------------------------------------------------------
    // 2. woodenMop — 昭和木柄棉线拖把（废土态：木柄斜断两截 + 重锈夹头 + 散乱发黑断棉线）
    // ------------------------------------------------------------------------
    else if (variant === 'woodenMop') {
      const woodMat = makeCanvasMat(`hero_mop_wood_v2_${wTag}_${seed % 3}`, 128, 256, (g, w, h) => {
        g.fillStyle = isWaste ? '#5c4a38' : '#c89e68';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? 'rgba(32,22,14,0.65)' : 'rgba(138,94,46,0.38)';
        g.lineWidth = 2;
        for (let x = 6; x < w; x += 11) {
          g.beginPath(); g.moveTo(x, 0);
          g.bezierCurveTo(x + 4, h * 0.35, x - 4, h * 0.65, x + 1, h); g.stroke();
        }
      });
      const metalMat = HKP.makeWeatheredMat(isWaste ? 0x5c3622 : 0x9fa8b0, { seed: seed + 11, weathering, style: 'metal', noSnow: true });
      const capMat = HKP.makeWeatheredMat(isWaste ? 0x5c241e : 0xc83e32, { seed: seed + 13, weathering, style: 'plastic', noSnow: true });
      const yarnMat = makeCanvasMat(`hero_mop_yarn_v2_${wTag}`, 128, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#7a7262' : '#f2ede0');
        grd.addColorStop(0.55, isWaste ? '#4c463c' : '#e4dcc9');
        grd.addColorStop(1, isWaste ? '#29251f' : '#cfc5b0');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
      });

      let brokenG = null;
      if (!isWaste) {
        const handle = new T.Mesh(new T.CylinderGeometry(0.013, 0.014, 1.12, 16), woodMat);
        handle.position.set(0, 0.68, 0); handle.castShadow = true; mainG.add(handle);
        const grip = new T.Mesh(new T.CylinderGeometry(0.0145, 0.014, 0.075, 16), capMat);
        grip.position.set(0, 1.245, 0); detailG.add(grip);
        const topSphere = new T.Mesh(new T.SphereGeometry(0.0145, 14, 10), capMat);
        topSphere.position.set(0, 1.282, 0); detailG.add(topSphere);
      } else {
        // 废土态：下半截断柄与棉头整体平躺倒伏于 y=0 地面（绝不直立悬空！），旁落折断上半截木柄（带红握套）
        brokenG = new T.Group();
        brokenG.position.set(0.24, 0.015, 0.16);
        brokenG.rotation.set(0, 0.52, Math.PI * 0.5);
        const upperH = new T.Mesh(new T.CylinderGeometry(0.013, 0.0135, 0.52, 14), woodMat);
        upperH.castShadow = true; brokenG.add(upperH);
        const grip = new T.Mesh(new T.CylinderGeometry(0.0145, 0.014, 0.075, 14), capMat);
        grip.position.set(0, 0.28, 0); brokenG.add(grip);
        const topSphere = new T.Mesh(new T.SphereGeometry(0.0145, 12, 10), capMat);
        topSphere.position.set(0, 0.318, 0); brokenG.add(topSphere);
        detailG.add(brokenG);
      }

      const mopHeadG = new T.Group();
      if (isWaste) {
        const lowerH = new T.Mesh(new T.CylinderGeometry(0.013, 0.014, 0.54, 14), woodMat);
        lowerH.position.set(0, 0.39, 0);
        lowerH.castShadow = true; mopHeadG.add(lowerH);
      }
      const sleeve = new T.Mesh(new T.CylinderGeometry(0.018, 0.020, 0.068, 16), metalMat);
      sleeve.position.set(0, 0.135, 0); mopHeadG.add(sleeve);
      const clamp = new T.Mesh(new T.BoxGeometry(0.165, 0.030, 0.036), metalMat);
      clamp.position.set(0, 0.102, 0); clamp.castShadow = true; mopHeadG.add(clamp);

      // 彻底移除穿帮实心内芯，改用 3 排 38 根饱满柔软棉绳自然垂落贴地（最低点 y=0.008 零插地）
      const rows = [-1, 0, 1];
      for (const row of rows) {
        const count = row === 0 ? 10 : 14;
        for (let i = 0; i < count; i++) {
          const t = (i / (count - 1)) * 2 - 1;
          const sx = t * 0.075;
          const sz = row * 0.011;
          const spreadX = isWaste ? (1.30 + rn() * 0.35) : (1.16 + rn() * 0.16);
          const outX = sx * spreadX + (isWaste ? (rn() - 0.5) * 0.032 : 0);
          const zSign = row !== 0 ? row : (i % 2 === 0 ? 1 : -1);
          const outZ = row === 0
            ? zSign * (0.012 + rn() * 0.018)
            : row * (0.032 + rn() * (isWaste ? 0.035 : 0.022));
          const midZ = row === 0 ? outZ * 0.5 : row * (0.020 + rn() * 0.010);
          const curve = new T.CatmullRomCurve3([
            new T.Vector3(sx, 0.094, sz),
            new T.Vector3(sx * 1.06, 0.054, midZ),
            new T.Vector3(outX * 0.94, 0.014, outZ * 0.86),
            new T.Vector3(outX, 0.0085, outZ),
          ]);
          const strand = new T.Mesh(new T.TubeGeometry(curve, 10, 0.0082, 6, false), yarnMat);
          strand.castShadow = true; strand.receiveShadow = true; mopHeadG.add(strand);
        }
      }
      if (isWaste) {
        mopHeadG.rotation.set(Math.PI * 0.5, 0.0, -0.35);
        mopHeadG.position.set(-0.04, 0.068, -0.18);
        mopHeadG.updateMatrixWorld(true);
        const mb = new T.Box3().setFromObject(mopHeadG);
        if (isFinite(mb.min.y)) mopHeadG.position.y -= mb.min.y;
      }
      mainG.add(mopHeadG);

      if (isWaste) {
        // 废土翻倒态：棉头+下半截断柄与旁落上半截断柄各自按真实几何自动求贴合 OBB（零垂直幽灵框/零偏心大盒）
        const headCol = HKP.colliderFromNode(mopHeadG, { id: 'mop_head', kind: 'solid', pad: 0.008 });
        if (headCol) cols.push(headCol);
        const brokenCol = brokenG ? HKP.colliderFromNode(brokenG, { id: 'mop_broken_handle', kind: 'solid', pad: 0.006 }) : null;
        if (brokenCol) cols.push(brokenCol);
      } else {
        cols.push(
          HKP.colliderCapsule('mop_handle', [0, 0.12, 0], [0, 1.29, 0], 0.022),
          HKP.colliderFromNode(mopHeadG, { id: 'mop_head', kind: 'solid', pad: 0.008 })
        );
      }
    }

    // ------------------------------------------------------------------------
    // 3. scrubBrush — 昭和硬木密毛刷 + 柔和折叠格子棉抹布（零穿模！废土态：翻倒刷子+散乱皱抹布）
    // ------------------------------------------------------------------------
    else if (variant === 'scrubBrush') {
      const woodMat = makeCanvasMat(`hero_brush_wood_v2_${wTag}`, 256, 128, (g, w, h) => {
        g.fillStyle = isWaste ? '#68523d' : '#c69358';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? 'rgba(38,26,16,0.65)' : 'rgba(132,84,38,0.35)';
        g.lineWidth = 2;
        for (let y = 8; y < h; y += 11) {
          g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(w * 0.3, y + 4, w * 0.7, y - 4, w, y); g.stroke();
        }
        if (isWaste) {
          // 木背裂缝与霉暗斑
          g.fillStyle = 'rgba(42,38,28,0.45)';
          g.beginPath(); g.arc(w * 0.65, h * 0.45, 42, 0, Math.PI * 2); g.fill();
          g.strokeStyle = 'rgba(28,20,12,0.85)'; g.lineWidth = 3;
          g.beginPath(); g.moveTo(20, 48); g.lineTo(145, 58); g.lineTo(220, 52); g.stroke();
        }
      });
      // 致密棕毛刷垫贴图（绝不再是稀疏小木桩！）
      const bristleMat = makeCanvasMat(`hero_bristle_v2_${wTag}`, 256, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#5a4932' : '#c99f54');
        grd.addColorStop(0.7, isWaste ? '#443726' : '#a97e38');
        grd.addColorStop(1, isWaste ? '#2c2318' : '#855f24');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? 'rgba(26,20,12,0.7)' : 'rgba(92,62,18,0.55)';
        g.lineWidth = 2;
        for (let x = 2; x < w; x += 5) {
          g.beginPath(); g.moveTo(x, 0); g.lineTo(x + (isWaste ? ((x % 15) - 7) : 0), h); g.stroke();
        }
      });
      const clothMat = makeCanvasMat(`hero_cloth_v2_${wTag}_${seed % 3}`, 256, 256, (g, w, h) => {
        g.fillStyle = isWaste ? '#9c937e' : '#f5f1e6';
        g.fillRect(0, 0, w, h);
        const stripe = (seed % 2 === 0) ? (isWaste ? '#586875' : '#3a72a8') : (isWaste ? '#7a4b46' : '#c84a42');
        g.fillStyle = stripe;
        for (let x = 0; x < w; x += 32) g.fillRect(x, 0, 9, h);
        g.globalAlpha = 0.35;
        for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 9);
        g.globalAlpha = 1;
        if (isWaste) {
          g.fillStyle = 'rgba(66,54,36,0.55)';
          g.beginPath(); g.arc(w * 0.38, h * 0.52, 68, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(w * 0.72, h * 0.30, 44, 0, Math.PI * 2); g.fill();
        }
      });

      // (a) 弧形收腰硬木刷（左侧 x = -0.088，与右侧抹布留足 3cm 净空，100% 零穿模！）
      const brushG = new T.Group();
      brushG.name = 'brush_item';
      brushG.position.set(-0.088, isWaste ? 0.046 : 0, 0.012);
      brushG.rotation.y = isWaste ? 0.42 : 0.16;
      if (isWaste) brushG.rotation.z = Math.PI; // 废土态刷子翻倒毛朝上！
      mainG.add(brushG);

      const backShape = new T.Shape();
      backShape.moveTo(-0.068, -0.025);
      backShape.quadraticCurveTo(0, -0.019, 0.068, -0.025);
      backShape.quadraticCurveTo(0.084, 0, 0.068, 0.025);
      backShape.quadraticCurveTo(0, 0.019, -0.068, 0.025);
      backShape.quadraticCurveTo(-0.084, 0, -0.068, -0.025);
      const backGeo = new T.ExtrudeGeometry(backShape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.0045, bevelSize: 0.0045, bevelSegments: 4 });
      backGeo.rotateX(Math.PI * 0.5);
      const backMesh = new T.Mesh(backGeo, woodMat);
      backMesh.position.y = 0.044;
      backMesh.castShadow = true; backMesh.receiveShadow = true;
      brushG.add(backMesh);

      // 致密连续外扩刷毛体（下宽上窄实心棕毛块 + 边缘微翘毛丝细节，告别稀疏木桩感）
      const bristleShape = new T.Shape();
      bristleShape.moveTo(-0.066, -0.022);
      bristleShape.quadraticCurveTo(0, -0.018, 0.066, -0.022);
      bristleShape.quadraticCurveTo(0.080, 0, 0.066, 0.022);
      bristleShape.quadraticCurveTo(0, 0.018, -0.066, 0.022);
      bristleShape.quadraticCurveTo(-0.080, 0, -0.066, -0.022);
      const bGeo = new T.ExtrudeGeometry(bristleShape, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.003, bevelSegments: 2 });
      bGeo.rotateX(Math.PI * 0.5);
      // 底部微微外张形成真实刷毛张开轮廓
      const bp = bGeo.attributes.position;
      for (let i = 0; i < bp.count; i++) {
        const y = bp.getY(i);
        const flare = y < -0.012 ? (isWaste ? 1.14 : 1.07) : 1.0;
        const fray = isWaste && y < -0.012 ? (Math.sin(bp.getX(i) * 140) * 0.004) : 0;
        bp.setXYZ(i, bp.getX(i) * flare + fray, y, bp.getZ(i) * flare);
      }
      bGeo.computeVertexNormals();
      const bMesh = new T.Mesh(bGeo, bristleMat);
      bMesh.position.y = 0.025;
      bMesh.castShadow = true; bMesh.receiveShadow = true;
      brushG.add(bMesh);

      // (b) 柔和折叠棉抹布（右侧 x = +0.085，与刷子彻底分离零穿模！）
      const clothG = new T.Group();
      clothG.name = 'cloth_item';
      clothG.position.set(0.085, 0, -0.008);
      clothG.rotation.y = isWaste ? -0.45 : -0.22;
      detailG.add(clothG);

      if (!isWaste) {
        // 完好态：真正柔软圆弧 S 折叠棉布（Extrude 圆弧 S 型截面，绝非生硬三块板！）
        const sCurve = new T.CatmullRomCurve3([
          new T.Vector3(-0.052, 0.0035, 0), new T.Vector3(0.050, 0.004, 0),
          new T.Vector3(0.056, 0.009, 0), new T.Vector3(0.048, 0.0135, 0),
          new T.Vector3(-0.048, 0.014, 0), new T.Vector3(-0.055, 0.019, 0),
          new T.Vector3(-0.048, 0.0235, 0), new T.Vector3(0.050, 0.024, 0),
        ]);
        const pts = sCurve.getPoints(36);
        const cShape = new T.Shape();
        const th = 0.0032;
        cShape.moveTo(pts[0].x, pts[0].y + th);
        for (let i = 1; i < pts.length; i++) cShape.lineTo(pts[i].x, pts[i].y + th);
        for (let i = pts.length - 1; i >= 0; i--) cShape.lineTo(pts[i].x, pts[i].y - th);
        cShape.closePath();
        const clothGeo = new T.ExtrudeGeometry(cShape, { depth: 0.094, bevelEnabled: true, bevelThickness: 0.0025, bevelSize: 0.002, bevelSegments: 2 });
        clothGeo.translate(0, 0, -0.047);
        const clothMesh = new T.Mesh(clothGeo, clothMat);
        clothMesh.castShadow = true; clothMesh.receiveShadow = true;
        clothG.add(clothMesh);
      } else {
        // 废土态：揉皱摊开、波浪起伏的脏污湿抹布！
        const ragGeo = new T.PlaneGeometry(0.155, 0.135, 16, 14);
        ragGeo.rotateX(-Math.PI * 0.5);
        const rp = ragGeo.attributes.position;
        for (let i = 0; i < rp.count; i++) {
          const x = rp.getX(i), z = rp.getZ(i);
          const ridge = Math.abs(Math.sin(x * 38 + z * 24 + seed)) * 0.016
            + Math.cos(x * 22 - z * 34) * 0.008;
          rp.setY(i, Math.max(0.003, ridge + 0.004));
        }
        ragGeo.computeVertexNormals();
        const ragMesh = new T.Mesh(ragGeo, clothMat);
        ragMesh.material.side = T.DoubleSide;
        ragMesh.castShadow = true; ragMesh.receiveShadow = true;
        clothG.add(ragMesh);
      }

      // Two separate items MUST have two separate tight node-bound colliders (never 1 merged box across empty air!)
      cols.push(
        { id: 'brush_wood', shape: 'obb', kind: 'solid', node: brushG, box: [-0.086, 0.086, 0, 0.052, -0.032, 0.032] },
        { id: 'cloth_rag', shape: 'obb', kind: 'solid', node: clothG, box: isWaste ? [-0.078, 0.078, 0, 0.030, -0.068, 0.068] : [-0.058, 0.058, 0, 0.030, -0.050, 0.050] }
      );
    }

    // ------------------------------------------------------------------------
    // 4. newspaper — 昭和日文折叠报纸叠（废土态：真实浸水波浪起皱 + 顶页掀翻翘角 + 散落错位！）
    // ------------------------------------------------------------------------
    else if (variant === 'newspaper') {
      const newsMat = makeCanvasMat(`hero_news_v2_${wTag}_${seed % 3}`, 512, 512, (g, w, h) => {
        g.fillStyle = isWaste ? '#b8a87e' : '#ece5d3';
        g.fillRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#662b22' : '#b83228';
        g.fillRect(w - 92, 22, 68, 175);
        g.fillStyle = isWaste ? '#ded4bc' : '#f4efe2';
        g.font = 'bold 34px serif'; g.textAlign = 'center';
        ['光', '坂', '日', '報'].forEach((ch, idx) => g.fillText(ch, w - 58, 62 + idx * 38));
        g.fillStyle = isWaste ? '#3c3428' : '#1e1c1a';
        g.font = 'bold 28px serif';
        g.fillText('商店街・夏祭開催', w * 0.42, 66);
        g.fillRect(28, 86, w - 135, 3);
        g.fillStyle = isWaste ? '#7a705a' : '#6c6860'; g.fillRect(36, 108, 190, 130);
        g.fillStyle = isWaste ? '#9c9278' : '#a8a296'; g.fillRect(46, 118, 170, 72);
        g.fillStyle = isWaste ? 'rgba(54,46,34,0.62)' : 'rgba(36,34,30,0.72)';
        for (let r = 0; r < 14; r++) g.fillRect(245, 112 + r * 14, 155, 4);
        for (let c = 0; c < 4; c++) for (let r = 0; r < 12; r++) g.fillRect(34 + c * 112, 268 + r * 17, 94, 4);
        if (isWaste) {
          // 大面积水渍暗边 + 霉斑 + 泥溅点
          const edgeG = g.createRadialGradient(w * 0.5, h * 0.5, w * 0.28, w * 0.5, h * 0.5, w * 0.65);
          edgeG.addColorStop(0, 'rgba(92,74,44,0)');
          edgeG.addColorStop(1, 'rgba(72,54,28,0.62)');
          g.fillStyle = edgeG; g.fillRect(0, 0, w, h);
          g.fillStyle = 'rgba(68,78,56,0.42)';
          g.beginPath(); g.arc(130, 350, 76, 0, Math.PI * 2); g.fill();
          g.fillStyle = 'rgba(84,60,34,0.48)';
          g.beginPath(); g.arc(365, 295, 62, 0, Math.PI * 2); g.fill();
        }
      }, { side: T.DoubleSide });
      const edgeMat = HKP.makeWeatheredMat(isWaste ? 0x9c8c68 : 0xdad2be, { seed: seed + 23, weathering, style: 'paper', noSnow: true });

      if (!isWaste) {
        for (let i = 0; i < 4; i++) {
          const sheetG = new T.Group();
          sheetG.position.set((rn() - 0.5) * 0.012, 0.004 + i * 0.0085, (rn() - 0.5) * 0.012);
          sheetG.rotation.y = (rn() - 0.5) * 0.14;
          // [DC] Single-material paper box + separate news-print cover plane instead
          // of a 6-group material array (one page used to cost 6 draw calls).
          const body = new T.Mesh(new T.BoxGeometry(0.28, 0.007, 0.21), edgeMat);
          body.castShadow = true; body.receiveShadow = true; sheetG.add(body);
          const cover = new T.Mesh(new T.PlaneGeometry(0.278, 0.208), newsMat);
          cover.rotation.x = -Math.PI * 0.5;
          cover.position.y = 0.0039;
          cover.receiveShadow = true;
          sheetG.add(cover);
          const spine = new T.Mesh(new T.CylinderGeometry(0.0042, 0.0042, 0.21, 10), edgeMat);
          spine.rotation.x = Math.PI * 0.5; spine.position.set(-0.14, 0, 0);
          spine.castShadow = true; spine.receiveShadow = true;
          sheetG.add(spine);
          mainG.add(sheetG);
        }
      } else {
        // 废土态：4 页散乱错位、水浸波浪翘角的真实破旧报纸 + 顶页被风掀翻半卷！
        for (let i = 0; i < 4; i++) {
          const pGeo = new T.PlaneGeometry(0.28, 0.21, 14, 10);
          pGeo.rotateX(-Math.PI * 0.5);
          const pp = pGeo.attributes.position;
          const isTop = (i === 3);
          for (let k = 0; k < pp.count; k++) {
            const x = pp.getX(k), z = pp.getZ(k);
            // 浸水晾干后的边缘波浪起皱
            let dy = Math.sin(x * 26 + i * 2.1) * Math.cos(z * 24 + seed) * 0.0065;
            // 四角上翘卷边
            const corner = Math.max(0, (Math.abs(x) / 0.14 - 0.45)) * Math.max(0, (Math.abs(z) / 0.105 - 0.35));
            dy += corner * (isTop ? 0.048 : 0.022);
            // 顶页右侧被风吹掀半翻起
            if (isTop && x > 0.02) {
              dy += Math.pow((x - 0.02) / 0.12, 1.7) * 0.055;
            }
            pp.setY(k, dy);
          }
          pGeo.computeVertexNormals();
          const meshP = new T.Mesh(pGeo, newsMat);
          meshP.position.set((rn() - 0.5) * 0.065, 0.005 + i * 0.009, (rn() - 0.5) * 0.055);
          meshP.rotation.y = (rn() - 0.5) * 0.68;
          meshP.castShadow = true; meshP.receiveShadow = true;
          mainG.add(meshP);
        }
      }
      cols.push({ id: 'newspaper_stack', shape: 'obb', kind: 'solid', box: [-0.17, 0.17, 0, isWaste ? 0.075 : 0.040, -0.14, 0.14] });
    }

    // ------------------------------------------------------------------------
    // 5. paperWad — 高精多褶皱废纸团（废土态：浸水压扁塌陷 + 泥渍霉斑）
    // ------------------------------------------------------------------------
    else if (variant === 'paperWad') {
      const wadStyle = Math.abs(Math.floor(seed)) % 2;
      const wadMat = makeCanvasMat(`hero_wad_v2_${wadStyle}_${wTag}_${seed % 3}`, 256, 256, (g, w, h) => {
        g.fillStyle = wadStyle === 0
          ? (isWaste ? '#a89a78' : '#e5decb')
          : (isWaste ? '#b0a68d' : '#f4f2ea');
        g.fillRect(0, 0, w, h);
        if (wadStyle === 0) {
          g.fillStyle = 'rgba(42,38,32,0.55)';
          for (let y = 14; y < h; y += 14) g.fillRect(12, y, w - 24, 3);
        } else {
          g.strokeStyle = 'rgba(72,118,168,0.42)'; g.lineWidth = 2;
          for (let y = 18; y < h; y += 18) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
        }
        if (isWaste) {
          g.fillStyle = 'rgba(72,56,34,0.52)';
          g.beginPath(); g.arc(w * 0.45, h * 0.55, 68, 0, Math.PI * 2); g.fill();
        }
      });

      const baseR = 0.036 + rn() * 0.008;
      const geo = new T.IcosahedronGeometry(baseR, 2);
      const pos = geo.attributes.position;
      const planes = [];
      for (let p = 0; p < 5; p++) {
        planes.push({ nx: rn() * 2 - 1, ny: rn() * 2 - 1, nz: rn() * 2 - 1, amp: 0.16 + rn() * 0.14, ph: rn() * 6.28 });
      }
      const flatY = isWaste ? 0.58 : 0.88; // 废土态踩扁/浸水塌陷
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
        const len = Math.hypot(vx, vy, vz) || 1;
        const ux = vx / len, uy = vy / len, uz = vz / len;
        let k = 1.0;
        for (const pl of planes) {
          const d = ux * pl.nx + uy * pl.ny + uz * pl.nz;
          k += Math.abs(Math.sin(d * 3.8 + pl.ph)) * pl.amp - pl.amp * 0.55;
        }
        pos.setXYZ(i, vx * k * (isWaste ? 1.15 : 1), vy * k * flatY, vz * k * (isWaste ? 1.12 : 1));
      }
      geo.computeVertexNormals();
      const wadMesh = new T.Mesh(geo, wadMat);
      wadMesh.position.y = baseR * flatY;
      wadMesh.castShadow = true; wadMesh.receiveShadow = true;
      mainG.add(wadMesh);
      cols.push(HKP.colliderSphere('paper_wad', [0, baseR * flatY, 0], baseR * 0.96));
    }

    // ------------------------------------------------------------------------
    // 6. cardboardPile — 麻绳十字捆扎废纸板捆（废土态：麻绳崩断垂落 + 纸板受潮错位散落起波！）
    // ------------------------------------------------------------------------
    else {
      const topMat = makeCanvasMat(`hero_cb_top_v2_${wTag}_${seed % 3}`, 512, 384, (g, w, h) => {
        g.fillStyle = isWaste ? '#7d5f3e' : '#c49a64';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(58,38,18,0.42)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(0, h * 0.5); g.lineTo(w, h * 0.5); g.stroke();
        g.fillStyle = isWaste ? 'rgba(138,116,74,0.55)' : 'rgba(222,196,138,0.62)';
        g.fillRect(0, h * 0.44, w, h * 0.12);
        g.strokeStyle = isWaste ? '#682c22' : '#b8382c';
        g.fillStyle = isWaste ? '#682c22' : '#b8382c';
        g.lineWidth = 4; g.strokeRect(36, 36, 168, 56);
        g.font = 'bold 28px sans-serif'; g.fillText('取扱注意', 58, 74);
        g.fillStyle = '#3a2c1e'; g.font = 'bold 24px serif'; g.fillText('光坂青果・10kg', 300, 326);
        if (isWaste) {
          g.fillStyle = 'rgba(48,38,24,0.55)';
          g.beginPath(); g.arc(360, 140, 88, 0, Math.PI * 2); g.fill();
          g.beginPath(); g.arc(120, 290, 72, 0, Math.PI * 2); g.fill();
        }
      });
      const fluteMat = makeCanvasMat(`hero_cb_flute_v2_${wTag}`, 256, 64, (g, w, h) => {
        g.fillStyle = isWaste ? '#63492c' : '#a87e4c'; g.fillRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#382716' : '#6c4d2c';
        for (let x = 0; x < w; x += 8) g.fillRect(x, 12, 4, h - 24);
      });
      const ropeMat = HKP.makeWeatheredMat(isWaste ? 0x6b5c42 : 0xd2be94, { seed: seed + 31, weathering, style: 'wood', noSnow: true });

      const layers = 7;
      const bw = 0.44, bd = 0.32, sh = 0.011;
      let topSheetG = null, topSheetW = 0, topSheetD = 0;
      for (let i = 0; i < layers; i++) {
        const w = bw - (i % 2) * 0.014;
        const d = bd - ((i + 1) % 2) * 0.012;
        const sGeo = new T.BoxGeometry(w, sh, d, isWaste ? 8 : 1, 1, isWaste ? 6 : 1);
        if (isWaste && i >= 4) {
          // 受潮塌软波浪翘角
          const sp = sGeo.attributes.position;
          for (let k = 0; k < sp.count; k++) {
            const x = sp.getX(k), z = sp.getZ(k);
            sp.setY(k, sp.getY(k) + Math.sin(x * 16 + i) * Math.cos(z * 16) * 0.008);
          }
          sGeo.computeVertexNormals();
        }
        const sheet = new T.Mesh(sGeo, fluteMat);
        const slide = isWaste && i >= 4 ? (i - 3) * 0.022 : 0;
        sheet.position.set((rn() - 0.5) * (isWaste ? 0.038 : 0.014) + slide, sh * 0.5 + i * (sh + 0.0012), (rn() - 0.5) * (isWaste ? 0.032 : 0.012));
        sheet.rotation.y = (rn() - 0.5) * (isWaste ? 0.28 : 0.05);
        sheet.castShadow = true; sheet.receiveShadow = true;
        mainG.add(sheet);
        if (i === layers - 1) {
          // top printed label as a separate plane: keeps the 7 flute sheets mergeable
          topSheetG = new T.Group();
          topSheetG.position.copy(sheet.position);
          topSheetG.rotation.copy(sheet.rotation);
          mainG.add(topSheetG);
          topSheetW = w; topSheetD = d;
        }
      }
      if (topSheetG) {
        const topFace = new T.Mesh(new T.PlaneGeometry(topSheetW, topSheetD), topMat);
        topFace.rotation.x = -Math.PI * 0.5;
        topFace.position.y = sh * 0.5 + 0.0008;
        topSheetG.add(topFace);
      }

      const totalH = layers * (sh + 0.0012) + 0.004;
      if (!isWaste) {
        const addStrapLoop = (alongX) => {
          const half = (alongX ? bw : bd) * 0.5 + 0.006;
          const pts = alongX
            ? [new T.Vector3(-half, 0.004, 0), new T.Vector3(-half, totalH, 0), new T.Vector3(half, totalH, 0), new T.Vector3(half, 0.004, 0), new T.Vector3(-half, 0.004, 0)]
            : [new T.Vector3(0, 0.004, -half), new T.Vector3(0, totalH, -half), new T.Vector3(0, totalH, half), new T.Vector3(0, 0.004, half), new T.Vector3(0, 0.004, -half)];
          const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.12);
          detailG.add(new T.Mesh(new T.TubeGeometry(curve, 28, 0.0048, 7, false), ropeMat));
        };
        addStrapLoop(true); addStrapLoop(false);
        const knot = new T.Mesh(new T.SphereGeometry(0.011, 12, 10), ropeMat);
        knot.scale.set(1.2, 0.75, 1.2); knot.position.set(0, totalH + 0.005, 0); detailG.add(knot);
        for (const sgn of [-1, 1]) {
          const ear = new T.Mesh(new T.TorusGeometry(0.014, 0.0036, 7, 14), ropeMat);
          ear.position.set(sgn * 0.018, totalH + 0.006, 0.006 * sgn);
          ear.rotation.set(Math.PI * 0.42, sgn * 0.4, 0); detailG.add(ear);
        }
      } else {
        // 废土态：麻绳崩断散落到一侧地面！
        const snappedCurve = new T.CatmullRomCurve3([
          new T.Vector3(-0.22, totalH * 0.6, 0.02),
          new T.Vector3(-0.24, 0.012, 0.06),
          new T.Vector3(-0.18, 0.006, 0.18),
          new T.Vector3(-0.04, 0.005, 0.21),
          new T.Vector3(0.12, 0.005, 0.19),
        ]);
        detailG.add(new T.Mesh(new T.TubeGeometry(snappedCurve, 24, 0.0048, 7, false), ropeMat));
      }

      cols.push({ id: 'cardboard_pile', shape: 'obb', kind: 'solid', box: [-0.25, 0.27, 0, totalH + 0.02, -0.18, 0.22] });
    }

    const _cleanNames = {
      soapNet: '网兜柠檬肥皂',
      woodenMop: '木柄棉线拖把',
      scrubBrush: '毛刷与抹布',
      newspaper: '昭和旧报纸',
      paperWad: '揉皱废纸团',
      cardboardPile: '捆扎旧纸箱',
    };
    if (!opts.name && _cleanNames[variant]) root.name = _cleanNames[variant];
    if (variant !== 'cardboardPile') {
      root.userData.hkPortable = true;
    }
    root.userData.colliders = cols;
    HKP.snapToGround(root, 0);
    if (typeof HKP.setBuoyancy === 'function' && (variant === 'newspaper' || variant === 'paperWad' || variant === 'cardboardPile')) {
      HKP.setBuoyancy(root, { seed, buoyancyClass: 'light_surface', draft: 0.014, bobAmp: 0.018, tiltAmp: 0.18, driftAmp: 0.14, freq: 1.72, maxRise: 2.35, height: 0.08, radius: 0.20 });
    }
    return HKP.finalizeProp(root, { main: mainG, detail: detailG }, 'containers_debris/cleaningAndPaper', seed, weathering);
  }

  HKP.buildCleaningAndPaper = buildCleaningAndPaperHero;
  HKP.buildCleaningTools = buildCleaningAndPaperHero;
  HKP.buildPaperAndTrash = buildCleaningAndPaperHero;
})();

