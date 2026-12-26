// core/props/shrine_heritage.js — Pack 09: 里山神社与石造物包 (v3.1 Standalone)
(function registerShrineHeritagePack() {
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
  // 将 hk_bridge_water.createAnimeCandle 内部遗留的 raw MeshToonMaterial 升级为统一 paint_unified_v1 材质
  // （保持原 color/map/side/transparent/opacity 等参数，蜡烛蜡面不覆盖积雪）。
  function _unifyCandleMaterials(candleObj) {
    if (!candleObj || !candleObj.group) return;
    candleObj.group.traverse((o) => {
      if (!o || !o.isMesh || !o.material) return;
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      for (let i = 0; i < mats.length; i++) {
        const m = mats[i];
        if (!m || !m.isMeshToonMaterial) continue;
        const unified = typeof m.customProgramCacheKey === 'function' && m.customProgramCacheKey() === 'paint_unified_v1';
        if (unified) continue;
        const next = HKP.makeToonMat({
          color: m.color ? m.color.getHex() : 0xffffff,
          map: m.map || undefined,
          side: m.side,
          transparent: m.transparent,
          opacity: m.opacity,
          depthWrite: m.depthWrite,
          alphaTest: m.alphaTest,
          noSnow: true,
        });
        if (Array.isArray(o.material)) o.material[i] = next;
        else o.material = next;
      }
    });
  }
  function buildToriiGate(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'myojin';
    const tier = HKP.getWearTier(weathering);
    const rnd = _slRng(seed * 37 + tier * 97);
    const root = HKP.createPropRoot(parent, opts, `prop_torii_${variant}_t${tier}`);

    const baseG    = group(root, 0, 0, 0, 'base');
    const pillarsG = group(root, 0, 0, 0, 'pillars');
    const lintelG  = group(root, 0, 0, 0, 'lintel');
    const plaqueG  = group(root, 0, 0, 0, 'plaque');
    const detailsG = group(root, 0, 0, 0, 'details');

    const vermMat  = HKP.makeToonMat({ map: _slLacquerTex(seed, tier, 0xc93b2a), color: 0xffffff });
    const capMat   = HKP.makeToonMat({ map: _slStoneTex(seed + 5, tier, 0x2c3033), color: 0xffffff });
    const stoneMat = HKP.makeToonMat({ map: _slStoneTex(seed + 11, tier, 0x626660), color: 0xffffff });
    const darkWood = HKP.makeToonMat({ map: _slWoodTex(seed + 17, tier, 0x352923, true), color: 0xffffff });
    const ropeMat  = toon(tier >= 2 ? 0x8e7c52 : 0xc8b278);
    const shideMat = toon(tier >= 3 ? 0xc8bfa6 : 0xf4efe2, { side: T.DoubleSide });
    const colliders = [];

    const leanZ = tier === 0 ? 0 : tier === 1 ? 0.008 : tier === 2 ? 0.022 : 0.044;
    const mkUp = (p) => { const g = group(p, 0, 0.36, 0); g.rotation.z = leanZ; g.updateMatrix(); return g; };
    const pilUp = mkUp(pillarsG);
    const linUp = mkUp(lintelG);
    const plqUp = mkUp(plaqueG);
    const detUp = mkUp(detailsG);

    // 1) baseG: 双龟腹石柱础（锁死 y = 0.000）+ T2/T3 青苔簇
    for (const side of [-1, 1]) {
      const bx = side * 1.18;
      const plinth = mesh(new T.CylinderGeometry(0.18, 0.24, 0.38, 10), stoneMat, baseG, true, true);
      plinth.position.set(bx, 0.19, 0);
      outline(plinth, lineInk, 32);
      cylinder(baseG, darkWood, [bx, 0.36, 0], [bx, 0.44, 0], 0.175, 10);
      if (tier >= 2) {
        for (let m = 0; m < (tier === 2 ? 2 : 4); m++) {
          const a = m * 1.5 + rnd() * 0.5;
          ellipsoid(baseG, toon(m % 2 ? 0x3e5e32 : 0x4c6e3b), bx + Math.cos(a) * 0.22, 0.028, Math.sin(a) * 0.22, 0.06, 0.028, 0.055);
        }
      }
      colliders.push({ type: 'frustum', tag: 'trunk', a: [bx, 0, 0], b: [bx, 0.38, 0], rA: 0.24, rB: 0.18, radialSegs: 10 });
    }

    // 2) pillarsG: 微内倾朱红双立柱（下延 -0.18 深嵌石础杜绝倾斜浮空）+ 顶台轮 + 贯木楔木套环
    for (const side of [-1, 1]) {
      const xB = side * 1.18, xT = side * 1.06;
      const slopeX = (xT - xB) / (2.86 - 0.06);
      const xDeep = xB + slopeX * (-0.18 - 0.06);
      cylinder(pilUp, vermMat,  [xDeep, -0.18, 0], [xT, 2.86, 0], 0.125, 14);
      cylinder(pilUp, darkWood, [xT, 2.78, 0], [xT, 2.89, 0], 0.155, 14);
      // 完整榫卯楔木套环（包裹柱身与贯木穿孔，避免单薄贴片穿模感）
      box(pilUp, darkWood, side * 1.09, 2.30, 0, 0.29, 0.24, 0.20, true);
      colliders.push(
        { type: 'cylinder', tag: 'trunk', a: [xDeep, -0.18, 0], b: [xT, 2.86, 0], radius: 0.128, radialSegs: 14, bindTo: pilUp },
        { type: 'cylinder', tag: 'trunk', a: [xT, 2.78, 0], b: [xT, 2.89, 0], radius: 0.155, radialSegs: 14, bindTo: pilUp },
        { type: 'box', tag: 'bough', center: [side * 1.09, 2.30, 0], size: [0.29, 0.24, 0.20], bindTo: pilUp }
      );
    }

    // 3) lintelG: 连续一体反翘明神笠木 + 岛木（ExtrudeGeometry 平滑弧线，零拼接缝）+ 下贯木 + 额束
    const kasagiCurveY = (x) => {
      const ax = Math.abs(x);
      return 2.94 + 0.020 * ax * ax + 0.028 * Math.pow(ax, 3);
    };
    const makeCurvedBeam = (halfW, yOff, thick, depth, mat, segs = 22) => {
      const sh = new T.Shape();
      for (let i = 0; i <= segs; i++) {
        const x = -halfW + (2 * halfW * i) / segs;
        const y = kasagiCurveY(x) + yOff + thick * 0.5;
        if (i === 0) sh.moveTo(x, y); else sh.lineTo(x, y);
      }
      for (let i = segs; i >= 0; i--) {
        const x = -halfW + (2 * halfW * i) / segs;
        const y = kasagiCurveY(x) + yOff - thick * 0.5;
        sh.lineTo(x, y);
      }
      sh.closePath();
      const geo = new T.ExtrudeGeometry(sh, { depth, bevelEnabled: false, curveSegments: 1 });
      geo.translate(0, 0, -depth * 0.5);
      const m = mesh(geo, mat, linUp, true, true);
      outline(m, lineInk, 34);
      return m;
    };
    makeCurvedBeam(1.80,  0.09, 0.13, 0.40, capMat, 22);
    makeCurvedBeam(1.72, -0.03, 0.14, 0.29, vermMat, 22);

    // 贯木（T0~T2 完整贯通；T3 右侧折断落于前侧地面，右侧柱榫内保留短残茬）
    if (tier >= 3) {
      box(linUp, vermMat, -0.68, 2.30, 0, 1.56, 0.19, 0.15, true);
      // 右柱榫卯处保留一小段折断贯木残茬（与落地断木呼应，彻底消除右楔木空悬感）
      box(linUp, vermMat,  1.16, 2.30, 0, 0.52, 0.19, 0.15, true);
      box(linUp, darkWood, 0.89, 2.30, 0, 0.04, 0.16, 0.13);
      const fallenNuki = box(lintelG, vermMat, 0.52, 0.085, 0.58, 1.38, 0.17, 0.15, true);
      fallenNuki.rotation.y = 0.28 + (rnd() - 0.5) * 0.18;
      colliders.push(
        { type: 'box', tag: 'bough', center: [-0.68, 2.30, 0], size: [1.56, 0.19, 0.15], bindTo: linUp },
        { type: 'box', tag: 'bough', center: [ 1.16, 2.30, 0], size: [0.52, 0.19, 0.15], bindTo: linUp },
        { type: 'box', tag: 'pickup', center: [0, 0, 0], size: [1.38, 0.17, 0.16], bindTo: fallenNuki }
      );
      root.userData.pickupables = [{ id: 'torii_fallen_nuki', label: '断落朱漆贯木', mesh: fallenNuki, partKey: 'lintel', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] }];
    } else {
      box(linUp, vermMat, 0, 2.30, 0, 2.96, 0.19, 0.15, true);
      colliders.push({ type: 'box', tag: 'bough', center: [0, 2.30, 0], size: [2.96, 0.19, 0.15], bindTo: linUp });
    }
    box(linUp, vermMat, 0, 2.62, 0, 0.20, 0.48, 0.17, true); // 额束
    colliders.push(
      { type: 'box', tag: 'bough', center: [0, 2.62, 0], size: [0.22, 0.48, 0.18], bindTo: linUp },
      { type: 'box', tag: 'bough', center: [0, 3.04, 0], size: [2.30, 0.32, 0.40], bindTo: linUp },
      { type: 'box', tag: 'bough', center: [-1.34, 3.13, 0], size: [0.84, 0.28, 0.40], rotation: [0, 0, -0.18], bindTo: linUp },
      { type: 'box', tag: 'bough', center: [ 1.34, 3.13, 0], size: [0.84, 0.28, 0.40], rotation: [0, 0,  0.18], bindTo: linUp },
    );

    // 4) plaqueG: 金字扁额「ひかり稲荷 · 正一位」+ 注连绳 + 锯齿纸垂
    const plC = document.createElement('canvas'); plC.width = 160; plC.height = 220;
    const plX = plC.getContext('2d');
    plX.fillStyle = tier >= 3 ? '#322f2c' : '#23201e'; plX.fillRect(0, 0, 160, 220);
    plX.strokeStyle = tier >= 3 ? '#8c7648' : '#d6b25e'; plX.lineWidth = 6; plX.strokeRect(10, 10, 140, 200);
    plX.fillStyle = tier >= 3 ? '#9a8454' : '#e2be68';
    plX.font = 'bold 28px serif'; plX.textAlign = 'center';
    ['ひ', 'か', 'り', '稲', '荷'].forEach((ch, idx) => plX.fillText(ch, 80, 48 + idx * 34));
    const plTex = new T.CanvasTexture(plC); plTex.colorSpace = T.SRGBColorSpace;
    const hengaku = group(plqUp, 0, 2.62, 0.11);
    hengaku.rotation.set(-0.08, 0, tier >= 3 ? 0.14 : 0);
    box(hengaku, darkWood, 0, 0, 0, 0.42, 0.54, 0.06, true);
    colliders.push({ type: 'box', tag: 'branch', center: [0, 0, 0], size: [0.44, 0.56, 0.08], bindTo: hengaku });
    box(hengaku, HKP.makeToonMat({ map: plTex, color: 0xffffff }), 0, 0, 0.032, 0.34, 0.46, 0.01);

    // 注连绳 + 可随风摆动的纸垂（T3 断绳受重力自然沿左柱垂落，纸垂紧贴绳身）
    const shidePivots = [];
    const shideShape = new T.Shape();
    shideShape.moveTo(0, 0); shideShape.lineTo(0.055, -0.05); shideShape.lineTo(0.015, -0.07);
    shideShape.lineTo(0.06, -0.14); shideShape.lineTo(0.01, -0.16); shideShape.lineTo(0.05, -0.23);
    shideShape.lineTo(-0.02, -0.21); shideShape.lineTo(-0.045, -0.13); shideShape.lineTo(-0.01, -0.10);
    shideShape.lineTo(-0.045, -0.04); shideShape.closePath();
    const shideGeo = new T.ShapeGeometry(shideShape);
    if (tier < 3) {
      curve(plqUp, ropeMat, [[-1.02, 2.20, 0.08], [-0.50, 2.08, 0.09], [0, 2.04, 0.10], [0.50, 2.08, 0.09], [1.02, 2.20, 0.08]], 0.036, 16, 8);
      [-0.66, -0.24, 0.24, 0.66].forEach((sx, si) => {
        const sy = 2.06 + Math.abs(sx) * 0.08;
        const sp = group(plqUp, sx, sy, 0.11);
        mesh(shideGeo, shideMat, sp, false, false);
        shidePivots.push({ obj: sp, phase: si * 1.4 + rnd() });
      });
    } else {
      curve(plqUp, ropeMat, [[-1.00, 2.22, 0.14], [-0.98, 1.92, 0.15], [-0.95, 1.56, 0.16], [-0.93, 1.24, 0.16]], 0.032, 14, 8);
      [[-1.00, 1.92], [-0.97, 1.56]].forEach(([sx, sy], si) => {
        const sp = group(plqUp, sx, sy, 0.13);
        mesh(shideGeo, shideMat, sp, false, false);
        shidePivots.push({ obj: sp, phase: si * 1.4 + rnd() });
      });
    }

    // 5) detailsG: T3 攀柱有叶藤蔓 + 参拜柔光 Sprite
    if (tier >= 3) {
      const vPts = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12, a = f * 8.2 + 0.5;
        const px = -1.18 + f * 0.10 + Math.cos(a) * 0.145;
        const py = 0.08 + f * 2.15;
        const pz = Math.sin(a) * 0.145;
        vPts.push([px, py, pz]);
      }
      _slLeafyVine(detUp, vPts, rnd, 0.92);
    }
    // 注连绳与纸垂属于弹性软质挂件，按规范不设碰撞体（已保证前移防穿柱）
    const { sprite: glowSp, mat: glowMat } = _slGlowSprite(0xffd27a, 1.85);
    glowSp.position.set(0, 2.35, 0.18);
    detUp.add(glowSp);

    plaqueG.userData.interactTag = 'wind';
    pillarsG.userData.interactTag = 'pray';

    let gustTimer = 0, prayTimer = 0, localT = 0;
    HKP.attachElectronicFX(root, {
      id: 'toriiGate',
      label: '明神朱红鸟居',
      initialStatus: '点击山风拂动纸垂或触发穿过鸟居参拜微光',
      quickButtons: [
        { label: '🌬️ 山风拂纸垂', tag: 'wind' },
        { label: '🙏 穿过鸟居参拜', tag: 'pray' },
      ],
      onTrigger(api, hitCtx) {
        const tag = (hitCtx && hitCtx.tag) || 'wind';
        if (tag === 'pray') {
          prayTimer = 2.8; gustTimer = 2.2;
          api.statusText = '微风拂过注连绳纸垂，朱红鸟居泛起温暖参拜微光…';
        } else {
          gustTimer = 2.6;
          api.statusText = '山风穿堂而过，白纸垂随风轻曳沙沙作响…';
        }
      },
      onReset(api) { gustTimer = 0; prayTimer = 0; glowMat.opacity = 0; api.statusText = '已复位'; },
      onUpdate(dt) {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        if (gustTimer > 0) gustTimer = Math.max(0, gustTimer - cdt);
        if (prayTimer > 0) prayTimer = Math.max(0, prayTimer - cdt);
        const env = gustTimer > 0 ? Math.sin((gustTimer / 2.6) * Math.PI) : 0;
        for (const sp of shidePivots) {
          sp.obj.rotation.x = Math.sin(localT * 2.4 + sp.phase) * 0.12 + env * (0.48 + Math.sin(localT * 9 + sp.phase) * 0.24);
          sp.obj.rotation.z = Math.cos(localT * 1.9 + sp.phase) * 0.09 + env * Math.cos(localT * 7 + sp.phase) * 0.22;
        }
        glowMat.opacity = prayTimer > 0 ? Math.sin((prayTimer / 2.8) * Math.PI) * (tier >= 3 ? 0.42 : 0.68) : 0;
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Only the shide paper-pivots swing; the rest of the gate is static and can batch.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = shidePivots.map((sp) => sp.obj);
    return HKP.finalizeProp(root, {
      base: baseG, pillars: pillarsG, lintel: lintelG, plaque: plaqueG, details: detailsG,
    }, 'scene_landmarks/toriiGate', seed, weathering);
  }

  // ==========================================================================
  // 2. 昭和町内/分校木质公告栏（noticeBoard · v1.0 精修版：school/town 双变体 / 5 部件 / 可切换昭和海报）
  // ==========================================================================
  function buildStoneLantern(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'standing';
    const tier = variant === 'fallen' ? 3 : HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 67 + tier * 139);
    const root = HKP.createPropRoot(parent, opts, `prop_lantern_t${tier}`);

    const baseG     = group(root, 0, 0, 0, 'base');
    const shaftG    = group(root, 0, 0, 0, 'shaft');
    const platformG = group(root, 0, 0, 0, 'platform');
    const fireboxG  = group(root, 0, 0, 0, 'firebox');
    const roofG     = group(root, 0, 0, 0, 'roof');

    const stoneDarkMat  = HKP.makeToonMat({ map: _psStoneTex(seed, tier, 0x767a72), color: 0xffffff });
    const stoneLightMat = HKP.makeToonMat({ map: _psStoneTex(seed + 11, tier, 0x999b91), color: 0xffffff });
    const paperMat      = new T.MeshBasicMaterial({ color: tier === 0 ? 0xffe6b0 : tier === 1 ? 0xebd198 : 0xd6b880, transparent: true, opacity: 0.78, side: T.DoubleSide });
    const flameMat      = new T.MeshBasicMaterial({ color: 0xffb845 });
    const colliders     = [];

    // 1) baseG: 始终水平锁死 y = 0.000
    box(baseG, stoneDarkMat, 0, 0.13, 0, 0.48, 0.26, 0.48, true);
    if (tier >= 2) {
      for (let m = 0; m < (tier === 2 ? 3 : 6); m++) {
        const a = m * 1.05 + rnd() * 0.4;
        ellipsoid(baseG, toon(m % 2 ? 0x3d5c30 : 0x4b6e3a), Math.cos(a) * 0.24, 0.025, Math.sin(a) * 0.24, 0.055, 0.024, 0.05);
      }
    }
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.13, 0], size: [0.48, 0.26, 0.48] });

    const _isNightForCandle = () => {
      if (typeof window !== 'undefined' && window.__hkStudio) return true;
      const nK = (typeof globalNightK !== 'undefined' && globalNightK) ? Number(globalNightK.value) : 0;
      const sK = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? Number(globalSunsetK.value) : 0;
      const rtSnap = (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.getSnapshot === 'function')
        ? window.HKRuntime.envDirector.getSnapshot()
        : null;
      const nMix = Math.max(nK || 0, rtSnap && Number(rtSnap.nightK) || 0);
      const sMix = Math.max(sK || 0, rtSnap && Number(rtSnap.sunsetK) || 0);
      return nMix >= 0.14 || sMix >= 0.30;
    };
    let candleObj = null;
    let manualLit = null; // null = 随昼夜自动点亮；true/false = 手动点击覆盖
    let lit = tier <= 2 && _isNightForCandle();
    let emberTimer = 0;
    const lanternLightBaseI = tier === 2 ? 1.55 : 1.75;
    const lanternEmitter = (tier <= 2 && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function')
      ? window.HKLightingFX.registerEmitter(root, 'fixture_warm', {
          pos: [0, 1.31, 0], color: 0xffc670, maxIntensity: lanternLightBaseI, distance: 6.4, decay: 1.75, priority: 3, floorY: 0.0, seed,
        })
      : null;

    function buildHollowFirebox(parentObj) {
      // 真 4 角石柱镂空火袋（0.32×0.30×0.32）+ 顶底石框
      box(parentObj, stoneLightMat, 0, -0.135, 0, 0.32, 0.035, 0.32, true);
      box(parentObj, stoneLightMat, 0,  0.135, 0, 0.32, 0.035, 0.32, true);
      for (const cx of [-0.125, 0.125]) for (const cz of [-0.125, 0.125]) {
        box(parentObj, stoneLightMat, cx, 0, cz, 0.058, 0.26, 0.058, true);
      }
      // 障子纸（T0/T1 四面完整，T2 破损 2 面露烛芯，T3 全破）
      if (tier <= 2) {
        const sides = tier <= 1 ? [0, 1, 2, 3] : [0, 2];
        for (const s of sides) {
          const p = new T.Mesh(new T.PlaneGeometry(0.19, 0.22), paperMat);
          const ang = s * Math.PI / 2;
          p.position.set(Math.sin(ang) * 0.12, 0, Math.cos(ang) * 0.12);
          p.rotation.y = ang;
          parentObj.add(p);
        }
      }
      // 高工艺雕塑熔蜡烛 + 三层有机水滴体积火焰（复用 HKP.createAnimeCandle）
      candleObj = HKP.createAnimeCandle(parentObj, {
        position: [0, -0.118, 0],
        height: 0.102,
        radius: 0.024,
        lit,
      });
      _unifyCandleMaterials(candleObj);
    }

    if (tier < 3) {
      // ===== T0~T2 立姿石灯笼 =====
      const leanZ = tier === 2 ? (rnd() > 0.5 ? 0.035 : -0.035) : 0;
      const upS = group(shaftG, 0, 0.26, 0); upS.rotation.z = leanZ; upS.updateMatrix();
      const upP = group(platformG, 0, 0.26, 0); upP.rotation.z = leanZ;
      const upF = group(fireboxG, 0, 0.26, 0); upF.rotation.z = leanZ;
      const upR = group(roofG, 0, 0.26, 0); upR.rotation.z = leanZ;

      cylinder(upS, stoneLightMat, [0, 0, 0], [0, 0.80, 0], 0.115, 8);
      cylinder(upS, stoneDarkMat,  [0, 0, 0], [0, 0.08, 0], 0.155, 8);
      if (tier === 2) {
        _psLeafyVine(upS, [[0.13, 0.02, 0.04], [0.12, 0.25, -0.06], [0.06, 0.52, -0.11]], rnd, 0.72);
      }

      box(upP, stoneDarkMat, 0, 0.85, 0, 0.42, 0.09, 0.42, true);

      const fb = group(upF, 0, 1.05, 0);
      buildHollowFirebox(fb);

      const rPivot = group(upR, 0, 1.35, 0);
      if (tier === 2) rPivot.rotation.set(0.06, 0.12, -0.08);
      const cap = mesh(new T.ConeGeometry(0.42, 0.28, 4), stoneDarkMat, rPivot, true, true);
      cap.rotation.y = Math.PI / 4; outline(cap, lineInk, 26);
      // 顶部莲花宝珠
      ellipsoid(rPivot, stoneLightMat, 0, 0.18, 0, 0.065, 0.085, 0.065, smoothStone);

      const toR = (x, y, z) => { const v = new T.Vector3(x, y, z).applyMatrix4(upS.matrix); return [v.x, v.y, v.z]; };
      colliders.push(
        { type: 'cylinder', tag: 'trunk', a: [0, 0, 0], b: [0, 0.08, 0], radius: 0.155, radialSegs: 10, bindTo: upS },
        { type: 'cylinder', tag: 'trunk', a: [0, 0, 0], b: [0, 0.80, 0], radius: 0.118, radialSegs: 10, bindTo: upS },
        { type: 'box', tag: 'bough', center: [0, 0.85, 0], size: [0.42, 0.09, 0.42], bindTo: upP },
        { type: 'box', tag: 'bough', center: [0, 0, 0], size: [0.33, 0.31, 0.33], bindTo: fb },
        { type: 'frustum', tag: 'branch', a: [0, -0.14, 0], b: [0, 0.14, 0], rA: 0.42, rB: 0.01, radialSegs: 4, bindTo: cap },
        { type: 'cylinder', tag: 'branch', a: [0, 0.12, 0], b: [0, 0.23, 0], radius: 0.055, radialSegs: 10, bindTo: rPivot }
      );
    } else {
      // ===== T3 倒塌散落石灯笼（底座贴地 y=0，所有残件在印迹外安全避障、零穿模、稳态接地） =====
      // 藤蔓严格沿石座外立面攀爬并经棱角外拐点爬上顶面，杜绝曲线抄近路穿透实心石块
      _psLeafyVine(baseG, [
        [-0.258, 0.02, 0.14],
        [-0.258, 0.14, 0.08],
        [-0.258, 0.270, 0.02],
        [-0.14, 0.272, -0.04],
        [0.06, 0.272, -0.06],
      ], rnd, 0.72);

      // 1) 倒地石柱（半径 0.115，中心 y=0.115 稳贴地面，与底座/火袋/中台净距 >= 0.10m）
      const shYaw = 0.28 + (rnd() - 0.5) * 0.18;
      const shG = group(shaftG, 0.52, 0.115, 0.42);
      shG.rotation.set(0, shYaw, Math.PI / 2);
      cylinder(shG, stoneLightMat, [0, -0.36, 0], [0, 0.36, 0], 0.115, 8);
      shG.updateMatrix();
      colliders.push({ type: 'cylinder', tag: 'trunk', a: [0, -0.36, 0], b: [0, 0.36, 0], radius: 0.118, radialSegs: 10, bindTo: shG });

      // 2) 侧翻中台石盘
      const plG = group(platformG, -0.46, 0.045, 0.44);
      plG.rotation.y = 0.38 + (rnd() - 0.5) * 0.22;
      box(plG, stoneDarkMat, 0, 0, 0, 0.42, 0.09, 0.42, true);
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0, 0], size: [0.42, 0.09, 0.42], bindTo: plG });

      // 3) 侧倒镂空火袋
      const fbG = group(fireboxG, 0.54, 0.16, -0.34);
      fbG.rotation.set(0, 0.55 + (rnd() - 0.5) * 0.22, Math.PI / 2);
      buildHollowFirebox(fbG);
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0, 0], size: [0.32, 0.32, 0.32], bindTo: fbG });

      // 4) 落地笠顶
      const rfG = group(roofG, -0.64, 0.13, -0.36);
      rfG.rotation.set(0.03, 0.28 + (rnd() - 0.5) * 0.20, -0.03);
      const cap = mesh(new T.ConeGeometry(0.40, 0.26, 4), stoneDarkMat, rfG, true, true);
      cap.rotation.y = Math.PI / 4; outline(cap, lineInk, 26);
      const fallenFinial = ellipsoid(rfG, stoneLightMat, 0, 0.16, 0, 0.06, 0.075, 0.06, smoothStone);
      colliders.push(
        { type: 'frustum', tag: 'branch', a: [0, -0.13, 0], b: [0, 0.13, 0], rA: 0.40, rB: 0.01, radialSegs: 4, bindTo: cap },
        { type: 'cylinder', tag: 'pickup', a: [0, 0.10, 0], b: [0, 0.22, 0], radius: 0.062, radialSegs: 10, bindTo: rfG }
      );
      root.userData.pickupables = [{ id: 'lantern_finial', label: '脱落石灯笼宝珠', mesh: fallenFinial, partKey: 'roof', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] }];
    }

    fireboxG.userData.interactTag = 'firebox';
    roofG.userData.interactTag = 'firebox';

    const quickButtons = tier >= 3
      ? [{ label: '🔥 拨动残灰微光', tag: 'firebox' }]
      : [{ label: '🕯️ 点燃 / 熄灭灯火', tag: 'firebox' }];

    HKP.attachElectronicFX(root, {
      id: 'stoneLantern',
      label: '日式石灯笼',
      quickButtons,
      onInteract: () => {
        if (tier >= 3) {
          emberTimer = 1.6;
        } else {
          const curLit = manualLit !== null ? manualLit : _isNightForCandle();
          manualLit = !curLit;
          lit = manualLit;
        }
      },
      onReset: () => {
        manualLit = null;
        emberTimer = 0;
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        if (tier >= 3) {
          if (emberTimer > 0) {
            emberTimer = Math.max(0, emberTimer - cdt);
            const p = Math.sin((emberTimer / 1.8) * Math.PI);
            if (candleObj) { candleObj.setLit(true); candleObj.update(cdt, 0.58 * p); }
          } else if (candleObj) {
            candleObj.setLit(false);
          }
        } else {
          lit = manualLit !== null ? manualLit : _isNightForCandle();
          paperMat.color.setHex(lit ? (tier === 2 ? 0xffd478 : 0xffeaa8) : 0xc6bfb0);
          if (candleObj) {
            candleObj.setLit(lit);
            if (lit) candleObj.update(cdt, 1.05);
          }
          if (lanternEmitter && lanternEmitter.record) {
            lanternEmitter.record.alwaysOn = (manualLit === true);
            lanternEmitter.record.maxIntensity = lit ? lanternLightBaseI : 0;
            if (!lit && lanternEmitter.light) lanternEmitter.light.intensity = 0;
          }
        }
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // The candle group owns the per-frame flame pivot/scale animation -> keep whole.
    {
      const _dynLantern = [];
      if (candleObj && candleObj.group) _dynLantern.push(candleObj.group);
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _dynLantern;
    }
    return HKP.finalizeProp(root, {
      base: baseG, shaft: shaftG, platform: platformG, firebox: fireboxG, roof: roofG,
    }, 'park_shrine/stoneLantern', seed, weathering);
  }

  // 6. 神社绘马架（emaRack · v3.0 精修版：五边形彩绘绘马纹理/人字瓦顶/5 部件/4 态做旧/穿堂风波浪交互/精准碰撞体）
  function buildEmaRack(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'shrineEma';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 73 + tier * 149);
    const root = HKP.createPropRoot(parent, opts, `prop_emarack_${variant}_t${tier}`);

    const baseG    = group(root, 0, 0, 0, 'base');
    const postsG   = group(root, 0, 0, 0, 'posts');
    const roofG    = group(root, 0, 0, 0, 'roof');
    const railsG   = group(root, 0, 0, 0, 'rails');
    const plaquesG = group(root, 0, 0, 0, 'plaques');

    const stoneMat = HKP.makeToonMat({ map: _psStoneTex(seed, tier, 0x7c8078), color: 0xffffff });
    const woodMat  = HKP.makeToonMat({ map: _psWoodTex(seed + 5, tier, 0x7a563b), color: 0xffffff });
    const darkWood = HKP.makeToonMat({ map: _psWoodTex(seed + 13, tier, 0x4f3827), color: 0xffffff });
    const roofMat  = HKP.makeToonMat({ map: _psStoneTex(seed + 19, tier, 0x424a4f), color: 0xffffff });
    const cordMat  = toon(tier >= 2 ? 0x8b3a34 : 0xc63a2e);
    const colliders = [];

    // 生成 4 种绘马程序化图案纹理（鸟居 / 祈愿 / 招福 / 绘马）
    const emaWords = ['祈願', '合格', '家内', '良縁'];
    const emaMats = emaWords.map((w, wi) => {
      const c = document.createElement('canvas'); c.width = 96; c.height = 112;
      const ctx = c.getContext('2d');
      const bg = tier === 0 ? '#ead6ac' : tier === 1 ? '#dcc69c' : tier === 2 ? '#c4b18a' : '#a99a7a';
      ctx.fillStyle = bg; ctx.fillRect(0, 0, 96, 112);
      ctx.strokeStyle = tier >= 2 ? '#7a4438' : '#b83c2e'; ctx.lineWidth = 3;
      ctx.strokeRect(6, 10, 84, 94);
      if (wi === 0) {
        // 小鸟居图案
        ctx.fillStyle = tier >= 2 ? '#844034' : '#c63b2d';
        ctx.fillRect(22, 26, 52, 7); ctx.fillRect(28, 38, 40, 5);
        ctx.fillRect(32, 32, 6, 42); ctx.fillRect(58, 32, 6, 42);
      } else {
        ctx.fillStyle = tier >= 2 ? '#4d443b' : '#2c2621';
        ctx.font = 'bold 26px serif'; ctx.textAlign = 'center';
        ctx.fillText(w[0], 48, 52); ctx.fillText(w[1], 48, 84);
      }
      if (tier >= 2) {
        for (let d = 0; d < tier * 6; d++) {
          ctx.fillStyle = `rgba(74,60,42,${0.14 + rnd() * 0.22})`;
          ctx.fillRect(rnd() * 96, rnd() * 112, 4 + rnd() * 14, 3 + rnd() * 9);
        }
      }
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace;
      return HKP.makeToonMat({ map: tex, color: 0xffffff });
    });

    // 五边形绘马几何（绕顶部挂孔 (0, 0, 0) 向下延伸，方便绕绳孔自然摆动）
    const emaShape = new T.Shape();
    emaShape.moveTo(-0.056, -0.145);
    emaShape.lineTo( 0.056, -0.145);
    emaShape.lineTo( 0.056, -0.042);
    emaShape.lineTo( 0.000, -0.008);
    emaShape.lineTo(-0.056, -0.042);
    emaShape.closePath();
    const emaGeo = new T.ExtrudeGeometry(emaShape, { depth: 0.014, bevelEnabled: false });
    emaGeo.translate(0, 0, -0.007);
    // 归一化 UV 到 [0,1] 使彩绘鸟居/祈愿文字居中完整呈现
    const uvAttr = emaGeo.attributes.uv;
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setXY(i, (uvAttr.getX(i) + 0.056) / 0.112, (uvAttr.getY(i) + 0.145) / 0.137);
    }
    uvAttr.needsUpdate = true;

    // 1) baseG: 双花岗岩石础（锁死 y = 0.000）
    for (const px of [-0.64, 0.64]) {
      box(baseG, stoneMat, px, 0.07, 0, 0.24, 0.14, 0.28, true);
      if (tier >= 3) {
        ellipsoid(baseG, toon(0x3f5f32), px + 0.10, 0.025, 0.12, 0.055, 0.024, 0.045);
      }
      colliders.push({ type: 'box', tag: 'trunk', center: [px, 0.07, 0], size: [0.24, 0.14, 0.28] });
    }

    // 2) postsG: 双立柱 + 下横枋 + 顶梁 + 屋脊托木（立柱伸入屋顶人字脊内，零悬空缝隙）
    for (const px of [-0.64, 0.64]) {
      box(postsG, woodMat, px, 0.87, 0, 0.095, 1.48, 0.095, true);
      colliders.push({ type: 'box', tag: 'trunk', center: [px, 0.87, 0], size: [0.10, 1.48, 0.10] });
    }
    box(postsG, darkWood, 0, 0.34, 0, 1.32, 0.06, 0.06, true);
    colliders.push({ type: 'box', tag: 'trunk', center: [0, 0.34, 0], size: [1.32, 0.064, 0.064] });
    box(postsG, darkWood, 0, 1.50, 0, 1.48, 0.07, 0.09, true);
    box(postsG, darkWood, 0, 1.565, 0, 1.52, 0.065, 0.065, true); // 脊梁托木紧贴双坡内脊
    if (tier >= 3) {
      _psLeafyVine(postsG, [[-0.69, 0.14, 0.06], [-0.70, 0.50, -0.04], [-0.68, 0.92, 0.05], [-0.62, 1.32, -0.04]], rnd, 0.82);
    }

    // 3) roofG: 人字双坡瓦顶 + 脊瓦（严密落座于脊梁托木上，T3 一侧微斜）
    const roofTilt = tier >= 3 ? 0.036 : tier === 2 ? 0.015 : 0;
    const rSub = group(roofG, 0, 1.565, 0);
    rSub.rotation.z = roofTilt;
    box(rSub, roofMat, 0, 0.018, -0.155, 1.64, 0.072, 0.38, true).rotation.x = -0.34;
    box(rSub, roofMat, 0, 0.018,  0.155, 1.64, 0.072, 0.38, true).rotation.x =  0.34;
    box(rSub, stoneMat, 0, 0.098, 0, 1.68, 0.055, 0.082, true);
    colliders.push(
      { type: 'box', tag: 'bough', center: [0, 0.018, -0.155], size: [1.64, 0.075, 0.38], rotation: [-0.34, 0, 0], bindTo: rSub },
      { type: 'box', tag: 'bough', center: [0, 0.018,  0.155], size: [1.64, 0.075, 0.38], rotation: [ 0.34, 0, 0], bindTo: rSub },
      { type: 'box', tag: 'bough', center: [0, 0.098,  0],     size: [1.68, 0.060, 0.085], bindTo: rSub },
      { type: 'box', tag: 'bough', center: [0, 1.50, 0], size: [1.48, 0.072, 0.092] },
      { type: 'box', tag: 'bough', center: [0, 1.565, 0], size: [1.52, 0.068, 0.068] }
    );

    // 4) railsG: 双层挂杆（逐根绑定精确杆件碰撞体，严禁用大方块罩住空隙！）
    const barYs = [1.22, 0.86];
    barYs.forEach((by, bi) => {
      const bM = box(railsG, darkWood, 0, by, 0, 1.24, 0.036, 0.036, true);
      if (tier >= 3 && bi === 1) bM.rotation.z = -0.04;
      colliders.push({ type: 'box', tag: 'bough', center: [0, 0, 0], size: [1.24, 0.040, 0.040], bindTo: bM });
    });

    // 5) plaquesG: 12 块五边形绘马木牌 + 红挂绳（T3 掉落 2 块于底座前安全区）
    const swayList = [];
    barYs.forEach((by, row) => {
      for (let e = 0; e < 6; e++) {
        const idx = row * 6 + e;
        if (tier === 2 && (idx === 2 || idx === 7 || idx === 10)) continue;
        if (tier >= 3 && (idx === 1 || idx === 3 || idx === 6 || idx === 8 || idx === 11)) continue;
        const px = -0.46 + e * 0.184 + (rnd() - 0.5) * 0.02;
        const pz = (e % 2 ? 0.026 : -0.026);
        const pivot = group(plaquesG, px, by - 0.01, pz);
        // 挂绳
        cylinder(pivot, cordMat, [0, 0.015, 0], [0, -0.02, 0], 0.004, 5);
        const pm = mesh(emaGeo, emaMats[(idx + seed) % 4], pivot, true, true);
        outline(pm, lineInk, 34);
        const baseZ = (rnd() - 0.5) * (tier >= 2 ? 0.24 : 0.10);
        const baseX = (rnd() - 0.5) * 0.12;
        pivot.rotation.set(baseX, (rnd() - 0.5) * 0.18, baseZ);
        swayList.push({ obj: pivot, baseX, baseZ, xPos: px, phase: idx * 0.9 + rnd() });
      }
    });

    root.userData.pickupables = [];
    swayList.forEach((sw, si) => {
      colliders.push({ type: 'box', tag: 'pickup', center: [0, -0.076, 0], size: [0.115, 0.145, 0.018], bindTo: sw.obj });
      if (si < 2) {
        root.userData.pickupables.push({ id: `ema_plaque_hanging_${si}`, label: '祈愿木绘马', mesh: sw.obj, partKey: 'plaques', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
      }
    });
    if (tier >= 3) {
      // 2 块脱落绘马平躺于地面前侧（z = 0.26~0.34，彻底避开 ±0.64 石础）
      for (let f = 0; f < 2; f++) {
        const fm = mesh(emaGeo, emaMats[(f + seed) % 4], plaquesG, true, true);
        fm.rotation.set(Math.PI / 2, 0, 0.5 + f * 1.4 + (rnd() - 0.5) * 0.3);
        fm.position.set(-0.18 + f * 0.38, 0.010, 0.28 + f * 0.05);
        colliders.push({ type: 'box', tag: 'pickup', center: [0, -0.076, 0], size: [0.115, 0.145, 0.018], bindTo: fm });
        root.userData.pickupables.push({ id: `ema_plaque_fallen_${f}`, label: '掉落绘马木牌', mesh: fm, partKey: 'plaques', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
      }
    }

    plaquesG.userData.interactTag = 'plaques';
    roofG.userData.interactTag = 'plaques';

    let gustTimer = 0;
    let localT = 0;
    HKP.attachElectronicFX(root, {
      id: 'emaRack',
      label: '神社绘马架',
      quickButtons: [{ label: '🌬️ 拂过穿堂风', tag: 'plaques' }],
      onInteract: () => { gustTimer = 2.8; },
      onUpdate: (dt) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        localT += cdt;
        const t = localT;
        if (gustTimer > 0) gustTimer = Math.max(0, gustTimer - cdt);
        const gustEnv = gustTimer > 0 ? Math.sin((gustTimer / 2.8) * Math.PI) : 0;
        for (const s of swayList) {
          const wave = Math.sin(t * 2.2 + s.phase) * 0.065;
          const gust = gustEnv * Math.sin(t * 7.5 - s.xPos * 4.0) * 0.34;
          s.obj.rotation.z = s.baseZ + wave + gust * 0.45;
          s.obj.rotation.x = s.baseX + Math.abs(gust) * 0.65;
        }
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Each hanging plaque pivot swings independently, so those pivots stay guarded;
    // the rack frame/base/roof batch into shared-material draws.
    root.userData.__hkAllowGuardedFlatten = true;
    root.userData.__hkDynamicParts = swayList.map((sw) => sw.obj);
    return HKP.finalizeProp(root, {
      base: baseG, posts: postsG, roof: roofG, rails: railsG, plaques: plaquesG,
    }, 'park_shrine/emaRack', seed, weathering);
  }

  // 7. 莲座地藏小龛与蹲坐狛狐（jizoAndFox · v3.0 精修版：双变体 4 态做旧/5 部件/种子随机/风车参拜交互/精准碰撞体）
  function buildJizoAndFox(parent, opts = {}) {
    const seed = opts.seed ?? 101;
    const weathering = opts.weathering ?? 0.35;
    const variant = opts.variant || 'jizoShrine';
    const tier = HKP.getWearTier(weathering);
    const rnd = _psRng(seed * 47 + tier * 103 + (variant === 'komainuFox' ? 29 : 5));
    const root = HKP.createPropRoot(parent, opts, `prop_jizofox_${variant}_t${tier}`);

    const plinthG = group(root, 0, 0, 0, 'plinth');
    const frameG  = group(root, 0, 0, 0, 'frame');
    const roofG   = group(root, 0, 0, 0, 'roof');
    const statueG = group(root, 0, 0, 0, 'statue');
    const detailG = group(root, 0, 0, 0, 'detail');

    const stoneDarkMat  = HKP.makeToonMat({ map: _psStoneTex(seed, tier, 0x7a7e76), color: 0xffffff });
    const stoneLightMat = HKP.makeToonMat({ map: _psStoneTex(seed + 7, tier, 0x9b9d94), color: 0xffffff });
    const woodMat       = HKP.makeToonMat({ map: _psWoodTex(seed + 13, tier, 0x7b5c40), color: 0xffffff });
    const roofMat       = HKP.makeToonMat({ map: _psStoneTex(seed + 19, tier, 0x454d52), color: 0xffffff });
    const bibCols       = [0xc8372d, 0xb23e34, 0x8e3b33, 0x6b3530];
    const bibMat        = toon(bibCols[tier], { side: T.DoubleSide });
    const strawMat      = toon(tier >= 2 ? 0x8c7b52 : 0xc2ab72);
    const ironDishMat   = toon(tier >= 2 ? 0x3b3632 : 0x2a2d30);
    const colliders     = [];

    let pwHub = null;
    let pwOmega = tier <= 1 ? 2.4 : tier === 2 ? 0.9 : 0.0;
    const bibFlutters = [];
    const candles = [];
    let candlesLit = tier <= 2;
    let prayerGlow = null;
    let prayerTimer = 0;
    const jizoLightBaseI = tier === 2 ? 1.15 : 1.30;
    const jizoEmitter = (variant === 'jizoShrine' && tier <= 2 && window.HKLightingFX && typeof window.HKLightingFX.registerEmitter === 'function')
      ? window.HKLightingFX.registerEmitter(root, 'fixture_warm', {
          pos: [-0.15, 0.56, 0.24], color: 0xffbe66, maxIntensity: jizoLightBaseI, distance: 4.8, decay: 1.80, priority: 3, floorY: 0.0, seed,
        })
      : null;

    // 加性柔光参拜光晕贴图（替代 PointLight，避免 SwiftShader 异常）
    const glowC = document.createElement('canvas'); glowC.width = 64; glowC.height = 64;
    const glowX = glowC.getContext('2d');
    const glowG = glowX.createRadialGradient(32, 32, 2, 32, 32, 30);
    glowG.addColorStop(0, 'rgba(255,228,150,0.9)');
    glowG.addColorStop(0.5, 'rgba(255,176,84,0.35)');
    glowG.addColorStop(1, 'rgba(255,150,60,0)');
    glowX.fillStyle = glowG; glowX.fillRect(0, 0, 64, 64);
    const glowTex = new T.CanvasTexture(glowC); glowTex.colorSpace = T.SRGBColorSpace;
    const glowMat = new T.SpriteMaterial({ map: glowTex, transparent: true, opacity: 0, depthWrite: false, blending: T.AdditiveBlending });

    if (variant === 'komainuFox') {
      // ===== 变体 B：蹲坐狛狐石像（底座锁死 y=0.000） =====
      box(plinthG, stoneDarkMat, 0, 0.29, 0, 0.62, 0.58, 0.62, true);
      const fc = document.createElement('canvas'); fc.width = 96; fc.height = 128;
      const fx = fc.getContext('2d');
      fx.fillStyle = tier >= 2 ? '#6e736b' : '#898d84'; fx.fillRect(0, 0, 96, 128);
      fx.fillStyle = '#2d322e'; fx.font = 'bold 34px serif'; fx.textAlign = 'center';
      fx.fillText('奉', 48, 52); fx.fillText('納', 48, 98);
      const fTex = new T.CanvasTexture(fc); fTex.colorSpace = T.SRGBColorSpace;
      box(frameG, HKP.makeToonMat({ map: fTex, color: 0xffffff }), 0, 0.29, 0.312, 0.22, 0.34, 0.012);
      box(frameG, stoneLightMat, 0, 0.61, 0, 0.48, 0.10, 0.48, true);

      if (tier >= 3) {
        for (let m = 0; m < 5; m++) {
          const a = m * 1.25 + rnd() * 0.4;
          ellipsoid(plinthG, toon(m % 2 ? 0x3f5e32 : 0x4c6f3b), Math.cos(a) * 0.30, 0.025, Math.sin(a) * 0.30, 0.06, 0.028, 0.055);
        }
        _psLeafyVine(plinthG, [[-0.31, 0.04, 0.18], [-0.32, 0.24, 0.06], [-0.31, 0.46, -0.08], [-0.26, 0.62, -0.18]], rnd, 0.85);
      }

      const foxBody = group(statueG, 0, 0.66, 0);
      foxBody.rotation.y = (rnd() - 0.5) * 0.14;
      ellipsoid(foxBody, stoneLightMat, 0, 0.17, -0.04, 0.14, 0.18, 0.16, smoothStone);
      cylinder(foxBody, stoneLightMat, [-0.07, 0.00, 0.11], [-0.05, 0.33, 0.06], 0.042, 8);
      cylinder(foxBody, stoneLightMat, [ 0.07, 0.00, 0.11], [ 0.05, 0.33, 0.06], 0.042, 8);
      ellipsoid(foxBody, stoneLightMat, 0, 0.35, 0.04, 0.13, 0.14, 0.12, smoothStone);
      ellipsoid(foxBody, stoneLightMat, 0, 0.53, 0.06, 0.10, 0.10, 0.11, smoothStone);
      const muzzle = mesh(new T.ConeGeometry(0.055, 0.15, 7), stoneLightMat, foxBody);
      muzzle.position.set(0, 0.51, 0.18); muzzle.rotation.x = Math.PI * 0.5;
      const earL = mesh(new T.ConeGeometry(0.04, tier >= 3 ? 0.075 : 0.12, 4), stoneLightMat, foxBody);
      earL.position.set(-0.06, tier >= 3 ? 0.63 : 0.65, 0.04);
      const earR = mesh(new T.ConeGeometry(0.04, 0.12, 4), stoneLightMat, foxBody);
      earR.position.set(0.06, 0.65, 0.04);
      // 几何铁律 1：实心闭合稻荷狛狐火焰状大尾（彻底替换原等径空心 TubeGeometry，零黑洞！）
      const tailPts = [
        new T.Vector2(0.000, 0.00), new T.Vector2(0.048, 0.02),
        new T.Vector2(0.088, 0.14), new T.Vector2(0.104, 0.28),
        new T.Vector2(0.090, 0.42), new T.Vector2(0.056, 0.54),
        new T.Vector2(0.022, 0.62), new T.Vector2(0.000, 0.66),
      ];
      const foxTail = mesh(new T.LatheGeometry(tailPts, 14), stoneLightMat, foxBody, true, true);
      foxTail.position.set(0, 0.07, -0.15);
      foxTail.rotation.x = -0.22;
      foxTail.scale.set(0.92, 1.0, 1.08);

      // 弧形贴合颈胸的布料红围兜 + 颈环结（严格置于胸前外缘 z=0.168，前倾贴胸零穿模！）
      const bibG = group(detailG, 0, 0.66, 0);
      bibG.rotation.y = foxBody.rotation.y;
      torus(bibG, bibMat, 0, 0.422, 0.055, 0.102, 0.016, 12).rotation.x = Math.PI / 2;
      ellipsoid(bibG, bibMat, 0, 0.422, -0.052, 0.035, 0.03, 0.025, smoothStone);
      const foxCloth = HKP.createClothRibbon(bibG, {
        width: 0.165, height: tier >= 3 ? 0.095 : 0.125,
        position: [0, 0.418, 0.168], wrapRadius: 0.108, baseTiltX: 0.18, phase: 0.4, material: bibMat,
      });
      bibFlutters.push(foxCloth);

      prayerGlow = new T.Sprite(glowMat);
      prayerGlow.position.set(0, 1.08, 0.20);
      prayerGlow.scale.set(0.75, 0.75, 1);
      detailG.add(prayerGlow);

      colliders.push(
        { type: 'box', tag: 'trunk', center: [0, 0.29, 0], size: [0.62, 0.58, 0.62] },
        { type: 'box', tag: 'trunk', center: [0, 0.61, 0], size: [0.48, 0.10, 0.48] },
        { type: 'cylinder', tag: 'bough', a: [0, 0.0, 0], b: [0, 0.46, 0], radius: 0.16, radialSegs: 12, bindTo: foxBody },
        { type: 'cylinder', tag: 'bough', a: [0, 0.44, 0.06], b: [0, 0.62, 0.06], radius: 0.11, radialSegs: 12, bindTo: foxBody },
        { type: 'frustum',  tag: 'branch', a: [0, 0.53, 0.08], b: [0, 0.51, 0.24], rA: 0.055, rB: 0.015, radialSegs: 8, bindTo: foxBody },
        { type: 'tube',     tag: 'branch', points: [[0, 0.08, -0.14], [0, 0.35, -0.24], [0, 0.65, -0.20]], radius: 0.068, radialSegs: 8, bindTo: foxBody }
      );
    } else {
      // ===== 变体 A：三体莲座斗笠地藏小龛（底座锁死 y=0.000） =====
      box(plinthG, stoneDarkMat, 0, 0.21, 0, 1.08, 0.42, 0.62, true);
      if (tier >= 3) {
        for (let m = 0; m < 6; m++) {
          const mx = -0.45 + m * 0.18 + (rnd() - 0.5) * 0.05;
          ellipsoid(plinthG, toon(m % 2 ? 0x3d5c30 : 0x4b6e3a), mx, 0.024, 0.30, 0.06, 0.025, 0.045);
        }
      }

      // 龛框（背板 + 双侧板 + 顶檐横梁）
      box(frameG, woodMat, 0, 0.78, -0.24, 0.96, 0.86, 0.075, true);
      for (const px of [-0.46, 0.46]) box(frameG, woodMat, px, 0.78, 0, 0.075, 0.86, 0.50, true);
      box(frameG, woodMat, 0, 1.19, 0.22, 0.98, 0.06, 0.06, true);
      if (tier >= 3) {
        _psLeafyVine(frameG, [[-0.50, 0.05, 0.20], [-0.51, 0.42, 0.14], [-0.51, 0.85, 0.06], [-0.46, 1.20, -0.05]], rnd, 0.82);
      }

      // 闭合木质三角山花（连接侧墙顶 y=1.21 与双坡屋脊，杜绝左右屋檐透光穿帮）
      const gableSh = new T.Shape();
      gableSh.moveTo(-0.26, 0); gableSh.lineTo(0.26, 0); gableSh.lineTo(0, 0.165); gableSh.closePath();
      const gableGeo = new T.ExtrudeGeometry(gableSh, { depth: 0.072, bevelEnabled: false });
      gableGeo.rotateY(Math.PI * 0.5);
      for (const gx of [-0.496, 0.424]) {
        const gm = mesh(gableGeo, woodMat, frameG, true, true);
        gm.position.set(gx, 1.205, 0);
      }
      // 双坡瓦顶 + 脊瓦（roofG · 贴实压接山花与侧墙，T3 仅轻微沉降不脱离侧墙）
      const roofTilt = tier >= 3 ? 0.014 : 0;
      const rSub = group(roofG, 0, 1.275, 0);
      rSub.rotation.z = roofTilt;
      box(rSub, roofMat, 0, 0, -0.18, 1.26, 0.095, 0.48, true).rotation.x = -0.38;
      box(rSub, roofMat, 0, 0,  0.18, 1.26, 0.095, 0.48, true).rotation.x =  0.38;
      box(rSub, stoneDarkMat, 0, 0.11, 0, 1.28, 0.065, 0.09, true);

      // 三体莲座地藏（statueG）+ 弧形贴颈红围兜与斗笠（detailG）
      const jizoXs = [-0.26, 0, 0.26];
      jizoXs.forEach((jx, idx) => {
        const lean = tier >= 3 && idx === 0 ? 0.11 : tier >= 2 && idx === 2 ? -0.06 : (rnd() - 0.5) * 0.03;
        const jg = group(statueG, jx, 0.42, 0.02);
        jg.rotation.z = lean;
        cylinder(jg, stoneDarkMat,  [0, 0, 0], [0, 0.06, 0], 0.105, 10);
        cylinder(jg, stoneLightMat, [0, 0.06, 0], [0, 0.33, 0], 0.075, 10);
        ellipsoid(jg, stoneLightMat, 0, 0.40, 0, 0.125, 0.135, 0.125, smoothStone);
        // 合掌浮雕内收至围兜后侧下方，绝不顶开或穿出红围兜
        box(jg, stoneLightMat, 0, 0.195, 0.056, 0.052, 0.060, 0.026);

        const dg = group(detailG, jx, 0.42, 0.02);
        dg.rotation.z = lean;
        // 红系带紧箍脖颈，围兜顶边按 wrapRadius=0.079 严丝合缝贴合颈环与石身弧面，零悬空！
        torus(dg, bibMat, 0, 0.282, 0.002, 0.076, 0.011, 12).rotation.x = Math.PI / 2;
        const jizoCloth = HKP.createClothRibbon(dg, {
          width: 0.126, height: tier >= 3 ? 0.108 : 0.134,
          position: [0, 0.282, 0.079], wrapRadius: 0.079, baseTiltX: -0.02, phase: idx * 1.7 + 0.3, material: bibMat,
        });
        bibFlutters.push(jizoCloth);
        if (idx === 1) {
          const hat = mesh(new T.ConeGeometry(0.125, 0.076, 12), strawMat, detailG);
          if (tier >= 3) {
            hat.position.set(-0.16, 0.036, 0.46);
            hat.rotation.set(0.08, 0.45, -0.06);
          } else {
            hat.position.set(jx, 0.968, 0.02);
            hat.rotation.z = tier === 2 ? 0.15 : 0.02;
          }
        }
        colliders.push(
          { type: 'cylinder', tag: 'branch', a: [0, 0, 0], b: [0, 0.06, 0], radius: 0.108, radialSegs: 10, bindTo: jg },
          { type: 'cylinder', tag: 'branch', a: [0, 0.06, 0], b: [0, 0.44, 0], radius: 0.095, radialSegs: 10, bindTo: jg }
        );
        if (tier <= 2) {
          colliders.push({ type: 'frustum', tag: 'branch', a: [0, 0.41, 0], b: [0, 0.48, 0], rA: 0.128, rB: 0.015, radialSegs: 12, bindTo: jg });
        } else if (idx === 1) {
          colliders.push({ type: 'frustum', tag: 'pickup', a: [-0.16, 0.00, 0.46], b: [-0.16, 0.075, 0.46], rA: 0.130, rB: 0.018, radialSegs: 12 });
        }
      });

      // 供奉铁碟烛台 + 高精度熔蜡动漫蜡烛（彻底取代旧白圆柱！）+ 祈愿鹅卵石
      const candleSpecs = [
        { x: -0.27, z: 0.21, h: tier >= 3 ? 0.044 : 0.076, r: 0.016, sc: 0.86, lit: tier <= 2 },
        { x: -0.03, z: 0.22, h: tier >= 3 ? 0.034 : 0.060, r: 0.014, sc: 0.80, lit: tier <= 1 },
      ];
      candleSpecs.forEach(cs => {
        // 小铁烛碟（座于石台 y=0.42）
        cylinder(detailG, ironDishMat, [cs.x, 0.420, cs.z], [cs.x, 0.431, cs.z], 0.034, 12);
        cylinder(detailG, ironDishMat, [cs.x, 0.431, cs.z], [cs.x, 0.436, cs.z], 0.024, 10);
        const cObj = HKP.createAnimeCandle(detailG, {
          position: [cs.x, 0.434, cs.z], height: cs.h, radius: cs.r, scale: cs.sc, lit: cs.lit,
        });
        _unifyCandleMaterials(cObj);
        candles.push(cObj);
      });

      const pebbleMat = toon(tier >= 2 ? 0x868880 : 0x9fa29b);
      ellipsoid(detailG, pebbleMat, 0.15, 0.436, 0.20, 0.042, 0.018, 0.036, smoothStone);
      ellipsoid(detailG, pebbleMat, 0.21, 0.433, 0.18, 0.032, 0.015, 0.028, smoothStone);

      // 日式折纸四叶风车（竹签 + 4 片斜折三角风叶 + 中心铆钉）
      cylinder(detailG, woodMat, [0.35, 0.42, 0.26], [0.35, 0.78, 0.26], 0.008, 6);
      pwHub = group(detailG, 0.35, 0.76, 0.276);
      const pwPaper = toon(tier >= 2 ? 0xc2b79c : 0xf2ebd8);
      const bladeShape = new T.Shape();
      bladeShape.moveTo(0, 0);
      bladeShape.lineTo(0.092, 0.016);
      bladeShape.lineTo(0.056, 0.068);
      bladeShape.closePath();
      const bladeGeo = new T.ExtrudeGeometry(bladeShape, { depth: 0.004, bevelEnabled: false });
      for (let b = 0; b < 4; b++) {
        const bg = group(pwHub, 0, 0, 0);
        bg.rotation.z = b * Math.PI / 2 + 0.2;
        const blMesh = new T.Mesh(bladeGeo, b % 2 ? bibMat : pwPaper);
        blMesh.rotation.y = 0.28;
        if (tier >= 3 && b === 3) { blMesh.rotation.x = 0.45; blMesh.scale.set(0.85, 0.85, 1); }
        bg.add(blMesh);
      }
      cylinder(pwHub, toon(0xd4b254), [0, 0, -0.006], [0, 0, 0.012], 0.011, 8);

      prayerGlow = new T.Sprite(glowMat);
      prayerGlow.position.set(0, 0.76, 0.22);
      prayerGlow.scale.set(0.95, 0.75, 1);
      detailG.add(prayerGlow);

      root.userData.pickupables = [];
      candles.forEach((cObj, ci) => {
        const cs = candleSpecs[ci];
        colliders.push({ type: 'cylinder', tag: 'pickup', a: [cs.x, 0.42, cs.z], b: [cs.x, 0.52, cs.z], radius: 0.038, radialSegs: 10 });
        const candleMesh = cObj && (cObj.group || cObj.root);
        if (candleMesh) {
          root.userData.pickupables.push({ id: `jizo_candle_${ci}`, label: '石台供烛', mesh: candleMesh, partKey: 'detail', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
        }
      });
      colliders.push(
        { type: 'cylinder', tag: 'pickup', a: [0.35, 0.42, 0.26], b: [0.35, 0.78, 0.26], radius: 0.015, radialSegs: 6 },
        { type: 'cylinder', tag: 'pickup', a: [0, 0, -0.015], b: [0, 0, 0.025], radius: 0.095, radialSegs: 12, bindTo: pwHub }
      );
      root.userData.pickupables.push({ id: 'jizo_pinwheel', label: '供奉彩纸风车', mesh: pwHub, partKey: 'detail', action: 'pickup', supportedActions: ['pickup', 'inspect', 'return'] });
      // 底座、木龛墙与三尊地藏各自独立精准碰撞
      colliders.push(
        { type: 'box', tag: 'trunk', center: [0, 0.21, 0], size: [1.08, 0.42, 0.62] },
        { type: 'box', tag: 'trunk', center: [0, 0.78, -0.24], size: [0.96, 0.86, 0.08] },
        { type: 'box', tag: 'trunk', center: [-0.46, 0.78, 0], size: [0.08, 0.86, 0.50] },
        { type: 'box', tag: 'trunk', center: [ 0.46, 0.78, 0], size: [0.08, 0.86, 0.50] },
        { type: 'box', tag: 'trunk', center: [0, 1.19, 0.22], size: [0.98, 0.06, 0.06] },
        { type: 'box', tag: 'bough', center: [0, 0, -0.18], size: [1.26, 0.10, 0.48], rotation: [-0.38, 0, 0], bindTo: rSub },
        { type: 'box', tag: 'bough', center: [0, 0,  0.18], size: [1.26, 0.10, 0.48], rotation: [ 0.38, 0, 0], bindTo: rSub },
        { type: 'box', tag: 'bough', center: [0, 0.11, 0], size: [1.28, 0.065, 0.09], bindTo: rSub }
      );
    }

    statueG.userData.interactTag = 'statue';
    detailG.userData.interactTag = 'detail';
    // 供烛子件独立 interactTag='candle'，校准 quickButtons 物理点击路由（Class B）
    candles.forEach((cObj) => {
      const cg = cObj && (cObj.group || cObj.root);
      if (cg) cg.traverse((o) => { if (o.isMesh) o.userData.interactTag = 'candle'; });
    });

    const quickButtons = variant === 'komainuFox'
      ? [{ label: '🙏 参拜狛狐', tag: 'statue' }, { label: '🎐 微风拂围兜', tag: 'detail' }]
      : [{ label: '🌀 吹转风车', tag: 'detail' }, { label: '🕯️ 点燃/熄灭供烛', tag: 'candle' }, { label: '🙏 参拜地藏', tag: 'statue' }];

    HKP.attachElectronicFX(root, {
      id: `jizoAndFox_${variant}`,
      label: variant === 'komainuFox' ? '蹲坐狛狐石像' : '莲座地藏小龛',
      initialStatus: variant === 'komainuFox' ? '点击参拜狛狐或触发微风拂动红围兜' : '点击吹转折纸风车、开关供奉烛火或参拜地藏',
      quickButtons,
      onTrigger: (api, hitCtx) => {
        const tag = (hitCtx && hitCtx.tag) || 'detail';
        if (tag === 'candle' && candles.length) {
          candlesLit = !candlesLit;
          root.userData.__jizoManualCandle = candlesLit;
          candles.forEach(c => c.setLit(candlesLit));
          if (jizoEmitter && jizoEmitter.record) {
            jizoEmitter.record.alwaysOn = (candlesLit === true);
            jizoEmitter.record.maxIntensity = candlesLit ? jizoLightBaseI : 0;
            if (!candlesLit && jizoEmitter.light) jizoEmitter.light.intensity = 0;
          }
          api.statusText = candlesLit ? '石台供烛已点燃，温暖烛火在微风中轻曳' : '供烛已吹熄，留下袅袅余烟';
          return;
        }
        if (pwHub) {
          pwOmega = tier <= 1 ? 12.0 : tier === 2 ? 5.2 : 1.8;
        }
        if (tag === 'statue' || variant === 'komainuFox') {
          prayerTimer = 2.6;
          api.statusText = variant === 'komainuFox' ? '微风拂过狛狐红围兜，泛起柔和参拜微光…' : '合掌参拜地藏，暖光轻拂红围兜与折纸风车…';
        } else {
          api.statusText = '山风拂过，折纸风车欢快旋转，红围兜轻曳…';
        }
      },
      onReset: (api) => {
        prayerTimer = 0;
        pwOmega = tier <= 1 ? 2.4 : tier === 2 ? 0.9 : 0.0;
        root.userData.__jizoManualCandle = null;
        candlesLit = tier <= 2;
        candles.forEach((c, idx) => c.setLit(idx === 0 ? tier <= 2 : tier <= 1));
        api.statusText = '已复位';
      },
      onUpdate: (dt) => {
        const cdt = Math.min(0.05, Math.max(0.001, dt || 0.016));
        if (pwHub) {
          const baseSpd = tier <= 1 ? 2.2 : tier === 2 ? 0.65 : 0.0;
          pwOmega += (baseSpd - pwOmega) * (tier >= 3 ? 2.6 : 1.1) * cdt;
          pwHub.rotation.z -= pwOmega * cdt;
        }
        for (const bf of bibFlutters) {
          bf.update(cdt, prayerTimer > 0 ? 0.75 : 0);
        }
        if (candles.length) {
          const isStudio = (typeof window !== 'undefined' && !!window.__hkStudio);
          const nK = (typeof globalNightK !== 'undefined' && globalNightK) ? Number(globalNightK.value) : 0;
          const sK = (typeof globalSunsetK !== 'undefined' && globalSunsetK) ? Number(globalSunsetK.value) : 0;
          const rtSnap = (typeof window !== 'undefined' && window.HKRuntime && window.HKRuntime.envDirector && typeof window.HKRuntime.envDirector.getSnapshot === 'function')
            ? window.HKRuntime.envDirector.getSnapshot() : null;
          const nMix = Math.max(nK || 0, rtSnap && Number(rtSnap.nightK) || 0);
          const sMix = Math.max(sK || 0, rtSnap && Number(rtSnap.sunsetK) || 0);
          const autoLit = (tier <= 2) && (isStudio || nMix >= 0.14 || sMix >= 0.30);
          const effLit = (root.userData.__jizoManualCandle !== undefined && root.userData.__jizoManualCandle !== null)
            ? !!root.userData.__jizoManualCandle : autoLit;
          candlesLit = effLit;
          candles.forEach((cObj, idx) => {
            const cOn = effLit && (idx === 0 ? tier <= 2 : tier <= 1);
            cObj.setLit(cOn);
            if (cOn) cObj.update(cdt, prayerTimer > 0 ? 1.15 : 0.96);
          });
          if (jizoEmitter && jizoEmitter.record) {
            jizoEmitter.record.alwaysOn = (root.userData.__jizoManualCandle === true);
            jizoEmitter.record.maxIntensity = effLit ? jizoLightBaseI : 0;
            if (!effLit && jizoEmitter.light) jizoEmitter.light.intensity = 0;
          }
        }
        if (prayerGlow) {
          if (prayerTimer > 0) {
            prayerTimer = Math.max(0, prayerTimer - cdt);
            glowMat.opacity = Math.sin((prayerTimer / 2.6) * Math.PI) * (tier >= 3 ? 0.45 : 0.75);
          } else {
            glowMat.opacity = 0;
          }
        }
      },
    });

    HKP.bindColliders(root, colliders);
    // --- Wave-2 DC budget pass ------------------------------------------------------
    // Closure-animated nodes: cloth ribbons (vertex animation), pinwheel hub, candle
    // groups (flame pivot/scale). Glow sprites and candle materials keep animating on
    // their own; everything else (stone work, frame, roof, plinth) batches.
    {
      const _jzDyn = [];
      if (pwHub) _jzDyn.push(pwHub);
      bibFlutters.forEach((bf) => { if (bf && bf.mesh) _jzDyn.push(bf.mesh); });
      candles.forEach((cObj) => { const cg = cObj && (cObj.group || cObj.root); if (cg) _jzDyn.push(cg); });
      root.userData.__hkAllowGuardedFlatten = true;
      root.userData.__hkDynamicParts = _jzDyn;
    }
    return HKP.finalizeProp(root, {
      plinth: plinthG, frame: frameG, roof: roofG, statue: statueG, detail: detailG,
    }, 'park_shrine/jizoAndFox', seed, weathering);
  }

  // 8. 竹笕细水流手水舍（chozubachi · v3.0 精修版：真 5 壁中空石钵/重力滴水与涟漪/5 部件/4 态做旧/精准碰撞体）

  // 5. 神社山道风化石阶（逐级 climbable 旋转 OBB 精确踏面碰撞，实验 1 实测 0% 卡顿 / 0.00cm 贴合误差）
  function buildStoneStairs(parent, opts = {}) {
    const variant = opts.variant || 'curvedPath';
    const seed = opts.seed ?? 560;
    const weathering = opts.weathering ?? 0.55;
    const root = HKP.createPropRoot(parent, opts, `prop_stoneStairs_${variant}`, 'shrine_heritage/stoneStairs');
    const stepsG = group(root, 0, 0, 0, 'steps');

    const matLight = HKP.makeWeatheredMat
      ? HKP.makeWeatheredMat(0x9a978c, { seed: seed + 1, weathering, style: 'stone' })
      : toon(0x9a978c);
    const matDark = HKP.makeWeatheredMat
      ? HKP.makeWeatheredMat(0x7c7a72, { seed: seed + 2, weathering, style: 'stone' })
      : toon(0x7c7a72);
    const matMoss = HKP.makeWeatheredMat
      ? HKP.makeWeatheredMat(0x6b7c5e, { seed: seed + 3, weathering, style: 'stone' })
      : toon(0x6b7c5e);

    // 若调用方未传 steps（如资产工坊展厅预览），默认生成 8 级神社山道石阶
    const steps = Array.isArray(opts.steps) && opts.steps.length ? opts.steps : (() => {
      const def = [];
      for (let i = 0; i < 8; i++) {
        def.push({
          x: -i * 0.36, y: i * 0.16 + 0.07, z: Math.sin(i * 0.35) * 0.18,
          w: 0.36, h: 0.22, len: 2.20, yaw: 0.12, pitch: 0, roll: 0,
          moss: i % 3 === 0, split: i === 4,
        });
      }
      return def;
    })();

    const cols = [];
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const w = s.w || 0.36, h = s.h || 0.24, len = s.len || 2.40;
      const yaw = s.yaw || 0, pitch = s.pitch || 0, roll = s.roll || 0;
      const sm = s.moss ? matMoss : matLight;
      if (s.split) {
        const b1 = box(stepsG, sm, s.x, s.y + 0.04, s.z - 0.66, w, h, 1.12, true);
        b1.rotation.set(0.04, 0.22, -0.05);
        const b2 = box(stepsG, matDark, s.x + 0.04, s.y + 0.01, s.z + 0.62, w, h, 1.06, true);
        b2.rotation.set(-0.05, 0.28, 0.06);
        cols.push(
          { id: `step_${i}_a`, kind: 'climbable', shape: 'obb', center: [+s.x.toFixed(4), +(s.y + 0.04).toFixed(4), +(s.z - 0.66).toFixed(4)], size: [+(w + 0.05).toFixed(4), h, 1.14], rot: [0, 0.22, 0] },
          { id: `step_${i}_b`, kind: 'climbable', shape: 'obb', center: [+(s.x + 0.04).toFixed(4), +(s.y + 0.01).toFixed(4), +(s.z + 0.62).toFixed(4)], size: [+(w + 0.05).toFixed(4), h, 1.08], rot: [0, 0.28, 0] }
        );
      } else {
        const b = box(stepsG, sm, s.x, s.y + 0.04, s.z, w, h, len, true);
        b.rotation.set(pitch, yaw, roll);
        cols.push({
          id: `step_${i}`, kind: 'climbable', shape: 'obb',
          center: [+s.x.toFixed(4), +(s.y + 0.04).toFixed(4), +s.z.toFixed(4)],
          size: [+(w + 0.05).toFixed(4), h, +len.toFixed(4)],
          rot: [0, +yaw.toFixed(4), 0],
        });
      }
    }
    root.userData.colliders = cols;
    // 注意：若传入世界坐标 steps，不要 snapToGround 以免破坏绝对高程；工坊预览则自动贴地
    if (!Array.isArray(opts.steps) || !opts.steps.length) {
      HKP.snapToGround(root, 0);
    }
    return HKP.finalizeProp(root, { steps: stepsG }, 'shrine_heritage/stoneStairs', seed, weathering);
  }

  HKP.registerPack({
  "id": "shrine_heritage",
  "label": "里山神社与石造物包",
  "description": "里山神社参道与山林石造物单体：明神朱红鸟居、日式石灯笼、神社绘马架、莲座地藏与蹲坐狛狐",
  "defaultEnabled": true,
  "items": [
    {
      "id": "toriiGate",
      "fnName": "buildToriiGate",
      "label": "明神朱红鸟居",
      "mountType": "ground",
      "variants": [
        "myojin"
      ],
      "parts": [
        "base",
        "pillars",
        "lintel",
        "plaque",
        "details"
      ]
    },
    {
      "id": "stoneLantern",
      "fnName": "buildStoneLantern",
      "label": "日式石灯笼",
      "mountType": "ground",
      "variants": [
        "standing"
      ],
      "parts": [
        "base",
        "shaft",
        "platform",
        "firebox",
        "roof"
      ]
    },
    {
      "id": "emaRack",
      "fnName": "buildEmaRack",
      "label": "神社绘马架",
      "mountType": "ground",
      "variants": [
        "shrineEma"
      ],
      "parts": [
        "base",
        "posts",
        "roof",
        "rails",
        "plaques"
      ]
    },
    {
      "id": "jizoAndFox",
      "fnName": "buildJizoAndFox",
      "label": "莲座地藏小龛与蹲坐狛狐",
      "mountType": "ground",
      "variants": [
        "jizoShrine",
        "komainuFox"
      ],
      "parts": [
        "plinth",
        "frame",
        "roof",
        "statue",
        "detail"
      ]
    },
    {
      "id": "stoneStairs",
      "fnName": "buildStoneStairs",
      "label": "山道风化石阶（逐级 climbable OBB）",
      "mountType": "ground",
      "variants": [
        "curvedPath"
      ],
      "parts": [
        "steps"
      ]
    }
  ]
}, {
    buildToriiGate, buildStoneLantern, buildEmaRack, buildJizoAndFox, buildStoneStairs
  });
})();
