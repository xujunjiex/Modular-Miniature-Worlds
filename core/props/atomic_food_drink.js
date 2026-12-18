// core/props/atomic_food_drink.js — Pack 01: 饮食与生鲜小件包 (v3.1 Standalone)
(function registerAtomicFoodDrinkPack() {
  'use strict';
  const HKP = window.HKProps;
  if (!HKP) return;
  const {
    _wbRng,
    _psRng, _psMetalTex, _psSteelSlideTex, _psWoodTex, _psStoneTex, _psLeafyVine, _psBindColliders, _psTag,
    _slRng, _slMetalTex, _slWoodTex, _slLacquerTex, _slStoneTex, _slLeafyVine, _slGlowSprite, _slBindColliders, _slTag,
    _iwRng, _iwPlankTex, _iwMetalTex, _iwBindColliders, _iwTag,
    _aRng, _toonMat, buildMilkBottle,
    _createBarrelMeshRig, buildCellarOakBarrel, _COFFEE_ORIGINS, _createSculptedBurlapSack, buildCoffeeBurlapSack,
  } = window._HKPackHelpers || {};

  function buildBottlesAndCans(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isDirty = weathering >= 0.5;
    const effW = isDirty ? 0.88 : 0.12;
    const variant = (opts.variant === 'ramune' ? 'ramuneBottle' : opts.variant) || 'cluster';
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

    // 单瓶/单罐变体已在上方分支直接以 (0,0) 为中心构建并写入单件居中碰撞体，仅隐藏其余空组（绝不再重复施加 -target.p 偏移！）
    const singleGroupMap = {
      glassBottle: bAG, beerBottle: bAG, sakeBottle: bAG,
      ramuneBottle: bBG, sodaCan: sodaG, coffeeCan: coffeeG,
    };
    if (singleGroupMap[variant]) {
      const keepG = singleGroupMap[variant];
      [bAG, bBG, sodaG, coffeeG].forEach(g => { if (g !== keepG) g.visible = false; });
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { sakeBottle: bAG, ramuneBottle: bBG, sodaCan: sodaG, coffeeCan: coffeeG }, 'atomic_food_drink/bottlesAndCans', seed, weathering);
  }
  HKP.buildBottlesAndCans = buildBottlesAndCans;

  // ==================== 2. 箱筐与储液桶（cratesAndBoxes · 7款 · L2 四级） ====================
  function _makeCitrusPeelMat(seed, tier) {
    return HKP.makePrintMat(`mikan_peel_${seed % 5}_${tier}`, 128, 128, (g, w, h) => {
      const rn = _aRng(seed + 19);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, tier >= 2 ? '#c46a18' : '#ef8d1e');
      grad.addColorStop(0.55, tier >= 2 ? '#b85c14' : '#e47916');
      grad.addColorStop(1, tier >= 2 ? '#984c12' : '#d26812');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // 细腻橘皮油胞凹凸斑点
      for (let i = 0; i < 420; i++) {
        const x = rn() * w, y = rn() * h, r = 0.8 + rn() * 1.4;
        g.fillStyle = rn() > 0.5 ? 'rgba(255,196,96,0.22)' : 'rgba(148,58,8,0.18)';
        g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
      }
    }, { noSnow: true });
  }

  function _makeCabbageLeafMat(seed, tier) {
    return HKP.makePrintMat(`cab_leaf_${seed % 5}_${tier}`, 128, 128, (g, w, h) => {
      const grad = g.createLinearGradient(0, h, 0, 0);
      grad.addColorStop(0, tier >= 2 ? '#a2ad78' : '#d8e6b4');
      grad.addColorStop(0.45, tier >= 2 ? '#6d8a4e' : '#7cb456');
      grad.addColorStop(1, tier >= 2 ? '#4d6a38' : '#4f8f3e');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // 清晰浅绿主叶脉与分叉细叶脉
      g.strokeStyle = 'rgba(232,244,206,0.68)';
      g.lineWidth = 4;
      g.beginPath(); g.moveTo(w * 0.5, h); g.quadraticCurveTo(w * 0.5, h * 0.5, w * 0.5, 10); g.stroke();
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) {
        const y = h * (0.85 - i * 0.13);
        g.beginPath(); g.moveTo(w * 0.5, y); g.quadraticCurveTo(w * 0.25, y - 12, 10, y - 24); g.stroke();
        g.beginPath(); g.moveTo(w * 0.5, y); g.quadraticCurveTo(w * 0.75, y - 12, w - 10, y - 24); g.stroke();
      }
    }, { noSnow: true, side: T.DoubleSide });
  }

  function _makeAppleSkinMat(seed, tier) {
    return HKP.makePrintMat(`apple_skin_${seed % 5}_${tier}`, 128, 128, (g, w, h) => {
      const rn = _aRng(seed + 37);
      const grad = g.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#c83024');
      grad.addColorStop(0.55, '#d63e2a');
      grad.addColorStop(1, '#e6b44c');
      g.fillStyle = grad; g.fillRect(0, 0, w, h);
      // 富士苹果竖向红黄条纹与细微果点
      for (let i = 0; i < 28; i++) {
        const x = rn() * w;
        g.fillStyle = rn() > 0.45 ? 'rgba(155,20,16,0.28)' : 'rgba(248,214,116,0.22)';
        g.fillRect(x, 0, 2 + rn() * 4, h);
      }
      for (let i = 0; i < 160; i++) {
        g.fillStyle = 'rgba(255,240,192,0.34)';
        g.fillRect(rn() * w, rn() * h, 1.5, 1.5);
      }
    }, { noSnow: true });
  }

  function buildProduceItems(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.20;
    const variant = opts.variant || 'mikan';
    const tier = HKP.getWearTier(weathering);
    const rn = _aRng(seed * 31 + variant.length * 17);
    const root = HKP.createPropRoot(parent, opts, `prop_produce_${variant}_t${tier}`);
    const bodyG = new T.Group(); bodyG.name = 'body'; root.add(bodyG);
    const leafG = new T.Group(); leafG.name = 'leaf'; root.add(leafG);

    const stemMat = _toonMat(0x4b6a2c, { seed: seed + 1 });
    const leafMat = _toonMat(tier >= 2 ? 0x526e34 : 0x4b8f3a, { seed: seed + 2 });

    if (variant === 'mikan') {
      // 温州蜜柑：扁圆轮廓 + 橘皮油胞纹 + 顶部星形绿蒂凹窝 + 卷曲柑橘叶
      const pts = [];
      for (let i = 0; i <= 14; i++) {
        const a = (i / 14) * Math.PI; // 0 bottom -> PI top
        let r = Math.sin(a) * 0.036;
        let y = (1 - Math.cos(a)) * 0.0285;
        if (i === 14) { r = 0.004; y -= 0.003; } // 顶部微微内凹果蒂窝
        pts.push(new T.Vector2(r, y));
      }
      const peelMat = _makeCitrusPeelMat(seed, tier);
      const mMesh = new T.Mesh(new T.LatheGeometry(pts, 18), peelMat);
      mMesh.castShadow = true; mMesh.receiveShadow = true;
      bodyG.add(mMesh);

      // 顶部 5 瓣星形绿萼 + 短木柄
      const calyx = new T.Mesh(new T.CylinderGeometry(0.0075, 0.005, 0.003, 5), stemMat);
      calyx.position.y = 0.055;
      leafG.add(calyx);
      const twig = new T.Mesh(new T.CylinderGeometry(0.0018, 0.0022, 0.008, 6), _toonMat(0x5a4224));
      twig.position.set(0, 0.059, 0); twig.rotation.z = 0.18;
      leafG.add(twig);
      // 单片舒展柑橘叶
      const lfGeo = new T.SphereGeometry(0.016, 8, 6);
      lfGeo.scale(1.45, 0.14, 0.65);
      const lf = new T.Mesh(lfGeo, leafMat);
      lf.position.set(0.017, 0.058, 0.004);
      lf.rotation.set(0.18, 0.35, -0.26);
      leafG.add(lf);

      root.userData.colliders = [HKP.colliderSphere('mikan_body', [0, 0.0285, 0], 0.035)];

    } else if (variant === 'cabbage') {
      // 层叠卷心菜：浅绿紧实菜心 + 7 片交叉包裹带叶脉卷曲外叶 + 底部白色切口菜茎
      const coreMat = _toonMat(tier >= 2 ? 0x94a86e : 0xb8d88a, { seed: seed + 11 });
      const coreGeo = new T.SphereGeometry(0.072, 16, 12);
      coreGeo.scale(1.04, 0.90, 1.04);
      const core = new T.Mesh(coreGeo, coreMat);
      core.position.y = 0.070;
      core.castShadow = true; core.receiveShadow = true;
      bodyG.add(core);

      // 底部乳白圆形菜茎切口
      const stalk = new T.Mesh(new T.CylinderGeometry(0.022, 0.019, 0.014, 12), _toonMat(0xe6ecc8));
      stalk.position.y = 0.007;
      bodyG.add(stalk);

      // 8 片多层外包卷心菜大叶（两圈错位，带叶脉纹理与微翘叶缘）
      const cabLeafMat = _makeCabbageLeafMat(seed, tier);
      for (let ring = 0; ring < 2; ring++) {
        const count = ring === 0 ? 4 : 5;
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 2 + ring * 0.55 + (rn() - 0.5) * 0.18;
          const shellGeo = new T.SphereGeometry(0.076 + ring * 0.008, 12, 10, -0.95, 1.9, 0.38 - ring * 0.06, 2.05);
          const leafMesh = new T.Mesh(shellGeo, cabLeafMat);
          leafMesh.position.y = 0.072 + ring * 0.003;
          leafMesh.rotation.set((ring === 1 ? -0.14 : -0.05) + (rn() - 0.5) * 0.08, ang, (rn() - 0.5) * 0.08);
          leafMesh.scale.set(1.05, 0.94, 1.05);
          leafMesh.castShadow = true; leafMesh.receiveShadow = true;
          leafG.add(leafMesh);
        }
      }
      root.userData.colliders = [HKP.colliderSphere('cabbage_body', [0, 0.074, 0], 0.086)];

    } else if (variant === 'apple') {
      // 富士苹果：上宽下收苹果轮廓 + 红黄条纹果皮 + 弯曲木柄与绿叶
      const pts = [
        new T.Vector2(0.000, 0.004),
        new T.Vector2(0.016, 0.000),
        new T.Vector2(0.032, 0.014),
        new T.Vector2(0.041, 0.038),
        new T.Vector2(0.042, 0.058),
        new T.Vector2(0.032, 0.074),
        new T.Vector2(0.016, 0.078),
        new T.Vector2(0.004, 0.069),
      ];
      const skinMat = _makeAppleSkinMat(seed, tier);
      const aMesh = new T.Mesh(new T.LatheGeometry(pts, 18), skinMat);
      aMesh.castShadow = true; aMesh.receiveShadow = true;
      bodyG.add(aMesh);

      const stem = new T.Mesh(new T.CylinderGeometry(0.0020, 0.0026, 0.022, 6), _toonMat(0x5b3c20));
      stem.position.set(0.002, 0.078, 0); stem.rotation.z = -0.22;
      leafG.add(stem);
      const lfGeo = new T.SphereGeometry(0.015, 8, 6); lfGeo.scale(1.4, 0.14, 0.65);
      const lf = new T.Mesh(lfGeo, leafMat);
      lf.position.set(0.016, 0.082, 0.004); lf.rotation.set(0.15, 0.25, -0.32);
      leafG.add(lf);

      root.userData.colliders = [HKP.colliderSphere('apple_body', [0, 0.040, 0], 0.042)];

    } else {
      // daikon（带叶白萝卜）：横放白绿渐变根茎 + 顶部 7 片翠绿萝卜叶簇
      const dMat = HKP.makePrintMat(`daikon_${seed % 4}_${tier}`, 128, 128, (g, w, h) => {
        const grad = g.createLinearGradient(0, 0, 0, h);
        grad.addColorStop(0, '#78b856');
        grad.addColorStop(0.24, '#c4dea2');
        grad.addColorStop(0.45, '#f2efe2');
        grad.addColorStop(1, '#e8e2ce');
        g.fillStyle = grad; g.fillRect(0, 0, w, h);
        g.strokeStyle = 'rgba(170,156,128,0.34)'; g.lineWidth = 1.5;
        for (let i = 0; i < 16; i++) {
          const y = 30 + i * 6;
          g.beginPath(); g.moveTo(10 + (i * 19) % 70, y); g.lineTo(35 + (i * 19) % 70, y); g.stroke();
        }
      }, { noSnow: true });
      const dPts = [
        new T.Vector2(0.000, 0.000),
        new T.Vector2(0.006, 0.015),
        new T.Vector2(0.018, 0.055),
        new T.Vector2(0.030, 0.135),
        new T.Vector2(0.035, 0.225),
        new T.Vector2(0.032, 0.285),
        new T.Vector2(0.016, 0.300),
        new T.Vector2(0.000, 0.302),
      ];
      const dGeo = new T.LatheGeometry(dPts, 16);
      dGeo.rotateZ(-Math.PI * 0.5);
      const dMesh = new T.Mesh(dGeo, dMat);
      dMesh.position.set(-0.15, 0.035, 0);
      dMesh.castShadow = true; dMesh.receiveShadow = true;
      bodyG.add(dMesh);

      // 顶部翠绿萝卜叶簇（7 片扇形散开）
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2;
        const stalk = new T.Mesh(new T.CylinderGeometry(0.003, 0.0045, 0.085, 6), leafMat);
        stalk.rotation.z = -Math.PI * 0.5 + Math.cos(a) * 0.32;
        stalk.rotation.y = Math.sin(a) * 0.36;
        stalk.position.set(0.185, 0.038 + Math.cos(a) * 0.014, Math.sin(a) * 0.016);
        leafG.add(stalk);
        const bladeGeo = new T.SphereGeometry(0.022, 8, 6); bladeGeo.scale(1.8, 0.16, 0.72);
        const blade = new T.Mesh(bladeGeo, leafMat);
        blade.position.set(0.225, 0.042 + Math.cos(a) * 0.024, Math.sin(a) * 0.026);
        blade.rotation.set(a * 0.2, Math.sin(a) * 0.4, Math.cos(a) * 0.25);
        leafG.add(blade);
      }
      root.userData.colliders = [HKP.colliderCylinder('daikon_root', [-0.15, 0.035, 0], [0.22, 0.035, 0], 0.036)];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, leaf: leafG }, 'atomic_components/produceItems', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 3. 废纸与回收小组件（paperAndTrash）
  //    variants: newspaper | paperWad | cardboardPile
  // --------------------------------------------------------------------------
  HKP.buildBottlesAndCans = buildBottlesAndCans;
  HKP.buildProduceItems = buildProduceItems;
  HKP.registerPack({
  "id": "atomic_food_drink",
  "label": "饮食与生鲜小件包",
  "description": "原子层饮食与生鲜小组件：瓶罐与牛乳组（9 款）、冷饮冰品、纯喫茶甜品、高精蔬果生鲜",
  "defaultEnabled": true,
  "items": [
    {
      "id": "bottlesAndCans",
      "fnName": "buildBottlesAndCans",
      "label": "瓶罐与牛乳组（清酒 / 汽水 / 咖啡 / 光坂牛乳）",
      "variants": [
        "comboScene",
        "sakeBottle",
        "ramuneBottle",
        "sodaCan",
        "coffeeCan",
        "milkBottle"
      ],
      "parts": [
        "body",
        "liquid",
        "cap",
        "label",
        "glass"
      ]
    },
    {
      "id": "frozenTreats",
      "fnName": "buildFrozenTreats",
      "label": "昭和冷饮冰品（冰棍 / 纸杯 / 甜筒）",
      "variants": [
        "comboScene",
        "popsicle",
        "iceCreamCup",
        "iceCreamCone"
      ],
      "parts": [
        "treat"
      ]
    },
    {
      "id": "cafeDessertSet",
      "fnName": "buildCafeDessertSet",
      "label": "纯喫茶甜品与餐具组（布丁 / 蛋糕 / 吐司 / 保温杯）",
      "variants": [
        "comboScene",
        "pudding",
        "shortcake",
        "toast",
        "thermos"
      ],
      "parts": [
        "dish",
        "food"
      ]
    },
    {
      "id": "produceItems",
      "fnName": "buildProduceItems",
      "label": "昭和八百屋蔬果生鲜（8 品类：蜜柑 / 卷心菜 / 苹果 / 萝卜 / 西瓜 / 胡萝卜 / 茄子 / 南瓜）",
      "variants": [
        "comboScene",
        "mikan",
        "cabbage",
        "apple",
        "daikon",
        "watermelon",
        "carrot",
        "eggplant",
        "kabocha"
      ],
      "parts": [
        "body",
        "leaf"
      ]
    }
  ]
}, {
    buildBottlesAndCans,
    buildFrozenTreats: (p, o) => HKP.buildFrozenTreats ? HKP.buildFrozenTreats(p, o) : buildBottlesAndCans(p, o),
    buildCafeDessertSet: (p, o) => HKP.buildCafeDessertSet ? HKP.buildCafeDessertSet(p, o) : buildBottlesAndCans(p, o),
    buildProduceItems,
  });
})();
// ============================================================================
// [MERGED EXTENSION ATOMIC_FOOD_HERO] 饮食与生鲜小件包 · 全量高精重制版 v4.1
// ----------------------------------------------------------------------------
// 严格遵守【变体分组与整件复用工程铁律】：
//   1. 仅保留纯单体变体（无打包体），1 个物体类型 = 1 个 variant；
//   2. 严格 L1 两态（日常完好态 weathering < 0.5 / 废土脏污态 weathering >= 0.5），
//      两态均保持完整可饮用/可食用状态，废土态具备实体凹痕、锈蚀、褪色污渍、焦边/融化/枯萎等精细变化；
//   3. 蔬果与饮品全面支持 seed 程序化有机形态生成（弯根/分叉萝卜、歪肩苹果、松紧叶瓣卷心菜、
//      瓣数/叶片数/熟度随机蜜柑、口味/品牌/瓶型随机饮品）；
//   4. 原点严格对齐 (0,0,0) 且底面 y=0，显式精雕碰撞体，供上层资产整件挂载 res.root。
// ============================================================================
(function registerHeroAtomicFoodDrink() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _rng(seed) {
    let s = (Math.floor(seed || 101) >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function _pick(arr, seed) {
    return arr[Math.abs(Math.imul(Math.floor(seed || 101), 2654435761) >>> 0) % arr.length];
  }
  function _mat(color, opts) {
    return HKP.makeWeatheredMat(color, Object.assign({ seed: 101, weathering: 0.12, style: 'paint', noSnow: true }, opts || {}));
  }
  function _metalMat(color, opts) {
    return HKP.makeWeatheredMat(color, Object.assign({ seed: 101, weathering: 0.10, style: 'metal', noSnow: true }, opts || {}));
  }
  function _drawGrime(g, w, h, seed, intensity) {
    const rn = _rng(seed + 997);
    // 水渍环 + 泥点 + 褪色泛黄遮罩
    g.fillStyle = `rgba(92, 74, 46, ${0.18 * intensity})`;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < Math.floor(22 * intensity); i++) {
      g.fillStyle = `rgba(${55 + Math.floor(rn() * 45)}, ${40 + Math.floor(rn() * 30)}, ${24 + Math.floor(rn() * 18)}, ${0.16 + rn() * 0.28})`;
      g.beginPath();
      g.arc(rn() * w, rn() * h, 2 + rn() * 11, 0, Math.PI * 2);
      g.fill();
    }
    // 刮擦划痕
    g.strokeStyle = `rgba(218, 206, 182, ${0.32 * intensity})`;
    g.lineWidth = 1.5;
    for (let i = 0; i < Math.floor(8 * intensity); i++) {
      const x = rn() * w, y = rn() * h;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rn() - 0.5) * 34, y + (rn() - 0.5) * 18); g.stroke();
    }
  }

  // --------------------------------------------------------------------------
  // 1. 昭和饮品瓶罐单体组（bottlesAndCans）
  //    5 纯单体：sakeBottle | ramuneBottle | sodaCan | coffeeCan | milkBottle
  //    L1 两态：日常完好 / 废土脏污（两态均密封含饮品、支持饮用）
  // --------------------------------------------------------------------------
  function buildHeroBottlesAndCans(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const rn = _rng(seed);
    let variant = opts.variant || 'sakeBottle';
    if (variant === 'glassBottle' || variant === 'beerBottle' || variant === 'cluster') variant = 'sakeBottle';
    if (variant === 'milkBottle' || variant === 'wholeMilk' || variant === 'lowFatMilk' || variant === 'coffeeMilk' || variant === 'emptyBottle') {
      return buildHeroMilkBottle(parent, Object.assign({}, opts, { variant }));
    }

    const root = HKP.createPropRoot(parent, opts, `prop_drink_${variant}_${wTag}`);
    const bodyG = new T.Group(); bodyG.name = 'body'; root.add(bodyG);
    const liquidG = new T.Group(); liquidG.name = 'liquid'; root.add(liquidG);
    const capG = new T.Group(); capG.name = 'cap'; root.add(capG);
    const labelG = new T.Group(); labelG.name = 'label'; root.add(labelG);

    if (variant === 'sakeBottle') {
      const glassPalette = [
        { col: 0x1b5e36, wasteCol: 0x2a4534, liq: 0xe8d99a, title: '光坂正宗', sub: '特撰清酒', accent: '#b82a20' },
        { col: 0x5c3418, wasteCol: 0x4b3828, liq: 0xdcb86a, title: '里山鶴',   sub: '純米吟醸', accent: '#9e241b' },
        { col: 0x1d4368, wasteCol: 0x2d3f4d, liq: 0xf0e8c2, title: '銀星露',   sub: '本醸造酒', accent: '#c98a22' },
      ];
      const pal = _pick(glassPalette, seed);
      const hScale = 0.94 + rn() * 0.14; // 四合瓶~一升瓶微调
      const pts = [
        new T.Vector2(0.000, 0.010),
        new T.Vector2(0.024, 0.008),
        new T.Vector2(0.036, 0.000),
        new T.Vector2(0.041, 0.006),
        new T.Vector2(0.042, 0.018),
        new T.Vector2(0.042, 0.168 * hScale),
        new T.Vector2(0.040, 0.184 * hScale),
        new T.Vector2(0.033, 0.204 * hScale),
        new T.Vector2(0.022, 0.224 * hScale),
        new T.Vector2(0.0155, 0.242 * hScale),
        new T.Vector2(0.0145, 0.286 * hScale),
        new T.Vector2(0.0172, 0.293 * hScale),
        new T.Vector2(0.0172, 0.301 * hScale),
        new T.Vector2(0.0125, 0.301 * hScale),
      ];
      const glassMat = new T.MeshToonMaterial({
        color: isWaste ? pal.wasteCol : pal.col,
        transparent: true, opacity: isWaste ? 0.90 : 0.85, side: T.DoubleSide,
      });
      const bottle = new T.Mesh(new T.LatheGeometry(pts, 24), glassMat);
      bottle.castShadow = true;
      bodyG.add(bottle);

      // 废土态瓶肩积灰层（日常态靠玻璃材质自然反光，不叠加遮挡酒标的竖条贴片）
      if (isWaste) {
        const dustMat = new T.MeshToonMaterial({ color: 0x9e957e, transparent: true, opacity: 0.52, depthWrite: false });
        const dustShoulder = new T.Mesh(new T.CylinderGeometry(0.019, 0.041, 0.052 * hScale, 20, 1, true), dustMat);
        dustShoulder.position.y = 0.205 * hScale;
        bodyG.add(dustShoulder);
      }

      // 内部清酒液柱（废土态仍保留 75% 可饮用陈酿酒液）
      const liqTop = (isWaste ? 0.165 : 0.222) * hScale;
      const liqPts = [
        new T.Vector2(0.000, 0.012),
        new T.Vector2(0.038, 0.012),
        new T.Vector2(0.038, Math.min(0.165 * hScale, liqTop)),
        new T.Vector2(isWaste ? 0.036 : 0.018, liqTop),
        new T.Vector2(0.000, liqTop),
      ];
      liquidG.add(new T.Mesh(new T.LatheGeometry(liqPts, 20), new T.MeshToonMaterial({
        color: isWaste ? 0xc29848 : pal.liq, transparent: true, opacity: 0.78,
      })));

      // 金属旋盖 + 封缄纸（废土态锈斑氧化盖 + 泛黄破损封缄纸）
      const capMat = _metalMat(isWaste ? 0x5c3a24 : 0x282622, { seed: seed + 5, weathering: isWaste ? 0.85 : 0.12 });
      const goldMat = _metalMat(isWaste ? 0x8b6e3c : 0xcfa346, { seed: seed + 9, weathering: isWaste ? 0.82 : 0.10 });
      const capBody = new T.Mesh(new T.CylinderGeometry(0.0178, 0.0182, 0.022, 24), capMat);
      capBody.position.y = 0.304 * hScale;
      capG.add(capBody);
      const capRing = new T.Mesh(new T.TorusGeometry(0.0182, 0.0022, 8, 24), goldMat);
      capRing.rotation.x = Math.PI * 0.5;
      capRing.position.y = 0.293 * hScale;
      capG.add(capRing);
      const capTop = new T.Mesh(new T.CylinderGeometry(0.0158, 0.0168, 0.004, 24), goldMat);
      capTop.position.y = 0.316 * hScale;
      capG.add(capTop);
      const sealMat = _mat(isWaste ? 0xc2b086 : 0xf2e8cf, { seed: seed + 13, weathering: isWaste ? 0.85 : 0.15 });
      const neckCollar = new T.Mesh(new T.CylinderGeometry(0.0156, 0.0162, 0.026, 20, 1, true), sealMat);
      neckCollar.position.y = 0.275 * hScale;
      capG.add(neckCollar);

      // 昭和和纸酒标（废土态泛黄水渍 + 撕角缺口）
      const lblMat = HKP.makePrintMat(`sake_lbl_v41_${pal.title}_${wTag}_${seed % 7}`, 256, 192, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#cbb98f' : '#f4ecd6';
        g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? '#7c3428' : pal.accent; g.lineWidth = 6; g.strokeRect(8, 8, w - 16, h - 16);
        g.strokeStyle = isWaste ? '#8a723c' : '#c49a3a'; g.lineWidth = 2; g.strokeRect(16, 16, w - 32, h - 32);
        g.fillStyle = isWaste ? '#4c4234' : '#3c342b'; g.font = 'bold 18px serif'; g.textAlign = 'center';
        g.fillText(pal.sub, w * 0.5, 44);
        g.fillStyle = isWaste ? '#2c261f' : '#1b1815'; g.font = 'bold 44px serif';
        g.fillText(pal.title, w * 0.5, 108);
        g.fillStyle = isWaste ? '#82362a' : pal.accent;
        g.fillRect(w * 0.74, 120, 26, 26);
        g.fillStyle = '#f4ecd6'; g.font = 'bold 15px serif';
        g.fillText('光', w * 0.74 + 13, 139);
        g.fillStyle = '#5c4e3e'; g.font = 'bold 14px sans-serif';
        g.fillText('光坂酒造株式会社 · 720ml', w * 0.5, 166);
        if (isWaste) {
          _drawGrime(g, w, h, seed + 21, 1.15);
          // 右上与左下撕角缺口
          g.globalCompositeOperation = 'destination-out';
          g.beginPath(); g.moveTo(w - 38, 0); g.lineTo(w, 0); g.lineTo(w, 42); g.lineTo(w - 16, 26); g.closePath(); g.fill();
          g.beginPath(); g.moveTo(0, h - 30); g.lineTo(28, h); g.lineTo(0, h); g.closePath(); g.fill();
          g.globalCompositeOperation = 'source-over';
        }
      }, { noSnow: true, transparent: true });
      const lbl = new T.Mesh(new T.CylinderGeometry(0.0427, 0.0427, 0.104, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84), lblMat);
      lbl.position.y = 0.098 * hScale;
      labelG.add(lbl);

      root.userData.colliders = [HKP.colliderCylinder('sake_bottle', [0, 0, 0], [0, 0.318 * hScale, 0], 0.043)];
    } else if (variant === 'ramuneBottle') {
      const ramunePal = [
        { glass: 0x9be2e8, wasteGlass: 0x8ea8a6, liq: 0x62cad8, cap: 0x1e6eb8, title: 'ラムネ', sub: '光坂鉱泉', tag: '#1a68b2' },
        { glass: 0xb0ebbc, wasteGlass: 0x92a896, liq: 0x66cc78, cap: 0x248c46, title: 'メロン', sub: '光坂ラムネ', tag: '#1f7d3c' },
        { glass: 0xf4c6d4, wasteGlass: 0xb49aa2, liq: 0xe684a2, cap: 0xc93b6b, title: 'イチゴ', sub: '光坂ラムネ', tag: '#b83260' },
      ];
      const pal = _pick(ramunePal, seed);
      const pts = [
        new T.Vector2(0.000, 0.005),
        new T.Vector2(0.025, 0.000),
        new T.Vector2(0.0295, 0.007),
        new T.Vector2(0.0295, 0.118),
        new T.Vector2(0.0270, 0.132),
        new T.Vector2(0.0175, 0.146),
        new T.Vector2(0.0142, 0.156),
        new T.Vector2(0.0218, 0.172),
        new T.Vector2(0.0212, 0.186),
        new T.Vector2(0.0168, 0.198),
        new T.Vector2(0.0192, 0.204),
        new T.Vector2(0.0155, 0.208),
      ];
      const glassMat = new T.MeshToonMaterial({
        color: isWaste ? pal.wasteGlass : pal.glass, transparent: true,
        opacity: isWaste ? 0.62 : 0.44, depthWrite: false, side: T.DoubleSide,
      });
      const bottle = new T.Mesh(new T.LatheGeometry(pts, 24), glassMat);
      bottle.castShadow = true;
      bodyG.add(bottle);

      const rib = new T.Mesh(new T.TorusGeometry(0.0282, 0.0018, 8, 24), glassMat);
      rib.rotation.x = Math.PI * 0.5;
      rib.position.y = 0.122;
      bodyG.add(rib);

      // 汽水液柱（两态均可饮用，废土态液位略低且微浊）
      const liqH = isWaste ? 0.112 : 0.140;
      const liqPts = [
        new T.Vector2(0.000, 0.006),
        new T.Vector2(0.0265, 0.006),
        new T.Vector2(0.0265, Math.min(0.112, liqH)),
        new T.Vector2(isWaste ? 0.025 : 0.0145, liqH),
        new T.Vector2(0.000, liqH),
      ];
      liquidG.add(new T.Mesh(new T.LatheGeometry(liqPts, 20), new T.MeshToonMaterial({
        color: pal.liq, transparent: true, opacity: isWaste ? 0.52 : 0.66,
      })));
      const bubMat = new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: isWaste ? 0.32 : 0.68 });
      const bubCount = isWaste ? 4 : 9;
      for (let i = 0; i < bubCount; i++) {
        const b = new T.Mesh(new T.SphereGeometry(0.0018 + rn() * 0.0014, 8, 8), bubMat);
        const a = rn() * Math.PI * 2, r = 0.004 + rn() * 0.016;
        b.position.set(Math.cos(a) * r, 0.022 + rn() * (liqH - 0.03), Math.sin(a) * r);
        liquidG.add(b);
      }

      // 弹珠 + 塑料盖
      const marbleOuter = new T.Mesh(new T.SphereGeometry(0.0092, 16, 16), new T.MeshToonMaterial({ color: 0xb8f2ff, transparent: true, opacity: 0.85 }));
      marbleOuter.position.set(0.002, 0.168, 0.001);
      bodyG.add(marbleOuter);
      const marbleGlint = new T.Mesh(new T.SphereGeometry(0.0034, 10, 10), new T.MeshBasicMaterial({ color: 0xffffff }));
      marbleGlint.position.set(0.005, 0.171, 0.005);
      bodyG.add(marbleGlint);

      const capMat = _mat(pal.cap, { seed: seed + 4, weathering: isWaste ? 0.85 : 0.12 });
      const capSkirt = new T.Mesh(new T.CylinderGeometry(0.0205, 0.0218, 0.014, 24), capMat);
      capSkirt.position.y = 0.206;
      capG.add(capSkirt);
      const capTopRim = new T.Mesh(new T.TorusGeometry(0.0175, 0.0026, 8, 24), capMat);
      capTopRim.rotation.x = Math.PI * 0.5;
      capTopRim.position.y = 0.214;
      capG.add(capTopRim);
      const capInnerHole = new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 0.004, 18), _mat(0x163858, { noSnow: true }));
      capInnerHole.position.y = 0.2135;
      capG.add(capInnerHole);

      // 废土态瓶颈灰垢环
      if (isWaste) {
        const grimeRing = new T.Mesh(new T.TorusGeometry(0.0155, 0.0028, 8, 20), _mat(0x7c7056, { weathering: 0.9 }));
        grimeRing.rotation.x = Math.PI * 0.5;
        grimeRing.position.y = 0.155;
        bodyG.add(grimeRing);
      }

      const lblMat = HKP.makePrintMat(`ramune_lbl_v41_${pal.title}_${wTag}_${seed % 5}`, 256, 128, (g, w, h) => {
        g.clearRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#cfc8b4' : '#f4fbfc';
        g.fillRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#5a707a' : pal.tag;
        g.fillRect(0, 0, w, 18); g.fillRect(0, h - 18, w, 18);
        g.fillStyle = 'rgba(110, 210, 230, 0.35)';
        for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(20 + i * 21, 36 + (i % 3) * 24, 6 + (i % 2) * 3, 0, Math.PI * 2); g.fill(); }
        g.fillStyle = isWaste ? '#4a5f68' : pal.tag; g.font = 'bold 42px sans-serif'; g.textAlign = 'center';
        g.fillText(pal.title, w * 0.5, 76);
        g.fillStyle = '#2d4b58'; g.font = 'bold 16px sans-serif';
        g.fillText(`${pal.sub} · 200ml`, w * 0.5, 102);
        if (isWaste) _drawGrime(g, w, h, seed + 31, 1.0);
      }, { noSnow: true, transparent: true });
      const lbl = new T.Mesh(new T.CylinderGeometry(0.0301, 0.0301, 0.056, 24, 1, true), lblMat);
      lbl.position.y = 0.064;
      labelG.add(lbl);

      root.userData.colliders = [HKP.colliderCylinder('ramune_bottle', [0, 0, 0], [0, 0.217, 0], 0.031)];
    } else if (variant === 'sodaCan' || variant === 'coffeeCan') {
      const isCoffee = variant === 'coffeeCan';
      const R = isCoffee ? 0.0268 : 0.0330;
      const H = isCoffee ? 0.106 : 0.124;
      const topR = R * 0.86;
      const aluMat = _metalMat(isWaste ? 0xa49b8c : 0xd6dce0, { seed: seed + 2, weathering: isWaste ? 0.88 : 0.10 });
      const darkAluMat = _metalMat(isWaste ? 0x6b4832 : 0x889298, { seed: seed + 6, weathering: isWaste ? 0.90 : 0.12 });

      const pts = [
        new T.Vector2(0.000, 0.005),
        new T.Vector2(R * 0.72, 0.004),
        new T.Vector2(R * 0.84, 0.000),
        new T.Vector2(R * 0.94, 0.005),
        new T.Vector2(R, 0.012),
      ];
      if (isCoffee) {
        pts.push(new T.Vector2(R, 0.022), new T.Vector2(R * 0.975, 0.0245), new T.Vector2(R, 0.027));
        pts.push(new T.Vector2(R, H - 0.025), new T.Vector2(R * 0.975, H - 0.0225), new T.Vector2(R, H - 0.020));
      }
      pts.push(
        new T.Vector2(R, H - 0.014),
        new T.Vector2(topR + 0.0018, H - 0.004),
        new T.Vector2(topR + 0.0022, H),
        new T.Vector2(topR - 0.0012, H),
        new T.Vector2(topR - 0.0016, H - 0.0045),
        new T.Vector2(0.000, H - 0.0048)
      );
      const canGeo = new T.LatheGeometry(pts, 28);
      // 废土态：实体局部微凹陷（未漏液、密封可饮用，但有明显磕碰凹痕）
      const dentAngle = rn() * Math.PI * 2;
      const dentY = H * (0.38 + rn() * 0.24);
      const applyDent = (geo) => {
        if (!isWaste) return;
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
          const r = Math.hypot(x, z);
          if (r < R * 0.85 || y < 0.018 || y > H - 0.018) continue;
          const ang = Math.atan2(z, x);
          let da = Math.abs(ang - dentAngle);
          if (da > Math.PI) da = Math.PI * 2 - da;
          const dy = Math.abs(y - dentY);
          const d = Math.hypot(da * 0.55, dy / (H * 0.22));
          if (d < 1.0) {
            const k = (1 - Math.cos((1 - d) * Math.PI)) * 0.5 * 0.14;
            pos.setXYZ(i, x * (1 - k), y, z * (1 - k));
          }
        }
        geo.computeVertexNormals();
      };
      applyDent(canGeo);
      const canMesh = new T.Mesh(canGeo, aluMat);
      canMesh.castShadow = true;
      bodyG.add(canMesh);

      // 废土态卷边锈环
      if (isWaste) {
        const rustMat = _metalMat(0x7c3e1c, { seed: seed + 15, weathering: 0.92 });
        const topRust = new T.Mesh(new T.TorusGeometry(topR + 0.0012, 0.0018, 8, 24), rustMat);
        topRust.rotation.x = Math.PI * 0.5;
        topRust.position.y = H - 0.001;
        capG.add(topRust);
      }

      // 顶盖开口压痕 + 铆钉 + 镂空金属拉环
      const lidY = H - 0.0044;
      const score = new T.Mesh(new T.CylinderGeometry(R * 0.24, R * 0.20, 0.0012, 16), darkAluMat);
      score.scale.set(0.75, 1, 1.15);
      score.position.set(0, lidY + 0.0005, R * 0.34);
      capG.add(score);
      const rivet = new T.Mesh(new T.CylinderGeometry(0.0024, 0.0026, 0.0022, 12), darkAluMat);
      rivet.position.set(0, lidY + 0.0012, 0.001);
      capG.add(rivet);
      const tabFront = new T.Mesh(new T.BoxGeometry(0.008, 0.0014, 0.010), aluMat);
      tabFront.position.set(0, lidY + 0.0020, 0.006);
      capG.add(tabFront);
      const tabLoop = new T.Mesh(new T.TorusGeometry(0.0062, 0.0014, 8, 18), aluMat);
      tabLoop.rotation.x = Math.PI * 0.5;
      tabLoop.scale.set(0.85, 1.15, 1);
      tabLoop.position.set(0, lidY + 0.0022, -0.007);
      capG.add(tabLoop);

      // 昭和环绕印刷罐身（废土态褪色+锈斑+划痕）
      let lblMat;
      if (isCoffee) {
        const cPals = [
          { bg: '#4a2812', band: '#f3e5c8', accent: '#c99738', name: '光坂珈琲', sub: 'BLEND COFFEE' },
          { bg: '#1e1c1a', band: '#d8b468', accent: '#9e2b20', name: '炭焼黒',   sub: 'BLACK 190g' },
          { bg: '#8a5632', band: '#fbf2e0', accent: '#5a3218', name: 'カフェオレ', sub: 'MILK COFFEE' },
        ];
        const cp = _pick(cPals, seed);
        lblMat = HKP.makePrintMat(`coffee_can_v41_${cp.name}_${wTag}_${seed % 5}`, 256, 128, (g, w, h) => {
          g.fillStyle = cp.bg; g.fillRect(0, 0, w, h);
          g.fillStyle = cp.band; g.fillRect(0, 32, w, 58);
          g.fillStyle = cp.accent; g.fillRect(0, 26, w, 6); g.fillRect(0, 90, w, 6);
          g.fillStyle = cp.bg; g.font = 'bold 30px serif'; g.textAlign = 'center';
          g.fillText(cp.name, w * 0.5, 68);
          g.fillStyle = '#5c4228'; g.font = 'bold 12px sans-serif';
          g.fillText(cp.sub, w * 0.5, 84);
          g.fillStyle = cp.band; g.font = 'bold 11px sans-serif';
          g.fillText('HOT & COLD · 190g', w * 0.5, 114);
          if (isWaste) _drawGrime(g, w, h, seed + 41, 1.25);
        }, { noSnow: true });
      } else {
        const sPals = [
          { bg: '#d63426', band: '#fff8ea', accent: '#f2b824', name: '光坂サイダー', sub: 'SHOWA SODA · 350ml' },
          { bg: '#228c4e', band: '#f2fce8', accent: '#a8e642', name: 'メロンソーダ', sub: 'MELON SODA · 350ml' },
          { bg: '#e8761c', band: '#fff7e2', accent: '#f8d030', name: 'みかん炭酸',   sub: 'ORANGE · 350ml' },
        ];
        const sp = _pick(sPals, seed);
        lblMat = HKP.makePrintMat(`soda_can_v41_${sp.name}_${wTag}_${seed % 5}`, 256, 128, (g, w, h) => {
          g.fillStyle = sp.bg; g.fillRect(0, 0, w, h);
          g.fillStyle = sp.accent; g.fillRect(0, 20, w, 8); g.fillRect(0, h - 24, w, 8);
          g.fillStyle = sp.band; g.fillRect(0, 34, w, 56);
          g.fillStyle = 'rgba(255,255,255,0.22)';
          for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(24 + i * 44, 12, 5, 0, Math.PI * 2); g.fill(); }
          g.fillStyle = sp.bg; g.font = 'bold 28px sans-serif'; g.textAlign = 'center';
          g.fillText(sp.name, w * 0.5, 68);
          g.fillStyle = '#3c3c3c'; g.font = 'bold 11px sans-serif';
          g.fillText(sp.sub, w * 0.5, 84);
          if (isWaste) _drawGrime(g, w, h, seed + 43, 1.25);
        }, { noSnow: true });
      }
      const wrapGeo = new T.CylinderGeometry(R + 0.0005, R + 0.0005, H - 0.028, 28, 8, true);
      wrapGeo.translate(0, H * 0.5 - 0.001, 0);
      applyDent(wrapGeo);
      labelG.add(new T.Mesh(wrapGeo, lblMat));

      root.userData.colliders = [HKP.colliderCylinder(variant, [0, 0, 0], [0, H, 0], R + 0.001)];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, liquid: liquidG, cap: capG, label: labelG }, 'atomic_food_drink/bottlesAndCans', seed, weathering);
  }

  function buildHeroMilkBottle(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const _rawV = opts.flavor || opts.variant || 'milkBottle';
    // 两态均默认满装可饮用（鲜奶 / 低脂 / 咖啡奶），仅显式传 emptyBottle 时才空瓶
    const _drinkable = ['wholeMilk', 'lowFatMilk', 'coffeeMilk'];
    const flavor = (_drinkable.includes(_rawV) || _rawV === 'emptyBottle') ? _rawV : _pick(_drinkable, seed);
    const root = HKP.createPropRoot(parent, opts, `prop_milkBottle_${flavor}_${wTag}`);
    const glassG = new T.Group(); glassG.name = 'glass'; root.add(glassG);
    const liquidG = new T.Group(); liquidG.name = 'liquid'; root.add(liquidG);
    const capG = new T.Group(); capG.name = 'cap'; root.add(capG);

    const H = 0.174;
    const cfg = flavor === 'lowFatMilk'
      ? { liquid: isWaste ? 0xdbe0d8 : 0xf0f6fa, cap: isWaste ? 0x4b6a88 : 0x2664a8, hood: isWaste ? '#4b6a88' : '#2664a8', label: '低脂肪乳', sub: '光坂牛乳' }
      : flavor === 'coffeeMilk'
      ? { liquid: isWaste ? 0x7e5432 : 0x9b663c, cap: isWaste ? 0x5c3e26 : 0x764520, hood: isWaste ? '#5c3e26' : '#764520', label: 'コーヒー', sub: '光坂珈琲' }
      : flavor === 'emptyBottle'
      ? { liquid: null, cap: 0xc8382c, hood: '#c8382c', label: '特選鮮乳', sub: '光坂牛乳' }
      : { liquid: isWaste ? 0xe4dac0 : 0xfbf6e8, cap: isWaste ? 0x8e4036 : 0xc8382c, hood: isWaste ? '#8e4036' : '#c8382c', label: '特選鮮乳', sub: '光坂牛乳' };

    const pts = [
      new T.Vector2(0.000, 0.003), new T.Vector2(0.024, 0.000),
      new T.Vector2(0.0288, 0.008), new T.Vector2(0.0288, 0.095),
      new T.Vector2(0.0260, 0.114), new T.Vector2(0.0176, 0.133),
      new T.Vector2(0.0156, 0.156), new T.Vector2(0.0200, 0.164),
      new T.Vector2(0.0200, 0.172), new T.Vector2(0.0145, 0.172),
    ];
    const glassMat = new T.MeshToonMaterial({
      color: isWaste ? 0xc2c6b8 : 0xeef7f9, transparent: true,
      opacity: isWaste ? 0.50 : 0.34, depthWrite: false, side: T.DoubleSide,
    });
    const glassMesh = new T.Mesh(new T.LatheGeometry(pts, 24), glassMat);
    glassMesh.castShadow = true;
    glassG.add(glassMesh);

    // 日常态靠光滑玻璃质感呈现，不叠加贯穿标签的竖条白片

    const lblMat = HKP.makePrintMat(`milk_lbl_v41_${flavor}_${wTag}_${seed % 5}`, 224, 112, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.fillStyle = isWaste ? 'rgba(214,200,168,0.94)' : 'rgba(250,246,236,0.96)';
      g.fillRect(0, 10, w, h - 20);
      g.fillStyle = cfg.hood;
      g.fillRect(0, 10, w, 15); g.fillRect(0, h - 20, w, 10);
      g.fillStyle = cfg.hood; g.font = 'bold 30px sans-serif'; g.textAlign = 'center';
      g.fillText(cfg.sub, w * 0.5, 58);
      g.fillStyle = '#364452'; g.font = 'bold 15px sans-serif';
      g.fillText(`${cfg.label} · 180ml`, w * 0.5, 82);
      if (isWaste) _drawGrime(g, w, h, seed + 53, 1.05);
    }, { noSnow: true, transparent: true });
    const lblMesh = new T.Mesh(new T.CylinderGeometry(0.0295, 0.0295, 0.060, 24, 1, true), lblMat);
    lblMesh.position.y = 0.056;
    glassG.add(lblMesh);

    if (cfg.liquid !== null) {
      const topY = isWaste ? 0.132 : 0.148;
      const liqPts = [
        new T.Vector2(0.000, 0.005), new T.Vector2(0.0255, 0.005),
        new T.Vector2(0.0255, 0.095), new T.Vector2(0.0225, 0.112),
        new T.Vector2(0.0146, topY), new T.Vector2(0.000, topY),
      ];
      const liqMesh = new T.Mesh(new T.LatheGeometry(liqPts, 20), new T.MeshToonMaterial({ color: cfg.liquid }));
      liqMesh.castShadow = true;
      liquidG.add(liqMesh);
    }

    if (flavor !== 'emptyBottle') {
      const capMat = _mat(cfg.cap, { seed: seed + 3, weathering: isWaste ? 0.85 : 0.12 });
      const capDisk = new T.Mesh(new T.CylinderGeometry(0.0190, 0.0190, 0.006, 20), capMat);
      capDisk.position.y = 0.173;
      capG.add(capDisk);
      const hoodMat = _mat(isWaste ? 0xcfc098 : 0xf5efe0, { seed: seed + 7, weathering: isWaste ? 0.85 : 0.15 });
      const hoodMesh = new T.Mesh(new T.CylinderGeometry(0.0205, 0.0265, 0.028, 20, 1, true), hoodMat);
      hoodMesh.position.y = 0.161;
      if (isWaste) hoodMesh.rotation.z = 0.06; // 废土态防尘纸罩微歪褶皱
      capG.add(hoodMesh);
      const hoodTop = new T.Mesh(new T.CircleGeometry(0.0205, 20), capMat);
      hoodTop.rotation.x = -Math.PI * 0.5;
      hoodTop.position.y = 0.1755;
      capG.add(hoodTop);
      const band = new T.Mesh(new T.TorusGeometry(0.0222, 0.0019, 8, 20), capMat);
      band.rotation.x = Math.PI * 0.5;
      band.position.y = 0.157;
      capG.add(band);
    }

    root.userData.colliders = [HKP.colliderCylinder('milk_bottle', [0, 0, 0], [0, H, 0], 0.030)];
    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { glass: glassG, liquid: liquidG, cap: capG }, 'atomic_food_drink/bottlesAndCans', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 2. 昭和冷饮冰品单体（frozenTreats）
  //    3 纯单体：popsicle | iceCreamCup | iceCreamCone
  //    L1 两态：日常完好 / 废土融化微损（两态均可食用）
  // --------------------------------------------------------------------------
  function buildHeroFrozenTreats(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const rn = _rng(seed);
    const variant = opts.variant || 'popsicle';
    const root = HKP.createPropRoot(parent, opts, `prop_frozen_${variant}_${wTag}`);
    const bodyG = new T.Group(); bodyG.name = 'body'; root.add(bodyG);
    const detailG = new T.Group(); detailG.name = 'detail'; root.add(detailG);

    if (variant === 'popsicle') {
      const pals = [
        { main: 0x4cc9e8, waste: 0x5c7276, tip: 0xf4fcff, stick: 0xdcb882 },
        { main: 0xec5a72, waste: 0x7c5258, tip: 0xffd8e0, stick: 0xdcb882 },
        { main: 0x62b458, waste: 0x546648, tip: 0xeaf6d4, stick: 0xdcb882 },
        { main: 0xf49428, waste: 0x7d603a, tip: 0xffe8b4, stick: 0xdcb882 },
      ];
      const pal = _pick(pals, seed);
      const hw = 0.025 + rn() * 0.004, hh = 0.050 + rn() * 0.006;
      const shp = new T.Shape();
      shp.moveTo(-hw, 0);
      shp.lineTo(-hw, hh * 0.72);
      shp.absarc(0, hh * 0.72, hw, Math.PI, 0, true);
      shp.lineTo(hw, 0);
      shp.closePath();
      const iceGeo = new T.ExtrudeGeometry(shp, {
        depth: 0.015, bevelEnabled: true, bevelThickness: 0.0045, bevelSize: 0.004, bevelSegments: 4, curveSegments: 16,
      });
      iceGeo.translate(0, 0.062, -0.0075);
      const iceMesh = new T.Mesh(iceGeo, _mat(isWaste ? pal.waste : pal.main, { seed: seed + 1, weathering: isWaste ? 0.88 : 0.08 }));
      if (isWaste) {
        // 断电废土态：冰棍严重融化塌缩变薄、偏斜干涸粘在包装袋内
        iceMesh.scale.set(0.82, 0.64, 0.52);
        iceMesh.position.set(0.002, 0.016, 0);
        iceMesh.rotation.z = (rn() - 0.5) * 0.16;
      }
      iceMesh.castShadow = true;
      bodyG.add(iceMesh);

      if (!isWaste) {
        const grooveMat = _mat(pal.tip, { seed: seed + 3, weathering: 0.08 });
        for (const sx of [-0.010, 0.010]) {
          for (const sz of [-0.0112, 0.0112]) {
            const gBar = new T.Mesh(new T.CapsuleGeometry(0.0020, 0.036, 6, 10), grooveMat);
            gBar.position.set(sx, 0.096, sz);
            detailG.add(gBar);
          }
        }
      } else {
        // 废土态：粘稠深色糖浆融渍 + 霉点残块
        const dripMat = _mat(0x4a3d2e, { weathering: 0.85 });
        const moldMat = _mat(0x4c6042, { weathering: 0.75 });
        for (const dx of [-0.014, 0.013, 0.002]) {
          const drip = new T.Mesh(new T.CapsuleGeometry(0.0038, 0.018 + rn() * 0.012, 6, 8), dripMat);
          drip.position.set(dx, 0.056, (rn() - 0.5) * 0.005);
          detailG.add(drip);
        }
        for (let m = 0; m < 3; m++) {
          const mf = new T.Mesh(new T.SphereGeometry(0.004 + rn() * 0.002, 8, 6), moldMat);
          mf.scale.set(1.2, 0.6, 0.8);
          mf.position.set((rn() - 0.5) * 0.024, 0.068 + rn() * 0.025, 0.006);
          detailG.add(mf);
        }
      }

      const stickMat = _mat(isWaste ? 0x5c462e : pal.stick, { seed: seed + 5, style: 'wood', weathering: isWaste ? 0.92 : 0.15 });
      const stick = new T.Mesh(new T.BoxGeometry(0.0115, 0.072, 0.0032), stickMat);
      stick.position.set(0, 0.036, 0);
      stick.castShadow = true;
      detailG.add(stick);
      const stickTip = new T.Mesh(new T.CylinderGeometry(0.00575, 0.00575, 0.0032, 12), stickMat);
      stickTip.rotation.x = Math.PI * 0.5;
      stickTip.position.set(0, 0.005, 0);
      detailG.add(stickTip);

      const wrapMat = new T.MeshToonMaterial({ color: isWaste ? 0xb6a888 : 0xffffff, transparent: true, opacity: isWaste ? 0.56 : 0.30, side: T.DoubleSide });
      const wrap = new T.Mesh(new T.CylinderGeometry(0.033, 0.022, 0.048, 16, 1, true), wrapMat);
      wrap.scale.set(isWaste ? 0.96 : 1.0, 1.0, isWaste ? 0.38 : 0.52);
      wrap.position.set(0, 0.072, 0);
      if (isWaste) wrap.rotation.z = 0.18;
      detailG.add(wrap);

      root.userData.colliders = [{ id: 'popsicle', kind: 'solid', shape: 'obb', center: [0, 0.082, 0], size: [0.062, 0.164, 0.026] }];
    } else if (variant === 'iceCreamCup') {
      const pals = [
        { scoop: 0xfff6dc, waste: 0x7d745a, swirl: 0xe6b86a, cup: '#2c7eb8', name: 'バニラ' },
        { scoop: 0xffd0dc, waste: 0x7a5c5e, swirl: 0xd94b70, cup: '#d6486c', name: 'イチゴ' },
        { scoop: 0x8cc268, waste: 0x526044, swirl: 0x4c7c32, cup: '#3b8248', name: '宇治抹茶' },
      ];
      const pal = _pick(pals, seed);
      const cupPts = [
        new T.Vector2(0.000, 0.004), new T.Vector2(0.030, 0.000),
        new T.Vector2(0.032, 0.006), new T.Vector2(0.040, 0.066),
        new T.Vector2(0.043, 0.070), new T.Vector2(0.041, 0.073),
        new T.Vector2(0.038, 0.070), new T.Vector2(0.036, 0.062),
      ];
      const cup = new T.Mesh(new T.LatheGeometry(cupPts, 24), _mat(isWaste ? 0xa3977c : 0xf8f3e6, { seed: seed + 2, weathering: isWaste ? 0.92 : 0.15 }));
      if (isWaste) cup.scale.set(1.07, 0.90, 0.88); // 纸杯受潮压瘪变形
      cup.castShadow = true;
      bodyG.add(cup);

      const lblMat = HKP.makePrintMat(`icecup_v42_${pal.name}_${wTag}_${seed % 5}`, 256, 96, (g, w, h) => {
        g.fillStyle = isWaste ? '#a89c80' : '#faf5e8'; g.fillRect(0, 0, w, h);
        g.fillStyle = isWaste ? '#545d60' : pal.cup; g.fillRect(0, 0, w, 16); g.fillRect(0, h - 12, w, 12);
        for (let i = 0; i < 16; i++) { g.beginPath(); g.arc(8 + i * 16, 16, 7, 0, Math.PI); g.fill(); }
        g.fillStyle = isWaste ? '#42494b' : pal.cup; g.font = 'bold 26px sans-serif'; g.textAlign = 'center';
        g.fillText(pal.name, w * 0.5, 56);
        g.fillStyle = '#4c4338'; g.font = 'bold 12px sans-serif';
        g.fillText('光坂アイスクリーム', w * 0.5, 76);
        if (isWaste) _drawGrime(g, w, h, seed + 61, 1.8);
      }, { noSnow: true });
      const cupWrap = new T.Mesh(new T.CylinderGeometry(0.0403, 0.0323, 0.056, 24, 1, true), lblMat);
      cupWrap.position.y = 0.036;
      if (isWaste) cupWrap.scale.set(1.07, 0.90, 0.88);
      bodyG.add(cupWrap);

      if (isWaste) {
        // 废土态：冰激凌彻底融化下陷为暗浊发霉泥浆层（绝不再鼓出鲜亮冰球！）
        const puddle = new T.Mesh(new T.CylinderGeometry(0.036, 0.034, 0.008, 22), _mat(pal.waste, { seed: seed + 4, weathering: 0.90 }));
        puddle.scale.set(1.05, 1.0, 0.88);
        puddle.position.y = 0.050;
        detailG.add(puddle);
        const moldMat = _mat(0x485e3e, { weathering: 0.8 });
        for (let m = 0; m < 4; m++) {
          const a = m * 1.6 + rn() * 0.5;
          const spot = new T.Mesh(new T.SphereGeometry(0.0055 + rn() * 0.003, 8, 6), moldMat);
          spot.scale.set(1.2, 0.35, 1.1);
          spot.position.set(Math.cos(a) * 0.016, 0.055, Math.sin(a) * 0.014);
          detailG.add(spot);
        }
      } else {
        const scoop = new T.Mesh(new T.SphereGeometry(0.0375, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.62), _mat(pal.scoop, { seed: seed + 4, weathering: 0.05 }));
        scoop.position.y = 0.060;
        scoop.castShadow = true;
        detailG.add(scoop);
        const swirl = new T.Mesh(new T.TorusGeometry(0.018, 0.0055, 10, 20), _mat(pal.swirl, { seed: seed + 7, weathering: 0.05 }));
        swirl.rotation.x = Math.PI * 0.5;
        swirl.position.y = 0.088;
        detailG.add(swirl);
      }
      const spoon = new T.Mesh(new T.BoxGeometry(0.011, 0.064, 0.0022), _mat(isWaste ? 0x5c462e : 0xdcb880, { style: 'wood', weathering: isWaste ? 0.92 : 0.15 }));
      spoon.position.set(0.016, isWaste ? 0.068 : 0.092, 0.006);
      spoon.rotation.set(0.24, 0.2, isWaste ? -0.92 : -0.48);
      detailG.add(spoon);

      root.userData.colliders = [HKP.colliderCylinder('ice_cream_cup', [0, 0, 0], [0, isWaste ? 0.088 : 0.115, 0], 0.043)];
    } else {
      const pals = [
        { cream: 0xfff8e6, waste: 0x867d64, drizzle: 0x6b3818 },
        { cream: 0x92c86e, waste: 0x586646, drizzle: 0x48762e },
        { cream: 0xffc8d8, waste: 0x826064, drizzle: 0xd9446c },
      ];
      const pal = _pick(pals, seed);
      const waffleMat = HKP.makePrintMat(`waffle_v42_${wTag}`, 128, 128, (g, w, h) => {
        g.fillStyle = isWaste ? '#6a4a24' : '#d49a4e'; g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? '#3c240c' : '#a46a24'; g.lineWidth = 3;
        for (let i = -h; i < w + h; i += 16) {
          g.beginPath(); g.moveTo(i, 0); g.lineTo(i + h, h); g.stroke();
          g.beginPath(); g.moveTo(i, h); g.lineTo(i + h, 0); g.stroke();
        }
        if (isWaste) _drawGrime(g, w, h, seed + 67, 1.5);
      }, { noSnow: true });
      const conePts = [
        new T.Vector2(0.0025, 0.000), new T.Vector2(0.0285, 0.105),
        new T.Vector2(0.0310, 0.110), new T.Vector2(0.0275, 0.110),
      ];
      const cone = new T.Mesh(new T.LatheGeometry(conePts, 24), waffleMat);
      if (isWaste) cone.scale.set(1.06, 0.92, 0.90);
      cone.castShadow = true;
      bodyG.add(cone);

      const sleeve = new T.Mesh(new T.CylinderGeometry(0.0215, 0.0095, 0.048, 20, 1, true), _mat(isWaste ? 0x9c8e70 : 0xf6efe0, { seed: seed + 3, weathering: isWaste ? 0.92 : 0.15 }));
      sleeve.position.y = 0.048;
      detailG.add(sleeve);

      const crMat = _mat(isWaste ? pal.waste : pal.cream, { seed: seed + 6, weathering: isWaste ? 0.88 : 0.04 });
      const swirlG = new T.Group();
      if (isWaste) {
        // 废土态：甜筒顶部彻底融塌歪斜 + 发霉斑块
        swirlG.scale.set(1.12, 0.48, 1.08);
        swirlG.rotation.z = 0.28;
        swirlG.position.set(0.008, 0.048, 0);
      }
      const tiers = [
        { r: 0.024, tube: 0.0115, y: 0.114 },
        { r: 0.017, tube: 0.0102, y: 0.130 },
        { r: 0.010, tube: 0.0082, y: 0.145 },
      ];
      for (const tr of tiers) {
        const ring = new T.Mesh(new T.TorusGeometry(tr.r, tr.tube, 12, 24), crMat);
        ring.rotation.x = Math.PI * 0.5;
        ring.position.y = tr.y;
        ring.castShadow = true;
        swirlG.add(ring);
      }
      const peak = new T.Mesh(new T.ConeGeometry(0.011, 0.024, 16), crMat);
      peak.position.set(0.002, 0.161, 0);
      peak.rotation.z = isWaste ? -0.65 : -0.22;
      swirlG.add(peak);
      if (!isWaste) {
        const wafer = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0032, 0.042, 10), _mat(pal.drizzle, { weathering: 0.1 }));
        wafer.position.set(0.016, 0.142, 0.006);
        wafer.rotation.z = -0.52;
        swirlG.add(wafer);
      } else {
        const moldMat = _mat(0x4b6040, { weathering: 0.85 });
        for (const [mx, my, mz] of [[0.014, 0.120, 0.012], [-0.012, 0.132, 0.008], [0.004, 0.118, -0.014]]) {
          const mf = new T.Mesh(new T.SphereGeometry(0.006, 8, 6), moldMat);
          mf.position.set(mx, my, mz);
          swirlG.add(mf);
        }
      }
      detailG.add(swirlG);

      root.userData.colliders = [HKP.colliderCylinder('ice_cream_cone', [0, 0, 0], [0, isWaste ? 0.136 : 0.172, 0], 0.034)];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, detail: detailG }, 'atomic_food_drink/frozenTreats', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 3. 纯喫茶甜品与餐具单体（cafeDessertSet）
  //    4 纯单体：pudding | shortcake | toast | thermos
  //    L1 两态：日常完好 / 废土旧化（两态均可食用/饮用，修复 thermos 真中空弧形壶嘴！）
  // --------------------------------------------------------------------------
  function buildHeroCafeDessertSet(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const rn = _rng(seed);
    const variant = opts.variant || 'pudding';
    const root = HKP.createPropRoot(parent, opts, `prop_dessert_${variant}_${wTag}`);
    const dishG = new T.Group(); dishG.name = 'dish'; root.add(dishG);
    const foodG = new T.Group(); foodG.name = 'food'; root.add(foodG);

    if (variant === 'pudding') {
      const silverMat = _metalMat(isWaste ? 0x8a867c : 0xd4dce0, { seed: seed + 2, weathering: isWaste ? 0.88 : 0.12 });
      const dishPts = [
        new T.Vector2(0.000, 0.000), new T.Vector2(0.036, 0.000),
        new T.Vector2(0.034, 0.005), new T.Vector2(0.012, 0.014),
        new T.Vector2(0.009, 0.034), new T.Vector2(0.022, 0.044),
        new T.Vector2(0.056, 0.054), new T.Vector2(0.062, 0.062),
        new T.Vector2(0.058, 0.063), new T.Vector2(0.048, 0.054),
        new T.Vector2(0.000, 0.050),
      ];
      const dish = new T.Mesh(new T.LatheGeometry(dishPts, 24), silverMat);
      dish.castShadow = true;
      dishG.add(dish);

      const caramelMat = _mat(isWaste ? 0x241005 : 0x5c2408, { seed: seed + 4, weathering: isWaste ? 0.90 : 0.04 });
      const pool = new T.Mesh(new T.CylinderGeometry(isWaste ? 0.052 : 0.046, 0.042, 0.004, 24), caramelMat);
      pool.position.y = 0.053;
      foodG.add(pool);

      const pudPts = [
        new T.Vector2(0.000, 0.054), new T.Vector2(0.036, 0.054),
        new T.Vector2(0.033, 0.072), new T.Vector2(0.027, 0.098),
        new T.Vector2(0.024, 0.104), new T.Vector2(0.000, 0.105),
      ];
      const pudGrp = new T.Group();
      if (isWaste) {
        // 废土布丁：塌陷偏斜、暗褐变质、表面灰绿霉斑 + 干瘪发黑樱桃
        pudGrp.scale.set(1.12, 0.72, 1.08);
        pudGrp.position.set(0.004, 0.015, 0);
        pudGrp.rotation.z = 0.14;
      }
      const pud = new T.Mesh(new T.LatheGeometry(pudPts, 24), _mat(isWaste ? 0x857448 : 0xf7d060, { seed: seed + 5, weathering: isWaste ? 0.90 : 0.04 }));
      pud.castShadow = true;
      pudGrp.add(pud);
      const cap = new T.Mesh(new T.CylinderGeometry(0.0245, 0.0275, 0.012, 24), caramelMat);
      cap.position.y = 0.100;
      pudGrp.add(cap);
      const creamMat = _mat(isWaste ? 0xa39a80 : 0xfffaf0, { weathering: isWaste ? 0.85 : 0.03 });
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2;
        const p = new T.Mesh(new T.SphereGeometry(isWaste ? 0.0062 : 0.0075, 10, 10), creamMat);
        if (isWaste) p.scale.set(1.2, 0.55, 1.1);
        p.position.set(Math.cos(a) * 0.008, 0.109, Math.sin(a) * 0.008);
        pudGrp.add(p);
      }
      const cherry = new T.Mesh(new T.SphereGeometry(0.0095, 16, 14), _mat(isWaste ? 0x361014 : 0xd41c2c, { weathering: isWaste ? 0.90 : 0.02 }));
      if (isWaste) cherry.scale.set(0.74, 0.60, 0.78);
      cherry.position.set(isWaste ? 0.006 : 0, isWaste ? 0.114 : 0.121, 0);
      pudGrp.add(cherry);
      const stem = new T.Mesh(new T.TorusGeometry(0.012, 0.0012, 6, 14, Math.PI * 0.72), _mat(isWaste ? 0x463d24 : 0x3a6e28, { weathering: 0.4 }));
      stem.position.set(0.010, isWaste ? 0.120 : 0.130, 0);
      stem.rotation.z = isWaste ? 0.9 : 0.4;
      pudGrp.add(stem);
      if (isWaste) {
        const moldMat = _mat(0x4b6240, { weathering: 0.85 });
        const moldMat2 = _mat(0x697856, { weathering: 0.85 });
        for (const [mx, my, mz, mr, alt] of [
          [0.028, 0.074, 0.012, 0.0065, 0], [-0.025, 0.082, 0.015, 0.0055, 1],
          [0.010, 0.096, 0.022, 0.0050, 0], [-0.014, 0.068, -0.024, 0.0060, 1],
          [0.008, 0.108, -0.010, 0.0048, 0],
        ]) {
          const ms = new T.Mesh(new T.SphereGeometry(mr, 8, 6), alt ? moldMat2 : moldMat);
          ms.scale.set(1.15, 0.55, 1.0);
          ms.position.set(mx, my, mz);
          pudGrp.add(ms);
        }
      }
      foodG.add(pudGrp);

      root.userData.colliders = [HKP.colliderCylinder('cafe_pudding', [0, 0, 0], [0, 0.140, 0], 0.062)];
    } else if (variant === 'shortcake') {
      const platePts = [
        new T.Vector2(0.000, 0.002), new T.Vector2(0.050, 0.000),
        new T.Vector2(0.072, 0.006), new T.Vector2(0.082, 0.014),
        new T.Vector2(0.078, 0.015), new T.Vector2(0.056, 0.007),
        new T.Vector2(0.000, 0.006),
      ];
      const plate = new T.Mesh(new T.LatheGeometry(platePts, 28), _mat(isWaste ? 0xd2c9b4 : 0xfaf6ec, { weathering: isWaste ? 0.85 : 0.12 }));
      plate.castShadow = true;
      dishG.add(plate);
      const goldRim = new T.Mesh(new T.TorusGeometry(0.080, 0.0012, 8, 28), _metalMat(isWaste ? 0x8c7236 : 0xd4a842, { weathering: isWaste ? 0.85 : 0.10 }));
      goldRim.rotation.x = Math.PI * 0.5;
      goldRim.position.y = 0.0145;
      dishG.add(goldRim);

      const makeWedge = (h, y0, mat, scaleXZ = 1.0) => {
        const s = new T.Shape();
        const L = 0.082 * scaleXZ, W = 0.052 * scaleXZ;
        s.moveTo(-L * 0.5, 0);
        s.lineTo(L * 0.5, -W * 0.5);
        s.quadraticCurveTo(L * 0.58, 0, L * 0.5, W * 0.5);
        s.closePath();
        const geo = new T.ExtrudeGeometry(s, { depth: h, bevelEnabled: false, curveSegments: 12 });
        geo.rotateX(-Math.PI * 0.5);
        const m = new T.Mesh(geo, mat);
        m.position.y = y0;
        m.castShadow = true;
        return m;
      };
      const spongeMat = _mat(isWaste ? 0x82673d : 0xf2d078, { weathering: isWaste ? 0.90 : 0.06 });
      const creamMat = _mat(isWaste ? 0xaba18a : 0xfffaf2, { weathering: isWaste ? 0.88 : 0.03 });
      const berryMat = _mat(isWaste ? 0x42141a : 0xd82438, { weathering: isWaste ? 0.90 : 0.03 });
      const sliceG = new T.Group();
      if (isWaste) {
        // 废土短蛋糕：歪斜塌陷、奶油发灰龟裂、草莓干瘪发黑 + 绿灰霉菌斑块
        sliceG.rotation.set(0.08, 0.06, 0.16);
        sliceG.scale.set(1.04, 0.78, 1.04);
        sliceG.position.set(0.004, 0.002, 0);
      }
      sliceG.add(makeWedge(0.016, 0.007, spongeMat));
      sliceG.add(makeWedge(0.010, 0.023, creamMat, 1.01));
      sliceG.add(makeWedge(0.016, 0.033, spongeMat));
      sliceG.add(makeWedge(0.011, 0.049, creamMat, 1.02));
      for (const zSign of [-1, 1]) {
        for (const t of [0.22, 0.65]) {
          const sl = new T.Mesh(new T.BoxGeometry(0.014, 0.007, 0.004), berryMat);
          sl.position.set(-0.028 + t * 0.056, 0.028, zSign * (0.008 + t * 0.016));
          sl.rotation.y = zSign * -0.30;
          sliceG.add(sl);
        }
      }
      const dollop = new T.Mesh(new T.SphereGeometry(0.013, 14, 12), creamMat);
      dollop.scale.set(1, 0.72, 1);
      dollop.position.set(0.018, 0.065, 0);
      sliceG.add(dollop);
      const sbPts = [
        new T.Vector2(0.000, 0.000), new T.Vector2(0.010, 0.004),
        new T.Vector2(0.0115, 0.012), new T.Vector2(0.0075, 0.022), new T.Vector2(0.000, 0.026),
      ];
      const sb = new T.Mesh(new T.LatheGeometry(sbPts, 16), berryMat);
      sb.position.set(0.018, 0.070, 0);
      sb.rotation.z = -0.18;
      sliceG.add(sb);
      const leafMat = _mat(isWaste ? 0x4c4628 : 0x3a8234, { weathering: isWaste ? 0.88 : 0.05 });
      if (isWaste) sb.scale.set(0.76, 0.64, 0.76);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const lf = new T.Mesh(new T.ConeGeometry(0.004, 0.010, 4), leafMat);
        lf.position.set(0.018 + Math.cos(a) * 0.006, 0.072, Math.sin(a) * 0.006);
        lf.rotation.set(Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
        sliceG.add(lf);
      }
      if (isWaste) {
        const moldMat = _mat(0x49613f, { weathering: 0.85 });
        const moldMat2 = _mat(0x6a7858, { weathering: 0.85 });
        for (const [mx, my, mz, mr, alt] of [
          [-0.015, 0.060, 0.006, 0.0075, 0], [0.006, 0.060, -0.012, 0.0065, 1],
          [0.026, 0.056, 0.014, 0.0058, 0], [-0.004, 0.036, 0.017, 0.0055, 1],
          [0.018, 0.040, -0.020, 0.0055, 0],
        ]) {
          const ms = new T.Mesh(new T.SphereGeometry(mr, 8, 6), alt ? moldMat2 : moldMat);
          ms.scale.set(1.25, 0.42, 1.15);
          ms.position.set(mx, my, mz);
          sliceG.add(ms);
        }
      }
      foodG.add(sliceG);

      root.userData.colliders = [HKP.colliderCylinder('cafe_shortcake', [0, 0, 0], [0, 0.098, 0], 0.082)];
    } else if (variant === 'toast') {
      const jamCol = _pick([0xc82436, 0x4e2a6e, 0xd87c18], seed); // 草莓 / 蓝莓 / 橘子酱随机
      const plate = new T.Mesh(new T.CylinderGeometry(0.092, 0.074, 0.012, 28), _mat(isWaste ? 0xcfc4ac : 0xf6f0e2, { weathering: isWaste ? 0.85 : 0.12 }));
      plate.position.y = 0.006;
      plate.castShadow = true;
      dishG.add(plate);

      const topMat = HKP.makePrintMat(`toast_top_v42_${wTag}_${seed % 5}`, 128, 128, (g, w, h) => {
        g.fillStyle = isWaste ? '#6d5332' : '#e8b664'; g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? '#38210d' : '#9a581c'; g.lineWidth = isWaste ? 16 : 10; g.strokeRect(5, 5, w - 10, h - 10);
        g.strokeStyle = isWaste ? '#4a2e14' : '#b46e26'; g.lineWidth = 4;
        for (const p of [44, 84]) {
          g.beginPath(); g.moveTo(14, p); g.lineTo(w - 14, p); g.stroke();
          g.beginPath(); g.moveTo(p, 14); g.lineTo(p, h - 14); g.stroke();
        }
        if (!isWaste) {
          const grd = g.createRadialGradient(w * 0.5, h * 0.5, 6, w * 0.5, h * 0.5, 40);
          grd.addColorStop(0, 'rgba(255, 226, 98, 0.85)');
          grd.addColorStop(1, 'rgba(255, 226, 98, 0)');
          g.fillStyle = grd; g.fillRect(0, 0, w, h);
        } else {
          // 废土厚吐司：大块灰绿发霉菌斑 + 暗褐风干污渍
          for (const [cx, cy, r, col] of [
            [34, 38, 19, 'rgba(72,96,62,0.82)'], [88, 76, 22, 'rgba(62,84,54,0.86)'],
            [42, 92, 15, 'rgba(98,112,82,0.78)'], [92, 32, 13, 'rgba(56,74,48,0.80)'],
          ]) {
            g.fillStyle = col; g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
          }
        }
      }, { noSnow: true });
      const crustMat = _mat(isWaste ? 0x422610 : 0x9a5c22, { weathering: isWaste ? 0.90 : 0.12 });
      const toast = new T.Mesh(new T.BoxGeometry(0.108, isWaste ? 0.028 : 0.032, 0.104), [crustMat, crustMat, topMat, crustMat, crustMat, crustMat]);
      toast.position.set(-0.008, isWaste ? 0.026 : 0.028, 0);
      toast.rotation.set(isWaste ? 0.04 : 0, (rn() - 0.5) * 0.12, isWaste ? -0.05 : 0);
      toast.castShadow = true;
      foodG.add(toast);

      const butter = new T.Mesh(new T.BoxGeometry(isWaste ? 0.024 : 0.030, isWaste ? 0.003 : 0.009, isWaste ? 0.024 : 0.030), _mat(isWaste ? 0x8c7a42 : 0xffe062, { weathering: isWaste ? 0.85 : 0.04 }));
      butter.position.set(-0.006, isWaste ? 0.041 : 0.048, 0.002);
      butter.rotation.y = 0.28 + (rn() - 0.5) * 0.4;
      foodG.add(butter);

      if (isWaste) {
        // 3D 发霉绒团 + 翻倒果酱小碟与干涸暗色果酱渍
        const moldMat = _mat(0x4a6240, { weathering: 0.85 });
        for (const [mx, mz, mr] of [[-0.032, -0.024, 0.008], [0.024, 0.018, 0.009], [-0.018, 0.028, 0.007]]) {
          const mf = new T.Mesh(new T.SphereGeometry(mr, 8, 6), moldMat);
          mf.scale.set(1.3, 0.35, 1.1);
          mf.position.set(mx, 0.042, mz);
          foodG.add(mf);
        }
        const jamCup = new T.Mesh(new T.CylinderGeometry(0.020, 0.015, 0.014, 18), _mat(0xb0a690, { weathering: 0.90 }));
        jamCup.position.set(0.060, 0.022, 0.036);
        jamCup.rotation.set(0.25, 0.4, 1.38);
        dishG.add(jamCup);
        const spill = new T.Mesh(new T.CylinderGeometry(0.022, 0.022, 0.002, 14), _mat(0x2e121c, { weathering: 0.90 }));
        spill.scale.set(1.3, 1, 0.8);
        spill.position.set(0.046, 0.013, 0.044);
        foodG.add(spill);
      } else {
        const jamCup = new T.Mesh(new T.CylinderGeometry(0.020, 0.015, 0.014, 18), _mat(0xffffff, { weathering: 0.1 }));
        jamCup.position.set(0.056, 0.019, 0.036);
        dishG.add(jamCup);
        const jam = new T.Mesh(new T.CylinderGeometry(0.017, 0.017, 0.004, 16), _mat(jamCol, { weathering: 0.02 }));
        jam.position.set(0.056, 0.025, 0.036);
        foodG.add(jam);
      }

      root.userData.colliders = [HKP.colliderCylinder('cafe_toast', [0, 0, 0], [0, 0.056, 0], 0.092)];
    } else {
      // 昭和复古纯喫茶保温咖啡壶（修复为真实中空倒水鸭嘴槽 + 废土态掉漆锈蚀）
      const bodyCol = _pick([0x245e4a, 0x8e2c26, 0xd8c8a4], seed);
      const bodyMat = _mat(bodyCol, { seed: seed + 3, weathering: isWaste ? 0.90 : 0.12 });
      const chromeMat = _metalMat(isWaste ? 0x8f8c82 : 0xd4dcdf, { seed: seed + 6, weathering: isWaste ? 0.88 : 0.10 });
      const handleMat = _mat(isWaste ? 0x3b322a : 0x262220, { seed: seed + 9, weathering: isWaste ? 0.82 : 0.15 });

      const potPts = [
        new T.Vector2(0.000, 0.000), new T.Vector2(0.056, 0.000),
        new T.Vector2(0.060, 0.012), new T.Vector2(0.060, 0.142),
        new T.Vector2(0.048, 0.168), new T.Vector2(0.044, 0.194),
        new T.Vector2(0.049, 0.200), new T.Vector2(0.044, 0.206),
        new T.Vector2(0.000, 0.208),
      ];
      const pot = new T.Mesh(new T.LatheGeometry(potPts, 28), bodyMat);
      pot.castShadow = true;
      dishG.add(pot);

      // 废土态壶身掉漆铁锈补丁
      if (isWaste) {
        const rustMat = _metalMat(0x743c1e, { seed: seed + 17, weathering: 0.92 });
        const patch = new T.Mesh(new T.CylinderGeometry(0.0608, 0.0608, 0.048, 12, 1, true, 0.4, 0.72), rustMat);
        patch.position.y = 0.068;
        dishG.add(patch);
        const rimRust = new T.Mesh(new T.TorusGeometry(0.058, 0.0024, 8, 24), rustMat);
        rimRust.rotation.x = Math.PI * 0.5;
        rimRust.position.y = 0.008;
        dishG.add(rimRust);
      }

      // 镀铬项圈 + 顶盖
      const collar = new T.Mesh(new T.CylinderGeometry(0.047, 0.052, 0.024, 28), chromeMat);
      collar.position.y = 0.180;
      dishG.add(collar);
      const lid = new T.Mesh(new T.CylinderGeometry(0.044, 0.047, 0.016, 28), handleMat);
      lid.position.y = 0.206;
      dishG.add(lid);

      // 真实中空 V 型向外倒水鸭嘴槽（由项圈向前上方伸出，开口朝外+深色内腔，彻底替换旧倒插圆锥！）
      const spoutG = new T.Group();
      spoutG.position.set(0.042, 0.185, 0);
      const beakMat = chromeMat;
      const innerMat = _metalMat(0x2c3032, { weathering: 0.6 });
      // 底唇坡面 + 左右翼片组成 V 型导流嘴
      const beakFloor = new T.Mesh(new T.BoxGeometry(0.032, 0.004, 0.016), beakMat);
      beakFloor.position.set(0.012, 0.004, 0);
      beakFloor.rotation.z = 0.34;
      spoutG.add(beakFloor);
      for (const sz of [-1, 1]) {
        const wing = new T.Mesh(new T.BoxGeometry(0.030, 0.016, 0.0035), beakMat);
        wing.position.set(0.011, 0.011, sz * 0.0085);
        wing.rotation.set(sz * -0.18, sz * 0.18, 0.28);
        spoutG.add(wing);
      }
      const channel = new T.Mesh(new T.BoxGeometry(0.022, 0.003, 0.011), innerMat);
      channel.position.set(0.010, 0.008, 0);
      channel.rotation.z = 0.34;
      spoutG.add(channel);
      foodG.add(spoutG);

      // C 形胶木把手 + 按压掀盖杆
      const handleCurve = new T.CatmullRomCurve3([
        new T.Vector3(-0.044, 0.194, 0),
        new T.Vector3(-0.090, 0.182, 0),
        new T.Vector3(-0.094, 0.096, 0),
        new T.Vector3(-0.060, 0.042, 0),
      ]);
      const handle = new T.Mesh(new T.TubeGeometry(handleCurve, 20, 0.0082, 12, false), handleMat);
      handle.castShadow = true;
      foodG.add(handle);
      const lever = new T.Mesh(new T.BoxGeometry(0.026, 0.007, 0.014), chromeMat);
      lever.position.set(-0.056, 0.214, 0);
      lever.rotation.z = 0.22;
      foodG.add(lever);

      root.userData.colliders = [HKP.colliderCylinder('cafe_thermos', [0, 0, 0], [0, 0.222, 0], 0.064)];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { dish: dishG, food: foodG }, 'atomic_food_drink/cafeDessertSet', seed, weathering);
  }

  // --------------------------------------------------------------------------
  // 4. 昭和蔬果生鲜单体（produceItems）
  //    4 纯单体：mikan | cabbage | apple | daikon
  //    全套 seed 程序化有机形态（大小/瓣数/歪肩/弯根/分叉/叶片数）+ L1 两态（新鲜 / 废土微萎斑点仍可食用）
  // --------------------------------------------------------------------------
  function buildHeroProduceItems(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const rn = _rng(seed);
    const variant = opts.variant || 'mikan';
    const root = HKP.createPropRoot(parent, opts, `prop_produce_${variant}_${wTag}`);
    const bodyG = new T.Group(); bodyG.name = 'body'; root.add(bodyG);
    const stemG = new T.Group(); stemG.name = 'stem'; root.add(stemG);

    if (variant === 'mikan') {
      // 有机随机参数：大小、扁圆度、果瓣数、熟度色相、叶片数量(0~2)
      const rad = 0.035 + rn() * 0.009;
      const flat = 0.72 + rn() * 0.14;
      const lobes = 8 + Math.floor(rn() * 5);
      const asymX = (rn() - 0.5) * 0.12, asymZ = (rn() - 0.5) * 0.12;
      const ripeness = Math.floor(rn() * 3); // 0深橘 / 1金橘 / 2早生带青
      const topC = isWaste ? '#b8681c' : (ripeness === 2 ? '#c49622' : ripeness === 1 ? '#f8a21c' : '#f48414');
      const botC = isWaste ? '#8c4a14' : '#d85c0a';

      const skinMat = HKP.makePrintMat(`mikan_v41_${ripeness}_${wTag}_${seed % 7}`, 128, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, topC); grd.addColorStop(1, botC);
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(155, 62, 6, 0.28)';
        for (let i = 0; i < 220; i++) g.fillRect((i * 53) % w, (i * 37) % h, 2, 2);
        if (isWaste) _drawGrime(g, w, h, seed + 71, 1.0);
      }, { noSnow: true });

      const geo = new T.SphereGeometry(rad, 24, 18);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        let x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const lobe = 1.0 + 0.032 * Math.cos(a * lobes) + asymX * (x / rad) * 0.4 + asymZ * (z / rad) * 0.4;
        const fy = y * flat;
        const dimple = Math.hypot(x, z) < rad * 0.42 && y > 0 ? -0.005 * (1 - Math.hypot(x, z) / (rad * 0.42)) : 0;
        pos.setXYZ(i, x * lobe, fy + dimple, z * lobe);
      }
      geo.computeVertexNormals();
      const fruit = new T.Mesh(geo, skinMat);
      fruit.position.y = rad * flat;
      fruit.castShadow = true;
      bodyG.add(fruit);

      const topY = rad * flat * 2 - 0.004;
      const calyxMat = _mat(isWaste ? 0x5c5228 : 0x3b6e24, { weathering: isWaste ? 0.7 : 0.1 });
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rn() * 0.2;
        const p = new T.Mesh(new T.ConeGeometry(0.0038, 0.011, 4), calyxMat);
        p.position.set(Math.cos(a) * 0.0055, topY, Math.sin(a) * 0.0055);
        p.rotation.set(Math.sin(a) * 1.25, 0, -Math.cos(a) * 1.25);
        stemG.add(p);
      }
      const twig = new T.Mesh(new T.CylinderGeometry(0.0018, 0.0022, 0.013 + rn() * 0.006, 8), _mat(0x5c4628, { style: 'wood' }));
      twig.position.set(0, topY + 0.006, 0);
      twig.rotation.set((rn() - 0.5) * 0.3, 0, (rn() - 0.5) * 0.35);
      stemG.add(twig);

      const leafCount = rn() < 0.2 ? 0 : (rn() < 0.7 ? 1 : 2);
      const lfMat = _mat(isWaste ? 0x767834 : 0x3a842c, { side: T.DoubleSide, weathering: isWaste ? 0.75 : 0.08 });
      const leafShape = new T.Shape();
      leafShape.moveTo(0, 0);
      leafShape.quadraticCurveTo(0.014, 0.014, 0.002, 0.040);
      leafShape.quadraticCurveTo(-0.012, 0.016, 0, 0);
      const lGeo = new T.ShapeGeometry(leafShape, 10);
      for (let li = 0; li < leafCount; li++) {
        const leaf = new T.Mesh(lGeo, lfMat);
        leaf.position.set(0.002, topY + 0.007, 0);
        leaf.rotation.set(isWaste ? 0.85 : 0.48, li * 2.4 + rn() * 0.8, -0.95 - rn() * 0.25);
        stemG.add(leaf);
      }

      root.userData.colliders = [HKP.colliderSphere('mikan', [0, rad * flat, 0], rad * 1.04)];
    } else if (variant === 'cabbage') {
      // 有机随机参数：球体胖瘦、外叶数量(6~9)、叶瓣松紧展开度、鲜绿/冬青色相
      const rCore = 0.078 + rn() * 0.018;
      const sx = 0.92 + rn() * 0.16, sy = 0.84 + rn() * 0.16, sz = 0.92 + rn() * 0.16;
      const leafN = 6 + Math.floor(rn() * 4);
      const spread = isWaste ? 0.22 : (0.06 + rn() * 0.10);

      const leafMat = HKP.makePrintMat(`cabbage_v41_${wTag}_${seed % 5}`, 128, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, h, 0, 0);
        if (isWaste) {
          grd.addColorStop(0, '#c8c694'); grd.addColorStop(0.55, '#869644'); grd.addColorStop(1, '#7a6c2e');
        } else {
          grd.addColorStop(0, '#dce8b4'); grd.addColorStop(0.4, '#7ab846'); grd.addColorStop(1, '#4c8e2e');
        }
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.strokeStyle = isWaste ? 'rgba(206, 204, 166, 0.58)' : 'rgba(236, 246, 210, 0.72)'; g.lineWidth = 4;
        g.beginPath(); g.moveTo(w * 0.5, h); g.lineTo(w * 0.5, 14); g.stroke();
        g.lineWidth = 2;
        for (let y = 26; y < h - 18; y += 18) {
          g.beginPath(); g.moveTo(w * 0.5, y); g.quadraticCurveTo(w * 0.25, y - 8, 10, y - 16); g.stroke();
          g.beginPath(); g.moveTo(w * 0.5, y); g.quadraticCurveTo(w * 0.75, y - 8, w - 10, y - 16); g.stroke();
        }
        if (isWaste) _drawGrime(g, w, h, seed + 79, 0.85);
      }, { noSnow: true, side: T.DoubleSide });

      const core = new T.Mesh(new T.SphereGeometry(rCore, 22, 18), _mat(isWaste ? 0x9cb462 : 0xa8d66c, { weathering: isWaste ? 0.5 : 0.08 }));
      core.scale.set(sx, sy, sz);
      core.position.y = rCore * sy;
      core.castShadow = true;
      bodyG.add(core);

      for (let i = 0; i < leafN; i++) {
        const a = (i / leafN) * Math.PI * 2 + (rn() - 0.5) * 0.35;
        const shell = new T.Mesh(new T.SphereGeometry(rCore * (1.07 + (i % 2) * 0.06), 16, 14, -0.78, 1.56, 0.22, 2.08), leafMat);
        shell.scale.set(sx, sy, sz);
        shell.position.y = rCore * sy;
        shell.rotation.set(spread + rn() * 0.08, a, (rn() - 0.5) * 0.16);
        shell.castShadow = true;
        bodyG.add(shell);
      }
      const stalk = new T.Mesh(new T.CylinderGeometry(0.022, 0.018, 0.016, 14), _mat(isWaste ? 0xc2bc96 : 0xeef2d8, { weathering: isWaste ? 0.6 : 0.06 }));
      stalk.position.y = 0.008;
      stemG.add(stalk);

      root.userData.colliders = [HKP.colliderSphere('cabbage', [0, rCore * sy, 0], rCore * 1.15)];
    } else if (variant === 'apple') {
      // 有机随机参数：品种色（红富士/青王林/红黄津轻）、高宽比、歪肩不对称变形、梗弯度、有无叶
      const variety = Math.floor(rn() * 3); // 0红富士 1青王林 2红黄双色
      const hK = 0.88 + rn() * 0.24;
      const rK = 0.90 + rn() * 0.18;
      const tiltX = (rn() - 0.5) * 0.12, tiltZ = (rn() - 0.5) * 0.12;

      const skinMat = HKP.makePrintMat(`apple_v41_${variety}_${wTag}_${seed % 7}`, 128, 128, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        if (variety === 1) {
          grd.addColorStop(0, isWaste ? '#9aa042' : '#b8d84c'); grd.addColorStop(1, isWaste ? '#827c30' : '#d8e468');
        } else if (variety === 2) {
          grd.addColorStop(0, isWaste ? '#9e3824' : '#d83828'); grd.addColorStop(0.5, isWaste ? '#b47c38' : '#f2c248'); grd.addColorStop(1, '#c82824');
        } else {
          grd.addColorStop(0, isWaste ? '#8e2a24' : '#c81d22'); grd.addColorStop(0.65, isWaste ? '#a43628' : '#de2c28'); grd.addColorStop(1, isWaste ? '#9e7434' : '#e8a238');
        }
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255, 224, 130, 0.16)';
        for (let x = 0; x < w; x += 6) g.fillRect(x, 0, 2, h);
        if (isWaste) _drawGrime(g, w, h, seed + 83, 1.0);
      }, { noSnow: true });

      const pts = [
        new T.Vector2(0.000, 0.006 * hK),
        new T.Vector2(0.014 * rK, 0.000),
        new T.Vector2(0.032 * rK, 0.008 * hK),
        new T.Vector2(0.043 * rK, 0.028 * hK),
        new T.Vector2(0.046 * rK, 0.052 * hK),
        new T.Vector2(0.038 * rK, 0.072 * hK),
        new T.Vector2(0.018 * rK, 0.078 * hK),
        new T.Vector2(0.000, 0.064 * hK),
      ];
      const geo = new T.LatheGeometry(pts, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const bump = 1.0 + 0.04 * Math.cos(a * 5 + seed) + tiltX * (x / 0.045) + tiltZ * (z / 0.045);
        pos.setXYZ(i, x * bump, y + (x * tiltX + z * tiltZ) * 0.25, z * bump);
      }
      geo.computeVertexNormals();
      const apple = new T.Mesh(geo, skinMat);
      apple.castShadow = true;
      bodyG.add(apple);

      const stemCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 0.066 * hK, 0),
        new T.Vector3((rn() - 0.5) * 0.006, 0.080 * hK, (rn() - 0.5) * 0.006),
        new T.Vector3(0.006 + (rn() - 0.5) * 0.008, 0.092 * hK, (rn() - 0.5) * 0.008),
      ]);
      stemG.add(new T.Mesh(new T.TubeGeometry(stemCurve, 10, 0.0022, 8, false), _mat(0x5a3c1e, { style: 'wood' })));
      if (rn() > 0.25) {
        const leafShp = new T.Shape();
        leafShp.moveTo(0, 0);
        leafShp.quadraticCurveTo(0.014, 0.012, 0.002, 0.034);
        leafShp.quadraticCurveTo(-0.012, 0.014, 0, 0);
        const leaf = new T.Mesh(new T.ShapeGeometry(leafShp, 10), _mat(isWaste ? 0x827834 : 0x408a2c, { side: T.DoubleSide }));
        leaf.position.set(0.004, 0.082 * hK, 0);
        leaf.rotation.set(isWaste ? 0.85 : 0.45, rn() * 2.0, -0.95);
        stemG.add(leaf);
      }

      root.userData.colliders = [HKP.colliderSphere('apple', [0, 0.040 * hK, 0], 0.048 * Math.max(rK, hK))];
    } else {
      // 带叶青首白萝卜：seed 随机长度、粗细、自然弯根曲率、25% 几率二股分叉萝卜、6~11 片随机放射叶簇
      const lenK = 0.84 + rn() * 0.34;
      const radK = 0.86 + rn() * 0.28;
      const bendX = (rn() - 0.5) * 0.042;
      const bendZ = (rn() - 0.5) * 0.032;
      const isForked = rn() < 0.28;
      const H = 0.306 * lenK;

      const rootMat = HKP.makePrintMat(`daikon_v41_${wTag}_${seed % 5}`, 128, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#6a8442' : '#72b848');
        grd.addColorStop(0.28, isWaste ? '#c8ccb0' : '#e8f2d8');
        grd.addColorStop(0.55, isWaste ? '#d4ccb4' : '#faf7ee');
        grd.addColorStop(1, isWaste ? '#9e8864' : '#ede6d2');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(130, 118, 92, 0.32)';
        for (let i = 0; i < 28; i++) g.fillRect((i * 37) % w, 70 + (i * 19) % (h - 80), 14, 2);
        if (isWaste) _drawGrime(g, w, h, seed + 89, 1.15);
      }, { noSnow: true });

      const pts = [
        new T.Vector2(0.000, 0.000),
        new T.Vector2(0.006 * radK, 0.014 * lenK),
        new T.Vector2(0.018 * radK, 0.055 * lenK),
        new T.Vector2(0.032 * radK, 0.130 * lenK),
        new T.Vector2(0.037 * radK, 0.215 * lenK),
        new T.Vector2(0.035 * radK, 0.275 * lenK),
        new T.Vector2(0.026 * radK, 0.300 * lenK),
        new T.Vector2(0.000, H),
      ];
      const geo = new T.LatheGeometry(pts, 24);
      // 施加自然弯曲形变
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, y / H));
        const curve = Math.sin(t * Math.PI);
        pos.setXYZ(i, x + bendX * curve, y, z + bendZ * curve);
      }
      geo.computeVertexNormals();
      const rad = new T.Mesh(geo, rootMat);
      rad.castShadow = true;
      bodyG.add(rad);

      // 随机二股分叉萝卜副根
      if (isForked) {
        const forkPts = [
          new T.Vector2(0.000, 0.000),
          new T.Vector2(0.007 * radK, 0.025 * lenK),
          new T.Vector2(0.016 * radK, 0.085 * lenK),
          new T.Vector2(0.022 * radK, 0.135 * lenK),
        ];
        const fork = new T.Mesh(new T.LatheGeometry(forkPts, 16), rootMat);
        fork.position.set(0.018 * radK, 0.015 * lenK, 0.008);
        fork.rotation.set(0.18, 0, -0.34);
        fork.castShadow = true;
        bodyG.add(fork);
      }

      const leafN = 6 + Math.floor(rn() * 6);
      const petMat = _mat(isWaste ? 0x7c8e48 : 0x88c456, { weathering: isWaste ? 0.65 : 0.08 });
      const lfMat = _mat(isWaste ? 0x6c7c32 : 0x3a842c, { weathering: isWaste ? 0.72 : 0.08, side: T.DoubleSide });
      const lShp = new T.Shape();
      lShp.moveTo(0, 0);
      lShp.quadraticCurveTo(0.020, 0.036, 0.014, 0.072);
      lShp.quadraticCurveTo(0.004, 0.105, 0, 0.116);
      lShp.quadraticCurveTo(-0.004, 0.105, -0.014, 0.072);
      lShp.quadraticCurveTo(-0.020, 0.036, 0, 0);
      const lGeo = new T.ShapeGeometry(lShp, 10);
      for (let i = 0; i < leafN; i++) {
        const a = (i / leafN) * Math.PI * 2 + (rn() - 0.5) * 0.35;
        const droop = isWaste ? 0.68 : (0.22 + (i % 2) * 0.24 + rn() * 0.16);
        const lScale = 0.78 + rn() * 0.38;
        const g = new T.Group();
        g.position.set(0, H - 0.006, 0);
        g.rotation.set(0, a, 0);
        const pet = new T.Mesh(new T.CylinderGeometry(0.0032, 0.0045, 0.066 * lScale, 8), petMat);
        pet.position.set(0, 0.030 * lScale, 0.010);
        pet.rotation.x = droop;
        g.add(pet);
        const lf = new T.Mesh(lGeo, lfMat);
        lf.scale.set(lScale, lScale, 1);
        lf.position.set(0, 0.042 * lScale, 0.016);
        lf.rotation.x = droop + (isWaste ? 0.42 : 0.22);
        lf.castShadow = true;
        g.add(lf);
        stemG.add(g);
      }

      root.userData.colliders = [HKP.colliderCylinder('daikon', [0, 0, 0], [0, H + 0.11, 0], 0.045 * radK)];
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, stem: stemG }, 'atomic_food_drink/produceItems', seed, weathering);
  }

  HKP.buildBottlesAndCans = buildHeroBottlesAndCans;
  HKP.buildMilkBottle = buildHeroMilkBottle;
  HKP.buildFrozenTreats = buildHeroFrozenTreats;
  HKP.buildCafeDessertSet = buildHeroCafeDessertSet;
  HKP.buildProduceItems = buildHeroProduceItems;
})();

// ============================================================================
// [MERGED EXTENSION PRODUCE_HERO_V5] 昭和八百屋高精蔬果生鲜库（8 大品类 · 全 3D 有机雕塑）
// ----------------------------------------------------------------------------
// 彻底淘汰旧球壳/平面叶片/波点污渍：
//   - 所有叶片均为 3D 拱弯带叶槽网格（非 2D 纸片），所有果体 28~32 段高密有机雕塑；
//   - 8 大品类：mikan(蜜柑) / cabbage(卷心菜) / apple(苹果) / daikon(白萝卜) /
//              watermelon(条纹西瓜) / carrot(胡萝卜) / eggplant(紫长茄) / kabocha(栗南瓜)
//   - 全品类支持 seed 有机形态随机（胖瘦/弯度/棱数/品种色/叶簇）与 L1 精细两态（新鲜/废土仍可食）。
// ============================================================================
(function registerHeroProduceV5() {
  'use strict';
  const T = window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  if (!T || !HKP) return;

  function _rng(seed) {
    let s = (Math.floor(seed || 101) >>> 0) || 1;
    return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
  }
  function _mat(color, opts) {
    return HKP.makeWeatheredMat(color, Object.assign({ seed: 101, weathering: 0.10, style: 'paint', noSnow: true }, opts || {}));
  }
  // 柔和自然脏污/萎蔫笔触（彻底取代大圆斑点！）
  function _softOrganicWear(g, w, h, seed, alpha) {
    const rn = _rng(seed + 701);
    for (let i = 0; i < 16; i++) {
      const cx = rn() * w, cy = rn() * h, r = 10 + rn() * 26;
      const grd = g.createRadialGradient(cx, cy, 1, cx, cy, r);
      grd.addColorStop(0, `rgba(92, 68, 32, ${0.22 * alpha})`);
      grd.addColorStop(1, 'rgba(92, 68, 32, 0)');
      g.fillStyle = grd;
      g.fillRect(cx - r, cy - r, r * 2, r * 2);
    }
    // 细微尘土颗粒点
    g.fillStyle = `rgba(74, 58, 34, ${0.18 * alpha})`;
    for (let i = 0; i < 120; i++) g.fillRect(rn() * w, rn() * h, 1.5, 1.5);
  }

  // 构建 3D 拱弯带 V 型叶槽的立体叶片（彻底替代平面 2D 纸片！）
  function makeCurved3DLeafGeo(len, maxW, archDrop, cupDepth, segU = 10, segV = 4) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let iu = 0; iu <= segU; iu++) {
      const u = iu / segU; // 0=叶柄根部, 1=叶尖
      // 柔和卵形/羽叶轮廓
      const widthProfile = Math.sin(Math.pow(u, 0.72) * Math.PI);
      const halfW = maxW * 0.5 * widthProfile;
      // 沿长度自然向下拱弯
      const y = u * len * 0.68 - u * u * archDrop;
      const z = u * len * 0.74;
      for (let iv = 0; iv <= segV; iv++) {
        const v = iv / segV; // 0..1 横向
        const side = (v - 0.5) * 2; // -1..1
        const x = side * halfW;
        // V 型叶脉槽 + 边缘微卷
        const lift = Math.abs(side) * cupDepth * widthProfile;
        const ripple = Math.sin(u * Math.PI * 4) * 0.0018 * Math.abs(side) * widthProfile;
        positions.push(x, y + lift + ripple, z);
        uvs.push(v, u);
      }
    }
    const stride = segV + 1;
    for (let iu = 0; iu < segU; iu++) {
      for (let iv = 0; iv < segV; iv++) {
        const a = iu * stride + iv;
        const b = a + 1;
        const c = (iu + 1) * stride + iv;
        const d = c + 1;
        indices.push(a, c, b, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  // 构建 3D 碗状荷叶边卷心菜叶瓣（顶部无缝合拢、边缘带波浪褶皱）
  function makeRuffledCabbageLeafGeo(radius, phiMin, phiMax, thetaSpan, ruffleAmp, flareOut, segU = 14, segV = 14) {
    const positions = [];
    const uvs = [];
    const indices = [];
    for (let iv = 0; iv <= segV; iv++) {
      const v = iv / segV; // 0=叶底根部, 1=叶顶边缘
      const phi = phiMax - v * (phiMax - phiMin); // 从底部向上包覆
      // 叶宽轮廓：底窄、中宽、顶圆润
      const spanScale = 0.42 + 0.58 * Math.sin(Math.pow(v, 0.75) * Math.PI * 0.92);
      const localSpan = thetaSpan * spanScale;
      // 顶部边缘向外微翻 + 波浪荷叶边
      const topEdge = Math.pow(v, 2.4);
      for (let iu = 0; iu <= segU; iu++) {
        const u = iu / segU; // 0..1
        const theta = (u - 0.5) * localSpan;
        const ruffle = Math.sin(u * Math.PI * 5) * ruffleAmp * topEdge;
        const r = radius + flareOut * topEdge + ruffle;
        const sinP = Math.sin(phi);
        const x = r * sinP * Math.sin(theta);
        const y = r * Math.cos(phi) + ruffle * 0.45;
        const z = r * sinP * Math.cos(theta);
        positions.push(x, y, z);
        uvs.push(u, 1 - v);
      }
    }
    const stride = segU + 1;
    for (let iv = 0; iv < segV; iv++) {
      for (let iu = 0; iu < segU; iu++) {
        const a = iv * stride + iu;
        const b = a + 1;
        const c = (iv + 1) * stride + iu;
        const d = c + 1;
        indices.push(a, b, c, b, d, c);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  }

  function buildHeroProduceItemsV5(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.12;
    const isWaste = weathering >= 0.5;
    const wTag = isWaste ? 'w1' : 'w0';
    const rn = _rng(seed);
    const variant = opts.variant || 'mikan';
    const root = HKP.createPropRoot(parent, opts, `prop_produce_${variant}_${wTag}`);
    const bodyG = new T.Group(); bodyG.name = 'body'; root.add(bodyG);
    const stemG = new T.Group(); stemG.name = 'stem'; root.add(stemG);

    if (variant === 'mikan') {
      // 1) 温州蜜柑：32x24 高密果瓣感球体 + 细密橘皮油胞纹理 + 5角绿蒂 + 3D 拱弯柑橘叶
      const rad = 0.036 + rn() * 0.008;
      const flat = 0.74 + rn() * 0.12;
      const lobes = 9 + Math.floor(rn() * 4);
      const ripeness = Math.floor(rn() * 3);
      const cTop = isWaste ? '#c47222' : (ripeness === 2 ? '#d69c24' : ripeness === 1 ? '#faa41c' : '#f48214');
      const cBot = isWaste ? '#945018' : '#da5c0c';

      const skinMat = HKP.makePrintMat(`mikan_v5_${ripeness}_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, cTop); grd.addColorStop(0.55, isWaste ? '#ae621c' : '#ee7610'); grd.addColorStop(1, cBot);
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        // 细腻橘皮油胞气孔
        const trn = _rng(seed + 11);
        for (let i = 0; i < 600; i++) {
          g.fillStyle = trn() > 0.5 ? 'rgba(165, 62, 6, 0.22)' : 'rgba(255, 206, 110, 0.16)';
          g.beginPath(); g.arc(trn() * w, trn() * h, 1.0 + trn() * 1.1, 0, Math.PI * 2); g.fill();
        }
        if (isWaste) _softOrganicWear(g, w, h, seed + 13, 0.9);
      }, { noSnow: true });

      const geo = new T.SphereGeometry(rad, 32, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const hr = Math.hypot(x, z);
        const lobe = 1.0 + 0.025 * Math.cos(a * lobes);
        const fy = y * flat;
        const topDimple = (y > 0 && hr < rad * 0.44) ? -0.0055 * Math.pow(1 - hr / (rad * 0.44), 1.6) : 0;
        const botDimple = (y < 0 && hr < rad * 0.28) ? 0.0028 * (1 - hr / (rad * 0.28)) : 0;
        pos.setXYZ(i, x * lobe, fy + topDimple + botDimple, z * lobe);
      }
      geo.computeVertexNormals();
      const fruit = new T.Mesh(geo, skinMat);
      fruit.position.y = rad * flat;
      fruit.castShadow = true;
      bodyG.add(fruit);

      const topY = rad * flat * 2 - 0.004;
      const calyxMat = _mat(isWaste ? 0x62562a : 0x3b7226, { weathering: isWaste ? 0.65 : 0.1 });
      const calyxCore = new T.Mesh(new T.CylinderGeometry(0.0042, 0.0052, 0.004, 10), calyxMat);
      calyxCore.position.y = topY;
      stemG.add(calyxCore);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + rn() * 0.2;
        const p = new T.Mesh(new T.ConeGeometry(0.0036, 0.011, 5), calyxMat);
        p.position.set(Math.cos(a) * 0.0058, topY + 0.0005, Math.sin(a) * 0.0058);
        p.rotation.set(Math.sin(a) * 1.32, 0, -Math.cos(a) * 1.32);
        stemG.add(p);
      }
      const twig = new T.Mesh(new T.CylinderGeometry(0.0018, 0.0024, 0.015, 8), _mat(0x5c4628, { style: 'wood' }));
      twig.position.set(0, topY + 0.007, 0);
      twig.rotation.z = (rn() - 0.5) * 0.28;
      stemG.add(twig);

      const leafN = rn() < 0.2 ? 0 : (rn() < 0.72 ? 1 : 2);
      const lGeo = makeCurved3DLeafGeo(0.044, 0.022, 0.014, 0.0045, 8, 4);
      const lfMat = _mat(isWaste ? 0x767a34 : 0x38842c, { side: T.DoubleSide, weathering: isWaste ? 0.7 : 0.08 });
      for (let li = 0; li < leafN; li++) {
        const lf = new T.Mesh(lGeo, lfMat);
        lf.position.set(0, topY + 0.009, 0);
        lf.rotation.set(isWaste ? 0.35 : -0.10, li * 2.3 + rn() * 0.8, 0);
        lf.castShadow = true;
        stemG.add(lf);
      }
      root.userData.colliders = [HKP.colliderSphere('mikan', [0, rad * flat, 0], rad * 1.04)];
    } else if (variant === 'cabbage') {
      // 2) 层叠包心卷心菜（3层无缝包覆荷叶边真叶瓣 + 3D 凸起叶脉主肋，彻底消除顶部秃洞！）
      const rBase = 0.082 + rn() * 0.014;
      const sx = 0.94 + rn() * 0.14, sy = 0.88 + rn() * 0.14, sz = 0.94 + rn() * 0.14;
      const leafMat = HKP.makePrintMat(`cabbage_v5_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, h, 0, 0);
        if (isWaste) {
          grd.addColorStop(0, '#d8d4a4'); grd.addColorStop(0.45, '#8a9e48'); grd.addColorStop(0.85, '#6c7c32'); grd.addColorStop(1, '#8c7230');
        } else {
          grd.addColorStop(0, '#eef4cc'); grd.addColorStop(0.32, '#98cc58'); grd.addColorStop(0.75, '#5da636'); grd.addColorStop(1, '#448c28');
        }
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        // 细腻树状分叉叶脉（主脉由粗渐细 + 细侧脉）
        g.strokeStyle = isWaste ? 'rgba(222, 220, 180, 0.62)' : 'rgba(236, 248, 212, 0.78)';
        g.lineCap = 'round';
        g.lineWidth = 8; g.beginPath(); g.moveTo(w * 0.5, h); g.lineTo(w * 0.5, h * 0.45); g.stroke();
        g.lineWidth = 4; g.beginPath(); g.moveTo(w * 0.5, h * 0.48); g.lineTo(w * 0.5, 16); g.stroke();
        g.lineWidth = 2.2;
        for (let i = 0; i < 6; i++) {
          const y0 = h - 32 - i * 32;
          const span = 105 - i * 10;
          g.beginPath(); g.moveTo(w * 0.5, y0); g.quadraticCurveTo(w * 0.5 - span * 0.55, y0 - 12, w * 0.5 - span, y0 - 34); g.stroke();
          g.beginPath(); g.moveTo(w * 0.5, y0); g.quadraticCurveTo(w * 0.5 + span * 0.55, y0 - 12, w * 0.5 + span, y0 - 34); g.stroke();
        }
        if (isWaste) _softOrganicWear(g, w, h, seed + 23, 0.85);
      }, { noSnow: true, side: T.DoubleSide });

      const innerMat = _mat(isWaste ? 0xa6b868 : 0xbce078, { weathering: isWaste ? 0.45 : 0.06 });
      const ribMat = _mat(isWaste ? 0xd2ce9e : 0xe4f0c4, { weathering: isWaste ? 0.5 : 0.06 });

      // 内芯饱满叶球（完全封闭顶部）
      const core = new T.Mesh(new T.SphereGeometry(rBase * 0.94, 24, 20), innerMat);
      core.scale.set(sx, sy, sz);
      core.position.y = rBase * sy;
      core.castShadow = true;
      bodyG.add(core);

      // 第 1 层：3 片紧包顶冠叶（phiMin = 0.02 完整盖住北极，彼此交错叠压）
      const crownGeo = makeRuffledCabbageLeafGeo(rBase * 0.99, 0.02, 2.25, 2.55, 0.0025, 0.002, 14, 14);
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + rn() * 0.4;
        const p = new T.Mesh(crownGeo, leafMat);
        p.scale.set(sx, sy, sz);
        p.position.y = rBase * sy;
        p.rotation.set(0.08, a, 0.06);
        p.castShadow = true;
        bodyG.add(p);
      }

      // 第 2 层：4 片中层杯状叶（略微张开，显露层叠厚叶边）
      const midGeo = makeRuffledCabbageLeafGeo(rBase * 1.04, 0.14, 2.55, 2.15, 0.0045, 0.006, 14, 14);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + 0.42 + (rn() - 0.5) * 0.25;
        const p = new T.Mesh(midGeo, leafMat);
        p.scale.set(sx, sy, sz);
        p.position.y = rBase * sy;
        p.rotation.set(0.06 + rn() * 0.06, a, (rn() - 0.5) * 0.1);
        p.castShadow = true;
        bodyG.add(p);
      }

      // 第 3 层：4~5 片外层自然外翻荷叶边大叶（带立体白梗主脉）
      const outerN = 4 + Math.floor(rn() * 2);
      const outerGeo = makeRuffledCabbageLeafGeo(rBase * 1.07, 0.36, 2.75, 1.85, 0.0075, isWaste ? 0.022 : 0.015, 16, 14);
      for (let i = 0; i < outerN; i++) {
        const a = (i / outerN) * Math.PI * 2 + 0.18 + (rn() - 0.5) * 0.28;
        const grp = new T.Group();
        grp.position.y = rBase * sy;
        grp.rotation.y = a;
        const lf = new T.Mesh(outerGeo, leafMat);
        lf.scale.set(sx, sy, sz);
        lf.rotation.x = isWaste ? 0.14 : 0.06;
        lf.castShadow = true;
        grp.add(lf);
        // 立体凸起浅白主叶梗
        const ribCurve = new T.CatmullRomCurve3([
          new T.Vector3(0, -rBase * sy * 0.85, rBase * 0.22),
          new T.Vector3(0, -rBase * sy * 0.35, rBase * 0.96),
          new T.Vector3(0, rBase * sy * 0.25, rBase * 1.06),
        ]);
        grp.add(new T.Mesh(new T.TubeGeometry(ribCurve, 10, 0.0042, 6, false), ribMat));
        bodyG.add(grp);
      }

      const stalk = new T.Mesh(new T.CylinderGeometry(0.020, 0.016, 0.014, 16), ribMat);
      stalk.position.y = 0.007;
      stemG.add(stalk);
      root.userData.colliders = [HKP.colliderSphere('cabbage', [0, rBase * sy, 0], rBase * 1.15)];
    } else if (variant === 'apple') {
      // 3) 青森富士苹果（32x24 五棱果脐 + 深果窝 + 水彩红晕条纹 + 3D 拱弯锯齿叶）
      const variety = (opts.cultivar !== undefined && opts.cultivar !== null) ? (((opts.cultivar % 3) + 3) % 3) : Math.floor(rn() * 3);
      const hK = 0.90 + rn() * 0.20, rK = 0.92 + rn() * 0.16;
      const skinMat = HKP.makePrintMat(`apple_v5_${variety}_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        if (variety === 1) {
          grd.addColorStop(0, isWaste ? '#9aa246' : '#bad84c'); grd.addColorStop(1, isWaste ? '#827e34' : '#dce66c');
        } else if (variety === 2) {
          grd.addColorStop(0, isWaste ? '#a23c28' : '#da3626'); grd.addColorStop(0.55, isWaste ? '#b8823c' : '#f2c248'); grd.addColorStop(1, '#c82824');
        } else {
          grd.addColorStop(0, isWaste ? '#8c2c24' : '#c61c22'); grd.addColorStop(0.65, isWaste ? '#a43828' : '#e02c28'); grd.addColorStop(1, isWaste ? '#a07838' : '#eca83c');
        }
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        // 细腻果皮竖纹与淡黄果点
        const trn = _rng(seed + 31);
        g.fillStyle = 'rgba(255, 228, 150, 0.14)';
        for (let i = 0; i < 42; i++) g.fillRect(trn() * w, 0, 2 + trn() * 4, h);
        g.fillStyle = 'rgba(255, 240, 190, 0.26)';
        for (let i = 0; i < 160; i++) g.fillRect(trn() * w, trn() * h, 1.5, 1.5);
        if (isWaste) _softOrganicWear(g, w, h, seed + 37, 0.85);
      }, { noSnow: true });

      const pts = [];
      const prof = [
        [0.000, 0.006], [0.012, 0.001], [0.024, 0.003], [0.036, 0.012],
        [0.044, 0.028], [0.047, 0.046], [0.044, 0.064], [0.034, 0.075],
        [0.020, 0.079], [0.009, 0.072], [0.000, 0.064],
      ];
      for (const [r, y] of prof) pts.push(new T.Vector2(r * rK, y * hK));
      const geo = new T.LatheGeometry(pts, 32);
      const pos = geo.attributes.position;
      const tiltX = (rn() - 0.5) * 0.08, tiltZ = (rn() - 0.5) * 0.08;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const crown5 = 1.0 + 0.032 * Math.cos(a * 5 + seed);
        pos.setXYZ(i, x * crown5, y + (x * tiltX + z * tiltZ) * 0.35, z * crown5);
      }
      geo.computeVertexNormals();
      const apple = new T.Mesh(geo, skinMat);
      apple.castShadow = true;
      bodyG.add(apple);

      const stemCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, 0.065 * hK, 0),
        new T.Vector3(0.002, 0.080 * hK, 0),
        new T.Vector3(0.008, 0.094 * hK, 0.002),
      ]);
      stemG.add(new T.Mesh(new T.TubeGeometry(stemCurve, 12, 0.0022, 8, false), _mat(0x5a3c1e, { style: 'wood' })));
      if (rn() > 0.2) {
        const lf = new T.Mesh(makeCurved3DLeafGeo(0.038, 0.020, 0.012, 0.004, 8, 4), _mat(isWaste ? 0x827a34 : 0x3e8c2c, { side: T.DoubleSide }));
        lf.position.set(0.004, 0.084 * hK, 0);
        lf.rotation.set(isWaste ? 0.35 : -0.15, rn() * 2.5, 0);
        stemG.add(lf);
      }
      root.userData.colliders = [HKP.colliderSphere('apple', [0, 0.040 * hK, 0], 0.048 * Math.max(rK, hK))];
    } else if (variant === 'daikon') {
      // 4) 带叶青首白萝卜（28x24 平滑高密弯根 + 闭合乳白副根绝不漏绿 + 8~11 片 3D 拱弯叶槽萝卜叶！）
      const lenK = 0.86 + rn() * 0.28, radK = 0.88 + rn() * 0.22;
      const bendX = (rn() - 0.5) * 0.034, bendZ = (rn() - 0.5) * 0.024;
      const H = 0.255 * lenK;

      const rootMat = HKP.makePrintMat(`daikon_v5_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#6c8844' : '#6cb444');
        grd.addColorStop(0.24, isWaste ? '#ccd0b4' : '#e4f0d2');
        grd.addColorStop(0.45, isWaste ? '#d8d0b8' : '#faf8f0');
        grd.addColorStop(1, isWaste ? '#b09a74' : '#eee8d6');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        // 细微横向皮孔细纹
        const trn = _rng(seed + 41);
        g.fillStyle = 'rgba(135, 122, 98, 0.26)';
        for (let i = 0; i < 48; i++) g.fillRect(trn() * w, 68 + trn() * (h - 76), 10 + trn() * 14, 1.5);
        if (isWaste) _softOrganicWear(g, w, h, seed + 47, 0.85);
      }, { noSnow: true });

      // 20 段高密垂直轮廓（平滑圆润，无折线棱角！）
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20; // 0=根尖, 1=顶冠
        let r;
        if (t < 0.06) r = 0.002 + (t / 0.06) * 0.006;
        else if (t < 0.35) r = 0.008 + Math.pow((t - 0.06) / 0.29, 0.82) * 0.026;
        else if (t < 0.86) r = 0.034 + Math.sin(((t - 0.35) / 0.51) * Math.PI) * 0.004;
        else r = 0.034 * Math.cos(((t - 0.86) / 0.14) * Math.PI * 0.5);
        pts.push(new T.Vector2(Math.max(0, r * radK), t * H));
      }
      const geo = new T.LatheGeometry(pts, 28);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, y / H));
        const curve = Math.sin(t * Math.PI);
        pos.setXYZ(i, x + bendX * curve, y, z + bendZ * curve);
      }
      geo.computeVertexNormals();
      const radMesh = new T.Mesh(geo, rootMat);
      radMesh.castShadow = true;
      bodyG.add(radMesh);

      // 7~10 片收拢束状青首萝卜菜缨（沿根轴自然向上收拢、轮廓紧贴根径，装筐绝不穿模！）
      const leafN = 7 + Math.floor(rn() * 4);
      const petMat = _mat(isWaste ? 0x80924c : 0x86c456, { weathering: isWaste ? 0.6 : 0.08 });
      const lfMat = _mat(isWaste ? 0x6c7c34 : 0x3a882c, { weathering: isWaste ? 0.65 : 0.08, side: T.DoubleSide });
      const lGeo = makeCurved3DLeafGeo(0.072, 0.024, isWaste ? 0.022 : 0.014, 0.0045, 8, 4);
      for (let i = 0; i < leafN; i++) {
        const a = (i / leafN) * Math.PI * 2 + (rn() - 0.5) * 0.25;
        const lScale = 0.78 + rn() * 0.26;
        const flare = isWaste ? 0.28 : (0.14 + (i % 2) * 0.10);
        const grp = new T.Group();
        grp.position.set(0, H - 0.006, 0);
        grp.rotation.y = a;
        const pCurve = new T.CatmullRomCurve3([
          new T.Vector3(0, 0, 0.003),
          new T.Vector3(0, 0.022 * lScale, 0.007 + flare * 0.012),
          new T.Vector3(0, 0.044 * lScale, 0.014 + flare * 0.018),
        ]);
        grp.add(new T.Mesh(new T.TubeGeometry(pCurve, 8, 0.0028, 6, false), petMat));
        const lf = new T.Mesh(lGeo, lfMat);
        lf.scale.set(lScale, lScale, lScale);
        lf.position.set(0, 0.022 * lScale, 0.008 + flare * 0.012);
        lf.rotation.x = -Math.PI * 0.42 + flare;
        lf.castShadow = true;
        grp.add(lf);
        stemG.add(grp);
      }
      root.userData.colliders = [HKP.colliderCylinder('daikon', [0, 0, 0], [0, H + 0.085, 0], 0.042 * radK)];
    } else if (variant === 'watermelon') {
      // 5) 昭和条纹大西瓜（32x24 椭圆饱满瓜体 + 锯齿深绿虎纹贴图 + 贴地淡黄斑 + T形瓜蒂与螺旋卷须）
      const R = 0.118 + rn() * 0.022;
      const elong = 1.00 + rn() * 0.18;
      const skinMat = HKP.makePrintMat(`watermelon_v5_${wTag}_${seed % 5}`, 512, 256, (g, w, h) => {
        g.fillStyle = isWaste ? '#4d6b3c' : '#4a9840';
        g.fillRect(0, 0, w, h);
        // 12 道锯齿状深翠绿西瓜虎纹
        g.fillStyle = isWaste ? '#26381e' : '#184a1c';
        const stripes = 12;
        for (let s = 0; s < stripes; s++) {
          const cx = (s + 0.5) * (w / stripes);
          g.beginPath();
          for (let y = 0; y <= h; y += 8) {
            const jag = Math.sin(y * 0.25 + s * 1.7) * 5 + Math.cos(y * 0.6 + s) * 3;
            const half = 9 + Math.sin(y / h * Math.PI) * 6;
            if (y === 0) g.moveTo(cx - half + jag, y); else g.lineTo(cx - half + jag, y);
          }
          for (let y = h; y >= 0; y -= 8) {
            const jag = Math.sin(y * 0.25 + s * 1.7 + 1.1) * 5 + Math.cos(y * 0.5 + s) * 3;
            const half = 9 + Math.sin(y / h * Math.PI) * 6;
            g.lineTo(cx + half + jag, y);
          }
          g.closePath(); g.fill();
        }
        // 贴地淡奶油黄斑
        const grd = g.createRadialGradient(w * 0.25, h * 0.72, 4, w * 0.25, h * 0.72, 42);
        grd.addColorStop(0, 'rgba(235, 224, 152, 0.72)'); grd.addColorStop(1, 'rgba(235, 224, 152, 0)');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        if (isWaste) _softOrganicWear(g, w, h, seed + 59, 0.95);
      }, { noSnow: true });

      const geo = new T.SphereGeometry(R, 32, 24);
      geo.scale(1.0, elong, 1.0);
      const melon = new T.Mesh(geo, skinMat);
      melon.position.y = R * elong;
      melon.castShadow = true;
      bodyG.add(melon);

      // T 形粗瓜蒂 + 螺旋卷须（つる）
      const vineMat = _mat(isWaste ? 0x6b5c34 : 0x3c7628, { style: 'wood', weathering: isWaste ? 0.75 : 0.12 });
      const topY = R * elong * 2 - 0.004;
      const stemCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, topY, 0),
        new T.Vector3(0.004, topY + 0.018, 0),
        new T.Vector3(0.016, topY + 0.028, 0.006),
      ]);
      stemG.add(new T.Mesh(new T.TubeGeometry(stemCurve, 10, 0.0045, 8, false), vineMat));
      // 螺旋细卷须
      const curlPts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        const ang = t * Math.PI * 3.8;
        const cr = 0.008 * (1 - t * 0.35);
        curlPts.push(new T.Vector3(0.016 + t * 0.026 + Math.cos(ang) * cr, topY + 0.026 + Math.sin(ang) * cr, 0.006 + t * 0.016));
      }
      stemG.add(new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(curlPts), 20, 0.0016, 6, false), vineMat));
      root.userData.colliders = [HKP.colliderSphere('watermelon', [0, R * elong, 0], R * elong)];
    } else if (variant === 'carrot') {
      // 6) 泥土胡萝卜（28x18 自然微弯带横纹橘红根体 + 羽状分层 3D 胡萝卜缨叶）
      const lenK = 0.85 + rn() * 0.30, radK = 0.88 + rn() * 0.24;
      const H = 0.195 * lenK;
      const bendX = (rn() - 0.5) * 0.024;
      const skinMat = HKP.makePrintMat(`carrot_v5_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        const grd = g.createLinearGradient(0, 0, 0, h);
        grd.addColorStop(0, isWaste ? '#a85218' : '#e85e10');
        grd.addColorStop(0.65, isWaste ? '#b85c1c' : '#f26c16');
        grd.addColorStop(1, isWaste ? '#8e4c18' : '#dc540c');
        g.fillStyle = grd; g.fillRect(0, 0, w, h);
        // 经典横向根环沟纹
        const trn = _rng(seed + 67);
        g.fillStyle = 'rgba(130, 44, 6, 0.32)';
        for (let i = 0; i < 44; i++) g.fillRect(trn() * w, 14 + trn() * (h - 24), 16 + trn() * 28, 2);
        if (isWaste) _softOrganicWear(g, w, h, seed + 71, 1.0);
      }, { noSnow: true });

      const pts = [];
      for (let i = 0; i <= 18; i++) {
        const t = i / 18;
        let r;
        if (t < 0.08) r = 0.002 + (t / 0.08) * 0.005;
        else if (t < 0.90) r = 0.007 + Math.pow((t - 0.08) / 0.82, 0.9) * 0.020;
        else r = 0.027 * Math.cos(((t - 0.90) / 0.10) * Math.PI * 0.5);
        pts.push(new T.Vector2(Math.max(0, r * radK), t * H));
      }
      const geo = new T.LatheGeometry(pts, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, y / H));
        pos.setXYZ(i, x + bendX * Math.sin(t * Math.PI), y, z);
      }
      geo.computeVertexNormals();
      const rootMesh = new T.Mesh(geo, skinMat);
      rootMesh.castShadow = true;
      bodyG.add(rootMesh);

      // 束状羽叶胡萝卜缨（沿根轴自然向上收束，装筐整齐不穿模）
      const stalkN = 6 + Math.floor(rn() * 3);
      const stalkMat = _mat(isWaste ? 0x6e7830 : 0x3b8a2a, { weathering: isWaste ? 0.65 : 0.08, side: T.DoubleSide });
      const featherGeo = makeCurved3DLeafGeo(0.042, 0.014, isWaste ? 0.014 : 0.008, 0.0025, 6, 3);
      for (let i = 0; i < stalkN; i++) {
        const a = (i / stalkN) * Math.PI * 2 + rn() * 0.30;
        const sc = 0.78 + rn() * 0.28;
        const grp = new T.Group();
        grp.position.set(0, H - 0.004, 0);
        grp.rotation.y = a;
        const curve = new T.CatmullRomCurve3([
          new T.Vector3(0, 0, 0.002),
          new T.Vector3(0, 0.026 * sc, 0.008),
          new T.Vector3(0, 0.052 * sc, 0.016),
        ]);
        grp.add(new T.Mesh(new T.TubeGeometry(curve, 8, 0.0018, 6, false), stalkMat));
        const lf = new T.Mesh(featherGeo, stalkMat);
        lf.scale.set(sc * 0.82, sc * 0.82, sc * 0.82);
        lf.position.set(0, 0.024 * sc, 0.008);
        lf.rotation.x = -Math.PI * 0.40 + (isWaste ? 0.22 : 0.12);
        grp.add(lf);
        stemG.add(grp);
      }
      root.userData.colliders = [HKP.colliderCylinder('carrot', [0, 0, 0], [0, H + 0.065, 0], 0.028 * radK)];
    } else if (variant === 'eggplant') {
      // 7) 昭和紫黑长茄子（优雅弧弯深紫光泽果身 + 贴合 5 裂紫绿萼片ガク + 弯木柄）
      const isRound = rn() < 0.25;
      const H = isRound ? 0.135 : (0.165 + rn() * 0.040);
      const radK = isRound ? 1.28 : (0.90 + rn() * 0.20);
      const bend = isRound ? 0.012 : (0.026 + rn() * 0.022);

      const skinMat = _mat(isWaste ? 0x3e2444 : 0x2d1042, { seed: seed + 79, weathering: isWaste ? 0.72 : 0.06 });
      const pts = [];
      for (let i = 0; i <= 20; i++) {
        const t = i / 20;
        let r;
        if (t < 0.18) r = Math.sin((t / 0.18) * Math.PI * 0.5) * 0.031;
        else if (t < 0.55) r = 0.031 - ((t - 0.18) / 0.37) * 0.006;
        else if (t < 0.94) r = 0.025 - ((t - 0.55) / 0.39) * 0.011;
        else r = 0.014 * Math.cos(((t - 0.94) / 0.06) * Math.PI * 0.5);
        pts.push(new T.Vector2(Math.max(0, r * radK), t * H));
      }
      const geo = new T.LatheGeometry(pts, 28);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const t = Math.max(0, Math.min(1, y / H));
        pos.setXYZ(i, x + bend * Math.sin(t * Math.PI), y, z);
      }
      geo.computeVertexNormals();
      const body = new T.Mesh(geo, skinMat);
      body.castShadow = true;
      bodyG.add(body);

      // 贴合果顶的 5 裂紫绿萼片（ガク）+ 粗弯曲茄柄
      const calyxMat = _mat(isWaste ? 0x4c482a : 0x3b5828, { weathering: isWaste ? 0.65 : 0.10 });
      const crownCap = new T.Mesh(new T.CylinderGeometry(0.012 * radK, 0.018 * radK, 0.016, 16), calyxMat);
      crownCap.position.set(0, H - 0.006, 0);
      stemG.add(crownCap);
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        const sepal = new T.Mesh(new T.ConeGeometry(0.008 * radK, 0.030, 5), calyxMat);
        sepal.position.set(Math.cos(a) * 0.015 * radK, H - 0.022, Math.sin(a) * 0.015 * radK);
        sepal.rotation.set(Math.sin(a) * 0.45 + Math.PI, 0, -Math.cos(a) * 0.45);
        stemG.add(sepal);
      }
      const stemCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, H, 0),
        new T.Vector3(-0.004, H + 0.020, 0),
        new T.Vector3(-0.016, H + 0.036, 0.004),
      ]);
      stemG.add(new T.Mesh(new T.TubeGeometry(stemCurve, 10, 0.0046, 8, false), calyxMat));
      root.userData.colliders = [HKP.colliderCylinder('eggplant', [0, 0, 0], [0, H + 0.036, 0], 0.035 * radK)];
    } else {
      // 8) 日本栗南瓜（kabocha：10~13 道深棱瓜瓣 + 墨绿浅斑纹贴图 + 粗壮五棱木质弯曲南瓜蒂）
      const R = 0.092 + rn() * 0.018;
      const flat = 0.66 + rn() * 0.12;
      const ribs = 10 + Math.floor(rn() * 4);
      const skinMat = HKP.makePrintMat(`kabocha_v5_${wTag}_${seed % 5}`, 256, 256, (g, w, h) => {
        g.fillStyle = isWaste ? '#3c4a26' : '#264c24';
        g.fillRect(0, 0, w, h);
        // 经典浅绿/淡黄栗南瓜条纹斑驳
        const trn = _rng(seed + 91);
        g.fillStyle = isWaste ? 'rgba(150, 140, 72, 0.42)' : 'rgba(154, 194, 92, 0.44)';
        for (let i = 0; i < ribs; i++) {
          const x = (i + 0.5) * (w / ribs);
          g.fillRect(x - 3, 0, 6, h);
        }
        for (let i = 0; i < 60; i++) {
          g.fillStyle = trn() > 0.4 ? 'rgba(176, 206, 104, 0.30)' : 'rgba(218, 162, 54, 0.28)';
          g.beginPath(); g.arc(trn() * w, trn() * h, 3 + trn() * 7, 0, Math.PI * 2); g.fill();
        }
        if (isWaste) _softOrganicWear(g, w, h, seed + 97, 0.9);
      }, { noSnow: true });

      const geo = new T.SphereGeometry(R, 40, 24);
      const pos = geo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        const a = Math.atan2(z, x);
        const hr = Math.hypot(x, z);
        // 深度瓜瓣沟棱
        const ribFactor = 1.0 - 0.095 * Math.pow(Math.abs(Math.sin(a * ribs * 0.5)), 0.7);
        const fy = y * flat;
        const topSink = (y > 0 && hr < R * 0.45) ? -0.018 * Math.pow(1 - hr / (R * 0.45), 1.5) : 0;
        const botSink = (y < 0 && hr < R * 0.35) ? 0.012 * (1 - hr / (R * 0.35)) : 0;
        pos.setXYZ(i, x * ribFactor, fy + topSink + botSink, z * ribFactor);
      }
      geo.computeVertexNormals();
      const pumpkin = new T.Mesh(geo, skinMat);
      pumpkin.position.y = R * flat;
      pumpkin.castShadow = true;
      bodyG.add(pumpkin);

      // 粗壮五棱弯曲软木质南瓜蒂（ヘタ）
      const topY = R * flat * 2 - 0.016;
      const stemCurve = new T.CatmullRomCurve3([
        new T.Vector3(0, topY, 0),
        new T.Vector3(0.003, topY + 0.016, 0),
        new T.Vector3(0.014, topY + 0.032, 0.005),
      ]);
      const stemMesh = new T.Mesh(new T.TubeGeometry(stemCurve, 10, 0.0095, 5, false), _mat(isWaste ? 0x645436 : 0x7c683c, { style: 'wood', weathering: 0.5 }));
      stemMesh.castShadow = true;
      stemG.add(stemMesh);
      const flareBase = new T.Mesh(new T.CylinderGeometry(0.012, 0.020, 0.010, 5), _mat(0x6e5c36, { style: 'wood' }));
      flareBase.position.y = topY + 0.004;
      stemG.add(flareBase);

      root.userData.colliders = [HKP.colliderSphere('kabocha', [0, R * flat, 0], R * 1.02)];
    }

    // [HERO_WASTE_3D_DEFORM] 废土/腐败态真实 3D 物理形变：局部凹陷腐烂坑 + 失水皱缩 + 枯萎下垂叶茎 + 3D 霉菌团块
    if (isWaste) {
      const dentDir = new T.Vector3(Math.cos(seed * 1.7), 0.18, Math.sin(seed * 1.7)).normalize();
      const bodyBox = new T.Box3().setFromObject(bodyG);
      const bCtr = bodyBox.getCenter(new T.Vector3());
      const bSz = bodyBox.getSize(new T.Vector3());
      const bRad = Math.max(0.025, Math.max(bSz.x, bSz.y, bSz.z) * 0.5);
      bodyG.traverse(obj => {
        if (obj.isMesh && obj.geometry && obj.geometry.attributes && obj.geometry.attributes.position) {
          const g = obj.geometry.clone();
          const pos = g.attributes.position;
          const v = new T.Vector3();
          for (let i = 0; i < pos.count; i++) {
            v.fromBufferAttribute(pos, i);
            const rel = v.clone().sub(bCtr);
            const len = rel.length() || 1e-4;
            const dir = rel.clone().divideScalar(len);
            // 一侧明显腐烂塌陷凹坑 + 表面失水皱纹
            const align = dir.dot(dentDir);
            let k = 1.0;
            if (align > 0.35) {
              const t = (align - 0.35) / 0.65;
              k -= t * t * 0.28;
            }
            const wrinkle = Math.sin(v.x * 115 + seed) * Math.cos(v.y * 115) * Math.sin(v.z * 115) * 0.045;
            k += wrinkle;
            // 整体略微失水塌扁
            pos.setXYZ(i, bCtr.x + rel.x * k, bCtr.y + rel.y * k * 0.90, bCtr.z + rel.z * k);
          }
          g.computeVertexNormals();
          obj.geometry = g;
        }
      });
      // 腐烂凹坑内长出 2 团 3D 灰绿霉斑凸起
      const moldMat = new T.MeshToonMaterial({ color: 0x6f7c62 });
      for (let m = 0; m < 2; m++) {
        const mR = bRad * (0.16 + m * 0.06);
        const mGeo = new T.DodecahedronGeometry(mR, 1);
        mGeo.scale(1.2, 0.45, 1.1);
        const mMesh = new T.Mesh(mGeo, moldMat);
        const off = dentDir.clone().multiplyScalar(bRad * 0.68);
        mMesh.position.set(bCtr.x + off.x + (m - 0.5) * mR, bCtr.y + off.y + (m * 0.5) * mR, bCtr.z + off.z);
        mMesh.lookAt(bCtr.x + dentDir.x * 2, bCtr.y + dentDir.y * 2, bCtr.z + dentDir.z * 2);
        bodyG.add(mMesh);
      }
      // 茎叶枯萎耷拉
      stemG.scale.set(0.85, 0.68, 0.85);
      stemG.rotation.x += 0.38;
      stemG.rotation.z += 0.25;
    }

    HKP.snapToGround(root, 0);
    return HKP.finalizeProp(root, { body: bodyG, stem: stemG }, 'atomic_food_drink/produceItems', seed, weathering);
  }

  HKP.buildProduceItems = buildHeroProduceItemsV5;
})();

// ============================================================================
// Hikari-cho Food & Produce Interactive Combo Scenes (Pack 01: atomic_food_drink)
// v2.0:
//   - Uses REAL scene tables from HKProps (interior_furnishings/tablesAndDesks:
//     shopCounter, workBench, cafeTable) with their exact multi-part colliders!
//   - High-friction realistic floor/tabletop physics (no ice-skating, contained
//     strictly inside 2.35m studio plinth).
//   - 1-use consumption:
//       * Bottled/canned drinks -> turns into empty bottle/can & AUTO-DISCARDS!
//       * Pure foods (ice cream, cake, pudding, toast, fruit) -> eaten in 1 bite!
//   - Bare toast (NO plate!) -> never shatters when dropped/thrown.
//   - Fragile shatter & splat on throw/drop:
//       * Pudding / Shortcake -> plate shatters into ceramic shards + cake splats!
//       * Ice cream (popsicle/cup/cone) -> splats into melted puddle + broken bits!
//       * Watermelon / Apple / Mikan -> smashes into juicy fruit chunks + splatter!
// ============================================================================
(function () {
  'use strict';

  function installFoodComboScenes() {
    const T = window.THREE;
    const HKP = window.HKProps;
    if (!T || !HKP) return;

    window.HK = window.HK || {};

    const TabletopPhysics = window.HK && window.HK.TabletopPhysics;


    // ---- Helper: Mount REAL non-interactive scene `cafeTable` (1 single or 2 side-by-side) with FULL solid OBB collision ----
    function mountCleanSceneTables(root, count, seed, weathering) {
      const offsets = count === 2 ? [-0.365, 0.365] : [0];
      const totalW = count === 2 ? 1.45 : 0.72;
      const totalD = 0.72;
      const topY = 0.736;

      for (let i = 0; i < offsets.length; i++) {
        const hasTables = HKP.listPacks().some(p => p.id === 'interior_furnishings');
        const res = hasTables ? origBuildById('interior_furnishings', 'tablesAndDesks', root, {
          variant: 'cafeTable',
          seed: seed + i * 7,
          weathering,
        }) : (() => {
          const g = new T.Group();
          const top = new T.Mesh(new T.BoxGeometry(0.95, 0.04, 0.72), M.wood);
          top.position.set(0, 0.716, 0);
          g.add(top);
          root.add(g);
          return { root: g, parts: { top } };
        })();
        const tRoot = (res && res.root) ? res.root : res;
        if (tRoot) {
          tRoot.position.x = offsets[i];
          if (typeof HKP.inheritSubAssetColliders === 'function' && tRoot.userData && Array.isArray(tRoot.userData.colliders) && tRoot.userData.colliders.length) {
            HKP.inheritSubAssetColliders(root, tRoot, {
              prefix: `cafeTbl_${i}`,
              packId: 'interior_furnishings',
              propId: 'tablesAndDesks',
              variant: 'cafeTable',
            });
          } else if (typeof HKP.recordSubAssetUse === 'function') {
            HKP.recordSubAssetUse(root, 'interior_furnishings', 'tablesAndDesks', 'cafeTable');
          }
        }
      }
      return { totalW, totalD, topY };
    }

    // ---- Clean Mode A wiring (ONLY "🔄 重置摆放" button, zero clutter!) ----
    function wireComboElectronic(root, sim, title) {
      root.userData.__tabletopPhysics = sim;
      root.userData.update = (dt) => sim.update(dt);
      // 统一碰撞规范：将 comboScene 内全部 TabletopPhysics 桌面小件的精确基元碰撞体（圆柱/球/OBB）注册进 root.userData.colliders，B 键实时跟随渲染！
      if (!Array.isArray(root.userData.colliders)) root.userData.colliders = [];
      if (sim && Array.isArray(sim.bodies)) {
        for (let bi = 0; bi < sim.bodies.length; bi++) {
          const b = sim.bodies[bi];
          if (!b || !b.pivot) continue;
          const m = b.meta || {};
          const hh = m.halfH || 0.06;
          const rad = m.radius || 0.04;
          const cid = `combo_body_${b.id || bi}`;
          if (root.userData.colliders.some((c) => c.id === cid)) continue;
          if (m.shape === 'sphere') {
            root.userData.colliders.push(HKP.colliderSphere(cid, [0, 0, 0], rad, { node: b.pivot, isDynamicBody: true, _body: b }));
          } else if (m.shape === 'box') {
            const hx = m.halfX || rad, hz = m.halfZ || rad;
            root.userData.colliders.push({ id: cid, shape: 'obb', kind: 'solid', node: b.pivot, center: [0, 0, 0], size: [hx * 2, hh * 2, hz * 2], isDynamicBody: true, _body: b });
          } else {
            root.userData.colliders.push(HKP.colliderCylinder(cid, [0, -hh, 0], [0, hh, 0], rad, { node: b.pivot, isDynamicBody: true, _body: b }));
          }
        }
      }

      const quickButtons = [
        { tag: 'reset', label: '🔄 重置摆放' },
      ];
      const initStatus = '点击单个物品可轻推；按 V 进入第一人称：[E]拾取 · [U]吃/喝(带动画) · [G]丢弃(易碎品摔碎) · [Q]轻推';
      const el = {
        label: title,
        title,
        clickCount: 0,
        statusText: initStatus,
        quickButtons,
        getStatus: () => el.statusText,
        trigger: (arg) => {
          el.clickCount++;
          const tag = typeof arg === 'string' ? arg : (arg && arg.tag);
          if (tag === 'reset') {
            sim.resetAll();
            el.statusText = '已重置所有物品并清理碎屑！';
          } else if (arg && arg.hitObject) {
            let o = arg.hitObject;
            while (o && o !== root) {
              if (o.userData && o.userData.physBody) {
                const b = o.userData.physBody;
                sim.pushBody(b, 0.75 + (Math.random() - 0.5) * 0.5, 0.65, 1.15);
                el.statusText = `轻推了「${b.label}」`;
                return;
              }
              o = o.parent;
            }
          }
        },
        reset: () => {
          sim.resetAll();
          el.clickCount = 0;
          el.statusText = '已重置摆放并清理碎屑。';
        },
      };
      root.userData.electronicInteract = el;
      root.userData.electronic = el;
      return el;
    }

    const origBuildById = HKP.buildById;
    const origBottles = HKP.buildBottlesAndCans;
    const origFrozen = HKP.buildFrozenTreats;
    const origCafe = HKP.buildCafeDessertSet;
    const origProduce = HKP.buildProduceItems;

    // 1) bottlesAndCans -> Real scene `shopCounter` (1.68 x 0.62m, topY=0.958m, 23 colliders)
    if (typeof origBottles === 'function') {
      HKP.buildBottlesAndCans = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene' || typeof TabletopPhysics !== 'function') return origBottles(parent, opts.variant === 'comboScene' ? Object.assign({}, opts, { variant: 'sakeBottle' }) : opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.16;
        const root = HKP.createPropRoot(parent, opts, 'prop_foodCombo_bottlesAndCans');

        const tbl = mountCleanSceneTables(root, 2, seed, w);
        const sim = new TabletopPhysics(root, {
          tableTopY: tbl.topY,
          minX: -tbl.totalW * 0.5 + 0.02, maxX: tbl.totalW * 0.5 - 0.02,
          minZ: -tbl.totalD * 0.5 + 0.02, maxZ: tbl.totalD * 0.5 - 0.02,
        });

        const layout = [
          { v: 'sakeBottle',   label: '清酒瓶',     x: -0.56, z: -0.04, mass: 0.90, fragileKind: 'glass_bottle', glassColor: 0x2a6b3d, fxColor: 0xe6f2d8, splatColor: 0xeee6c6, useAction: '喝光清酒' },
          { v: 'sakeBottle',   label: '清酒瓶',     x: -0.40, z:  0.06, mass: 0.90, fragileKind: 'glass_bottle', glassColor: 0x6e3b18, fxColor: 0xe6f2d8, splatColor: 0xeee6c6, useAction: '喝光清酒' },
          { v: 'ramuneBottle', label: '波子汽水',   x: -0.22, z: -0.04, mass: 0.55, fragileKind: 'glass_bottle', glassColor: 0x7fd8f5, fxColor: 0x9be7ff, splatColor: 0xa2ebff, useAction: '喝光汽水' },
          { v: 'ramuneBottle', label: '波子汽水',   x: -0.06, z:  0.07, mass: 0.55, fragileKind: 'glass_bottle', glassColor: 0xf2a4be, fxColor: 0xffb8cf, splatColor: 0xffbfd4, useAction: '喝光汽水' },
          { v: 'sodaCan',      label: '昭和汽水罐', x:  0.10, z: -0.04, mass: 0.36, fragileKind: 'none',         fxColor: 0x8ef5a8, useAction: '喝光汽水' },
          { v: 'sodaCan',      label: '昭和汽水罐', x:  0.24, z:  0.06, mass: 0.36, fragileKind: 'none',         fxColor: 0xffc66e, useAction: '喝光汽水' },
          { v: 'coffeeCan',    label: '罐装咖啡',   x:  0.38, z: -0.04, mass: 0.25, fragileKind: 'none',         fxColor: 0xb58052, useAction: '喝光咖啡' },
          { v: 'milkBottle',   label: '光坂牛乳瓶', x:  0.52, z:  0.04, mass: 0.48, fragileKind: 'glass_bottle', glassColor: 0xecf3f7, fxColor: 0xfffdf5, splatColor: 0xfffdf5, useAction: '喝光牛乳' },
          { v: 'milkBottle',   label: '光坂牛乳瓶', x:  0.65, z: -0.05, mass: 0.48, fragileKind: 'glass_bottle', glassColor: 0xecf3f7, fxColor: 0xf7e7c8, splatColor: 0xf7e7c8, useAction: '喝光牛乳' },
        ];

        const scratch = new T.Group();
        layout.forEach((it, idx) => {
          const itemRes = origBottles(scratch, { variant: it.v, seed: seed + idx * 17, weathering: w });
          const itemMesh = (itemRes && itemRes.root) ? itemRes.root : itemRes;
          if (itemMesh) {
            sim.addBody(itemMesh, {
              id: `drink_${it.v}_${idx}`,
              family: 'bottlesAndCans',
              variant: it.v,
              label: it.label,
              x: it.x, z: it.z,
              mass: it.mass,
              shape: 'cylinder',
              useKind: 'drink',
              fragileKind: it.fragileKind,
              glassColor: it.glassColor,
              useAction: it.useAction,
              fxColor: it.fxColor,
              splatColor: it.splatColor || it.fxColor,
              maxUses: 1,
              yaw: idx * 0.8,
            });
          }
        });

        wireComboElectronic(root, sim, '🍻 昭和木桌饮品实测组（9件）');
        return HKP.finalizeProp(root, { body: sim.itemsGroup }, 'atomic_food_drink/bottlesAndCans', seed, w);
      };
    }

    // 2) frozenTreats -> Real scene `workBench` (1.48 x 0.74m, topY=0.866m, 26 colliders)
    if (typeof origFrozen === 'function') {
      HKP.buildFrozenTreats = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene' || typeof TabletopPhysics !== 'function') return origFrozen(parent, opts.variant === 'comboScene' ? Object.assign({}, opts, { variant: 'popsicle' }) : opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.16;
        const root = HKP.createPropRoot(parent, opts, 'prop_foodCombo_frozenTreats');

        const tbl = mountCleanSceneTables(root, 2, seed, w);
        const sim = new TabletopPhysics(root, {
          tableTopY: tbl.topY,
          minX: -tbl.totalW * 0.5 + 0.02, maxX: tbl.totalW * 0.5 - 0.02,
          minZ: -tbl.totalD * 0.5 + 0.02, maxZ: tbl.totalD * 0.5 - 0.02,
        });

        const _coneRestTilt = Math.PI * 0.5;
        const layout = [
          { v: 'popsicle',     label: '双色冰棍',   x: -0.36, z:  0.14, mass: 0.14, shape: 'box', flatBody: false, fxColor: 0x9ce8ff, splatColor: 0xff7e96, useAction: '吃掉冰棍', initialTilt: Math.PI * 0.5, yaw: 0.25 },
          { v: 'popsicle',     label: '蜜瓜冰棍',   x: -0.34, z: -0.08, mass: 0.14, shape: 'box', flatBody: false, fxColor: 0xa4f0a0, splatColor: 0x6fd8f5, useAction: '吃掉冰棍', initialTilt: Math.PI * 0.5, yaw: -0.35 },
          { v: 'popsicle',     label: '草莓冰棍',   x: -0.20, z:  0.09, mass: 0.14, shape: 'box', flatBody: false, fxColor: 0xffa8be, splatColor: 0xffaa44, useAction: '吃掉冰棍', initialTilt: Math.PI * 0.5, yaw: 0.55 },
          { v: 'iceCreamCup',  label: '纸杯冰淇淋', x: -0.02, z: -0.04, mass: 0.24, shape: 'cylinder', fxColor: 0xfff3d4, splatColor: 0xa2dc7e, useAction: '吃掉纸杯冰', initialTilt: 0, yaw: 0.1 },
          { v: 'iceCreamCup',  label: '抹茶纸杯冰', x:  0.14, z:  0.07, mass: 0.24, shape: 'cylinder', fxColor: 0xb5e096, splatColor: 0x9bd674, useAction: '吃掉纸杯冰', initialTilt: 0, yaw: 0.5 },
          { v: 'iceCreamCup',  label: '香草纸杯冰', x:  0.29, z: -0.05, mass: 0.24, shape: 'cylinder', fxColor: 0xfff8e6, splatColor: 0xfff1cc, useAction: '吃掉纸杯冰', initialTilt: 0, yaw: -0.2 },
          { v: 'iceCreamCone', label: '华夫甜筒',   x:  0.44, z:  0.06, mass: 0.18, shape: 'cylinder', rBottom: 0.008, rTop: 0.044, maxTipTilt: Math.PI * 0.5, fxColor: 0xffe4b8, splatColor: 0xffb8cc, useAction: '吃掉甜筒', initialTilt: _coneRestTilt, yaw: 0.4 },
          { v: 'iceCreamCone', label: '草莓甜筒',   x:  0.55, z: -0.08, mass: 0.18, shape: 'cylinder', rBottom: 0.008, rTop: 0.044, maxTipTilt: Math.PI * 0.5, fxColor: 0xffb8cc, splatColor: 0xffd2a8, useAction: '吃掉甜筒', initialTilt: _coneRestTilt, yaw: -0.5 },
        ];

        const scratch = new T.Group();
        layout.forEach((it, idx) => {
          const itemRes = origFrozen(scratch, { variant: it.v, seed: seed + idx * 23, weathering: w });
          const itemMesh = (itemRes && itemRes.root) ? itemRes.root : itemRes;
          if (itemMesh) {
            sim.addBody(itemMesh, {
              id: `frozen_${it.v}_${idx}`,
              family: 'frozenTreats',
              variant: it.v,
              label: it.label,
              x: it.x, z: it.z,
              mass: it.mass,
              shape: it.shape || 'cylinder',
              flatBody: it.flatBody,
              rBottom: it.rBottom,
              rTop: it.rTop,
              maxTipTilt: it.maxTipTilt,
              useKind: 'eat',
              fragileKind: 'ice_cream',
              useAction: it.useAction,
              fxColor: it.fxColor,
              splatColor: it.splatColor,
              maxUses: 1,
              initialTilt: it.initialTilt,
              yaw: it.yaw,
            });
          }
        });

        wireComboElectronic(root, sim, '🍧 昭和冷饮冰品实测台（8件）');
        return HKP.finalizeProp(root, { treat: sim.itemsGroup }, 'atomic_food_drink/frozenTreats', seed, w);
      };
    }

    // 3) cafeDessertSet -> Real scene `cafeTable` (0.72 x 0.72m, topY=0.736m, 4 colliders)
    //    NOTE: toast has NO plate (`cd_dish` removed!) and NEVER shatters when dropped!
    if (typeof origCafe === 'function') {
      HKP.buildCafeDessertSet = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene' || typeof TabletopPhysics !== 'function') return origCafe(parent, opts.variant === 'comboScene' ? Object.assign({}, opts, { variant: 'pudding' }) : opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.16;
        const root = HKP.createPropRoot(parent, opts, 'prop_foodCombo_cafeDessertSet');

        const tbl = mountCleanSceneTables(root, 1, seed, w);
        const sim = new TabletopPhysics(root, {
          tableTopY: tbl.topY,
          minX: -tbl.totalW * 0.5 + 0.02, maxX: tbl.totalW * 0.5 - 0.02,
          minZ: -tbl.totalD * 0.5 + 0.02, maxZ: tbl.totalD * 0.5 - 0.02,
        });

        const layout = [
          { v: 'pudding',   label: '昭和焦糖布丁', x: -0.18, z: -0.12, mass: 0.38, useKind: 'eat',     fragileKind: 'plate_cake', fxColor: 0xf7cf6c, splatColor: 0xf0be54, useAction: '吃掉布丁' },
          { v: 'shortcake', label: '草莓奶油蛋糕', x:  0.14, z: -0.14, mass: 0.32, useKind: 'eat',     fragileKind: 'plate_cake', fxColor: 0xfff4e8, splatColor: 0xffd7df, useAction: '吃掉蛋糕' },
          { v: 'toast',     label: '厚切黄油面包', x: -0.14, z:  0.15, mass: 0.22, useKind: 'eat',     fragileKind: 'none',       fxColor: 0xebc47c, splatColor: 0xebc47c, useAction: '吃掉面包', noPlate: true },
          { v: 'thermos',   label: '展望台保温杯', x:  0.18, z:  0.14, mass: 0.72, useKind: 'thermos', fragileKind: 'none',       fxColor: 0xffffff, splatColor: 0xffffff, useAction: '喝一口热茶' },
        ];

        const scratch = new T.Group();
        layout.forEach((it, idx) => {
          const itemRes = origCafe(scratch, { variant: it.v, seed: seed + idx * 19, weathering: w });
          const itemMesh = (itemRes && itemRes.root) ? itemRes.root : itemRes;
          if (itemMesh) {
            if (it.noPlate) {
              // Remove plate (cd_dish/dish) AND the side jam dollop (offset mesh beside the toast) so bread is 100% clean bare toast!
              const toRemove = [];
              itemMesh.traverse((o) => {
                const nm = (o.name || '').toLowerCase();
                if (nm === 'cd_dish' || nm === 'dish') {
                  toRemove.push(o);
                } else if (o.isMesh && Math.hypot(o.position.x, o.position.z) > 0.032) {
                  toRemove.push(o);
                }
              });
              toRemove.forEach((o) => { if (o.parent) o.parent.remove(o); });
            }
            sim.addBody(itemMesh, {
              id: `cafe_${it.v}_${idx}`,
              family: 'cafeDessertSet',
              variant: it.v,
              label: it.label,
              x: it.x, z: it.z,
              mass: it.mass,
              shape: 'cylinder',
              useKind: it.useKind,
              fragileKind: it.fragileKind,
              useAction: it.useAction,
              fxColor: it.fxColor,
              splatColor: it.splatColor,
              maxUses: 1,
              yaw: idx * 0.7,
            });
          }
        });

        wireComboElectronic(root, sim, '🍮 纯喫茶方桌甜品实测组（4件）');
        return HKP.finalizeProp(root, { food: sim.itemsGroup }, 'atomic_food_drink/cafeDessertSet', seed, w);
      };
    }

    // 4) produceItems -> Real scene `workBench` (1.48 x 0.74m, topY=0.866m, 26 colliders)
    if (typeof origProduce === 'function') {
      HKP.buildProduceItems = function (parent, opts = {}) {
        if (opts.variant !== 'comboScene' || typeof TabletopPhysics !== 'function') return origProduce(parent, opts.variant === 'comboScene' ? Object.assign({}, opts, { variant: 'mikan' }) : opts);
        const seed = opts.seed ?? 101;
        const w = opts.weathering ?? 0.16;
        const root = HKP.createPropRoot(parent, opts, 'prop_foodCombo_produceItems');

        const tbl = mountCleanSceneTables(root, 2, seed, w);
        const sim = new TabletopPhysics(root, {
          tableTopY: tbl.topY,
          minX: -tbl.totalW * 0.5 + 0.02, maxX: tbl.totalW * 0.5 - 0.02,
          minZ: -tbl.totalD * 0.5 + 0.02, maxZ: tbl.totalD * 0.5 - 0.02,
        });

        const layout = [
          { v: 'mikan',      label: '温州蜜柑',   x: -0.44, z:  0.20, mass: 0.16, shape: 'sphere',   useKind: 'eat',   fragileKind: 'fruit', fxColor: 0xffa438, splatColor: 0xff9424, useAction: '吃掉蜜柑', weightKg: 0.16, priceYen: 60  },
          { v: 'mikan',      label: '温州蜜柑',   x: -0.34, z:  0.22, mass: 0.16, shape: 'sphere',   useKind: 'eat',   fragileKind: 'fruit', fxColor: 0xffa438, splatColor: 0xff9424, useAction: '吃掉蜜柑', weightKg: 0.15, priceYen: 60  },
          { v: 'apple',      label: '富士苹果',   x: -0.36, z: -0.06, mass: 0.28, shape: 'sphere',   useKind: 'eat',   fragileKind: 'fruit', fxColor: 0xf76b6b, splatColor: 0xffe4a8, useAction: '吃掉苹果', weightKg: 0.28, priceYen: 120 },
          { v: 'apple',      label: '富士苹果',   x: -0.22, z:  0.12, mass: 0.28, shape: 'sphere',   useKind: 'eat',   fragileKind: 'fruit', fxColor: 0xf76b6b, splatColor: 0xffe4a8, useAction: '吃掉苹果', weightKg: 0.26, priceYen: 120 },
          { v: 'cabbage',    label: '圆润卷心菜', x: -0.04, z: -0.08, mass: 1.15, shape: 'sphere',   useKind: 'weigh', fragileKind: 'none',  fxColor: 0x9ce07c, splatColor: 0x9ce07c, useAction: '掂量称重', weightKg: 1.15, priceYen: 180 },
          { v: 'daikon',     label: '带叶白萝卜', x:  0.14, z:  0.10, mass: 0.95, shape: 'cylinder', useKind: 'weigh', fragileKind: 'none',  fxColor: 0xf2f5ec, splatColor: 0xf2f5ec, useAction: '掂量称重', weightKg: 0.95, priceYen: 150, initialTilt: Math.PI * 0.5, yaw: 0.25 },
          { v: 'carrot',     label: '鲜胡萝卜',   x:  0.28, z:  0.18, mass: 0.24, shape: 'cylinder', useKind: 'weigh', fragileKind: 'none',  fxColor: 0xff8a3d, splatColor: 0xff8a3d, useAction: '掂量称重', weightKg: 0.24, priceYen: 80,  initialTilt: Math.PI * 0.5, yaw: -0.45 },
          { v: 'eggplant',   label: '紫皮茄子',   x:  0.26, z: -0.10, mass: 0.22, shape: 'cylinder', useKind: 'weigh', fragileKind: 'none',  fxColor: 0x7e4fa3, splatColor: 0x7e4fa3, useAction: '掂量称重', weightKg: 0.22, priceYen: 90,  initialTilt: Math.PI * 0.5, yaw: 0.35 },
          { v: 'kabocha',    label: '里山南瓜',   x:  0.48, z: -0.12, mass: 1.85, shape: 'sphere',   useKind: 'weigh', fragileKind: 'none',  fxColor: 0x6c8c42, splatColor: 0x6c8c42, useAction: '掂量称重', weightKg: 1.85, priceYen: 340 },
          { v: 'watermelon', label: '夏季大西瓜', x:  0.48, z:  0.14, mass: 4.50, shape: 'sphere',   useKind: 'eat',   fragileKind: 'fruit', fxColor: 0xff5e72, splatColor: 0xe83b4c, rindColor: 0x2f6b36, useAction: '吃掉西瓜', weightKg: 4.50, priceYen: 980 },
        ];

        const scratch = new T.Group();
        layout.forEach((it, idx) => {
          const itemRes = origProduce(scratch, { variant: it.v, seed: seed + idx * 13, weathering: w });
          const itemMesh = (itemRes && itemRes.root) ? itemRes.root : itemRes;
          if (itemMesh) {
            sim.addBody(itemMesh, {
              id: `produce_${it.v}_${idx}`,
              family: 'produceItems',
              variant: it.v,
              label: it.label,
              x: it.x, z: it.z,
              mass: it.mass,
              shape: it.shape,
              useKind: it.useKind,
              fragileKind: it.fragileKind,
              useAction: it.useAction,
              fxColor: it.fxColor,
              splatColor: it.splatColor,
              rindColor: it.rindColor,
              weightKg: it.weightKg,
              priceYen: it.priceYen,
              maxUses: 1,
              initialTilt: it.initialTilt || 0,
              yaw: it.yaw !== undefined ? it.yaw : (idx * 0.7),
            });
          }
        });

        wireComboElectronic(root, sim, '🍊 昭和木桌蔬果生鲜实测组（10件）');
        return HKP.finalizeProp(root, { body: sim.itemsGroup }, 'atomic_food_drink/produceItems', seed, w);
      };
    }

    // Intercept HKP.buildById so atomic_food_drink + comboScene always dispatches to our combo builders
    if (typeof origBuildById === 'function') {
      HKP.buildById = function (packId, propId, parent, opts = {}) {
        if (packId === 'atomic_food_drink' && opts && opts.variant === 'comboScene') {
          if (propId === 'bottlesAndCans') return HKP.buildBottlesAndCans(parent, opts);
          if (propId === 'frozenTreats')   return HKP.buildFrozenTreats(parent, opts);
          if (propId === 'cafeDessertSet') return HKP.buildCafeDessertSet(parent, opts);
          if (propId === 'produceItems')   return HKP.buildProduceItems(parent, opts);
        }
        return origBuildById(packId, propId, parent, opts);
      };
    }
  }

  if (window.THREE && window.HKProps) installFoodComboScenes();
  else window.addEventListener('DOMContentLoaded', () => setTimeout(installFoodComboScenes, 0));
})();

