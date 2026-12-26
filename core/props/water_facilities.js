// core/props/water_facilities.js — Pack 11: 水体设施与微水景包 (v3.1 Standalone)
(function registerWaterFacilitiesBasePack() {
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
  function buildWoodenRowboat(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'riverWasen';
    // When an external scene (e.g. Z06) owns root.position.y for floating/beaching, the asset
    // must never drive boatPiv.position.y or flip between grounded/floating internally.
    const externalFloat = opts.externalFloat === true;
    const tier = HKP.getWearTier(weathering);
    const rnd = _iwRng(seed * 31 + tier * 89);
    const root = HKP.createPropRoot(parent, opts, `prop_woodenrowboat_${variant}_t${tier}`);

    const hullG    = group(root, 0, 0, 0, 'hull');
    const seatsG   = group(root, 0, 0, 0, 'seats');
    const oarsG    = group(root, 0, 0, 0, 'oars');
    const mooringG = group(root, 0, 0, 0, 'mooring');
    const detailsG = group(root, 0, 0, 0, 'details');

    const cedarMat = HKP.makeToonMat({ map: _iwPlankTex(seed, tier, 0x8f6642, 5, false), color: 0xffffff, side: T.DoubleSide });
    const trimMat  = HKP.makeToonMat({ map: _iwPlankTex(seed + 5, tier, 0x573a24, 4, false), color: 0xffffff });
    const postMat  = HKP.makeToonMat({ map: _iwPlankTex(seed + 11, tier, 0x5e4735, 6, true), color: 0xffffff });
    const ironMat  = HKP.makeToonMat({ map: _iwMetalTex(seed + 17, tier, 0x3b4044), color: 0xffffff });
    const brassMat = HKP.makeToonMat({ map: _iwMetalTex(seed + 23, tier, 0xc09b4a), color: 0xffffff });
    const ropeMat  = toon(tier >= 2 ? 0x8a7954 : 0xc6b17a);
    const colliders = [];

    const boatPiv = group(hullG, 0, 0, 0);
    const seatPiv = group(seatsG, 0, 0, 0);
    const oarPiv  = group(oarsG, 0, 0, 0);
    const detPiv  = group(detailsG, 0, 0, 0);
    // T3 破损废舟自然微倾半沉（~0.12–0.16 rad），不再夸张侧翻
    const baseTiltZ = tier >= 3 ? -0.145 : (tier >= 2 ? -0.075 : 0);
    const basePitchX = tier >= 3 ? 0.045 : (tier >= 2 ? 0.018 : 0);
    // 水位真相：优先 opts.waterY（绝对世界 Y），兼容旧 opts.waterLevel / 全局水位；外部可经 setWaterY 实时更新
    let hasExplicitWater = typeof opts.waterLevel === 'number' || (typeof opts.waterY === 'number' && Number.isFinite(opts.waterY));
    let absoluteWaterMode = (typeof opts.waterY === 'number' && Number.isFinite(opts.waterY));
    const readGlobalWaterY = () => (window.HKProps && window.HKProps.Water && typeof window.HKProps.Water.getWaterLevel === 'function')
      ? window.HKProps.Water.getWaterLevel()
      : ((window.WorldState && typeof window.WorldState.waterLevel === 'number') ? window.WorldState.waterLevel : 0.24);
    const defaultWaterY = absoluteWaterMode ? Number(opts.waterY)
      : (typeof opts.waterLevel === 'number' ? Number(opts.waterLevel) : readGlobalWaterY());
    let targetWaterY = defaultWaterY;
    let curWaterY = defaultWaterY;
    const WATER_Y = defaultWaterY;
    const draftOffset = tier >= 3 ? 0.155 : (tier >= 2 ? 0.125 : 0.105);
    const _placementY = Number(opts.y) || 0;
    // 绝对水位模式（负水位河道）以相对吃水深度判定浮/搁浅；通用模式保留 13cm 浅水阈值
    const groundDepthEps = () => (absoluteWaterMode ? 0.04 : 0.13);
    const readRootWorldY = () => {
      const ry = (root && root.position) ? Number(root.position.y) : NaN;
      if (Number.isFinite(ry)) return ry;
      const dm = root && root.userData && root.userData.__hkDeferredMount;
      return (dm && Number.isFinite(Number(dm.y))) ? Number(dm.y) : _placementY;
    };
    // ±0.06m hysteresis dead-band: prevents water level hovering at the threshold from
    // flipping the whole boat between beached and afloat every frame.
    let _groundedLatch = null;
    const isBoatGrounded = () => {
      const eps = groundDepthEps();
      const depth = curWaterY - readRootWorldY();
      if (_groundedLatch == null) _groundedLatch = depth <= eps;
      if (_groundedLatch) {
        if (depth > eps + 0.06) _groundedLatch = false;
      } else if (depth <= eps - 0.06) {
        _groundedLatch = true;
      }
      return _groundedLatch;
    };
    const _initialRelWater = curWaterY - _placementY;
    const baseLiftY = (_initialRelWater <= groundDepthEps()) ? 0.028 : (_initialRelWater - draftOffset);
    const setWaterY = (y) => {
      const n = Number(y);
      if (!Number.isFinite(n)) return;
      absoluteWaterMode = true;
      hasExplicitWater = true;
      targetWaterY = n;
      curWaterY = n;
    };
    root.userData.setWaterY = setWaterY;
    [boatPiv, seatPiv, oarPiv, detPiv].forEach(g => {
      g.rotation.z = baseTiltZ;
      g.rotation.x = basePitchX;
      g.position.y = baseLiftY;
    });

    const halfBeam = (z) => {
      if (z >= 0) {
        const u = Math.min(1, z / 1.24);
        return Math.max(0.016, 0.46 * (1 - 0.96 * Math.pow(u, 1.85)));
      }
      const u = Math.min(1, -z / 1.18);
      return Math.max(0.24, 0.46 * (1 - 0.44 * Math.pow(u, 1.9)));
    };
    const sheerY = (z) => 0.34 + 0.095 * Math.pow(z / 1.22, 2);

    // 1) hullG: 杉木平底 + 左右弧形船舷（T3 右舷中段真实破洞露断肋！）+ 艏艉三角加强板 + 船底垫栅
    const zSamples = [];
    for (let i = 0; i <= 16; i++) zSamples.push(-1.18 + (2.42 * i) / 16);
    const botShape = new T.Shape();
    zSamples.forEach((z, i) => {
      const x = halfBeam(z) * 0.72;
      if (i === 0) botShape.moveTo(x, z); else botShape.lineTo(x, z);
    });
    for (let i = zSamples.length - 1; i >= 0; i--) botShape.lineTo(-halfBeam(zSamples[i]) * 0.72, zSamples[i]);
    botShape.closePath();
    const botGeo = new T.ExtrudeGeometry(botShape, { depth: 0.032, bevelEnabled: false });
    botGeo.rotateX(Math.PI / 2);
    const botMesh = mesh(botGeo, cedarMat, boatPiv, true, true);
    botMesh.position.y = 0.032;
    outline(botMesh, lineInk, 34);

    // 左右弧形船舷（带 UV 以显示水平船板拼缝；T3 右舷 i=7..10 上半段破损锯齿缺口）
    for (const side of [-1, 1]) {
      const pos = [], uvs = [], idx = [];
      for (let i = 0; i < zSamples.length; i++) {
        const z = zSamples[i];
        const xBot = side * halfBeam(z) * 0.71;
        const xTop = side * halfBeam(z);
        let yTop = sheerY(z);
        if (tier >= 3 && side > 0 && i >= 7 && i <= 10) {
          yTop = (i === 8 || i === 9) ? 0.14 : 0.23; // 真实撞击破洞凹口！
        }
        const u = i / (zSamples.length - 1);
        pos.push(xBot, 0.018, z, xTop, yTop, z);
        uvs.push(u * 2.0, 0, u * 2.0, 1);
        if (i < zSamples.length - 1) {
          const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
          if (side > 0) idx.push(a, b, d, a, d, c);
          else idx.push(a, d, b, a, c, d);
        }
      }
      const sideGeo = new T.BufferGeometry();
      sideGeo.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
      sideGeo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      sideGeo.setIndex(idx);
      sideGeo.computeVertexNormals();
      const sM = mesh(sideGeo, cedarMat, boatPiv, true, true);
      outline(sM, lineInk, 35);

      // 船舷护木压条（T3 右舷破洞处断开为前后两截）
      if (tier >= 3 && side > 0) {
        curve(boatPiv, trimMat, zSamples.slice(0, 8).map(z => [side * halfBeam(z), sheerY(z), z]), 0.022, 10, 6);
        curve(boatPiv, trimMat, zSamples.slice(10).map(z => [side * halfBeam(z), sheerY(z), z]), 0.022, 10, 6);
        // 破洞边缘外露折断船肋（紧贴船底与残舷内侧，无悬空尖茬穿水面）
        for (const bz of [-0.08, 0.14]) {
          cylinder(boatPiv, trimMat, [halfBeam(bz) * 0.72, 0.032, bz], [halfBeam(bz) * 0.84, 0.155, bz], 0.016, 6);
        }
        // 破口锯齿断茬（参差撕裂木刺紧贴缺口边缘）
        const tornMat = HKP.makeToonMat({ map: _iwPlankTex(seed + 53, 3, 0x6b4a2c, 5, false), color: 0xffffff });
        for (const [tz, ty, rz] of [
          [-0.105, 0.172, 0.42], [-0.035, 0.152, -0.36], [0.035, 0.168, 0.48],
          [0.105, 0.150, -0.30], [0.175, 0.178, 0.40], [0.245, 0.154, -0.34], [0.315, 0.176, 0.38],
        ]) {
          const stub = box(boatPiv, tornMat, side * halfBeam(tz) * 0.88, ty, tz, 0.014, 0.080, 0.032, true);
          stub.rotation.z = side * rz;
        }
        // 破口内侧深色湿木内衬残板（遮住外侧河床，强化半沉破损层次）
        const lining = box(boatPiv, trimMat, side * halfBeam(0.12) * 0.72, 0.112, 0.12, 0.016, 0.165, 0.335, true);
        lining.rotation.z = side * -0.13;
      } else {
        curve(boatPiv, trimMat, zSamples.map(z => [side * halfBeam(z), sheerY(z), z]), 0.022, 18, 6);
      }
    }
    // 船体湿润水渍色带（吃水线）+ T3 青苔斑（贴附船壳/舱底，强化废舟半沉湿润感）
    if (tier >= 2) {
      const stainMat = toon(tier >= 3 ? 0x2c3527 : 0x3a3a2a);
      for (const side of [-1, 1]) {
        if (tier >= 3 && side > 0) {
          curve(boatPiv, stainMat, zSamples.slice(0, 8).map(z => [side * halfBeam(z) * 0.795, 0.105, z]), 0.018, 10, 5);
          curve(boatPiv, stainMat, zSamples.slice(10).map(z => [side * halfBeam(z) * 0.795, 0.105, z]), 0.018, 8, 5);
        } else {
          curve(boatPiv, stainMat, zSamples.map(z => [side * halfBeam(z) * 0.795, 0.105, z]), 0.018, 18, 5);
        }
      }
    }
    if (tier >= 3) {
      const mossMat = toon(0x3f5f31);
      for (const [mx, my, mz, rx, ry, rz] of [
        [-halfBeam(-0.72) * 0.86, 0.16, -0.72, 0.055, 0.022, 0.10],
        [halfBeam(-0.32) * 0.74, 0.10, -0.32, 0.045, 0.018, 0.085],
        [-0.06, 0.043, 0.86, 0.08, 0.012, 0.06],
        [halfBeam(0.44) * 0.86, 0.115, 0.44, 0.038, 0.016, 0.07],
      ]) {
        ellipsoid(boatPiv, mossMat, mx, my, mz, rx, ry, rz);
      }
    }
    // 艉封板 + 艏尖护铁柱 + 船艏小三角甲板（breasthook）
    const stSh = new T.Shape();
    const stXb = halfBeam(-1.18) * 0.72, stXt = halfBeam(-1.18), stYt = sheerY(-1.18);
    stSh.moveTo(-stXb, 0.018); stSh.lineTo(stXb, 0.018); stSh.lineTo(stXt, stYt); stSh.lineTo(-stXt, stYt); stSh.closePath();
    const stM = mesh(new T.ExtrudeGeometry(stSh, { depth: 0.03, bevelEnabled: false }), cedarMat, boatPiv, true, true);
    stM.position.z = -1.19; outline(stM, lineInk, 34);
    cylinder(boatPiv, trimMat, [0, 0.02, 1.22], [0, sheerY(1.24) + 0.025, 1.25], 0.026, 8);
    // 艏部三角加固甲板
    const bhSh = new T.Shape();
    bhSh.moveTo(0, 1.22); bhSh.lineTo(halfBeam(0.86), 0.86); bhSh.lineTo(-halfBeam(0.86), 0.86); bhSh.closePath();
    const bhGeo = new T.ExtrudeGeometry(bhSh, { depth: 0.024, bevelEnabled: false });
    bhGeo.rotateX(Math.PI / 2);
    const bhM = mesh(bhGeo, trimMat, boatPiv, true, true);
    bhM.position.y = sheerY(0.96) - 0.015;
    // 船底 6 道肋木 + 纵向条形垫脚木栅（すのこ）
    for (const rz of [-0.90, -0.54, -0.18, 0.18, 0.54, 0.84]) {
      box(boatPiv, trimMat, 0, 0.044, rz, halfBeam(rz) * 1.36, 0.022, 0.034);
    }
    for (const dx of [-0.15, -0.05, 0.05, 0.15]) {
      box(boatPiv, cedarMat, dx, 0.062, -0.14, 0.065, 0.014, 1.48);
    }
    // 深色湿润不透明内船底板/压舱底板：彻底封住船底透蓝水的视觉误解
    {
      const bilgeFloorMat = HKP.makeToonMat({
        map: _iwPlankTex(seed + 37, Math.max(1, tier), 0x33291d, 5, false),
        color: 0xffffff, side: T.DoubleSide,
      });
      const floorZs = [];
      for (let i = 0; i <= 14; i++) floorZs.push(-1.10 + (2.12 * i) / 14);
      const floorShape = new T.Shape();
      floorZs.forEach((z, i) => {
        const x = halfBeam(z) * 0.69;
        if (i === 0) floorShape.moveTo(x, z); else floorShape.lineTo(x, z);
      });
      for (let i = floorZs.length - 1; i >= 0; i--) floorShape.lineTo(-halfBeam(floorZs[i]) * 0.69, floorZs[i]);
      floorShape.closePath();
      const floorGeo = new T.ShapeGeometry(floorShape, 6);
      floorGeo.rotateX(Math.PI / 2);
      const floorMesh = mesh(floorGeo, bilgeFloorMat, boatPiv, false, true);
      floorMesh.position.y = 0.0345;
    }

    // 艏部紧箍船艏柱的锻铁系泊座 + 实心铁耳 + 贯穿系泊环（零悬空、零脱节！）
    const ringY = sheerY(1.24) - 0.065;
    const postZAtRing = 1.22 + (1.25 - 1.22) * ((ringY - 0.02) / (sheerY(1.24) + 0.005));
    const bowCollar = mesh(new T.CylinderGeometry(0.030, 0.030, 0.038, 12), ironMat, boatPiv, true, true);
    bowCollar.position.set(0, ringY, postZAtRing);
    box(boatPiv, ironMat, 0, ringY, postZAtRing + 0.030, 0.016, 0.024, 0.032, true);
    const bowRing = mesh(new T.TorusGeometry(0.028, 0.0075, 8, 16), ironMat, boatPiv, true, false);
    bowRing.rotation.y = Math.PI / 2;
    bowRing.position.set(0, ringY, postZAtRing + 0.052);
    // 暴露船艏系泊环真实世界坐标（供外部系泊绳/码头对齐复用，避免重复悬空绳）
    const _bowRingWorld = new T.Vector3();
    const getBowRingWorld = (targetVec) => {
      const out = (targetVec && typeof targetVec.set === 'function') ? targetVec : _bowRingWorld;
      bowRing.updateWorldMatrix(true, false);
      return bowRing.getWorldPosition(out);
    };
    root.userData.getBowRingWorld = getBowRingWorld;

    // 2) seatsG: 三道横坐板（T3 中段坐板折断，一截斜落船底！）+ U 形黄铜桨架
    for (const sz of [-0.74, -0.02, 0.62]) {
      const w = halfBeam(sz) * 1.72;
      if (tier >= 3 && Math.abs(sz + 0.02) < 0.05) {
        box(seatPiv, trimMat, -w * 0.28, 0.255, sz, w * 0.44, 0.028, 0.19, true);
        // T3 断裂中座板直接挂入 seatsG 独立浮力节点，随水面实时漂浮（严禁硬钉在水下！）
        const brk = box(seatsG, trimMat, 0.08, Math.max(0.10, curWaterY - 0.004), sz + 0.05, w * 0.42, 0.026, 0.18, true);
        brk.rotation.set(0.04, 0.28, -0.05);
        var _brkMidSeat = brk; var _brkMidW = w;
      } else {
        box(seatPiv, trimMat, 0, 0.255, sz, w, 0.028, 0.20, true);
      }
    }
    for (const side of [-1, 1]) {
      if (tier >= 3 && side > 0) continue; // T3 右舷破损缺桨架
      const ox = side * halfBeam(0.08), oy = sheerY(0.08);
      cylinder(seatPiv, brassMat, [ox, oy, 0.08], [ox, oy + 0.042, 0.08], 0.009, 8);
      const horn = mesh(new T.TorusGeometry(0.024, 0.006, 6, 12, Math.PI), brassMat, seatPiv, true, false);
      horn.rotation.set(0, Math.PI / 2, Math.PI);
      horn.position.set(ox, oy + 0.064, 0.08);
    }

    // 3) oarsG: 双雕花木桨（T3 右桨折断成两截散落船底）
    const _oarObjs = [];
    const buildOar = (parentG, px, py, pz, ry, rz, broken = false) => {
      const og = group(parentG, px, py, pz);
      _oarObjs.push({ og, broken });
      og.rotation.set(0, ry, rz);
      cylinder(og, trimMat, [0, 0, -0.68], [0, 0, broken ? 0.12 : 0.46], 0.016, 8);
      if (!broken) {
        box(og, cedarMat, 0, 0, 0.66, 0.115, 0.014, 0.40, true);
      }
      cylinder(og, brassMat, [0, 0, -0.10], [0, 0, 0.02], 0.020, 8);
      return og;
    };
    buildOar(oarPiv, -0.22, 0.29, -0.12, 0.09, 0.04, false);
    if (tier >= 3) {
      buildOar(oarPiv, 0.06, 0.095, -0.18, -0.22, 0.08, true);
      // T3 折断桨叶与两块碎木板浮于积水船舱水面
      const blade = box(oarsG, cedarMat, 0.09, Math.max(0.09, curWaterY - 0.002), 0.38, 0.11, 0.014, 0.36, true);
      blade.rotation.set(0.03, 0.64, -0.04);
      var _snappedBlade = blade;
      var _floatPlank1 = box(oarsG, cedarMat, -0.10, Math.max(0.09, curWaterY - 0.003), -0.34, 0.24, 0.018, 0.085, true);
      _floatPlank1.rotation.set(-0.03, -0.42, 0.04);
      var _floatPlank2 = box(oarsG, trimMat, 0.14, Math.max(0.09, curWaterY - 0.003), -0.46, 0.18, 0.016, 0.068, true);
      _floatPlank2.rotation.set(0.04, 0.85, -0.03);
    } else {
      buildOar(oarPiv, 0.22, 0.29, -0.10, -0.08, -0.04, false);
    }

    // 4) mooringG: 扎根河床的高桩系泊木桩（底端向下扎入河床，无方形河床底板）+ 动态软质悬链麻绳
    //    opts.mooringOffset: [dx, dz] 相对船体中心移动系泊桩（默认沿用原偏移）；
    //    opts.mooringPostHeight: 桩顶高度（相对船体基准，默认 0.92m），便于贴岸浅水布置。
    const _moorOff = Array.isArray(opts.mooringOffset) ? opts.mooringOffset : null;
    const bx = (_moorOff && Number.isFinite(Number(_moorOff[0]))) ? Number(_moorOff[0]) : -0.84;
    const bz = (_moorOff && Number.isFinite(Number(_moorOff[1]))) ? Number(_moorOff[1]) : 1.12;
    const _moorH = Number(opts.mooringPostHeight);
    const postTopY = (opts.mooringPostHeight != null && Number.isFinite(_moorH) && _moorH > 0)
      ? _moorH
      : 0.92;
    const postBottomY = -1.45;
    cylinder(mooringG, postMat, [bx, postBottomY, bz], [bx, postTopY, bz], 0.072, 12);
    cylinder(mooringG, ironMat, [bx, postTopY - 0.08, bz], [bx, postTopY - 0.03, bz], 0.077, 12);
    const wrapBaseY = Math.min(0.68, Math.max(0.10, postTopY - 0.24));
    for (let k = 0; k < 3; k++) {
      const wrap = mesh(new T.TorusGeometry(0.079, 0.013, 7, 14), ropeMat, mooringG, true, false);
      wrap.rotation.x = Math.PI / 2; wrap.position.set(bx, wrapBaseY + k * 0.026, bz);
    }
    // 软质悬链麻绳（每帧依据船艏铁环实时位姿重算顶点，无论漂浮/涨潮/倾斜搁浅永远紧扣环心！）
    const ringAnchorLocal = new T.Vector3(0, ringY, postZAtRing + 0.072);
    const ropeStart = new T.Vector3(bx + 0.084, wrapBaseY + 0.02, bz + 0.032);
    const ropeSegs = 20, ropeRadSegs = 6, ropeRadius = 0.013;
    const buildRopeGeo = (endPt, slackAmt) => {
      const mid1 = new T.Vector3(
        ropeStart.x * 0.66 + endPt.x * 0.34,
        Math.max(curWaterY + 0.04, Math.min(ropeStart.y, endPt.y) - slackAmt),
        ropeStart.z * 0.52 + endPt.z * 0.48 + 0.10
      );
      const mid2 = new T.Vector3(
        ropeStart.x * 0.22 + endPt.x * 0.78,
        Math.max(curWaterY + 0.04, endPt.y - slackAmt * 0.35),
        endPt.z + 0.025
      );
      return new T.TubeGeometry(new T.CatmullRomCurve3([ropeStart, mid1, mid2, endPt]), ropeSegs, ropeRadius, ropeRadSegs, false);
    };
    const initEnd = ringAnchorLocal.clone().applyEuler(new T.Euler(0, 0, baseTiltZ)).add(new T.Vector3(0, baseLiftY, 0));
    const ropeMesh = new T.Mesh(buildRopeGeo(initEnd, 0.16), ropeMat);
    ropeMesh.castShadow = true;
    ropeMesh.userData.noCollide = true; // 柔性悬链缆绳每帧重算几何，不作刚体碰撞盒
    mooringG.add(ropeMesh);
    let _lastRopeKey = '';
    const updateSoftRope = (slackAmt) => {
      const endPt = ringAnchorLocal.clone().applyEuler(boatPiv.rotation).add(boatPiv.position);
      const key = `${endPt.x.toFixed(3)},${endPt.y.toFixed(3)},${endPt.z.toFixed(3)},${curWaterY.toFixed(3)},${slackAmt.toFixed(2)}`;
      if (key === _lastRopeKey) return;
      _lastRopeKey = key;
      const oldGeo = ropeMesh.geometry;
      ropeMesh.geometry = buildRopeGeo(endPt, slackAmt);
      if (oldGeo) oldGeo.dispose();
    };

    // 5) detailsG: 纯木舟内部细节（仅保留船壳渗水/落叶等船体附件，彻底删除方形河床/沙滩底板与外置水体舞台！）
    let bilgeWaterMat = null;
    let bilgeMesh = null;
    if (tier >= 2) {
      // 船艉低洼处一小滩深暗浑浊积水（仅覆盖局部舱底，绝不铺满脚栅下方形成大片亮蓝水面）
      bilgeWaterMat = HKP.Water.createSurfaceMaterial('basin', {
        shape: 2,
        dirty: tier >= 3 ? 0.92 : 0.78,
        opacity: tier >= 3 ? 0.58 : 0.54,
        tint: 0x2a241b,
        tintMix: tier >= 3 ? 0.62 : 0.48,
        foamRim: 0.0,
        depthScale: 0.55,
      });
      const bilgeZs = [];
      for (let i = 0; i <= 8; i++) bilgeZs.push(-0.92 + (0.42 * i) / 8);
      const bilgeShape = new T.Shape();
      bilgeZs.forEach((z, i) => {
        const x = halfBeam(z) * (0.34 + (i % 2 ? 0.025 : 0.0));
        if (i === 0) bilgeShape.moveTo(x, z); else bilgeShape.lineTo(x, z);
      });
      for (let i = bilgeZs.length - 1; i >= 0; i--) bilgeShape.lineTo(-halfBeam(bilgeZs[i]) * (0.34 + (i % 2 ? 0.025 : 0.0)), bilgeZs[i]);
      bilgeShape.closePath();
      const bilgeGeo = new T.ShapeGeometry(bilgeShape, 8);
      bilgeGeo.rotateX(Math.PI / 2);
      bilgeMesh = mesh(bilgeGeo, bilgeWaterMat, detPiv, false, false);
      bilgeMesh.position.set(-0.025, 0.071, 0);
      // 真实尖叶造型落叶（轻落于垫脚木栅顶面 y=0.072，绝不悬空）
      const leafShape = new T.Shape();
      leafShape.moveTo(0, -0.024);
      leafShape.quadraticCurveTo(0.016, -0.004, 0, 0.026);
      leafShape.quadraticCurveTo(-0.016, -0.004, 0, -0.024);
      const leafGeo = new T.ShapeGeometry(leafShape, 6);
      leafGeo.rotateX(-Math.PI / 2);
      const lMat1 = toon(0xa65d28, { side: T.DoubleSide }), lMat2 = toon(0x7e4c24, { side: T.DoubleSide });
      for (let i = 0; i < (tier === 2 ? 4 : 7); i++) {
        const lf = mesh(leafGeo, i % 2 ? lMat1 : lMat2, detPiv, false, false);
        lf.position.set((rnd() - 0.5) * 0.30, 0.071, -0.58 + rnd() * 0.92);
        lf.rotation.set(0, rnd() * Math.PI * 2, 0);
        const sc = 0.8 + rnd() * 0.45; lf.scale.set(sc, 1, sc);
      }
      ellipsoid(mooringG, toon(0x3f6032), bx + 0.05, 0.026, bz - 0.05, 0.07, 0.026, 0.06);
    }

    // 完整贴面碰撞体（分段贴合弧形船舷 + T3右舷真实破洞豁口 + T3断坐板分段 + 紧贴双桨；弹性系泊缆绳不设碰撞体）
    colliders.push(
      { type: 'box', tag: 'trunk', center: [0, 0.035, -0.10], size: [0.58, 0.06, 1.88], bindTo: boatPiv },
      { type: 'box', tag: 'trunk', center: [0, 0.21, -1.18], size: [halfBeam(-1.18) * 1.85, 0.38, 0.05], bindTo: boatPiv },
      { type: 'box', tag: 'trunk', center: [0, sheerY(0.98) - 0.015, 0.98], size: [halfBeam(0.92) * 1.65, 0.032, 0.32], bindTo: boatPiv },
      { type: 'cylinder', tag: 'trunk', a: [bx, postBottomY, bz], b: [bx, postTopY, bz], radius: 0.092, radialSegs: 10 },
      { type: 'cylinder', tag: 'bough', a: [0, 0.02, 1.22], b: [0, sheerY(1.24) + 0.025, 1.25], radius: 0.032, radialSegs: 8, bindTo: boatPiv }
    );
    // 分段旋转薄板精确贴合左右弧形船舷（T3右舷破洞区间降低高度保留真实豁口）
    const hullSegs = [[-1.18, -0.68], [-0.68, -0.14], [-0.14, 0.34], [0.34, 0.80], [0.80, 1.22]];
    for (const side of [-1, 1]) {
      for (let si = 0; si < hullSegs.length; si++) {
        const [z0, z1] = hullSegs[si];
        const x0 = side * halfBeam(z0) * 0.86, x1 = side * halfBeam(z1) * 0.86;
        const zm = (z0 + z1) * 0.5, xm = (x0 + x1) * 0.5;
        const dx = x1 - x0, dz = z1 - z0, segL = Math.hypot(dx, dz);
        const yaw = Math.atan2(dx, dz);
        const isBreach = (tier >= 3 && side > 0 && si === 2);
        const hSeg = isBreach ? 0.14 : (sheerY(zm) - 0.02);
        colliders.push({
          type: 'box', tag: 'trunk',
          center: [xm, 0.02 + hSeg * 0.5, zm],
          size: [0.048, hSeg, segL],
          rotation: [0, yaw, side * -0.16],
          bindTo: boatPiv,
        });
      }
      // 护木压条（T3 右舷破洞处同步断开为前后两截）
      if (tier >= 3 && side > 0) {
        colliders.push(
          { type: 'tube', tag: 'trunk', points: zSamples.slice(0, 8).map(z => [side * halfBeam(z), sheerY(z), z]), radius: 0.024, radialSegs: 6, bindTo: boatPiv },
          { type: 'tube', tag: 'trunk', points: zSamples.slice(10).map(z => [side * halfBeam(z), sheerY(z), z]), radius: 0.024, radialSegs: 6, bindTo: boatPiv }
        );
      } else {
        colliders.push({ type: 'tube', tag: 'trunk', points: zSamples.map(z => [side * halfBeam(z), sheerY(z), z]), radius: 0.024, radialSegs: 6, bindTo: boatPiv });
      }
    }
    // 三道横坐板（T3 中段坐板折断为左半段 + 右侧斜落残板，精准跟随受损几何）
    colliders.push(
      HKP.colliderSphere('bow_mooring_ring', [0, ringY, postZAtRing + 0.052], 0.040, { node: boatPiv }),
      { type: 'box', tag: 'bough', center: [0, 0.255, -0.74], size: [halfBeam(-0.74) * 1.72, 0.032, 0.20], bindTo: seatPiv },
      { type: 'box', tag: 'bough', center: [0, 0.255,  0.62], size: [halfBeam(0.62) * 1.72, 0.032, 0.20], bindTo: seatPiv }
    );
    if (tier >= 3 && typeof _brkMidSeat !== 'undefined' && _brkMidSeat) {
      colliders.push(
        { type: 'box', tag: 'bough', center: [-_brkMidW * 0.28, 0.255, -0.02], size: [_brkMidW * 0.44, 0.032, 0.19], bindTo: seatPiv },
        { type: 'box', tag: 'bough', center: [0, 0, 0], size: [_brkMidW * 0.42, 0.030, 0.18], bindTo: _brkMidSeat }
      );
    } else {
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0.255, -0.02], size: [halfBeam(-0.02) * 1.72, 0.032, 0.20], bindTo: seatPiv });
    }
    root.userData.pickupables = [];
    _oarObjs.forEach((o, oi) => {
      colliders.push({ type: 'cylinder', tag: 'pickup', a: [0, 0, -0.68], b: [0, 0, o.broken ? 0.12 : 0.46], radius: 0.020, radialSegs: 8, bindTo: o.og });
      if (!o.broken) {
        colliders.push({ type: 'box', tag: 'pickup', center: [0, 0, 0.66], size: [0.115, 0.018, 0.40], bindTo: o.og });
      }
      root.userData.pickupables.push({ id: `rowboat_oar_${oi}`, label: o.broken ? '断折木桨柄' : '雕花杉木桨', mesh: o.og, partKey: 'oars', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
    });
    if (tier >= 3 && typeof _snappedBlade !== 'undefined' && _snappedBlade) {
      colliders.push({ type: 'box', tag: 'pickup', center: [0, 0, 0], size: [0.115, 0.020, 0.36], bindTo: _snappedBlade });
      root.userData.pickupables.push({ id: 'rowboat_oar_blade', label: '断落木桨叶', mesh: _snappedBlade, partKey: 'oars', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
    }
    hullG.userData.interactTag = 'rock'; oarsG.userData.interactTag = 'rock'; mooringG.userData.interactTag = 'moor';

    let rockTimer = 0, moored = true, localT = 0;
    HKP.attachElectronicFX(root, {
      id: 'woodenRowboat',
      label: '昭和河道和船木舟',
      initialStatus: tier >= 3 ? '废土破损和船：拖动底部「🌊 河道水位」滑块可实时调节搁浅/浮水' : '点击轻推船舷摇曳，拖动底部「🌊 河道水位」滑块实时调节河道水位',
      quickButtons: [
        { label: '🚣 轻推和船摇曳', tag: 'rock' },
        { label: '🪢 轻拉系泊缆绳', tag: 'moor' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'rock';
        if (tag === 'moor') {
          moored = !moored; rockTimer = 1.6;
          api.statusText = moored ? '已将麻绳重新系紧于河岸木桩' : '松开系泊余量，和船顺着水流轻晃漂移…';
        } else {
          rockTimer = 3.2;
          const grounded = isBoatGrounded();
          api.statusText = grounded
            ? `当前全局水位 ${curWaterY.toFixed(2)}m 偏低，木舟搁浅河床发出吱呀声（拉高底部「🌊 河道水位」滑块可重新浮起）`
            : `当前全局水位 ${curWaterY.toFixed(2)}m：轻推浮水木舟，船身荡开层层水波，软缆绳微微拉直又垂回…`;
        }
      },
      onReset(api) { rockTimer = 0; moored = true; targetWaterY = hasExplicitWater ? defaultWaterY : readGlobalWaterY(); api.statusText = '已复位'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (rockTimer > 0) rockTimer = Math.max(0, rockTimer - cdt);
        if (!hasExplicitWater) targetWaterY = readGlobalWaterY();
        // 平滑过渡全局河道水位（仅驱动船体浮沉/吃水，不在资产内绘制方形河床舞台）
        if (Math.abs(curWaterY - targetWaterY) > 0.0004) {
          curWaterY += (targetWaterY - curWaterY) * Math.min(1, cdt * 6.5);
        }
        const grounded = isBoatGrounded();
        const relWater = curWaterY - readRootWorldY();
        const heavyK = tier >= 3 ? 0.65 : (tier >= 2 ? 0.85 : 1.0);
        // Non-externalFloat: asset owns the hull bob/tilt. externalFloat: the host scene owns
        // root.position.y (float/beach), so the asset must not touch boatPiv.position.y or drive
        // a competing grounded/floating state machine (the old double-animation jitter).
        if (!externalFloat) {
          const env = rockTimer > 0 ? Math.sin((rockTimer / 3.2) * Math.PI) : 0;
          const amp = grounded ? 0.016 : (0.072 * heavyK);
          // T3 破洞漏水：浮水时向右舷破洞侧自然微倾半沉（~0.12–0.16 rad 量级）+ 略微前倾
          const floodListZ = tier >= 3 ? -0.145 : (tier >= 2 ? -0.075 : 0.0);
          const floodPitchX = tier >= 3 ? 0.045 : (tier >= 2 ? 0.018 : 0.0);
          const tgtTiltZ = grounded ? (tier >= 3 ? -0.14 : 0.16) : floodListZ;
          const tgtPitchX = grounded ? (tier >= 3 ? 0.035 : 0.0) : floodPitchX;
          const bobY = Math.sin(localT * 1.55 * heavyK) * (0.007 * heavyK) + env * Math.sin(localT * 4.6 * heavyK) * (0.014 * heavyK);
          const tgtY = grounded ? 0.028 : (relWater - draftOffset + bobY);
          const rz = tgtTiltZ + Math.sin(localT * 1.9 * heavyK) * (grounded ? 0.003 : (0.016 * heavyK)) + env * Math.sin(localT * 5.2 * heavyK) * amp;
          const rx = tgtPitchX + Math.cos(localT * 1.4 * heavyK) * (grounded ? 0.002 : (0.009 * heavyK)) + env * Math.cos(localT * 4.1 * heavyK) * (amp * 0.45);
          const sm = Math.min(1, cdt * 5.5);
          [boatPiv, seatPiv, oarPiv, detPiv].forEach(g => {
            g.rotation.z += (rz - g.rotation.z) * sm;
            g.rotation.x += (rx - g.rotation.x) * sm;
            g.position.y += (tgtY - g.position.y) * sm;
          });
        }
        updateSoftRope(grounded ? 0.14 : (moored ? 0.16 : 0.22));
        // T3 进水船舱内断裂座板、断桨叶与碎木板真实浮力起伏与柔缓摇摆
        // （externalFloat 下船体姿态由外部场景控制，舱内残板仍做轻柔 3D 摇摆）
        if (tier >= 3) {
          const floatBaseY = externalFloat
            ? (boatPiv.position.y + 0.092)
            : (grounded ? 0.092 : (relWater - 0.002));
          const waveK = externalFloat ? 1.0 : (grounded ? 0.0 : 1.0);
          if (typeof _brkMidSeat !== 'undefined' && _brkMidSeat) {
            _brkMidSeat.position.y = floatBaseY + Math.sin(localT * 2.15 + 0.4) * 0.0075 * waveK;
            _brkMidSeat.position.x = 0.08 + Math.sin(localT * 0.72) * 0.018 * waveK;
            _brkMidSeat.rotation.set(
              Math.sin(localT * 1.75 + 0.3) * 0.065 * waveK,
              0.28 + Math.sin(localT * 0.55) * 0.08 * waveK,
              Math.cos(localT * 1.95) * 0.075 * waveK
            );
          }
          if (typeof _snappedBlade !== 'undefined' && _snappedBlade) {
            _snappedBlade.position.y = floatBaseY + 0.002 + Math.sin(localT * 2.45 + 1.8) * 0.0065 * waveK;
            _snappedBlade.position.z = 0.38 + Math.cos(localT * 0.65) * 0.022 * waveK;
            _snappedBlade.rotation.set(
              Math.cos(localT * 1.9 + 1.2) * 0.055 * waveK,
              0.64 + Math.cos(localT * 0.48) * 0.09 * waveK,
              Math.sin(localT * 2.1 + 0.7) * 0.07 * waveK
            );
          }
          if (typeof _floatPlank1 !== 'undefined' && _floatPlank1) {
            _floatPlank1.position.y = floatBaseY + Math.sin(localT * 2.6 + 3.1) * 0.006 * waveK;
            _floatPlank1.rotation.set(Math.sin(localT * 2.2) * 0.06 * waveK, -0.42 + Math.sin(localT * 0.42) * 0.10 * waveK, Math.cos(localT * 1.8) * 0.06 * waveK);
          }
          if (typeof _floatPlank2 !== 'undefined' && _floatPlank2) {
            _floatPlank2.position.y = floatBaseY + Math.sin(localT * 2.3 + 4.7) * 0.006 * waveK;
            _floatPlank2.rotation.set(Math.cos(localT * 2.0) * 0.06 * waveK, 0.85 + Math.cos(localT * 0.52) * 0.09 * waveK, Math.sin(localT * 1.9) * 0.06 * waveK);
          }
        }
      },
    });

    root.userData.allowSubGround = true; // 系泊桩底端向下入河床：主世界埋入河道，Studio 展厅以 y=0 路面/转盘基准齐平显示
    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Closure-animated nodes: hull/seat/oar/detail pivots, live rope mesh, bow ring
    // (externally sampled), pickable oar groups and T3 floating debris.
    {
      const _rowDyn = [boatPiv, seatPiv, oarPiv, detPiv, ropeMesh, bowRing];
      _oarObjs.forEach((o) => _rowDyn.push(o.og));
      if (typeof _brkMidSeat !== 'undefined' && _brkMidSeat) _rowDyn.push(_brkMidSeat);
      if (typeof _snappedBlade !== 'undefined' && _snappedBlade) _rowDyn.push(_snappedBlade);
      if (typeof _floatPlank1 !== 'undefined' && _floatPlank1) _rowDyn.push(_floatPlank1);
      if (typeof _floatPlank2 !== 'undefined' && _floatPlank2) _rowDyn.push(_floatPlank2);
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _rowDyn;
    }
    const prop = HKP.finalizeProp(root, {
      hull: hullG, seats: seatsG, oars: oarsG, mooring: mooringG, details: detailsG,
    }, 'scene_interiors_waterfront/woodenRowboat', seed, weathering);
    prop.setWaterY = setWaterY;
    prop.getBowRingWorld = getBowRingWorld;
    prop.getGrounded = isBoatGrounded;
    return prop;
  }

  // ==========================================================================
  // 2A. 单一组件：昭和橡木酒桶（buildCellarOakBarrel · v3.0 精修独立版）
  //     双面实体桶壁+顶/底双侧内凹折边（零透视穿帮！）+ 4 道铆钉铁箍 + 精工黄铜龙头
  //     支持 opts.filled（装填红酒/空桶开关）、HKProps.Water 真实酒柱与空桶水位漂浮
  // ==========================================================================
  function buildChozubachi(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'bambooBasin';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 61 + tier * 127);
    const root = HKP.createPropRoot(parent, opts, `prop_chozu_${variant}_t${tier}`);

    const baseG       = group(root, 0, 0, 0, 'base');
    const basinG      = group(root, 0, 0, 0, 'basin');
    const bambooPipeG = group(root, 0, 0, 0, 'bambooPipe');
    const ladleRackG  = group(root, 0, 0, 0, 'ladleRack');
    const ladleG      = group(root, 0, 0, 0, 'ladle');
    const waterG      = group(root, 0, 0, 0, 'water');

    const stoneMat    = HKP.makeToonMat({ map: _psStoneTex(seed, tier, 0x7a7f76), color: 0xffffff });
    const wetStoneMat = HKP.makeToonMat({ map: _psStoneTex(seed + 5, Math.min(3, tier + 1), 0x4c544e), color: 0xffffff });
    const bamCols     = [0x6e8c4c, 0x868b4e, 0x8f7e4a, 0x6b5c3c];
    const bambooMat   = HKP.makeToonMat({ map: _psWoodTex(seed + 9, tier, bamCols[tier]), color: 0xffffff });
    const ropeMat     = toon(tier >= 2 ? 0x262420 : 0x332d25);
    const cedarMat    = HKP.makeToonMat({ map: _psWoodTex(seed + 17, tier, 0xb89668), color: 0xffffff });
    const colliders   = [];

    // 1) baseG: 砾石底座石块 + T2/T3 周边青苔簇（水平贴地 y=0.000）
    box(baseG, stoneMat, 0, 0.03, 0, 1.04, 0.06, 0.74, true);
    if (tier >= 2) {
      for (let m = 0; m < (tier === 2 ? 4 : 7); m++) {
        const a = m * 0.92 + rnd() * 0.4;
        ellipsoid(baseG, toon(m % 2 ? 0x3c5c30 : 0x4b6e3a), Math.cos(a) * 0.48, 0.03, Math.sin(a) * 0.34, 0.065, 0.028, 0.055);
      }
    }

    // 2) basinG: 真 5 壁中空凿石钵（外尺寸 0.92×0.42×0.62，内腔 0.70×0.30×0.40）
    const BY0 = 0.06;
    box(basinG, wetStoneMat, 0, BY0 + 0.06, 0, 0.92, 0.12, 0.62, true); // 钵底
    // 4 面厚石壁（前后壁厚 0.11m，左右壁厚 0.11m）
    box(basinG, stoneMat, 0, BY0 + 0.27, -0.255, 0.92, 0.30, 0.11, true); // 后壁
    box(basinG, stoneMat, 0, BY0 + 0.27,  0.255, 0.92, 0.30, 0.11, true); // 前壁
    box(basinG, stoneMat, -0.405, BY0 + 0.27, 0, 0.11, 0.30, 0.40, true); // 左壁
    box(basinG, stoneMat,  0.405, BY0 + 0.27, 0, 0.11, 0.30, 0.40, true); // 右壁
    if (tier >= 3) {
      _psLeafyVine(basinG, [[-0.47, 0.06, -0.18], [-0.47, 0.24, -0.24], [-0.36, 0.44, -0.28], [-0.14, 0.49, -0.27]], rnd, 0.78);
    }
    colliders.push(
      { type: 'box', tag: 'trunk', center: [0, 0.03, 0], size: [1.04, 0.06, 0.74] },
      { type: 'box', tag: 'trunk', center: [0, BY0 + 0.06, 0], size: [0.92, 0.12, 0.62] },
      { type: 'box', tag: 'trunk', center: [0, BY0 + 0.27, -0.255], size: [0.92, 0.30, 0.11] },
      { type: 'box', tag: 'trunk', center: [0, BY0 + 0.27,  0.255], size: [0.92, 0.30, 0.11] },
      { type: 'box', tag: 'trunk', center: [-0.405, BY0 + 0.27, 0], size: [0.11, 0.30, 0.40] },
      { type: 'box', tag: 'trunk', center: [ 0.405, BY0 + 0.27, 0], size: [0.11, 0.30, 0.40] }
    );

    // 3) bambooPipeG: 竖向引水竹柱 + 竹节环 + 斜向出水管 + 黑棕绳绑扎
    const postX = -0.54, postZ = -0.18;
    cylinder(bambooPipeG, bambooMat, [postX, 0, postZ], [postX, 0.78, postZ], 0.048, 10);
    for (const ny of [0.22, 0.46, 0.70]) torus(bambooPipeG, ropeMat, postX, ny, postZ, 0.048, 0.007, 10).rotation.x = Math.PI / 2;
    // 棕绳交叉绑扎
    torus(bambooPipeG, ropeMat, postX + 0.02, 0.60, postZ + 0.02, 0.056, 0.011, 10).rotation.set(0.5, 0.4, 0);
    const spoutEndY = tier >= 3 ? 0.50 : tier === 2 ? 0.61 : 0.67;
    const spoutEndX = tier >= 3 ? -0.08 : 0.00;
    const spoutEndZ = -0.04;
    cylinder(bambooPipeG, bambooMat, [postX, 0.58, postZ], [spoutEndX, spoutEndY, spoutEndZ], 0.038, 10);
    // 竹嘴斜切暗口
    cylinder(bambooPipeG, toon(0x282b24), [spoutEndX - 0.015, spoutEndY - 0.003, spoutEndZ - 0.003], [spoutEndX + 0.005, spoutEndY, spoutEndZ], 0.026, 8);
    bambooPipeG.userData.interactTag = 'bambooPipe';
    colliders.push(
      { type: 'cylinder', tag: 'bough', a: [postX, 0.04, postZ], b: [postX, 0.78, postZ], radius: 0.046, radialSegs: 12 },
      { type: 'cylinder', tag: 'bough', a: [postX, 0.58, postZ], b: [spoutEndX, spoutEndY, spoutEndZ], radius: 0.038, radialSegs: 10 }
    );

    // 4) ladleRackG: 双竹横架 + 2 把真中空柄杓（T3 其中 1 把落在前缘地面印迹外安全区）
    const rackY = BY0 + 0.44;
    cylinder(ladleRackG, bambooMat, [-0.44, rackY, 0.14], [0.44, rackY, 0.14], 0.014, 8);
    cylinder(ladleRackG, bambooMat, [-0.44, rackY, 0.25], [0.44, rackY, 0.25], 0.014, 8);
    const ladles = [];
    function buildLadle(parentObj, x, y, z, rotY, rotX, rotZ) {
      const lg = group(parentObj, x, y, z);
      lg.rotation.set(rotX, rotY, rotZ);
      cylinder(lg, cedarMat, [0, 0, -0.02], [0, 0, 0.26], 0.009, 6);
      // 空心勺杯（外壁 + 底盘）
      const cupGeo = new T.CylinderGeometry(0.044, 0.040, 0.072, 12, 1, true);
      const cupM = mesh(cupGeo, HKP.makeToonMat({ map: cedarMat.map, color: 0xffffff, side: T.DoubleSide }), lg, true, true);
      cupM.position.set(0, 0.022, -0.055);
      cylinder(lg, cedarMat, [0, -0.014, -0.055], [0, -0.002, -0.055], 0.040, 10);
      return lg;
    }
    // 主互动木柄杓放入独立可拾取部件 ladleG（带杯内动态水位圆片，供拾取舀水展示）
    const l1Rest = { x: -0.15, y: rackY + 0.018, z: 0.14, ry: 0.06 + (rnd() - 0.5) * 0.12 };
    const l1 = buildLadle(ladleG, l1Rest.x, l1Rest.y, l1Rest.z, l1Rest.ry, 0, 0);
    const cupWaterMat = HKP.Water.createSurfaceMaterial('basin', { shape: 1, dirty: tier >= 2 ? 0.35 : 0.0, opacity: 0.88, foamRim: 0.45 });
    const cupWaterMesh = new T.Mesh(new T.CircleGeometry(0.038, 12), cupWaterMat);
    cupWaterMesh.rotation.x = -Math.PI / 2;
    cupWaterMesh.position.set(0, 0.002, -0.055);
    cupWaterMesh.visible = false;
    l1.add(cupWaterMesh);
    ladles.push({ obj: l1, rest: l1Rest });
    let ladleState = 'rack'; // 'rack' | 'held' | 'scooping' | 'dropped'
    root.userData.pickupables = [{
      id: 'chozubachi_ladle',
      label: '杉木柄杓',
      mesh: ladleG,
      partKey: 'ladle',
      action: 'ladle',
      supportedActions: ['pickup', 'scoop', 'pour', 'drop', 'return'],
      getState: () => ladleState,
      triggerAction: (act) => root.userData.electronicInteract && root.userData.electronicInteract.trigger({ tag: act }),
    }];

    let l2Obj = null;
    if (tier >= 3) {
      // T3 第 2 把柄杓掉落于石钵前方地面（z = 0.48 > 0.37 底座前缘，零穿插！）
      l2Obj = buildLadle(ladleRackG, 0.18, 0.046, 0.48, 0.85 + (rnd() - 0.5) * 0.3, 0, Math.PI * 0.48);
    } else {
      l2Obj = buildLadle(ladleRackG, 0.17, rackY + 0.018, 0.14, (tier === 2 ? -0.32 : -0.05) + (rnd() - 0.5) * 0.10, 0, 0);
      ladles.push({ obj: l2Obj, rest: { x: 0.17, y: rackY + 0.018, z: 0.14 } });
    }
    root.userData.pickupables.push({
      id: 'chozubachi_ladle_2',
      label: '杉木柄杓（副杓）',
      mesh: l2Obj,
      partKey: 'ladleRack',
      action: 'ladle',
      supportedActions: ['pickup', 'inspect', 'return'],
    });
    ladleRackG.userData.interactTag = 'ladleRack';
    ladleG.userData.interactTag = 'ladle';
    // 双竹横架 (平顶真圆柱) + 两把可拾取杉木柄杓独立动态贴面碰撞 (勺柄圆柱 + 勺杯圆柱，随拾取/舀水/丢弃实时跟随！)
    l1.userData.colliders = [
      HKP.colliderCylinder('ladle1_handle', [0, 0, -0.015],      [0, 0, 0.26],       0.011, { node: l1 }),
      HKP.colliderCylinder('ladle1_cup',    [0, -0.014, -0.055], [0, 0.058, -0.055], 0.045, { node: l1 }),
    ];
    if (l2Obj) {
      l2Obj.userData.colliders = [
        HKP.colliderCylinder('ladle2_handle', [0, 0, -0.015],      [0, 0, 0.26],       0.011, { node: l2Obj }),
        HKP.colliderCylinder('ladle2_cup',    [0, -0.014, -0.055], [0, 0.058, -0.055], 0.045, { node: l2Obj }),
      ];
    }
    colliders.push(
      { type: 'cylinder', tag: 'branch', a: [-0.44, rackY, 0.14], b: [0.44, rackY, 0.14], radius: 0.015, radialSegs: 10 },
      { type: 'cylinder', tag: 'branch', a: [-0.44, rackY, 0.25], b: [0.44, rackY, 0.25], radius: 0.015, radialSegs: 10 },
      { type: 'cylinder', tag: 'pickup', a: [0, 0, -0.015],      b: [0, 0, 0.26],        radius: 0.011, radialSegs: 8,  bindTo: l1 },
      { type: 'cylinder', tag: 'pickup', a: [0, -0.014, -0.055], b: [0, 0.058, -0.055],  radius: 0.045, radialSegs: 12, bindTo: l1 },
      { type: 'cylinder', tag: 'pickup', a: [0, 0, -0.015],      b: [0, 0, 0.26],        radius: 0.011, radialSegs: 8,  bindTo: l2Obj },
      { type: 'cylinder', tag: 'pickup', a: [0, -0.014, -0.055], b: [0, 0.058, -0.055],  radius: 0.045, radialSegs: 12, bindTo: l2Obj }
    );

    // 5) waterG: 统一 HKP.Water 三渲二物理光学容器水面（真实菲涅尔/焦散/弯月面高光 + 实时落水点扩散涟漪）
    const waterY = tier <= 1 ? BY0 + 0.37 : tier === 2 ? BY0 + 0.26 : BY0 + 0.128;
    const wMat = HKP.Water.createSurfaceMaterial('basin', {
      shape: 0,
      dirty: tier >= 3 ? 0.75 : tier === 2 ? 0.42 : 0.0,
      opacity: tier >= 3 ? 0.55 : 0.94,
      foamRim: 0.55,
      depthScale: 1.15,
    });
    const wPlane = new T.Mesh(new T.PlaneGeometry(0.70, 0.40), wMat);
    wPlane.rotation.x = -Math.PI / 2; // 单轴旋转，杜绝镜像！
    wPlane.position.set(0, waterY, 0);
    waterG.add(wPlane);
    colliders.push({ type: 'box', tag: 'branch', center: [0, waterY, 0], size: [0.70, 0.024, 0.40] });
    if (tier >= 2) {
      colliders.push({ type: 'box', tag: 'branch', center: [-0.14, BY0 + 0.44, -0.25], size: [0.16, 0.08, 0.14] });
    }

    if (tier >= 3) {
      // T3 干涸石钵内散落干枯落叶
      const leafCols = [0x7e4d28, 0x916434, 0x624528];
      for (let lf = 0; lf < 7; lf++) {
        const lm = ellipsoid(waterG, toon(leafCols[lf % 3]), (rnd() - 0.5) * 0.56, waterY + 0.008, (rnd() - 0.5) * 0.28, 0.045, 0.006, 0.028);
        lm.rotation.y = rnd() * Math.PI;
      }
    }

    // 规范 01 §2.1/2.2/2.4/2.5：竹笕物理抛物线水柱 (TubeGeometry + setDrawRange) + HKP.WaterFX 柔边飞溅/有机积水 + 三阶段残余滴落
    const czImpactX = spoutEndX + 0.085, czImpactZ = spoutEndZ + 0.025;
    const czStreamPts = [];
    for (let si = 0; si <= 12; si++) {
      const s = si / 12;
      const sx = spoutEndX + (czImpactX - spoutEndX) * s;
      const sz = spoutEndZ + (czImpactZ - spoutEndZ) * s;
      const sy = (spoutEndY - 0.004) + (waterY - 0.002 - (spoutEndY - 0.004)) * (s * s);
      czStreamPts.push(new T.Vector3(sx, sy, sz));
    }
    const czTubSegs = 28, czRadSegs = 10;
    const czStreamMat = HKP.Water.createFlowMaterial({ speed: 7.6, dirty: tier >= 2 ? 0.48 : 0.05 });
    czStreamMat.side = T.FrontSide;
    const czStreamGeo = new T.TubeGeometry(new T.CatmullRomCurve3(czStreamPts), czTubSegs, tier >= 2 ? 0.0065 : 0.0085, czRadSegs, false);
    const czStreamMesh = new T.Mesh(czStreamGeo, czStreamMat);
    const czPhys = { head: tier <= 1 ? 1.0 : 0.0, tail: 0.0, wasOn: tier <= 1 };
    czStreamMesh.visible = tier <= 1;
    czStreamGeo.setDrawRange(0, tier <= 1 ? czTubSegs * czRadSegs * 6 : 0);
    waterG.add(czStreamMesh);

    const czImpact = (HKP.WaterFX && HKP.WaterFX.createImpactSplashSystem)
      ? HKP.WaterFX.createImpactSplashSystem(waterG, czImpactX, waterY + 0.001, czImpactZ, {
          dirty: tier >= 2 ? 0.50 : 0.05, puddleRadius: 0.14, needPuddle: tier >= 3, beadCount: 10, seed: seed + 521,
        })
      : null;
    const czDripper = (HKP.WaterFX && HKP.WaterFX.createResidualDripper)
      ? HKP.WaterFX.createResidualDripper(waterG, () => new T.Vector3(spoutEndX, spoutEndY - 0.006, spoutEndZ), () => waterY + 0.002, {
          dirty: tier >= 2 ? 0.50 : 0.05,
          onHit: () => {
            if (tier >= 3 && czImpact) czImpact.pulseWet(0.10);
            else if (wMat && wMat.userData && wMat.userData.spawnRipple) wMat.userData.spawnRipple(czImpactX, czImpactZ, 0.55);
          },
        })
      : null;
    if (typeof l1 !== 'undefined' && l1) l1.userData.interactTag = 'ladle';
    if (typeof bambooG !== 'undefined' && bambooG) bambooG.userData.interactTag = 'bambooPipe';

    // 重力水滴与溅射池
    const drops = [];
    const dropGeo = new T.SphereGeometry(0.011, 7, 7);
    const dropMat = new T.MeshBasicMaterial({ color: tier >= 2 ? 0x8ea69a : 0xbde8f5, transparent: true, opacity: 0.85 });
    let flowMode = tier <= 1 ? 1 : tier === 2 ? 0.45 : 0; // 0=停, 0.45=滴水, 1=细流, 1.8=强流
    let burstDropTimer = 0;
    let dropAcc = 0;
    let ladleDipTimer = 0;

    function spawnDrop() {
      const m = new T.Mesh(dropGeo, dropMat);
      m.position.set(spoutEndX, spoutEndY - 0.01, spoutEndZ);
      m.scale.set(0.85, 1.55, 0.85);
      waterG.add(m);
      drops.push({ mesh: m, vx: 0.22 + Math.random() * 0.08, vy: -0.15, vz: 0.05 + (Math.random() - 0.5) * 0.04, splash: false, age: 0 });
    }

    let ripplePhase = 0, _lastRipBucket = -1;
    function redrawWater(dt) {
      ripplePhase += dt * (1.5 + flowMode * 1.2);
      const bucket = Math.floor(ripplePhase);
      if (bucket !== _lastRipBucket && (flowMode > 0.05 || burstDropTimer > 0)) {
        _lastRipBucket = bucket;
        wMat.userData.spawnRipple(spoutEndX + 0.06, spoutEndZ + 0.02, Math.min(1.0, 0.55 + flowMode * 0.25));
      }
    }
    redrawWater(0.016);

    const quickButtons = [
      { label: tier >= 3 ? '💧 敲残竹滴水' : '💧 切换水流', tag: 'bambooPipe' },
      { label: '✋ 拾取 / 放回木杓', tag: 'pickup' },
      { label: tier >= 3 ? '🥄 残杓试舀' : '🥄 接水倾倒', tag: 'ladle' },
      { label: '⬇️ 丢弃木杓', tag: 'drop' },
    ];

    let scoopTime = -1; // -1=非舀水，0..4.8=完整高抬避障四段接水/倾倒/归位动画
    let pourAcc = 0;
    let ladleTarget = { x: l1Rest.x, y: l1Rest.y, z: l1Rest.z, rx: 0, ry: l1Rest.ry, rz: 0 };
    const heldPose = { x: -0.05, y: rackY + 0.30, z: 0.36, rx: -0.18, ry: 0.14, rz: 0.06 };
    const dropPose = { x: -0.24, y: 0.044, z: 0.50, rx: 0, ry: -0.62, rz: Math.PI * 0.48 };

    function spawnPourDrop(px, py, pz) {
      const m = new T.Mesh(dropGeo, dropMat);
      m.position.set(px, py, pz);
      m.scale.set(0.75, 1.35, 0.75);
      waterG.add(m);
      drops.push({ mesh: m, vx: -0.14 + (Math.random() - 0.5) * 0.06, vy: -0.18, vz: -0.12 + (Math.random() - 0.5) * 0.06, splash: false, age: 0 });
    }

    // [资产库标准子件拾取协议] 杉木柄杓注册为独立可分离件（瞄准柄杓按 E 真实拾取带走/按 G 抛掷/对准竹架放回）
    const ladleDet = {
      id: 'ladle',
      label: '杉木柄杓',
      story: '手水舍竹架上的杉木柄杓，散发着淡雅木香与山泉水汽（可按 G 扔掉，或对准手水舍竹架按 E 放回）。',
      node: l1,
      parentNode: ladleG,
      restPos: [l1Rest.x, l1Rest.y, l1Rest.z],
      restRot: [0, l1Rest.ry, 0],
      returnNode: ladleRackG,
      returnOffsetY: 0.08,
      returnRadius: 0.44,
      detached: false,
      physOpts: { hx: 0.06, hy: 0.04, hz: 0.18, cy: 0.03, r: 0.12, mass: 0.18, matType: 'wood', buoyant: true, restEuler: [0, 0], restHy: 0.035 },
    };
    root.userData.detachables = [ladleDet];

    HKP.attachElectronicFX(root, {
      id: 'chozubachi',
      label: '竹笕细水流手水舍',
      initialStatus: '支持水流切换，及独立木杓拾取、高抬接水倾倒、丢弃与放回竹架',
      quickButtons,
      onTrigger: (api, hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'bambooPipe';
        if (tag === 'pickup' || tag === 'return') {
          scoopTime = -1;
          cupWaterMesh.visible = false;
          if (ladleState === 'held') {
            ladleState = 'rack';
            ladleTarget = { x: l1Rest.x, y: l1Rest.y, z: l1Rest.z, rx: 0, ry: l1Rest.ry, rz: 0 };
            api.statusText = '已将杉木柄杓平稳放回竹架';
          } else {
            ladleState = 'held';
            ladleTarget = { ...heldPose };
            api.statusText = '已拾取独立杉木柄杓（可点击「接水倾倒」「丢弃木杓」或再次点击放回）';
          }
          return;
        }
        if (tag === 'drop') {
          scoopTime = -1;
          cupWaterMesh.visible = false;
          ladleState = 'dropped';
          ladleTarget = { ...dropPose };
          api.statusText = '杉木柄杓已丢落至石钵前地面（点击「拾取 / 放回木杓」可重新拾起）';
          return;
        }
        if (tag === 'ladle' || tag === 'ladleRack' || tag === 'scoop' || tag === 'pour') {
          if (ladleDet && ladleDet.detached) {
            flowMode = flowMode > 1.2 ? 0.35 : flowMode > 0.6 ? 1.65 : 1.0;
            api.statusText = '杉木柄杓已被拿走，已切换竹笕水流';
            return;
          }
          ladleState = 'scooping';
          scoopTime = 0;
          ripplePhase += 0.5;
          api.statusText = tier >= 3 ? '高抬残杓绕过竹架试舀干涸石钵…' : '高抬木杓绕过竹架接满竹笕清水并倾斜倒回石钵…';
        } else if (tier >= 3) {
          burstDropTimer = 1.8;
          spawnDrop();
          api.statusText = '轻敲枯竹，残水滴落石钵…';
        } else {
          flowMode = flowMode > 1.2 ? 0.35 : flowMode > 0.6 ? 1.65 : 1.0;
          api.statusText = flowMode > 1.2 ? '竹笕水流调大（汩汩注入）' : flowMode < 0.6 ? '竹笕调为细微滴流' : '竹笕恢复舒缓细流';
        }
      },
      onReset: (api) => {
        scoopTime = -1;
        ladleState = 'rack';
        ladleTarget = { x: l1Rest.x, y: l1Rest.y, z: l1Rest.z, rx: 0, ry: l1Rest.ry, rz: 0 };
        l1.position.set(l1Rest.x, l1Rest.y, l1Rest.z);
        l1.rotation.set(0, l1Rest.ry, 0);
        cupWaterMesh.visible = false;
        api.statusText = '已复位至初始状态';
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        const activeFlow = burstDropTimer > 0 ? 0.8 : flowMode;
        if (burstDropTimer > 0) burstDropTimer = Math.max(0, burstDropTimer - cdt);
        const czOn = activeFlow >= 0.85;
        if (czOn) {
          if (!czPhys.wasOn) { if (czPhys.tail >= czPhys.head - 0.02) { czPhys.head = 0; czPhys.tail = 0; } else { czPhys.tail = 0; } }
          czPhys.head = Math.min(1.0, czPhys.head + cdt * 2.8);
          czPhys.tail = Math.max(0.0, czPhys.tail - cdt * 5.0);
          if (czDripper) czDripper.cancel();
        } else {
          if (czPhys.wasOn && czDripper) czDripper.trigger(4);
          if (czPhys.head > czPhys.tail + 0.002) {
            czPhys.head = Math.min(1.0, czPhys.head + cdt * 3.2);
            czPhys.tail = Math.min(czPhys.head, czPhys.tail + cdt * 3.2);
          } else { czPhys.head = 0; czPhys.tail = 0; }
        }
        czPhys.wasOn = czOn;
        const czActive = (czPhys.head - czPhys.tail) > 0.005;
        czStreamMesh.visible = czActive;
        if (czActive) {
          const s0 = Math.max(0, Math.floor(czPhys.tail * czTubSegs));
          const s1 = Math.min(czTubSegs, Math.ceil(czPhys.head * czTubSegs));
          czStreamGeo.setDrawRange(s0 * czRadSegs * 6, Math.max(0, s1 - s0) * czRadSegs * 6);
        } else {
          czStreamGeo.setDrawRange(0, 0);
        }
        const czHitting = czActive && czPhys.head >= 0.88 && czPhys.tail < 0.94;
        if (czImpact) czImpact.update(czHitting, cdt);
        if (czDripper) czDripper.update(cdt);
        if (activeFlow > 0.05 && !czOn) {
          dropAcc += cdt * (activeFlow * 4.5);
          while (dropAcc >= 1) { dropAcc -= 1; spawnDrop(); }
        }
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.age += cdt;
          d.vy -= 9.8 * cdt;
          d.mesh.position.x += d.vx * cdt;
          d.mesh.position.y += d.vy * cdt;
          d.mesh.position.z += d.vz * cdt;
          if (!d.splash && d.mesh.position.y <= waterY) {
            d.splash = true;
            d.mesh.position.y = waterY + 0.006;
            d.vy = 0.55 + Math.random() * 0.45;
            d.vx = (Math.random() - 0.5) * 0.65;
            d.vz = (Math.random() - 0.5) * 0.65;
            d.mesh.scale.set(0.55, 0.55, 0.55);
          } else if ((d.splash && d.mesh.position.y <= waterY) || d.age > 1.2) {
            waterG.remove(d.mesh);
            drops.splice(i, 1);
          }
        }
        // 独立木杓零穿模高抬轨迹：全程杓柄仰角抬高越过双竹架(rackY=0.50)，绝不穿模！（若已被玩家拾取离架则交由手持/物理系统接管）
        if (ladleDet && ladleDet.detached) {
          scoopTime = -1;
          cupWaterMesh.visible = false;
        } else if (scoopTime >= 0) {
          scoopTime += cdt;
          const ease = (u) => u * u * (3 - 2 * u);
          const lerp = (a, b, u) => a + (b - a) * u;
          // 关键避障：接水点 y=0.555 且 rx=-0.42 使 +z 长柄高举至 y=0.66 >> rackY(0.50)，100% 零穿竹架！
          const liftPos = { x: l1Rest.x + 0.04, y: rackY + 0.20, z: l1Rest.z + 0.04, rx: -0.36, ry: -0.10, rz: 0 };
          const fillPos = { x: spoutEndX + 0.06, y: Math.max(rackY + 0.055, spoutEndY - 0.10), z: spoutEndZ + 0.09, rx: -0.42, ry: -0.22, rz: 0 };
          const pourPos = { x: 0.08, y: rackY + 0.26, z: 0.16, rx: -0.22, ry: 0.22, rz: 0.78 };
          if (scoopTime < 0.45) {
            // 阶段1：先垂直抬离竹架
            const u = ease(scoopTime / 0.45);
            l1.position.set(lerp(l1Rest.x, liftPos.x, u), lerp(l1Rest.y, liftPos.y, u), lerp(l1Rest.z, liftPos.z, u));
            l1.rotation.set(lerp(0, liftPos.rx, u), lerp(l1Rest.ry, liftPos.ry, u), 0);
            cupWaterMesh.visible = false;
          } else if (scoopTime < 0.95) {
            // 阶段2：高位平移至竹笕出水口下方（杓柄保持高举）
            const u = ease((scoopTime - 0.45) / 0.50);
            l1.position.set(lerp(liftPos.x, fillPos.x, u), lerp(liftPos.y, fillPos.y, u), lerp(liftPos.z, fillPos.z, u));
            l1.rotation.set(lerp(liftPos.rx, fillPos.rx, u), lerp(liftPos.ry, fillPos.ry, u), 0);
          } else if (scoopTime < 2.25) {
            // 阶段3：稳态接水充盈
            const u = (scoopTime - 0.95) / 1.30;
            l1.position.set(fillPos.x, fillPos.y + Math.sin(u * Math.PI * 3) * 0.005, fillPos.z);
            l1.rotation.set(fillPos.rx, fillPos.ry, 0);
            if (tier < 3) {
              cupWaterMesh.visible = true;
              cupWaterMesh.position.y = 0.004 + u * 0.042;
            }
          } else if (scoopTime < 3.75) {
            // 阶段4：高位抬起倾斜倾倒抛物线清水
            const u = ease(Math.min(1, (scoopTime - 2.25) / 0.55));
            l1.position.set(lerp(fillPos.x, pourPos.x, u), lerp(fillPos.y, pourPos.y, u), lerp(fillPos.z, pourPos.z, u));
            l1.rotation.set(lerp(fillPos.rx, pourPos.rx, u), lerp(fillPos.ry, pourPos.ry, u), lerp(0, pourPos.rz, u));
            if (tier < 3) {
              const pu = Math.max(0, (scoopTime - 2.55) / 1.15);
              cupWaterMesh.visible = pu < 0.95;
              cupWaterMesh.position.y = Math.max(0.002, 0.046 * (1 - pu));
              if (pu > 0 && pu < 0.92) {
                pourAcc += cdt * 18;
                while (pourAcc >= 1) {
                  pourAcc -= 1;
                  spawnPourDrop(l1.position.x - 0.03, l1.position.y - 0.02, l1.position.z - 0.05);
                }
              }
            }
          } else if (scoopTime < 4.55) {
            // 阶段5：从高空平稳落回竹架
            const u = ease((scoopTime - 3.75) / 0.80);
            l1.position.set(lerp(pourPos.x, l1Rest.x, u), lerp(pourPos.y, l1Rest.y, u) + Math.sin(u * Math.PI) * 0.08, lerp(pourPos.z, l1Rest.z, u));
            l1.rotation.set(lerp(pourPos.rx, 0, u), lerp(pourPos.ry, l1Rest.ry, u), lerp(pourPos.rz, 0, u));
            cupWaterMesh.visible = false;
          } else {
            scoopTime = -1;
            ladleState = 'rack';
            ladleTarget = { x: l1Rest.x, y: l1Rest.y, z: l1Rest.z, rx: 0, ry: l1Rest.ry, rz: 0 };
            l1.position.set(l1Rest.x, l1Rest.y, l1Rest.z);
            l1.rotation.set(0, l1Rest.ry, 0);
            cupWaterMesh.visible = false;
          }
        } else {
          // 非舀水时平滑插值到拾取手持位 / 丢弃地面位 / 竹架原位
          const k = Math.min(1, cdt * 7.5);
          l1.position.x += (ladleTarget.x - l1.position.x) * k;
          l1.position.y += (ladleTarget.y - l1.position.y) * k;
          l1.position.z += (ladleTarget.z - l1.position.z) * k;
          l1.rotation.x += (ladleTarget.rx - l1.rotation.x) * k;
          l1.rotation.y += (ladleTarget.ry - l1.rotation.y) * k;
          l1.rotation.z += (ladleTarget.rz - l1.rotation.z) * k;
        }
        redrawWater(cdt);
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Water/stream/drip/splash FX live under waterG and update geometry/visibility
    // every frame -> keep them out of the flatten pass. Ladles + cup water are the
    // only other closure-animated nodes here (pickup/detach metadata also protects them).
    waterG.userData.noBatch = true;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [l1, l2Obj, cupWaterMesh, waterG];
    return HKP.finalizeProp(root, {
      base: baseG, basin: basinG, bambooPipe: bambooPipeG, ladleRack: ladleRackG, ladle: ladleG, water: waterG,
    }, 'park_shrine/chozubachi', seed, weathering);
  }
  function buildWaterPumpWell(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'castIronPump';
    const rng = _psRng(seed + 408);
    const tier = weathering < 0.18 ? 0 : weathering < 0.48 ? 1 : weathering < 0.76 ? 2 : 3;
    const root = HKP.createPropRoot(parent, opts, `prop_pump_${variant}`);

    const baseG  = group(root, 0, 0, 0, 'base');
    const bodyG  = group(root, 0, 0, 0, 'body');
    const spoutG = group(root, 0, 0, 0, 'spout');
    const leverG = group(root, 0, 0, 0, 'lever');
    const waterG = group(root, 0, 0, 0, 'water');

    // 程序化材质（昭和墨绿铸铁泵体 + 深铁配件 + 苔藓风化水泥基座）
    const concMat = HKP.makeToonMat({ map: _psStoneTex(seed + 11, tier, tier >= 2 ? 0x8f8e83 : 0xa8a69d), color: 0xffffff });
    const pumpHex = tier === 0 ? 0x325a4d : tier === 1 ? 0x36564a : tier === 2 ? 0x425249 : 0x4a4741;
    const pumpMat = HKP.makeToonMat({ map: _psMetalTex(seed + 22, tier, pumpHex), color: 0xffffff });
    const ironMat = HKP.makeToonMat({ map: _psMetalTex(seed + 33, Math.min(3, tier + 1), 0x3c4044), color: 0xffffff });
    const rodMat  = toon(tier >= 3 ? 0x6b5849 : tier >= 2 ? 0x8f8a82 : 0xb8bec2);
    const gripMat = toon(tier >= 3 ? 0x5c4230 : 0x7b4c2e);

    // 1) baseG: 泵体水泥基座 + 右侧 (+X) 真凹槽混凝土排水池（无粗糙木桶！）
    box(baseG, concMat, -0.04, 0.05, 0, 0.44, 0.10, 0.48, true);
    // 排水池底板（y=0..0.055）与三侧矮沿（形成真实凹槽，承接出水口落水）
    box(baseG, concMat, 0.36, 0.0275, 0, 0.38, 0.055, 0.46, true);
    box(baseG, concMat, 0.535, 0.072, 0, 0.045, 0.065, 0.46, true);   // 外端沿
    box(baseG, concMat, 0.36, 0.072, -0.208, 0.38, 0.065, 0.045, true); // 后沿
    box(baseG, concMat, 0.36, 0.072,  0.208, 0.38, 0.065, 0.045, true); // 前沿
    // 排水口铁篦子
    cylinder(baseG, ironMat, [0.46, 0.055, 0], [0.46, 0.060, 0], 0.036, 10);
    // 铸铁底座法兰盘 + 4 颗地脚六角螺栓
    cylinder(baseG, ironMat, [0, 0.10, 0], [0, 0.132, 0], 0.145, 12);
    for (let i = 0; i < 4; i++) {
      const a = (i + 0.5) * Math.PI * 0.5;
      cylinder(baseG, rodMat, [Math.cos(a) * 0.118, 0.132, Math.sin(a) * 0.118], [Math.cos(a) * 0.118, 0.152, Math.sin(a) * 0.118], 0.014, 6);
    }

    // 2) bodyG: 昭和手压泵主体（锥形下柱 + 加强筋储水腔 + 顶环领 + 支点双耳 + 联动活塞杆）
    const lowerCol = new T.Mesh(new T.CylinderGeometry(0.088, 0.118, 0.36, 12), pumpMat);
    lowerCol.position.set(0, 0.312, 0);
    bodyG.add(lowerCol);
    // 鼓腹储水泵腔 + 3 道铸铁加强箍
    const chamber = new T.Mesh(new T.CylinderGeometry(0.114, 0.108, 0.36, 14), pumpMat);
    chamber.position.set(0, 0.672, 0);
    bodyG.add(chamber);
    for (const ry of [0.505, 0.675, 0.845]) {
      const rib = new T.Mesh(new T.CylinderGeometry(0.122, 0.122, 0.024, 14), ironMat);
      rib.position.set(0, ry, 0);
      bodyG.add(rib);
    }
    // 顶口收口碗与压盖
    const capMesh = new T.Mesh(new T.CylinderGeometry(0.132, 0.108, 0.11, 14), pumpMat);
    capMesh.position.set(0, 0.915, 0);
    bodyG.add(capMesh);
    cylinder(bodyG, ironMat, [0, 0.97, 0], [0, 1.005, 0], 0.126, 12);
    // 左侧 (-X) 支点双耳支架（开槽夹住压杆，枢轴精准位于 (-0.125, 1.045, 0)）
    const PIV_X = -0.125, PIV_Y = 1.045, SHORT_ARM = 0.125;
    box(bodyG, ironMat, -0.112, 1.022, -0.028, 0.075, 0.092, 0.016);
    box(bodyG, ironMat, -0.112, 1.022,  0.028, 0.075, 0.092, 0.016);
    cylinder(bodyG, rodMat, [PIV_X, PIV_Y, -0.042], [PIV_X, PIV_Y, 0.042], 0.012, 8);
    // 可上下往复运动的垂直活塞杆 + 顶端铰接 U 形叉头（随压杆短臂末端实时精确对齐，零分离穿模！）
    const pistonG = group(bodyG, 0, 0, 0, 'piston');
    cylinder(pistonG, rodMat, [0, 0.90, 0], [0, 1.045, 0], 0.015, 8);
    // 顶部开槽铰接叉耳（夹住短臂末端销钉）
    box(pistonG, ironMat, 0, 1.045, -0.016, 0.036, 0.034, 0.010);
    box(pistonG, ironMat, 0, 1.045,  0.016, 0.036, 0.034, 0.010);
    cylinder(pistonG, rodMat, [0, 1.045, -0.026], [0, 1.045, 0.026], 0.009, 8);

    // T3 缠绕泵体下柱的有叶藤蔓（绝非裸绿管）
    if (tier >= 3) {
      const vPts = [];
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const a = -0.6 + t * Math.PI * 2.2;
        const r = 0.128 - t * 0.01;
        vPts.push([Math.cos(a) * r, 0.11 + t * 0.68, Math.sin(a) * r]);
      }
      _psLeafyVine(bodyG, vPts, rng, 0.72);
    }

    // 3) spoutG: 铸铁出水嘴（带根部法兰、半槽流道、微翘嘴唇与提桶挂钩）
    cylinder(spoutG, ironMat, [0.10, 0.62, 0], [0.14, 0.61, 0], 0.056, 10);
    cylinder(spoutG, pumpMat, [0.13, 0.61, 0], [0.36, 0.555, 0], 0.038, 10);
    // 嘴口真双壁厚中空铸铁圆孔（外壁 R=0.043 + 倒角管唇 + 内缩 44mm 真中空暗色出水孔 R=0.025）
    {
      const spA = new T.Vector3(0.350, 0.558, 0), spB = new T.Vector3(0.396, 0.542, 0);
      const spDir = spB.clone().sub(spA);
      const spLen = spDir.length();
      const spQuat = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), spDir.clone().normalize());
      // 自底向上双壁闭环 LatheGeometry（严格外法线）
      const lipPts = [
        new T.Vector2(0.025, 0.000),
        new T.Vector2(0.043, 0.000),
        new T.Vector2(0.044, spLen * 0.85),
        new T.Vector2(0.041, spLen),
        new T.Vector2(0.027, spLen),
        new T.Vector2(0.025, spLen * 0.86),
        new T.Vector2(0.025, 0.004),
      ];
      const lipGeo = new T.LatheGeometry(lipPts, 16);
      const lipMesh = new T.Mesh(lipGeo, ironMat);
      lipMesh.position.copy(spA);
      lipMesh.quaternion.copy(spQuat);
      lipMesh.castShadow = true;
      lipMesh.receiveShadow = true;
      spoutG.add(lipMesh);
      // 管腔深处暗色内孔底面（营造深邃真实出水孔洞）
      const boreMat = new T.MeshBasicMaterial({ color: 0x0a0e10 });
      const boreWall = new T.Mesh(new T.CylinderGeometry(0.0242, 0.0242, spLen * 0.92, 14, 1, true), new T.MeshBasicMaterial({ color: 0x11171a, side: T.BackSide }));
      boreWall.position.copy(spA).addScaledVector(spDir, 0.50);
      boreWall.quaternion.copy(spQuat);
      spoutG.add(boreWall);
      const boreBack = new T.Mesh(new T.CircleGeometry(0.0245, 14), boreMat);
      boreBack.position.copy(spA).addScaledVector(spDir, 0.08);
      boreBack.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), spDir.clone().normalize());
      spoutG.add(boreBack);
    }
    box(spoutG, ironMat, 0.33, 0.515, 0, 0.018, 0.036, 0.018);
    box(spoutG, ironMat, 0.342, 0.498, 0, 0.030, 0.014, 0.018);

    // 4) leverG: 以支点 (PIV_X, PIV_Y, 0) 为铰轴的一体铸造手摇压杆（短臂+枢轴毂+长臂连续一体，绝不分离！）
    const leverPivot = group(leverG, PIV_X, PIV_Y, 0, 'leverPivot');
    // 枢轴加强圆毂
    cylinder(leverPivot, ironMat, [0, 0, -0.018], [0, 0, 0.018], 0.024, 10);
    // 向右刚性延伸至活塞销轴 (SHORT_ARM, 0, 0) 的一体短臂（末端圆孔套住活塞叉销）
    box(leverPivot, ironMat, SHORT_ARM * 0.5, 0, 0, SHORT_ARM + 0.016, 0.024, 0.018);
    cylinder(leverPivot, ironMat, [SHORT_ARM, 0, -0.011], [SHORT_ARM, 0, 0.011], 0.015, 8);
    // 向左外伸主铸铁压杆 + 末端配重球 + 木握把
    cylinder(leverPivot, ironMat, [0, 0, 0], [-0.36, 0.10, 0], 0.019, 8);
    const weightBall = new T.Mesh(new T.SphereGeometry(0.036, 10, 8), ironMat);
    weightBall.position.set(-0.37, 0.104, 0);
    leverPivot.add(weightBall);
    cylinder(leverPivot, gripMat, [-0.37, 0.104, 0], [-0.50, 0.142, 0], 0.022, 8);

    // 实时同步活塞拉杆与压杆短臂末端销钉（严格几何约束：dy = SHORT_ARM * sin(angle)）
    function syncLeverAndPiston(ang) {
      leverPivot.rotation.z = ang;
      const pinX = PIV_X + SHORT_ARM * Math.cos(ang);
      const pinY = PIV_Y + SHORT_ARM * Math.sin(ang);
      pistonG.position.set(pinX, pinY - PIV_Y, 0);
    }
    const baseLeverAngle = tier >= 3 ? -0.28 : 0.04;
    syncLeverAndPiston(baseLeverAngle);

    // 5) waterG: 统一 HKP.Water 三渲二物理光学排水槽水面（严丝合缝铺满混凝土内腔 x:0.18..0.5125, z:-0.1855..0.1855）
    const BASIN_CX = 0.346, BASIN_W = 0.334, BASIN_D = 0.372;
    const IMPACT_X = 0.448, IMPACT_Z = 0.0; // 精准落入水槽内排水篦子旁，距右沿内壁 0.5125 留足 6.4cm 余量
    const puddleMat = HKP.Water.createSurfaceMaterial('basin', {
      shape: 0,
      dirty: tier >= 2 ? 0.46 : 0.02,
      opacity: tier >= 3 ? 0.0 : 0.84,
      foamRim: 0.38,
    });
    const puddleMesh = new T.Mesh(new T.PlaneGeometry(BASIN_W, BASIN_D, 1, 1), puddleMat);
    puddleMesh.rotation.x = -Math.PI / 2;
    puddleMesh.position.set(BASIN_CX, 0.068, 0);
    waterG.add(puddleMesh);

    // 连续光滑抛物线拱形水柱（HKP.Water.createFlowMaterial，从嘴口内部 (0.382,0.526,0) 自然弧落至槽内水面 (0.448,0.066,0)）
    const streamPts = [];
    for (let i = 0; i <= 12; i++) {
      const t = i / 12;
      const sx = 0.382 + (IMPACT_X - 0.382) * t;
      const sy = 0.526 - 0.042 * t - 0.418 * t * t;
      streamPts.push(new T.Vector3(sx, sy, 0));
    }
    const streamCurve = new T.CatmullRomCurve3(streamPts);
    const _wpTubSegs = 22, _wpRadSegs = 10;
    const _wpIdxPerSeg = _wpRadSegs * 6;
    const streamGeo = new T.TubeGeometry(streamCurve, _wpTubSegs, 0.011, _wpRadSegs, false);
    streamGeo.setDrawRange(0, 0);
    const streamMat = HKP.Water.createFlowMaterial({ dirty: tier >= 2 ? 0.46 : 0.0, speed: 9.5 });
    const streamMesh = new T.Mesh(streamGeo, streamMat);
    streamMesh.visible = false;
    waterG.add(streamMesh);
    // 规范 v3.0 2.5 & 2.4：接入统一 HKP.WaterFX 3D飞溅水冠+有机积水（零 RingGeometry！）与三阶段残余滴落
    const _wpImpact = (HKP.WaterFX && HKP.WaterFX.createImpactSplashSystem)
      ? HKP.WaterFX.createImpactSplashSystem(waterG, IMPACT_X, 0.068, IMPACT_Z, {
          dirty: tier >= 2 ? 0.55 : 0.05, puddleRadius: 0.14, needPuddle: tier >= 3, beadCount: 12, seed: seed + 408,
        })
      : null;
    const _wpDripper = (HKP.WaterFX && HKP.WaterFX.createResidualDripper)
      ? HKP.WaterFX.createResidualDripper(waterG, () => new T.Vector3(0.388, 0.522, 0), () => puddleMesh.position.y, {
          dirty: tier >= 2 ? 0.55 : 0.05,
          onHit: (hx, hz) => {
            if (tier >= 3 && _wpImpact) _wpImpact.pulseWet(0.14);
            puddleMat.userData.spawnRipple(hx - BASIN_CX, -hz, 0.55);
          },
        })
      : null;

    // 落点水花微珠池（细碎半透明水花，从落点 (IMPACT_X, 0.068, 0) 四周弹起；T3 仅渗出几滴锈水）
    const splashMat = HKP.makeToonMat({
      color: tier >= 3 ? 0x8d633f : tier >= 2 ? 0x9aa494 : 0xd6f3f2,
      transparent: true,
      opacity: tier >= 3 ? 0.85 : 0.72,
      depthWrite: false,
    });
    const splashGeo = new T.SphereGeometry(tier >= 3 ? 0.0065 : 0.0046, 6, 5);
    const drops = [];
    for (let i = 0; i < 14; i++) {
      const m = new T.Mesh(splashGeo, splashMat);
      m.visible = false;
      waterG.add(m);
      drops.push({ mesh: m, active: false, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, life: 0 });
    }

    // T3 排水槽内几片干枯落叶
    if (tier >= 3) {
      const lf1 = toon(0x7d5a34), lf2 = toon(0x9a7140);
      [[0.31, 0.060, 0.09, 0.5], [0.42, 0.060, -0.07, -0.9], [0.27, 0.060, -0.11, 1.3]].forEach(([lx, ly, lz, rot], idx) => {
        const lf = new T.Mesh(new T.CylinderGeometry(0.028, 0.016, 0.004, 6), idx % 2 ? lf1 : lf2);
        lf.scale.set(1.3, 1, 0.72);
        lf.position.set(lx, ly, lz);
        lf.rotation.y = rot;
        baseG.add(lf);
      });
    }

    HKP.snapToGround(root, 0);

    // 精准 5 组碰撞体
    const wpCols = [
      { type: 'box', tag: 'trunk', center: [-0.04, 0.05, 0], size: [0.44, 0.10, 0.48] },
      { type: 'box', tag: 'trunk', center: [0.36, 0.045, 0], size: [0.40, 0.09, 0.48] },
      { type: 'cylinder', tag: 'trunk', a: [0, 0.10, 0], b: [0, 0.145, 0], radius: 0.145, radialSegs: 12 },
      { type: 'frustum',  tag: 'trunk', a: [0, 0.13, 0], b: [0, 0.49, 0], rA: 0.118, rB: 0.088, radialSegs: 12 },
      { type: 'cylinder', tag: 'trunk', a: [0, 0.49, 0], b: [0, 0.85, 0], radius: 0.120, radialSegs: 14 },
      { type: 'frustum',  tag: 'trunk', a: [0, 0.85, 0], b: [0, 0.97, 0], rA: 0.108, rB: 0.132, radialSegs: 14 },
      { type: 'cylinder', tag: 'bough', a: [0.10, 0.62, 0], b: [0.40, 0.54, 0], radius: 0.052, radialSegs: 10 },
      { type: 'cylinder', tag: 'branch', a: [0, 0, -0.02], b: [SHORT_ARM, 0, 0], radius: 0.022, radialSegs: 8, bindTo: leverPivot },
      { type: 'cylinder', tag: 'branch', a: [0, 0, 0], b: [-0.50, 0.142, 0], radius: 0.026, radialSegs: 8, bindTo: leverPivot },
      { type: 'cylinder', tag: 'branch', a: [0, 0.90, 0], b: [0, 1.06, 0], radius: 0.026, radialSegs: 8, bindTo: pistonG }
    ];
    if (tier >= 3) {
      const wpVine = [];
      for (let i = 0; i <= 6; i++) {
        const t = i / 6, a = -0.6 + t * Math.PI * 2.2, r = 0.128 - t * 0.01;
        wpVine.push([Math.cos(a) * r, 0.12 + t * 0.72, Math.sin(a) * r]);
      }
      // 柔性藤蔓不设碰撞体
    }
    HKP.bindColliders(root, wpCols);

    // Root-level tag keeps every part clickable (hit resolution walks up to the root)
    // without tagging each mesh, which would block the static batch pass.
    root.userData.interactTag = 'pump';

    // 交互：按压抽水（压杆+活塞联动+连续抛物线水柱+落点飞溅与精准同心涟漪） / 轻晃压杆
    let pumpTimer = 0;
    let pumpMode = 'pump';
    let emitAcc = 0;
    let rippleAcc = 0;
    let streamFlow = 0;
    let wpHead = 0, wpTail = 0, wpWasActive = false;
    let puddleWet = tier >= 3 ? 0.0 : 0.76;
    let localT = 0;

    function spawnSplash() {
      const d = drops.find(it => !it.active);
      if (!d) return;
      d.active = true;
      d.life = 0;
      if (tier >= 3) {
        // T3 锈死：仅从嘴口滴落几滴锈水，垂直落入槽内
        d.x = 0.392 + (Math.random() - 0.5) * 0.008;
        d.y = 0.522;
        d.z = (Math.random() - 0.5) * 0.010;
        d.vx = 0.05 + Math.random() * 0.03;
        d.vy = -0.10;
        d.vz = (Math.random() - 0.5) * 0.02;
        d.mesh.scale.set(0.85, 1.35, 0.85);
      } else {
        // 正常抽水：在水柱落点 (IMPACT_X, waterY, 0) 四周弹起细碎水花微珠
        const ang = Math.random() * Math.PI * 2;
        const spd = 0.08 + Math.random() * 0.14;
        d.x = IMPACT_X + (Math.random() - 0.5) * 0.016;
        d.y = puddleMesh.position.y + 0.004;
        d.z = IMPACT_Z + (Math.random() - 0.5) * 0.016;
        d.vx = Math.cos(ang) * spd;
        d.vy = 0.30 + Math.random() * 0.28;
        d.vz = Math.sin(ang) * spd;
        d.mesh.scale.setScalar(0.8 + Math.random() * 0.5);
      }
      d.mesh.position.set(d.x, d.y, d.z);
      d.mesh.visible = true;
    }

    HKP.attachElectronicFX(root, {
      id: 'waterPumpWell',
      label: '手压铸铁老水井',
      initialStatus: tier >= 3 ? '压杆锈死：仅能吱嘎微晃并渗出几滴锈水' : '点击反复按压抽水，观察活塞联动与连续抛物线水柱',
      quickButtons: [
        { label: '💧 按压抽水', tag: 'pump' },
        { label: '🔧 轻晃压杆', tag: 'rock' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'pump';
        pumpMode = tag === 'rock' ? 'rock' : 'pump';
        pumpTimer = pumpMode === 'rock' ? 0.9 : (tier >= 3 ? 1.0 : 2.8);
        api.statusText = pumpMode === 'rock' ? '轻晃铸铁压杆，活塞连杆发出清脆金属声…' : (tier >= 3 ? '压杆锈死吱嘎微颤，井口渗出几滴锈水…' : '压杆往复抽水，清泉呈连续抛物线注入排水槽…');
      },
      onReset() {
        pumpTimer = 0;
        streamFlow = 0;
        wpHead = 0; wpTail = 0; wpWasActive = false;
        streamGeo.setDrawRange(0, 0);
        streamMesh.visible = false;
        if (_wpDripper) _wpDripper.cancel();
        syncLeverAndPiston(baseLeverAngle);
        drops.forEach(d => { d.active = false; d.mesh.visible = false; });
        puddleWet = tier >= 3 ? 0.0 : 0.76;
        puddleMesh.position.y = 0.068;
        puddleMat.uniforms.uOpacity.value = tier >= 3 ? 0.0 : 0.84;
      },
      onUpdate(dt) {
        const cdt = Math.min(dt, 0.05);
        localT += cdt;
        let targetFlow = 0;
        if (pumpTimer > 0) {
          pumpTimer = Math.max(0, pumpTimer - cdt);
          if (tier >= 3) {
            const jiggle = Math.sin(localT * 26) * 0.042 * Math.min(1, pumpTimer);
            syncLeverAndPiston(baseLeverAngle + jiggle);
            if (pumpMode === 'pump') {
              emitAcc += cdt;
              if (emitAcc > 0.24) { emitAcc = 0; spawnSplash(); }
            }
          } else {
            const amp = pumpMode === 'rock' ? 0.24 : (tier >= 2 ? 0.36 : 0.46);
            const freq = pumpMode === 'rock' ? 6.5 : 8.5;
            const swing = Math.sin(localT * freq) * amp * Math.min(1, pumpTimer * 1.6);
            syncLeverAndPiston(baseLeverAngle + swing);
            if (pumpMode === 'pump') {
              // 连续脉动抛物线水流（压下行程更饱满，抬起行程略收细）
              targetFlow = (0.72 + 0.28 * Math.max(0, -Math.sin(localT * freq))) * Math.min(1, pumpTimer * 2.2);
            }
          }
        } else {
          const nextAng = leverPivot.rotation.z + (baseLeverAngle - leverPivot.rotation.z) * Math.min(1, cdt * 6);
          syncLeverAndPiston(nextAng);
        }

        // 规范 v3.0 2.1：TubeGeometry.setDrawRange 渐进落水生长与重力断流 + 三阶段残余滴落 + 3D飞溅水冠
        streamFlow += (targetFlow - streamFlow) * Math.min(1, cdt * 12);
        const wantStream = (tier < 3 && targetFlow > 0.08);
        if (wantStream) {
          wpTail = 0;
          wpHead = Math.min(1, wpHead + cdt * 3.2);
          wpWasActive = true;
          if (_wpDripper) _wpDripper.cancel();
        } else if (wpHead > wpTail) {
          wpTail = Math.min(wpHead, wpTail + cdt * 3.6);
          if (wpTail >= wpHead - 0.008) {
            wpHead = 0; wpTail = 0;
            if (wpWasActive) { wpWasActive = false; if (_wpDripper) _wpDripper.trigger(4); }
          }
        }
        const _sStart = Math.floor(wpTail * _wpTubSegs);
        const _sEnd = Math.ceil(wpHead * _wpTubSegs);
        const _sCnt = Math.max(0, _sEnd - _sStart);
        streamGeo.setDrawRange(_sStart * _wpIdxPerSeg, _sCnt * _wpIdxPerSeg);
        streamMesh.visible = tier < 3 && _sCnt > 0;
        const wpHitting = streamMesh.visible && wpHead >= 0.92 && wpTail < 0.94;
        if (_wpImpact) _wpImpact.update(wpHitting, cdt, puddleMesh.position.y);
        if (_wpDripper) _wpDripper.update(cdt);

        if (streamMesh.visible) {
          const pulse = 0.88 + 0.22 * streamFlow + Math.sin(localT * 24) * 0.05;
          streamMesh.scale.set(1.0, 1.0, pulse);
        }
        if (wpHitting) {
          rippleAcc += cdt;
          if (rippleAcc >= 0.20) {
            rippleAcc = 0;
            puddleWet = Math.min(1.0, puddleWet + 0.08);
            puddleMat.userData.spawnRipple(IMPACT_X - BASIN_CX, IMPACT_Z, 0.95);
          }
        } else {
          const rest = tier >= 3 ? 0.0 : 0.76;
          puddleWet += (rest - puddleWet) * Math.min(1, cdt * 0.45);
        }

        // 更新水花微珠 / T3 锈水滴（严格限制在混凝土水槽内壁范围）
        for (const d of drops) {
          if (!d.active) continue;
          d.life += cdt;
          d.vy -= 9.8 * cdt;
          d.x += d.vx * cdt;
          d.y += d.vy * cdt;
          d.z += d.vz * cdt;
          if (d.y <= puddleMesh.position.y || d.x > 0.506 || d.x < 0.186 || Math.abs(d.z) > 0.178 || d.life > 0.55) {
            d.active = false;
            d.mesh.visible = false;
            if (tier >= 3 && d.y <= puddleMesh.position.y + 0.01) {
              puddleWet = Math.min(0.45, puddleWet + 0.14);
              puddleMat.userData.spawnRipple(d.x - BASIN_CX, -d.z, 0.65);
            }
          } else {
            d.mesh.position.set(d.x, d.y, d.z);
          }
        }
        puddleMesh.position.y = 0.065 + Math.max(0, puddleWet - 0.70) * 0.036;
        puddleMesh.visible = puddleWet > 0.02;
        puddleMat.uniforms.uOpacity.value = Math.min(0.92, puddleWet * 1.08);
      },
    });

    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Water FX (surface/stream/splash/drip) stay untouched under waterG; the closure
    // also rotates the lever pivot and translations the piston rod.
    waterG.userData.noBatch = true;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [leverPivot, pistonG, waterG];

    return HKP.finalizeProp(root, {
      base: baseG, body: bodyG, spout: spoutG, lever: leverG, water: waterG,
    }, 'park_shrine/waterPumpWell', seed, weathering);
  }

  // 5. 日式石灯笼（stoneLantern · v3.0 精修版：合并倒塌态至 T3 / 真镂空火袋+烛火点光源 / 5 部件 / 精准矩阵碰撞体）
  HKP.buildWoodenRowboat = buildWoodenRowboat;
  HKP.buildChozubachi = buildChozubachi;
  HKP.buildWaterPumpWell = buildWaterPumpWell;
})();
// ============================================================================
// water_batch1_municipal.js (v3 Masterpiece Hero Edition)
// 光坂町「💧 水体设施与微水景包」Batch 1 高精重制版（3 族）
//   - 01. parkDrinkingFountain : 昭和公园水磨石马赛克双池直饮水台（细腻水磨石 + 马赛克腰带 + 防滑踏阶 + 格栅地漏）
//   - 02. gardenStandpipe      : 日式红砖砌筑双龙头立水栓、圆角鹅卵石石水钵与零穿模真连通软管架
//   - 03. rainwaterBarrelSet   : 昭和烧杉木屋檐天沟雨水收集站（3D下见板+波纹铁皮+垂木+无缝天沟落水管+半开视水桶+精准对齐复用桶）
//   - 100% 接入 HKProps.Water v1.1 + T0~T3 真 3D 物理形变 + 100% 显式精准碰撞体
// ============================================================================
(function registerWaterBatch1HeroV3() {
  'use strict';
  const T = window.T || window.THREE || (window.DioramaThree && window.DioramaThree.THREE);
  const HKP = window.HKProps;
  const W = HKP && HKP.Water;
  if (!T || !HKP || !W) {
    console.warn('[water_batch1_municipal v3] Missing THREE / HKProps / HKProps.Water');
    return;
  }

  function makeRng(seed) {
    let s = (seed >>> 0) || 1337;
    return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  }

  const _texCache = {};
  function makeCanvasMat(key, w, h, drawFn, extra = {}) {
    let tex = _texCache[key];
    if (!tex) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const g = c.getContext('2d');
      drawFn(g, w, h);
      tex = new T.CanvasTexture(c);
      tex.colorSpace = T.SRGBColorSpace;
      tex.wrapS = tex.wrapT = T.RepeatWrapping;
      if (extra.repeat) tex.repeat.set(extra.repeat[0], extra.repeat[1]);
      _texCache[key] = tex;
    }
    const mat = HKP.makeToonMat({
      map: tex,
      gradientMap: HKP.toonRamp || null,
      side: extra.doubleSide ? T.DoubleSide : T.FrontSide,
      transparent: !!extra.transparent,
      opacity: extra.opacity ?? 1.0,
    });
    if (extra.noSnow) mat.userData.noSnow = true;
    return mat;
  }

  function addOutline(mesh, thresh = 38) {
    try {
      if (typeof window.outline === 'function') {
        window.outline(mesh, window.lineInk || 0x26221e, thresh);
      } else {
        const edges = new T.EdgesGeometry(mesh.geometry, thresh);
        const line = new T.LineSegments(edges, new T.LineBasicMaterial({ color: 0x26221e, transparent: true, opacity: 0.42 }));
        line.userData.isOutline = true;
        mesh.add(line);
      }
    } catch (_) {}
    return mesh;
  }

  function roundedRectShape(w, d, r) {
    const hw = w * 0.5, hd = d * 0.5, rr = Math.min(r, hw * 0.48, hd * 0.48);
    const s = new T.Shape();
    s.moveTo(-hw + rr, -hd);
    s.lineTo(hw - rr, -hd);
    s.quadraticCurveTo(hw, -hd, hw, -hd + rr);
    s.lineTo(hw, hd - rr);
    s.quadraticCurveTo(hw, hd, hw - rr, hd);
    s.lineTo(-hw + rr, hd);
    s.quadraticCurveTo(-hw, hd, -hw, hd - rr);
    s.lineTo(-hw, -hd + rr);
    s.quadraticCurveTo(-hw, -hd, -hw + rr, -hd);
    return s;
  }

  function makeRoundedSlab(parent, mat, x, yBot, z, w, h, d, r = 0.04, bevel = 0.008) {
    const sh = roundedRectShape(w, d, r);
    const geo = new T.ExtrudeGeometry(sh, {
      depth: Math.max(0.004, h - bevel * 2),
      bevelEnabled: bevel > 0,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 2,
      curveSegments: 10,
    });
    geo.rotateX(-Math.PI * 0.5);
    const m = new T.Mesh(geo, mat);
    m.position.set(x, yBot + bevel, z);
    m.castShadow = true; m.receiveShadow = true;
    addOutline(m, 44);
    parent.add(m);
    return m;
  }

  function makeCyl(parent, mat, p0, p1, rTop, rBot, segs = 14, cast = true) {
    const a = new T.Vector3(p0[0], p0[1], p0[2]);
    const b = new T.Vector3(p1[0], p1[1], p1[2]);
    const dir = b.clone().sub(a);
    const len = Math.max(0.0005, dir.length());
    const m = new T.Mesh(new T.CylinderGeometry(rTop, rBot ?? rTop, len, segs), mat);
    m.position.copy(a).add(b).multiplyScalar(0.5);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize());
    m.castShadow = cast; m.receiveShadow = true;
    parent.add(m);
    return m;
  }

  function makeBox(parent, mat, x, y, z, w, h, d, cast = true, ol = true) {
    const m = new T.Mesh(new T.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    m.castShadow = cast; m.receiveShadow = true;
    if (ol) addOutline(m, 42);
    parent.add(m);
    return m;
  }

  function makeLeafMesh(mat, scale = 1.0) {
    const sh = new T.Shape();
    sh.moveTo(0, -0.024 * scale);
    sh.bezierCurveTo(0.018 * scale, -0.012 * scale, 0.018 * scale, 0.016 * scale, 0, 0.028 * scale);
    sh.bezierCurveTo(-0.018 * scale, 0.016 * scale, -0.018 * scale, -0.012 * scale, 0, -0.024 * scale);
    const m = new T.Mesh(new T.ShapeGeometry(sh, 6), mat);
    m.rotation.x = -Math.PI * 0.5;
    return m;
  }

  // 几何铁律 1（00_GLOBAL_SPEC §4.3）：顶点级真 3D 锯齿破碎厚壁壳体生成器
  // 彻底废除“光滑切面粘多面体石球”假补丁！沿周向按多频锯齿高度函数真实切除壳体面片，并在内外壁断裂边界直接缝合凹凸骨料断面。
  function makeFractureAggMat(seed, baseHex = '#7c766b') {
    return makeCanvasMat(`wf_frac_v4_${seed % 17}_${baseHex}`, 128, 128, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      const fr = makeRng(seed * 71 + 19);
      for (let i = 0; i < 320; i++) {
        const d = (fr() - 0.5) * 62;
        const r = Math.max(20, Math.min(230, 118 + d));
        const g = Math.max(20, Math.min(225, 112 + d * 0.95));
        const b = Math.max(18, Math.min(215, 102 + d * 0.9));
        ctx.fillStyle = `rgb(${r|0},${g|0},${b|0})`;
        ctx.fillRect(fr() * w, fr() * h, 1.5 + fr() * 4.5, 1.5 + fr() * 4.5);
      }
      ctx.strokeStyle = 'rgba(26,22,18,0.62)';
      ctx.lineWidth = 1.4;
      for (let k = 0; k < 9; k++) {
        ctx.beginPath();
        let x = fr() * w, y = fr() * h;
        ctx.moveTo(x, y);
        for (let s = 0; s < 5; s++) {
          x += (fr() - 0.5) * 32;
          y += (fr() - 0.5) * 32;
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }, { doubleSide: true });
  }

  function buildFracturedBasinShell(cfg) {
    const {
      rOutFn, rInFn, yBot, yFloor, yTop,
      segs = 56, breakCenterPhi = 0.0, breakHalfSpan = 0.62,
      minLipY = null, outerMat, fractureMat, seed = 101, outlineAngle = 44,
    } = cfg;
    const rn = makeRng(seed * 131 + 7);
    const TAU = Math.PI * 2;
    const floorLim = minLipY !== null ? minLipY : (yFloor + 0.008);
    const totalH = Math.max(0.02, yTop - floorLim);
    const p1 = rn() * TAU, p2 = rn() * TAU, p3 = rn() * TAU;

    // 连续锯齿破损高度曲线 yCut[i]（严禁直上直下矩形门洞！）
    const phis = [];
    const yCuts = [];
    const isBroken = [];
    const rNoise = [];
    for (let i = 0; i <= segs; i++) {
      const phi = (i / segs) * TAU;
      phis.push(phi);
      let d = phi - breakCenterPhi;
      while (d > Math.PI) d -= TAU;
      while (d < -Math.PI) d += TAU;
      const ad = Math.abs(d);
      if (ad > breakHalfSpan) {
        yCuts.push(yTop);
        isBroken.push(false);
        rNoise.push(0);
      } else {
        // 归一距破口中心距离 u ∈ [0, 1]（0=中心最深，1=破口边缘）
        const u = ad / breakHalfSpan;
        // 多频确定性锯齿台阶 + 不对称崩裂肩部
        const asym = d > 0 ? 0.08 : -0.06;
        const jag = 0.14 * Math.sin(d * 17.0 + p1) + 0.085 * Math.sin(d * 35.0 + p2) + 0.045 * Math.cos(d * 61.0 + p3);
        const depthK = Math.max(0.06, Math.min(1.0, (1.0 - Math.pow(u, 1.55)) + asym * (1.0 - u) + jag * (0.45 + 0.55 * (1.0 - u))));
        const yc = Math.max(floorLim, Math.min(yTop - 0.008, yTop - depthK * totalH * 0.96));
        yCuts.push(yc);
        isBroken.push(true);
        rNoise.push(0.0045 * Math.sin(d * 29.0 + p2));
      }
    }
    // 闭合首尾接缝
    yCuts[segs] = yCuts[0];
    isBroken[segs] = isBroken[0];
    rNoise[segs] = rNoise[0];

    const posO = [], uvO = []; // group 0: outerMat (内外完好壁 + 完好顶沿 + 碗底)
    const posF = [], uvF = []; // group 1: fractureMat (真实凹凸锯齿断口面)

    const pushTri = (arrP, arrU, a, b, c, ua, ub, uc) => {
      arrP.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      arrU.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    };
    const pushQuad = (arrP, arrU, p00, p10, p11, p01, u00, u10, u11, u01) => {
      pushTri(arrP, arrU, p00, p10, p11, u00, u10, u11);
      pushTri(arrP, arrU, p00, p11, p01, u00, u11, u01);
    };

    const cylPt = (r, y, phi) => [r * Math.sin(phi), y, r * Math.cos(phi)];
    const vSteps = 7;

    for (let i = 0; i < segs; i++) {
      const phi0 = phis[i], phi1 = phis[i + 1];
      const u0 = i / segs, u1 = (i + 1) / segs;
      const yc0 = yCuts[i], yc1 = yCuts[i + 1];
      const brk0 = isBroken[i], brk1 = isBroken[i + 1];
      const brkSeg = brk0 || brk1;

      // 1) 外壁（自底向上，法线朝外）
      for (let v = 0; v < vSteps; v++) {
        const tv0 = v / vSteps, tv1 = (v + 1) / vSteps;
        const y00 = yBot + (yc0 - yBot) * tv0;
        const y01 = yBot + (yc0 - yBot) * tv1;
        const y10 = yBot + (yc1 - yBot) * tv0;
        const y11 = yBot + (yc1 - yBot) * tv1;
        const n00 = (y00 - yBot) / (yTop - yBot), n01 = (y01 - yBot) / (yTop - yBot);
        const n10 = (y10 - yBot) / (yTop - yBot), n11 = (y11 - yBot) / (yTop - yBot);
        const ro00 = rOutFn(n00) + (v === vSteps - 1 ? 0 : 0);
        const ro01 = rOutFn(n01) + (tv1 > 0.85 ? rNoise[i] : 0);
        const ro10 = rOutFn(n10);
        const ro11 = rOutFn(n11) + (tv1 > 0.85 ? rNoise[i + 1] : 0);
        pushQuad(posO, uvO,
          cylPt(ro00, y00, phi0), cylPt(ro10, y10, phi1),
          cylPt(ro11, y11, phi1), cylPt(ro01, y01, phi0),
          [u0, n00], [u1, n10], [u1, n11], [u0, n01]);
      }

      // 2) 内壁（自顶向下，法线朝内腔）
      for (let v = 0; v < vSteps; v++) {
        const tv0 = v / vSteps, tv1 = (v + 1) / vSteps;
        const y00 = yFloor + (yc0 - yFloor) * tv0;
        const y01 = yFloor + (yc0 - yFloor) * tv1;
        const y10 = yFloor + (yc1 - yFloor) * tv0;
        const y11 = yFloor + (yc1 - yFloor) * tv1;
        const n00 = Math.max(0, (y00 - yBot) / (yTop - yBot));
        const n01 = Math.max(0, (y01 - yBot) / (yTop - yBot));
        const n10 = Math.max(0, (y10 - yBot) / (yTop - yBot));
        const n11 = Math.max(0, (y11 - yBot) / (yTop - yBot));
        const ri00 = rInFn(n00);
        const ri01 = rInFn(n01) - (tv1 > 0.85 ? rNoise[i] * 0.7 : 0);
        const ri10 = rInFn(n10);
        const ri11 = rInFn(n11) - (tv1 > 0.85 ? rNoise[i + 1] * 0.7 : 0);
        pushQuad(posO, uvO,
          cylPt(ri00, y00, phi0), cylPt(ri01, y01, phi0),
          cylPt(ri11, y11, phi1), cylPt(ri10, y10, phi1),
          [u0, n00], [u0, n01], [u1, n11], [u1, n10]);
      }

      // 3) 顶沿 / 真实凹凸碎裂断面（分 3 条径向细带并施加 3D 骨料起伏，彻底告别光滑切口！）
      const nt0 = (yc0 - yBot) / (yTop - yBot), nt1 = (yc1 - yBot) / (yTop - yBot);
      const ro0 = rOutFn(nt0) + rNoise[i], ri0 = rInFn(nt0) - rNoise[i] * 0.7;
      const ro1 = rOutFn(nt1) + rNoise[i + 1], ri1 = rInFn(nt1) - rNoise[i + 1] * 0.7;
      const arrP = brkSeg ? posF : posO;
      const arrU = brkSeg ? uvF : uvO;
      const rSub = brkSeg ? 3 : 2;
      for (let rs = 0; rs < rSub; rs++) {
        const t0 = rs / rSub, t1 = (rs + 1) / rSub;
        const ra0 = ro0 + (ri0 - ro0) * t0, rb0 = ro0 + (ri0 - ro0) * t1;
        const ra1 = ro1 + (ri1 - ro1) * t0, rb1 = ro1 + (ri1 - ro1) * t1;
        // 完好顶沿微微圆拱，破损断面施加崎岖岩石起伏
        const dyA0 = brk0 ? (rs > 0 && rs < rSub ? 0.0055 * Math.sin(phi0 * 41 + rs * 2.1 + p1) : 0) : (rs === 1 ? 0.004 : 0);
        const dyB0 = brk0 ? (rs + 1 < rSub ? 0.0055 * Math.sin(phi0 * 41 + (rs + 1) * 2.1 + p1) : 0) : (rs === 0 ? 0.004 : 0);
        const dyA1 = brk1 ? (rs > 0 && rs < rSub ? 0.0055 * Math.sin(phi1 * 41 + rs * 2.1 + p1) : 0) : (rs === 1 ? 0.004 : 0);
        const dyB1 = brk1 ? (rs + 1 < rSub ? 0.0055 * Math.sin(phi1 * 41 + (rs + 1) * 2.1 + p1) : 0) : (rs === 0 ? 0.004 : 0);
        pushQuad(arrP, arrU,
          cylPt(ra0, yc0 + dyA0, phi0), cylPt(ra1, yc1 + dyA1, phi1),
          cylPt(rb1, yc1 + dyB1, phi1), cylPt(rb0, yc0 + dyB0, phi0),
          [u0 * 4, t0], [u1 * 4, t0], [u1 * 4, t1], [u0 * 4, t1]);
      }

      // 4) 内底盘与外底盘封口
      const riFloor = rInFn((yFloor - yBot) / (yTop - yBot));
      const roBase = rOutFn(0);
      pushTri(posO, uvO,
        [0, yFloor, 0], cylPt(riFloor, yFloor, phi1), cylPt(riFloor, yFloor, phi0),
        [0.5, 0.5], [0.5 + 0.4 * Math.sin(phi1), 0.5 + 0.4 * Math.cos(phi1)], [0.5 + 0.4 * Math.sin(phi0), 0.5 + 0.4 * Math.cos(phi0)]);
      pushTri(posO, uvO,
        [0, yBot, 0], cylPt(roBase, yBot, phi0), cylPt(roBase, yBot, phi1),
        [0.5, 0.5], [0.5 + 0.4 * Math.sin(phi0), 0.5 + 0.4 * Math.cos(phi0)], [0.5 + 0.4 * Math.sin(phi1), 0.5 + 0.4 * Math.cos(phi1)]);
    }

    const totalPos = new Float32Array(posO.length + posF.length);
    totalPos.set(posO, 0);
    totalPos.set(posF, posO.length);
    const totalUv = new Float32Array(uvO.length + uvF.length);
    totalUv.set(uvO, 0);
    totalUv.set(uvF, uvO.length);

    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(totalPos, 3));
    geo.setAttribute('uv', new T.BufferAttribute(totalUv, 2));
    geo.clearGroups();
    geo.addGroup(0, posO.length / 3, 0);
    geo.addGroup(posO.length / 3, posF.length / 3, 1);
    geo.computeVertexNormals();

    const mesh = new T.Mesh(geo, [outerMat, fractureMat || makeFractureAggMat(seed)]);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    addOutline(mesh, outlineAngle);
    return mesh;
  }

  // 真实崩落弧形石质残片（带圆弧外壁 + 崎岖断口内面，替代粗糙多面体圆石球！）
  // ============================================================================
  // 物理水柱渐进生长 / 重力断流引擎（严禁一帧布尔闪现/蒸发！）
  // 利用 TubeGeometry 沿管长递增的索引序列，通过 setDrawRange 实现：
  //   开阀：head 0→1 从喷口真实射出延伸至水面，触水后才触发涟漪与水花
  //   关阀：tail 0→head 从喷口断开并顺重力落完进水池后才隐藏
  // ============================================================================
  function initPhysicalStream(mesh, tubSegs, radSegs, initiallyOn) {
    mesh.userData._phys = {
      tubSegs,
      radSegs,
      head: initiallyOn ? 1.0 : 0.0,
      tail: 0.0,
      wasOn: !!initiallyOn,
    };
    mesh.visible = !!initiallyOn;
    if (initiallyOn) mesh.geometry.setDrawRange(0, tubSegs * radSegs * 6);
    else mesh.geometry.setDrawRange(0, 0);
    return mesh.userData._phys;
  }

  function updatePhysicalTubeStream(mesh, isOn, dt, shootSpd = 2.8, drainSpd = 3.2) {
    const st = mesh.userData._phys;
    if (!st) { mesh.visible = !!isOn; return { active: !!isOn, hitting: !!isOn }; }
    if (isOn) {
      if (!st.wasOn) {
        // 重新开阀：若上次尚未落完则直接从喷口续射，否则从 0 重新生长
        if (st.tail >= st.head - 0.02) { st.head = 0.0; st.tail = 0.0; }
        else { st.tail = 0.0; }
      }
      st.head = Math.min(1.0, st.head + dt * shootSpd);
      st.tail = Math.max(0.0, st.tail - dt * shootSpd * 2.0);
    } else {
      if (st.head > st.tail + 0.002) {
        st.head = Math.min(1.0, st.head + dt * drainSpd);
        st.tail = Math.min(st.head, st.tail + dt * drainSpd);
      } else {
        st.head = 0.0; st.tail = 0.0;
      }
    }
    st.wasOn = !!isOn;
    const active = (st.head - st.tail) > 0.005;
    mesh.visible = active;
    if (active) {
      const s0 = Math.max(0, Math.floor(st.tail * st.tubSegs));
      const s1 = Math.min(st.tubSegs, Math.ceil(st.head * st.tubSegs));
      const cnt = Math.max(0, s1 - s0) * st.radSegs * 6;
      mesh.geometry.setDrawRange(s0 * st.radSegs * 6, cnt);
    } else {
      mesh.geometry.setDrawRange(0, 0);
    }
    return { active, hitting: active && st.head >= 0.88 && st.tail < 0.94 };
  }

  // ============================================================================
  // 01_SPECIAL_WATER_SPEC v3.0 真实双层有机积水 + 3D飞溅水冠 + 三阶段残余滴落引擎
  // 彻底废除硬边 RingGeometry 几何贴纸，统一供全库所有水体资产调用（暴露于 HKP.WaterFX）
  // ============================================================================
  const _organicTexCache = new Map();
  function getOrganicBlobTexture(seed, mode) {
    const key = `${seed}_${mode}`;
    if (_organicTexCache.has(key)) return _organicTexCache.get(key);
    const sz = 256, c = document.createElement('canvas');
    c.width = sz; c.height = sz;
    const ctx = c.getContext('2d');
    const rn = makeRng(seed * 97 + (mode === 'stain' ? 13 : 29));
    const p1 = rn() * 6.28, p2 = rn() * 6.28, p3 = rn() * 6.28, p4 = rn() * 6.28;
    const cx = sz * 0.5, cy = sz * 0.5;
    const img = ctx.createImageData(sz, sz);
    const d = img.data;
    for (let py = 0; py < sz; py++) {
      for (let px = 0; px < sz; px++) {
        const dx = (px - cx) / (sz * 0.5);
        const dy = (py - cy) / (sz * 0.5);
        const r = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        // 多频极坐标不规则有机轮廓（严禁完美正圆！）
        const edge = 0.74
          + 0.11 * Math.sin(3 * ang + p1)
          + 0.075 * Math.cos(5 * ang + p2)
          + 0.048 * Math.sin(7 * ang + p3)
          + 0.032 * Math.cos(2 * ang + p4);
        const u = r / Math.max(0.25, edge);
        const idx = (py * sz + px) * 4;
        if (u >= 1.0) {
          d[idx + 3] = 0;
          continue;
        }
        if (mode === 'stain') {
          // 底层湿石/湿地深色浸润渍：内部均匀湿润压暗，边缘柔和羽化
          const a = u < 0.65 ? 1.0 : Math.pow(1.0 - (u - 0.65) / 0.35, 1.55);
          d[idx]     = 22;
          d[idx + 1] = 34;
          d[idx + 2] = 38;
          d[idx + 3] = Math.round(a * 160);
        } else {
          // 冲击中心柔边泡沫簇（零硬边几何环！）
          const noise = 0.5 + 0.5 * Math.sin(ang * 9 + p1) * Math.cos(r * 18 + p2);
          const core = Math.exp(-u * u * 3.8);
          const wisps = u < 0.88 ? Math.pow(1.0 - u / 0.88, 1.6) * (0.45 + 0.55 * noise) : 0;
          const a = Math.min(1.0, core * 0.85 + wisps * 0.68);
          d[idx]     = 244;
          d[idx + 1] = 252;
          d[idx + 2] = 255;
          d[idx + 3] = Math.round(a * 225);
        }
      }
    }
    ctx.putImageData(img, 0, 0);
    const tex = new T.CanvasTexture(c);
    tex.needsUpdate = true;
    _organicTexCache.set(key, tex);
    return tex;
  }

  function makeOrganicPuddleGeo(radius, seed, segs = 36) {
    const rn = makeRng(seed * 53 + 7);
    const p1 = rn() * 6.28, p2 = rn() * 6.28, p3 = rn() * 6.28;
    const sh = new T.Shape();
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const r = radius * (0.80 + 0.11 * Math.sin(3 * a + p1) + 0.065 * Math.cos(5 * a + p2) + 0.04 * Math.sin(7 * a + p3));
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    }
    const geo = new T.ShapeGeometry(sh, 1);
    const pos = geo.attributes.position;
    const uv = geo.attributes.uv;
    for (let i = 0; i < pos.count; i++) {
      uv.setXY(i, pos.getX(i) / (radius * 2) + 0.5, pos.getY(i) / (radius * 2) + 0.5);
    }
    uv.needsUpdate = true;
    return geo;
  }

  function createImpactSplashSystem(parent, x, y, z, opts = {}) {
    const dirtyK = opts.dirty || 0.20;
    const maxR = opts.puddleRadius || 0.16;
    const needPuddle = opts.needPuddle !== false;
    const beadCount = Math.max(10, opts.beadCount || 12);
    const seed = opts.seed || Math.floor((x * 131 + z * 277 + 17) * 100);
    const rn = opts.rn || makeRng(seed);
    const biasX = (opts.biasDir && opts.biasDir[0]) || 0;
    const biasZ = (opts.biasDir && opts.biasDir[1]) || 0;

    const g = new T.Group();
    g.position.set(x, y, z);
    parent.add(g);

    // 1) 多叶异步有机积水 + 深色湿痕融合着色器（严禁硬边多边形等比放大！）
    let puddleMesh = null, puddleMat = null;
    if (needPuddle) {
      const ang1 = rn() * Math.PI * 2;
      const ang2 = ang1 + 1.85 + rn() * 0.85;
      const ang3 = ang2 + 1.75 + rn() * 0.90;
      const biasLen = Math.hypot(biasX, biasZ);
      const bAng = biasLen > 0.05 ? Math.atan2(biasZ, biasX) : ang1;
      const lobe1Ang = biasLen > 0.05 ? bAng : ang1;
      const lobe2Ang = biasLen > 0.05 ? bAng + (rn() > 0.5 ? 1.15 : -1.15) : ang2;
      const lobe3Ang = ang3;
      const aspX = 0.86 + rn() * 0.28;
      const aspZ = 0.86 + rn() * 0.28;

      puddleMat = new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        uniforms: {
          uTime: { value: 0 },
          // 与双宿主统一天气 Uniform 同源：夜晚变暗 + 雨滴扰动波纹（Studio / 主世界一致）
          uWindTime: (window.HKWeatherUniforms && window.HKWeatherUniforms.uWindTime) || { value: 0 },
          uNightMix: (window.HKWeatherUniforms && window.HKWeatherUniforms.uNightMix) || { value: 0 },
          uRainLevel: (window.HKWeatherUniforms && window.HKWeatherUniforms.uRainLevel) || { value: 0 },
          uWaterFill: { value: opts.initialWet || 0.0 },
          uStainFill: { value: opts.initialWet || 0.0 },
          uDirty: { value: dirtyK },
          uSeed: { value: (seed % 997) * 0.137 },
          uAspect: { value: new T.Vector2(aspX, aspZ) },
          uLobeAngles: { value: new T.Vector3(lobe1Ang, lobe2Ang, lobe3Ang) },
          uLobeReach: { value: new T.Vector3(0.42 + rn() * 0.16, 0.36 + rn() * 0.16, 0.32 + rn() * 0.14) },
          uBias: { value: new T.Vector2(biasX, biasZ) },
          uHitPulse: { value: 0.0 },
        },
        vertexShader: `
          varying vec2 vUv;
          void main() {
            vUv = uv;
            gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
          }
        `,
        fragmentShader: `
          uniform float uTime;
          uniform float uWindTime;
          uniform float uNightMix;
          uniform float uRainLevel;
          uniform float uWaterFill;
          uniform float uStainFill;
          uniform float uDirty;
          uniform float uSeed;
          uniform vec2  uAspect;
          uniform vec3  uLobeAngles;
          uniform vec3  uLobeReach;
          uniform vec2  uBias;
          uniform float uHitPulse;
          varying vec2 vUv;

          float hash(vec2 p) {
            return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
          }
          float noise(vec2 p) {
            vec2 i = floor(p), f = fract(p);
            vec2 u = f * f * (3.0 - 2.0 * f);
            return mix(
              mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
              mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
              u.y
            );
          }
          float fbm(vec2 p) {
            float s = 0.0, a = 0.5;
            mat2 m = mat2(0.8, 0.6, -0.6, 0.8);
            for (int i = 0; i < 3; i++) {
              s += a * noise(p);
              p = m * p * 2.03 + vec2(5.1, 3.7);
              a *= 0.5;
            }
            return s;
          }
          float smin(float a, float b, float k) {
            float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
            return mix(b, a, h) - k * h * (1.0 - h);
          }

          float puddleSDF(vec2 p, float fill) {
            float w = clamp(fill, 0.0, 1.0);
            vec2 warp = vec2(
              fbm(p * 2.6 + vec2(uSeed, uSeed * 1.7)) - 0.5,
              fbm(p * 2.6 + vec2(uSeed * 2.3 + 4.1, uSeed * 0.9)) - 0.5
            ) * (0.14 + 0.08 * w);
            vec2 q = p + warp;

            float r0 = 0.14 + 0.40 * pow(w, 0.72);
            float d = length(q * uAspect) - r0;

            float g1 = smoothstep(0.16, 0.78, w);
            if (g1 > 0.001) {
              vec2 dir1 = vec2(cos(uLobeAngles.x), sin(uLobeAngles.x));
              vec2 c1 = dir1 * (uLobeReach.x * g1) + uBias * (0.14 * g1);
              vec2 dp1 = q - c1;
              float along1 = dot(dp1, dir1);
              vec2 perp1 = dp1 - dir1 * along1;
              float d1 = length(vec2(along1 * 0.72, length(perp1) * 1.18)) - (0.24 * g1);
              d = smin(d, d1, 0.16);
            }
            float g2 = smoothstep(0.34, 0.92, w);
            if (g2 > 0.001) {
              vec2 dir2 = vec2(cos(uLobeAngles.y), sin(uLobeAngles.y));
              vec2 c2 = dir2 * (uLobeReach.y * g2);
              float d2 = length((q - c2) * vec2(1.12, 0.88)) - (0.21 * g2);
              d = smin(d, d2, 0.15);
            }
            float g3 = smoothstep(0.52, 1.00, w);
            if (g3 > 0.001) {
              vec2 dir3 = vec2(cos(uLobeAngles.z), sin(uLobeAngles.z));
              vec2 c3 = dir3 * (uLobeReach.z * g3);
              float d3 = length(q - c3) - (0.18 * g3);
              d = smin(d, d3, 0.14);
            }
            return d;
          }

          void main() {
            vec2 p = (vUv - 0.5) * 2.0;
            float boxGuard = smoothstep(0.96, 0.76, max(abs(p.x), abs(p.y)));
            if (boxGuard <= 0.001) discard;

            float dStain = puddleSDF(p, uStainFill) - 0.095;
            float dWater = puddleSDF(p, uWaterFill);

            float stainMask = smoothstep(0.08, -0.05, dStain) * smoothstep(0.01, 0.15, uStainFill) * boxGuard;
            float waterMask = smoothstep(0.045, -0.035, dWater) * smoothstep(0.04, 0.20, uWaterFill) * boxGuard;

            if (stainMask <= 0.004 && waterMask <= 0.004) discard;

            vec3 stainCol = mix(vec3(0.11, 0.16, 0.18), vec3(0.16, 0.15, 0.12), uDirty);
            float stainAlpha = stainMask * 0.44;

            float distC = length(p);
            float ripWave = sin(distC * 34.0 - uTime * 7.5) * exp(-distC * 2.8) * uHitPulse;
            float ripHighlight = smoothstep(0.18, 0.78, ripWave) * 0.34;
            float depthK = clamp(-dWater * 3.8, 0.0, 1.0);
            vec3 cleanShallow = vec3(0.56, 0.80, 0.86);
            vec3 cleanDeep    = vec3(0.28, 0.58, 0.68);
            vec3 dirtyShallow = vec3(0.46, 0.52, 0.44);
            vec3 dirtyDeep    = vec3(0.25, 0.31, 0.25);
            vec3 wShallow = mix(cleanShallow, dirtyShallow, uDirty);
            vec3 wDeep    = mix(cleanDeep, dirtyDeep, uDirty);
            vec3 waterCol = mix(wShallow, wDeep, depthK);
            float meniscus = smoothstep(0.02, -0.025, dWater) * smoothstep(-0.08, -0.025, dWater);
            waterCol += vec3(0.20, 0.24, 0.26) * meniscus * (1.0 - uDirty * 0.5);
            waterCol += vec3(0.85, 0.94, 0.98) * ripHighlight * (1.0 - uDirty * 0.4);

            // 夜晚压暗 + 雨滴扰动波纹（与 HKWeatherUniforms 双宿主同源）
            float nightDim = 1.0 - clamp(uNightMix, 0.0, 1.0) * 0.62;
            waterCol *= nightDim;
            stainCol *= (1.0 - clamp(uNightMix, 0.0, 1.0) * 0.35);
            if (uRainLevel > 0.01) {
              vec2 rp = vUv * 22.0 + vec2(uWindTime * 1.7, -uWindTime * 1.1);
              float ring = sin(length(p) * 26.0 - uWindTime * 6.2 + fbm(rp) * 4.0);
              float rainRipple = smoothstep(0.72, 0.98, ring) * clamp(uRainLevel, 0.0, 1.0) * waterMask;
              waterCol += vec3(0.72, 0.86, 0.94) * rainRipple * 0.26 * nightDim;
            }

            float waterAlpha = waterMask * (0.48 + 0.32 * depthK);
            float outA = max(stainAlpha, waterAlpha);
            vec3 outCol = mix(stainCol, waterCol, clamp(waterAlpha / max(0.001, outA), 0.0, 1.0));
            gl_FragColor = vec4(outCol, outA);
          }
        `,
      });
      puddleMesh = new T.Mesh(new T.PlaneGeometry(maxR * 2.65, maxR * 2.65), puddleMat);
      puddleMesh.rotation.x = -Math.PI * 0.5;
      puddleMesh.position.y = 0.0016;
      puddleMesh.visible = false;
      g.add(puddleMesh);
    }

    // 2) 冲击中心柔边有机泡沫（精准贴合液面 y=0.0018，绝不浮空！）
    const foamMat = new T.MeshBasicMaterial({
      map: getOrganicBlobTexture(seed + 11, 'foam'),
      color: dirtyK > 0.6 ? 0xd9ddd2 : 0xffffff,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const foamPatch = new T.Mesh(new T.PlaneGeometry(0.068, 0.068), foamMat);
    foamPatch.rotation.x = -Math.PI * 0.5;
    foamPatch.position.y = 0.0018;
    foamPatch.visible = false;
    g.add(foamPatch);

    // 3) 速度拉伸抛物线飞溅水珠（从液面接触点 r=0.004~0.010, y=0.001 真实溅起！）
    const beadMat = HKP.makeToonMat({
      color: dirtyK > 0.6 ? 0xc2cbbd : 0xeafaff,
      transparent: true,
      opacity: 0.88,
    });
    const beadGeo = new T.SphereGeometry(0.0036, 6, 5);
    const _velDir = new T.Vector3();
    const _upAxis = new T.Vector3(0, 1, 0);
    const beads = Array.from({ length: beadCount }, (_, i) => {
      const m = new T.Mesh(beadGeo, beadMat);
      m.visible = false;
      g.add(m);
      const a = (i / beadCount) * Math.PI * 2 + rn() * 0.5;
      const spd = 0.13 + rn() * 0.20;
      const r0 = 0.004 + rn() * 0.006;
      return {
        mesh: m,
        t: i / beadCount,
        dur: 0.24 + rn() * 0.14,
        ox: Math.cos(a) * r0,
        oz: Math.sin(a) * r0,
        vx: Math.cos(a) * spd,
        vz: Math.sin(a) * spd,
        vy: 0.22 + rn() * 0.20,
        sz: 0.62 + rn() * 0.62,
      };
    });

    const st = {
      waterFill: opts.initialWet || 0.0,
      stainFill: opts.initialWet || 0.0,
      hitSmooth: 0.0,
      tAcc: 0.0,
    };

    return {
      group: g,
      reset() {
        st.waterFill = 0.0;
        st.stainFill = 0.0;
        st.hitSmooth = 0.0;
        if (puddleMesh) puddleMesh.visible = false;
        foamPatch.visible = false;
        for (const b of beads) b.mesh.visible = false;
      },
      pulseWet(amount = 0.12) {
        st.waterFill = Math.min(1.0, st.waterFill + amount);
        st.stainFill = Math.min(1.0, Math.max(st.stainFill, st.waterFill + 0.06));
        st.hitSmooth = Math.min(1.0, st.hitSmooth + 0.55);
      },
      update(hitting, dt, dynamicY) {
        if (typeof dynamicY === 'number') g.position.y = dynamicY;
        st.tAcc += dt;
        if (hitting) {
          st.waterFill = Math.min(1.0, st.waterFill + dt * 0.62);
          st.stainFill = Math.min(1.0, Math.max(st.stainFill + dt * 0.72, st.waterFill + 0.05));
          st.hitSmooth = Math.min(1.0, st.hitSmooth + dt * 5.0);
        } else {
          st.waterFill = Math.max(0.0, st.waterFill - dt * 0.16);
          st.stainFill = Math.max(0.0, st.stainFill - dt * 0.065);
          st.hitSmooth = Math.max(0.0, st.hitSmooth - dt * 2.5);
        }

        if (puddleMesh && puddleMat) {
          puddleMesh.visible = st.stainFill > 0.015 || st.waterFill > 0.015;
          if (puddleMesh.visible) {
            const wx = window.HKWeatherUniforms || {};
            if (wx.uWindTime && puddleMat.uniforms.uWindTime !== wx.uWindTime) {
              puddleMat.uniforms.uWindTime.value = Number(wx.uWindTime.value) || 0;
            }
            if (wx.uNightMix && puddleMat.uniforms.uNightMix !== wx.uNightMix) {
              puddleMat.uniforms.uNightMix.value = Number(wx.uNightMix.value) || 0;
            }
            if (wx.uRainLevel && puddleMat.uniforms.uRainLevel !== wx.uRainLevel) {
              puddleMat.uniforms.uRainLevel.value = Number(wx.uRainLevel.value) || 0;
            }
            puddleMat.uniforms.uTime.value = st.tAcc;
            puddleMat.uniforms.uWaterFill.value = st.waterFill;
            puddleMat.uniforms.uStainFill.value = st.stainFill;
            puddleMat.uniforms.uHitPulse.value = st.hitSmooth;
          }
        }

        foamPatch.visible = hitting;
        if (hitting) {
          const pulse = 0.85 + 0.22 * Math.sin(st.tAcc * 14.0);
          foamPatch.scale.setScalar(pulse);
          foamPatch.rotation.z = st.tAcc * 0.85;
          foamMat.opacity = 0.70 + 0.16 * Math.sin(st.tAcc * 19.0);
        }

        for (const b of beads) {
          if (!hitting) { b.mesh.visible = false; continue; }
          b.t = (b.t + dt / b.dur) % 1.0;
          const el = b.t * b.dur;
          const px = b.ox + b.vx * el;
          const py = Math.max(0.001, 0.002 + b.vy * el - 4.9 * el * el);
          const pz = b.oz + b.vz * el;
          const curVy = b.vy - 9.8 * el;
          b.mesh.position.set(px, py, pz);
          _velDir.set(b.vx, curVy, b.vz);
          const spd = _velDir.length();
          if (spd > 0.01) {
            _velDir.divideScalar(spd);
            b.mesh.quaternion.setFromUnitVectors(_upAxis, _velDir);
          }
          const stretch = 1.0 + Math.min(1.2, spd * 2.0);
          const fade = b.t < 0.78 ? 1.0 : (1.0 - b.t) / 0.22;
          b.mesh.scale.set(b.sz * 0.72 * fade, b.sz * stretch * fade, b.sz * 0.72 * fade);
          b.mesh.visible = py > 0.0012;
        }
      },
    };
  }

  function createResidualDripper(parent, getSpoutPos, floorY, opts = {}) {
    const dirtyK = opts.dirty || 0.15;
    const onHit = opts.onHit || null;
    const dropMat = HKP.makeToonMat({
      color: dirtyK > 0.6 ? 0x9b7a54 : 0xdff7ff,
      transparent: true,
      opacity: 0.88,
    });
    const dropMesh = new T.Mesh(new T.SphereGeometry(0.0052, 7, 6), dropMat);
    dropMesh.visible = false;
    parent.add(dropMesh);

    const microBeads = Array.from({ length: 4 }, (_, i) => {
      const m = new T.Mesh(new T.SphereGeometry(0.0032, 5, 5), dropMat);
      m.visible = false;
      parent.add(m);
      const a = (i / 4) * Math.PI * 2 + 0.4;
      return { mesh: m, active: false, t: 0, x: 0, y: 0, z: 0, vx: Math.cos(a) * 0.11, vy: 0.19, vz: Math.sin(a) * 0.11 };
    });

    const st = { queue: 0, stage: 'idle', timer: 0, pos: new T.Vector3(), vy: 0 };

    return {
      trigger(count = 4) {
        st.queue = count;
        if (st.stage === 'idle') { st.stage = 'wait'; st.timer = 0.08; }
      },
      cancel() {
        st.queue = 0; st.stage = 'idle'; dropMesh.visible = false;
        microBeads.forEach(b => { b.active = false; b.mesh.visible = false; });
      },
      update(dt) {
        if (st.stage === 'wait') {
          st.timer -= dt;
          if (st.timer <= 0 && st.queue > 0) {
            st.queue--;
            st.stage = 'swell';
            st.timer = 0.0;
            const sp = typeof getSpoutPos === 'function' ? getSpoutPos() : getSpoutPos;
            st.pos.copy(sp);
            dropMesh.position.copy(st.pos);
            dropMesh.visible = true;
          } else if (st.queue <= 0) {
            st.stage = 'idle';
          }
        } else if (st.stage === 'swell') {
          st.timer += dt;
          const u = Math.min(1.0, st.timer / 0.22);
          const sp = typeof getSpoutPos === 'function' ? getSpoutPos() : getSpoutPos;
          st.pos.set(sp.x, sp.y - u * 0.008, sp.z);
          dropMesh.position.copy(st.pos);
          dropMesh.scale.set(0.38 + u * 0.62, 0.45 + u * 1.00, 0.38 + u * 0.62);
          if (u >= 1.0) {
            st.stage = 'fall';
            st.vy = -0.05;
          }
        } else if (st.stage === 'fall') {
          st.vy -= 9.8 * dt;
          st.pos.y += st.vy * dt;
          dropMesh.position.copy(st.pos);
          const stretch = 1.35 + Math.min(0.65, Math.abs(st.vy) * 0.32);
          dropMesh.scale.set(0.76, stretch, 0.76);
          const targetY = typeof floorY === 'function' ? floorY() : floorY;
          if (st.pos.y <= targetY) {
            dropMesh.visible = false;
            if (onHit) onHit(st.pos.x, st.pos.z);
            microBeads.forEach((b, idx) => {
              b.active = true; b.t = 0;
              b.x = st.pos.x; b.y = targetY + 0.004; b.z = st.pos.z;
              const a = (idx / 4) * Math.PI * 2 + Math.random() * 0.6;
              b.vx = Math.cos(a) * (0.09 + Math.random() * 0.07);
              b.vz = Math.sin(a) * (0.09 + Math.random() * 0.07);
              b.vy = 0.16 + Math.random() * 0.09;
              b.mesh.position.set(b.x, b.y, b.z);
              b.mesh.visible = true;
            });
            st.stage = st.queue > 0 ? 'wait' : 'idle';
            st.timer = 0.22 + (4 - st.queue) * 0.10;
          }
        }

        for (const b of microBeads) {
          if (!b.active) continue;
          b.t += dt;
          b.vy -= 9.8 * dt;
          b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt;
          const targetY = typeof floorY === 'function' ? floorY() : floorY;
          if (b.y <= targetY || b.t > 0.35) {
            b.active = false; b.mesh.visible = false;
          } else {
            b.mesh.position.set(b.x, b.y, b.z);
            b.mesh.scale.setScalar(Math.max(0.2, 1.0 - b.t / 0.35));
          }
        }
      },
    };
  }

  HKP.WaterFX = { createImpactSplashSystem, createResidualDripper };

  function buildSprayGun(parent, gunBlueMat, brassMat, ironMat, tag) {
    const g = new T.Group();
    if (tag) g.userData.interactTag = tag;
    // 握把底部黄铜快接螺母套筒（软管末端插入此处，绝不留空心切口）
    makeCyl(g, brassMat, [0, -0.012, -0.002], [0, 0.012, 0.002], 0.0135, 0.0135, 10);
    // 握把主体
    makeCyl(g, gunBlueMat, [0, 0.008, 0.002], [0, 0.072, 0.014], 0.0115, 0.0135, 12);
    // 握把与枪管交界实心圆角阀体包壳（彻底消除斜切拼缝与错位！）
    const joint = new T.Mesh(new T.SphereGeometry(0.0175, 12, 10), gunBlueMat);
    joint.position.set(0, 0.074, 0.014);
    joint.castShadow = true;
    g.add(joint);
    // 枪管（从阀体球壳平滑向前伸出）
    makeCyl(g, gunBlueMat, [0, 0.074, 0.008], [0, 0.080, 0.092], 0.0135, 0.0145, 12);
    // 黄铜莲蓬喷头 + 严格居中对称的 7 孔出水微孔阵列（1 中心 + 6 外环）
    makeCyl(g, brassMat, [0, 0.080, 0.088], [0, 0.082, 0.114], 0.020, 0.0135, 14);
    const holeMat = new T.MeshBasicMaterial({ color: 0x2c2214 });
    const holeGeo = new T.CircleGeometry(0.0018, 8);
    const faceCenter = new T.Vector3(0, 0.082, 0.1144);
    const faceAxis = new T.Vector3(0, 0.002, 0.026).normalize();
    const faceRight = new T.Vector3(1, 0, 0);
    const faceUp = new T.Vector3().crossVectors(faceAxis, faceRight).normalize();
    const holeLocalPts = [new T.Vector3(0, 0, 0)];
    for (let hi = 0; hi < 6; hi++) {
      const ha = (hi / 6) * Math.PI * 2;
      holeLocalPts.push(new T.Vector3(Math.cos(ha) * 0.0095, Math.sin(ha) * 0.0095, 0));
    }
    for (const hp of holeLocalPts) {
      const hm = new T.Mesh(holeGeo, holeMat);
      hm.position.copy(faceCenter).addScaledVector(faceRight, hp.x).addScaledVector(faceUp, hp.y);
      hm.lookAt(hm.position.clone().add(faceAxis));
      g.add(hm);
    }
    g.userData.nozzleCenter = new T.Vector3(0, 0.082, 0.114);
    g.userData.nozzleBack = new T.Vector3(0, 0.080, 0.088);
    // 铰接可动扳机（绕上端销轴按压回弹）与护圈
    const trigPivot = new T.Group();
    trigPivot.position.set(0, 0.064, 0.025);
    makeCyl(trigPivot, ironMat, [0, 0, 0], [0, -0.040, 0.011], 0.0052, 0.0052, 8);
    g.add(trigPivot);
    g.userData.trigger = trigPivot;
    makeCyl(g, ironMat, [0, 0.024, 0.036], [0, 0.020, 0.010], 0.0045, 0.0045, 8);
    parent.add(g);
    return g;
  }


  // 零 GC 实时动态柔性管道/水柱生成器（平行输运标架 RMF，零扭转翻转，支持 setDrawRange 渐进动画）
  function createDynamicHose(parent, mat, segs = 28, radSegs = 8, radius = 0.0085, castShadow = true) {
    const vCount = (segs + 1) * (radSegs + 1);
    const positions = new Float32Array(vCount * 3);
    const normals = new Float32Array(vCount * 3);
    const uvs = new Float32Array(vCount * 2);
    const indices = [];
    for (let i = 0; i <= segs; i++) {
      for (let j = 0; j <= radSegs; j++) {
        const idx = i * (radSegs + 1) + j;
        uvs[idx * 2] = i / segs;
        uvs[idx * 2 + 1] = j / radSegs;
      }
    }
    for (let i = 0; i < segs; i++) {
      for (let j = 0; j < radSegs; j++) {
        const a = i * (radSegs + 1) + j;
        const b = (i + 1) * (radSegs + 1) + j;
        const c = (i + 1) * (radSegs + 1) + (j + 1);
        const d = i * (radSegs + 1) + (j + 1);
        indices.push(a, b, d, b, c, d);
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new T.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    const mesh = new T.Mesh(geo, mat);
    mesh.castShadow = castShadow;
    mesh.frustumCulled = false;
    parent.add(mesh);

    const _tan = new T.Vector3();
    const _nrm = new T.Vector3();
    const _bin = new T.Vector3();
    const _tmp = new T.Vector3();
    const _q = new T.Quaternion();
    const _prevTan = new T.Vector3();

    function updateCurve(ctrlPts, radScale = 1.0) {
      const curve = new T.CatmullRomCurve3(ctrlPts);
      const pts = curve.getPoints(segs);
      const rUse = radius * radScale;
      for (let i = 0; i <= segs; i++) {
        if (i === 0) _tan.subVectors(pts[1], pts[0]);
        else if (i === segs) _tan.subVectors(pts[segs], pts[segs - 1]);
        else _tan.subVectors(pts[i + 1], pts[i - 1]);
        if (_tan.lengthSq() < 1e-10) _tan.set(0, 1, 0);
        else _tan.normalize();

        if (i === 0) {
          _tmp.set(Math.abs(_tan.y) < 0.9 ? 0 : 1, Math.abs(_tan.y) < 0.9 ? 1 : 0, 0);
          _nrm.crossVectors(_tan, _tmp).normalize();
        } else {
          _q.setFromUnitVectors(_prevTan, _tan);
          _nrm.applyQuaternion(_q).normalize();
        }
        _prevTan.copy(_tan);
        _bin.crossVectors(_tan, _nrm).normalize();

        const p = pts[i];
        for (let j = 0; j <= radSegs; j++) {
          const ang = (j / radSegs) * Math.PI * 2;
          const ca = Math.cos(ang), sa = Math.sin(ang);
          const nx = _nrm.x * ca + _bin.x * sa;
          const ny = _nrm.y * ca + _bin.y * sa;
          const nz = _nrm.z * ca + _bin.z * sa;
          const vi = (i * (radSegs + 1) + j) * 3;
          positions[vi]     = p.x + nx * rUse;
          positions[vi + 1] = p.y + ny * rUse;
          positions[vi + 2] = p.z + nz * rUse;
          normals[vi]     = nx;
          normals[vi + 1] = ny;
          normals[vi + 2] = nz;
        }
      }
      geo.attributes.position.needsUpdate = true;
      geo.attributes.normal.needsUpdate = true;
    }

    return { mesh, geo, segs, radSegs, updateCurve };
  }

  function makeCurvedStoneShard(rIn, rOut, h, phiSpan, outerMat, fractureMat, seed = 101) {
    const rn = makeRng(seed * 47 + 3);
    const sh = new T.Shape();
    const steps = 6;
    for (let i = 0; i <= steps; i++) {
      const a = -phiSpan * 0.5 + (i / steps) * phiSpan;
      const r = rOut * (0.96 + rn() * 0.06);
      const x = Math.cos(a) * r, y = Math.sin(a) * r;
      if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
    }
    for (let i = steps; i >= 0; i--) {
      const a = -phiSpan * 0.5 + (i / steps) * phiSpan;
      const r = rIn * (0.92 + rn() * 0.14);
      sh.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    sh.closePath();
    const geo = new T.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 0.003, bevelSize: 0.002, bevelSegments: 1 });
    geo.center();
    geo.rotateX(Math.PI * 0.5);
    const m = new T.Mesh(geo, [outerMat, fractureMat]);
    m.castShadow = true; m.receiveShadow = true;
    addOutline(m, 45);
    return m;
  }

  // ==========================================================================
  // 01. parkDrinkingFountain (v3 Hero) — 昭和公园圆弧水磨石马赛克直饮水台
  // ==========================================================================
  function buildParkDrinkingFountain(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const tier = HKP.getWearTier(weathering);
    const rn = makeRng(seed * 31 + tier * 73);
    const root = HKP.createPropRoot(parent, opts, `昭和直饮水台_T${tier}`, 'water_facilities/parkDrinkingFountain');

    const baseG = new T.Group(); baseG.name = 'base'; root.add(baseG);
    const columnG = new T.Group(); columnG.name = 'column'; root.add(columnG);
    const highBasinG = new T.Group(); highBasinG.name = 'highBasin'; root.add(highBasinG);
    const lowBasinG = new T.Group(); lowBasinG.name = 'lowBasin'; root.add(lowBasinG);
    const faucetsG = new T.Group(); faucetsG.name = 'faucets'; root.add(faucetsG);
    const waterG = new T.Group(); waterG.name = 'water'; root.add(waterG);

    // 512x512 细腻昭和研ぎ出し水磨石材质（细密矿物微粒，彻底告别粗大斑点！）
    const terrazzoMat = makeCanvasMat(`wf_df3_terrazzo_${seed % 3}_t${tier}`, 512, 512, (g, w, h) => {
      const bases = ['#e5e0d2', '#dce3de', '#e6ddd0'];
      g.fillStyle = tier >= 3 ? '#a5a193' : (tier === 2 ? '#c4c0b2' : bases[seed % 3]);
      g.fillRect(0, 0, w, h);
      const lrn = makeRng(seed * 17 + 9);
      const specks = ['#9e9a8e', '#c6c2b6', '#7b8482', '#f4f1e8', '#b0a28d', '#8b959a'];
      for (let i = 0; i < 3400; i++) {
        g.fillStyle = specks[Math.floor(lrn() * specks.length)];
        const rx = lrn() * w, ry = lrn() * h;
        const rad = 0.7 + lrn() * 1.45;
        g.beginPath();
        g.ellipse(rx, ry, rad, rad * (0.65 + lrn() * 0.5), lrn() * Math.PI, 0, Math.PI * 2);
        g.fill();
      }
      // 细微水渍竖痕（T1~T3 递增）
      if (tier >= 1) {
        for (let i = 0; i < (tier >= 2 ? 26 : 10); i++) {
          const sx = lrn() * w;
          const grd = g.createLinearGradient(sx, 0, sx, h * (0.45 + lrn() * 0.45));
          grd.addColorStop(0, tier >= 2 ? 'rgba(66,78,44,0.28)' : 'rgba(84,96,60,0.12)');
          grd.addColorStop(1, 'rgba(66,78,44,0)');
          g.fillStyle = grd;
          g.fillRect(sx, 0, 2 + lrn() * 5, h);
        }
        const mossGrd = g.createLinearGradient(0, h * 0.72, 0, h);
        mossGrd.addColorStop(0, 'rgba(58,76,38,0)');
        mossGrd.addColorStop(1, tier >= 3 ? 'rgba(48,66,32,0.58)' : (tier === 2 ? 'rgba(58,78,38,0.34)' : 'rgba(72,92,48,0.16)'));
        g.fillStyle = mossGrd;
        g.fillRect(0, h * 0.72, w, h * 0.28);
      }
    }, { doubleSide: true });

    // 清晰 2×2cm 昭和马赛克瓷砖腰带与内壁贴图
    const mosaicBandMat = makeCanvasMat(`wf_df3_mosaic_${seed % 3}_t${tier}`, 256, 128, (g, w, h) => {
      g.fillStyle = '#dde2e0'; g.fillRect(0, 0, w, h);
      const pals = [
        ['#3c84a8', '#5fa6c4', '#98ccdc', '#e5f1f4'],
        ['#3f8c74', '#6ab39b', '#a3d4c2', '#e7f4ef'],
        ['#4a7ba4', '#74a3c7', '#accbe0', '#edf3f8'],
      ];
      const pal = pals[seed % 3];
      const lrn = makeRng(seed * 29 + 11);
      for (let y = 0; y < h; y += 16) {
        for (let x = 0; x < w; x += 16) {
          g.fillStyle = pal[Math.floor(lrn() * pal.length)];
          g.fillRect(x + 1.5, y + 1.5, 13, 13);
          g.fillStyle = 'rgba(255,255,255,0.22)';
          g.fillRect(x + 2, y + 2, 12, 2.5);
        }
      }
      if (tier >= 2) {
        g.fillStyle = tier >= 3 ? 'rgba(54,64,34,0.42)' : 'rgba(64,74,44,0.20)';
        g.fillRect(0, 0, w, h);
      }
    }, { doubleSide: true, repeat: [2, 1] });

    const stoneBaseMat = HKP.makeWeatheredMat(tier >= 2 ? 0x8d8b82 : 0xa9a69d, { seed: seed + 2, weathering, style: 'stone' });
    const chromeMat = HKP.makeWeatheredMat(tier >= 3 ? 0x6f4b36 : (tier === 2 ? 0x9aa4aa : 0xe4edf2), { seed: seed + 5, weathering, style: 'metal' });
    const darkMetalMat = HKP.makeWeatheredMat(0x2e3439, { seed: seed + 7, weathering, style: 'metal' });
    const blueEnamelMat = HKP.makeWeatheredMat(tier >= 3 ? 0x455863 : 0x2c78a8, { seed: seed + 9, weathering, style: 'metal' });
    const leafMat = HKP.makeWeatheredMat(0x7c582e, { seed: seed + 11, weathering, style: 'wood' });

    // 1. 圆角花岗岩底座 + 铸铁镂空条栅地漏 + 带防滑槽的儿童踩脚石阶
    makeRoundedSlab(baseG, stoneBaseMat, 0.04, 0, 0, 0.94, 0.048, 0.70, 0.14, 0.008);

    // 儿童踩脚石阶（T3 歪斜微裂）
    const stepG = new T.Group();
    stepG.position.set(-0.08, 0.048, 0.255);
    if (tier >= 3) { stepG.rotation.set(0.04, 0.08, 0.06); stepG.position.x -= 0.02; }
    makeRoundedSlab(stepG, terrazzoMat, 0, 0, 0, 0.34, 0.105, 0.19, 0.036, 0.009);
    // 4 道防滑踏槽条
    for (let i = -1.5; i <= 1.5; i += 1) {
      makeBox(stepG, stoneBaseMat, 0, 0.106, i * 0.034, 0.26, 0.005, 0.011, false, false);
    }
    baseG.add(stepG);

    // 真实条栅地漏（外框环 + 深腔底 + 5 条铸铁篦筋，告别黑片！）
    const grateG = new T.Group();
    grateG.position.set(0.28, 0.048, 0.165);
    const grateRing = new T.Mesh(new T.TorusGeometry(0.064, 0.009, 8, 20), darkMetalMat);
    grateRing.rotation.x = Math.PI * 0.5; grateRing.position.y = 0.005;
    grateG.add(grateRing);
    makeCyl(grateG, new T.MeshBasicMaterial({ color: 0x181c1f }), [0, 0.001, 0], [0, 0.003, 0], 0.058, 0.058, 16, false);
    for (let i = -2; i <= 2; i++) {
      const zOff = i * 0.021;
      const barW = Math.sqrt(Math.max(0.0004, 0.058 * 0.058 - zOff * zOff)) * 1.92;
      makeBox(grateG, chromeMat, 0, 0.006, zOff, barW, 0.006, 0.007, false, false);
    }
    baseG.add(grateG);

    // 2. 雕塑感收腰曲线主立柱（带底部柱础线脚）
    const colPts = [
      new T.Vector2(0.205, 0.048),
      new T.Vector2(0.195, 0.082),
      new T.Vector2(0.165, 0.115),
      new T.Vector2(0.126, 0.28),
      new T.Vector2(0.118, 0.52),
      new T.Vector2(0.145, 0.66),
      new T.Vector2(0.215, 0.74),
      new T.Vector2(0.238, 0.80),
    ];
    const mainCol = new T.Mesh(new T.LatheGeometry(colPts, 30), terrazzoMat);
    mainCol.position.set(-0.08, 0, -0.04);
    mainCol.castShadow = true; mainCol.receiveShadow = true;
    addOutline(mainCol, 42);
    columnG.add(mainCol);

    // 腰身昭和蓝白马赛克装饰带（上下加细嵌石压条）
    const mosaicCollar = new T.Mesh(new T.CylinderGeometry(0.125, 0.122, 0.165, 30, 1, true), mosaicBandMat);
    mosaicCollar.position.set(-0.08, 0.42, -0.04);
    columnG.add(mosaicCollar);
    for (const cy of [0.336, 0.504]) {
      const trim = new T.Mesh(new T.TorusGeometry(0.125, 0.006, 8, 28), stoneBaseMat);
      trim.rotation.x = Math.PI * 0.5; trim.position.set(-0.08, cy, -0.04);
      columnG.add(trim);
    }

    // 3. 高位真中空碗形直饮水钵（LatheGeometry 双面厚壁深碗 y=0.74..0.885）
    const bowlPts = [
      new T.Vector2(0.215, 0.74),
      new T.Vector2(0.242, 0.80),
      new T.Vector2(0.246, 0.872),
      new T.Vector2(0.232, 0.886),
      new T.Vector2(0.205, 0.886),
      new T.Vector2(0.193, 0.865),
      new T.Vector2(0.172, 0.790),
      new T.Vector2(0.085, 0.768),
      new T.Vector2(0.001, 0.765),
    ];
    const highBowl = new T.Mesh(new T.LatheGeometry(bowlPts, 30), terrazzoMat);
    highBowl.position.set(-0.08, 0, -0.04);
    highBowl.castShadow = true; highBowl.receiveShadow = true;
    addOutline(highBowl, 42);
    highBasinG.add(highBowl);
    // 碗内壁马赛克瓷砖内衬环（严格内缩 3mm，零 Z-fighting）
    const innerRing = new T.Mesh(new T.CylinderGeometry(0.189, 0.170, 0.068, 28, 1, true), mosaicBandMat);
    innerRing.position.set(-0.08, 0.828, -0.04);
    highBasinG.add(innerRing);
    // 不锈钢滤网地漏
    makeCyl(highBasinG, chromeMat, [-0.08, 0.764, -0.04], [-0.08, 0.774, -0.04], 0.036, 0.036, 14, false);
    makeCyl(highBasinG, darkMetalMat, [-0.08, 0.772, -0.04], [-0.08, 0.776, -0.04], 0.022, 0.022, 12, false);

    // 4. 侧翼洗手矮池（流线型拱桥连肋 + 底部带线脚立柱 + 真中空圆碗 y=0.45..0.574）
    const lowColPts = [
      new T.Vector2(0.105, 0.048),
      new T.Vector2(0.095, 0.078),
      new T.Vector2(0.072, 0.14),
      new T.Vector2(0.068, 0.38),
      new T.Vector2(0.108, 0.45),
    ];
    const lowCol = new T.Mesh(new T.LatheGeometry(lowColPts, 22), terrazzoMat);
    lowCol.position.set(0.28, 0, -0.04);
    lowCol.castShadow = true; lowCol.receiveShadow = true;
    addOutline(lowCol, 42);
    columnG.add(lowCol);
    // 流畅连接肋（嵌入两柱之间，不突兀外露）
    const bridgeCurve = new T.CatmullRomCurve3([
      new T.Vector3(-0.06, 0.34, -0.04),
      new T.Vector3(0.10, 0.42, -0.04),
      new T.Vector3(0.24, 0.44, -0.04),
    ]);
    const bridgeRib = new T.Mesh(new T.TubeGeometry(bridgeCurve, 14, 0.042, 12, false), terrazzoMat);
    bridgeRib.castShadow = true;
    columnG.add(bridgeRib);

    if (tier >= 3) {
      // 废土破口矮池：完整 360° 实心池底 + 带实心断裂端面的缺口池壁（零空心纸片穿帮）
      // 真 3D 顶点级锯齿破碎厚壁矮池（彻底告别光滑门洞贴石球！）
      const lowFracMat = makeFractureAggMat(seed + 19, '#7a756a');
      const lowBowl = buildFracturedBasinShell({
        rOutFn: (t) => t < 0.38 ? (0.108 + (t / 0.38) * 0.068) : (0.176 + Math.sin((t - 0.38) * 2.2) * 0.003),
        rInFn:  (t) => 0.110 + t * 0.028,
        yBot: 0.450, yFloor: 0.484, yTop: 0.574,
        segs: 52, breakCenterPhi: 0.38, breakHalfSpan: 0.72, minLipY: 0.492,
        outerMat: terrazzoMat, fractureMat: lowFracMat, seed: seed + 19, outlineAngle: 44,
      });
      lowBowl.position.set(0.28, 0, -0.04);
      lowBasinG.add(lowBowl);
      // 干涸潮湿底渍（替代破口悬空水面）
      const dampMat = HKP.makeToonMat({ color: 0x3b4438, transparent: true, opacity: 0.48, depthWrite: false });
      const dampDisc = new T.Mesh(new T.CircleGeometry(0.104, 24), dampMat);
      dampDisc.rotation.x = -Math.PI * 0.5;
      dampDisc.position.set(0.28, 0.486, -0.04);
      lowBasinG.add(dampDisc);
    } else {
      const lowPts = [
        new T.Vector2(0.001, 0.450),
        new T.Vector2(0.108, 0.450),
        new T.Vector2(0.175, 0.500),
        new T.Vector2(0.178, 0.562),
        new T.Vector2(0.165, 0.574),
        new T.Vector2(0.142, 0.574),
        new T.Vector2(0.132, 0.555),
        new T.Vector2(0.112, 0.492),
        new T.Vector2(0.001, 0.482),
      ];
      const lowBowl = new T.Mesh(new T.LatheGeometry(lowPts, 26), terrazzoMat);
      lowBowl.position.set(0.28, 0, -0.04);
      lowBowl.castShadow = true; lowBowl.receiveShadow = true;
      addOutline(lowBowl, 42);
      lowBasinG.add(lowBowl);
    }
    // 矮池内壁马赛克细环（严格内缩 4mm，杜绝蓝色破面碎线）
    if (tier < 3) {
      const lowInner = new T.Mesh(new T.CylinderGeometry(0.126, 0.110, 0.048, 24, 1, true), mosaicBandMat);
      lowInner.position.set(0.28, 0.526, -0.04);
      lowBasinG.add(lowInner);
    }
    makeCyl(lowBasinG, chromeMat, [0.28, 0.480, -0.04], [0.28, 0.490, -0.04], 0.030, 0.030, 12, false);

    // T2/T3 真 3D 废土破损：掉落碎水磨石块 + 漂浮枯叶
    if (tier >= 2) {
      // 规范 2.5 铁律：T3 矮池已破口排空，落叶必须同步贴沉至实体盆底 y=0.486 并避开中心铜地漏(r>=0.042)，绝不悬空！
      for (let i = 0; i < (tier >= 3 ? 5 : 2); i++) {
        const lf = makeLeafMesh(leafMat, 0.85 + rn() * 0.35);
        const a = (i / 5) * Math.PI * 2 + rn() * 0.5;
        const rr = tier >= 3 ? (0.046 + rn() * 0.036) : (rn() * 0.070);
        const leafY = tier >= 3 ? 0.486 : 0.515;
        lf.position.set(0.28 + Math.cos(a) * rr, leafY, -0.04 + Math.sin(a) * rr);
        lf.rotation.z = rn() * Math.PI * 2;
        lowBasinG.add(lf);
      }
      if (tier >= 3) {
        for (let i = 0; i < 3; i++) {
          const lf = makeLeafMesh(leafMat, 0.9 + rn() * 0.35);
          const a = rn() * Math.PI * 2, rr = rn() * 0.11;
          lf.position.set(-0.08 + Math.cos(a) * rr, 0.815, -0.04 + Math.sin(a) * rr);
          lf.rotation.z = rn() * Math.PI * 2;
          highBasinG.add(lf);
        }
        const shardFracMat = makeFractureAggMat(seed + 29, '#7a756a');
        const shardLocs = [[0.40, 0.10, 0.5], [0.44, 0.21, 1.8], [0.35, 0.26, 2.7]];
        for (let i = 0; i < shardLocs.length; i++) {
          const shM = makeCurvedStoneShard(0.026, 0.046, 0.014 + i * 0.002, 1.05, terrazzoMat, shardFracMat, seed + 30 + i);
          shM.position.set(shardLocs[i][0], 0.055, shardLocs[i][1]);
          shM.rotation.set(0.03 * (i - 1), shardLocs[i][2], 0.03);
          baseG.add(shM);
        }
      }
    }

    // 5. 厚实镀铬直饮喷嘴（严格居中贴合碗沿水平平台 r=0.218，T3 仅微弯不脱座，水柱起点实时矩阵对齐喷口！）
    const highNozzleG = new T.Group();
    highNozzleG.position.set(-0.296, 0.883, -0.04);
    highNozzleG.userData.interactTag = 'high_bubbler';
    if (tier >= 3) highNozzleG.rotation.set(0.04, 0.10, -0.14);
    // 六角锁母严密坐落在碗沿平顶（底面微嵌 8mm 杜绝任何角度悬空缝）
    makeCyl(highNozzleG, chromeMat, [0, -0.008, 0], [0, 0.020, 0], 0.022, 0.024, 6);
    makeCyl(highNozzleG, chromeMat, [0, 0.018, 0], [0.008, 0.048, 0], 0.014, 0.018, 14);
    makeCyl(highNozzleG, chromeMat, [0.008, 0.044, 0], [0.044, 0.072, 0], 0.0085, 0.011, 12);
    const guardCurve = new T.CatmullRomCurve3([
      new T.Vector3(0.006, 0.042, -0.018),
      new T.Vector3(0.010, 0.078, -0.024),
      new T.Vector3(0.016, 0.096, 0),
      new T.Vector3(0.010, 0.078,  0.024),
      new T.Vector3(0.006, 0.042,  0.018),
    ]);
    const guard = new T.Mesh(new T.TubeGeometry(guardCurve, 20, 0.0046, 8, false), chromeMat);
    guard.castShadow = true;
    highNozzleG.add(guard);
    faucetsG.add(highNozzleG);
    highNozzleG.updateMatrix();
    // 01_SPECIAL_WATER_SPEC §2.2：水流起点沿喷射反方向回缩 6mm 吃进黄铜喷嘴内腔，微距零断层！
    const nozzleDirLocal = new T.Vector3(0.044 - 0.008, 0.072 - 0.044, 0).normalize();
    const highOriginLocal = new T.Vector3(0.044, 0.072, 0).addScaledVector(nozzleDirLocal, -0.006);
    const highTipWorld = highOriginLocal.clone().applyMatrix4(highNozzleG.matrix);

    // 侧装搪瓷蓝圈自闭式按压旋钮
    const knobPivot = new T.Group();
    knobPivot.position.set(-0.08, 0.822, 0.218);
    knobPivot.userData.interactTag = 'high_bubbler';
    makeCyl(knobPivot, chromeMat, [0, 0, -0.025], [0, 0, 0.026], 0.020, 0.024, 14);
    makeCyl(knobPivot, chromeMat, [0, 0, 0.024], [0, 0, 0.044], 0.026, 0.024, 16);
    makeCyl(knobPivot, blueEnamelMat, [0, 0, 0.043], [0, 0, 0.049], 0.018, 0.018, 14, false);
    faucetsG.add(knobPivot);

    // 矮池鹅颈小龙头（严格坐落于矮碗左侧完好顶沿 r=0.153，T3 锈蚀微歪并锁死阀芯）
    const lowTapG = new T.Group();
    lowTapG.position.set(0.127, 0.572, -0.04);
    if (tier >= 3) lowTapG.rotation.set(0.03, 0.06, -0.07);
    lowTapG.userData.interactTag = 'low_tap';
    makeCyl(lowTapG, chromeMat, [0, -0.008, 0], [0, 0.018, 0], 0.019, 0.021, 14);
    makeCyl(lowTapG, chromeMat, [0, 0.016, 0], [0.004, 0.042, 0], 0.013, 0.014, 12);
    const neckCurve = new T.CatmullRomCurve3([
      new T.Vector3(0.004, 0.036, 0), new T.Vector3(0.032, 0.098, 0),
      new T.Vector3(0.098, 0.100, 0), new T.Vector3(0.122, 0.042, 0),
    ]);
    const neckMesh = new T.Mesh(new T.TubeGeometry(neckCurve, 16, 0.010, 10, false), chromeMat);
    neckMesh.castShadow = true; lowTapG.add(neckMesh);
    makeCyl(lowTapG, chromeMat, [0.003, 0.032, 0], [0.003, 0.032, 0.026], 0.009, 0.010, 10);
    const lowHandle = new T.Group();
    lowHandle.position.set(0.003, 0.032, 0.028);
    makeCyl(lowHandle, chromeMat, [0, 0, -0.004], [0, 0, 0.008], 0.010, 0.010, 10);
    makeBox(lowHandle, chromeMat, 0, 0, 0.006, 0.052, 0.010, 0.011, false, false);
    makeBox(lowHandle, blueEnamelMat, 0, 0, 0.012, 0.012, 0.012, 0.005, false, false);
    lowTapG.add(lowHandle);
    faucetsG.add(lowTapG);
    lowTapG.updateMatrix();
    const lowTipWorld = new T.Vector3(0.122, 0.042, 0).applyMatrix4(lowTapG.matrix);

    // 6. HKProps.Water v1.1（弧形喷泉精确锚定喷嘴口 + 柔和溅水珠 + T3 破口矮池严禁流水）
    const dirtyK = tier === 0 ? 0.03 : tier === 1 ? 0.14 : tier === 2 ? 0.52 : 0.88;
    const highWaterMat = W.createSurfaceMaterial('basin', { shape: 1, width: 0.34, depth: 0.34, dirty: dirtyK, opacity: 0.88 });
    const highWater = new T.Mesh(new T.CircleGeometry(0.172, 32), highWaterMat);
    highWater.rotation.x = -Math.PI * 0.5; highWater.position.set(-0.08, 0.812, -0.04);
    waterG.add(highWater);

    const lowWaterMat = W.createSurfaceMaterial('basin', { shape: 1, width: 0.22, depth: 0.22, dirty: dirtyK, opacity: 0.88 });
    const lowWater = new T.Mesh(new T.CircleGeometry(0.112, 28), lowWaterMat);
    lowWater.rotation.x = -Math.PI * 0.5; lowWater.position.set(0.28, 0.514, -0.04);
    if (tier >= 3) lowWater.visible = false; // 铁律 2：池壁已破口，彻底排空禁悬空水面
    waterG.add(lowWater);

    // 水面在 y=0.812，抛物线末端明确深入水面以下 20mm (y=0.792)，彻底杜绝末端平切悬空！
    const arcHitPos = tier >= 3 ? new T.Vector3(-0.115, 0.812, -0.03) : new T.Vector3(-0.022, 0.812, -0.04);
    const arcEnd = new T.Vector3(arcHitPos.x + (tier >= 3 ? 0.005 : 0.008), 0.810, arcHitPos.z);
    const apexBoost = tier >= 3 ? 0.048 : 0.118;
    // 13 点真物理重力抛物线采样（彻底消除 4 点折角！）
    const arcPtsLocal = [];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      const dx = (arcEnd.x - highTipWorld.x) * s;
      const dz = (arcEnd.z - highTipWorld.z) * s;
      const dy = (arcEnd.y - highTipWorld.y) * s + 4.0 * apexBoost * s * (1.0 - s);
      arcPtsLocal.push(new T.Vector3(dx, dy, dz));
    }
    const flowMat = W.createFlowMaterial({ speed: 7.8, dirty: dirtyK });
    const arcTubSegs = 48, arcRadSegs = 12;
    const arcStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(arcPtsLocal), arcTubSegs, tier >= 3 ? 0.0046 : 0.0064, arcRadSegs, false), flowMat);
    arcStream.position.copy(highTipWorld);
    waterG.add(arcStream);

    // 矮池水流也用多段 TubeGeometry（T3 破损态照常可交互流出残压细水至破损盆底！），支持物理渐进流出与重力断流！
    const lowEndY = tier >= 3 ? 0.484 : 0.512;
    const lowPts = [
      new T.Vector3(lowTipWorld.x, lowTipWorld.y + 0.004, lowTipWorld.z),
      new T.Vector3(lowTipWorld.x, (lowTipWorld.y + lowEndY) * 0.5, lowTipWorld.z),
      new T.Vector3(lowTipWorld.x, lowEndY, lowTipWorld.z),
    ];
    const lowTubSegs = 24, lowRadSegs = 10;
    const lowStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(lowPts), lowTubSegs, tier >= 3 ? 0.0040 : 0.0058, lowRadSegs, false), flowMat);
    waterG.add(lowStream);
    // 矮池落点物理水体交互（T3 破损干盆底随水流动态铺开湿润积水膜 + 扩散水花环 + 飞溅水珠）
    const lowImpact = createImpactSplashSystem(waterG, lowTipWorld.x, tier >= 3 ? 0.485 : 0.514, lowTipWorld.z, {
      dirty: dirtyK, puddleRadius: tier >= 3 ? 0.115 : 0.088, needPuddle: tier >= 3, beadCount: 11, seed: seed + 31,
      biasDir: tier >= 3 ? [0.15, 0.98] : [0, 0], rn,
    });
    const lowDripper = createResidualDripper(waterG, () => new T.Vector3(lowTipWorld.x, lowTipWorld.y, lowTipWorld.z), () => (tier >= 3 ? 0.486 : 0.514), {
      dirty: dirtyK,
      onHit: () => { if (tier >= 3) lowImpact.pulseWet(0.10); else lowWaterMat.userData.spawnRipple(0, 0, 0.48); },
    });

    const beadMat = HKP.makeToonMat({ color: tier >= 2 ? 0x9aa48a : 0xe4f7ff, transparent: true, opacity: 0.78 });
    const beads = Array.from({ length: 10 }, (_, i) => {
      const b = new T.Mesh(new T.SphereGeometry(0.0042, 6, 6), beadMat);
      b.position.y = 0.82; b.visible = false; waterG.add(b);
      const ang = (i / 10) * Math.PI * 2 + rn() * 0.4;
      const spd = 0.045 + rn() * 0.045;
      return { mesh: b, t: i * 0.1, vx: Math.cos(ang) * spd, vz: Math.sin(ang) * spd, vy: 0.18 + rn() * 0.10 };
    });

    const state = { highOn: tier <= 1, lowOn: tier === 0, ripTimer: 0, sputter: 0 };
    initPhysicalStream(arcStream, arcTubSegs, arcRadSegs, state.highOn);
    initPhysicalStream(lowStream, lowTubSegs, lowRadSegs, state.lowOn && tier < 3);

    HKP.attachElectronicFX(root, {
      id: 'parkDrinkingFountain',
      label: '直饮水台双池开关',
      quickButtons: [
        { label: '💧 直饮喷泉', tag: 'high_bubbler' },
        { label: '🚰 矮池洗手', tag: 'low_tap' },
        { label: '⏹ 全关', tag: 'all_off' },
      ],
      initialState: state.highOn ? 'on' : 'idle',
      initialStatus: state.highOn ? '高池直饮喷泉开启中' : (tier >= 3 ? '废土停水（高池残压微喷 / 矮池阀锈死）' : '待机（点击喷嘴或按钮开启）'),
      onTrigger(api, hitCtx) {
        const tag = hitCtx && hitCtx.tag;
        if (tag === 'low_tap') {
          state.lowOn = !state.lowOn;
          api.audioHint = tier >= 3 ? 'pipe_sputter' : 'water_flow';
        } else if (tag === 'high_bubbler') {
          state.highOn = !state.highOn;
          api.audioHint = tier >= 3 ? 'pipe_sputter' : 'water_flow';
        } else if (tag === 'all_off') {
          state.highOn = false; state.lowOn = false; api.audioHint = 'valve_close';
        } else {
          // 规范 04 §1.2：禁止循环轮流触发！请点击对应部位或专属按钮
          api.audioHint = 'none';
        }
        api.statusText = `高池[${state.highOn ? '喷水' : '关'}] · 矮池[${state.lowOn ? (tier >= 3 ? '残水滴漏' : '流水') : '关'}]`;
      },
      onReset() { state.highOn = tier <= 1; state.lowOn = tier === 0; state.sputter = 0; },
      onUpdate(dt) {
        const d = Math.min(dt || 0.016, 0.04);
        // 真物理渐进射流与重力断流（开阀从喷口延伸到水面，关阀尾端脱离喷口落完进池！）
        const highSt = updatePhysicalTubeStream(arcStream, state.highOn, d, tier >= 3 ? 2.1 : 2.9, 3.2);
        const lowSt = updatePhysicalTubeStream(lowStream, state.lowOn, d, 3.0, 3.5);
        if (highSt.active) {
          const pulse = tier >= 3 ? (0.94 + 0.06 * Math.sin(W.uniforms.uTime.value * 4.2)) : 1.0;
          arcStream.scale.set(pulse, 1.0, pulse);
        }
        knobPivot.position.z += ((state.highOn ? 0.207 : 0.218) - knobPivot.position.z) * Math.min(1, d * 14);
        lowHandle.rotation.z += ((state.lowOn ? 0.85 : 0) - lowHandle.rotation.z) * Math.min(1, d * 10);
        state.ripTimer += d;
        if (state.ripTimer > 0.24) {
          state.ripTimer = 0;
          if (highSt.hitting) highWaterMat.userData.spawnRipple(arcHitPos.x + 0.08, arcHitPos.z + 0.04, 0.72);
          if (lowSt.hitting && tier < 3) lowWaterMat.userData.spawnRipple(lowTipWorld.x - 0.28, lowTipWorld.z + 0.04, 0.68);
        }
        if (state.wasLowActive && !lowSt.active) lowDripper.trigger(4);
        if (state.lowOn) lowDripper.cancel();
        state.wasLowActive = lowSt.active;
        lowDripper.update(d);
        lowImpact.update(lowSt.hitting, d);
        if (false) {
        }
        for (const b of beads) {
          if (!highSt.hitting) { b.mesh.visible = false; continue; }
          b.mesh.visible = true; b.t = (b.t + d * 2.1) % 1.0;
          const u = b.t;
          b.mesh.position.set(arcHitPos.x + b.vx * u, 0.814 + b.vy * u - 0.42 * u * u, arcHitPos.z + b.vz * u);
          const sc = Math.max(0.25, 1.0 - u * 0.75);
          b.mesh.scale.setScalar(sc);
        }
      },
    });

    const cols = [
      { id: 'df3_base', kind: 'solid', shape: 'obb', box: [-0.43, 0.51, 0, 0.048, -0.35, 0.35] },
      { id: 'df3_step', kind: 'solid', shape: 'obb', box: [-0.25, 0.09, 0.048, 0.155, 0.16, 0.35] },
      HKP.colliderCylinder('df3_col', [-0.08, 0.048, -0.04], [-0.08, 0.74, -0.04], 0.145),
      HKP.colliderCylinder('df3_lowcol', [0.28, 0.048, -0.04], [0.28, 0.45, -0.04], 0.082),
      ...HKP.colliderHollowCylinder('df3_high_bowl', -0.08, -0.04, 0.22, 0.246, 0.74, 0.886, { segs: 10, wallT: 0.038 }),
      ...HKP.colliderHollowCylinder('df3_low_bowl', 0.28, -0.04, 0.145, 0.178, 0.45, 0.574, { segs: 10, wallT: 0.034 }),
      Object.assign(HKP.colliderCapsule('df3_nozzle', [0, 0.004, 0], [0.036, 0.082, 0], 0.022), { node: highNozzleG }),
      Object.assign(HKP.colliderCapsule('df3_lowtap', [0.008, 0.020, 0], [0.112, 0.088, 0], 0.018), { node: lowTapG }),
      Object.assign(HKP.colliderCylinder('df3_knob', [0, 0, -0.015], [0, 0, 0.048], 0.026), { node: knobPivot }),
    ];
    HKP.bindColliders(root, cols);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // All water streams, splash/ripple FX and beads animate inside waterG -> noBatch.
    // Closure-animated pieces: knob slide, tap lever, nozzle/tap groups (tagged too).
    waterG.userData.noBatch = true;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [highNozzleG, knobPivot, lowTapG, lowHandle, waterG];
    return HKP.finalizeProp(root, {
      base: baseG, column: columnG, highBasin: highBasinG, lowBasin: lowBasinG, faucets: faucetsG, water: waterG,
    }, 'water_facilities/parkDrinkingFountain', seed, weathering);
  }

  // ==========================================================================
  // 02. gardenStandpipe (v3 Hero) — 日式红砖砌筑双龙头立水栓与零穿模浇花软管盘
  // ==========================================================================
  function buildGardenStandpipe(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const tier = HKP.getWearTier(weathering);
    const rn = makeRng(seed * 43 + tier * 59);
    const root = HKP.createPropRoot(parent, opts, `日式砖砌立水栓_T${tier}`, 'water_facilities/gardenStandpipe');

    const padG = new T.Group(); padG.name = 'pad'; root.add(padG);
    const pillarG = new T.Group(); pillarG.name = 'pillar'; root.add(pillarG);
    const panG = new T.Group(); panG.name = 'pan'; root.add(panG);
    const faucetG = new T.Group(); faucetG.name = 'faucet';
    const hoseG = new T.Group(); hoseG.name = 'hose'; root.add(hoseG);
    const waterG = new T.Group(); waterG.name = 'water'; root.add(waterG);

    // 512x512 昭和红砖砌筑纹理（错缝勾缝 + 窑变砖色 + 底部爬苔，严格对照规范！）
    const isWarmBrick = (seed % 2 === 1); // 默认 seed=101 为经典昭和红砖
    const brickPillarMat = makeCanvasMat(`wf_sp3_brick_${isWarmBrick ? 'red' : 'tan'}_t${tier}`, 512, 512, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#8f897c' : '#b7b1a3'; // 灰浆勾缝色
      g.fillRect(0, 0, w, h);
      const lrn = makeRng(seed * 23 + 7);
      const redPal = ['#a44c38', '#964230', '#b25842', '#8a3d2d', '#a9543e'];
      const tanPal = ['#b78a5c', '#a87d52', '#c39768', '#9c7249', '#b08458'];
      const pal = isWarmBrick ? redPal : tanPal;
      const rows = 14, cols = 4;
      const rh = h / rows, cw = w / cols;
      for (let r = 0; r < rows; r++) {
        const ox = (r % 2) * (cw * 0.5);
        for (let c = -1; c <= cols; c++) {
          const bx = c * cw + ox + 4, by = r * rh + 4;
          const bw = cw - 8, bh = rh - 8;
          g.fillStyle = pal[Math.floor(lrn() * pal.length)];
          g.fillRect(bx, by, bw, bh);
          // 砖面微高光与窑斑
          g.fillStyle = 'rgba(255,240,220,0.09)';
          g.fillRect(bx, by, bw, 4);
          g.fillStyle = 'rgba(35,18,12,0.14)';
          g.fillRect(bx, by + bh - 3, bw, 3);
        }
      }
      if (tier >= 1) {
        const grd = g.createLinearGradient(0, h * 0.62, 0, h);
        grd.addColorStop(0, 'rgba(48,68,32,0)');
        grd.addColorStop(1, tier >= 3 ? 'rgba(42,60,28,0.62)' : (tier === 2 ? 'rgba(52,74,36,0.38)' : 'rgba(60,84,42,0.18)'));
        g.fillStyle = grd; g.fillRect(0, h * 0.62, w, h * 0.38);
      }
    });

    const stoneMat = HKP.makeWeatheredMat(tier >= 2 ? 0x8d8b80 : 0xbab6aa, { seed: seed + 2, weathering, style: 'stone', doubleSide: true });
    const graniteCapMat = HKP.makeWeatheredMat(tier >= 2 ? 0x7c7b74 : 0x9f9e96, { seed: seed + 3, weathering, style: 'stone' });
    const brassMat = HKP.makeWeatheredMat(tier >= 3 ? 0x6b472b : (tier === 2 ? 0xa3803c : 0xdfb752), { seed: seed + 5, weathering, style: 'metal' });
    const ironMat = HKP.makeWeatheredMat(tier >= 3 ? 0x5c3a28 : 0x454e54, { seed: seed + 8, weathering, style: 'metal' });
    const hoseMat = HKP.makeWeatheredMat(tier >= 2 ? 0x4a6c54 : 0x3fa86e, { seed: seed + 12, weathering, style: 'plastic' });
    const gunBlueMat = HKP.makeWeatheredMat(tier >= 3 ? 0x495a66 : 0x2f7ea8, { seed: seed + 14, weathering, style: 'plastic' });
    const ceramicCapMat = HKP.makeWeatheredMat(0xeef4f8, { seed: seed + 15, weathering, style: 'stone' });

    // 1. 圆角天然板石底座（贴地 y = 0..0.030）
    makeRoundedSlab(padG, stoneMat, 0.04, 0, 0, 0.80, 0.030, 0.76, 0.11, 0.006);

    // 2. 红砖砌筑立水栓柱（石脚座严格水平贴地不翘边，T3 仅上半砖柱从灰缝错位微倾 + 顶部帽石微移）
    pillarG.position.set(-0.04, 0.030, -0.22);
    makeRoundedSlab(pillarG, graniteCapMat, 0, 0, 0, 0.22, 0.068, 0.22, 0.025, 0.007);
    const brickShaftG = new T.Group();
    brickShaftG.position.set(0, 0.064, 0);
    if (tier >= 3) brickShaftG.rotation.z = -0.072;
    pillarG.add(brickShaftG);
    makeRoundedSlab(brickShaftG, brickPillarMat, 0, 0, 0, 0.176, 0.725, 0.176, 0.014, 0.006);
    makeRoundedSlab(brickShaftG, graniteCapMat, tier >= 3 ? 0.008 : 0, 0.721, 0, 0.218, 0.046, 0.218, 0.024, 0.008);
    // 昭和铜铭牌「水道」
    makeBox(brickShaftG, brassMat, 0, 0.476, 0.091, 0.080, 0.044, 0.008, false, true);

    // 3. 椭圆厚壁真中空石水钵（ガーデンパン · 内铺 22 颗天然鹅卵石 + 黄铜滤网地漏）
    if (tier >= 3) {
      // 真 3D 顶点级锯齿破碎厚壁石水钵（彻底告别光滑门洞贴鹅卵石！）
      const panFracMat = makeFractureAggMat(seed + 31, '#79746a');
      const panMesh = buildFracturedBasinShell({
        rOutFn: (t) => t < 0.34 ? (0.248 + (t / 0.34) * 0.034) : (0.282 - Math.max(0, t - 0.9) * 0.15),
        rInFn:  (t) => 0.194 + t * 0.022,
        yBot: 0.00, yFloor: 0.038, yTop: 0.162,
        segs: 56, breakCenterPhi: 0.06, breakHalfSpan: 0.68, minLipY: 0.048,
        outerMat: stoneMat, fractureMat: panFracMat, seed: seed + 31, outlineAngle: 44,
      });
      panMesh.scale.set(1.06, 1.0, 0.86);
      panMesh.position.set(-0.04, 0.030, 0.105);
      panG.add(panMesh);
      // 干涸潮湿深色底渍
      const panDamp = new T.Mesh(new T.CircleGeometry(0.195, 28), HKP.makeToonMat({ color: 0x353c32, transparent: true, opacity: 0.45, depthWrite: false }));
      panDamp.rotation.x = -Math.PI * 0.5;
      panDamp.scale.set(1.04, 0.84, 1);
      panDamp.position.set(-0.04, 0.068, 0.105);
      panG.add(panDamp);
    } else {
      const panPts = [
        new T.Vector2(0.001, 0.00), new T.Vector2(0.248, 0.00),
        new T.Vector2(0.282, 0.055), new T.Vector2(0.282, 0.148),
        new T.Vector2(0.264, 0.162), new T.Vector2(0.224, 0.162),
        new T.Vector2(0.210, 0.142), new T.Vector2(0.194, 0.045),
        new T.Vector2(0.001, 0.036),
      ];
      const panMesh = new T.Mesh(new T.LatheGeometry(panPts, 30), stoneMat);
      panMesh.scale.set(1.06, 1.0, 0.86);
      panMesh.position.set(-0.04, 0.030, 0.105);
      panMesh.castShadow = true; panMesh.receiveShadow = true;
      addOutline(panMesh, 44);
      panG.add(panMesh);
    }

    // 黄铜条栅排水滤网 + 22 颗多色圆润鹅卵石
    makeCyl(panG, brassMat, [-0.04, 0.064, 0.105], [-0.04, 0.074, 0.105], 0.040, 0.040, 16, false);
    makeCyl(panG, ironMat, [-0.04, 0.073, 0.105], [-0.04, 0.076, 0.105], 0.028, 0.028, 12, false);
    const pebCols = [0x8c8a82, 0x696f6b, 0xa89b86, 0x565c59, 0x998c78];
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2 + rn() * 0.28;
      const rr = 0.060 + rn() * 0.118;
      const pm = HKP.makeWeatheredMat(pebCols[i % pebCols.length], { seed: seed + 20 + i, weathering, style: 'stone' });
      const pb = new T.Mesh(new T.DodecahedronGeometry(0.015 + rn() * 0.011, 1), pm);
      pb.scale.set(1.28, 0.46, 0.96);
      pb.position.set(-0.04 + Math.cos(a) * rr * 1.05, 0.076, 0.105 + Math.sin(a) * rr * 0.82);
      panG.add(pb);
    }
    if (tier >= 3) {
      // 真实弧形崩落石钵残片严格排布在石钵外壁外侧净空 >=28mm 处（绝不嵌壁！），且距右侧软管/喷枪 >15cm
      const spShardFrac = makeFractureAggMat(seed + 41, '#79746a');
      const rubLocs = [[-0.255, 0.338, 0.4], [-0.075, 0.354, 1.9], [0.075, 0.348, 2.8]];
      for (let i = 0; i < rubLocs.length; i++) {
        const shM = makeCurvedStoneShard(0.018, 0.036, 0.014 + i * 0.002, 0.92, stoneMat, spShardFrac, seed + 45 + i);
        shM.position.set(rubLocs[i][0], 0.030, rubLocs[i][1]);
        shM.rotation.set(0.03 * (i - 1), rubLocs[i][2], 0.03);
        padG.add(shM);
      }
    }

    // 4. 双龙头：全部刚性挂载于 brickShaftG，随砖柱同步倾斜零错位！
    brickShaftG.add(faucetG);
    faucetG.position.set(0, 0.601, 0.088);
    faucetG.userData.interactTag = 'sp_faucet';
    makeCyl(faucetG, brassMat, [0, 0, -0.006], [0, 0, 0.016], 0.028, 0.032, 16);
    const spoutCurve = new T.CatmullRomCurve3([
      new T.Vector3(0, 0, 0.012), new T.Vector3(0, 0.014, 0.125),
      new T.Vector3(0, 0.004, 0.195), new T.Vector3(0, -0.046, 0.218),
    ]);
    faucetG.add(new T.Mesh(new T.TubeGeometry(spoutCurve, 16, 0.012, 10, false), brassMat));
    makeCyl(faucetG, brassMat, [0, -0.044, 0.218], [0, -0.056, 0.218], 0.014, 0.013, 12);
    const spHandle = new T.Group();
    spHandle.position.set(0, 0.038, 0.088);
    makeCyl(spHandle, brassMat, [0, -0.026, 0], [0, 0.014, 0], 0.010, 0.010, 10);
    makeBox(spHandle, brassMat, 0, 0.018, 0, 0.076, 0.011, 0.014, false, false);
    makeBox(spHandle, brassMat, 0, 0.018, 0, 0.014, 0.011, 0.076, false, false);
    makeCyl(spHandle, ceramicCapMat, [0, 0.023, 0], [0, 0.028, 0], 0.011, 0.011, 12, false);
    faucetG.add(spHandle);

    // 右侧辅助快接龙头（绑定 interactTag='sp_aux'，任何状态点击均可旋转阀柄并放水/控压！）
    const auxTap = new T.Group();
    auxTap.position.set(0.088, 0.196, 0.0);
    auxTap.userData.interactTag = 'sp_aux';
    makeCyl(auxTap, brassMat, [-0.004, 0, 0], [0.014, 0, 0], 0.022, 0.024, 12);
    makeCyl(auxTap, brassMat, [0.010, 0, 0], [0.056, 0, 0], 0.012, 0.014, 10);
    const auxElbow = new T.CatmullRomCurve3([new T.Vector3(0.050, 0, 0), new T.Vector3(0.064, -0.005, 0), new T.Vector3(0.066, -0.038, 0)]);
    auxTap.add(new T.Mesh(new T.TubeGeometry(auxElbow, 10, 0.011, 8, false), brassMat));
    const auxHandle = new T.Group();
    auxHandle.position.set(0.038, 0.024, 0);
    makeCyl(auxHandle, brassMat, [0, -0.016, 0], [0, 0.002, 0], 0.006, 0.007, 8);
    makeBox(auxHandle, brassMat, 0, 0.004, 0, 0.046, 0.009, 0.012, false, false);
    auxTap.add(auxHandle);
    brickShaftG.add(auxTap);

    // 5. 真·朝上拱形铸铁壁挂软管鞍架（ExtrudeGeometry 实体拱鞍 + 喷枪挂叉，软管自然搭在拱顶零穿模！）
    const rackG = new T.Group();
    rackG.position.set(0.088, 0.496, 0.0);
    // 壁挂法兰底板
    makeBox(rackG, ironMat, 0.006, -0.01, 0, 0.012, 0.13, 0.082, true, true);
    // 朝上（+Y）实心厚壁弧形挂鞍（在 Z-Y 平面画拱形，沿 +X 拉伸 0.125m）
    const archSh = new T.Shape();
    const rOut = 0.066, rIn = 0.054;
    archSh.absarc(0, -0.038, rOut, Math.PI * 0.12, Math.PI * 0.88, false);
    archSh.absarc(0, -0.038, rIn,  Math.PI * 0.88, Math.PI * 0.12, true);
    archSh.closePath();
    const archGeo = new T.ExtrudeGeometry(archSh, { depth: 0.122, bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1, curveSegments: 16 });
    archGeo.rotateY(Math.PI * 0.5);
    const saddleMesh = new T.Mesh(archGeo, ironMat);
    saddleMesh.position.set(0.008, 0, 0);
    saddleMesh.castShadow = true; saddleMesh.receiveShadow = true;
    addOutline(saddleMesh, 44);
    rackG.add(saddleMesh);
    // 外端上翘防滑挡耳（一体挡住软管不滑脱）
    const lipSh = new T.Shape();
    lipSh.absarc(0, -0.038, rOut + 0.014, Math.PI * 0.18, Math.PI * 0.82, false);
    lipSh.absarc(0, -0.038, rIn,          Math.PI * 0.82, Math.PI * 0.18, true);
    lipSh.closePath();
    const lipGeo = new T.ExtrudeGeometry(lipSh, { depth: 0.009, bevelEnabled: false, curveSegments: 16 });
    lipGeo.rotateY(Math.PI * 0.5);
    const frontLip = new T.Mesh(lipGeo, ironMat);
    frontLip.position.set(0.126, 0, 0);
    rackG.add(frontLip);
    // 前侧喷枪专用挂钩叉：水平臂深焊进 frontLip 与鞍座前弧内 (z=0.046..0.108)，彻底消除悬空！
    makeBox(rackG, ironMat, 0.129, -0.014, 0.076, 0.016, 0.012, 0.064, true, false);
    makeBox(rackG, ironMat, 0.129,  0.002, 0.106, 0.016, 0.032, 0.010, true, false);
    brickShaftG.add(rackG);

    // 数学零穿模 4 圈浇花软管：
    //   鞍顶世界高度 = 0.590 + (-0.038 + 0.068) = 0.620；软管半径 0.0085 -> 管心顶高 0.6315 (+3mm 净空零穿铁片!)
    //   鞍槽世界 X 区间 = [0.060 .. 0.174] -> 4 圈严格落在 x=[0.076 .. 0.154]，距背板与前挡耳均 >=16mm！
    var _gunRef = null;
    var _fallenGunRef = null;
    var _dynHose = null;
    var _coilMesh = null;
    var _hoseExit = new T.Vector3(0.154, 0.312, -0.156);
    var _hoseExitTan = new T.Vector3(0, 0.45, 0.89);
    var _holsterPos = new T.Vector3(0.177, 0.519, -0.144);
    var _holsterRot = new T.Euler(0.06, -0.08, 0.0);
    var _danglePos = new T.Vector3(0.285, 0.044, 0.285);
    var _dangleRot = new T.Euler(0.0, -0.78, Math.PI * 0.5);
    var _defaultHeldPos = new T.Vector3(0.54, 0.54, 0.28);
    var _maxHoseReach = 5.2;
    if (tier < 3) {
      const cy = 0.494;
      const ry = 0.1375; // 顶管心 0.6315 (+3mm 净空过鞍顶 0.620)，底管心 0.3565 (底面 0.348 > 副龙头手轮顶 0.3225，+25.5mm 净空零穿模！)
      const rz = 0.098;  // y=0.552 处管内壁 z 偏移 0.0804 > 鞍弧半径 0.068，全周 0 穿模！
      const gunG = buildSprayGun(hoseG, gunBlueMat, brassMat, ironMat, 'sp_pickup');
      gunG.name = 'sp_spray_gun';
      gunG.userData.__isTetherHandle = true;
      gunG.position.copy(_holsterPos);
      gunG.rotation.copy(_holsterRot);
      gunG.updateMatrix();
      _gunRef = gunG;

      // 1) 静态盘绕基段：从辅助水嘴快接铜螺母向下再绕行副龙头后侧 (+20mm 避让 auxTap 与砖柱) 平滑汇入第一圈底部
      const coilPts = [
        new T.Vector3(0.114, 0.256, -0.220),
        new T.Vector3(0.114, 0.228, -0.224),
        new T.Vector3(0.104, 0.212, -0.246),
        new T.Vector3(0.088, 0.234, -0.268),
        new T.Vector3(0.078, 0.284, -0.270),
        new T.Vector3(0.076, 0.336, -0.252),
        new T.Vector3(0.076, 0.356, -0.224),
      ];
      const turns = 4;
      const stepsPerTurn = 24;
      const totalSteps = turns * stepsPerTurn;
      for (let i = 0; i <= totalSteps; i++) {
        const u = i / totalSteps;
        const ang = -Math.PI * 0.42 + u * Math.PI * 2 * turns;
        const lx = 0.076 + u * 0.078; // 严格在 [0.076, 0.154] 鞍槽内，每圈步进 19.5mm 零自交！
        coilPts.push(new T.Vector3(
          lx,
          cy + Math.sin(ang) * ry,
          -0.22 + Math.cos(ang) * rz
        ));
      }
      _hoseExit.copy(coilPts[coilPts.length - 1]);
      _hoseExitTan.copy(coilPts[coilPts.length - 1]).sub(coilPts[coilPts.length - 2]).normalize();
      _coilMesh = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(coilPts), 180, 0.0085, 8, false), hoseMat);
      _coilMesh.castShadow = true;
      hoseG.add(_coilMesh);
      // 规范 04 §3.1：静态卷盘出线口强制叠加同材质实体球形弯头封口，任意角度弯曲绝无白色空洞破口！
      const exitCap = new T.Mesh(new T.SphereGeometry(0.0090, 12, 10), hoseMat);
      exitCap.position.copy(_hoseExit);
      exitCap.castShadow = true;
      hoseG.add(exitCap);

      // 2) 实时动态延申软管段（遵循 04_SPECIAL_INTERACTION_SPEC 第三章：悬链线重力下垂 + 贴地防穿 + 零断缝对接喷枪快接头！）
      _dynHose = createDynamicHose(hoseG, hoseMat, 48, 8, 0.0085, true);

      // 辅助水嘴快接铜螺母
      makeCyl(hoseG, brassMat, [0.114, 0.262, -0.22], [0.114, 0.238, -0.22], 0.0135, 0.0135, 10);
    } else {
      // T3 软管脱架并绕行石水钵外侧平躺于板石底座顶面 y=0.039 + 一体化无断缝掉落喷枪（软管直插黄铜快接头！）
      const fallenGun = buildSprayGun(hoseG, gunBlueMat, brassMat, ironMat, null);
      fallenGun.name = 'sp_spray_gun';
      _fallenGunRef = fallenGun;
      fallenGun.position.set(0.285, 0.044, 0.315);
      fallenGun.rotation.set(0.0, -0.78, Math.PI * 0.5);
      fallenGun.updateMatrix();
      const fgInlet = new T.Vector3(0, -0.006, 0).applyMatrix4(fallenGun.matrix);
      const fgApproach = new T.Vector3(0, -0.055, 0).applyMatrix4(fallenGun.matrix);

      // 规范 2.6：T3 掉落软管严格避让副龙头落点 (0.114, -0.22) >= 0.14m，零穿模！
      const c1 = new T.CatmullRomCurve3([
        new T.Vector3(0.27, 0.039, -0.18), new T.Vector3(0.33, 0.039, -0.11),
        new T.Vector3(0.36, 0.039, 0.02), new T.Vector3(0.35, 0.039, 0.14),
      ]);
      const c2 = new T.CatmullRomCurve3([
        new T.Vector3(0.355, 0.039, 0.205),
        new T.Vector3(0.375, 0.039, 0.275),
        new T.Vector3(fgApproach.x, 0.039, fgApproach.z),
        new T.Vector3(fgInlet.x, 0.042, fgInlet.z),
      ]);
      hoseG.add(new T.Mesh(new T.TubeGeometry(c1, 22, 0.0085, 8, false), hoseMat));
      hoseG.add(new T.Mesh(new T.TubeGeometry(c2, 18, 0.0085, 8, false), hoseMat));
    }

    // 精确读取倾斜砖柱上主龙头嘴口坐标（root 局部空间），确保水柱 100% 从嘴口垂直落下！
    pillarG.updateMatrix(); brickShaftG.updateMatrix(); faucetG.updateMatrix();
    const spoutToRoot = new T.Matrix4().multiplyMatrices(pillarG.matrix, brickShaftG.matrix).multiply(faucetG.matrix);
    const mainSpoutPos = new T.Vector3(0, -0.056, 0.218).applyMatrix4(spoutToRoot);

    // 精确读取喷枪黄铜莲蓬头嘴口坐标与喷射方向
    let nozzlePos = new T.Vector3(0.115, 0.555, -0.015);
    let nozzleDir = new T.Vector3(-0.32, 0.18, 0.92).normalize();
    if (typeof _gunRef !== 'undefined' && _gunRef) {
      _gunRef.updateMatrix();
      nozzlePos = new T.Vector3(0, 0.080, 0.116).applyMatrix4(_gunRef.matrix);
      const nozzleBack = new T.Vector3(0, 0.078, 0.080).applyMatrix4(_gunRef.matrix);
      nozzleDir = nozzlePos.clone().sub(nozzleBack).normalize();
    }

    // 6. HKProps.Water v1.1（椭圆石钵静水 + 矩阵对齐主龙头水柱 + 喷枪莲蓬头扇形水雾）
    const dirtyK = tier === 0 ? 0.04 : tier === 1 ? 0.16 : tier === 2 ? 0.54 : 0.86;
    const panWaterMat = W.createSurfaceMaterial('basin', { shape: 1, width: 0.44, depth: 0.36, dirty: dirtyK, opacity: 0.85 });
    const panWater = new T.Mesh(new T.PlaneGeometry(0.44, 0.36, 8, 8), panWaterMat);
    panWater.rotation.x = -Math.PI * 0.5;
    panWater.position.set(-0.04, 0.130, 0.105);
    if (tier >= 3) panWater.visible = false; // 铁律 2：石钵已破口，彻底排空禁悬空水面
    waterG.add(panWater);

    // 规范 01 §2.2：水柱顶端吃进嘴口内腔 4mm，底端精准止于液面/钵底下 2mm（严禁戳穿透明水面露出水下平切管口！）
    const streamTargetY = tier >= 3 ? 0.072 : 0.128;
    const vTopY = mainSpoutPos.y + 0.004;
    const vPts = [
      new T.Vector3(mainSpoutPos.x, vTopY, mainSpoutPos.z),
      new T.Vector3(mainSpoutPos.x, (vTopY + streamTargetY) * 0.5, mainSpoutPos.z + 0.002),
      new T.Vector3(mainSpoutPos.x, streamTargetY, mainSpoutPos.z + 0.004),
    ];
    const streamMat = W.createFlowMaterial({ speed: 8.2, dirty: dirtyK });
    streamMat.side = T.FrontSide;
    const vTubSegs = 28, vRadSegs = 10;
    const vStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(vPts), vTubSegs, tier >= 3 ? 0.0046 : 0.0066, vRadSegs, false), streamMat);
    waterG.add(vStream);

    // 辅助快接龙头独立物理水柱（T3 软管脱落时点击副龙头可独立开关残压细流落至石板！）
    auxTap.updateMatrix();
    const auxToRoot = new T.Matrix4().multiplyMatrices(pillarG.matrix, brickShaftG.matrix).multiply(auxTap.matrix);
    const auxOutWorld = new T.Vector3(0.066, -0.036, 0).applyMatrix4(auxToRoot);
    const auxPts = [
      new T.Vector3(auxOutWorld.x, auxOutWorld.y + 0.004, auxOutWorld.z),
      new T.Vector3(auxOutWorld.x, (auxOutWorld.y + 0.030) * 0.5, auxOutWorld.z),
      new T.Vector3(auxOutWorld.x, 0.028, auxOutWorld.z),
    ];
    const auxTubSegs = 20, auxRadSegs = 8;
    const auxStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(auxPts), auxTubSegs, 0.0042, auxRadSegs, false), streamMat);
    waterG.add(auxStream);
    // 规范 2.6 铁律：主龙头落点（T3 干石钵底）与副龙头落点（T3 干石板面）全部配备动态湿润水洼 + 水花环 + 飞溅水珠！
    const mainImpact = createImpactSplashSystem(waterG, mainSpoutPos.x, tier >= 3 ? 0.074 : 0.130, mainSpoutPos.z + 0.004, {
      dirty: dirtyK, puddleRadius: tier >= 3 ? 0.155 : 0.12, needPuddle: tier >= 3, beadCount: 12, seed: seed + 51,
      biasDir: tier >= 3 ? [-0.45, 0.88] : [0, 0], rn,
    });
    const auxImpact = createImpactSplashSystem(waterG, auxOutWorld.x, 0.0305, auxOutWorld.z, {
      dirty: dirtyK, puddleRadius: 0.125, needPuddle: true, beadCount: 10, seed: seed + 67, rn,
    });
    const mainDripper = createResidualDripper(waterG, () => new T.Vector3(mainSpoutPos.x, mainSpoutPos.y, mainSpoutPos.z), () => (tier >= 3 ? 0.076 : 0.130), {
      dirty: dirtyK,
      onHit: (hx, hz) => {
        if (tier >= 3) mainImpact.pulseWet(0.10);
        else panWaterMat.userData.spawnRipple(hx + 0.04, hz - 0.105, 0.50);
      },
    });

    // 规范 01 §2.3：严格对齐莲蓬头中心对称 7 孔微孔阵列（1 中心 + 6 均布外环 r=9.5mm，对称锥角发散！）
    const JET_OFFSETS = [{ ox: 0, oy: 0, sx: 0, sy: 0 }];
    for (let ji = 0; ji < 6; ji++) {
      const ja = (ji / 6) * Math.PI * 2;
      JET_OFFSETS.push({
        ox: Math.cos(ja) * 0.0095,
        oy: Math.sin(ja) * 0.0095,
        sx: Math.cos(ja) * 0.135,
        sy: Math.sin(ja) * 0.115,
      });
    }
    const gunJets = tier < 3 ? JET_OFFSETS.map((cfg) => {
      const obj = createDynamicHose(waterG, streamMat, 18, 6, 0.0024, false);
      initPhysicalStream(obj.mesh, obj.segs, obj.radSegs, false);
      return { obj, cfg };
    }) : [];
    // 手持水枪禁用地面跟随积水贴片（needPuddle: false），仅保留落点水花飞溅与泡沫雾粒
    const gunImpact = tier < 3 ? createImpactSplashSystem(waterG, 0.65, 0.002, 0.45, {
      dirty: dirtyK, puddleRadius: 0.21, needPuddle: false, beadCount: 14, seed: seed + 83, rn,
    }) : null;
    const gunDripper = tier < 3 ? createResidualDripper(waterG, () => nozzlePos.clone(), () => 0.004, {
      dirty: dirtyK,
      onHit: () => { if (gunImpact) gunImpact.pulseWet(0.08); },
    }) : null;

    const sprayMat = HKP.makeToonMat({ color: 0xeafaff, transparent: true, opacity: 0.72 });
    const sprayDrops = Array.from({ length: 32 }, (_, i) => {
      const m = new T.Mesh(new T.SphereGeometry(0.0034, 5, 5), sprayMat);
      m.position.y = 0.55; m.visible = false; waterG.add(m);
      return {
        mesh: m,
        phase: i / 32,
        spreadX: (rn() - 0.5) * 0.28,
        spreadY: (rn() - 0.5) * 0.16,
        speed: 0.85 + rn() * 0.28,
      };
    });

    const state = {
      tapOn: tier <= 1, sprayOn: false, auxOn: false, ripTimer: 0,
      gunHeld: false, playerHeld: false, dangling: false, gunLerp: 0,
      gunTargetPos: _holsterPos.clone(),
      gunTargetRot: _holsterRot.clone(),
      gunDripQueue: 0, gunDripActive: false, gunDripTimer: 0,
      gunDripPos: new T.Vector3(), gunDripVy: 0,
      wasGunStreaming: false,
    };
    initPhysicalStream(vStream, vTubSegs, vRadSegs, state.tapOn);
    initPhysicalStream(auxStream, auxTubSegs, auxRadSegs, false);

    function computeAimRotation(pos) {
      const dx = pos.x - _hoseExit.x;
      const dz = pos.z - _hoseExit.z;
      const yaw = (dx * dx + dz * dz) > 0.002 ? Math.atan2(dx, dz) : 0.42;
      return new T.Euler(0.18, yaw, 0.0);
    }

    // 规范 04 第 3.2 条：母体全路径 3D 障碍物迭代推离求解器（水钵椭圆壁 + 砖柱 OBB + 板石顶面 + 地面，零穿模！）
    function pushOutHoseObstacles(pt) {
      const rSafe = 0.022;
      // 1) 石水钵椭圆外壁障碍（中心 -0.04, 0.105；外半轴 rx=0.285, rz=0.262；上沿 y=0.205）
      const panRx = 0.285 + rSafe, panRz = 0.262 + rSafe;
      const dxp = pt.x - (-0.04), dzp = pt.z - 0.105;
      const ell = (dxp * dxp) / (panRx * panRx) + (dzp * dzp) / (panRz * panRz);
      if (ell < 1.0 && pt.y < 0.220) {
        const inv = 1.0 / Math.max(0.001, Math.sqrt(ell));
        pt.x = -0.04 + dxp * inv;
        pt.z = 0.105 + dzp * inv;
      }
      // 2) 红砖立柱 + 底座柱墩 OBB 障碍（x ∈ [-0.175, 0.095], z ∈ [-0.355, -0.095]）
      const bxMin = -0.175 - rSafe, bxMax = 0.095 + rSafe;
      const bzMin = -0.355 - rSafe, bzMax = -0.095 + rSafe;
      if (pt.x > bxMin && pt.x < bxMax && pt.z > bzMin && pt.z < bzMax && pt.y < 0.90) {
        const dRight = bxMax - pt.x, dFront = bzMax - pt.z;
        if (dRight < dFront) pt.x = bxMax; else pt.z = bzMax;
      }
      // 3) 底座板石顶面 (y=0.030) 与地面 (y=0.000) 防穿约束
      const onPad = (pt.x >= -0.37 && pt.x <= 0.45 && pt.z >= -0.39 && pt.z <= 0.39);
      const minFloorY = (onPad ? 0.030 : 0.000) + 0.013;
      if (pt.y < minFloorY) pt.y = minFloorY;
    }

    function updateDynamicHoseGeometry() {
      if (!_gunRef || !_dynHose) return;
      _gunRef.updateMatrix();
      const gunInlet = new T.Vector3(0, -0.004, -0.001).applyMatrix4(_gunRef.matrix);
      const gunEntry = new T.Vector3(0, -0.068, -0.012).applyMatrix4(_gunRef.matrix);
      const gunDownDir = gunEntry.clone().sub(gunInlet).normalize();
      // 规范 04 第 3.1 条：严禁缩放静态卷盘！首点向静态卷盘管内回缩吃进 14mm，次点严格沿出线切线平滑顺出（零破口、零 V 折！）
      const p0 = _hoseExit.clone().addScaledVector(_hoseExitTan, -0.014);
      const p1 = _hoseExit.clone().addScaledVector(_hoseExitTan, 0.048);

      if (state.gunLerp < 0.03) {
        _dynHose.updateCurve([
          p0,
          p1,
          new T.Vector3(0.174, 0.415, -0.135),
          gunEntry,
          gunInlet,
        ]);
      } else {
        const dist = _hoseExit.distanceTo(gunEntry);
        const sag = Math.min(0.22, Math.max(0.022, (_maxHoseReach - dist) * 0.075)) * state.gunLerp;
        // 喷枪下方平滑过渡控制点（沿手柄轴向下方延伸并柔和弯向出线点，彻底消灭 180° 尖锐 V 形死折！）
        const toExit = p1.clone().sub(gunEntry);
        toExit.y = 0;
        if (toExit.lengthSq() > 0.0001) toExit.normalize();
        const gunElbow = gunEntry.clone()
          .addScaledVector(gunDownDir, 0.065)
          .addScaledVector(toExit, 0.068);
        gunElbow.y = Math.max(0.065, gunElbow.y);

        const nodes = [p0, p1];
        const midN = 10;
        for (let k = 1; k <= midN; k++) {
          const u = k / (midN + 1);
          const pt = new T.Vector3().lerpVectors(p1, gunElbow, u);
          pt.y -= sag * 4.0 * u * (1.0 - u);
          pt.x += Math.sin(u * Math.PI) * 0.035;
          nodes.push(pt);
        }
        nodes.push(gunElbow, gunEntry.clone(), gunInlet.clone());
        for (let iter = 0; iter < 4; iter++) {
          for (let i = 2; i < nodes.length - 2; i++) pushOutHoseObstacles(nodes[i]);
          for (let i = 2; i < nodes.length - 2; i++) {
            nodes[i].x = nodes[i].x * 0.65 + (nodes[i - 1].x + nodes[i + 1].x) * 0.175;
            nodes[i].y = nodes[i].y * 0.65 + (nodes[i - 1].y + nodes[i + 1].y) * 0.175;
            nodes[i].z = nodes[i].z * 0.65 + (nodes[i - 1].z + nodes[i + 1].z) * 0.175;
            pushOutHoseObstacles(nodes[i]);
          }
        }
        _dynHose.updateCurve(nodes);
      }
    }
    updateDynamicHoseGeometry();

    function pickupGun(customPos) {
      if (tier >= 3 || !_gunRef) return;
      state.gunHeld = true;
      state.gunTargetPos.copy(customPos || _defaultHeldPos);
      state.gunTargetRot.copy(computeAimRotation(state.gunTargetPos));
    }
    function putBackGun() {
      if (tier >= 3 || !_gunRef) return;
      state.gunHeld = false;
      state.sprayOn = false;
      state.auxOn = false;
      state.gunTargetPos.copy(_holsterPos);
      state.gunTargetRot.copy(_holsterRot);
    }
    function moveGunTo(localPos) {
      if (tier >= 3 || !_gunRef) return;
      if (!state.gunHeld) state.gunHeld = true;
      const v = new T.Vector3(localPos.x, Math.max(0.18, localPos.y), localPos.z);
      const off = v.clone().sub(_hoseExit);
      if (off.length() > _maxHoseReach) {
        off.setLength(_maxHoseReach);
        v.copy(_hoseExit).add(off);
        v.y = Math.max(0.18, v.y);
      }
      state.gunTargetPos.copy(v);
      state.gunTargetRot.copy(computeAimRotation(v));
      _gunRef.position.copy(v);
      _gunRef.rotation.copy(state.gunTargetRot);
      state.gunLerp = 1.0;
      updateDynamicHoseGeometry();
    }

    if (tier < 3 && _gunRef) {
      // 保留 Mode A 轨道拖拽接口兼容
      root.userData.tetheredInteractables = [{
        id: 'sp_gun',
        label: '浇花喷枪（按住拖拽移动瞄准）',
        mesh: _gunRef,
        maxReach: _maxHoseReach,
        anchor: _hoseExit.clone(),
        isHeld: () => state.gunHeld,
        pickup: pickupGun,
        putBack: putBackGun,
        moveTo: moveGunTo,
        setSpray: (on) => { if (on && !state.gunHeld) pickupGun(); state.sprayOn = !!on; state.auxOn = !!on; },
        getPos: () => _gunRef.position.clone(),
      }];

      // 统一 Mode B Type D 有限长连线手持协议（与 rotaryPhone / phoneBooth 完全同构，支持 [E] 拿起/挂回、[U] 扣扳机喷水、[G] 松手落垫、超距自动脱手！）
      const _spTmpLocal = new T.Vector3();
      const _spRootQuat = new T.Quaternion();
      const _spRootEuler = new T.Euler(0, 0, 0, 'YXZ');
      root.userData.handsetTether = {
        kind: 'hose',
        label: '浇花软管喷枪',
        useAction: '按压喷水/停水',
        hangUpLabel: '挂回立水栓挂钩',
        dangleLabel: '松手落回水栓旁',
        pickupToast: '🚿 已拿起浇花软管喷枪！（绿软管实时连着卷盘，按 U 扣扳机喷水 · 按 E 挂回 · 走远拉紧自动脱手）',
        hangUpToast: '✅ 已将浇花软管喷枪挂回立水栓挂钩',
        dangleToast: '🚿 喷枪已松手落回板石旁，绿色软管仍连着卷盘',
        overstretchToast: `⚠️ 浇花软管已拉到尽头（${_maxHoseReach.toFixed(2)}m），喷枪脱手落回板石旁！`,
        maxCordLength: _maxHoseReach,
        getMode() {
          return state.playerHeld ? 'playerHeld' : (state.dangling ? 'dangling' : 'cradled');
        },
        getAnchorWorldPos(out = new T.Vector3()) {
          root.updateMatrixWorld(true);
          return out.copy(_hoseExit).applyMatrix4(root.matrixWorld);
        },
        updatePlayerHandWorld(worldPos, handYaw = 0, handPitch = 0) {
          root.updateMatrixWorld(true);
          _spTmpLocal.copy(worldPos);
          root.worldToLocal(_spTmpLocal);
          _spTmpLocal.y = Math.max(0.14, _spTmpLocal.y);
          const off = _spTmpLocal.clone().sub(_hoseExit);
          if (off.length() > _maxHoseReach) {
            off.setLength(_maxHoseReach);
            _spTmpLocal.copy(_hoseExit).add(off);
            _spTmpLocal.y = Math.max(0.14, _spTmpLocal.y);
          }
          root.getWorldQuaternion(_spRootQuat);
          _spRootEuler.setFromQuaternion(_spRootQuat, 'YXZ');
          const localYaw = (handYaw + Math.PI) - _spRootEuler.y;
          const localPitch = Math.max(-0.85, Math.min(0.85, -(handPitch || 0)));
          state.playerHeld = true;
          state.dangling = false;
          state.gunHeld = true;
          state.gunLerp = 1.0;
          state.gunTargetPos.copy(_spTmpLocal);
          state.gunTargetRot.set(localPitch, localYaw, 0.0, 'YXZ');
          _gunRef.position.copy(_spTmpLocal);
          _gunRef.rotation.set(localPitch, localYaw, 0.0, 'YXZ');
          _gunRef.userData.__hkSkipCollide = true;
          updateDynamicHoseGeometry();
        },
        onUse() {
          state.sprayOn = !state.sprayOn;
          state.auxOn = state.sprayOn;
          return state.sprayOn
            ? '🚿 扣动喷枪扳机！7 孔莲蓬头扇形水雾喷射中'
            : '⏹ 已松开喷枪扳机，停止喷水';
        },
        detachToDangle() {
          state.playerHeld = false;
          state.dangling = true;
          state.gunHeld = true;
          state.sprayOn = false;
          state.auxOn = false;
          state.gunLerp = 1.0;
          state.gunTargetPos.copy(_danglePos);
          state.gunTargetRot.copy(_dangleRot);
          _gunRef.position.copy(_danglePos);
          _gunRef.rotation.copy(_dangleRot);
          _gunRef.userData.__hkSkipCollide = false;
          updateDynamicHoseGeometry();
        },
        hangUp() {
          state.playerHeld = false;
          state.dangling = false;
          _gunRef.userData.__hkSkipCollide = false;
          putBackGun();
          state.gunLerp = 0.0;
          _gunRef.position.copy(_holsterPos);
          _gunRef.rotation.copy(_holsterRot);
          updateDynamicHoseGeometry();
        },
      };
    }

    HKP.attachElectronicFX(root, {
      id: 'gardenStandpipe',
      label: '双龙头立水栓 / 软管喷枪',
      quickButtons: tier < 3 ? [
        { label: '🚰 开/关主龙头', tag: 'sp_faucet' },
        { label: '✋ 拿起/放回水枪', tag: 'sp_pickup' },
        { label: '🚿 按压喷水', tag: 'sp_hose' },
      ] : [
        { label: '🚰 开/关主龙头', tag: 'sp_faucet' },
        { label: '🔧 副快接龙头', tag: 'sp_aux' },
      ],
      initialState: state.tapOn ? 'on' : 'idle',
      initialStatus: state.tapOn ? '主龙头放水中 · 可拿起水枪拖拽移动喷水' : '已关闭 · 可点击拿起水枪',
      onTrigger(api, hitCtx) {
        const tag = hitCtx && hitCtx.tag;
        if (tag === 'sp_pickup' && tier < 3) {
          if (state.gunHeld) { putBackGun(); api.audioHint = 'holster_tool'; }
          else { pickupGun(); api.audioHint = 'pickup_tool'; }
        } else if (tag === 'sp_aux') {
          if (tier < 3) {
            if (!state.gunHeld) pickupGun();
            state.sprayOn = !state.sprayOn; state.auxOn = state.sprayOn; api.audioHint = state.sprayOn ? 'spray_mist' : 'valve_close';
          } else {
            state.auxOn = !state.auxOn; api.audioHint = state.auxOn ? 'pipe_sputter' : 'valve_close';
          }
        } else if (tag === 'sp_hose' && tier < 3) {
          if (!state.gunHeld) pickupGun();
          state.sprayOn = !state.sprayOn; state.auxOn = state.sprayOn;
          api.audioHint = state.sprayOn ? 'spray_mist' : 'valve_close';
        } else if (tag === 'sp_faucet') {
          state.tapOn = !state.tapOn; api.audioHint = state.tapOn ? 'water_flow' : 'valve_close';
        } else {
          // 规范 04 §1.2：禁止循环轮流触发！未命中具体交互部位时不误触无关开关
          api.audioHint = 'none';
        }
        api.statusText = tier < 3
          ? `主龙头[${state.tapOn ? '开' : '关'}] · 水枪[${state.gunHeld ? (state.sprayOn ? '手持喷水中·可拖拽' : '已拿起·可拖拽') : '挂钩归位'}]`
          : `主龙头[${state.tapOn ? '开' : '关'}] · 副阀[${state.auxOn ? '开' : '关'}]`;
      },
      onReset() {
        state.tapOn = tier <= 1; state.sprayOn = false; state.auxOn = false;
        if (gunImpact) gunImpact.reset();
        putBackGun();
      },
      onUpdate(dt) {
        const d = Math.min(dt || 0.016, 0.04);
        // 1) 主龙头与 T3 副快接龙头物理渐进水柱 + 停水三阶段残余滴落
        const vSt = updatePhysicalTubeStream(vStream, state.tapOn, d, 3.0, 3.5);
        if (state.wasMainStreaming && !vSt.active) mainDripper.trigger(4);
        if (state.tapOn) mainDripper.cancel();
        state.wasMainStreaming = vSt.active;
        mainDripper.update(d);
        const auxSt = updatePhysicalTubeStream(auxStream, state.auxOn && tier >= 3, d, 3.0, 3.4);
        mainImpact.update(vSt.hitting, d);
        auxImpact.update(auxSt.hitting, d);
        spHandle.rotation.y += ((state.tapOn ? 1.4 : 0) - spHandle.rotation.y) * Math.min(1, d * 10);
        auxHandle.rotation.y += ((state.auxOn ? 1.2 : 0) - auxHandle.rotation.y) * Math.min(1, d * 10);

        // 2) T0-T2 喷枪平滑拿起/放回 + 扳机动画 + 动态软管实时更新
        if (tier < 3 && _gunRef) {
          if (!state.playerHeld) {
            const targetLerp = state.gunHeld ? 1.0 : 0.0;
            state.gunLerp += (targetLerp - state.gunLerp) * Math.min(1, d * 8.5);
            _gunRef.position.lerp(state.gunTargetPos, Math.min(1, d * 10));
            _gunRef.rotation.x += (state.gunTargetRot.x - _gunRef.rotation.x) * Math.min(1, d * 10);
            _gunRef.rotation.y += (state.gunTargetRot.y - _gunRef.rotation.y) * Math.min(1, d * 10);
            _gunRef.rotation.z += (state.gunTargetRot.z - _gunRef.rotation.z) * Math.min(1, d * 10);
          }
          if (_gunRef.userData.trigger) {
            const tRot = state.sprayOn ? -0.34 : 0.0;
            _gunRef.userData.trigger.rotation.x += (tRot - _gunRef.userData.trigger.rotation.x) * Math.min(1, d * 16);
          }
          updateDynamicHoseGeometry();

          // 实时读取喷枪莲蓬头端面精确中心与法向（绝不硬编码偏心偏移！）
          _gunRef.updateMatrix();
          nozzlePos.copy(_gunRef.userData.nozzleCenter).applyMatrix4(_gunRef.matrix);
          const nBack = _gunRef.userData.nozzleBack.clone().applyMatrix4(_gunRef.matrix);
          nozzleDir.copy(nozzlePos).sub(nBack).normalize();

          // 实时求解 5 股莲蓬头锥形发散抛物线水束 + 动态中心落点有机湿润积水
          const v0 = 1.08, g = 4.6;
          const nRight = new T.Vector3().crossVectors(nozzleDir, new T.Vector3(0, 1, 0)).normalize();
          if (nRight.lengthSq() < 0.01) nRight.set(1, 0, 0);
          const nUp = new T.Vector3().crossVectors(nRight, nozzleDir).normalize();
          let centerHit = new T.Vector3(nozzlePos.x, 0.002, nozzlePos.z);
          let anyJetActive = false, anyJetHitting = false;
          const wantSpray = state.sprayOn && state.gunLerp > 0.55;
          for (let ji = 0; ji < gunJets.length; ji++) {
            const { obj, cfg } = gunJets[ji];
            const jStart = nozzlePos.clone().addScaledVector(nRight, cfg.ox).addScaledVector(nUp, cfg.oy);
            const jDir = nozzleDir.clone().addScaledVector(nRight, cfg.sx).addScaledVector(nUp, cfg.sy).normalize();
            const arcPts = [];
            let jHit = new T.Vector3(jStart.x, 0.002, jStart.z);
            for (let i = 0; i <= 10; i++) {
              const t = i * 0.058;
              const px = jStart.x + jDir.x * v0 * t;
              const py = jStart.y + jDir.y * v0 * t - 0.5 * g * t * t;
              const pz = jStart.z + jDir.z * v0 * t;
              const onPadHit = (px >= -0.37 && px <= 0.45 && pz >= -0.39 && pz <= 0.39);
              const floorY = onPadHit ? 0.0315 : 0.002;
              if (py <= floorY) {
                const frac = i > 0 ? Math.max(0, (arcPts[i - 1].y - floorY) / Math.max(0.001, arcPts[i - 1].y - py)) : 1;
                jHit.set(
                  i > 0 ? arcPts[i - 1].x + (px - arcPts[i - 1].x) * frac : px,
                  floorY,
                  i > 0 ? arcPts[i - 1].z + (pz - arcPts[i - 1].z) * frac : pz
                );
                arcPts.push(jHit.clone());
                break;
              }
              arcPts.push(new T.Vector3(px, py, pz));
              jHit.set(px, Math.max(0.002, py), pz);
            }
            while (arcPts.length < 4) arcPts.push(jHit.clone());
            obj.updateCurve(arcPts);
            const jSt = updatePhysicalTubeStream(obj.mesh, wantSpray, d, 3.2 + ji * 0.12, 3.8);
            if (jSt.active) anyJetActive = true;
            if (jSt.hitting) anyJetHitting = true;
            if (ji === 0) centerHit.copy(jHit);
          }
          if (state.wasGunStreaming && !anyJetActive && gunDripper) gunDripper.trigger(3);
          if (wantSpray && gunDripper) gunDripper.cancel();
          state.wasGunStreaming = anyJetActive;
          if (gunDripper) gunDripper.update(d);
          if (gunImpact) {
            if (anyJetHitting) {
              gunImpact.group.position.set(centerHit.x, centerHit.y, centerHit.z);
            }
            gunImpact.update(anyJetHitting, d);
          }
        }

        state.ripTimer += d;
        if (state.ripTimer > 0.25) {
          state.ripTimer = 0;
          if (vSt.hitting && tier < 3) panWaterMat.userData.spawnRipple(mainSpoutPos.x + 0.04, mainSpoutPos.z - 0.105, 0.80);
        }
        for (const sd of sprayDrops) {
          if (!state.sprayOn || tier >= 3 || state.gunLerp < 0.55) { sd.mesh.visible = false; continue; }
          sd.mesh.visible = true; sd.phase = (sd.phase + d * 2.4) % 1.0;
          const u = sd.phase;
          sd.mesh.position.set(
            nozzlePos.x + (nozzleDir.x * sd.speed + sd.spreadX) * u,
            nozzlePos.y + (nozzleDir.y * sd.speed + sd.spreadY) * u - 1.15 * u * u,
            nozzlePos.z + (nozzleDir.z * sd.speed) * u
          );
          if (sd.mesh.position.y < 0.006) sd.mesh.visible = false;
          sd.mesh.scale.setScalar(0.60 + u * 0.50);
        }
      },
    });

    const shaftMidRoot = new T.Vector3(0, 0.385, 0).applyMatrix4(new T.Matrix4().multiplyMatrices(pillarG.matrix, brickShaftG.matrix));
    const faucetA = new T.Vector3(0, 0.0, 0.0).applyMatrix4(spoutToRoot);
    const faucetB = new T.Vector3(0, -0.02, 0.22).applyMatrix4(spoutToRoot);
    const cols = [
      { id: 'sp3_pad', kind: 'solid', shape: 'obb', box: [-0.36, 0.44, 0, 0.030, -0.38, 0.38] },
      { id: 'sp3_plinth', kind: 'solid', shape: 'obb', box: [-0.15, 0.07, 0.030, 0.098, -0.33, -0.11] },
      { id: 'sp3_pillar', kind: 'solid', shape: 'obb', center: [shaftMidRoot.x, shaftMidRoot.y, shaftMidRoot.z], size: [0.19, 0.77, 0.19], rotZ: tier >= 3 ? -0.072 : 0 },
      ...HKP.colliderHollowCylinder('sp3_pan', -0.04, 0.105, 0.252, 0.278, 0.030, 0.192, { segs: 10, wallT: 0.042 }),
      HKP.colliderCapsule('sp3_faucet', [faucetA.x, faucetA.y, faucetA.z], [faucetB.x, faucetB.y, faucetB.z], 0.026),
    ];
    if (tier < 3) {
      // 严丝合缝贴合 4 圈椭圆形盘绕软管（x∈[0.067,0.163], y∈[0.348,0.640], z∈[-0.327,-0.113]），告别巨型偏心圆柱！
      cols.push({ id: 'sp3_hose', kind: 'solid', shape: 'obb', box: [0.067, 0.163, 0.348, 0.640, -0.327, -0.113] });
      if (_gunRef) {
        cols.push({ id: 'sp3_spray_gun', kind: 'solid', shape: 'obb', box: [-0.022, 0.022, -0.014, 0.102, -0.010, 0.116], node: _gunRef });
      }
    } else if (_fallenGunRef) {
      cols.push({ id: 'sp3_spray_gun', kind: 'solid', shape: 'obb', box: [-0.022, 0.022, -0.014, 0.102, -0.010, 0.116], node: _fallenGunRef });
    }
    HKP.bindColliders(root, cols);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // The hose group rebuilds curve geometry every frame and the water group owns the
    // impact/splash/drip FX -> keep both whole groups out of the flatten pass. Static
    // brickwork / pan / pad can then batch, while handles + gun + tether stay guarded.
    hoseG.userData.noBatch = true;
    waterG.userData.noBatch = true;
    {
      const _spDyn = [faucetG, auxTap, spHandle, auxHandle, _gunRef, _fallenGunRef, hoseG, waterG];
      if (_dynHose) _spDyn.push(_dynHose);
      if (_gunRef && _gunRef.userData && _gunRef.userData.trigger) _spDyn.push(_gunRef.userData.trigger);
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _spDyn;
    }
    return HKP.finalizeProp(root, {
      pad: padG, pillar: pillarG, pan: panG, faucet: faucetG, hose: hoseG, water: waterG,
    }, 'water_facilities/gardenStandpipe', seed, weathering);
  }

  // ==========================================================================
  // 03. rainwaterBarrelSet (v3 Hero) — 昭和烧杉木屋檐天沟雨水收集桶站
  // ==========================================================================
  function buildRainwaterBarrelSet(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const tier = HKP.getWearTier(weathering);
    const root = HKP.createPropRoot(parent, opts, `屋檐雨水收集站_T${tier}`, 'water_facilities/rainwaterBarrelSet');

    const eaveWallG = new T.Group(); eaveWallG.name = 'eaveWall'; root.add(eaveWallG);
    const standG = new T.Group(); standG.name = 'stand'; root.add(standG);
    const barrelG = new T.Group(); barrelG.name = 'barrel'; root.add(barrelG);
    const downspoutG = new T.Group(); downspoutG.name = 'downspout'; root.add(downspoutG);
    const tapG = new T.Group(); tapG.name = 'tap'; root.add(tapG);
    const bucketG = new T.Group(); bucketG.name = 'bucket'; root.add(bucketG);
    const waterG = new T.Group(); waterG.name = 'water'; root.add(waterG);

    // 材质集：烧杉下见板 + 建筑木柱 + 波纹铁皮 + 红砖墩 + 杉木桶板
    const sidingMat = makeCanvasMat(`wf_rb4_siding_t${tier}`, 256, 256, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#544538' : '#6c5643';
      g.fillRect(0, 0, w, h);
      const lrn = makeRng(seed * 11 + 3);
      for (let i = 0; i < 42; i++) {
        g.strokeStyle = 'rgba(26,16,8,0.22)';
        g.beginPath();
        const yy = lrn() * h;
        g.moveTo(0, yy); g.lineTo(w, yy + (lrn() - 0.5) * 6); g.stroke();
      }
    });
    const timberPostMat = HKP.makeWeatheredMat(tier >= 2 ? 0x45372b : 0x574333, { seed: seed + 2, weathering, style: 'wood' });
    const concreteMat = HKP.makeWeatheredMat(tier >= 2 ? 0x86847a : 0xa3a197, { seed: seed + 3, weathering, style: 'stone' });
    const brickMat = makeCanvasMat(`wf_rb4_brick_t${tier}`, 256, 256, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#8f877b' : '#aba396'; g.fillRect(0, 0, w, h);
      const lrn = makeRng(seed * 19 + 5);
      const cols = tier >= 3 ? ['#7f3c2a', '#6e3324', '#8b4531', '#643226'] : ['#9f503a', '#8e4431', '#aa5942', '#954935'];
      for (let r = 0; r < 6; r++) {
        const ox = (r % 2) * 32;
        for (let c = -1; c <= 4; c++) {
          g.fillStyle = cols[Math.floor(lrn() * cols.length)];
          g.fillRect(c * 64 + ox + 3, r * 42 + 3, 58, 36);
        }
      }
      if (tier >= 2) {
        const grd = g.createLinearGradient(0, h * 0.65, 0, h);
        grd.addColorStop(0, 'rgba(34,48,26,0)');
        grd.addColorStop(1, 'rgba(34,48,26,0.52)');
        g.fillStyle = grd; g.fillRect(0, h * 0.65, w, h * 0.35);
      }
    });
    const barrelWoodMat = makeCanvasMat(`wf_rb4_stave_t${tier}`, 512, 256, (g, w, h) => {
      const lrn = makeRng(seed * 37 + 1);
      const staveW = 24;
      for (let x = 0; x < w; x += staveW) {
        const shade = (lrn() - 0.5) * 20;
        const r = Math.min(255, Math.max(0, (tier >= 3 ? 96 : tier >= 2 ? 114 : 158) + shade));
        const gr = Math.min(255, Math.max(0, (tier >= 3 ? 72 : tier >= 2 ? 86 : 114) + shade * 0.8));
        const b = Math.min(255, Math.max(0, (tier >= 3 ? 48 : tier >= 2 ? 58 : 74) + shade * 0.6));
        g.fillStyle = `rgb(${r|0},${gr|0},${b|0})`;
        g.fillRect(x, 0, staveW, h);
        g.fillStyle = 'rgba(28,16,8,0.62)';
        g.fillRect(x, 0, 2.5, h);
      }
      if (tier >= 1) {
        const grd = g.createLinearGradient(0, h * 0.56, 0, h);
        grd.addColorStop(0, 'rgba(42,64,30,0)');
        grd.addColorStop(1, tier >= 2 ? 'rgba(36,54,26,0.62)' : 'rgba(52,74,38,0.26)');
        g.fillStyle = grd; g.fillRect(0, h * 0.56, w, h * 0.44);
      }
    }, { doubleSide: true });
    const splinterMat = makeFractureAggMat(seed + 77, '#644a32');
    const tinRoofMat = makeCanvasMat(`wf_rb4_tin_t${tier}`, 256, 256, (g, w, h) => {
      g.fillStyle = tier >= 2 ? '#57483b' : '#406053';
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        g.fillStyle = 'rgba(255,255,255,0.12)'; g.fillRect(x, 0, 5, h);
        g.fillStyle = 'rgba(0,0,0,0.22)'; g.fillRect(x + 8, 0, 4, h);
      }
      if (tier >= 2) {
        const grd = g.createLinearGradient(0, h * 0.35, 0, h);
        grd.addColorStop(0, 'rgba(130,68,36,0)');
        grd.addColorStop(1, 'rgba(128,58,28,0.58)');
        g.fillStyle = grd; g.fillRect(0, h * 0.35, w, h * 0.65);
      }
    });
    const pipeMat = HKP.makeWeatheredMat(tier >= 2 ? 0x6b4b38 : 0x5b6870, { seed: seed + 4, weathering, style: 'metal', doubleSide: true });
    const brassMat = HKP.makeWeatheredMat(tier >= 3 ? 0x734d2e : 0xdcb34e, { seed: seed + 6, weathering, style: 'metal' });
    const redValveMat = HKP.makeWeatheredMat(0xc83e32, { seed: seed + 15, weathering, style: 'metal' });
    const meshScreenMat = makeCanvasMat(`wf_rb4_mesh_t${tier}`, 128, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      g.strokeStyle = tier >= 2 ? 'rgba(65,58,48,0.85)' : 'rgba(72,82,88,0.80)';
      g.lineWidth = 2;
      for (let i = 0; i < w; i += 8) {
        g.beginPath(); g.moveTo(i, 0); g.lineTo(i, h); g.stroke();
        g.beginPath(); g.moveTo(0, i); g.lineTo(w, i); g.stroke();
      }
    }, { transparent: true, doubleSide: true });
    const glassMat = HKP.makeToonMat({ color: 0xd6eff8, transparent: true, opacity: 0.38 });
    const gaugeWaterMat = HKP.makeToonMat({ color: tier >= 2 ? 0x6b8468 : 0x55b4d6, transparent: true, opacity: 0.72 });

    // 辅助函数：真厚壁 U 型半圆天沟（ExtrudeGeometry，壁厚 8mm，绝对告别隐形细线！）
    function makeThickGutterSegment(length) {
      const sh = new T.Shape();
      const rOut = 0.044, rIn = 0.036;
      const n = 14;
      // 外弧从右顶 (rOut, 0.008) 逆时针经底 (0, -rOut) 到左顶 (-rOut, 0.008)
      sh.moveTo(rOut, 0.010);
      for (let i = 0; i <= n; i++) {
        const a = -Math.PI * (i / n);
        sh.lineTo(Math.cos(a) * rOut, Math.sin(a) * rOut);
      }
      sh.lineTo(-rOut, 0.010);
      sh.lineTo(-rIn, 0.010);
      for (let i = n; i >= 0; i--) {
        const a = -Math.PI * (i / n);
        sh.lineTo(Math.cos(a) * rIn, Math.sin(a) * rIn);
      }
      sh.lineTo(rIn, 0.010);
      sh.closePath();
      const geo = new T.ExtrudeGeometry(sh, { depth: length, bevelEnabled: false, curveSegments: 12 });
      geo.rotateY(Math.PI * 0.5); // 沿 +X 拉伸 [0, length]
      const m = new T.Mesh(geo, pipeMat);
      m.castShadow = true; m.receiveShadow = true;
      addOutline(m, 42);
      return m;
    }

    // 1. 真 3D 日式木构屋檐背墙（混凝土基础 + 立柱 + 3D 下见板 + 4 根垂木 + 斜波纹铁皮檐 + 厚壁 U 型实体天沟）
    makeRoundedSlab(eaveWallG, concreteMat, -0.18, 0, -0.34, 1.02, 0.14, 0.13, 0.014, 0.005);
    makeBox(eaveWallG, timberPostMat, -0.65, 0.80, -0.34, 0.078, 1.42, 0.095, true, true);
    makeBox(eaveWallG, timberPostMat,  0.29, 0.80, -0.34, 0.078, 1.42, 0.095, true, true);
    makeBox(eaveWallG, timberPostMat, -0.18, 1.48, -0.34, 1.04, 0.075, 0.098, true, true);
    const mossySidingMat = HKP.makeWeatheredMat(tier >= 2 ? 0x3f4a34 : 0x54523d, { seed: seed + 19, weathering, style: 'wood' });
    for (let i = 0; i < 10; i++) {
      const pMat = (tier >= 2 && i < 2) ? mossySidingMat : sidingMat;
      const plank = makeBox(eaveWallG, pMat, -0.18, 0.21 + i * 0.128, -0.335, 0.88, 0.135, 0.024, true, false);
      plank.rotation.x = -0.065;
    }
    for (const rx of [-0.58, -0.31, -0.04, 0.22]) {
      const rafter = makeBox(eaveWallG, timberPostMat, rx, 1.50, -0.18, 0.044, 0.048, 0.42, true, true);
      rafter.rotation.x = 0.24;
    }
    // 波纹铁皮屋檐（T3 右前角锈断缺口 + 卷边折板，一眼可见结构损毁！）
    if (tier < 3) {
      const eaveRoof = makeBox(eaveWallG, tinRoofMat, -0.18, 1.54, -0.17, 1.08, 0.028, 0.46, true, true);
      eaveRoof.rotation.x = 0.24;
    } else {
      const eaveMain = makeBox(eaveWallG, tinRoofMat, -0.28, 1.54, -0.17, 0.88, 0.028, 0.46, true, true);
      eaveMain.rotation.x = 0.24;
      const eaveBackR = makeBox(eaveWallG, tinRoofMat, 0.25, 1.568, -0.285, 0.20, 0.026, 0.23, true, true);
      eaveBackR.rotation.x = 0.24;
      // 右前锈弯下垂铁皮残片
      const eaveBent = makeBox(eaveWallG, tinRoofMat, 0.24, 1.495, -0.055, 0.18, 0.020, 0.19, true, true);
      eaveBent.rotation.set(0.54, 0.08, -0.22);
    }

    // 真厚壁 U 型天沟（z = +0.068, y = 1.455 正前承接屋檐水，4 道实体托架铆接垂木前端！）
    const gutterY = 1.455, gutterZ = 0.068;
    const gutterG = new T.Group();
    gutterG.position.set(0, gutterY, gutterZ);
    if (tier < 3) {
      const gMain = makeThickGutterSegment(1.08);
      gMain.position.set(-0.72, 0, 0);
      gutterG.add(gMain);
      for (const ex of [-0.72, 0.36]) {
        makeBox(gutterG, pipeMat, ex, -0.017, 0, 0.008, 0.054, 0.088, true, false);
      }
      for (const gx of [-0.58, -0.31, -0.04, 0.22]) {
        makeBox(gutterG, pipeMat, gx, -0.046, -0.036, 0.018, 0.012, 0.095, true, false);
        makeBox(gutterG, pipeMat, gx, -0.012, -0.044, 0.018, 0.058, 0.012, true, false);
      }
    } else {
      // T3 剪影级毁坏：左侧主天沟保持固定在垂木上承接集水斗；右侧 0.44m 断节绕 x=-0.06 挂钩铰链折断下垂 28°！
      const gLeft = makeThickGutterSegment(0.68);
      gLeft.position.set(-0.72, 0, 0);
      gutterG.add(gLeft);
      makeBox(gutterG, pipeMat, -0.72, -0.017, 0, 0.008, 0.054, 0.088, true, false);
      for (const gx of [-0.58, -0.31, -0.04]) {
        makeBox(gutterG, pipeMat, gx, -0.046, -0.036, 0.018, 0.012, 0.095, true, false);
        makeBox(gutterG, pipeMat, gx, -0.012, -0.044, 0.018, 0.058, 0.012, true, false);
      }
      const gBrokenPivot = new T.Group();
      gBrokenPivot.position.set(-0.04, 0, 0);
      gBrokenPivot.rotation.set(0.06, 0.04, -0.46); // 绕第 3 挂钩铰链向下折断 26.4°
      const gRight = makeThickGutterSegment(0.42);
      gBrokenPivot.add(gRight);
      makeBox(gBrokenPivot, pipeMat, 0.42, -0.017, 0, 0.008, 0.054, 0.088, true, false);
      gutterG.add(gBrokenPivot);
    }
    // 实体集水斗（严密焊接咬合在天沟底面 x = -0.52, z = 0.068，绝不孤立悬空！）
    makeCyl(gutterG, pipeMat, [-0.52, -0.105, 0], [-0.52, -0.036, 0], 0.044, 0.026, 14);
    eaveWallG.userData.interactTag = 'rb_overflow';
    eaveWallG.add(gutterG);

    // 2. 红砖双墩防潮基座（y = 0..0.28；T3 右前墩沉降微倾 3.2° + 崩缺碎砖块！）
    makeRoundedSlab(standG, brickMat, -0.24, 0, -0.10, 0.48, 0.28, 0.13, 0.012, 0.004);
    const frontPier = makeRoundedSlab(standG, brickMat, -0.24, 0, 0.14, tier >= 3 ? 0.42 : 0.48, 0.28, 0.13, 0.012, 0.004);
    if (tier >= 3) {
      frontPier.position.x = -0.27; // 右端崩掉一截砖块
      // 崩落的红砖残块落在墩前地面 y=0
      makeBox(standG, brickMat, 0.02, 0.028, 0.21, 0.095, 0.056, 0.062, true, true).rotation.y = 0.42;
      makeBox(standG, brickMat, -0.04, 0.024, 0.27, 0.072, 0.048, 0.052, true, true).rotation.y = -0.55;
    }

    // 3. 曲线真中空杉木大水桶（T3 桶口 3 块桶板参差折断 + 中道铁箍崩断翘开 + 整桶微倾！）
    const bx = -0.24, bz = 0.02, bY = 0.28;
    const barrelTiltG = new T.Group();
    barrelTiltG.position.set(bx, bY, bz);
    if (tier >= 3) barrelTiltG.rotation.z = -0.042;
    barrelG.add(barrelTiltG);

    if (tier < 3) {
      const bPts = [
        new T.Vector2(0.001, 0.00), new T.Vector2(0.215, 0.00),
        new T.Vector2(0.248, 0.22), new T.Vector2(0.256, 0.42),
        new T.Vector2(0.245, 0.64), new T.Vector2(0.228, 0.78),
        new T.Vector2(0.204, 0.78), new T.Vector2(0.220, 0.64),
        new T.Vector2(0.230, 0.42), new T.Vector2(0.220, 0.22),
        new T.Vector2(0.192, 0.028), new T.Vector2(0.001, 0.028),
      ];
      const barrelMesh = new T.Mesh(new T.LatheGeometry(bPts, 28), barrelWoodMat);
      barrelMesh.castShadow = true; barrelMesh.receiveShadow = true;
      addOutline(barrelMesh, 42);
      barrelTiltG.add(barrelMesh);
    } else {
      // T3 真 3D 锯齿断板木桶：桶口前右侧参差折断缺口，直观暴露桶内朽木壁！
      const barrelBroken = buildFracturedBasinShell({
        rOutFn: (t) => 0.215 + Math.sin(t * Math.PI) * 0.041 + t * 0.013,
        rInFn:  (t) => 0.192 + Math.sin(t * Math.PI) * 0.038 + t * 0.012,
        yBot: 0.00, yFloor: 0.028, yTop: 0.78,
        segs: 48, breakCenterPhi: 0.65, breakHalfSpan: 0.56, minLipY: 0.54,
        outerMat: barrelWoodMat, fractureMat: splinterMat, seed: seed + 61, outlineAngle: 42,
      });
      barrelTiltG.add(barrelBroken);
    }

    // 3 道铁箍（T3 顶箍与中箍严格按桶壁 V 形断口 phi∈[0.09, 1.21] 同步崩断，绝不悬空横跨缺口！）
    for (const [hy, hr, idx] of [[0.11, 0.242, 0], [0.40, 0.258, 1], [0.68, 0.240, 2]]) {
      if (tier >= 3 && idx === 2) {
        // 顶箍沿木桶 V 形缺口两侧断开，绝不在空缺处拉线悬空
        const topOpen = new T.Mesh(new T.TorusGeometry(hr + 0.002, 0.0085, 8, 26, Math.PI * 1.60), pipeMat);
        topOpen.rotation.set(Math.PI * 0.5, 0.0, 1.26);
        topOpen.position.set(0, hy - 0.02, 0);
        topOpen.castShadow = true;
        barrelTiltG.add(topOpen);
      } else if (tier >= 3 && idx === 1) {
        // 中箍前右崩断松脱微翘
        const openHoop = new T.Mesh(new T.TorusGeometry(hr + 0.004, 0.009, 8, 24, Math.PI * 1.62), pipeMat);
        openHoop.rotation.set(Math.PI * 0.5, 0.0, 1.24);
        openHoop.position.set(0, hy - 0.02, 0);
        openHoop.castShadow = true;
        barrelTiltG.add(openHoop);
        const splay = makeBox(barrelTiltG, pipeMat, 0.22, hy - 0.03, 0.14, 0.075, 0.014, 0.008, true, false);
        splay.rotation.set(0.14, -0.52, -0.28);
      } else {
        const hoop = new T.Mesh(new T.TorusGeometry(hr, 0.0085, 8, 28), pipeMat);
        hoop.rotation.x = Math.PI * 0.5;
        hoop.position.set(0, hy, 0);
        hoop.castShadow = true;
        barrelTiltG.add(hoop);
      }
    }

    // 半开合木盖 + 细纱滤网（T3 彻底分离平躺左侧空地 y=0.008，绝不穿墙基/砖墩/断管！）
    const lidG = new T.Group();
    const backHalf = new T.Mesh(new T.CylinderGeometry(0.218, 0.218, 0.016, 24, 1, false, Math.PI * 0.5, Math.PI), barrelWoodMat);
    backHalf.castShadow = true; backHalf.receiveShadow = true;
    lidG.add(backHalf);
    const frontMesh = new T.Mesh(new T.CircleGeometry(0.204, 24, Math.PI, Math.PI), meshScreenMat);
    frontMesh.rotation.x = -Math.PI * 0.5; frontMesh.position.y = 0.004;
    lidG.add(frontMesh);
    makeBox(lidG, brassMat, -0.09, 0.011, 0, 0.026, 0.007, 0.032, false, false);
    makeBox(lidG, brassMat,  0.09, 0.011, 0, 0.026, 0.007, 0.032, false, false);

    if (tier < 2) { lidG.position.set(0, 0.782, 0); barrelTiltG.add(lidG); }
    else if (tier === 2) { lidG.position.set(0.042, 0.784, -0.022); lidG.rotation.set(0.0, 0.24, -0.03); barrelTiltG.add(lidG); }
    else { lidG.position.set(-0.74, 0.008, 0.18); lidG.rotation.set(0.0, 0.85, 0.0); barrelG.add(lidG); }

    // 桶前外置透明玻璃液位管（挂载于 barrelTiltG 随桶同步微倾！）
    const gLocX = -0.02, gLocZ = 0.308;
    const gBot = 0.16, gTop = 0.63;
    makeCyl(barrelTiltG, brassMat, [gLocX, gBot, 0.232], [gLocX, gBot, gLocZ], 0.010, 0.010, 10);
    makeCyl(barrelTiltG, brassMat, [gLocX, gTop, 0.232], [gLocX, gTop, gLocZ], 0.010, 0.010, 10);
    makeCyl(barrelTiltG, brassMat, [gLocX, gBot - 0.014, gLocZ], [gLocX, gBot + 0.016, gLocZ], 0.016, 0.016, 6);
    makeCyl(barrelTiltG, brassMat, [gLocX, gTop - 0.016, gLocZ], [gLocX, gTop + 0.014, gLocZ], 0.016, 0.016, 6);
    makeCyl(barrelTiltG, glassMat, [gLocX, gBot + 0.014, gLocZ], [gLocX, gTop - 0.014, gLocZ], 0.013, 0.013, 12, false);
    const gaugeWaterCol = new T.Mesh(new T.CylinderGeometry(0.0085, 0.0085, 1.0, 10), gaugeWaterMat);
    gaugeWaterCol.scale.y = 0.15;
    gaugeWaterCol.position.set(gLocX, gBot + 0.09, gLocZ);
    barrelTiltG.add(gaugeWaterCol);
    const gaugeFloat = new T.Mesh(new T.SphereGeometry(0.0092, 10, 8), redValveMat);
    gaugeFloat.position.set(gLocX, gBot + 0.17, gLocZ);
    barrelTiltG.add(gaugeFloat);

    // 4. 严密无缝 S 弯落水管 + 抱箍 + 左侧溢流管（T3 溢流管中段折断不碰木盖，掉落断管独立平躺前方空地 y=0.025！）
    for (const cy of [1.22, 1.14]) {
      const collar = new T.Mesh(new T.TorusGeometry(0.030, 0.0055, 8, 16), pipeMat);
      collar.rotation.x = Math.PI * 0.5;
      collar.position.set(-0.52, cy, -0.22);
      downspoutG.add(collar);
      makeBox(downspoutG, pipeMat, -0.52, cy, -0.28, 0.020, 0.018, 0.095, false, false);
    }
    // 集水斗下口承插套环（严密包覆漏斗底部 y=1.350 与垂直落水管起始段，零错位台阶！）
    makeCyl(downspoutG, pipeMat, [-0.52, 1.338, gutterZ], [-0.52, 1.364, gutterZ], 0.029, 0.029, 14);
    if (tier < 3) {
      // 落水管自漏斗内腔垂直顺出至 y=1.320 后再柔和折向墙面抱箍，末端抬升至 y=1.112 正对细纱滤网中央！
      const dsCurve = new T.CatmullRomCurve3([
        new T.Vector3(-0.52, 1.385, gutterZ),
        new T.Vector3(-0.52, 1.322, gutterZ),
        new T.Vector3(-0.52, 1.282, 0.005),
        new T.Vector3(-0.52, 1.248, -0.125),
        new T.Vector3(-0.52, 1.220, -0.22),
        new T.Vector3(-0.52, 1.160, -0.22),
        new T.Vector3(-0.41, 1.160, -0.05),
        new T.Vector3(-0.26, 1.148, 0.11),
        new T.Vector3(-0.26, 1.112, 0.11),
      ]);
      const dsMesh = new T.Mesh(new T.TubeGeometry(dsCurve, 44, 0.025, 12, false), pipeMat);
      dsMesh.castShadow = true;
      downspoutG.add(dsMesh);
      makeCyl(downspoutG, pipeMat, [-0.26, 1.112, 0.11], [-0.26, 1.140, 0.11], 0.032, 0.034, 14);
    } else {
      const dsUpper = new T.CatmullRomCurve3([
        new T.Vector3(-0.52, 1.385, gutterZ),
        new T.Vector3(-0.52, 1.322, gutterZ),
        new T.Vector3(-0.52, 1.282, 0.005),
        new T.Vector3(-0.52, 1.248, -0.125),
        new T.Vector3(-0.52, 1.220, -0.22),
        new T.Vector3(-0.52, 1.120, -0.22),
        new T.Vector3(-0.50, 1.050, -0.17),
      ]);
      const dsUpM = new T.Mesh(new T.TubeGeometry(dsUpper, 24, 0.025, 12, false), pipeMat);
      dsUpM.castShadow = true;
      downspoutG.add(dsUpM);
      // 掉落断管平躺前方空地 (x=-0.42..-0.14, z=0.44..0.48, y=0.025 => minY=0.000 严密贴地，距木盖与砖墩净空 >12cm！)
      makeCyl(downspoutG, pipeMat, [-0.42, 0.025, 0.44], [-0.14, 0.025, 0.48], 0.025, 0.025, 14);
    }
    // 左侧溢流管（带桶壁黄铜法兰；T3 在中段折断垂于 y=0.44，绝不扎进地上木盖！）
    makeCyl(barrelTiltG, brassMat, [-0.246, 0.70, 0.02], [-0.215, 0.70, 0.02], 0.018, 0.018, 10);
    const ovCurve = tier < 3
      ? new T.CatmullRomCurve3([
          new T.Vector3(-0.242, 0.70, 0.02),
          new T.Vector3(-0.315, 0.67, 0.02),
          new T.Vector3(-0.325, 0.28, 0.04),
          new T.Vector3(-0.325, -0.22, 0.06),
        ])
      : new T.CatmullRomCurve3([
          new T.Vector3(-0.242, 0.70, 0.02),
          new T.Vector3(-0.315, 0.66, 0.02),
          new T.Vector3(-0.330, 0.40, 0.04),
          new T.Vector3(-0.305, 0.22, 0.06),
        ]);
    const ovMesh = new T.Mesh(new T.TubeGeometry(ovCurve, 20, 0.012, 8, false), pipeMat);
    ovMesh.castShadow = true;
    barrelTiltG.add(ovMesh);

    // 5. 完整机械黄铜放水球阀（法兰 + 六角阀体 + 90°平滑弯头 + 实体垂直阀杆/压紧螺母 + 套筒红扳手，零悬空零错位！）
    tapG.position.set(bx + 0.244, bY + 0.16, bz); // world: (0.004, 0.44, 0.02)
    tapG.userData.interactTag = 'rb_tap';
    // 桶壁法兰 + 六角锁母
    makeCyl(tapG, brassMat, [-0.016, 0, 0], [0.016, 0, 0], 0.025, 0.027, 12);
    makeCyl(tapG, brassMat, [0.014, 0, 0], [0.036, 0, 0], 0.021, 0.021, 6);
    // 水平阀体 + 中段球阀鼓肚
    makeCyl(tapG, brassMat, [0.032, 0, 0], [0.146, 0, 0], 0.0135, 0.0145, 12);
    makeCyl(tapG, brassMat, [0.068, 0, 0], [0.112, 0, 0], 0.019, 0.019, 8);
    // 一体成型 90° 圆弧弯头 + 出口防溅嘴
    const tapElbow = new T.CatmullRomCurve3([
      new T.Vector3(0.140, 0, 0),
      new T.Vector3(0.168, -0.004, 0),
      new T.Vector3(0.180, -0.018, 0),
      new T.Vector3(0.182, -0.046, 0),
    ]);
    const tapElbowM = new T.Mesh(new T.TubeGeometry(tapElbow, 14, 0.0125, 10, false), brassMat);
    tapElbowM.castShadow = true;
    tapG.add(tapElbowM);
    makeCyl(tapG, brassMat, [0.182, -0.042, 0], [0.182, -0.054, 0], 0.0145, 0.013, 12);
    // 垂直黄铜阀杆 + 填料压紧六角螺母（彻底消灭悬空把手！）
    makeCyl(tapG, brassMat, [0.090, 0.014, 0], [0.090, 0.026, 0], 0.012, 0.013, 6);
    makeCyl(tapG, brassMat, [0.090, 0.024, 0], [0.090, 0.038, 0], 0.0065, 0.007, 10);
    const tapHandle = new T.Group();
    tapHandle.position.set(0.090, 0.038, 0);
    // 扳手套筒轴帽实打实套在阀杆顶上
    makeCyl(tapHandle, redValveMat, [0, -0.008, 0], [0, 0.006, 0], 0.011, 0.011, 10);
    makeBox(tapHandle, redValveMat, 0.034, 0.001, 0, 0.072, 0.009, 0.015, true, false);
    tapG.add(tapHandle);
    const tapOutX = 0.004 + 0.182; // 0.186
    const tapOutY = 0.44 - 0.050;  // 0.390

    // 6. 整组复用 utilityBins:hollowBucket（按锥桶双点稳态倾角 θ=atan2(0.168-0.125, 0.285)=0.150rad 压实地面！）
    const bSlot = new T.Group(); bSlot.name = 'reused_hollowBucket';
    let bRes = null;
    if (typeof HKP.buildUtilityBins === 'function') {
      bRes = HKP.buildUtilityBins(bSlot, { variant: 'hollowBucket', seed: seed + 17, weathering });
      if (bRes && bRes.root) bRes.root.position.set(0, 0, 0);
    }
    bucketG.add(bSlot);
    if (tier < 3) {
      bSlot.position.set(tapOutX, 0, bz); bSlot.rotation.y = Math.PI * 0.5;
    } else {
      const restTilt = Math.atan2(0.168 - 0.125, 0.285); // 0.150 rad，令锥桶侧壁母线全段水平压地
      bSlot.position.set(0.46, 0.20, 0.16);
      bSlot.rotation.set(0.0, 0.35, -Math.PI * 0.5 + restTilt);
      bSlot.updateMatrixWorld(true);
      // 仅按桶身承载网格计算 minY，彻底排除细提手干扰，归零至 y = 0.000
      const bodyBox = new T.Box3();
      const targetBody = (bRes && bRes.parts && bRes.parts.body) ? bRes.parts.body : bSlot;
      bodyBox.setFromObject(targetBody);
      if (isFinite(bodyBox.min.y)) bSlot.position.y -= (bodyBox.min.y - 0.003);
      bSlot.updateMatrixWorld(true);
    }

    // 7. HKProps.Water v1.1（严禁初始化负 Y 几何！水柱起点吃进阀嘴内腔 4mm，带自然重力弧线与水花飞溅！）
    const dirtyK = tier === 0 ? 0.05 : tier === 1 ? 0.18 : tier === 2 ? 0.50 : 0.86;
    const barrelWaterMat = W.createSurfaceMaterial('basin', { shape: 1, width: 0.40, depth: 0.40, dirty: dirtyK, opacity: 0.90 });
    const barrelWater = new T.Mesh(new T.CircleGeometry(0.198, 28), barrelWaterMat);
    barrelWater.rotation.x = -Math.PI * 0.5; barrelWater.position.set(0, 0.32, 0);
    barrelTiltG.add(barrelWater);

    const bktWaterMat = W.createSurfaceMaterial('basin', { shape: 1, width: 0.24, depth: 0.24, dirty: dirtyK, opacity: 0.88 });
    const bktWater = new T.Mesh(new T.CircleGeometry(0.118, 24), bktWaterMat);
    bktWater.rotation.x = -Math.PI * 0.5; bktWater.position.set(tapOutX, 0.17, bz);
    bktWater.visible = tier < 3;
    waterG.add(bktWater);

    const flowMat = W.createFlowMaterial({ speed: 7.8, dirty: dirtyK });
    // 单位高度 [0 -> -1] 自然重力抛物线收束水柱，锚点在阀嘴内腔 (tapOutX, tapOutY + 0.004, bz)，初始缩放严格保持 minY >= 0.008！
    const tapStreamPts = [
      new T.Vector3(0, 0.0, 0),
      new T.Vector3(0.004, -0.32, 0),
      new T.Vector3(0.007, -0.68, 0),
      new T.Vector3(0.009, -1.00, 0),
    ];
    const tapTubSegs = 28, tapRadSegs = 10;
    const tapStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(tapStreamPts), tapTubSegs, 0.0062, tapRadSegs, false), flowMat);
    tapStream.position.set(tapOutX, tapOutY + 0.004, bz);
    tapStream.scale.set(1, 0.36, 1); // 初始 minY = 0.394 - 0.36 = +0.034 > 0，彻底消灭 -0.23 浮空陷阱！
    waterG.add(tapStream);

    // 规范 2.6 铁律：放水阀落点配备完整动态湿润水洼 + 双圈三渲二白色水花环 + 8 颗清晰可见飞溅水珠！
    const tapImpact = createImpactSplashSystem(waterG, tapOutX + 0.008, tier >= 3 ? 0.002 : 0.17, bz, {
      dirty: dirtyK, puddleRadius: 0.23, needPuddle: tier >= 3, beadCount: 12, seed: seed + 91, rn: Math.random, initialWet: tier >= 3 ? 0.45 : 0.0,
    });
    const tapDripper = createResidualDripper(waterG, () => new T.Vector3(tapOutX + 0.006, 0.348, bz), () => (tier >= 3 ? 0.004 : bktWater.position.y), {
      dirty: dirtyK,
      onHit: () => { tapImpact.pulseWet(0.12); },
    });

    // 落水管雨水流：单位高度 [0 -> -1] 多段 TubeGeometry，支持物理渐进落水与断流
    const rainPts = [new T.Vector3(0, 0, 0), new T.Vector3(0, -0.5, 0), new T.Vector3(0, -1.0, 0)];
    const rainTubSegs = 24, rainRadSegs = 10;
    const rainStream = new T.Mesh(new T.TubeGeometry(new T.CatmullRomCurve3(rainPts), rainTubSegs, 0.012, rainRadSegs, false), flowMat);
    rainStream.position.set(-0.26, 1.116, 0.11);
    rainStream.scale.set(1, 0.28, 1); // 初始 minY = 0.836 > 0
    waterG.add(rainStream);

    const puddleMat = W.createSurfaceMaterial('film', { shape: 1, width: 0.66, depth: 0.56, dirty: Math.max(dirtyK, 0.35), opacity: 0.78 });
    const puddleMesh = new T.Mesh(new T.PlaneGeometry(0.66, 0.56, 6, 6), puddleMat);
    puddleMesh.rotation.x = -Math.PI * 0.5;
    puddleMesh.position.set(tier >= 3 ? tapOutX + 0.008 : -0.56, 0.005, tier >= 3 ? bz : 0.08);
    puddleMesh.visible = tier >= 3;
    waterG.add(puddleMesh);

    const state = { tapOn: tier <= 1, overflowSim: false, fill: tier >= 3 ? 0.35 : 0.92, bktFill: 0.58, ripTimer: 0 };
    initPhysicalStream(tapStream, tapTubSegs, tapRadSegs, state.tapOn);
    initPhysicalStream(rainStream, rainTubSegs, rainRadSegs, false);

    HKP.attachElectronicFX(root, {
      id: 'rainwaterBarrelSet',
      label: '屋檐雨水收集站放水阀 / 溢流联动',
      quickButtons: [
        { label: '🚰 开放水阀', tag: 'rb_tap' },
        { label: '🌧 模拟满水溢流', tag: 'rb_overflow' },
        { label: '↺ 排空重置', tag: 'rb_drain' },
      ],
      initialState: state.tapOn ? 'on' : 'idle',
      initialStatus: `蓄水 ${Math.round(state.fill * 100)}% · 放水阀[${state.tapOn ? '开' : '关'}]`,
      onTrigger(api, hitCtx) {
        const tag = hitCtx && hitCtx.tag;
        if (tag === 'rb_overflow') { state.overflowSim = !state.overflowSim; if (state.overflowSim) state.fill = 0.98; api.audioHint = 'water_flow'; }
        else if (tag === 'rb_drain') { state.overflowSim = false; state.tapOn = false; state.fill = 0.25; state.bktFill = 0.18; api.audioHint = 'valve_close'; }
        else if (tag === 'rb_tap') { state.tapOn = !state.tapOn; api.audioHint = state.tapOn ? 'water_flow' : 'valve_close'; }
        api.statusText = `蓄水 ${Math.round(state.fill * 100)}% · 放水阀[${state.tapOn ? '开' : '关'}]`;
      },
      onReset() { state.tapOn = tier <= 1; state.overflowSim = false; state.fill = tier >= 3 ? 0.35 : 0.82; state.bktFill = 0.52; },
      onUpdate(dt) {
        const d = Math.min(dt || 0.016, 0.04);
        const raining = (W.uniforms.uRainK.value || 0) > 0.2 || state.overflowSim;
        if (raining && tier < 3) state.fill = Math.min(1.0, state.fill + d * 0.08);
        if (state.tapOn && state.fill > 0.16) {
          state.fill = Math.max(0.16, state.fill - d * 0.032);
          if (tier < 3) state.bktFill = Math.min(0.92, state.bktFill + d * 0.08);
        }
        barrelWater.position.y = 0.06 + state.fill * (tier >= 3 ? 0.44 : 0.64);
        const gH = Math.max(0.02, state.fill * (gTop - gBot - 0.04));
        gaugeWaterCol.scale.y = gH;
        gaugeWaterCol.position.y = gBot + 0.014 + gH * 0.5;
        gaugeFloat.position.y = gBot + 0.016 + gH;
        bktWater.position.y = 0.05 + state.bktFill * 0.20;
        bktWater.visible = tier < 3 && state.bktFill > 0.05;
        const isFlowing = state.tapOn && state.fill > 0.17;
        const tapSt = updatePhysicalTubeStream(tapStream, isFlowing, d, 3.0, 3.5);
        const tapTopY = tapOutY + 0.004;
        const tapBotY = tier < 3 ? Math.max(0.03, bktWater.position.y - 0.012) : 0.002;
        if (tapSt.active) {
          const th = Math.max(0.02, tapTopY - tapBotY);
          tapStream.position.y = tapTopY;
          tapStream.scale.set(1.0, th, 1.0);
        }
        if (state.wasTapActive && !tapSt.active) tapDripper.trigger(4);
        if (state.tapOn) tapDripper.cancel();
        state.wasTapActive = tapSt.active;
        tapDripper.update(d);
        tapImpact.update(tapSt.hitting, d, tier < 3 ? bktWater.position.y : 0.002);
        const rainSt = updatePhysicalTubeStream(rainStream, raining && tier < 3, d, 2.8, 3.2);
        if (rainSt.active) {
          const rTopY = 1.116;
          const rBotY = bY + barrelWater.position.y - 0.015;
          const rh = Math.max(0.02, rTopY - rBotY);
          rainStream.position.set(-0.26, rTopY, 0.11);
          rainStream.scale.set(1.0, rh, 1.0);
        }
        puddleMesh.visible = (state.fill >= 0.96 && raining && tier < 3) || tier >= 3;
        tapHandle.rotation.y += ((state.tapOn ? Math.PI * 0.5 : 0) - tapHandle.rotation.y) * Math.min(1, d * 10);
        state.ripTimer += d;
        if (state.ripTimer > 0.26) {
          state.ripTimer = 0;
          if (rainSt.hitting) barrelWaterMat.userData.spawnRipple(-0.02, 0.09, 0.82);
          if (tapSt.hitting && tier < 3) bktWaterMat.userData.spawnRipple(0, 0, 0.85);
        }
      },
    });

    const cols = [
      HKP.colliderFromNode(eaveWallG, { id: 'rb3_wall', kind: 'solid', pad: 0.002 }),
      { id: 'rb3_stand', kind: 'solid', shape: 'obb', box: [-0.48, 0.00, 0, 0.28, -0.17, 0.21] },
      ...HKP.colliderHollowCylinder('rb3_barrel', bx, bz, 0.25, 0.256, 0.28, 1.06, { segs: 10, wallT: 0.028 }),
      HKP.colliderCapsule('rb3_tap', [0.00, 0.44, bz], [tapOutX, 0.41, bz], 0.026),
      HKP.colliderCylinder('rb3_gauge', [gLocX, gBot - 0.016, gLocZ], [gLocX, gTop + 0.016, gLocZ], 0.016, { node: barrelTiltG }),
      HKP.colliderCapsule('rb3_downspout', [-0.52, 1.385, gutterZ], [-0.52, 1.20, -0.22], 0.030),
    ];
    if (tier < 3) cols.push(HKP.colliderCylinder('rb3_bucket', [tapOutX, 0, bz], [tapOutX, 0.28, bz], 0.16));
    else {
      bSlot.updateMatrix();
      const pBot = new T.Vector3(0, 0.01, 0).applyMatrix4(bSlot.matrix);
      const pRim = new T.Vector3(0, 0.27, 0).applyMatrix4(bSlot.matrix);
      cols.push(HKP.colliderCylinder('rb3_bucket_t3', [pBot.x, pBot.y, pBot.z], [pRim.x, pRim.y, pRim.z], 0.155));
      cols.push(HKP.colliderCapsule('rb3_broken_pipe_t3', [-0.42, 0.025, 0.44], [-0.14, 0.025, 0.48], 0.026));
      cols.push(HKP.colliderCylinder('rb3_lid_t3', [0, -0.008, 0], [0, 0.016, 0], 0.220, { node: lidG }));
    }
    HKP.bindColliders(root, cols);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Water streams / splash / drip FX all live under waterG. The reused hollow bucket
    // keeps its own authored parts/collider metadata. Dynamic nodes: tilted barrel and
    // its level gauge contents, the tap handle and the water group itself.
    waterG.userData.noBatch = true;
    bSlot.userData.noBatch = true;
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [barrelTiltG, gaugeWaterCol, gaugeFloat, barrelWater, tapHandle, waterG];
    return HKP.finalizeProp(root, {
      eaveWall: eaveWallG, stand: standG, barrel: barrelG, downspout: downspoutG, tap: tapG, bucket: bucketG, water: waterG,
    }, 'water_facilities/rainwaterBarrelSet', seed, weathering);
  }

  // =========================================================================
  // 7. 溶洞荧光鱼（bioFish · v1.0 资产库 SSOT：半透明蓝青幽灵鱼 / 暖金尾斑锦鲤 + 铰接摆尾 + 昼夜微光）
  // =========================================================================
  function buildBioFish(parent, opts = {}) {
    const seed = opts.seed != null ? opts.seed : 540;
    const weathering = HKP.quantizeWeathering(opts.weathering != null ? opts.weathering : 0.20);
    const variant = opts.variant === 'goldenKoi' ? 'goldenKoi' : 'caveGhost';
    const sc = opts.scale != null ? Number(opts.scale) : 1.0;
    const root = HKP.createPropRoot(parent, opts, `prop_bioFish_${variant}`, 'water_facilities/bioFish');
    root.userData.dynamic = true;
    root.userData.noBatch = true;
    root.userData.noMerge = true;

    const bodyG = group(root, 0, 0, 0, 'body');
    const finsG = group(root, 0, 0, 0, 'fins');
    const tailG = group(root, -0.105 * sc, 0, 0, 'tail');
    const glowG = group(root, 0, 0, 0, 'glow');

    const isKoi = variant === 'goldenKoi';
    // 白天自然半透明青银溪鱼色（不再荧光过曝）；夜晚转为清透青翠自发光
    const bodyDayCol = new T.Color(isKoi ? 0xc39a5c : 0x8fb6bc);
    const bodyNightCol = new T.Color(isKoi ? 0xffd27e : 0x7ef7e6);
    const stripeDayCol = new T.Color(isKoi ? 0xb9783c : 0x6f9299);
    const stripeNightCol = new T.Color(isKoi ? 0xffc06a : 0xc9fff7);
    const finDayCol = new T.Color(isKoi ? 0xd8b476 : 0x7fa7ad);
    const finCol = isKoi ? 0xffe8a8 : 0x98fff2;
    const haloHex = isKoi ? 0xffc45e : 0x52fff0;
    const haloCol = new T.Color(haloHex);
    const smoothstep = (a, b, x) => {
      const t = Math.max(0, Math.min(1, (x - a) / (b - a || 1e-6)));
      return t * t * (3 - 2 * t);
    };

    const bodyMat = new T.MeshStandardMaterial({
      color: bodyDayCol.clone(),
      roughness: 0.44,
      metalness: 0.04,
      transparent: !isKoi,
      opacity: isKoi ? 0.96 : 0.88,
      emissive: new T.Color(isKoi ? 0xffc25e : 0x52f5e4),
      emissiveIntensity: 0.0,
    });
    const stripeMat = new T.MeshStandardMaterial({
      color: stripeDayCol.clone(),
      roughness: 0.50,
      metalness: 0.0,
      emissive: new T.Color(isKoi ? 0xffb04a : 0x8cfff2),
      emissiveIntensity: 0.0,
    });
    const finMat = new T.MeshStandardMaterial({
      color: finDayCol.clone(),
      roughness: 0.48,
      metalness: 0.0,
      transparent: true,
      opacity: isKoi ? 0.90 : 0.78,
      side: T.DoubleSide,
      depthWrite: false,
      emissive: new T.Color(haloHex),
      emissiveIntensity: 0.0,
    });
    const eyeMat = new T.MeshBasicMaterial({ color: 0x0d1b24 });

    // 1) 流线型鱼身（Lathe 旋转体沿 +X 朝向游动）
    const lathePts = [
      new T.Vector2(0.001, -0.115 * sc),
      new T.Vector2(0.015 * sc, -0.085 * sc),
      new T.Vector2(0.032 * sc, -0.025 * sc),
      new T.Vector2(0.042 * sc,  0.032 * sc),
      new T.Vector2(0.034 * sc,  0.075 * sc),
      new T.Vector2(0.018 * sc,  0.105 * sc),
      new T.Vector2(0.001,  0.120 * sc),
    ];
    const bodyGeo = new T.LatheGeometry(lathePts, 10);
    bodyGeo.rotateZ(-Math.PI / 2);
    bodyGeo.scale(1.0, 1.08, 0.72);
    const bodyMesh = new T.Mesh(bodyGeo, bodyMat);
    bodyG.add(bodyMesh);

    // 背部发光纵纹斑带
    const stripeGeo = new T.BoxGeometry(0.11 * sc, 0.012 * sc, 0.016 * sc);
    const stripeMesh = new T.Mesh(stripeGeo, stripeMat);
    stripeMesh.position.set(0.005 * sc, 0.034 * sc, 0);
    bodyG.add(stripeMesh);

    // 双眼
    const eyeGeo = new T.SphereGeometry(0.0065 * sc, 6, 5);
    for (const ez of [-1, 1]) {
      const em = new T.Mesh(eyeGeo, eyeMat);
      em.position.set(0.078 * sc, 0.011 * sc, ez * 0.020 * sc);
      bodyG.add(em);
    }

    // 2) 背鳍 + 左右胸鳍（薄片流体几何）
    const dorsalShape = new T.Shape();
    dorsalShape.moveTo(-0.045 * sc, 0);
    dorsalShape.lineTo(0.035 * sc, 0);
    dorsalShape.lineTo(-0.022 * sc, 0.044 * sc);
    dorsalShape.closePath();
    const dorsalMesh = new T.Mesh(new T.ShapeGeometry(dorsalShape), finMat);
    dorsalMesh.position.set(-0.005 * sc, 0.036 * sc, 0);
    finsG.add(dorsalMesh);

    const pecShape = new T.Shape();
    pecShape.moveTo(0, 0);
    pecShape.lineTo(-0.048 * sc, -0.018 * sc);
    pecShape.lineTo(-0.022 * sc, -0.034 * sc);
    pecShape.closePath();
    const pecGeo = new T.ShapeGeometry(pecShape);
    for (const pz of [-1, 1]) {
      const pm = new T.Mesh(pecGeo, finMat);
      pm.position.set(0.026 * sc, -0.010 * sc, pz * 0.026 * sc);
      pm.rotation.x = pz * 0.65;
      pm.rotation.y = pz * 0.28;
      finsG.add(pm);
    }

    // 3) 铰接分叉尾鳍（挂在 tailG 枢轴上摆动）
    const tailShape = new T.Shape();
    tailShape.moveTo(0, 0);
    tailShape.lineTo(-0.082 * sc,  0.048 * sc);
    tailShape.lineTo(-0.048 * sc,  0.000);
    tailShape.lineTo(-0.082 * sc, -0.048 * sc);
    tailShape.closePath();
    const tailMesh = new T.Mesh(new T.ShapeGeometry(tailShape), finMat);
    tailG.add(tailMesh);

    // 4) 柔和水中生物微光晕精灵（受昼夜驱动，保证暗水里清晰通透可见）
    let haloMat = null;
    if (typeof document !== 'undefined') {
      if (!window.__hkBioFishHaloTex) {
        const hc = document.createElement('canvas'); hc.width = 64; hc.height = 64;
        const hctx = hc.getContext('2d');
        const hg = hctx.createRadialGradient(32, 32, 2, 32, 32, 30);
        hg.addColorStop(0.0, 'rgba(255, 255, 255, 0.90)');
        hg.addColorStop(0.42, 'rgba(255, 255, 255, 0.34)');
        hg.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
        hctx.fillStyle = hg; hctx.fillRect(0, 0, 64, 64);
        const ht = new T.CanvasTexture(hc);
        ht.colorSpace = T.SRGBColorSpace;
        window.__hkBioFishHaloTex = ht;
      }
      haloMat = new T.SpriteMaterial({
        map: window.__hkBioFishHaloTex,
        color: haloHex,
        transparent: true,
        opacity: 0.0,
        blending: T.AdditiveBlending,
        depthWrite: false,
      });
      // 精致贴身鱼影柔辉：白天完全隐藏，夜间极低透明度小额精灵（彻底移除刺眼平面青色圆盘）
      const haloSp = new T.Sprite(haloMat);
      haloSp.position.set(0, 0.06 * sc, 0);
      haloSp.scale.set(0.22 * sc, 0.10 * sc, 1);
      haloSp.renderOrder = 12;
      haloSp.visible = false;
      glowG.add(haloSp);
      glowG.userData.__haloSp = haloSp;
    }

    // 4b) Tier-1 集群水生发光资产解耦：默认依靠夜间门控自发光+贴身柔辉实现一致表现，
    // 仅在未显式 noLocalLight 且 opts.forceLocalLight === true 时才挂载独立 GPU 实光。
    if (opts.noLocalLight !== true && opts.forceLocalLight === true) {
      const fLightOpts = {
        pos: [0, 0.14 * sc, 0],
        color: haloHex,
        seed,
        intensityScale: Math.min(1.4, Math.max(0.8, sc)),
        distance: opts.distance,
        maxIntensity: opts.maxIntensity,
        priority: opts.priority != null ? opts.priority : 1,
        name: `bioFishGlow_${seed}`,
      };
      if (typeof window !== 'undefined' && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function') {
        window.HKLightingFX.registerEmitter(root, 'bio_fish', fLightOpts);
      } else if (typeof HKP.attachTypedLocalLight === 'function') {
        HKP.attachTypedLocalLight(root, 'bio_fish', fLightOpts);
      }
    }

    // 5) 内置摆尾 + 自主游动轨迹 + 昼夜荧光强度更新钩子（通过 propLifecycle 自动驱动）
    const swimPath = opts.swimPath || null;
    let simT = Number(opts.phase) || (seed * 0.73);
    const tailFreq = Number(opts.tailFreq) || 12.5;
    const prevFishUpd = root.userData.update;
    root.userData.update = (dt) => {
      if (prevFishUpd) prevFishUpd(dt);
      const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
      simT += cdt;
      tailG.rotation.y = Math.sin(simT * tailFreq) * 0.44;
      bodyG.rotation.y = Math.sin(simT * tailFreq - 0.6) * 0.08;
      if (swimPath) {
        const spd = Number(swimPath.speed) || 0.75;
        const ph = Number(swimPath.phase) || 0;
        const a = simT * spd + ph;
        const zFreq = swimPath.figure8 ? 1.3 : 1.0;
        const rx = Number(swimPath.rx) || 0.75;
        const rz = Number(swimPath.rz) || 0.45;
        const nx = swimPath.cx + Math.cos(a) * rx;
        const nz = swimPath.cz + Math.sin(a * zFreq) * rz;
        const dx = -Math.sin(a) * rx;
        const dz = Math.cos(a * zFreq) * zFreq * rz;
        const ny = swimPath.cy + Math.sin(simT * 2.1 + ph) * 0.022;
        root.position.set(nx, ny, nz);
        root.rotation.y = Math.atan2(-dz, dx);
      }
      const isStudio = !!(typeof window !== 'undefined' && window.__hkStudio);
      const nK = (typeof globalNightK !== 'undefined' && globalNightK) ? Number(globalNightK.value) : 0;
      const rtSnap = (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.getSnapshot === 'function')
        ? window.HKRuntime.envDirector.getSnapshot() : null;
      const nMix = isStudio ? 0.92 : Math.max(nK || 0, rtSnap && Number(rtSnap.nightK) || 0);
      const pulse = 0.88 + 0.12 * Math.sin(simT * 2.8);
      const glowK = smoothstep(0.20, 0.80, nMix);
      // 白天自然青银溪鱼色，夜间仅在 glowK 门控下自发光（0.78 封顶，绝不 1.55× 过曝）
      bodyMat.color.copy(bodyDayCol).lerp(bodyNightCol, nMix * 0.40);
      bodyMat.emissiveIntensity = 0.78 * glowK * pulse;
      stripeMat.color.copy(stripeDayCol).lerp(stripeNightCol, nMix);
      stripeMat.emissiveIntensity = 0.72 * glowK * pulse;
      finMat.color.copy(finDayCol).lerp(haloCol, nMix * 0.85);
      finMat.emissiveIntensity = 0.52 * glowK * pulse;
      if (haloMat) {
        const haloOn = nMix > 0.15;
        haloMat.opacity = 0.16 * glowK * pulse;
        const haloSp = glowG.userData.__haloSp;
        if (haloSp) {
          haloSp.visible = haloOn;
          haloSp.scale.set(0.22 * sc, 0.10 * sc, 1);
        }
      }
    };

    root.userData.colliders = [HKP.colliderCylinder('biofish_trigger', [-0.10 * sc, 0, 0], [0.10 * sc, 0, 0], 0.05 * sc, { kind: 'trigger' })];
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Per-fish static parts (body colour + stripe + eyes, fins) batch into a handful of
    // shared-material draws while the articulated body/tail keep their sway.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = [bodyG, tailG, glowG];
    return HKP.finalizeProp(root, {
      body: bodyG, fins: finsG, tail: tailG, glow: glowG,
    }, 'water_facilities/bioFish', seed, weathering);
  }
  HKP.buildBioFish = buildBioFish;

  HKP.registerPack({
    id: 'water_facilities',
    label: '💧 水体设施与微水景包',
    defaultEnabled: true,
    description: '统一接入三渲二物理水体（HKProps.Water v1.1）的滨水设施、饮水排水与庭院微水景资产',
    items: [
      {"id": "woodenRowboat", "fnName": "buildWoodenRowboat", "label": "昭和河道和船木舟与系泊桩", "variants": ["riverWasen"], "parts": ["hull", "seats", "oars", "mooring", "details"], "mountType": "water"},
      {"id": "chozubachi", "fnName": "buildChozubachi", "label": "竹笕细水流手水舍", "variants": ["bambooBasin"], "parts": ["base", "basin", "bambooPipe", "ladleRack", "ladle", "water"], "mountType": "ground"},
      {"id": "waterPumpWell", "fnName": "buildWaterPumpWell", "label": "手压铸铁老水井与排水池", "variants": ["castIronPump"], "parts": ["base", "body", "spout", "lever", "water"], "mountType": "ground"},
      { id: 'parkDrinkingFountain', fnName: 'buildParkDrinkingFountain', label: '昭和公园圆弧水磨石直饮水台', variants: ['terrazzoDual'], approxSize: [0.94, 1.02, 0.70], parts: ['base', 'column', 'highBasin', 'lowBasin', 'faucets', 'water'], wearLevel: 'L3', mountType: 'ground', usageNote: '细腻昭和水磨石收腰台体 + 马赛克瓷砖腰带 + 防滑踏阶/条栅地漏 + 双真中空圆碗与 45° 弧形直饮喷泉。' },
      { id: 'gardenStandpipe', fnName: 'buildGardenStandpipe', label: '日式红砖立水栓与浇花软管盘', variants: ['dualTapStandpipe'], approxSize: [0.80, 0.87, 0.76], parts: ['pad', 'pillar', 'pan', 'faucet', 'hose', 'water'], wearLevel: 'L3', mountType: 'ground', usageNote: '昭和红砖砌筑双龙头立水栓 + 零穿模分层软管盘与扳机喷枪 + 椭圆鹅卵石真中空石水钵。' },
      { id: 'rainwaterBarrelSet', fnName: 'buildRainwaterBarrelSet', label: '昭和屋檐天沟雨水收集桶站', variants: ['eaveCollector'], approxSize: [1.14, 1.52, 0.78], parts: ['eaveWall', 'stand', 'barrel', 'downspout', 'tap', 'bucket', 'water'], wearLevel: 'L3', mountType: 'ground', usageNote: '3D 烧杉下见板与波纹铁皮屋檐背墙 + 无缝天沟落水管 + 半开滤网视水桶与液位管 + 正中对齐复用打水桶。' },
      { id: 'bioFish', fnName: 'buildBioFish', label: '溶洞发光水生小鱼', variants: ['caveGhost', 'goldenKoi'], approxSize: [0.28, 0.11, 0.10], parts: ['body', 'fins', 'tail', 'glow'], wearLevel: 'L1', mountType: 'water', usageNote: '流线型鱼身 + 背鳍胸鳍 + 铰接分叉摆尾 + 昼夜微光晕，支持 caveGhost 半透明蓝青幽灵鱼与 goldenKoi 暖金尾斑锦鲤双变体。' },
    ],
  }, {
    buildWoodenRowboat: HKP.buildWoodenRowboat,
    buildChozubachi: HKP.buildChozubachi,
    buildWaterPumpWell: HKP.buildWaterPumpWell,
    buildParkDrinkingFountain,
    buildGardenStandpipe,
    buildRainwaterBarrelSet,
    buildBioFish,
  });
})();
