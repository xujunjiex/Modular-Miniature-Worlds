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

    // ---- Shared lightweight particle FX manager per scene root ----
    class FXPool {
      constructor(parent) {
        this.group = new T.Group();
        this.group.name = 'foodComboFX';
        parent.add(this.group);
        this.particles = [];
        this._geoSphere = new T.SphereGeometry(0.013, 6, 5);
        this._geoCube = new T.BoxGeometry(0.015, 0.015, 0.015);
      }

      spawn(kind, localPos, hexColor = 0xffffff, count = 12) {
        const mat = new T.MeshBasicMaterial({
          color: hexColor,
          transparent: true,
          opacity: 0.9,
          depthWrite: false,
        });
        for (let i = 0; i < count; i++) {
          const isCube = (kind === 'crumb' || kind === 'shard');
          const m = new T.Mesh(isCube ? this._geoCube : this._geoSphere, mat.clone());
          const a = Math.random() * Math.PI * 2;
          const sp = kind === 'steam' || kind === 'frost' ? (0.07 + Math.random() * 0.12) : (0.32 + Math.random() * 0.58);
          const vy = kind === 'steam' ? (0.38 + Math.random() * 0.35)
                   : kind === 'frost' ? (-0.05 + Math.random() * 0.25)
                   : kind === 'fizz'  ? (0.48 + Math.random() * 0.55)
                   : (0.48 + Math.random() * 0.65);
          m.position.set(
            localPos.x + (Math.random() - 0.5) * 0.05,
            localPos.y + (Math.random() - 0.5) * 0.03,
            localPos.z + (Math.random() - 0.5) * 0.05
          );
          const sc = kind === 'steam' ? (1.1 + Math.random() * 1.1) : (0.7 + Math.random() * 0.9);
          m.scale.setScalar(sc);
          this.group.add(m);
          this.particles.push({
            mesh: m,
            vx: Math.cos(a) * sp,
            vy,
            vz: Math.sin(a) * sp,
            grav: (kind === 'steam' || kind === 'fizz') ? -0.35 : (kind === 'frost' ? 0.65 : 5.2),
            life: 0,
            maxLife: kind === 'steam' ? (0.85 + Math.random() * 0.45) : (0.55 + Math.random() * 0.35),
            grow: kind === 'steam' || kind === 'frost',
          });
        }
      }

      update(dt) {
        for (let i = this.particles.length - 1; i >= 0; i--) {
          const p = this.particles[i];
          p.life += dt;
          if (p.life >= p.maxLife) {
            this.group.remove(p.mesh);
            p.mesh.material.dispose();
            this.particles.splice(i, 1);
            continue;
          }
          p.vy -= p.grav * dt;
          p.mesh.position.x += p.vx * dt;
          p.mesh.position.y += p.vy * dt;
          p.mesh.position.z += p.vz * dt;
          const t = p.life / p.maxLife;
          p.mesh.material.opacity = Math.max(0, 0.9 * (1 - t));
          if (p.grow) p.mesh.scale.addScalar(dt * 1.3);
        }
      }
    }

    // ---- Measure exact vertex bounds for a prop mesh ----
    function measureItem(mesh, shapeHint) {
      mesh.updateMatrixWorld(true);
      const box = new T.Box3().setFromObject(mesh);
      const size = box.getSize(new T.Vector3());
      const center = box.getCenter(new T.Vector3());
      const v = new T.Vector3();
      const invRoot = new T.Matrix4().copy(mesh.matrixWorld).invert();
      let maxR = 0;
      mesh.traverse((o) => {
        if (!o.isMesh || !o.visible || !o.geometry || !o.geometry.attributes.position) return;
        const posAttr = o.geometry.attributes.position;
        const m = new T.Matrix4().multiplyMatrices(invRoot, o.matrixWorld);
        for (let i = 0; i < posAttr.count; i++) {
          v.fromBufferAttribute(posAttr, i).applyMatrix4(m);
          const r = Math.hypot(v.x - center.x, v.z - center.z);
          if (r > maxR) maxR = r;
        }
      });
      const halfH = Math.max(0.006, size.y * 0.5);
      const radius = Math.max(0.016, maxR > 0.01 ? maxR : Math.max(size.x, size.z) * 0.5);
      let shape = shapeHint || 'cylinder';
      if (!shapeHint) {
        const aspect = size.y / Math.max(0.01, radius * 2);
        shape = aspect >= 1.25 ? 'cylinder' : 'sphere';
      }
      return {
        halfH,
        halfX: Math.max(0.006, size.x * 0.5),
        halfZ: Math.max(0.006, size.z * 0.5),
        radius,
        height: size.y,
        minY: box.min.y,
        centerX: center.x,
        centerZ: center.z,
        shape,
      };
    }

    // ---- HK.TabletopPhysics v2.0: Real-tabletop + high-friction floor + shatter/splat ----
    // Exact Three.js right-handed +Y rotation helpers (prevents ±yaw sign bugs!)
    function localToWorldXZ(lx, lz, yaw) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return { x: lx * c + lz * s, z: -lx * s + lz * c };
    }
    function worldToLocalXZ(rx, rz, yaw) {
      const c = Math.cos(yaw), s = Math.sin(yaw);
      return { x: rx * c - rz * s, z: rx * s + rz * c };
    }

    class TabletopPhysics {
      constructor(root, spec) {
        this.root = root;
        const _sp = spec || {};
        this.spec = Object.assign({
          noTable: _sp.tableTopY !== undefined && _sp.tableTopY <= 0.02,
          tableTopY: 0.866,
          minX: _sp.tableHalfX != null ? -_sp.tableHalfX : -0.68,
          maxX: _sp.tableHalfX != null ?  _sp.tableHalfX :  0.68,
          minZ: _sp.tableHalfZ != null ? -_sp.tableHalfZ : -0.32,
          maxZ: _sp.tableHalfZ != null ?  _sp.tableHalfZ :  0.32,
          backRailZ: null,
          backRailH: 0.05,
          catchBins: [],
        }, _sp);

        this.itemsGroup = new T.Group();
        this.itemsGroup.name = 'tabletopPhysicsItems';
        root.add(this.itemsGroup);

        this.debrisGroup = new T.Group();
        this.debrisGroup.name = 'tabletopShatterDebris';
        root.add(this.debrisGroup);

        this.fx = new FXPool(root);
        this.bodies = [];
        this.allOriginalBodies = [];
        this.debris = []; // dynamic shards & chunks
        this.hingeAnims = []; // smooth continuous lid/flap hinge animations
        this.onEventToast = null;

        this._upAxis = new T.Vector3(0, 1, 0);
        this._axisTmp = new T.Vector3();
        this._qTilt = new T.Quaternion();
        this._qYaw = new T.Quaternion();
        this._qRoll = new T.Quaternion();
      }

      animateHinge(inter, target, duration = 0.45) {
        if (!inter) return;
        const clamped = Math.max(0, Math.min(1, target));
        inter._targetVal = clamped;
        const start = typeof inter.value === 'number' ? inter.value : 0;
        this.hingeAnims = this.hingeAnims.filter((a) => a.inter !== inter);
        this.hingeAnims.push({
          inter,
          start,
          target: clamped,
          t: 0,
          duration: Math.max(0.12, duration),
          linear: !!inter.twoStageLinear,
        });
      }

      isOverTable(x, z) {
        const s = this.spec;
        if (s.noTable) return false;
        return x >= s.minX && x <= s.maxX && z >= s.minZ && z <= s.maxZ;
      }

      surfaceYAt(x, z) {
        return this.isOverTable(x, z) ? this.spec.tableTopY : 0;
      }

      addBody(mesh, cfg) {
        const meta = measureItem(mesh, cfg.shape);
        const pivot = new T.Group();
        pivot.name = `physBody_${cfg.id || this.allOriginalBodies.length}`;
        mesh.position.set(-meta.centerX, -meta.minY - meta.halfH, -meta.centerZ);
        pivot.add(mesh);

        const initTilt = cfg.initialTilt ?? 0;
        const effSpawnH = meta.shape === 'sphere'
          ? meta.radius
          : (Math.abs(Math.cos(initTilt)) * meta.halfH + Math.abs(Math.sin(initTilt)) * meta.radius);
        const spawnX = cfg.x ?? 0;
        const spawnZ = cfg.z ?? 0;
        const surfY = this.surfaceYAt(spawnX, spawnZ);
        const spawnY = (cfg.y !== undefined ? cfg.y : surfY + effSpawnH + 0.002);

        pivot.position.set(spawnX, spawnY, spawnZ);
        this.itemsGroup.add(pivot);

        const body = {
          id: cfg.id || `item_${this.allOriginalBodies.length}`,
          origLabel: cfg.label || cfg.variant || '物品',
          label: cfg.label || cfg.variant || '物品',
          family: cfg.family || 'food',
          variant: cfg.variant || 'item',
          mass: cfg.mass || 0.45,
          restitution: cfg.restitution ?? 0.16,
          friction: cfg.friction ?? (meta.shape === 'sphere' ? 0.52 : 0.72),
          meta,
          pivot,
          mesh,
          pos: new T.Vector3(spawnX, spawnY, spawnZ),
          vel: new T.Vector3(0, 0, 0),
          yaw: cfg.yaw ?? (Math.random() * Math.PI * 2),
          tilt: initTilt,
          spawnTilt: initTilt,
          tiltVel: 0,
          tiltDirX: 1,
          tiltDirZ: 0,
          localTiltAxis: 'x',
          localTiltSign: 1,
          rollAng: 0,
          onSurface: true,
          wasThrown: false,
          // Use / consume & shatter config
          maxUses: cfg.maxUses ?? 1,
          usesLeft: cfg.maxUses ?? 1,
          canPickup: cfg.canPickup !== false,
          rollable: !!cfg.rollable,
          canStandUp: cfg.canStandUp !== false,
          isWheel: !!cfg.isWheel || (meta.shape === 'cylinder' && !!cfg.rollable && meta.radius > meta.halfH * 1.6),
          immovable: !!cfg.immovable,
          immovableMsg: cfg.immovableMsg || null,
          flatBody: cfg.flatBody !== undefined ? !!cfg.flatBody : (meta.shape === 'box' && meta.halfH < Math.min(meta.halfX || meta.radius || 0.1, meta.halfZ || meta.radius || 0.1) * 0.72),
          muSlide: cfg.muSlide ?? (meta.shape === 'sphere' ? 0.58 : (meta.shape === 'box' || cfg.flatBody ? 1.28 : 1.15)),
          muRoll: cfg.muRoll ?? (cfg.rollable ? (cfg.mass >= 12 ? 0.42 : 0.34) : (meta.shape === 'sphere' ? 0.36 : null)),
          colliderLabel: cfg.colliderLabel || (meta.shape === 'box' ? (cfg.flatBody ? '扁平OBB' : 'OBB') : (meta.shape === 'sphere' ? '球体' : '圆柱')),
          physicsNote: cfg.physicsNote || null,
          onInteractE: typeof cfg.onInteractE === 'function' ? cfg.onInteractE : null,
          interactELabel: cfg.interactELabel || null,
          rBottom: cfg.rBottom ?? null,
          rTop: cfg.rTop ?? null,
          baseThick: cfg.baseThick ?? 0,
          maxTipTilt: cfg.maxTipTilt ?? (
            (cfg.rBottom != null && cfg.rTop != null)
              ? (Math.PI * 0.5 + Math.atan2(
                  (meta.shape === 'box' ? Math.max(cfg.rBottom, meta.halfX) : cfg.rBottom) - cfg.rTop,
                  Math.max(0.04, meta.halfH * 2 - (cfg.baseThick || 0))
                ))
              : (Math.PI * 0.5)
          ),
          seatedOnBin: cfg.seatedOnBin || null,
          initSeatedOnBin: cfg.seatedOnBin || null,
          shelvedIn: cfg.shelvedIn || null,
          initShelvedIn: cfg.shelvedIn || null,
          isLidFor: cfg.isLidFor || null,
          lidSeatOffsetY: cfg.lidSeatOffsetY ?? 0,
          lidBody: cfg.lidBody || null,
          massPresets: cfg.massPresets || null,
          _lidArcAnim: null,
          caughtInBin: null,
          container: cfg.container || null,
          inContainer: cfg.inContainer || null,
          cellBounds: cfg.cellBounds || null,
          initInContainer: cfg.inContainer || null,
          isLidOpen() {
            if (this.lidBody) return this.lidBody.seatedOnBin !== this;
            if (!this.container || !this.container.lidInter) return true;
            return (this.container.lidInter.value || 0) > 0.42;
          },
          prevPos: new T.Vector3(spawnX, spawnY, spawnZ),
          prevVel: new T.Vector3(0, 0, 0),
          _spillIgnoreCont: null,
          _spillIgnoreTimer: 0,
          _colliderRef: null,
          isEmptyBottle: false,
          isEmptyVessel: false,
          consumed: false,
          shattered: false,
          useAction: cfg.useAction !== undefined ? cfg.useAction : '使用',
          useKind: cfg.useKind || 'none',      // none | drink | eat | thermos | weigh (explicit opt-in only!)
          fragileKind: cfg.fragileKind || 'none', // none | glass_bottle | plate_cake | empty_plate | ice_cream | fruit
          origFragileKind: cfg.fragileKind || 'none',
          fxColor: cfg.fxColor ?? 0xffffff,
          splatColor: cfg.splatColor ?? cfg.fxColor ?? 0xffe4b8,
          rindColor: cfg.rindColor ?? null,
          glassColor: cfg.glassColor ?? null,
          weightKg: cfg.weightKg ?? 0.35,
          priceYen: cfg.priceYen ?? 150,
          knockMsg: cfg.knockMsg || null,
          origScale: mesh.scale.clone(),
          spawnPos: new T.Vector3(spawnX, spawnY, spawnZ),
          spawnYaw: cfg.yaw ?? 0,
        };

        // Tag pivot AND every descendant mesh directly so raycaster always identifies this body immediately
        pivot.userData.physBody = body;
        mesh.traverse((o) => {
          o.userData.physBody = body;
          if (o.isMesh) o.userData.physBodyId = body.id;
        });

        if (cfg.y === undefined) {
          const realEffH = this._effectiveHalfH(body);
          body.pos.y = surfY + realEffH + 0.001;
          body.spawnPos.y = body.pos.y;
          pivot.position.y = body.pos.y;
        }
        this._syncTransform(body);
        this.bodies.push(body);
        this.allOriginalBodies.push(body);
        return body;
      }

      // Single-source-of-truth dynamic collider binding:
      // Preserves EVERY canonical primitive from body.mesh.userData.colliders (bound to sc.node || body.mesh)
      // so Mode A (static), Mode B (TabletopPhysics), and [B]-key debug wireframe are 100% identical!
      setBodyCollidersDisabled(body, disabled) {
        if (!body) return;
        const refs = Array.isArray(body._colliderRefs) ? body._colliderRefs : (body._colliderRef ? [body._colliderRef] : []);
        for (let i = 0; i < refs.length; i++) {
          if (refs[i]) refs[i].disabled = !!disabled;
        }
      }

      bindBodyColliders(body, targetColliders, opts = {}) {
        if (!body) return [];
        const prefix = opts.prefix || 'dyn';
        const extra = opts.extra || null;
        const mesh = body.mesh;
        const isDescendant = (node, root) => {
          if (!node || !root) return false;
          let cur = node;
          while (cur) {
            if (cur === root) return true;
            cur = cur.parent;
          }
          return false;
        };

        const rawSrc = (mesh && mesh.userData && Array.isArray(mesh.userData.colliders))
          ? mesh.userData.colliders
          : [];
        const validSrc = rawSrc.filter((c) => {
          if (!c || c.disabled) return false;
          if (c.kind && c.kind !== 'solid' && c.kind !== 'climbable') return false;
          if (c.node && !isDescendant(c.node, mesh)) return false;
          if (body.lidBody && c.id && /lid/i.test(c.id)) return false;
          return true;
        });

        let bound = [];
        if (validSrc.length > 0) {
          bound = validSrc.map((sc, idx) => {
            const c = Object.assign({}, sc, {
              id: `${prefix}_${body.id}_${sc.id || idx}`,
              kind: sc.kind || 'solid',
              isDynamicBody: true,
              _body: body,
              node: sc.node || mesh,
            });
            if (extra) Object.assign(c, extra);
            return c;
          });
        } else {
          let fb;
          if (body.meta.shape === 'box') {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'obb',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              box: [-body.meta.halfX, body.meta.halfX, -body.meta.halfH, body.meta.halfH, -body.meta.halfZ, body.meta.halfZ],
            };
          } else if (body.meta.shape === 'sphere') {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'sphere',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              center: [0, 0, 0],
              radius: body.meta.radius,
            };
          } else {
            fb = {
              id: `${prefix}_${body.id}`,
              kind: 'solid',
              shape: 'cylinder',
              isDynamicBody: true,
              _body: body,
              node: body.pivot,
              p0: [0, -body.meta.halfH, 0],
              p1: [0, body.meta.halfH, 0],
              radius: body.meta.radius,
            };
          }
          if (extra) Object.assign(fb, extra);
          bound = [fb];
        }

        body._colliderRefs = bound;
        body._colliderRef = bound[0] || null;
        body.exactColliders = bound;
        if (Array.isArray(targetColliders)) {
          for (let i = 0; i < bound.length; i++) targetColliders.push(bound[i]);
        }
        return bound;
      }

      _setBoxTiltFromWorldDir(b, wx, wz) {
        const loc = worldToLocalXZ(wx, wz, b.yaw);
        if (Math.abs(loc.x) >= Math.abs(loc.z)) {
          // Tipping along local ±X means rotating around local Z axis (sign = -dirX)
          b.localTiltAxis = 'z';
          b.localTiltSign = loc.x >= 0 ? -1 : 1;
          const wDir = localToWorldXZ(loc.x >= 0 ? 1 : -1, 0, b.yaw);
          b.tiltDirX = wDir.x; b.tiltDirZ = wDir.z;
        } else {
          // Tipping along local ±Z means rotating around local X axis (sign = +dirZ)
          b.localTiltAxis = 'x';
          b.localTiltSign = loc.z >= 0 ? 1 : -1;
          const wDir = localToWorldXZ(0, loc.z >= 0 ? 1 : -1, b.yaw);
          b.tiltDirX = wDir.x; b.tiltDirZ = wDir.z;
        }
      }

      _effectiveHalfH(b) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        if (b.rBottom != null && b.rTop != null) {
          // Exact tapered cone / frustum lowest-point clearance using REAL measured base half-width!
          const rBot = b.meta.shape === 'box'
            ? Math.max(b.rBottom, b.localTiltAxis === 'x' ? b.meta.halfZ : b.meta.halfX)
            : Math.max(b.rBottom, b.meta.radius * 0.92);
          const ct = Math.cos(b.tilt);
          const st = Math.abs(Math.sin(b.tilt));
          const dBot = b.meta.halfH * ct + rBot * st;
          const dBotRim = (b.meta.halfH - (b.baseThick || 0)) * ct + rBot * st;
          const dTop = -b.meta.halfH * ct + b.rTop * st;
          return Math.max(0.015, dBot, dBotRim, dTop);
        }
        const c = Math.abs(Math.cos(b.tilt));
        const s = Math.abs(Math.sin(b.tilt));
        if (b.meta.shape === 'box') {
          // Rotating around local X tips ±Z face down (halfZ); rotating around local Z tips ±X face down (halfX)
          const horiz = b.localTiltAxis === 'x' ? b.meta.halfZ : b.meta.halfX;
          return c * b.meta.halfH + s * horiz;
        }
        return c * b.meta.halfH + s * b.meta.radius;
      }

      _effectiveRadiusXZ(b) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        if (b.meta.shape === 'box') {
          const baseR = Math.min(b.meta.halfX, b.meta.halfZ) * 0.55 + Math.max(b.meta.halfX, b.meta.halfZ) * 0.45;
          const s = Math.abs(Math.sin(b.tilt));
          return baseR * (1 - 0.12 * s) + b.meta.halfH * 0.45 * s;
        }
        const s = Math.abs(Math.sin(b.tilt));
        return Math.max(b.meta.radius, b.meta.radius * (1 - 0.15 * s) + b.meta.halfH * 0.55 * s);
      }

      // Exact oriented XZ Minkowski support radius along unit horizontal normal (nx, nz)
      _supportXZ(b, nx, nz) {
        if (b.meta.shape === 'sphere') return b.meta.radius;
        const q = b.pivot.quaternion;
        const x = q.x, y = q.y, z = q.z, w = q.w;
        const axX = 1 - 2 * (y * y + z * z), axZ = 2 * (x * z - w * y);
        const ayX = 2 * (x * y - w * z),     ayZ = 2 * (y * z + w * x);
        const azX = 2 * (x * z + w * y),     azZ = 1 - 2 * (x * x + y * y);
        if (b.meta.shape === 'box') {
          return Math.abs(axX * nx + axZ * nz) * b.meta.halfX
               + Math.abs(ayX * nx + ayZ * nz) * b.meta.halfH
               + Math.abs(azX * nx + azZ * nz) * b.meta.halfZ;
        }
        const uDotN = ayX * nx + ayZ * nz;
        const perp = Math.sqrt(Math.max(0, 1 - uDotN * uDotN));
        return Math.abs(uDotN) * b.meta.halfH + perp * b.meta.radius;
      }

      seatLidOnBin(lid, binBody) {
        if (!lid || !binBody || binBody.tilt >= 0.35) return false;
        if (lid.pivot.parent !== this.itemsGroup) {
          if (lid.pivot.parent) lid.pivot.parent.remove(lid.pivot);
          this.itemsGroup.add(lid.pivot);
        }
        lid.seatedOnBin = binBody;
        lid.inContainer = null;
        lid.caughtInBin = null;
        lid._lidArcAnim = null;
        lid.pos.set(binBody.pos.x, binBody.pos.y + lid.lidSeatOffsetY, binBody.pos.z);
        lid.yaw = binBody.yaw;
        lid.vel.set(0, 0, 0);
        lid.tilt = 0;
        lid.tiltVel = 0;
        lid.rollAng = 0;
        lid.wasThrown = false;
        this._syncTransform(lid);
        if (!this.bodies.includes(lid)) this.bodies.push(lid);
        return true;
      }

      standUpBody(body, targetTilt = 0) {
        if (!body || body.shattered || body.immovable) return false;
        body._standAnim = {
          t: 0,
          dur: 0.42,
          startTilt: body.tilt,
          targetTilt,
          startRoll: body.rollAng,
        };
        body.vel.set(0, 0, 0);
        body.tiltVel = 0;
        body.wasThrown = false;
        return true;
      }

      // Compute container fill fraction (0=empty, 0.5=half, 1=full) & liquid sloshing intensity (peaks at 50%!)
      _getLiquidFillState(b) {
        let fillFrac = 0, isLiquid = false;
        if (Array.isArray(b.massPresets) && b.massPresets.length >= 2) {
          const minM = b.massPresets[0].mass;
          const maxM = b.massPresets[b.massPresets.length - 1].mass;
          if (maxM > minM + 0.1) {
            fillFrac = Math.max(0, Math.min(1, (b.mass - minM) / (maxM - minM)));
          }
          const lbls = b.massPresets.map(p => p.label || '').join('');
          if (/[油酒水液]/.test(lbls)) isLiquid = true;
        }
        const slosh = isLiquid ? Math.sin(fillFrac * Math.PI) : 0; // 0 at empty, 1.0 at half, 0 at full
        return { fillFrac, isLiquid, slosh };
      }

      _isFixedAsset() {
        if (!this.root || !this.root.userData) return false;
        const ud = this.root.userData;
        // Pushable furniture (schoolDesk, kotatsuLow, chairs) keeps traditional free-body collision!
        if (ud.__vehiclePhysics && ud.__vehiclePhysics.isFurniture) return false;
        if (ud.__vehiclePhysics) return false;
        return !!(
          (Array.isArray(ud.fixedSlots) && ud.fixedSlots.length > 0) ||
          (Array.isArray(ud.placementSlots) && ud.placementSlots.length > 0) ||
          (Array.isArray(ud.colliders) && ud.colliders.length > 0)
        );
      }

      _syncShelvedTransform(b) {
        if (!b || !b.shelvedIn) return this._syncTransform(b);
        const sh = b.shelvedIn;
        if (sh.parentNode && sh.localPos && this.root) {
          sh.parentNode.updateMatrixWorld(true);
          this.root.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(this.root.matrixWorld).invert();
          const relM = new T.Matrix4().multiplyMatrices(invR, sh.parentNode.matrixWorld);
          const wp = sh.localPos.clone().applyMatrix4(relM);
          b.pos.copy(wp);
          if (sh.homePos) sh.homePos.copy(wp);
          if (sh.preservePose) {
            this._syncTransform(b);
            const relPos = new T.Vector3();
            const relQuat = new T.Quaternion();
            const relScale = new T.Vector3();
            relM.decompose(relPos, relQuat, relScale);
            b.pivot.quaternion.premultiply(relQuat);
            b.pivot.position.copy(wp);
          } else {
            b.pivot.position.copy(wp);
            const relPos = new T.Vector3();
            const relQuat = new T.Quaternion();
            const relScale = new T.Vector3();
            relM.decompose(relPos, relQuat, relScale);
            if (sh.homeYaw) {
              const qYaw = new T.Quaternion().setFromAxisAngle(this._upAxis, sh.homeYaw);
              relQuat.multiply(qYaw);
            }
            b.pivot.quaternion.copy(relQuat);
          }
          if (sh.isPortableDocked || sh.parentBoxBody) this.setBodyCollidersDisabled(b, true);
          return;
        }
        this._syncTransform(b);
      }

      _detachFromShelfForMotion(b, cooldown = 0.45) {
        if (!b || !b.shelvedIn) return false;
        const sh = b.shelvedIn;
        if (sh.slotRef && sh.slotRef.occupant === b) sh.slotRef.occupant = null;
        this.setBodyCollidersDisabled(b, false);
        if (b.attachment && typeof b.attachment.detach === 'function') b.attachment.detach(b);
        b.shelvedIn = null;
        b._dockRestT = 0;
        b._dockCooldown = Math.max(b._dockCooldown || 0, cooldown);
        return true;
      }

      _tryAutoDockOnFixedAsset(b, dt) {
        if (b && b._dockCooldown > 0) {
          b._dockCooldown = Math.max(0, b._dockCooldown - dt);
          b._dockRestT = 0;
          return false;
        }
        if (!this._isFixedAsset() || !b || b.shattered || b.shelvedIn || b.inContainer || b.immovable || b.seatedOnBin || b.mountedOn || b.container || !b.canPickup) return false;
        const sup = b._lastSupport;
        if (!sup || !b.onSurface) { b._dockRestT = 0; return false; }
        const effH = this._effectiveHalfH(b);
        const bottomGap = Math.abs((b.pos.y - effH) - sup.maxY);
        if (bottomGap > 0.045) { b._dockRestT = 0; return false; }
        const isMovingSubpart = !!(sup.parentNode && sup.parentNode !== this.root);
        const rXZCheck = this._effectiveRadiusXZ(b);
        const edgeGuardX = isMovingSubpart ? 0.002 : Math.min(rXZCheck * 0.45, 0.025);
        const edgeGuardZ = isMovingSubpart ? 0.002 : Math.min(rXZCheck * 0.45, 0.025);
        if (b.pos.x < sup.minX + edgeGuardX || b.pos.x > sup.maxX - edgeGuardX ||
            b.pos.z < sup.minZ + edgeGuardZ || b.pos.z > sup.maxZ - edgeGuardZ) {
          // Center of mass is at or past the table/shelf edge -> NEVER clamp/teleport back; let it fall off!
          b._dockRestT = 0;
          return false;
        }

        const spdXZ = Math.hypot(b.vel.x, b.vel.z);
        const spdY = Math.abs(b.vel.y);
        if (spdXZ < 0.18 && spdY < 0.18) {
          b._dockRestT = (b._dockRestT || 0) + dt;
        } else {
          b._dockRestT = 0;
          return false;
        }

        const maxTilt = b.maxTipTilt || (Math.PI * 0.5);
        const isUpright = b.tilt < 0.18;
        const isTipped = b.tilt > maxTilt - 0.28;
        if (!(b._dockRestT >= 0.14 && (isUpright || isTipped)) && b._dockRestT < 0.36) return false;

        // Snap cleanly to upright OR resting tipped-over pose (both supported!)
        if (b.meta.shape !== 'sphere' && !b.flatBody) {
          if (b.tilt < maxTilt * 0.42) b.tilt = 0;
          else b.tilt = maxTilt;
        } else if (b.flatBody) {
          b.tilt = 0;
        }
        b.vel.set(0, 0, 0);
        b.tiltVel = 0;
        b.wasThrown = false;
        b.onSurface = true;

        // 1) Unified SurfaceOccupancySolver anti-overlap & full-capacity rejection (0 clipping, 0 suction when full!)
        const _K = window.HKPhysicsKernel;
        const _solver = _K && _K.SurfaceOccupancySolver;
        const _HKP = window.HKProps;
        let _solvedByUnified = false;
        if (_solver && _HKP && typeof _HKP.findSurfaceRegion === 'function' && this.root) {
          this.root.updateMatrixWorld(true);
          const _worldPos = b.pos.clone().applyMatrix4(this.root.matrixWorld);
          const _reg = _HKP.findSurfaceRegion(this.root, _worldPos, sup.parentNode || this.root);
          if (_reg) {
            const _regNode = _reg.parentNode || this.root;
            _regNode.updateMatrixWorld(true);
            const _invNode = new T.Matrix4().copy(_regNode.matrixWorld).invert();
            const _aimLocal = _worldPos.clone().applyMatrix4(_invNode);
            const _dims = _HKP.getBodyFootprintDims(b);
            const _occ = _HKP.collectRegionOccupants(this, _reg, b, this.root);
            const _sol = _solver.solvePlacement(
              _reg,
              { w: _dims.w, d: _dims.d, h: _dims.h, preferYaw: b.yaw || 0 },
              { x: _aimLocal.x, z: _aimLocal.z },
              _occ,
              { allowContinuousYaw: !_reg.isEnclosed }
            );
            if (!_sol.ok) {
              // Full capacity or oversized: refuse auto-dock & bounce outward purely via physics (User A3)
              b._dockRestT = 0;
              b._dockCooldown = 0.65;
              b.onSurface = false;
              b._lastSupport = null;
              const _cx = (_reg.minX + _reg.maxX) * 0.5;
              const _cz = (_reg.minZ + _reg.maxZ) * 0.5;
              const _odx = _aimLocal.x - _cx;
              const _odz = _aimLocal.z - _cz;
              const _olen = Math.hypot(_odx, _odz) || 1;
              b.vel.x = (_odx / _olen) * 0.55;
              b.vel.y = Math.max(b.vel.y, 0.35);
              b.vel.z = (_odz / _olen) * 0.55 + (_reg.isEnclosed ? 0.35 : 0);
              return false;
            }
            const _wSolved = new T.Vector3(_sol.x, _reg.surfaceY + this._effectiveHalfH(b), _sol.z).applyMatrix4(_regNode.matrixWorld);
            const _invRoot = new T.Matrix4().copy(this.root.matrixWorld).invert();
            b.pos.copy(_wSolved.applyMatrix4(_invRoot));
            b.yaw = _sol.yaw;
            _solvedByUnified = true;
          }
        }
        if (!_solvedByUnified) {
          const ha = this._effectiveHalfH(b);
          const rXZ = this._effectiveRadiusXZ(b);
          const margin = 0.008;
          const padX = Math.min(rXZ + 0.004, Math.max(0.01, (sup.maxX - sup.minX) * 0.45));
          const padZ = Math.min(rXZ + 0.004, Math.max(0.01, (sup.maxZ - sup.minZ) * 0.45));
          const clampBounds = () => {
            if (!isMovingSubpart) return;
            if (sup.maxX - sup.minX > padX * 2) {
              b.pos.x = Math.max(sup.minX + padX, Math.min(sup.maxX - padX, b.pos.x));
            }
            if (sup.maxZ - sup.minZ > padZ * 2) {
              b.pos.z = Math.max(sup.minZ + padZ, Math.min(sup.maxZ - padZ, b.pos.z));
            }
          };
          clampBounds();
          let stillOverlapping = false;
          for (let iter = 0; iter < 16; iter++) {
            let moved = false;
            for (let j = 0; j < this.bodies.length; j++) {
              const o = this.bodies[j];
              if (!o || o === b || o.shattered || !o.shelvedIn) continue;
              const ho = this._effectiveHalfH(o);
              if (Math.abs(o.pos.y - b.pos.y) > (ha + ho + 0.03)) continue;
              const dx = b.pos.x - o.pos.x;
              const dz = b.pos.z - o.pos.z;
              const dist = Math.hypot(dx, dz);
              let nx = dist > 1e-5 ? dx / dist : Math.cos(iter * 1.1 + j);
              let nz = dist > 1e-5 ? dz / dist : Math.sin(iter * 1.1 + j);
              const minD = this._supportXZ(b, nx, nz) + this._supportXZ(o, nx, nz) + margin;
              if (dist < minD) {
                const push = (minD - dist) + 0.001;
                b.pos.x += nx * push;
                b.pos.z += nz * push;
                moved = true;
              }
            }
            clampBounds();
            if (!moved) break;
            if (iter === 15) stillOverlapping = true;
          }
          if (stillOverlapping || (!isMovingSubpart && (b.pos.x < sup.minX + edgeGuardX || b.pos.x > sup.maxX - edgeGuardX ||
              b.pos.z < sup.minZ + edgeGuardZ || b.pos.z > sup.maxZ - edgeGuardZ))) {
            b._dockRestT = 0;
            b._dockCooldown = 0.65;
            b.onSurface = false;
            b._lastSupport = null;
            return false;
          }
        }

        // 2) Exact pose-preserving Box3 grounding: minY === supportTopY (0mm floating/sinking whether upright OR tipped!)
        b.pos.y = sup.maxY + this._effectiveHalfH(b);
        this._syncTransform(b);
        if (b.pivot && this.root) {
          this.root.updateMatrixWorld(true);
          b.pivot.updateMatrixWorld(true);
          const invR = new T.Matrix4().copy(this.root.matrixWorld).invert();
          const bb = new T.Box3().setFromObject(b.pivot);
          if (!bb.isEmpty()) {
            const rootMinY = bb.min.clone().applyMatrix4(invR).y;
            const deltaY = sup.maxY - rootMinY;
            if (Math.abs(deltaY) < 0.25) {
              b.pos.y += deltaY;
              this._syncTransform(b);
            }
          }
        }

        // 3) Compute parentNode-local coordinates so moving drawers carry the docked item rigidly!
        let localPos = b.pos.clone();
        if (sup.parentNode && this.root) {
          sup.parentNode.updateMatrixWorld(true);
          this.root.updateMatrixWorld(true);
          const worldPt = b.pos.clone().applyMatrix4(this.root.matrixWorld);
          const invP = new T.Matrix4().copy(sup.parentNode.matrixWorld).invert();
          localPos = worldPt.applyMatrix4(invP);
        }

        b.shelvedIn = {
          isAutoDocked: true,
          preservePose: true,
          parentNode: sup.parentNode || null,
          localPos,
          homePos: b.pos.clone(),
          homeYaw: b.yaw,
          containerLabel: sup.label || '固定容器',
          requireDoorOpen: sup.openFn || (() => true),
        };
        this._syncShelvedTransform(b);
        if (this.onEventToast) {
          const poseTxt = b.tilt > 0.35 ? '倾倒固定' : '正常固定';
          this.onEventToast(`📌 「${b.label}」已${poseTxt}在${sup.label || '固定台面'}`, 1400);
        }
        return true;
      }

      _syncTransform(b) {
        b.pivot.position.copy(b.pos);
        if (b.meta.shape === 'sphere') {
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw);
          // Right-hand rule: rolling toward (tiltDirX, 0, tiltDirZ) rotates around (tiltDirZ, 0, -tiltDirX)
          this._axisTmp.set(b.tiltDirZ, 0, -b.tiltDirX);
          if (this._axisTmp.lengthSq() < 1e-6) this._axisTmp.set(1, 0, 0);
          else this._axisTmp.normalize();
          this._qRoll.setFromAxisAngle(this._axisTmp, b.rollAng);
          b.pivot.quaternion.multiplyQuaternions(this._qRoll, this._qYaw);
        } else if (b.meta.shape === 'box') {
          // STRICTLY NON-ROLLING BOX KINEMATICS: qYaw * qLocalCardinalTilt
          b.rollAng = 0;
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw);
          if (b.localTiltAxis === 'x') this._axisTmp.set(1, 0, 0);
          else this._axisTmp.set(0, 0, 1);
          this._qTilt.setFromAxisAngle(this._axisTmp, b.tilt * (b.localTiltSign || 1));
          b.pivot.quaternion.multiplyQuaternions(this._qYaw, this._qTilt);
        } else {
          // Cylinder: right-hand rule axis = (0,1,0) x (tiltDirX, 0, tiltDirZ) = (tiltDirZ, 0, -tiltDirX)
          // Guarantees +tilt leans the top (+Y) strictly TOWARD (tiltDirX, tiltDirZ) (AWAY from player!)
          // And qYaw(yaw + rollAng) applied BEFORE qTilt gives exact no-slip rolling around the cylinder's lying axis!
          this._axisTmp.set(b.tiltDirZ, 0, -b.tiltDirX);
          if (this._axisTmp.lengthSq() < 1e-6) this._axisTmp.set(1, 0, 0);
          else this._axisTmp.normalize();
          this._qTilt.setFromAxisAngle(this._axisTmp, b.tilt);
          this._qYaw.setFromAxisAngle(this._upAxis, b.yaw + (b.tilt > 0.9 ? b.rollAng : 0));
          b.pivot.quaternion.multiplyQuaternions(this._qTilt, this._qYaw);
        }
      }

      getEffectiveMass(body) {
        if (!body) return 1.0;
        let total = Math.max(0.05, body.mass || 1.0);
        if (body.container) {
          for (let i = 0; i < this.bodies.length; i++) {
            const ch = this.bodies[i];
            if (ch && !ch.shattered && ch.inContainer === body) {
              total += Math.max(0.02, ch.mass || 0.25);
            }
          }
        }
        return total;
      }

      pushBody(body, dirX, dirZ, strength = 1.15) {
        if (!body) return;
        if (body.immovable) {
          this.fx.spawn('dust', body.pos, 0xede5d2, 3);
          if (this.onEventToast) this.onEventToast(body.immovableMsg || `🧱 「${body.label}」已重型锚定在地面，推不动！`);
          return;
        }
        if (body.seatedOnBin) {
          return this.pushBody(body.seatedOnBin, dirX, dirZ, strength);
        }
        if (body.shelvedIn) {
          if (body.shelvedIn.requireDoorOpen && !body.shelvedIn.requireDoorOpen()) return;
          if (body.shelvedIn.isPortableDocked) return;
          this._detachFromShelfForMotion(body, 0.45);
        }
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len, nz = dirZ / len;
        // True physical momentum scaling: J / m so 0.18kg paper, 1.4kg cone, 16kg empty drum, 200kg full drum feel unmistakably distinct!
        const J = strength * 2.4;
        const effMass = Math.max(0.45, this.getEffectiveMass(body));
        if (body.meta.shape === 'cylinder' && body.tilt >= 0.95 && body.rollable) {
          // True anisotropic impulse on lying cylinder + real mass & liquid fill state scaling!
          const axLen = Math.hypot(body.tiltDirX, body.tiltDirZ) || 1;
          const ux = body.tiltDirX / axLen, uz = body.tiltDirZ / axLen;
          const rx = -uz, rz = ux;
          const cPar = nx * ux + nz * uz;
          const cPerp = nx * rx + nz * rz;
          const lf = this._getLiquidFillState(body);
          // Empty rolls briskly; half-full is sluggish + excites slosh; full is very heavy & slow to start
          const massRollFactor = 1 / (1 + body.mass * 0.028);
          const sloshLag = 1.0 - lf.slosh * 0.22;
          const maxRollSpd = Math.max(0.28, 1.85 * massRollFactor * sloshLag);
          const rollGain = Math.min(maxRollSpd, (J * Math.abs(cPerp) / Math.pow(effMass, 0.72)) * 1.45 * sloshLag);
          // End-on axial push: empty 18kg barrel CAN slide ~0.35m/s, half/full 55-200kg barely budges!
          const axGain = body.mass >= 50 ? 0 : Math.min(0.55, (J * Math.abs(cPar) / Math.pow(effMass, 0.62)) * 0.78);
          body.vel.x += Math.sign(cPar) * axGain * ux + Math.sign(cPerp) * rollGain * rx;
          body.vel.z += Math.sign(cPar) * axGain * uz + Math.sign(cPerp) * rollGain * rz;
          if (lf.slosh > 0.2 && Math.abs(cPerp) > 0.2) {
            body._sloshAmp = Math.min(0.42, (body._sloshAmp || 0) + 0.24 * lf.slosh);
            body._sloshSign = Math.sign(cPerp);
            body._sloshPhase = 0;
          }
          // Standing wheel/tire pushed sideways against its flat face: tip it over AWAY from player!
          if (body.isWheel && Math.abs(cPar) > 0.35) {
            if (cPar > 0 && body.tilt > 1.45) {
              body.tiltDirX = -ux;
              body.tiltDirZ = -uz;
              body.rollAng = -body.rollAng;
            }
            const wheelTipImp = Math.min(4.2, (J * Math.abs(cPar) / Math.pow(effMass, 0.52)) * 2.85);
            body.tiltVel -= wheelTipImp;
          }
        } else {
          const muRef = Math.max(0.45, body.muSlide || 0.55);
          const muComp = Math.sqrt(muRef / 0.55);
          const maxSpd = body.isWheel
            ? (body.mass >= 20 ? 1.15 : 1.85)
            : (effMass >= 80 ? 0.58 : (effMass >= 25 ? 1.35 : (effMass >= 8 ? 1.95 : 2.15)));
          const spdAdd = body.isWheel
            ? Math.min(maxSpd, (J / Math.pow(effMass, 0.52)) * 1.48)
            : Math.min(maxSpd, (J / Math.pow(effMass, 0.56)) * 1.32 * muComp);
          body.vel.x += nx * spdAdd;
          body.vel.z += nz * spdAdd;
        }
        if (body.mass < 1.0 && !body.flatBody) {
          body.vel.y += 0.07 * Math.min(1.0, strength * 0.25) * Math.min(1.0, 0.5 / Math.max(0.25, body.mass));
        }
        if (body.meta.shape !== 'sphere' && !body.flatBody && !body.isWheel) {
          // Anti-Snap Orientation Lock: only set tilt direction when nearly upright (tilt < 0.12),
          // while allowing rapid multi-[Q] pumping up to critTilt (~0.65 rad) so heavy objects rock & topple!
          if (body.tilt < 0.65) {
            if (body.tilt < 0.12) {
              if (body.meta.shape === 'box') {
                this._setBoxTiltFromWorldDir(body, nx, nz);
              } else {
                body.tiltDirX = nx;
                body.tiltDirZ = nz;
              }
            }
            // Unified gravity & total-mass (container + live contents) tipping impulse
            const cargoM = Math.max(0, effMass - (body.mass || 0));
            const baseHalfSpanP = body.meta.shape === 'box'
              ? Math.min(body.meta.halfX, body.meta.halfZ) * 0.85
              : body.meta.radius * 0.85;
            const critTiltP = Math.min(0.62, Math.atan2(baseHalfSpanP, Math.max(0.04, body.meta.halfH)));
            if (effMass >= 35) {
              // Heavy 35-200kg bodies: 1x [Q] rocks sharply & snaps back under real gravity;
              // 2-5x rapid [Q] shoves pump cumulative rock over critTilt and topple it!
              const heavyPump = effMass >= 140 ? 1.25 : (effMass >= 80 ? 1.55 : 1.85);
              if (body.tiltVel < 0) body.tiltVel = Math.max(0, body.tilt * 1.8);
              body.tiltVel = Math.min(4.8, body.tiltVel + heavyPump);
              if (body.tilt < 0.05) body.tilt = 0.05;
              if (body.tilt < critTiltP * 0.85 && this.onEventToast) {
                const cargoStr = cargoM > 0.05 ? `（含内装 ${cargoM.toFixed(1)}kg）` : '';
                this.onEventToast(`⚖️ 「${body.label}」总重 ${effMass.toFixed(1)}kg${cargoStr}，重力稳住未倒 — 连续按 [Q] 蓄力推倒！`);
              }
            } else if (effMass >= 14) {
              // 14-34kg loaded crates / bins / empty steel drums: scales smoothly with total gravity weight (1-2x [Q])
              const tipScale = strength >= 1.8 ? 1.0 : 0.55;
              const massAtten = Math.sqrt(14.0 / effMass);
              const rawTorque = (2.25 + strength * 1.15) * tipScale * massAtten;
              if (body.tiltVel < 0) body.tiltVel = Math.max(0, body.tilt * 1.4);
              body.tiltVel = Math.min(4.8, body.tiltVel + rawTorque);
              if (body.tilt < 0.05 && rawTorque > 1.1) body.tilt = 0.05;
              if (effMass >= 18 && body.tilt < critTiltP * 0.85 && body.tiltVel < 3.1 && this.onEventToast) {
                const cargoStr = cargoM > 0.05 ? `（含内装 ${cargoM.toFixed(1)}kg）` : '';
                this.onEventToast(`⚖️ 「${body.label}」总重 ${effMass.toFixed(1)}kg${cargoStr} — 连续按 [Q] 推倒！`);
              }
            } else {
              // <14kg light crates / bins / cones / buckets: crisp 1x [Q] tip AWAY from player
              const invRotM = 1 / Math.max(0.75, Math.pow(effMass, 0.28));
              const rawTorque = (2.6 + strength * 1.75) * invRotM;
              if (body.tiltVel < 0) body.tiltVel = 0;
              body.tiltVel = Math.min(5.6, body.tiltVel + rawTorque);
              if (body.tilt < 0.06 && rawTorque > 1.0) body.tilt = 0.06;
            }
          }
        }
        this.fx.spawn('dust', body.pos, 0xede5d2, 5);
      }

      // ---- Cached procedural organic cel-shaded splash CanvasTexture ----
      _getSplashTexture(colorHex) {
        if (!this._splashTexCache) this._splashTexCache = new Map();
        const key = Number(colorHex) || 0xffffff;
        if (this._splashTexCache.has(key)) return this._splashTexCache.get(key);

        const c = document.createElement('canvas');
        c.width = 256; c.height = 256;
        const ctx = c.getContext('2d');
        const col = new T.Color(key);
        const r = Math.round(col.r * 255), g = Math.round(col.g * 255), b = Math.round(col.b * 255);
        const dr = Math.max(0, Math.round(r * 0.68)), dg = Math.max(0, Math.round(g * 0.68)), db = Math.max(0, Math.round(b * 0.68));
        const lr = Math.min(255, Math.round(r + (255 - r) * 0.55)), lg = Math.min(255, Math.round(g + (255 - g) * 0.55)), lb = Math.min(255, Math.round(b + (255 - b) * 0.55));

        ctx.clearRect(0, 0, 256, 256);
        const cx = 128, cy = 128;
        // Build smooth multi-lobed organic splash path
        const pts = [];
        const N = 48;
        for (let i = 0; i < N; i++) {
          const a = (i / N) * Math.PI * 2;
          const wave = 1.0
            + 0.16 * Math.sin(a * 3 + 0.4)
            + 0.12 * Math.cos(a * 5 - 0.8)
            + 0.08 * Math.sin(a * 7 + 1.5);
          const rad = 76 * wave;
          pts.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad]);
        }
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 0; i < N; i++) {
          const p1 = pts[i];
          const p2 = pts[(i + 1) % N];
          const mx = (p1[0] + p2[0]) * 0.5;
          const my = (p1[1] + p2[1]) * 0.5;
          ctx.quadraticCurveTo(p1[0], p1[1], mx, my);
        }
        ctx.closePath();
        ctx.fillStyle = `rgba(${r},${g},${b},0.90)`;
        ctx.fill();
        ctx.lineWidth = 3.5;
        ctx.strokeStyle = `rgba(${dr},${dg},${db},0.65)`;
        ctx.stroke();

        // Satellite droplets strictly inside canvas radius
        const drops = [
          [0.3, 102, 9], [1.25, 106, 7], [2.15, 98, 10],
          [3.1, 105, 6], [4.05, 100, 8], [5.15, 104, 7]
        ];
        for (const [ang, dist, drad] of drops) {
          ctx.beginPath();
          ctx.ellipse(cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, drad * 1.2, drad * 0.85, ang, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(${r},${g},${b},0.85)`;
          ctx.fill();
        }

        // Glossy cel-shaded specular highlight crescent
        ctx.beginPath();
        ctx.ellipse(cx - 22, cy - 20, 26, 11, -0.55, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(${lr},${lg},${lb},0.58)`;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(cx - 38, cy - 8, 8, 4.5, -0.4, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(255,255,255,0.52)`;
        ctx.fill();

        const tex = new T.CanvasTexture(c);
        tex.colorSpace = T.SRGBColorSpace;
        this._splashTexCache.set(key, tex);
        return tex;
      }

      // ---- Spawn organic puddle STRICTLY clamped inside table bounds (never floats off edge!) ----
      _spawnOrganicPuddle(cx, cz, surfY, baseR, colorHex, opacity = 0.90) {
        const s = this.spec;
        let px = cx, pz = cz, r = baseR;
        let edgeDrip = null;

        if (surfY > 0.1) {
          const margin = 0.018;
          const availX = Math.max(0.06, (s.maxX - s.minX) * 0.5 - margin);
          const availZ = Math.max(0.06, (s.maxZ - s.minZ) * 0.5 - margin);
          r = Math.min(baseR, availX * 0.85, availZ * 0.85);
          const clampedX = Math.max(s.minX + r + margin, Math.min(s.maxX - r - margin, cx));
          const clampedZ = Math.max(s.minZ + r + margin, Math.min(s.maxZ - r - margin, cz));
          if (Math.hypot(clampedX - cx, clampedZ - cz) > 0.025) {
            // Near table edge -> also drip a smaller puddle onto the floor right outside that edge!
            const dripX = cx < s.minX + r ? s.minX - 0.08 : (cx > s.maxX - r ? s.maxX + 0.08 : cx);
            const dripZ = cz < s.minZ + r ? s.minZ - 0.08 : (cz > s.maxZ - r ? s.maxZ + 0.08 : cz);
            edgeDrip = { x: dripX, z: dripZ, r: Math.max(0.07, baseR * 0.58) };
          }
          px = clampedX;
          pz = clampedZ;
        } else {
          // Clamp inside studio plinth
          const maxR = 2.12 - r;
          const d = Math.hypot(px, pz);
          if (d > maxR && d > 1e-4) { px *= maxR / d; pz *= maxR / d; }
        }

        const tex = this._getSplashTexture(colorHex);
        const mat = new T.MeshBasicMaterial({
          map: tex,
          transparent: true,
          opacity,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
        });
        const plane = new T.Mesh(new T.PlaneGeometry(r * 2.15, r * 2.15), mat);
        plane.rotation.x = -Math.PI * 0.5;
        plane.rotation.z = Math.random() * Math.PI * 2;
        plane.position.set(px, surfY + 0.003 + Math.random() * 0.0015, pz);
        plane.scale.setScalar(0.18);
        this.debrisGroup.add(plane);
        this.animFX = this.animFX || [];
        this.animFX.push({ kind: 'puddle', mesh: plane, t: 0, dur: 0.18 });

        if (edgeDrip) {
          this._spawnOrganicPuddle(edgeDrip.x, edgeDrip.z, 0, edgeDrip.r, colorHex, opacity * 0.85);
        }
        return { x: px, z: pz, r };
      }

      // ---- Brief anime starburst flash ring on shatter impact ----
      _spawnImpactFlash(cx, y, cz, colorHex = 0xffffff, maxScale = 1.65) {
        const ring = new T.Mesh(
          new T.RingGeometry(0.035, 0.085, 8),
          new T.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 0.92, side: T.DoubleSide, depthWrite: false })
        );
        ring.rotation.x = -Math.PI * 0.5;
        ring.position.set(cx, y + 0.025, cz);
        ring.scale.setScalar(0.25);
        this.debrisGroup.add(ring);
        this.animFX = this.animFX || [];
        this.animFX.push({ kind: 'flash', mesh: ring, t: 0, dur: 0.16, maxScale });
      }

      // ---- Sculpted 3D Watermelon Wedge (curved green rind + white pith + ruby flesh + black seeds!) ----
      _buildWatermelonWedge(radius = 0.095, thickness = 0.042) {
        const g = new T.Group();
        const arc = 0.95 + Math.random() * 0.25; // ~55-70 deg sector
        const extrudeOpts = { depth: thickness, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.0025, bevelSegments: 1, curveSegments: 8 };

        // 1) Outer dark-green rind crescent
        const rindShape = new T.Shape();
        rindShape.absarc(0, 0, radius, -arc * 0.5, arc * 0.5, false);
        rindShape.absarc(0, 0, radius * 0.86, arc * 0.5, -arc * 0.5, true);
        const rindGeo = new T.ExtrudeGeometry(rindShape, extrudeOpts);
        rindGeo.translate(0, 0, -thickness * 0.5);
        g.add(new T.Mesh(rindGeo, new T.MeshToonMaterial({ color: 0x255e2d })));

        // 2) Thin pale-white inner pith
        const pithShape = new T.Shape();
        pithShape.absarc(0, 0, radius * 0.865, -arc * 0.49, arc * 0.49, false);
        pithShape.absarc(0, 0, radius * 0.78, arc * 0.49, -arc * 0.49, true);
        const pithGeo = new T.ExtrudeGeometry(pithShape, { depth: thickness * 0.96, bevelEnabled: false, curveSegments: 8 });
        pithGeo.translate(0, 0, -thickness * 0.48);
        g.add(new T.Mesh(pithGeo, new T.MeshToonMaterial({ color: 0xdff0c9 })));

        // 3) Vibrant ruby-red juicy flesh sector
        const fleshShape = new T.Shape();
        fleshShape.moveTo(0, 0);
        fleshShape.absarc(0, 0, radius * 0.79, -arc * 0.48, arc * 0.48, false);
        fleshShape.lineTo(0, 0);
        const fleshGeo = new T.ExtrudeGeometry(fleshShape, { depth: thickness * 0.94, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 8 });
        fleshGeo.translate(0, 0, -thickness * 0.47);
        g.add(new T.Mesh(fleshGeo, new T.MeshToonMaterial({ color: 0xe8384a })));

        // 4) Glossy black teardrop seeds on both flat faces
        const seedMat = new T.MeshToonMaterial({ color: 0x1c1816 });
        const seedGeo = new T.SphereGeometry(0.0045, 5, 4);
        seedGeo.scale(1.4, 0.8, 0.5);
        for (let side of [-1, 1]) {
          for (let sIdx = 0; sIdx < 3; sIdx++) {
            const sa = (sIdx - 1) * arc * 0.24;
            const sr = radius * (0.46 + (sIdx % 2) * 0.14);
            const seed = new T.Mesh(seedGeo, seedMat);
            seed.position.set(Math.cos(sa) * sr, Math.sin(sa) * sr, side * (thickness * 0.49));
            seed.rotation.z = sa;
            g.add(seed);
          }
        }
        // Center pivot around wedge centroid
        g.children.forEach((ch) => { ch.position.x -= radius * 0.48; });
        return g;
      }

      // ---- Sculpted 3D Curved Fruit Wedge (apple / mikan) ----
      _buildFruitWedge(radius, skinHex, fleshHex) {
        const g = new T.Group();
        const arc = 1.15;
        const thick = radius * 0.65;
        const skinShape = new T.Shape();
        skinShape.absarc(0, 0, radius, -arc * 0.5, arc * 0.5, false);
        skinShape.absarc(0, 0, radius * 0.84, arc * 0.5, -arc * 0.5, true);
        const skinGeo = new T.ExtrudeGeometry(skinShape, { depth: thick, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.0015, bevelSegments: 1, curveSegments: 7 });
        skinGeo.translate(0, 0, -thick * 0.5);
        g.add(new T.Mesh(skinGeo, new T.MeshToonMaterial({ color: skinHex })));

        const fleshShape = new T.Shape();
        fleshShape.moveTo(0, 0);
        fleshShape.absarc(0, 0, radius * 0.85, -arc * 0.48, arc * 0.48, false);
        fleshShape.lineTo(0, 0);
        const fleshGeo = new T.ExtrudeGeometry(fleshShape, { depth: thick * 0.92, bevelEnabled: false, curveSegments: 7 });
        fleshGeo.translate(0, 0, -thick * 0.46);
        g.add(new T.Mesh(fleshGeo, new T.MeshToonMaterial({ color: fleshHex })));
        g.children.forEach((ch) => { ch.position.x -= radius * 0.45; });
        return g;
      }

      // ---- Sculpted Angular Glass Shard ----
      _buildGlassShard(glassHex, scale = 1.0) {
        const sh = new T.Shape();
        const w = (0.024 + Math.random() * 0.028) * scale;
        const h = (0.030 + Math.random() * 0.036) * scale;
        sh.moveTo(-w * 0.5, -h * 0.4);
        sh.lineTo(w * 0.55, -h * 0.25);
        sh.lineTo(w * 0.15, h * 0.6);
        if (Math.random() > 0.4) sh.lineTo(-w * 0.42, h * 0.25);
        sh.closePath();
        const geo = new T.ExtrudeGeometry(sh, { depth: 0.0038, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1 });
        geo.translate(0, 0, -0.0019);
        const mat = new T.MeshToonMaterial({
          color: glassHex,
          transparent: true,
          opacity: 0.82,
          side: T.DoubleSide,
        });
        return new T.Mesh(geo, mat);
      }

      // ---- Sculpted Curved Porcelain Plate Shard ----
      _buildPorcelainShard() {
        const g = new T.Group();
        const arc = 0.65 + Math.random() * 0.45;
        const rOut = 0.055 + Math.random() * 0.022;
        const rIn = rOut * (0.35 + Math.random() * 0.30);
        const sh = new T.Shape();
        sh.absarc(0, 0, rOut, -arc * 0.5, arc * 0.5, false);
        sh.absarc(0, 0, rIn, arc * 0.5, -arc * 0.5, true);
        const geo = new T.ExtrudeGeometry(sh, { depth: 0.0055, bevelEnabled: true, bevelThickness: 0.001, bevelSize: 0.001, bevelSegments: 1, curveSegments: 6 });
        geo.rotateX(-Math.PI * 0.5);
        geo.translate(-(rOut + rIn) * 0.45, 0, 0);
        g.add(new T.Mesh(geo, new T.MeshToonMaterial({ color: 0xf7f3ea })));
        return g;
      }

      // ---- Push/kick a shattered debris chunk (e.g. Q key or player foot) ----
      pushDebris(d, dirX, dirZ, strength = 1.4) {
        if (!d) return;
        const len = Math.hypot(dirX, dirZ) || 1;
        const nx = dirX / len, nz = dirZ / len;
        const invM = 1 / Math.max(0.32, Math.sqrt(d.mass || 0.25));
        const sp = Math.min(2.4, strength * invM);
        d.vx += nx * sp;
        d.vz += nz * sp;
        d.vy = Math.max(d.vy, 0.35 + Math.random() * 0.35);
        d.rx = (Math.random() - 0.5) * 11;
        d.ry = (Math.random() - 0.5) * 9;
        d.rz = (Math.random() - 0.5) * 11;
        d.settled = false;
      }

      // ---- Shatter / Splat fragile items on discard/throw/drop impact ----
      shatterBody(body, surfY) {
        if (!body || body.shattered) return;
        const kind = body.fragileKind === 'glass' ? 'glass_bottle' : body.fragileKind;
        const validKinds = ['glass_bottle', 'fruit', 'terracotta_pot', 'empty_plate', 'plate_cake', 'ice_cream'];
        if (!validKinds.includes(kind)) return; // NEVER silently delete a body if fragileKind is unrecognized!
        body.shattered = true;

        const idx = this.bodies.indexOf(body);
        if (idx >= 0) this.bodies.splice(idx, 1);
        if (this.root.userData && Array.isArray(this.root.userData.colliders)) {
          const refsToRm = Array.isArray(body._colliderRefs) ? body._colliderRefs : (body._colliderRef ? [body._colliderRef] : []);
          for (const cr of refsToRm) {
            const ci = this.root.userData.colliders.indexOf(cr);
            if (ci >= 0) this.root.userData.colliders.splice(ci, 1);
          }
        }
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);

        const cx = body.pos.x, cz = body.pos.z;
        const y0 = surfY + 0.004;
        const s = this.spec;

        // Clamp mound center strictly inside tabletop if on table
        const clampOnSurf = (x, z, r) => {
          if (surfY > 0.1) {
            return {
              x: Math.max(s.minX + r + 0.02, Math.min(s.maxX - r - 0.02, x)),
              z: Math.max(s.minZ + r + 0.02, Math.min(s.maxZ - r - 0.02, z)),
            };
          }
          return { x, z };
        };

        // Helper to spawn a REAL physics-colliding debris piece
        const addPiece = (mesh, px, py, pz, vx, vy, vz, radius, halfH, mass = 0.18, label = '碎片') => {
          mesh.position.set(px, py, pz);
          mesh.rotation.set(Math.random() * 3, Math.random() * 6, Math.random() * 3);
          mesh.traverse((o) => {
            if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; }
          });
          this.debrisGroup.add(mesh);
          const d = {
            mesh,
            vx, vy, vz,
            rx: (Math.random() - 0.5) * 12,
            ry: (Math.random() - 0.5) * 10,
            rz: (Math.random() - 0.5) * 12,
            radius,
            halfH,
            mass,
            restitution: kind === 'glass_bottle' ? 0.28 : 0.20,
            settled: false,
            label,
            kickable: true,
          };
          mesh.traverse((o) => { o.userData.physDebris = d; });
          mesh.userData.physDebris = d;
          this.debris.push(d);
          return d;
        };

        // 1) GLASS BOTTLE SHATTER (sakeBottle / ramuneBottle / milkBottle — full OR empty!)
        if (kind === 'glass_bottle') {
          let glassHex = body.glassColor || 0x8fdcf5;
          if (!body.glassColor) {
            body.mesh.traverse((o) => {
              if (o.isMesh && o.material && o.material.color && (o.name || '').toLowerCase().includes('glass')) {
                glassHex = o.material.color.getHex();
              }
            });
          }
          this._spawnImpactFlash(cx, y0, cz, 0xffffff, 1.85);

          // Liquid splash ONLY if bottle was NOT already drunk empty!
          if (!body.isEmptyBottle) {
            const liqCol = body.splatColor || body.fxColor || 0xdff4ff;
            this._spawnOrganicPuddle(cx, cz, surfY, 0.18, liqCol, 0.80);
            this.fx.spawn('fizz', new T.Vector3(cx, y0 + 0.06, cz), liqCol, 16);
          }

          // 9 angular cel-shaded glass shards with real collision & crisp bounce
          for (let i = 0; i < 9; i++) {
            const a = (i / 9) * Math.PI * 2 + (Math.random() - 0.5) * 0.45;
            const shard = this._buildGlassShard(glassHex, 0.85 + Math.random() * 0.45);
            const sp = 0.65 + Math.random() * 1.10;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.03, y0 + 0.04 + Math.random() * 0.05, cz + Math.sin(a) * 0.03,
              Math.cos(a) * sp, 0.75 + Math.random() * 1.05, Math.sin(a) * sp,
              0.026, 0.008, 0.08, `${body.origLabel}玻璃碎片`
            );
          }

          // Broken bottle base ring
          const baseRing = new T.Mesh(
            new T.CylinderGeometry(0.030, 0.032, 0.032, 10, 1, false),
            new T.MeshToonMaterial({ color: glassHex, transparent: true, opacity: 0.84 })
          );
          const ba = Math.random() * Math.PI * 2;
          addPiece(baseRing, cx, y0 + 0.03, cz, Math.cos(ba) * 0.45, 0.55, Math.sin(ba) * 0.45, 0.034, 0.017, 0.16, `${body.origLabel}碎瓶底`);

          // Broken bottle neck collar
          const neck = new T.Group();
          neck.add(new T.Mesh(
            new T.CylinderGeometry(0.013, 0.018, 0.045, 9),
            new T.MeshToonMaterial({ color: glassHex, transparent: true, opacity: 0.84 })
          ));
          if (!body.isEmptyBottle) {
            const cap = new T.Mesh(new T.CylinderGeometry(0.014, 0.014, 0.014, 9), new T.MeshToonMaterial({ color: 0xe3a830 }));
            cap.position.y = 0.025;
            neck.add(cap);
          }
          addPiece(neck, cx + 0.02, y0 + 0.06, cz - 0.02, -Math.cos(ba) * 0.65, 0.85, -Math.sin(ba) * 0.65, 0.022, 0.018, 0.10, `${body.origLabel}碎瓶口`);

          // Torn label paper scrap
          const lbl = new T.Mesh(new T.BoxGeometry(0.036, 0.002, 0.028), new T.MeshToonMaterial({ color: 0xf4ecd8 }));
          addPiece(lbl, cx, y0 + 0.05, cz, (Math.random() - 0.5) * 0.7, 0.9, (Math.random() - 0.5) * 0.7, 0.020, 0.003, 0.04, '碎标签');

          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.05, cz), glassHex, 18);
          if (this.onEventToast) {
            this.onEventToast(body.isEmptyBottle
              ? `💥 「${body.label}」摔碎了！玻璃碎片散落一地`
              : `💥 「${body.origLabel}」摔碎了！玻璃碎裂、饮品洒了一地`);
          }
          return;
        }

        // 2) FRUIT SMASH (Watermelon -> sculpted curved wedges + seeds + collision; Apple/Mikan -> fruit wedges)
        if (kind === 'fruit') {
          const isMelon = body.variant === 'watermelon';
          this._spawnImpactFlash(cx, y0, cz, body.splatColor, isMelon ? 2.1 : 1.45);
          this._spawnOrganicPuddle(cx, cz, surfY, isMelon ? 0.28 : 0.13, body.splatColor, 0.88);

          const count = isMelon ? 6 : 5;
          const skinHex = body.rindColor || (body.variant === 'mikan' ? 0xff8c1a : 0xd9383a);
          const fleshHex = body.variant === 'apple' ? 0xfff0c4 : body.splatColor;

          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
            const wedge = isMelon
              ? this._buildWatermelonWedge(0.088 + Math.random() * 0.024, 0.038 + Math.random() * 0.012)
              : this._buildFruitWedge(0.036 + Math.random() * 0.008, skinHex, fleshHex);
            const sp = isMelon ? (0.58 + Math.random() * 0.82) : (0.45 + Math.random() * 0.65);
            const wy = isMelon ? (0.72 + Math.random() * 0.75) : (0.58 + Math.random() * 0.60);
            addPiece(
              wedge,
              cx + Math.cos(a) * (isMelon ? 0.06 : 0.025),
              y0 + (isMelon ? 0.055 : 0.03),
              cz + Math.sin(a) * (isMelon ? 0.06 : 0.025),
              Math.cos(a) * sp, wy, Math.sin(a) * sp,
              isMelon ? 0.064 : 0.032,
              isMelon ? 0.026 : 0.016,
              isMelon ? 0.42 : 0.14,
              isMelon ? '西瓜碎块' : `${body.origLabel}果块`
            );
          }
          this.fx.spawn('juice', new T.Vector3(cx, y0 + 0.06, cz), body.splatColor, isMelon ? 22 : 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔裂了！果块滚落一地（可碰撞踢动）`);
          return;
        }

        // 3) PLATE + CAKE / PUDDING SHATTER (porcelain curved shards + squashed 3D dessert mound + clamped puddle!)
        if (kind === 'terracotta_pot') {
          this._spawnImpactFlash(cx, y0, cz, 0xd88862, 1.75);
          this._spawnOrganicPuddle(cx, cz, surfY, 0.22, 0x4b3525, 0.90);

          // 7 curved terracotta shards (matte clay) with full physics collision
          const clayMat = new T.MeshToonMaterial({ color: 0xb85a3a, side: T.DoubleSide });
          for (let i = 0; i < 7; i++) {
            const a = (i / 7) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const arc = 0.65 + Math.random() * 0.45;
            const rOut = 0.068 + Math.random() * 0.025;
            const rIn = rOut * 0.45;
            const sh = new T.Shape();
            sh.absarc(0, 0, rOut, -arc * 0.5, arc * 0.5, false);
            sh.absarc(0, 0, rIn, arc * 0.5, -arc * 0.5, true);
            const geo = new T.ExtrudeGeometry(sh, { depth: 0.009, bevelEnabled: true, bevelThickness: 0.0015, bevelSize: 0.001, bevelSegments: 1, curveSegments: 6 });
            geo.rotateX(-Math.PI * 0.5);
            geo.translate(-(rOut + rIn) * 0.42, 0, 0);
            const shard = new T.Mesh(geo, clayMat);
            const sp = 0.65 + Math.random() * 0.95;
            addPiece(shard, cx + Math.cos(a) * 0.05, y0 + 0.04, cz + Math.sin(a) * 0.05, Math.cos(a) * sp, 0.72 + Math.random() * 0.85, Math.sin(a) * sp, 0.042, 0.010, 0.18, '红陶碎片');
          }
          // 5 tumbling rich soil clods
          const soilMat = new T.MeshToonMaterial({ color: 0x4a3424 });
          for (let i = 0; i < 5; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.026 + Math.random() * 0.018;
            const clod = new T.Mesh(new T.DodecahedronGeometry(sz, 0), soilMat);
            clod.scale.set(1.15, 0.72, 1.05);
            const sp = 0.35 + Math.random() * 0.65;
            addPiece(clod, cx, y0 + 0.04, cz, Math.cos(a) * sp, 0.55 + Math.random() * 0.6, Math.sin(a) * sp, sz, sz * 0.55, 0.14, '泥土团块');
          }
          // 3 detached leafy green plant sprigs
          const leafMat = new T.MeshToonMaterial({ color: 0x3f8544, side: T.DoubleSide });
          for (let i = 0; i < 3; i++) {
            const a = (i / 3) * Math.PI * 2 + 0.4;
            const sprig = new T.Group();
            const stem = new T.Mesh(new T.CylinderGeometry(0.003, 0.004, 0.09, 6), leafMat);
            stem.rotation.z = Math.PI * 0.48;
            sprig.add(stem);
            for (let li = -1; li <= 1; li++) {
              const lf = new T.Mesh(new T.SphereGeometry(0.020, 6, 5), leafMat);
              lf.scale.set(1.4, 0.25, 0.85);
              lf.position.set(li * 0.025, 0.006, (li % 2) * 0.015);
              sprig.add(lf);
            }
            const sp = 0.45 + Math.random() * 0.55;
            addPiece(sprig, cx, y0 + 0.06, cz, Math.cos(a) * sp, 0.65, Math.sin(a) * sp, 0.036, 0.012, 0.08, '散落绿叶');
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.05, cz), 0xb85a3a, 16);
          this.fx.spawn('crumb', new T.Vector3(cx, y0 + 0.06, cz), 0x4b3525, 18);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔碎了！红陶片与泥土散落一地（碎片可碰撞踢动）`);
          return;
        }

        if (kind === 'empty_plate') {
          this._spawnImpactFlash(cx, y0, cz, 0xfff8eb, 1.35);
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const shard = this._buildPorcelainShard();
            const sp = 0.65 + Math.random() * 0.90;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.04, y0 + 0.02, cz + Math.sin(a) * 0.04,
              Math.cos(a) * sp, 0.68 + Math.random() * 0.85, Math.sin(a) * sp,
              0.032, 0.006, 0.10, '碎瓷盘片'
            );
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.04, cz), 0xf8f4ec, 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.label}」摔碎了！碎瓷片散落一地`);
          return;
        }

        if (kind === 'plate_cake') {
          this._spawnImpactFlash(cx, y0, cz, 0xfff8eb, 1.6);
          const pudPos = this._spawnOrganicPuddle(cx, cz, surfY, 0.14, body.splatColor, 0.88);

          // 6 curved porcelain plate shards with real collision
          for (let i = 0; i < 6; i++) {
            const a = (i / 6) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
            const shard = this._buildPorcelainShard();
            const sp = 0.62 + Math.random() * 0.90;
            addPiece(
              shard,
              cx + Math.cos(a) * 0.04, y0 + 0.02, cz + Math.sin(a) * 0.04,
              Math.cos(a) * sp, 0.65 + Math.random() * 0.85, Math.sin(a) * sp,
              0.032, 0.006, 0.10, '碎瓷盘片'
            );
          }

          // Squashed 3D dessert splat mound (strictly inside table bounds!)
          const mound = new T.Group();
          const mp = clampOnSurf(pudPos.x, pudPos.z, 0.055);
          if (body.variant === 'shortcake') {
            const sponge = new T.Mesh(new T.CylinderGeometry(0.052, 0.064, 0.022, 12), new T.MeshToonMaterial({ color: 0xf7e1a8 }));
            sponge.position.y = 0.011;
            mound.add(sponge);
            const cream = new T.Mesh(new T.SphereGeometry(0.042, 10, 7), new T.MeshToonMaterial({ color: 0xfffaf0 }));
            cream.scale.set(1.25, 0.45, 1.15);
            cream.position.set(0.01, 0.022, -0.006);
            mound.add(cream);
            const berry = new T.Mesh(new T.ConeGeometry(0.014, 0.024, 8), new T.MeshToonMaterial({ color: 0xe32b3d }));
            berry.position.set(0.032, 0.014, 0.025);
            berry.rotation.z = 1.25;
            mound.add(berry);
          } else {
            const cust = new T.Mesh(new T.SphereGeometry(0.048, 12, 8), new T.MeshToonMaterial({ color: 0xf5cb5c }));
            cust.scale.set(1.3, 0.42, 1.2);
            cust.position.y = 0.014;
            mound.add(cust);
            const caramel = new T.Mesh(new T.CylinderGeometry(0.038, 0.046, 0.008, 12), new T.MeshToonMaterial({ color: 0x6b2f10 }));
            caramel.position.y = 0.024;
            mound.add(caramel);
          }
          mound.position.set(mp.x, surfY + 0.003, mp.z);
          mound.scale.set(0.85, 1.45, 0.85);
          this.debrisGroup.add(mound);
          this.animFX = this.animFX || [];
          this.animFX.push({ kind: 'squash', mesh: mound, t: 0, dur: 0.26 });

          // 4 tumbling cake/cream chunks with collision
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.020 + Math.random() * 0.014;
            const chunk = new T.Mesh(
              new T.DodecahedronGeometry(sz, 0),
              new T.MeshToonMaterial({ color: i % 2 === 0 ? body.splatColor : 0xfff9ee })
            );
            chunk.scale.set(1.2, 0.55, 1.05);
            const sp = 0.35 + Math.random() * 0.55;
            addPiece(chunk, cx, y0 + 0.03, cz, Math.cos(a) * sp, 0.5 + Math.random() * 0.6, Math.sin(a) * sp, sz, sz * 0.45, 0.08, '甜品碎块');
          }
          this.fx.spawn('shard', new T.Vector3(cx, y0 + 0.04, cz), 0xf8f4ec, 14);
          this.fx.spawn('crumb', new T.Vector3(cx, y0 + 0.05, cz), body.splatColor, 14);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔碎了！瓷盘崩裂、甜品砸烂一地`);
          return;
        }

        // 4) ICE CREAM SHATTER (popsicle / cone / cup)
        if (kind === 'ice_cream') {
          this._spawnImpactFlash(cx, y0, cz, body.splatColor, 1.5);
          const pudPos = this._spawnOrganicPuddle(cx, cz, surfY, 0.14, body.splatColor, 0.88);
          const mp = clampOnSurf(pudPos.x, pudPos.z, 0.042);

          if (body.variant === 'popsicle') {
            // Snapped wooden stick (2 halves)
            const stickMat = new T.MeshToonMaterial({ color: 0xd8b17c });
            for (let k = 0; k < 2; k++) {
              const half = new T.Mesh(new T.BoxGeometry(0.011, 0.004, 0.048), stickMat);
              const ang = k * Math.PI + (Math.random() - 0.5) * 0.6;
              addPiece(half, cx, y0 + 0.02, cz, Math.cos(ang) * 0.55, 0.55, Math.sin(ang) * 0.55, 0.024, 0.004, 0.05, '断冰棍棒');
            }
          } else if (body.variant === 'iceCreamCone') {
            // 4 crispy waffle cone shards + squashed ice cream scoop
            const coneMat = new T.MeshToonMaterial({ color: 0xd4964c });
            for (let k = 0; k < 4; k++) {
              const a = (k / 4) * Math.PI * 2 + Math.random() * 0.5;
              const sh = new T.Mesh(new T.ConeGeometry(0.022, 0.042, 3), coneMat);
              sh.scale.set(1.0, 1.0, 0.25);
              addPiece(sh, cx, y0 + 0.025, cz, Math.cos(a) * 0.65, 0.65, Math.sin(a) * 0.65, 0.024, 0.008, 0.06, '脆筒碎片');
            }
            const scoop = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), new T.MeshToonMaterial({ color: body.splatColor }));
            scoop.position.set(mp.x, surfY + 0.016, mp.z);
            scoop.scale.set(0.9, 1.4, 0.9);
            this.debrisGroup.add(scoop);
            this.animFX = this.animFX || [];
            this.animFX.push({ kind: 'squash', mesh: scoop, t: 0, dur: 0.24 });
          } else {
            // Crushed paper cup + squashed scoop
            const cup = new T.Mesh(new T.CylinderGeometry(0.032, 0.024, 0.052, 10), new T.MeshToonMaterial({ color: 0xf7f2e8 }));
            cup.scale.set(1.15, 0.85, 0.85);
            addPiece(cup, cx + 0.04, y0 + 0.03, cz, 0.55, 0.55, -0.35, 0.032, 0.024, 0.10, '摔扁纸杯');
            const scoop = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), new T.MeshToonMaterial({ color: body.splatColor }));
            scoop.position.set(mp.x, surfY + 0.016, mp.z);
            scoop.scale.set(0.9, 1.4, 0.9);
            this.debrisGroup.add(scoop);
            this.animFX = this.animFX || [];
            this.animFX.push({ kind: 'squash', mesh: scoop, t: 0, dur: 0.24 });
          }

          // 4 frosted ice chunks with real collision
          const iceMat = new T.MeshToonMaterial({ color: body.splatColor });
          for (let i = 0; i < 4; i++) {
            const a = Math.random() * Math.PI * 2;
            const sz = 0.018 + Math.random() * 0.015;
            const chunk = new T.Mesh(new T.DodecahedronGeometry(sz, 0), iceMat);
            chunk.scale.set(1.2, 0.5, 1.1);
            const sp = 0.35 + Math.random() * 0.55;
            addPiece(chunk, cx, y0 + 0.025, cz, Math.cos(a) * sp, 0.5 + Math.random() * 0.55, Math.sin(a) * sp, sz, sz * 0.4, 0.08, '冰品碎块');
          }
          this.fx.spawn('frost', new T.Vector3(cx, y0 + 0.04, cz), body.splatColor, 16);
          if (this.onEventToast) this.onEventToast(`💥 「${body.origLabel}」摔烂了！雪糕砸碎化了一地`);
        }
      }

      clearDebris() {
        while (this.debrisGroup.children.length > 0) {
          this.debrisGroup.remove(this.debrisGroup.children[0]);
        }
        this.debris.length = 0;
        this.hingeAnims.length = 0;
        if (this.animFX) this.animFX.length = 0;
      }

      resetAll() {
        this.clearDebris();
        this.bodies.length = 0;
        for (let i = 0; i < this.allOriginalBodies.length; i++) {
          const b = this.allOriginalBodies[i];
          if (b.pivot.parent !== this.itemsGroup) {
            if (b.pivot.parent) b.pivot.parent.remove(b.pivot);
            this.itemsGroup.add(b.pivot);
          }
          b.pos.copy(b.spawnPos);
          b.vel.set(0, 0, 0);
          b.yaw = b.spawnYaw;
          b.tilt = b.spawnTilt || 0;
          b.tiltVel = 0;
          b.rollAng = 0;
          b.onSurface = true;
          b.wasThrown = false;
          b.usesLeft = b.maxUses;
          b.caughtInBin = null;
          b.inContainer = b.initInContainer || null;
          b.prevPos.copy(b.spawnPos);
          b.prevVel.set(0, 0, 0);
          b._spillIgnoreCont = null;
          b._spillIgnoreTimer = 0;
          b._lidArcAnim = null;
          b._standAnim = null;
          b._sloshAmp = 0; b._sloshPhase = 0;
          if (b.initSeatedOnBin !== undefined) b.seatedOnBin = b.initSeatedOnBin;
          if (b.initShelvedIn !== undefined) b.shelvedIn = b.initShelvedIn;
          if (this.root.userData && Array.isArray(this.root.userData.colliders)) {
            const refsToAdd = Array.isArray(b._colliderRefs) ? b._colliderRefs : (b._colliderRef ? [b._colliderRef] : []);
            for (const cr of refsToAdd) {
              if (cr && !this.root.userData.colliders.includes(cr)) {
                this.root.userData.colliders.push(cr);
              }
            }
          }
          b.isEmptyBottle = false;
          b.isEmptyVessel = false;
          b.fragileKind = b.origFragileKind;
          b.consumed = false;
          b.shattered = false;
          b.label = b.origLabel;
          b.mesh.scale.copy(b.origScale);
          b.mesh.traverse((o) => {
            if (o.userData.__origVisible !== undefined) o.visible = o.userData.__origVisible;
            if (o.userData.__origScale) o.scale.copy(o.userData.__origScale);
          });
          if (typeof b.mesh.userData.__syncUmbrellaState === 'function') {
            b.mesh.userData.__umbOpen = true;
            b.mesh.userData.__syncUmbrellaState(b, false);
          }
          this._syncTransform(b);
          this.bodies.push(b);
        }
      }

      // Returns { msg, autoDropEmpty?: boolean, consumed?: boolean }
      useBody(body, isHeld = false) {
        if (!body) return { msg: '无可使用的物品' };
        const fxPos = isHeld ? null : body.pos.clone().add(new T.Vector3(0, body.meta.halfH * 0.8, 0));

        if (body.useKind === 'sweep') {
          if (fxPos) this.fx.spawn('dust', fxPos, body.fxColor || 0xe8e2d0, 12);
          return { msg: `🧹 挥动「${body.origLabel}」清扫了一番！` };
        }
        if (body.useKind === 'umbrella') {
          if (body.mesh.userData.__umbOpen === undefined) body.mesh.userData.__umbOpen = true;
          body.mesh.userData.__umbOpen = !body.mesh.userData.__umbOpen;
          const open = body.mesh.userData.__umbOpen;
          if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
            body.mesh.userData.__syncUmbrellaState(body, isHeld);
          } else {
            const cg = body.mesh.userData.__umbCanopyGroup;
            if (cg) cg.scale.set(open ? 1.0 : 0.16, open ? 1.0 : 1.35, open ? 1.0 : 0.16);
          }
          return { msg: open ? `☂️ 已撑开「${body.origLabel}」！` : `🌂 已收拢「${body.origLabel}」（捆绑带已扣紧）！` };
        }
        if (body.useKind === 'foldingChair') {
          if (body.mesh.userData.__fcFolded === undefined) body.mesh.userData.__fcFolded = false;
          body.mesh.userData.__fcFolded = !body.mesh.userData.__fcFolded;
          const folded = body.mesh.userData.__fcFolded;
          if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
            body.mesh.userData.__syncFoldingChairState(body, isHeld);
          }
          return { msg: folded ? `🪑 已折叠收拢「${body.origLabel}」（轻便易携）！` : `🪑 已展开「${body.origLabel}」（放下即可入座）！` };
        }
        if (body.useKind === 'read') {
          return { msg: `📖 翻阅了「${body.origLabel}」：泛黄的昭和旧刊与光坂町町报` };
        }
        if (body.useKind === 'knock') {
          if (!isHeld) { body.vel.y += 0.25; }
          if (fxPos) this.fx.spawn('dust', fxPos, body.fxColor || 0xc8a472, 14);
          return { msg: body.knockMsg || `✊ 敲了敲「${body.origLabel}」，发出沉实的回响！` };
        }
        if (body.useKind === 'splash') {
          if (fxPos) this.fx.spawn('fizz', fxPos, 0x8fdcf5, 18);
          return { msg: `💦 晃动「${body.origLabel}」泼出一阵水花！` };
        }

        if (body.useKind === 'weigh') {
          if (!isHeld) { body.vel.y += 0.9; body.onSurface = false; }
          if (fxPos) this.fx.spawn('juice', fxPos, body.fxColor, 8);
          return { msg: `⚖️ 掂量「${body.origLabel}」：约 ${body.weightKg.toFixed(2)}kg · 昭和时价 ¥${body.priceYen}` };
        }

        if (body.useKind === 'thermos') {
          if (fxPos) this.fx.spawn('steam', fxPos, 0xfaf7f0, 14);
          return { msg: `♨️ 拧开「${body.origLabel}」喝了一口热麦茶！` };
        }

        // ---- Bottled / canned drinks: 1 use -> turns into EMPTY bottle/can & AUTO-DISCARDS! ----
        if (body.useKind === 'drink') {
          if (body.isEmptyBottle || body.usesLeft <= 0) {
            return { msg: `「${body.label}」已经喝空了（按 G 可丢弃空瓶）` };
          }
          body.usesLeft = 0;
          body.isEmptyBottle = true;
          body.label = `空${body.origLabel}`;
          body.mesh.traverse((o) => {
            if (o === body.mesh) return;
            const nm = (o.name || '').toLowerCase();
            if (nm.startsWith('prop_') || nm === '__hk_align' || nm === 'body' || nm === 'glass' || nm === 'label') return;
            if (nm === 'cap' || nm === 'lid' || nm === 'tab' || nm === 'liquid' || nm.includes('liquid') || nm.includes('cap_') || nm.includes('_cap')) {
              if (o.userData.__origVisible === undefined) o.userData.__origVisible = o.visible;
              o.visible = false;
            }
          });
          if (fxPos) this.fx.spawn('fizz', fxPos, body.fxColor, 14);
          if (!isHeld) {
            // If used directly on table, hop/tip slightly as empty bottle
            body.vel.y += 0.55;
            body.tiltDirX = 0.6; body.tiltDirZ = 0.8;
            body.tiltVel += 3.5;
          }
          return {
            msg: `🥤 一饮而尽「${body.origLabel}」！已变成空瓶，按 G 手动丢弃或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Guard already-empty plate / bare stick ----
        if (body.isEmptyVessel || body.usesLeft <= 0) {
          return { msg: `「${body.label}」已经吃光了（按 G 可丢弃或按 E 放回）` };
        }

        // ---- Plated desserts (pudding / shortcake) -> keep EMPTY ceramic/silver plate in hand! ----
        if (body.variant === 'pudding' || body.variant === 'shortcake') {
          body.usesLeft = 0;
          body.isEmptyVessel = true;
          body.fragileKind = 'empty_plate';
          body.label = body.variant === 'pudding' ? '空银脚碟' : '空瓷盘';
          body.mesh.traverse((o) => {
            const nm = (o.name || '').toLowerCase();
            if (nm === 'cd_food' || nm === 'food') {
              o.traverse((ch) => {
                if (ch.userData.__origVisible === undefined) ch.userData.__origVisible = ch.visible;
                ch.visible = false;
              });
              if (o.userData.__origVisible === undefined) o.userData.__origVisible = o.visible;
              o.visible = false;
            }
          });
          if (fxPos) this.fx.spawn('crumb', fxPos, body.fxColor, 16);
          return {
            msg: `😋 吃完了「${body.origLabel}」！手里还剩「${body.label}」，按 G 丢弃(会摔碎)或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Popsicle -> keep BARE wooden stick in hand! ----
        if (body.variant === 'popsicle') {
          body.usesLeft = 0;
          body.isEmptyVessel = true;
          body.fragileKind = 'none';
          body.label = '光冰棍棒';
          const treatG = body.mesh.getObjectByName('treat');
          if (treatG && treatG.children.length > 1) {
            for (let ci = 1; ci < treatG.children.length; ci++) {
              const ch = treatG.children[ci];
              if (ch.userData.__origVisible === undefined) ch.userData.__origVisible = ch.visible;
              ch.visible = false;
            }
          }
          if (fxPos) this.fx.spawn('frost', fxPos, body.fxColor, 16);
          return {
            msg: `😋 吃完了「${body.origLabel}」！手里还剩「光冰棍棒」，按 G 丢弃或按 E 放回`,
            becameEmpty: true,
          };
        }

        // ---- Pure edible foods (toast, cup/cone ice cream, fruit): eaten cleanly in 1 use! ----
        body.usesLeft = 0;
        body.consumed = true;
        const idx = this.bodies.indexOf(body);
        if (idx >= 0) this.bodies.splice(idx, 1);
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        if (fxPos) {
          const fxKind = body.family === 'frozenTreats' ? 'frost' : (body.family === 'produceItems' ? 'juice' : 'crumb');
          this.fx.spawn(fxKind, fxPos, body.fxColor, 16);
        }
        return {
          msg: `😋 一口吃完了「${body.origLabel}」！`,
          consumed: true,
        };
      }

      collidePlayer(px, py, pz, playerR = 0.30, dt = 0.016, playerSpd = 2.4, pushDirX = 0, pushDirZ = 0) {
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const lp = new T.Vector3(px, py, pz).applyMatrix4(inv);
        const rotMat = new T.Matrix3().setFromMatrix4(inv);
        let lpdx = 0, lpdz = 0, hasPushDir = false;
        if (Math.hypot(pushDirX, pushDirZ) > 0.1) {
          const vDir = new T.Vector3(pushDirX, 0, pushDirZ).applyMatrix3(rotMat);
          const dLen = Math.hypot(vDir.x, vDir.z);
          if (dLen > 1e-4) { lpdx = vDir.x / dLen; lpdz = vDir.z / dLen; hasPushDir = true; }
        }
        const h = Math.min(0.04, Math.max(0.004, dt || 0.016));
        const pSpd = Math.max(1.5, playerSpd || 2.4);
        const F_push = pSpd > 3.2 ? 340.0 : 220.0; // Human walk (220N) / sprint (340N) pushing force
        const g = 9.81;
        let playerMoved = false;
        let bestFloorY = 0;

        for (let i = 0; i < this.bodies.length; i++) {
          const b = this.bodies[i];
          if (b.inContainer || b.immovable || b.seatedOnBin || b.mountedOn || b._lidArcAnim || b._standAnim) continue;
          if (b.shelvedIn) {
            // 闭合门/抽屉内或便携箱内部物件不触发角色外部碰撞；露天桌面/敞开层板/拉出抽屉内物件允许正常碰撞推动，静止后自动重新固定！
            if ((b.shelvedIn.requireDoorOpen && !b.shelvedIn.requireDoorOpen()) || b.shelvedIn.isPortableDocked) continue;
            const effHs = this._effectiveHalfH(b);
            const bBotS = b.pos.y - effHs, bTopS = b.pos.y + effHs;
            const bRadS = this._effectiveRadiusXZ(b);
            const distS = Math.hypot(lp.x - b.pos.x, lp.z - b.pos.z);
            if (bTopS <= lp.y + 0.02 || bBotS >= lp.y + 1.55 || distS >= playerR + bRadS) continue;
            this._detachFromShelfForMotion(b, 0.45);
          }
          const effH = this._effectiveHalfH(b);
          const bodyBottomY = b.pos.y - effH;
          const bodyTopY = b.pos.y + effH;
          if (bodyBottomY > lp.y + 1.55) continue;

          // 0) Universal Dynamic Step-On / Jump-On Eligibility:
          //    - Tier 1 (Walk-On): heavy low flat items (flatBody && mass >= 20kg && topY <= 0.30m, e.g. 30-60kg coffee sacks)
          //    - Tier 2 (Jump-On): sturdy heavy upright barrels/drums/boxes (mass >= 25kg && tilt < 0.20 && non-fragile && non-sphere)
          const isSturdyStandable = (
            b.fragileKind !== 'glass' && b.fragileKind !== 'glass_bottle' &&
            b.meta.shape !== 'sphere' &&
            !b.isLidFor &&
            (b.flatBody ? (b.mass >= 20.0) : (b.isWheel ? (b.tilt < 0.22) : (b.mass >= 25.0 && b.tilt < 0.20)))
          );

          // 1) Detect overlap & contact normal (pointing from player -> body)
          let nx = 0, nz = 0, overlap = 0;
          if (Array.isArray(b.exactColliders) && b.exactColliders.length > 0) {
            // Single-source-of-truth exact 3D capsule/tapered-cylinder collision matching [B] wireframe 1:1!
            this.root.updateMatrixWorld(true);
            const rootInv = new T.Matrix4().copy(this.root.matrixWorld).invert();
            const p0 = new T.Vector3(), p1 = new T.Vector3(), pt = new T.Vector3();
            let maxOv = 0, bestNx = 0, bestNz = 0;
            const mLocal = new T.Matrix4();
            const mLocalInv = new T.Matrix4();
            const lpLocal = new T.Vector3();
            const nLocal = new T.Vector3();
            const nWorld = new T.Vector3();
            const rotMat = new T.Matrix3();
            for (let ci = 0; ci < b.exactColliders.length; ci++) {
              const col = b.exactColliders[ci];
              if (!col || col.disabled || !col.node) continue;
              mLocal.multiplyMatrices(rootInv, col.node.matrixWorld);
              if ((col.shape === 'cylinder' || col.shape === 'capsule') && Array.isArray(col.p0) && Array.isArray(col.p1)) {
                p0.set(col.p0[0], col.p0[1], col.p0[2]).applyMatrix4(mLocal);
                p1.set(col.p1[0], col.p1[1], col.p1[2]).applyMatrix4(mLocal);
                const rBot = col.radiusBottom !== undefined ? col.radiusBottom : (col.radius || 0.05);
                const rTop = col.radiusTop !== undefined ? col.radiusTop : (col.radius || 0.05);
                for (let si = 0; si <= 6; si++) {
                  const t = si / 6;
                  pt.lerpVectors(p0, p1, t);
                  const rSlice = rBot + (rTop - rBot) * t;
                  if (pt.y + rSlice < lp.y || pt.y - rSlice > lp.y + 1.55) continue;
                  const dx = pt.x - lp.x, dz = pt.z - lp.z;
                  const dist = Math.hypot(dx, dz);
                  const minD = playerR + rSlice;
                  if (dist < minD) {
                    const ov = minD - dist;
                    if (ov > maxOv) {
                      maxOv = ov;
                      if (dist > 1e-4) { bestNx = dx / dist; bestNz = dz / dist; }
                      else { bestNx = 0; bestNz = 1; }
                    }
                  }
                }
              } else if (col.shape === 'sphere') {
                const ctr = col.center || [0, 0, 0];
                pt.set(ctr[0], ctr[1], ctr[2]).applyMatrix4(mLocal);
                const r = col.radius || col.r || 0.05;
                if (pt.y + r < lp.y || pt.y - r > lp.y + 1.55) continue;
                const dx = pt.x - lp.x, dz = pt.z - lp.z;
                const dist = Math.hypot(dx, dz);
                const minD = playerR + r;
                if (dist < minD) {
                  const ov = minD - dist;
                  if (ov > maxOv) {
                    maxOv = ov;
                    if (dist > 1e-4) { bestNx = dx / dist; bestNz = dz / dist; }
                    else { bestNx = 0; bestNz = 1; }
                  }
                }
              } else {
                let minX, maxX, minY, maxY, minZ, maxZ;
                if (Array.isArray(col.box) && col.box.length === 6) {
                  [minX, maxX, minY, maxY, minZ, maxZ] = col.box;
                } else if (Array.isArray(col.center) && Array.isArray(col.size)) {
                  minX = col.center[0] - col.size[0] * 0.5; maxX = col.center[0] + col.size[0] * 0.5;
                  minY = col.center[1] - col.size[1] * 0.5; maxY = col.center[1] + col.size[1] * 0.5;
                  minZ = col.center[2] - col.size[2] * 0.5; maxZ = col.center[2] + col.size[2] * 0.5;
                } else continue;
                // Sample 3 heights on player cylinder against OBB in col.node local space
                mLocalInv.copy(mLocal).invert();
                rotMat.setFromMatrix4(mLocal);
                for (let hi = 0; hi < 3; hi++) {
                  const sampleY = lp.y + 0.15 + hi * 0.55;
                  lpLocal.set(lp.x, sampleY, lp.z).applyMatrix4(mLocalInv);
                  const cx = Math.max(minX, Math.min(maxX, lpLocal.x));
                  const cy = Math.max(minY, Math.min(maxY, lpLocal.y));
                  const cz = Math.max(minZ, Math.min(maxZ, lpLocal.z));
                  const dlx = lpLocal.x - cx, dly = lpLocal.y - cy, dlz = lpLocal.z - cz;
                  const d2 = dlx * dlx + dly * dly + dlz * dlz;
                  if (d2 >= playerR * playerR) continue;
                  const dist = Math.sqrt(d2);
                  let ov = 0;
                  if (dist > 1e-4) {
                    nLocal.set(-dlx / dist, -dly / dist, -dlz / dist);
                    ov = playerR - dist;
                  } else {
                    const px = Math.min(lpLocal.x - minX, maxX - lpLocal.x);
                    const pz = Math.min(lpLocal.z - minZ, maxZ - lpLocal.z);
                    if (px < pz) { nLocal.set(lpLocal.x - minX < maxX - lpLocal.x ? 1 : -1, 0, 0); ov = px + playerR; }
                    else { nLocal.set(0, 0, lpLocal.z - minZ < maxZ - lpLocal.z ? 1 : -1); ov = pz + playerR; }
                  }
                  nWorld.copy(nLocal).applyMatrix3(rotMat);
                  const hLen = Math.hypot(nWorld.x, nWorld.z);
                  if (hLen > 1e-4 && ov > maxOv) {
                    maxOv = ov;
                    bestNx = nWorld.x / hLen;
                    bestNz = nWorld.z / hLen;
                  }
                }
              }
            }
            if (maxOv <= 0) continue;
            overlap = maxOv;
            nx = bestNx;
            nz = bestNz;
          } else if (b.meta.shape === 'box' && b.tilt < 0.35) {
            const loc = worldToLocalXZ(lp.x - b.pos.x, lp.z - b.pos.z, b.yaw);
            const lx = loc.x, lz = loc.z;
            const hx = b.meta.halfX, hz = b.meta.halfZ;
            const cx = Math.max(-hx, Math.min(hx, lx));
            const cz = Math.max(-hz, Math.min(hz, lz));
            const dlx = lx - cx, dlz = lz - cz;
            const d2 = dlx * dlx + dlz * dlz;
            if (d2 >= playerR * playerR) continue;
            const dist = Math.sqrt(d2);
            let lnx = 0, lnz = 1;
            if (dist > 1e-4) {
              lnx = dlx / dist; lnz = dlz / dist;
              overlap = playerR - dist;
            } else {
              const pxPen = hx - Math.abs(lx), pzPen = hz - Math.abs(lz);
              if (pxPen < pzPen) { lnx = lx >= 0 ? 1 : -1; lnz = 0; overlap = pxPen + playerR; }
              else { lnx = 0; lnz = lz >= 0 ? 1 : -1; overlap = pzPen + playerR; }
            }
            const wN = localToWorldXZ(-lnx, -lnz, b.yaw);
            nx = wN.x; nz = wN.z;
          } else {
            const dx = b.pos.x - lp.x;
            const dz = b.pos.z - lp.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 1e-4) continue;
            nx = dx / dist; nz = dz / dist;
            const minD = playerR + this._supportXZ(b, nx, nz);
            if (dist >= minD) continue;
            overlap = minD - dist;
          }

          // 1.5) Step-On / Jump-On Check BEFORE horizontal blocking:
          //      If body is sturdy & player's feet are within step-up (0.30m for flat sacks / 0.22m for barrels & drums) -> stand on top!
          if (isSturdyStandable) {
            const stepMargin = (b.flatBody || (b.isWheel && b.tilt < 0.22)) ? 0.30 : 0.22;
            if (lp.y >= bodyTopY - stepMargin) {
              if (bodyTopY > bestFloorY) bestFloorY = bodyTopY;
              continue; // Player walks/lands cleanly on top — no horizontal push-out!
            }
          }
          // If player is completely above the body's top (mid-jump over a light item), skip side collision
          if (lp.y >= bodyTopY + 0.04) continue;

          // 2) ALWAYS push the PLAYER back out of the solid body first (ZERO bulldozer position-teleporting of objects!)
          lp.x -= nx * overlap;
          lp.z -= nz * overlap;
          playerMoved = true;

          // 3) Compute effective push direction aligned with player's walk/look vector
          let pxDir = nx, pzDir = nz;
          if (hasPushDir && (lpdx * nx + lpdz * nz) > 0.15) {
            const bx = lpdx * 0.80 + nx * 0.20, bz = lpdz * 0.80 + nz * 0.20;
            const bl = Math.hypot(bx, bz) || 1;
            pxDir = bx / bl; pzDir = bz / bl;
          }

          // 4) True Static & Kinetic Anisotropic Friction:
          //    Object ONLY moves if player's pushing force overcomes its static friction threshold!
          if (b.meta.shape === 'cylinder' && b.tilt >= 0.95 && b.rollable) {
            // Lying cylinder: decompose player push into PERPENDICULAR (easy roll!) vs AXIAL (hard scrape!)
            const axLen = Math.hypot(b.tiltDirX, b.tiltDirZ) || 1;
            const ux = b.tiltDirX / axLen, uz = b.tiltDirZ / axLen;
            const rx = -uz, rz = ux;
            const cPar = pxDir * ux + pzDir * uz;
            const cPerp = pxDir * rx + pzDir * rz;

            const lf = this._getLiquidFillState(b);
            const muRollEff = Math.max(0.10, (b.muRoll || 0.16) * (1.0 + lf.slosh * 0.25));
            const Fs_roll = muRollEff * b.mass * g;
            // End-on rim scraping is ~1.18x flat slide: empty 18kg (117N) CAN be pushed slowly, 55-200kg (357-1300N) blocks!
            const Fs_ax   = Math.max(0.42, b.muSlide || 0.56) * 1.18 * b.mass * g;
            const F_perp = F_push * Math.abs(cPerp);
            const F_par  = F_push * Math.abs(cPar);

            // Rolling axis: strongly differentiated by mass & liquid fill (empty brisk, half sluggish+slosh, full very heavy/slow!)
            if (F_perp > Fs_roll * 0.75) {
              const massRollScale = b.isWheel ? (1 / (1 + b.mass * 0.095)) : (1 / (1 + b.mass * 0.026));
              const rollRatio = Math.min(1.0, (F_perp - Fs_roll * 0.75) / (F_push + Fs_roll * 0.5));
              const vRollCap = b.isWheel ? 0.92 : 1.75;
              const vRollTarget = Math.sign(cPerp) * Math.min(vRollCap, pSpd * (0.24 + 0.76 * rollRatio) * massRollScale * (1.0 - lf.slosh * 0.08));
              const curPerp = b.vel.x * rx + b.vel.z * rz;
              const accelRate = Math.max(6.0, 32.0 * massRollScale); // Heavy full barrel takes noticeably longer to get rolling!
              const dv = (vRollTarget - curPerp) * Math.min(1.0, accelRate * h);
              b.vel.x += rx * dv;
              b.vel.z += rz * dv;
              b._beingPushed = 0.10;
              if (lf.slosh > 0.2) {
                b._sloshAmp = Math.min(0.32, (b._sloshAmp || 0) + 1.2 * lf.slosh * h);
                b._sloshSign = Math.sign(cPerp);
                b._sloshPhase = 0;
              }
            }
            // Standing wheel/tire pushed sideways by player walking into its flat face: tip away from player!
            if (b.isWheel && Math.abs(cPar) > 0.52 && F_par > 75) {
              if (cPar > 0 && b.tilt > 1.45) {
                b.tiltDirX = -ux;
                b.tiltDirZ = -uz;
                b.rollAng = -b.rollAng;
              }
              const walkTipAcc = Math.min(18.0, (F_par / Math.max(4.0, b.mass * g)) * 8.5);
              b.tiltVel = Math.max(-3.8, b.tiltVel - walkTipAcc * h);
            }
            // Axial end-on axis: empty barrel slides slowly with heavy scrape; half/full barrel completely blocks!
            if (F_par > Fs_ax) {
              const axRatio = Math.min(0.85, (F_par - Fs_ax) / F_push);
              const massAxScale = 1 / (1 + Math.max(0, b.mass - 4.0) * 0.055);
              const vAxTarget = Math.sign(cPar) * Math.min(0.62, pSpd * (0.20 + 0.65 * axRatio) * massAxScale);
              const curPar = b.vel.x * ux + b.vel.z * uz;
              const dv = (vAxTarget - curPar) * Math.min(1.0, 32.0 * h);
              b.vel.x += ux * dv;
              b.vel.z += uz * dv;
            }
          } else {
            // Upright cylinders, boxes, cones, flat items: real Newtonian F_push vs static friction Fs = muSlide * m * g
            const Fs = Math.max(0.35, b.muSlide || 0.55) * b.mass * g;
            if (F_push > Fs) {
              const netRatio = Math.min(1.0, (F_push - Fs) / F_push);
              const massScale = 1 / (1 + Math.max(0, b.mass - 2.0) * 0.045);
              const targetSpd = Math.min(1.65, pSpd * (0.22 + 0.78 * netRatio) * massScale);
              const vn = b.vel.x * pxDir + b.vel.z * pzDir;
              if (vn < targetSpd) {
                const dv = (targetSpd - vn) * Math.min(1.0, 36.0 * h);
                b.vel.x += pxDir * dv;
                b.vel.z += pzDir * dv;
              }
              // Only ultra-light paper (< 0.25kg) flutters slightly
              if (b.mass < 0.25 && !b.flatBody) {
                b.vel.y = Math.max(b.vel.y, 0.05);
              }
              // Tipping torque (strictly AWAY from player thanks to fixed right-hand rule!)
              if (!b.flatBody && b.meta.shape !== 'sphere' && b.tilt < 0.35) {
                if (b.meta.shape === 'box') this._setBoxTiltFromWorldDir(b, pxDir, pzDir);
                else { b.tiltDirX = pxDir; b.tiltDirZ = pzDir; }
                if (b.mass <= 6.5) {
                  b.tiltVel = Math.min(2.4, b.tiltVel + 6.5 * netRatio * h);
                } else if (b.mass <= 20.0) {
                  b.tiltVel = Math.min(0.42, b.tiltVel + 1.2 * netRatio * h);
                }
              }
            }
          }
        }
        // Player also physically collides with & kicks shattered debris (watermelon wedges, glass/plate shards!)
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          if (d.mesh.position.y > 0.52) continue;
          const dx = d.mesh.position.x - lp.x;
          const dz = d.mesh.position.z - lp.z;
          const dist = Math.hypot(dx, dz);
          const minD = playerR + (d.radius || 0.035);
          if (dist < minD && dist > 1e-4) {
            const nx = dx / dist, nz = dz / dist;
            const overlap = minD - dist;
            d.mesh.position.x += nx * (overlap + 0.006);
            d.mesh.position.z += nz * (overlap + 0.006);
            const kick = Math.min(1.65, 1.05 / Math.max(0.45, Math.sqrt(d.mass || 0.2)));
            d.vx += nx * kick;
            d.vz += nz * kick;
            d.vy = Math.max(d.vy, 0.22);
            d.rx = (Math.random() - 0.5) * 9;
            d.ry = (Math.random() - 0.5) * 7;
            d.rz = (Math.random() - 0.5) * 9;
            d.settled = false;
          }
        }
        if (playerMoved || bestFloorY > 0.001) {
          const outW = new T.Vector3(lp.x, bestFloorY, lp.z).applyMatrix4(this.root.matrixWorld);
          const floorWorldY = bestFloorY > 0.001 ? Math.max(0, outW.y) : 0;
          return { x: outW.x, z: outW.z, moved: playerMoved, floorY: floorWorldY };
        }
        return null;
      }

      addThrownBody(body, worldPos, worldVel, markAsThrown = true) {
        if (!body) return;
        this.root.updateMatrixWorld(true);
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const localPos = worldPos.clone().applyMatrix4(inv);
        const rotMat = new T.Matrix3().setFromMatrix4(inv);
        const localVel = worldVel.clone().applyMatrix3(rotMat);

        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        this.itemsGroup.add(body.pivot);
        if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
          body.mesh.userData.__syncUmbrellaState(body, false);
        }
        if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
          body.mesh.userData.__syncFoldingChairState(body, false);
        }
        body.pos.copy(localPos);
        body.vel.copy(localVel);
        body.onSurface = false;
        body.wasThrown = markAsThrown;
        if (body.meta.shape !== 'sphere' && !body.flatBody) {
          const spd = Math.hypot(localVel.x, localVel.z) || 1;
          body.tiltDirX = localVel.x / spd;
          body.tiltDirZ = localVel.z / spd;
          body.tilt = 0.35;
          body.tiltVel = 4.0;
        } else if (body.flatBody) {
          body.tilt = 0;
          body.tiltVel = 0;
        }
        this._syncTransform(body);
        if (!this.bodies.includes(body)) this.bodies.push(body);
      }

      placeBodyAt(body, worldPos) {
        if (!body) return;
        this.root.updateMatrixWorld(true);
        const inv = new T.Matrix4().copy(this.root.matrixWorld).invert();
        const lp = worldPos.clone().applyMatrix4(inv);
        if (body.pivot.parent) body.pivot.parent.remove(body.pivot);
        this.itemsGroup.add(body.pivot);
        if (typeof body.mesh.userData.__syncUmbrellaState === 'function') {
          body.mesh.userData.__syncUmbrellaState(body, false);
        }
        if (typeof body.mesh.userData.__syncFoldingChairState === 'function') {
          body.mesh.userData.__syncFoldingChairState(body, false);
        }
        body.tilt = body.spawnTilt || 0;
        body.tiltVel = 0;
        const effH = this._effectiveHalfH(body);
        const rXZ = this._effectiveRadiusXZ(body);
        const bHX = Math.max(rXZ, (body.meta && body.meta.halfX) || rXZ);
        const bHZ = Math.max(rXZ, (body.meta && body.meta.halfZ) || rXZ);
        let px = lp.x, pz = lp.z;
        let surfY = this.surfaceYAt(px, pz);
        let py = Math.max(surfY + effH + 0.005, lp.y);

        // 1) 真实碰撞分离：严禁放置时穿入当前资产的实体碰撞体（如手推车铁架、贩卖机机身、货柜侧壁）
        const cols = (this.root && this.root.userData && Array.isArray(this.root.userData.colliders)) ? this.root.userData.colliders : null;
        if (cols && cols.length > 0) {
          const _tmpV = new T.Vector3();
          const _relM = new T.Matrix4();
          for (let pass = 0; pass < 4; pass++) {
            let moved = false;
            for (let ci = 0; ci < cols.length; ci++) {
              const c = cols[ci];
              if (!c || c.isDynamicBody || c === body._colliderRef) continue;
              if (c.kind && c.kind !== 'solid' && c.kind !== 'climbable') continue;
              let cMinX, cMaxX, cMinY, cMaxY, cMinZ, cMaxZ;
              if ((c.shape === 'cylinder' || c.shape === 'capsule') && Array.isArray(c.p0) && Array.isArray(c.p1)) {
                const rad = c.radius || c.r || 0.05;
                cMinX = Math.min(c.p0[0], c.p1[0]) - rad; cMaxX = Math.max(c.p0[0], c.p1[0]) + rad;
                cMinY = Math.min(c.p0[1], c.p1[1]) - (c.shape === 'capsule' ? rad : 0);
                cMaxY = Math.max(c.p0[1], c.p1[1]) + (c.shape === 'capsule' ? rad : 0);
                cMinZ = Math.min(c.p0[2], c.p1[2]) - rad; cMaxZ = Math.max(c.p0[2], c.p1[2]) + rad;
              } else if (Array.isArray(c.box) && c.box.length === 6) {
                // HKProps collider box 顺序为 [x0, x1, y0, y1, z0, z1]
                [cMinX, cMaxX, cMinY, cMaxY, cMinZ, cMaxZ] = c.box;
              } else if (Array.isArray(c.size) && c.size.length === 3) {
                const ctr = c.center || [0, 0, 0];
                cMinX = ctr[0] - c.size[0] * 0.5; cMaxX = ctr[0] + c.size[0] * 0.5;
                cMinY = ctr[1] - c.size[1] * 0.5; cMaxY = ctr[1] + c.size[1] * 0.5;
                cMinZ = ctr[2] - c.size[2] * 0.5; cMaxZ = ctr[2] + c.size[2] * 0.5;
              } else {
                continue;
              }
              const bindNode = (c.node && c.node.isObject3D) ? c.node : ((c.bindTo && c.bindTo.isObject3D) ? c.bindTo : null);
              if (bindNode && bindNode !== this.root) {
                bindNode.updateMatrixWorld(true);
                _relM.multiplyMatrices(inv, bindNode.matrixWorld);
                let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
                const xs = [cMinX, cMaxX], ys = [cMinY, cMaxY], zs = [cMinZ, cMaxZ];
                for (let ix = 0; ix < 2; ix++) for (let iy = 0; iy < 2; iy++) for (let iz = 0; iz < 2; iz++) {
                  _tmpV.set(xs[ix], ys[iy], zs[iz]).applyMatrix4(_relM);
                  if (_tmpV.x < x0) x0 = _tmpV.x; if (_tmpV.x > x1) x1 = _tmpV.x;
                  if (_tmpV.y < y0) y0 = _tmpV.y; if (_tmpV.y > y1) y1 = _tmpV.y;
                  if (_tmpV.z < z0) z0 = _tmpV.z; if (_tmpV.z > z1) z1 = _tmpV.z;
                }
                cMinX = x0; cMaxX = x1; cMinY = y0; cMaxY = y1; cMinZ = z0; cMaxZ = z1;
              }
              // 忽略纯地坪/大底座薄板（高 < 0.04m 且面积大）
              if (cMaxY - cMinY < 0.035 && (cMaxX - cMinX) > 0.6 && (cMaxZ - cMinZ) > 0.6) continue;
              const bMinY = py - effH, bMaxY = py + effH;
              if (bMaxY <= cMinY + 0.005 || bMinY >= cMaxY - 0.005) continue;
              const exMinX = cMinX - bHX - 0.012, exMaxX = cMaxX + bHX + 0.012;
              const exMinZ = cMinZ - bHZ - 0.012, exMaxZ = cMaxZ + bHZ + 0.012;
              if (px > exMinX && px < exMaxX && pz > exMinZ && pz < exMaxZ) {
                // 若瞄准点高于碰撞体顶面附近且顶面较平，优先稳放在顶面上；否则沿最小穿透轴推出
                if (lp.y >= cMaxY - 0.08 && (cMaxX - cMinX) >= 0.16 && (cMaxZ - cMinZ) >= 0.16) {
                  py = Math.max(py, cMaxY + effH + 0.006);
                } else {
                  const dL = px - exMinX, dR = exMaxX - px;
                  const dB = pz - exMinZ, dF = exMaxZ - pz;
                  const mD = Math.min(dL, dR, dB, dF);
                  if (mD === dL) px = exMinX;
                  else if (mD === dR) px = exMaxX;
                  else if (mD === dB) pz = exMinZ;
                  else pz = exMaxZ;
                }
                moved = true;
              }
            }
            if (!moved) break;
          }
        }

        // 2) 与同场景其它未装载物体分离，防止箱子/瓶子重叠插在一起
        for (let pass = 0; pass < 3; pass++) {
          let moved = false;
          for (let bi = 0; bi < this.bodies.length; bi++) {
            const o = this.bodies[bi];
            if (!o || o === body || o.shattered || o.mountedOn) continue;
            const oH = this._effectiveHalfH(o);
            if (Math.abs(py - o.pos.y) >= (effH + oH - 0.01)) continue;
            const oR = this._effectiveRadiusXZ(o);
            const minDist = rXZ + oR + 0.015;
            const dx = px - o.pos.x, dz = pz - o.pos.z;
            const d = Math.hypot(dx, dz);
            if (d < minDist) {
              const nx = d > 1e-4 ? dx / d : 1, nz = d > 1e-4 ? dz / d : 0;
              px = o.pos.x + nx * minDist;
              pz = o.pos.z + nz * minDist;
              moved = true;
            }
          }
          if (!moved) break;
        }

        surfY = this.surfaceYAt(px, pz);
        py = Math.max(surfY + effH + 0.005, py);
        body.pos.set(px, py, pz);
        body.vel.set(0, 0, 0);
        body.onSurface = false;
        body.wasThrown = false;
        this._syncTransform(body);
        if (!this.bodies.includes(body)) this.bodies.push(body);
      }

      update(dt) {
        const clampedDt = Math.min(0.04, Math.max(0.001, dt));
        this.fx.update(clampedDt);

        const g = 9.81;

        // Update shatter visual FX (puddle expansion, impact flash, cake/scoop squash spring)
        if (this.animFX && this.animFX.length > 0) {
          for (let i = this.animFX.length - 1; i >= 0; i--) {
            const fx = this.animFX[i];
            fx.t += clampedDt;
            const p = Math.min(1, fx.t / fx.dur);
            if (fx.kind === 'puddle') {
              const ease = 1 - Math.pow(1 - p, 3);
              fx.mesh.scale.setScalar(0.18 + 0.82 * ease);
              if (p >= 1) this.animFX.splice(i, 1);
            } else if (fx.kind === 'flash') {
              const ease = 1 - Math.pow(1 - p, 2);
              fx.mesh.scale.setScalar(0.25 + (fx.maxScale - 0.25) * ease);
              fx.mesh.material.opacity = Math.max(0, 0.92 * (1 - p));
              if (p >= 1) {
                this.debrisGroup.remove(fx.mesh);
                fx.mesh.geometry.dispose();
                fx.mesh.material.dispose();
                this.animFX.splice(i, 1);
              }
            } else if (fx.kind === 'squash') {
              const sy = p < 0.45
                ? 1.45 - (p / 0.45) * 0.92
                : 0.53 + Math.sin(((p - 0.45) / 0.55) * Math.PI) * 0.20 + ((p - 0.45) / 0.55) * 0.19;
              const sxz = 1 / Math.sqrt(Math.max(0.45, sy));
              fx.mesh.scale.set(sxz, sy, sxz);
              if (p >= 1) {
                fx.mesh.scale.set(1.16, 0.74, 1.16);
                this.animFX.splice(i, 1);
              }
            }
          }
        }

        // Smooth continuous lid / flap hinge animations
        if (this.hingeAnims.length > 0) {
          for (let i = this.hingeAnims.length - 1; i >= 0; i--) {
            const a = this.hingeAnims[i];
            a.t += clampedDt;
            const u = Math.min(1, a.t / a.duration);
            const e = a.linear ? u : (1 - Math.pow(1 - u, 3));
            const val = a.start + (a.target - a.start) * e;
            a.inter.value = val;
            if (typeof a.inter.setValue === 'function') a.inter.setValue(val);
            if (u >= 1) this.hingeAnims.splice(i, 1);
          }
        }

        // Update shattered debris pieces with FULL solid table-wall, plinth, debris-debris, and body collision!
        const sp = this.spec;
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          if (d.settled) continue;
          d.vy -= g * clampedDt;
          d.mesh.position.x += d.vx * clampedDt;
          d.mesh.position.y += d.vy * clampedDt;
          d.mesh.position.z += d.vz * clampedDt;
          d.mesh.rotation.x += d.rx * clampedDt;
          d.mesh.rotation.y += d.ry * clampedDt;
          d.mesh.rotation.z += d.rz * clampedDt;

          // Solid 3D table side-wall collision for debris below tabletop
          const dr = d.radius || 0.03;
          if (!sp.noTable && (d.mesh.position.y - d.halfH) < sp.tableTopY - 0.04) {
            const exMinX = sp.minX - dr, exMaxX = sp.maxX + dr;
            const exMinZ = sp.minZ - dr, exMaxZ = sp.maxZ + dr;
            if (d.mesh.position.x > exMinX && d.mesh.position.x < exMaxX && d.mesh.position.z > exMinZ && d.mesh.position.z < exMaxZ) {
              const dL = d.mesh.position.x - exMinX, dR = exMaxX - d.mesh.position.x;
              const dB = d.mesh.position.z - exMinZ, dF = exMaxZ - d.mesh.position.z;
              const mD = Math.min(dL, dR, dB, dF);
              if (mD === dL) { d.mesh.position.x = exMinX; if (d.vx > 0) d.vx = -d.vx * 0.35; }
              else if (mD === dR) { d.mesh.position.x = exMaxX; if (d.vx < 0) d.vx = -d.vx * 0.35; }
              else if (mD === dB) { d.mesh.position.z = exMinZ; if (d.vz > 0) d.vz = -d.vz * 0.35; }
              else { d.mesh.position.z = exMaxZ; if (d.vz < 0) d.vz = -d.vz * 0.35; }
            }
          }

          // Studio plinth containment
          const maxR = 2.16 - dr;
          const rA = Math.hypot(d.mesh.position.x, d.mesh.position.z);
          if (rA > maxR && rA > 1e-4) {
            const nx = d.mesh.position.x / rA, nz = d.mesh.position.z / rA;
            d.mesh.position.x = nx * maxR;
            d.mesh.position.z = nz * maxR;
            const vr = d.vx * nx + d.vz * nz;
            if (vr > 0) { d.vx -= 1.3 * vr * nx; d.vz -= 1.3 * vr * nz; }
          }

          const surfY = (this.isOverTable(d.mesh.position.x, d.mesh.position.z) && d.mesh.position.y >= sp.tableTopY - 0.04)
            ? sp.tableTopY : 0;
          if (d.mesh.position.y <= surfY + d.halfH) {
            d.mesh.position.y = surfY + d.halfH;
            d.vy = Math.abs(d.vy) > 0.35 ? -d.vy * (d.restitution || 0.22) : 0;
            const damp = Math.pow(0.025, clampedDt);
            d.vx *= damp; d.vz *= damp;
            d.rx *= damp; d.ry *= damp; d.rz *= damp;
            if (Math.hypot(d.vx, d.vz) < 0.025 && d.vy === 0) d.settled = true;
          }
        }

        // Debris <-> Debris pairwise collision (watermelon wedges & shards push each other apart!)
        for (let i = 0; i < this.debris.length; i++) {
          const a = this.debris[i];
          const ra = a.radius || 0.03;
          for (let j = i + 1; j < this.debris.length; j++) {
            const b = this.debris[j];
            const rb = b.radius || 0.03;
            if (Math.abs(a.mesh.position.y - b.mesh.position.y) > (a.halfH + b.halfH + 0.04)) continue;
            const dx = b.mesh.position.x - a.mesh.position.x;
            const dz = b.mesh.position.z - a.mesh.position.z;
            const dist = Math.hypot(dx, dz);
            const minD = ra + rb;
            if (dist < minD && dist > 1e-5) {
              const nx = dx / dist, nz = dz / dist;
              const pen = (minD - dist) * 0.5;
              a.mesh.position.x -= nx * pen; a.mesh.position.z -= nz * pen;
              b.mesh.position.x += nx * pen; b.mesh.position.z += nz * pen;
              const rvx = b.vx - a.vx, rvz = b.vz - a.vz;
              const vn = rvx * nx + rvz * nz;
              if (vn < 0) {
                const imp = -0.62 * vn;
                a.vx -= imp * nx; a.vz -= imp * nz;
                b.vx += imp * nx; b.vz += imp * nz;
                a.settled = false; b.settled = false;
              }
            }
          }
        }

        // Debris <-> Intact Bodies collision
        for (let i = 0; i < this.debris.length; i++) {
          const d = this.debris[i];
          const rd = d.radius || 0.03;
          for (let j = 0; j < this.bodies.length; j++) {
            const b = this.bodies[j];
            if (b.shattered) continue;
            const rb = this._effectiveRadiusXZ(b);
            if (Math.abs(d.mesh.position.y - b.pos.y) > (d.halfH + this._effectiveHalfH(b) + 0.03)) continue;
            const dx = d.mesh.position.x - b.pos.x;
            const dz = d.mesh.position.z - b.pos.z;
            const dist = Math.hypot(dx, dz);
            const minD = rd + rb;
            if (dist < minD && dist > 1e-5) {
              const nx = dx / dist, nz = dz / dist;
              const pen = minD - dist;
              d.mesh.position.x += nx * pen * 0.75; d.mesh.position.z += nz * pen * 0.75;
              b.pos.x -= nx * pen * 0.25; b.pos.z -= nz * pen * 0.25;
              const rvx = d.vx - b.vel.x, rvz = d.vz - b.vel.z;
              const vn = rvx * nx + rvz * nz;
              if (vn < 0) {
                const imp = -0.75 * vn;
                d.vx += imp * nx; d.vz += imp * nz;
                b.vel.x -= imp * 0.25 * nx; b.vel.z -= imp * 0.25 * nz;
                d.settled = false;
              }
            }
          }
        }

        const sub = 4;
        const h = clampedDt / sub;
        const s = this.spec;
        const toShatter = [];

        for (let step = 0; step < sub; step++) {
          for (let i = 0; i < this.bodies.length; i++) {
            const c = this.bodies[i];
            if (c.container) {
              c.prevPos.copy(c.pos);
              c.prevVel.copy(c.vel);
            }
          }
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered) continue;
            if (b.immovable) {
              b.vel.set(0, 0, 0); b.tilt = 0; b.tiltVel = 0; b.rollAng = 0;
              continue;
            }
            if (b._standAnim) {
              const sa = b._standAnim;
              sa.t += h;
              const u = Math.min(1, sa.t / sa.dur);
              const ease = 1 - Math.pow(1 - u, 3);
              const tgt = sa.targetTilt ?? 0;
              b.tilt = sa.startTilt + (tgt - sa.startTilt) * ease;
              b.rollAng = sa.startRoll * (1 - ease);
              b.tiltVel = 0;
              b.vel.set(0, 0, 0);
              const surfY = this.surfaceYAt(b.pos.x, b.pos.z);
              b.pos.y = surfY + this._effectiveHalfH(b);
              b.onSurface = true;
              if (u >= 1) {
                b.tilt = tgt;
                b.rollAng = 0;
                b._standAnim = null;
                this.fx.spawn('dust', new T.Vector3(b.pos.x, surfY + 0.02, b.pos.z), 0xede5d2, 4);
              }
              continue;
            }
            if (b._lidArcAnim) {
              const a = b._lidArcAnim;
              a.t += h;
              const u = Math.min(1, a.t / a.dur);
              const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
              b.pos.x = a.x0 + (a.x1 - a.x0) * e;
              b.pos.z = a.z0 + (a.z1 - a.z0) * e;
              b.pos.y = a.y0 + (a.y1 - a.y0) * e + Math.sin(u * Math.PI) * a.arcH;
              b.tilt = 0; b.tiltVel = 0; b.rollAng = 0; b.vel.set(0, 0, 0);
              if (u >= 1) {
                b._lidArcAnim = null;
                if (a.seatOn) b.seatedOnBin = a.seatOn;
              }
              continue;
            }
            if (b.mountedOn) {
              b.vel.set(0, 0, 0);
              b.tiltVel = 0;
              continue;
            }
            if (b.shelvedIn) {
              b.vel.set(0, 0, 0);
              b.tiltVel = 0;
              if (b.attachment && b.attachment.active && typeof b.attachment.sync === 'function') {
                b.attachment.sync(b, this.root, T);
                if (b.shelvedIn.homePos) b.shelvedIn.homePos.copy(b.pos);
                this._syncTransform(b);
              } else {
                this._syncShelvedTransform(b);
              }
              continue;
            }
            if (b.seatedOnBin) {
              const bin = b.seatedOnBin;
              // Always rigidly transform lid to parent's exact tilted rim pose (zero horizontal hover lag!)
              this._syncTransform(bin);
              const rimOff = new T.Vector3(0, b.lidSeatOffsetY, 0).applyQuaternion(bin.pivot.quaternion);
              const axLen = Math.hypot(bin.tiltDirX, bin.tiltDirZ) || 1;
              const dirX = bin.tiltDirX / axLen, dirZ = bin.tiltDirZ / axLen;
              b.pos.set(bin.pos.x + rimOff.x, bin.pos.y + rimOff.y, bin.pos.z + rimOff.z);
              b.tilt = bin.tilt;
              b.tiltDirX = dirX;
              b.tiltDirZ = dirZ;
              b.yaw = bin.yaw;
              b.rollAng = 0;
              const omega = bin.tiltVel || 0;
              // Exact rim tangential velocity: v_rim = v_parent + omega x r_rim
              // omega = omega * (dirZ, 0, -dirX)
              const vrx = omega * dirX * rimOff.y;
              const vry = -omega * (dirX * rimOff.x + dirZ * rimOff.z);
              const vrz = omega * dirZ * rimOff.y;
              const detachThreshold = 0.56; // ~32 deg: gravity along tilted lid plane overcomes rim friction
              if (bin.tilt > detachThreshold || bin.shattered || (Math.abs(omega) > 6.5 && bin.tilt > 0.24)) {
                b.seatedOnBin = null;
                b._spillIgnoreCont = bin;
                b._spillIgnoreTimer = 0.32;
                // Continuous in-place release: ZERO teleport, ZERO fake upward pop, gentle slip along tilted rim tangent
                const slip = 0.22;
                const ct = Math.cos(bin.tilt), st = Math.sin(bin.tilt);
                b.vel.set(
                  bin.vel.x + vrx + slip * ct * dirX,
                  Math.min(0.02, bin.vel.y + vry - slip * st),
                  bin.vel.z + vrz + slip * ct * dirZ
                );
                b.tiltVel = omega * 0.72;
                b.onSurface = false;
              } else {
                b.vel.set(bin.vel.x + vrx, bin.vel.y + vry, bin.vel.z + vrz);
                b.tiltVel = omega;
                continue;
              }
            }

            if (b._spillIgnoreTimer > 0) {
              b._spillIgnoreTimer -= h;
              if (b._spillIgnoreTimer <= 0) { b._spillIgnoreTimer = 0; b._spillIgnoreCont = null; }
            }
            if (b._spillGraceTimer > 0) {
              b._spillGraceTimer -= h;
              if (b._spillGraceTimer <= 0) { b._spillGraceTimer = 0; b._spilledFrom = null; }
            }
            const prevX = b.pos.x, prevY = b.pos.y, prevZ = b.pos.z;
            b.vel.y -= g * h;
            b.pos.x += b.vel.x * h;
            b.pos.y += b.vel.y * h;
            b.pos.z += b.vel.z * h;

            // Container OBB/AABB Obstacle Resolver (prevents dropped/thrown items clipping through cabinets, shelves & closed doors!)
            let landedOnCol = false;
            if (this.root && Array.isArray(this.root.userData && this.root.userData.colliders)) {
              const rXZ = this._effectiveRadiusXZ(b);
              const hh = this._effectiveHalfH(b);
              const cols = this.root.userData.colliders;
              const inters = (this.root.userData && this.root.userData.interactables) || [];
              if (!this._obsInvRoot) this._obsInvRoot = new T.Matrix4();
              if (!this._obsMat) this._obsMat = new T.Matrix4();
              if (!this._obsBox) this._obsBox = new T.Box3();
              if (!this._obsHalf) this._obsHalf = new T.Vector3();
              if (!this._obsCenter) this._obsCenter = new T.Vector3();
              this.root.updateMatrixWorld(true);
              this._obsInvRoot.copy(this.root.matrixWorld).invert();
              for (let ci = 0; ci < cols.length; ci++) {
                const c = cols[ci];
                if (!c || c.isDynamicBody || c.kind === 'trigger' || (!c.size && !(Array.isArray(c.box) && c.box.length === 6))) continue;
                // Skip open doors that have slid/swung open
                if (c.linkedInteractable) {
                  const li = inters.find((x) => x.id === c.linkedInteractable);
                  if (li && li.type === 'hinge' && (li.value || 0) > 0.45) continue;
                }
                let lMinX, lMaxX, lMinY, lMaxY, lMinZ, lMaxZ;
                if (Array.isArray(c.size) && c.size.length === 3) {
                  const sz = c.size;
                  const ctr = c.center || [0, 0, 0];
                  lMinX = ctr[0] - sz[0] * 0.5; lMaxX = ctr[0] + sz[0] * 0.5;
                  lMinY = ctr[1] - sz[1] * 0.5; lMaxY = ctr[1] + sz[1] * 0.5;
                  lMinZ = ctr[2] - sz[2] * 0.5; lMaxZ = ctr[2] + sz[2] * 0.5;
                } else {
                  [lMinX, lMaxX, lMinY, lMaxY, lMinZ, lMaxZ] = c.box;
                }
                let minX, maxX, minY, maxY, minZ, maxZ;
                const bindNode = c.node || c.bindTo;
                if (bindNode && bindNode.matrixWorld) {
                  bindNode.updateMatrixWorld(true);
                  this._obsMat.multiplyMatrices(this._obsInvRoot, bindNode.matrixWorld);
                  this._obsBox.min.set(lMinX, lMinY, lMinZ);
                  this._obsBox.max.set(lMaxX, lMaxY, lMaxZ);
                  this._obsBox.applyMatrix4(this._obsMat);
                  minX = this._obsBox.min.x; maxX = this._obsBox.max.x;
                  minY = this._obsBox.min.y; maxY = this._obsBox.max.y;
                  minZ = this._obsBox.min.z; maxZ = this._obsBox.max.z;
                } else {
                  minX = lMinX; maxX = lMaxX;
                  minY = lMinY; maxY = lMaxY;
                  minZ = lMinZ; maxZ = lMaxZ;
                }
                // Check 3D overlap with body [pos.x ± rXZ, pos.y ± hh, pos.z ± rXZ]
                const ox = Math.min(b.pos.x + rXZ, maxX) - Math.max(b.pos.x - rXZ, minX);
                const oy = Math.min(b.pos.y + hh,  maxY) - Math.max(b.pos.y - hh,  minY);
                const oz = Math.min(b.pos.z + rXZ, maxZ) - Math.max(b.pos.z - rXZ, minZ);
                if (ox > 0 && oy > 0 && oz > 0) {
                  // Center-of-mass over supporting top surface: once CoM crosses the edge, item MUST tip & fall off!
                  const comOverTop = b.pos.x >= minX && b.pos.x <= maxX && b.pos.z >= minZ && b.pos.z <= maxZ;
                  // Top landing (shelf / cabinet roof / counter top / drawer inner floor)
                  if (prevY - hh >= maxY - 0.065 && b.vel.y <= 0.08 && comOverTop) {
                    const impactDown = -b.vel.y;
                    b.pos.y = maxY + hh;
                    if (b.vel.y < -0.65) b.vel.y = -b.vel.y * (b.restitution * 0.42);
                    else b.vel.y = 0;
                    if (impactDown > 0.35) {
                      b.vel.x *= 0.82;
                      b.vel.z *= 0.82;
                    }
                    b.onSurface = true;
                    landedOnCol = true;
                    let supOpenFn = null;
                    let supLabel = c.id || '固定台面';
                    if (bindNode) {
                      const liMatch = inters.find((x) => x && x.node === bindNode);
                      if (liMatch) {
                        supOpenFn = () => (liMatch.value || 0) > 0.35;
                        supLabel = liMatch.label || supLabel;
                      }
                    }
                    b._lastSupport = {
                      colId: c.id || '',
                      label: supLabel,
                      parentNode: bindNode || null,
                      maxY, minX, maxX, minZ, maxZ,
                      openFn: supOpenFn,
                    };
                  } else if (prevY - hh >= maxY - 0.045 && b.vel.y <= 0.12 && !comOverTop) {
                    // CoM has crossed past the table/shelf edge: tip naturally and slip straight off the lip!
                    if (!b.flatBody && b.meta.shape !== 'sphere') {
                      b.tiltVel += 7.5 * h;
                    }
                    const ex = b.pos.x < minX ? -1 : (b.pos.x > maxX ? 1 : 0);
                    const ez = b.pos.z < minZ ? -1 : (b.pos.z > maxZ ? 1 : 0);
                    if (ex !== 0) b.vel.x += ex * 0.85 * h;
                    if (ez !== 0) b.vel.z += ez * 0.85 * h;
                  } else if (prevY + hh <= minY + 0.045 && b.vel.y > 0) {
                    // Underside hit (ceiling / shelf bottom)
                    b.pos.y = minY - hh;
                    b.vel.y = -b.vel.y * 0.25;
                  } else if (ox <= oz) {
                    // Push out along X
                    const sgn = (prevX >= (minX + maxX) * 0.5) ? 1 : -1;
                    b.pos.x = sgn > 0 ? (maxX + rXZ + 0.001) : (minX - rXZ - 0.001);
                    if (b.vel.x * sgn < 0) b.vel.x = -b.vel.x * Math.max(0.22, b.restitution);
                  } else {
                    // Push out along Z
                    const sgn = (prevZ >= (minZ + maxZ) * 0.5) ? 1 : -1;
                    b.pos.z = sgn > 0 ? (maxZ + rXZ + 0.001) : (minZ - rXZ - 0.001);
                    if (b.vel.z * sgn < 0) b.vel.z = -b.vel.z * Math.max(0.22, b.restitution);
                  }
                }
              }
            }

            if (s.backRailZ !== null && b.pos.y < s.tableTopY + s.backRailH + b.meta.halfH && b.pos.y > s.tableTopY - 0.05) {
              const rXZ = this._effectiveRadiusXZ(b);
              if (b.pos.z - rXZ < s.backRailZ && b.pos.x >= s.minX && b.pos.x <= s.maxX) {
                b.pos.z = s.backRailZ + rXZ;
                if (b.vel.z < 0) b.vel.z = -b.vel.z * 0.25;
              }
            }

            if (!s.noTable && s.tableTopY > 0.02 && b.pos.y >= s.tableTopY - 0.05 && b.pos.y < s.tableTopY + b.meta.halfH + 0.06) {
              if (!this.isOverTable(b.pos.x, b.pos.z)) {
                if (!b.flatBody && b.meta.shape !== 'sphere') b.tiltVel += 7.5 * h;
                const ex = b.pos.x < s.minX ? -1 : (b.pos.x > s.maxX ? 1 : 0);
                const ez = b.pos.z < s.minZ ? -1 : (b.pos.z > s.maxZ ? 1 : 0);
                if (ex !== 0) b.vel.x += ex * 0.85 * h;
                if (ez !== 0) b.vel.z += ez * 0.85 * h;
              }
            }

            if (b.flatBody) {
              b.rollAng = 0;
              if (b.tilt > 0.005 || Math.abs(b.tiltVel) > 0.02) {
                if (b.onSurface) {
                  // Smooth flat-clatter settle upon landing (no 1-frame snap!)
                  const flatAcc = -46.0 * b.tilt - 11.5 * b.tiltVel;
                  b.tiltVel += flatAcc * h;
                  b.tilt += b.tiltVel * h;
                  if (b.tilt < 0) {
                    b.tilt = 0;
                    b.tiltVel = -b.tiltVel * 0.16;
                    if (Math.abs(b.tiltVel) < 0.08) b.tiltVel = 0;
                  }
                  if (b.tilt < 0.008 && Math.abs(b.tiltVel) < 0.08) {
                    b.tilt = 0; b.tiltVel = 0;
                  }
                } else {
                  // Airborne detached lid preserves its natural tilt & gentle angular momentum
                  b.tiltVel *= Math.pow(0.62, h);
                  b.tilt = Math.max(0, Math.min(Math.PI * 0.46, b.tilt + b.tiltVel * h));
                }
              }
            } else if (b.meta.shape !== 'sphere') {
              const baseHalfSpan = b.meta.shape === 'box'
                ? Math.min(b.meta.halfX, b.meta.halfZ) * 0.85
                : b.meta.radius * 0.85;
              const critTilt = Math.min(0.62, Math.atan2(baseHalfSpan, Math.max(0.04, b.meta.halfH)));
              const maxTilt = b.maxTipTilt || (Math.PI * 0.5);
              if (b.tilt > 0.005 || Math.abs(b.tiltVel) > 0.01) {
                // Exact flat-base rigid-body pivot mechanics around bottom edge (mass cancels out!):
                // lever = R_base*cos(tilt) - H*sin(tilt): huge restoring torque even at small tilt -> crisp heavy slam-back, ZERO slow-mo!
                const H = Math.max(0.08, b.meta.halfH);
                const R = Math.max(0.05, baseHalfSpan);
                const lever = R * Math.cos(b.tilt) - H * Math.sin(b.tilt);
                const I_norm = 1.25 * H * H + R * R; // I / m around bottom rim
                const restoring = -(g * lever) / Math.max(0.02, I_norm);
                b.tiltVel += restoring * h;
                b.tiltVel *= Math.pow(0.82, h);
                b.tilt += b.tiltVel * h;
                if (b.tilt < 0) {
                  b.tilt = 0;
                  b.tiltVel = -b.tiltVel * 0.12;
                  if (Math.abs(b.tiltVel) < 0.12) b.tiltVel = 0;
                  if (b.isWheel) b._wheelTargetStanding = false;
                } else if (b.tilt > maxTilt) {
                  b.tilt = maxTilt;
                  b.tiltVel = -b.tiltVel * 0.10;
                  if (Math.abs(b.tiltVel) < 0.12) b.tiltVel = 0;
                }
              }
            }

            // Solid 3D table-body side-wall collision: items below tabletop cannot pass through the table!
            const effH = this._effectiveHalfH(b);
            const rXZ = this._effectiveRadiusXZ(b);
            if (!s.noTable && (b.pos.y - effH) < s.tableTopY - 0.05) {
              const exMinX = s.minX - rXZ, exMaxX = s.maxX + rXZ;
              const exMinZ = s.minZ - rXZ, exMaxZ = s.maxZ + rXZ;
              if (b.pos.x > exMinX && b.pos.x < exMaxX && b.pos.z > exMinZ && b.pos.z < exMaxZ) {
                const dL = b.pos.x - exMinX, dR = exMaxX - b.pos.x;
                const dB = b.pos.z - exMinZ, dF = exMaxZ - b.pos.z;
                const mD = Math.min(dL, dR, dB, dF);
                if (mD === dL) { b.pos.x = exMinX; if (b.vel.x > 0) b.vel.x = -b.vel.x * 0.3; }
                else if (mD === dR) { b.pos.x = exMaxX; if (b.vel.x < 0) b.vel.x = -b.vel.x * 0.3; }
                else if (mD === dB) { b.pos.z = exMinZ; if (b.vel.z > 0) b.vel.z = -b.vel.z * 0.3; }
                else { b.pos.z = exMaxZ; if (b.vel.z < 0) b.vel.z = -b.vel.z * 0.3; }
              }
            }

            // Open-top bin catching (e.g. tossing paperWad/newspaper/bottle into open trashBin/polyBin/streetBin)
            if (s.catchBins && s.catchBins.length > 0 && b.canPickup) {
              for (let bi = 0; bi < s.catchBins.length; bi++) {
                const bin = s.catchBins[bi];
                const dBin = Math.hypot(b.pos.x - bin.x, b.pos.z - bin.z);
                const isOpen = typeof bin.isOpen === 'function' ? bin.isOpen() : true;
                if (b.caughtInBin === bin) {
                  // Keep inside bin cavity
                  const maxInR = Math.max(0.03, bin.r - b.meta.radius);
                  if (dBin > maxInR && dBin > 1e-4) {
                    const nx = (b.pos.x - bin.x) / dBin, nz = (b.pos.z - bin.z) / dBin;
                    b.pos.x = bin.x + nx * maxInR;
                    b.pos.z = bin.z + nz * maxInR;
                    b.vel.x *= -0.25; b.vel.z *= -0.25;
                  }
                  if (b.pos.y < bin.bottomY + effH) {
                    b.pos.y = bin.bottomY + effH;
                    b.vel.y = 0; b.vel.x *= 0.5; b.vel.z *= 0.5;
                    b.onSurface = true; b.wasThrown = false;
                  }
                } else if (dBin < bin.r * 0.92 && b.vel.y <= 0.4 && b.pos.y <= bin.mouthY + 0.10 && b.pos.y >= bin.mouthY - 0.16) {
                  if (isOpen) {
                    b.caughtInBin = bin;
                    b.wasThrown = false;
                    b.vel.x *= 0.35; b.vel.z *= 0.35;
                    if (this.onEventToast) this.onEventToast(`🎯 精准投进「${bin.label}」！`);
                  } else if (b.pos.y <= bin.mouthY + effH) {
                    // Bounce off closed lid!
                    b.pos.y = bin.mouthY + effH;
                    b.vel.y = Math.max(0.45, Math.abs(b.vel.y) * 0.35);
                    if (this.onEventToast && b.wasThrown) this.onEventToast(`「${bin.label}」盖子合着，先按 E 掀开盖子再投！`);
                    b.wasThrown = false;
                  }
                }
              }
            }

            // Surface contact (tabletop or high-friction floor y=0)
            const curSurfY = (this.isOverTable(b.pos.x, b.pos.z) && (b.pos.y - effH) >= s.tableTopY - 0.08)
              ? s.tableTopY : 0;
            const minY = curSurfY + effH;
            const inGroundContact = landedOnCol || (b.pos.y <= minY) || (!b.wasThrown && b.pos.y <= minY + 0.09 && b.vel.y <= 0.15);
            if (b.pos.y <= minY) {
              const impactVy = -b.vel.y;
              b.pos.y = minY;

              // Check fragile shatter / splat on hard throw/drop impact!
              if (b.fragileKind !== 'none' && ((b.wasThrown && impactVy > 0.65) || impactVy > 2.85)) {
                toShatter.push({ body: b, surfY: curSurfY });
                b.shattered = true;
                continue;
              }

              if (impactVy > 0.55) {
                b.vel.y = impactVy * b.restitution;
                if (impactVy > 1.4 && step === 0) {
                  this.fx.spawn('dust', new T.Vector3(b.pos.x, curSurfY + 0.01, b.pos.z), 0xe8e0cc, 5);
                }
                if (b.meta.shape !== 'sphere' && !b.flatBody && impactVy > 1.1) {
                  b.tiltVel += (Math.random() - 0.5) * 2.5;
                }
              } else {
                b.vel.y = 0;
                b.wasThrown = false;
              }
              b.onSurface = true;
              b._lastSupport = null;
            } else if (!landedOnCol) {
              b.onSurface = false;
              b._lastSupport = null;
            }
            if (inGroundContact) {
              // Always apply rough-concrete floor friction during grounding AND tipping pivot (ZERO air-gliding!)
              const onFloor = curSurfY < 0.05;
              const spdXZ = Math.hypot(b.vel.x, b.vel.z);
              if (spdXZ > 1e-4) {
                if (b.meta.shape === 'cylinder' && b.tilt >= (b.isWheel ? 1.32 : 1.0) && b.rollable) {
                  const axLen = Math.hypot(b.tiltDirX, b.tiltDirZ) || 1;
                  const ux = b.tiltDirX / axLen, uz = b.tiltDirZ / axLen;
                  const rx = -uz, rz = ux;
                  const vPar = b.vel.x * ux + b.vel.z * uz;
                  const vPerp = b.vel.x * rx + b.vel.z * rz;
                  const lf = this._getLiquidFillState(b);
                  const muAxial = Math.max(0.62, (b.muSlide || 0.56) * 1.18);
                  // Real liquid-fill rolling resistance:
                  // - Empty (0%): 1.00x muRoll (natural light coast)
                  // - Half-full (50%): 2.15x muRoll (internal free-surface sloshing dissipates energy -> brakes hard!)
                  // - Full (100%): 0.52x muRoll (zero slosh + huge coupled momentum -> heavy, slow-to-stop inertia!)
                  const baseMuRoll = Math.max(0.12, b.muRoll || 0.16);
                  const muRoll = baseMuRoll * (1.0 + lf.slosh * 1.15 - lf.fillFrac * (1.0 - lf.slosh) * 0.48);
                  const sPar = Math.max(0, Math.abs(vPar) - muAxial * g * h);
                  const sPerp = Math.max(0, Math.abs(vPerp) - muRoll * g * h);
                  const nPar = (vPar >= 0 ? 1 : -1) * (sPar < 0.02 ? 0 : sPar);
                  let nPerp = (vPerp >= 0 ? 1 : -1) * (sPerp < 0.015 ? 0 : sPerp);
                  if ((b._beingPushed || 0) > 0) b._beingPushed = Math.max(0, b._beingPushed - h);
                  // Half-full liquid sloshing back-and-forth rock ONLY after player stops pushing & roll slows down!
                  if (lf.slosh > 0.2 && !(b._beingPushed > 0) && (b._sloshAmp || 0) > 0.025 && Math.abs(nPerp) < 0.18) {
                    b._sloshPhase = (b._sloshPhase || 0) + 8.5 * h;
                    b._sloshAmp *= Math.pow(0.36, h);
                    nPerp = -Math.sin(b._sloshPhase) * b._sloshAmp * (b._sloshSign || 1);
                  } else if (lf.slosh <= 0.2) {
                    b._sloshAmp = 0;
                  }
                  b.vel.x = nPar * ux + nPerp * rx;
                  b.vel.z = nPar * uz + nPerp * rz;
                  if (Math.abs(nPerp) > 0.006) {
                    b.rollAng += (nPerp * h) / Math.max(0.025, b.meta.radius);
                  }
                } else if (b.meta.shape === 'sphere') {
                  const muSph = Math.max(0.25, b.muRoll || 0.28);
                  let newSpd = Math.max(0, spdXZ - muSph * g * h);
                  if (newSpd < 0.02) newSpd = 0;
                  const sc = newSpd / spdXZ;
                  b.vel.x *= sc; b.vel.z *= sc;
                  if (newSpd > 0.01) {
                    b.rollAng += (newSpd * h) / Math.max(0.025, b.meta.radius);
                    b.tiltDirX = b.vel.x / newSpd;
                    b.tiltDirZ = b.vel.z / newSpd;
                  }
                } else {
                  const muSlide = onFloor ? Math.max(0.35, b.muSlide || 0.55) : Math.max(0.30, (b.muSlide || 0.50) * 0.85);
                  let newSpd = Math.max(0, spdXZ - muSlide * g * h);
                  if (newSpd < 0.02) newSpd = 0;
                  const sc = newSpd / spdXZ;
                  b.vel.x *= sc; b.vel.z *= sc;
                }
              }
              if (Math.hypot(b.vel.x, b.vel.z) < 0.03 && !((b._sloshAmp || 0) > 0.025)) { b.vel.x = 0; b.vel.z = 0; }
              if (Math.abs(b.tiltVel) < 0.06 && (b.tilt < 0.02 || Math.abs(b.tilt - (b.maxTipTilt || Math.PI * 0.5)) < 0.02)) {
                b.tiltVel = 0;
              }
            }

            // Clamp speed & strictly contain inside the 2.35m studio plinth!
            const curSpd = Math.hypot(b.vel.x, b.vel.z);
            if (curSpd > 3.8) {
              b.vel.x *= 3.8 / curSpd;
              b.vel.z *= 3.8 / curSpd;
            }
            const maxR = 2.18 - b.meta.radius;
            const rArena = Math.hypot(b.pos.x, b.pos.z);
            if (rArena > maxR && rArena > 1e-4) {
              const nx = b.pos.x / rArena, nz = b.pos.z / rArena;
              b.pos.x = nx * maxR;
              b.pos.z = nz * maxR;
              const vRad = b.vel.x * nx + b.vel.z * nz;
              if (vRad > 0) {
                b.vel.x -= 1.25 * vRad * nx;
                b.vel.z -= 1.25 * vRad * nz;
              }
            }
          }

          // Coupled container-content physics & exterior container wall collision
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered || b.container) continue;
            const effH = this._effectiveHalfH(b);

            if (b.inContainer) {
              const cont = b.inContainer;
              const cdx = cont.pos.x - cont.prevPos.x;
              const cdz = cont.pos.z - cont.prevPos.z;
              const cax = (cont.vel.x - cont.prevVel.x) / h;
              const caz = (cont.vel.z - cont.prevVel.z) / h;
              const aMag = Math.hypot(cax, caz);

              // Spill out strictly ALONG container's tip direction (out of the open top mouth, NEVER backward!)
              if (cont.tilt > 0.78 && (cont.isLidOpen() || cont.tilt > 0.96)) {
                if (!cont.isLidOpen() && cont.container.lidInter) {
                  this.animateHinge(cont.container.lidInter, 0.90, 0.25);
                }
                const tdLen = Math.hypot(cont.tiltDirX, cont.tiltDirZ) || 1;
                const tdx = cont.tiltDirX / tdLen;
                const tdz = cont.tiltDirZ / tdLen;
                const px = -tdz, pz = tdx;
                // Project current bottle offset into (tipDir, perpDir) frame
                const relX = b.pos.x - cont.pos.x;
                const relZ = b.pos.z - cont.pos.z;
                const depthAlong = relX * tdx + relZ * tdz;
                const latOff = relX * px + relZ * pz;
                const mouthSpan = (cont.container.wallH || cont.meta.halfH * 2) * 0.62 * Math.sin(cont.tilt);
                const minForward = Math.max(0.14, mouthSpan) + Math.max(0, depthAlong * 0.65);
                if (depthAlong < minForward) {
                  const shiftF = minForward - depthAlong;
                  b.pos.x += tdx * shiftF;
                  b.pos.z += tdz * shiftF;
                }
                b.inContainer = null;
                b._spillIgnoreCont = cont;
                b._spillIgnoreTimer = 0.30;
                b._spilledFrom = cont;
                b._spillDirX = tdx;
                b._spillDirZ = tdz;
                b._spillGraceTimer = 0.95;
                b.wasThrown = false;
                const contFwdV = Math.max(0, cont.vel.x * tdx + cont.vel.z * tdz);
                const spillFwd = 1.25 + Math.min(0.75, Math.abs(cont.tiltVel) * 0.26) + (depthAlong > 0 ? 0.28 : 0.0) + Math.random() * 0.32;
                const spillLat = Math.max(-0.55, Math.min(0.55, latOff * 1.45 + (Math.random() - 0.5) * 0.28));
                b.vel.x = tdx * (contFwdV * 0.55 + spillFwd) + px * spillLat;
                b.vel.z = tdz * (contFwdV * 0.55 + spillFwd) + pz * spillLat;
                b.vel.y = Math.max(0.20, 0.22 + Math.random() * 0.18);
                // Orient falling bottle in a natural forward fan along tipDir
                const fanAng = Math.max(-0.38, Math.min(0.38, latOff * 1.6 + (Math.random() - 0.5) * 0.25));
                const cf = Math.cos(fanAng), sf = Math.sin(fanAng);
                b.tiltDirX = tdx * cf - tdz * sf;
                b.tiltDirZ = tdx * sf + tdz * cf;
                b.tiltVel += 2.8 + Math.random() * 1.4;
                if (b.tilt < 0.32) b.tilt = 0.32;
                continue;
              }

              // Carry with container translation + inertia lag + rattle!
              b.pos.x += cdx;
              b.pos.z += cdz;
              b.vel.x -= cax * h * 0.68;
              b.vel.z -= caz * h * 0.68;
              if (aMag > 0.45) {
                const invA = 1 / aMag;
                b.tiltDirX = -cax * invA;
                b.tiltDirZ = -caz * invA;
                b.tiltVel += Math.min(5.2, aMag * 0.38) * h * 16;
                if (b.tilt < 0.06) b.tilt = 0.06;
              }
              // Clamp inside container inner cavity using exact Three.js right-handed +Y local coords
              const locP = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
              const locV = worldToLocalXZ(b.vel.x, b.vel.z, cont.yaw);
              let lx = locP.x, lz = locP.z, nlvx = locV.x, nlvz = locV.z;
              const inMinX = b.cellBounds
                ? (b.cellBounds.minX + b.meta.radius)
                : -(cont.container.halfX - cont.container.wallT - b.meta.radius);
              const inMaxX = b.cellBounds
                ? (b.cellBounds.maxX - b.meta.radius)
                : (cont.container.halfX - cont.container.wallT - b.meta.radius);
              const inMinZ = b.cellBounds
                ? (b.cellBounds.minZ + b.meta.radius)
                : -(cont.container.halfZ - cont.container.wallT - b.meta.radius);
              const inMaxZ = b.cellBounds
                ? (b.cellBounds.maxZ - b.meta.radius)
                : (cont.container.halfZ - cont.container.wallT - b.meta.radius);
              const cMinX = Math.min(inMinX, (inMinX + inMaxX) * 0.5);
              const cMaxX = Math.max(inMaxX, (inMinX + inMaxX) * 0.5);
              const cMinZ = Math.min(inMinZ, (inMinZ + inMaxZ) * 0.5);
              const cMaxZ = Math.max(inMaxZ, (inMinZ + inMaxZ) * 0.5);
              if (lx < cMinX) { lx = cMinX; if (nlvx < 0) { nlvx = -nlvx * 0.35; b.tiltVel += 1.2; } }
              else if (lx > cMaxX) { lx = cMaxX; if (nlvx > 0) { nlvx = -nlvx * 0.35; b.tiltVel += 1.2; } }
              if (lz < cMinZ) { lz = cMinZ; if (nlvz < 0) { nlvz = -nlvz * 0.35; b.tiltVel += 1.2; } }
              else if (lz > cMaxZ) { lz = cMaxZ; if (nlvz > 0) { nlvz = -nlvz * 0.35; b.tiltVel += 1.2; } }
              if (cont.container.innerBottomR) {
                const maxInR = Math.max(0.02, cont.container.innerBottomR - cont.container.wallT - b.meta.radius);
                const rLoc = Math.hypot(lx, lz);
                if (rLoc > maxInR && rLoc > 1e-5) {
                  const sc = maxInR / rLoc;
                  lx *= sc; lz *= sc;
                  nlvx *= -0.25; nlvz *= -0.25;
                }
              }
              const wP = localToWorldXZ(lx, lz, cont.yaw);
              const wV = localToWorldXZ(nlvx, nlvz, cont.yaw);
              b.pos.x = cont.pos.x + wP.x;
              b.pos.z = cont.pos.z + wP.z;
              b.vel.x = wV.x;
              b.vel.z = wV.z;

              // Crate walls / divider slats brace upright bottles so they rattle & sway (<= 11 deg) without clipping through slats
              if (b.meta.shape !== 'sphere') {
                b.tiltVel -= b.tilt * 18.0 * h;
                b.tiltVel *= Math.pow(0.15, h);
                if (b.tilt > 0.19) { b.tilt = 0.19; if (b.tiltVel > 0) b.tiltVel *= -0.3; }
                if (b.tilt < 0) { b.tilt = 0; b.tiltVel = 0; }
              }

              // Seat on container's inner floor
              const contFloorY = (cont.pos.y - cont.meta.halfH) + cont.container.floorOffset;
              if (b.pos.y < contFloorY + effH) {
                b.pos.y = contFloorY + effH;
                if (b.vel.y < 0) b.vel.y = 0;
                b.onSurface = true;
                b.wasThrown = false;
                const rvx = b.vel.x - cont.vel.x, rvz = b.vel.z - cont.vel.z;
                const damp = Math.pow(0.08, h);
                b.vel.x = cont.vel.x + rvx * damp;
                b.vel.z = cont.vel.z + rvz * damp;
              }
            } else {
              // Loose item colliding with EXTERIOR walls (or dropping into open top) of dynamic containers
              for (let ci = 0; ci < this.bodies.length; ci++) {
                const cont = this.bodies[ci];
                if (!cont.container || cont.shattered || cont.tilt >= 0.35) continue;
                if (b._spillIgnoreCont === cont || b.seatedOnBin === cont || b._lidArcAnim || b.isLidFor) continue;
                const locE = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
                const lx = locE.x, lz = locE.z;
                const hx = cont.container.halfX + b.meta.radius;
                const hz = cont.container.halfZ + b.meta.radius;
                const contBottomY = cont.pos.y - cont.meta.halfH;
                const contTopY = contBottomY + cont.container.wallH;

                if (Math.abs(lx) < hx && Math.abs(lz) < hz) {
                  const inTopOpening = Math.abs(lx) < cont.container.halfX - 0.015 && Math.abs(lz) < cont.container.halfZ - 0.015;
                  const frontSlotHit = !!(cont.container.frontSlot && b.canPickup && cont.tilt < 0.35
                      && Math.abs(lx) < cont.container.halfX - 0.02 && lz > -0.02 && lz < hz
                      && b.pos.y >= contTopY - 0.24 && b.pos.y <= contTopY + 0.06);
                  if (!b.isLidFor && (frontSlotHit || (b.canPickup && cont.tilt < 0.35 && cont.isLidOpen()
                      && inTopOpening
                      && b.pos.y >= contTopY - 0.08 && b.pos.y <= contTopY + 0.14 && b.vel.y <= 0.35))) {
                    b.inContainer = cont;
                    b.wasThrown = false;
                    b.vel.x *= 0.30; b.vel.z *= 0.30;
                    if (frontSlotHit) {
                      const wIn = localToWorldXZ(Math.max(-cont.container.halfX + 0.06, Math.min(cont.container.halfX - 0.06, lx)), 0, cont.yaw);
                      b.pos.x = cont.pos.x + wIn.x;
                      b.pos.z = cont.pos.z + wIn.z;
                    }
                    if (this.onEventToast) this.onEventToast(`🎯 精准投进「${cont.label}」！`);
                    break;
                  }
                  if (b.canPickup && cont.tilt < 0.35 && !cont.isLidOpen()
                      && Math.abs(lx) < cont.container.halfX && Math.abs(lz) < cont.container.halfZ
                      && b.pos.y - effH <= contTopY + 0.04 && b.pos.y >= contTopY - 0.08 && b.vel.y < 0) {
                    b.pos.y = contTopY + effH + 0.012;
                    b.vel.y = Math.max(0.45, Math.abs(b.vel.y) * 0.38);
                    if (this.onEventToast && b.wasThrown) {
                      this.onEventToast(`「${cont.label}」盖子合着，先按 E 掀开盖子再投！`);
                    }
                    b.wasThrown = false;
                    break;
                  }
                  if (b.pos.y - effH < contTopY && b.pos.y + effH > contBottomY) {
                    const penX = hx - Math.abs(lx);
                    const penZ = hz - Math.abs(lz);
                    let nlx = lx, nlz = lz, lnx = 0, lnz = 0;
                    if (penX < penZ) {
                      lnx = lx >= 0 ? 1 : -1;
                      nlx = lnx * (hx + 0.003);
                    } else {
                      lnz = lz >= 0 ? 1 : -1;
                      nlz = lnz * (hz + 0.003);
                    }
                    const wPE = localToWorldXZ(nlx, nlz, cont.yaw);
                    b.pos.x = cont.pos.x + wPE.x;
                    b.pos.z = cont.pos.z + wPE.z;
                    const wNE = localToWorldXZ(lnx, lnz, cont.yaw);
                    const wnx = wNE.x, wnz = wNE.z;
                    const vn = b.vel.x * wnx + b.vel.z * wnz;
                    if (vn < 0) {
                      b.vel.x -= 1.35 * vn * wnx;
                      b.vel.z -= 1.35 * vn * wnz;
                    }
                  }
                }
              }
            }
          }

          // Sync transforms before pairwise support collision so _supportXZ uses exact current orientation
          for (let i = 0; i < this.bodies.length; i++) {
            if (!this.bodies[i].shattered && !this.bodies[i].mountedOn) { if (this.bodies[i].shelvedIn) this._syncShelvedTransform(this.bodies[i]); else this._syncTransform(this.bodies[i]); }
          }
          // Pairwise rigid body collision (2 iterations per substep for crisp zero-clipping separation!)
          for (let iter = 0; iter < 2; iter++)
          for (let i = 0; i < this.bodies.length; i++) {
            const a = this.bodies[i];
            if (a.shattered || a._lidArcAnim) continue;
            const ha = this._effectiveHalfH(a);
            for (let j = i + 1; j < this.bodies.length; j++) {
              const b = this.bodies[j];
              if (b.shattered || b._lidArcAnim) continue;
              if (a.immovable && b.immovable) continue;
              if (a.inContainer === b || b.inContainer === a) continue;
              if (a.seatedOnBin === b || b.seatedOnBin === a) continue;
              if ((a.shelvedIn && b.shelvedIn) || a.mountedOn || b.mountedOn) continue;
              // 04_SPECIAL_INTERACTION_SPEC §5.16: Portable container docked items are rigidly fixed with ZERO collision!
              if ((a.shelvedIn && (a.shelvedIn.isPortableDocked || a.shelvedIn.parentBoxBody)) ||
                  (b.shelvedIn && (b.shelvedIn.isPortableDocked || b.shelvedIn.parentBoxBody))) continue;
              if (a._spillIgnoreCont === b || b._spillIgnoreCont === a) continue;
              if ((a.container && a.tilt < 0.35 && !b.container && !b.isLidFor && b.canPickup && b.mass < 0.6)
                  || (b.container && b.tilt < 0.35 && !a.container && !a.isLidFor && a.canPickup && a.mass < 0.6)) continue;
              const hb = this._effectiveHalfH(b);
              if (Math.abs(a.pos.y - b.pos.y) > (ha + hb) + 0.005) continue;

              const dx = b.pos.x - a.pos.x;
              const dz = b.pos.z - a.pos.z;
              const dist = Math.hypot(dx, dz);
              let nx = dist > 1e-5 ? (dx / dist) : 1.0;
              let nz = dist > 1e-5 ? (dz / dist) : 0.0;
              // Directional spill guard: a tipped container must NEVER shove its spilled contents backward through its solid bottom!
              if (b._spilledFrom === a && b._spillGraceTimer > 0 && a.tilt >= 0.70) {
                const sdx = b._spillDirX || 0, sdz = b._spillDirZ || 0;
                if (nx * sdx + nz * sdz < 0.35 && (sdx * sdx + sdz * sdz) > 0.5) {
                  nx = sdx; nz = sdz;
                }
              } else if (a._spilledFrom === b && a._spillGraceTimer > 0 && b.tilt >= 0.70) {
                const sdx = a._spillDirX || 0, sdz = a._spillDirZ || 0;
                if ((-nx) * sdx + (-nz) * sdz < 0.35 && (sdx * sdx + sdz * sdz) > 0.5) {
                  nx = -sdx; nz = -sdz;
                }
              }
              const minD = this._supportXZ(a, nx, nz) + this._supportXZ(b, nx, nz);
              if (dist < minD) {
                const pen = minD - dist;
                const relSpdPre = Math.hypot(b.vel.x - a.vel.x, b.vel.z - a.vel.z);
                // Fixed assets: already-docked items NEVER get knocked loose or overlapped by incoming thrown items!
                if (!this._isFixedAsset()) {
                  if (a.shelvedIn && !b.shelvedIn && relSpdPre > 0.75) {
                    if (!a.shelvedIn.requireDoorOpen || a.shelvedIn.requireDoorOpen()) {
                      if (a.shelvedIn.slotRef && a.shelvedIn.slotRef.occupant === a) a.shelvedIn.slotRef.occupant = null;
                      if (a.attachment && typeof a.attachment.detach === 'function') a.attachment.detach(a);
                      a.shelvedIn = null;
                    }
                  } else if (b.shelvedIn && !a.shelvedIn && relSpdPre > 0.75) {
                    if (!b.shelvedIn.requireDoorOpen || b.shelvedIn.requireDoorOpen()) {
                      if (b.shelvedIn.slotRef && b.shelvedIn.slotRef.occupant === b) b.shelvedIn.slotRef.occupant = null;
                      if (b.attachment && typeof b.attachment.detach === 'function') b.attachment.detach(b);
                      b.shelvedIn = null;
                    }
                  }
                }
                const invMa = (a.immovable || a.shelvedIn) ? 0 : (1 / a.mass);
                const invMb = (b.immovable || b.shelvedIn) ? 0 : (1 / b.mass);
                const invSum = invMa + invMb;
                if (invSum <= 0) continue;

                // v3.3 Slop + Baumgarte relaxed positional separation (ZERO explosive jitter!)
                const slop = 0.002;
                const beta = 0.64;
                const corr = Math.max(0, pen - slop) * beta;
                if (corr > 0) {
                  a.pos.x -= nx * corr * (invMa / invSum);
                  a.pos.z -= nz * corr * (invMa / invSum);
                  b.pos.x += nx * corr * (invMb / invSum);
                  b.pos.z += nz * corr * (invMb / invSum);
                }

                const rvx = b.vel.x - a.vel.x;
                const rvz = b.vel.z - a.vel.z;
                const vn = rvx * nx + rvz * nz;
                if (vn < 0) {
                  // v3.3 Low-speed zero-restitution cutoff (eliminates micro-bounce twitching!)
                  const hitSpeed = -vn;
                  const e = hitSpeed < 0.42 ? 0.0 : 0.16;
                  const imp = -(1 + e) * vn / invSum;
                  a.vel.x -= imp * invMa * nx;
                  a.vel.z -= imp * invMa * nz;
                  b.vel.x += imp * invMb * nx;
                  b.vel.z += imp * invMb * nz;

                  // v3.3 Anti-Snap Lock: NEVER overwrite tiltDir or re-jolt already-tipped bodies (tilt >= 0.35)!
                  if (hitSpeed > 0.48) {
                    if (!b.immovable && !b.flatBody && b.meta.shape !== 'sphere' && b.tilt < 0.35) {
                      if (b.meta.shape === 'box') this._setBoxTiltFromWorldDir(b, nx, nz);
                      else { b.tiltDirX = nx; b.tiltDirZ = nz; }
                      const massRatioB = Math.min(2.0, (a.immovable ? 2.0 : a.mass) / Math.max(0.25, b.mass));
                      b.tiltVel += Math.min(b.meta.shape === 'box' ? 1.6 : 3.6, hitSpeed * (b.meta.shape === 'box' ? 0.85 : 1.6) * Math.sqrt(massRatioB));
                    }
                    if (!a.immovable && !a.flatBody && a.meta.shape !== 'sphere' && a.tilt < 0.35) {
                      if (a.meta.shape === 'box') this._setBoxTiltFromWorldDir(a, -nx, -nz);
                      else { a.tiltDirX = -nx; a.tiltDirZ = -nz; }
                      const massRatioA = Math.min(2.0, (b.immovable ? 2.0 : b.mass) / Math.max(0.25, a.mass));
                      a.tiltVel += Math.min(a.meta.shape === 'box' ? 1.4 : 3.2, hitSpeed * (a.meta.shape === 'box' ? 0.75 : 1.4) * Math.sqrt(massRatioA));
                    }
                  }
                }
              }
            }
          }
          // Post-pairwise inner-cavity clamp: guarantees items inside a container NEVER clip through slats or bottom!
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (b.shattered || !b.inContainer) continue;
            const cont = b.inContainer;
            const locP = worldToLocalXZ(b.pos.x - cont.pos.x, b.pos.z - cont.pos.z, cont.yaw);
            let lx = locP.x, lz = locP.z;
            const inMinX = b.cellBounds ? (b.cellBounds.minX + b.meta.radius) : -(cont.container.halfX - cont.container.wallT - b.meta.radius);
            const inMaxX = b.cellBounds ? (b.cellBounds.maxX - b.meta.radius) : (cont.container.halfX - cont.container.wallT - b.meta.radius);
            const inMinZ = b.cellBounds ? (b.cellBounds.minZ + b.meta.radius) : -(cont.container.halfZ - cont.container.wallT - b.meta.radius);
            const inMaxZ = b.cellBounds ? (b.cellBounds.maxZ - b.meta.radius) : (cont.container.halfZ - cont.container.wallT - b.meta.radius);
            const cMinX = Math.min(inMinX, (inMinX + inMaxX) * 0.5);
            const cMaxX = Math.max(inMaxX, (inMinX + inMaxX) * 0.5);
            const cMinZ = Math.min(inMinZ, (inMinZ + inMaxZ) * 0.5);
            const cMaxZ = Math.max(inMaxZ, (inMinZ + inMaxZ) * 0.5);
            lx = Math.max(cMinX, Math.min(cMaxX, lx));
            lz = Math.max(cMinZ, Math.min(cMaxZ, lz));
            if (cont.container.innerBottomR) {
              const maxInR = Math.max(0.02, cont.container.innerBottomR - cont.container.wallT - b.meta.radius);
              const rLoc = Math.hypot(lx, lz);
              if (rLoc > maxInR && rLoc > 1e-5) {
                const sc = maxInR / rLoc;
                lx *= sc; lz *= sc;
              }
            }
            const wP = localToWorldXZ(lx, lz, cont.yaw);
            b.pos.x = cont.pos.x + wP.x;
            b.pos.z = cont.pos.z + wP.z;
            const contFloorY = (cont.pos.y - cont.meta.halfH) + cont.container.floorOffset;
            const effH2 = this._effectiveHalfH(b);
            if (b.pos.y < contFloorY + effH2) b.pos.y = contFloorY + effH2;
          }
        }

        // Execute queued shatters safely outside substep loop
        for (let k = 0; k < toShatter.length; k++) {
          toShatter[k].body.shattered = false;
          this.shatterBody(toShatter[k].body, toShatter[k].surfY);
        }

        if (this._isFixedAsset()) {
          for (let i = 0; i < this.bodies.length; i++) {
            const b = this.bodies[i];
            if (!b.shattered && !b.shelvedIn) this._tryAutoDockOnFixedAsset(b, clampedDt);
          }
        }
        let anyMoving = false;
        for (let i = 0; i < this.bodies.length; i++) {
          const b = this.bodies[i];
          if (b.mountedOn) continue; // Mounted vehicle cargo transform is owned by VehiclePhysics.syncMountedCargo!
          if (b.shelvedIn) this._syncShelvedTransform(b);
          else this._syncTransform(b);
          if (b.vel.lengthSq() > 0.002 || Math.abs(b.tiltVel) > 0.02) anyMoving = true;
        }
        if (anyMoving && window.__hkStudio && typeof window.__hkStudio.refreshColliders === 'function') {
          this._colRefreshAccum = (this._colRefreshAccum || 0) + dt;
          if (this._colRefreshAccum > 0.06) {
            this._colRefreshAccum = 0;
            window.__hkStudio.refreshColliders();
          }
        }
      }
    }

    window.HK.TabletopPhysics = TabletopPhysics;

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
        if (opts.variant !== 'comboScene') return origBottles(parent, opts);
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
        if (opts.variant !== 'comboScene') return origFrozen(parent, opts);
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
        if (opts.variant !== 'comboScene') return origCafe(parent, opts);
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
        if (opts.variant !== 'comboScene') return origProduce(parent, opts);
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

